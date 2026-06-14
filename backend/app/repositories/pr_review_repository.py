import asyncpg
from app.repositories.base import BaseRepository


class PRReviewRepository(BaseRepository):
    async def create(self, pr_id: str, reviewer_id: str, github_id: int,
                     state: str, body: str | None, submitted_at) -> asyncpg.Record:
        return await self._query_one(
            "prReview.create",
            """
            INSERT INTO pr_reviews (pr_id, reviewer_id, github_id, state, body, submitted_at)
            VALUES ($1, $2, $3, $4::review_state, $5, $6)
            ON CONFLICT (github_id) DO NOTHING
            RETURNING *
            """,
            pr_id, reviewer_id, github_id, state, body, submitted_at,
        )

    async def list_by_pr(self, pr_id: str) -> list[asyncpg.Record]:
        return await self._query(
            "prReview.listByPr",
            "SELECT * FROM pr_reviews WHERE pr_id = $1 ORDER BY submitted_at",
            pr_id,
        )
