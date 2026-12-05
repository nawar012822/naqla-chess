import { handlePushRequest } from "../../src/features/push/server.ts";

type PagesContext = { request: Request; env: Record<string, string | undefined> };

/** The same endpoint on Cloudflare Pages. Set the same six variables there to use it. */
export async function onRequestPost(context: PagesContext): Promise<Response> {
  const result = await handlePushRequest({
    method: "POST",
    secretHeader: context.request.headers.get("x-push-secret"),
    body: await context.request.text(),
    env: {
      SUPABASE_URL: context.env.SUPABASE_URL ?? context.env.VITE_SUPABASE_URL,
      SUPABASE_ANON_KEY: context.env.SUPABASE_ANON_KEY ?? context.env.VITE_SUPABASE_ANON_KEY,
      PUSH_SECRET: context.env.PUSH_SECRET,
      VAPID_PUBLIC_KEY: context.env.VAPID_PUBLIC_KEY,
      VAPID_PRIVATE_KEY: context.env.VAPID_PRIVATE_KEY,
      VAPID_SUBJECT: context.env.VAPID_SUBJECT,
    },
  });
  return new Response(JSON.stringify(result.body), { status: result.status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
}
