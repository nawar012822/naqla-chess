/**
 * Board colours, as data (owner request: more board colours and styles, not one fixed colour).
 *
 * One list drives the picker swatch, the board itself and the coordinates, so a theme cannot look
 * one way in the picker and another on the board. "green" is exactly the board the site shipped
 * with, so nobody's board changes colour until they choose one.
 */
export type BoardThemeId = "green" | "wood" | "blue" | "grey" | "contrast" | "mono" | "tournament" | "walnut" | "midnight" | "stone";

export type BoardThemeLabelKey =
  | "settings.themeGreen"
  | "settings.themeWood"
  | "settings.themeBlue"
  | "settings.themeGrey"
  | "settings.themeContrast"
  | "settings.themeMono"
  | "settings.themeTournament"
  | "settings.themeWalnut"
  | "settings.themeMidnight"
  | "settings.themeStone";

export type BoardTheme = {
  id: BoardThemeId;
  labelKey: BoardThemeLabelKey;
  /** Light square, dark square, and the coordinate letters and numbers. */
  light: string;
  dark: string;
  coord: string;
  /** The last-move wash: a colour that reads on both of this theme's squares. */
  last: string;
};

export const BOARD_THEMES: BoardTheme[] = [
  { id: "green", labelKey: "settings.themeGreen", light: "#e9dfc9", dark: "#78927b", coord: "#5c6357", last: "rgba(220,190,94,.22)" },
  { id: "wood", labelKey: "settings.themeWood", light: "#e8cfa6", dark: "#a9713f", coord: "#6b4a2a", last: "rgba(255,214,64,.42)" },
  { id: "blue", labelKey: "settings.themeBlue", light: "#dfe7ef", dark: "#5c7f9e", coord: "#3f5a70", last: "rgba(255,214,64,.45)" },
  { id: "grey", labelKey: "settings.themeGrey", light: "#e6e6e3", dark: "#8d918d", coord: "#4f534f", last: "rgba(255,200,40,.5)" },
  { id: "contrast", labelKey: "settings.themeContrast", light: "#f7f4ea", dark: "#22322a", coord: "#315f4b", last: "rgba(255,205,60,.5)" },
  { id: "mono", labelKey: "settings.themeMono", light: "#f5f4ef", dark: "#2b2f33", coord: "#3b4045", last: "rgba(255,190,0,.55)" },
  { id: "tournament", labelKey: "settings.themeTournament", light: "#eeeed2", dark: "#5f8a4b", coord: "#3d5a30", last: "rgba(255,214,40,.5)" },
  { id: "walnut", labelKey: "settings.themeWalnut", light: "#e2c8a0", dark: "#6e4529", coord: "#5a3820", last: "rgba(255,220,70,.5)" },
  { id: "midnight", labelKey: "settings.themeMidnight", light: "#cfd8e4", dark: "#2f4562", coord: "#2f4562", last: "rgba(255,210,60,.55)" },
  { id: "stone", labelKey: "settings.themeStone", light: "#efebe3", dark: "#8c8379", coord: "#5d564e", last: "rgba(255,200,40,.5)" },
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
  return { "--sq-light": theme.light, "--sq-dark": theme.dark, "--coord": theme.coord, "--sq-last": theme.last };
}
