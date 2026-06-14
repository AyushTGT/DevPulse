import json
import redis.asyncio as aioredis
from app.redis_client import get_cache_redis
from app.observability.metrics import cache_operations_total


class CacheKeys:
    @staticmethod
    def pr(pr_id: str) -> str:
        return f"devpulse:pr:{pr_id}"

    @staticmethod
    def repo_activity(repo_id: str, window: str) -> str:
        return f"devpulse:repo:activity:{repo_id}:{window}"

    @staticmethod
    def dev_stats(dev_id: str, window: str) -> str:
        return f"devpulse:dev:stats:{dev_id}:{window}"

    @staticmethod
    def repo_metrics(repo_id: str) -> str:
        return f"devpulse:repo:metrics:{repo_id}"


async def cache_get(key: str) -> dict | None:
    redis = get_cache_redis()
    val = await redis.get(key)
    if val is None:
        cache_operations_total.labels(operation="get", result="miss").inc()
        return None
    cache_operations_total.labels(operation="get", result="hit").inc()
    return json.loads(val)


async def cache_set(key: str, value: dict, ttl_seconds: int) -> None:
    redis = get_cache_redis()
    await redis.set(key, json.dumps(value), ex=ttl_seconds)
    cache_operations_total.labels(operation="set", result="ok").inc()


async def cache_invalidate(key: str) -> None:
    redis = get_cache_redis()
    await redis.delete(key)


async def cache_invalidate_pattern(pattern: str) -> None:
    redis = get_cache_redis()
    cursor = 0
    keys_to_delete: list[str] = []
    while True:
        cursor, keys = await redis.scan(cursor, match=pattern, count=100)
        keys_to_delete.extend(keys)
        if cursor == 0:
            break
    if keys_to_delete:
        await redis.delete(*keys_to_delete)
