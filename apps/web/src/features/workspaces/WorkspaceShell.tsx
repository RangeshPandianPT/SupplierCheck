import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../auth/AuthContext';

interface WorkspaceDetailResponse {
  workspace: {
    id: string;
    name: string;
    businessType: string;
    timezone: string;
  };
  businessProfile: {
    legalName: string;
    gstin: string | null;
  } | null;
  currentRole: string;
}

export function WorkspaceShell() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const { logout } = useAuth();

  const { data, isLoading, error } = useQuery({
    queryKey: ['workspace', workspaceId],
    queryFn: () => apiFetch<WorkspaceDetailResponse>(`/workspaces/${workspaceId}`),
    enabled: Boolean(workspaceId),
  });

  if (isLoading) {
    return <div className="container">Loading workspace...</div>;
  }

  if (error || !data) {
    return (
      <div className="container">
        <div className="alert-error">Unable to load workspace or access denied.</div>
        <Link to="/workspaces">Back to workspaces</Link>
      </div>
    );
  }

  return (
    <div className="container">
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingBottom: 16,
          borderBottom: '1px solid var(--border)',
          marginBottom: 24,
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 20 }}>{data.workspace.name}</h1>
          <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            Role: <span className="badge">{data.currentRole}</span> · {data.workspace.timezone}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          <Link className="btn btn-secondary" to="/workspaces">
            Switch workspace
          </Link>
          <button className="btn btn-secondary" onClick={logout}>
            Sign out
          </button>
        </div>
      </header>

      <div className="card">
        <h2 style={{ marginTop: 0, fontSize: 16 }}>Phase 2 Foundation Active</h2>
        <p style={{ color: 'var(--text-muted)', marginBottom: 0 }}>
          Workspace tenant isolation and RBAC are active. Counterparties, GST verification (Phase 3),
          invoices (Phase 4), and email reminders (Phase 5) will plug into this shell.
        </p>
      </div>
    </div>
  );
}
