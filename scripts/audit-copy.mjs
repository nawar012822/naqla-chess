// Copy audit: does any string a player can read still contain a template artefact?
//
// The label audit (scripts/audit-labels.mjs) asks whether a puzzle's words match its board.
// This one asks a narrower, uglier question: is a piece of code showing through the words.
// A generator that emits a plain string where it meant a template literal leaves "${...}" on
// the page; a missing interpolation leaves "%s" or "{{name}}"; a locale that lost a key renders
// the key itself. All of those are what an auditor screenshots, so all of them fail here.
//
// Usage: node scripts/audit-copy.mjs [--json]
import { puzzles } from "../src/content/puzzles.ts";
import { lessons } from "../src/content/lessons.ts";
import { quizzes } from "../src/content/quizzes.ts";
import { legalDocs } from "../src/content/legal.ts";
import { arEG } from "../src/i18n/locales/ar-EG.ts";
import { en } from "../src/i18n/locales/en.ts";
import { fr } from "../src/i18n/locales/fr.ts";
import { es } from "../src/i18n/locales/es.ts";
import { de } from "../src/i18n/locales/de.ts";
import { tr } from "../src/i18n/locales/tr.ts";
import { ru } from "../src/i18n/locales/ru.ts";
import { ur } from "../src/i18n/locales/ur.ts";
import { id } from "../src/i18n/locales/id.ts";
import { pt } from "../src/i18n/locales/pt.ts";

/** Artefacts that mean code leaked into copy. Each one is a defect on its own. */
const ARTEFACTS = [
  { kind: "template-placeholder", re: /\$\{/, why: "a template literal was written as a plain string" },
  { kind: "mustache-placeholder", re: /\{\{|\}\}/, why: "an unresolved {{placeholder}}" },
  { kind: "printf-placeholder", re: /%[sdif]\b|%\(\w+\)s/, why: "an unresolved printf placeholder" },
  { kind: "object-printed", re: /\[object Object\]/, why: "an object was interpolated instead of a value" },
  { kind: "undefined-printed", re: /\bundefined\b/, why: "a missing value was printed as undefined" },
  { kind: "nan-printed", re: /\bNaN\b/, why: "a number was not a number" },
];

const findings = [];
const seen = new Set();

/** Walk every string in a value, keeping the path so a finding can be found again. */
function walk(value, path, visit) {
  if (typeof value === "string") {
    visit(value, path);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => walk(item, `${path}[${index}]`, visit));
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) walk(item, path ? `${path}.${key}` : key, visit);
  }
}

function scan(label, value) {
  walk(value, label, (text, path) => {
    for (const artefact of ARTEFACTS) {
      if (!artefact.re.test(text)) continue;
      const id = `${path}|${artefact.kind}`;
      if (seen.has(id)) continue;
      seen.add(id);
      findings.push({ source: label, path, kind: artefact.kind, why: artefact.why, text: text.slice(0, 160) });
    }
    // A catalog that renders its own key means the message was never written.
    if (/^[a-z][\w-]*(\.[\w-]+){2,}$/.test(text)) {
      findings.push({ source: label, path, kind: "key-rendered", why: "the message key is shown instead of a message", text });
    }
  });
}

const catalogs = { "ar-EG": arEG, en, fr, es, de, tr, ru, ur, id, pt };
for (const [locale, catalog] of Object.entries(catalogs)) {
  scan(`locale:${locale}`, catalog);
  // A key whose value is the key itself is a missing translation that renders as code.
  for (const [key, value] of Object.entries(catalog)) {
    if (value === key) findings.push({ source: `locale:${locale}`, path: key, kind: "key-rendered", why: "the value is the key", text: String(value) });
  }
}
scan("puzzles", puzzles.map((puzzle) => ({ id: puzzle.id, goal: puzzle.goal, explain: puzzle.explain, tags: puzzle.tags })));
scan("lessons", lessons);
scan("quizzes", quizzes);
scan("legal", legalDocs);

if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ findings }, null, 1));
} else {
  console.log(`${findings.length} copy artefacts found`);
  for (const finding of findings) console.log(`  ${finding.source} ${finding.path} [${finding.kind}] ${finding.why}: ${finding.text}`);
}
process.exitCode = findings.length > 0 ? 1 : 0;
