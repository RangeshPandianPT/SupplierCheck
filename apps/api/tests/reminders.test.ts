import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { MemoryStore } from '../src/database/memoryStore.js';
import { DevMockEmailProvider } from '../src/providers/email/devMockEmailProvider.js';

function setupApp() {
  const store = new MemoryStore();
  const emailProvider = new DevMockEmailProvider();
  const config = loadConfig({
    NODE_ENV: 'test',
    BCRYPT_ROUNDS: '4',
    SESSION_SECRET: 'test-secret-at-least-32-characters-long',
  });
  const app = createApp({ config, store, emailProvider, enableRateLimit: false });
  return { app, store, emailProvider };
}

describe('Phase 5: Reminder and Follow-up Engine', () => {
  it('drafts, edits, approves, sends with idempotency, and uses remaining balance on partial payments', async () => {
    const { app, emailProvider } = setupApp();
    const owner = request.agent(app);

    await owner.post('/api/v1/auth/register').send({
      name: 'Owner',
      email: 'owner@rem.in',
      password: 'Password123!',
    });

    const wsId = (
      await owner.post('/api/v1/workspaces').send({
        name: 'Ambattur Gears',
        businessType: 'manufacturer',
      })
    ).body.workspace.id;

    const cpId = (
      await owner.post(`/api/v1/workspaces/${wsId}/counterparties`).send({
        legalName: 'Southern Motors',
        gstin: '27AAPFU0939F1ZV',
        partyType: 'buyer',
        email: 'payables@southernmotors.in',
      })
    ).body.counterparty.id;

    const invId = (
      await owner.post(`/api/v1/workspaces/${wsId}/invoices`).send({
        counterpartyId: cpId,
        invoiceNumber: 'INV-900',
        invoiceDate: '2026-11-01',
        dueDate: '2026-11-30',
        subtotalAmount: 10000,
        taxAmount: 0,
        totalAmount: 10000,
      })
    ).body.invoice.id;

    // Record partial payment of 4,000 -> remaining 6,000
    await owner.post(`/api/v1/workspaces/${wsId}/invoices/${invId}/payments`).send({
      amount: 4000,
      paymentDate: '2026-12-05',
      reference: 'UTR-111',
    });

    // Draft overdue reminder
    const draftRes = await owner
      .post(`/api/v1/workspaces/${wsId}/invoices/${invId}/reminders/draft`)
      .send({ templateKey: 'overdue_followup' });

    expect(draftRes.status).toBe(201);
    const reminder = draftRes.body.reminder;
    expect(reminder.deliveryStatus).toBe('draft');
    expect(reminder.recipient).toBe('payables@southernmotors.in');
    expect(reminder.messageBody).toContain('6,000.00');

    // Approve & send
    const sendRes = await owner
      .post(`/api/v1/workspaces/${wsId}/reminders/${reminder.id}/approve-send`)
      .send({
        recipient: reminder.recipient,
        subject: reminder.subject,
        messageBody: reminder.messageBody,
        idempotencyKey: 'idem-key-inv-900-1',
      });
    expect(sendRes.status).toBe(200);
    expect(sendRes.body.deduplicated).toBe(false);
    expect(sendRes.body.reminder.deliveryStatus).toBe('sent');
    expect(emailProvider.sentEmails).toHaveLength(1);

    // Duplicate send with same idempotencyKey is deduplicated
    const dupSend = await owner
      .post(`/api/v1/workspaces/${wsId}/reminders/${reminder.id}/approve-send`)
      .send({
        recipient: reminder.recipient,
        subject: reminder.subject,
        messageBody: reminder.messageBody,
        idempotencyKey: 'idem-key-inv-900-1',
      });
    expect(dupSend.status).toBe(200);
    expect(dupSend.body.deduplicated).toBe(true);
    expect(emailProvider.sentEmails).toHaveLength(1);

    // Pay remaining 6,000 -> invoice becomes paid -> cannot draft payment-due reminder
    await owner.post(`/api/v1/workspaces/${wsId}/invoices/${invId}/payments`).send({
      amount: 6000,
      paymentDate: '2026-12-10',
      reference: 'UTR-222',
    });

    const paidDraft = await owner
      .post(`/api/v1/workspaces/${wsId}/invoices/${invId}/reminders/draft`)
      .send({ templateKey: 'overdue_followup' });
    expect(paidDraft.status).toBe(400);
  });

  it('handles delivery failures, notification preference pause, and tenant isolation', async () => {
    const { app } = setupApp();
    const owner = request.agent(app);
    const otherUser = request.agent(app);

    await owner.post('/api/v1/auth/register').send({
      name: 'Owner',
      email: 'owner@fail.in',
      password: 'Password123!',
    });
    await otherUser.post('/api/v1/auth/register').send({
      name: 'Other',
      email: 'other@fail.in',
      password: 'Password123!',
    });

    const wsId = (
      await owner.post('/api/v1/workspaces').send({ name: 'WS', businessType: 'wholesaler' })
    ).body.workspace.id;

    const cpId = (
      await owner.post(`/api/v1/workspaces/${wsId}/counterparties`).send({
        legalName: 'Buyer Co',
        gstin: '27AAPFU0939F1ZV',
        partyType: 'buyer',
        email: 'fail-transient@example.com',
      })
    ).body.counterparty.id;

    const invId = (
      await owner.post(`/api/v1/workspaces/${wsId}/invoices`).send({
        counterpartyId: cpId,
        invoiceNumber: 'INV-FAIL',
        invoiceDate: '2026-12-01',
        dueDate: '2026-12-15',
        subtotalAmount: 5000,
        taxAmount: 0,
        totalAmount: 5000,
      })
    ).body.invoice.id;

    const draft = (
      await owner
        .post(`/api/v1/workspaces/${wsId}/invoices/${invId}/reminders/draft`)
        .send({ templateKey: 'due_today' })
    ).body.reminder;

    // Transient failure retries twice and records failed status
    const failRes = await owner
      .post(`/api/v1/workspaces/${wsId}/reminders/${draft.id}/approve-send`)
      .send({
        recipient: draft.recipient,
        subject: draft.subject,
        messageBody: draft.messageBody,
        idempotencyKey: 'idem-fail-1',
      });
    expect(failRes.status).toBe(200);
    expect(failRes.body.reminder.deliveryStatus).toBe('failed');
    expect(failRes.body.reminder.errorCode).toBe('SMTP_TEMPORARY_UNAVAILABLE');
    expect(failRes.body.reminder.retryCount).toBe(2);

    // Pause reminders in preferences
    const pauseRes = await owner.put(`/api/v1/workspaces/${wsId}/notification-preferences`).send({
      emailEnabled: false,
      defaultReminderPolicy: 'paused',
      timezone: 'Asia/Kolkata',
    });
    expect(pauseRes.status).toBe(200);

    const draft2 = (
      await owner
        .post(`/api/v1/workspaces/${wsId}/invoices/${invId}/reminders/draft`)
        .send({ templateKey: 'due_today' })
    ).body.reminder;

    const blockedRes = await owner
      .post(`/api/v1/workspaces/${wsId}/reminders/${draft2.id}/approve-send`)
      .send({
        recipient: draft2.recipient,
        subject: draft2.subject,
        messageBody: draft2.messageBody,
        idempotencyKey: 'idem-paused-1',
      });
    expect(blockedRes.status).toBe(400);

    // Cross-tenant isolation
    expect((await otherUser.get(`/api/v1/workspaces/${wsId}/reminders`)).status).toBe(403);
    expect((await otherUser.get(`/api/v1/workspaces/${wsId}/notification-preferences`)).status).toBe(403);
  });
});
