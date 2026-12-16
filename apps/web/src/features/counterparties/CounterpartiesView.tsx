import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { PARTY_TYPES, type PartyType, type RiskSeverity, type VerificationStatus } from '@supplier-check/shared';
import { CheckSummaryPill } from '../../components/StatusPill';
import { apiFetch, ApiClientError } from '../../lib/api';

interface CounterpartyItem {
  id: string;
  legalName: string;
  tradeName: string | null;
  gstin: string;
  partyType: PartyType;
  contactName: string | null;
  email: string | null;
  archivedAt: string | null;
  latestCheck: {
    id: string;
    verificationStatus: VerificationStatus;
    checkedAt: string;
    indicators?: Array<{ severity: RiskSeverity; code: string }>;
  } | null;
}

export function CounterpartiesView({ currentRole }: { currentRole: string }) {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [partyType, setPartyType] = useState<string>('');
  const [showModal, setShowModal] = useState(false);

  // Form state
  const [legalName, setLegalName] = useState('');
  const [tradeName, setTradeName] = useState('');
  const [gstin, setGstin] = useState('');
  const [newPartyType, setNewPartyType] = useState<PartyType>('buyer');
  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const queryParams = new URLSearchParams();
  if (search.trim()) queryParams.set('search', search.trim());
  if (partyType) queryParams.set('partyType', partyType);

  const { data, isLoading, error } = useQuery({
    queryKey: ['counterparties', workspaceId, search, partyType],
    queryFn: () =>
      apiFetch<{ counterparties: CounterpartyItem[] }>(
        `/workspaces/${workspaceId}/counterparties?${queryParams.toString()}`,
      ),
    enabled: Boolean(workspaceId),
  });

  const list = data?.counterparties ?? [];
  const totalCount = list.length;
  const checkedCount = list.filter((c) => c.latestCheck !== null).length;
  const flaggedCount = list.filter((c) =>
    c.latestCheck?.indicators?.some((i) => i.severity === 'concern' || i.severity === 'needs_review'),
  ).length;
  const uncheckedCount = totalCount - checkedCount;

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      await apiFetch(`/workspaces/${workspaceId}/counterparties`, {
        method: 'POST',
        body: JSON.stringify({
          legalName,
          tradeName,
          gstin,
          partyType: newPartyType,
          contactName,
          email,
          phone,
          notes,
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ['counterparties', workspaceId] });
      setShowModal(false);
      setLegalName('');
      setTradeName('');
      setGstin('');
      setContactName('');
      setEmail('');
      setPhone('');
      setNotes('');
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to add counterparty');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleArchive(id: string, name: string) {
    if (!window.confirm(`Archive "${name}"? Financial and check history will be preserved.`)) return;
    await apiFetch(`/workspaces/${workspaceId}/counterparties/${id}/archive`, { method: 'POST' });
    await queryClient.invalidateQueries({ queryKey: ['counterparties', workspaceId] });
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, gap: 16, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22 }}>Counterparties</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--text-muted)', fontSize: 14 }}>
            Verify buyers and suppliers by GSTIN before extending credit or paying advances.
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowModal(true)}>
          + Add Counterparty
        </button>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Active Parties</div>
          <div className="kpi-value">{totalCount}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Verified</div>
          <div className="kpi-value">{checkedCount}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Flagged / Review</div>
          <div className="kpi-value" style={{ color: flaggedCount > 0 ? 'var(--amber)' : undefined }}>
            {flaggedCount}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Awaiting Check</div>
          <div className="kpi-value">{uncheckedCount}</div>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            gap: 12,
            flexWrap: 'wrap',
            alignItems: 'center',
          }}
        >
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by legal name, trade name, or GSTIN..."
            style={{
              flex: '1 1 260px',
              padding: '8px 12px',
              border: '1px solid var(--border-strong)',
              borderRadius: 7,
              fontSize: 14,
            }}
          />
          <select
            value={partyType}
            onChange={(e) => setPartyType(e.target.value)}
            style={{
              padding: '8px 12px',
              border: '1px solid var(--border-strong)',
              borderRadius: 7,
              fontSize: 14,
              background: '#fff',
            }}
          >
            <option value="">All types</option>
            <option value="buyer">Buyers</option>
            <option value="supplier">Suppliers</option>
            <option value="both">Both</option>
          </select>
        </div>

        {isLoading ? (
          <div style={{ padding: 32, color: 'var(--text-muted)' }}>Loading counterparties...</div>
        ) : error ? (
          <div style={{ padding: 20 }}>
            <div className="alert-error">Failed to load counterparties.</div>
          </div>
        ) : list.length === 0 ? (
          <div style={{ padding: 48, textAlign: 'center' }}>
            <h3 style={{ margin: '0 0 8px' }}>No counterparties yet</h3>
            <p style={{ color: 'var(--text-muted)', margin: '0 0 18px', fontSize: 14 }}>
              Add your first buyer or supplier with their 15-character GSTIN to run an evidence-based check.
            </p>
            <button className="btn btn-primary" onClick={() => setShowModal(true)}>
              + Add First Counterparty
            </button>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Business Name</th>
                  <th>GSTIN</th>
                  <th>Type</th>
                  <th>Latest Verification</th>
                  <th>Last Checked</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.map((cp) => (
                  <tr key={cp.id}>
                    <td>
                      <Link to={`/workspaces/${workspaceId}/counterparties/${cp.id}`} style={{ fontWeight: 600 }}>
                        {cp.legalName}
                      </Link>
                      {cp.tradeName && (
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{cp.tradeName}</div>
                      )}
                    </td>
                    <td className="mono">{cp.gstin}</td>
                    <td>
                      <span className="badge" style={{ textTransform: 'capitalize' }}>
                        {cp.partyType}
                      </span>
                    </td>
                    <td>
                      <CheckSummaryPill
                        verificationStatus={cp.latestCheck?.verificationStatus}
                        indicators={cp.latestCheck?.indicators}
                      />
                    </td>
                    <td style={{ color: 'var(--text-muted)', fontSize: 13 }}>
                      {cp.latestCheck ? new Date(cp.latestCheck.checkedAt).toLocaleDateString('en-IN') : '—'}
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <Link
                        className="btn btn-secondary btn-sm"
                        to={`/workspaces/${workspaceId}/counterparties/${cp.id}`}
                        style={{ marginRight: 8 }}
                      >
                        Inspect &amp; Check
                      </Link>
                      {(currentRole === 'owner' || currentRole === 'admin') && (
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleArchive(cp.id, cp.legalName)}
                        >
                          Archive
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="add-cp-title">
          <div className="modal-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h2 id="add-cp-title" style={{ margin: 0, fontSize: 18 }}>
                Add Counterparty
              </h2>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowModal(false)}>
                Close
              </button>
            </div>

            {formError && <div className="alert-error">{formError}</div>}

            <form onSubmit={handleCreate}>
              <div className="field">
                <label htmlFor="cp-legal">Legal Business Name *</label>
                <input
                  id="cp-legal"
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  required
                  placeholder="e.g. Sri Murugan Steels Pvt Ltd"
                />
              </div>

              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="cp-gstin">15-Character GSTIN *</label>
                  <input
                    id="cp-gstin"
                    className="mono"
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value.toUpperCase())}
                    required
                    maxLength={15}
                    placeholder="33AAPFU0939F1Z5"
                  />
                </div>
                <div className="field">
                  <label htmlFor="cp-type">Relationship Type *</label>
                  <select
                    id="cp-type"
                    value={newPartyType}
                    onChange={(e) => setNewPartyType(e.target.value as PartyType)}
                  >
                    {PARTY_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="cp-trade">Trade Name</label>
                  <input
                    id="cp-trade"
                    value={tradeName}
                    onChange={(e) => setTradeName(e.target.value)}
                    placeholder="Optional"
                  />
                </div>
                <div className="field">
                  <label htmlFor="cp-contact">Primary Contact</label>
                  <input
                    id="cp-contact"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="e.g. Karthik (Accounts)"
                  />
                </div>
              </div>

              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="cp-email">Accounts Email</label>
                  <input
                    id="cp-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="accounts@party.in"
                  />
                </div>
                <div className="field">
                  <label htmlFor="cp-phone">Phone</label>
                  <input
                    id="cp-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98400 00000"
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="cp-notes">Internal Notes</label>
                <textarea
                  id="cp-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Credit terms, reference, or remarks..."
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Saving...' : 'Save Counterparty'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
