import useSWR from 'swr';
import { api } from '../api/client.js';

const fetcher = (url) => api.get(url);

export function useRepoActivity(repoId, window = '7d') {
  return useSWR(
    repoId ? `/api/v1/repos/${repoId}/activity?window=${window}` : null,
    fetcher,
    { refreshInterval: 30_000 },
  );
}

export function useRepoMetrics(repoId) {
  return useSWR(
    repoId ? `/api/v1/repos/${repoId}/metrics` : null,
    fetcher,
    { refreshInterval: 60_000 },
  );
}

export function useDeveloperStats(developerId, window = '30d') {
  return useSWR(
    developerId ? `/api/v1/developers/${developerId}/stats?window=${window}` : null,
    fetcher,
    { refreshInterval: 60_000 },
  );
}

export function useNotificationLog(limit = 20) {
  return useSWR(
    `/api/v1/notifications/logs?limit=${limit}`,
    fetcher,
    { refreshInterval: 15_000 },
  );
}

export function useAttention() {
  return useSWR('/api/v1/me/attention', fetcher, { refreshInterval: 60_000 });
}

export function useDora(repoId, window = '30d') {
  return useSWR(
    repoId ? `/api/v1/repos/${repoId}/dora?window=${window}` : null,
    fetcher,
    { refreshInterval: 120_000 },
  );
}
