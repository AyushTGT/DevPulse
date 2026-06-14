import type { NotificationLog } from '../types/index.js';

interface NotificationLogProps {
  logs: NotificationLog[];
}

const CHANNEL_ICONS: Record<string, string> = {
  slack: 'S',
  email: 'E',
  webhook: 'W',
};

const STATUS_COLORS: Record<string, string> = {
  sent: '#22c55e',
  failed: '#ef4444',
  skipped: '#64748b',
};

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000) return 'just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return new Date(iso).toLocaleDateString();
}

export function NotificationLog({ logs }: NotificationLogProps) {
  return (
    <div style={{
      background: '#1a1d27',
      border: '1px solid #2d3148',
      borderRadius: 12,
      overflow: 'hidden',
    }}>
      <div style={{ padding: '16px 20px', borderBottom: '1px solid #2d3148', fontWeight: 600, fontSize: 14 }}>
        Notification Log
      </div>
      <div style={{ maxHeight: 300, overflowY: 'auto' }}>
        {logs.length === 0 ? (
          <div style={{ padding: 24, textAlign: 'center', color: '#475569', fontSize: 13 }}>
            No notifications sent yet
          </div>
        ) : (
          logs.map((log) => {
            const statusColor = STATUS_COLORS[log.status] ?? '#64748b';
            return (
              <div key={log.id} style={{
                padding: '10px 20px',
                borderBottom: '1px solid #1e2235',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
              }}>
                <span style={{
                  width: 22, height: 22, borderRadius: 4,
                  background: '#2d3148',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 10, fontWeight: 700, color: '#94a3b8',
                  flexShrink: 0,
                }}>
                  {CHANNEL_ICONS[log.channel] ?? '?'}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {log.ruleName ?? log.ruleId.slice(0, 8)}
                  </div>
                  <div style={{ fontSize: 11, color: '#475569' }}>{log.entityType}</div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ fontSize: 11, color: statusColor, fontWeight: 600 }}>{log.status}</div>
                  <div style={{ fontSize: 10, color: '#475569' }}>{timeAgo(log.sentAt)}</div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
