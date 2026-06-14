from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.config import get_settings
from app.database import get_pool
from app.middleware.auth import require_auth
from app.models.api import ApiResponse
from app.repositories.organization_repository import OrganizationRepository
from app.repositories.repository_repository import RepositoryRepository
from app.repositories.user_repository import UserRepository
from app.services.github_api_service import create_webhook, delete_webhook, list_user_repos
from app.observability.logger import get_logger
from app.utils.errors import NotFoundError, AppError

router = APIRouter(prefix="/api/v1/user", tags=["user-repos"])
logger = get_logger(__name__)


class ConnectRepoBody(BaseModel):
    github_id: int
    full_name: str
    default_branch: str = "main"
    owner_github_id: int
    owner_login: str
    owner_name: str | None = None
    owner_avatar_url: str | None = None


@router.get("/repos")
async def list_github_repos(auth: dict = Depends(require_auth)):
    """List the user's GitHub repos with their connection status."""
    pool = get_pool()
    async with pool.acquire() as conn:
        user_repo = UserRepository(conn)
        user = await user_repo.find_by_id(auth["sub"])
        if not user:
            raise NotFoundError("User not found")

        connected = await user_repo.list_connected_repos(str(user["id"]))
        connected_github_ids = {r["github_id"] for r in connected}

        github_repos = await list_user_repos(user["github_token"])

    result = [
        {
            "github_id": r["id"],
            "full_name": r["full_name"],
            "name": r["name"],
            "description": r.get("description"),
            "private": r["private"],
            "language": r.get("language"),
            "default_branch": r.get("default_branch", "main"),
            "owner_github_id": r["owner"]["id"],
            "owner_login": r["owner"]["login"],
            "owner_name": r["owner"].get("name"),
            "owner_avatar_url": r["owner"].get("avatar_url"),
            "connected": r["id"] in connected_github_ids,
        }
        for r in github_repos
    ]
    return ApiResponse(data=result)


@router.get("/connected-repos")
async def list_connected_repos(auth: dict = Depends(require_auth)):
    """List repos the user has already connected to DevPulse."""
    pool = get_pool()
    async with pool.acquire() as conn:
        user_repo = UserRepository(conn)
        user = await user_repo.find_by_id(auth["sub"])
        if not user:
            raise NotFoundError("User not found")
        connected = await user_repo.list_connected_repos(str(user["id"]))
    return ApiResponse(data=[dict(r) for r in connected])


@router.post("/repos/connect")
async def connect_repo(body: ConnectRepoBody, auth: dict = Depends(require_auth)):
    """Register a GitHub webhook on the repo and start tracking it."""
    settings = get_settings()
    pool = get_pool()

    async with pool.acquire() as conn:
        user_repo = UserRepository(conn)
        user = await user_repo.find_by_id(auth["sub"])
        if not user:
            raise NotFoundError("User not found")

        # Check if already connected (idempotent)
        repo_repo = RepositoryRepository(conn)
        existing = await repo_repo.find_by_full_name(body.full_name)
        if existing and existing["webhook_hook_id"]:
            await user_repo.link_org(str(user["id"]), str(existing["org_id"]))
            return ApiResponse(data={"repo_id": str(existing["id"]), "connected": True, "already_connected": True})

        # Create webhook on GitHub
        try:
            hook_id, webhook_secret = await create_webhook(
                user["github_token"],
                body.full_name,
                f"{settings.APP_URL}/webhooks/github",
            )
        except Exception as exc:
            logger.error("Failed to create GitHub webhook", repo=body.full_name, error=str(exc))
            raise AppError(f"Could not create webhook: {exc}", status_code=422, code="WEBHOOK_FAILED")

        # Upsert org with the per-repo webhook secret
        org_repo = OrganizationRepository(conn)
        org = await org_repo.upsert(
            github_id=body.owner_github_id,
            login=body.owner_login,
            webhook_secret=webhook_secret,
            name=body.owner_name,
            avatar_url=body.owner_avatar_url,
        )

        # Upsert repository with hook_id
        repo = await repo_repo.upsert_with_hook(
            org_id=str(org["id"]),
            github_id=body.github_id,
            name=body.full_name.split("/")[1],
            full_name=body.full_name,
            default_branch=body.default_branch,
            hook_id=hook_id,
        )

        # Link user → org for scoped access
        await user_repo.link_org(str(user["id"]), str(org["id"]))

    logger.info("Repo connected", repo=body.full_name, user=auth.get("login"))
    return ApiResponse(data={"repo_id": str(repo["id"]), "connected": True})


@router.delete("/repos/{repo_id}/disconnect")
async def disconnect_repo(repo_id: str, auth: dict = Depends(require_auth)):
    """Remove the GitHub webhook and stop tracking the repo."""
    pool = get_pool()
    async with pool.acquire() as conn:
        user_repo = UserRepository(conn)
        user = await user_repo.find_by_id(auth["sub"])
        if not user:
            raise NotFoundError("User not found")

        repo_repo = RepositoryRepository(conn)
        repo = await repo_repo.find_by_id(repo_id)
        if not repo:
            raise NotFoundError("Repo not found")

        if repo["webhook_hook_id"]:
            try:
                await delete_webhook(user["github_token"], repo["full_name"], repo["webhook_hook_id"])
            except Exception as exc:
                logger.warning("Failed to delete GitHub webhook", repo=repo["full_name"], error=str(exc))

        await repo_repo.clear_hook(repo_id)

    return ApiResponse(data={"disconnected": True})
