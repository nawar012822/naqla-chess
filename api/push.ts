import { handlePushRequest } from "../src/features/push/server.ts";

declare const process: { env: Record<string, string | undefined> };

type RequestLike = { method?: string; headers: Record<string, string | string[] | undefined>; body?: unknown };
type ResponseLike = { status(code: number): ResponseLike; json(body: unknown): void; setHeader(name: string, value: string): void };

/** POST /api/push, called by the database when a notification is stored for someone with push enabled. */
export default async function handler(req: RequestLike, res: ResponseLike) {
  const raw = req.headers["x-push-secret"];
  const result = await handlePushRequest({
    method: req.method ?? "POST",
    secretHeader: (Array.isArray(raw) ? raw[0] : raw) ?? null,
    body: req.body,
    env: {
      SUPABASE_URL: process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL,
      SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY,
      PUSH_SECRET: process.env.PUSH_SECRET,
      VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY,
      VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY,
      VAPID_SUBJECT: process.env.VAPID_SUBJECT,
    },
  });
  res.setHeader("Cache-Control", "no-store");
  res.status(result.status).json(result.body);
}
