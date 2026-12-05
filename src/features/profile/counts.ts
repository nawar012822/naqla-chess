/**
 * Count phrases with the right Arabic plural form (zero / one / two / few / many / other).
 *
 * Arabic does not agree with a bare number the way English does: "0 دروس" and "9 درس" are both
 * wrong, and the boundaries sit at 3, 11 and 100. The wording lives in the catalogs so each
 * language keeps its own; plural() picks the CLDR category for the locale.
 */
import { plural, type UiLocale } from "../../i18n/translate.ts";
import type { MessageKey } from "../../i18n/locales/ar-EG.ts";

type T = (key: MessageKey, vars?: Record<string, string | number>) => string;

function forms(t: T, prefix: string) {
  return {
    zero: t(`${prefix}.zero` as MessageKey),
    one: t(`${prefix}.one` as MessageKey),
    two: t(`${prefix}.two` as MessageKey),
    few: t(`${prefix}.few` as MessageKey),
    many: t(`${prefix}.many` as MessageKey),
    other: t(`${prefix}.other` as MessageKey),
  };
}

/** "لسه مبدئش" / "خلص درس واحد" / "خلص 9 دروس" - the lessons line on a profile. */
export function lessonsDoneText(t: T, locale: UiLocale, count: number): string {
  return plural(locale, count, forms(t, "player.lessons"));
}

/** "مفيش مباريات" / "مباراة واحدة" / "9 مباريات" - a rated-game count next to a rating. */
export function gamesCountText(t: T, locale: UiLocale, count: number): string {
  return plural(locale, count, forms(t, "social.boardGamesShort"));
}

/** Just the noun phrase, for sentences that carry their own wording: "9 دروس". */
export function lessonCountText(t: T, locale: UiLocale, count: number): string {
  return plural(locale, count, forms(t, "profile.lessonCount"));
}
