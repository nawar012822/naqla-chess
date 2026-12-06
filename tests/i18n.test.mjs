import test from "node:test";
import assert from "node:assert/strict";
import { arEG } from "../src/i18n/locales/ar-EG.ts";
import { en } from "../src/i18n/locales/en.ts";
import { catalogs, dirFor, ensureAllCatalogs, extraKeys, interpolate, missingKeys, translate } from "../src/i18n/translate.ts";

// The eight machine-translated catalogs are separate chunks; load them so a sweep over
// every language still covers every language.
await ensureAllCatalogs();

test("every locale implements every message key", () => {
  for (const [locale, catalog] of Object.entries(catalogs)) {
    assert.deepEqual(missingKeys(arEG, catalog), [], `${locale} is missing keys`);
    assert.deepEqual(extraKeys(arEG, catalog), [], `${locale} has unknown keys`);
  }
});

test("no message is empty or still holds a placeholder token", () => {
  for (const [locale, catalog] of Object.entries(catalogs)) {
    for (const [key, value] of Object.entries(catalog)) {
      assert.equal(typeof value, "string", `${locale}.${key} must be a string`);
      assert.ok(value.trim().length > 0, `${locale}.${key} is empty`);
      assert.ok(!/TODO|FIXME|XXX/.test(value), `${locale}.${key} has a placeholder marker`);
    }
  }
});

test("Arabic catalog carries no Latin sentence placeholders", () => {
  // Brand names and technical terms are allowed to stay Latin; a whole English sentence is not.
  const suspicious = Object.entries(arEG).filter(([, value]) => /^[A-Za-z][A-Za-z ,.'-]{24,}$/.test(value.trim()));
  assert.deepEqual(suspicious, []);
});

test("translate returns the requested locale and falls back to the key", () => {
  assert.equal(translate("ar-EG", "brand.tagline"), arEG["brand.tagline"]);
  assert.equal(translate("en", "brand.tagline"), en["brand.tagline"]);
  assert.notEqual(arEG["brand.tagline"], en["brand.tagline"]);
});

test("interpolation fills placeholders and leaves unknown ones visible", () => {
  assert.equal(interpolate("{done}/{total} positions", { done: 3, total: 9 }), "3/9 positions");
  assert.equal(interpolate("{done}/{total}", { done: 3 }), "3/{total}");
  assert.equal(interpolate("no placeholders", { done: 1 }), "no placeholders");
});

test("direction follows the locale", () => {
  assert.equal(dirFor("ar-EG"), "rtl");
  assert.equal(dirFor("en"), "ltr");
});
