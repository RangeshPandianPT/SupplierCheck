import { useEffect, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import type { DeliveryStatus, ReminderTemplateKey } from '@supplier-check/shared';
import { apiFetch, ApiClientError } from '../../lib/api';

interface ReminderRow {
  id: string;
  invoiceId: string;
  recipient: string;
  templateKey: ReminderTemplateKey;
  subject: string;
  deliveryStatus: DeliveryStatus;
  errorCode: string | null;
  sentAt: string | null;
  createdAt: string;
}

interface NotificationPrefs {
  emailEnabled: boolean;
  defaultReminderPolicy: 'manual_approval' | 'paused';
  quietHoursJson: { enabled: boolean; startHour: number; endHour: number } | null;
  timezone: string;
}

export function RemindersView({ currentRole }: { currentRole: string }) {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const queryClient = useQueryClient();

  const { data: remData, isLoading } = useQuery({
    queryKey: ['reminders', workspaceId],
    queryFn: () => apiFetch<{ reminders: ReminderRow[] }>(`/workspaces/${workspaceId}/reminders`),
    enabled: Boolean(workspaceId),
  });

  const { data: prefsData } = useQuery({
    queryKey: ['notification-prefs', workspaceId],
    queryFn: () =>
      apiFetch<{ preferences: NotificationPrefs }>(`/workspaces/${workspaceId}/notification-preferences`),
    enabled: Boolean(workspaceId),
  });

  const [emailEnabled, setEmailEnabled] = useState(true);
  const [policy, setPolicy] = useState<'manual_approval' | 'paused'>('manual_approval');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (prefsData?.preferences) {
      setEmailEnabled(prefsData.preferences.emailEnabled);
      setPolicy(prefsData.preferences.defaultReminderPolicy);
    }
  }, [prefsData]);

  async function handleSavePrefs(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    setErr(null);
    try {
      await apiFetch(`/workspaces/${workspaceId}/notification-preferences`, {
        method: 'PUT',
        body: JSON.stringify({
          emailEnabled,
          defaultReminderPolicy: policy,
          timezone: 'Asia/Kolkata',
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ['notification-prefs', workspaceId] });
      setMsg('Notification preferences updated.');
    } catch (e2) {
      setErr(e2 instanceof ApiClientError ? e2.message : 'Unable to save preferences');
    } finally {
      setSaving(false);
    }
  }

  const canEditPrefs = currentRole === 'owner' || currentRole === 'admin';
  const reminders = remData?.reminders ?? [];

  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <h1 style={{ margin: 0, fontSize: 22 }}>Reminders &amp; Follow-ups</h1>
        <p style={{ margin: '4px 0 0', color: 'var(--text-muted)', fontSize: 14 }}>
          Every outbound email reminder requires explicit user review and approval before sending.
        </p>
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <h2 style={{ margin: '0 0 12px', fontSize: 16 }}>Workspace Reminder Controls</h2>
        {msg && (
          <div className="card" style={{ padding: '8px 12px', marginBottom: 12, background: 'var(--teal-bg)', borderColor: 'var(--teal-border)', fontSize: 13 }}>
            {msg}
          </div>
        )}
        {err && <div className="alert-error">{err}</div>}
        <form onSubmit={handleSavePrefs} style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="pref-email">Email Channel</label>
            <select
              id="pref-email"
              value={emailEnabled ? 'enabled' : 'disabled'}
              onChange={(e) => setEmailEnabled(e.target.value === 'enabled')}
              disabled={!canEditPrefs}
            >
              <option value="enabled">Enabled</option>
              <option value="disabled">Disabled</option>
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="pref-policy">Reminder Policy</label>
            <select
              id="pref-policy"
              value={policy}
              onChange={(e) => setPolicy(e.target.value as 'manual_approval' | 'paused')}
              disabled={!canEditPrefs}
            >
              <option value="manual_approval">Manual Approval (MVP)</option>
              <option value="paused">Paused</option>
            </select>
          </div>
          {canEditPrefs && (
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          )}
        </form>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>Outbound Reminder Log ({reminders.length})</h2>
        </div>
        {isLoading ? (
          <div style={{ padding: 28, color: 'var(--text-muted)' }}>Loading reminders...</div>
        ) : reminders.length === 0 ? (
          <div style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>
            No reminders sent yet. Open an unpaid invoice under{' '}
            <Link to={`/workspaces/${workspaceId}/invoices`}>Invoices &amp; Dues</Link> to draft and approve a follow-up.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Template</th>
                  <th>Recipient</th>
                  <th>Subject</th>
                  <th>Status</th>
                  <th>Sent At</th>
                </tr>
              </thead>
              <tbody>
                {reminders.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link to={`/workspaces/${workspaceId}/invoices/${r.invoiceId}`}>
                        View Invoice
                      </Link>
                    </td>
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
    </div>
  );
}
