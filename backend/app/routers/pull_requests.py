from fastapi import APIRouter, Depends, Query
from app.database import get_pool
from app.repositories.pull_request_repository import PullRequestRepository
from app.middleware.auth import require_auth
from app.models.api import ApiResponse, Meta
from app.utils.errors import NotFoundError

router = APIRouter(prefix="/api/v1")


@router.get("/repos/{repo_id}/prs")
async def list_prs(
    repo_id: str,
    state: str | None = Query(None),
    author_id: str | None = Query(None),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    _auth=Depends(require_auth),
):
    pool = get_pool()
    async with pool.acquire() as conn:
        pr_repo = PullRequestRepository(conn)
        rows, total = await pr_repo.list_by_repo(
            repo_id, state=state, author_id=author_id, limit=limit, offset=offset
        )

    data = [dict(r) for r in rows]
    for item in data:
        for k, v in item.items():
            if hasattr(v, "isoformat"):
                item[k] = v.isoformat()
            elif hasattr(v, "__str__") and not isinstance(v, (str, int, float, bool, type(None))):
                item[k] = str(v)

    return ApiResponse(data=data, meta=Meta(total=total, limit=limit, offset=offset))


@router.get("/repos/{repo_id}/prs/{pr_id}")
async def get_pr(repo_id: str, pr_id: str, _auth=Depends(require_auth)):
    pool = get_pool()
    async with pool.acquire() as conn:
        pr_repo = PullRequestRepository(conn)
        pr = await pr_repo.find_by_id(pr_id)
    if not pr or str(pr["repo_id"]) != repo_id:
        raise NotFoundError("Pull request not found")
    return ApiResponse(data=dict(pr))
