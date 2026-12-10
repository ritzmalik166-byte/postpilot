-- Facebook Pages, and the inbox (comments + direct messages for Facebook and Instagram).

-- Instagram accounts connected through Facebook belong to a Page; Messenger and Instagram DMs are sent with the Page's token.
-- For platform = 'facebook' the Page id is external_id and page_id repeats it.
ALTER TABLE social_accounts
  ADD COLUMN page_id VARCHAR(64) NULL AFTER external_id,
  ADD COLUMN page_token_enc TEXT NULL AFTER refresh_token_enc,     -- AES-256-GCM, see utils/crypto.js
  ADD KEY ix_accounts_platform_ext (platform, external_id);

-- One thread per top-level comment, or per person who messaged the Page / Instagram account.
CREATE TABLE IF NOT EXISTS inbox_threads (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  workspace_id INT UNSIGNED NOT NULL,
  social_account_id INT UNSIGNED NOT NULL,
  kind ENUM('comment','dm') NOT NULL,
  external_id VARCHAR(128) NOT NULL,           -- comment: top-level comment id; dm: the person's page-scoped / Instagram-scoped id
  participant_id VARCHAR(64) NULL,
  participant_name VARCHAR(190) NULL,
  post_external_id VARCHAR(128) NULL,          -- comment threads: the post or media commented on
  post_snippet VARCHAR(300) NULL,
  post_permalink VARCHAR(500) NULL,
  last_text VARCHAR(500) NULL,
  last_at DATETIME(3) NULL,
  last_inbound_at DATETIME(3) NULL,            -- DMs can only be answered within 24 hours of this
  unread TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_threads (social_account_id, kind, external_id),
  KEY ix_threads_ws (workspace_id, last_at),
  CONSTRAINT fk_threads_ws FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  CONSTRAINT fk_threads_account FOREIGN KEY (social_account_id) REFERENCES social_accounts(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inbox_messages (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  thread_id BIGINT UNSIGNED NOT NULL,
  external_id VARCHAR(255) NOT NULL,           -- comment id or message id (Messenger message ids are long)
  direction ENUM('in','out') NOT NULL,
  author_name VARCHAR(190) NULL,
  body TEXT NULL,
  sent_at DATETIME(3) NOT NULL,
  sent_by INT UNSIGNED NULL,                   -- the PostPilot user who replied
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_messages (thread_id, external_id),
  KEY ix_messages_thread (thread_id, sent_at),
  CONSTRAINT fk_messages_thread FOREIGN KEY (thread_id) REFERENCES inbox_threads(id) ON DELETE CASCADE,
  CONSTRAINT fk_messages_user FOREIGN KEY (sent_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE activity_logs
  MODIFY category ENUM('auth','post','account','media','workspace','integration','system','admin','inbox') NOT NULL;
