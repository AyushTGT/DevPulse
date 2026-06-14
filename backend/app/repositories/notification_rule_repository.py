import json
import asyncpg
from app.repositories.base import BaseRepository


class NotificationRuleRepository(BaseRepository):
    async def list_by_org(self, org_id: str, limit: int = 20, offset: int = 0) -> tuple[list[asyncpg.Record], int]:
        count_row = await self._query_one(
            "notifRule.count",
            "SELECT COUNT(*) FROM notification_rules WHERE org_id = $1",
            org_id,
        )
        total = int(count_row["count"]) if count_row else 0
        rows = await self._query(
            "notifRule.listByOrg",
            "SELECT * FROM notification_rules WHERE org_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3",
            org_id, limit, offset,
        )
        return rows, total

    async def find_by_id(self, rule_id: str) -> asyncpg.Record | None:
        return await self._query_one(
            "notifRule.findById",
            "SELECT * FROM notification_rules WHERE id = $1",
            rule_id,
        )

    async def list_active_for_event(self, org_id: str, repo_id: str | None, event_type: str) -> list[asyncpg.Record]:
        return await self._query(
            "notifRule.listActiveForEvent",
            """
            SELECT * FROM notification_rules
            WHERE is_active = TRUE
              AND org_id = $1
              AND event_type = $2
              AND (repo_id = $3 OR repo_id IS NULL)
            """,
            org_id, event_type, repo_id,
        )

    async def find_active_by_repo(self, repo_id: str) -> list[asyncpg.Record]:
        return await self._query(
            "notifRule.findActiveByRepo",
            """
            SELECT * FROM notification_rules
            WHERE is_active = TRUE AND (repo_id = $1 OR repo_id IS NULL)
            """,
            repo_id,
        )

    async def create(self, repo_id: str | None, org_id: str, name: str,
                     event_type: str, channel: str, config: dict, destination: dict) -> asyncpg.Record:
        return await self._query_one(
            "notifRule.create",
            """
            INSERT INTO notification_rules (repo_id, org_id, name, event_type, channel, config, destination)
            VALUES ($1, $2, $3, $4, $5::notification_channel, $6, $7)
            RETURNING *
            """,
            repo_id, org_id, name, event_type, channel, json.dumps(config), json.dumps(destination),
        )

    async def update(self, rule_id: str, **fields) -> asyncpg.Record | None:
        set_clauses = ["updated_at = NOW()"]
        values: list = [rule_id]
        i = 2
        for key, val in fields.items():
            if val is not None:
                if key in ("config", "destination"):
                    set_clauses.append(f"{key} = ${i}")
                    values.append(json.dumps(val))
                else:
                    set_clauses.append(f"{key} = ${i}")
                    values.append(val)
                i += 1
        sql = f"UPDATE notification_rules SET {', '.join(set_clauses)} WHERE id = $1 RETURNING *"
        return await self._query_one("notifRule.update", sql, *values)

    async def delete(self, rule_id: str) -> None:
        await self._execute(
            "notifRule.delete",
            "DELETE FROM notification_rules WHERE id = $1",
            rule_id,
        )
