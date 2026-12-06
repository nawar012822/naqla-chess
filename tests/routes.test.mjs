import test from "node:test";
import assert from "node:assert/strict";
import { matchPath, normalizePath, notFoundRoute, routes, sitemapPaths } from "../src/lib/routes.ts";
import { catalogs, ensureAllCatalogs } from "../src/i18n/translate.ts";

// The eight machine-translated catalogs are separate chunks; load them so a sweep over
// every language still covers every language.
await ensureAllCatalogs();

test("paths are normalized before matching", () => {
  assert.equal(normalizePath("/play/"), "/play");
  assert.equal(normalizePath("/play?x=1"), "/play");
  assert.equal(normalizePath("/play#top"), "/play");
  assert.equal(normalizePath(""), "/");
  assert.equal(normalizePath("/"), "/");
});

test("known routes resolve and unknown paths fall back to 404", () => {
  assert.equal(matchPath("/").id, "home");
  assert.equal(matchPath("/play").id, "play");
  assert.equal(matchPath("/play/").id, "play");
  assert.equal(matchPath("/coach").id, "coach");
  assert.equal(matchPath("/privacy").id, "privacy");
  assert.equal(matchPath("/nope").id, notFoundRoute.id);
  assert.equal(matchPath("/play/extra").id, notFoundRoute.id);
});

test("every route has a title and description in every locale", () => {
  for (const route of [...routes, notFoundRoute]) {
    for (const [locale, catalog] of Object.entries(catalogs)) {
      assert.ok(catalog[route.titleKey], `${locale} missing title for ${route.path}`);
      assert.ok(catalog[route.descriptionKey], `${locale} missing description for ${route.path}`);
      if (route.navKey) assert.ok(catalog[route.navKey], `${locale} missing nav label for ${route.path}`);
    }
  }
});

test("route paths are unique and start with a slash", () => {
  const paths = routes.map((route) => route.path);
  assert.equal(new Set(paths).size, paths.length);
  for (const path of paths) assert.ok(path.startsWith("/"));
});

test("the sitemap lists only public routes and excludes the 404 page", () => {
  const listed = sitemapPaths();
  assert.ok(listed.includes("/"));
  assert.ok(!listed.includes(notFoundRoute.path));
  assert.equal(listed.length, routes.filter((route) => route.public).length);
});
