import { RateLimiter, ruleForPath } from "../../src/lib/ratelimit.ts";

/**
 * Runs before every /api/* function on Cloudflare Pages: caps requests per client address and
 * path, and refuses oversized bodies before any provider or database call is made.
 */

type PagesContext = { request: Request; next: () => Promise<Response> };

const limiter = new RateLimiter();
const MAX_BODY_BYTES = 64 * 1024;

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
  const decision = limiter.check(`${ip}|${url.pathname}`, ruleForPath(url.pathname));
  if (!decision.allowed) {
    return json(429, { error: "rate-limited" }, { "Retry-After": String(decision.retryAfterSeconds) });
  }
  return context.next();
}
