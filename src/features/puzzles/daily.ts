import type { Puzzle } from "../../content/puzzles.ts";
import { DAILY_ROTATION } from "../../content/daily-rotation.ts";

/**
 * The daily challenge.
 *
 * One position per calendar day, chosen from the bank by a fixed hash of the date, so every
 * visitor sees the same puzzle on the same day without a server call. The day is the Cairo
 * calendar day, which is the timezone the platform runs in.
 */

export const PUZZLE_TIMEZONE = "Africa/Cairo";

/** The calendar day as YYYY-MM-DD in the given timezone. */
export function dayKey(date: Date, timeZone: string = PUZZLE_TIMEZONE): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function hashDay(day: string): number {
  let hash = 7;
  for (const character of day) hash = (hash * 31 + character.charCodeAt(0)) % 1000003;
  return hash;
}

/** The calendar day as a whole number of days since 1970, so consecutive days are consecutive. */
export function dayNumber(day: string): number {
  const [year, month, date] = day.split("-").map(Number);
  return Math.floor(Date.UTC(year, month - 1, date) / 86400000);
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/**
 * A step that is coprime with the bank size, so walking the bank by that step visits every puzzle
 * once before anything repeats. The golden-ratio step keeps neighbouring days far apart in the
 * sorted list, so two easy puzzles in a row do not land next to each other.
 */
export function dailyStep(size: number): number {
  if (size < 2) return 1;
  let step = Math.max(1, Math.round(size * 0.618));
  while (gcd(step, size) !== 1) step += 1;
  return step % size || 1;
}

/**
 * The puzzles the daily may use: levels one to three only, so a beginner never opens the app on a
 * brutal position. The daily is still the same position for every player on the same day.
 */
export const DAILY_MAX_LEVEL = 3;

export function dailyBank(bank: Puzzle[]): Puzzle[] {
  const approachable = bank.filter((puzzle) => puzzle.level <= DAILY_MAX_LEVEL);
  return approachable.length > 0 ? approachable : bank;
}

/**
 * The same puzzle for everyone on the same day, and a different one the next day.
 *
 * The day's position is taken from the frozen rotation, never from the bank the page happens to
 * be showing. Hiding or adding a puzzle therefore cannot move any date's puzzle: if the day's
 * pinned puzzle is hidden, the walk moves to the next published one in the same frozen order,
 * which still gives every player the same position for that date.
 */
export function dailyPuzzle(day: string, bank: Puzzle[]): Puzzle | null {
  if (bank.length === 0) return null;
  const byId = new Map(bank.map((puzzle) => [puzzle.id, puzzle]));
  const rotation = DAILY_ROTATION.length > 0 ? DAILY_ROTATION : dailyBank(bank).map((puzzle) => puzzle.id);
  const step = dailyStep(rotation.length);
  const start = ((dayNumber(day) * step) % rotation.length + rotation.length) % rotation.length;
  for (let offset = 0; offset < rotation.length; offset += 1) {
    const puzzle = byId.get(rotation[(start + offset) % rotation.length]);
    if (puzzle) return puzzle;
  }
  // Nothing from the rotation is published right now: fall back to the visible bank, still in a
  // fixed order so the same day keeps giving the same puzzle.
  const sorted = [...bank].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return sorted[0] ?? null;
}

/** The calendar day before a YYYY-MM-DD day. */
export function previousDay(day: string): string {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

/** Consecutive solved days counting back from today (or from yesterday when today is still open). */
export function streakFrom(solvedDays: string[], today: string): number {
  const days = new Set(solvedDays);
  let cursor = days.has(today) ? today : previousDay(today);
  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor = previousDay(cursor);
  }
  return streak;
}
