import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { matchPath, routes, sitemapPaths } from "../src/lib/routes.ts";
import { catalogs } from "../src/i18n/translate.ts";
import { ABOUT_CONTACT, ABOUT_OPERATOR } from "../src/content/about.ts";

// The install manifest and the who-we-are page are two promises made to a visitor: that the site
// can be installed and looks like itself when it is, and that the page about the project states
// only what is true. Both are checked here against the files themselves, not against the tag
// that loads them: an icon declared at 512x512 but shipped at 32x32 fails a real install.

const ROOT = new URL("..", import.meta.url).pathname;
const manifest = JSON.parse(readFileSync(join(ROOT, "public/manifest.webmanifest"), "utf8"));
const indexHtml = readFileSync(join(ROOT, "index.html"), "utf8");

/** Width and height from a PNG's IHDR, so a wrong-size icon cannot pass by existing. */
function pngSize(path) {
  const bytes = readFileSync(path);
  assert.equal(bytes.subarray(1, 4).toString("ascii"), "PNG", `${path} is not a PNG`);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

test("the manifest names the site in Arabic and installs as a standalone app", () => {
  assert.match(manifest.name, /نَقْلة/);
  assert.match(manifest.short_name, /نَقْلة/);
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.dir, "rtl");
  assert.equal(manifest.lang, "ar");
});

test("the manifest theme colour is the site's own theme colour", () => {
  // index.html declares the browser-UI colour; the installed app must not tint a different one.
  const declared = indexHtml.match(/<meta name="theme-color" content="([^"]+)"/)?.[1];
  assert.ok(declared, "index.html has no theme-color meta tag");
  assert.equal(manifest.theme_color.toLowerCase(), declared.toLowerCase());
});

test("the manifest asks for the sizes browsers install from, including a maskable icon", () => {
  const any = manifest.icons.filter((icon) => (icon.purpose ?? "any").split(" ").includes("any"));
  const maskable = manifest.icons.filter((icon) => (icon.purpose ?? "").split(" ").includes("maskable"));
  for (const size of ["192x192", "512x512"]) {
    assert.ok(any.some((icon) => icon.sizes === size), `no ${size} install icon`);
  }
  assert.ok(maskable.some((icon) => icon.sizes === "512x512"), "no 512x512 maskable icon");
});

test("every icon in the manifest exists, is a PNG, and is the size it claims", () => {
  for (const icon of manifest.icons) {
    const path = join(ROOT, "public", icon.src.replace(/^\//, ""));
    assert.ok(existsSync(path), `${icon.src} is listed but missing`);
    if (icon.type !== "image/png") continue;
    const [width, height] = icon.sizes.split("x").map(Number);
    assert.deepEqual(pngSize(path), { width, height }, `${icon.src} is not ${icon.sizes}`);
  }
});

test("the who-we-are page is a public route and is in the sitemap", () => {
  assert.equal(matchPath("/about").id, "about");
  const route = routes.find((entry) => entry.id === "about");
  assert.equal(route?.public, true);
  assert.ok(sitemapPaths().includes("/about"));
});

test("the page takes its operator and its one contact route from a single decision each", () => {
  // Two shapes and no third: an honest page cannot half-publish an address or a name.
  assert.ok(["independent", "person"].includes(ABOUT_OPERATOR.kind));
  if (ABOUT_OPERATOR.kind === "person") assert.ok(ABOUT_OPERATOR.name.trim().length > 0);
  assert.ok(["none", "email"].includes(ABOUT_CONTACT.kind));
  if (ABOUT_CONTACT.kind === "email") assert.match(ABOUT_CONTACT.address, /^[^\s@]+@[^\s@]+\.[^\s@]+$/);
});

test("no address, phone number or credential is invented in the about and install copy", () => {
  // The page's whole point is that a fact nobody has is left out. A hard-coded inbox, phone
  // number or "certified" claim appearing in any of the ten catalogs fails here.
  for (const [locale, catalog] of Object.entries(catalogs)) {
    for (const [key, value] of Object.entries(catalog)) {
      if (!/^(about|install)\./.test(key)) continue;
      assert.ok(!value.includes("@"), `${locale}.${key} hard-codes an address`);
      assert.ok(!/\+?\d[\d\s-]{7,}/.test(value), `${locale}.${key} hard-codes a number`);
      assert.ok(!/\b(certified|accredited|licensed by|ISO)\b/i.test(value), `${locale}.${key} claims a credential`);
    }
  }
});

test("the page states no figure or social proof it cannot stand behind", () => {
  // An auditor reads this page first. A user count, a founding year, a team size, a rating or a
  // "trusted by" line would be the easiest thing to invent and the first thing to be caught, so
  // the copy carries no numeral at all in any language, and no social-proof phrase.
  const numeral = /[0-9\u0660-\u0669\u06F0-\u06F9]/;
  const proof = /\b(trusted|trusted by|since 20\d\d|team of|certified|accredited|award)\b/i;
  for (const [locale, catalog] of Object.entries(catalogs)) {
    for (const [key, value] of Object.entries(catalog)) {
      if (!/^(about|install)\./.test(key)) continue;
      assert.ok(!numeral.test(value), `${locale}.${key} carries a numeral`);
      assert.ok(!proof.test(value), `${locale}.${key} carries social proof`);
    }
  }
});
