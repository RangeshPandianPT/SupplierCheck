-- Phase 5: Reminder and Follow-up Engine
-- MySQL 8.0+

CREATE TABLE IF NOT EXISTS reminders (
  id CHAR(36) PRIMARY KEY,
  workspace_id CHAR(36) NOT NULL,
  invoice_id CHAR(36) NOT NULL,
  channel ENUM('email') NOT NULL DEFAULT 'email',
  recipient VARCHAR(255) NOT NULL,
  template_key VARCHAR(64) NOT NULL,
  subject VARCHAR(200) NOT NULL,
  message_body TEXT NOT NULL,
  idempotency_key VARCHAR(128) NULL,
  scheduled_at DATETIME(3) NULL,
  approved_by CHAR(36) NULL,
  approved_at DATETIME(3) NULL,
  sent_at DATETIME(3) NULL,
  provider_message_id VARCHAR(255) NULL,
  delivery_status ENUM('draft', 'queued', 'sent', 'failed', 'cancelled') NOT NULL DEFAULT 'draft',
  error_code VARCHAR(100) NULL,
  retry_count INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_rem_workspace_idempotency (workspace_id, idempotency_key),
  KEY idx_rem_workspace_inv (workspace_id, invoice_id, created_at),
  CONSTRAINT fk_rem_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
  CONSTRAINT fk_rem_invoice FOREIGN KEY (invoice_id) REFERENCES invoices (id) ON DELETE CASCADE,
  CONSTRAINT fk_rem_approver FOREIGN KEY (approved_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_preferences (
  id CHAR(36) PRIMARY KEY,
  workspace_id CHAR(36) NOT NULL,
  email_enabled TINYINT(1) NOT NULL DEFAULT 1,
  default_reminder_policy ENUM('manual_approval', 'paused') NOT NULL DEFAULT 'manual_approval',
  quiet_hours_json JSON NULL,
  timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_np_workspace (workspace_id),
  CONSTRAINT fk_np_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
