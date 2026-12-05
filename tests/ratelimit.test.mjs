import test from "node:test";
import assert from "node:assert/strict";
import { RateLimiter, ruleForPath } from "../src/lib/ratelimit.ts";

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
