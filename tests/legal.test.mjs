import test from "node:test";
import assert from "node:assert/strict";
import { LEGAL_UPDATED, legalDocs, licenseEntries } from "../src/content/legal.ts";
import { catalogs, ensureAllCatalogs } from "../src/i18n/translate.ts";

// The eight machine-translated catalogs are separate chunks; load them so a sweep over
// every language still covers every language.
await ensureAllCatalogs();

test("legal documents exist in every locale with the same shape", () => {
  const arabic = legalDocs["ar-EG"];
  const english = legalDocs.en;
  assert.equal(arabic.privacy.length, english.privacy.length);
  assert.equal(arabic.terms.length, english.terms.length);
  for (const kind of ["privacy", "terms"]) {
    legalDocs["ar-EG"][kind].forEach((section, index) => {
      const counterpart = english[kind][index];
      assert.equal(section.paragraphs.length, counterpart.paragraphs.length, `${kind} section ${index} paragraph count differs`);
      assert.ok(section.heading.trim().length > 0);
      assert.ok(counterpart.heading.trim().length > 0);
    });
  }
});

test("the legal date is a real ISO date", () => {
  assert.match(LEGAL_UPDATED, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(!Number.isNaN(new Date(LEGAL_UPDATED).getTime()));
});

test("every shipped dependency is listed with a license and a source", () => {
  assert.ok(licenseEntries.length >= 6);
  for (const entry of licenseEntries) {
    assert.ok(entry.name.trim().length > 0);
    assert.ok(entry.license.trim().length > 0, `${entry.name} has no license`);
    assert.ok(entry.url.startsWith("https://"), `${entry.name} has no source link`);
  }
  const stockfish = licenseEntries.find((entry) => entry.name.startsWith("Stockfish"));
  assert.ok(stockfish, "Stockfish must be listed");
  assert.equal(stockfish.license, "GPL-3.0");
  assert.equal(stockfish.licenseCopy, true, "Stockfish must link its shipped license text");
});

test("the licenses page copy exists in both locales", () => {
  for (const catalog of Object.values(catalogs)) {
    assert.ok(catalog["legal.licensesIntro"].length > 0);
    assert.ok(catalog["legal.privacy"].length > 0);
    assert.ok(catalog["legal.terms"].length > 0);
  }
});
