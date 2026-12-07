-- Phone OTP verification (signup + every sign-in) and the platform admin panel.

ALTER TABLE users
  ADD COLUMN phone VARCHAR(20) NULL AFTER email,                      -- 10-digit Indian mobile, digits only
  ADD COLUMN phone_verified_at DATETIME(3) NULL AFTER phone,
  ADD COLUMN is_superadmin TINYINT(1) NOT NULL DEFAULT 0 AFTER is_active,
  ADD UNIQUE KEY uq_users_phone (phone);

-- One row per OTP flow. The code itself is never stored, only an HMAC of it.
CREATE TABLE IF NOT EXISTS otp_challenges (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  token_hash CHAR(64) NOT NULL,                -- sha256 of the challenge token held by the browser
  purpose ENUM('signup','login','add_phone') NOT NULL,
  user_id INT UNSIGNED NULL,                   -- login / add_phone
  phone VARCHAR(20) NULL,                      -- null until add_phone gets a number
  code_hash CHAR(64) NULL,
  payload JSON NULL,                           -- signup: name, email, password hash, workspace, timezone
  sends TINYINT UNSIGNED NOT NULL DEFAULT 0,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  last_sent_at DATETIME(3) NULL,
  code_expires_at DATETIME(3) NULL,
  expires_at DATETIME(3) NOT NULL,             -- the whole flow
  verified_at DATETIME(3) NULL,
  ip VARCHAR(64) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_otp_token (token_hash),
  KEY ix_otp_phone (phone, last_sent_at),
  KEY ix_otp_ip (ip, created_at),
  CONSTRAINT fk_otp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Every SMS sent, for the admin panel. The OTP is not stored.
CREATE TABLE IF NOT EXISTS sms_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  challenge_id INT UNSIGNED NULL,
  phone VARCHAR(20) NOT NULL,
  purpose VARCHAR(20) NOT NULL,
  ok TINYINT(1) NOT NULL,
  response VARCHAR(300) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_sms_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE workspaces
  ADD COLUMN suspended_at DATETIME(3) NULL AFTER plan;

ALTER TABLE activity_logs
  MODIFY category ENUM('auth','post','account','media','workspace','integration','system','admin') NOT NULL,
  ADD KEY ix_alogs_created (created_at);
