import { useAttention } from '../hooks/useMetrics.js';

function sizeBadge(additions = 0, deletions = 0) {
  const lines = additions + deletions;
  if (lines > 1000) return { label: 'XL', color: '#ef4444' };
  if (lines > 300)  return { label: 'L',  color: '#f59e0b' };
  if (lines > 50)   return { label: 'M',  color: '#3b82f6' };
  return { label: 'S', color: '#22c55e' };
}

function timeAgo(isoDate) {
  if (!isoDate) return '';
  const diff = Date.now() - new Date(isoDate).getTime();
  const hours = Math.floor(diff / 3_600_000);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function PRRow({ pr, badge }) {
  const size = sizeBadge(pr.additions, pr.deletions);
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10,
      padding: '8px 12px', borderRadius: 6,
      background: '#0f1117', marginBottom: 6,
      border: '1px solid #1e2235',
    }}>
      <span style={{
        fontSize: 10, fontWeight: 700, padding: '2px 6px',
        borderRadius: 4, background: badge.bg, color: badge.color,
        minWidth: 20, textAlign: 'center', flexShrink: 0,
      }}>
        {badge.label}
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ color: '#94a3b8', fontSize: 11 }}>#{pr.number}</span>
          <span style={{
            color: '#f1f5f9', fontSize: 13, fontWeight: 500,
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>
            {pr.title}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 2 }}>
          <span style={{ color: '#475569', fontSize: 11 }}>{pr.repo_full_name}</span>
          <span style={{ color: '#475569', fontSize: 11 }}>{timeAgo(pr.github_created_at)}</span>
        </div>
      </div>
      <span style={{
        fontSize: 10, padding: '2px 6px', borderRadius: 4,
        background: '#1e2235', color: size.color, fontWeight: 600,
      }}>
        {size.label}
      </span>
    </div>
  );
}

export function AttentionPanel() {
  const { data, isLoading } = useAttention();
  const attention = data?.data;

  const changesRequested = attention?.changes_requested ?? [];
  const staleMine = attention?.stale_mine ?? [];
  const staleTeam = attention?.stale_team ?? [];
  const total = attention?.total ?? 0;

  return (
    <div style={{
      background: '#1a1d27', border: '1px solid #2d3148',
      borderRadius: 12, padding: 20,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <h3 style={{ color: '#f1f5f9', fontSize: 14, fontWeight: 700, margin: 0 }}>
          Needs Attention
        </h3>
        {total > 0 && (
          <span style={{
            background: '#ef4444', color: '#fff', fontSize: 11, fontWeight: 700,
            borderRadius: 10, padding: '2px 8px',
          }}>
            {total}
          </span>
        )}
      </div>

      {isLoading && (
        <p style={{ color: '#475569', fontSize: 13, margin: 0 }}>Loading…</p>
      )}

      {!isLoading && total === 0 && (
        <div style={{ textAlign: 'center', padding: '20px 0' }}>
          <div style={{ fontSize: 24, marginBottom: 8 }}>✅</div>
          <p style={{ color: '#22c55e', fontSize: 13, margin: 0 }}>All clear — no action needed.</p>
        </div>
      )}

      {changesRequested.length > 0 && (
        <section style={{ marginBottom: 16 }}>
          <p style={{ color: '#f59e0b', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', margin: '0 0 8px' }}>
            Changes Requested on Your PRs ({changesRequested.length})
          </p>
          {changesRequested.map((pr) => (
            <PRRow key={pr.id} pr={pr} badge={{ label: '↩', bg: '#2d1b00', color: '#f59e0b' }} />
          ))}
        </section>
      )}

      {staleMine.length > 0 && (
        <section style={{ marginBottom: 16 }}>
          <p style={{ color: '#ef4444', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', margin: '0 0 8px' }}>
            Your PRs Awaiting First Review ({staleMine.length})
          </p>
          {staleMine.map((pr) => (
            <PRRow key={pr.id} pr={pr} badge={{ label: '⏳', bg: '#2d1b1b', color: '#ef4444' }} />
          ))}
        </section>
      )}

      {staleTeam.length > 0 && (
        <section>
          <p style={{ color: '#64748b', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', margin: '0 0 8px' }}>
            Team Stale PRs ({staleTeam.length})
          </p>
          {staleTeam.slice(0, 5).map((pr) => (
            <PRRow key={pr.id} pr={pr} badge={{ label: '👥', bg: '#1e2235', color: '#64748b' }} />
          ))}
          {staleTeam.length > 5 && (
            <p style={{ color: '#475569', fontSize: 12, margin: '4px 0 0', textAlign: 'center' }}>
              +{staleTeam.length - 5} more
            </p>
          )}
        </section>
      )}
    </div>
  );
}
