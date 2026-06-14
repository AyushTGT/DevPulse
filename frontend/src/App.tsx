import { useState } from 'react';
import { useSocket } from './hooks/useSocket.js';
import { useActivityFeed } from './hooks/useActivityFeed.js';
import { useRepoActivity, useRepoMetrics, useNotificationLog } from './hooks/useMetrics.js';
import { MetricCard } from './components/MetricCard.js';
import { ActivityFeed } from './components/ActivityFeed.js';
import { PRCycleChart } from './components/PRCycleChart.js';
import { DeveloperLeaderboard } from './components/DeveloperLeaderboard.js';
import { RepoHealthCard } from './components/RepoHealthCard.js';
import { NotificationLog } from './components/NotificationLog.js';

declare global {
  interface ImportMeta {
    readonly env: Record<string, string | undefined>;
  }
}
const DEMO_REPO_ID = import.meta.env['VITE_DEMO_REPO_ID'];

function formatSeconds(seconds: number | null | undefined): string {
  if (!seconds) return 'N/A';
  const hours = seconds / 3600;
  if (hours < 1) return `${Math.round(seconds / 60)}m`;
  if (hours < 24) return `${hours.toFixed(1)}h`;
  return `${(hours / 24).toFixed(1)}d`;
}

export function App() {
  const [repoId] = useState<string | null>(DEMO_REPO_ID ?? null);
  const [window] = useState('7d');

  const socket = useSocket(repoId);
  const liveEvents = useActivityFeed(socket);

  const { data: activityData } = useRepoActivity(repoId, window);
  const { data: metricsData } = useRepoMetrics(repoId);
  const { data: notifData } = useNotificationLog(30);

  const activity = activityData?.data;
  const metrics = metricsData?.data;
  const notifications = notifData?.data ?? [];

  return (
    <div style={{ minHeight: '100vh', background: '#0f1117' }}>
      {/* Header */}
      <header style={{
        padding: '16px 32px',
        borderBottom: '1px solid #1e2235',
        display: 'flex',
        alignItems: 'center',
        gap: 12,
      }}>
        <div style={{ width: 32, height: 32, borderRadius: 8, background: '#3b82f6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 16 }}>
          D
        </div>
        <span style={{ fontWeight: 700, fontSize: 18, letterSpacing: '-0.02em' }}>DevPulse</span>
        <span style={{ fontSize: 12, color: '#64748b', marginLeft: 4 }}>Engineering Intelligence</span>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: socket?.connected ? '#22c55e' : '#ef4444', display: 'inline-block' }} />
          <span style={{ fontSize: 12, color: '#64748b' }}>{socket?.connected ? 'Live' : 'Disconnected'}</span>
        </div>
      </header>

      <main style={{ padding: '24px 32px', maxWidth: 1400, margin: '0 auto' }}>
        {/* KPI Row */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16, marginBottom: 24 }}>
          <MetricCard
            label="PRs Opened (7d)"
            value={activity?.totalPRsOpened ?? '—'}
            sub={`${activity?.totalPRsMerged ?? 0} merged`}
            accent="blue"
          />
          <MetricCard
            label="Avg Cycle Time"
            value={formatSeconds(activity?.avgCycleTimeSeconds)}
            sub="time open → merged"
            accent={
              !activity?.avgCycleTimeSeconds ? 'blue'
              : activity.avgCycleTimeSeconds < 86400 ? 'green'
              : activity.avgCycleTimeSeconds < 259200 ? 'yellow'
              : 'red'
            }
          />
          <MetricCard
            label="Active Devs"
            value={activity?.activeDevelopers ?? '—'}
            sub={`past ${window}`}
            accent="green"
          />
          <MetricCard
            label="Total Commits"
            value={activity?.totalCommits ?? '—'}
            sub={`${activity?.totalReviews ?? 0} reviews`}
            accent="blue"
          />
        </div>

        {/* Main Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 16, marginBottom: 16 }}>
          <PRCycleChart data={metrics?.cycleTimeTrend ?? []} />
          <ActivityFeed events={liveEvents} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
          {metrics && <RepoHealthCard metrics={metrics} />}
          <DeveloperLeaderboard contributors={activity?.topContributors ?? []} />
          <NotificationLog logs={notifications} />
        </div>

        {!repoId && (
          <div style={{
            marginTop: 32,
            padding: 24,
            background: '#1a1d27',
            border: '1px solid #2d3148',
            borderRadius: 12,
            textAlign: 'center',
            color: '#64748b',
            fontSize: 14,
          }}>
            Set <code style={{ background: '#0f1117', padding: '2px 6px', borderRadius: 4 }}>VITE_DEMO_REPO_ID</code> in your <code style={{ background: '#0f1117', padding: '2px 6px', borderRadius: 4 }}>.env</code> to connect to a live repository.
          </div>
        )}
      </main>
    </div>
  );
}
