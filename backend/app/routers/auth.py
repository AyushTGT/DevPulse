from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, Query
from fastapi.responses import RedirectResponse
from jose import jwt

from app.config import get_settings
from app.database import get_pool
from app.middleware.auth import require_auth
from app.models.api import ApiResponse
from app.repositories.user_repository import UserRepository
from app.services.github_api_service import exchange_code_for_token, get_github_user
from app.observability.logger import get_logger
from app.utils.errors import NotFoundError

router = APIRouter(prefix="/auth", tags=["auth"])
logger = get_logger(__name__)


def issue_jwt(user_id: str, login: str) -> str:
    settings = get_settings()
    return jwt.encode(
        {"sub": user_id, "login": login, "exp": datetime.utcnow() + timedelta(days=30)},
        settings.JWT_SECRET,
        algorithm="HS256",
    )


@router.get("/github")
async def github_login():
    settings = get_settings()
    url = (
        f"https://github.com/login/oauth/authorize"
        f"?client_id={settings.GITHUB_CLIENT_ID}"
        f"&scope=repo,admin:repo_hook,read:org"
        f"&redirect_uri={settings.APP_URL}/auth/github/callback"
    )
    return RedirectResponse(url)


@router.get("/github/callback")
async def github_callback(code: str = Query(...)):
    settings = get_settings()
    try:
        access_token = await exchange_code_for_token(
            settings.GITHUB_CLIENT_ID,
            settings.GITHUB_CLIENT_SECRET,
            code,
        )
        github_user = await get_github_user(access_token)
    except Exception as exc:
        logger.error("OAuth failed", error=str(exc))
        return RedirectResponse(f"{settings.FRONTEND_URL}/login?error=oauth_failed")

    pool = get_pool()
    async with pool.acquire() as conn:
        user_repo = UserRepository(conn)
        user = await user_repo.upsert(
            github_id=github_user["id"],
            login=github_user["login"],
            name=github_user.get("name"),
            email=github_user.get("email"),
            avatar_url=github_user.get("avatar_url"),
            github_token=access_token,
        )

    token = issue_jwt(str(user["id"]), user["login"])
    logger.info("User authenticated via GitHub OAuth", login=user["login"])
    return RedirectResponse(f"{settings.FRONTEND_URL}/auth/callback?token={token}")


@router.get("/me")
async def get_current_user(auth: dict = Depends(require_auth)):
    pool = get_pool()
    async with pool.acquire() as conn:
        user_repo = UserRepository(conn)
        user = await user_repo.find_by_id(auth["sub"])
        if not user:
            raise NotFoundError("User not found")
        return ApiResponse(data={
            "id": str(user["id"]),
            "login": user["login"],
            "name": user["name"],
            "email": user["email"],
            "avatar_url": user["avatar_url"],
        })
