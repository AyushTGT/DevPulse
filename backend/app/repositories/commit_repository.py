from datetime import datetime
import asyncpg
from app.repositories.base import BaseRepository


class CommitRepository(BaseRepository):
    async def upsert(self, repo_id: str, sha: str, message: str, committed_at: datetime,
                     author_id: str | None = None, additions: int = 0,
                     deletions: int = 0, files_changed: int = 0) -> asyncpg.Record:
        return await self._query_one(
            "commit.upsert",
            """
            INSERT INTO commits (repo_id, author_id, sha, message, additions, deletions, files_changed, committed_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            ON CONFLICT (repo_id, sha) DO NOTHING
            RETURNING *
            """,
            repo_id, author_id, sha, message, additions, deletions, files_changed, committed_at,
        )
