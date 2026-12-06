import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// A hook declared after an early return changes the hook count between the first render and
// the loaded one. React throws "Rendered more hooks than during the previous render" (#310)
// and the page renders nothing, so the rule is enforced on the source itself: every hook in
// the online game page must sit above the loading and error returns.
const source = readFileSync(new URL("../src/pages/OnlineGamePage.tsx", import.meta.url), "utf8");
const lines = source.split("\n");

const hookLine = (line) => /^\s{2}(const \[[^\]]+\] = )?use[A-Z]\w*\(/.test(line);
const earlyReturnLine = (line) => /^\s{2}if \((loading|error)/.test(line);

const firstEarlyReturn = lines.findIndex(earlyReturnLine);
const hooksAfterReturn = lines
  .map((line, index) => ({ line, index }))
  .filter(({ line, index }) => index > firstEarlyReturn && hookLine(line))
  .map(({ line }) => line.trim());

test("the online game page declares every hook above its loading and error returns", () => {
  assert.notEqual(firstEarlyReturn, -1, "expected the page to keep its loading/error early returns");
  assert.deepEqual(hooksAfterReturn, [], "hooks found after an early return");
});

test("the saved-game lookup hook is present exactly once", () => {
  const matches = lines.filter((line) => line.includes("loadReviewIdForOnlineGame("));
  assert.equal(matches.length, 1, "expected one saved-game lookup in the page");
  const hookIndex = lines.findIndex((line) => line.includes("loadReviewIdForOnlineGame("));
  assert.ok(hookIndex < firstEarlyReturn, "the saved-game lookup must run above the early returns");
});
