import { createClient } from "@supabase/supabase-js";
import {
  buildExplanationPrompt,
  clampExplanation,
  classifyStatus,
  providerChain,
  PROVIDER_ORDER,
  type CoachEnv,
  type CoachFailure,
  type CoachFacts,
  type CoachLocale,
} from "./providers.ts";

/**
 * POST /api/coach  { facts: CoachFacts }
 *
 * The coach's explanation endpoint, shared by every host that runs it (Vercel functions and
 * Cloudflare Pages functions), the same way the game endpoint is shared.
 *
 * What it is allowed to do: turn engine facts the browser already computed into a short
 * explanation. What it must never do: decide legality, decide the evaluation, or invent moves.
 * The prompt says so, and the request body only carries facts the engine produced.
 *
 * Keys live in the host environment only. When no provider has a key the endpoint answers 503
 * with a reason the UI shows as "engine analysis only"; the review itself never depends on it.
 */

export type CoachServerEnv = CoachEnv & {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  COACH_TIMEOUT_MS?: string;
};

export type CoachServerRequest = {
  method: string;
  authorization: string | null;
  body: unknown;
  env: CoachServerEnv;
  /** Injectable for tests; defaults to the platform fetch. */
  fetchImpl?: typeof fetch;
};

export type CoachServerResponse = { status: number; body: Record<string, unknown> };

/** Per-instance guard so one account cannot drain a free tier in a loop. */
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 10;
const recent = new Map<string, number[]>();

function withinRateLimit(userId: string, now = Date.now()): boolean {
  const hits = (recent.get(userId) ?? []).filter((at) => now - at < RATE_WINDOW_MS);
  if (hits.length >= RATE_MAX) {
    recent.set(userId, hits);
    return false;
  }
  hits.push(now);
  recent.set(userId, hits);
  return true;
}

/** Tests and long-lived servers should not leak memory through this map. */
export function resetCoachRateLimit(): void {
  recent.clear();
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function str(value: unknown, max = 200): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

const FEN_SHAPE = /^[rnbqkpRNBQKP1-8/]+ [wb] /;

function readFacts(body: unknown): CoachFacts | null {
  const source = (typeof body === "object" && body !== null ? (body as Record<string, unknown>).facts : null) ?? body;
  if (typeof source !== "object" || source === null) return null;
  const raw = source as Record<string, unknown>;
  const fen = str(raw.fen, 120);
  if (!FEN_SHAPE.test(fen)) return null;
  const side = raw.side === "b" ? "b" : raw.side === "w" ? "w" : null;
  if (!side) return null;
  const playedSan = str(raw.playedSan, 20);
  if (!playedSan) return null;
  const locale: CoachLocale = raw.locale === "en" ? "en" : "ar-EG";
  const moveNumber = Number(raw.moveNumber);
  const lossCp = raw.lossCp === null || raw.lossCp === undefined ? null : Number(raw.lossCp);
  const phase = raw.phase === "opening" || raw.phase === "middlegame" || raw.phase === "endgame" ? raw.phase : undefined;
  return {
    fen,
    side,
    moveNumber: Number.isFinite(moveNumber) && moveNumber > 0 ? Math.floor(moveNumber) : 1,
    playedSan,
    bestSan: str(raw.bestSan, 20) || undefined,
    lossCp: lossCp !== null && Number.isFinite(lossCp) ? Math.max(0, lossCp) : null,
    mateLoss: raw.mateLoss === true,
    category: str(raw.category, 20) || undefined,
    phase,
    locale,
  };
}

export async function handleCoachRequest(request: CoachServerRequest): Promise<CoachServerResponse> {
  if (request.method !== "POST") return { status: 405, body: { error: "method-not-allowed" } };

  const url = (request.env.SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const anonKey = (request.env.SUPABASE_ANON_KEY ?? "").trim();
  if (!url || !anonKey) return { status: 500, body: { error: "server-not-configured" } };

  const header = String(request.authorization ?? "");
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return { status: 401, body: { error: "not-signed-in" } };

  const doFetch = request.fetchImpl ?? fetch;
  const asUser = createClient(url, anonKey, {
    global: { headers: { Authorization: "Bearer " + token }, fetch: doFetch },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let userId = "";
  try {
    const { data, error } = await asUser.auth.getUser(token);
    if (error || !data?.user) return { status: 401, body: { error: "not-signed-in" } };
    userId = data.user.id;
  } catch {
    return { status: 401, body: { error: "not-signed-in" } };
  }

  const facts = readFacts(typeof request.body === "string" ? safeJson(request.body) : request.body);
  if (!facts) return { status: 400, body: { error: "bad-facts" } };

  const chain = providerChain(request.env);
  if (chain.length === 0) {
    return {
      status: 503,
      body: {
        error: "no-provider",
        providers: PROVIDER_ORDER,
        message: "No explanation provider is configured yet. The engine review works without one.",
      },
    };
  }

  if (!withinRateLimit(userId)) {
    return { status: 429, body: { error: "rate-limited", message: "Too many explanation requests. Try again in a few minutes." } };
  }

  const timeoutMs = Math.min(30000, Math.max(3000, Number(request.env.COACH_TIMEOUT_MS) || 12000));
  const prompt = buildExplanationPrompt(facts);
  const tried: { provider: string; reason: CoachFailure }[] = [];

  for (const provider of chain) {
    let request_: { url: string; headers: Record<string, string>; body: unknown };
    try {
      request_ = provider.build(prompt);
    } catch {
      tried.push({ provider: provider.id, reason: "bad-request" });
      continue;
    }
    try {
      const response = await doFetch(request_.url, {
        method: "POST",
        headers: request_.headers,
        body: JSON.stringify(request_.body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) {
        tried.push({ provider: provider.id, reason: classifyStatus(response.status) });
        continue;
      }
      const json: unknown = await response.json();
      const text = provider.parse(json);
      if (!text) {
        tried.push({ provider: provider.id, reason: "bad-response" });
        continue;
      }
      return {
        status: 200,
        body: { text: clampExplanation(text), provider: provider.id, label: provider.label, model: provider.model },
      };
    } catch (error) {
      const name = error instanceof Error ? error.name : "";
      tried.push({ provider: provider.id, reason: name === "TimeoutError" || name === "AbortError" ? "timeout" : "unavailable" });
    }
  }

  const limited = tried.length > 0 && tried.every((entry) => entry.reason === "rate-limited" || entry.reason === "quota");
  return {
    status: limited ? 429 : 502,
    body: {
      error: limited ? "rate-limited" : "all-failed",
      tried,
      message: limited
        ? "Every explanation provider is out of free quota right now. The engine review below is unaffected."
        : "The explanation providers did not answer. The engine review below is unaffected.",
    },
  };
}
