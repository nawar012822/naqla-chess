import type { MessageKey } from "../../i18n/translate.ts";
import type { AppNotification } from "./types.ts";

export type NotificationText = { titleKey: MessageKey; bodyKey: MessageKey; vars: Record<string, string> };

function text(value: unknown, max = 80): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

/** Which catalog entry describes a notification. Pure, so every kind is covered by a test. */
export function describeNotification(n: Pick<AppNotification, "kind" | "params">): NotificationText {
  const p = n.params ?? {};
  const vars = {
    name: text(p.name) || "؟",
    tournament: text(p.tournament),
    lesson: text(p.lesson),
    reason: text(p.reason, 300),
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
  "friend_request", "friend_accepted", "challenge", "message",
  "tournament_started", "tournament_reminder", "tournament_finished", "tournament_canceled",
  "learning_reminder", "lesson_unlocked", "achievement",
  "moderation_suspended", "moderation_restored", "appeal_accepted", "appeal_rejected",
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
