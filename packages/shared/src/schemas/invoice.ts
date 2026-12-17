import { z } from 'zod';

export const INVOICE_STATUSES = [
  'draft',
  'open',
  'partially_paid',
  'paid',
  'overdue',
  'cancelled',
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export type InvoiceStatusOverride = 'draft' | 'cancelled' | null;

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Derives canonical invoice status from override, payment totals, and due date.
 * Never relies on a manually editable status field for open/paid/overdue states.
 */
export function deriveInvoiceStatus(input: {
  statusOverride: InvoiceStatusOverride;
  totalAmount: number;
  paidAmount: number;
  dueDate: string; // YYYY-MM-DD
  todayIso?: string;
}): InvoiceStatus {
  if (input.statusOverride === 'cancelled') return 'cancelled';
  if (input.statusOverride === 'draft') return 'draft';

  const balance = Math.max(0, Math.round((input.totalAmount - input.paidAmount) * 100) / 100);
  if (balance <= 0) return 'paid';

  const today = input.todayIso ?? new Date().toISOString().slice(0, 10);
  if (input.dueDate < today) return 'overdue';
  if (input.paidAmount > 0) return 'partially_paid';
  return 'open';
}

export const createInvoiceSchema = z.object({
  counterpartyId: z.string().uuid('Select a valid counterparty'),
  invoiceNumber: z.string().trim().min(1, 'Invoice number is required').max(64),
  invoiceDate: z.string().regex(ISO_DATE_REGEX, 'Use YYYY-MM-DD format'),
  dueDate: z.string().regex(ISO_DATE_REGEX, 'Use YYYY-MM-DD format'),
  currency: z.string().trim().length(3).toUpperCase().default('INR'),
  subtotalAmount: z.coerce.number().nonnegative('Subtotal must be 0 or greater'),
  taxAmount: z.coerce.number().nonnegative('Tax must be 0 or greater').default(0),
  totalAmount: z.coerce.number().positive('Total amount must be greater than 0'),
  isDraft: z.boolean().optional().default(false),
  notes: z.string().trim().max(1000).optional().or(z.literal('')),
});

export const updateInvoiceSchema = z.object({
  dueDate: z.string().regex(ISO_DATE_REGEX, 'Use YYYY-MM-DD format').optional(),
  notes: z.string().trim().max(1000).optional().or(z.literal('')),
  publishDraft: z.boolean().optional(),
});

export const recordPaymentSchema = z.object({
  amount: z.coerce.number().positive('Payment amount must be greater than 0'),
  paymentDate: z.string().regex(ISO_DATE_REGEX, 'Use YYYY-MM-DD format'),
  reference: z.string().trim().max(120).optional().or(z.literal('')),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
});

export const csvImportSchema = z.object({
  csvText: z.string().min(1, 'CSV content is required').max(512 * 1024, 'CSV file exceeds 512 KB limit'),
});

export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
export type UpdateInvoiceInput = z.infer<typeof updateInvoiceSchema>;
export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;
export type CsvImportInput = z.infer<typeof csvImportSchema>;
