import time
import asyncpg
from app.observability.metrics import db_query_duration
from app.observability.logger import get_logger

logger = get_logger(__name__)


class BaseRepository:
    def __init__(self, conn: asyncpg.Connection):
        self._conn = conn

    async def _query(self, query_name: str, sql: str, *args) -> list[asyncpg.Record]:
        start = time.perf_counter()
        status = "success"
        try:
            return await self._conn.fetch(sql, *args)
        except Exception:
            status = "error"
            raise
        finally:
            db_query_duration.labels(query=query_name, status=status).observe(
                time.perf_counter() - start
            )

    async def _query_all(self, query_name: str, sql: str, *args) -> list[asyncpg.Record]:
        return await self._query(query_name, sql, *args)

    async def _query_one(self, query_name: str, sql: str, *args) -> asyncpg.Record | None:
        start = time.perf_counter()
        status = "success"
        try:
            return await self._conn.fetchrow(sql, *args)
        except Exception:
            status = "error"
            raise
        finally:
            db_query_duration.labels(query=query_name, status=status).observe(
                time.perf_counter() - start
            )

    async def _execute(self, query_name: str, sql: str, *args) -> str:
        start = time.perf_counter()
        status = "success"
        try:
            return await self._conn.execute(sql, *args)
        except Exception:
            status = "error"
            raise
        finally:
            db_query_duration.labels(query=query_name, status=status).observe(
                time.perf_counter() - start
            )
