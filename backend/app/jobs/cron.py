import json
from datetime import datetime, timezone
from app.observability.logger import get_logger

logger = get_logger(__name__)


async def detect_stale_prs(ctx):
    """Every 6h: find PRs with no activity >48h, fire pr_stale notifications + WebSocket."""
    pool = ctx["pool"]
    publisher = ctx.get("publisher")

    async with pool.acquire() as conn:
        stale = await conn.fetch("""
            SELECT p.id, p.number, p.title, p.repo_id, p.github_updated_at,
                   r.org_id, r.full_name AS repo_full_name
            FROM pull_requests p
            JOIN repositories r ON r.id = p.repo_id
            WHERE p.state NOT IN ('merged', 'closed')
              AND p.is_draft = FALSE
              AND p.github_updated_at < NOW() - INTERVAL '48 hours'
            ORDER BY p.github_updated_at ASC
        """)

    if not stale:
        logger.debug("No stale PRs found")
        return

    logger.info("Stale PRs detected", count=len(stale))

    from app.services.notification_service import evaluate_and_dispatch

    for pr in stale:
        repo_id = str(pr["repo_id"])
        pr_id = str(pr["id"])
        org_id = str(pr["org_id"])

        updated = pr["github_updated_at"]
        if updated.tzinfo is None:
            updated = updated.replace(tzinfo=timezone.utc)
        hours_stale = int((datetime.now(timezone.utc) - updated).total_seconds() / 3600)

        payload = {
            "event_type": "pr_stale",
            "repo_full_name": pr["repo_full_name"],
            "entity": {
                "title": pr["title"],
                "number": pr["number"],
            },
            "hours_stale": hours_stale,
        }

        await evaluate_and_dispatch(pool, "pr_stale", org_id, repo_id, pr_id, payload)

        if publisher:
            await publisher.publish("devpulse:events", json.dumps({
                "type": "pr:stale",
                "repo_id": repo_id,
                "pr_id": pr_id,
                "data": {
                    "number": pr["number"],
                    "title": pr["title"],
                    "hours_stale": hours_stale,
                },
            }))

    logger.info("Stale PR scan complete", count=len(stale))


