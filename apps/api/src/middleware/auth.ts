import type { NextFunction, Request, Response } from 'express';
import type { DataStore, WorkspaceMemberRecord } from '../database/store.js';
import { hashToken } from '../utils/crypto.js';
import { UnauthorizedError } from '../utils/errors.js';

export interface AuthContext {
  userId: string;
  sessionId: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
      workspaceMember?: WorkspaceMemberRecord;
    }
  }
}

export function createRequireAuth(store: DataStore, cookieName: string) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const rawToken = req.cookies?.[cookieName];
      if (!rawToken || typeof rawToken !== 'string') {
        throw new UnauthorizedError('Missing session cookie');
      }

      const tokenHash = hashToken(rawToken);
      const session = await store.findSessionByTokenHash(tokenHash);
      if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now()) {
        throw new UnauthorizedError('Invalid or expired session');
      }

      req.auth = { userId: session.userId, sessionId: session.id };
      next();
    } catch (err) {
      next(err);
    }
  };
}
