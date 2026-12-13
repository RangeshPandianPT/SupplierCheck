import type { AuditLogRecord, DataStore } from '../../database/store.js';
import { newId } from '../../utils/crypto.js';

export class AuditService {
  constructor(private readonly store: DataStore) {}

  async record(input: {
    workspaceId?: string | null;
    actorUserId?: string | null;
    action: string;
    entityType: string;
    entityId: string;
    metadata?: Record<string, unknown> | null;
  }): Promise<AuditLogRecord> {
    return this.store.createAuditLog({
      id: newId(),
      workspaceId: input.workspaceId ?? null,
      actorUserId: input.actorUserId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      metadataJson: input.metadata ?? null,
    });
  }

  async listForWorkspace(workspaceId: string, limit = 50): Promise<AuditLogRecord[]> {
    return this.store.listWorkspaceAuditLogs(workspaceId, limit);
  }
}
