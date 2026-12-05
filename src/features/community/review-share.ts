import type { SavedReviewRow } from "../../lib/supabase.ts";
import { stashCommunityDraft } from "./draft.ts";

/**
 * The words a saved review hands to the community composer: who played, the result, the time class and
 * the two numbers the review is about. One builder, used by every surface that shares an analysis, so the
 * draft reads the same wherever it came from. Nothing is posted: the person edits and publishes it.
 */
export function shareReviewDraft(row: SavedReviewRow, t: (key: "profile.reviewsShareDraft" | "coach.blunders" | "coach.mistakes") => string, navigate: (to: string) => void) {
  const white = row.games?.white_name || "?";
  const black = row.games?.black_name || "?";
  const bits = [row.games?.result, row.games?.time_class].filter(Boolean).join(" · ");
  const text = [
    `${t("profile.reviewsShareDraft")}: ${white} — ${black}${bits ? ` (${bits})` : ""}`,
    `${row.blunders} ${t("coach.blunders")} · ${row.mistakes} ${t("coach.mistakes")}`,
  ].join("\n");
  stashCommunityDraft(text, row.game_id ?? null);
  navigate("/community");
}
