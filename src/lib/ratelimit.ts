/**
 * A small sliding-window rate limiter for the API endpoints.
 *
 * It keeps counters in memory, so on Cloudflare Pages each isolate counts on its own. That is a
 * best-effort brake against bursts and scripted abuse, not an exact global quota. Sign-in and
 * sign-up limits live in Supabase Auth and are enforced there for every client.
 */

export type RateRule = { limit: number; windowMs: number };

export type RateDecision = { allowed: boolean; remaining: number; retryAfterSeconds: number };

export class RateLimiter {
  private hits = new Map<string, number[]>();
  private lastSweep = 0;
  private maxKeys: number;

  constructor(maxKeys = 5000) {
    this.maxKeys = maxKeys;
  }

  check(key: string, rule: RateRule, now: number = Date.now()): RateDecision {
    this.sweep(now, rule.windowMs);
    const cutoff = now - rule.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((t) => t > cutoff);
    if (recent.length >= rule.limit) {
      this.hits.set(key, recent);
      const retry = Math.max(1, Math.ceil((recent[0] + rule.windowMs - now) / 1000));
      return { allowed: false, remaining: 0, retryAfterSeconds: retry };
    }
    recent.push(now);
    this.hits.set(key, recent);
    return { allowed: true, remaining: rule.limit - recent.length, retryAfterSeconds: 0 };
  }

  private sweep(now: number, windowMs: number) {
    if (now - this.lastSweep < windowMs && this.hits.size < this.maxKeys) return;
    this.lastSweep = now;
    for (const [key, times] of this.hits) {
      if (!times.some((t) => t > now - windowMs)) this.hits.delete(key);
    }
    if (this.hits.size >= this.maxKeys) this.hits.clear();
  }
}

/** Per-path rules for POST endpoints. Paths not listed fall back to the default rule. */
export const API_RULES: Record<string, RateRule> = {
  "/api/coach": { limit: 20, windowMs: 60_000 },
  "/api/move": { limit: 120, windowMs: 60_000 },
  "/api/push": { limit: 60, windowMs: 60_000 },
};
export const DEFAULT_API_RULE: RateRule = { limit: 60, windowMs: 60_000 };

export function ruleForPath(pathname: string): RateRule {
  return API_RULES[pathname.replace(/\/+$/, "")] ?? DEFAULT_API_RULE;
}

/**
 * Who a request is counted against.
 *
 * A signed-in request is counted against that person, so many people in one building (one
 * client address) no longer share a single bucket: without this, the fourth simultaneous game in
 * an office started getting refusals from a limit meant for one client. Everything else - signed
 * out, no token, or a token that could not be verified - is counted against the address, which is
 * what stops a script from farming fresh buckets by sending junk tokens.
 *
 * The numeric limits are unchanged; only the key changes.
 */
export function limiterKey(pathname: string, who: { ip: string; userId?: string | null }): string {
  const path = pathname.replace(/\/+$/, "");
  return who.userId ? `user:${who.userId}|${path}` : `ip:${who.ip}|${path}`;
}
