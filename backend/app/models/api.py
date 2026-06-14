from typing import Generic, TypeVar
from pydantic import BaseModel, Field

T = TypeVar("T")


class Meta(BaseModel):
    total: int
    limit: int
    offset: int


class ApiResponse(BaseModel, Generic[T]):
    data: T
    meta: Meta | None = None


class ErrorDetail(BaseModel):
    code: str
    message: str
    request_id: str | None = None


class ErrorResponse(BaseModel):
    error: ErrorDetail


class CreateRuleRequest(BaseModel):
    repo_id: str | None = None
    org_id: str
    name: str = Field(min_length=1, max_length=255)
    event_type: str
    channel: str
    config: dict = {}
    destination: dict


class UpdateRuleRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    is_active: bool | None = None
    config: dict | None = None
    destination: dict | None = None
