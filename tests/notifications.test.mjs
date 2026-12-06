import test from "node:test";
import assert from "node:assert/strict";
import { describeNotification, allTextVariants, safeLink, reminderDue, todayKey, tournamentReminderDue, achievementKey } from "../src/features/notifications/format.ts";
import { categoryOf } from "../src/features/notifications/types.ts";
import { parseExperience } from "../src/lib/experience.ts";
import { catalogs, ensureAllCatalogs } from "../src/i18n/translate.ts";
import { readFileSync } from "node:fs";

// The eight machine-translated catalogs are separate chunks; load them so a sweep over
// every language still covers every language.
await ensureAllCatalogs();


test("no notification title repeats the unread prefix", () => {
  for (const [locale, catalog] of Object.entries(catalogs)) {
    const prefix = catalog["notif.new"];
    for (const base of allTextVariants) {
      const title = catalog[`notif.${base}.title`];
      assert.ok(title, `${locale} ${base} has a title`);
      assert.ok(!title.startsWith(prefix + " "), `${locale} ${base} title repeats the unread prefix: ${title}`);
    }
  }
});

test("every notification kind has title and body text in both languages", () => {
  for (const base of allTextVariants) {
    for (const [locale, catalog] of Object.entries(catalogs)) {
      assert.ok(catalog[`notif.${base}.title`], `${locale} title ${base}`);
      assert.ok(catalog[`notif.${base}.body`], `${locale} body ${base}`);
    }
  }
  for (const kind of Object.keys(categoryOf)) {
    const { titleKey } = describeNotification({ kind, params: {} });
    assert.ok(catalogs["ar-EG"][titleKey], kind);
  }
});

test("variants follow the data", () => {
  assert.equal(describeNotification({ kind: "moderation_action", params: { status: "suspended" } }).titleKey, "notif.moderation_suspended.title");
  assert.equal(describeNotification({ kind: "moderation_action", params: { status: "active" } }).titleKey, "notif.moderation_restored.title");
  assert.equal(describeNotification({ kind: "tournament_result", params: { status: "canceled" } }).titleKey, "notif.tournament_canceled.title");
  assert.equal(describeNotification({ kind: "tournament_result", params: { status: "finished" } }).titleKey, "notif.tournament_finished.title");
});

test("hostile or missing params never produce undefined or long text", () => {
  const d = describeNotification({ kind: "friend_request", params: { name: 42, tournament: "x".repeat(500) } });
  assert.equal(d.vars.name, "؟");
  assert.equal(d.vars.tournament.length, 80);
});

test("only same-site links are followed", () => {
  assert.equal(safeLink("/academy"), "/academy");
  assert.equal(safeLink("//evil.example"), null);
  assert.equal(safeLink("https://evil.example"), null);
  assert.equal(safeLink("javascript:alert(1)"), null);
  assert.equal(safeLink(null), null);
});

test("learning reminder is due only after the chosen hour", () => {
  assert.equal(reminderDue(null, new Date(2026, 11, 5, 20)), false);
  assert.equal(reminderDue(18, new Date(2026, 11, 5, 17, 59)), false);
  assert.equal(reminderDue(18, new Date(2026, 11, 5, 18, 0)), true);
  assert.equal(reminderDue(25, new Date(2026, 11, 5, 23)), false);
  assert.equal(todayKey(new Date(2026, 11, 5)), "2026-12-05");
});

test("experience settings fall back to safe defaults", () => {
  assert.deepEqual(parseExperience("not json"), { textSize: "normal", highContrast: false, motion: "system", sound: true });
  assert.equal(parseExperience('{"textSize":"large","highContrast":true,"motion":"reduced"}').textSize, "large");
  assert.equal(parseExperience('{"textSize":"huge"}').textSize, "normal");
});

test("the migration is additive and keeps the browser role away from inserts", () => {
  const sql = readFileSync(new URL("../docs/migration-notifications.sql", import.meta.url), "utf8").toLowerCase();
  assert.ok(!/drop table|drop column|truncate|delete from public\.(profiles|games|reviews)/.test(sql));
  assert.ok(sql.includes("grant update (read_at)"));
  assert.ok(sql.includes("revoke all on function public.notify_internal"));
});

test("tournament reminder window is the last hour before the start", () => {
  const now = Date.parse("2026-12-06T10:00:00Z");
  assert.equal(tournamentReminderDue("2026-12-06T10:30:00Z", now), true);
  assert.equal(tournamentReminderDue("2026-12-06T11:00:00Z", now), true);
  assert.equal(tournamentReminderDue("2026-12-06T11:00:01Z", now), false);
  assert.equal(tournamentReminderDue("2026-12-06T09:59:00Z", now), false);
  assert.equal(tournamentReminderDue("garbage", now), false);
});

test("achievement codes are validated before they reach a catalog key", () => {
  assert.equal(describeNotification({ kind: "achievement", params: { code: "first_game" } }).vars.code, "first_game");
  assert.equal(describeNotification({ kind: "achievement", params: { code: "../x" } }).vars.code, "");
  assert.equal(achievementKey(""), null);
  assert.ok(catalogs["ar-EG"][achievementKey("first_game")]);
});

test("moderation notices from the community track render with their message and mute time", () => {
  const warn = describeNotification({ kind: "moderation_warning", params: { message: "كلام مش لطيف" } });
  assert.equal(warn.vars.message, "كلام مش لطيف");
  const mute = describeNotification({ kind: "moderation_mute", params: { until: "2026-12-06T10:00:00Z", note: "سبام" } }, "en");
  assert.ok(mute.vars.until.length > 5);
  assert.equal(mute.vars.message, "سبام");
  assert.equal(categoryOf.moderation_ban, "moderation");
});
