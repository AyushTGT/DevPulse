from fastapi import APIRouter, Depends, Query
from app.database import get_pool
from app.services.activity_service import get_repo_activity, get_developer_stats
from app.middleware.auth import require_auth
from app.models.api import ApiResponse
from app.utils.errors import NotFoundError

router = APIRouter(prefix="/api/v1")


@router.get("/repos/{repo_id}/activity")
async def repo_activity(
    repo_id: str,
    window: str = Query("7d", pattern="^(1d|7d|30d|90d)$"),
    _auth=Depends(require_auth),
):
    pool = get_pool()
    data = await get_repo_activity(pool, repo_id, window)
    return ApiResponse(data=data)


@router.get("/developers/{developer_id}/stats")
async def developer_stats(
    developer_id: str,
    window: str = Query("30d", pattern="^(1d|7d|30d|90d)$"),
    _auth=Depends(require_auth),
):
    pool = get_pool()
    data = await get_developer_stats(pool, developer_id, window)
    if data is None:
        raise NotFoundError("Developer not found")
    return ApiResponse(data=data)
