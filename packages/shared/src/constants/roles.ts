export const WORKSPACE_ROLES = ['owner', 'admin', 'member'] as const;
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

export const MEMBER_STATUSES = ['active', 'invited', 'disabled'] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

export const BUSINESS_TYPES = [
  'manufacturer',
  'wholesaler',
  'distributor',
  'ca_firm',
  'service_provider',
  'other',
] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number];

export const AUDIT_ACTIONS = {
  USER_REGISTERED: 'user.registered',
  USER_LOGIN_SUCCESS: 'user.login_success',
  USER_LOGIN_FAILED: 'user.login_failed',
  USER_LOGOUT: 'user.logout',
  PASSWORD_RESET_REQUESTED: 'user.password_reset_requested',
  PASSWORD_RESET_COMPLETED: 'user.password_reset_completed',
  WORKSPACE_CREATED: 'workspace.created',
  WORKSPACE_PROFILE_UPDATED: 'workspace.profile_updated',
  MEMBER_ADDED: 'workspace.member_added',
  MEMBER_ROLE_UPDATED: 'workspace.member_role_updated',
  MEMBER_REMOVED: 'workspace.member_removed',
  COUNTERPARTY_CREATED: 'counterparty.created',
  COUNTERPARTY_UPDATED: 'counterparty.updated',
  COUNTERPARTY_ARCHIVED: 'counterparty.archived',
  GST_CHECK_RUN: 'gst_check.run',
  INVOICE_CREATED: 'invoice.created',
  INVOICE_UPDATED: 'invoice.updated',
  INVOICE_CANCELLED: 'invoice.cancelled',
  INVOICES_IMPORTED: 'invoice.csv_imported',
  PAYMENT_RECORDED: 'payment.recorded',
  REMINDER_DRAFTED: 'reminder.drafted',
  REMINDER_SENT: 'reminder.sent',
  REMINDER_FAILED: 'reminder.failed',
  NOTIFICATION_PREFS_UPDATED: 'notification_preferences.updated',
} as const;
