import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import {
  REMINDER_TEMPLATE_KEYS,
  type DeliveryStatus,
  type InvoiceStatus,
  type ReminderTemplateKey,
} from '@supplier-check/shared';
import { apiFetch, ApiClientError } from '../../lib/api';
import { formatMoney, formatShortDate } from '../../lib/format';
import { InvoiceStatusPill } from './InvoicesView';

interface ReminderItem {
  id: string;
  recipient: string;
  templateKey: ReminderTemplateKey;
  subject: string;
  messageBody: string;
  deliveryStatus: DeliveryStatus;
  errorCode: string | null;
  sentAt: string | null;
  createdAt: string;
}

interface PaymentItem {
  id: string;
  amount: number;
  paymentDate: string;
  reference: string | null;
  notes: string | null;
  createdAt: string;
}

interface InvoiceDetailResponse {
  invoice: {
    id: string;
    counterpartyId: string;
    counterpartyName: string;
    counterpartyGstin: string;
    invoiceNumber: string;
    invoiceDate: string;
    dueDate: string;
    currency: string;
    subtotalAmount: number;
    taxAmount: number;
    totalAmount: number;
    paidAmount: number;
    balanceAmount: number;
    status: InvoiceStatus;
    notes: string | null;
  };
  payments: PaymentItem[];
}

