import type { SavedReviewRow } from "../../lib/supabase.ts";
import type { MessageKey } from "../../i18n/translate.ts";
import { countLabel } from "../../i18n/plural.ts";
import { gameLabel } from "./game-label.ts";
import { stashCommunityDraft } from "./draft.ts";

/**
 * The words a saved review hands to the community composer: who played, the result, the time class and
 * the three numbers the review is about. One builder, used by every surface that shares an analysis, so the
 * draft reads the same wherever it came from. Nothing is posted: the person edits and publishes it.
 *
 * The counts go through the count helper, because "1 أخطاء" is wrong in Arabic and so is "11 أخطاء".
 */
export function shareReviewDraft(
  row: SavedReviewRow,
  t: (key: MessageKey) => string,
  locale: string,
  navigate: (to: string) => void,
) {
  const players = gameLabel(row.games?.white_name, row.games?.black_name);
  const bits = [row.games?.result, row.games?.time_class].filter(Boolean).join(" · ");
  const counts = [
    countLabel(locale, row.blunders, { one: t("coach.blunderOne"), two: t("coach.blunderTwo"), many: t("coach.blunders") }),
    countLabel(locale, row.mistakes, { one: t("coach.mistakeOne"), two: t("coach.mistakeTwo"), many: t("coach.mistakes") }),
    countLabel(locale, row.inaccuracies, { one: t("coach.inaccuracyOne"), two: t("coach.inaccuracyTwo"), many: t("coach.inaccuracies") }),
  ].join(" · ");
  const text = [
    `${t("profile.reviewsShareDraft")}: ${players}${bits ? ` (${bits})` : ""}`,
    counts,
  ].join("\n");
  stashCommunityDraft(text, row.game_id ?? null);
  navigate("/community");
}
