import type { ReminderTemplateKey } from '@supplier-check/shared';

export interface ReminderTemplateContext {
  templateKey: ReminderTemplateKey;
  senderBusinessName: string;
  counterpartyName: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  currency: string;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
}

function fmtAmt(amount: number, currency: string): string {
  return `${currency} ${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function renderReminderTemplate(ctx: ReminderTemplateContext): {
  subject: string;
  messageBody: string;
} {
  const balanceStr = fmtAmt(ctx.balanceAmount, ctx.currency);
  const totalStr = fmtAmt(ctx.totalAmount, ctx.currency);
  const partialNote =
    ctx.paidAmount > 0
      ? ` (Total: ${totalStr}; Paid: ${fmtAmt(ctx.paidAmount, ctx.currency)}; Remaining balance: ${balanceStr})`
      : '';

  switch (ctx.templateKey) {
    case 'upcoming_due':
      return {
        subject: `Upcoming payment reminder: Invoice ${ctx.invoiceNumber} due ${ctx.dueDate}`,
        messageBody: [
          `Dear ${ctx.counterpartyName} Accounts Team,`,
          '',
          `This is a polite reminder regarding Invoice ${ctx.invoiceNumber} dated ${ctx.invoiceDate}, which is due on ${ctx.dueDate}.`,
          `Outstanding balance: ${balanceStr}${partialNote}.`,
          '',
          `Please let us know if you need a copy of the invoice or any supporting details.`,
          '',
          `Regards,`,
          ctx.senderBusinessName,
        ].join('\n'),
      };

    case 'due_today':
      return {
        subject: `Payment due today: Invoice ${ctx.invoiceNumber} (${balanceStr})`,
        messageBody: [
          `Dear ${ctx.counterpartyName} Accounts Team,`,
          '',
          `Invoice ${ctx.invoiceNumber} (dated ${ctx.invoiceDate}) is due today (${ctx.dueDate}).`,
          `Remaining balance due: ${balanceStr}${partialNote}.`,
          '',
          `If payment has already been initiated, please share the UTR/payment reference so we can update our records.`,
          '',
          `Regards,`,
          ctx.senderBusinessName,
        ].join('\n'),
      };

    case 'overdue_followup':
      return {
        subject: `Overdue invoice follow-up: Invoice ${ctx.invoiceNumber} (Due ${ctx.dueDate})`,
        messageBody: [
          `Dear ${ctx.counterpartyName} Accounts Team,`,
          '',
          `According to our records, Invoice ${ctx.invoiceNumber} (dated ${ctx.invoiceDate}) had a due date of ${ctx.dueDate} and currently has an unpaid balance of ${balanceStr}${partialNote}.`,
          '',
          `Could you please confirm the expected payment date or share the remittance reference if already paid?`,
          '',
          `Regards,`,
          ctx.senderBusinessName,
        ].join('\n'),
      };

    case 'second_reminder':
      return {
        subject: `Second follow-up: Invoice ${ctx.invoiceNumber} — ${balanceStr} outstanding`,
        messageBody: [
          `Dear ${ctx.counterpartyName} Accounts Team,`,
          '',
          `We are following up again on Invoice ${ctx.invoiceNumber} (dated ${ctx.invoiceDate}, due ${ctx.dueDate}), which shows an outstanding balance of ${balanceStr}${partialNote}.`,
          '',
          `Please reply with an update or let us know if there is any discrepancy on this invoice so we can resolve it promptly.`,
          '',
          `Regards,`,
          ctx.senderBusinessName,
        ].join('\n'),
      };

    case 'payment_received':
      return {
        subject: `Payment acknowledgement: Invoice ${ctx.invoiceNumber}`,
        messageBody: [
          `Dear ${ctx.counterpartyName} Accounts Team,`,
          '',
          `Thank you for your payment towards Invoice ${ctx.invoiceNumber} (dated ${ctx.invoiceDate}).`,
          `Total invoice amount: ${totalStr}. Total recorded payments: ${fmtAmt(ctx.paidAmount, ctx.currency)}. Remaining balance: ${balanceStr}.`,
          '',
          `Regards,`,
          ctx.senderBusinessName,
        ].join('\n'),
      };
  }
}
