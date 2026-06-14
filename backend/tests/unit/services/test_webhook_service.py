import hashlib
import hmac
import json
import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from app.services.webhook_service import ingest_webhook_event
from app.utils.errors import UnauthorizedError, ConflictError


SECRET = "test-webhook-secret-min-20-chars"
DELIVERY_ID = "abc-123-def-456"
EVENT_TYPE = "pull_request"

PAYLOAD = {"action": "opened", "repository": {"full_name": "org/repo"}}
BODY = json.dumps(PAYLOAD).encode()


def _sig(body: bytes, secret: str) -> str:
    mac = hmac.new(secret.encode(), body, hashlib.sha256)
    return f"sha256={mac.hexdigest()}"


@pytest.fixture
def mock_webhook_repo():
    repo = AsyncMock()
    repo.find_by_delivery_id.return_value = None
    repo.create.return_value = {"id": "event-uuid-1234"}
    return repo


@pytest.fixture
def mock_arq_pool():
    pool = AsyncMock()
    pool.enqueue_job = AsyncMock()
    return pool


@pytest.mark.asyncio
async def test_valid_event_is_accepted(mock_webhook_repo, mock_arq_pool):
    sig = _sig(BODY, SECRET)
    result = await ingest_webhook_event(
        raw_body=BODY,
        signature=sig,
        delivery_id=DELIVERY_ID,
        event_type=EVENT_TYPE,
        webhook_secret=SECRET,
        webhook_repo=mock_webhook_repo,
        arq_pool=mock_arq_pool,
        request_id="req-1",
    )
    assert result["accepted"] is True
    assert result["deduplicated"] is False
    mock_webhook_repo.create.assert_awaited_once()
    mock_arq_pool.enqueue_job.assert_awaited_once()


@pytest.mark.asyncio
async def test_invalid_signature_raises_unauthorized(mock_webhook_repo, mock_arq_pool):
    with pytest.raises(UnauthorizedError):
        await ingest_webhook_event(
            raw_body=BODY,
            signature="sha256=invalidsig",
            delivery_id=DELIVERY_ID,
            event_type=EVENT_TYPE,
            webhook_secret=SECRET,
            webhook_repo=mock_webhook_repo,
            arq_pool=mock_arq_pool,
            request_id="req-2",
        )


@pytest.mark.asyncio
async def test_missing_delivery_id_raises_unauthorized(mock_webhook_repo, mock_arq_pool):
    sig = _sig(BODY, SECRET)
    with pytest.raises(UnauthorizedError):
        await ingest_webhook_event(
            raw_body=BODY,
            signature=sig,
            delivery_id=None,
            event_type=EVENT_TYPE,
            webhook_secret=SECRET,
            webhook_repo=mock_webhook_repo,
            arq_pool=mock_arq_pool,
            request_id="req-3",
        )


@pytest.mark.asyncio
async def test_duplicate_delivery_returns_deduplicated(mock_webhook_repo, mock_arq_pool):
    mock_webhook_repo.find_by_delivery_id.return_value = {"id": "existing-event"}
    sig = _sig(BODY, SECRET)
    result = await ingest_webhook_event(
        raw_body=BODY,
        signature=sig,
        delivery_id=DELIVERY_ID,
        event_type=EVENT_TYPE,
        webhook_secret=SECRET,
        webhook_repo=mock_webhook_repo,
        arq_pool=mock_arq_pool,
        request_id="req-4",
    )
    assert result["accepted"] is True
    assert result["deduplicated"] is True
    mock_webhook_repo.create.assert_not_awaited()
    mock_arq_pool.enqueue_job.assert_not_awaited()


@pytest.mark.asyncio
async def test_invalid_json_raises_conflict(mock_webhook_repo, mock_arq_pool):
    invalid_body = b"not-json{"
    sig = _sig(invalid_body, SECRET)
    with pytest.raises(ConflictError):
        await ingest_webhook_event(
            raw_body=invalid_body,
            signature=sig,
            delivery_id=DELIVERY_ID,
            event_type=EVENT_TYPE,
            webhook_secret=SECRET,
            webhook_repo=mock_webhook_repo,
            arq_pool=mock_arq_pool,
            request_id="req-5",
        )


@pytest.mark.asyncio
async def test_missing_event_type_raises_unauthorized(mock_webhook_repo, mock_arq_pool):
    sig = _sig(BODY, SECRET)
    with pytest.raises(UnauthorizedError):
        await ingest_webhook_event(
            raw_body=BODY,
            signature=sig,
            delivery_id=DELIVERY_ID,
            event_type=None,
            webhook_secret=SECRET,
            webhook_repo=mock_webhook_repo,
            arq_pool=mock_arq_pool,
            request_id="req-6",
        )
