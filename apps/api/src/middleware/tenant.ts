import type { NextFunction, Request, Response } from 'express';
import type { WorkspaceRole } from '@supplier-check/shared';
import type { DataStore } from '../database/store.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

/**
 * Enforces strict tenant isolation and RBAC on workspace-scoped routes.
 * Never trusts client-supplied workspace roles; always resolves membership server-side.
 */
export function createRequireWorkspaceRole(store: DataStore, allowedRoles: readonly WorkspaceRole[]) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) {
        throw new UnauthorizedError();
      }
      const rawWorkspaceId = req.params.workspaceId;
      const workspaceId = typeof rawWorkspaceId === 'string' ? rawWorkspaceId : undefined;
      if (!workspaceId) {
        throw new ForbiddenError('Workspace context is required');
      }

      const member = await store.findWorkspaceMember(workspaceId, req.auth.userId);
      if (!member || member.status !== 'active') {
        // Return 403 without leaking whether the workspace exists
        throw new ForbiddenError('Access to this workspace is denied');
      }

      if (!allowedRoles.includes(member.role)) {
        throw new ForbiddenError('Insufficient workspace permissions');
      }

      req.workspaceMember = member;
      next();
    } catch (err) {
      next(err);
    }
  };
}
