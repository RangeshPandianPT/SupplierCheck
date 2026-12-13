import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { BUSINESS_TYPES, type BusinessType } from '@supplier-check/shared';
import { apiFetch, ApiClientError } from '../../lib/api';
import { useAuth } from '../auth/AuthContext';

interface WorkspaceItem {
  id: string;
  name: string;
  businessType: BusinessType;
  role: string;
}

export function WorkspaceSetupPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [businessType, setBusinessType] = useState<BusinessType>('manufacturer');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['workspaces'],
    queryFn: () => apiFetch<{ workspaces: WorkspaceItem[] }>('/workspaces'),
  });

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ workspace: WorkspaceItem }>('/workspaces', {
        method: 'POST',
        body: JSON.stringify({ name, businessType, timezone: 'Asia/Kolkata' }),
      });
      await queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      navigate(`/workspaces/${res.workspace.id}`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to create workspace');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="container" style={{ maxWidth: 720 }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22 }}>Your Workspaces</h1>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 14 }}>Signed in as {user?.email}</p>
        </div>
        <button className="btn btn-secondary" onClick={logout}>
          Sign out
        </button>
      </header>

      <div className="card" style={{ marginBottom: 24 }}>
        <h2 style={{ marginTop: 0, fontSize: 16 }}>Select a workspace</h2>
        {isLoading ? (
          <p style={{ color: 'var(--text-muted)' }}>Loading workspaces...</p>
        ) : data?.workspaces.length ? (
          <div style={{ display: 'grid', gap: 12 }}>
            {data.workspaces.map((ws) => (
              <div
                key={ws.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: 12,
                  border: '1px solid var(--border)',
                  borderRadius: 6,
                }}
              >
                <div>
                  <strong>{ws.name}</strong>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {ws.businessType} · Role: <span className="badge">{ws.role}</span>
                  </div>
                </div>
                <button className="btn btn-primary" onClick={() => navigate(`/workspaces/${ws.id}`)}>
                  Open
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p style={{ color: 'var(--text-muted)', marginBottom: 0 }}>
            No workspaces yet. Create your first business workspace below.
          </p>
        )}
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0, fontSize: 16 }}>Create new workspace</h2>
        {error && <div className="alert-error">{error}</div>}
        <form onSubmit={handleCreate}>
          <div className="field">
            <label htmlFor="ws-name">Business / Workspace Name</label>
            <input
              id="ws-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              minLength={2}
              placeholder="e.g. Ambattur Precision Castings"
            />
          </div>
          <div className="field">
            <label htmlFor="ws-type">Business Type</label>
            <select
              id="ws-type"
              value={businessType}
              onChange={(e) => setBusinessType(e.target.value as BusinessType)}
            >
              {BUSINESS_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <button className="btn btn-primary" type="submit" disabled={submitting}>
            {submitting ? 'Creating...' : 'Create workspace'}
          </button>
        </form>
      </div>
    </div>
  );
}
