interface RateLimitEntry {
  timestamps: number[];
}

const buckets = new Map<string, RateLimitEntry>();
const MAX_BUCKETS = 2000;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Sliding-window in-memory rate limiter for the chatbot BFF endpoint.
 */
export function checkRateLimit(
  key: string,
  options?: { limit?: number; windowMs?: number; now?: number }
): RateLimitResult {
  const limit = options?.limit ?? 20;
  const windowMs = options?.windowMs ?? 60_000;
  const now = options?.now ?? Date.now();
  const windowStart = now - windowMs;

  if (buckets.size > MAX_BUCKETS) {
    // Evict stale entries to prevent unbounded memory growth
    for (const [k, entry] of buckets.entries()) {
      const recent = entry.timestamps.filter((ts) => ts > windowStart);
      if (recent.length === 0) {
        buckets.delete(k);
      } else {
        entry.timestamps = recent;
      }
    }
  }

  const existing = buckets.get(key) ?? { timestamps: [] };
  existing.timestamps = existing.timestamps.filter((ts) => ts > windowStart);

  if (existing.timestamps.length >= limit) {
    const oldest = existing.timestamps[0] ?? now;
    const retryAfterMs = Math.max(1000, oldest + windowMs - now);
    buckets.set(key, existing);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    };
  }

  existing.timestamps.push(now);
  buckets.set(key, existing);

  return {
    allowed: true,
    remaining: Math.max(0, limit - existing.timestamps.length),
    retryAfterSeconds: 0,
  };
}
