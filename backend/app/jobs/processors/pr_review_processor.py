from datetime import datetime, timezone
from app.repositories.developer_repository import DeveloperRepository
from app.repositories.pull_request_repository import PullRequestRepository
from app.repositories.repository_repository import RepositoryRepository
from app.observability.logger import get_logger

logger = get_logger(__name__)

try:
    from app.repositories.pr_review_repository import PRReviewRepository
    _HAS_REVIEW_REPO = True
except ImportError:
    _HAS_REVIEW_REPO = False


async def process_pr_review_event(pool, payload: dict, redis_publisher) -> None:
    action = payload.get("action")
    if action != "submitted":
        return

    review_data = payload.get("review", {})
    pr_data = payload.get("pull_request", {})
    repo_data = payload.get("repository", {})
    reviewer_data = review_data.get("user", {})

    repo_full_name = repo_data.get("full_name")
    if not repo_full_name:
        return

    async with pool.acquire() as conn:
        repo_repo = RepositoryRepository(conn)
        dev_repo = DeveloperRepository(conn)
        pr_repo = PullRequestRepository(conn)

        repo = await repo_repo.find_by_full_name(repo_full_name)
        if not repo:
            return

        repo_id = str(repo["id"])
        pr = await pr_repo.find_by_repo_and_number(repo_id, pr_data.get("number"))
        if not pr:
            return

        pr_id = str(pr["id"])

        reviewer = await dev_repo.find_by_github_id(reviewer_data.get("id"))
        if not reviewer:
            reviewer = await dev_repo.upsert(
                github_id=reviewer_data.get("id"),
                login=reviewer_data.get("login", ""),
                name=reviewer_data.get("name"),
                email=reviewer_data.get("email"),
                avatar_url=reviewer_data.get("avatar_url"),
            )

        review_state = review_data.get("state", "commented").lower()
        submitted_at = review_data.get("submitted_at")

        # Update first_review_at if not set
        if not pr["first_review_at"] and submitted_at:
            try:
                created_at = pr["github_created_at"]
                review_dt = datetime.fromisoformat(submitted_at.replace("Z", "+00:00"))
                if isinstance(created_at, datetime):
                    base = created_at if created_at.tzinfo else created_at.replace(tzinfo=timezone.utc)
                    ttfr = int((review_dt - base).total_seconds())
                else:
                    ttfr = None

                updates = {"first_review_at": submitted_at}
                if ttfr is not None:
                    updates["time_to_first_review"] = ttfr

                # Transition to in_review if open
                if pr["state"] == "open":
                    updates["state"] = "in_review"
                if review_state == "approved":
                    updates["state"] = "approved"
                    updates["approved_at"] = submitted_at

                await pr_repo.update(pr_id, updates)
            except Exception as exc:
                logger.warning("Error updating first_review_at", error=str(exc))
        elif review_state == "approved" and not pr.get("approved_at"):
            await pr_repo.update(pr_id, {"state": "approved", "approved_at": submitted_at})

        if _HAS_REVIEW_REPO:
            review_repo = PRReviewRepository(conn)
            try:
                await review_repo.create(
                    pr_id=pr_id,
                    reviewer_id=str(reviewer["id"]),
                    github_id=review_data.get("id"),
                    state=review_state,
                    body=review_data.get("body"),
                    submitted_at=submitted_at,
                )
            except Exception as exc:
                logger.debug("Skipping duplicate review", error=str(exc))

        # Recompute health score on review (changes_requested lowers score)
        try:
            from app.jobs.processors.pull_request_processor import _compute_health_score
            refreshed_pr = await pr_repo.find_by_id(pr_id)
            if refreshed_pr:
                score = _compute_health_score(dict(refreshed_pr), {})
                if review_state == "changes_requested":
                    score = max(0, score - 20)
                await pr_repo.update(pr_id, {"health_score": score})
        except Exception as exc:
            logger.debug("Health score update skipped", error=str(exc))

        if redis_publisher and review_state == "approved":
            import json
            event = {
                "type": "pr:approved",
                "repo_id": repo_id,
                "pr_id": pr_id,
                "data": {
                    "number": pr_data.get("number"),
                    "reviewer": reviewer_data.get("login"),
                },
            }
            await redis_publisher.publish("devpulse:events", json.dumps(event))

        logger.info("PR review processed", pr_id=pr_id, state=review_state)
