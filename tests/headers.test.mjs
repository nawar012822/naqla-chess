import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const text = readFileSync(new URL("../public/_headers", import.meta.url), "utf8");

test("_headers enforces a CSP without unsafe-eval or wildcard script sources", () => {
  const csp = text.match(/Content-Security-Policy: (.*)/)?.[1] ?? "";
  assert.ok(csp.includes("default-src 'self'"));
  assert.ok(csp.includes("frame-ancestors 'none'"));
  const script = csp.match(/script-src ([^;]*)/)?.[1] ?? "";
  assert.ok(!script.includes("'unsafe-eval'") && !script.includes("'unsafe-inline'") && !script.includes("*"));
  assert.ok(script.includes("'wasm-unsafe-eval'"), "the Stockfish engine needs wasm");
});

test("_headers sets the baseline security headers", () => {
  for (const name of ["X-Content-Type-Options: nosniff", "X-Frame-Options: DENY", "Referrer-Policy:", "Permissions-Policy:", "Strict-Transport-Security:"]) {
    assert.ok(text.includes(name), name);
  }
});
