import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { puzzles, themeLabels, themeOrder } from "../src/content/puzzles.ts";
import { START_RATING, levelForRating, nextRating, puzzleLevels, scoreFor } from "../src/features/puzzles/rating.ts";
import {
  acceptedFirstMoves,
  applyMove,
  bestCaptureGain,
  hintFor,
  isParry,
  solutionSan,
  solverColor,
  startSolve,
} from "../src/features/puzzles/solve.ts";
import { DAILY_MAX_LEVEL, dailyBank, dailyPuzzle, dayKey, previousDay, streakFrom } from "../src/features/puzzles/daily.ts";
import { DAILY_ROTATION } from "../src/content/daily-rotation.ts";
import { tagLabels, tagOrder, tagsFor } from "../src/features/puzzles/tags.ts";
import { BOX_DAYS, duePuzzles, mergeReview, nextBox, parseReview, recordReview, reviewCounts, reviewResult } from "../src/features/puzzles/review.ts";
import { emptyProgress, parseProgress, recordAttempt, solvedCount } from "../src/features/puzzles/progress.ts";

const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

function material(fen) {
  let score = 0;
  for (const square of new Chess(fen).board().flat()) {
    if (square) score += (square.color === "w" ? 1 : -1) * VALUE[square.type];
  }
  return score;
}

function playLine(fen, line) {
  let current = fen;
  for (const uci of line) {
    const game = new Chess(current);
    game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci.length > 4 ? { promotion: uci.slice(4, 5) } : {}) });
    current = game.fen();
  }
  return current;
}

function flippedTurn(fen) {
  const parts = fen.split(" ");
  parts[1] = parts[1] === "w" ? "b" : "w";
  parts[3] = "-";
  return parts.join(" ");
}

function hasMateInOne(fen) {
  const game = new Chess(fen);
  return game.moves({ verbose: true }).some((move) => {
    const probe = new Chess(fen);
    probe.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) });
    return probe.isCheckmate();
  });
}

function safeSeventhRankPawn(fen, color) {
  const game = new Chess(fen);
  const rank = color === "w" ? "7" : "2";
  const pawns = game
    .board()
    .flat()
    .filter((square) => square && square.type === "p" && square.color === color && square.square[1] === rank)
    .map((square) => square.square);
  if (pawns.length === 0) return false;
  return !game.moves({ verbose: true }).some((move) => move.captured && pawns.includes(move.to));
}

test("every puzzle is complete and filed under the level its rating belongs to", () => {
  const ids = new Set();
  for (const puzzle of puzzles) {
    assert.ok(puzzle.id && !ids.has(puzzle.id), "duplicate or empty id: " + puzzle.id);
    ids.add(puzzle.id);
    assert.ok(themeOrder.includes(puzzle.theme), puzzle.id + ": unknown theme");
    assert.ok(themeLabels[puzzle.theme]["ar-EG"] && themeLabels[puzzle.theme].en, puzzle.id + ": theme label missing");
    assert.ok(puzzle.goal["ar-EG"].length > 3 && puzzle.goal.en.length > 3, puzzle.id + ": goal text missing");
    assert.ok(puzzle.explain["ar-EG"].length > 10 && puzzle.explain.en.length > 10, puzzle.id + ": explanation missing");
    assert.equal(puzzle.level, levelForRating(puzzle.rating), puzzle.id + ": level must follow its rating");
    assert.ok(puzzle.line.length >= 1, puzzle.id + ": a line needs at least the solver's first move");
    assert.ok(puzzle.line.filter((_, index) => index % 2 === 0).length >= 1, puzzle.id + ": the solver must move");
  }
  assert.equal(ids.size, puzzles.length);
});

test("every position is legal and the side to move is the solver", () => {
  for (const puzzle of puzzles) {
    const game = new Chess(puzzle.fen);
    assert.ok(game.moves().length > 0, puzzle.id + ": no legal moves");
    assert.equal(solverColor(puzzle), game.turn(), puzzle.id + ": solver colour");
    assert.equal(game.isCheckmate(), false, puzzle.id + ": starts in mate");
  }
});

