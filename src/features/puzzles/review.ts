import type { Puzzle } from "../../content/puzzles.ts";

/**
 * Spaced repetition for puzzles: a Leitner box per position.
 *
 * A clean solve moves the card one box up, a solve that needed a hint keeps it where it is, and a
 * failure sends it back to the first box. The next review is today plus the interval of the box,
 * so a position you have just learned comes back tomorrow-ish and one you know well comes back in
 * three weeks. The same arithmetic runs in record_puzzle_attempt_v2 in the database, so the browser
 * cannot choose its own schedule; this copy keeps the signed-out experience working.
 */

/** Days until the next review, indexed by box (box 1 is the first). */
export const BOX_DAYS = [0, 2, 5, 10, 21];

export const REVIEW_KEY = "naqla.puzzle.review.v1";

export type ReviewResult = "solved" | "hint" | "failed";

export type ReviewEntry = {
  /** Leitner box, 1 to 5. */
  box: number;
  /** The calendar day the position comes back, YYYY-MM-DD. */
  dueOn: string;
  lastResult: ReviewResult;
};

export type ReviewState = Record<string, ReviewEntry>;

/** What one attempt means for the card. */
export function reviewResult(solved: boolean, hints: number): ReviewResult {
  if (!solved) return "failed";
  return hints > 0 ? "hint" : "solved";
}

export function nextBox(box: number, result: ReviewResult): number {
  const current = Math.min(5, Math.max(1, Math.round(box)));
  if (result === "failed") return 1;
  if (result === "hint") return current;
  return Math.min(5, current + 1);
}

/** A calendar day plus a number of days, as YYYY-MM-DD. */
export function addDays(day: string, days: number): string {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function dueOn(today: string, box: number): string {
  const index = Math.min(BOX_DAYS.length, Math.max(1, Math.round(box))) - 1;
  return addDays(today, BOX_DAYS[index]);
}

/** The state after one attempt. */
export function recordReview(state: ReviewState, puzzleId: string, solved: boolean, hints: number, today: string): ReviewState {
  const result = reviewResult(solved, hints);
  const previous = state[puzzleId];
  const box = nextBox(previous?.box ?? 1, result);
  return { ...state, [puzzleId]: { box, dueOn: dueOn(today, box), lastResult: result } };
}

/** Positions that are due today or earlier, the ones that should come back first. */
export function duePuzzles(bank: Puzzle[], state: ReviewState, today: string): Puzzle[] {
  return bank
    .filter((puzzle) => {
      const entry = state[puzzle.id];
      return Boolean(entry) && entry.dueOn <= today;
    })
    .sort((left, right) => {
      const a = state[left.id];
      const b = state[right.id];
      if (a.dueOn !== b.dueOn) return a.dueOn < b.dueOn ? -1 : 1;
      return left.rating - right.rating;
    });
}

/** How many cards are due, how many are waiting, and how many the player has seen at all. */
export function reviewCounts(state: ReviewState, today: string): { due: number; waiting: number; seen: number } {
  const entries = Object.values(state);
  return {
    due: entries.filter((entry) => entry.dueOn <= today).length,
    waiting: entries.filter((entry) => entry.dueOn > today).length,
    seen: entries.length,
  };
}

/** When the player has progress on two devices, the better-learned card wins. */
export function mergeReview(local: ReviewState, account: ReviewState): ReviewState {
  const merged: ReviewState = { ...local };
  for (const [id, entry] of Object.entries(account)) {
    const mine = merged[id];
    if (!mine) {
      merged[id] = entry;
      continue;
    }
    if (entry.box > mine.box || (entry.box === mine.box && entry.dueOn > mine.dueOn)) merged[id] = entry;
  }
  return merged;
}

export function parseReview(raw: string | null): ReviewState {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, { box?: unknown; dueOn?: unknown; lastResult?: unknown }>;
    const state: ReviewState = {};
    for (const [id, entry] of Object.entries(parsed ?? {})) {
      if (!entry || typeof entry !== "object") continue;
      const box = Number(entry.box);
      const due = String(entry.dueOn ?? "");
      const result = String(entry.lastResult ?? "solved");
      if (!Number.isFinite(box) || !/^\d{4}-\d{2}-\d{2}$/.test(due)) continue;
      if (result !== "solved" && result !== "hint" && result !== "failed") continue;
      state[id] = { box: Math.min(5, Math.max(1, Math.round(box))), dueOn: due, lastResult: result };
    }
    return state;
  } catch {
    return {};
  }
}

export function readReview(): ReviewState {
  if (typeof localStorage === "undefined") return {};
  try {
    return parseReview(localStorage.getItem(REVIEW_KEY));
  } catch {
    return {};
  }
}

export function writeReview(state: ReviewState): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(REVIEW_KEY, JSON.stringify(state));
  } catch {
    // A full or blocked storage must never break solving.
  }
}
