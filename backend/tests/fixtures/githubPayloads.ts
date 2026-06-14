export const prOpenedPayload = {
  action: 'opened',
  number: 42,
  pull_request: {
    id: 900001,
    number: 42,
    title: 'Add feature X',
    body: 'Description of feature X',
    state: 'open',
    draft: false,
    head: { sha: 'abc123def456abc123def456abc123def456abc1', ref: 'feat/feature-x' },
    base: { ref: 'main' },
    additions: 150,
    deletions: 30,
    changed_files: 4,
    created_at: new Date(Date.now() - 3600000).toISOString(),
    updated_at: new Date().toISOString(),
    merged_at: null,
    closed_at: null,
    user: { id: 5001, login: 'testuser', avatar_url: 'https://avatars.githubusercontent.com/u/5001' },
  },
  repository: {
    id: 800001,
    name: 'test-repo',
    full_name: 'test-org/test-repo',
    default_branch: 'main',
  },
  organization: { id: 700001, login: 'test-org' },
  sender: { id: 5001, login: 'testuser' },
};

export const prMergedPayload = {
  ...prOpenedPayload,
  action: 'closed',
  pull_request: {
    ...prOpenedPayload.pull_request,
    state: 'closed',
    merged_at: new Date().toISOString(),
    closed_at: new Date().toISOString(),
  },
};

export const prReviewPayload = {
  action: 'submitted',
  review: {
    id: 600001,
    state: 'approved',
    body: 'LGTM!',
    submitted_at: new Date().toISOString(),
    user: { id: 5002, login: 'reviewer', avatar_url: 'https://avatars.githubusercontent.com/u/5002' },
  },
  pull_request: prOpenedPayload.pull_request,
  repository: prOpenedPayload.repository,
  organization: prOpenedPayload.organization,
  sender: { id: 5002, login: 'reviewer' },
};

export const pushPayload = {
  ref: 'refs/heads/main',
  before: '0000000000000000000000000000000000000000',
  after: 'def456abc123def456abc123def456abc123def4',
  repository: {
    id: 800001,
    name: 'test-repo',
    full_name: 'test-org/test-repo',
  },
  pusher: { name: 'testuser', email: 'testuser@example.com' },
  organization: { id: 700001, login: 'test-org' },
  sender: { id: 5001, login: 'testuser' },
  commits: [
    {
      id: 'def456abc123def456abc123def456abc123def4',
      message: 'Add feature X',
      timestamp: new Date().toISOString(),
      author: { name: 'Test User', email: 'testuser@example.com', username: 'testuser' },
      added: ['src/feature-x.ts'],
      modified: ['src/index.ts'],
      removed: [],
    },
  ],
};
