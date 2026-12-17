-- Comment threads can be hidden on Facebook / Instagram from the inbox (pages_manage_engagement, instagram_manage_comments).
ALTER TABLE inbox_threads ADD COLUMN is_hidden TINYINT(1) NOT NULL DEFAULT 0 AFTER unread;
