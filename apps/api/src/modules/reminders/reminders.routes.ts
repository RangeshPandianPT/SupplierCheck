import { Router, type RequestHandler } from 'express';
import {
  approveSendReminderSchema,
  draftReminderSchema,
  updateNotificationPreferencesSchema,
  type WorkspaceRole,
} from '@supplier-check/shared';
import { validateBody } from '../../middleware/validate.js';
import type { RemindersService } from './reminders.service.js';

export interface RemindersRouterOptions {
  requireAuth: RequestHandler;
  requireWorkspaceRole: (roles: readonly WorkspaceRole[]) => RequestHandler;
}

export function createRemindersRouter(
  remindersService: RemindersService,
  options: RemindersRouterOptions,
): Router {
  const router = Router({ mergeParams: true });
  router.use(options.requireAuth);

  router.get(
    '/reminders',
    options.requireWorkspaceRole(['owner', 'admin', 'member']),
    async (req, res, next) => {
      try {
        const workspaceId = String((req.params as Record<string, string>).workspaceId);
        const reminders = await remindersService.listForWorkspace(workspaceId);
        res.status(200).json({ reminders });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/invoices/:invoiceId/reminders',
    options.requireWorkspaceRole(['owner', 'admin', 'member']),
    async (req, res, next) => {
      try {
        const workspaceId = String((req.params as Record<string, string>).workspaceId);
        const reminders = await remindersService.listForInvoice(
          workspaceId,
          String(req.params.invoiceId),
        );
        res.status(200).json({ reminders });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/invoices/:invoiceId/reminders/draft',
    options.requireWorkspaceRole(['owner', 'admin', 'member']),
    validateBody(draftReminderSchema),
    async (req, res, next) => {
      try {
        const workspaceId = String((req.params as Record<string, string>).workspaceId);
        const reminder = await remindersService.draft(
          workspaceId,
          String(req.params.invoiceId),
          req.auth!.userId,
          req.body,
        );
        res.status(201).json({ reminder });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/reminders/:reminderId/approve-send',
    options.requireWorkspaceRole(['owner', 'admin', 'member']),
    validateBody(approveSendReminderSchema),
    async (req, res, next) => {
      try {
        const workspaceId = String((req.params as Record<string, string>).workspaceId);
        const result = await remindersService.approveAndSend(
          workspaceId,
          String(req.params.reminderId),
          req.auth!.userId,
          req.body,
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/notification-preferences',
    options.requireWorkspaceRole(['owner', 'admin', 'member']),
    async (req, res, next) => {
      try {
        const workspaceId = String((req.params as Record<string, string>).workspaceId);
        const preferences = await remindersService.getPreferences(workspaceId);
        res.status(200).json({ preferences });
      } catch (err) {
        next(err);
      }
    },
  );

  router.put(
    '/notification-preferences',
    options.requireWorkspaceRole(['owner', 'admin']),
    validateBody(updateNotificationPreferencesSchema),
    async (req, res, next) => {
      try {
        const workspaceId = String((req.params as Record<string, string>).workspaceId);
        const preferences = await remindersService.updatePreferences(
          workspaceId,
          req.auth!.userId,
          req.body,
        );
        res.status(200).json({ preferences });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
