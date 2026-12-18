import type { Pool, RowDataPacket } from 'mysql2/promise';
import {
  deriveInvoiceStatus,
  type BusinessType,
  type DeliveryStatus,
  type InvoiceStatusOverride,
  type MemberStatus,
  type NormalisedGstData,
  type PartyType,
  type ReminderTemplateKey,
  type RiskIndicatorEvidence,
  type RiskSeverity,
  type VerificationStatus,
  type WorkspaceRole,
} from '@supplier-check/shared';
import type {
  AuditLogRecord,
  BusinessProfileRecord,
  CounterpartyRecord,
  CounterpartyWithLatestCheck,
  DataStore,
  GstCheckRecord,
  InvoiceRecord,
  InvoiceSummary,
  NotificationPreferencesRecord,
  PasswordResetTokenRecord,
  PaymentRecord,
  QuietHoursConfig,
  ReminderRecord,
  RiskIndicatorRecord,
  SessionRecord,
  UserRecord,
  WorkspaceMemberDetail,
  WorkspaceMemberRecord,
  WorkspaceRecord,
  WorkspaceWithRole,
} from './store.js';

interface UserRow extends RowDataPacket {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  email_verified_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

interface SessionRow extends RowDataPacket {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: Date;
  revoked_at: Date | null;
  created_at: Date;
}

interface ResetRow extends RowDataPacket {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: Date;
  used_at: Date | null;
  created_at: Date;
}

interface WorkspaceRow extends RowDataPacket {
  id: string;
  name: string;
  business_type: BusinessType;
  timezone: string;
  created_at: Date;
  updated_at: Date;
}

interface WorkspaceWithRoleRow extends WorkspaceRow {
  role: WorkspaceRole;
  status: MemberStatus;
}

interface MemberRow extends RowDataPacket {
  id: string;
  workspace_id: string;
  user_id: string;
  role: WorkspaceRole;
  status: MemberStatus;
  created_at: Date;
}

interface MemberDetailRow extends MemberRow {
  user_name: string;
  user_email: string;
}

interface BusinessProfileRow extends RowDataPacket {
  id: string;
  workspace_id: string;
  legal_name: string;
  trade_name: string | null;
  gstin: string | null;
  address_line1: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  created_at: Date;
  updated_at: Date;
}

interface AuditLogRow extends RowDataPacket {
  id: string;
  workspace_id: string | null;
  actor_user_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  metadata_json: string | Record<string, unknown> | null;
  created_at: Date;
}

interface CounterpartyRow extends RowDataPacket {
  id: string;
  workspace_id: string;
  legal_name: string;
  trade_name: string | null;
  gstin: string;
  party_type: PartyType;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
  archived_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

interface GstCheckRow extends RowDataPacket {
  id: string;
  workspace_id: string;
  counterparty_id: string;
  provider: string;
  provider_reference: string | null;
  verification_status: VerificationStatus;
  normalised_data_json: string | NormalisedGstData | null;
  checked_at: Date;
  expires_at: Date | null;
  created_by: string;
}

interface RiskIndicatorRow extends RowDataPacket {
  id: string;
  workspace_id: string;
  gst_check_id: string;
  code: string;
  severity: RiskSeverity;
  explanation: string;
  evidence_json: string | RiskIndicatorEvidence;
  created_at: Date;
}

interface InvoiceSummaryRow extends RowDataPacket {
  id: string;
  workspace_id: string;
  counterparty_id: string;
  invoice_number: string;
  invoice_date: Date | string;
  due_date: Date | string;
  currency: string;
  subtotal_amount: string | number;
  tax_amount: string | number;
  total_amount: string | number;
  status_override: InvoiceStatusOverride;
  notes: string | null;
  created_by: string;
  created_at: Date;
  updated_at: Date;
  counterparty_name: string;
  counterparty_gstin: string;
  paid_amount: string | number;
}

interface PaymentRow extends RowDataPacket {
  id: string;
  workspace_id: string;
  invoice_id: string;
  amount: string | number;
  payment_date: Date | string;
  reference: string | null;
  notes: string | null;
  created_by: string;
  created_at: Date;
}

interface ReminderRow extends RowDataPacket {
  id: string;
  workspace_id: string;
  invoice_id: string;
  channel: 'email';
  recipient: string;
  template_key: ReminderTemplateKey;
  subject: string;
  message_body: string;
  idempotency_key: string | null;
  scheduled_at: Date | null;
  approved_by: string | null;
  approved_at: Date | null;
  sent_at: Date | null;
  provider_message_id: string | null;
  delivery_status: DeliveryStatus;
  error_code: string | null;
  retry_count: number;
  created_at: Date;
}

interface NotificationPrefsRow extends RowDataPacket {
  id: string;
  workspace_id: string;
  email_enabled: number;
  default_reminder_policy: 'manual_approval' | 'paused';
  quiet_hours_json: string | QuietHoursConfig | null;
  timezone: string;
  updated_at: Date;
}

function mapReminder(row: ReminderRow): ReminderRecord {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    invoiceId: row.invoice_id,
    channel: row.channel,
    recipient: row.recipient,
    templateKey: row.template_key,
    subject: row.subject,
    messageBody: row.message_body,
    idempotencyKey: row.idempotency_key,
    scheduledAt: row.scheduled_at,
    approvedBy: row.approved_by,
    approvedAt: row.approved_at,
    sentAt: row.sent_at,
    providerMessageId: row.provider_message_id,
    deliveryStatus: row.delivery_status,
    errorCode: row.error_code,
    retryCount: Number(row.retry_count),
    createdAt: row.created_at,
  };
}

function toIsoDate(val: Date | string): string {
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

function mapInvoiceSummary(row: InvoiceSummaryRow): InvoiceSummary {
  const totalAmount = Number(row.total_amount);
  const paidAmount = Math.round(Number(row.paid_amount ?? 0) * 100) / 100;
  const balanceAmount = Math.max(0, Math.round((totalAmount - paidAmount) * 100) / 100);
  const dueDate = toIsoDate(row.due_date);
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    counterpartyId: row.counterparty_id,
    invoiceNumber: row.invoice_number,
    invoiceDate: toIsoDate(row.invoice_date),
    dueDate,
    currency: row.currency,
    subtotalAmount: Number(row.subtotal_amount),
    taxAmount: Number(row.tax_amount),
    totalAmount,
    statusOverride: row.status_override,
    notes: row.notes,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    counterpartyName: row.counterparty_name,
    counterpartyGstin: row.counterparty_gstin,
    paidAmount,
    balanceAmount,
    status: deriveInvoiceStatus({
      statusOverride: row.status_override,
      totalAmount,
      paidAmount,
      dueDate,
    }),
  };
}

function mapCounterparty(row: CounterpartyRow): CounterpartyRecord {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    legalName: row.legal_name,
    tradeName: row.trade_name,
    gstin: row.gstin,
    partyType: row.party_type,
    contactName: row.contact_name,
    email: row.email,
    phone: row.phone,
    notes: row.notes,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRiskIndicator(row: RiskIndicatorRow): RiskIndicatorRecord {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    gstCheckId: row.gst_check_id,
    code: row.code,
    severity: row.severity,
    explanation: row.explanation,
    evidenceJson:
      typeof row.evidence_json === 'string'
        ? (JSON.parse(row.evidence_json) as RiskIndicatorEvidence)
        : row.evidence_json,
    createdAt: row.created_at,
  };
}

function mapGstCheck(row: GstCheckRow, indicators: RiskIndicatorRecord[]): GstCheckRecord {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    counterpartyId: row.counterparty_id,
    provider: row.provider,
    providerReference: row.provider_reference,
    verificationStatus: row.verification_status,
    normalisedDataJson:
      typeof row.normalised_data_json === 'string'
        ? (JSON.parse(row.normalised_data_json) as NormalisedGstData)
        : row.normalised_data_json,
    checkedAt: row.checked_at,
    expiresAt: row.expires_at,
    createdBy: row.created_by,
    indicators,
  };
}

