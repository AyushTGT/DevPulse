from __future__ import annotations
from datetime import datetime
from enum import Enum
from uuid import UUID
from pydantic import BaseModel


class PRState(str, Enum):
    DRAFT = "draft"
    OPEN = "open"
    IN_REVIEW = "in_review"
    APPROVED = "approved"
    MERGED = "merged"
    CLOSED = "closed"


class ReviewState(str, Enum):
    PENDING = "pending"
    COMMENTED = "commented"
    APPROVED = "approved"
    CHANGES_REQUESTED = "changes_requested"
    DISMISSED = "dismissed"


class NotificationChannel(str, Enum):
    SLACK = "slack"
    EMAIL = "email"
    WEBHOOK = "webhook"


class DeploymentState(str, Enum):
    PENDING = "pending"
    QUEUED = "queued"
    IN_PROGRESS = "in_progress"
    SUCCESS = "success"
    FAILURE = "failure"
    ERROR = "error"
    INACTIVE = "inactive"


VALID_TRANSITIONS: dict[PRState, list[PRState]] = {
    PRState.DRAFT:     [PRState.OPEN, PRState.CLOSED],
    PRState.OPEN:      [PRState.IN_REVIEW, PRState.CLOSED, PRState.DRAFT],
    PRState.IN_REVIEW: [PRState.APPROVED, PRState.OPEN, PRState.CLOSED],
    PRState.APPROVED:  [PRState.MERGED, PRState.OPEN, PRState.CLOSED],
    PRState.MERGED:    [],
    PRState.CLOSED:    [PRState.OPEN],
}


def is_valid_transition(from_state: PRState, to_state: PRState) -> bool:
    return to_state in VALID_TRANSITIONS.get(from_state, [])


class Organization(BaseModel):
    id: UUID
    github_id: int
    login: str
    name: str | None
    avatar_url: str | None
    created_at: datetime
    updated_at: datetime


class Repository(BaseModel):
    id: UUID
    org_id: UUID
    github_id: int
    name: str
    full_name: str
    default_branch: str
    is_active: bool
    created_at: datetime
    updated_at: datetime


class Developer(BaseModel):
    id: UUID
    github_id: int
    login: str
    name: str | None
    email: str | None
    avatar_url: str | None
    created_at: datetime
    updated_at: datetime


class PullRequest(BaseModel):
    id: UUID
    repo_id: UUID
    author_id: UUID
    github_id: int
    number: int
    title: str
    state: PRState
    head_sha: str
    base_branch: str
    head_branch: str
    additions: int
    deletions: int
    changed_files: int
    github_created_at: datetime
    github_updated_at: datetime
    first_review_at: datetime | None
    approved_at: datetime | None
    merged_at: datetime | None
    closed_at: datetime | None
    cycle_time_seconds: int | None
    time_to_first_review: int | None
    health_score: int | None
    is_draft: bool
    created_at: datetime
    updated_at: datetime


class NotificationRule(BaseModel):
    id: UUID
    org_id: UUID
    repo_id: UUID | None
    name: str
    event_type: str
    channel: NotificationChannel
    config: dict
    destination: dict
    is_active: bool
    created_at: datetime
    updated_at: datetime


class WsEvent(BaseModel):
    type: str
    repo_id: str
    payload: dict
