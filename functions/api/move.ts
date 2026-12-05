import { handleGameRequest } from "../../src/features/online/server.ts";

/**
 * The same game endpoint on Cloudflare Pages (the free test host). Pages Functions are plain
 * fetch handlers: the shared server module does the token check, the chess rules and the write.
 */

type PagesContext = {
  request: Request;
  env: Record<string, string | undefined>;
};

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const body = await context.request.text();
  const result = await handleGameRequest({
    method: "POST",
    authorization: context.request.headers.get("Authorization"),
    body,
    env: {
      SUPABASE_URL: context.env.SUPABASE_URL,
      SUPABASE_ANON_KEY: context.env.SUPABASE_ANON_KEY,
      MOVE_SECRET: context.env.MOVE_SECRET,
    },
  });
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export async function onRequest(context: PagesContext): Promise<Response> {
  if (context.request.method !== "POST") {
    return new Response(JSON.stringify({ error: "method-not-allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }
  return onRequestPost(context);
}
