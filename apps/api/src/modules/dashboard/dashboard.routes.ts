import { Router, type RequestHandler } from 'express';
import type { WorkspaceRole } from '@supplier-check/shared';
import type { DashboardService } from './dashboard.service.js';

export interface DashboardRouterOptions {
  requireAuth: RequestHandler;
  requireWorkspaceRole: (roles: readonly WorkspaceRole[]) => RequestHandler;
}

export function createDashboardRouter(
  dashboardService: DashboardService,
  options: DashboardRouterOptions,
): Router {
  const router = Router({ mergeParams: true });
  router.use(options.requireAuth);

  router.get(
    '/summary',
    options.requireWorkspaceRole(['owner', 'admin', 'member']),
    async (req, res, next) => {
      try {
        const workspaceId = String((req.params as Record<string, string>).workspaceId);
        const summary = await dashboardService.getSummary(workspaceId);
        res.status(200).json(summary);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
