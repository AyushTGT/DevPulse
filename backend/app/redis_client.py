import redis.asyncio as aioredis
from arq.connections import RedisSettings, ArqRedis, create_pool
from app.config import settings

# Cache client (db 0)
_cache_redis: aioredis.Redis | None = None

# Publisher client (db 0, separate connection)
_publisher_redis: aioredis.Redis | None = None

# arq job queue pool (db 1)
_arq_pool: ArqRedis | None = None


def _make_redis(db: int = 0) -> aioredis.Redis:
    return aioredis.from_url(settings.REDIS_URL, db=db, decode_responses=True)


async def init_redis() -> None:
    global _cache_redis, _publisher_redis, _arq_pool
    _cache_redis = _make_redis(db=0)
    _publisher_redis = _make_redis(db=0)
    _arq_pool = await create_pool(get_arq_redis_settings())


async def close_redis() -> None:
    global _cache_redis, _publisher_redis, _arq_pool
    if _cache_redis:
        await _cache_redis.aclose()
    if _publisher_redis:
        await _publisher_redis.aclose()
    if _arq_pool:
        await _arq_pool.aclose()


def get_cache_redis() -> aioredis.Redis:
    if _cache_redis is None:
        raise RuntimeError("Redis not initialized")
    return _cache_redis


def get_publisher_redis() -> aioredis.Redis:
    if _publisher_redis is None:
        raise RuntimeError("Redis not initialized")
    return _publisher_redis


def get_arq_pool() -> ArqRedis:
    if _arq_pool is None:
        raise RuntimeError("arq pool not initialized")
    return _arq_pool


def get_arq_redis_settings() -> RedisSettings:
    """arq uses its own connection — parse from REDIS_URL for db=1."""
    import urllib.parse
    parsed = urllib.parse.urlparse(settings.REDIS_URL)
    return RedisSettings(
        host=parsed.hostname or "localhost",
        port=parsed.port or 6379,
        password=parsed.password or None,
        database=1,
    )
