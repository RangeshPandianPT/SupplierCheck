-- Phase 3: Counterparty Management and GST Verification
-- MySQL 8.0+

CREATE TABLE IF NOT EXISTS counterparties (
  id CHAR(36) PRIMARY KEY,
  workspace_id CHAR(36) NOT NULL,
  legal_name VARCHAR(200) NOT NULL,
  trade_name VARCHAR(200) NULL,
  gstin VARCHAR(15) NOT NULL,
  party_type ENUM('buyer', 'supplier', 'both') NOT NULL,
  contact_name VARCHAR(120) NULL,
  email VARCHAR(255) NULL,
  phone VARCHAR(30) NULL,
  notes TEXT NULL,
  archived_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_cp_workspace_gstin (workspace_id, gstin),
  KEY idx_cp_workspace_archived (workspace_id, archived_at),
  CONSTRAINT fk_cp_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gst_checks (
  id CHAR(36) PRIMARY KEY,
  workspace_id CHAR(36) NOT NULL,
  counterparty_id CHAR(36) NOT NULL,
  provider VARCHAR(64) NOT NULL,
  provider_reference VARCHAR(128) NULL,
  verification_status ENUM('verified', 'invalid', 'unavailable', 'unknown', 'stale') NOT NULL,
  normalised_data_json JSON NULL,
  checked_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expires_at DATETIME(3) NULL,
  created_by CHAR(36) NOT NULL,
  KEY idx_gc_workspace_cp (workspace_id, counterparty_id, checked_at),
  CONSTRAINT fk_gc_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
  CONSTRAINT fk_gc_counterparty FOREIGN KEY (counterparty_id) REFERENCES counterparties (id) ON DELETE CASCADE,
  CONSTRAINT fk_gc_user FOREIGN KEY (created_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS risk_indicators (
  id CHAR(36) PRIMARY KEY,
  workspace_id CHAR(36) NOT NULL,
  gst_check_id CHAR(36) NOT NULL,
  code VARCHAR(64) NOT NULL,
  severity ENUM('info', 'needs_review', 'concern', 'unknown') NOT NULL,
  explanation TEXT NOT NULL,
  evidence_json JSON NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY idx_ri_check (workspace_id, gst_check_id),
  CONSTRAINT fk_ri_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
  CONSTRAINT fk_ri_check FOREIGN KEY (gst_check_id) REFERENCES gst_checks (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
