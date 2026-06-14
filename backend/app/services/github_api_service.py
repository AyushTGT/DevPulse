import secrets
import httpx

GITHUB_API_BASE = "https://api.github.com"
GITHUB_OAUTH_TOKEN_URL = "https://github.com/login/oauth/access_token"

_HEADERS = {"Accept": "application/vnd.github.v3+json"}


def _auth_headers(token: str) -> dict:
    return {**_HEADERS, "Authorization": f"Bearer {token}"}


async def exchange_code_for_token(client_id: str, client_secret: str, code: str) -> str:
    async with httpx.AsyncClient() as client:
        resp = await client.post(
            GITHUB_OAUTH_TOKEN_URL,
            json={"client_id": client_id, "client_secret": client_secret, "code": code},
            headers={"Accept": "application/json"},
            timeout=10,
        )
        data = resp.json()
    if "error" in data:
        raise ValueError(f"GitHub OAuth error: {data.get('error_description', data['error'])}")
    return data["access_token"]


async def get_github_user(access_token: str) -> dict:
    async with httpx.AsyncClient() as client:
        resp = await client.get(f"{GITHUB_API_BASE}/user", headers=_auth_headers(access_token), timeout=10)
        resp.raise_for_status()
        return resp.json()


async def list_user_repos(access_token: str) -> list[dict]:
    repos: list[dict] = []
    page = 1
    async with httpx.AsyncClient() as client:
        while True:
            resp = await client.get(
                f"{GITHUB_API_BASE}/user/repos",
                params={"sort": "updated", "per_page": 100, "page": page, "visibility": "all", "affiliation": "owner,collaborator,organization_member"},
                headers=_auth_headers(access_token),
                timeout=15,
            )
            resp.raise_for_status()
            batch = resp.json()
            if not batch:
                break
            repos.extend(batch)
            if len(batch) < 100:
                break
            page += 1
    return repos


async def create_webhook(access_token: str, repo_full_name: str, webhook_url: str) -> tuple[int, str]:
    webhook_secret = secrets.token_hex(32)
    async with httpx.AsyncClient() as client:
        resp = await client.post(
            f"{GITHUB_API_BASE}/repos/{repo_full_name}/hooks",
            json={
                "name": "web",
                "active": True,
                "events": ["push", "pull_request", "pull_request_review", "deployment_status"],
                "config": {
                    "url": webhook_url,
                    "content_type": "json",
                    "secret": webhook_secret,
                    "insecure_ssl": "0",
                },
            },
            headers=_auth_headers(access_token),
            timeout=10,
        )
        resp.raise_for_status()
        hook = resp.json()
    return hook["id"], webhook_secret


async def delete_webhook(access_token: str, repo_full_name: str, hook_id: int) -> None:
    async with httpx.AsyncClient() as client:
        resp = await client.delete(
            f"{GITHUB_API_BASE}/repos/{repo_full_name}/hooks/{hook_id}",
            headers=_auth_headers(access_token),
            timeout=10,
        )
        if resp.status_code not in (204, 404):
            resp.raise_for_status()