function mapUser(row: UserRow): UserRecord {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    emailVerifiedAt: row.email_verified_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapWorkspace(row: WorkspaceRow): WorkspaceRecord {
  return {
    id: row.id,
    name: row.name,
    businessType: row.business_type,
    timezone: row.timezone,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapProfile(row: BusinessProfileRow): BusinessProfileRecord {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    legalName: row.legal_name,
    tradeName: row.trade_name,
    gstin: row.gstin,
    addressLine1: row.address_line1,
    city: row.city,
    state: row.state,
    pincode: row.pincode,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class MySqlStore implements DataStore {
  constructor(private readonly pool: Pool) {}

  async ping(): Promise<boolean> {
    await this.pool.query('SELECT 1');
    return true;
  }

  async createUser(input: { id: string; name: string; email: string; passwordHash: string }): Promise<UserRecord> {
    await this.pool.execute(
      `INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)`,
      [input.id, input.name, input.email, input.passwordHash],
    );
    const created = await this.findUserById(input.id);
    if (!created) throw new Error('Failed to retrieve created user');
    return created;
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const [rows] = await this.pool.execute<UserRow[]>(
      `SELECT id, name, email, password_hash, email_verified_at, created_at, updated_at
       FROM users WHERE email = ? LIMIT 1`,
      [email],
    );
    return rows[0] ? mapUser(rows[0]) : null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const [rows] = await this.pool.execute<UserRow[]>(
      `SELECT id, name, email, password_hash, email_verified_at, created_at, updated_at
       FROM users WHERE id = ? LIMIT 1`,
      [id],
    );
    return rows[0] ? mapUser(rows[0]) : null;
  }

  async updateUserPassword(userId: string, passwordHash: string): Promise<void> {
    await this.pool.execute(`UPDATE users SET password_hash = ? WHERE id = ?`, [passwordHash, userId]);
  }

  async createSession(input: { id: string; userId: string; tokenHash: string; expiresAt: Date }): Promise<SessionRecord> {
    await this.pool.execute(
      `INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)`,
      [input.id, input.userId, input.tokenHash, input.expiresAt],
    );
    const [rows] = await this.pool.execute<SessionRow[]>(
      `SELECT id, user_id, token_hash, expires_at, revoked_at, created_at FROM sessions WHERE id = ? LIMIT 1`,
      [input.id],
    );
    const row = rows[0];
    return {
      id: row.id,
      userId: row.user_id,
      tokenHash: row.token_hash,
      expiresAt: row.expires_at,
      revokedAt: row.revoked_at,
      createdAt: row.created_at,
    };
  }

  async findSessionByTokenHash(tokenHash: string): Promise<SessionRecord | null> {
    const [rows] = await this.pool.execute<SessionRow[]>(
      `SELECT id, user_id, token_hash, expires_at, revoked_at, created_at
       FROM sessions WHERE token_hash = ? LIMIT 1`,
      [tokenHash],
    );
    if (!rows[0]) return null;
    const row = rows[0];
    return {
      id: row.id,
      userId: row.user_id,
      tokenHash: row.token_hash,
      expiresAt: row.expires_at,
      revokedAt: row.revoked_at,
      createdAt: row.created_at,
    };
  }

  async revokeSession(sessionId: string): Promise<void> {
    await this.pool.execute(`UPDATE sessions SET revoked_at = CURRENT_TIMESTAMP(3) WHERE id = ?`, [sessionId]);
  }

  async revokeAllUserSessions(userId: string): Promise<void> {
    await this.pool.execute(`UPDATE sessions SET revoked_at = CURRENT_TIMESTAMP(3) WHERE user_id = ? AND revoked_at IS NULL`, [userId]);
  }

  async createPasswordResetToken(input: { id: string; userId: string; tokenHash: string; expiresAt: Date }): Promise<void> {
    await this.pool.execute(
      `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)`,
      [input.id, input.userId, input.tokenHash, input.expiresAt],
    );
  }

  async findPasswordResetToken(tokenHash: string): Promise<PasswordResetTokenRecord | null> {
    const [rows] = await this.pool.execute<ResetRow[]>(
      `SELECT id, user_id, token_hash, expires_at, used_at, created_at
       FROM password_reset_tokens WHERE token_hash = ? LIMIT 1`,
      [tokenHash],
    );
    if (!rows[0]) return null;
    const row = rows[0];
    return {
      id: row.id,
      userId: row.user_id,
      tokenHash: row.token_hash,
      expiresAt: row.expires_at,
      usedAt: row.used_at,
      createdAt: row.created_at,
    };
  }

  async markPasswordResetTokenUsed(id: string): Promise<void> {
    await this.pool.execute(`UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP(3) WHERE id = ?`, [id]);
  }

  async createWorkspaceWithOwner(input: {
    workspaceId: string;
    memberId: string;
    ownerUserId: string;
    name: string;
    businessType: BusinessType;
    timezone: string;
  }): Promise<WorkspaceRecord> {
    const conn = await this.pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.execute(
        `INSERT INTO workspaces (id, name, business_type, timezone) VALUES (?, ?, ?, ?)`,
        [input.workspaceId, input.name, input.businessType, input.timezone],
      );
      await conn.execute(
        `INSERT INTO workspace_members (id, workspace_id, user_id, role, status) VALUES (?, ?, ?, 'owner', 'active')`,
        [input.memberId, input.workspaceId, input.ownerUserId],
      );
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
    const workspace = await this.findWorkspaceById(input.workspaceId);
    if (!workspace) throw new Error('Failed to retrieve created workspace');
    return workspace;
  }

  async listWorkspacesForUser(userId: string): Promise<WorkspaceWithRole[]> {
    const [rows] = await this.pool.execute<WorkspaceWithRoleRow[]>(
      `SELECT w.id, w.name, w.business_type, w.timezone, w.created_at, w.updated_at, wm.role, wm.status
       FROM workspaces w
       INNER JOIN workspace_members wm ON wm.workspace_id = w.id
       WHERE wm.user_id = ? AND wm.status = 'active'
       ORDER BY w.created_at DESC`,
      [userId],
    );
    return rows.map((row) => ({
      ...mapWorkspace(row),
      role: row.role,
      status: row.status,
    }));
  }

  async findWorkspaceById(workspaceId: string): Promise<WorkspaceRecord | null> {
    const [rows] = await this.pool.execute<WorkspaceRow[]>(
      `SELECT id, name, business_type, timezone, created_at, updated_at FROM workspaces WHERE id = ? LIMIT 1`,
      [workspaceId],
    );
    return rows[0] ? mapWorkspace(rows[0]) : null;
  }

  async findWorkspaceMember(workspaceId: string, userId: string): Promise<WorkspaceMemberRecord | null> {
    const [rows] = await this.pool.execute<MemberRow[]>(
      `SELECT id, workspace_id, user_id, role, status, created_at
       FROM workspace_members WHERE workspace_id = ? AND user_id = ? LIMIT 1`,
      [workspaceId, userId],
    );
    if (!rows[0]) return null;
    const row = rows[0];
    return {
      id: row.id,
      workspaceId: row.workspace_id,
      userId: row.user_id,
      role: row.role,
      status: row.status,
      createdAt: row.created_at,
    };
  }

  async listWorkspaceMembers(workspaceId: string): Promise<WorkspaceMemberDetail[]> {
    const [rows] = await this.pool.execute<MemberDetailRow[]>(
      `SELECT wm.id, wm.workspace_id, wm.user_id, wm.role, wm.status, wm.created_at,
              u.name AS user_name, u.email AS user_email
       FROM workspace_members wm
       INNER JOIN users u ON u.id = wm.user_id
       WHERE wm.workspace_id = ?
       ORDER BY wm.created_at ASC`,
      [workspaceId],
    );
    return rows.map((row) => ({
      id: row.id,
      workspaceId: row.workspace_id,
      userId: row.user_id,
      role: row.role,
      status: row.status,
      createdAt: row.created_at,
      userName: row.user_name,
      userEmail: row.user_email,
    }));
  }

  async addWorkspaceMember(input: {
    id: string;
    workspaceId: string;
    userId: string;
    role: WorkspaceRole;
    status: MemberStatus;
  }): Promise<WorkspaceMemberRecord> {
    await this.pool.execute(
      `INSERT INTO workspace_members (id, workspace_id, user_id, role, status) VALUES (?, ?, ?, ?, ?)`,
      [input.id, input.workspaceId, input.userId, input.role, input.status],
    );
    const created = await this.findWorkspaceMember(input.workspaceId, input.userId);
    if (!created) throw new Error('Failed to retrieve added member');
    return created;
  }

  async updateWorkspaceMemberRole(workspaceId: string, memberUserId: string, role: WorkspaceRole): Promise<boolean> {
    const [result] = await this.pool.execute(
      `UPDATE workspace_members SET role = ? WHERE workspace_id = ? AND user_id = ?`,
      [role, workspaceId, memberUserId],
    );
    return (result as { affectedRows: number }).affectedRows > 0;
  }

  async removeWorkspaceMember(workspaceId: string, memberUserId: string): Promise<boolean> {
    const [result] = await this.pool.execute(
      `DELETE FROM workspace_members WHERE workspace_id = ? AND user_id = ?`,
      [workspaceId, memberUserId],
    );
    return (result as { affectedRows: number }).affectedRows > 0;
  }

  async getBusinessProfile(workspaceId: string): Promise<BusinessProfileRecord | null> {
    const [rows] = await this.pool.execute<BusinessProfileRow[]>(
      `SELECT id, workspace_id, legal_name, trade_name, gstin, address_line1, city, state, pincode, created_at, updated_at
       FROM business_profiles WHERE workspace_id = ? LIMIT 1`,
      [workspaceId],
    );
    return rows[0] ? mapProfile(rows[0]) : null;
  }

  async upsertBusinessProfile(input: {
    id: string;
    workspaceId: string;
    legalName: string;
    tradeName: string | null;
    gstin: string | null;
    addressLine1: string | null;
    city: string | null;
    state: string | null;
    pincode: string | null;
  }): Promise<BusinessProfileRecord> {
    await this.pool.execute(
      `INSERT INTO business_profiles (id, workspace_id, legal_name, trade_name, gstin, address_line1, city, state, pincode)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         legal_name = VALUES(legal_name),
         trade_name = VALUES(trade_name),
         gstin = VALUES(gstin),
         address_line1 = VALUES(address_line1),
         city = VALUES(city),
         state = VALUES(state),
         pincode = VALUES(pincode)`,
      [
        input.id,
        input.workspaceId,
        input.legalName,
        input.tradeName,
        input.gstin,
        input.addressLine1,
        input.city,
        input.state,
        input.pincode,
      ],
    );
    const profile = await this.getBusinessProfile(input.workspaceId);
    if (!profile) throw new Error('Failed to retrieve business profile');
    return profile;
  }

  async createAuditLog(input: {
    id: string;
    workspaceId: string | null;
    actorUserId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    metadataJson: Record<string, unknown> | null;
  }): Promise<AuditLogRecord> {
    const metadataStr = input.metadataJson ? JSON.stringify(input.metadataJson) : null;
    await this.pool.execute(
      `INSERT INTO audit_logs (id, workspace_id, actor_user_id, action, entity_type, entity_id, metadata_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [input.id, input.workspaceId, input.actorUserId, input.action, input.entityType, input.entityId, metadataStr],
    );
    return {
      id: input.id,
      workspaceId: input.workspaceId,
      actorUserId: input.actorUserId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      metadataJson: input.metadataJson,
      createdAt: new Date(),
    };
  }

  async listWorkspaceAuditLogs(workspaceId: string, limit = 50): Promise<AuditLogRecord[]> {
    const safeLimit = Math.min(Math.max(1, limit), 200);
    const [rows] = await this.pool.execute<AuditLogRow[]>(
      `SELECT id, workspace_id, actor_user_id, action, entity_type, entity_id, metadata_json, created_at
       FROM audit_logs
       WHERE workspace_id = ?
       ORDER BY created_at DESC
       LIMIT ?`,
      [workspaceId, safeLimit],
    );
    return rows.map((row) => ({
      id: row.id,
      workspaceId: row.workspace_id,
      actorUserId: row.actor_user_id,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      metadataJson:
        typeof row.metadata_json === 'string'
          ? (JSON.parse(row.metadata_json) as Record<string, unknown>)
          : row.metadata_json,
      createdAt: row.created_at,
    }));
  }

  async createCounterparty(input: {
    id: string;
    workspaceId: string;
    legalName: string;
    tradeName: string | null;
    gstin: string;
    partyType: PartyType;
    contactName: string | null;
    email: string | null;
    phone: string | null;
    notes: string | null;
  }): Promise<CounterpartyRecord> {
    await this.pool.execute(
      `INSERT INTO counterparties (id, workspace_id, legal_name, trade_name, gstin, party_type, contact_name, email, phone, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.id,
        input.workspaceId,
        input.legalName,
        input.tradeName,
        input.gstin,
        input.partyType,
        input.contactName,
        input.email,
        input.phone,
        input.notes,
      ],
    );
    const created = await this.findCounterpartyById(input.workspaceId, input.id);
    if (!created) throw new Error('Failed to retrieve created counterparty');
    return created;
  }

  async findCounterpartyById(workspaceId: string, counterpartyId: string): Promise<CounterpartyRecord | null> {
    const [rows] = await this.pool.execute<CounterpartyRow[]>(
      `SELECT id, workspace_id, legal_name, trade_name, gstin, party_type, contact_name, email, phone, notes, archived_at, created_at, updated_at
       FROM counterparties WHERE workspace_id = ? AND id = ? LIMIT 1`,
      [workspaceId, counterpartyId],
    );
    return rows[0] ? mapCounterparty(rows[0]) : null;
  }

  async findCounterpartyByGstin(workspaceId: string, gstin: string): Promise<CounterpartyRecord | null> {
    const [rows] = await this.pool.execute<CounterpartyRow[]>(
      `SELECT id, workspace_id, legal_name, trade_name, gstin, party_type, contact_name, email, phone, notes, archived_at, created_at, updated_at
       FROM counterparties WHERE workspace_id = ? AND gstin = ? LIMIT 1`,
      [workspaceId, gstin],
    );
    return rows[0] ? mapCounterparty(rows[0]) : null;
  }

  async listCounterparties(
    workspaceId: string,
    filters?: { search?: string; partyType?: PartyType; includeArchived?: boolean },
  ): Promise<CounterpartyWithLatestCheck[]> {
    const conditions: string[] = ['workspace_id = ?'];
    const params: Array<string | number | null> = [workspaceId];

    if (!filters?.includeArchived) {
      conditions.push('archived_at IS NULL');
    }
    if (filters?.partyType) {
      conditions.push('(party_type = ? OR party_type = ?)');
      params.push(filters.partyType, 'both');
    }
    if (filters?.search?.trim()) {
      const like = `%${filters.search.trim()}%`;
      conditions.push('(legal_name LIKE ? OR trade_name LIKE ? OR gstin LIKE ?)');
      params.push(like, like, like);
    }

    const [rows] = await this.pool.execute<CounterpartyRow[]>(
      `SELECT id, workspace_id, legal_name, trade_name, gstin, party_type, contact_name, email, phone, notes, archived_at, created_at, updated_at
       FROM counterparties
       WHERE ${conditions.join(' AND ')}
       ORDER BY updated_at DESC`,
      params,
    );

    const results: CounterpartyWithLatestCheck[] = [];
    for (const row of rows) {
      const cp = mapCounterparty(row);
      const latestCheck = await this.findLatestGstCheck(workspaceId, cp.id);
      results.push({ ...cp, latestCheck });
    }
    return results;
  }

  async updateCounterparty(
    workspaceId: string,
    counterpartyId: string,
    patch: {
      legalName?: string;
      tradeName?: string | null;
      partyType?: PartyType;
      contactName?: string | null;
      email?: string | null;
      phone?: string | null;
      notes?: string | null;
    },
  ): Promise<CounterpartyRecord | null> {
    const sets: string[] = [];
    const params: Array<string | number | null> = [];

    if (patch.legalName !== undefined) {
      sets.push('legal_name = ?');
      params.push(patch.legalName);
    }
    if (patch.tradeName !== undefined) {
      sets.push('trade_name = ?');
      params.push(patch.tradeName);
    }
    if (patch.partyType !== undefined) {
      sets.push('party_type = ?');
      params.push(patch.partyType);
    }
    if (patch.contactName !== undefined) {
      sets.push('contact_name = ?');
      params.push(patch.contactName);
    }
    if (patch.email !== undefined) {
      sets.push('email = ?');
      params.push(patch.email);
    }
    if (patch.phone !== undefined) {
      sets.push('phone = ?');
      params.push(patch.phone);
    }
    if (patch.notes !== undefined) {
      sets.push('notes = ?');
      params.push(patch.notes);
    }

    if (sets.length > 0) {
      params.push(workspaceId, counterpartyId);
      await this.pool.execute(
        `UPDATE counterparties SET ${sets.join(', ')} WHERE workspace_id = ? AND id = ?`,
        params,
      );
    }

    return this.findCounterpartyById(workspaceId, counterpartyId);
  }

  async archiveCounterparty(workspaceId: string, counterpartyId: string): Promise<boolean> {
    const [result] = await this.pool.execute(
      `UPDATE counterparties SET archived_at = CURRENT_TIMESTAMP(3) WHERE workspace_id = ? AND id = ? AND archived_at IS NULL`,
      [workspaceId, counterpartyId],
    );
    return (result as { affectedRows: number }).affectedRows > 0;
  }

  async createGstCheckWithIndicators(
    check: {
      id: string;
      workspaceId: string;
      counterpartyId: string;
      provider: string;
      providerReference: string | null;
      verificationStatus: VerificationStatus;
      normalisedDataJson: NormalisedGstData | null;
      checkedAt: Date;
      expiresAt: Date | null;
      createdBy: string;
    },
    indicators: Array<{
      id: string;
      workspaceId: string;
      gstCheckId: string;
      code: string;
      severity: RiskSeverity;
      explanation: string;
      evidenceJson: RiskIndicatorEvidence;
    }>,
  ): Promise<GstCheckRecord> {
    const conn = await this.pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.execute(
        `INSERT INTO gst_checks (id, workspace_id, counterparty_id, provider, provider_reference, verification_status, normalised_data_json, checked_at, expires_at, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          check.id,
          check.workspaceId,
          check.counterpartyId,
          check.provider,
          check.providerReference,
          check.verificationStatus,
          check.normalisedDataJson ? JSON.stringify(check.normalisedDataJson) : null,
          check.checkedAt,
          check.expiresAt,
          check.createdBy,
        ],
      );

      for (const ind of indicators) {
        await conn.execute(
          `INSERT INTO risk_indicators (id, workspace_id, gst_check_id, code, severity, explanation, evidence_json)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            ind.id,
            ind.workspaceId,
            ind.gstCheckId,
            ind.code,
            ind.severity,
            ind.explanation,
            JSON.stringify(ind.evidenceJson),
          ],
        );
      }

      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    const checks = await this.listGstChecksForCounterparty(check.workspaceId, check.counterpartyId);
    const created = checks.find((c) => c.id === check.id);
    if (!created) throw new Error('Failed to retrieve created GST check');
    return created;
  }

  async listGstChecksForCounterparty(workspaceId: string, counterpartyId: string): Promise<GstCheckRecord[]> {
    const [checkRows] = await this.pool.execute<GstCheckRow[]>(
      `SELECT id, workspace_id, counterparty_id, provider, provider_reference, verification_status, normalised_data_json, checked_at, expires_at, created_by
       FROM gst_checks
       WHERE workspace_id = ? AND counterparty_id = ?
       ORDER BY checked_at DESC`,
      [workspaceId, counterpartyId],
    );

    if (checkRows.length === 0) return [];

    const checkIds = checkRows.map((c) => c.id);
    const placeholders = checkIds.map(() => '?').join(', ');
    const [indRows] = await this.pool.execute<RiskIndicatorRow[]>(
      `SELECT id, workspace_id, gst_check_id, code, severity, explanation, evidence_json, created_at
       FROM risk_indicators
       WHERE workspace_id = ? AND gst_check_id IN (${placeholders})`,
      [workspaceId, ...checkIds],
    );

    const byCheck = new Map<string, RiskIndicatorRecord[]>();
    for (const row of indRows) {
      const mapped = mapRiskIndicator(row);
      const list = byCheck.get(mapped.gstCheckId) ?? [];
      list.push(mapped);
      byCheck.set(mapped.gstCheckId, list);
    }

    return checkRows.map((row) => mapGstCheck(row, byCheck.get(row.id) ?? []));
  }

  async findLatestGstCheck(workspaceId: string, counterpartyId: string): Promise<GstCheckRecord | null> {
    const list = await this.listGstChecksForCounterparty(workspaceId, counterpartyId);
    return list[0] ?? null;
  }

  async createInvoice(input: {
    id: string;
    workspaceId: string;
    counterpartyId: string;
    invoiceNumber: string;
    invoiceDate: string;
    dueDate: string;
    currency: string;
    subtotalAmount: number;
    taxAmount: number;
    totalAmount: number;
    statusOverride: InvoiceStatusOverride;
    notes: string | null;
    createdBy: string;
  }): Promise<InvoiceRecord> {
    await this.pool.execute(
      `INSERT INTO invoices (id, workspace_id, counterparty_id, invoice_number, invoice_date, due_date, currency, subtotal_amount, tax_amount, total_amount, status_override, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.id,
        input.workspaceId,
        input.counterpartyId,
        input.invoiceNumber,
        input.invoiceDate,
        input.dueDate,
        input.currency,
        input.subtotalAmount,
        input.taxAmount,
        input.totalAmount,
        input.statusOverride,
        input.notes,
        input.createdBy,
      ],
    );
    const created = await this.findInvoiceById(input.workspaceId, input.id);
    if (!created) throw new Error('Failed to retrieve created invoice');
    return created;
  }

  async createInvoicesBatch(
    items: Array<{
      id: string;
      workspaceId: string;
      counterpartyId: string;
      invoiceNumber: string;
      invoiceDate: string;
      dueDate: string;
      currency: string;
      subtotalAmount: number;
      taxAmount: number;
      totalAmount: number;
      statusOverride: InvoiceStatusOverride;
      notes: string | null;
      createdBy: string;
    }>,
  ): Promise<InvoiceRecord[]> {
    if (items.length === 0) return [];
    const conn = await this.pool.getConnection();
    try {
      await conn.beginTransaction();
      for (const input of items) {
        await conn.execute(
          `INSERT INTO invoices (id, workspace_id, counterparty_id, invoice_number, invoice_date, due_date, currency, subtotal_amount, tax_amount, total_amount, status_override, notes, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            input.id,
            input.workspaceId,
            input.counterpartyId,
            input.invoiceNumber,
            input.invoiceDate,
            input.dueDate,
            input.currency,
            input.subtotalAmount,
            input.taxAmount,
            input.totalAmount,
            input.statusOverride,
            input.notes,
            input.createdBy,
          ],
        );
      }
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
    const created: InvoiceRecord[] = [];
    for (const item of items) {
      const rec = await this.findInvoiceById(item.workspaceId, item.id);
      if (rec) created.push(rec);
    }
    return created;
  }

  async findInvoiceById(workspaceId: string, invoiceId: string): Promise<InvoiceSummary | null> {
    const [rows] = await this.pool.execute<InvoiceSummaryRow[]>(
      `SELECT i.*, c.legal_name AS counterparty_name, c.gstin AS counterparty_gstin,
              COALESCE(SUM(p.amount), 0) AS paid_amount
       FROM invoices i
       INNER JOIN counterparties c ON c.id = i.counterparty_id
       LEFT JOIN payments p ON p.invoice_id = i.id AND p.workspace_id = i.workspace_id
       WHERE i.workspace_id = ? AND i.id = ?
       GROUP BY i.id, c.legal_name, c.gstin
       LIMIT 1`,
      [workspaceId, invoiceId],
    );
    return rows[0] ? mapInvoiceSummary(rows[0]) : null;
  }

  async findInvoiceByNumber(
    workspaceId: string,
    counterpartyId: string,
    invoiceNumber: string,
  ): Promise<InvoiceRecord | null> {
    const [rows] = await this.pool.execute<InvoiceSummaryRow[]>(
      `SELECT i.*, '' AS counterparty_name, '' AS counterparty_gstin, 0 AS paid_amount
       FROM invoices i
       WHERE i.workspace_id = ? AND i.counterparty_id = ? AND LOWER(i.invoice_number) = LOWER(?)
       LIMIT 1`,
      [workspaceId, counterpartyId, invoiceNumber.trim()],
    );
    return rows[0] ? mapInvoiceSummary(rows[0]) : null;
  }

  async listInvoices(workspaceId: string): Promise<InvoiceSummary[]> {
    const [rows] = await this.pool.execute<InvoiceSummaryRow[]>(
      `SELECT i.*, c.legal_name AS counterparty_name, c.gstin AS counterparty_gstin,
              COALESCE(SUM(p.amount), 0) AS paid_amount
       FROM invoices i
       INNER JOIN counterparties c ON c.id = i.counterparty_id
       LEFT JOIN payments p ON p.invoice_id = i.id AND p.workspace_id = i.workspace_id
       WHERE i.workspace_id = ?
       GROUP BY i.id, c.legal_name, c.gstin
       ORDER BY i.due_date ASC`,
      [workspaceId],
    );
    return rows.map(mapInvoiceSummary);
  }

  async updateInvoice(
    workspaceId: string,
    invoiceId: string,
    patch: { dueDate?: string; notes?: string | null; statusOverride?: InvoiceStatusOverride },
  ): Promise<InvoiceSummary | null> {
    const sets: string[] = [];
    const params: Array<string | null> = [];
    if (patch.dueDate !== undefined) {
      sets.push('due_date = ?');
      params.push(patch.dueDate);
    }
    if (patch.notes !== undefined) {
      sets.push('notes = ?');
      params.push(patch.notes);
    }
    if (patch.statusOverride !== undefined) {
      sets.push('status_override = ?');
      params.push(patch.statusOverride);
    }
    if (sets.length > 0) {
      params.push(workspaceId, invoiceId);
      await this.pool.execute(
        `UPDATE invoices SET ${sets.join(', ')} WHERE workspace_id = ? AND id = ?`,
        params,
      );
    }
    return this.findInvoiceById(workspaceId, invoiceId);
  }

  async recordPayment(input: {
    id: string;
    workspaceId: string;
    invoiceId: string;
    amount: number;
    paymentDate: string;
    reference: string | null;
    notes: string | null;
    createdBy: string;
  }): Promise<PaymentRecord> {
    await this.pool.execute(
      `INSERT INTO payments (id, workspace_id, invoice_id, amount, payment_date, reference, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.id,
        input.workspaceId,
        input.invoiceId,
        input.amount,
        input.paymentDate,
        input.reference,
        input.notes,
        input.createdBy,
      ],
    );
    return { ...input, createdAt: new Date() };
  }

  async listPaymentsForInvoice(workspaceId: string, invoiceId: string): Promise<PaymentRecord[]> {
    const [rows] = await this.pool.execute<PaymentRow[]>(
      `SELECT id, workspace_id, invoice_id, amount, payment_date, reference, notes, created_by, created_at
       FROM payments
       WHERE workspace_id = ? AND invoice_id = ?
       ORDER BY payment_date DESC`,
      [workspaceId, invoiceId],
    );
    return rows.map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      invoiceId: r.invoice_id,
      amount: Number(r.amount),
      paymentDate: toIsoDate(r.payment_date),
      reference: r.reference,
      notes: r.notes,
      createdBy: r.created_by,
      createdAt: r.created_at,
    }));
  }

  async createReminderDraft(input: {
    id: string;
    workspaceId: string;
    invoiceId: string;
    recipient: string;
    templateKey: ReminderTemplateKey;
    subject: string;
    messageBody: string;
  }): Promise<ReminderRecord> {
    await this.pool.execute(
      `INSERT INTO reminders (id, workspace_id, invoice_id, channel, recipient, template_key, subject, message_body, delivery_status)
       VALUES (?, ?, ?, 'email', ?, ?, ?, ?, 'draft')`,
      [
        input.id,
        input.workspaceId,
        input.invoiceId,
        input.recipient,
        input.templateKey,
        input.subject,
        input.messageBody,
      ],
    );
    const created = await this.findReminderById(input.workspaceId, input.id);
    if (!created) throw new Error('Failed to retrieve created reminder');
    return created;
  }

  async findReminderById(workspaceId: string, reminderId: string): Promise<ReminderRecord | null> {
    const [rows] = await this.pool.execute<ReminderRow[]>(
      `SELECT * FROM reminders WHERE workspace_id = ? AND id = ? LIMIT 1`,
      [workspaceId, reminderId],
    );
    return rows[0] ? mapReminder(rows[0]) : null;
  }

  async findReminderByIdempotencyKey(
    workspaceId: string,
    idempotencyKey: string,
  ): Promise<ReminderRecord | null> {
    const [rows] = await this.pool.execute<ReminderRow[]>(
      `SELECT * FROM reminders WHERE workspace_id = ? AND idempotency_key = ? LIMIT 1`,
      [workspaceId, idempotencyKey],
    );
    return rows[0] ? mapReminder(rows[0]) : null;
  }

  async listRemindersForWorkspace(workspaceId: string, limit = 50): Promise<ReminderRecord[]> {
    const safeLimit = Math.min(Math.max(1, limit), 200);
    const [rows] = await this.pool.execute<ReminderRow[]>(
      `SELECT * FROM reminders WHERE workspace_id = ? ORDER BY created_at DESC LIMIT ?`,
      [workspaceId, safeLimit],
    );
    return rows.map(mapReminder);
  }

  async listRemindersForInvoice(workspaceId: string, invoiceId: string): Promise<ReminderRecord[]> {
    const [rows] = await this.pool.execute<ReminderRow[]>(
      `SELECT * FROM reminders WHERE workspace_id = ? AND invoice_id = ? ORDER BY created_at DESC`,
      [workspaceId, invoiceId],
    );
    return rows.map(mapReminder);
  }

  async updateReminderDelivery(
    workspaceId: string,
    reminderId: string,
    patch: {
      recipient?: string;
      subject?: string;
      messageBody?: string;
      idempotencyKey?: string | null;
      approvedBy?: string | null;
      approvedAt?: Date | null;
      sentAt?: Date | null;
      providerMessageId?: string | null;
      deliveryStatus?: DeliveryStatus;
      errorCode?: string | null;
      retryCount?: number;
    },
  ): Promise<ReminderRecord | null> {
    const sets: string[] = [];
    const params: Array<string | number | Date | null> = [];
    if (patch.recipient !== undefined) {
      sets.push('recipient = ?');
      params.push(patch.recipient);
    }
    if (patch.subject !== undefined) {
      sets.push('subject = ?');
      params.push(patch.subject);
    }
    if (patch.messageBody !== undefined) {
      sets.push('message_body = ?');
      params.push(patch.messageBody);
    }
    if (patch.idempotencyKey !== undefined) {
      sets.push('idempotency_key = ?');
      params.push(patch.idempotencyKey);
    }
    if (patch.approvedBy !== undefined) {
      sets.push('approved_by = ?');
      params.push(patch.approvedBy);
    }
    if (patch.approvedAt !== undefined) {
      sets.push('approved_at = ?');
      params.push(patch.approvedAt);
    }
    if (patch.sentAt !== undefined) {
      sets.push('sent_at = ?');
      params.push(patch.sentAt);
    }
    if (patch.providerMessageId !== undefined) {
      sets.push('provider_message_id = ?');
      params.push(patch.providerMessageId);
    }
    if (patch.deliveryStatus !== undefined) {
      sets.push('delivery_status = ?');
      params.push(patch.deliveryStatus);
    }
    if (patch.errorCode !== undefined) {
      sets.push('error_code = ?');
      params.push(patch.errorCode);
    }
    if (patch.retryCount !== undefined) {
      sets.push('retry_count = ?');
      params.push(patch.retryCount);
    }

    if (sets.length > 0) {
      params.push(workspaceId, reminderId);
      await this.pool.execute(
        `UPDATE reminders SET ${sets.join(', ')} WHERE workspace_id = ? AND id = ?`,
        params,
      );
    }
    return this.findReminderById(workspaceId, reminderId);
  }

  async getNotificationPreferences(workspaceId: string): Promise<NotificationPreferencesRecord | null> {
    const [rows] = await this.pool.execute<NotificationPrefsRow[]>(
      `SELECT * FROM notification_preferences WHERE workspace_id = ? LIMIT 1`,
      [workspaceId],
    );
    if (!rows[0]) return null;
    const row = rows[0];
    return {
      id: row.id,
      workspaceId: row.workspace_id,
      emailEnabled: Boolean(row.email_enabled),
      defaultReminderPolicy: row.default_reminder_policy,
      quietHoursJson:
        typeof row.quiet_hours_json === 'string'
          ? (JSON.parse(row.quiet_hours_json) as QuietHoursConfig)
          : row.quiet_hours_json,
      timezone: row.timezone,
      updatedAt: row.updated_at,
    };
  }

  async upsertNotificationPreferences(input: {
    id: string;
    workspaceId: string;
    emailEnabled: boolean;
    defaultReminderPolicy: 'manual_approval' | 'paused';
    quietHoursJson: QuietHoursConfig | null;
    timezone: string;
  }): Promise<NotificationPreferencesRecord> {
    const quietStr = input.quietHoursJson ? JSON.stringify(input.quietHoursJson) : null;
    await this.pool.execute(
      `INSERT INTO notification_preferences (id, workspace_id, email_enabled, default_reminder_policy, quiet_hours_json, timezone)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         email_enabled = VALUES(email_enabled),
         default_reminder_policy = VALUES(default_reminder_policy),
         quiet_hours_json = VALUES(quiet_hours_json),
         timezone = VALUES(timezone)`,
      [
        input.id,
        input.workspaceId,
        input.emailEnabled ? 1 : 0,
        input.defaultReminderPolicy,
        quietStr,
        input.timezone,
      ],
    );
    const prefs = await this.getNotificationPreferences(input.workspaceId);
    if (!prefs) throw new Error('Failed to retrieve notification preferences');
    return prefs;
  }
}
