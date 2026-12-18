import dotenv from 'dotenv';
import { z } from 'zod';

// Local settings live in .env.local (git-ignored); servers use .env. The first file to set a value wins.
dotenv.config({ path: ['.env.local', '.env'], quiet: true });

const bool = (d) => z.string().optional().transform((v) => (v === undefined || v === '' ? d : ['1', 'true', 'yes'].includes(v.toLowerCase())));
const int = (d) => z.string().optional().transform((v) => (v === undefined || v === '' ? d : parseInt(v, 10)));

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: int(4100),
  APP_URL: z.string().default('http://localhost:3100'),
  CORS_ORIGINS: z.string().default('http://localhost:3100'),
  TRUST_PROXY: int(1),
  LOG_LEVEL: z.string().default('info'),

  DB_HOST: z.string(),
  DB_PORT: int(3306),
  DB_NAME: z.string(),
  DB_USER: z.string(),
  DB_PASSWORD: z.string(),
  DB_SSL: bool(false),
  DB_SSL_CA: z.string().optional(),
  DB_POOL_SIZE: int(10),

  REDIS_URL: z.string().optional(),
  SCHEDULER_SWEEP_SECONDS: int(15),
  // While someone has the inbox open, pull new / removed comments and messages from Meta this often (live sockets).
  INBOX_LIVE_SYNC_SECONDS: int(30),
  PUBLISH_MAX_ATTEMPTS: int(4),

  SESSION_COOKIE_NAME: z.string().default('pp_sid'),
  SESSION_TTL_DAYS: int(30),
  COOKIE_SECURE: bool(false),
  COOKIE_DOMAIN: z.string().optional(),
  APP_ENCRYPTION_KEY: z.string().min(32, 'APP_ENCRYPTION_KEY must be at least 32 chars'),

  STORAGE_DIR: z.string().default('storage/uploads'),
  PUBLIC_MEDIA_URL: z.string().default('http://localhost:4100/media'),
  MAX_UPLOAD_MB: int(100),

  INSTAGRAM_APP_ID: z.string().optional(),
  INSTAGRAM_APP_SECRET: z.string().optional(),
  // Facebook Login for Business configuration (Meta app -> Instagram API -> API setup with Unified login)
  INSTAGRAM_CONFIG_ID: z.string().optional(),
  // Instagram Login (sign in with Instagram username/password, no Facebook Page): from Meta app > Instagram > API setup with Instagram login
  INSTAGRAM_LOGIN_APP_ID: z.string().optional(),
  INSTAGRAM_LOGIN_APP_SECRET: z.string().optional(),
  INSTAGRAM_REDIRECT_URI: z.string().default('http://localhost:3100/api/accounts/instagram/callback'),
  INSTAGRAM_API_VERSION: z.string().default('v23.0'),
  INSTAGRAM_SIMULATOR: bool(false),
  // Meta webhooks (new comments and messages for the inbox). Callback URL: {APP_URL}/api/webhooks/meta
  META_WEBHOOK_VERIFY_TOKEN: z.string().optional(),

  // Meta App Review: one account that signs in with a fixed code instead of an SMS (the reviewer cannot receive SMS).
  REVIEW_LOGIN_EMAIL: z.string().optional(),
  REVIEW_LOGIN_CODE: z.string().optional(),
  // Optional last day the fixed code works (YYYY-MM-DD). Empty = until the two settings above are removed.
  REVIEW_LOGIN_UNTIL: z.string().optional(),

  // Google (YouTube upload + Drive read) — one OAuth client for both
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_REDIRECT_URI: z.string().default('http://localhost:3100/api/accounts/youtube/callback'),
  YOUTUBE_SIMULATOR: bool(false),
  DRIVE_SCAN_MINUTES: int(10),

  // Razorpay (paid plans). Plans & billing shows "payments not set up" until KEY_ID and KEY_SECRET are set.
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(), // same value as in Razorpay Dashboard → Webhooks

  // LinkedIn app (linkedin.com/developers): Company Pages need the Community Management API product.
  LINKEDIN_CLIENT_ID: z.string().optional(),
  LINKEDIN_CLIENT_SECRET: z.string().optional(),
  LINKEDIN_REDIRECT_URI: z.string().default('http://localhost:3100/api/accounts/linkedin/callback'),
  // Space-separated. Must match the products enabled on the LinkedIn app (see docs/YouTube-LinkedIn-Setup.md).
  LINKEDIN_SCOPES: z.string().default('r_basicprofile w_member_social rw_organization_admin w_organization_social r_organization_social'),
  LINKEDIN_API_VERSION: z.string().default('202610'),
  LINKEDIN_SIMULATOR: bool(false),

  // Public base URL of this API, used to build ChatGPT connector links ({PUBLIC_API_URL}/mcp/<key>)
  PUBLIC_API_URL: z.string().default('http://localhost:4100'),
  MCP_MAX_DOWNLOAD_MB: int(50),

  // SMS OTP (same gateway as the RMW website). {otp}, {#num#} or {#var#} in the template is replaced with the code.
  SMS_API_URL: z.string().optional(),
  SMS_API_KEY: z.string().optional(),
  SMS_SENDER_ID: z.string().optional(),
  SMS_OTP_TEMPLATE: z.string().default("{#num#} is your verification code. Don't share your code with anyone. Team CONTENAISSANCE"),
  SMS_TEMPLATE_ID: z.string().optional(),
  OTP_SECRET: z.string().optional(),
  // Development only: print OTPs to the API log instead of sending SMS when the gateway is not configured.
  OTP_DEV_LOG: bool(false),
  // Comma-separated emails that are always platform admins (they can open /admin).
  ADMIN_EMAILS: z.string().default(''),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === 'production';

