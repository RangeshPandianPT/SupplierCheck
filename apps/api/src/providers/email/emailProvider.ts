export interface EmailSendRequest {
  to: string;
  subject: string;
  text: string;
  idempotencyKey: string;
}

export interface EmailSendResult {
  ok: boolean;
  providerMessageId: string | null;
  errorCode?: string;
  transient?: boolean;
}

export interface EmailProvider {
  readonly providerName: string;
  sendEmail(req: EmailSendRequest): Promise<EmailSendResult>;
}
