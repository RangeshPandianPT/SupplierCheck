import type { AuditLogRecord, DataStore } from '../../database/store.js';

export interface DashboardSummary {
  totalOutstanding: number;
  overdueAmount: number;
  overdueCount: number;
  dueNext7DaysAmount: number;
  dueNext7DaysCount: number;
  ageingBuckets: {
    current: number;
    days1To30: number;
    days31To60: number;
    days61To90: number;
    days90Plus: number;
  };
  topCounterparties: Array<{
    counterpartyId: string;
    counterpartyName: string;
    counterpartyGstin: string;
    outstandingAmount: number;
    overdueAmount: number;
    invoiceCount: number;
  }>;
  recentActivity: AuditLogRecord[];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function diffDays(laterIso: string, earlierIso: string): number {
  const a = Date.parse(`${laterIso}T00:00:00Z`);
  const b = Date.parse(`${earlierIso}T00:00:00Z`);
  return Math.floor((a - b) / (24 * 60 * 60 * 1000));
}

export class DashboardService {
  constructor(private readonly store: DataStore) {}

  async getSummary(workspaceId: string, todayIso?: string): Promise<DashboardSummary> {
    const today = todayIso ?? new Date().toISOString().slice(0, 10);
    const in7DaysDate = new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 24 * 60 * 60 * 1000);
    const in7DaysIso = in7DaysDate.toISOString().slice(0, 10);

    const invoices = await this.store.listInvoices(workspaceId);
    const recentActivity = await this.store.listWorkspaceAuditLogs(workspaceId, 10);

    let totalOutstanding = 0;
    let overdueAmount = 0;
    let overdueCount = 0;
    let dueNext7DaysAmount = 0;
    let dueNext7DaysCount = 0;

    const ageingBuckets = {
      current: 0,
      days1To30: 0,
      days31To60: 0,
      days61To90: 0,
      days90Plus: 0,
    };

    const byCounterparty = new Map<
      string,
      {
        counterpartyId: string;
        counterpartyName: string;
        counterpartyGstin: string;
        outstandingAmount: number;
        overdueAmount: number;
        invoiceCount: number;
      }
    >();

    for (const inv of invoices) {
      // Exclude cancelled, draft, and fully paid invoices from outstanding receivables
      if (inv.status === 'cancelled' || inv.status === 'draft' || inv.balanceAmount <= 0) {
        continue;
      }

      const bal = inv.balanceAmount;
      totalOutstanding += bal;

      const cpEntry = byCounterparty.get(inv.counterpartyId) ?? {
        counterpartyId: inv.counterpartyId,
        counterpartyName: inv.counterpartyName,
        counterpartyGstin: inv.counterpartyGstin,
        outstandingAmount: 0,
        overdueAmount: 0,
        invoiceCount: 0,
      };
      cpEntry.outstandingAmount += bal;
      cpEntry.invoiceCount += 1;

      if (inv.dueDate < today) {
        overdueAmount += bal;
        overdueCount += 1;
        cpEntry.overdueAmount += bal;

        const daysOverdue = diffDays(today, inv.dueDate);
        if (daysOverdue <= 30) ageingBuckets.days1To30 += bal;
        else if (daysOverdue <= 60) ageingBuckets.days31To60 += bal;
        else if (daysOverdue <= 90) ageingBuckets.days61To90 += bal;
        else ageingBuckets.days90Plus += bal;
      } else {
        ageingBuckets.current += bal;
        if (inv.dueDate <= in7DaysIso) {
          dueNext7DaysAmount += bal;
          dueNext7DaysCount += 1;
        }
      }

      byCounterparty.set(inv.counterpartyId, cpEntry);
    }

    const topCounterparties = Array.from(byCounterparty.values())
      .map((c) => ({
        ...c,
        outstandingAmount: round2(c.outstandingAmount),
        overdueAmount: round2(c.overdueAmount),
      }))
      .sort((a, b) => b.outstandingAmount - a.outstandingAmount)
      .slice(0, 5);

    return {
      totalOutstanding: round2(totalOutstanding),
      overdueAmount: round2(overdueAmount),
      overdueCount,
      dueNext7DaysAmount: round2(dueNext7DaysAmount),
      dueNext7DaysCount,
      ageingBuckets: {
        current: round2(ageingBuckets.current),
        days1To30: round2(ageingBuckets.days1To30),
        days31To60: round2(ageingBuckets.days31To60),
        days61To90: round2(ageingBuckets.days61To90),
        days90Plus: round2(ageingBuckets.days90Plus),
      },
      topCounterparties,
      recentActivity,
    };
  }
}
