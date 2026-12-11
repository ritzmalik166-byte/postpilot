-- Paid plans through Razorpay. One row per checkout order; a PAID row sets the workspace plan and extends plan_until.

ALTER TABLE workspaces
  ADD COLUMN plan_until DATETIME(3) NULL AFTER plan;   -- end of the paid period. NULL = no end date (free, or set by hand by an admin)

CREATE TABLE IF NOT EXISTS billing_payments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  workspace_id INT UNSIGNED NOT NULL,
  created_by INT UNSIGNED NULL,
  razorpay_order_id VARCHAR(64) NOT NULL,
  razorpay_payment_id VARCHAR(64) NULL,
  plan ENUM('starter','pro','agency') NOT NULL,
  cycle ENUM('monthly','annual') NOT NULL,
  currency CHAR(3) NOT NULL,
  amount_minor INT UNSIGNED NOT NULL,            -- total charged, in paise or cents, tax included
  tax_minor INT UNSIGNED NOT NULL DEFAULT 0,     -- GST part of amount_minor (INR only)
  status ENUM('created','paid','failed') NOT NULL DEFAULT 'created',
  period_start DATETIME(3) NULL,
  period_end DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  paid_at DATETIME(3) NULL,
  UNIQUE KEY uq_billing_order (razorpay_order_id),
  KEY ix_billing_ws (workspace_id, created_at),
  CONSTRAINT fk_billing_ws FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  CONSTRAINT fk_billing_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
