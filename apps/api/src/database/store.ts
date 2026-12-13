import type { BusinessType, MemberStatus, WorkspaceRole } from '@supplier-check/shared';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface PasswordResetTokenRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

export interface WorkspaceRecord {
  id: string;
  name: string;
  businessType: BusinessType;
  timezone: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface WorkspaceMemberRecord {
  id: string;
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
  status: MemberStatus;
  createdAt: Date;
}

export interface WorkspaceWithRole extends WorkspaceRecord {
  role: WorkspaceRole;
  status: MemberStatus;
}

export interface WorkspaceMemberDetail extends WorkspaceMemberRecord {
  userName: string;
  userEmail: string;
}

export interface BusinessProfileRecord {
  id: string;
  workspaceId: string;
  legalName: string;
  tradeName: string | null;
  gstin: string | null;
  addressLine1: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuditLogRecord {
  id: string;
  workspaceId: string | null;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadataJson: Record<string, unknown> | null;
  createdAt: Date;
}

export interface DataStore {
  ping(): Promise<boolean>;

  // Users
  createUser(input: { id: string; name: string; email: string; passwordHash: string }): Promise<UserRecord>;
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  updateUserPassword(userId: string, passwordHash: string): Promise<void>;

  // Sessions
  createSession(input: { id: string; userId: string; tokenHash: string; expiresAt: Date }): Promise<SessionRecord>;
  findSessionByTokenHash(tokenHash: string): Promise<SessionRecord | null>;
  revokeSession(sessionId: string): Promise<void>;
  revokeAllUserSessions(userId: string): Promise<void>;

  // Password resets
  createPasswordResetToken(input: { id: string; userId: string; tokenHash: string; expiresAt: Date }): Promise<void>;
  findPasswordResetToken(tokenHash: string): Promise<PasswordResetTokenRecord | null>;
  markPasswordResetTokenUsed(id: string): Promise<void>;

  // Workspaces & RBAC
  createWorkspaceWithOwner(input: {
    workspaceId: string;
    memberId: string;
    ownerUserId: string;
    name: string;
    businessType: BusinessType;
    timezone: string;
  }): Promise<WorkspaceRecord>;
  listWorkspacesForUser(userId: string): Promise<WorkspaceWithRole[]>;
  findWorkspaceById(workspaceId: string): Promise<WorkspaceRecord | null>;
  findWorkspaceMember(workspaceId: string, userId: string): Promise<WorkspaceMemberRecord | null>;
  listWorkspaceMembers(workspaceId: string): Promise<WorkspaceMemberDetail[]>;
  addWorkspaceMember(input: {
    id: string;
    workspaceId: string;
    userId: string;
    role: WorkspaceRole;
    status: MemberStatus;
  }): Promise<WorkspaceMemberRecord>;
  updateWorkspaceMemberRole(workspaceId: string, memberUserId: string, role: WorkspaceRole): Promise<boolean>;
  removeWorkspaceMember(workspaceId: string, memberUserId: string): Promise<boolean>;

  // Business profile (tenant-scoped)
  getBusinessProfile(workspaceId: string): Promise<BusinessProfileRecord | null>;
  upsertBusinessProfile(input: {
    id: string;
    workspaceId: string;
    legalName: string;
    tradeName: string | null;
    gstin: string | null;
    addressLine1: string | null;
    city: string | null;
    state: string | null;
    pincode: string | null;
  }): Promise<BusinessProfileRecord>;

  // Audit logs
  createAuditLog(input: {
    id: string;
    workspaceId: string | null;
    actorUserId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    metadataJson: Record<string, unknown> | null;
  }): Promise<AuditLogRecord>;
  listWorkspaceAuditLogs(workspaceId: string, limit?: number): Promise<AuditLogRecord[]>;
}
