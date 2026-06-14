from datetime import datetime
import asyncpg
from app.repositories.base import BaseRepository
from app.models.domain import PRState


class PullRequestRepository(BaseRepository):
    async def upsert(self, repo_id: str, author_id: str, github_id: int, number: int,
                     title: str, body: str | None, state: PRState, head_sha: str,
                     base_branch: str, head_branch: str, additions: int, deletions: int,
                     changed_files: int, github_created_at: datetime,
                     github_updated_at: datetime, is_draft: bool) -> asyncpg.Record:
        return await self._query_one(
            "pr.upsert",
            """
            INSERT INTO pull_requests
                (repo_id, author_id, github_id, number, title, body, state, head_sha,
                 base_branch, head_branch, additions, deletions, changed_files,
                 github_created_at, github_updated_at, is_draft)
            VALUES ($1,$2,$3,$4,$5,$6,$7::pr_state,$8,$9,$10,$11,$12,$13,$14,$15,$16)
            ON CONFLICT (repo_id, number) DO UPDATE SET
                title = EXCLUDED.title,
                state = EXCLUDED.state::pr_state,
                head_sha = EXCLUDED.head_sha,
                additions = EXCLUDED.additions,
                deletions = EXCLUDED.deletions,
                changed_files = EXCLUDED.changed_files,
                github_updated_at = EXCLUDED.github_updated_at,
                is_draft = EXCLUDED.is_draft,
                updated_at = NOW()
            RETURNING *
            """,
            repo_id, author_id, github_id, number, title, body, state.value,
            head_sha, base_branch, head_branch, additions, deletions, changed_files,
            github_created_at, github_updated_at, is_draft,
        )

    async def find_by_repo_and_number(self, repo_id: str, number: int) -> asyncpg.Record | None:
        return await self._query_one(
            "pr.findByRepoAndNumber",
            "SELECT * FROM pull_requests WHERE repo_id = $1 AND number = $2",
            repo_id, number,
        )

    async def find_by_id(self, pr_id: str) -> asyncpg.Record | None:
        return await self._query_one(
            "pr.findById",
            "SELECT * FROM pull_requests WHERE id = $1",
            pr_id,
        )

    async def update_state(self, pr_id: str, state: PRState, **fields) -> asyncpg.Record | None:
        set_clauses = ["state = $2::pr_state", "updated_at = NOW()"]
        values: list = [pr_id, state.value]
        i = 3
        for key, val in fields.items():
            if val is not None:
                set_clauses.append(f"{key} = ${i}")
                values.append(val)
                i += 1
        sql = f"UPDATE pull_requests SET {', '.join(set_clauses)} WHERE id = $1 RETURNING *"
        return await self._query_one("pr.updateState", sql, *values)

    async def list_by_repo(self, repo_id: str, state: str | None = None,
                           author_id: str | None = None, limit: int = 20,
                           offset: int = 0) -> tuple[list[asyncpg.Record], int]:
        conditions = ["repo_id = $1"]
        values: list = [repo_id]
        i = 2
        if state:
            conditions.append(f"state = ${i}::pr_state")
            values.append(state)
            i += 1
        if author_id:
            conditions.append(f"author_id = ${i}")
            values.append(author_id)
            i += 1

        where = " AND ".join(conditions)
        count_row = await self._query_one(
            "pr.count", f"SELECT COUNT(*) FROM pull_requests WHERE {where}", *values
        )
        total = int(count_row["count"]) if count_row else 0

        rows = await self._query(
            "pr.listByRepo",
            f"SELECT * FROM pull_requests WHERE {where} ORDER BY github_updated_at DESC LIMIT ${i} OFFSET ${i+1}",
            *values, limit, offset,
        )
        return rows, total

    async def create(self, repo_id: str, author_id: str, github_id: int, number: int,
                     title: str, body: str | None, state: str, head_sha: str,
                     base_branch: str, head_branch: str, additions: int, deletions: int,
                     changed_files: int, github_created_at, github_updated_at, is_draft: bool) -> asyncpg.Record:
        return await self._query_one(
            "pr.create",
            """
            INSERT INTO pull_requests
                (repo_id, author_id, github_id, number, title, body, state, head_sha,
                 base_branch, head_branch, additions, deletions, changed_files,
                 github_created_at, github_updated_at, is_draft)
            VALUES ($1,$2,$3,$4,$5,$6,$7::pr_state,$8,$9,$10,$11,$12,$13,$14,$15,$16)
            ON CONFLICT (repo_id, number) DO UPDATE SET
                title = EXCLUDED.title,
                state = EXCLUDED.state::pr_state,
                head_sha = EXCLUDED.head_sha,
                additions = EXCLUDED.additions,
                deletions = EXCLUDED.deletions,
                changed_files = EXCLUDED.changed_files,
                github_updated_at = EXCLUDED.github_updated_at,
                is_draft = EXCLUDED.is_draft,
                updated_at = NOW()
            RETURNING *
            """,
            repo_id, author_id, github_id, number, title, body, state,
            head_sha, base_branch, head_branch, additions, deletions, changed_files,
            github_created_at, github_updated_at, is_draft,
        )

    async def update(self, pr_id: str, fields: dict) -> asyncpg.Record | None:
        if not fields:
            return await self.find_by_id(pr_id)
        set_clauses = ["updated_at = NOW()"]
        values: list = [pr_id]
        i = 2
        for key, val in fields.items():
            if key == "state":
                set_clauses.append(f"state = ${i}::pr_state")
            else:
                set_clauses.append(f"{key} = ${i}")
            values.append(val)
            i += 1
        sql = f"UPDATE pull_requests SET {', '.join(set_clauses)} WHERE id = $1 RETURNING *"
        return await self._query_one("pr.update", sql, *values)

    async def find_stale(self, hours: int = 24) -> list[asyncpg.Record]:
        return await self._query(
            "pr.findStale",
            """
            SELECT * FROM pull_requests
            WHERE state NOT IN ('merged', 'closed')
              AND github_updated_at < NOW() - ($1 || ' hours')::interval
            """,
            str(hours),
        )
