import type { MessageKey } from "../../i18n/translate.ts";

/**
 * The topics the feed is organised by. They are the structure a newcomer uses to find a
 * discussion, and the composer's starting point, so the list lives in one place: the database
 * check constraint, the chip row and the composer all read it from here.
 */
export const TOPICS = ["general", "games", "analysis", "beginners", "tournaments"] as const;

export type Topic = (typeof TOPICS)[number];

/** What the chip says. Short on purpose: the row has to fit five of them and "all" at 390px. */
export const topicLabelKey: Record<Topic, MessageKey> = {
  general: "community.topic.general",
  games: "community.topic.games",
  analysis: "community.topic.analysis",
  beginners: "community.topic.beginners",
  tournaments: "community.topic.tournaments",
};

/** Why this topic is empty and what fills it, phrased for the topic rather than for the feed. */
export const topicEmptyKey: Record<Topic, MessageKey> = {
  general: "community.emptyTopic.general",
  games: "community.emptyTopic.games",
  analysis: "community.emptyTopic.analysis",
  beginners: "community.emptyTopic.beginners",
  tournaments: "community.emptyTopic.tournaments",
};

export function isTopic(value: unknown): value is Topic {
  return typeof value === "string" && (TOPICS as readonly string[]).includes(value);
}

/** A post that arrived from an older client, or a topic the database no longer allows. */
export function topicOf(value: unknown): Topic {
  return isTopic(value) ? value : "general";
}

/** The topic the composer starts in: the one being read, otherwise the default. */
export function composerTopic(active: Topic | null): Topic {
  return active ?? "general";
}
