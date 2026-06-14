import asyncpg
from app.repositories.base import BaseRepository


class RepositoryRepository(BaseRepository):
    async def upsert(self, org_id: str, github_id: int, name: str, full_name: str, default_branch: str) -> asyncpg.Record:
        return await self._query_one(
            "repo.upsert",
            """
            INSERT INTO repositories (org_id, github_id, name, full_name, default_branch)
            VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT (github_id) DO UPDATE
                SET name = EXCLUDED.name,
                    full_name = EXCLUDED.full_name,
                    updated_at = NOW()
            RETURNING *
            """,
            org_id, github_id, name, full_name, default_branch,
        )

    async def find_by_id(self, repo_id: str) -> asyncpg.Record | None:
        return await self._query_one(
            "repo.findById",
            "SELECT * FROM repositories WHERE id = $1",
            repo_id,
        )

    async def find_by_full_name(self, full_name: str) -> asyncpg.Record | None:
        return await self._query_one(
            "repo.findByFullName",
            "SELECT * FROM repositories WHERE full_name = $1",
            full_name,
        )

    async def upsert_with_hook(self, org_id: str, github_id: int, name: str, full_name: str, default_branch: str, hook_id: int) -> asyncpg.Record:
        from uuid import UUID
        return await self._query_one(
            "repo.upsertWithHook",
            """
            INSERT INTO repositories (org_id, github_id, name, full_name, default_branch, webhook_hook_id)
            VALUES ($1, $2, $3, $4, $5, $6)
            ON CONFLICT (github_id) DO UPDATE SET
                name             = EXCLUDED.name,
                full_name        = EXCLUDED.full_name,
                webhook_hook_id  = EXCLUDED.webhook_hook_id,
                updated_at       = NOW()
            RETURNING *
            """,
            UUID(org_id), github_id, name, full_name, default_branch, hook_id,
        )

    async def clear_hook(self, repo_id: str) -> None:
        from uuid import UUID
        await self._execute(
            "repo.clearHook",
            "UPDATE repositories SET webhook_hook_id = NULL, updated_at = NOW() WHERE id = $1",
            UUID(repo_id),
        )
