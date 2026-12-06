import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { formatDate, formatDateTime } from "../src/i18n/translate.ts";

const AT = new Date("2026-12-04T18:30:00Z");
const LOCALES = ["ar-EG", "en"];

/** Every .ts/.tsx file under src/, so a new surface cannot slip past this guard. */
function sources(dir = new URL("../src", import.meta.url).pathname, found = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sources(path, found);
    else if (/\.tsx?$/.test(name)) found.push(path);
  }
  return found;
}

test("a displayed date never takes a numeric shape Arabic can reorder", () => {
  for (const locale of LOCALES) {
    const date = formatDate(locale, AT);
    const stamp = formatDateTime(locale, AT);
    assert.ok(!date.includes("/"), locale + " date must not use slashes: " + date);
    assert.ok(!stamp.includes("/"), locale + " date-time must not use slashes: " + stamp);
    assert.ok(/[A-Za-z\u0600-\u06FF]/.test(date), locale + " date must name the month: " + date);
    assert.ok(/[A-Za-z\u0600-\u06FF]/.test(stamp), locale + " date-time must name the month: " + stamp);
    assert.ok(/2026|[\u0660-\u0669]{4}/.test(date), locale + " date must carry the year: " + date);
  }
});

test("the shared helpers are the only way a date is formatted for display", () => {
  const offenders = [];
  for (const path of sources()) {
    if (path.includes("/i18n/translate.ts")) continue;
    const text = readFileSync(path, "utf8");
    if (/dateStyle:\s*"(short|medium|full|long)"/.test(text) || /timeStyle:\s*"/.test(text)) {
      offenders.push(path.replace(new URL("../", import.meta.url).pathname, ""));
    }
  }
  assert.deepEqual(offenders, [], "use formatDate/formatDateTime instead of a numeric date style: " + offenders.join(", "));
});
