import { sendPush, type VapidKeys } from "./webpush.ts";
import { SITE_URL } from "../../lib/site.ts";

export type PushEnv = {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  PUSH_SECRET?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
};

export type PushRequest = { method: string; secretHeader: string | null; body: unknown; env: PushEnv };
export type PushResponse = { status: number; body: Record<string, unknown> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TEXT: Record<string, Record<string, { title: string; body: string }>> = {
  "ar-EG": {
    social: { title: "نَقْلة", body: "عندك إشعار جديد من الأصدقاء." },
    tournament: { title: "نَقْلة", body: "في جديد في البطولات." },
    learning: { title: "نَقْلة", body: "وقت تمرين صغير." },
    moderation: { title: "نَقْلة", body: "عندك رسالة من الإشراف." },
    system: { title: "نَقْلة", body: "عندك إشعار جديد." },
  },
  en: {
    social: { title: "NAQLA", body: "You have a new notification from friends." },
    tournament: { title: "NAQLA", body: "News in tournaments." },
    learning: { title: "NAQLA", body: "Time for a short practice." },
    moderation: { title: "NAQLA", body: "You have a message from moderation." },
    system: { title: "NAQLA", body: "You have a new notification." },
  },
};

/** The push carries no private content: a generic line per category, in the person's language. */
export function pushMessage(locale: string, category: string) {
  const table = TEXT[locale] ?? TEXT["ar-EG"];
  const text = table[category] ?? table.system;
  return { ...text, url: "/notifications", tag: `naqla-${category}` };
}

function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

type Target = { endpoint: string; p256dh: string; auth: string; locale: string };

export async function handlePushRequest(req: PushRequest, fetchImpl: typeof fetch = fetch): Promise<PushResponse> {
  const { env } = req;
  if (req.method !== "POST") return { status: 405, body: { error: "method" } };
  if (!env.PUSH_SECRET || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY || !env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
    return { status: 503, body: { error: "push-not-configured" } };
  }
  if (!req.secretHeader || !same(req.secretHeader, env.PUSH_SECRET)) return { status: 401, body: { error: "unauthorized" } };

  let payload: { user_id?: unknown; category?: unknown };
  try {
    payload = (typeof req.body === "string" ? JSON.parse(req.body) : req.body) as typeof payload;
  } catch {
    return { status: 400, body: { error: "bad-body" } };
  }
  const userId = typeof payload?.user_id === "string" ? payload.user_id : "";
  if (!UUID.test(userId)) return { status: 400, body: { error: "bad-user" } };
  const category = typeof payload.category === "string" ? payload.category : "system";

  const rest = (name: string, args: Record<string, unknown>) =>
    fetchImpl(`${env.SUPABASE_URL}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { apikey: env.SUPABASE_ANON_KEY!, Authorization: `Bearer ${env.SUPABASE_ANON_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
    });

  const targetsResponse = await rest("push_targets", { p_secret: env.PUSH_SECRET, p_user: userId });
  if (!targetsResponse.ok) return { status: 502, body: { error: "targets-failed" } };
  const targets = (await targetsResponse.json()) as Target[];

  const keys: VapidKeys = { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT ?? SITE_URL };
  let sent = 0;
  let removed = 0;
  for (const target of targets) {
    try {
      const result = await sendPush(target, pushMessage(target.locale, category), keys, fetchImpl);
      if (result.ok) sent += 1;
      else if (result.gone) {
        removed += 1;
        await rest("push_forget", { p_secret: env.PUSH_SECRET, p_endpoint: target.endpoint });
      }
    } catch {
      // One bad subscription never blocks the others.
    }
  }
  return { status: 200, body: { sent, removed, devices: targets.length } };
}
