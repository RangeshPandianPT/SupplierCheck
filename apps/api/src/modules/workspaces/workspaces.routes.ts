import { Router, type RequestHandler } from 'express';
import {
  addMemberSchema,
  businessProfileSchema,
  createWorkspaceSchema,
  updateMemberRoleSchema,
  type WorkspaceRole,
} from '@supplier-check/shared';
import { validateBody } from '../../middleware/validate.js';
import type { AuditService } from '../audit/audit.service.js';
import type { WorkspacesService } from './workspaces.service.js';

export interface WorkspacesRouterOptions {
  requireAuth: RequestHandler;
  requireWorkspaceRole: (roles: readonly WorkspaceRole[]) => RequestHandler;
}

export function createWorkspacesRouter(
  workspacesService: WorkspacesService,
  auditService: AuditService,
  options: WorkspacesRouterOptions,
): Router {
  const router = Router();
  router.use(options.requireAuth);

  router.get('/', async (req, res, next) => {
    try {
      const workspaces = await workspacesService.listForUser(req.auth!.userId);
      res.status(200).json({ workspaces });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', validateBody(createWorkspaceSchema), async (req, res, next) => {
    try {
      const workspace = await workspacesService.createWorkspace(req.auth!.userId, req.body);
      res.status(201).json({ workspace });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/:workspaceId',
    options.requireWorkspaceRole(['owner', 'admin', 'member']),
    async (req, res, next) => {
      try {
        const workspaceId = String(req.params.workspaceId);
        const detail = await workspacesService.getWorkspaceDetail(workspaceId);
        res.status(200).json({ ...detail, currentRole: req.workspaceMember!.role });
      } catch (err) {
        next(err);
      }
    },
  );

  router.put(
    '/:workspaceId/profile',
    options.requireWorkspaceRole(['owner', 'admin']),
    validateBody(businessProfileSchema),
    async (req, res, next) => {
      try {
        const businessProfile = await workspacesService.upsertBusinessProfile(
          String(req.params.workspaceId),
          req.auth!.userId,
          req.body,
        );
        res.status(200).json({ businessProfile });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/:workspaceId/members',
    options.requireWorkspaceRole(['owner', 'admin', 'member']),
    async (req, res, next) => {
      try {
        const members = await workspacesService.listMembers(String(req.params.workspaceId));
        res.status(200).json({ members });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:workspaceId/members',
    options.requireWorkspaceRole(['owner', 'admin']),
    validateBody(addMemberSchema),
    async (req, res, next) => {
      try {
        const member = await workspacesService.addMember(
          String(req.params.workspaceId),
          req.auth!.userId,
          req.body,
        );
        res.status(201).json({ member });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:workspaceId/members/:memberUserId',
    options.requireWorkspaceRole(['owner']),
    validateBody(updateMemberRoleSchema),
    async (req, res, next) => {
      try {
        await workspacesService.updateMemberRole(
          String(req.params.workspaceId),
          req.auth!.userId,
          String(req.params.memberUserId),
          req.body,
        );
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/:workspaceId/members/:memberUserId',
    options.requireWorkspaceRole(['owner']),
    async (req, res, next) => {
      try {
        await workspacesService.removeMember(
          String(req.params.workspaceId),
          req.auth!.userId,
          String(req.params.memberUserId),
        );
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/:workspaceId/audit-logs',
    options.requireWorkspaceRole(['owner', 'admin']),
    async (req, res, next) => {
      try {
        const limit = req.query.limit ? Number(req.query.limit) : 50;
        const logs = await auditService.listForWorkspace(String(req.params.workspaceId), Number.isFinite(limit) ? limit : 50);
        res.status(200).json({ auditLogs: logs });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
