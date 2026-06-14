import asyncpg
from app.repositories.base import BaseRepository


class DeveloperRepository(BaseRepository):
    async def upsert(self, github_id: int, login: str, name: str | None = None, email: str | None = None, avatar_url: str | None = None) -> asyncpg.Record:
        return await self._query_one(
            "developer.upsert",
            """
            INSERT INTO developers (github_id, login, name, email, avatar_url)
            VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT (github_id) DO UPDATE
                SET login = EXCLUDED.login,
                    name = COALESCE(EXCLUDED.name, developers.name),
                    email = COALESCE(EXCLUDED.email, developers.email),
                    updated_at = NOW()
            RETURNING *
            """,
            github_id, login, name, email, avatar_url,
        )

    async def find_by_github_id(self, github_id: int) -> asyncpg.Record | None:
        return await self._query_one(
            "developer.findByGithubId",
            "SELECT * FROM developers WHERE github_id = $1",
            github_id,
        )

    async def find_by_login(self, login: str) -> asyncpg.Record | None:
        return await self._query_one(
            "developer.findByLogin",
            "SELECT * FROM developers WHERE login = $1",
            login,
        )

    async def find_by_id(self, developer_id: str) -> asyncpg.Record | None:
        return await self._query_one(
            "developer.findById",
            "SELECT * FROM developers WHERE id = $1",
            developer_id,
        )