test("every authored line is legal and reaches the goal it claims", () => {
  for (const puzzle of puzzles) {
    const solver = solverColor(puzzle);
    const before = material(puzzle.fen) * (solver === "w" ? 1 : -1);
    const finalFen = playLine(puzzle.fen, puzzle.line);
    const finalGame = new Chess(finalFen);
    const gained = material(finalFen) * (solver === "w" ? 1 : -1) - before;
    const mate = finalGame.isCheckmate() && finalGame.turn() !== solver;
    const promoted = puzzle.line.some((uci) => uci.length > 4);
    if (puzzle.theme === "mate") {
      assert.ok(mate, puzzle.id + ": the line must end in mate");
    } else if (puzzle.theme === "defense") {
      assert.ok(hasMateInOne(flippedTurn(puzzle.fen)), puzzle.id + ": there must be a mate-in-one threat to stop");
      assert.equal(hasMateInOne(finalFen), false, puzzle.id + ": the threat must be gone");
      assert.ok(bestCaptureGain(finalFen) <= 100, puzzle.id + ": the parry must not hand over a piece");
    } else if (puzzle.theme === "endgame") {
      assert.ok(mate || promoted || gained >= 200 || safeSeventhRankPawn(finalFen, solver), puzzle.id + ": endgame goal");
    } else {
      assert.ok(mate || gained >= 200, puzzle.id + ": the line must win material, got " + gained);
    }
  }
});

test("mate lines hide no side branch: a reply is forced, or every answer still loses to mate in one", () => {
  for (const puzzle of puzzles.filter((item) => item.theme === "mate" && item.line.length > 1)) {
    let fen = puzzle.fen;
    puzzle.line.forEach((uci, index) => {
      if (index % 2 === 1) {
        const replies = new Chess(fen).moves({ verbose: true });
        if (replies.length !== 1) {
          // The defender has choices, so every one of them must still be mated next move.
          for (const reply of replies) {
            const after = playLine(fen, [reply.from + reply.to + (reply.promotion ?? "")]);
            assert.ok(hasMateInOne(after), puzzle.id + ": reply " + reply.san + " escapes the mate");
          }
        }
      }
      fen = playLine(fen, [uci]);
    });
  }
});

test("a one-move puzzle accepts exactly the moves that win, and nothing else", () => {
  for (const puzzle of puzzles.filter((item) => item.line.length === 1 && item.theme !== "defense")) {
    const solver = solverColor(puzzle);
    const before = material(puzzle.fen) * (solver === "w" ? 1 : -1);
    const winners = [];
    for (const move of new Chess(puzzle.fen).moves({ verbose: true })) {
      const probe = new Chess(puzzle.fen);
      const played = probe.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) });
      const gained = material(probe.fen()) * (solver === "w" ? 1 : -1) - before;
      const mate = probe.isCheckmate();
      const wins =
        puzzle.theme === "endgame"
          ? mate || gained >= 200 || Boolean(played.promotion) || safeSeventhRankPawn(probe.fen(), solver)
          : mate || gained >= 200;
      if (wins) winners.push(move.san);
    }
    const authored = acceptedFirstMoves(puzzle).map((uci) => solutionSan({ ...puzzle, line: [uci] })[0]);
    if (puzzle.theme === "endgame") {
      // The endgame rule also counts any move that keeps a pawn safe on the seventh rank, so the
      // authored move only has to be a winning move there, not the only one.
      for (const san of authored) assert.ok(winners.includes(san), puzzle.id + ": " + san + " must win");
    } else {
      assert.deepEqual([...winners].sort(), [...authored].sort(), puzzle.id + ": accepted moves must match the winning moves");
    }
  }
});

test("hints point at a real piece and a real destination", () => {
  for (const puzzle of puzzles) {
    const hint = hintFor(puzzle, 2);
    const game = new Chess(puzzle.fen);
    const piece = game.get(hint.from);
    assert.ok(piece, puzzle.id + ": the hint square must hold a piece");
    assert.equal(piece.color, solverColor(puzzle), puzzle.id + ": the hint piece belongs to the solver");
    const targets = game.moves({ square: hint.from, verbose: true }).map((move) => move.to);
    assert.ok(targets.includes(hint.to), puzzle.id + ": the hint destination must be a legal move");
    assert.equal(hintFor(puzzle, 1).showTarget, false);
    assert.equal(hintFor(puzzle, 2).showTarget, true);
  }
});

test("playing the authored moves solves the puzzle through the real solve path", () => {
  for (const puzzle of puzzles) {
    let state = startSolve(puzzle);
    const solverMoves = puzzle.line.filter((_, index) => index % 2 === 0);
    for (const uci of solverMoves) {
      state = applyMove(puzzle, state, { from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci.length > 4 ? { promotion: uci.slice(4, 5) } : {}) });
    }
    assert.equal(state.status, "solved", puzzle.id + ": authored solution must solve");
    assert.equal(state.rejected, 0, puzzle.id + ": no rejection on the right line");
  }
});

