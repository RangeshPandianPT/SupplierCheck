import crypto from 'node:crypto';
import type { EmailProvider, EmailSendRequest, EmailSendResult } from './emailProvider.js';

export interface SentMockEmail extends EmailSendRequest {
  providerMessageId: string;
  sentAt: Date;
}

/**
 * Clearly labelled development mock email provider.
 * Stores sent payloads in memory for local dev and automated tests.
 */
export class DevMockEmailProvider implements EmailProvider {
  public readonly providerName = 'dev_mock_email';
  public readonly sentEmails: SentMockEmail[] = [];

  async sendEmail(req: EmailSendRequest): Promise<EmailSendResult> {
    if (req.to.toLowerCase().startsWith('fail-permanent@')) {
      return {
        ok: false,
        providerMessageId: null,
        errorCode: 'INVALID_RECIPIENT',
        transient: false,
      };
    }

    if (req.to.toLowerCase().startsWith('fail-transient@')) {
      return {
        ok: false,
        providerMessageId: null,
        errorCode: 'SMTP_TEMPORARY_UNAVAILABLE',
        transient: true,
      };
    }

    const id = `mock_msg_${crypto.randomUUID().slice(0, 8)}`;
    this.sentEmails.push({
      ...req,
      providerMessageId: id,
      sentAt: new Date(),
    });

    return {
      ok: true,
      providerMessageId: id,
    };
  }
}
