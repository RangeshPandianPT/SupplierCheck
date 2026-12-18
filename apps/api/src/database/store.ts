import type {
  BusinessType,
  DeliveryStatus,
  InvoiceStatus,
  InvoiceStatusOverride,
  MemberStatus,
  NormalisedGstData,
  PartyType,
  ReminderTemplateKey,
  RiskIndicatorEvidence,
  RiskSeverity,
  VerificationStatus,
  WorkspaceRole,
} from '@supplier-check/shared';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface PasswordResetTokenRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

export interface WorkspaceRecord {
  id: string;
  name: string;
  businessType: BusinessType;
  timezone: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface WorkspaceMemberRecord {
  id: string;
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
  status: MemberStatus;
  createdAt: Date;
}

export interface WorkspaceWithRole extends WorkspaceRecord {
  role: WorkspaceRole;
  status: MemberStatus;
}

export interface WorkspaceMemberDetail extends WorkspaceMemberRecord {
  userName: string;
  userEmail: string;
}

export interface BusinessProfileRecord {
  id: string;
  workspaceId: string;
  legalName: string;
  tradeName: string | null;
  gstin: string | null;
  addressLine1: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuditLogRecord {
  id: string;
  workspaceId: string | null;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadataJson: Record<string, unknown> | null;
  createdAt: Date;
}

export interface CounterpartyRecord {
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
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface RiskIndicatorRecord {
  id: string;
  workspaceId: string;
  gstCheckId: string;
  code: string;
  severity: RiskSeverity;
  explanation: string;
  evidenceJson: RiskIndicatorEvidence;
  createdAt: Date;
}

export interface GstCheckRecord {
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
  indicators?: RiskIndicatorRecord[];
}

export interface CounterpartyWithLatestCheck extends CounterpartyRecord {
  latestCheck: GstCheckRecord | null;
}

export interface InvoiceRecord {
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
  createdAt: Date;
  updatedAt: Date;
}

export interface PaymentRecord {
  id: string;
  workspaceId: string;
  invoiceId: string;
  amount: number;
  paymentDate: string;
  reference: string | null;
  notes: string | null;
  createdBy: string;
  createdAt: Date;
}

export interface InvoiceSummary extends InvoiceRecord {
  counterpartyName: string;
  counterpartyGstin: string;
  paidAmount: number;
  balanceAmount: number;
  status: InvoiceStatus;
}

export interface QuietHoursConfig {
  enabled: boolean;
  startHour: number;
  endHour: number;
}

export interface ReminderRecord {
  id: string;
  workspaceId: string;
  invoiceId: string;
  channel: 'email';
  recipient: string;
  templateKey: ReminderTemplateKey;
  subject: string;
  messageBody: string;
  idempotencyKey: string | null;
  scheduledAt: Date | null;
  approvedBy: string | null;
  approvedAt: Date | null;
  sentAt: Date | null;
  providerMessageId: string | null;
  deliveryStatus: DeliveryStatus;
  errorCode: string | null;
  retryCount: number;
  createdAt: Date;
}

export interface NotificationPreferencesRecord {
  id: string;
  workspaceId: string;
  emailEnabled: boolean;
  defaultReminderPolicy: 'manual_approval' | 'paused';
  quietHoursJson: QuietHoursConfig | null;
  timezone: string;
  updatedAt: Date;
}

export interface DataStore {
  ping(): Promise<boolean>;

  // Users
  createUser(input: { id: string; name: string; email: string; passwordHash: string }): Promise<UserRecord>;
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  updateUserPassword(userId: string, passwordHash: string): Promise<void>;

  // Sessions
  createSession(input: { id: string; userId: string; tokenHash: string; expiresAt: Date }): Promise<SessionRecord>;
  findSessionByTokenHash(tokenHash: string): Promise<SessionRecord | null>;
  revokeSession(sessionId: string): Promise<void>;
  revokeAllUserSessions(userId: string): Promise<void>;

  // Password resets
  createPasswordResetToken(input: { id: string; userId: string; tokenHash: string; expiresAt: Date }): Promise<void>;
  findPasswordResetToken(tokenHash: string): Promise<PasswordResetTokenRecord | null>;
  markPasswordResetTokenUsed(id: string): Promise<void>;

  // Workspaces & RBAC
  createWorkspaceWithOwner(input: {
    workspaceId: string;
    memberId: string;
    ownerUserId: string;
    name: string;
    businessType: BusinessType;
    timezone: string;
  }): Promise<WorkspaceRecord>;
  listWorkspacesForUser(userId: string): Promise<WorkspaceWithRole[]>;
  findWorkspaceById(workspaceId: string): Promise<WorkspaceRecord | null>;
  findWorkspaceMember(workspaceId: string, userId: string): Promise<WorkspaceMemberRecord | null>;
  listWorkspaceMembers(workspaceId: string): Promise<WorkspaceMemberDetail[]>;
  addWorkspaceMember(input: {
    id: string;
    workspaceId: string;
    userId: string;
    role: WorkspaceRole;
    status: MemberStatus;
  }): Promise<WorkspaceMemberRecord>;
  updateWorkspaceMemberRole(workspaceId: string, memberUserId: string, role: WorkspaceRole): Promise<boolean>;
  removeWorkspaceMember(workspaceId: string, memberUserId: string): Promise<boolean>;

