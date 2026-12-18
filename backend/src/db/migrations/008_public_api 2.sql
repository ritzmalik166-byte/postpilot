-- Public REST API (/api/v1): keys for developers, separate from AI connector links, with usage counted per day.

ALTER TABLE api_keys
  ADD COLUMN kind ENUM('connector','api') NOT NULL DEFAULT 'connector' AFTER name;  -- connector = MCP link, api = REST API key

ALTER TABLE posts
  MODIFY source ENUM('app','chatgpt','drive','ai','api') NOT NULL DEFAULT 'app';     -- 'api' = created through the public REST API

-- One row per key per day. Monthly quotas and any future billing are read from here.
CREATE TABLE IF NOT EXISTS api_usage (
  api_key_id INT UNSIGNED NOT NULL,
  workspace_id INT UNSIGNED NOT NULL,
  day DATE NOT NULL,
  requests INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (api_key_id, day),
  KEY ix_api_usage_ws (workspace_id, day),
  CONSTRAINT fk_api_usage_key FOREIGN KEY (api_key_id) REFERENCES api_keys(id) ON DELETE CASCADE,
  CONSTRAINT fk_api_usage_ws FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
