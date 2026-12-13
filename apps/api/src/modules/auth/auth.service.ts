import {
  AUDIT_ACTIONS,
  type LoginInput,
  type RegisterInput,
  type RequestPasswordResetInput,
  type ResetPasswordInput,
} from '@supplier-check/shared';
import type { DataStore, UserRecord } from '../../database/store.js';
import { generateOpaqueToken, hashPassword, hashToken, newId, verifyPassword } from '../../utils/crypto.js';
import { ConflictError, UnauthorizedError, ValidationError } from '../../utils/errors.js';
import type { AuditService } from '../audit/audit.service.js';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
}

function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}

export interface AuthServiceOptions {
  bcryptRounds: number;
  sessionTtlHours: number;
  onResetTokenCreated?: (email: string, rawToken: string) => void;
}

export class AuthService {
  constructor(
    private readonly store: DataStore,
    private readonly audit: AuditService,
    private readonly options: AuthServiceOptions,
  ) {}

  async register(input: RegisterInput): Promise<{ user: PublicUser; sessionToken: string; expiresAt: Date }> {
    const existing = await this.store.findUserByEmail(input.email);
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    const passwordHash = await hashPassword(input.password, this.options.bcryptRounds);
    const user = await this.store.createUser({
      id: newId(),
      name: input.name,
      email: input.email,
      passwordHash,
    });

    await this.audit.record({
      actorUserId: user.id,
      action: AUDIT_ACTIONS.USER_REGISTERED,
      entityType: 'user',
      entityId: user.id,
    });

    const { sessionToken, expiresAt } = await this.issueSession(user.id);
    return { user: toPublicUser(user), sessionToken, expiresAt };
  }

  async login(input: LoginInput): Promise<{ user: PublicUser; sessionToken: string; expiresAt: Date }> {
    const user = await this.store.findUserByEmail(input.email);
    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const valid = await verifyPassword(input.password, user.passwordHash);
    if (!valid) {
      await this.audit.record({
        actorUserId: user.id,
        action: AUDIT_ACTIONS.USER_LOGIN_FAILED,
        entityType: 'user',
        entityId: user.id,
      });
      throw new UnauthorizedError('Invalid email or password');
    }

    await this.audit.record({
      actorUserId: user.id,
      action: AUDIT_ACTIONS.USER_LOGIN_SUCCESS,
      entityType: 'user',
      entityId: user.id,
    });

    const { sessionToken, expiresAt } = await this.issueSession(user.id);
    return { user: toPublicUser(user), sessionToken, expiresAt };
  }

  async logout(userId: string, sessionId: string): Promise<void> {
    await this.store.revokeSession(sessionId);
    await this.audit.record({
      actorUserId: userId,
      action: AUDIT_ACTIONS.USER_LOGOUT,
      entityType: 'session',
      entityId: sessionId,
    });
  }

  async getCurrentUser(userId: string): Promise<PublicUser> {
    const user = await this.store.findUserById(userId);
    if (!user) {
      throw new UnauthorizedError();
    }
    return toPublicUser(user);
  }

  async requestPasswordReset(input: RequestPasswordResetInput): Promise<void> {
    const user = await this.store.findUserByEmail(input.email);
    if (!user) {
      // Do not reveal account existence
      return;
    }

    const rawToken = generateOpaqueToken(32);
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
    await this.store.createPasswordResetToken({
      id: newId(),
      userId: user.id,
      tokenHash: hashToken(rawToken),
      expiresAt,
    });

    await this.audit.record({
      actorUserId: user.id,
      action: AUDIT_ACTIONS.PASSWORD_RESET_REQUESTED,
      entityType: 'user',
      entityId: user.id,
    });

    this.options.onResetTokenCreated?.(user.email, rawToken);
  }

  async resetPassword(input: ResetPasswordInput): Promise<void> {
    const tokenHash = hashToken(input.token);
    const record = await this.store.findPasswordResetToken(tokenHash);
    if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) {
      throw new ValidationError('Invalid or expired password reset token');
    }

    const newHash = await hashPassword(input.newPassword, this.options.bcryptRounds);
    await this.store.updateUserPassword(record.userId, newHash);
    await this.store.markPasswordResetTokenUsed(record.id);
    await this.store.revokeAllUserSessions(record.userId);

    await this.audit.record({
      actorUserId: record.userId,
      action: AUDIT_ACTIONS.PASSWORD_RESET_COMPLETED,
      entityType: 'user',
      entityId: record.userId,
    });
  }

  private async issueSession(userId: string): Promise<{ sessionToken: string; expiresAt: Date }> {
    const sessionToken = generateOpaqueToken(32);
    const expiresAt = new Date(Date.now() + this.options.sessionTtlHours * 60 * 60 * 1000);
    await this.store.createSession({
      id: newId(),
      userId,
      tokenHash: hashToken(sessionToken),
      expiresAt,
    });
    return { sessionToken, expiresAt };
  }
}
