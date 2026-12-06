import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { puzzles } from "../src/content/puzzles.ts";
import { levelForRating } from "../src/features/puzzles/rating.ts";

test("every puzzle's level follows from its own rating", () => {
  const wrong = puzzles.filter((puzzle) => puzzle.level !== levelForRating(puzzle.rating));
  assert.deepEqual(wrong.map((puzzle) => `${puzzle.id}: level ${puzzle.level}, rating ${puzzle.rating}`), []);
});

test("no puzzle is labelled as something its board is not", () => {
  // Runs the full label audit (theme, goal wording, explanation, level) over the whole bank.
  const output = execFileSync(process.execPath, ["scripts/audit-labels.mjs"], { encoding: "utf8" });
  const problems = output.split("\n").filter((line) => /^\s{2}p-/.test(line));
  assert.deepEqual(problems, [], output);
  assert.match(output, /0 label problems/);
});
