from datetime import datetime, timezone
from app.models.domain import PRState, is_valid_transition
from app.repositories.developer_repository import DeveloperRepository
from app.repositories.pull_request_repository import PullRequestRepository
from app.repositories.repository_repository import RepositoryRepository
from app.observability.logger import get_logger

logger = get_logger(__name__)


async def process_pull_request_event(pool, payload: dict, redis_publisher) -> str | None:
    action = payload.get("action")
    pr_data = payload.get("pull_request", {})
    repo_data = payload.get("repository", {})

    repo_full_name = repo_data.get("full_name")
    if not repo_full_name:
        return None

    async with pool.acquire() as conn:
        repo_repo = RepositoryRepository(conn)
        dev_repo = DeveloperRepository(conn)
        pr_repo = PullRequestRepository(conn)

        repo = await repo_repo.find_by_full_name(repo_full_name)
        if not repo:
            logger.warning("Repository not found for webhook", full_name=repo_full_name)
            return None

        repo_id = str(repo["id"])

        sender = payload.get("sender", {})
        author_data = pr_data.get("user", sender)
        author = await _upsert_developer(dev_repo, author_data)
        author_id = str(author["id"])

        pr = await _upsert_pull_request(pr_repo, pr_data, repo_id, author_id)
        pr_id = str(pr["id"])

        new_state = _map_action_to_state(action, pr_data)
        if new_state:
            current_state = pr["state"]
            if is_valid_transition(current_state, new_state):
                updates = _build_state_updates(new_state, pr_data, pr)
                await pr_repo.update(pr_id, updates)
                logger.info("PR state transition", pr_id=pr_id, from_state=current_state, to=new_state)

                if redis_publisher:
                    import json
                    event = {
                        "type": f"pr:{new_state.replace('_', ':')}",
                        "repo_id": repo_id,
                        "pr_id": pr_id,
                        "data": {
                            "number": pr_data.get("number"),
                            "title": pr_data.get("title"),
                            "author": author_data.get("login"),
                            "state": new_state,
                        },
                    }
                    await redis_publisher.publish("devpulse:events", json.dumps(event))
            else:
                logger.debug("Invalid PR state transition ignored", from_state=current_state, to=new_state)

        return pr_id


async def _upsert_developer(dev_repo: DeveloperRepository, user_data: dict):
    github_id = user_data.get("id")
    if not github_id:
        raise ValueError("Missing user github_id in payload")

    existing = await dev_repo.find_by_github_id(github_id)
    if existing:
        return existing

    return await dev_repo.upsert(
        github_id=github_id,
        login=user_data.get("login", ""),
        name=user_data.get("name"),
        email=user_data.get("email"),
        avatar_url=user_data.get("avatar_url"),
    )


async def _upsert_pull_request(pr_repo: PullRequestRepository, pr_data: dict, repo_id: str, author_id: str):
    github_id = pr_data.get("id")
    number = pr_data.get("number")

    existing = await pr_repo.find_by_repo_and_number(repo_id, number)
    if existing:
        return existing

    return await pr_repo.create(
        repo_id=repo_id,
        author_id=author_id,
        github_id=github_id,
        number=number,
        title=pr_data.get("title", ""),
        body=pr_data.get("body"),
        state=_map_initial_state(pr_data),
        head_sha=pr_data.get("head", {}).get("sha", ""),
        base_branch=pr_data.get("base", {}).get("ref", ""),
        head_branch=pr_data.get("head", {}).get("ref", ""),
        additions=pr_data.get("additions", 0),
        deletions=pr_data.get("deletions", 0),
        changed_files=pr_data.get("changed_files", 0),
        github_created_at=pr_data.get("created_at"),
        github_updated_at=pr_data.get("updated_at"),
        is_draft=pr_data.get("draft", False),
    )


def _map_initial_state(pr_data: dict) -> str:
    if pr_data.get("draft"):
        return PRState.DRAFT
    if pr_data.get("merged_at"):
        return PRState.MERGED
    if pr_data.get("closed_at"):
        return PRState.CLOSED
    return PRState.OPEN


def _map_action_to_state(action: str | None, pr_data: dict) -> str | None:
    if action == "opened":
        return PRState.DRAFT if pr_data.get("draft") else PRState.OPEN
    if action == "ready_for_review":
        return PRState.OPEN
    if action == "review_requested":
        return PRState.IN_REVIEW
    if action == "closed":
        return PRState.MERGED if pr_data.get("merged") else PRState.CLOSED
    if action == "converted_to_draft":
        return PRState.DRAFT
    if action == "reopened":
        return PRState.OPEN
    return None


def _build_state_updates(new_state: str, pr_data: dict, current_pr) -> dict:
    now = datetime.now(timezone.utc).isoformat()
    updates: dict = {"state": new_state, "github_updated_at": pr_data.get("updated_at", now)}

    if new_state == PRState.MERGED:
        merged_at_str = pr_data.get("merged_at") or now
        updates["merged_at"] = merged_at_str
        try:
            created_at = current_pr["github_created_at"]
            if isinstance(created_at, datetime):
                merged_dt = datetime.fromisoformat(merged_at_str.replace("Z", "+00:00"))
                delta = merged_dt - created_at.replace(tzinfo=timezone.utc) if created_at.tzinfo is None else merged_dt - created_at
                updates["cycle_time_seconds"] = int(delta.total_seconds())
        except Exception:
            pass

    if new_state == PRState.CLOSED:
        updates["closed_at"] = pr_data.get("closed_at") or now

    updates["health_score"] = _compute_health_score(current_pr, pr_data)
    return updates


def _compute_health_score(current_pr, pr_data: dict) -> int:
    score = 100
    now = datetime.now(timezone.utc)

    created_at = current_pr.get("github_created_at")
    if isinstance(created_at, datetime):
        if created_at.tzinfo is None:
            created_at = created_at.replace(tzinfo=timezone.utc)
        age_days = (now - created_at).total_seconds() / 86400
        if age_days > 2:
            score -= min(40, int((age_days - 2) * 10))
    else:
        age_days = 0

    additions = (current_pr.get("additions") or 0) + (pr_data.get("additions") or 0)
    deletions = (current_pr.get("deletions") or 0) + (pr_data.get("deletions") or 0)
    total_lines = max(additions, current_pr.get("additions") or 0) + max(deletions, current_pr.get("deletions") or 0)
    if total_lines > 1000:
        score -= 25
    elif total_lines > 300:
        score -= 15
    elif total_lines > 100:
        score -= 5

    if not current_pr.get("first_review_at") and age_days >= 2:
        score -= 20

    if current_pr.get("is_draft"):
        score -= 10

    return max(0, min(100, score))
