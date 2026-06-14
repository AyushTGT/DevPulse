from datetime import date
from app.repositories.notification_rule_repository import NotificationRuleRepository
from app.repositories.notification_log_repository import NotificationLogRepository
from app.services.notification_channels.slack_channel import send_slack_notification
from app.services.notification_channels.email_channel import send_email_notification
from app.services.notification_channels.webhook_channel import send_webhook_notification
from app.observability.metrics import notifications_total
from app.observability.logger import get_logger

logger = get_logger(__name__)

_CHANNEL_HANDLERS = {
    "slack": send_slack_notification,
    "email": send_email_notification,
    "webhook": send_webhook_notification,
}


async def evaluate_and_dispatch(
    pool,
    event_type: str,
    org_id: str,
    repo_id: str | None,
    entity_id: str,
    payload: dict,
) -> None:
    async with pool.acquire() as conn:
        rule_repo = NotificationRuleRepository(conn)
        log_repo = NotificationLogRepository(conn)

        rules = await rule_repo.list_active_for_event(org_id, repo_id, event_type)

        for rule in rules:
            rule_id = str(rule["id"])
            today = date.today().isoformat()
            dedup_key = f"{rule_id}:{entity_id}:{today}"

            existing = await log_repo.find_by_dedup_key(dedup_key)
            if existing:
                logger.debug("Notification suppressed by dedup", rule_id=rule_id, entity_id=entity_id)
                continue

            channel = rule["channel"]
            destination = rule["destination"]
            handler = _CHANNEL_HANDLERS.get(channel)
            if not handler:
                logger.warning("Unknown notification channel", channel=channel)
                continue

            try:
                await handler(destination, payload)
                await log_repo.create(
                    rule_id=rule_id,
                    entity_type="pull_request",
                    entity_id=entity_id,
                    channel=channel,
                    status="sent",
                    dedup_key=dedup_key,
                )
                notifications_total.labels(channel=channel, status="sent").inc()
                logger.info("Notification sent", rule_id=rule_id, channel=channel, entity_id=entity_id)
            except Exception as exc:
                await log_repo.create(
                    rule_id=rule_id,
                    entity_type="pull_request",
                    entity_id=entity_id,
                    channel=channel,
                    status="failed",
                    dedup_key=dedup_key,
                    error_message=str(exc),
                )
                notifications_total.labels(channel=channel, status="failed").inc()
                logger.error("Notification failed", rule_id=rule_id, channel=channel, error=str(exc))
