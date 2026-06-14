from fastapi import APIRouter, Depends
from app.database import get_pool
from app.middleware.auth import require_auth
from app.models.api import ApiResponse

router = APIRouter(prefix="/api/v1/me", tags=["attention"])


def _serialize(row) -> dict:
    out = {}
    for k, v in dict(row).items():
        if hasattr(v, "isoformat"):
            out[k] = v.isoformat()
        elif hasattr(v, "__str__") and not isinstance(v, (str, int, float, bool, type(None))):
            out[k] = str(v)
        else:
            out[k] = v
    return out


@router.get("/attention")
async def get_attention_items(auth: dict = Depends(require_auth)):
    """
    Returns three buckets of PRs that need the logged-in user's attention:
    - changes_requested: user's PRs where a reviewer requested changes
    - stale_mine: user's own PRs open 48h+ with no review yet
    - stale_team: any PR in user's connected repos open 48h+ (for team leads)
    """
    login = auth.get("login", "")
    user_id = auth.get("sub")
    pool = get_pool()

    async with pool.acquire() as conn:
        # PRs the user authored that have a changes_requested review
        changes_requested = await conn.fetch("""
            SELECT DISTINCT
                p.id, p.number, p.title, p.state, p.additions, p.deletions,
                p.health_score, p.github_created_at, p.first_review_at,
                r.full_name AS repo_full_name,
                d.login AS author_login, d.avatar_url AS author_avatar
            FROM pull_requests p
            JOIN repositories r ON r.id = p.repo_id
            JOIN developers d ON d.id = p.author_id
            JOIN pr_reviews rev ON rev.pr_id = p.id
            WHERE d.login = $1
              AND rev.state = 'changes_requested'
              AND p.state NOT IN ('merged', 'closed')
            ORDER BY p.github_created_at ASC
            LIMIT 20
        """, login)

        # User's own PRs open 48h+ with no first review (stuck in queue)
        stale_mine = await conn.fetch("""
            SELECT
                p.id, p.number, p.title, p.state, p.additions, p.deletions,
                p.health_score, p.github_created_at, p.first_review_at,
                r.full_name AS repo_full_name,
                d.login AS author_login, d.avatar_url AS author_avatar
            FROM pull_requests p
            JOIN repositories r ON r.id = p.repo_id
            JOIN developers d ON d.id = p.author_id
            WHERE d.login = $1
              AND p.state NOT IN ('merged', 'closed')
              AND p.is_draft = FALSE
              AND p.first_review_at IS NULL
              AND p.github_created_at < NOW() - INTERVAL '48 hours'
            ORDER BY p.github_created_at ASC
            LIMIT 20
        """, login)

        # Stale PRs in repos this user has connected (useful for team leads / seniors)
        stale_team = await conn.fetch("""
            SELECT
                p.id, p.number, p.title, p.state, p.additions, p.deletions,
                p.health_score, p.github_created_at, p.first_review_at,
                r.full_name AS repo_full_name,
                d.login AS author_login, d.avatar_url AS author_avatar
            FROM pull_requests p
            JOIN repositories r ON r.id = p.repo_id
            JOIN organizations o ON o.id = r.org_id
            JOIN user_organizations uo ON uo.org_id = o.id
            JOIN users u ON u.id = uo.user_id
            JOIN developers d ON d.id = p.author_id
            WHERE u.id = $1::uuid
              AND d.login != $2
              AND p.state NOT IN ('merged', 'closed')
              AND p.is_draft = FALSE
              AND p.github_updated_at < NOW() - INTERVAL '48 hours'
            ORDER BY p.github_updated_at ASC
            LIMIT 20
        """, user_id, login)

    return ApiResponse(data={
        "changes_requested": [_serialize(r) for r in changes_requested],
        "stale_mine": [_serialize(r) for r in stale_mine],
        "stale_team": [_serialize(r) for r in stale_team],
        "total": len(changes_requested) + len(stale_mine) + len(stale_team),
    })