test("a wrong move is rejected, the board does not move, and the attempt fails", () => {
  for (const puzzle of puzzles) {
    const state = startSolve(puzzle);
    const legal = new Chess(puzzle.fen).moves({ verbose: true });
    const accepted = acceptedFirstMoves(puzzle);
    const wrong = legal.find((move) => !accepted.includes(move.from + move.to + (move.promotion ?? "")));
    if (!wrong) continue; // a position where every legal move wins has nothing to reject.
    const after = applyMove(puzzle, state, { from: wrong.from, to: wrong.to, ...(wrong.promotion ? { promotion: wrong.promotion } : {}) });
    if (puzzle.theme === "defense" && isParry(puzzle.fen, playLine(puzzle.fen, [wrong.from + wrong.to + (wrong.promotion ?? "")]))) {
      assert.equal(after.status, "solved", puzzle.id + ": a real parry counts as solved");
      continue;
    }
    assert.equal(after.status, "failed", puzzle.id + ": a wrong move must fail");
    assert.equal(after.fen, puzzle.fen, puzzle.id + ": a wrong move must not change the board");
  }
});

test("every parry puzzle accepts any move that really stops the mate", () => {
  for (const puzzle of puzzles.filter((item) => item.theme === "defense")) {
    const [first] = puzzle.line;
    const after = playLine(puzzle.fen, [first]);
    assert.ok(isParry(puzzle.fen, after), puzzle.id + ": the authored parry must pass the shipped rule");
  }
});

test("the rating moves up on a solve and down on a failure", () => {
  const solved = nextRating({ rating: START_RATING, attempts: 0, puzzleRating: 800, score: scoreFor(true, 0) });
  assert.ok(solved.rating > START_RATING, "a solve must raise the rating");
  const failed = nextRating({ rating: START_RATING, attempts: 0, puzzleRating: 800, score: scoreFor(false, 0) });
  assert.ok(failed.rating < START_RATING, "a failure must lower the rating");
  const hinted = nextRating({ rating: START_RATING, attempts: 0, puzzleRating: 800, score: scoreFor(true, 1) });
  assert.ok(hinted.delta < solved.delta && hinted.delta >= 0, "a hinted solve counts for less than a clean one");
  const hintedHard = nextRating({ rating: START_RATING, attempts: 0, puzzleRating: 1000, score: scoreFor(true, 1) });
  assert.ok(hintedHard.rating > START_RATING, "a hinted solve of a harder puzzle still raises the rating");
  const hard = nextRating({ rating: START_RATING, attempts: 0, puzzleRating: 1500, score: 1 });
  const easy = nextRating({ rating: START_RATING, attempts: 0, puzzleRating: 600, score: 1 });
  assert.ok(hard.delta > easy.delta, "a harder puzzle is worth more");
  const rookie = nextRating({ rating: 1200, attempts: 0, puzzleRating: 1200, score: 1 });
  const veteran = nextRating({ rating: 1200, attempts: 50, puzzleRating: 1200, score: 1 });
  assert.ok(rookie.delta > veteran.delta, "a settled rating moves less");
});

test("solving with a hint never costs rating, a failure still does", () => {
  // A hinted solve of an easy puzzle scores half a point where more was expected, so the plain
  // Elo arithmetic would take rating away for solving it. That must not happen.
  const hintedEasy = nextRating({ rating: 900, attempts: 5, puzzleRating: 700, score: scoreFor(true, 1) });
  assert.ok(hintedEasy.delta >= 0, "a hinted solve must not lower the rating");
  assert.equal(hintedEasy.rating, 900);
  const cleanEasy = nextRating({ rating: 900, attempts: 5, puzzleRating: 700, score: scoreFor(true, 0) });
  assert.ok(cleanEasy.delta > 0, "a clean solve of the same puzzle still gains");
  const failed = nextRating({ rating: 900, attempts: 5, puzzleRating: 700, score: scoreFor(false, 0) });
  assert.ok(failed.delta < 0, "a wrong try still costs rating");
});

