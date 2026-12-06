import test from "node:test";
import assert from "node:assert/strict";
import { checkDraft, dryRunImport, parseImport, replay, splitMoves, EMPTY_DRAFT } from "../src/features/puzzles/admin/validate.ts";

const MATE_FEN = "6k1/8/6K1/8/8/8/8/R7 w - - 0 1";

const base = {
  ...EMPTY_DRAFT,
  id: "p-authoring-test-1",
  theme: "mate",
  rating: "800",
  fen: MATE_FEN,
  moves: "a1a8",
  goalAr: "كش مات في نقلة واحدة.",
  goalEn: "Mate in one.",
};

const codes = (check) => check.problems.map((problem) => problem.code);

test("a sound puzzle passes and its level comes from its rating", () => {
  const check = checkDraft(base, { creating: true, shippedIds: [] });
  assert.deepEqual(codes(check), []);
  assert.equal(check.ok, true);
  assert.equal(check.level, 1);
  assert.equal(check.sideToMove, "w");
  const stronger = checkDraft({ ...base, rating: "1700" }, { creating: true, shippedIds: [] });
  assert.equal(stronger.level, 5);
});

test("a FEN that does not parse is refused", () => {
  assert.ok(codes(checkDraft({ ...base, fen: "not a fen" }, { creating: true, shippedIds: [] })).includes("fen"));
  assert.ok(codes(checkDraft({ ...base, fen: "" }, { creating: true, shippedIds: [] })).includes("fen"));
});

test("a solution that does not match the position is refused, with the ply", () => {
  // A rook cannot move diagonally: well formed as UCI, illegal on this board.
  const wrong = checkDraft({ ...base, moves: "a1b3" }, { creating: true, shippedIds: [] });
  assert.ok(codes(wrong).includes("line-illegal"), JSON.stringify(wrong.problems));
  const illegal = checkDraft({ ...base, moves: "a1a9" }, { creating: true, shippedIds: [] });
  assert.ok(codes(illegal).includes("line-shape"));
});

test("a mate puzzle whose line does not mate is refused", () => {
  const check = checkDraft({ ...base, fen: "6k1/8/6K1/8/8/8/8/R6R w - - 0 1", moves: "a1a2" }, { creating: true, shippedIds: [] });
  assert.ok(codes(check).includes("mate-not-mate"), JSON.stringify(check.problems));
});

test("a line that ends on the opponent's reply is refused", () => {
  const check = checkDraft({ ...base, moves: "a1a8 g8f7" }, { creating: true, shippedIds: [] });
  assert.ok(codes(check).includes("line-ends-on-reply"));
});

test("a puzzle that starts already mated is refused", () => {
  const check = checkDraft({ ...base, fen: "R5k1/8/6K1/8/8/8/8/8 b - - 0 1", moves: "g8f8" }, { creating: true, shippedIds: [] });
  assert.ok(codes(check).includes("fen-mated"), JSON.stringify(check.problems));
});

test("the shipped bank's ids cannot be taken", () => {
  const check = checkDraft({ ...base, id: "p-mate-1hoyskw" }, { creating: true, shippedIds: ["p-mate-1hoyskw"] });
  assert.ok(codes(check).includes("id-taken"));
});

test("a puzzle with no goal in either language is refused", () => {
  const check = checkDraft({ ...base, goalAr: "", goalEn: "" }, { creating: true, shippedIds: [] });
  assert.ok(codes(check).includes("goal-missing"));
});

test("the line is split the way an author types it", () => {
  assert.deepEqual(splitMoves(" a1a8,  g8f7  b2b8 "), ["a1a8", "g8f7", "b2b8"]);
  assert.equal(replay(MATE_FEN, ["a1a8"]).ok, true);
  assert.deepEqual(replay(MATE_FEN, ["a1a8", "g8f7"]), { ok: false, failedAt: 1 });
});

test("the dry run reports valid and broken lines without writing anything", () => {
  const text = [
    "p-dry-1 | 6k1/8/6K1/8/8/8/8/R7 w - - 0 1 | a1a8 | mate | 800 | | | مات في نقلة | Mate in one",
    "p-dry-2 | broken | a1a8 | mate | 800 | | | مات | Mate",
    "p-dry-1 | 6k1/8/6K1/8/8/8/8/R7 w - - 0 1 | a1a8 | mate | 800 | | | مات | Mate",
    "too | few | columns",
    "# a comment line is ignored",
  ].join("\n");
  const report = dryRunImport(text, { shippedIds: [] });
  assert.equal(report.total, 4);
  assert.equal(report.valid, 1);
  assert.equal(report.invalid, 3);
  assert.deepEqual(report.drafts.map((draft) => draft.id), ["p-dry-1"]);
  const ids = report.rows.map((row) => row.id);
  assert.deepEqual(ids, ["p-dry-1", "p-dry-2", "p-dry-1", ""]);
  assert.deepEqual(parseImport(text).length, 4);
});
