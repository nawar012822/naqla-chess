import { handleCoachRequest } from "../src/features/coach/server.ts";

// Vercel provides Node globals; the app has no @types/node, so the only one used is declared here.
declare const process: { env: Record<string, string | undefined> };

/**
 * POST /api/coach  { facts: CoachFacts }
 *
 * The explanation endpoint on Vercel (the backup host). Identical behaviour to the Pages
 * function: the shared server module checks the caller's Supabase token, builds the prompt from
 * engine facts, and walks the provider chain with whatever keys this environment holds.
 */

type RequestLike = { method?: string; headers: Record<string, string | string[] | undefined>; body?: unknown };
type ResponseLike = { status(code: number): ResponseLike; json(body: unknown): void; setHeader(name: string, value: string): void };

export default async function handler(req: RequestLike, res: ResponseLike) {
  const rawHeader = req.headers.authorization;
  const authorization = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  const result = await handleCoachRequest({
    method: req.method ?? "POST",
    authorization: authorization ?? null,
    body: req.body,
    env: {
      SUPABASE_URL: process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL,
      SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY,
      GEMINI_API_KEY: process.env.GEMINI_API_KEY,
      GEMINI_MODEL: process.env.GEMINI_MODEL,
      GROQ_API_KEY: process.env.GROQ_API_KEY,
      GROQ_MODEL: process.env.GROQ_MODEL,
      OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
      OPENROUTER_MODEL: process.env.OPENROUTER_MODEL,
      CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID,
      CLOUDFLARE_AI_TOKEN: process.env.CLOUDFLARE_AI_TOKEN,
      CLOUDFLARE_AI_MODEL: process.env.CLOUDFLARE_AI_MODEL,
      COACH_TIMEOUT_MS: process.env.COACH_TIMEOUT_MS,
    },
  });
  res.setHeader("Cache-Control", "no-store");
  res.status(result.status).json(result.body);
}
