import {
  AUDIT_ACTIONS,
  type ApproveSendReminderInput,
  type DraftReminderInput,
  type UpdateNotificationPreferencesInput,
} from '@supplier-check/shared';
import type {
  DataStore,
  NotificationPreferencesRecord,
  ReminderRecord,
} from '../../database/store.js';
import type { EmailProvider } from '../../providers/email/emailProvider.js';
import { newId } from '../../utils/crypto.js';
import { NotFoundError, ValidationError } from '../../utils/errors.js';
import type { AuditService } from '../audit/audit.service.js';
import { renderReminderTemplate } from './templates.js';

const MAX_TRANSIENT_RETRIES = 2;

export class RemindersService {
  constructor(
    private readonly store: DataStore,
    private readonly emailProvider: EmailProvider,
    private readonly audit: AuditService,
  ) {}

  async draft(
    workspaceId: string,
    invoiceId: string,
    actorUserId: string,
    input: DraftReminderInput,
  ): Promise<ReminderRecord> {
    const invoice = await this.store.findInvoiceById(workspaceId, invoiceId);
    if (!invoice) {
      throw new NotFoundError('Invoice not found');
    }
    if (invoice.status === 'cancelled' || invoice.status === 'draft') {
      throw new ValidationError(`Cannot draft a reminder for a ${invoice.status} invoice`);
    }
    if (input.templateKey !== 'payment_received' && invoice.status === 'paid') {
      throw new ValidationError('Paid invoices cannot receive payment-due reminders');
    }

    const counterparty = await this.store.findCounterpartyById(workspaceId, invoice.counterpartyId);
    const recipient = input.recipient || counterparty?.email || '';
    if (!recipient) {
      throw new ValidationError(
        'No recipient email found on this counterparty. Enter a recipient email address.',
      );
    }

    const workspace = await this.store.findWorkspaceById(workspaceId);
    const profile = await this.store.getBusinessProfile(workspaceId);
    const senderBusinessName = profile?.legalName || workspace?.name || 'Accounts Team';

    const rendered = renderReminderTemplate({
      templateKey: input.templateKey,
      senderBusinessName,
      counterpartyName: invoice.counterpartyName,
      invoiceNumber: invoice.invoiceNumber,
      invoiceDate: invoice.invoiceDate,
      dueDate: invoice.dueDate,
      currency: invoice.currency,
      totalAmount: invoice.totalAmount,
      paidAmount: invoice.paidAmount,
      balanceAmount: invoice.balanceAmount,
    });

    const reminder = await this.store.createReminderDraft({
      id: newId(),
      workspaceId,
      invoiceId,
      recipient,
      templateKey: input.templateKey,
      subject: rendered.subject,
      messageBody: rendered.messageBody,
    });

    await this.audit.record({
      workspaceId,
      actorUserId,
      action: AUDIT_ACTIONS.REMINDER_DRAFTED,
      entityType: 'reminder',
      entityId: reminder.id,
      metadata: {
        invoiceId,
        templateKey: input.templateKey,
      },
    });

    return reminder;
  }

