-- LinkedIn: one sign-in can manage several Company Pages plus the member's own profile.
-- After sign-in the person picks which of them to add; the token waits here (encrypted) until they do.
CREATE TABLE IF NOT EXISTS oauth_pending (
  id CHAR(43) PRIMARY KEY,
  workspace_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  platform VARCHAR(32) NOT NULL,
  payload_enc MEDIUMTEXT NOT NULL,             -- AES-256-GCM JSON: tokens + the profiles/pages to choose from
  expires_at DATETIME(3) NOT NULL,
  KEY ix_pending_expiry (expires_at),
  CONSTRAINT fk_pending_ws FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- LinkedIn post and video URNs are longer than Instagram ids.
ALTER TABLE post_targets
  MODIFY container_id VARCHAR(128) NULL,
  MODIFY platform_post_id VARCHAR(128) NULL;
