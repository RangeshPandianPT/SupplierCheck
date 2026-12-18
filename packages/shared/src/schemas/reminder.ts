import { z } from 'zod';

export const REMINDER_TEMPLATE_KEYS = [
  'upcoming_due',
  'due_today',
  'overdue_followup',
  'second_reminder',
  'payment_received',
] as const;
export type ReminderTemplateKey = (typeof REMINDER_TEMPLATE_KEYS)[number];

export const DELIVERY_STATUSES = ['draft', 'queued', 'sent', 'failed', 'cancelled'] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export const draftReminderSchema = z.object({
  templateKey: z.enum(REMINDER_TEMPLATE_KEYS),
  recipient: z.string().trim().email('Valid recipient email is required').max(255).optional(),
});

export const approveSendReminderSchema = z.object({
  recipient: z.string().trim().email('Valid recipient email is required').max(255),
  subject: z.string().trim().min(3, 'Subject is required').max(200),
  messageBody: z.string().trim().min(10, 'Message body is required').max(5000),
  idempotencyKey: z.string().trim().min(8, 'Idempotency key is required').max(128),
});

export const updateNotificationPreferencesSchema = z.object({
  emailEnabled: z.boolean(),
  defaultReminderPolicy: z.enum(['manual_approval', 'paused']).default('manual_approval'),
  quietHours: z
    .object({
      enabled: z.boolean(),
      startHour: z.number().int().min(0).max(23),
      endHour: z.number().int().min(0).max(23),
    })
    .optional(),
  timezone: z.string().trim().min(1).max(64).default('Asia/Kolkata'),
});

export type DraftReminderInput = z.infer<typeof draftReminderSchema>;
export type ApproveSendReminderInput = z.infer<typeof approveSendReminderSchema>;
export type UpdateNotificationPreferencesInput = z.infer<typeof updateNotificationPreferencesSchema>;
