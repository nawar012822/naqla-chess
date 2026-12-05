import { isLocale, type Locale } from "../i18n/translate.ts";

const LOCALE_KEY = "naqla-locale";
const THEME_KEY = "naqla-theme";

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Preferences stay in memory when storage is unavailable (private mode, blocked storage).
  }
}

export function readLocale(): Locale | null {
  const stored = read(LOCALE_KEY);
  return isLocale(stored) ? stored : null;
}

export function writeLocale(locale: Locale) {
  write(LOCALE_KEY, locale);
}

export function readTheme(): "dark" | "light" {
  return read(THEME_KEY) === "dark" ? "dark" : "light";
}

export function writeTheme(theme: "dark" | "light") {
  write(THEME_KEY, theme);
}
