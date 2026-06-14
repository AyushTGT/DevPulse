import asyncpg
from app.repositories.base import BaseRepository


class DeploymentRepository(BaseRepository):
    async def upsert(self, repo_id: str, deployer_id: str | None, github_id: int,
                     environment: str, state: str, sha: str, ref: str,
                     description: str | None, deployed_at) -> asyncpg.Record:
        return await self._query_one(
            "deployment.upsert",
            """
            INSERT INTO deployments (repo_id, deployer_id, github_id, environment, state, sha, ref, description, deployed_at)
            VALUES ($1, $2, $3, $4, $5::deployment_state, $6, $7, $8, $9)
            ON CONFLICT (github_id) DO UPDATE SET
                state = EXCLUDED.state::deployment_state,
                deployed_at = COALESCE(EXCLUDED.deployed_at, deployments.deployed_at),
                updated_at = NOW()
            RETURNING *
            """,
            repo_id, deployer_id, github_id, environment, state, sha, ref, description, deployed_at,
        )

    async def list_by_repo(self, repo_id: str, limit: int = 20) -> list[asyncpg.Record]:
        return await self._query(
            "deployment.listByRepo",
            "SELECT * FROM deployments WHERE repo_id = $1 ORDER BY created_at DESC LIMIT $2",
            repo_id, limit,
        )
