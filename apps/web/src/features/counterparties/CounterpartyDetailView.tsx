import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import type {
  NormalisedGstData,
  PartyType,
  RiskIndicatorEvidence,
  RiskSeverity,
  VerificationStatus,
} from '@supplier-check/shared';
import { CheckSummaryPill, SeverityPill } from '../../components/StatusPill';
import { apiFetch, ApiClientError } from '../../lib/api';

interface RiskIndicatorItem {
  id: string;
  code: string;
  severity: RiskSeverity;
  explanation: string;
  evidenceJson: RiskIndicatorEvidence;
}

interface GstCheckItem {
  id: string;
  provider: string;
  providerReference: string | null;
  verificationStatus: VerificationStatus;
  normalisedDataJson: NormalisedGstData | null;
  checkedAt: string;
  expiresAt: string | null;
  indicators?: RiskIndicatorItem[];
}

interface CounterpartyDetailResponse {
  counterparty: {
    id: string;
    legalName: string;
    tradeName: string | null;
    gstin: string;
    partyType: PartyType;
    contactName: string | null;
    email: string | null;
    phone: string | null;
    notes: string | null;
    archivedAt: string | null;
  };
  checks: GstCheckItem[];
}

export function CounterpartyDetailView() {
  const { workspaceId, counterpartyId } = useParams<{ workspaceId: string; counterpartyId: string }>();
  const queryClient = useQueryClient();

  const [running, setRunning] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['counterparty', workspaceId, counterpartyId],
    queryFn: () =>
      apiFetch<CounterpartyDetailResponse>(`/workspaces/${workspaceId}/counterparties/${counterpartyId}`),
    enabled: Boolean(workspaceId && counterpartyId),
  });

  async function runCheck(forceRefresh: boolean) {
    setRunning(true);
    setActionErr(null);
    setActionMsg(null);
    try {
      const res = await apiFetch<{ check: GstCheckItem; reusedCache: boolean }>(
        `/workspaces/${workspaceId}/counterparties/${counterpartyId}/checks`,
        {
          method: 'POST',
          body: JSON.stringify({ forceRefresh }),
        },
      );
      await queryClient.invalidateQueries({ queryKey: ['counterparty', workspaceId, counterpartyId] });
      await queryClient.invalidateQueries({ queryKey: ['counterparties', workspaceId] });
      setActionMsg(
        res.reusedCache
          ? 'Showing recent verified check within the 24-hour freshness window.'
          : 'GSTIN verification completed and recorded.',
      );
    } catch (err) {
      setActionErr(err instanceof ApiClientError ? err.message : 'Unable to run verification');
    } finally {
      setRunning(false);
    }
  }

  if (isLoading) return <div style={{ color: 'var(--text-muted)' }}>Loading counterparty profile...</div>;
  if (error || !data) {
    return (
      <div>
        <div className="alert-error">Unable to load counterparty details.</div>
        <Link to={`/workspaces/${workspaceId}/counterparties`}>← Back to Counterparties</Link>
      </div>
    );
  }

  const { counterparty, checks } = data;
  const latestCheck = checks[0] ?? null;
  const gstData = latestCheck?.normalisedDataJson ?? null;

  return (
    <div>
      <div style={{ marginBottom: 16, fontSize: 13.5 }}>
        <Link to={`/workspaces/${workspaceId}/counterparties`}>← Back to Counterparties</Link>
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0, fontSize: 22 }}>{counterparty.legalName}</h1>
              <span className="badge" style={{ textTransform: 'capitalize' }}>
                {counterparty.partyType}
              </span>
              <CheckSummaryPill
                verificationStatus={latestCheck?.verificationStatus}
                indicators={latestCheck?.indicators}
              />
            </div>
            <div style={{ marginTop: 6, color: 'var(--text-secondary)', fontSize: 14 }}>
              GSTIN: <span className="mono" style={{ fontWeight: 600 }}>{counterparty.gstin}</span>
              {counterparty.tradeName ? ` · Trade Name: ${counterparty.tradeName}` : ''}
            </div>
            {(counterparty.contactName || counterparty.email || counterparty.phone) && (
              <div style={{ marginTop: 8, color: 'var(--text-muted)', fontSize: 13 }}>
                {[counterparty.contactName, counterparty.email, counterparty.phone].filter(Boolean).join(' · ')}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn btn-primary" onClick={() => runCheck(false)} disabled={running}>
              {running ? 'Checking...' : latestCheck ? 'Verify / Use Cache' : 'Run GSTIN Check'}
            </button>
            {latestCheck && (
              <button className="btn btn-secondary" onClick={() => runCheck(true)} disabled={running}>
                Force Refresh
              </button>
            )}
          </div>
        </div>
        {counterparty.notes && (
          <p style={{ margin: '14px 0 0', paddingTop: 12, borderTop: '1px solid var(--border)', fontSize: 13.5, color: 'var(--text-secondary)' }}>
            <strong>Notes:</strong> {counterparty.notes}
          </p>
        )}
      </div>

      {actionErr && <div className="alert-error">{actionErr}</div>}
      {actionMsg && (
        <div className="card" style={{ marginBottom: 16, padding: '10px 14px', background: 'var(--primary-soft)', borderColor: '#bfdbfe', fontSize: 13.5 }}>
          {actionMsg}
        </div>
      )}

      {gstData?.isMockData && (
        <div className="alert-warning">
          <strong>Development Mock Data:</strong> This result came from the local <code>dev_mock</code>{' '}
          adapter for workflow testing. Connect an authorised GST provider before relying on checks for live credit decisions.
        </div>
      )}

      {!latestCheck ? (
        <div className="card" style={{ textAlign: 'center', padding: 40 }}>
          <h2 style={{ margin: '0 0 8px', fontSize: 18 }}>No GSTIN checks recorded yet</h2>
          <p style={{ color: 'var(--text-muted)', margin: '0 0 18px', fontSize: 14 }}>
            Run an evidence-based check to inspect registration status, filing frequency, and return history.
          </p>
          <button className="btn btn-primary" onClick={() => runCheck(false)} disabled={running}>
            {running ? 'Checking...' : 'Run First GSTIN Check'}
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 20 }}>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 17 }}>Risk Indicators &amp; Evidence</h2>
              <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Checked {new Date(latestCheck.checkedAt).toLocaleString('en-IN')} · Provider:{' '}
                <code>{latestCheck.provider}</code>
              </span>
            </div>

            <div style={{ display: 'grid', gap: 14 }}>
              {(latestCheck.indicators ?? []).map((ind) => (
                <div
                  key={ind.id}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    padding: 16,
                    background: 'var(--surface-subtle)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8, flexWrap: 'wrap' }}>
                    <SeverityPill severity={ind.severity} />
                    <strong style={{ fontSize: 14.5 }}>{ind.explanation}</strong>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                      gap: 10,
                      marginTop: 12,
                      fontSize: 13,
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <div>
                      <strong>Observed:</strong> {ind.evidenceJson.observed}
                    </div>
                    <div>
                      <strong>Source:</strong> {ind.evidenceJson.source}
                    </div>
                    <div>
                      <strong>Rule:</strong> <span className="mono">{ind.evidenceJson.ruleId}</span>
                    </div>
                    <div>
                      <strong>Suggested Next Step:</strong> {ind.evidenceJson.suggestedNextStep}
                    </div>
                  </div>
                  <div style={{ marginTop: 8, fontSize: 12, color: 'var(--text-muted)' }}>
                    <strong>Limitations:</strong> {ind.evidenceJson.limitations}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {gstData && (
            <div className="card">
              <h2 style={{ margin: '0 0 14px', fontSize: 17 }}>Registration &amp; Filing Snapshot</h2>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: 14,
                  marginBottom: 18,
                  fontSize: 13.5,
                }}
              >
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Registration Status</div>
                  <strong style={{ textTransform: 'capitalize' }}>{gstData.registrationStatus}</strong>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Registered On</div>
                  <strong>{gstData.registrationDate ?? '—'}</strong>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Filing Frequency</div>
                  <strong style={{ textTransform: 'capitalize' }}>{gstData.filingFrequency}</strong>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>State / Taxpayer Type</div>
                  <strong>
                    {gstData.stateName ?? '—'} · {gstData.taxpayerType ?? '—'}
                  </strong>
                </div>
              </div>

              {gstData.recentFilings.length > 0 ? (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Return</th>
                        <th>Period</th>
                        <th>Status</th>
                        <th>Filed Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {gstData.recentFilings.map((f, idx) => (
                        <tr key={`${f.returnType}-${f.period}-${idx}`}>
                          <td style={{ fontWeight: 600 }}>{f.returnType}</td>
                          <td className="mono">{f.period}</td>
                          <td>
                            <span
                              className={`status-pill ${
                                f.status === 'filed'
                                  ? 'pill-info'
                                  : f.status === 'missed'
                                    ? 'pill-concern'
                                    : 'pill-unknown'
                              }`}
                            >
                              {f.status}
                            </span>
                          </td>
                          <td>{f.filedDate ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p style={{ color: 'var(--text-muted)', fontSize: 13.5, margin: 0 }}>
                  No recent return filing records were returned by the provider.
                </p>
              )}
            </div>
          )}

          <div className="card">
            <h2 style={{ margin: '0 0 12px', fontSize: 17 }}>Verification History ({checks.length})</h2>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Checked At</th>
                    <th>Status</th>
                    <th>Provider</th>
                    <th>Reference</th>
                  </tr>
                </thead>
                <tbody>
                  {checks.map((c) => (
                    <tr key={c.id}>
                      <td>{new Date(c.checkedAt).toLocaleString('en-IN')}</td>
                      <td>
                        <CheckSummaryPill verificationStatus={c.verificationStatus} indicators={c.indicators} />
                      </td>
                      <td className="mono">{c.provider}</td>
                      <td className="mono">{c.providerReference ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
