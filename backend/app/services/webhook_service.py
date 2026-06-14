import json
from app.utils.crypto import verify_github_signature
from app.utils.errors import UnauthorizedError, ConflictError
from app.repositories.webhook_event_repository import WebhookEventRepository
from app.observability.logger import get_logger

logger = get_logger(__name__)


async def ingest_webhook_event(
    raw_body: bytes,
    signature: str | None,
    delivery_id: str | None,
    event_type: str | None,
    webhook_secret: str,
    webhook_repo: WebhookEventRepository,
    arq_pool,
    request_id: str,
) -> dict:
    if not verify_github_signature(raw_body, signature, webhook_secret):
        raise UnauthorizedError("Invalid webhook signature")

    if not delivery_id:
        raise UnauthorizedError("Missing X-GitHub-Delivery header")
    if not event_type:
        raise UnauthorizedError("Missing X-GitHub-Event header")

    existing = await webhook_repo.find_by_delivery_id(delivery_id)
    if existing:
        logger.debug("Duplicate webhook delivery", delivery_id=delivery_id, event_type=event_type)
        return {"accepted": True, "event_id": str(existing["id"]), "deduplicated": True}

    try:
        payload = json.loads(raw_body)
    except json.JSONDecodeError:
        raise ConflictError("Webhook payload is not valid JSON")

    repo_full_name = _extract_repo_full_name(payload)

    event = await webhook_repo.create(delivery_id, event_type, repo_full_name, payload)

    await arq_pool.enqueue_job(
        "process_webhook",
        str(event["id"]),
        event_type,
        repo_full_name,
        request_id,
        _job_id=f"webhook:{delivery_id}",
    )

    logger.info("Webhook event ingested", delivery_id=delivery_id, event_type=event_type)
    return {"accepted": True, "event_id": str(event["id"]), "deduplicated": False}


def _extract_repo_full_name(payload: dict) -> str | None:
    repo = payload.get("repository")
    if isinstance(repo, dict):
        return repo.get("full_name")
    return None
