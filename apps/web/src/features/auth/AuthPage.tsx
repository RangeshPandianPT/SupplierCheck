import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch, ApiClientError } from '../../lib/api';
import { useAuth } from './AuthContext';

export function AuthPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { refreshUser } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'register') {
        await apiFetch('/auth/register', {
          method: 'POST',
          body: JSON.stringify({ name, email, password }),
        });
      } else {
        await apiFetch('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
      }
      await refreshUser();
      navigate('/workspaces');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to authenticate');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-split">
      <div className="auth-hero">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 40 }}>
            <div className="brand-mark">SC</div>
            <span style={{ fontWeight: 700, fontSize: 18 }}>Supplier Check</span>
          </div>
          <h1 style={{ fontSize: 34, lineHeight: 1.2, margin: '0 0 16px' }}>
            Verify before you transact.
            <br />
            Track until you get paid.
          </h1>
          <p style={{ color: '#cbd5e1', fontSize: 16, maxWidth: 440, margin: 0 }}>
            Built for Indian manufacturers, wholesalers, and CA teams. Check GST registration and
            return filing signals with clear evidence, then manage receivables with confidence.
          </p>
        </div>

        <div style={{ display: 'grid', gap: 12, fontSize: 14, color: '#cbd5e1' }}>
          <div>✓ Evidence-backed GSTIN checks with source &amp; timestamps</div>
          <div>✓ Workspace-isolated counterparty &amp; invoice records</div>
          <div>✓ User-approved payment follow-ups</div>
        </div>
      </div>

      <div className="auth-form-pane">
        <div className="card" style={{ width: '100%', maxWidth: 420, padding: 30 }}>
          <h2 style={{ marginTop: 0, marginBottom: 6, fontSize: 22 }}>
            {mode === 'login' ? 'Sign in' : 'Create your account'}
          </h2>
          <p style={{ color: 'var(--text-muted)', marginTop: 0, marginBottom: 22, fontSize: 14 }}>
            {mode === 'login'
              ? 'Access your business workspace'
              : 'Start verifying buyers and suppliers'}
          </p>

          {error && <div className="alert-error">{error}</div>}

          <form onSubmit={handleSubmit}>
            {mode === 'register' && (
              <div className="field">
                <label htmlFor="name">Full name</label>
                <input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  minLength={2}
                  placeholder="e.g. Ramesh Kumar"
                />
              </div>
            )}

            <div className="field">
              <label htmlFor="email">Work email</label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="accounts@company.in"
              />
            </div>

            <div className="field">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                placeholder="Minimum 8 characters"
              />
            </div>

            <button className="btn btn-primary" style={{ width: '100%', marginTop: 6 }} type="submit" disabled={submitting}>
              {submitting ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create account'}
            </button>
          </form>

          <div style={{ marginTop: 18, paddingTop: 18, borderTop: '1px solid var(--border)' }}>
            {mode === 'login' ? (
              <button
                type="button"
                className="btn btn-secondary"
                style={{ width: '100%' }}
                onClick={() => {
                  setError(null);
                  setMode('register');
                }}
              >
                New to Supplier Check? Create account
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-secondary"
                style={{ width: '100%' }}
                onClick={() => {
                  setError(null);
                  setMode('login');
                }}
              >
                Already have an account? Sign in
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