  // Business profile (tenant-scoped)
  getBusinessProfile(workspaceId: string): Promise<BusinessProfileRecord | null>;
  upsertBusinessProfile(input: {
    id: string;
    workspaceId: string;
    legalName: string;
    tradeName: string | null;
    gstin: string | null;
    addressLine1: string | null;
    city: string | null;
    state: string | null;
    pincode: string | null;
  }): Promise<BusinessProfileRecord>;

  // Audit logs
  createAuditLog(input: {
    id: string;
    workspaceId: string | null;
    actorUserId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    metadataJson: Record<string, unknown> | null;
  }): Promise<AuditLogRecord>;
  listWorkspaceAuditLogs(workspaceId: string, limit?: number): Promise<AuditLogRecord[]>;

  // Counterparties (strictly workspace-scoped)
  createCounterparty(input: {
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
  }): Promise<CounterpartyRecord>;
  findCounterpartyById(workspaceId: string, counterpartyId: string): Promise<CounterpartyRecord | null>;
  findCounterpartyByGstin(workspaceId: string, gstin: string): Promise<CounterpartyRecord | null>;
  listCounterparties(
    workspaceId: string,
    filters?: { search?: string; partyType?: PartyType; includeArchived?: boolean },
  ): Promise<CounterpartyWithLatestCheck[]>;
  updateCounterparty(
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
  ): Promise<CounterpartyRecord | null>;
  archiveCounterparty(workspaceId: string, counterpartyId: string): Promise<boolean>;

  // GST checks & risk indicators (strictly workspace-scoped)
  createGstCheckWithIndicators(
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
  ): Promise<GstCheckRecord>;
  listGstChecksForCounterparty(workspaceId: string, counterpartyId: string): Promise<GstCheckRecord[]>;
  findLatestGstCheck(workspaceId: string, counterpartyId: string): Promise<GstCheckRecord | null>;

  // Invoices & payments (strictly workspace-scoped)
  createInvoice(input: {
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
  }): Promise<InvoiceRecord>;
  createInvoicesBatch(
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
  ): Promise<InvoiceRecord[]>;
  findInvoiceById(workspaceId: string, invoiceId: string): Promise<InvoiceSummary | null>;
  findInvoiceByNumber(
    workspaceId: string,
    counterpartyId: string,
    invoiceNumber: string,
  ): Promise<InvoiceRecord | null>;
  listInvoices(workspaceId: string): Promise<InvoiceSummary[]>;
  updateInvoice(
    workspaceId: string,
    invoiceId: string,
    patch: { dueDate?: string; notes?: string | null; statusOverride?: InvoiceStatusOverride },
  ): Promise<InvoiceSummary | null>;
  recordPayment(input: {
    id: string;
    workspaceId: string;
    invoiceId: string;
    amount: number;
    paymentDate: string;
    reference: string | null;
    notes: string | null;
    createdBy: string;
  }): Promise<PaymentRecord>;
  listPaymentsForInvoice(workspaceId: string, invoiceId: string): Promise<PaymentRecord[]>;

  // Reminders & notification preferences (strictly workspace-scoped)
  createReminderDraft(input: {
    id: string;
    workspaceId: string;
    invoiceId: string;
    recipient: string;
    templateKey: ReminderTemplateKey;
    subject: string;
    messageBody: string;
  }): Promise<ReminderRecord>;
  findReminderById(workspaceId: string, reminderId: string): Promise<ReminderRecord | null>;
  findReminderByIdempotencyKey(workspaceId: string, idempotencyKey: string): Promise<ReminderRecord | null>;
  listRemindersForWorkspace(workspaceId: string, limit?: number): Promise<ReminderRecord[]>;
  listRemindersForInvoice(workspaceId: string, invoiceId: string): Promise<ReminderRecord[]>;
  updateReminderDelivery(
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
  ): Promise<ReminderRecord | null>;

  getNotificationPreferences(workspaceId: string): Promise<NotificationPreferencesRecord | null>;
  upsertNotificationPreferences(input: {
    id: string;
    workspaceId: string;
    emailEnabled: boolean;
    defaultReminderPolicy: 'manual_approval' | 'paused';
    quietHoursJson: QuietHoursConfig | null;
    timezone: string;
  }): Promise<NotificationPreferencesRecord>;
}
