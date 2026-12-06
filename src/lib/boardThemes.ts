/**
 * Board colours, as data (owner request: more board colours and styles, not one fixed colour).
 *
 * One list drives the picker swatch, the board itself and the coordinates, so a theme cannot look
 * one way in the picker and another on the board. "green" is exactly the board the site shipped
 * with, so nobody's board changes colour until they choose one.
 */
export type BoardThemeId = "green" | "wood" | "blue" | "grey" | "contrast" | "mono";

export type BoardThemeLabelKey =
  | "settings.themeGreen"
  | "settings.themeWood"
  | "settings.themeBlue"
  | "settings.themeGrey"
  | "settings.themeContrast"
  | "settings.themeMono";

export type BoardTheme = {
  id: BoardThemeId;
  labelKey: BoardThemeLabelKey;
  /** Light square, dark square, and the coordinate letters and numbers. */
  light: string;
  dark: string;
  coord: string;
};

export const BOARD_THEMES: BoardTheme[] = [
  { id: "green", labelKey: "settings.themeGreen", light: "#e9dfc9", dark: "#78927b", coord: "#5c6357" },
  { id: "wood", labelKey: "settings.themeWood", light: "#e8cfa6", dark: "#a9713f", coord: "#6b4a2a" },
  { id: "blue", labelKey: "settings.themeBlue", light: "#dfe7ef", dark: "#5c7f9e", coord: "#3f5a70" },
  { id: "grey", labelKey: "settings.themeGrey", light: "#e6e6e3", dark: "#8d918d", coord: "#4f534f" },
  { id: "contrast", labelKey: "settings.themeContrast", light: "#f7f4ea", dark: "#22322a", coord: "#315f4b" },
  { id: "mono", labelKey: "settings.themeMono", light: "#f5f4ef", dark: "#2b2f33", coord: "#3b4045" },
];

export const DEFAULT_BOARD_THEME: BoardThemeId = "green";

export function isBoardTheme(value: string | null | undefined): value is BoardThemeId {
  return BOARD_THEMES.some((theme) => theme.id === value);
}

export function boardThemeFor(id: BoardThemeId | string | null | undefined): BoardTheme {
  return BOARD_THEMES.find((theme) => theme.id === id) ?? BOARD_THEMES[0];
}

/** The CSS custom properties the board and its coordinates read. */
export function boardThemeVars(theme: BoardTheme): Record<string, string> {
  return { "--sq-light": theme.light, "--sq-dark": theme.dark, "--coord": theme.coord };
}
