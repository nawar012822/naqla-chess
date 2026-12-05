import { handleGameRequest } from "../src/features/online/server.ts";

// Vercel provides Node globals; the app has no @types/node, so the only one used is declared here.
declare const process: { env: Record<string, string | undefined> };

/**
 * POST /api/move  { action?, gameId, uci?, expectedPly?, accept? }
 *
 * The only way an online game changes. The caller is identified from their Supabase access
 * token; the chess rules run in the shared server module; the write goes through the database
 * functions that re-check identity, turn, ply and the clock. The browser never writes
 * online_games or online_moves itself (spec 7.3).
 */

type RequestLike = { method?: string; headers: Record<string, string | string[] | undefined>; body?: unknown };
type ResponseLike = { status(code: number): ResponseLike; json(body: unknown): void; setHeader(name: string, value: string): void };

export default async function handler(req: RequestLike, res: ResponseLike) {
  const rawHeader = req.headers.authorization;
  const authorization = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  const result = await handleGameRequest({
    method: req.method ?? "POST",
    authorization: authorization ?? null,
    body: req.body,
    env: {
      SUPABASE_URL: process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL,
      SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY,
      MOVE_SECRET: process.env.MOVE_SECRET,
    },
  });
  res.setHeader("Cache-Control", "no-store");
  res.status(result.status).json(result.body);
}
