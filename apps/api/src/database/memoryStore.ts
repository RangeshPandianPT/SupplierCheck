import type { BusinessType, MemberStatus, WorkspaceRole } from '@supplier-check/shared';
import type {
  AuditLogRecord,
  BusinessProfileRecord,
  DataStore,
  PasswordResetTokenRecord,
  SessionRecord,
  UserRecord,
  WorkspaceMemberDetail,
  WorkspaceMemberRecord,
  WorkspaceRecord,
  WorkspaceWithRole,
} from './store.js';

export class MemoryStore implements DataStore {
  private users = new Map<string, UserRecord>();
  private sessions = new Map<string, SessionRecord>();
  private resetTokens = new Map<string, PasswordResetTokenRecord>();
  private workspaces = new Map<string, WorkspaceRecord>();
  private members = new Map<string, WorkspaceMemberRecord>();
  private profiles = new Map<string, BusinessProfileRecord>();
  private auditLogs: AuditLogRecord[] = [];

  async ping(): Promise<boolean> {
    return true;
  }

  async createUser(input: { id: string; name: string; email: string; passwordHash: string }): Promise<UserRecord> {
    const now = new Date();
    const user: UserRecord = {
      id: input.id,
      name: input.name,
      email: input.email,
      passwordHash: input.passwordHash,
      emailVerifiedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(user.id, user);
    return user;
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    for (const user of this.users.values()) {
      if (user.email === email) return user;
    }
    return null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    return this.users.get(id) ?? null;
  }

  async updateUserPassword(userId: string, passwordHash: string): Promise<void> {
    const user = this.users.get(userId);
    if (user) {
      user.passwordHash = passwordHash;
      user.updatedAt = new Date();
    }
  }

  async createSession(input: { id: string; userId: string; tokenHash: string; expiresAt: Date }): Promise<SessionRecord> {
    const session: SessionRecord = {
      id: input.id,
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      revokedAt: null,
      createdAt: new Date(),
    };
    this.sessions.set(session.id, session);
    return session;
  }

  async findSessionByTokenHash(tokenHash: string): Promise<SessionRecord | null> {
    for (const s of this.sessions.values()) {
      if (s.tokenHash === tokenHash) return s;
    }
    return null;
  }

  async revokeSession(sessionId: string): Promise<void> {
    const s = this.sessions.get(sessionId);
    if (s) s.revokedAt = new Date();
  }

  async revokeAllUserSessions(userId: string): Promise<void> {
    for (const s of this.sessions.values()) {
      if (s.userId === userId && !s.revokedAt) s.revokedAt = new Date();
    }
  }

  async createPasswordResetToken(input: { id: string; userId: string; tokenHash: string; expiresAt: Date }): Promise<void> {
    this.resetTokens.set(input.id, {
      id: input.id,
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      usedAt: null,
      createdAt: new Date(),
    });
  }

  async findPasswordResetToken(tokenHash: string): Promise<PasswordResetTokenRecord | null> {
    for (const t of this.resetTokens.values()) {
      if (t.tokenHash === tokenHash) return t;
    }
    return null;
  }

  async markPasswordResetTokenUsed(id: string): Promise<void> {
    const t = this.resetTokens.get(id);
    if (t) t.usedAt = new Date();
  }

  async createWorkspaceWithOwner(input: {
    workspaceId: string;
    memberId: string;
    ownerUserId: string;
    name: string;
    businessType: BusinessType;
    timezone: string;
  }): Promise<WorkspaceRecord> {
    const now = new Date();
    const workspace: WorkspaceRecord = {
      id: input.workspaceId,
      name: input.name,
      businessType: input.businessType,
      timezone: input.timezone,
      createdAt: now,
      updatedAt: now,
    };
    this.workspaces.set(workspace.id, workspace);
    this.members.set(input.memberId, {
      id: input.memberId,
      workspaceId: input.workspaceId,
      userId: input.ownerUserId,
      role: 'owner',
      status: 'active',
      createdAt: now,
    });
    return workspace;
  }

  async listWorkspacesForUser(userId: string): Promise<WorkspaceWithRole[]> {
    const results: WorkspaceWithRole[] = [];
    for (const m of this.members.values()) {
      if (m.userId === userId && m.status === 'active') {
        const ws = this.workspaces.get(m.workspaceId);
        if (ws) results.push({ ...ws, role: m.role, status: m.status });
      }
    }
    return results.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async findWorkspaceById(workspaceId: string): Promise<WorkspaceRecord | null> {
    return this.workspaces.get(workspaceId) ?? null;
  }

  async findWorkspaceMember(workspaceId: string, userId: string): Promise<WorkspaceMemberRecord | null> {
    for (const m of this.members.values()) {
      if (m.workspaceId === workspaceId && m.userId === userId) return m;
    }
    return null;
  }

  async listWorkspaceMembers(workspaceId: string): Promise<WorkspaceMemberDetail[]> {
    const results: WorkspaceMemberDetail[] = [];
    for (const m of this.members.values()) {
      if (m.workspaceId === workspaceId) {
        const user = this.users.get(m.userId);
        if (user) {
          results.push({ ...m, userName: user.name, userEmail: user.email });
        }
      }
    }
    return results;
  }

  async addWorkspaceMember(input: {
    id: string;
    workspaceId: string;
    userId: string;
    role: WorkspaceRole;
    status: MemberStatus;
  }): Promise<WorkspaceMemberRecord> {
    const record: WorkspaceMemberRecord = {
      id: input.id,
      workspaceId: input.workspaceId,
      userId: input.userId,
      role: input.role,
      status: input.status,
      createdAt: new Date(),
    };
    this.members.set(record.id, record);
    return record;
  }

  async updateWorkspaceMemberRole(workspaceId: string, memberUserId: string, role: WorkspaceRole): Promise<boolean> {
    for (const m of this.members.values()) {
      if (m.workspaceId === workspaceId && m.userId === memberUserId) {
        m.role = role;
        return true;
      }
    }
    return false;
  }

  async removeWorkspaceMember(workspaceId: string, memberUserId: string): Promise<boolean> {
    for (const [id, m] of this.members.entries()) {
      if (m.workspaceId === workspaceId && m.userId === memberUserId) {
        this.members.delete(id);
        return true;
      }
    }
    return false;
  }

  async getBusinessProfile(workspaceId: string): Promise<BusinessProfileRecord | null> {
    return this.profiles.get(workspaceId) ?? null;
  }

  async upsertBusinessProfile(input: {
    id: string;
    workspaceId: string;
    legalName: string;
    tradeName: string | null;
    gstin: string | null;
    addressLine1: string | null;
    city: string | null;
    state: string | null;
    pincode: string | null;
  }): Promise<BusinessProfileRecord> {
    const existing = this.profiles.get(input.workspaceId);
    const now = new Date();
    const record: BusinessProfileRecord = {
      id: existing?.id ?? input.id,
      workspaceId: input.workspaceId,
      legalName: input.legalName,
      tradeName: input.tradeName,
      gstin: input.gstin,
      addressLine1: input.addressLine1,
      city: input.city,
      state: input.state,
      pincode: input.pincode,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    this.profiles.set(input.workspaceId, record);
    return record;
  }

  async createAuditLog(input: {
    id: string;
    workspaceId: string | null;
    actorUserId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    metadataJson: Record<string, unknown> | null;
  }): Promise<AuditLogRecord> {
    const record: AuditLogRecord = { ...input, createdAt: new Date() };
    this.auditLogs.unshift(record);
    return record;
  }

  async listWorkspaceAuditLogs(workspaceId: string, limit = 50): Promise<AuditLogRecord[]> {
    return this.auditLogs.filter((l) => l.workspaceId === workspaceId).slice(0, limit);
  }
}
