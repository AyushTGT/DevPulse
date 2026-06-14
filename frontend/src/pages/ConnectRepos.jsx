import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useSWR from 'swr';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../api/client.js';

const fetcher = (url) => api.get(url).then((r) => r.data);

export function ConnectRepos() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [connecting, setConnecting] = useState(null);
  const [disconnecting, setDisconnecting] = useState(null);
  const [search, setSearch] = useState('');

  const { data: repos, error, isLoading, mutate } = useSWR('/api/v1/user/repos', fetcher, {
    revalidateOnFocus: false,
  });

  const handleConnect = async (repo) => {
    setConnecting(repo.github_id);
    try {
      await api.post('/api/v1/user/repos/connect', {
        github_id: repo.github_id,
        full_name: repo.full_name,
        default_branch: repo.default_branch,
        owner_github_id: repo.owner_github_id,
        owner_login: repo.owner_login,
        owner_name: repo.owner_name,
        owner_avatar_url: repo.owner_avatar_url,
      });
      await mutate();
    } catch (e) {
      alert(`Failed to connect: ${e.message}`);
    } finally {
      setConnecting(null);
    }
  };

  const handleDisconnect = async (repo) => {
    if (!confirm(`Disconnect ${repo.full_name}? This will remove the webhook from GitHub.`)) return;
    // Find repo_id from connected repos
    const { data: connected } = await api.get('/api/v1/user/connected-repos');
    const found = connected.find((r) => r.github_id === repo.github_id);
    if (!found) return;

    setDisconnecting(repo.github_id);
    try {
      await api.delete(`/api/v1/user/repos/${found.id}/disconnect`);
      await mutate();
    } catch (e) {
      alert(`Failed to disconnect: ${e.message}`);
    } finally {
      setDisconnecting(null);
    }
  };

  const filtered = (repos ?? []).filter((r) =>
    r.full_name.toLowerCase().includes(search.toLowerCase())
  );
  const connected = filtered.filter((r) => r.connected);
  const available = filtered.filter((r) => !r.connected);

  return (
    <div style={{ minHeight: '100vh', background: '#0f1117' }}>
      <header style={{
        padding: '16px 32px', borderBottom: '1px solid #1e2235',
        display: 'flex', alignItems: 'center', gap: 12,
      }}>
        <div style={{
          width: 32, height: 32, borderRadius: 8, background: '#3b82f6',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontWeight: 800, fontSize: 16,
        }}>D</div>
        <span style={{ fontWeight: 700, fontSize: 18 }}>DevPulse</span>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 16 }}>
          {connected.length > 0 && (
            <button
              onClick={() => navigate('/dashboard')}
              style={btnStyle('#3b82f6')}
            >
              Go to Dashboard →
            </button>
          )}
          <span style={{ fontSize: 13, color: '#94a3b8' }}>{user?.login}</span>
          <button onClick={logout} style={btnStyle('#1e2235')}>Sign out</button>
        </div>
      </header>

      <main style={{ padding: '32px', maxWidth: 860, margin: '0 auto' }}>
        <h2 style={{ color: '#f1f5f9', fontSize: 20, fontWeight: 700, margin: '0 0 6px' }}>
          Connect your repositories
        </h2>
        <p style={{ color: '#64748b', fontSize: 14, margin: '0 0 24px' }}>
          DevPulse installs a webhook on each repo you connect. GitHub sends events automatically — no polling, no setup beyond this.
        </p>

        <input
          placeholder="Search repos…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{
            width: '100%', boxSizing: 'border-box', padding: '10px 14px',
            background: '#1a1d27', border: '1px solid #2d3148', borderRadius: 8,
            color: '#f1f5f9', fontSize: 14, marginBottom: 24, outline: 'none',
          }}
        />

        {isLoading && <p style={{ color: '#64748b' }}>Loading your repositories…</p>}
        {error && <p style={{ color: '#f87171' }}>Failed to load repos: {error.message}</p>}

        {connected.length > 0 && (
          <section style={{ marginBottom: 32 }}>
            <h3 style={{ color: '#22c55e', fontSize: 13, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', margin: '0 0 12px' }}>
              Connected ({connected.length})
            </h3>
            {connected.map((repo) => (
              <RepoRow
                key={repo.github_id}
                repo={repo}
                connected
                loading={disconnecting === repo.github_id}
                onAction={() => handleDisconnect(repo)}
              />
            ))}
          </section>
        )}

        {available.length > 0 && (
          <section>
            <h3 style={{ color: '#64748b', fontSize: 13, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', margin: '0 0 12px' }}>
              Available ({available.length})
            </h3>
            {available.map((repo) => (
              <RepoRow
                key={repo.github_id}
                repo={repo}
                connected={false}
                loading={connecting === repo.github_id}
                onAction={() => handleConnect(repo)}
              />
            ))}
          </section>
        )}
      </main>
    </div>
  );
}

function RepoRow({ repo, connected, loading, onAction }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 14,
      padding: '12px 16px', background: '#1a1d27',
      border: `1px solid ${connected ? '#14532d' : '#2d3148'}`,
      borderRadius: 8, marginBottom: 8,
    }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ color: '#f1f5f9', fontSize: 14, fontWeight: 600 }}>{repo.full_name}</span>
          {repo.private && (
            <span style={{ fontSize: 11, color: '#94a3b8', background: '#1e2235', padding: '1px 6px', borderRadius: 4, border: '1px solid #2d3148' }}>
              private
            </span>
          )}
          {repo.language && (
            <span style={{ fontSize: 11, color: '#64748b' }}>{repo.language}</span>
          )}
        </div>
        {repo.description && (
          <p style={{ color: '#64748b', fontSize: 12, margin: '3px 0 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {repo.description}
          </p>
        )}
      </div>
      <button
        onClick={onAction}
        disabled={loading}
        style={btnStyle(connected ? '#2d1b1b' : '#1e3a5f', loading)}
      >
        {loading ? '…' : connected ? 'Disconnect' : 'Connect'}
      </button>
    </div>
  );
}

function btnStyle(bg, disabled = false) {
  return {
    padding: '7px 14px', background: disabled ? '#1a1d27' : bg,
    border: '1px solid #2d3148', borderRadius: 6,
    color: disabled ? '#475569' : '#f1f5f9', fontSize: 13,
    fontWeight: 500, cursor: disabled ? 'not-allowed' : 'pointer', whiteSpace: 'nowrap',
  };
}
