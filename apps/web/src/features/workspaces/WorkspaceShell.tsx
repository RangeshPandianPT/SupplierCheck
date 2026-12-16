import { useQuery } from '@tanstack/react-query';
import { Link, NavLink, Outlet, useParams } from 'react-router-dom';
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
  const { user, logout } = useAuth();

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
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-mark">SC</div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15, color: '#fff' }}>Supplier Check</div>
            <div style={{ fontSize: 11.5, color: '#94a3b8' }}>MSME Credit &amp; Dues</div>
          </div>
        </div>

        <nav className="nav-list" aria-label="Workspace navigation">
          <NavLink
            end
            to={`/workspaces/${workspaceId}`}
            className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
          >
            Overview
          </NavLink>
          <NavLink
            to={`/workspaces/${workspaceId}/counterparties`}
            className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
          >
            Counterparties &amp; GST
          </NavLink>
        </nav>

        <div style={{ borderTop: '1px solid #1e293b', paddingTop: 14, fontSize: 12.5, color: '#94a3b8' }}>
          <div style={{ color: '#e2e8f0', fontWeight: 600 }}>{user?.name}</div>
          <div style={{ marginBottom: 10 }}>{user?.email}</div>
          <Link to="/workspaces" style={{ color: '#93c5fd', fontSize: 12.5 }}>
            Switch workspace
          </Link>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div>
            <strong style={{ fontSize: 15 }}>{data.workspace.name}</strong>
            <span style={{ marginLeft: 10 }} className="badge">
              {data.currentRole}
            </span>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={logout}>
            Sign out
          </button>
        </header>

        <main className="page-content">
          <Outlet context={{ workspace: data.workspace, currentRole: data.currentRole }} />
        </main>
      </div>
    </div>
  );
}

export function WorkspaceOverview() {
  const { workspaceId } = useParams<{ workspaceId: string }>();

  return (
    <div>
      <h1 style={{ margin: '0 0 6px', fontSize: 22 }}>Workspace Overview</h1>
      <p style={{ color: 'var(--text-muted)', marginTop: 0, marginBottom: 22, fontSize: 14 }}>
        Verify buyers and suppliers before extending credit, then track invoices and payment follow-ups.
      </p>

      <div className="kpi-grid">
        <div className="card">
          <h2 style={{ margin: '0 0 8px', fontSize: 16 }}>1. Counterparty &amp; GST Checks</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13.5, margin: '0 0 14px' }}>
            Add buyers or suppliers by GSTIN and inspect registration status, filing frequency, and risk indicators.
          </p>
          <Link className="btn btn-primary btn-sm" to={`/workspaces/${workspaceId}/counterparties`}>
            Open Counterparties →
          </Link>
        </div>

        <div className="card">
          <h2 style={{ margin: '0 0 8px', fontSize: 16 }}>2. Invoices &amp; Receivables</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13.5, margin: 0 }}>
            Scheduled for Phase 4: manual invoice entry, CSV import preview, partial payments, and ageing buckets.
          </p>
        </div>

        <div className="card">
          <h2 style={{ margin: '0 0 8px', fontSize: 16 }}>3. Approved Reminders</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13.5, margin: 0 }}>
            Scheduled for Phase 5: factual email templates with human review before every outbound send.
          </p>
        </div>
      </div>
    </div>
  );
}
