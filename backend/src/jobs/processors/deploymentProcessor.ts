import type { Pool } from 'pg';
import type { DeploymentStatusEvent } from '../../types/github.js';
import type { DeploymentState } from '../../types/domain.js';
import { logger } from '../../observability/logger.js';
import { RepositoryRepository } from '../../repositories/repositoryRepository.js';
import { DeveloperRepository } from '../../repositories/developerRepository.js';
import { DeploymentRepository } from '../../repositories/deploymentRepository.js';
import { publisherRedis } from '../../config/redis.js';

export async function processDeploymentStatusEvent(
  payload: DeploymentStatusEvent,
  pool: Pool,
): Promise<void> {
  const repoRepo = new RepositoryRepository(pool);
  const devRepo = new DeveloperRepository(pool);
  const deployRepo = new DeploymentRepository(pool);

  const repo = await repoRepo.findByFullName(payload.repository.full_name);
  if (!repo) {
    logger.warn({ repoFullName: payload.repository.full_name }, 'Repo not found for deployment event');
    return;
  }

  let deployerId: string | null = null;
  try {
    const deployer = await devRepo.findByLogin(payload.deployment.creator.login);
    deployerId = deployer?.id ?? null;
  } catch {
    deployerId = null;
  }

  const state = payload.deployment_status.state as DeploymentState;
  const isTerminal = ['success', 'failure', 'error', 'inactive'].includes(state);

  const deployment = await deployRepo.upsert({
    repoId: repo.id,
    deployerId,
    githubId: payload.deployment.id,
    environment: payload.deployment.environment,
    state,
    sha: payload.deployment.sha,
    ref: payload.deployment.ref,
    description: payload.deployment_status.description,
    deployedAt: isTerminal ? new Date(payload.deployment_status.created_at) : null,
  });

  if (state === 'failure' || state === 'error') {
    await publisherRedis.publish(
      'devpulse:events',
      JSON.stringify({
        type: 'deployment:failed',
        repoId: repo.id,
        payload: {
          deploymentId: deployment.id,
          environment: deployment.environment,
          state,
          ref: deployment.ref,
        },
      }),
    );
    logger.warn(
      { deploymentId: deployment.id, env: deployment.environment, state },
      'Deployment failed — event published',
    );
  }

  if (state === 'success') {
    await publisherRedis.publish(
      'devpulse:events',
      JSON.stringify({
        type: 'deployment:success',
        repoId: repo.id,
        payload: {
          deploymentId: deployment.id,
          environment: deployment.environment,
          state,
          ref: deployment.ref,
        },
      }),
    );
  }

  logger.debug({ repo: payload.repository.full_name, env: deployment.environment, state }, 'Deployment event processed');
}
