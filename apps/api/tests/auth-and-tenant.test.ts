import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { MemoryStore } from '../src/database/memoryStore.js';

function setupTestApp(options?: { enableRateLimit?: boolean }) {
  const store = new MemoryStore();
  const resetTokens = new Map<string, string>();
  const config = loadConfig({
    NODE_ENV: 'test',
    BCRYPT_ROUNDS: '4',
    SESSION_SECRET: 'test-secret-at-least-32-characters-long',
  });
  const app = createApp({
    config,
    store,
    enableRateLimit: options?.enableRateLimit ?? false,
    onResetTokenCreated: (email, rawToken) => {
      resetTokens.set(email, rawToken);
    },
  });
  return { app, store, resetTokens };
}

describe('Phase 2: Auth, RBAC, and Tenant Isolation', () => {
  it('registers, logs in, reads /me, logs out, and rejects revoked session', async () => {
    const { app } = setupTestApp();
    const agent = request.agent(app);

    const regRes = await agent.post('/api/v1/auth/register').send({
      name: 'Ramesh Kumar',
      email: 'ramesh@ambattur-steel.in',
      password: 'StrongPassword123!',
    });

    expect(regRes.status).toBe(201);
    expect(regRes.body.user.email).toBe('ramesh@ambattur-steel.in');
    expect(regRes.body.user.passwordHash).toBeUndefined();
    expect(regRes.body.user.password_hash).toBeUndefined();

    const meRes = await agent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.name).toBe('Ramesh Kumar');

    const logoutRes = await agent.post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(204);

    const meAfterLogout = await agent.get('/api/v1/auth/me');
    expect(meAfterLogout.status).toBe(401);
  });

  it('supports password reset and revokes old sessions', async () => {
    const { app, resetTokens } = setupTestApp();
    const agent = request.agent(app);

    await agent.post('/api/v1/auth/register').send({
      name: 'Priya S',
      email: 'priya@guindy-tools.in',
      password: 'OldPassword123!',
    });

    const resetReq = await request(app)
      .post('/api/v1/auth/password-reset/request')
      .send({ email: 'priya@guindy-tools.in' });
    expect(resetReq.status).toBe(200);

    const token = resetTokens.get('priya@guindy-tools.in');
    expect(token).toBeTruthy();

    const confirmRes = await request(app)
      .post('/api/v1/auth/password-reset/confirm')
      .send({ token, newPassword: 'NewPassword456!' });
    expect(confirmRes.status).toBe(200);

    // Old session should be revoked
    const meRes = await agent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(401);

    // New password works
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'priya@guindy-tools.in', password: 'NewPassword456!' });
    expect(loginRes.status).toBe(200);
  });

  it('rejects malformed payloads with 400 validation errors', async () => {
    const { app } = setupTestApp();
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: '123',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('enforces strict tenant isolation between User A and User B workspaces', async () => {
    const { app } = setupTestApp();
    const agentA = request.agent(app);
    const agentB = request.agent(app);

    await agentA.post('/api/v1/auth/register').send({
      name: 'Owner A',
      email: 'ownera@msme.in',
      password: 'Password123!',
    });
    await agentB.post('/api/v1/auth/register').send({
      name: 'Owner B',
      email: 'ownerb@msme.in',
      password: 'Password123!',
    });

    const wsARes = await agentA.post('/api/v1/workspaces').send({
      name: 'Alpha Forgings',
      businessType: 'manufacturer',
    });
    expect(wsARes.status).toBe(201);
    const wsAId = wsARes.body.workspace.id;

    // User B cannot read User A's workspace, members, or audit logs
    expect((await agentB.get(`/api/v1/workspaces/${wsAId}`)).status).toBe(403);
    expect((await agentB.get(`/api/v1/workspaces/${wsAId}/members`)).status).toBe(403);
    expect((await agentB.get(`/api/v1/workspaces/${wsAId}/audit-logs`)).status).toBe(403);

    // User B cannot update User A's business profile
    const updateRes = await agentB.put(`/api/v1/workspaces/${wsAId}/profile`).send({
      legalName: 'Hijacked Name',
    });
    expect(updateRes.status).toBe(403);

    // User B's workspace list does not include User A's workspace
    const listB = await agentB.get('/api/v1/workspaces');
    expect(listB.status).toBe(200);
    expect(listB.body.workspaces).toHaveLength(0);
  });

  it('enforces RBAC: member cannot update profile or add members; admin cannot change roles', async () => {
    const { app } = setupTestApp();
    const ownerAgent = request.agent(app);
    const adminAgent = request.agent(app);
    const memberAgent = request.agent(app);

    await ownerAgent.post('/api/v1/auth/register').send({
      name: 'Owner',
      email: 'owner@firm.in',
      password: 'Password123!',
    });
    const adminReg = await adminAgent.post('/api/v1/auth/register').send({
      name: 'Admin',
      email: 'admin@firm.in',
      password: 'Password123!',
    });
    const memberReg = await memberAgent.post('/api/v1/auth/register').send({
      name: 'Member',
      email: 'member@firm.in',
      password: 'Password123!',
    });

    const wsRes = await ownerAgent.post('/api/v1/workspaces').send({
      name: 'Guindy Distributors',
      businessType: 'wholesaler',
    });
    const wsId = wsRes.body.workspace.id;

    // Owner adds admin and member
    expect(
      (await ownerAgent.post(`/api/v1/workspaces/${wsId}/members`).send({ email: 'admin@firm.in', role: 'admin' }))
        .status,
    ).toBe(201);
    expect(
      (await ownerAgent.post(`/api/v1/workspaces/${wsId}/members`).send({ email: 'member@firm.in', role: 'member' }))
        .status,
    ).toBe(201);

    // Member can read workspace and members, but cannot update profile, add members, or read audit logs
    expect((await memberAgent.get(`/api/v1/workspaces/${wsId}`)).status).toBe(200);
    expect(
      (await memberAgent.put(`/api/v1/workspaces/${wsId}/profile`).send({ legalName: 'Nope' })).status,
    ).toBe(403);
    expect(
      (await memberAgent.post(`/api/v1/workspaces/${wsId}/members`).send({ email: 'other@firm.in', role: 'member' }))
        .status,
    ).toBe(403);
    expect((await memberAgent.get(`/api/v1/workspaces/${wsId}/audit-logs`)).status).toBe(403);

    // Admin can update profile and read audit logs, but cannot perform owner-only role updates or removals
    expect(
      (
        await adminAgent.put(`/api/v1/workspaces/${wsId}/profile`).send({
          legalName: 'Guindy Distributors Pvt Ltd',
          gstin: '27AAPFU0939F1ZV',
          pincode: '600032',
        })
      ).status,
    ).toBe(200);
    expect((await adminAgent.get(`/api/v1/workspaces/${wsId}/audit-logs`)).status).toBe(200);

    expect(
      (
        await adminAgent
          .patch(`/api/v1/workspaces/${wsId}/members/${memberReg.body.user.id}`)
          .send({ role: 'admin' })
      ).status,
    ).toBe(403);
    expect(
      (await adminAgent.delete(`/api/v1/workspaces/${wsId}/members/${adminReg.body.user.id}`)).status,
    ).toBe(403);

    // Owner can change member role
    expect(
      (
        await ownerAgent
          .patch(`/api/v1/workspaces/${wsId}/members/${memberReg.body.user.id}`)
          .send({ role: 'admin' })
      ).status,
    ).toBe(204);
  });

  it('applies rate limiting on auth endpoints when enabled', async () => {
    const { app } = setupTestApp({ enableRateLimit: true });
    let lastStatus = 200;
    for (let i = 0; i < 22; i++) {
      const res = await request(app).post('/api/v1/auth/login').send({
        email: 'nobody@msme.in',
        password: 'wrong',
      });
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(429);
  });
});
