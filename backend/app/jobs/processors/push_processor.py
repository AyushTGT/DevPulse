from app.repositories.developer_repository import DeveloperRepository
from app.repositories.repository_repository import RepositoryRepository
from app.repositories.commit_repository import CommitRepository
from app.observability.logger import get_logger

logger = get_logger(__name__)


async def process_push_event(pool, payload: dict) -> int:
    repo_data = payload.get("repository", {})
    repo_full_name = repo_data.get("full_name")
    commits_data = payload.get("commits", [])

    if not repo_full_name or not commits_data:
        return 0

    async with pool.acquire() as conn:
        repo_repo = RepositoryRepository(conn)
        dev_repo = DeveloperRepository(conn)
        commit_repo = CommitRepository(conn)

        repo = await repo_repo.find_by_full_name(repo_full_name)
        if not repo:
            logger.warning("Repository not found for push event", full_name=repo_full_name)
            return 0

        repo_id = str(repo["id"])
        inserted = 0

        for commit_data in commits_data:
            author_data = commit_data.get("author", {})
            author_id = None

            if author_data.get("username"):
                dev = await dev_repo.find_by_login(author_data["username"])
                if dev:
                    author_id = str(dev["id"])

            try:
                await commit_repo.upsert(
                    repo_id=repo_id,
                    author_id=author_id,
                    sha=commit_data.get("id", ""),
                    message=commit_data.get("message", ""),
                    committed_at=commit_data.get("timestamp"),
                    additions=0,
                    deletions=0,
                    files_changed=len(commit_data.get("modified", [])) + len(commit_data.get("added", [])),
                )
                inserted += 1
            except Exception as exc:
                logger.debug("Skipping duplicate commit", sha=commit_data.get("id"), error=str(exc))

        logger.info("Push event processed", repo=repo_full_name, commits=inserted)
        return inserted
