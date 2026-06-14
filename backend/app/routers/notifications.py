from fastapi import APIRouter, Depends, Query
from app.database import get_pool
from app.repositories.notification_rule_repository import NotificationRuleRepository
from app.repositories.notification_log_repository import NotificationLogRepository
from app.middleware.auth import require_auth
from app.models.api import ApiResponse, Meta, CreateRuleRequest, UpdateRuleRequest
from app.utils.errors import NotFoundError

router = APIRouter(prefix="/api/v1/notifications")


@router.get("/rules")
async def list_rules(
    org_id: str = Query(...),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    _auth=Depends(require_auth),
):
    pool = get_pool()
    async with pool.acquire() as conn:
        repo = NotificationRuleRepository(conn)
        rows, total = await repo.list_by_org(org_id, limit=limit, offset=offset)
    data = [_serialize(dict(r)) for r in rows]
    return ApiResponse(data=data, meta=Meta(total=total, limit=limit, offset=offset))


@router.post("/rules", status_code=201)
async def create_rule(body: CreateRuleRequest, _auth=Depends(require_auth)):
    pool = get_pool()
    async with pool.acquire() as conn:
        repo = NotificationRuleRepository(conn)
        rule = await repo.create(
            repo_id=body.repo_id,
            org_id=body.org_id,
            name=body.name,
            event_type=body.event_type,
            channel=body.channel,
            config=body.config,
            destination=body.destination,
        )
    return ApiResponse(data=_serialize(dict(rule)))


@router.put("/rules/{rule_id}")
async def update_rule(rule_id: str, body: UpdateRuleRequest, _auth=Depends(require_auth)):
    pool = get_pool()
    async with pool.acquire() as conn:
        repo = NotificationRuleRepository(conn)
        existing = await repo.find_by_id(rule_id)
        if not existing:
            raise NotFoundError("Notification rule not found")
        updates = {k: v for k, v in body.model_dump(exclude_unset=True).items() if v is not None}
        rule = await repo.update(rule_id, **updates)
    return ApiResponse(data=_serialize(dict(rule)))


@router.delete("/rules/{rule_id}", status_code=204)
async def delete_rule(rule_id: str, _auth=Depends(require_auth)):
    pool = get_pool()
    async with pool.acquire() as conn:
        repo = NotificationRuleRepository(conn)
        existing = await repo.find_by_id(rule_id)
        if not existing:
            raise NotFoundError("Notification rule not found")
        await repo.delete(rule_id)


@router.get("/logs")
async def list_logs(limit: int = Query(50, ge=1, le=200), _auth=Depends(require_auth)):
    pool = get_pool()
    async with pool.acquire() as conn:
        log_repo = NotificationLogRepository(conn)
        rows = await log_repo.list_recent(limit=limit)
    data = [_serialize(dict(r)) for r in rows]
    return ApiResponse(data=data)


def _serialize(record: dict) -> dict:
    for k, v in record.items():
        if hasattr(v, "isoformat"):
            record[k] = v.isoformat()
        elif not isinstance(v, (str, int, float, bool, type(None), dict, list)):
            record[k] = str(v)
    return record
