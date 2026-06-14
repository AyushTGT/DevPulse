from fastapi import APIRouter, Depends, Query
from app.database import get_pool
from app.repositories.developer_repository import DeveloperRepository
from app.middleware.auth import require_auth
from app.models.api import ApiResponse, Meta
from app.utils.errors import NotFoundError

router = APIRouter(prefix="/api/v1")


@router.get("/developers")
async def list_developers(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    _auth=Depends(require_auth),
):
    pool = get_pool()
    async with pool.acquire() as conn:
        count = await conn.fetchval("SELECT COUNT(*) FROM developers")
        rows = await conn.fetch(
            "SELECT id, login, name, avatar_url, created_at FROM developers ORDER BY login LIMIT $1 OFFSET $2",
            limit, offset,
        )

    data = [
        {
            "id": str(r["id"]),
            "login": r["login"],
            "name": r["name"],
            "avatar_url": r["avatar_url"],
            "created_at": r["created_at"].isoformat() if r["created_at"] else None,
        }
        for r in rows
    ]
    return ApiResponse(data=data, meta=Meta(total=count or 0, limit=limit, offset=offset))


@router.get("/developers/{developer_id}")
async def get_developer(developer_id: str, _auth=Depends(require_auth)):
    pool = get_pool()
    async with pool.acquire() as conn:
        dev_repo = DeveloperRepository(conn)
        dev = await dev_repo.find_by_id(developer_id)
    if not dev:
        raise NotFoundError("Developer not found")
    record = dict(dev)
    for k, v in record.items():
        if hasattr(v, "isoformat"):
            record[k] = v.isoformat()
        elif not isinstance(v, (str, int, float, bool, type(None), dict)):
            record[k] = str(v)
    return ApiResponse(data=record)
