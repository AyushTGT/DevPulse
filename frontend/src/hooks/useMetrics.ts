import useSWR from 'swr';
import { api } from '../api/client.js';
import type { ApiResponse, RepoActivity, RepoMetrics, DeveloperStats, NotificationLog } from '../types/index.js';

const fetcher = <T>(url: string) => api.get<T>(url);

export function useRepoActivity(repoId: string | null, window = '7d') {
  return useSWR<ApiResponse<RepoActivity>>(
    repoId ? `/api/v1/repos/${repoId}/activity?window=${window}` : null,
    fetcher,
    { refreshInterval: 30_000 },
  );
}

export function useRepoMetrics(repoId: string | null) {
  return useSWR<ApiResponse<RepoMetrics>>(
    repoId ? `/api/v1/repos/${repoId}/metrics` : null,
    fetcher,
    { refreshInterval: 60_000 },
  );
}

export function useDeveloperStats(developerId: string | null, window = '30d') {
  return useSWR<ApiResponse<DeveloperStats>>(
    developerId ? `/api/v1/developers/${developerId}/stats?window=${window}` : null,
    fetcher,
    { refreshInterval: 60_000 },
  );
}

export function useNotificationLog(limit = 20) {
  return useSWR<ApiResponse<NotificationLog[]>>(
    `/api/v1/notifications/log?limit=${limit}`,
    fetcher,
    { refreshInterval: 15_000 },
  );
}
