/**
 * The languages NAQLA offers, in one place.
 *
 * Adding a language is: add its row here, add its catalog file, register it in translate.ts.
 * Nothing else in the app has to know a language exists. Every entry carries its own name (the
 * thing a speaker looks for in a list), its direction, the BCP 47 tag used for dates and
 * numbers, and whether a native speaker has reviewed its strings yet.
 */

export type LocaleCode = "ar-EG" | "en" | "fr" | "es" | "de" | "tr" | "ru" | "ur" | "id" | "pt";

export type LocaleMeta = {
  code: LocaleCode;
  /** The language's own name, as a speaker writes it. */
  label: string;
  english: string;
  dir: "rtl" | "ltr";
  /** BCP 47 tag for Intl.DateTimeFormat and Intl.NumberFormat. */
  intl: string;
  /**
   * True until a native speaker has read the catalog. The site says so where the language is
   * chosen, so nobody mistakes a machine translation for a reviewed one.
   */
  machineTranslated: boolean;
};

export const LOCALES: readonly LocaleMeta[] = [
  { code: "ar-EG", label: "العربية (مصر)", english: "Arabic (Egypt)", dir: "rtl", intl: "ar-EG", machineTranslated: false },
  { code: "en", label: "English", english: "English", dir: "ltr", intl: "en", machineTranslated: false },
  { code: "fr", label: "Français", english: "French", dir: "ltr", intl: "fr", machineTranslated: true },
  { code: "es", label: "Español", english: "Spanish", dir: "ltr", intl: "es", machineTranslated: true },
  { code: "de", label: "Deutsch", english: "German", dir: "ltr", intl: "de", machineTranslated: true },
  { code: "tr", label: "Türkçe", english: "Turkish", dir: "ltr", intl: "tr", machineTranslated: true },
  { code: "ru", label: "Русский", english: "Russian", dir: "ltr", intl: "ru", machineTranslated: true },
  { code: "ur", label: "اردو", english: "Urdu", dir: "rtl", intl: "ur", machineTranslated: true },
  { code: "id", label: "Bahasa Indonesia", english: "Indonesian", dir: "ltr", intl: "id", machineTranslated: true },
  { code: "pt", label: "Português", english: "Portuguese", dir: "ltr", intl: "pt", machineTranslated: true },
];

export const LOCALE_CODES: LocaleCode[] = LOCALES.map((entry) => entry.code);

export function isLocaleCode(value: unknown): value is LocaleCode {
  return typeof value === "string" && LOCALES.some((entry) => entry.code === value);
}

export function localeMeta(code: LocaleCode): LocaleMeta {
  return LOCALES.find((entry) => entry.code === code) ?? LOCALES[0];
}
