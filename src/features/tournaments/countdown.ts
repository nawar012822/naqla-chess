/**
 * How long until a tournament starts, in the reader's language. Used on the card so a cup that is
 * still ahead reads as a countdown rather than a bare date. Returns null once the start time has
 * passed: the card then shows the real state (open, running, or the needs-two-players line).
 */
export function startsInText(locale: string, startsAt: string, now: number = Date.now()): string | null {
  const target = new Date(startsAt).getTime();
  if (!Number.isFinite(target)) return null;
  const diff = target - now;
  if (diff <= 0) return null;
  const formatter = new Intl.RelativeTimeFormat(locale === "ar-EG" ? "ar-EG" : locale, { numeric: "always" });
  const minutes = Math.round(diff / 60_000);
  if (minutes < 60) return formatter.format(Math.max(1, minutes), "minute");
  const hours = Math.round(minutes / 60);
  if (hours < 24) return formatter.format(hours, "hour");
  return formatter.format(Math.round(hours / 24), "day");
}