test("levels follow the rating bands", () => {
  assert.equal(levelForRating(400), 1);
  assert.equal(levelForRating(899), 1);
  assert.equal(levelForRating(900), 2);
  assert.equal(levelForRating(1150), 3);
  assert.equal(levelForRating(1350), 4);
  assert.equal(levelForRating(1600), 5);
  assert.equal(levelForRating(2400), 5);
  assert.deepEqual(puzzleLevels.map((level) => level.id), [1, 2, 3, 4, 5]);
  for (const level of puzzleLevels) {
    assert.ok(level.title["ar-EG"] && level.title.en, "level " + level.id + " needs both languages");
  }
});

test("the daily challenge is the same for a day and moves on", () => {
  const first = dailyPuzzle("2026-12-05", puzzles);
  const again = dailyPuzzle("2026-12-05", puzzles);
  assert.ok(first && again);
  assert.equal(first.id, again.id);
  const days = new Set();
  for (let index = 0; index < 14; index += 1) {
    const day = new Date(Date.UTC(2026, 11, 5 + index)).toISOString().slice(0, 10);
    days.add(dailyPuzzle(day, puzzles).id);
  }
  assert.ok(days.size > 1, "different days should not all be the same puzzle");
  assert.equal(dailyPuzzle("2026-12-05", []), null);
  assert.equal(previousDay("2026-12-05"), "2026-12-04");
  assert.equal(previousDay("2026-01-01"), "2025-12-31");
});

test("the streak counts consecutive days and stops at a gap", () => {
  assert.equal(streakFrom([], "2026-12-05"), 0);
  assert.equal(streakFrom(["2026-12-05"], "2026-12-05"), 1);
  assert.equal(streakFrom(["2026-12-05", "2026-12-04", "2026-12-03"], "2026-12-05"), 3);
  assert.equal(streakFrom(["2026-12-04", "2026-12-03"], "2026-12-05"), 2, "today still open keeps yesterday's streak");
  assert.equal(streakFrom(["2026-12-05", "2026-12-02"], "2026-12-05"), 1);
});

test("the day key follows the Cairo calendar", () => {
  assert.equal(dayKey(new Date("2026-12-05T21:30:00Z"), "Africa/Cairo"), "2026-12-05");
  assert.equal(dayKey(new Date("2026-12-05T22:30:00Z"), "Africa/Cairo"), "2026-12-06");
});

test("attempts are saved, the rating follows them, and a daily solve extends the streak", () => {
  const puzzle = puzzles[0];
  let progress = emptyProgress();
  assert.equal(progress.rating, START_RATING);
  const first = recordAttempt(progress, puzzle, { solved: true, hints: 0, at: "2026-12-05T10:00:00Z", day: "2026-12-05" });
  progress = first.progress;
  assert.equal(progress.attempts, 1);
  assert.equal(progress.solved, 1);
  assert.ok(progress.rating > START_RATING);
  assert.deepEqual(progress.dailyDays, ["2026-12-05"]);
  assert.equal(solvedCount(progress), 1);
  const second = recordAttempt(progress, puzzle, { solved: false, hints: 0, at: "2026-12-05T10:05:00Z", day: "2026-12-05" });
  progress = second.progress;
  assert.equal(progress.attempts, 2);
  assert.equal(progress.solved, 1);
  assert.ok(progress.rating < first.progress.rating, "the failed attempt lowers the rating");
  assert.deepEqual(progress.dailyDays, ["2026-12-05"], "a day is recorded once");
  assert.equal(progress.perPuzzle[puzzle.id].attempts, 2);
  assert.equal(progress.perPuzzle[puzzle.id].solved, true);
  assert.equal(progress.recent.length, 2);
});

test("a retry in the same visit is recorded without moving the rating", () => {
  const puzzle = puzzles[0];
  let progress = emptyProgress();
  const first = recordAttempt(progress, puzzle, { solved: false, hints: 0, rate: true, at: "2026-12-05T10:00:00Z" });
  progress = first.progress;
  assert.ok(first.delta < 0, "the first wrong attempt is measured");
  const rated = progress.rating;
  const retry = recordAttempt(progress, puzzle, { solved: false, hints: 0, rate: false, at: "2026-12-05T10:01:00Z" });
  progress = retry.progress;
  assert.equal(retry.delta, 0, "the retry costs nothing");
  assert.equal(progress.rating, rated, "the rating is unchanged by a retry");
  assert.equal(progress.attempts, 2, "the retry is still recorded as an attempt");
  assert.equal(progress.recent.length, 2);
  const third = recordAttempt(progress, puzzle, { solved: false, hints: 0, rate: false, at: "2026-12-05T10:02:00Z" });
  assert.equal(third.progress.rating, rated, "a third try in the same visit is free too");
  assert.equal(third.delta, 0);
});

