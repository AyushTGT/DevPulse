import aiosmtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from app.config import get_settings
from app.observability.logger import get_logger

logger = get_logger(__name__)


async def send_email_notification(destination: dict, payload: dict) -> None:
    to_address = destination.get("email")
    if not to_address:
        raise ValueError("Email destination missing email address")

    settings = get_settings()
    event_type = payload.get("event_type", "unknown")
    entity = payload.get("entity", {})

    subject = _build_subject(event_type, entity)
    html_body = _build_html(event_type, entity, payload)

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = settings.smtp_from
    msg["To"] = to_address
    msg.attach(MIMEText(html_body, "html"))

    await aiosmtplib.send(
        msg,
        hostname=settings.smtp_host,
        port=settings.smtp_port,
        username=settings.smtp_user or None,
        password=settings.smtp_password or None,
        use_tls=settings.smtp_port == 465,
        start_tls=settings.smtp_port == 587,
    )


def _build_subject(event_type: str, entity: dict) -> str:
    titles = {
        "pr_merged": "PR Merged",
        "pr_stale": "Stale PR Alert",
        "pr_review_requested": "Review Requested",
        "pr_approved": "PR Approved",
        "deployment_failed": "Deployment Failed",
        "review_overdue": "Review Overdue",
    }
    label = titles.get(event_type, event_type.replace("_", " ").title())
    pr_title = entity.get("title", "")
    return f"[DevPulse] {label}: {pr_title}" if pr_title else f"[DevPulse] {label}"


def _build_html(event_type: str, entity: dict, payload: dict) -> str:
    repo = payload.get("repo_full_name", "unknown")
    author = entity.get("author", "unknown")
    title = entity.get("title", "")
    url = entity.get("url", "#")
    subject = _build_subject(event_type, entity)

    link_html = f'<a href="{url}" style="background:#238636;color:#fff;padding:8px 16px;border-radius:6px;text-decoration:none;">View on GitHub</a>' if url != "#" else ""

    return f"""
<!DOCTYPE html>
<html>
<body style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px;">
  <h2 style="color:#1f2328;">{subject}</h2>
  <table style="width:100%;border-collapse:collapse;">
    <tr><td style="padding:8px;color:#57606a;width:120px;"><strong>Repository</strong></td><td style="padding:8px;">{repo}</td></tr>
    <tr><td style="padding:8px;color:#57606a;"><strong>Author</strong></td><td style="padding:8px;">{author}</td></tr>
    {"<tr><td style='padding:8px;color:#57606a;'><strong>PR</strong></td><td style='padding:8px;'>" + title + "</td></tr>" if title else ""}
  </table>
  <div style="margin-top:24px;">{link_html}</div>
  <hr style="margin-top:32px;border:none;border-top:1px solid #d0d7de;">
  <p style="color:#57606a;font-size:12px;">Sent by DevPulse &mdash; your engineering analytics platform.</p>
</body>
</html>
"""
