import test from "node:test";
import assert from "node:assert/strict";
import { handlePushRequest } from "../src/features/push/server.ts";
import { webcrypto as c } from "node:crypto";

const kp = await c.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
const jwk = await c.subtle.exportKey("jwk", kp.privateKey);
const pub = Buffer.from(await c.subtle.exportKey("raw", kp.publicKey)).toString("base64url");
const dev = await c.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
const devPub = Buffer.from(await c.subtle.exportKey("raw", dev.publicKey)).toString("base64url");
const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_ANON_KEY: "anon", PUSH_SECRET: "s3cret", VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: jwk.d };
const uid = "11111111-1111-4111-8111-111111111111";
const good = { method: "POST", secretHeader: "s3cret", body: { user_id: uid, category: "tournament" }, env };

function fakeFetch(targets, pushStatus, log) {
  return async (url, init) => {
    log.push(String(url));
    if (String(url).includes("push_targets")) return new Response(JSON.stringify(targets), { status: 200 });
    if (String(url).includes("push_forget")) return new Response("null", { status: 200 });
    return new Response("", { status: pushStatus });
  };
}

test("rejects wrong secret, wrong method, bad user, missing config", async () => {
  const log = [];
  assert.equal((await handlePushRequest({ ...good, secretHeader: "nope" }, fakeFetch([], 201, log))).status, 401);
  assert.equal((await handlePushRequest({ ...good, secretHeader: null }, fakeFetch([], 201, log))).status, 401);
  assert.equal((await handlePushRequest({ ...good, method: "GET" }, fakeFetch([], 201, log))).status, 405);
  assert.equal((await handlePushRequest({ ...good, body: { user_id: "x" } }, fakeFetch([], 201, log))).status, 400);
  assert.equal((await handlePushRequest({ ...good, env: { ...env, VAPID_PRIVATE_KEY: undefined } }, fakeFetch([], 201, log))).status, 503);
  assert.equal(log.length, 0);
});

test("sends to allowed endpoints and forgets gone ones; ignores disallowed hosts", async () => {
  const log = [];
  const t = (endpoint) => ({ endpoint, p256dh: devPub, auth: "AAAAAAAAAAAAAAAAAAAAAA", locale: "ar-EG" });
  const targets = [t("https://fcm.googleapis.com/fcm/send/a"), t("https://evil.example.com/x")];
  const ok = await handlePushRequest(good, fakeFetch(targets, 201, log));
  assert.equal(ok.status, 200);
  assert.equal(ok.body.sent, 1);
  assert.ok(!log.some((u) => u.includes("evil.example.com")));
  const gone = await handlePushRequest(good, fakeFetch([t("https://fcm.googleapis.com/fcm/send/b")], 410, log));
  assert.equal(gone.body.removed, 1);
  assert.ok(log.some((u) => u.includes("push_forget")));
});
