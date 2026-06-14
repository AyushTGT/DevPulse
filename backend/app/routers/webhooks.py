import json
import uuid
from fastapi import APIRouter, Request, Header
from app.database import get_pool
from app.redis_client import get_arq_pool
from app.repositories.webhook_event_repository import WebhookEventRepository
from app.repositories.organization_repository import OrganizationRepository
from app.services.webhook_service import ingest_webhook_event
from app.config import get_settings
from app.observability.logger import get_logger

router = APIRouter()
logger = get_logger(__name__)


@router.post("/webhooks/github")
async def github_webhook(
    request: Request,
    x_hub_signature_256: str | None = Header(None),
    x_github_delivery: str | None = Header(None),
    x_github_event: str | None = Header(None),
):
    raw_body = await request.body()
    settings = get_settings()
    request_id = str(uuid.uuid4())
    pool = get_pool()

    # Per-org secret lookup: extract org login from raw body BEFORE verification.
    # We only use this to find which secret to verify against — the HMAC check
    # itself ensures we never trust the payload until it passes.
    webhook_secret = settings.github_webhook_secret
    try:
        body_json = json.loads(raw_body)
        org_login = body_json.get("repository", {}).get("owner", {}).get("login")
        if org_login:
            async with pool.acquire() as conn:
                org_repo = OrganizationRepository(conn)
                per_org_secret = await org_repo.get_webhook_secret(org_login)
                if per_org_secret:
                    webhook_secret = per_org_secret
    except Exception:
        pass

    arq_pool = get_arq_pool()
    async with pool.acquire() as conn:
        webhook_repo = WebhookEventRepository(conn)
        result = await ingest_webhook_event(
            raw_body=raw_body,
            signature=x_hub_signature_256,
            delivery_id=x_github_delivery,
            event_type=x_github_event,
            webhook_secret=webhook_secret,
            webhook_repo=webhook_repo,
            arq_pool=arq_pool,
            request_id=request_id,
        )

    return result
