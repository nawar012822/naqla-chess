import { handleCoachRequest } from "../../src/features/coach/server.ts";

/**
 * The coach explanation endpoint on Cloudflare Pages. Same shared module as every other host;
 * this file only maps the Pages request and environment onto it. The provider keys are Pages
 * secrets, so they exist here and never in the bundle the browser downloads.
 */

type PagesContext = {
  request: Request;
  env: Record<string, string | undefined>;
};

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const body = await context.request.text();
  const result = await handleCoachRequest({
    method: "POST",
    authorization: context.request.headers.get("Authorization"),
    body,
    env: {
      SUPABASE_URL: context.env.SUPABASE_URL,
      SUPABASE_ANON_KEY: context.env.SUPABASE_ANON_KEY,
      GEMINI_API_KEY: context.env.GEMINI_API_KEY,
      GEMINI_MODEL: context.env.GEMINI_MODEL,
      GROQ_API_KEY: context.env.GROQ_API_KEY,
      GROQ_MODEL: context.env.GROQ_MODEL,
      OPENROUTER_API_KEY: context.env.OPENROUTER_API_KEY,
      OPENROUTER_MODEL: context.env.OPENROUTER_MODEL,
      CLOUDFLARE_ACCOUNT_ID: context.env.CLOUDFLARE_ACCOUNT_ID,
      CLOUDFLARE_AI_TOKEN: context.env.CLOUDFLARE_AI_TOKEN,
      CLOUDFLARE_AI_MODEL: context.env.CLOUDFLARE_AI_MODEL,
      COACH_TIMEOUT_MS: context.env.COACH_TIMEOUT_MS,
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
