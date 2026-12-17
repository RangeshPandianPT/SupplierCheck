import {
  AUDIT_ACTIONS,
  type CreateInvoiceInput,
  type InvoiceStatus,
  type RecordPaymentInput,
  type UpdateInvoiceInput,
} from '@supplier-check/shared';
import type { DataStore, InvoiceSummary, PaymentRecord } from '../../database/store.js';
import { newId } from '../../utils/crypto.js';
import { ConflictError, NotFoundError, ValidationError } from '../../utils/errors.js';
import type { AuditService } from '../audit/audit.service.js';
import { validateCsvRows, type ParsedCsvRow } from './csvParser.js';

export interface InvoiceListFilters {
  status?: InvoiceStatus;
  counterpartyId?: string;
  dueBefore?: string;
  dueAfter?: string;
  minAmount?: number;
  maxAmount?: number;
}

export class InvoicesService {
  constructor(
    private readonly store: DataStore,
    private readonly audit: AuditService,
  ) {}

  async create(
    workspaceId: string,
    actorUserId: string,
    input: CreateInvoiceInput,
  ): Promise<InvoiceSummary> {
    if (input.dueDate < input.invoiceDate) {
      throw new ValidationError('Due date cannot be earlier than invoice date');
    }

    const counterparty = await this.store.findCounterpartyById(workspaceId, input.counterpartyId);
    if (!counterparty) {
      throw new NotFoundError('Counterparty not found in this workspace');
    }

    const existing = await this.store.findInvoiceByNumber(
      workspaceId,
      input.counterpartyId,
      input.invoiceNumber,
    );
    if (existing) {
      throw new ConflictError(
        `Invoice "${input.invoiceNumber}" already exists for ${counterparty.legalName}`,
      );
    }

    const created = await this.store.createInvoice({
      id: newId(),
      workspaceId,
      counterpartyId: input.counterpartyId,
      invoiceNumber: input.invoiceNumber,
      invoiceDate: input.invoiceDate,
      dueDate: input.dueDate,
      currency: input.currency,
      subtotalAmount: input.subtotalAmount,
      taxAmount: input.taxAmount,
      totalAmount: input.totalAmount,
      statusOverride: input.isDraft ? 'draft' : null,
      notes: input.notes || null,
      createdBy: actorUserId,
    });

    await this.audit.record({
      workspaceId,
      actorUserId,
      action: AUDIT_ACTIONS.INVOICE_CREATED,
      entityType: 'invoice',
      entityId: created.id,
      metadata: {
        invoiceNumber: created.invoiceNumber,
        totalAmount: created.totalAmount,
        counterpartyId: created.counterpartyId,
      },
    });

    const summary = await this.store.findInvoiceById(workspaceId, created.id);
    if (!summary) throw new Error('Failed to load created invoice');
    return summary;
  }

  async list(workspaceId: string, filters: InvoiceListFilters = {}): Promise<InvoiceSummary[]> {
    const all = await this.store.listInvoices(workspaceId);
    return all.filter((inv) => {
      if (filters.status && inv.status !== filters.status) return false;
      if (filters.counterpartyId && inv.counterpartyId !== filters.counterpartyId) return false;
      if (filters.dueBefore && inv.dueDate > filters.dueBefore) return false;
      if (filters.dueAfter && inv.dueDate < filters.dueAfter) return false;
      if (filters.minAmount !== undefined && inv.totalAmount < filters.minAmount) return false;
      if (filters.maxAmount !== undefined && inv.totalAmount > filters.maxAmount) return false;
      return true;
    });
  }

  async getDetail(
    workspaceId: string,
    invoiceId: string,
  ): Promise<{ invoice: InvoiceSummary; payments: PaymentRecord[] }> {
    const invoice = await this.store.findInvoiceById(workspaceId, invoiceId);
    if (!invoice) {
      throw new NotFoundError('Invoice not found');
    }
    const payments = await this.store.listPaymentsForInvoice(workspaceId, invoiceId);
    return { invoice, payments };
  }

  async update(
    workspaceId: string,
    invoiceId: string,
    actorUserId: string,
    input: UpdateInvoiceInput,
  ): Promise<InvoiceSummary> {
    const current = await this.store.findInvoiceById(workspaceId, invoiceId);
    if (!current) {
      throw new NotFoundError('Invoice not found');
    }
    if (current.status === 'cancelled') {
      throw new ValidationError('Cancelled invoices cannot be edited');
    }
    if (input.dueDate && input.dueDate < current.invoiceDate) {
      throw new ValidationError('Due date cannot be earlier than invoice date');
    }

    const updated = await this.store.updateInvoice(workspaceId, invoiceId, {
      dueDate: input.dueDate,
      notes: input.notes === '' ? null : input.notes,
      statusOverride: input.publishDraft ? null : undefined,
    });
    if (!updated) throw new NotFoundError('Invoice not found');

    await this.audit.record({
      workspaceId,
      actorUserId,
      action: AUDIT_ACTIONS.INVOICE_UPDATED,
      entityType: 'invoice',
      entityId: invoiceId,
    });

    return updated;
  }

