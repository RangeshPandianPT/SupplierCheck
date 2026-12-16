import { Router, type RequestHandler } from 'express';
import {
  PARTY_TYPES,
  createCounterpartySchema,
  runGstCheckSchema,
  updateCounterpartySchema,
  type PartyType,
  type WorkspaceRole,
} from '@supplier-check/shared';
import { validateBody } from '../../middleware/validate.js';
import type { GstService } from '../gst/gst.service.js';
import type { CounterpartiesService } from './counterparties.service.js';

export interface CounterpartiesRouterOptions {
  requireAuth: RequestHandler;
  requireWorkspaceRole: (roles: readonly WorkspaceRole[]) => RequestHandler;
}

export function createCounterpartiesRouter(
  counterpartiesService: CounterpartiesService,
  gstService: GstService,
  options: CounterpartiesRouterOptions,
): Router {
  const router = Router({ mergeParams: true });
  router.use(options.requireAuth);

  router.get(
    '/',
    options.requireWorkspaceRole(['owner', 'admin', 'member']),
    async (req, res, next) => {
      try {
        const workspaceId = String((req.params as Record<string, string>).workspaceId);
        const search = typeof req.query.search === 'string' ? req.query.search : undefined;
        const rawType = typeof req.query.partyType === 'string' ? req.query.partyType : undefined;
        const partyType =
          rawType && (PARTY_TYPES as readonly string[]).includes(rawType)
            ? (rawType as PartyType)
            : undefined;
        const includeArchived = req.query.includeArchived === 'true';

        const counterparties = await counterpartiesService.list(workspaceId, {
          search,
          partyType,
          includeArchived,
        });
        res.status(200).json({ counterparties });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/',
    options.requireWorkspaceRole(['owner', 'admin', 'member']),
    validateBody(createCounterpartySchema),
    async (req, res, next) => {
      try {
        const workspaceId = String((req.params as Record<string, string>).workspaceId);
        const counterparty = await counterpartiesService.create(
          workspaceId,
          req.auth!.userId,
          req.body,
        );
        res.status(201).json({ counterparty });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/:counterpartyId',
    options.requireWorkspaceRole(['owner', 'admin', 'member']),
    async (req, res, next) => {
      try {
        const detail = await counterpartiesService.getDetail(
          String((req.params as Record<string, string>).workspaceId),
          String(req.params.counterpartyId),
        );
        res.status(200).json(detail);
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:counterpartyId',
    options.requireWorkspaceRole(['owner', 'admin', 'member']),
    validateBody(updateCounterpartySchema),
    async (req, res, next) => {
      try {
        const counterparty = await counterpartiesService.update(
          String((req.params as Record<string, string>).workspaceId),
          String(req.params.counterpartyId),
          req.auth!.userId,
          req.body,
        );
        res.status(200).json({ counterparty });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:counterpartyId/archive',
    options.requireWorkspaceRole(['owner', 'admin']),
    async (req, res, next) => {
      try {
        await counterpartiesService.archive(
          String((req.params as Record<string, string>).workspaceId),
          String(req.params.counterpartyId),
          req.auth!.userId,
        );
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:counterpartyId/checks',
    options.requireWorkspaceRole(['owner', 'admin', 'member']),
    validateBody(runGstCheckSchema),
    async (req, res, next) => {
      try {
        const result = await gstService.runCheck(
          String((req.params as Record<string, string>).workspaceId),
          String(req.params.counterpartyId),
          req.auth!.userId,
          req.body,
        );
        res.status(201).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/:counterpartyId/checks',
    options.requireWorkspaceRole(['owner', 'admin', 'member']),
    async (req, res, next) => {
      try {
        const checks = await gstService.listChecks(
          String((req.params as Record<string, string>).workspaceId),
          String(req.params.counterpartyId),
        );
        res.status(200).json({ checks });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
