import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

interface DataPoint {
  date: string;
  avgSeconds: number;
}

interface PRCycleChartProps {
  data: DataPoint[];
}

function formatHours(seconds: number): string {
  const hours = seconds / 3600;
  return hours < 1 ? `${Math.round(seconds / 60)}m` : `${hours.toFixed(1)}h`;
}

export function PRCycleChart({ data }: PRCycleChartProps) {
  const chartData = data.map((d) => ({
    date: d.date.slice(5),
    hours: Math.round(d.avgSeconds / 360) / 10,
    label: formatHours(d.avgSeconds),
  }));

  return (
    <div style={{
      background: '#1a1d27',
      border: '1px solid #2d3148',
      borderRadius: 12,
      padding: '20px 24px',
    }}>
      <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 20 }}>PR Cycle Time Trend</div>
      {chartData.length === 0 ? (
        <div style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569', fontSize: 13 }}>
          No data available
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={chartData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e2235" />
            <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} unit="h" />
            <Tooltip
              contentStyle={{ background: '#1e2235', border: '1px solid #2d3148', borderRadius: 8, fontSize: 12 }}
              labelStyle={{ color: '#94a3b8' }}
              formatter={(value: number) => [`${value}h`, 'Avg Cycle Time']}
            />
            <Bar dataKey="hours" fill="#3b82f6" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
