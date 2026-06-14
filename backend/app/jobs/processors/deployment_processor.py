import json
from app.repositories.repository_repository import RepositoryRepository
from app.repositories.developer_repository import DeveloperRepository
from app.observability.logger import get_logger

logger = get_logger(__name__)

try:
    from app.repositories.deployment_repository import DeploymentRepository
    _HAS_DEPLOYMENT_REPO = True
except ImportError:
    _HAS_DEPLOYMENT_REPO = False


async def process_deployment_status_event(pool, payload: dict, redis_publisher) -> None:
    deployment_status = payload.get("deployment_status", {})
    deployment = payload.get("deployment", {})
    repo_data = payload.get("repository", {})
    sender = payload.get("sender", {})

    repo_full_name = repo_data.get("full_name")
    state = deployment_status.get("state")

    if not repo_full_name:
        return

    async with pool.acquire() as conn:
        repo_repo = RepositoryRepository(conn)
        dev_repo = DeveloperRepository(conn)

        repo = await repo_repo.find_by_full_name(repo_full_name)
        if not repo:
            return

        repo_id = str(repo["id"])

        deployer_id = None
        if sender.get("id"):
            deployer = await dev_repo.find_by_github_id(sender["id"])
            if deployer:
                deployer_id = str(deployer["id"])

        if _HAS_DEPLOYMENT_REPO:
            deploy_repo = DeploymentRepository(conn)
            try:
                await deploy_repo.upsert(
                    repo_id=repo_id,
                    deployer_id=deployer_id,
                    github_id=deployment.get("id"),
                    environment=deployment.get("environment", "production"),
                    state=state,
                    sha=deployment.get("sha", ""),
                    ref=deployment.get("ref", ""),
                    description=deployment.get("description"),
                    deployed_at=deployment_status.get("updated_at") if state == "success" else None,
                )
            except Exception as exc:
                logger.warning("Error upserting deployment", error=str(exc))

        if redis_publisher and state in ("failure", "error"):
            event = {
                "type": "deployment:failed",
                "repo_id": repo_id,
                "data": {
                    "environment": deployment.get("environment", "production"),
                    "state": state,
                    "sha": deployment.get("sha", ""),
                },
            }
            await redis_publisher.publish("devpulse:events", json.dumps(event))
            logger.warning("Deployment failed event emitted", repo=repo_full_name, env=deployment.get("environment"), state=state)

        logger.info("Deployment status processed", repo=repo_full_name, state=state)
