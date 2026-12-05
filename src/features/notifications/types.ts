export type NotificationKind =
  | "friend_request" | "friend_accepted" | "challenge" | "message" | "comment" | "reaction" | "challenge_accepted" | "challenge_declined"
  | "tournament_started" | "tournament_reminder" | "tournament_result"
  | "learning_reminder" | "lesson_unlocked" | "achievement"
  | "moderation_action" | "appeal_result" | "moderation_mute" | "moderation_warning" | "moderation_ban" | "moderation_hide"
  | "welcome" | "announcement";

export type NotificationCategory = "social" | "tournament" | "learning" | "moderation" | "system";

export const categories: NotificationCategory[] = ["social", "tournament", "learning", "moderation", "system"];

/** Categories a person can switch off. Moderation notices are always delivered. */
export type SwitchableCategory = "social" | "tournament" | "learning" | "system";
export const switchable: SwitchableCategory[] = ["social", "tournament", "learning", "system"];

export const categoryOf: Record<NotificationKind, NotificationCategory> = {
  friend_request: "social", friend_accepted: "social", challenge: "social", message: "social",
  comment: "social", reaction: "social",
  challenge_accepted: "social", challenge_declined: "social",
  tournament_started: "tournament", tournament_reminder: "tournament", tournament_result: "tournament",
  learning_reminder: "learning", lesson_unlocked: "learning", achievement: "learning",
  moderation_action: "moderation", appeal_result: "moderation",
  moderation_mute: "moderation", moderation_warning: "moderation", moderation_ban: "moderation", moderation_hide: "moderation",
  welcome: "system", announcement: "system",
};

export type AppNotification = {
  id: string;
  kind: NotificationKind;
  category: NotificationCategory;
  params: Record<string, unknown>;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

export type NotificationPrefs = {
  social: boolean;
  tournament: boolean;
  learning: boolean;
  system: boolean;
  muted: boolean;
  learning_reminder_hour: number | null;
};

export const defaultPrefs: NotificationPrefs = { social: true, tournament: true, learning: true, system: true, muted: false, learning_reminder_hour: null };
