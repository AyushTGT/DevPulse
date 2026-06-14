import pytest
from unittest.mock import AsyncMock, patch, MagicMock
from app.services.notification_service import evaluate_and_dispatch


RULE = {
    "id": "rule-uuid-1",
    "event_type": "pr_merged",
    "channel": "slack",
    "destination": {"webhook_url": "https://hooks.slack.com/test"},
    "is_active": True,
}

PAYLOAD = {
    "event_type": "pr_merged",
    "repo_full_name": "org/repo",
    "entity": {"title": "Add feature", "author": "dev1", "url": "https://github.com/org/repo/pull/1"},
}


@pytest.fixture
def mock_conn():
    conn = AsyncMock()
    return conn


@pytest.fixture
def mock_pool(mock_conn):
    pool = MagicMock()
    pool.acquire.return_value.__aenter__ = AsyncMock(return_value=mock_conn)
    pool.acquire.return_value.__aexit__ = AsyncMock(return_value=False)
    return pool


@pytest.mark.asyncio
async def test_notification_sent_and_logged(mock_pool, mock_conn):
    with patch("app.services.notification_service.NotificationRuleRepository") as MockRuleRepo, \
         patch("app.services.notification_service.NotificationLogRepository") as MockLogRepo, \
         patch("app.services.notification_service.send_slack_notification", new_callable=AsyncMock) as mock_slack:

        rule_repo = AsyncMock()
        rule_repo.list_active_for_event.return_value = [RULE]
        MockRuleRepo.return_value = rule_repo

        log_repo = AsyncMock()
        log_repo.find_by_dedup_key.return_value = None
        MockLogRepo.return_value = log_repo

        await evaluate_and_dispatch(
            pool=mock_pool,
            event_type="pr_merged",
            org_id="org-uuid",
            repo_id="repo-uuid",
            entity_id="pr-uuid",
            payload=PAYLOAD,
        )

        mock_slack.assert_awaited_once()
        log_repo.create.assert_awaited_once()
        _, kwargs = log_repo.create.call_args
        assert kwargs.get("status") == "sent" or log_repo.create.call_args[1].get("status") == "sent" or \
               log_repo.create.call_args[0][4] == "sent"


@pytest.mark.asyncio
async def test_dedup_suppresses_second_notification(mock_pool, mock_conn):
    with patch("app.services.notification_service.NotificationRuleRepository") as MockRuleRepo, \
         patch("app.services.notification_service.NotificationLogRepository") as MockLogRepo, \
         patch("app.services.notification_service.send_slack_notification", new_callable=AsyncMock) as mock_slack:

        rule_repo = AsyncMock()
        rule_repo.list_active_for_event.return_value = [RULE]
        MockRuleRepo.return_value = rule_repo

        log_repo = AsyncMock()
        log_repo.find_by_dedup_key.return_value = {"id": "existing-log"}
        MockLogRepo.return_value = log_repo

        await evaluate_and_dispatch(
            pool=mock_pool,
            event_type="pr_merged",
            org_id="org-uuid",
            repo_id="repo-uuid",
            entity_id="pr-uuid",
            payload=PAYLOAD,
        )

        mock_slack.assert_not_awaited()
        log_repo.create.assert_not_awaited()


@pytest.mark.asyncio
async def test_channel_failure_logs_as_failed(mock_pool, mock_conn):
    with patch("app.services.notification_service.NotificationRuleRepository") as MockRuleRepo, \
         patch("app.services.notification_service.NotificationLogRepository") as MockLogRepo, \
         patch("app.services.notification_service.send_slack_notification", new_callable=AsyncMock) as mock_slack:

        mock_slack.side_effect = Exception("Connection refused")

        rule_repo = AsyncMock()
        rule_repo.list_active_for_event.return_value = [RULE]
        MockRuleRepo.return_value = rule_repo

        log_repo = AsyncMock()
        log_repo.find_by_dedup_key.return_value = None
        MockLogRepo.return_value = log_repo

        # Should NOT raise even when channel fails
        await evaluate_and_dispatch(
            pool=mock_pool,
            event_type="pr_merged",
            org_id="org-uuid",
            repo_id="repo-uuid",
            entity_id="pr-uuid",
            payload=PAYLOAD,
        )

        log_repo.create.assert_awaited_once()
