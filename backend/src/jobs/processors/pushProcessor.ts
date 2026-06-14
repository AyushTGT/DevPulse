import type { Pool } from 'pg';
import type { PushEvent } from '../../types/github.js';
import { logger } from '../../observability/logger.js';
import { OrganizationRepository } from '../../repositories/organizationRepository.js';
import { RepositoryRepository } from '../../repositories/repositoryRepository.js';
import { DeveloperRepository } from '../../repositories/developerRepository.js';
import { CommitRepository } from '../../repositories/commitRepository.js';

export async function processPushEvent(payload: PushEvent, pool: Pool): Promise<void> {
  const orgRepo = new OrganizationRepository(pool);
  const repoRepo = new RepositoryRepository(pool);
  const devRepo = new DeveloperRepository(pool);
  const commitRepo = new CommitRepository(pool);

  const orgLogin = payload.organization?.login ?? payload.repository.full_name.split('/')[0] ?? 'unknown';
  const org = await orgRepo.upsert({
    githubId: payload.organization?.id ?? 0,
    login: orgLogin,
    name: null,
    avatarUrl: null,
    webhookSecret: 'pending',
  });

  const repo = await repoRepo.upsert({
    orgId: org.id,
    githubId: payload.repository.id,
    name: payload.repository.name,
    fullName: payload.repository.full_name,
    defaultBranch: payload.repository.default_branch,
  });

  for (const commit of payload.commits) {
    const authorLogin = commit.author.username ?? commit.author.name;

    let authorId: string | null = null;
    if (authorLogin) {
      try {
        const dev = await devRepo.findByLogin(authorLogin);
        authorId = dev?.id ?? null;
      } catch {
        authorId = null;
      }
    }

    await commitRepo.upsert({
      repoId: repo.id,
      authorId,
      prId: null,
      sha: commit.id,
      message: commit.message.split('\n')[0] ?? commit.message,
      additions: 0,
      deletions: 0,
      filesChanged: commit.added.length + commit.modified.length + commit.removed.length,
      committedAt: new Date(commit.timestamp),
    });
  }

  logger.debug(
    { repo: payload.repository.full_name, commitCount: payload.commits.length },
    'Push event processed',
  );
}
