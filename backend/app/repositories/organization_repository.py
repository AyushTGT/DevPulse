import asyncpg
from app.repositories.base import BaseRepository


class OrganizationRepository(BaseRepository):
    async def upsert(self, github_id: int, login: str, webhook_secret: str, name: str | None = None, avatar_url: str | None = None) -> asyncpg.Record:
        return await self._query_one(
            "org.upsert",
            """
            INSERT INTO organizations (github_id, login, name, avatar_url, webhook_secret)
            VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT (github_id) DO UPDATE
                SET login = EXCLUDED.login,
                    name = COALESCE(EXCLUDED.name, organizations.name),
                    updated_at = NOW()
            RETURNING *
            """,
            github_id, login, name, avatar_url, webhook_secret,
        )

    async def find_by_login(self, login: str) -> asyncpg.Record | None:
        return await self._query_one(
            "org.findByLogin",
            "SELECT * FROM organizations WHERE login = $1",
            login,
        )

    async def get_webhook_secret(self, login: str) -> str | None:
        row = await self._query_one(
            "org.getWebhookSecret",
            "SELECT webhook_secret FROM organizations WHERE login = $1",
            login,
        )
        return row["webhook_secret"] if row else None
