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

export class MemoryStore implements DataStore {
  private users = new Map<string, UserRecord>();
  private sessions = new Map<string, SessionRecord>();
  private resetTokens = new Map<string, PasswordResetTokenRecord>();
  private workspaces = new Map<string, WorkspaceRecord>();
  private members = new Map<string, WorkspaceMemberRecord>();
  private profiles = new Map<string, BusinessProfileRecord>();
  private auditLogs: AuditLogRecord[] = [];
  private counterparties = new Map<string, CounterpartyRecord>();
  private gstChecks = new Map<string, GstCheckRecord>();
  private riskIndicators = new Map<string, RiskIndicatorRecord>();
  private invoices = new Map<string, InvoiceRecord>();
  private payments = new Map<string, PaymentRecord>();
  private reminders = new Map<string, ReminderRecord>();
  private notificationPrefs = new Map<string, NotificationPreferencesRecord>();

  async ping(): Promise<boolean> {
    return true;
  }

  async createUser(input: { id: string; name: string; email: string; passwordHash: string }): Promise<UserRecord> {
    const now = new Date();
    const user: UserRecord = {
      id: input.id,
      name: input.name,
      email: input.email,
      passwordHash: input.passwordHash,
      emailVerifiedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(user.id, user);
    return user;
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    for (const user of this.users.values()) {
      if (user.email === email) return user;
    }
    return null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    return this.users.get(id) ?? null;
  }

  async updateUserPassword(userId: string, passwordHash: string): Promise<void> {
    const user = this.users.get(userId);
    if (user) {
      user.passwordHash = passwordHash;
      user.updatedAt = new Date();
    }
  }

  async createSession(input: { id: string; userId: string; tokenHash: string; expiresAt: Date }): Promise<SessionRecord> {
    const session: SessionRecord = {
      id: input.id,
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      revokedAt: null,
      createdAt: new Date(),
    };
    this.sessions.set(session.id, session);
    return session;
  }

  async findSessionByTokenHash(tokenHash: string): Promise<SessionRecord | null> {
    for (const s of this.sessions.values()) {
      if (s.tokenHash === tokenHash) return s;
    }
    return null;
  }

  async revokeSession(sessionId: string): Promise<void> {
    const s = this.sessions.get(sessionId);
    if (s) s.revokedAt = new Date();
  }

  async revokeAllUserSessions(userId: string): Promise<void> {
    for (const s of this.sessions.values()) {
      if (s.userId === userId && !s.revokedAt) s.revokedAt = new Date();
    }
  }

  async createPasswordResetToken(input: { id: string; userId: string; tokenHash: string; expiresAt: Date }): Promise<void> {
    this.resetTokens.set(input.id, {
      id: input.id,
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      usedAt: null,
      createdAt: new Date(),
    });
  }

  async findPasswordResetToken(tokenHash: string): Promise<PasswordResetTokenRecord | null> {
    for (const t of this.resetTokens.values()) {
      if (t.tokenHash === tokenHash) return t;
    }
    return null;
  }

  async markPasswordResetTokenUsed(id: string): Promise<void> {
    const t = this.resetTokens.get(id);
    if (t) t.usedAt = new Date();
  }

  async createWorkspaceWithOwner(input: {
    workspaceId: string;
    memberId: string;
    ownerUserId: string;
    name: string;
    businessType: BusinessType;
    timezone: string;
  }): Promise<WorkspaceRecord> {
    const now = new Date();
    const workspace: WorkspaceRecord = {
      id: input.workspaceId,
      name: input.name,
      businessType: input.businessType,
      timezone: input.timezone,
      createdAt: now,
      updatedAt: now,
    };
    this.workspaces.set(workspace.id, workspace);
    this.members.set(input.memberId, {
      id: input.memberId,
      workspaceId: input.workspaceId,
      userId: input.ownerUserId,
      role: 'owner',
      status: 'active',
      createdAt: now,
    });
    return workspace;
  }

  async listWorkspacesForUser(userId: string): Promise<WorkspaceWithRole[]> {
    const results: WorkspaceWithRole[] = [];
    for (const m of this.members.values()) {
      if (m.userId === userId && m.status === 'active') {
        const ws = this.workspaces.get(m.workspaceId);
        if (ws) results.push({ ...ws, role: m.role, status: m.status });
      }
    }
    return results.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async findWorkspaceById(workspaceId: string): Promise<WorkspaceRecord | null> {
    return this.workspaces.get(workspaceId) ?? null;
  }

  async findWorkspaceMember(workspaceId: string, userId: string): Promise<WorkspaceMemberRecord | null> {
    for (const m of this.members.values()) {
      if (m.workspaceId === workspaceId && m.userId === userId) return m;
    }
    return null;
  }

  async listWorkspaceMembers(workspaceId: string): Promise<WorkspaceMemberDetail[]> {
    const results: WorkspaceMemberDetail[] = [];
    for (const m of this.members.values()) {
      if (m.workspaceId === workspaceId) {
        const user = this.users.get(m.userId);
        if (user) {
          results.push({ ...m, userName: user.name, userEmail: user.email });
        }
      }
    }
    return results;
  }

  async addWorkspaceMember(input: {
    id: string;
    workspaceId: string;
    userId: string;
    role: WorkspaceRole;
    status: MemberStatus;
  }): Promise<WorkspaceMemberRecord> {
    const record: WorkspaceMemberRecord = {
      id: input.id,
      workspaceId: input.workspaceId,
      userId: input.userId,
      role: input.role,
      status: input.status,
      createdAt: new Date(),
    };
    this.members.set(record.id, record);
    return record;
  }

  async updateWorkspaceMemberRole(workspaceId: string, memberUserId: string, role: WorkspaceRole): Promise<boolean> {
    for (const m of this.members.values()) {
      if (m.workspaceId === workspaceId && m.userId === memberUserId) {
        m.role = role;
        return true;
      }
    }
    return false;
  }

  async removeWorkspaceMember(workspaceId: string, memberUserId: string): Promise<boolean> {
    for (const [id, m] of this.members.entries()) {
      if (m.workspaceId === workspaceId && m.userId === memberUserId) {
        this.members.delete(id);
        return true;
      }
    }
    return false;
  }

  async getBusinessProfile(workspaceId: string): Promise<BusinessProfileRecord | null> {
    return this.profiles.get(workspaceId) ?? null;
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
    const existing = this.profiles.get(input.workspaceId);
    const now = new Date();
    const record: BusinessProfileRecord = {
      id: existing?.id ?? input.id,
      workspaceId: input.workspaceId,
      legalName: input.legalName,
      tradeName: input.tradeName,
      gstin: input.gstin,
      addressLine1: input.addressLine1,
      city: input.city,
      state: input.state,
      pincode: input.pincode,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    this.profiles.set(input.workspaceId, record);
    return record;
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
    const record: AuditLogRecord = { ...input, createdAt: new Date() };
    this.auditLogs.unshift(record);
    return record;
  }

  async listWorkspaceAuditLogs(workspaceId: string, limit = 50): Promise<AuditLogRecord[]> {
    return this.auditLogs.filter((l) => l.workspaceId === workspaceId).slice(0, limit);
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
    const now = new Date();
    const record: CounterpartyRecord = {
      ...input,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.counterparties.set(record.id, record);
    return record;
  }

  async findCounterpartyById(workspaceId: string, counterpartyId: string): Promise<CounterpartyRecord | null> {
    const cp = this.counterparties.get(counterpartyId);
    if (!cp || cp.workspaceId !== workspaceId) return null;
    return cp;
  }

  async findCounterpartyByGstin(workspaceId: string, gstin: string): Promise<CounterpartyRecord | null> {
    for (const cp of this.counterparties.values()) {
      if (cp.workspaceId === workspaceId && cp.gstin === gstin) return cp;
    }
    return null;
  }

  async listCounterparties(
    workspaceId: string,
    filters?: { search?: string; partyType?: PartyType; includeArchived?: boolean },
  ): Promise<CounterpartyWithLatestCheck[]> {
    const q = filters?.search?.trim().toLowerCase();
    const items: CounterpartyWithLatestCheck[] = [];
    for (const cp of this.counterparties.values()) {
      if (cp.workspaceId !== workspaceId) continue;
      if (!filters?.includeArchived && cp.archivedAt !== null) continue;
      if (filters?.partyType && cp.partyType !== filters.partyType && cp.partyType !== 'both') continue;
      if (q) {
        const matches =
          cp.legalName.toLowerCase().includes(q) ||
          (cp.tradeName?.toLowerCase().includes(q) ?? false) ||
          cp.gstin.toLowerCase().includes(q);
        if (!matches) continue;
      }
      const latestCheck = await this.findLatestGstCheck(workspaceId, cp.id);
      items.push({ ...cp, latestCheck });
    }
    return items.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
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
    const cp = await this.findCounterpartyById(workspaceId, counterpartyId);
    if (!cp) return null;
    if (patch.legalName !== undefined) cp.legalName = patch.legalName;
    if (patch.tradeName !== undefined) cp.tradeName = patch.tradeName;
    if (patch.partyType !== undefined) cp.partyType = patch.partyType;
    if (patch.contactName !== undefined) cp.contactName = patch.contactName;
    if (patch.email !== undefined) cp.email = patch.email;
    if (patch.phone !== undefined) cp.phone = patch.phone;
    if (patch.notes !== undefined) cp.notes = patch.notes;
    cp.updatedAt = new Date();
    return cp;
  }

  async archiveCounterparty(workspaceId: string, counterpartyId: string): Promise<boolean> {
    const cp = await this.findCounterpartyById(workspaceId, counterpartyId);
    if (!cp) return false;
    cp.archivedAt = new Date();
    cp.updatedAt = new Date();
    return true;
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
    const createdIndicators: RiskIndicatorRecord[] = indicators.map((ind) => {
      const rec: RiskIndicatorRecord = { ...ind, createdAt: new Date() };
      this.riskIndicators.set(rec.id, rec);
      return rec;
    });
    const record: GstCheckRecord = { ...check, indicators: createdIndicators };
    this.gstChecks.set(record.id, record);
    return record;
  }

  async listGstChecksForCounterparty(workspaceId: string, counterpartyId: string): Promise<GstCheckRecord[]> {
    const results: GstCheckRecord[] = [];
    for (const check of this.gstChecks.values()) {
      if (check.workspaceId === workspaceId && check.counterpartyId === counterpartyId) {
        const indicators = Array.from(this.riskIndicators.values()).filter(
          (i) => i.workspaceId === workspaceId && i.gstCheckId === check.id,
        );
        results.push({ ...check, indicators });
      }
    }
    return results.sort((a, b) => b.checkedAt.getTime() - a.checkedAt.getTime());
  }

  async findLatestGstCheck(workspaceId: string, counterpartyId: string): Promise<GstCheckRecord | null> {
    const list = await this.listGstChecksForCounterparty(workspaceId, counterpartyId);
    return list[0] ?? null;
  }

  private toInvoiceSummary(inv: InvoiceRecord): InvoiceSummary {
    const cp = this.counterparties.get(inv.counterpartyId);
    let paidAmount = 0;
    for (const p of this.payments.values()) {
      if (p.workspaceId === inv.workspaceId && p.invoiceId === inv.id) {
        paidAmount += p.amount;
      }
    }
    paidAmount = Math.round(paidAmount * 100) / 100;
    const balanceAmount = Math.max(0, Math.round((inv.totalAmount - paidAmount) * 100) / 100);
    const status = deriveInvoiceStatus({
      statusOverride: inv.statusOverride,
      totalAmount: inv.totalAmount,
      paidAmount,
      dueDate: inv.dueDate,
    });
    return {
      ...inv,
      counterpartyName: cp?.legalName ?? 'Unknown Counterparty',
      counterpartyGstin: cp?.gstin ?? '',
      paidAmount,
      balanceAmount,
      status,
    };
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
    const now = new Date();
    const record: InvoiceRecord = { ...input, createdAt: now, updatedAt: now };
    this.invoices.set(record.id, record);
    return record;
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
    const created: InvoiceRecord[] = [];
    for (const item of items) {
      created.push(await this.createInvoice(item));
    }
    return created;
  }

  async findInvoiceById(workspaceId: string, invoiceId: string): Promise<InvoiceSummary | null> {
    const inv = this.invoices.get(invoiceId);
    if (!inv || inv.workspaceId !== workspaceId) return null;
    return this.toInvoiceSummary(inv);
  }

  async findInvoiceByNumber(
    workspaceId: string,
    counterpartyId: string,
    invoiceNumber: string,
  ): Promise<InvoiceRecord | null> {
    const normalized = invoiceNumber.trim().toLowerCase();
    for (const inv of this.invoices.values()) {
      if (
        inv.workspaceId === workspaceId &&
        inv.counterpartyId === counterpartyId &&
        inv.invoiceNumber.trim().toLowerCase() === normalized
      ) {
        return inv;
      }
    }
    return null;
  }

  async listInvoices(workspaceId: string): Promise<InvoiceSummary[]> {
    const results: InvoiceSummary[] = [];
    for (const inv of this.invoices.values()) {
      if (inv.workspaceId === workspaceId) {
        results.push(this.toInvoiceSummary(inv));
      }
    }
    return results.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }

  async updateInvoice(
    workspaceId: string,
    invoiceId: string,
    patch: { dueDate?: string; notes?: string | null; statusOverride?: InvoiceStatusOverride },
  ): Promise<InvoiceSummary | null> {
    const inv = this.invoices.get(invoiceId);
    if (!inv || inv.workspaceId !== workspaceId) return null;
    if (patch.dueDate !== undefined) inv.dueDate = patch.dueDate;
    if (patch.notes !== undefined) inv.notes = patch.notes;
    if (patch.statusOverride !== undefined) inv.statusOverride = patch.statusOverride;
    inv.updatedAt = new Date();
    return this.toInvoiceSummary(inv);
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
    const record: PaymentRecord = { ...input, createdAt: new Date() };
    this.payments.set(record.id, record);
    return record;
  }

  async listPaymentsForInvoice(workspaceId: string, invoiceId: string): Promise<PaymentRecord[]> {
    const results: PaymentRecord[] = [];
    for (const p of this.payments.values()) {
      if (p.workspaceId === workspaceId && p.invoiceId === invoiceId) {
        results.push(p);
      }
    }
    return results.sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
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
    const record: ReminderRecord = {
      id: input.id,
      workspaceId: input.workspaceId,
      invoiceId: input.invoiceId,
      channel: 'email',
      recipient: input.recipient,
      templateKey: input.templateKey,
      subject: input.subject,
      messageBody: input.messageBody,
      idempotencyKey: null,
      scheduledAt: null,
      approvedBy: null,
      approvedAt: null,
      sentAt: null,
      providerMessageId: null,
      deliveryStatus: 'draft',
      errorCode: null,
      retryCount: 0,
      createdAt: new Date(),
    };
    this.reminders.set(record.id, record);
    return record;
  }

  async findReminderById(workspaceId: string, reminderId: string): Promise<ReminderRecord | null> {
    const r = this.reminders.get(reminderId);
    if (!r || r.workspaceId !== workspaceId) return null;
    return r;
  }

  async findReminderByIdempotencyKey(
    workspaceId: string,
    idempotencyKey: string,
  ): Promise<ReminderRecord | null> {
    for (const r of this.reminders.values()) {
      if (r.workspaceId === workspaceId && r.idempotencyKey === idempotencyKey) return r;
    }
    return null;
  }

  async listRemindersForWorkspace(workspaceId: string, limit = 50): Promise<ReminderRecord[]> {
    return Array.from(this.reminders.values())
      .filter((r) => r.workspaceId === workspaceId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }

  async listRemindersForInvoice(workspaceId: string, invoiceId: string): Promise<ReminderRecord[]> {
    return Array.from(this.reminders.values())
      .filter((r) => r.workspaceId === workspaceId && r.invoiceId === invoiceId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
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
    const r = await this.findReminderById(workspaceId, reminderId);
    if (!r) return null;
    if (patch.recipient !== undefined) r.recipient = patch.recipient;
    if (patch.subject !== undefined) r.subject = patch.subject;
    if (patch.messageBody !== undefined) r.messageBody = patch.messageBody;
    if (patch.idempotencyKey !== undefined) r.idempotencyKey = patch.idempotencyKey;
    if (patch.approvedBy !== undefined) r.approvedBy = patch.approvedBy;
    if (patch.approvedAt !== undefined) r.approvedAt = patch.approvedAt;
    if (patch.sentAt !== undefined) r.sentAt = patch.sentAt;
    if (patch.providerMessageId !== undefined) r.providerMessageId = patch.providerMessageId;
    if (patch.deliveryStatus !== undefined) r.deliveryStatus = patch.deliveryStatus;
    if (patch.errorCode !== undefined) r.errorCode = patch.errorCode;
    if (patch.retryCount !== undefined) r.retryCount = patch.retryCount;
    return r;
  }

  async getNotificationPreferences(workspaceId: string): Promise<NotificationPreferencesRecord | null> {
    return this.notificationPrefs.get(workspaceId) ?? null;
  }

  async upsertNotificationPreferences(input: {
    id: string;
    workspaceId: string;
    emailEnabled: boolean;
    defaultReminderPolicy: 'manual_approval' | 'paused';
    quietHoursJson: QuietHoursConfig | null;
    timezone: string;
  }): Promise<NotificationPreferencesRecord> {
    const existing = this.notificationPrefs.get(input.workspaceId);
    const record: NotificationPreferencesRecord = {
      id: existing?.id ?? input.id,
      workspaceId: input.workspaceId,
      emailEnabled: input.emailEnabled,
      defaultReminderPolicy: input.defaultReminderPolicy,
      quietHoursJson: input.quietHoursJson,
      timezone: input.timezone,
      updatedAt: new Date(),
    };
    this.notificationPrefs.set(input.workspaceId, record);
    return record;
  }
}
