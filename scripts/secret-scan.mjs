#!/usr/bin/env node
/**
 * Secret scanner for the working tree and the whole git history.
 *
 *   node scripts/secret-scan.mjs            # tracked files in the working tree
 *   node scripts/secret-scan.mjs --history  # every commit, every diff
 *
 * Prints one line per hit with the pattern name and where it was found. The
 * matched text is masked, so running this never copies a live key into a log.
 * Exit code 1 when anything is found.
 *
 * The pattern set is checked against a known-positive fixture in
 * tests/secret-scan.test.mjs, so a silent regex mistake shows up as a failing
 * test rather than as a clean scan.
 */
import { execFileSync } from "node:child_process";

export const PATTERNS = [
  { name: "supabase-secret-key", re: /sb_secret_[A-Za-z0-9_-]{20,}/g },
  { name: "supabase-access-token", re: /sbp_[a-f0-9]{32,}/g },
  { name: "github-token", re: /gh[pousr]_[A-Za-z0-9]{30,}/g },
  { name: "github-pat", re: /github_pat_[A-Za-z0-9_]{20,}/g },
  { name: "aws-access-key", re: /AKIA[0-9A-Z]{16}/g },
  { name: "google-api-key", re: /AIza[0-9A-Za-z_-]{35}/g },
  { name: "groq-key", re: /gsk_[A-Za-z0-9]{40,}/g },
  { name: "openrouter-key", re: /sk-or-v1-[a-f0-9]{32,}/g },
  { name: "openai-key", re: /sk-(?!or-v1-)[A-Za-z0-9]{32,}/g },
  { name: "vercel-token", re: /vcp_[A-Za-z0-9]{20,}/g },
  { name: "cloudflare-token", re: /cfut_[A-Za-z0-9]{30,}/g },
  { name: "slack-token", re: /xox[baprs]-[A-Za-z0-9-]{10,}/g },
  { name: "jwt", re: /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g },
  { name: "private-key-block", re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/g },
];

export function mask(text) {
  if (text.length <= 10) return text.slice(0, 2) + "...";
  return text.slice(0, 6) + "..." + text.slice(-2);
}

/** Scan one blob of text. `where` is a label used in the report. */
// Files that hold fabricated keys on purpose (the known-positive fixtures).
export const ALLOWLIST = new Set(["tests/secret-scan.test.mjs"]);

export function scanText(text, where = "") {
  const hits = [];
  for (const { name, re } of PATTERNS) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      const line = text.slice(0, m.index).split("\n").length;
      hits.push({ pattern: name, where, line, sample: mask(m[0]) });
      if (m[0].length === 0) re.lastIndex++;
    }
  }
  return hits;
}

export function scanWorkingTree() {
  const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
  const hits = [];
  for (const file of files) {
    if (ALLOWLIST.has(file)) continue;
    let text;
    try {
      text = execFileSync("git", ["show", `:${file}`], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    } catch {
      continue;
    }
    hits.push(...scanText(text, file));
  }
  return hits;
}

export function scanHistory() {
  const log = execFileSync("git", ["log", "--all", "-p", "--no-color", "--no-ext-diff", "--unified=0", "--format=commit %H %s"], {
    encoding: "utf8",
    maxBuffer: 512 * 1024 * 1024,
  });
  const hits = [];
  let current = "";
  let file = "";
  let lineNo = 0;
  for (const line of log.split("\n")) {
    if (line.startsWith("commit ")) {
      current = line.slice(0, 60);
      file = "";
      lineNo = 0;
      continue;
    }
    if (line.startsWith("+++ b/")) {
      file = line.slice(6);
      continue;
    }
    lineNo++;
    if (ALLOWLIST.has(file)) continue;
    hits.push(...scanText(line, `${current} ${file} line ${lineNo}`));
  }
  return hits;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  const history = process.argv.includes("--history");
  const hits = history ? scanHistory() : scanWorkingTree();
  if (hits.length) {
    for (const h of hits) console.error(`${h.pattern}: ${h.where} line ${h.line} (${h.sample})`);
    console.error(`${hits.length} possible secret(s) found.`);
    process.exit(1);
  }
  console.log(history ? "Secret scan OK: no key patterns in any commit." : "Secret scan OK: no key patterns in tracked files.");
}
