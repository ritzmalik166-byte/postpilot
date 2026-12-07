-- Creates (or resets) the PostPilot admin console account and makes it a super admin.
-- Run once against the PostPilot database:  mysql -u <user> -p <database> < sql/create_admin.sql
--
--   Email:    admin@postpilot.app
--   Password: PP-Admin-e4b74479   (bcrypt hash below; change it after first sign-in)
--
-- Sign-in also needs an SMS code. The first time, the console asks for a mobile number to send it to.

INSERT INTO users (name, email, password_hash, timezone, is_active, is_superadmin, onboarded_at)
VALUES ('PostPilot Admin', 'admin@postpilot.app',
        '$2a$12$Tg.IAgMJwgRwcoXleBl3gOMO8UQGk1wEtldKU73cngvJ2EcSBeKVW',
        'Asia/Kolkata', 1, 1, NOW(3))
ON DUPLICATE KEY UPDATE
  password_hash = VALUES(password_hash),
  is_active = 1,
  is_superadmin = 1;

-- Make any other existing account a super admin:
-- UPDATE users SET is_superadmin = 1 WHERE email = 'someone@example.com';
