-- Profile setup (asked right after sign-up, editable later under My profile).
ALTER TABLE users
  ADD COLUMN job_title VARCHAR(120) NULL AFTER name,
  ADD COLUMN company VARCHAR(160) NULL AFTER job_title,
  ADD COLUMN use_case ENUM('agency','brand','creator','freelancer','other') NULL AFTER company,
  ADD COLUMN team_size ENUM('1','2-5','6-20','21-50','50+') NULL AFTER use_case,
  ADD COLUMN onboarded_at DATETIME(3) NULL AFTER last_login_at;

-- Everyone who already has an account counts as set up; only new sign-ups see the setup step.
UPDATE users SET onboarded_at = created_at WHERE onboarded_at IS NULL;
