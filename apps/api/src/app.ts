import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { AppConfig } from './config/env.js';
import type { DataStore } from './database/store.js';
import { createRequireAuth } from './middleware/auth.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createAuthRateLimiter } from './middleware/rateLimit.js';
import { createRequireWorkspaceRole } from './middleware/tenant.js';
import { AuditService } from './modules/audit/audit.service.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { AuthService } from './modules/auth/auth.service.js';
import { createWorkspacesRouter } from './modules/workspaces/workspaces.routes.js';
import { WorkspacesService } from './modules/workspaces/workspaces.service.js';
import { createCounterpartiesRouter } from './modules/counterparties/counterparties.routes.js';
import { CounterpartiesService } from './modules/counterparties/counterparties.service.js';
import { createDashboardRouter } from './modules/dashboard/dashboard.routes.js';
import { DashboardService } from './modules/dashboard/dashboard.service.js';
import { GstService } from './modules/gst/gst.service.js';
import { createInvoicesRouter } from './modules/invoices/invoices.routes.js';
import { InvoicesService } from './modules/invoices/invoices.service.js';
import { createRemindersRouter } from './modules/reminders/reminders.routes.js';
import { RemindersService } from './modules/reminders/reminders.service.js';
import { DevMockEmailProvider } from './providers/email/devMockEmailProvider.js';
import type { EmailProvider } from './providers/email/emailProvider.js';
import { DevMockGstProvider } from './providers/gst/devMockGstProvider.js';
import type { GstProvider } from './providers/gst/gstProvider.js';

export interface CreateAppOptions {
  config: AppConfig;
  store: DataStore;
  gstProvider?: GstProvider;
  emailProvider?: EmailProvider;
  enableRateLimit?: boolean;
  onResetTokenCreated?: (email: string, rawToken: string) => void;
}

export function createApp(options: CreateAppOptions): Express {
  const { config, store } = options;
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: config.CORS_ORIGIN.split(',').map((o) => o.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/api/v1/health', async (_req, res, next) => {
    try {
      await store.ping();
      res.status(200).json({ status: 'ok', service: 'supplier-check-api' });
    } catch (err) {
      next(err);
    }
  });

  const auditService = new AuditService(store);
  const authService = new AuthService(store, auditService, {
    bcryptRounds: config.BCRYPT_ROUNDS,
    sessionTtlHours: config.SESSION_TTL_HOURS,
    onResetTokenCreated: options.onResetTokenCreated,
  });
  const workspacesService = new WorkspacesService(store, auditService);
  const counterpartiesService = new CounterpartiesService(store, auditService);
  const gstProvider = options.gstProvider ?? new DevMockGstProvider();
  const gstService = new GstService(store, gstProvider, auditService);
  const invoicesService = new InvoicesService(store, auditService);
  const dashboardService = new DashboardService(store);
  const emailProvider = options.emailProvider ?? new DevMockEmailProvider();
  const remindersService = new RemindersService(store, emailProvider, auditService);

  const requireAuth = createRequireAuth(store, config.SESSION_COOKIE_NAME);
  const requireWorkspaceRole = (roles: Parameters<typeof createRequireWorkspaceRole>[1]) =>
    createRequireWorkspaceRole(store, roles);
  const authLimiter = createAuthRateLimiter(options.enableRateLimit ?? config.NODE_ENV !== 'test');

  const secureCookies = config.NODE_ENV === 'production' || config.NODE_ENV === 'staging';

  app.use(
    '/api/v1/auth',
    createAuthRouter(authService, {
      cookieName: config.SESSION_COOKIE_NAME,
      secureCookies,
      requireAuth,
      authLimiter,
    }),
  );

  app.use(
    '/api/v1/workspaces',
    createWorkspacesRouter(workspacesService, auditService, {
      requireAuth,
      requireWorkspaceRole,
    }),
  );

  app.use(
    '/api/v1/workspaces/:workspaceId/counterparties',
    createCounterpartiesRouter(counterpartiesService, gstService, {
      requireAuth,
      requireWorkspaceRole,
    }),
  );

  app.use(
    '/api/v1/workspaces/:workspaceId/invoices',
    createInvoicesRouter(invoicesService, {
      requireAuth,
      requireWorkspaceRole,
    }),
  );

  app.use(
    '/api/v1/workspaces/:workspaceId/dashboard',
    createDashboardRouter(dashboardService, {
      requireAuth,
      requireWorkspaceRole,
    }),
  );

  app.use(
    '/api/v1/workspaces/:workspaceId',
    createRemindersRouter(remindersService, {
      requireAuth,
      requireWorkspaceRole,
    }),
  );

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Endpoint not found',
      },
    });
  });

  app.use(errorHandler);
  return app;
}
