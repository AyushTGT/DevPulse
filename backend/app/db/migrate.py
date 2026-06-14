"""
Run SQL migrations from src/db/migrations/ in order.
Tracks applied migrations in schema_migrations table.

Usage:
    python -m app.db.migrate
"""
import asyncio
import os
import pathlib
import asyncpg
from app.config import get_settings
from app.observability.logger import get_logger

logger = get_logger(__name__)

MIGRATIONS_DIR = pathlib.Path(__file__).parent.parent.parent / "src" / "db" / "migrations"


async def run_migrations(dsn: str) -> None:
    conn = await asyncpg.connect(dsn)
    try:
        await conn.execute("""
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version VARCHAR(255) PRIMARY KEY,
                applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        """)

        applied = {row["version"] for row in await conn.fetch("SELECT version FROM schema_migrations")}

        migration_files = sorted(MIGRATIONS_DIR.glob("*.sql"))
        if not migration_files:
            logger.warning("No migration files found", dir=str(MIGRATIONS_DIR))
            return

        for migration_path in migration_files:
            version = migration_path.stem
            if version in applied:
                logger.info("Skipping migration (already applied)", version=version)
                continue

            sql = migration_path.read_text(encoding="utf-8")
            logger.info("Applying migration", version=version)
            async with conn.transaction():
                await conn.execute(sql)
                await conn.execute(
                    "INSERT INTO schema_migrations (version) VALUES ($1)", version
                )
            logger.info("Migration applied", version=version)

        logger.info("All migrations complete")
    finally:
        await conn.close()


if __name__ == "__main__":
    settings = get_settings()
    asyncio.run(run_migrations(settings.DATABASE_URL))
