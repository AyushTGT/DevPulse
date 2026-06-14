interface MetricCardProps {
  label: string;
  value: string | number;
  sub?: string;
  accent?: 'green' | 'red' | 'yellow' | 'blue';
}

const ACCENT_COLORS = {
  green: '#22c55e',
  red: '#ef4444',
  yellow: '#eab308',
  blue: '#3b82f6',
};

export function MetricCard({ label, value, sub, accent = 'blue' }: MetricCardProps) {
  return (
    <div style={{
      background: '#1a1d27',
      border: '1px solid #2d3148',
      borderRadius: 12,
      padding: '20px 24px',
      display: 'flex',
      flexDirection: 'column',
      gap: 6,
    }}>
      <span style={{ fontSize: 12, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
        {label}
      </span>
      <span style={{ fontSize: 32, fontWeight: 700, color: ACCENT_COLORS[accent], lineHeight: 1 }}>
        {value}
      </span>
      {sub && (
        <span style={{ fontSize: 12, color: '#94a3b8' }}>{sub}</span>
      )}
    </div>
  );
}
