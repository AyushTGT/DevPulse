import type { RepoMetrics } from '../types/index.js';

interface RepoHealthCardProps {
  metrics: RepoMetrics;
}

function formatSeconds(seconds: number | null): string {
  if (seconds === null) return 'N/A';
  const hours = seconds / 3600;
  if (hours < 1) return `${Math.round(seconds / 60)}m`;
  if (hours < 24) return `${hours.toFixed(1)}h`;
  return `${(hours / 24).toFixed(1)}d`;
}

interface HighRiskPR {
  id: string;
  number: number;
  title: string;
  healthScore: number;
}

function HealthBadge({ score }: { score: number }) {
  const color = score >= 70 ? '#22c55e' : score >= 40 ? '#eab308' : '#ef4444';
  const label = score >= 70 ? 'Healthy' : score >= 40 ? 'Warning' : 'At Risk';
  return (
    <span style={{
      background: `${color}22`,
      color,
      border: `1px solid ${color}44`,
      borderRadius: 6,
      padding: '2px 8px',
      fontSize: 11,
      fontWeight: 600,
    }}>
      {label}
    </span>
  );
}

export function RepoHealthCard({ metrics }: RepoHealthCardProps) {
  const overallHealth = metrics.openPRCount === 0
    ? 100
    : Math.max(0, 100 - Math.round((metrics.stalePRCount / metrics.openPRCount) * 50));

  return (
    <div style={{
      background: '#1a1d27',
      border: '1px solid #2d3148',
      borderRadius: 12,
      overflow: 'hidden',
    }}>
      <div style={{ padding: '16px 20px', borderBottom: '1px solid #2d3148', display: 'flex', alignItems: 'center', gap: 12 }}>
        <span style={{ fontWeight: 600, fontSize: 14, flex: 1 }}>Repo Health</span>
        <HealthBadge score={overallHealth} />
      </div>
      <div style={{ padding: '16px 20px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div>
          <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>Avg Cycle Time</div>
          <div style={{ fontSize: 18, fontWeight: 600 }}>{formatSeconds(metrics.avgCycleTimeSeconds)}</div>
        </div>
        <div>
          <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>P90 Cycle Time</div>
          <div style={{ fontSize: 18, fontWeight: 600 }}>{formatSeconds(metrics.p90CycleTimeSeconds)}</div>
        </div>
        <div>
          <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>Review Coverage</div>
          <div style={{ fontSize: 18, fontWeight: 600 }}>{metrics.reviewCoveragePercent}%</div>
        </div>
        <div>
          <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>Open / Stale PRs</div>
          <div style={{ fontSize: 18, fontWeight: 600 }}>
            {metrics.openPRCount}
            <span style={{ fontSize: 13, color: '#ef4444', marginLeft: 6 }}>{metrics.stalePRCount} stale</span>
          </div>
        </div>
      </div>
      {metrics.highRiskPRs.length > 0 && (
        <div style={{ padding: '0 20px 16px' }}>
          <div style={{ fontSize: 12, color: '#64748b', marginBottom: 8 }}>High-Risk PRs</div>
          {(metrics.highRiskPRs as HighRiskPR[]).slice(0, 3).map((pr) => (
            <div key={pr.id} style={{
              padding: '8px 12px',
              background: '#ef444411',
              border: '1px solid #ef444422',
              borderRadius: 8,
              marginBottom: 6,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}>
              <span style={{ fontSize: 12, color: '#ef4444', flexShrink: 0 }}>#{pr.number}</span>
              <span style={{ fontSize: 12, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {pr.title}
              </span>
              <span style={{ fontSize: 11, color: '#ef4444' }}>{pr.healthScore}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
