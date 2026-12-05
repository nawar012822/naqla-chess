import type { Puzzle } from "../../content/puzzles.ts";
import { START_RATING, clampRating, nextRating, scoreFor } from "./rating.ts";

/**
 * Saved puzzle attempts and the rating they produce.
 *
 * Signed out, everything lives in this browser and the page says so. Signed in, the same attempt
 * is also sent to the account (see syncToAccount), where the rating is recomputed by a database
 * function so the number is a measured result and not something the browser can set.
 */

const KEY = "naqla-puzzles-v1";
const RECENT_LIMIT = 30;

export type PuzzleAttempt = {
  id: string;
  at: string;
  solved: boolean;
  hints: number;
  ratingBefore: number;
  ratingAfter: number;
};

export type PuzzleRecord = { attempts: number; solved: boolean; bestHints: number | null };

export type PuzzleProgress = {
  rating: number;
  attempts: number;
  solved: number;
  hintsUsed: number;
  perPuzzle: Record<string, PuzzleRecord>;
  /** Cairo days on which the daily challenge was solved, newest last. */
  dailyDays: string[];
  recent: PuzzleAttempt[];
};

export function emptyProgress(): PuzzleProgress {
  return { rating: START_RATING, attempts: 0, solved: 0, hintsUsed: 0, perPuzzle: {}, dailyDays: [], recent: [] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Read the saved progress, ignoring anything that is not shaped like progress. */
export function parseProgress(raw: string | null): PuzzleProgress {
  if (!raw) return emptyProgress();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return emptyProgress();
  }
  if (!isRecord(parsed)) return emptyProgress();
  const perPuzzle: Record<string, PuzzleRecord> = {};
  if (isRecord(parsed.perPuzzle)) {
    for (const [id, value] of Object.entries(parsed.perPuzzle)) {
      if (!isRecord(value)) continue;
      perPuzzle[id] = {
        attempts: typeof value.attempts === "number" ? value.attempts : 0,
        solved: value.solved === true,
        bestHints: typeof value.bestHints === "number" ? value.bestHints : null,
      };
    }
  }
  const recent: PuzzleAttempt[] = Array.isArray(parsed.recent)
    ? parsed.recent.filter(isRecord).map((row) => ({
        id: String(row.id ?? ""),
        at: String(row.at ?? ""),
        solved: row.solved === true,
        hints: typeof row.hints === "number" ? row.hints : 0,
        ratingBefore: typeof row.ratingBefore === "number" ? row.ratingBefore : START_RATING,
        ratingAfter: typeof row.ratingAfter === "number" ? row.ratingAfter : START_RATING,
      }))
    : [];
  return {
    rating: typeof parsed.rating === "number" ? clampRating(parsed.rating) : START_RATING,
    attempts: typeof parsed.attempts === "number" ? parsed.attempts : 0,
    solved: typeof parsed.solved === "number" ? parsed.solved : 0,
    hintsUsed: typeof parsed.hintsUsed === "number" ? parsed.hintsUsed : 0,
    perPuzzle,
    dailyDays: Array.isArray(parsed.dailyDays) ? parsed.dailyDays.filter((day): day is string => typeof day === "string") : [],
    recent: recent.slice(-RECENT_LIMIT),
  };
}

export function readProgress(): PuzzleProgress {
  try {
    return parseProgress(window.localStorage.getItem(KEY));
  } catch {
    return emptyProgress();
  }
}

export function writeProgress(progress: PuzzleProgress): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Progress stays in memory when storage is blocked.
  }
}

export type AttemptInput = { solved: boolean; hints: number; at?: string; day?: string; rate?: boolean };

/**
 * Add one attempt and move the rating by its measured result. Pure, so tests can drive it.
 *
 * `rate: false` records the attempt without touching the rating: a retry of a puzzle the player
 * already attempted in this session costs nothing, while the first attempt still measures.
 */
export function recordAttempt(progress: PuzzleProgress, puzzle: Puzzle, input: AttemptInput): { progress: PuzzleProgress; attempt: PuzzleAttempt; delta: number } {
  const score = scoreFor(input.solved, input.hints);
  const change =
    input.rate === false
      ? { rating: progress.rating, delta: 0 }
      : nextRating({ rating: progress.rating, attempts: progress.attempts, puzzleRating: puzzle.rating, score });
  const attempt: PuzzleAttempt = {
    id: puzzle.id,
    at: input.at ?? new Date().toISOString(),
    solved: input.solved,
    hints: input.hints,
    ratingBefore: progress.rating,
    ratingAfter: change.rating,
  };
  const previous = progress.perPuzzle[puzzle.id];
  const dailyDays = input.day && input.solved && !progress.dailyDays.includes(input.day) ? [...progress.dailyDays, input.day] : progress.dailyDays;
  return {
    attempt,
    delta: change.delta,
    progress: {
      rating: change.rating,
      attempts: progress.attempts + 1,
      solved: progress.solved + (input.solved ? 1 : 0),
      hintsUsed: progress.hintsUsed + Math.max(0, input.hints),
      perPuzzle: {
        ...progress.perPuzzle,
        [puzzle.id]: {
          attempts: (previous?.attempts ?? 0) + 1,
          solved: Boolean(previous?.solved) || input.solved,
          bestHints: input.solved ? Math.min(previous?.bestHints ?? input.hints, input.hints) : previous?.bestHints ?? null,
        },
      },
      dailyDays,
      recent: [...progress.recent, attempt].slice(-RECENT_LIMIT),
    },
  };
}

export function solvedCount(progress: PuzzleProgress): number {
  return Object.values(progress.perPuzzle).filter((record) => record.solved).length;
}

export function isSolved(progress: PuzzleProgress, id: string): boolean {
  return progress.perPuzzle[id]?.solved === true;
}
