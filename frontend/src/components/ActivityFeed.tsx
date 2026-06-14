import type { ActivityEvent } from '../types/index.js';

interface ActivityFeedProps {
  events: ActivityEvent[];
}

const EVENT_ICONS: Record<ActivityEvent['type'], string> = {
  'pr:opened': '🔔',
  'pr:merged': '✅',
  'pr:review_requested': '👀',
  'pr:stale': '⚠️',
  'deployment:failed': '🔴',
};

const EVENT_COLORS: Record<ActivityEvent['type'], string> = {
  'pr:opened': '#3b82f6',
  'pr:merged': '#22c55e',
  'pr:review_requested': '#a855f7',
  'pr:stale': '#eab308',
  'deployment:failed': '#ef4444',
};

function formatEventLabel(event: ActivityEvent): string {
  const { type, payload } = event;
  switch (type) {
    case 'pr:opened':
      return `${payload.authorLogin ?? 'Someone'} opened PR #${payload.prNumber ?? '?'}: ${payload.prTitle ?? ''}`;
    case 'pr:merged':
      return `PR #${payload.prNumber ?? '?'} merged: ${payload.prTitle ?? ''}`;
    case 'pr:review_requested':
      return `Review requested on PR #${payload.prNumber ?? '?'}`;
    case 'pr:stale':
      return `PR #${payload.prNumber ?? '?'} is stale: ${payload.prTitle ?? ''}`;
    case 'deployment:failed':
      return `Deployment to ${payload.environment ?? 'unknown'} failed`;
  }
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000) return 'just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  return `${Math.floor(diff / 3_600_000)}h ago`;
}

export function ActivityFeed({ events }: ActivityFeedProps) {
  return (
    <div style={{
      background: '#1a1d27',
      border: '1px solid #2d3148',
      borderRadius: 12,
      overflow: 'hidden',
    }}>
      <div style={{ padding: '16px 20px', borderBottom: '1px solid #2d3148', display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#22c55e', display: 'inline-block', boxShadow: '0 0 6px #22c55e' }} />
        <span style={{ fontWeight: 600, fontSize: 14 }}>Live Activity Feed</span>
        <span style={{ marginLeft: 'auto', fontSize: 12, color: '#64748b' }}>{events.length} events</span>
      </div>
      <div style={{ maxHeight: 380, overflowY: 'auto' }}>
        {events.length === 0 ? (
          <div style={{ padding: 32, textAlign: 'center', color: '#475569', fontSize: 13 }}>
            Waiting for events...
          </div>
        ) : (
          events.map((ev, i) => (
            <div key={i} style={{
              padding: '12px 20px',
              borderBottom: '1px solid #1e2235',
              display: 'flex',
              alignItems: 'flex-start',
              gap: 12,
            }}>
              <span style={{ fontSize: 16, flexShrink: 0 }}>{EVENT_ICONS[ev.type]}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{
                  fontSize: 13,
                  color: EVENT_COLORS[ev.type],
                  fontWeight: 500,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}>
                  {formatEventLabel(ev)}
                </div>
                <div style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>
                  {timeAgo(ev.receivedAt)}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
