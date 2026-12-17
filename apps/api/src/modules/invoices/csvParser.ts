import { isValidGstin, normalizeGstin } from '@supplier-check/shared';
import type { CounterpartyRecord } from '../../database/store.js';

export const MAX_CSV_ROWS = 500;
export const CSV_TEMPLATE =
  'counterparty_gstin,invoice_number,invoice_date,due_date,subtotal_amount,tax_amount,total_amount,currency,notes\n' +
  '27AAPFU0939F1ZV,INV-2026-001,2026-12-01,2026-12-31,10000.00,1800.00,11800.00,INR,Net 30 days\n';

export interface ParsedCsvRow {
  rowNumber: number;
  valid: boolean;
  errors: string[];
  counterpartyId: string | null;
  counterpartyName: string | null;
  counterpartyGstin: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  subtotalAmount: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  notes: string | null;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function parseCsvLines(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const text = csvText.replace(/^\uFEFF/, '');

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

export async function validateCsvRows(
  csvText: string,
  counterparties: CounterpartyRecord[],
  hasExistingInvoice: (counterpartyId: string, invoiceNumber: string) => Promise<boolean>,
): Promise<{ rows: ParsedCsvRow[]; headerError?: string }> {
  const matrix = parseCsvLines(csvText);
  if (matrix.length < 2) {
    return { rows: [], headerError: 'CSV must include a header row and at least one data row.' };
  }

  const headers = matrix[0].map((h) => h.toLowerCase());
  const required = ['counterparty_gstin', 'invoice_number', 'invoice_date', 'due_date', 'total_amount'];
  const missing = required.filter((col) => !headers.includes(col));
  if (missing.length > 0) {
    return { rows: [], headerError: `Missing required columns: ${missing.join(', ')}` };
  }

  const dataRows = matrix.slice(1);
  if (dataRows.length > MAX_CSV_ROWS) {
    return { rows: [], headerError: `CSV exceeds maximum of ${MAX_CSV_ROWS} rows per import.` };
  }

  const idx = (name: string) => headers.indexOf(name);
  const byGstin = new Map<string, CounterpartyRecord>();
  for (const cp of counterparties) {
    byGstin.set(normalizeGstin(cp.gstin), cp);
  }

  const seenInCsv = new Set<string>();
  const parsed: ParsedCsvRow[] = [];

  for (let i = 0; i < dataRows.length; i++) {
    const cols = dataRows[i];
    const rowNumber = i + 2;
    const errors: string[] = [];

    const rawGstin = cols[idx('counterparty_gstin')] ?? '';
    const gstin = normalizeGstin(rawGstin);
    const invoiceNumber = (cols[idx('invoice_number')] ?? '').trim();
    const invoiceDate = (cols[idx('invoice_date')] ?? '').trim();
    const dueDate = (cols[idx('due_date')] ?? '').trim();
    const totalRaw = cols[idx('total_amount')] ?? '';
    const subtotalRaw = idx('subtotal_amount') >= 0 ? cols[idx('subtotal_amount')] : '';
    const taxRaw = idx('tax_amount') >= 0 ? cols[idx('tax_amount')] : '';
    const currencyRaw = idx('currency') >= 0 ? cols[idx('currency')] : 'INR';
    const notesRaw = idx('notes') >= 0 ? cols[idx('notes')] : '';

    if (!isValidGstin(gstin)) {
      errors.push('Invalid 15-character GSTIN');
    }
    const counterparty = byGstin.get(gstin) ?? null;
    if (isValidGstin(gstin) && !counterparty) {
      errors.push(`No counterparty found in this workspace for GSTIN ${gstin}`);
    }

    if (!invoiceNumber) {
      errors.push('Invoice number is required');
    }
    if (!ISO_DATE.test(invoiceDate)) {
      errors.push('invoice_date must be YYYY-MM-DD');
    }
    if (!ISO_DATE.test(dueDate)) {
      errors.push('due_date must be YYYY-MM-DD');
    }
    if (ISO_DATE.test(invoiceDate) && ISO_DATE.test(dueDate) && dueDate < invoiceDate) {
      errors.push('due_date cannot be earlier than invoice_date');
    }

    const totalAmount = Number(totalRaw);
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      errors.push('total_amount must be a positive number');
    }

    const taxAmount = taxRaw ? Number(taxRaw) : 0;
    if (!Number.isFinite(taxAmount) || taxAmount < 0) {
      errors.push('tax_amount must be 0 or greater');
    }

    const subtotalAmount = subtotalRaw
      ? Number(subtotalRaw)
      : Number.isFinite(totalAmount) && Number.isFinite(taxAmount)
        ? Math.max(0, Math.round((totalAmount - taxAmount) * 100) / 100)
        : 0;
    if (!Number.isFinite(subtotalAmount) || subtotalAmount < 0) {
      errors.push('subtotal_amount must be 0 or greater');
    }

    const currency = (currencyRaw || 'INR').toUpperCase();
    if (currency.length !== 3) {
      errors.push('currency must be a 3-letter ISO code (e.g. INR)');
    }

    if (counterparty && invoiceNumber) {
      const dedupeKey = `${counterparty.id}:${invoiceNumber.toLowerCase()}`;
      if (seenInCsv.has(dedupeKey)) {
        errors.push(`Duplicate invoice_number "${invoiceNumber}" within CSV`);
      } else {
        seenInCsv.add(dedupeKey);
        if (await hasExistingInvoice(counterparty.id, invoiceNumber)) {
          errors.push(`Invoice "${invoiceNumber}" already exists for ${counterparty.legalName}`);
        }
      }
    }

    parsed.push({
      rowNumber,
      valid: errors.length === 0,
      errors,
      counterpartyId: counterparty?.id ?? null,
      counterpartyName: counterparty?.legalName ?? null,
      counterpartyGstin: gstin,
      invoiceNumber,
      invoiceDate,
      dueDate,
      subtotalAmount,
      taxAmount,
      totalAmount: Number.isFinite(totalAmount) ? totalAmount : 0,
      currency,
      notes: notesRaw || null,
    });
  }

  return { rows: parsed };
}
