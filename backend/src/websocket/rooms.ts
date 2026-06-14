export const RoomNames = {
  repo: (repoId: string) => `repo:${repoId}`,
  org: (orgId: string) => `org:${orgId}`,
} as const;
