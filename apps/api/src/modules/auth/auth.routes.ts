import { Router, type RequestHandler, type Response } from 'express';
import {
  loginSchema,
  registerSchema,
  requestPasswordResetSchema,
  resetPasswordSchema,
} from '@supplier-check/shared';
import { validateBody } from '../../middleware/validate.js';
import type { AuthService } from './auth.service.js';

export interface AuthRouterOptions {
  cookieName: string;
  secureCookies: boolean;
  requireAuth: RequestHandler;
  authLimiter: RequestHandler;
}

function setSessionCookie(res: Response, cookieName: string, token: string, expiresAt: Date, secure: boolean): void {
  res.cookie(cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    expires: expiresAt,
    path: '/',
  });
}

export function createAuthRouter(authService: AuthService, options: AuthRouterOptions): Router {
  const router = Router();

  router.post('/register', options.authLimiter, validateBody(registerSchema), async (req, res, next) => {
    try {
      const result = await authService.register(req.body);
      setSessionCookie(res, options.cookieName, result.sessionToken, result.expiresAt, options.secureCookies);
      res.status(201).json({ user: result.user });
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', options.authLimiter, validateBody(loginSchema), async (req, res, next) => {
    try {
      const result = await authService.login(req.body);
      setSessionCookie(res, options.cookieName, result.sessionToken, result.expiresAt, options.secureCookies);
      res.status(200).json({ user: result.user });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', options.requireAuth, async (req, res, next) => {
    try {
      await authService.logout(req.auth!.userId, req.auth!.sessionId);
      res.clearCookie(options.cookieName, {
        httpOnly: true,
        sameSite: 'lax',
        secure: options.secureCookies,
        path: '/',
      });
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', options.requireAuth, async (req, res, next) => {
    try {
      const user = await authService.getCurrentUser(req.auth!.userId);
      res.status(200).json({ user });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/password-reset/request',
    options.authLimiter,
    validateBody(requestPasswordResetSchema),
    async (req, res, next) => {
      try {
        await authService.requestPasswordReset(req.body);
        res.status(200).json({
          message: 'If an account exists for that email, a password reset instruction has been generated.',
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/password-reset/confirm',
    options.authLimiter,
    validateBody(resetPasswordSchema),
    async (req, res, next) => {
      try {
        await authService.resetPassword(req.body);
        res.status(200).json({ message: 'Password updated successfully.' });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
