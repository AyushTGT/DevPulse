import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useSWR from 'swr';
import { useSocket } from '../hooks/useSocket.js';
import { useActivityFeed } from '../hooks/useActivityFeed.js';
import { useRepoActivity, useRepoMetrics, useNotificationLog } from '../hooks/useMetrics.js';
import { MetricCard } from '../components/MetricCard.jsx';
import { ActivityFeed } from '../components/ActivityFeed.jsx';
import { PRCycleChart } from '../components/PRCycleChart.jsx';
import { DeveloperLeaderboard } from '../components/DeveloperLeaderboard.jsx';
import { RepoHealthCard } from '../components/RepoHealthCard.jsx';
import { NotificationLog } from '../components/NotificationLog.jsx';
import { AttentionPanel } from '../components/AttentionPanel.jsx';
import { DoraPanel } from '../components/DoraPanel.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../api/client.js';

const fetcher = (url) => api.get(url).then((r) => r.data);

function formatSeconds(seconds) {
  if (!seconds) return 'N/A';
  const hours = seconds / 3600;
  if (hours < 1) return `${Math.round(seconds / 60)}m`;
  if (hours < 24) return `${hours.toFixed(1)}h`;
  return `${(hours / 24).toFixed(1)}d`;
}

export function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [window] = useState('7d');

  const { data: connectedRepos } = useSWR('/api/v1/user/connected-repos', fetcher);
  const repos = connectedRepos ?? [];

  const [selectedRepoId, setSelectedRepoId] = useState(null);
  const repoId = selectedRepoId ?? repos[0]?.id ?? null;
  const selectedRepo = repos.find((r) => r.id === repoId);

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
      <header style={{
        padding: '12px 32px', borderBottom: '1px solid #1e2235',
        display: 'flex', alignItems: 'center', gap: 12,
      }}>
        <div style={{
          width: 32, height: 32, borderRadius: 8, background: '#3b82f6',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontWeight: 800, fontSize: 16,
        }}>D</div>
        <span style={{ fontWeight: 700, fontSize: 18, letterSpacing: '-0.02em' }}>DevPulse</span>

        {repos.length > 0 && (
          <select
            value={repoId ?? ''}
            onChange={(e) => setSelectedRepoId(e.target.value)}
            style={{
              marginLeft: 16, padding: '5px 10px', background: '#1a1d27',
              border: '1px solid #2d3148', borderRadius: 6, color: '#f1f5f9',
              fontSize: 13, cursor: 'pointer',
            }}
          >
            {repos.map((r) => (
              <option key={r.id} value={r.id}>{r.full_name}</option>
            ))}
          </select>
        )}

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: socket?.connected ? '#22c55e' : '#ef4444', display: 'inline-block' }} />
          <span style={{ fontSize: 12, color: '#64748b' }}>{socket?.connected ? 'Live' : 'Offline'}</span>
          <button
            onClick={() => navigate('/connect')}
            style={{ padding: '5px 12px', background: '#1a1d27', border: '1px solid #2d3148', borderRadius: 6, color: '#94a3b8', fontSize: 12, cursor: 'pointer' }}
          >
            + Add repo
          </button>
          {user?.avatar_url && (
            <img src={user.avatar_url} alt={user.login} style={{ width: 28, height: 28, borderRadius: '50%' }} />
          )}
          <button
            onClick={logout}
            style={{ padding: '5px 10px', background: 'transparent', border: 'none', color: '#475569', fontSize: 12, cursor: 'pointer' }}
          >
            Sign out
          </button>
        </div>
      </header>

      <main style={{ padding: '24px 32px', maxWidth: 1400, margin: '0 auto' }}>
        {repos.length === 0 ? (
          <div style={{
            marginTop: 80, textAlign: 'center', color: '#64748b',
          }}>
            <p style={{ fontSize: 16, marginBottom: 16 }}>No repos connected yet.</p>
            <button
              onClick={() => navigate('/connect')}
              style={{ padding: '10px 20px', background: '#3b82f6', border: 'none', borderRadius: 8, color: '#fff', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}
            >
              Connect a repository →
            </button>
          </div>
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16, marginBottom: 24 }}>
              <MetricCard label="PRs Opened (7d)" value={activity?.totalPRsOpened ?? '—'} sub={`${activity?.totalPRsMerged ?? 0} merged`} accent="blue" />
              <MetricCard
                label="Avg Cycle Time"
                value={formatSeconds(activity?.avgCycleTimeSeconds)}
                sub="open → merged"
                accent={!activity?.avgCycleTimeSeconds ? 'blue' : activity.avgCycleTimeSeconds < 86400 ? 'green' : activity.avgCycleTimeSeconds < 259200 ? 'yellow' : 'red'}
              />
              <MetricCard label="Active Devs" value={activity?.activeDevelopers ?? '—'} sub={`past ${window}`} accent="green" />
              <MetricCard label="Total Commits" value={activity?.totalCommits ?? '—'} sub={`${activity?.totalReviews ?? 0} reviews`} accent="blue" />
            </div>

            <DoraPanel repoId={repoId} />

            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 16, marginBottom: 16 }}>
              <PRCycleChart data={metrics?.cycleTimeTrend ?? []} />
              <ActivityFeed events={liveEvents} />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 16 }}>
              {metrics && <RepoHealthCard metrics={metrics} />}
              <DeveloperLeaderboard contributors={activity?.topContributors ?? []} />
              <AttentionPanel />
              <NotificationLog logs={notifications} />
            </div>
          </>
        )}
      </main>
    </div>
  );
}
