import httpx
from app.observability.logger import get_logger

logger = get_logger(__name__)


async def send_webhook_notification(destination: dict, payload: dict) -> None:
    url = destination.get("url")
    if not url:
        raise ValueError("Webhook destination missing url")

    headers = destination.get("headers", {})
    headers.setdefault("Content-Type", "application/json")

    async with httpx.AsyncClient(timeout=5.0) as client:
        resp = await client.post(url, json=payload, headers=headers)
        resp.raise_for_status()