  async approveAndSend(
    workspaceId: string,
    reminderId: string,
    actorUserId: string,
    input: ApproveSendReminderInput,
  ): Promise<{ reminder: ReminderRecord; deduplicated: boolean }> {
    const byKey = await this.store.findReminderByIdempotencyKey(workspaceId, input.idempotencyKey);
    if (byKey && byKey.deliveryStatus === 'sent') {
      return { reminder: byKey, deduplicated: true };
    }

    const reminder = await this.store.findReminderById(workspaceId, reminderId);
    if (!reminder) {
      throw new NotFoundError('Reminder draft not found');
    }
    if (reminder.deliveryStatus === 'sent') {
      return { reminder, deduplicated: true };
    }

    const prefs = await this.getPreferences(workspaceId);
    if (!prefs.emailEnabled || prefs.defaultReminderPolicy === 'paused') {
      throw new ValidationError('Email reminders are currently paused in workspace notification settings');
    }

    const invoice = await this.store.findInvoiceById(workspaceId, reminder.invoiceId);
    if (!invoice) {
      throw new NotFoundError('Associated invoice not found');
    }
    if (invoice.status === 'cancelled' || invoice.status === 'draft') {
      throw new ValidationError(`Cannot send a reminder for a ${invoice.status} invoice`);
    }
    if (reminder.templateKey !== 'payment_received' && invoice.status === 'paid') {
      throw new ValidationError('Paid invoices cannot receive payment-due reminders');
    }

    const approvedAt = new Date();
    await this.store.updateReminderDelivery(workspaceId, reminderId, {
      recipient: input.recipient,
      subject: input.subject,
      messageBody: input.messageBody,
      idempotencyKey: input.idempotencyKey,
      approvedBy: actorUserId,
      approvedAt,
      deliveryStatus: 'queued',
    });

    let attempt = 0;
    let lastResult = await this.emailProvider.sendEmail({
      to: input.recipient,
      subject: input.subject,
      text: input.messageBody,
      idempotencyKey: input.idempotencyKey,
    });

    while (!lastResult.ok && lastResult.transient && attempt < MAX_TRANSIENT_RETRIES) {
      attempt += 1;
      lastResult = await this.emailProvider.sendEmail({
        to: input.recipient,
        subject: input.subject,
        text: input.messageBody,
        idempotencyKey: input.idempotencyKey,
      });
    }

    if (lastResult.ok) {
      const updated = await this.store.updateReminderDelivery(workspaceId, reminderId, {
        deliveryStatus: 'sent',
        sentAt: new Date(),
        providerMessageId: lastResult.providerMessageId,
        errorCode: null,
        retryCount: attempt,
      });

      await this.audit.record({
        workspaceId,
        actorUserId,
        action: AUDIT_ACTIONS.REMINDER_SENT,
        entityType: 'reminder',
        entityId: reminderId,
        metadata: {
          invoiceId: reminder.invoiceId,
          providerMessageId: lastResult.providerMessageId,
          retryCount: attempt,
        },
      });

      return { reminder: updated!, deduplicated: false };
    }

    const failed = await this.store.updateReminderDelivery(workspaceId, reminderId, {
      deliveryStatus: 'failed',
      errorCode: lastResult.errorCode ?? 'SEND_FAILED',
      retryCount: attempt,
    });

    await this.audit.record({
      workspaceId,
      actorUserId,
      action: AUDIT_ACTIONS.REMINDER_FAILED,
      entityType: 'reminder',
      entityId: reminderId,
      metadata: {
        invoiceId: reminder.invoiceId,
        errorCode: lastResult.errorCode ?? 'SEND_FAILED',
        retryCount: attempt,
      },
    });

    return { reminder: failed!, deduplicated: false };
  }

  async listForWorkspace(workspaceId: string, limit = 50): Promise<ReminderRecord[]> {
    return this.store.listRemindersForWorkspace(workspaceId, limit);
  }

  async listForInvoice(workspaceId: string, invoiceId: string): Promise<ReminderRecord[]> {
    const invoice = await this.store.findInvoiceById(workspaceId, invoiceId);
    if (!invoice) {
      throw new NotFoundError('Invoice not found');
    }
    return this.store.listRemindersForInvoice(workspaceId, invoiceId);
  }

  async getPreferences(workspaceId: string): Promise<NotificationPreferencesRecord> {
    const existing = await this.store.getNotificationPreferences(workspaceId);
    if (existing) return existing;
    return {
      id: 'default',
      workspaceId,
      emailEnabled: true,
      defaultReminderPolicy: 'manual_approval',
      quietHoursJson: { enabled: false, startHour: 21, endHour: 8 },
      timezone: 'Asia/Kolkata',
      updatedAt: new Date(),
    };
  }

  async updatePreferences(
    workspaceId: string,
    actorUserId: string,
    input: UpdateNotificationPreferencesInput,
  ): Promise<NotificationPreferencesRecord> {
    const prefs = await this.store.upsertNotificationPreferences({
      id: newId(),
      workspaceId,
      emailEnabled: input.emailEnabled,
      defaultReminderPolicy: input.defaultReminderPolicy,
      quietHoursJson: input.quietHours ?? null,
      timezone: input.timezone,
    });

    await this.audit.record({
      workspaceId,
      actorUserId,
      action: AUDIT_ACTIONS.NOTIFICATION_PREFS_UPDATED,
      entityType: 'notification_preferences',
      entityId: prefs.id,
      metadata: {
        emailEnabled: prefs.emailEnabled,
        defaultReminderPolicy: prefs.defaultReminderPolicy,
      },
    });

    return prefs;
  }
}
