import type { SupabaseClient } from "@supabase/supabase-js";
import { refreshAchievementsSoon, supabaseClient } from "../../lib/supabase.ts";
import { START_RATING } from "./rating.ts";
import type { PuzzleAttempt, PuzzleProgress } from "./progress.ts";
import type { ReviewState } from "./review.ts";

/**
 * The account copy of puzzle progress.
 *
 * The rating is never sent from here: record_puzzle_attempt() in the database reads the
 * difficulty rating of the position, applies the same Elo rule the app uses locally and returns
 * the new number. The browser only reports what happened (which puzzle, solved or not, how many
 * hints), and can read back its own rows and nothing else.
 */

export type AccountProgress = {
  rating: number;
  attempts: number;
  solved: number;
  hintsUsed: number;
  dailyDays: string[];
  perPuzzle: Record<string, { solved: boolean; attempts: number }>;
};

export type AttemptResult = { rating: number; delta: number; attempts: number; solved: number; dailyDays: string[] };

async function signedInClient(): Promise<SupabaseClient | null> {
  const client = await supabaseClient();
  if (!client) return null;
  const { data } = await client.auth.getUser();
  return data.user ? client : null;
}

/** The account's saved progress, or null when nobody is signed in. */
export async function loadAccountProgress(): Promise<AccountProgress | null> {
  try {
    const client = await signedInClient();
    if (!client) return null;
    const { data, error } = await client
      .from("puzzle_progress")
      .select("rating, attempts, solved, hints_used, daily_days")
      .maybeSingle();
    if (error) return null;
    const row = data as { rating?: number; attempts?: number; solved?: number; hints_used?: number; daily_days?: string[] } | null;
    const { data: attempts } = await client.from("puzzle_attempts").select("puzzle_id, solved").limit(1000);
    const perPuzzle: Record<string, { solved: boolean; attempts: number }> = {};
    for (const attempt of (attempts ?? []) as { puzzle_id: string; solved: boolean }[]) {
      const current = perPuzzle[attempt.puzzle_id] ?? { solved: false, attempts: 0 };
      perPuzzle[attempt.puzzle_id] = { solved: current.solved || attempt.solved, attempts: current.attempts + 1 };
    }
    return {
      rating: row?.rating ?? START_RATING,
      attempts: row?.attempts ?? 0,
      solved: row?.solved ?? 0,
      hintsUsed: row?.hints_used ?? 0,
      dailyDays: (row?.daily_days ?? []).map((day) => String(day).slice(0, 10)),
      perPuzzle,
    };
  } catch {
    return null;
  }
}

/** Report one attempt. Returns the rating the database computed, or null when it could not be saved. */
export async function sendAttempt(input: { puzzleId: string; solved: boolean; hints: number; day?: string }): Promise<AttemptResult | null> {
  try {
    const client = await signedInClient();
    if (!client) return null;
    const { data, error } = await client.rpc("record_puzzle_attempt", {
      p_puzzle_id: input.puzzleId,
      p_solved: input.solved,
      p_hints: Math.max(0, Math.min(2, Math.round(input.hints))),
      p_day: input.day ?? null,
    });
    if (error) return null;
    const row = (Array.isArray(data) ? data[0] : data) as
      | { rating?: number; delta?: number; attempts?: number; solved?: number; daily_days?: string[] }
      | null;
    if (!row || typeof row.rating !== "number") return null;
    refreshAchievementsSoon();
    return {
      rating: row.rating,
      delta: typeof row.delta === "number" ? row.delta : 0,
      attempts: typeof row.attempts === "number" ? row.attempts : 0,
      solved: typeof row.solved === "number" ? row.solved : 0,
      dailyDays: (row.daily_days ?? []).map((day) => String(day).slice(0, 10)),
    };
  } catch {
    return null;
  }
}

/**
 * Move a device-only history into the account, oldest first, so the account rating ends up where
 * the same attempts would have put it. Returns the account state afterwards, or null.
 */
export async function pushLocalHistory(attempts: PuzzleAttempt[], day?: string): Promise<AccountProgress | null> {
  for (const attempt of attempts) {
    const result = await sendAttempt({ puzzleId: attempt.id, solved: attempt.solved, hints: attempt.hints, day: attempt.solved ? day : undefined });
    if (!result) return null;
  }
  return loadAccountProgress();
}

/** Apply the account's numbers to the device copy, keeping the local attempt log. */
export function mergeAccountProgress(local: PuzzleProgress, account: AccountProgress): PuzzleProgress {
  const perPuzzle = { ...local.perPuzzle };
  for (const [id, record] of Object.entries(account.perPuzzle)) {
    const current = perPuzzle[id];
    perPuzzle[id] = {
      attempts: Math.max(current?.attempts ?? 0, record.attempts),
      solved: Boolean(current?.solved) || record.solved,
      bestHints: current?.bestHints ?? null,
    };
  }
  return {
    ...local,
    rating: account.rating,
    attempts: account.attempts,
    solved: account.solved,
    hintsUsed: account.hintsUsed,
    dailyDays: Array.from(new Set([...local.dailyDays, ...account.dailyDays])).sort(),
    perPuzzle,
  };
}

export type AttemptResultV2 = AttemptResult & {
  puzzleRating: number;
  puzzleDelta: number;
  box: number;
  dueOn: string;
  result: "solved" | "hint" | "failed";
};

/**
 * One attempt, with the per-puzzle rating and the repetition card.
 *
 * record_puzzle_attempt_v2 does the whole thing in the database: it calls the original function for
 * the overall rating and adds the player's rating on this position and the next review day. When the
 * function is not there yet (an older project), this falls back to the original call.
 */
export async function sendAttemptV2(input: { puzzleId: string; solved: boolean; hints: number; day?: string }): Promise<AttemptResultV2 | null> {
  try {
    const client = await signedInClient();
    if (!client) return null;
    const { data, error } = await client.rpc("record_puzzle_attempt_v2", {
      p_puzzle_id: input.puzzleId,
      p_solved: input.solved,
      p_hints: input.hints,
      p_day: input.day ?? null,
    });
    if (error || !data) return null;
    refreshAchievementsSoon();
    const row = data as {
      rating: number;
      delta: number;
      attempts: number;
      solved: number;
      dailyDays: string[] | null;
      puzzleRating: number;
      puzzleDelta: number;
      box: number;
      dueOn: string;
      result: "solved" | "hint" | "failed";
    };
    return {
      rating: row.rating,
      delta: row.delta,
      attempts: row.attempts,
      solved: row.solved,
      dailyDays: (row.dailyDays ?? []).map((day) => String(day).slice(0, 10)),
      puzzleRating: row.puzzleRating,
      puzzleDelta: row.puzzleDelta,
      box: row.box,
      dueOn: String(row.dueOn).slice(0, 10),
      result: row.result,
    };
  } catch {
    return null;
  }
}

/** The account's repetition cards, or null when nobody is signed in. */
export async function loadAccountReview(): Promise<ReviewState | null> {
  try {
    const client = await signedInClient();
    if (!client) return null;
    const { data, error } = await client.from("puzzle_review").select("puzzle_id, box, due_on, last_result").limit(2000);
    if (error) return null;
    const state: ReviewState = {};
    for (const row of (data ?? []) as { puzzle_id: string; box: number; due_on: string; last_result: "solved" | "hint" | "failed" }[]) {
      state[row.puzzle_id] = { box: row.box, dueOn: String(row.due_on).slice(0, 10), lastResult: row.last_result };
    }
    return state;
  } catch {
    return null;
  }
}
