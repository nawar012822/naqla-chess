import type { MessageKey } from "../../i18n/translate.ts";
import type { AppNotification } from "./types.ts";

export type NotificationText = { titleKey: MessageKey; bodyKey: MessageKey; vars: Record<string, string> };

/** Achievement titles live in the catalog under ach.<code>. */
export function achievementKey(code: string): MessageKey | null {
  return code ? (`ach.${code}` as MessageKey) : null;
}

function text(value: unknown, max = 80): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

/** Which catalog entry describes a notification. Pure, so every kind is covered by a test. */
function untilText(value: unknown, locale: string): string {
  if (typeof value !== "string") return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(locale === "ar-EG" ? "ar-EG" : "en", { dateStyle: "medium", timeStyle: "short" }).format(d);
}

export function describeNotification(n: Pick<AppNotification, "kind" | "params">, locale = "ar-EG"): NotificationText {
  const p = n.params ?? {};
  const vars = {
    name: text(p.name) || "؟",
    result: text(p.result, 80),
    tournament: text(p.tournament),
    lesson: text(p.lesson),
    reason: text(p.reason, 300),
    message: text(p.message, 500) || text(p.note, 500) || text(p.reason, 300),
    until: untilText(p.until, locale),
    code: /^[a-z0-9_]{1,40}$/.test(text(p.code, 40)) ? text(p.code, 40) : "",
  };
  let base: string = n.kind;
  if (n.kind === "moderation_action") base = p.status === "active" ? "moderation_restored" : "moderation_suspended";
  if (n.kind === "tournament_result") base = p.status === "canceled" ? "tournament_canceled" : "tournament_finished";
  if (n.kind === "appeal_result") base = p.accepted === false ? "appeal_rejected" : "appeal_accepted";
  return {
    titleKey: `notif.${base}.title` as MessageKey,
    bodyKey: `notif.${base}.body` as MessageKey,
    vars,
  };
}

export const allTextVariants = [
  "friend_request", "friend_accepted", "challenge", "message", "comment", "reaction", "challenge_accepted", "challenge_declined",
  "tournament_started", "tournament_reminder", "tournament_finished", "tournament_canceled", "tournament_invite", "game_result",
  "learning_reminder", "lesson_unlocked", "achievement",
  "moderation_suspended", "moderation_restored", "appeal_accepted", "appeal_rejected",
  "moderation_mute", "moderation_warning", "moderation_ban", "moderation_hide",
  "welcome", "announcement",
] as const;

/** Only same-site paths are followed from a notification. */
export function safeLink(link: string | null | undefined): string | null {
  if (!link || !link.startsWith("/") || link.startsWith("//")) return null;
  return link;
}

export function todayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Whether the in-app study reminder should be created now. */
export function reminderDue(hour: number | null, now = new Date()): boolean {
  return hour !== null && Number.isInteger(hour) && hour >= 0 && hour <= 23 && now.getHours() >= hour;
}

/** A tournament reminder is due in the last hour before the start, and never after it. */
export function tournamentReminderDue(startsAt: string, now = Date.now()): boolean {
  const starts = new Date(startsAt).getTime();
  return Number.isFinite(starts) && starts > now && starts - now <= 3_600_000;
}

/** Title and body ready to show, including the localized achievement name. */
export function renderNotification(
  n: Pick<AppNotification, "kind" | "params">,
  t: (key: MessageKey, vars?: Record<string, string>) => string,
  hasKey: (key: MessageKey) => boolean,
  locale = "ar-EG",
): { title: string; body: string } {
  const text = describeNotification(n, locale);
  const key = achievementKey(text.vars.code);
  if (key && hasKey(key)) text.vars.lesson = t(key);
  return { title: t(text.titleKey, text.vars), body: t(text.bodyKey, text.vars) };
}
