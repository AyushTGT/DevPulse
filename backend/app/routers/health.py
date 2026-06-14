from fastapi import APIRouter
from app.database import get_pool
from app.redis_client import get_cache_redis
from app.observability.logger import get_logger

router = APIRouter()
logger = get_logger(__name__)


@router.get("/health")
async def health_check():
    pool = get_pool()
    db_ok = False
    redis_ok = False

    try:
        async with pool.acquire() as conn:
            await conn.fetchval("SELECT 1")
        db_ok = True
    except Exception as exc:
        logger.error("DB health check failed", error=str(exc))

    try:
        redis = get_cache_redis()
        await redis.ping()
        redis_ok = True
    except Exception as exc:
        logger.error("Redis health check failed", error=str(exc))

    status = "healthy" if db_ok and redis_ok else "degraded"
    return {
        "status": status,
        "database": "ok" if db_ok else "error",
        "redis": "ok" if redis_ok else "error",
    }
