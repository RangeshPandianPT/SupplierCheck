import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { MemoryStore } from '../src/database/memoryStore.js';

function setupApp() {
  const store = new MemoryStore();
  const config = loadConfig({
    NODE_ENV: 'test',
    BCRYPT_ROUNDS: '4',
    SESSION_SECRET: 'test-secret-at-least-32-characters-long',
  });
  const app = createApp({ config, store, enableRateLimit: false });
  return { app, store };
}

function isoDaysFromToday(offsetDays: number): string {
  const d = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

describe('Phase 4: Invoices, CSV Import, Partial Payments, and Receivables Dashboard', () => {
  it('handles manual invoice creation, partial payments, cancellation RBAC, and dashboard reconciliation', async () => {
    const { app } = setupApp();
    const owner = request.agent(app);
    const member = request.agent(app);

    await owner.post('/api/v1/auth/register').send({
      name: 'Owner',
      email: 'owner@inv.in',
      password: 'Password123!',
    });
    await member.post('/api/v1/auth/register').send({
      name: 'Member',
      email: 'member@inv.in',
      password: 'Password123!',
    });

    const wsId = (
      await owner.post('/api/v1/workspaces').send({
        name: 'Guindy Metals',
        businessType: 'manufacturer',
      })
    ).body.workspace.id;

    await owner.post(`/api/v1/workspaces/${wsId}/members`).send({
      email: 'member@inv.in',
      role: 'member',
    });

    const cpId = (
      await owner.post(`/api/v1/workspaces/${wsId}/counterparties`).send({
        legalName: 'Apex Distributors',
        gstin: '27AAPFU0939F1ZV',
        partyType: 'buyer',
      })
    ).body.counterparty.id;

    // 1. Overdue invoice (due 15 days ago) of 10,000
    const overdueRes = await member.post(`/api/v1/workspaces/${wsId}/invoices`).send({
      counterpartyId: cpId,
      invoiceNumber: 'INV-001',
      invoiceDate: isoDaysFromToday(-45),
      dueDate: isoDaysFromToday(-15),
      subtotalAmount: 10000,
      taxAmount: 0,
      totalAmount: 10000,
    });
    expect(overdueRes.status).toBe(201);
    expect(overdueRes.body.invoice.status).toBe('overdue');
    const inv1Id = overdueRes.body.invoice.id;

    // Duplicate invoice number rejected
    const dupRes = await member.post(`/api/v1/workspaces/${wsId}/invoices`).send({
      counterpartyId: cpId,
      invoiceNumber: 'INV-001',
      invoiceDate: isoDaysFromToday(-10),
      dueDate: isoDaysFromToday(10),
      subtotalAmount: 5000,
      taxAmount: 0,
      totalAmount: 5000,
    });
    expect(dupRes.status).toBe(409);

    // 2. Partial payment of 4,000 on INV-001 -> balance 6,000
    const pay1 = await member.post(`/api/v1/workspaces/${wsId}/invoices/${inv1Id}/payments`).send({
      amount: 4000,
      paymentDate: isoDaysFromToday(-2),
      reference: 'NEFT-1234',
    });
    expect(pay1.status).toBe(201);
    expect(pay1.body.invoice.paidAmount).toBe(4000);
    expect(pay1.body.invoice.balanceAmount).toBe(6000);

    // Overpayment beyond 6,000 rejected
    const overpay = await member.post(`/api/v1/workspaces/${wsId}/invoices/${inv1Id}/payments`).send({
      amount: 7000,
      paymentDate: isoDaysFromToday(0),
    });
    expect(overpay.status).toBe(400);

    // 3. Invoice due in 3 days of 5,000
    await member.post(`/api/v1/workspaces/${wsId}/invoices`).send({
      counterpartyId: cpId,
      invoiceNumber: 'INV-002',
      invoiceDate: isoDaysFromToday(-20),
      dueDate: isoDaysFromToday(3),
      subtotalAmount: 5000,
      taxAmount: 0,
      totalAmount: 5000,
    });

    // 4. Cancelled invoice of 8,000 (should NOT count in dashboard)
    const inv3 = (
      await owner.post(`/api/v1/workspaces/${wsId}/invoices`).send({
        counterpartyId: cpId,
        invoiceNumber: 'INV-003',
        invoiceDate: isoDaysFromToday(-10),
        dueDate: isoDaysFromToday(-1),
        subtotalAmount: 8000,
        taxAmount: 0,
        totalAmount: 8000,
      })
    ).body.invoice;

    // Member cannot cancel; owner can
    expect((await member.post(`/api/v1/workspaces/${wsId}/invoices/${inv3.id}/cancel`)).status).toBe(403);
    expect((await owner.post(`/api/v1/workspaces/${wsId}/invoices/${inv3.id}/cancel`)).status).toBe(200);

    // Dashboard totals reconcile: 6,000 (overdue) + 5,000 (due in 3 days) = 11,000
    const dash = await owner.get(`/api/v1/workspaces/${wsId}/dashboard/summary`);
    expect(dash.status).toBe(200);
    expect(dash.body.totalOutstanding).toBe(11000);
    expect(dash.body.overdueAmount).toBe(6000);
    expect(dash.body.overdueCount).toBe(1);
    expect(dash.body.dueNext7DaysAmount).toBe(5000);
    expect(dash.body.dueNext7DaysCount).toBe(1);
    expect(dash.body.ageingBuckets.days1To30).toBe(6000);
    expect(dash.body.ageingBuckets.current).toBe(5000);
    expect(dash.body.topCounterparties[0].outstandingAmount).toBe(11000);
  });

  it('validates CSV preview rows, blocks bad commits, commits clean CSVs, and enforces tenant isolation', async () => {
    const { app } = setupApp();
    const userA = request.agent(app);
    const userB = request.agent(app);

    await userA.post('/api/v1/auth/register').send({
      name: 'User A',
      email: 'a@csv.in',
      password: 'Password123!',
    });
    await userB.post('/api/v1/auth/register').send({
      name: 'User B',
      email: 'b@csv.in',
      password: 'Password123!',
    });

    const wsA = (
      await userA.post('/api/v1/workspaces').send({ name: 'WS A', businessType: 'wholesaler' })
    ).body.workspace.id;

    await userA.post(`/api/v1/workspaces/${wsA}/counterparties`).send({
      legalName: 'Valid Buyer',
      gstin: '27AAPFU0939F1ZV',
      partyType: 'buyer',
    });

    const badCsv = [
      'counterparty_gstin,invoice_number,invoice_date,due_date,total_amount',
      '27AAPFU0939F1ZV,CSV-001,2026-12-01,2026-12-20,15000',
      'INVALIDGSTIN,CSV-002,2026-12-01,2026-12-20,5000',
    ].join('\n');

    const previewBad = await userA
      .post(`/api/v1/workspaces/${wsA}/invoices/import/preview`)
      .send({ csvText: badCsv });
    expect(previewBad.status).toBe(200);
    expect(previewBad.body.validCount).toBe(1);
    expect(previewBad.body.errorCount).toBe(1);

    // Commit with errors rejected
    const commitBad = await userA
      .post(`/api/v1/workspaces/${wsA}/invoices/import/commit`)
      .send({ csvText: badCsv });
    expect(commitBad.status).toBe(400);

    const goodCsv = [
      'counterparty_gstin,invoice_number,invoice_date,due_date,total_amount,notes',
      '27AAPFU0939F1ZV,CSV-001,2026-12-01,2026-12-20,15000,Batch 1',
      '27AAPFU0939F1ZV,CSV-002,2026-12-02,2026-12-25,8500,Batch 2',
    ].join('\n');

    const commitGood = await userA
      .post(`/api/v1/workspaces/${wsA}/invoices/import/commit`)
      .send({ csvText: goodCsv });
    expect(commitGood.status).toBe(201);
    expect(commitGood.body.importedCount).toBe(2);

    // Export CSV works
    const exportRes = await userA.get(`/api/v1/workspaces/${wsA}/invoices/export`);
    expect(exportRes.status).toBe(200);
    expect(exportRes.text).toContain('CSV-001');
    expect(exportRes.text).toContain('CSV-002');

    // Cross-tenant isolation: User B blocked
    expect((await userB.get(`/api/v1/workspaces/${wsA}/invoices`)).status).toBe(403);
    expect((await userB.get(`/api/v1/workspaces/${wsA}/dashboard/summary`)).status).toBe(403);
  });
});
