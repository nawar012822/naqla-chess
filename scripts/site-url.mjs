#!/usr/bin/env node
/**
 * Writes the crawler files for the canonical host, and fails the build if the
 * hostname has drifted.
 *
 * The hostname lives in one place, src/lib/site.ts. This script reads it from
 * there, so the sitemap and robots.txt cannot name a host the site does not
 * serve from, which is how they ended up pointing at the old Vercel address.
 *
 * Run after `vite build`: it writes dist/robots.txt and dist/sitemap.xml, then
 * scans dist for any other hostname and fails if one appears.
 */
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";

const SITE_SOURCE = "src/lib/site.ts";
const DIST = "dist";

function readHost() {
  const source = readFileSync(SITE_SOURCE, "utf8");
  const match = source.match(/SITE_HOST\s*=\s*"([^"]+)"/);
  if (!match) throw new Error(`could not read SITE_HOST from ${SITE_SOURCE}`);
  return match[1];
}

const HOST = readHost();
const SITE_URL = `https://${HOST}`;

// Public routes only; a private page must never be advertised to crawlers.
const PAGES = [
  ["/", "weekly", "1.0"],
  ["/play", "weekly", "0.9"],
  ["/coach", "weekly", "0.8"],
  ["/academy", "weekly", "0.8"],
  ["/puzzles", "weekly", "0.8"],
  ["/analysis", "monthly", "0.6"],
  ["/tournaments", "weekly", "0.6"],
  ["/community", "weekly", "0.6"],
  ["/friends", "monthly", "0.5"],
  ["/leaderboard", "daily", "0.5"],
  ["/profile", "monthly", "0.4"],
  ["/settings", "monthly", "0.4"],
  ["/privacy", "yearly", "0.3"],
  ["/terms", "yearly", "0.3"],
  ["/licenses", "yearly", "0.3"],
];

const robots = `User-agent: *
Allow: /
Disallow: /404

Sitemap: ${SITE_URL}/sitemap.xml
`;

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${PAGES.map(([path, freq, priority]) => `  <url><loc>${SITE_URL}${path}</loc><changefreq>${freq}</changefreq><priority>${priority}</priority></url>`).join("\n")}
</urlset>
`;

if (!existsSync(DIST)) throw new Error("dist/ is missing; run this after vite build");
writeFileSync(join(DIST, "robots.txt"), robots);
writeFileSync(join(DIST, "sitemap.xml"), sitemap);

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) yield* walk(full);
    else yield full;
  }
}

const drift = [];
for (const file of walk(DIST)) {
  if (!/\.(html|txt|xml|webmanifest|json|js|css)$/.test(file)) continue;
  const text = readFileSync(file, "utf8");
  for (const match of text.matchAll(/https:\/\/([a-z0-9.-]+\.(?:pages\.dev|vercel\.app))/g)) {
    if (match[1] !== HOST) drift.push(`${file}: ${match[1]}`);
  }
}
if (drift.length) {
  console.error(`The build names a host other than ${HOST}:\n${drift.join("\n")}`);
  process.exit(1);
}

console.log(`Crawler files written for ${SITE_URL} (${PAGES.length} pages), no stray hostnames in dist.`);