test("saved progress survives a round trip and rejects junk", () => {
  const puzzle = puzzles[0];
  const { progress } = recordAttempt(emptyProgress(), puzzle, { solved: true, hints: 1 });
  const restored = parseProgress(JSON.stringify(progress));
  assert.equal(restored.rating, progress.rating);
  assert.equal(restored.attempts, 1);
  assert.equal(restored.perPuzzle[puzzle.id].bestHints, 1);
  assert.equal(parseProgress("not json").rating, START_RATING);
  assert.equal(parseProgress(null).rating, START_RATING);
  assert.equal(parseProgress('{"rating":"high"}').rating, START_RATING);
});

test("recent attempts stay bounded", () => {
  const puzzle = puzzles[0];
  let progress = emptyProgress();
  for (let index = 0; index < 45; index += 1) {
    progress = recordAttempt(progress, puzzle, { solved: index % 2 === 0, hints: 0, at: "2026-12-05T10:00:00Z" }).progress;
  }
  assert.equal(progress.recent.length, 30);
  assert.equal(progress.attempts, 45);
});

test("the SQL seed matches the shipped bank, so the database copy cannot drift", async () => {
  const { readFile } = await import("node:fs/promises");
  const sql = await readFile(new URL("../docs/migrations/2026-12-05-puzzles.sql", import.meta.url), "utf8");
  const rows = [...sql.matchAll(/\('([^']+)', '(\w+)', (\d), (\d+), '([^']+)', '(\[[^']*\])'::jsonb, true\)/g)];
  assert.equal(rows.length, puzzles.length, "the migration must seed every puzzle");
  const seeded = new Map(rows.map((row) => [row[1], row]));
  for (const puzzle of puzzles) {
    const row = seeded.get(puzzle.id);
    assert.ok(row, puzzle.id + ": missing from the SQL seed");
    assert.equal(row[2], puzzle.theme, puzzle.id + ": theme drifted");
    assert.equal(Number(row[3]), puzzle.level, puzzle.id + ": level drifted");
    assert.equal(Number(row[4]), puzzle.rating, puzzle.id + ": rating drifted");
    assert.equal(row[5], puzzle.fen, puzzle.id + ": position drifted");
    assert.deepEqual(JSON.parse(row[6]), puzzle.line, puzzle.id + ": solution drifted");
  }
});

test("hiding puzzles cannot change the daily for a day", () => {
  const day = "2026-12-06";
  const pinned = dailyPuzzle(day, puzzles);
  assert.ok(pinned, "the day needs a puzzle");

  // The real incident: nine puzzles were unpublished, the pool changed size, and the daily moved.
  const hidden = puzzles.filter((puzzle) => puzzle.id !== pinned.id).slice(0, 9);
  const afterHiding = puzzles.filter((puzzle) => !hidden.some((gone) => gone.id === puzzle.id));
  assert.equal(afterHiding.length, puzzles.length - 9);
  assert.equal(dailyPuzzle(day, afterHiding).id, pinned.id, "unpublishing must not move the day's puzzle");

  // A different subset of hidden puzzles, still the same day, still the same puzzle.
  const otherHidden = puzzles.filter((puzzle) => puzzle.id !== pinned.id).slice(9, 20);
  const afterOther = puzzles.filter((puzzle) => !otherHidden.some((gone) => gone.id === puzzle.id));
  assert.equal(dailyPuzzle(day, afterOther).id, pinned.id);

  // Adding a puzzle must not move it either.
  const extra = { ...puzzles[0], id: "p-added-later", level: 1 };
  assert.equal(dailyPuzzle(day, [...puzzles, extra]).id, pinned.id);

  // Every player sees the same position for the day whatever order their bank arrives in.
  const shuffled = [...puzzles].reverse();
  assert.equal(dailyPuzzle(day, shuffled).id, pinned.id);
});

