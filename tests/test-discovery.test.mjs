import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

/**
 * `node --test` with no path runs every file it thinks is a test, anywhere in the repository. It
 * counts `*-test.mjs` as a test file, so `scripts/load-test.mjs` — a load generator that needs a
 * running server — was executed as a test on CI, failed, and turned every push red for an hour
 * (2026-12-06). `npm test` now names the tests directory; this keeps that true and keeps the
 * trap out of `scripts/`.
 */
const root = new URL("../", import.meta.url);

test("npm test runs only the tests directory", () => {
  const scripts = JSON.parse(readFileSync(new URL("package.json", root), "utf8")).scripts;
  assert.equal(scripts.test, "node --test tests/*.test.mjs", "npm test must name the test files, never a bare `node --test`");
});

test("no script is named like a test file", () => {
  const traps = readdirSync(new URL("scripts/", root)).filter((name) => /(-test|_test|\.test)\.m?js$/.test(name));
  assert.deepEqual(traps, [], "these would run as tests under a bare `node --test`: " + traps.join(", "));
});

test("every test file lives under tests/", () => {
  const files = readdirSync(new URL("tests/", root)).filter((name) => name.endsWith(".test.mjs"));
  assert.ok(files.length > 50, "expected the whole suite under tests/, found " + files.length + " files");
});
