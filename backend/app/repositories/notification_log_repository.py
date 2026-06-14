import asyncpg
from app.repositories.base import BaseRepository


class NotificationLogRepository(BaseRepository):
    async def find_by_dedup_key(self, dedup_key: str) -> asyncpg.Record | None:
        return await self._query_one(
            "notifLog.findByDedupKey",
            "SELECT id FROM notification_log WHERE dedup_key = $1",
            dedup_key,
        )

    async def create(self, rule_id: str, entity_type: str, entity_id: str,
                     channel: str, status: str, dedup_key: str,
                     error_message: str | None = None) -> asyncpg.Record:
        return await self._query_one(
            "notifLog.create",
            """
            INSERT INTO notification_log
                (rule_id, entity_type, entity_id, channel, status, error_message, dedup_key)
            VALUES ($1, $2, $3, $4::notification_channel, $5, $6, $7)
            RETURNING *
            """,
            rule_id, entity_type, entity_id, channel, status, error_message, dedup_key,
        )

    async def list_recent(self, limit: int = 50) -> list[asyncpg.Record]:
        return await self._query(
            "notifLog.listRecent",
            "SELECT * FROM notification_log ORDER BY sent_at DESC LIMIT $1",
            limit,
        )
