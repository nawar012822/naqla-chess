import { RateLimiter, limiterKey, ruleForPath } from "../../src/lib/ratelimit.ts";

/**
 * Runs before every /api/* function on Cloudflare Pages: caps requests per client and path, and
 * refuses oversized bodies before any provider or database call is made.
 *
 * A signed-in request is counted against that person; everything else is counted against the
 * client address. The numeric limits are unchanged. This exists because the limits are per
 * client: a room of people behind one office address used to share a single bucket, so the fourth
 * simultaneous game in the building started getting refusals from a limit meant for one client.
 *
 * The user id comes only from a token Supabase itself accepted. A missing, expired or junk token
 * falls back to the address, so nobody can farm fresh buckets by sending nonsense. Verification
 * results are cached per isolate for a minute so this costs one auth call per person per minute,
 * not one per move.
 */

type PagesContext = { request: Request; env: Record<string, string | undefined>; next: () => Promise<Response> };

const limiter = new RateLimiter();
const MAX_BODY_BYTES = 64 * 1024;
const TOKEN_TTL_MS = 60_000;
const MAX_CACHED_TOKENS = 2000;
const verified = new Map<string, { userId: string | null; expiresAt: number }>();

async function verifiedUserId(request: Request, env: Record<string, string | undefined>): Promise<string | null> {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  if (!match) return null;
  const token = match[1];
  const now = Date.now();
  const cached = verified.get(token);
  if (cached && cached.expiresAt > now) return cached.userId;

  const url = (env.SUPABASE_URL ?? "").replace(/\/+$/, "");
  const key = env.SUPABASE_ANON_KEY ?? "";
  if (!url || !key) return null;

  let userId: string | null = null;
  try {
    const response = await fetch(`${url}/auth/v1/user`, {
      headers: { apikey: key, Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(3000),
    });
    if (response.ok) {
      const body = (await response.json()) as { id?: string };
      userId = typeof body?.id === "string" ? body.id : null;
    }
  } catch {
    userId = null;
  }

  if (verified.size >= MAX_CACHED_TOKENS) verified.clear();
  verified.set(token, { userId, expiresAt: now + TOKEN_TTL_MS });
  return userId;
}

function json(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra },
  });
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request } = context;
  if (request.method === "OPTIONS" || request.method === "HEAD") return context.next();

  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > MAX_BODY_BYTES) return json(413, { error: "payload-too-large" });

  const url = new URL(request.url);
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  const userId = await verifiedUserId(request, context.env ?? {});
  const decision = limiter.check(limiterKey(url.pathname, { ip, userId }), ruleForPath(url.pathname));
  if (!decision.allowed) {
    return json(429, { error: "rate-limited" }, { "Retry-After": String(decision.retryAfterSeconds) });
  }
  return context.next();
}
