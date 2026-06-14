interface Contributor {
  developerId: string;
  login: string;
  avatarUrl: string | null;
  commits: number;
  prs: number;
}

interface DeveloperLeaderboardProps {
  contributors: Contributor[];
}

export function DeveloperLeaderboard({ contributors }: DeveloperLeaderboardProps) {
  const sorted = [...contributors].sort((a, b) => b.commits + b.prs - (a.commits + a.prs));

  return (
    <div style={{
      background: '#1a1d27',
      border: '1px solid #2d3148',
      borderRadius: 12,
      overflow: 'hidden',
    }}>
      <div style={{ padding: '16px 20px', borderBottom: '1px solid #2d3148', fontWeight: 600, fontSize: 14 }}>
        Top Contributors
      </div>
      <div>
        {sorted.length === 0 ? (
          <div style={{ padding: 24, textAlign: 'center', color: '#475569', fontSize: 13 }}>
            No contributor data
          </div>
        ) : (
          sorted.slice(0, 10).map((dev, i) => (
            <div key={dev.developerId} style={{
              padding: '12px 20px',
              borderBottom: '1px solid #1e2235',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
            }}>
              <span style={{ fontSize: 12, color: '#475569', width: 20, textAlign: 'right', flexShrink: 0 }}>
                #{i + 1}
              </span>
              {dev.avatarUrl ? (
                <img src={dev.avatarUrl} alt={dev.login} style={{ width: 28, height: 28, borderRadius: '50%' }} />
              ) : (
                <div style={{
                  width: 28, height: 28, borderRadius: '50%',
                  background: '#2d3148',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 12, color: '#94a3b8',
                }}>
                  {dev.login[0]?.toUpperCase()}
                </div>
              )}
              <span style={{ flex: 1, fontSize: 13, fontWeight: 500 }}>{dev.login}</span>
              <span style={{ fontSize: 12, color: '#64748b' }}>{dev.commits} commits</span>
              <span style={{ fontSize: 12, color: '#3b82f6', marginLeft: 8 }}>{dev.prs} PRs</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
