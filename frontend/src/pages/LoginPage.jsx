import { API_URL } from '../api/client.js';

export function LoginPage() {
  const handleLogin = () => {
    window.location.href = `${API_URL}/auth/github`;
  };

  const params = new URLSearchParams(window.location.search);
  const error = params.get('error');

  return (
    <div style={{
      minHeight: '100vh', background: '#0f1117',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <div style={{
        background: '#1a1d27', border: '1px solid #2d3148', borderRadius: 16,
        padding: '48px 56px', textAlign: 'center', maxWidth: 420, width: '100%',
      }}>
        <div style={{
          width: 48, height: 48, borderRadius: 12, background: '#3b82f6',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontWeight: 800, fontSize: 22, margin: '0 auto 20px',
        }}>D</div>

        <h1 style={{ color: '#f1f5f9', fontSize: 24, fontWeight: 700, margin: '0 0 8px' }}>
          DevPulse
        </h1>
        <p style={{ color: '#64748b', fontSize: 14, margin: '0 0 32px', lineHeight: 1.5 }}>
          Real-time engineering analytics for your GitHub repos.
          Track PR cycle times, developer velocity, and deploy confidence.
        </p>

        {error && (
          <div style={{
            background: '#2d1b1b', border: '1px solid #7f1d1d', borderRadius: 8,
            padding: '10px 14px', marginBottom: 20, fontSize: 13, color: '#fca5a5',
          }}>
            Authentication failed. Please try again.
          </div>
        )}

        <button
          onClick={handleLogin}
          style={{
            width: '100%', padding: '12px 20px', background: '#24292f',
            border: '1px solid #3d444d', borderRadius: 8, color: '#f1f5f9',
            fontSize: 15, fontWeight: 600, cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
          }}
        >
          <GithubIcon />
          Continue with GitHub
        </button>

        <p style={{ color: '#475569', fontSize: 12, marginTop: 20, lineHeight: 1.6 }}>
          DevPulse will register webhooks on repos you select.
          You can disconnect any repo at any time.
        </p>
      </div>
    </div>
  );
}

function GithubIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 0C5.374 0 0 5.373 0 12c0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23A11.509 11.509 0 0112 5.803c1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576C20.566 21.797 24 17.3 24 12c0-6.627-5.373-12-12-12z" />
    </svg>
  );
}
