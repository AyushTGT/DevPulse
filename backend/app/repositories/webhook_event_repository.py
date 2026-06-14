import json
from uuid import UUID
import asyncpg
from app.repositories.base import BaseRepository


class WebhookEventRepository(BaseRepository):
    async def find_by_delivery_id(self, delivery_id: str) -> asyncpg.Record | None:
        return await self._query_one(
            "webhookEvent.findByDeliveryId",
            "SELECT id, delivery_id, event_type FROM webhook_events WHERE delivery_id = $1",
            delivery_id,
        )

    async def create(self, delivery_id: str, event_type: str, repo_full_name: str | None, payload: dict) -> asyncpg.Record:
        row = await self._query_one(
            "webhookEvent.create",
            """
            INSERT INTO webhook_events (delivery_id, event_type, repo_full_name, payload)
            VALUES ($1, $2, $3, $4)
            RETURNING id, delivery_id, event_type, processing_status, created_at
            """,
            delivery_id, event_type, repo_full_name, json.dumps(payload),
        )
        return row

    async def mark_processed(self, event_id: str, status: str, error_message: str | None = None) -> None:
        await self._execute(
            "webhookEvent.markProcessed",
            """
            UPDATE webhook_events
            SET processing_status = $2, error_message = $3, processed_at = NOW()
            WHERE id = $1
            """,
            event_id, status, error_message,
        )

    async def find_by_id(self, event_id: str) -> asyncpg.Record | None:
        return await self._query_one(
            "webhookEvent.findById",
            "SELECT * FROM webhook_events WHERE id = $1",
            event_id,
        )

    async def mark_failed(self, event_id: str, error_message: str) -> None:
        await self.mark_processed(event_id, "failed", error_message)

    async def get_payload(self, event_id: str) -> dict | None:
        row = await self._query_one(
            "webhookEvent.getPayload",
            "SELECT payload FROM webhook_events WHERE id = $1",
            event_id,
        )
        if row is None:
            return None
        payload = row["payload"]
        return payload if isinstance(payload, dict) else json.loads(payload)
