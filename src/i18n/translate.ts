import { arEG, type Catalog, type MessageKey } from "./locales/ar-EG.ts";
import { en } from "./locales/en.ts";

export type { Catalog, MessageKey };
export type Locale = "ar-EG" | "en";

export const locales: Locale[] = ["ar-EG", "en"];
export const defaultLocale: Locale = "ar-EG";

export const catalogs: Record<Locale, Catalog> = {
  "ar-EG": arEG as Catalog,
  en,
};

export function isLocale(value: unknown): value is Locale {
  return value === "ar-EG" || value === "en";
}

export function dirFor(locale: Locale): "rtl" | "ltr" {
  return locale === "ar-EG" ? "rtl" : "ltr";
}

export function htmlLangFor(locale: Locale): string {
  return locale === "ar-EG" ? "ar" : "en";
}

export type TranslateVars = Record<string, string | number>;

/** Replace {name} placeholders. Missing values stay visible so bugs surface instead of printing "undefined". */
export function interpolate(template: string, vars?: TranslateVars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = vars[name];
    return value === undefined ? match : String(value);
  });
}

export function translate(locale: Locale, key: MessageKey, vars?: TranslateVars): string {
  const catalog = catalogs[locale] ?? catalogs[defaultLocale];
  return interpolate(catalog[key] ?? catalogs[defaultLocale][key] ?? key, vars);
}

const numberFormatCache = new Map<Locale, Intl.NumberFormat>();

export function formatNumber(locale: Locale, value: number): string {
  let formatter = numberFormatCache.get(locale);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale === "ar-EG" ? "ar-EG" : "en", { maximumFractionDigits: 0 });
    numberFormatCache.set(locale, formatter);
  }
  return formatter.format(value);
}

export function formatDate(locale: Locale, value: Date): string {
  return new Intl.DateTimeFormat(locale === "ar-EG" ? "ar-EG" : "en", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(value);
}

/** Keys present in the reference catalog but missing or empty in another locale. */
export function missingKeys(reference: Catalog, candidate: Partial<Catalog>): MessageKey[] {
  return (Object.keys(reference) as MessageKey[]).filter((key) => {
    const value = candidate[key];
    return typeof value !== "string" || value.trim() === "";
  });
}

export function extraKeys(reference: Catalog, candidate: Partial<Catalog>): string[] {
  const allowed = new Set(Object.keys(reference));
  return Object.keys(candidate).filter((key) => !allowed.has(key));
}