if (isProd && (env.INSTAGRAM_SIMULATOR || env.YOUTUBE_SIMULATOR || env.LINKEDIN_SIMULATOR)) {
  console.error('INSTAGRAM_SIMULATOR, YOUTUBE_SIMULATOR and LINKEDIN_SIMULATOR must be false in production.');
  process.exit(1);
}

if (isProd && env.OTP_DEV_LOG) {
  console.error('OTP_DEV_LOG must be false in production.');
  process.exit(1);
}
if (isProd && (!env.OTP_SECRET || env.OTP_SECRET.length < 16)) {
  console.error('OTP_SECRET (16+ random characters) is required in production.');
  process.exit(1);
}

if (env.REVIEW_LOGIN_EMAIL && !/^\d{6}$/.test(env.REVIEW_LOGIN_CODE || '')) {
  console.error('REVIEW_LOGIN_CODE must be exactly 6 digits when REVIEW_LOGIN_EMAIL is set.');
  process.exit(1);
}

/** True for the single App Review account while its fixed sign-in code is switched on. */
export function isReviewLogin(email) {
  if (!env.REVIEW_LOGIN_EMAIL || !env.REVIEW_LOGIN_CODE || !email) return false;
  if (String(email).trim().toLowerCase() !== env.REVIEW_LOGIN_EMAIL.trim().toLowerCase()) return false;
  if (env.REVIEW_LOGIN_UNTIL && Date.now() > new Date(`${env.REVIEW_LOGIN_UNTIL}T23:59:59Z`).getTime()) return false;
  return true;
}

export const smsConfigured = Boolean(env.SMS_API_URL && env.SMS_API_KEY && env.SMS_SENDER_ID);
export const adminEmails = new Set(env.ADMIN_EMAILS.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean));
export const instagramConfigured = Boolean(env.INSTAGRAM_APP_ID && env.INSTAGRAM_APP_SECRET && env.INSTAGRAM_CONFIG_ID);
export const instagramLoginConfigured = Boolean(env.INSTAGRAM_LOGIN_APP_ID && env.INSTAGRAM_LOGIN_APP_SECRET);
export const googleConfigured = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
export const linkedinConfigured = Boolean(env.LINKEDIN_CLIENT_ID && env.LINKEDIN_CLIENT_SECRET);