test("a day rollover keeps each date's daily fixed", () => {
  // Simulate the calendar walking forward one day at a time across a year boundary, then read the
  // same dates again out of order: every date must still resolve to the puzzle it had.
  const seen = new Map();
  let cursor = "2026-12-20";
  for (let index = 0; index < 40; index += 1) {
    seen.set(cursor, dailyPuzzle(cursor, puzzles).id);
    cursor = new Date(Date.parse(cursor + "T00:00:00Z") + 86400000).toISOString().slice(0, 10);
  }
  assert.ok(seen.has("2026-12-31") && seen.has("2027-01-01"), "the run must cross a year boundary");
  for (const [day, id] of [...seen.entries()].reverse()) {
    assert.equal(dailyPuzzle(day, puzzles).id, id, day + " changed when read again");
  }
  // The rollover is a new day, so it must not be the same puzzle as the day before.
  assert.notEqual(seen.get("2026-12-31"), seen.get("2027-01-01"));
});

test("the frozen rotation is a real, usable pool", () => {
  assert.ok(DAILY_ROTATION.length > 40, "the rotation must be large enough to rotate");
  assert.equal(new Set(DAILY_ROTATION).size, DAILY_ROTATION.length, "no puzzle twice in the rotation");
  const byId = new Map(puzzles.map((puzzle) => [puzzle.id, puzzle]));
  for (const id of DAILY_ROTATION) {
    const puzzle = byId.get(id);
    assert.ok(puzzle, id + " is in the rotation but not in the bank; regenerate scripts/daily-rotation.mjs");
    assert.ok(puzzle.level <= DAILY_MAX_LEVEL, id + " is above the daily level cap");
  }
  assert.ok(new Set(dailyBank(puzzles).map((puzzle) => puzzle.id)).size >= DAILY_ROTATION.length);
});

test("the daily never asks a beginner for a level four or five position", () => {
  assert.equal(DAILY_MAX_LEVEL, 3);
  assert.ok(dailyBank(puzzles).length > 40, "the daily pool must be large enough to rotate");
  let cursor = "2026-12-05";
  for (let index = 0; index < 400; index += 1) {
    const puzzle = dailyPuzzle(cursor, puzzles);
    assert.ok(puzzle.level <= DAILY_MAX_LEVEL, puzzle.id + ": the daily is level " + puzzle.level);
    cursor = previousDay(cursor);
  }
});

test("the daily rotation visits the whole daily pool without repeating itself nearby", () => {
  const day = "2026-12-05";
  const picks = [];
  let cursor = day;
  for (let index = 0; index < 90; index += 1) {
    const puzzle = dailyPuzzle(cursor, puzzles);
    assert.ok(puzzle, "every day must have a puzzle");
    picks.push(puzzle.id);
    cursor = previousDay(cursor);
  }
  assert.ok(new Set(picks).size >= 60, "90 days must cover at least 60 different puzzles, got " + new Set(picks).size);
  assert.ok(new Set(picks).size <= dailyBank(puzzles).length, "the daily only uses its own pool");
  for (let index = 0; index + 14 < picks.length; index += 1) {
    assert.ok(
      !picks.slice(index + 1, index + 15).includes(picks[index]),
      picks[index] + " repeats inside two weeks",
    );
  }
  // Every theme has to show up in a year of dailies, so a level never disappears from the daily card.
  const themes = new Set();
  cursor = day;
  for (let index = 0; index < 365; index += 1) {
    themes.add(dailyPuzzle(cursor, puzzles).theme);
    cursor = previousDay(cursor);
  }
  for (const theme of themeOrder) assert.ok(themes.has(theme), "theme missing from a year of dailies: " + theme);
});

test("motif tags come from the position, not from a label someone typed", () => {
  const seen = new Map();
  for (const puzzle of puzzles) {
    const tags = tagsFor(puzzle);
    assert.deepEqual(tagsFor(puzzle), tags, puzzle.id + ": tags must be stable");
    for (const tag of tags) {
      assert.ok(tagOrder.includes(tag), puzzle.id + ": unknown tag " + tag);
      assert.ok(tagLabels[tag]["ar-EG"] && tagLabels[tag].en, tag + ": label missing");
      seen.set(tag, (seen.get(tag) ?? 0) + 1);
    }
  }
  const tagged = puzzles.filter((puzzle) => tagsFor(puzzle).length > 0).length;
  assert.ok(tagged >= puzzles.length * 0.8, "at least four in five puzzles must carry a motif, got " + tagged);
  assert.ok((seen.get("fork") ?? 0) >= 10, "the bank must have real forks");
  assert.ok((seen.get("hanging") ?? 0) >= 10, "the bank must have real loose pieces");
  assert.ok((seen.get("promotion") ?? 0) >= 10, "the bank must have real promotions");
  // A capture of an undefended piece is a loose piece, and a knight hitting two pieces is a fork.
  assert.ok(tagsFor(puzzles.find((puzzle) => puzzle.id === "p-tac-hang-01")).includes("hanging"));
  assert.ok(tagsFor(puzzles.find((puzzle) => puzzle.id === "p-fork-r-02")).includes("fork"));
});


