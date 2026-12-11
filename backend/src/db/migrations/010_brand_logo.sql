-- A brand (workspace) can carry its own logo, shown in the brand switcher, sidebar and brand settings.
ALTER TABLE workspaces
  ADD COLUMN logo_url VARCHAR(1000) NULL AFTER name;
