import { useState } from 'react';
import { useDora } from '../hooks/useMetrics.js';

const TIER_COLORS = {
  elite:  { bg: '#0d2e1f', border: '#166534', text: '#22c55e', label: 'Elite' },
  high:   { bg: '#1a2e0d', border: '#3a5c1a', text: '#86efac', label: 'High' },
  medium: { bg: '#2d2000', border: '#78450a', text: '#f59e0b', label: 'Medium' },
  low:    { bg: '#2d1b1b', border: '#7f1d1d', text: '#ef4444', label: 'Low' },
};

function formatSeconds(s) {
  if (s == null) return 'N/A';
  const h = s / 3600;
  if (h < 1) return `${Math.round(s / 60)}m`;
  if (h < 24) return `${h.toFixed(1)}h`;
  return `${(h / 24).toFixed(1)}d`;
}

function DoraCard({ label, value, sub, tier, tooltip }) {
  const t = TIER_COLORS[tier] ?? TIER_COLORS.low;
  return (
    <div style={{
      background: t.bg, border: `1px solid ${t.border}`,
      borderRadius: 10, padding: '14px 16px', flex: 1, minWidth: 0,
    }} title={tooltip}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
        <span style={{ color: '#94a3b8', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          {label}
        </span>
        <span style={{
          fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4,
          background: t.border, color: t.text,
        }}>
          {t.label}
        </span>
      </div>
      <div style={{ color: '#f1f5f9', fontSize: 22, fontWeight: 700, lineHeight: 1 }}>
        {value}
      </div>
      {sub && <div style={{ color: '#64748b', fontSize: 11, marginTop: 4 }}>{sub}</div>}
    </div>
  );
}

export function DoraPanel({ repoId }) {
  const [window, setWindow] = useState('30d');
  const { data, isLoading } = useDora(repoId, window);
  const dora = data?.data;

  const df = dora?.deploy_frequency;
  const lt = dora?.lead_time;
  const cfr = dora?.change_failure_rate;
  const mttr = dora?.mttr;

  return (
    <div style={{
      background: '#1a1d27', border: '1px solid #2d3148',
      borderRadius: 12, padding: 20, marginBottom: 16,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div>
          <h3 style={{ color: '#f1f5f9', fontSize: 14, fontWeight: 700, margin: '0 0 2px' }}>
            DORA Metrics
          </h3>
          <p style={{ color: '#475569', fontSize: 11, margin: 0 }}>
            Google's 4 keys to elite engineering performance
          </p>
        </div>
        <select
          value={window}
          onChange={(e) => setWindow(e.target.value)}
          style={{
            padding: '4px 8px', background: '#0f1117', border: '1px solid #2d3148',
            borderRadius: 6, color: '#94a3b8', fontSize: 12, cursor: 'pointer',
          }}
        >
          <option value="7d">7 days</option>
          <option value="30d">30 days</option>
          <option value="90d">90 days</option>
        </select>
      </div>

      {isLoading && (
        <p style={{ color: '#475569', fontSize: 13, margin: 0 }}>Loading metrics…</p>
      )}

      {!isLoading && !dora && (
        <p style={{ color: '#475569', fontSize: 13, margin: 0 }}>
          No deployment data yet. Connect repos and push to production to see DORA metrics.
        </p>
      )}

      {dora && (
        <div style={{ display: 'flex', gap: 12 }}>
          <DoraCard
            label="Deploy Freq"
            value={df ? `${df.deploys_per_week}/wk` : 'N/A'}
            sub={df ? `${df.total_deploys} total deploys` : undefined}
            tier={df?.tier ?? 'low'}
            tooltip="Deployment Frequency: how often code reaches production. Elite = multiple times/day."
          />
          <DoraCard
            label="Lead Time"
            value={formatSeconds(lt?.avg_seconds)}
            sub={lt?.p90_seconds ? `P90: ${formatSeconds(lt.p90_seconds)}` : 'PR open → merge'}
            tier={lt?.tier ?? 'low'}
            tooltip="Lead Time for Changes: time from PR opened to merged. Elite = < 1 day."
          />
          <DoraCard
            label="Change Fail Rate"
            value={cfr?.rate_pct != null ? `${cfr.rate_pct}%` : 'N/A'}
            sub={cfr ? `${cfr.failed_deploys} of ${cfr.total_deploys} deploys failed` : undefined}
            tier={cfr?.tier ?? 'low'}
            tooltip="Change Failure Rate: % of deploys causing a failure. Elite = < 5%."
          />
          <DoraCard
            label="MTTR"
            value={formatSeconds(mttr?.seconds)}
            sub="failure → recovery"
            tier={mttr?.tier ?? 'low'}
            tooltip="Mean Time to Recovery: how fast you fix a failed deploy. Elite = < 1 hour."
          />
        </div>
      )}

      {dora && (
        <p style={{ color: '#334155', fontSize: 11, margin: '12px 0 0', textAlign: 'right' }}>
          Benchmarks based on DORA State of DevOps Report
        </p>
      )}
    </div>
  );
}