export function InvoiceDetailView({ currentRole }: { currentRole: string }) {
  const { workspaceId, invoiceId } = useParams<{ workspaceId: string; invoiceId: string }>();
  const queryClient = useQueryClient();

  const [showPay, setShowPay] = useState(false);
  const [amount, setAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Reminder modal state
  const [showRemind, setShowRemind] = useState(false);
  const [templateKey, setTemplateKey] = useState<ReminderTemplateKey>('overdue_followup');
  const [draftId, setDraftId] = useState<string | null>(null);
  const [remRecipient, setRemRecipient] = useState('');
  const [remSubject, setRemSubject] = useState('');
  const [remBody, setRemBody] = useState('');
  const [remIdempotencyKey, setRemIdempotencyKey] = useState('');
  const [remErr, setRemErr] = useState<string | null>(null);
  const [remBusy, setRemBusy] = useState(false);

  const { data: remData } = useQuery({
    queryKey: ['invoice-reminders', workspaceId, invoiceId],
    queryFn: () =>
      apiFetch<{ reminders: ReminderItem[] }>(
        `/workspaces/${workspaceId}/invoices/${invoiceId}/reminders`,
      ),
    enabled: Boolean(workspaceId && invoiceId),
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ['invoice', workspaceId, invoiceId],
    queryFn: () =>
      apiFetch<InvoiceDetailResponse>(`/workspaces/${workspaceId}/invoices/${invoiceId}`),
    enabled: Boolean(workspaceId && invoiceId),
  });

  async function handleRecordPayment(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      await apiFetch(`/workspaces/${workspaceId}/invoices/${invoiceId}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(amount),
          paymentDate,
          reference,
          notes,
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ['invoice', workspaceId, invoiceId] });
      await queryClient.invalidateQueries({ queryKey: ['invoices', workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard', workspaceId] });
      setShowPay(false);
      setAmount('');
      setReference('');
      setNotes('');
    } catch (e2) {
      setErr(e2 instanceof ApiClientError ? e2.message : 'Unable to record payment');
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel() {
    if (!window.confirm('Cancel this invoice? It will be excluded from receivables totals.')) return;
    setErr(null);
    try {
      await apiFetch(`/workspaces/${workspaceId}/invoices/${invoiceId}/cancel`, { method: 'POST' });
      await queryClient.invalidateQueries({ queryKey: ['invoice', workspaceId, invoiceId] });
      await queryClient.invalidateQueries({ queryKey: ['invoices', workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard', workspaceId] });
    } catch (e2) {
      setErr(e2 instanceof ApiClientError ? e2.message : 'Unable to cancel invoice');
    }
  }

  async function handleGenerateDraft(selectedTemplate: ReminderTemplateKey) {
    setRemErr(null);
    setRemBusy(true);
    try {
      const res = await apiFetch<{ reminder: ReminderItem }>(
        `/workspaces/${workspaceId}/invoices/${invoiceId}/reminders/draft`,
        {
          method: 'POST',
          body: JSON.stringify({
            templateKey: selectedTemplate,
            recipient: remRecipient || undefined,
          }),
        },
      );
      setDraftId(res.reminder.id);
      setRemRecipient(res.reminder.recipient);
      setRemSubject(res.reminder.subject);
      setRemBody(res.reminder.messageBody);
      setRemIdempotencyKey(crypto.randomUUID());
    } catch (e2) {
      setRemErr(e2 instanceof ApiClientError ? e2.message : 'Unable to draft reminder');
    } finally {
      setRemBusy(false);
    }
  }

  async function handleApproveSend(e: FormEvent) {
    e.preventDefault();
    if (!draftId) return;
    setRemErr(null);
    setRemBusy(true);
    try {
      await apiFetch(`/workspaces/${workspaceId}/reminders/${draftId}/approve-send`, {
        method: 'POST',
        body: JSON.stringify({
          recipient: remRecipient,
          subject: remSubject,
          messageBody: remBody,
          idempotencyKey: remIdempotencyKey,
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ['invoice-reminders', workspaceId, invoiceId] });
      await queryClient.invalidateQueries({ queryKey: ['reminders', workspaceId] });
      setShowRemind(false);
      setDraftId(null);
    } catch (e2) {
      setRemErr(e2 instanceof ApiClientError ? e2.message : 'Unable to send reminder');
    } finally {
      setRemBusy(false);
    }
  }

  if (isLoading) return <div style={{ color: 'var(--text-muted)' }}>Loading invoice...</div>;
  if (error || !data) {
    return (
      <div>
        <div className="alert-error">Unable to load invoice details.</div>
        <Link to={`/workspaces/${workspaceId}/invoices`}>← Back to Invoices</Link>
      </div>
    );
  }

  const { invoice, payments } = data;
  const canPay = invoice.status !== 'paid' && invoice.status !== 'cancelled' && invoice.status !== 'draft';
  const canCancel =
    (currentRole === 'owner' || currentRole === 'admin') &&
    invoice.status !== 'cancelled' &&
    invoice.paidAmount === 0;

  return (
    <div>
      <div style={{ marginBottom: 16, fontSize: 13.5 }}>
        <Link to={`/workspaces/${workspaceId}/invoices`}>← Back to Invoices</Link>
      </div>

      {err && <div className="alert-error">{err}</div>}

      <div className="card" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h1 style={{ margin: 0, fontSize: 22 }}>Invoice {invoice.invoiceNumber}</h1>
              <InvoiceStatusPill status={invoice.status} />
            </div>
            <div style={{ marginTop: 6, fontSize: 14, color: 'var(--text-secondary)' }}>
              <Link to={`/workspaces/${workspaceId}/counterparties/${invoice.counterpartyId}`}>
                {invoice.counterpartyName}
              </Link>{' '}
              · <span className="mono">{invoice.counterpartyGstin}</span>
            </div>
            <div style={{ marginTop: 6, fontSize: 13, color: 'var(--text-muted)' }}>
              Issued {formatShortDate(invoice.invoiceDate)} · Due {formatShortDate(invoice.dueDate)}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            {invoice.status !== 'cancelled' && invoice.status !== 'draft' && (
              <button
                className="btn btn-secondary"
                onClick={() => {
                  const defaultTpl: ReminderTemplateKey =
                    invoice.status === 'paid'
                      ? 'payment_received'
                      : invoice.status === 'overdue'
                        ? 'overdue_followup'
                        : 'upcoming_due';
                  setTemplateKey(defaultTpl);
                  setDraftId(null);
                  setRemErr(null);
                  setShowRemind(true);
                  void handleGenerateDraft(defaultTpl);
                }}
              >
                Send Reminder
              </button>
            )}
            {canPay && (
              <button
                className="btn btn-primary"
                onClick={() => {
                  setAmount(String(invoice.balanceAmount));
                  setShowPay(true);
                }}
              >
                + Record Payment
              </button>
            )}
            {canCancel && (
              <button className="btn btn-secondary" onClick={handleCancel}>
                Cancel Invoice
              </button>
            )}
          </div>
        </div>

        <div className="kpi-grid" style={{ marginTop: 20, marginBottom: 0 }}>
          <div className="kpi-card">
            <div className="kpi-label">Total Amount</div>
            <div className="kpi-value" style={{ fontSize: 22 }}>
              {formatMoney(invoice.totalAmount, invoice.currency)}
            </div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Paid So Far</div>
            <div className="kpi-value" style={{ fontSize: 22, color: 'var(--teal)' }}>
              {formatMoney(invoice.paidAmount, invoice.currency)}
            </div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Balance Remaining</div>
            <div
              className="kpi-value"
              style={{ fontSize: 22, color: invoice.status === 'overdue' ? 'var(--danger)' : undefined }}
            >
              {formatMoney(invoice.balanceAmount, invoice.currency)}
            </div>
          </div>
        </div>

        {invoice.notes && (
          <p style={{ margin: '16px 0 0', paddingTop: 12, borderTop: '1px solid var(--border)', fontSize: 13.5, color: 'var(--text-secondary)' }}>
            <strong>Notes:</strong> {invoice.notes}
          </p>
        )}
      </div>

      <div className="card">
        <h2 style={{ margin: '0 0 14px', fontSize: 17 }}>Payment History ({payments.length})</h2>
        {payments.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: 14 }}>
            No payments recorded against this invoice yet.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Payment Date</th>
                  <th>Reference</th>
                  <th>Notes</th>
                  <th style={{ textAlign: 'right' }}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td>{formatShortDate(p.paymentDate)}</td>
                    <td className="mono">{p.reference ?? '—'}</td>
                    <td style={{ color: 'var(--text-secondary)' }}>{p.notes ?? '—'}</td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>
                      {formatMoney(p.amount, invoice.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card" style={{ marginTop: 20 }}>
        <h2 style={{ margin: '0 0 14px', fontSize: 17 }}>
          Reminder History ({remData?.reminders.length ?? 0})
        </h2>
        {!remData?.reminders.length ? (
          <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: 14 }}>
            No reminders drafted or sent for this invoice yet.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Template</th>
                  <th>Recipient</th>
                  <th>Subject</th>
                  <th>Status</th>
                  <th>Sent At</th>
                </tr>
              </thead>
              <tbody>
                {remData.reminders.map((r) => (
                  <tr key={r.id}>
                    <td className="mono">{r.templateKey}</td>
                    <td>{r.recipient}</td>
                    <td>{r.subject}</td>
                    <td>
                      <span
                        className={`status-pill ${
                          r.deliveryStatus === 'sent'
                            ? 'pill-info'
                            : r.deliveryStatus === 'failed'
                              ? 'pill-concern'
                              : 'pill-unknown'
                        }`}
                      >
                        {r.deliveryStatus}
                        {r.errorCode ? ` (${r.errorCode})` : ''}
                      </span>
                    </td>
                    <td>{r.sentAt ? new Date(r.sentAt).toLocaleString('en-IN') : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showRemind && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="rem-title">
          <div className="modal-card" style={{ maxWidth: 640 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 id="rem-title" style={{ margin: 0, fontSize: 18 }}>
                Review &amp; Approve Email Reminder
              </h2>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowRemind(false)}>
                Close
              </button>
            </div>

            {remErr && <div className="alert-error">{remErr}</div>}

            <div className="field">
              <label htmlFor="rem-tpl">Template</label>
              <select
                id="rem-tpl"
                value={templateKey}
                onChange={(e) => {
                  const next = e.target.value as ReminderTemplateKey;
                  setTemplateKey(next);
                  void handleGenerateDraft(next);
                }}
              >
                {REMINDER_TEMPLATE_KEYS.filter((k) =>
                  invoice.status === 'paid' ? k === 'payment_received' : true,
                ).map((k) => (
                  <option key={k} value={k}>
                    {k.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>

            <form onSubmit={handleApproveSend}>
              <div className="field">
                <label htmlFor="rem-to">Recipient Email *</label>
                <input
                  id="rem-to"
                  type="email"
                  value={remRecipient}
                  onChange={(e) => setRemRecipient(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="rem-sub">Subject *</label>
                <input
                  id="rem-sub"
                  value={remSubject}
                  onChange={(e) => setRemSubject(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="rem-body">Message Body *</label>
                <textarea
                  id="rem-body"
                  rows={7}
                  value={remBody}
                  onChange={(e) => setRemBody(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowRemind(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={remBusy || !draftId}>
                  {remBusy ? 'Sending...' : 'Approve & Send Email'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showPay && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="pay-title">
          <div className="modal-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 id="pay-title" style={{ margin: 0, fontSize: 18 }}>
                Record Payment
              </h2>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowPay(false)}>
                Close
              </button>
            </div>

            {err && <div className="alert-error">{err}</div>}

            <form onSubmit={handleRecordPayment}>
              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="pay-amt">Amount ({invoice.currency}) *</label>
                  <input
                    id="pay-amt"
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={invoice.balanceAmount}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="pay-date">Payment Date *</label>
                  <input
                    id="pay-date"
                    type="date"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="pay-ref">UTR / Cheque / Reference</label>
                <input
                  id="pay-ref"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="e.g. NEFT-884210"
                />
              </div>

              <div className="field">
                <label htmlFor="pay-notes">Notes</label>
                <input
                  id="pay-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional remarks"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowPay(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? 'Recording...' : 'Save Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
