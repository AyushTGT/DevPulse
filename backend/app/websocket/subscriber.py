import asyncio
import json
import redis.asyncio as aioredis
from app.redis_client import get_cache_redis
from app.websocket.manager import manager
from app.observability.logger import get_logger

logger = get_logger(__name__)

_subscriber_task: asyncio.Task | None = None


async def start_subscriber() -> None:
    global _subscriber_task
    if _subscriber_task and not _subscriber_task.done():
        return
    _subscriber_task = asyncio.create_task(_run_subscriber())
    logger.info("Redis subscriber task started")


async def stop_subscriber() -> None:
    global _subscriber_task
    if _subscriber_task:
        _subscriber_task.cancel()
        try:
            await _subscriber_task
        except asyncio.CancelledError:
            pass
        _subscriber_task = None
    logger.info("Redis subscriber task stopped")


async def _run_subscriber() -> None:
    from app.config import get_settings
    settings = get_settings()
    # A subscribed connection cannot issue other commands — use a separate connection
    subscriber = aioredis.from_url(settings.REDIS_URL, decode_responses=True)
    try:
        pubsub = subscriber.pubsub()
        await pubsub.subscribe("devpulse:events")
        logger.info("Subscribed to devpulse:events")

        async for raw_message in pubsub.listen():
            if raw_message["type"] != "message":
                continue
            try:
                event = json.loads(raw_message["data"])
                await _dispatch(event)
            except Exception as exc:
                logger.warning("Error processing pub/sub message", error=str(exc))
    except asyncio.CancelledError:
        await pubsub.unsubscribe("devpulse:events")
        raise
    finally:
        await subscriber.aclose()


async def _dispatch(event: dict) -> None:
    repo_id = event.get("repo_id")
    if repo_id:
        await manager.broadcast_to_repo(repo_id, event)
    else:
        await manager.broadcast_all(event)
