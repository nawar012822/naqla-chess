import test from "node:test";
import assert from "node:assert/strict";
import { descriptionFor, titleFor } from "../src/lib/seo.ts";
import { routes, notFoundRoute } from "../src/lib/routes.ts";
import { LOCALE_CODES } from "../src/i18n/locales/registry.ts";
import { SITE_NAME } from "../src/lib/site.ts";
import { catalogs, ensureAllCatalogs } from "../src/i18n/translate.ts";

// The eight machine-translated catalogs are separate chunks; load them so a sweep over
// every language still covers every language.
await ensureAllCatalogs();

const all = [...routes, notFoundRoute];

test("every page title and description comes from that language's own catalog", () => {
  // A missing key falls back to English, which is how every non-Arabic tab title used to read.
  for (const route of all) {
    for (const locale of LOCALE_CODES) {
      const catalog = catalogs[locale];
      assert.equal(titleFor(locale, route), `${catalog[route.titleKey]} · ${SITE_NAME}`, `${locale}/${route.id} title is not its own`);
      assert.equal(descriptionFor(locale, route), catalog[route.descriptionKey], `${locale}/${route.id} description is not its own`);
    }
  }
});

test("the pages a reader lands on first are actually written in their language", () => {
  // "Messages" and "Notifications" happen to be the same word in French, so the check names real pages.
  for (const id of ["home", "play", "coach", "analysis", "puzzles", "academy", "tournaments"]) {
    const route = all.find((item) => item.id === id);
    for (const locale of LOCALE_CODES) {
      if (locale === "en") continue;
      assert.notEqual(titleFor(locale, route), titleFor("en", route), `${locale} still shows the English title for ${id}`);
    }
  }
});

test("the brand suffix is the same in every language and sits at the end", () => {
  for (const route of all) {
    for (const locale of LOCALE_CODES) {
      const title = titleFor(locale, route);
      assert.ok(title.endsWith(` · ${SITE_NAME}`), `${locale}/${route.id} lost the brand suffix: ${title}`);
      assert.equal(title.split(` · ${SITE_NAME}`).length, 2, `${locale}/${route.id} repeats the brand suffix`);
    }
  }
});

test("a translated title stays inside the length a tab and a share card can show", () => {
  for (const route of all) {
    for (const locale of LOCALE_CODES) {
      const title = titleFor(locale, route);
      assert.ok(title.length <= 70, `${locale}/${route.id} title is ${title.length} characters: ${title}`);
      const description = descriptionFor(locale, route);
      assert.ok(description.trim().length > 0, `${locale}/${route.id} has no description`);
      assert.ok(description.length <= 240, `${locale}/${route.id} description is ${description.length} characters`);
    }
  }
});
