import {
  AUDIT_ACTIONS,
  type AddMemberInput,
  type BusinessProfileInput,
  type CreateWorkspaceInput,
  type UpdateMemberRoleInput,
} from '@supplier-check/shared';
import type {
  BusinessProfileRecord,
  DataStore,
  WorkspaceMemberDetail,
  WorkspaceMemberRecord,
  WorkspaceRecord,
  WorkspaceWithRole,
} from '../../database/store.js';
import { newId } from '../../utils/crypto.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../utils/errors.js';
import type { AuditService } from '../audit/audit.service.js';

export class WorkspacesService {
  constructor(
    private readonly store: DataStore,
    private readonly audit: AuditService,
  ) {}

  async createWorkspace(userId: string, input: CreateWorkspaceInput): Promise<WorkspaceRecord> {
    const workspaceId = newId();
    const workspace = await this.store.createWorkspaceWithOwner({
      workspaceId,
      memberId: newId(),
      ownerUserId: userId,
      name: input.name,
      businessType: input.businessType,
      timezone: input.timezone,
    });

    await this.audit.record({
      workspaceId: workspace.id,
      actorUserId: userId,
      action: AUDIT_ACTIONS.WORKSPACE_CREATED,
      entityType: 'workspace',
      entityId: workspace.id,
      metadata: { name: workspace.name, businessType: workspace.businessType },
    });

    return workspace;
  }

  async listForUser(userId: string): Promise<WorkspaceWithRole[]> {
    return this.store.listWorkspacesForUser(userId);
  }

  async getWorkspaceDetail(workspaceId: string): Promise<{
    workspace: WorkspaceRecord;
    businessProfile: BusinessProfileRecord | null;
  }> {
    const workspace = await this.store.findWorkspaceById(workspaceId);
    if (!workspace) {
      throw new NotFoundError('Workspace not found');
    }
    const businessProfile = await this.store.getBusinessProfile(workspaceId);
    return { workspace, businessProfile };
  }

  async upsertBusinessProfile(
    workspaceId: string,
    actorUserId: string,
    input: BusinessProfileInput,
  ): Promise<BusinessProfileRecord> {
    const profile = await this.store.upsertBusinessProfile({
      id: newId(),
      workspaceId,
      legalName: input.legalName,
      tradeName: input.tradeName || null,
      gstin: input.gstin || null,
      addressLine1: input.addressLine1 || null,
      city: input.city || null,
      state: input.state || null,
      pincode: input.pincode || null,
    });

    await this.audit.record({
      workspaceId,
      actorUserId,
      action: AUDIT_ACTIONS.WORKSPACE_PROFILE_UPDATED,
      entityType: 'business_profile',
      entityId: profile.id,
      metadata: { legalName: profile.legalName, hasGstin: Boolean(profile.gstin) },
    });

    return profile;
  }

  async listMembers(workspaceId: string): Promise<WorkspaceMemberDetail[]> {
    return this.store.listWorkspaceMembers(workspaceId);
  }

  async addMember(
    workspaceId: string,
    actorUserId: string,
    input: AddMemberInput,
  ): Promise<WorkspaceMemberRecord> {
    const targetUser = await this.store.findUserByEmail(input.email);
    if (!targetUser) {
      throw new NotFoundError('No registered user found with that email address');
    }

    const existing = await this.store.findWorkspaceMember(workspaceId, targetUser.id);
    if (existing) {
      throw new ConflictError('User is already a member of this workspace');
    }

    const member = await this.store.addWorkspaceMember({
      id: newId(),
      workspaceId,
      userId: targetUser.id,
      role: input.role,
      status: 'active',
    });

    await this.audit.record({
      workspaceId,
      actorUserId,
      action: AUDIT_ACTIONS.MEMBER_ADDED,
      entityType: 'workspace_member',
      entityId: member.id,
      metadata: { memberUserId: targetUser.id, role: member.role },
    });

    return member;
  }

  async updateMemberRole(
    workspaceId: string,
    actorUserId: string,
    memberUserId: string,
    input: UpdateMemberRoleInput,
  ): Promise<void> {
    const target = await this.store.findWorkspaceMember(workspaceId, memberUserId);
    if (!target) {
      throw new NotFoundError('Workspace member not found');
    }

    if (target.role === 'owner' && input.role !== 'owner') {
      const members = await this.store.listWorkspaceMembers(workspaceId);
      const ownerCount = members.filter((m) => m.role === 'owner' && m.status === 'active').length;
      if (ownerCount <= 1) {
        throw new ForbiddenError('Cannot demote the only owner of a workspace');
      }
    }

    await this.store.updateWorkspaceMemberRole(workspaceId, memberUserId, input.role);

    await this.audit.record({
      workspaceId,
      actorUserId,
      action: AUDIT_ACTIONS.MEMBER_ROLE_UPDATED,
      entityType: 'workspace_member',
      entityId: target.id,
      metadata: { memberUserId, previousRole: target.role, newRole: input.role },
    });
  }

  async removeMember(workspaceId: string, actorUserId: string, memberUserId: string): Promise<void> {
    const target = await this.store.findWorkspaceMember(workspaceId, memberUserId);
    if (!target) {
      throw new NotFoundError('Workspace member not found');
    }

    if (target.role === 'owner') {
      const members = await this.store.listWorkspaceMembers(workspaceId);
      const ownerCount = members.filter((m) => m.role === 'owner' && m.status === 'active').length;
      if (ownerCount <= 1) {
        throw new ForbiddenError('Cannot remove the only owner of a workspace');
      }
    }

    await this.store.removeWorkspaceMember(workspaceId, memberUserId);

    await this.audit.record({
      workspaceId,
      actorUserId,
      action: AUDIT_ACTIONS.MEMBER_REMOVED,
      entityType: 'workspace_member',
      entityId: target.id,
      metadata: { memberUserId },
    });
  }
}