  async cancel(workspaceId: string, invoiceId: string, actorUserId: string): Promise<InvoiceSummary> {
    const current = await this.store.findInvoiceById(workspaceId, invoiceId);
    if (!current) {
      throw new NotFoundError('Invoice not found');
    }
    if (current.paidAmount > 0) {
      throw new ValidationError('Invoices with recorded payments cannot be cancelled');
    }

    const updated = await this.store.updateInvoice(workspaceId, invoiceId, {
      statusOverride: 'cancelled',
    });
    if (!updated) throw new NotFoundError('Invoice not found');

    await this.audit.record({
      workspaceId,
      actorUserId,
      action: AUDIT_ACTIONS.INVOICE_CANCELLED,
      entityType: 'invoice',
      entityId: invoiceId,
    });

    return updated;
  }

  async recordPayment(
    workspaceId: string,
    invoiceId: string,
    actorUserId: string,
    input: RecordPaymentInput,
  ): Promise<{ payment: PaymentRecord; invoice: InvoiceSummary }> {
    const invoice = await this.store.findInvoiceById(workspaceId, invoiceId);
    if (!invoice) {
      throw new NotFoundError('Invoice not found');
    }
    if (invoice.status === 'cancelled' || invoice.status === 'draft') {
      throw new ValidationError(`Cannot record payment on a ${invoice.status} invoice`);
    }
    if (input.amount > invoice.balanceAmount) {
      throw new ValidationError(
        `Payment amount (${input.amount}) exceeds remaining balance (${invoice.balanceAmount})`,
      );
    }

    const payment = await this.store.recordPayment({
      id: newId(),
      workspaceId,
      invoiceId,
      amount: input.amount,
      paymentDate: input.paymentDate,
      reference: input.reference || null,
      notes: input.notes || null,
      createdBy: actorUserId,
    });

    await this.audit.record({
      workspaceId,
      actorUserId,
      action: AUDIT_ACTIONS.PAYMENT_RECORDED,
      entityType: 'payment',
      entityId: payment.id,
      metadata: {
        invoiceId,
        invoiceNumber: invoice.invoiceNumber,
        amount: payment.amount,
      },
    });

    const updatedInvoice = await this.store.findInvoiceById(workspaceId, invoiceId);
    if (!updatedInvoice) throw new Error('Failed to reload invoice');
    return { payment, invoice: updatedInvoice };
  }

  async previewCsvImport(
    workspaceId: string,
    csvText: string,
  ): Promise<{
    totalRows: number;
    validCount: number;
    errorCount: number;
    headerError?: string;
    rows: ParsedCsvRow[];
  }> {
    const counterparties = await this.store.listCounterparties(workspaceId, { includeArchived: false });
    const result = await validateCsvRows(csvText, counterparties, async (cpId, invNum) => {
      const existing = await this.store.findInvoiceByNumber(workspaceId, cpId, invNum);
      return existing !== null;
    });

    if (result.headerError) {
      return {
        totalRows: 0,
        validCount: 0,
        errorCount: 1,
        headerError: result.headerError,
        rows: [],
      };
    }

    const validCount = result.rows.filter((r) => r.valid).length;
    return {
      totalRows: result.rows.length,
      validCount,
      errorCount: result.rows.length - validCount,
      rows: result.rows,
    };
  }

  async commitCsvImport(
    workspaceId: string,
    actorUserId: string,
    csvText: string,
  ): Promise<{ importedCount: number }> {
    const preview = await this.previewCsvImport(workspaceId, csvText);
    if (preview.headerError) {
      throw new ValidationError(preview.headerError);
    }
    if (preview.errorCount > 0) {
      throw new ValidationError(
        `CSV contains ${preview.errorCount} invalid row(s). Fix errors before importing.`,
        preview.rows.filter((r) => !r.valid),
      );
    }
    if (preview.validCount === 0) {
      throw new ValidationError('No valid rows found to import');
    }

    await this.store.createInvoicesBatch(
      preview.rows.map((r) => ({
        id: newId(),
        workspaceId,
        counterpartyId: r.counterpartyId!,
        invoiceNumber: r.invoiceNumber,
        invoiceDate: r.invoiceDate,
        dueDate: r.dueDate,
        currency: r.currency,
        subtotalAmount: r.subtotalAmount,
        taxAmount: r.taxAmount,
        totalAmount: r.totalAmount,
        statusOverride: null,
        notes: r.notes,
        createdBy: actorUserId,
      })),
    );

    await this.audit.record({
      workspaceId,
      actorUserId,
      action: AUDIT_ACTIONS.INVOICES_IMPORTED,
      entityType: 'invoice_batch',
      entityId: workspaceId,
      metadata: { importedCount: preview.validCount },
    });

    return { importedCount: preview.validCount };
  }

  async exportCsv(workspaceId: string, filters: InvoiceListFilters = {}): Promise<string> {
    const rows = await this.list(workspaceId, filters);
    const header =
      'invoice_number,counterparty_name,counterparty_gstin,invoice_date,due_date,status,currency,total_amount,paid_amount,balance_amount';
    const escape = (val: string | number) => {
      const s = String(val);
      return s.includes(',') || s.includes('"') || s.includes('\n')
        ? `"${s.replace(/"/g, '""')}"`
        : s;
    };
    const lines = rows.map((r) =>
      [
        r.invoiceNumber,
        r.counterpartyName,
        r.counterpartyGstin,
        r.invoiceDate,
        r.dueDate,
        r.status,
        r.currency,
        r.totalAmount.toFixed(2),
        r.paidAmount.toFixed(2),
        r.balanceAmount.toFixed(2),
      ]
        .map(escape)
        .join(','),
    );
    return [header, ...lines].join('\n');
  }
}
