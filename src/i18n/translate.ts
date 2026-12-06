import { arEG, type Catalog, type MessageKey } from "./locales/ar-EG.ts";
import { en } from "./locales/en.ts";
import { LOCALE_CODES, localeMeta, isLocaleCode, type LocaleCode } from "./locales/registry.ts";

export type { Catalog, MessageKey, LocaleCode };

/**
 * The languages the content files carry (lessons, legal documents). Content is written by hand
 * per language, so it keeps the narrow two-language type until catalogs exist for the others.
 */
export type Locale = "ar-EG" | "en";
/** Any language the interface can be shown in; every Locale is also a UiLocale. */
export type UiLocale = LocaleCode;

/** Every language the picker offers, in the order the registry lists them. */
export const locales: UiLocale[] = LOCALE_CODES;
export const defaultLocale: UiLocale = "ar-EG";
/** The language every catalog falls back to before the Egyptian Arabic one. */
export const fallbackLocale: UiLocale = "en";

/**
 * Catalogs that exist today. A language listed in the registry but not here is still selectable:
 * it shows the English text and the picker says its translation is on the way, which is honest
 * and keeps the app usable while a catalog is being written.
 */
export const catalogs: Partial<Record<UiLocale, Catalog>> = {
  "ar-EG": arEG as Catalog,
  en,
};

/**
 * The other eight catalogs are loaded on demand. Together they are most of a megabyte of source,
 * and a visitor who never opens the language picker should not download every language the site
 * speaks. The two hand-written languages are eager so the default interface never waits on a
 * second request; picking another language fetches its catalog once, then it is cached by the
 * module graph and by the service worker like any other build asset.
 */
const loadable: Partial<Record<UiLocale, () => Promise<Catalog>>> = {
  fr: () => import("./locales/fr.ts").then((m) => m.fr as Catalog),
  es: () => import("./locales/es.ts").then((m) => m.es as Catalog),
  de: () => import("./locales/de.ts").then((m) => m.de as Catalog),
  tr: () => import("./locales/tr.ts").then((m) => m.tr as Catalog),
  ru: () => import("./locales/ru.ts").then((m) => m.ru as Catalog),
  ur: () => import("./locales/ur.ts").then((m) => m.ur as Catalog),
  id: () => import("./locales/id.ts").then((m) => m.id as Catalog),
  pt: () => import("./locales/pt.ts").then((m) => m.pt as Catalog),
};

/** True while a language's strings still have to be fetched before it can be shown. */
export function catalogPending(locale: UiLocale): boolean {
  return catalogs[locale] === undefined && loadable[locale] !== undefined;
}

/** Load one language's catalog. Idempotent: a loaded or hand-written language resolves at once. */
export async function ensureCatalog(locale: UiLocale): Promise<void> {
  if (catalogs[locale] !== undefined) return;
  const load = loadable[locale];
  if (!load) return;
  catalogs[locale] = await load();
}

/** Load every lazy catalog. Tests use this so a sweep over all languages still covers all ten. */
export async function ensureAllCatalogs(): Promise<void> {
  await Promise.all((Object.keys(loadable) as UiLocale[]).map((locale) => ensureCatalog(locale)));
}

export { isLocaleCode as isLocale };

export function dirFor(locale: UiLocale): "rtl" | "ltr" {
  return localeMeta(locale).dir;
}

export function htmlLangFor(locale: UiLocale): string {
  return localeMeta(locale).intl;
}

/**
 * How complete a language's interface is: a hand-written catalog, a machine-made one waiting for
 * a native reader, or no catalog yet (English is shown until it exists).
 */
export type TranslationState = "ready" | "machine" | "pending";

export function translationState(locale: UiLocale): TranslationState {
  if (locale === "ar-EG" || locale === "en") return "ready";
  return catalogs[locale] ? "machine" : "pending";
}

/** True when the strings for this language were produced by machine and not yet reviewed. */
export function isMachineTranslated(locale: UiLocale): boolean {
  return localeMeta(locale).machineTranslated && catalogs[locale] !== undefined;
}

/**
 * The content language to use for a UI language. Lessons and legal documents are written by hand
 * per language, so until a catalog exists for a new language its reader gets English content.
 */
export function contentLocale(locale: UiLocale): Locale {
  return locale === "ar-EG" ? "ar-EG" : "en";
}

/** The order a missing string is looked for in: the locale itself, English, then Egyptian Arabic. */
export function fallbackChain(locale: UiLocale): UiLocale[] {
  const chain: UiLocale[] = [locale];
  if (locale !== fallbackLocale) chain.push(fallbackLocale);
  if (locale !== defaultLocale) chain.push(defaultLocale);
  return chain.filter((code) => catalogs[code] !== undefined);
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

/**
 * Text staff saved in the admin panel, merged over the compiled catalogs. Loaded once at startup;
 * when the read fails the catalogs stay exactly as they shipped, so a network problem never
 * empties the interface.
 */
let runtimeOverrides: Partial<Record<UiLocale, Record<string, string>>> = {};

export function setRuntimeOverrides(next: Partial<Record<UiLocale, Record<string, string>>> | null): void {
  runtimeOverrides = next ?? {};
}

/** How many keys the panel has replaced, per locale. Zero means the shipped catalog is in use. */
export function runtimeOverrideCount(locale: UiLocale): number {
  return Object.keys(runtimeOverrides[locale] ?? {}).length;
}

export function translate(locale: UiLocale, key: MessageKey, vars?: TranslateVars): string {
  const override = runtimeOverrides[locale]?.[key];
  if (typeof override === "string" && override.trim() !== "") return interpolate(override, vars);
  for (const code of fallbackChain(locale)) {
    const value = catalogs[code]?.[key];
    if (typeof value === "string" && value.trim() !== "") return interpolate(value, vars);
  }
  return key;
}

/**
 * A count with the right plural form for the language. `forms` names the CLDR categories the
 * language actually uses (English needs one/other, Arabic needs zero/one/two/few/many/other,
 * Russian needs one/few/many/other); anything missing falls back to `other`.
 */
export type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

const pluralRulesCache = new Map<UiLocale, Intl.PluralRules>();

export function plural(locale: UiLocale, count: number, forms: PluralForms): string {
  let rules = pluralRulesCache.get(locale);
  if (!rules) {
    rules = new Intl.PluralRules(localeMeta(locale).intl);
    pluralRulesCache.set(locale, rules);
  }
  const category = rules.select(count);
  return (forms[category] ?? forms.other).replace(/\{count\}/g, String(count));
}

const numberFormatCache = new Map<UiLocale, Intl.NumberFormat>();

export function formatNumber(locale: UiLocale, value: number): string {
  let formatter = numberFormatCache.get(locale);
  if (!formatter) {
    formatter = new Intl.NumberFormat(localeMeta(locale).intl, { maximumFractionDigits: 0 });
    numberFormatCache.set(locale, formatter);
  }
  return formatter.format(value);
}

export function formatDate(locale: UiLocale, value: Date): string {
  return new Intl.DateTimeFormat(localeMeta(locale).intl, {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(value);
}

/**
 * A date with its time, always with a spelled-out month.
 *
 * Numeric shapes like 04/12/2026 are the one date format bidi can scramble inside an Arabic
 * paragraph: the separators and the year run get reordered and the reader sees "042026/12/".
 * A month name has no separator to reorder, so the date stays readable in every locale.
 */
export function formatDateTime(locale: UiLocale, value: Date): string {
  return new Intl.DateTimeFormat(localeMeta(locale).intl, {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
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
