import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { INVOICE_STATUSES, type InvoiceStatus } from '@supplier-check/shared';
import { apiFetch, ApiClientError } from '../../lib/api';
import { formatMoney, formatShortDate } from '../../lib/format';

interface InvoiceItem {
  id: string;
  counterpartyId: string;
  counterpartyName: string;
  counterpartyGstin: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  currency: string;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
  status: InvoiceStatus;
}

interface CounterpartyOption {
  id: string;
  legalName: string;
  gstin: string;
}

interface CsvPreviewRow {
  rowNumber: number;
  valid: boolean;
  errors: string[];
  counterpartyName: string | null;
  counterpartyGstin: string;
  invoiceNumber: string;
  dueDate: string;
  totalAmount: number;
}

interface CsvPreviewResult {
  totalRows: number;
  validCount: number;
  errorCount: number;
  headerError?: string;
  rows: CsvPreviewRow[];
}

export function InvoiceStatusPill({ status }: { status: InvoiceStatus }) {
  const map: Record<InvoiceStatus, { label: string; cls: string }> = {
    paid: { label: '✓ Paid', cls: 'pill-info' },
    open: { label: '• Open', cls: 'pill-neutral' },
    partially_paid: { label: '◐ Partial', cls: 'pill-needs_review' },
    overdue: { label: '▲ Overdue', cls: 'pill-concern' },
    draft: { label: 'Draft', cls: 'pill-unknown' },
    cancelled: { label: 'Cancelled', cls: 'pill-unknown' },
  };
  const m = map[status] ?? map.open;
  return <span className={`status-pill ${m.cls}`}>{m.label}</span>;
}

