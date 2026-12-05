/**
 * Time controls for online play (spec 5.6: bullet, blitz, rapid, classical and a custom setup).
 * The category of a custom control is computed exactly the way the database does it in
 * time_category_for, so the label the player sees and the category the queue stores agree.
 */

export type Category = "bullet" | "blitz" | "rapid" | "classical";

export const CUSTOM_LIMITS = { minMinutes: 1, maxMinutes: 180, maxIncrementSeconds: 60 } as const;

/** Mirrors public.time_category_for: initial + increment*40 seconds, then three thresholds. */
export function categoryFor(initialMs: number, incrementMs: number): Category {
  const estimate = initialMs / 1000 + (incrementMs / 1000) * 40;
  if (estimate < 180) return "bullet";
  if (estimate < 600) return "blitz";
  if (estimate < 1800) return "rapid";
  return "classical";
}

export type CustomTime = { initialMs: number; incrementMs: number; category: Category; label: string };

/** A custom control, or null when the numbers are outside what the server accepts. */
export function customTimeControl(minutes: number, incrementSeconds: number): CustomTime | null {
  if (!Number.isFinite(minutes) || !Number.isFinite(incrementSeconds)) return null;
  const wholeMinutes = Math.round(minutes);
  const wholeIncrement = Math.round(incrementSeconds);
  if (wholeMinutes < CUSTOM_LIMITS.minMinutes || wholeMinutes > CUSTOM_LIMITS.maxMinutes) return null;
  if (wholeIncrement < 0 || wholeIncrement > CUSTOM_LIMITS.maxIncrementSeconds) return null;
  const initialMs = wholeMinutes * 60000;
  const incrementMs = wholeIncrement * 1000;
  return { initialMs, incrementMs, category: categoryFor(initialMs, incrementMs), label: wholeMinutes + "+" + wholeIncrement };
}
