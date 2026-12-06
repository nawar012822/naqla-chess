import test from "node:test";
import assert from "node:assert/strict";
import { BOARD_THEMES, DEFAULT_BOARD_THEME, boardThemeFor, boardThemeVars, isBoardTheme } from "../src/lib/boardThemes.ts";
import { arEG } from "../src/i18n/locales/ar-EG.ts";
import { catalogs, ensureAllCatalogs } from "../src/i18n/translate.ts";

// The eight machine-translated catalogs are separate chunks; load them so a sweep over
// every language still covers every language.
await ensureAllCatalogs();

/** Relative luminance, so "high contrast" can be checked rather than asserted in a comment. */
function luminance(hex) {
  const value = hex.replace("#", "");
  const channels = [0, 2, 4].map((start) => parseInt(value.slice(start, start + 2), 16) / 255);
  const linear = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(a, b) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

test("the owner's themes are all there, each once, with a colour pair and a name", () => {
  const ids = BOARD_THEMES.map((theme) => theme.id);
  assert.deepEqual(ids, ["green", "wood", "blue", "grey", "contrast", "mono", "tournament", "walnut", "midnight", "stone"]);
  assert.equal(new Set(ids).size, ids.length);
  for (const theme of BOARD_THEMES) {
    assert.match(theme.light, /^#[0-9a-f]{6}$/i, theme.id);
    assert.match(theme.dark, /^#[0-9a-f]{6}$/i, theme.id);
    assert.match(theme.coord, /^#[0-9a-f]{6}$/i, theme.id);
    assert.match(theme.last, /^rgba\(/, theme.id);
    for (const catalog of Object.values(catalogs)) {
      assert.ok(catalog[theme.labelKey]?.trim(), `${theme.id} has no name in one language`);
    }
  }
});

test("the shipped board is still the default, so nobody's board changes on its own", () => {
  assert.equal(DEFAULT_BOARD_THEME, "green");
  assert.equal(boardThemeFor(undefined).id, "green");
  assert.equal(boardThemeFor("wood").light, "#e8cfa6");
  assert.equal(boardThemeFor("nonsense").id, "green");
  assert.equal(isBoardTheme("mono"), true);
  assert.equal(isBoardTheme("plaid"), false);
});

test("every theme's squares are far enough apart to play on", () => {
  for (const theme of BOARD_THEMES) {
    assert.ok(contrast(theme.light, theme.dark) >= 1.6, `${theme.id} squares are too close: ${contrast(theme.light, theme.dark).toFixed(2)}`);
  }
  // The two themes that exist for legibility have to be the strongest.
  const contrastRatio = contrast("#f7f4ea", "#22322a");
  const monoRatio = contrast("#f5f4ef", "#2b2f33");
  assert.ok(contrastRatio >= 8, `contrast theme is ${contrastRatio.toFixed(2)}`);
  assert.ok(monoRatio >= 10, `mono theme is ${monoRatio.toFixed(2)}`);
});

test("the board reads its colours from the theme, never from a hardcoded pair", () => {
  const vars = boardThemeVars(boardThemeFor("blue"));
  assert.deepEqual(vars, { "--sq-light": "#dfe7ef", "--sq-dark": "#5c7f9e", "--coord": "#3f5a70", "--sq-last": "rgba(255,214,64,.45)" });
  // The Arabic names the owner sees.
  assert.equal(arEG["settings.themeMono"], "أبيض وأسود");
  assert.equal(arEG["settings.boardTheme"], "لون الرقعة");
});

test("the database accepts every colour the app can save, and nothing else", async () => {
  // The column's CHECK list and BOARD_THEMES have to agree, or a choice saves fine on this device
  // and is rejected the moment it reaches the account.
  const { readFile } = await import("node:fs/promises");
  const sql = await readFile(new URL("../docs/migrations/2026-12-06-user-settings-board-theme.sql", import.meta.url), "utf8");
  const allowed = sql.match(/board_theme in \(([^)]*)\)/)?.[1].split(",").map((v) => v.trim().replace(/'/g, ""));
  assert.ok(allowed, "the migration has no allowed-value list");
  assert.deepEqual([...allowed].sort(), BOARD_THEMES.map((theme) => theme.id).sort());
});
