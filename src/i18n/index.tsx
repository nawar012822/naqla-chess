import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { readLocale, writeLocale } from "../lib/prefs.ts";
import { catalogs as catalogsRef } from "./translate.ts";
import {
  contentLocale,
  defaultLocale,
  dirFor,
  htmlLangFor,
  isMachineTranslated,
  translationState,
  type TranslationState,
  setRuntimeOverrides,
  translate,
  type Locale,
  type MessageKey,
  type TranslateVars,
  type UiLocale,
} from "./translate.ts";
import { LOCALES, type LocaleMeta } from "./locales/registry.ts";
import { loadRuntimeOverrides } from "./runtime-overrides.ts";
import { ensureCatalog } from "./translate.ts";

export type I18nValue = {
  /** The chosen interface language. */
  uiLocale: UiLocale;
  /** The language content (lessons, legal) is read in: the same, or English for a new language. */
  locale: Locale;
  dir: "rtl" | "ltr";
  lang: string;
  isRtl: boolean;
  setLocale: (next: UiLocale) => void;
  toggleLocale: () => void;
  /** True when this language's strings are machine translation, not a reviewed catalog. */
  machineTranslated: boolean;
  /** "ready", "machine" (awaiting review) or "pending" (no catalog, English shown). */
  translationState: TranslationState;
  /** Every language the picker offers, with its own name and direction. */
  languages: readonly LocaleMeta[];
  t: (key: MessageKey, vars?: TranslateVars) => string;
};

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<UiLocale>(() => readLocale() ?? defaultLocale);
  // Bumped when the panel's text arrives, so every screen re-renders with it.
  const [overridesRevision, setOverridesRevision] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const map = await loadRuntimeOverrides();
      if (cancelled || !map) return;
      setRuntimeOverrides(map);
      setOverridesRevision((n) => n + 1);
    })();
    return () => { cancelled = true; };
  }, []);

  // A machine-translated language's catalog is a separate chunk: wait for it before rendering,
  // so the interface never flashes English under a chosen language. The two hand-written
  // languages are eager and never wait.
  const [catalogReady, setCatalogReady] = useState(() => catalogsRef[locale] !== undefined);
  useEffect(() => {
    if (catalogsRef[locale] !== undefined) {
      setCatalogReady(true);
      return;
    }
    let cancelled = false;
    setCatalogReady(false);
    void ensureCatalog(locale).then(() => {
      if (cancelled) return;
      setOverridesRevision((n) => n + 1);
      setCatalogReady(true);
    });
    return () => { cancelled = true; };
  }, [locale]);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = htmlLangFor(locale);
    root.dir = dirFor(locale);
  }, [locale, overridesRevision]);

  const setLocale = useCallback((next: UiLocale) => {
    setLocaleState(next);
    writeLocale(next);
  }, []);

  const value = useMemo<I18nValue>(() => {
    const dir = dirFor(locale);
    return {
      uiLocale: locale,
      locale: contentLocale(locale),
      dir,
      lang: htmlLangFor(locale),
      isRtl: dir === "rtl",
      setLocale,
      toggleLocale: () => setLocale(locale === "ar-EG" ? "en" : "ar-EG"),
      machineTranslated: isMachineTranslated(locale),
      translationState: translationState(locale),
      languages: LOCALES,
      t: (key, vars) => translate(locale, key, vars),
    };
  }, [locale, setLocale]);

  if (!catalogReady) return null;
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside I18nProvider");
  return value;
}

export type { Locale, UiLocale, MessageKey };
