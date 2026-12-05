import { supabaseClient } from "../../lib/supabase.ts";
import { VAPID_PUBLIC_KEY } from "./config.ts";
import { b64urlToBytes, bytesToB64url } from "./webpush.ts";

export type PushState = "unsupported" | "denied" | "off" | "on";

export function pushSupported(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!pushSupported()) return null;
  return (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => null));
}

export async function pushState(): Promise<PushState> {
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

/** Asks for permission, subscribes this device and stores it. Throws a short code on failure. */
export async function enablePush(): Promise<void> {
  if (!pushSupported()) throw new Error("unsupported");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("denied");
  const reg = await registration();
  if (!reg) throw new Error("no-worker");
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToBytes(VAPID_PUBLIC_KEY).buffer as ArrayBuffer }));
  const json = sub.toJSON();
  const p256dh = json.keys?.p256dh ?? bytesToB64url(new Uint8Array(sub.getKey("p256dh") ?? new ArrayBuffer(0)));
  const auth = json.keys?.auth ?? bytesToB64url(new Uint8Array(sub.getKey("auth") ?? new ArrayBuffer(0)));
  const client = await supabaseClient();
  if (!client) throw new Error("unsupported");
  const { error } = await client.rpc("register_push_subscription", { p_endpoint: sub.endpoint, p_p256dh: p256dh, p_auth: auth });
  if (error) throw new Error("save-failed");
}

export async function disablePush(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  const client = await supabaseClient();
  await client?.rpc("unregister_push_subscription", { p_endpoint: sub.endpoint });
  await sub.unsubscribe();
}
