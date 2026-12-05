import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { readLocale, writeLocale } from "../lib/prefs.ts";
import {
  defaultLocale,
  dirFor,
  htmlLangFor,
  translate,
  type Locale,
  type MessageKey,
  type TranslateVars,
} from "./translate.ts";

export type I18nValue = {
  locale: Locale;
  dir: "rtl" | "ltr";
  lang: string;
  isRtl: boolean;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
  t: (key: MessageKey, vars?: TranslateVars) => string;
};

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => readLocale() ?? defaultLocale);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = htmlLangFor(locale);
    root.dir = dirFor(locale);
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    writeLocale(next);
  }, []);

  const value = useMemo<I18nValue>(() => {
    const dir = dirFor(locale);
    return {
      locale,
      dir,
      lang: htmlLangFor(locale),
      isRtl: dir === "rtl",
      setLocale,
      toggleLocale: () => setLocale(locale === "ar-EG" ? "en" : "ar-EG"),
      t: (key, vars) => translate(locale, key, vars),
    };
  }, [locale, setLocale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside I18nProvider");
  return value;
}

export type { Locale, MessageKey };
