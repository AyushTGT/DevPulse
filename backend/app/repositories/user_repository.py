import asyncpg
from uuid import UUID
from app.repositories.base import BaseRepository


class UserRepository(BaseRepository):
    async def upsert(self, github_id: int, login: str, name: str | None, email: str | None, avatar_url: str | None, github_token: str) -> asyncpg.Record:
        return await self._query_one(
            "user.upsert",
            """
            INSERT INTO users (github_id, login, name, email, avatar_url, github_token)
            VALUES ($1, $2, $3, $4, $5, $6)
            ON CONFLICT (github_id) DO UPDATE SET
                login        = EXCLUDED.login,
                name         = COALESCE(EXCLUDED.name, users.name),
                email        = COALESCE(EXCLUDED.email, users.email),
                avatar_url   = COALESCE(EXCLUDED.avatar_url, users.avatar_url),
                github_token = EXCLUDED.github_token,
                updated_at   = NOW()
            RETURNING *
            """,
            github_id, login, name, email, avatar_url, github_token,
        )

    async def find_by_id(self, user_id: str) -> asyncpg.Record | None:
        return await self._query_one(
            "user.findById",
            "SELECT * FROM users WHERE id = $1",
            UUID(user_id),
        )

    async def find_by_github_id(self, github_id: int) -> asyncpg.Record | None:
        return await self._query_one(
            "user.findByGithubId",
            "SELECT * FROM users WHERE github_id = $1",
            github_id,
        )

    async def link_org(self, user_id: str, org_id: str) -> None:
        await self._execute(
            "user.linkOrg",
            "INSERT INTO user_organizations (user_id, org_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
            UUID(user_id), UUID(org_id),
        )

    async def list_connected_repos(self, user_id: str) -> list[asyncpg.Record]:
        return await self._query_all(
            "user.listConnectedRepos",
            """
            SELECT r.id, r.github_id, r.name, r.full_name, r.default_branch, r.is_active,
                   r.webhook_hook_id, r.created_at, o.login as org_login
            FROM repositories r
            JOIN organizations o ON o.id = r.org_id
            JOIN user_organizations uo ON uo.org_id = o.id
            WHERE uo.user_id = $1 AND r.webhook_hook_id IS NOT NULL
            ORDER BY r.created_at DESC
            """,
            UUID(user_id),
        )