test("the repetition card moves one box per clean solve and falls back on a failure", () => {
  assert.equal(reviewResult(true, 0), "solved");
  assert.equal(reviewResult(true, 2), "hint");
  assert.equal(reviewResult(false, 0), "failed");
  assert.equal(nextBox(1, "solved"), 2);
  assert.equal(nextBox(4, "solved"), 5);
  assert.equal(nextBox(5, "solved"), 5, "the last box cannot overflow");
  assert.equal(nextBox(3, "hint"), 3, "a hint keeps the card where it is");
  assert.equal(nextBox(4, "failed"), 1, "a failure sends the card back to the first box");
  assert.deepEqual(BOX_DAYS, [0, 2, 5, 10, 21]);
});

test("the next review follows the box interval, and due cards come back in order", () => {
  const today = "2026-12-05";
  const first = puzzles[0].id;
  const second = puzzles[1].id;
  let state = {};
  state = recordReview(state, first, true, 0, today);
  assert.equal(state[first].box, 2);
  assert.equal(state[first].dueOn, "2026-12-07");
  state = recordReview(state, first, true, 0, "2026-12-07");
  assert.equal(state[first].box, 3);
  assert.equal(state[first].dueOn, "2026-12-12");
  state = recordReview(state, second, false, 0, today);
  assert.equal(state[second].box, 1);
  assert.equal(state[second].dueOn, today, "the first box comes back the same day");

  const due = duePuzzles(puzzles, state, today);
  assert.deepEqual(due.map((puzzle) => puzzle.id), [second], "only the failed card is due today");
  const later = duePuzzles(puzzles, state, "2026-12-12");
  assert.equal(later.length, 2, "both cards are due once their day arrives");
  assert.deepEqual(reviewCounts(state, today), { due: 1, waiting: 1, seen: 2 });
});

test("a stored review state survives junk and merges the better-learned card", () => {
  const parsed = parseReview(JSON.stringify({ a: { box: 9, dueOn: "2026-12-30", lastResult: "solved" }, b: { box: 1, dueOn: "nope" }, c: { box: 2, dueOn: "2026-12-06", lastResult: "weird" } }));
  assert.deepEqual(Object.keys(parsed), ["a"], "only the well-formed card is kept");
  assert.equal(parsed.a.box, 5, "the box is clamped to the last one");
  assert.deepEqual(parseReview("not json"), {});
  assert.deepEqual(parseReview(null), {});

  const merged = mergeReview(
    { a: { box: 2, dueOn: "2026-12-07", lastResult: "solved" } },
    { a: { box: 4, dueOn: "2026-12-20", lastResult: "solved" }, b: { box: 1, dueOn: "2026-12-05", lastResult: "failed" } },
  );
  assert.equal(merged.a.box, 4, "the better-learned card wins");
  assert.equal(merged.b.box, 1, "a card only the account knows about is kept");
});

test("a different mating move on the last ply is accepted, not punished", () => {
  const twoMove = puzzles.filter((puzzle) => puzzle.theme === "mate" && puzzle.line.length === 3);
  assert.ok(twoMove.length > 0, "the bank needs two-move mates for this rule to matter");
  for (const puzzle of twoMove) {
    const state = applyMove(puzzle, startSolve(puzzle), {
      from: puzzle.line[0].slice(0, 2),
      to: puzzle.line[0].slice(2, 4),
    });
    assert.equal(state.status, "solving", puzzle.id + ": the first move must be accepted");
    const game = new Chess(state.fen);
    const mates = game.moves({ verbose: true }).filter((move) => {
      const probe = new Chess(state.fen);
      probe.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) });
      return probe.isCheckmate();
    });
    assert.ok(mates.length > 0, puzzle.id + ": the position must be mate in one");
    const chosen = mates.at(-1);
    const solved = applyMove(puzzle, state, { from: chosen.from, to: chosen.to, promotion: chosen.promotion });
    assert.equal(solved.status, "solved", puzzle.id + ": any mating move must finish the puzzle");
  }
});
