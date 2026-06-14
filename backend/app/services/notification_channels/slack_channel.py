import httpx
from app.observability.logger import get_logger

logger = get_logger(__name__)


async def send_slack_notification(destination: dict, payload: dict) -> None:
    webhook_url = destination.get("webhook_url")
    if not webhook_url:
        raise ValueError("Slack destination missing webhook_url")

    event_type = payload.get("event_type", "unknown")
    entity = payload.get("entity", {})

    blocks = _build_blocks(event_type, entity, payload)

    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post(webhook_url, json={"blocks": blocks})
        resp.raise_for_status()


def _build_blocks(event_type: str, entity: dict, payload: dict) -> list:
    title_map = {
        "pr_merged": "Pull Request Merged",
        "pr_stale": "Stale Pull Request",
        "pr_review_requested": "Review Requested",
        "pr_approved": "Pull Request Approved",
        "deployment_failed": "Deployment Failed",
        "review_overdue": "Review Overdue",
    }
    title = title_map.get(event_type, event_type.replace("_", " ").title())
    icon = ":merged:" if event_type == "pr_merged" else (":warning:" if "fail" in event_type or "stale" in event_type else ":bell:")

    blocks = [
        {
            "type": "header",
            "text": {"type": "plain_text", "text": f"{icon} {title}"},
        },
        {
            "type": "section",
            "fields": [
                {"type": "mrkdwn", "text": f"*Repo:*\n{payload.get('repo_full_name', 'unknown')}"},
                {"type": "mrkdwn", "text": f"*Author:*\n{entity.get('author', 'unknown')}"},
            ],
        },
    ]

    if entity.get("title"):
        blocks.append({
            "type": "section",
            "text": {"type": "mrkdwn", "text": f"*{entity['title']}*"},
        })

    if entity.get("url"):
        blocks.append({
            "type": "actions",
            "elements": [
                {
                    "type": "button",
                    "text": {"type": "plain_text", "text": "View on GitHub"},
                    "url": entity["url"],
                    "style": "primary",
                }
            ],
        })

    return blocks
