-- Profile photos in the inbox, and posts whose comments should stay out of it.

-- Commenter / sender photo where Meta shares one (Facebook comments, Messenger and Instagram DMs).
-- Instagram does not share commenters' photos; those show initials.
ALTER TABLE inbox_threads ADD COLUMN participant_avatar VARCHAR(1000) NULL AFTER participant_name;
ALTER TABLE inbox_messages ADD COLUMN author_avatar VARCHAR(1000) NULL AFTER author_name;

-- A post deleted in PostPilot: its comment threads are removed and are not pulled back in by sync or webhooks.
CREATE TABLE IF NOT EXISTS inbox_dismissed_posts (
  social_account_id INT UNSIGNED NOT NULL,
  post_external_id VARCHAR(128) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (social_account_id, post_external_id),
  CONSTRAINT fk_dismissed_account FOREIGN KEY (social_account_id) REFERENCES social_accounts(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
