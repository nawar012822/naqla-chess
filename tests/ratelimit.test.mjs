import test from "node:test";
import assert from "node:assert/strict";
import { RateLimiter, limiterKey, ruleForPath } from "../src/lib/ratelimit.ts";

test("allows up to the limit, then refuses with a retry time", () => {
  const rl = new RateLimiter();
  const rule = { limit: 3, windowMs: 1000 };
  for (let i = 0; i < 3; i++) assert.equal(rl.check("a", rule, 1000 + i).allowed, true);
  const refused = rl.check("a", rule, 1500);
  assert.equal(refused.allowed, false);
  assert.ok(refused.retryAfterSeconds >= 1);
});

test("the window slides and keys are independent", () => {
  const rl = new RateLimiter();
  const rule = { limit: 1, windowMs: 1000 };
  assert.equal(rl.check("a", rule, 0).allowed, true);
  assert.equal(rl.check("b", rule, 0).allowed, true);
  assert.equal(rl.check("a", rule, 500).allowed, false);
  assert.equal(rl.check("a", rule, 1001).allowed, true);
});

test("coach is limited harder than moves, unknown paths get the default", () => {
  assert.ok(ruleForPath("/api/coach").limit < ruleForPath("/api/move").limit);
  assert.equal(ruleForPath("/api/other").limit, 60);
  assert.equal(ruleForPath("/api/coach/").limit, ruleForPath("/api/coach").limit);
});

test("a signed-in request is counted against the person, not the address", () => {
  const path = "/api/move";
  const alice = limiterKey(path, { ip: "203.0.113.7", userId: "user-a" });
  const bob = limiterKey(path, { ip: "203.0.113.7", userId: "user-b" });
  assert.notEqual(alice, bob, "two people behind one address must not share a bucket");
  assert.equal(alice, limiterKey(path + "/", { ip: "203.0.113.7", userId: "user-a" }));
});

test("a request without a verified user still counts against the address", () => {
  const anon = limiterKey("/api/move", { ip: "203.0.113.7" });
  assert.equal(anon, limiterKey("/api/move", { ip: "203.0.113.7", userId: null }));
  assert.match(anon, /^ip:203\.0\.113\.7\|/);
  assert.notEqual(anon, limiterKey("/api/move", { ip: "203.0.113.8" }));
});