async def send_weekly_digest(ctx):
    """Monday 9am UTC: email each user a 7-day engineering summary."""
    pool = ctx["pool"]
    from app.config import get_settings
    settings = get_settings()

    if not settings.SMTP_HOST:
        logger.info("Weekly digest skipped: SMTP not configured")
        return

    async with pool.acquire() as conn:
        users = await conn.fetch("""
            SELECT DISTINCT u.id, u.email, u.login, u.name
            FROM users u
            JOIN user_organizations uo ON uo.user_id = u.id
            WHERE u.email IS NOT NULL AND u.email != ''
        """)

    if not users:
        logger.info("Weekly digest: no users with email to notify")
        return

    import aiosmtplib
    from email.mime.multipart import MIMEMultipart
    from email.mime.text import MIMEText

    for user in users:
        try:
            async with pool.acquire() as conn:
                repos = await conn.fetch("""
                    SELECT r.id
                    FROM repositories r
                    JOIN organizations o ON o.id = r.org_id
                    JOIN user_organizations uo ON uo.org_id = o.id
                    WHERE uo.user_id = $1 AND r.webhook_hook_id IS NOT NULL
                """, user["id"])

                if not repos:
                    continue

                repo_ids = [r["id"] for r in repos]

                stats = await conn.fetchrow("""
                    SELECT
                        COUNT(DISTINCT p.id) FILTER (WHERE p.merged_at > NOW() - INTERVAL '7 days') AS prs_merged,
                        COUNT(DISTINCT p.id) FILTER (WHERE p.github_created_at > NOW() - INTERVAL '7 days') AS prs_opened,
                        COUNT(DISTINCT c.id) AS commits,
                        ROUND(AVG(p.cycle_time_seconds)
                            FILTER (WHERE p.merged_at > NOW() - INTERVAL '7 days' AND p.cycle_time_seconds IS NOT NULL)
                            / 3600.0, 1) AS avg_cycle_hours,
                        COUNT(DISTINCT p.id) FILTER (
                            WHERE p.state NOT IN ('merged', 'closed')
                              AND p.is_draft = FALSE
                              AND p.github_updated_at < NOW() - INTERVAL '48 hours'
                        ) AS stale_prs
                    FROM repositories r
                    LEFT JOIN pull_requests p ON p.repo_id = r.id
                    LEFT JOIN commits c ON c.repo_id = r.id
                        AND c.committed_at > NOW() - INTERVAL '7 days'
                    WHERE r.id = ANY($1::uuid[])
                """, repo_ids)

                top_dev = await conn.fetchrow("""
                    SELECT d.login, COUNT(DISTINCT c.id) AS commits
                    FROM developers d
                    JOIN commits c ON c.author_id = d.id
                    WHERE c.repo_id = ANY($1::uuid[])
                      AND c.committed_at > NOW() - INTERVAL '7 days'
                    GROUP BY d.id, d.login
                    ORDER BY commits DESC
                    LIMIT 1
                """, repo_ids)

            name = user["name"] or user["login"]
            prs_merged = int(stats["prs_merged"] or 0)
            prs_opened = int(stats["prs_opened"] or 0)
            commits = int(stats["commits"] or 0)
            avg_cycle = stats["avg_cycle_hours"]
            stale = int(stats["stale_prs"] or 0)
            top = top_dev["login"] if top_dev else "N/A"

            stale_note = (
                f"<tr><td style='padding:8px;color:#cf222e;'><strong>⚠ Stale PRs</strong></td>"
                f"<td style='padding:8px;color:#cf222e;'>{stale} PR(s) open 48h+ with no review</td></tr>"
            ) if stale > 0 else (
                f"<tr><td style='padding:8px;color:#1a7f37;'><strong>✅ Stale PRs</strong></td>"
                f"<td style='padding:8px;color:#1a7f37;'>None — great team velocity!</td></tr>"
            )

            html = f"""<!DOCTYPE html>
<html>
<body style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#f6f8fa;">
  <div style="background:#fff;border:1px solid #d0d7de;border-radius:8px;padding:24px;">
    <h2 style="color:#1f2328;margin:0 0 4px;">DevPulse Weekly Digest</h2>
    <p style="color:#57606a;margin:0 0 24px;">Engineering summary for the past 7 days, {name}.</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px;">
      <tr><td style="padding:8px;color:#57606a;width:160px;"><strong>PRs Merged</strong></td><td style="padding:8px;">{prs_merged}</td></tr>
      <tr><td style="padding:8px;color:#57606a;"><strong>PRs Opened</strong></td><td style="padding:8px;">{prs_opened}</td></tr>
      <tr><td style="padding:8px;color:#57606a;"><strong>Commits</strong></td><td style="padding:8px;">{commits}</td></tr>
      <tr><td style="padding:8px;color:#57606a;"><strong>Avg Cycle Time</strong></td><td style="padding:8px;">{f"{avg_cycle}h" if avg_cycle else "N/A"}</td></tr>
      <tr><td style="padding:8px;color:#57606a;"><strong>Top Contributor</strong></td><td style="padding:8px;">@{top}</td></tr>
      {stale_note}
    </table>
    <div style="margin-top:24px;">
      <a href="{settings.FRONTEND_URL}/dashboard"
         style="background:#0969da;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none;font-size:14px;">
        View Dashboard →
      </a>
    </div>
    <hr style="margin-top:32px;border:none;border-top:1px solid #d0d7de;">
    <p style="color:#57606a;font-size:12px;margin:8px 0 0;">
      Sent by DevPulse — real-time engineering analytics.
    </p>
  </div>
</body>
</html>"""

            msg = MIMEMultipart("alternative")
            msg["Subject"] = f"[DevPulse] Weekly Digest — {prs_merged} PRs merged this week"
            msg["From"] = settings.SMTP_FROM
            msg["To"] = user["email"]
            msg.attach(MIMEText(html, "html"))

            await aiosmtplib.send(
                msg,
                hostname=settings.SMTP_HOST,
                port=settings.SMTP_PORT,
                username=settings.SMTP_USER or None,
                password=settings.SMTP_PASS or None,
                use_tls=settings.SMTP_PORT == 465,
                start_tls=settings.SMTP_PORT == 587,
            )
            logger.info("Weekly digest sent", user=user["login"])

        except Exception as exc:
            logger.error("Weekly digest failed", user=user["login"], error=str(exc))
