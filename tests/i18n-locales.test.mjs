import test from "node:test";
import assert from "node:assert/strict";
import { LOCALES, LOCALE_CODES, isLocaleCode, localeMeta } from "../src/i18n/locales/registry.ts";
import { catalogs, contentLocale, dirFor, ensureAllCatalogs, fallbackChain, formatDate, formatNumber, htmlLangFor, isMachineTranslated, locales, plural, translate } from "../src/i18n/translate.ts";
import { arEG } from "../src/i18n/locales/ar-EG.ts";

// The eight machine-translated catalogs are separate chunks; load them so a sweep over
// every language still covers every language.
await ensureAllCatalogs();

test("the registry lists ten languages, each once, with a direction and an Intl tag", () => {
  assert.equal(LOCALE_CODES.length, 10);
  assert.equal(new Set(LOCALE_CODES).size, 10);
  for (const entry of LOCALES) {
    assert.ok(entry.label.trim().length > 0, `${entry.code} has no name`);
    assert.ok(["rtl", "ltr"].includes(entry.dir));
    assert.doesNotThrow(() => new Intl.DateTimeFormat(entry.intl));
    assert.equal(isLocaleCode(entry.code), true);
  }
  assert.equal(isLocaleCode("fr-CA"), false);
  assert.equal(isLocaleCode(42), false);
});

test("Arabic and Urdu read right to left, the rest left to right", () => {
  assert.equal(dirFor("ar-EG"), "rtl");
  assert.equal(dirFor("ur"), "rtl");
  for (const code of ["en", "fr", "es", "de", "tr", "ru", "id", "pt"]) assert.equal(dirFor(code), "ltr");
  assert.equal(htmlLangFor("ar-EG"), "ar-EG");
  assert.equal(htmlLangFor("ur"), "ur");
});

test("the picker offers every registry language, in registry order", () => {
  assert.deepEqual(locales, LOCALE_CODES);
});

test("a language without a catalog shows the English text, then Arabic, never a raw key", () => {
  const key = "brand.tagline";
  // Every registry language has a catalog now, so remove one to prove the fallback still works.
  const saved = catalogs.pt;
  delete catalogs.pt;
  try {
    assert.equal(translate("pt", key), catalogs.en[key]);
    assert.deepEqual(fallbackChain("pt"), ["en", "ar-EG"]);
  } finally {
    catalogs.pt = saved;
  }
  assert.equal(translate("ar-EG", key), arEG[key]);
  // A key that exists in neither catalog still comes back as the key, not as undefined.
  assert.equal(translate("pt", "no.such.key"), "no.such.key");
  // fr does have one now, so it is asked first.
  assert.deepEqual(fallbackChain("fr"), ["fr", "en", "ar-EG"]);
  // Arabic falls back to English for a key that is missing there.
  assert.deepEqual(fallbackChain("ar-EG"), ["ar-EG", "en"]);
  assert.deepEqual(fallbackChain("en"), ["en", "ar-EG"]);
});

test("only a language that has a catalog can be marked machine translated", () => {
  assert.equal(isMachineTranslated("ar-EG"), false);
  assert.equal(isMachineTranslated("en"), false);
  // No catalog yet, so nothing is being shown in that language.
  assert.equal(isMachineTranslated("fr"), true);
  assert.equal(isMachineTranslated("es"), true);
  assert.equal(isMachineTranslated("de"), true);
  assert.equal(isMachineTranslated("tr"), true);
  assert.equal(isMachineTranslated("pt"), true);
  assert.equal(isMachineTranslated("id"), true);
});

test("content falls back to English for a language whose content is not written", () => {
  assert.equal(contentLocale("ar-EG"), "ar-EG");
  assert.equal(contentLocale("en"), "en");
  assert.equal(contentLocale("fr"), "en");
  assert.equal(contentLocale("ur"), "en");
});

test("plural picks the form the language actually uses", () => {
  const en = { one: "{count} move", other: "{count} moves" };
  assert.equal(plural("en", 1, en), "1 move");
  assert.equal(plural("en", 3, en), "3 moves");
  const ar = { zero: "مفيش نقلات", one: "نقلة واحدة", two: "نقلتين", few: "{count} نقلات", many: "{count} نقلة", other: "{count} نقلة" };
  assert.equal(plural("ar-EG", 0, ar), "مفيش نقلات");
  assert.equal(plural("ar-EG", 1, ar), "نقلة واحدة");
  assert.equal(plural("ar-EG", 2, ar), "نقلتين");
  assert.equal(plural("ar-EG", 5, ar), "5 نقلات");
  const ru = { one: "{count} ход", few: "{count} хода", many: "{count} ходов", other: "{count} хода" };
  assert.equal(plural("ru", 1, ru), "1 ход");
  assert.equal(plural("ru", 3, ru), "3 хода");
  assert.equal(plural("ru", 7, ru), "7 ходов");
  // A language with only "other" still works.
  assert.equal(plural("id", 4, { other: "{count} langkah" }), "4 langkah");
});

test("numbers and dates follow each language", () => {
  assert.equal(formatNumber("ar-EG", 1234), new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 0 }).format(1234));
  assert.equal(formatNumber("de", 1234), new Intl.NumberFormat("de", { maximumFractionDigits: 0 }).format(1234));
  const date = new Date(Date.UTC(2026, 11, 5, 12));
  assert.equal(formatDate("fr", date), new Intl.DateTimeFormat("fr", { year: "numeric", month: "long", day: "numeric" }).format(date));
  assert.equal(formatDate("ur", date), new Intl.DateTimeFormat("ur", { year: "numeric", month: "long", day: "numeric" }).format(date));
});

test("a registry language without a catalog is not silently claimed as translated", () => {
  assert.equal(localeMeta("pt").machineTranslated, true);
  assert.ok(catalogs.fr && catalogs.es && catalogs.de && catalogs.tr && catalogs.ru && catalogs.ur && catalogs.id && catalogs.pt, "all ten catalogs are in place");
  for (const code of Object.keys(catalogs)) assert.ok(LOCALE_CODES.includes(code), `${code} is not in the registry`);
});
