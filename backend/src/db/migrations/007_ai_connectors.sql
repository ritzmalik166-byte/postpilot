-- AI connector links work with any MCP client (ChatGPT, Claude, Lovable, Cursor, ...), not only ChatGPT.

ALTER TABLE api_keys
  ADD COLUMN client VARCHAR(32) NULL AFTER name,               -- tool slug: picked when the link is made, corrected when the tool connects
  ADD COLUMN client_name VARCHAR(80) NULL AFTER client,        -- the name the tool reported when it connected (MCP clientInfo.name)
  ADD COLUMN connected_at DATETIME(3) NULL AFTER can_schedule; -- last MCP handshake

-- Every link made so far was a ChatGPT link.
UPDATE api_keys SET client = 'chatgpt', connected_at = last_used_at;

ALTER TABLE posts
  MODIFY source ENUM('app','chatgpt','drive','ai') NOT NULL DEFAULT 'app';  -- 'ai' = any connector tool other than ChatGPT
