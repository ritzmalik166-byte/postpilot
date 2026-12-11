import { query, one } from '../config/db.js';

/**
 * What each plan gets on the public API. This is the one place to change limits or pricing tiers.
 * perMinute: burst limit per key. perMonth: total requests per workspace per calendar month (UTC).
 */
export const API_LIMITS = {
  free: { perMinute: 0, perMonth: 0 }, // no API access: it comes with a paid plan
  starter: { perMinute: 60, perMonth: 10_000 },
  pro: { perMinute: 120, perMonth: 50_000 },
  agency: { perMinute: 300, perMonth: 250_000 },
  enterprise: { perMinute: 600, perMonth: 1_000_000 },
};
export const apiLimits = (plan) => API_LIMITS[plan] || API_LIMITS.free;
export const hasApiAccess = (plan) => apiLimits(plan).perMonth > 0;

/** Requests this workspace has made this calendar month (UTC), across all its API keys. */
export async function monthUsage(workspaceId) {
  const row = await one(
    "SELECT COALESCE(SUM(requests), 0) AS n FROM api_usage WHERE workspace_id = ? AND day >= DATE_FORMAT(UTC_DATE(), '%Y-%m-01')", [workspaceId]);
  return Number(row.n);
}

export function recordRequest(keyId, workspaceId) {
  return query(
    'INSERT INTO api_usage (api_key_id, workspace_id, day, requests) VALUES (?, ?, UTC_DATE(), 1) ON DUPLICATE KEY UPDATE requests = requests + 1',
    [keyId, workspaceId]);
}

/** First moment of next month (UTC), when the monthly quota starts again. */
export function quotaResetsAt(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}
