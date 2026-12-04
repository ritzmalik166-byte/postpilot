-- PostPilot initial schema (MySQL 8). All DATETIME values are UTC.

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL,
  password_hash VARCHAR(100) NOT NULL,
  avatar_url VARCHAR(500) NULL,
  timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessions (
  id CHAR(64) PRIMARY KEY,                     -- sha256 of the cookie token
  user_id INT UNSIGNED NOT NULL,
  ip VARCHAR(64) NULL,
  user_agent VARCHAR(400) NULL,
  expires_at DATETIME(3) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_sessions_user (user_id),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A workspace is a brand / client. Agencies own many.
CREATE TABLE IF NOT EXISTS workspaces (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
  plan ENUM('free','starter','pro','agency','enterprise') NOT NULL DEFAULT 'free',
  owner_id INT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_workspaces_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS workspace_members (
  workspace_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  role ENUM('owner','admin','editor','viewer') NOT NULL DEFAULT 'editor',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (workspace_id, user_id),
  KEY ix_members_user (user_id),
  CONSTRAINT fk_members_ws FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  CONSTRAINT fk_members_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per connected social profile. Platform list is open-ended so new networks need no migration.
CREATE TABLE IF NOT EXISTS social_accounts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  workspace_id INT UNSIGNED NOT NULL,
  platform VARCHAR(32) NOT NULL,               -- instagram | facebook | linkedin | youtube | tiktok | x | ...
  external_id VARCHAR(64) NOT NULL,            -- platform user / page id
  username VARCHAR(120) NULL,
  display_name VARCHAR(190) NULL,
  avatar_url VARCHAR(1000) NULL,
  account_type VARCHAR(32) NULL,               -- BUSINESS | MEDIA_CREATOR ...
  access_token_enc TEXT NULL,                  -- AES-256-GCM, see utils/crypto.js
  token_expires_at DATETIME(3) NULL,
  scopes VARCHAR(500) NULL,
  status ENUM('active','expired','revoked','error') NOT NULL DEFAULT 'active',
  status_message VARCHAR(500) NULL,
  is_simulated TINYINT(1) NOT NULL DEFAULT 0,
  followers_count INT UNSIGNED NULL,
  following_count INT UNSIGNED NULL,
  media_count INT UNSIGNED NULL,
  last_synced_at DATETIME(3) NULL,
  connected_by INT UNSIGNED NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_accounts_ws_platform_ext (workspace_id, platform, external_id),
  KEY ix_accounts_expiry (status, token_expires_at),
  CONSTRAINT fk_accounts_ws FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  CONSTRAINT fk_accounts_user FOREIGN KEY (connected_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Daily follower / reach snapshots (platforms keep only short history, so we store our own).
CREATE TABLE IF NOT EXISTS account_snapshots (
  social_account_id INT UNSIGNED NOT NULL,
  snapshot_date DATE NOT NULL,
  followers_count INT UNSIGNED NULL,
  following_count INT UNSIGNED NULL,
  media_count INT UNSIGNED NULL,
  reach INT UNSIGNED NULL,
  profile_views INT UNSIGNED NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (social_account_id, snapshot_date),
  CONSTRAINT fk_snapshots_account FOREIGN KEY (social_account_id) REFERENCES social_accounts(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS oauth_states (
  state CHAR(43) PRIMARY KEY,
  workspace_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  platform VARCHAR(32) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  CONSTRAINT fk_oauth_ws FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS media_assets (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  workspace_id INT UNSIGNED NOT NULL,
  uploaded_by INT UNSIGNED NULL,
  original_name VARCHAR(255) NOT NULL,
  storage_key VARCHAR(255) NOT NULL,
  url VARCHAR(1000) NOT NULL,
  kind ENUM('image','video') NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  size_bytes BIGINT UNSIGNED NOT NULL,
  width INT UNSIGNED NULL,
  height INT UNSIGNED NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_media_ws (workspace_id, created_at),
  CONSTRAINT fk_media_ws FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  CONSTRAINT fk_media_user FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS posts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  workspace_id INT UNSIGNED NOT NULL,
  created_by INT UNSIGNED NULL,
  status ENUM('draft','scheduled','publishing','published','partially_published','failed','cancelled') NOT NULL DEFAULT 'draft',
  post_type ENUM('feed','carousel','reel','story') NOT NULL DEFAULT 'feed',
  caption TEXT NULL,
  first_comment TEXT NULL,
  scheduled_at DATETIME(3) NULL,               -- UTC publish time (the timer)
  timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
  published_at DATETIME(3) NULL,
  label VARCHAR(60) NULL,
  color VARCHAR(16) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY ix_posts_due (status, scheduled_at),
  KEY ix_posts_ws_sched (workspace_id, scheduled_at),
  CONSTRAINT fk_posts_ws FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  CONSTRAINT fk_posts_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS post_media (
  post_id INT UNSIGNED NOT NULL,
  media_id INT UNSIGNED NOT NULL,
  position TINYINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (post_id, media_id),
  CONSTRAINT fk_pm_post FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
  CONSTRAINT fk_pm_media FOREIGN KEY (media_id) REFERENCES media_assets(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per (post, social account). Each target publishes and retries on its own.
CREATE TABLE IF NOT EXISTS post_targets (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  post_id INT UNSIGNED NOT NULL,
  social_account_id INT UNSIGNED NOT NULL,
  status ENUM('pending','publishing','retrying','published','failed') NOT NULL DEFAULT 'pending',
  caption_override TEXT NULL,
  container_id VARCHAR(64) NULL,               -- Instagram media container, reused across retries
  platform_post_id VARCHAR(64) NULL,
  permalink VARCHAR(500) NULL,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  next_attempt_at DATETIME(3) NULL,
  last_error VARCHAR(1000) NULL,
  metrics JSON NULL,                           -- likes, comments, reach, saves, shares, views
  metrics_synced_at DATETIME(3) NULL,
  started_at DATETIME(3) NULL,
  published_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_targets_post_account (post_id, social_account_id),
  KEY ix_targets_retry (status, next_attempt_at),
  CONSTRAINT fk_targets_post FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
  CONSTRAINT fk_targets_account FOREIGN KEY (social_account_id) REFERENCES social_accounts(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Every call made while publishing: container, status check, publish, first comment.
CREATE TABLE IF NOT EXISTS publish_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  workspace_id INT UNSIGNED NOT NULL,
  post_id INT UNSIGNED NOT NULL,
  post_target_id INT UNSIGNED NULL,
  social_account_id INT UNSIGNED NULL,
  platform VARCHAR(32) NOT NULL,
  attempt TINYINT UNSIGNED NOT NULL DEFAULT 1,
  stage VARCHAR(40) NOT NULL,
  status ENUM('info','success','error') NOT NULL,
  http_status SMALLINT NULL,
  message VARCHAR(1000) NULL,
  response JSON NULL,
  duration_ms INT UNSIGNED NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_plogs_ws (workspace_id, created_at),
  KEY ix_plogs_post (post_id, created_at),
  CONSTRAINT fk_plogs_ws FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Append-only audit trail: who did what, when, from where.
CREATE TABLE IF NOT EXISTS activity_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  workspace_id INT UNSIGNED NULL,
  user_id INT UNSIGNED NULL,
  category ENUM('auth','post','account','media','workspace','system') NOT NULL,
  action VARCHAR(60) NOT NULL,
  entity_type VARCHAR(40) NULL,
  entity_id VARCHAR(64) NULL,
  summary VARCHAR(500) NULL,
  meta JSON NULL,
  ip VARCHAR(64) NULL,
  user_agent VARCHAR(400) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_alogs_ws (workspace_id, created_at),
  KEY ix_alogs_ws_cat (workspace_id, category, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- In-app notifications (publish failed, account disconnected, ...)
CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  workspace_id INT UNSIGNED NOT NULL,
  level ENUM('info','success','warning','error') NOT NULL DEFAULT 'info',
  title VARCHAR(190) NOT NULL,
  body VARCHAR(1000) NULL,
  link VARCHAR(300) NULL,
  read_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_notif_ws (workspace_id, created_at),
  CONSTRAINT fk_notif_ws FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