export function InvoicesView() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<string>('');
  const [cpFilter, setCpFilter] = useState<string>('');
  const [showCreate, setShowCreate] = useState(false);
  const [showCsv, setShowCsv] = useState(false);

  // Create form
  const [counterpartyId, setCounterpartyId] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  });
  const [subtotalAmount, setSubtotalAmount] = useState('');
  const [taxAmount, setTaxAmount] = useState('0');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // CSV state
  const [csvText, setCsvText] = useState('');
  const [csvPreview, setCsvPreview] = useState<CsvPreviewResult | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [csvBusy, setCsvBusy] = useState(false);

  const params = new URLSearchParams();
  if (statusFilter) params.set('status', statusFilter);
  if (cpFilter) params.set('counterpartyId', cpFilter);

  const { data, isLoading, error } = useQuery({
    queryKey: ['invoices', workspaceId, statusFilter, cpFilter],
    queryFn: () =>
      apiFetch<{ invoices: InvoiceItem[] }>(
        `/workspaces/${workspaceId}/invoices?${params.toString()}`,
      ),
    enabled: Boolean(workspaceId),
  });

  const { data: cpData } = useQuery({
    queryKey: ['counterparties', workspaceId, 'all-active'],
    queryFn: () =>
      apiFetch<{ counterparties: CounterpartyOption[] }>(`/workspaces/${workspaceId}/counterparties`),
    enabled: Boolean(workspaceId),
  });

  const invoices = data?.invoices ?? [];
  const counterparties = cpData?.counterparties ?? [];
  const computedTotal =
    Math.round(((Number(subtotalAmount) || 0) + (Number(taxAmount) || 0)) * 100) / 100;

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      await apiFetch(`/workspaces/${workspaceId}/invoices`, {
        method: 'POST',
        body: JSON.stringify({
          counterpartyId,
          invoiceNumber,
          invoiceDate,
          dueDate,
          currency: 'INR',
          subtotalAmount: Number(subtotalAmount),
          taxAmount: Number(taxAmount) || 0,
          totalAmount: computedTotal,
          notes,
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ['invoices', workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard', workspaceId] });
      setShowCreate(false);
      setInvoiceNumber('');
      setSubtotalAmount('');
      setTaxAmount('0');
      setNotes('');
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to create invoice');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setCsvPreview(null);
    setCsvError(null);
  }

  async function handlePreviewCsv() {
    setCsvError(null);
    setCsvBusy(true);
    try {
      const res = await apiFetch<CsvPreviewResult>(
        `/workspaces/${workspaceId}/invoices/import/preview`,
        {
          method: 'POST',
          body: JSON.stringify({ csvText }),
        },
      );
      setCsvPreview(res);
    } catch (err) {
      setCsvError(err instanceof ApiClientError ? err.message : 'Preview failed');
    } finally {
      setCsvBusy(false);
    }
  }

  async function handleCommitCsv() {
    setCsvError(null);
    setCsvBusy(true);
    try {
      await apiFetch(`/workspaces/${workspaceId}/invoices/import/commit`, {
        method: 'POST',
        body: JSON.stringify({ csvText }),
      });
      await queryClient.invalidateQueries({ queryKey: ['invoices', workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard', workspaceId] });
      setShowCsv(false);
      setCsvText('');
      setCsvPreview(null);
    } catch (err) {
      setCsvError(err instanceof ApiClientError ? err.message : 'Import failed');
    } finally {
      setCsvBusy(false);
    }
  }

  const apiBase = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 20,
          gap: 14,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 22 }}>Invoices &amp; Receivables</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--text-muted)', fontSize: 14 }}>
            Track due dates, partial settlements, and overdue balances across counterparties.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <a
            className="btn btn-secondary"
            href={`${apiBase}/workspaces/${workspaceId}/invoices/export?${params.toString()}`}
          >
            Export CSV
          </a>
          <button className="btn btn-secondary" onClick={() => setShowCsv(true)}>
            Import CSV
          </button>
          <button
            className="btn btn-primary"
            onClick={() => {
              if (!counterpartyId && counterparties[0]) setCounterpartyId(counterparties[0].id);
              setShowCreate(true);
            }}
          >
            + Add Invoice
          </button>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            gap: 12,
            flexWrap: 'wrap',
            alignItems: 'center',
          }}
        >
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{
              padding: '8px 12px',
              border: '1px solid var(--border-strong)',
              borderRadius: 7,
              fontSize: 13.5,
              background: '#fff',
            }}
          >
            <option value="">All statuses</option>
            {INVOICE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.replace('_', ' ')}
              </option>
            ))}
          </select>

          <select
            value={cpFilter}
            onChange={(e) => setCpFilter(e.target.value)}
            style={{
              padding: '8px 12px',
              border: '1px solid var(--border-strong)',
              borderRadius: 7,
              fontSize: 13.5,
              background: '#fff',
            }}
          >
            <option value="">All counterparties</option>
            {counterparties.map((c) => (
              <option key={c.id} value={c.id}>
                {c.legalName}
              </option>
            ))}
          </select>
        </div>

        {isLoading ? (
          <div style={{ padding: 32, color: 'var(--text-muted)' }}>Loading invoices...</div>
        ) : error ? (
          <div style={{ padding: 20 }}>
            <div className="alert-error">Failed to load invoices.</div>
          </div>
        ) : invoices.length === 0 ? (
          <div style={{ padding: 48, textAlign: 'center' }}>
            <h3 style={{ margin: '0 0 8px' }}>No invoices yet</h3>
            <p style={{ color: 'var(--text-muted)', margin: '0 0 18px', fontSize: 14 }}>
              Create an invoice manually or import a CSV batch to start tracking receivables.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
              <button className="btn btn-secondary" onClick={() => setShowCsv(true)}>
                Import CSV
              </button>
              <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
                + Add First Invoice
              </button>
            </div>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Invoice #</th>
                  <th>Counterparty</th>
                  <th>Due Date</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Total</th>
                  <th style={{ textAlign: 'right' }}>Balance Due</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td style={{ fontWeight: 600 }}>
                      <Link to={`/workspaces/${workspaceId}/invoices/${inv.id}`}>
                        {inv.invoiceNumber}
                      </Link>
                    </td>
                    <td>
                      <div>{inv.counterpartyName}</div>
                      <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {inv.counterpartyGstin}
                      </div>
                    </td>
                    <td>{formatShortDate(inv.dueDate)}</td>
                    <td>
                      <InvoiceStatusPill status={inv.status} />
                    </td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                      {formatMoney(inv.totalAmount, inv.currency)}
                    </td>
                    <td
                      style={{
                        textAlign: 'right',
                        fontWeight: 600,
                        fontVariantNumeric: 'tabular-nums',
                        color: inv.status === 'overdue' ? 'var(--danger)' : undefined,
                      }}
                    >
                      {formatMoney(inv.balanceAmount, inv.currency)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <Link
                        className="btn btn-secondary btn-sm"
                        to={`/workspaces/${workspaceId}/invoices/${inv.id}`}
                      >
                        Details / Pay
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showCreate && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="add-inv-title">
          <div className="modal-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h2 id="add-inv-title" style={{ margin: 0, fontSize: 18 }}>
                New Invoice
              </h2>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowCreate(false)}>
                Close
              </button>
            </div>

            {formError && <div className="alert-error">{formError}</div>}

            {counterparties.length === 0 ? (
              <div className="alert-warning">
                Add at least one counterparty before creating an invoice.{' '}
                <Link to={`/workspaces/${workspaceId}/counterparties`}>Go to Counterparties →</Link>
              </div>
            ) : (
              <form onSubmit={handleCreate}>
                <div className="field">
                  <label htmlFor="inv-cp">Counterparty *</label>
                  <select
                    id="inv-cp"
                    value={counterpartyId}
                    onChange={(e) => setCounterpartyId(e.target.value)}
                    required
                  >
                    <option value="">Select counterparty...</option>
                    {counterparties.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.legalName} ({c.gstin})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="inv-num">Invoice Number *</label>
                  <input
                    id="inv-num"
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    required
                    placeholder="e.g. INV-2026-042"
                  />
                </div>

                <div className="form-grid-2">
                  <div className="field">
                    <label htmlFor="inv-date">Invoice Date *</label>
                    <input
                      id="inv-date"
                      type="date"
                      value={invoiceDate}
                      onChange={(e) => setInvoiceDate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="inv-due">Due Date *</label>
                    <input
                      id="inv-due"
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className="field">
                    <label htmlFor="inv-sub">Subtotal (INR) *</label>
                    <input
                      id="inv-sub"
                      type="number"
                      step="0.01"
                      min="0"
                      value={subtotalAmount}
                      onChange={(e) => setSubtotalAmount(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="inv-tax">GST / Tax (INR)</label>
                    <input
                      id="inv-tax"
                      type="number"
                      step="0.01"
                      min="0"
                      value={taxAmount}
                      onChange={(e) => setTaxAmount(e.target.value)}
                    />
                  </div>
                </div>

                <div
                  style={{
                    padding: '10px 12px',
                    background: 'var(--surface-subtle)',
                    borderRadius: 7,
                    marginBottom: 14,
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 14,
                  }}
                >
                  <span>Total Invoice Amount</span>
                  <strong>{formatMoney(computedTotal, 'INR')}</strong>
                </div>

                <div className="field">
                  <label htmlFor="inv-notes">Notes</label>
                  <textarea
                    id="inv-notes"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="PO number, delivery reference, or payment terms..."
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setShowCreate(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={submitting || computedTotal <= 0}>
                    {submitting ? 'Saving...' : 'Create Invoice'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {showCsv && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="csv-inv-title">
          <div className="modal-card" style={{ maxWidth: 720 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 id="csv-inv-title" style={{ margin: 0, fontSize: 18 }}>
                Import Invoices from CSV
              </h2>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowCsv(false)}>
                Close
              </button>
            </div>

            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 0 }}>
              Counterparties must already exist in this workspace (matched by GSTIN).{' '}
              <a href={`${apiBase}/workspaces/${workspaceId}/invoices/import/template`}>
                Download CSV template
              </a>
            </p>

            {csvError && <div className="alert-error">{csvError}</div>}

            <div className="field">
              <label htmlFor="csv-file">Upload .csv file</label>
              <input id="csv-file" type="file" accept=".csv,text/csv" onChange={handleFileSelect} />
            </div>

            <div className="field">
              <label htmlFor="csv-text">Or paste CSV rows</label>
              <textarea
                id="csv-text"
                className="mono"
                rows={5}
                value={csvText}
                onChange={(e) => {
                  setCsvText(e.target.value);
                  setCsvPreview(null);
                }}
                placeholder="counterparty_gstin,invoice_number,invoice_date,due_date,total_amount"
              />
            </div>

            <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handlePreviewCsv}
                disabled={csvBusy || !csvText.trim()}
              >
                {csvBusy ? 'Validating...' : 'Validate & Preview'}
              </button>
              {csvPreview && csvPreview.errorCount === 0 && csvPreview.validCount > 0 && (
                <button type="button" className="btn btn-primary" onClick={handleCommitCsv} disabled={csvBusy}>
                  Import {csvPreview.validCount} Valid Invoice(s)
                </button>
              )}
            </div>

            {csvPreview && (
              <div>
                {csvPreview.headerError ? (
                  <div className="alert-error">{csvPreview.headerError}</div>
                ) : (
                  <>
                    <div style={{ fontSize: 13.5, marginBottom: 10 }}>
                      <strong>{csvPreview.validCount}</strong> valid ·{' '}
                      <strong style={{ color: csvPreview.errorCount > 0 ? 'var(--danger)' : undefined }}>
                        {csvPreview.errorCount}
                      </strong>{' '}
                      error(s)
                    </div>
                    <div className="table-wrap" style={{ maxHeight: 240, overflowY: 'auto' }}>
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Row</th>
                            <th>GSTIN</th>
                            <th>Invoice #</th>
                            <th>Amount</th>
                            <th>Validation</th>
                          </tr>
                        </thead>
                        <tbody>
                          {csvPreview.rows.map((r) => (
                            <tr key={r.rowNumber}>
                              <td>{r.rowNumber}</td>
                              <td className="mono">{r.counterpartyGstin}</td>
                              <td>{r.invoiceNumber}</td>
                              <td>{formatMoney(r.totalAmount, 'INR')}</td>
                              <td>
                                {r.valid ? (
                                  <span className="status-pill pill-info">✓ Ready</span>
                                ) : (
                                  <span style={{ color: 'var(--danger)', fontSize: 12.5 }}>
                                    {r.errors.join('; ')}
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
