from fastapi import APIRouter, Depends, Query
from app.database import get_pool
from app.middleware.auth import require_auth
from app.models.api import ApiResponse
from app.services.cache_service import CacheKeys, cache_get, cache_set

router = APIRouter(prefix="/api/v1", tags=["dora"])

WINDOW_INTERVALS = {"7d": "7 days", "30d": "30 days", "90d": "90 days"}

# DORA performance tier thresholds
_DEPLOY_FREQ_TIERS = [
    (7.0, "elite"),    # ≥7/week = multiple times per day
    (1.0, "high"),     # ≥1/week
    (0.25, "medium"),  # ≥1/month
]
_LEAD_TIME_TIERS = [
    (None, 86400, "elite"),     # < 1 day
    (None, 604800, "high"),     # < 1 week
    (None, 2592000, "medium"),  # < 1 month
]
_CFR_TIERS = [
    (5.0, "elite"),
    (10.0, "high"),
    (15.0, "medium"),
]
_MTTR_TIERS = [
    (3600, "elite"),    # < 1 hour
    (86400, "high"),    # < 1 day
    (604800, "medium"), # < 1 week
]


def _deploy_tier(deploys_per_week: float | None) -> str:
    if deploys_per_week is None:
        return "low"
    for threshold, tier in _DEPLOY_FREQ_TIERS:
        if deploys_per_week >= threshold:
            return tier
    return "low"


def _cfr_tier(pct: float | None) -> str:
    if pct is None:
        return "low"
    for threshold, tier in _CFR_TIERS:
        if pct <= threshold:
            return tier
    return "low"


def _seconds_tier(seconds: float | None, tiers: list) -> str:
    if seconds is None:
        return "low"
    for _, threshold, tier in tiers:
        if seconds < threshold:
            return tier
    return "low"


@router.get("/repos/{repo_id}/dora")
async def get_dora_metrics(
    repo_id: str,
    window: str = Query("30d", pattern="^(7d|30d|90d)$"),
    _auth=Depends(require_auth),
):
    cache_key = f"dora:{repo_id}:{window}"
    cached = await cache_get(cache_key)
    if cached:
        return ApiResponse(data=cached)

    interval = WINDOW_INTERVALS.get(window, "30 days")
    weeks = {"7d": 1.0, "30d": 4.33, "90d": 13.0}[window]
    pool = get_pool()

    async with pool.acquire() as conn:
        deploy_row = await conn.fetchrow("""
            SELECT
                COUNT(*) AS total,
                COUNT(*) FILTER (WHERE state = 'success') AS successful,
                COUNT(*) FILTER (WHERE state IN ('failure', 'error')) AS failed
            FROM deployments
            WHERE repo_id = $1::uuid
              AND deployed_at > NOW() - $2::interval
        """, repo_id, interval)

        lead_row = await conn.fetchrow("""
            SELECT
                AVG(cycle_time_seconds) AS avg_seconds,
                PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY cycle_time_seconds) AS p50_seconds,
                PERCENTILE_CONT(0.9) WITHIN GROUP (ORDER BY cycle_time_seconds) AS p90_seconds
            FROM pull_requests
            WHERE repo_id = $1::uuid
              AND merged_at > NOW() - $2::interval
              AND cycle_time_seconds IS NOT NULL
        """, repo_id, interval)

        mttr_row = await conn.fetchrow("""
            WITH ordered AS (
                SELECT
                    deployed_at,
                    state,
                    LEAD(deployed_at) OVER (PARTITION BY environment ORDER BY deployed_at) AS next_deployed_at,
                    LEAD(state)       OVER (PARTITION BY environment ORDER BY deployed_at) AS next_state
                FROM deployments
                WHERE repo_id = $1::uuid
                  AND deployed_at > NOW() - $2::interval
            )
            SELECT AVG(EXTRACT(EPOCH FROM (next_deployed_at - deployed_at))) AS mttr_seconds
            FROM ordered
            WHERE state IN ('failure', 'error') AND next_state = 'success'
        """, repo_id, interval)

    total = int(deploy_row["total"] or 0)
    successful = int(deploy_row["successful"] or 0)
    failed = int(deploy_row["failed"] or 0)
    deploys_per_week = round(total / weeks, 2) if total > 0 else 0.0
    cfr_pct = round(failed * 100.0 / total, 1) if total > 0 else None
    lead_avg = float(lead_row["avg_seconds"]) if lead_row and lead_row["avg_seconds"] else None
    lead_p50 = float(lead_row["p50_seconds"]) if lead_row and lead_row["p50_seconds"] else None
    lead_p90 = float(lead_row["p90_seconds"]) if lead_row and lead_row["p90_seconds"] else None
    mttr = float(mttr_row["mttr_seconds"]) if mttr_row and mttr_row["mttr_seconds"] else None

    result = {
        "repo_id": repo_id,
        "window": window,
        "deploy_frequency": {
            "total_deploys": total,
            "successful_deploys": successful,
            "failed_deploys": failed,
            "deploys_per_week": deploys_per_week,
            "tier": _deploy_tier(deploys_per_week),
        },
        "lead_time": {
            "avg_seconds": lead_avg,
            "p50_seconds": lead_p50,
            "p90_seconds": lead_p90,
            "tier": _seconds_tier(lead_avg, _LEAD_TIME_TIERS),
        },
        "change_failure_rate": {
            "total_deploys": total,
            "failed_deploys": failed,
            "rate_pct": cfr_pct,
            "tier": _cfr_tier(cfr_pct),
        },
        "mttr": {
            "seconds": mttr,
            "tier": _seconds_tier(mttr, _MTTR_TIERS),
        },
    }

    await cache_set(cache_key, result, 300)
    return ApiResponse(data=result)
