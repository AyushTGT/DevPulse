from fastapi import APIRouter, Depends, Query
from fastapi.responses import PlainTextResponse
from prometheus_client import generate_latest, CONTENT_TYPE_LATEST
from app.database import get_pool
from app.middleware.auth import require_auth
from app.models.api import ApiResponse
from app.observability.metrics import registry
from app.observability.logger import get_logger

router = APIRouter()
logger = get_logger(__name__)


@router.get("/metrics", response_class=PlainTextResponse)
async def prometheus_metrics():
    return PlainTextResponse(generate_latest(registry), media_type=CONTENT_TYPE_LATEST)


@router.get("/api/v1/repos/{repo_id}/metrics")
async def repo_metrics(
    repo_id: str,
    window: str = Query("30d", pattern="^(1d|7d|30d|90d)$"),
    _auth=Depends(require_auth),
):
    pool = get_pool()
    interval_map = {"1d": "1 day", "7d": "7 days", "30d": "30 days", "90d": "90 days"}
    interval = interval_map.get(window, "30 days")

    async with pool.acquire() as conn:
        cycle_row = await conn.fetchrow(
            """
            SELECT
                AVG(cycle_time_seconds) AS avg_cycle,
                PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY cycle_time_seconds) AS p50_cycle,
                PERCENTILE_CONT(0.9) WITHIN GROUP (ORDER BY cycle_time_seconds) AS p90_cycle,
                COUNT(*) AS merged_count
            FROM pull_requests
            WHERE repo_id = $1
              AND merged_at > NOW() - $2::interval
              AND cycle_time_seconds IS NOT NULL
            """,
            repo_id, interval,
        )
        review_row = await conn.fetchrow(
            """
            SELECT
                COUNT(DISTINCT p.id) AS prs_with_review,
                COUNT(DISTINCT p.id) FILTER (WHERE r.id IS NULL) AS prs_without_review
            FROM pull_requests p
            LEFT JOIN pr_reviews r ON r.pr_id = p.id
            WHERE p.repo_id = $1 AND p.github_created_at > NOW() - $2::interval
            """,
            repo_id, interval,
        )
        deploy_row = await conn.fetchrow(
            """
            SELECT
                COUNT(*) FILTER (WHERE state = 'success') AS successful,
                COUNT(*) FILTER (WHERE state IN ('failure', 'error')) AS failed,
                COUNT(*) AS total
            FROM deployments
            WHERE repo_id = $1 AND created_at > NOW() - $2::interval
            """,
            repo_id, interval,
        )

    prs_with_review = int(review_row["prs_with_review"]) if review_row else 0
    prs_without_review = int(review_row["prs_without_review"]) if review_row else 0
    total_prs = prs_with_review + prs_without_review
    review_coverage = round(prs_with_review / total_prs, 3) if total_prs > 0 else None

    deploy_total = int(deploy_row["total"]) if deploy_row else 0
    deploy_success = int(deploy_row["successful"]) if deploy_row else 0
    deploy_success_rate = round(deploy_success / deploy_total, 3) if deploy_total > 0 else None

    data = {
        "repo_id": repo_id,
        "window": window,
        "cycle_time": {
            "avg_seconds": float(cycle_row["avg_cycle"]) if cycle_row and cycle_row["avg_cycle"] else None,
            "p50_seconds": float(cycle_row["p50_cycle"]) if cycle_row and cycle_row["p50_cycle"] else None,
            "p90_seconds": float(cycle_row["p90_cycle"]) if cycle_row and cycle_row["p90_cycle"] else None,
            "merged_prs": int(cycle_row["merged_count"]) if cycle_row else 0,
        },
        "review_coverage": review_coverage,
        "deployments": {
            "total": deploy_total,
            "successful": deploy_success,
            "failed": int(deploy_row["failed"]) if deploy_row else 0,
            "success_rate": deploy_success_rate,
        },
    }
    return ApiResponse(data=data)
