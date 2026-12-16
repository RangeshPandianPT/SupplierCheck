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

describe('Phase 3: Counterparties & GST Verification API', () => {
  it('supports counterparty CRUD, duplicate GSTIN detection, search, and archive RBAC', async () => {
    const { app } = setupApp();
    const owner = request.agent(app);
    const member = request.agent(app);

    await owner.post('/api/v1/auth/register').send({
      name: 'Owner',
      email: 'owner@cp.in',
      password: 'Password123!',
    });
    await member.post('/api/v1/auth/register').send({
      name: 'Member',
      email: 'member@cp.in',
      password: 'Password123!',
    });

    const wsRes = await owner.post('/api/v1/workspaces').send({
      name: 'Ambattur Fasteners',
      businessType: 'manufacturer',
    });
    const wsId = wsRes.body.workspace.id;

    await owner.post(`/api/v1/workspaces/${wsId}/members`).send({
      email: 'member@cp.in',
      role: 'member',
    });

    // Create counterparty
    const createRes = await member.post(`/api/v1/workspaces/${wsId}/counterparties`).send({
      legalName: 'Sri Murugan Steels Pvt Ltd',
      tradeName: 'Murugan Steels',
      gstin: '27AAPFU0939F1ZV',
      partyType: 'supplier',
      contactName: 'Karthik',
      email: 'accounts@murugansteels.in',
    });
    expect(createRes.status).toBe(201);
    const cpId = createRes.body.counterparty.id;

    // Duplicate GSTIN blocked
    const dupRes = await owner.post(`/api/v1/workspaces/${wsId}/counterparties`).send({
      legalName: 'Duplicate Steels',
      gstin: '27AAPFU0939F1ZV',
      partyType: 'buyer',
    });
    expect(dupRes.status).toBe(409);

    // Search works
    const listRes = await owner.get(`/api/v1/workspaces/${wsId}/counterparties?search=Murugan`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.counterparties).toHaveLength(1);

    // Member cannot archive; owner can
    expect((await member.post(`/api/v1/workspaces/${wsId}/counterparties/${cpId}/archive`)).status).toBe(403);
    expect((await owner.post(`/api/v1/workspaces/${wsId}/counterparties/${cpId}/archive`)).status).toBe(204);

    // Archived hidden by default, visible with includeArchived=true
    const activeOnly = await owner.get(`/api/v1/workspaces/${wsId}/counterparties`);
    expect(activeOnly.body.counterparties).toHaveLength(0);
    const withArchived = await owner.get(`/api/v1/workspaces/${wsId}/counterparties?includeArchived=true`);
    expect(withArchived.body.counterparties).toHaveLength(1);
  });

  it('runs GST checks, reuses fresh cache, supports forceRefresh, and enforces tenant isolation', async () => {
    const { app } = setupApp();
    const userA = request.agent(app);
    const userB = request.agent(app);

    await userA.post('/api/v1/auth/register').send({
      name: 'User A',
      email: 'a@gst.in',
      password: 'Password123!',
    });
    await userB.post('/api/v1/auth/register').send({
      name: 'User B',
      email: 'b@gst.in',
      password: 'Password123!',
    });

    const wsA = (
      await userA.post('/api/v1/workspaces').send({ name: 'Workspace A', businessType: 'wholesaler' })
    ).body.workspace.id;
    const wsB = (
      await userB.post('/api/v1/workspaces').send({ name: 'Workspace B', businessType: 'wholesaler' })
    ).body.workspace.id;

    const cpA = (
      await userA.post(`/api/v1/workspaces/${wsA}/counterparties`).send({
        legalName: 'Valid Buyer Co',
        gstin: '27AAPFU0939F1ZV',
        partyType: 'buyer',
      })
    ).body.counterparty.id;

    // Run check
    const firstCheck = await userA.post(`/api/v1/workspaces/${wsA}/counterparties/${cpA}/checks`).send({});
    expect(firstCheck.status).toBe(201);
    expect(firstCheck.body.reusedCache).toBe(false);
    expect(firstCheck.body.check.verificationStatus).toBe('verified');
    expect(firstCheck.body.check.indicators[0].code).toBe('NO_CONFIGURED_INDICATORS');

    // Second check reuses cache
    const cachedCheck = await userA.post(`/api/v1/workspaces/${wsA}/counterparties/${cpA}/checks`).send({});
    expect(cachedCheck.status).toBe(201);
    expect(cachedCheck.body.reusedCache).toBe(true);
    expect(cachedCheck.body.check.id).toBe(firstCheck.body.check.id);

    // Force refresh creates new check
    const forcedCheck = await userA
      .post(`/api/v1/workspaces/${wsA}/counterparties/${cpA}/checks`)
      .send({ forceRefresh: true });
    expect(forcedCheck.status).toBe(201);
    expect(forcedCheck.body.reusedCache).toBe(false);
    expect(forcedCheck.body.check.id).not.toBe(firstCheck.body.check.id);

    // Cross-tenant isolation: User B cannot view or check User A's counterparty (even using wsB!)
    expect((await userB.get(`/api/v1/workspaces/${wsA}/counterparties/${cpA}`)).status).toBe(403);
    expect((await userB.get(`/api/v1/workspaces/${wsB}/counterparties/${cpA}`)).status).toBe(404);
    expect((await userB.post(`/api/v1/workspaces/${wsA}/counterparties/${cpA}/checks`).send({})).status).toBe(403);
  });
});
