import { useQuery } from '@tanstack/react-query';
import { Link, NavLink, Outlet, useParams } from 'react-router-dom';
import { apiFetch } from '../../lib/api';
import { formatMoney } from '../../lib/format';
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
          <NavLink
            to={`/workspaces/${workspaceId}/invoices`}
            className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
          >
            Invoices &amp; Dues
          </NavLink>
          <NavLink
            to={`/workspaces/${workspaceId}/reminders`}
            className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
          >
            Reminders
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

interface DashboardSummaryResponse {
  totalOutstanding: number;
  overdueAmount: number;
  overdueCount: number;
  dueNext7DaysAmount: number;
  dueNext7DaysCount: number;
  ageingBuckets: {
    current: number;
    days1To30: number;
    days31To60: number;
    days61To90: number;
    days90Plus: number;
  };
  topCounterparties: Array<{
    counterpartyId: string;
    counterpartyName: string;
    counterpartyGstin: string;
    outstandingAmount: number;
    overdueAmount: number;
    invoiceCount: number;
  }>;
  recentActivity: Array<{
    id: string;
    action: string;
    entityType: string;
    createdAt: string;
  }>;
}

export function WorkspaceOverview() {
  const { workspaceId } = useParams<{ workspaceId: string }>();

  const { data, isLoading } = useQuery({
    queryKey: ['dashboard', workspaceId],
    queryFn: () => apiFetch<DashboardSummaryResponse>(`/workspaces/${workspaceId}/dashboard/summary`),
    enabled: Boolean(workspaceId),
  });

  const buckets = data?.ageingBuckets;
  const maxBucket = buckets
    ? Math.max(
        1,
        buckets.current,
        buckets.days1To30,
        buckets.days31To60,
        buckets.days61To90,
        buckets.days90Plus,
      )
    : 1;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22 }}>Receivables Overview</h1>
          <p style={{ color: 'var(--text-muted)', margin: '4px 0 0', fontSize: 14 }}>
            Live summary of outstanding balances, overdue invoices, and counterparty exposure.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <Link className="btn btn-secondary" to={`/workspaces/${workspaceId}/counterparties`}>
            Check GSTIN
          </Link>
          <Link className="btn btn-primary" to={`/workspaces/${workspaceId}/invoices`}>
            Manage Invoices
          </Link>
        </div>
      </div>

      {isLoading || !data ? (
        <div className="card" style={{ color: 'var(--text-muted)' }}>
          Loading receivables summary...
        </div>
      ) : (
        <>
          <div className="kpi-grid">
            <div className="kpi-card">
              <div className="kpi-label">Total Outstanding</div>
              <div className="kpi-value">{formatMoney(data.totalOutstanding)}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Overdue ({data.overdueCount} inv)</div>
              <div
                className="kpi-value"
                style={{ color: data.overdueAmount > 0 ? 'var(--danger)' : undefined }}
              >
                {formatMoney(data.overdueAmount)}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Due Next 7 Days ({data.dueNext7DaysCount} inv)</div>
              <div className="kpi-value" style={{ color: data.dueNext7DaysAmount > 0 ? 'var(--amber)' : undefined }}>
                {formatMoney(data.dueNext7DaysAmount)}
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20, marginBottom: 20 }}>
            <div className="card">
              <h2 style={{ margin: '0 0 14px', fontSize: 16 }}>Receivables Ageing</h2>
              <div style={{ display: 'grid', gap: 12 }}>
                {[
                  { label: 'Not Yet Due', val: data.ageingBuckets.current, color: '#0f766e' },
                  { label: '1–30 Days Overdue', val: data.ageingBuckets.days1To30, color: '#d97706' },
                  { label: '31–60 Days Overdue', val: data.ageingBuckets.days31To60, color: '#ea580c' },
                  { label: '61–90 Days Overdue', val: data.ageingBuckets.days61To90, color: '#dc2626' },
                  { label: '90+ Days Overdue', val: data.ageingBuckets.days90Plus, color: '#991b1b' },
                ].map((b) => (
                  <div key={b.label}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                      <span>{b.label}</span>
                      <strong>{formatMoney(b.val)}</strong>
                    </div>
                    <div style={{ height: 8, background: 'var(--slate-bg)', borderRadius: 999, overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${Math.round((b.val / maxBucket) * 100)}%`,
                          height: '100%',
                          background: b.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <h2 style={{ margin: '0 0 14px', fontSize: 16 }}>Top Outstanding Counterparties</h2>
              {data.topCounterparties.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: 13.5, margin: 0 }}>
                  No outstanding receivables recorded yet.
                </p>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Counterparty</th>
                        <th style={{ textAlign: 'right' }}>Outstanding</th>
                        <th style={{ textAlign: 'right' }}>Overdue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.topCounterparties.map((cp) => (
                        <tr key={cp.counterpartyId}>
                          <td>
                            <Link to={`/workspaces/${workspaceId}/counterparties/${cp.counterpartyId}`} style={{ fontWeight: 600 }}>
                              {cp.counterpartyName}
                            </Link>
                            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                              {cp.invoiceCount} open invoice(s)
                            </div>
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: 600 }}>
                            {formatMoney(cp.outstandingAmount)}
                          </td>
                          <td style={{ textAlign: 'right', color: cp.overdueAmount > 0 ? 'var(--danger)' : 'var(--text-muted)' }}>
                            {formatMoney(cp.overdueAmount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <div className="card">
            <h2 style={{ margin: '0 0 12px', fontSize: 16 }}>Recent Workspace Activity</h2>
            {data.recentActivity.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: 13.5, margin: 0 }}>No recent activity.</p>
            ) : (
              <div style={{ display: 'grid', gap: 8, fontSize: 13 }}>
                {data.recentActivity.map((act) => (
                  <div
                    key={act.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      paddingBottom: 8,
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    <span>
                      <span className="mono" style={{ fontWeight: 600 }}>{act.action}</span> · {act.entityType}
                    </span>
                    <span style={{ color: 'var(--text-muted)' }}>
                      {new Date(act.createdAt).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
