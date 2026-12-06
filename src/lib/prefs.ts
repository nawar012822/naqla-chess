import { isLocale, type UiLocale } from "../i18n/translate.ts";
import { DEFAULT_BOARD_THEME, isBoardTheme, type BoardThemeId } from "./boardThemes.ts";

const LOCALE_KEY = "naqla-locale";
const THEME_KEY = "naqla-theme";
const PIECE_SET_KEY = "naqla-piece-set";
const BOARD_STYLE_KEY = "naqla-board-style";
const BOARD_THEME_KEY = "naqla-board-theme";
const PLAY_COLOR_KEY = "naqla-play-color";
const PLAY_CLOCK_KEY = "naqla-play-clock";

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

export function readLocale(): UiLocale | null {
  const stored = read(LOCALE_KEY);
  return isLocale(stored) ? stored : null;
}

export function writeLocale(locale: UiLocale) {
  write(LOCALE_KEY, locale);
}

export function readTheme(): "dark" | "light" {
  return read(THEME_KEY) === "dark" ? "dark" : "light";
}

export function writeTheme(theme: "dark" | "light") {
  write(THEME_KEY, theme);
}

export type PieceSet = "classic" | "outline" | "solid";
export type BoardStyle = "2d" | "3d";

const PIECE_SETS: PieceSet[] = ["classic", "outline", "solid"];

export function readPieceSet(): PieceSet {
  const stored = read(PIECE_SET_KEY);
  return PIECE_SETS.includes(stored as PieceSet) ? (stored as PieceSet) : "classic";
}

export function writePieceSet(set: PieceSet) {
  write(PIECE_SET_KEY, set);
}

export function readBoardTheme(): BoardThemeId {
  const stored = read(BOARD_THEME_KEY);
  return isBoardTheme(stored) ? stored : DEFAULT_BOARD_THEME;
}

export function writeBoardTheme(theme: BoardThemeId) {
  write(BOARD_THEME_KEY, theme);
}

export function readBoardStyle(): BoardStyle {
  return read(BOARD_STYLE_KEY) === "3d" ? "3d" : "2d";
}

export function writeBoardStyle(style: BoardStyle) {
  write(BOARD_STYLE_KEY, style);
}


export function readPlayColor(): "w" | "b" | "random" {
  const stored = read(PLAY_COLOR_KEY);
  return stored === "w" || stored === "b" || stored === "random" ? stored : "w";
}

export function writePlayColor(choice: "w" | "b" | "random") {
  write(PLAY_COLOR_KEY, choice);
}

export function readPlayClock(): string {
  return read(PLAY_CLOCK_KEY) ?? "rapid-10-0";
}

export function writePlayClock(id: string) {
  write(PLAY_CLOCK_KEY, id);
}
