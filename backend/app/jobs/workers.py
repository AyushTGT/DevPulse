import json
from arq import cron
from arq.connections import RedisSettings
from app.config import get_settings
from app.database import init_pool, close_pool, get_pool
from app.redis_client import init_redis, close_redis, get_publisher_redis, get_arq_redis_settings
from app.repositories.webhook_event_repository import WebhookEventRepository
from app.jobs.processors.pull_request_processor import process_pull_request_event
from app.jobs.processors.push_processor import process_push_event
from app.jobs.processors.pr_review_processor import process_pr_review_event
from app.jobs.processors.deployment_processor import process_deployment_status_event
from app.jobs.cron import detect_stale_prs, send_weekly_digest
from app.observability.logger import get_logger
from app.observability.metrics import jobs_total, webhook_processing_duration

logger = get_logger(__name__)

_PROCESSOR_MAP = {
    "pull_request": process_pull_request_event,
    "push": process_push_event,
    "pull_request_review": process_pr_review_event,
    "deployment_status": process_deployment_status_event,
}


async def process_webhook(ctx, event_id: str, event_type: str, repo_full_name: str | None, request_id: str):
    pool = ctx["pool"]
    publisher = ctx.get("publisher")

    with webhook_processing_duration.labels(event_type=event_type, status="ok").time():
        async with pool.acquire() as conn:
            webhook_repo = WebhookEventRepository(conn)
            event = await webhook_repo.find_by_id(event_id)
            if not event:
                logger.warning("Webhook event not found", event_id=event_id)
                jobs_total.labels(queue="webhook", status="not_found").inc()
                return

            payload = event["payload"] if isinstance(event["payload"], dict) else json.loads(event["payload"])

        processor = _PROCESSOR_MAP.get(event_type)
        if processor:
            try:
                if event_type in ("pull_request", "pull_request_review", "deployment_status"):
                    await processor(pool, payload, publisher)
                else:
                    await processor(pool, payload)

                async with pool.acquire() as conn:
                    webhook_repo = WebhookEventRepository(conn)
                    await webhook_repo.mark_processed(event_id, "processed")

                jobs_total.labels(queue="webhook", status="success").inc()
                logger.info("Webhook processed", event_id=event_id, event_type=event_type, request_id=request_id)
            except Exception as exc:
                async with pool.acquire() as conn:
                    webhook_repo = WebhookEventRepository(conn)
                    await webhook_repo.mark_processed(event_id, "failed", str(exc))
                jobs_total.labels(queue="webhook", status="failed").inc()
                logger.error("Webhook processing failed", event_id=event_id, event_type=event_type, error=str(exc))
                raise
        else:
            async with pool.acquire() as conn:
                webhook_repo = WebhookEventRepository(conn)
                await webhook_repo.mark_processed(event_id, "processed")
            jobs_total.labels(queue="webhook", status="skipped").inc()
            logger.debug("No processor for event type", event_type=event_type)


async def process_notification(ctx, event_type: str, org_id: str, repo_id: str | None, entity_id: str, payload: dict):
    from app.services.notification_service import evaluate_and_dispatch
    pool = ctx["pool"]
    try:
        await evaluate_and_dispatch(pool, event_type, org_id, repo_id, entity_id, payload)
        jobs_total.labels(queue="notification", status="success").inc()
    except Exception as exc:
        jobs_total.labels(queue="notification", status="failed").inc()
        logger.error("Notification job failed", error=str(exc))
        raise


async def startup(ctx):
    settings = get_settings()
    await init_redis()
    await init_pool()
    ctx["pool"] = get_pool()
    ctx["publisher"] = get_publisher_redis()
    logger.info("arq worker started")


async def shutdown(ctx):
    await close_pool()
    await close_redis()
    logger.info("arq worker stopped")


class WorkerSettings:
    functions = [process_webhook, process_notification]
    cron_jobs = [
        cron(detect_stale_prs, hour={0, 6, 12, 18}, minute=0),
        cron(send_weekly_digest, weekday=0, hour=9, minute=0),
    ]
    on_startup = startup
    on_shutdown = shutdown
    redis_settings = get_arq_redis_settings()
    max_jobs = 10
    job_timeout = 300
    keep_result = 3600
    retry_jobs = True
    max_tries = 5
