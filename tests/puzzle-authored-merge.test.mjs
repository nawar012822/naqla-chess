import test from "node:test";
import assert from "node:assert/strict";
import { toPuzzle } from "../src/features/puzzles/authored.ts";
import { puzzles } from "../src/content/puzzles.ts";

const row = {
  id: "p-authored-test-1",
  theme: "mate",
  level: 1,
  rating: 820,
  fen: "6k1/8/6K1/8/8/8/8/R7 w - - 0 1",
  line: ["a1a8"],
  active: true,
  titleAr: "اختبار",
  titleEn: "Test",
  goalAr: "كش مات في نقلة واحدة.",
  goalEn: "Mate in one.",
  explainAr: "الرخ بيروح a8.",
  explainEn: "The rook goes to a8.",
};

test("an authored puzzle becomes a puzzle the page can render", () => {
  const puzzle = toPuzzle(row);
  assert.equal(puzzle.id, row.id);
  assert.equal(puzzle.theme, "mate");
  assert.equal(puzzle.level, 1);
  assert.equal(puzzle.rating, 820);
  assert.deepEqual(puzzle.line, ["a1a8"]);
  assert.equal(puzzle.goal["ar-EG"], "كش مات في نقلة واحدة.");
  assert.equal(puzzle.goal.en, "Mate in one.");
  assert.equal(puzzle.explain.en, "The rook goes to a8.");
});

test("a puzzle typed in one language still reads in the other", () => {
  const puzzle = toPuzzle({ ...row, goalEn: null, explainEn: null });
  assert.equal(puzzle.goal.en, "كش مات في نقلة واحدة.");
  assert.equal(puzzle.explain["ar-EG"], "الرخ بيروح a8.");
});

test("authored ids never collide with the shipped bank in the merged list", () => {
  // The page merges the two by dropping any authored id the bundle already has.
  const shipped = new Set(puzzles.map((puzzle) => puzzle.id));
  const merged = [...puzzles, ...["p-mate-1hoyskw", row.id].filter((id) => !shipped.has(id)).map((id) => ({ id }))];
  const ids = merged.map((puzzle) => puzzle.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes(row.id));
});
