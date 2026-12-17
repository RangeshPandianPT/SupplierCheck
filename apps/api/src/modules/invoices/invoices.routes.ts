import { Router, type RequestHandler } from 'express';
import {
  INVOICE_STATUSES,
  createInvoiceSchema,
  csvImportSchema,
  recordPaymentSchema,
  updateInvoiceSchema,
  type InvoiceStatus,
  type WorkspaceRole,
} from '@supplier-check/shared';
import { validateBody } from '../../middleware/validate.js';
import { CSV_TEMPLATE } from './csvParser.js';
import type { InvoiceListFilters, InvoicesService } from './invoices.service.js';

export interface InvoicesRouterOptions {
  requireAuth: RequestHandler;
  requireWorkspaceRole: (roles: readonly WorkspaceRole[]) => RequestHandler;
}

function parseFilters(query: Record<string, unknown>): InvoiceListFilters {
  const rawStatus = typeof query.status === 'string' ? query.status : undefined;
  const status =
    rawStatus && (INVOICE_STATUSES as readonly string[]).includes(rawStatus)
      ? (rawStatus as InvoiceStatus)
      : undefined;

  const counterpartyId = typeof query.counterpartyId === 'string' && query.counterpartyId ? query.counterpartyId : undefined;
  const dueBefore = typeof query.dueBefore === 'string' && query.dueBefore ? query.dueBefore : undefined;
  const dueAfter = typeof query.dueAfter === 'string' && query.dueAfter ? query.dueAfter : undefined;
  const minAmount = typeof query.minAmount === 'string' && query.minAmount ? Number(query.minAmount) : undefined;
  const maxAmount = typeof query.maxAmount === 'string' && query.maxAmount ? Number(query.maxAmount) : undefined;

  return {
    status,
    counterpartyId,
    dueBefore,
    dueAfter,
    minAmount: minAmount !== undefined && Number.isFinite(minAmount) ? minAmount : undefined,
    maxAmount: maxAmount !== undefined && Number.isFinite(maxAmount) ? maxAmount : undefined,
  };
}

export function createInvoicesRouter(
  invoicesService: InvoicesService,
  options: InvoicesRouterOptions,
): Router {
  const router = Router({ mergeParams: true });
  router.use(options.requireAuth);

  router.get(
    '/',
    options.requireWorkspaceRole(['owner', 'admin', 'member']),
    async (req, res, next) => {
      try {
        const workspaceId = String((req.params as Record<string, string>).workspaceId);
        const invoices = await invoicesService.list(workspaceId, parseFilters(req.query));
        res.status(200).json({ invoices });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/',
    options.requireWorkspaceRole(['owner', 'admin', 'member']),
    validateBody(createInvoiceSchema),
    async (req, res, next) => {
      try {
        const workspaceId = String((req.params as Record<string, string>).workspaceId);
        const invoice = await invoicesService.create(workspaceId, req.auth!.userId, req.body);
        res.status(201).json({ invoice });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/import/template',
    options.requireWorkspaceRole(['owner', 'admin', 'member']),
    (_req, res) => {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="supplier-check-invoices-template.csv"');
      res.status(200).send(CSV_TEMPLATE);
    },
  );

  router.post(
    '/import/preview',
    options.requireWorkspaceRole(['owner', 'admin', 'member']),
    validateBody(csvImportSchema),
    async (req, res, next) => {
      try {
        const workspaceId = String((req.params as Record<string, string>).workspaceId);
        const preview = await invoicesService.previewCsvImport(workspaceId, req.body.csvText);
        res.status(200).json(preview);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/import/commit',
    options.requireWorkspaceRole(['owner', 'admin', 'member']),
    validateBody(csvImportSchema),
    async (req, res, next) => {
      try {
        const workspaceId = String((req.params as Record<string, string>).workspaceId);
        const result = await invoicesService.commitCsvImport(
          workspaceId,
          req.auth!.userId,
          req.body.csvText,
        );
        res.status(201).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/export',
    options.requireWorkspaceRole(['owner', 'admin', 'member']),
    async (req, res, next) => {
      try {
        const workspaceId = String((req.params as Record<string, string>).workspaceId);
        const csv = await invoicesService.exportCsv(workspaceId, parseFilters(req.query));
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="invoices-export.csv"');
        res.status(200).send(csv);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/:invoiceId',
    options.requireWorkspaceRole(['owner', 'admin', 'member']),
    async (req, res, next) => {
      try {
        const workspaceId = String((req.params as Record<string, string>).workspaceId);
        const detail = await invoicesService.getDetail(workspaceId, String(req.params.invoiceId));
        res.status(200).json(detail);
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:invoiceId',
    options.requireWorkspaceRole(['owner', 'admin', 'member']),
    validateBody(updateInvoiceSchema),
    async (req, res, next) => {
      try {
        const workspaceId = String((req.params as Record<string, string>).workspaceId);
        const invoice = await invoicesService.update(
          workspaceId,
          String(req.params.invoiceId),
          req.auth!.userId,
          req.body,
        );
        res.status(200).json({ invoice });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:invoiceId/cancel',
    options.requireWorkspaceRole(['owner', 'admin']),
    async (req, res, next) => {
      try {
        const workspaceId = String((req.params as Record<string, string>).workspaceId);
        const invoice = await invoicesService.cancel(
          workspaceId,
          String(req.params.invoiceId),
          req.auth!.userId,
        );
        res.status(200).json({ invoice });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:invoiceId/payments',
    options.requireWorkspaceRole(['owner', 'admin', 'member']),
    validateBody(recordPaymentSchema),
    async (req, res, next) => {
      try {
        const workspaceId = String((req.params as Record<string, string>).workspaceId);
        const result = await invoicesService.recordPayment(
          workspaceId,
          String(req.params.invoiceId),
          req.auth!.userId,
          req.body,
        );
        res.status(201).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
