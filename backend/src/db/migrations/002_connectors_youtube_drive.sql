-- ChatGPT connector (MCP), YouTube publishing and Google Drive imports.

ALTER TABLE posts
  MODIFY post_type ENUM('feed','carousel','reel','story','video') NOT NULL DEFAULT 'feed',
  ADD COLUMN title VARCHAR(100) NULL AFTER post_type,                 -- YouTube video title
  ADD COLUMN options JSON NULL AFTER first_comment,                    -- YouTube: privacy, tags, categoryId, madeForKids
  ADD COLUMN run_at DATETIME(3) NULL AFTER scheduled_at,               -- when the worker starts (YouTube uploads ahead of time)
  ADD COLUMN source ENUM('app','chatgpt','drive') NOT NULL DEFAULT 'app' AFTER color,
  ADD COLUMN external_ref VARCHAR(190) NULL AFTER source,
  ADD KEY ix_posts_run (status, run_at);

UPDATE posts SET run_at = scheduled_at;

ALTER TABLE social_accounts
  ADD COLUMN refresh_token_enc TEXT NULL AFTER access_token_enc;      -- Google: access tokens last 1 hour

ALTER TABLE media_assets
  MODIFY storage_key VARCHAR(255) NULL,
  ADD COLUMN source ENUM('upload','url','drive') NOT NULL DEFAULT 'upload' AFTER uploaded_by,
  ADD COLUMN drive_file_id VARCHAR(128) NULL AFTER source,
  ADD COLUMN drive_account_id INT UNSIGNED NULL AFTER drive_file_id,  -- whose Google token can read the file
  ADD COLUMN thumbnail_url VARCHAR(1000) NULL AFTER url,
  ADD COLUMN duration_ms INT UNSIGNED NULL AFTER height,
  ADD UNIQUE KEY uq_media_ws_drive (workspace_id, drive_file_id);

ALTER TABLE activity_logs
  MODIFY category ENUM('auth','post','account','media','workspace','integration','system') NOT NULL;

-- Connector keys (ChatGPT and other MCP clients). Only the sha256 of the key is stored.
CREATE TABLE IF NOT EXISTS api_keys (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  workspace_id INT UNSIGNED NOT NULL,
  created_by INT UNSIGNED NULL,
  name VARCHAR(80) NOT NULL,
  key_hash CHAR(64) NOT NULL,
  key_prefix VARCHAR(16) NOT NULL,
  can_schedule TINYINT(1) NOT NULL DEFAULT 1,
  last_used_at DATETIME(3) NULL,
  revoked_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_api_keys_hash (key_hash),
  KEY ix_api_keys_ws (workspace_id),
  CONSTRAINT fk_api_keys_ws FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  CONSTRAINT fk_api_keys_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A Google Drive folder watched for videos to publish on a YouTube channel.
CREATE TABLE IF NOT EXISTS drive_sources (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  workspace_id INT UNSIGNED NOT NULL,
  social_account_id INT UNSIGNED NOT NULL,
  folder_id VARCHAR(128) NOT NULL,
  folder_name VARCHAR(255) NULL,
  default_time CHAR(5) NOT NULL DEFAULT '18:00',                      -- used when the file gives a date without a time
  privacy ENUM('public','unlisted','private') NOT NULL DEFAULT 'public',
  enabled TINYINT(1) NOT NULL DEFAULT 1,
  last_scanned_at DATETIME(3) NULL,
  last_result JSON NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_drive_sources (workspace_id, social_account_id, folder_id),
  CONSTRAINT fk_drive_sources_ws FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  CONSTRAINT fk_drive_sources_account FOREIGN KEY (social_account_id) REFERENCES social_accounts(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per Drive file ever imported, so a deleted post is not re-imported on the next scan.
CREATE TABLE IF NOT EXISTS drive_imports (
  drive_source_id INT UNSIGNED NOT NULL,
  drive_file_id VARCHAR(128) NOT NULL,
  post_id INT UNSIGNED NULL,
  file_name VARCHAR(255) NULL,
  outcome ENUM('scheduled','draft','skipped') NOT NULL,
  reason VARCHAR(300) NULL,
  imported_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (drive_source_id, drive_file_id),
  CONSTRAINT fk_drive_imports_source FOREIGN KEY (drive_source_id) REFERENCES drive_sources(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
