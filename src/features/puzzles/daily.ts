import type { Puzzle } from "../../content/puzzles.ts";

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

/** The same puzzle for everyone on the same day, and a different one the next day. */
export function dailyPuzzle(day: string, bank: Puzzle[]): Puzzle | null {
  if (bank.length === 0) return null;
  const sorted = [...bank].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return sorted[hashDay(day) % sorted.length];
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
