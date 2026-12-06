import type { Localized, Puzzle, PuzzleLevel } from "../../content/puzzles.ts";

/**
 * The puzzle rating: an Elo-style number moved by measured results, never by how a puzzle looks.
 *
 * A solved puzzle with no hint counts as a win, a solved puzzle that needed a hint as a draw, and
 * a failed attempt as a loss, measured against the difficulty rating of the position. The same
 * arithmetic runs in the database function record_puzzle_attempt so the number cannot be set by
 * the browser; this copy keeps the signed-out experience working and is covered by tests.
 */

export const START_RATING = 800;
export const MIN_RATING = 400;
export const MAX_RATING = 2400;

export type PuzzleLevelInfo = {
  id: PuzzleLevel;
  /** Lowest rating that belongs to this level. */
  min: number;
  title: Localized;
  note: Localized;
};

/** The five learning levels the commissioning document asks for, in order. */
export const puzzleLevels: PuzzleLevelInfo[] = [
  { id: 1, min: 0, title: { "ar-EG": "مبتدئ", en: "Beginner" }, note: { "ar-EG": "قطع مكشوفة وكش مات في نقلة", en: "Loose pieces and mate in one" } },
  { id: 2, min: 900, title: { "ar-EG": "مبتدئ متقدم", en: "Advanced beginner" }, note: { "ar-EG": "شوكة وتثبيت وكشف هجوم", en: "Forks, pins and discovered attacks" } },
  { id: 3, min: 1150, title: { "ar-EG": "متوسط", en: "Intermediate" }, note: { "ar-EG": "تضحية وكش مات في نقتلين", en: "Sacrifices and mate in two" } },
  { id: 4, min: 1350, title: { "ar-EG": "متقدم", en: "Advanced" }, note: { "ar-EG": "تكتيكات مركبة ونهايات محسوبة", en: "Combinations and calculated endgames" } },
  { id: 5, min: 1600, title: { "ar-EG": "خبير", en: "Expert" }, note: { "ar-EG": "نهايات تحتاج حساب طويل", en: "Endgames that need long calculation" } },
];

export function levelForRating(rating: number): PuzzleLevel {
  let current: PuzzleLevel = 1;
  for (const level of puzzleLevels) {
    if (rating >= level.min) current = level.id;
  }
  return current;
}

export function levelInfo(id: PuzzleLevel): PuzzleLevelInfo {
  return puzzleLevels.find((level) => level.id === id) ?? puzzleLevels[0];
}

/** What the result is worth: a win, a draw when a hint was needed, or a loss. */
export function scoreFor(solved: boolean, hintsUsed: number): number {
  if (!solved) return 0;
  return hintsUsed > 0 ? 0.5 : 1;
}

export function expectedScore(rating: number, puzzleRating: number): number {
  return 1 / (1 + 10 ** ((puzzleRating - rating) / 400));
}

/** A new rating moves fast, an established one moves slowly. */
export function kFactor(attempts: number): number {
  if (attempts < 10) return 40;
  if (attempts < 30) return 24;
  return 16;
}

export function clampRating(rating: number): number {
  return Math.min(MAX_RATING, Math.max(MIN_RATING, Math.round(rating)));
}

export type RatingChange = { rating: number; delta: number };

/** The rating after one attempt. `attempts` is how many attempts came before it. */
export function nextRating(input: { rating: number; attempts: number; puzzleRating: number; score: number }): RatingChange {
  const expected = expectedScore(input.rating, input.puzzleRating);
  const delta = kFactor(input.attempts) * (input.score - expected);
  const moved = clampRating(input.rating + delta);
  // Solving the puzzle never costs rating, even when a hint was needed; a failed try still does.
  const rating = input.score > 0 && moved < Math.round(input.rating) ? clampRating(input.rating) : moved;
  return { rating, delta: rating - Math.round(input.rating) };
}

export function levelTitleForRating(rating: number, locale: keyof Localized): string {
  return levelInfo(levelForRating(rating)).title[locale];
}

/** Puzzles that belong to one level, easiest first. */
export function puzzlesForLevel(bank: Puzzle[], level: PuzzleLevel): Puzzle[] {
  return bank.filter((puzzle) => puzzle.level === level).sort((a, b) => a.rating - b.rating);
}
