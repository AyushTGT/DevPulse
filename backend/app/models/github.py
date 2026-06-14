from pydantic import BaseModel


class GitHubUser(BaseModel):
    id: int
    login: str
    name: str | None = None
    email: str | None = None
    avatar_url: str = ""


class GitHubRepository(BaseModel):
    id: int
    name: str
    full_name: str
    default_branch: str = "main"


class GitHubOrganization(BaseModel):
    id: int
    login: str


class GitHubRef(BaseModel):
    sha: str
    ref: str


class PullRequestPayload(BaseModel):
    id: int
    number: int
    title: str
    body: str | None = None
    state: str
    draft: bool = False
    head: GitHubRef
    base: GitHubRef
    additions: int = 0
    deletions: int = 0
    changed_files: int = 0
    created_at: str
    updated_at: str
    merged_at: str | None = None
    closed_at: str | None = None
    user: GitHubUser


class PullRequestEvent(BaseModel):
    action: str
    number: int
    pull_request: PullRequestPayload
    repository: GitHubRepository
    organization: GitHubOrganization | None = None
    sender: GitHubUser


class ReviewPayload(BaseModel):
    id: int
    state: str
    body: str | None = None
    submitted_at: str
    user: GitHubUser


class PullRequestReviewEvent(BaseModel):
    action: str
    review: ReviewPayload
    pull_request: PullRequestPayload
    repository: GitHubRepository
    organization: GitHubOrganization | None = None
    sender: GitHubUser


class CommitPayload(BaseModel):
    id: str
    message: str
    timestamp: str
    author: dict
    added: list[str] = []
    modified: list[str] = []
    removed: list[str] = []


class PushEvent(BaseModel):
    ref: str
    before: str
    after: str
    repository: GitHubRepository
    organization: GitHubOrganization | None = None
    sender: GitHubUser
    commits: list[CommitPayload] = []


class CheckRunEvent(BaseModel):
    action: str
    check_run: dict
    repository: GitHubRepository
    organization: GitHubOrganization | None = None


class DeploymentStatusEvent(BaseModel):
    action: str
    deployment: dict
    deployment_status: dict
    repository: GitHubRepository
    organization: GitHubOrganization | None = None
    sender: GitHubUser
