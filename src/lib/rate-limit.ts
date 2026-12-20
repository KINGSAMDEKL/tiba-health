/**
 * Layer: Core helper — server-only rate limiter
 * Purpose: Small in-memory fixed-window rate limiter for public entry points (login, booking) plus a best-effort client IP helper.
 * Rules: server-only: reads request headers via next/headers; state is per server instance (not shared across instances); no SQL, no React.
 * Used by: login/booking server actions and the audit IP helper in repositories.
 */

// Small in-memory fixed-window rate limiter for public entry points (login,
// booking). It lives per server instance: on a single Node/Docker process it
// enforces a real limit; on serverless/multi-instance deployments it bounds
// abuse per instance — pair it with a shared store (Redis/Upstash) for global
// limits.

import { headers } from "next/headers";

// --- Fixed-window store ---

// One counter window per key; resetAt is a UTC epoch millisecond timestamp.
type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;

/** Outcome of a rate-limit check: whether the request may proceed and how long to wait when blocked. */
export type RateLimitResult = { allowed: boolean; retryAfterSeconds: number };

/**
 * Consumes one token for `key` in a fixed window of `windowMs`. Creates or
 * resets the bucket when absent/expired; denies once `limit` calls are reached
 * and reports the seconds until the window resets. `now` is injectable for tests.
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): RateLimitResult {
  if (buckets.size >= MAX_BUCKETS) prune(now);

  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (bucket.count >= limit) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }

  bucket.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

/** Removes a bucket immediately (e.g. after a successful login or action). */
export function resetRateLimit(key: string): void {
  buckets.delete(key);
}

// Drops expired buckets first; if still at capacity, evicts the oldest entries
// to keep the in-memory map bounded.
function prune(now: number): void {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
  if (buckets.size >= MAX_BUCKETS) {
    const excess = buckets.size - MAX_BUCKETS + 1;
    let removed = 0;
    for (const key of buckets.keys()) {
      buckets.delete(key);
      if (++removed >= excess) break;
    }
  }
}

// --- Client address helper ---

/**
 * Best-effort client address: first entry of x-forwarded-for, then x-real-ip,
 * falling back to "unknown". Hosting platforms set x-forwarded-for; on a bare
 * server this header is client-controlled, which is why the limiter is a
 * defence-in-depth layer rather than the only control.
 */
export async function clientIp(): Promise<string> {
  const store = await headers();
  const forwarded = store.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return store.get("x-real-ip")?.trim() || "unknown";
}
