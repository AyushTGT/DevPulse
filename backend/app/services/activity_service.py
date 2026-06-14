from app.repositories.pull_request_repository import PullRequestRepository
from app.repositories.commit_repository import CommitRepository
from app.repositories.developer_repository import DeveloperRepository
from app.services.cache_service import CacheKeys, cache_get, cache_set
from app.observability.logger import get_logger

logger = get_logger(__name__)

WINDOW_MAP = {"1d": "1 day", "7d": "7 days", "30d": "30 days", "90d": "90 days"}


async def get_repo_activity(pool, repo_id: str, window: str = "7d") -> dict:
    cache_key = CacheKeys.repo_activity(repo_id, window)
    cached = await cache_get(cache_key)
    if cached:
        return cached

    interval = WINDOW_MAP.get(window, "7 days")

    async with pool.acquire() as conn:
        commit_row = await conn.fetchrow(
            """
            SELECT COUNT(*) AS total,
                   COUNT(DISTINCT author_id) AS active_devs
            FROM commits
            WHERE repo_id = $1 AND committed_at > NOW() - $2::interval
            """,
            repo_id, interval,
        )
        pr_row = await conn.fetchrow(
            """
            SELECT
                COUNT(*) FILTER (WHERE github_created_at > NOW() - $2::interval) AS opened,
                COUNT(*) FILTER (WHERE merged_at > NOW() - $2::interval) AS merged,
                AVG(cycle_time_seconds) FILTER (WHERE merged_at > NOW() - $2::interval) AS avg_cycle
            FROM pull_requests WHERE repo_id = $1
            """,
            repo_id, interval,
        )
        review_row = await conn.fetchrow(
            """
            SELECT COUNT(*) AS total FROM pr_reviews pr
            JOIN pull_requests p ON pr.pr_id = p.id
            WHERE p.repo_id = $1 AND pr.submitted_at > NOW() - $2::interval
            """,
            repo_id, interval,
        )
        top_rows = await conn.fetch(
            """
            SELECT d.id, d.login, d.avatar_url,
                   COUNT(DISTINCT c.id) AS commits,
                   COUNT(DISTINCT p.id) AS prs
            FROM developers d
            LEFT JOIN commits c ON c.author_id = d.id AND c.repo_id = $1 AND c.committed_at > NOW() - $2::interval
            LEFT JOIN pull_requests p ON p.author_id = d.id AND p.repo_id = $1 AND p.github_created_at > NOW() - $2::interval
            WHERE c.id IS NOT NULL OR p.id IS NOT NULL
            GROUP BY d.id, d.login, d.avatar_url
            ORDER BY commits DESC
            LIMIT 10
            """,
            repo_id, interval,
        )

    result = {
        "repo_id": repo_id,
        "window": window,
        "total_commits": int(commit_row["total"]) if commit_row else 0,
        "total_prs_opened": int(pr_row["opened"]) if pr_row else 0,
        "total_prs_merged": int(pr_row["merged"]) if pr_row else 0,
        "total_reviews": int(review_row["total"]) if review_row else 0,
        "active_developers": int(commit_row["active_devs"]) if commit_row else 0,
        "avg_cycle_time_seconds": float(pr_row["avg_cycle"]) if pr_row and pr_row["avg_cycle"] else None,
        "top_contributors": [
            {
                "developer_id": str(r["id"]),
                "login": r["login"],
                "avatar_url": r["avatar_url"],
                "commits": int(r["commits"]),
                "prs": int(r["prs"]),
            }
            for r in top_rows
        ],
    }

    await cache_set(cache_key, result, 300)
    return result


async def get_developer_stats(pool, developer_id: str, window: str = "30d") -> dict | None:
    cache_key = CacheKeys.dev_stats(developer_id, window)
    cached = await cache_get(cache_key)
    if cached:
        return cached

    interval = WINDOW_MAP.get(window, "30 days")

    async with pool.acquire() as conn:
        dev = await conn.fetchrow("SELECT * FROM developers WHERE id = $1", developer_id)
        if not dev:
            return None

        stats = await conn.fetchrow(
            """
            SELECT
                COUNT(DISTINCT c.id) AS commits_authored,
                COUNT(DISTINCT p.id) FILTER (WHERE p.github_created_at > NOW() - $2::interval) AS prs_opened,
                COUNT(DISTINCT p.id) FILTER (WHERE p.merged_at > NOW() - $2::interval) AS prs_merged,
                COUNT(DISTINCT r.id) AS reviews_given,
                AVG(p.cycle_time_seconds) FILTER (WHERE p.merged_at IS NOT NULL) AS avg_cycle,
                AVG(p.time_to_first_review) FILTER (WHERE p.time_to_first_review IS NOT NULL) AS avg_ttfr
            FROM developers d
            LEFT JOIN commits c ON c.author_id = d.id AND c.committed_at > NOW() - $2::interval
            LEFT JOIN pull_requests p ON p.author_id = d.id
            LEFT JOIN pr_reviews r ON r.reviewer_id = d.id AND r.submitted_at > NOW() - $2::interval
            WHERE d.id = $1
            GROUP BY d.id
            """,
            developer_id, interval,
        )

    result = {
        "developer_id": developer_id,
        "login": dev["login"],
        "name": dev["name"],
        "avatar_url": dev["avatar_url"],
        "prs_opened": int(stats["prs_opened"]) if stats and stats["prs_opened"] else 0,
        "prs_merged": int(stats["prs_merged"]) if stats and stats["prs_merged"] else 0,
        "reviews_given": int(stats["reviews_given"]) if stats and stats["reviews_given"] else 0,
        "commits_authored": int(stats["commits_authored"]) if stats and stats["commits_authored"] else 0,
        "avg_cycle_time_seconds": float(stats["avg_cycle"]) if stats and stats["avg_cycle"] else None,
        "avg_time_to_first_review_seconds": float(stats["avg_ttfr"]) if stats and stats["avg_ttfr"] else None,
    }

    await cache_set(cache_key, result, 120)
    return result
