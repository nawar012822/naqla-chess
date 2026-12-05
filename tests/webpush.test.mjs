import test from "node:test";
import assert from "node:assert/strict";
import { encryptPayload, bytesToB64url, b64urlToBytes, vapidAuthorization, endpointAllowed } from "../src/features/push/webpush.ts";

// RFC 8291 appendix A test vector.
const sub = {
  endpoint: "https://push.example.net/push/JzLQ3raZJfFBR0aqvOMsLrt54w4rJUsV",
  p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  auth: "BTBZMqHH6r4Tts7J_aSIgg",
};
const asPublic = "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";
const asPrivate = "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw";
const expected = "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN";

test("encryption reproduces the RFC 8291 test vector byte for byte", async () => {
  const pub = b64urlToBytes(asPublic);
  const out = await encryptPayload(sub, new TextEncoder().encode("When I grow up, I want to be a watermelon"), {
    privateJwk: { kty: "EC", crv: "P-256", d: asPrivate, x: bytesToB64url(pub.slice(1, 33)), y: bytesToB64url(pub.slice(33, 65)) },
    publicRaw: pub,
    salt: b64urlToBytes("DGv6ra1nlYgDCS1FRnbzlw"),
  });
  assert.equal(bytesToB64url(out), expected);
});

test("a VAPID header carries a verifiable ES256 signature for the endpoint origin", async () => {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const keys = { publicKey: bytesToB64url(raw), privateKey: jwk.d, subject: "mailto:test@example.com" };
  const header = await vapidAuthorization(sub.endpoint, keys, 1_800_000_000);
  const m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(header);
  assert.ok(m);
  const claims = JSON.parse(new TextDecoder().decode(b64urlToBytes(m[2])));
  assert.equal(claims.aud, "https://push.example.net");
  assert.equal(claims.exp, 1_800_000_000 + 43200);
  const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pair.publicKey, b64urlToBytes(m[3]), new TextEncoder().encode(`${m[1]}.${m[2]}`));
  assert.equal(ok, true);
  assert.equal(m[4], keys.publicKey);
});

test("only public https endpoints are contacted", () => {
  assert.equal(endpointAllowed("https://fcm.googleapis.com/fcm/send/abc"), true);
  assert.equal(endpointAllowed("http://fcm.googleapis.com/x"), false);
  assert.equal(endpointAllowed("https://localhost/x"), false);
  assert.equal(endpointAllowed("https://127.0.0.1/x"), false);
  assert.equal(endpointAllowed("https://[::1]/x"), false);
  assert.equal(endpointAllowed("not a url"), false);
});
