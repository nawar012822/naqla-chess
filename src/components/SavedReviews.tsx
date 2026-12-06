import { useEffect, useState } from "react";
import { useAuth } from "../features/auth/useAuth.ts";
import { useGame } from "../features/game/GameProvider.tsx";
import { formatDate } from "../i18n/translate.ts";
import { useI18n } from "../i18n/index.tsx";
import { useRouter } from "../lib/router.tsx";
import { EmptyState } from "./EmptyState.tsx";
import { listReviews, type SavedReviewRow } from "../lib/supabase.ts";
import { shareReviewDraft } from "../features/community/review-share.ts";
import { countLabel } from "../i18n/plural.ts";

type Phase = "loading" | "ready" | "error";

/**
 * The reviews already saved to this account. It only exists while someone is signed in;
 * signed out, the account panel explains how to get here.
 */
export function SavedReviews() {
  const auth = useAuth();
  const game = useGame();
  const { navigate } = useRouter();
  const { t, locale } = useI18n();
  const [phase, setPhase] = useState<Phase>("loading");
  const [rows, setRows] = useState<SavedReviewRow[]>([]);

  useEffect(() => {
    if (auth.status !== "signedIn") return;
    let cancelled = false;
    setPhase("loading");
    void (async () => {
      try {
        const saved = await listReviews(10);
        if (cancelled) return;
        setRows(saved);
        setPhase("ready");
      } catch {
        if (!cancelled) setPhase("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [auth.status, auth.userId]);

  if (auth.status !== "signedIn") return null;

  /** The shared date helper: a spelled-out month, so Arabic cannot reorder a numeric date. */
  const when = (row: SavedReviewRow) => {
    const stamp = row.games?.played_at ?? row.created_at;
    const date = new Date(stamp);
    return Number.isNaN(date.getTime()) ? "" : formatDate(locale, date);
  };

  /** Hand the review to the community page as a draft the person can edit before publishing. */
  function share(row: SavedReviewRow) {
    shareReviewDraft(row, t, locale, navigate);
  }

  function reopen(row: SavedReviewRow) {
    if (!row.games?.pgn) return;
    if (!game.loadPgnText(row.games.pgn)) return;
    navigate("/coach");
  }

  return (
    <section className="saved-reviews">
      <div className="content-heading">
        <span className="eyebrow"><span className="eyebrow-dot" /> NAQLA / SAVED</span>
        <h2>{t("profile.reviewsTitle")}</h2>
        <p>{t("profile.reviewsIntro")}</p>
      </div>

      {phase === "loading" && <p className="saved-note" role="status">{t("profile.reviewsLoading")}</p>}
      {phase === "error" && <p className="saved-note saved-note-error" role="alert">{t("profile.reviewsError")}</p>}
      {phase === "ready" && rows.length === 0 && (
        <EmptyState body={t("profile.reviewsEmpty")} action={{ label: t("empty.profileAction"), to: "/coach" }} />
      )}

      {phase === "ready" && rows.length > 0 && (
        <ul className="saved-list">
          {rows.map((row) => (
            <li className="saved-row" key={row.id}>
              <div className="saved-main">
                <strong dir="ltr">
                  {row.games?.white_name || "?"} <span className="saved-vs">—</span> {row.games?.black_name || "?"}
                </strong>
                <span className="saved-meta" dir="ltr">
                  {[row.games?.result, row.games?.time_class, when(row)].filter(Boolean).join(" · ")}
                </span>
              </div>
              <div className="saved-counts">
                <span>{countLabel(locale, row.plies, { one: t("coach.moveOne"), two: t("coach.moveTwo"), many: t("profile.reviewsMoveMany") })}</span>
                <span>{countLabel(locale, row.blunders, { one: t("coach.blunderOne"), two: t("coach.blunderTwo"), many: t("coach.blunders") })}</span>
                <span>{countLabel(locale, row.mistakes, { one: t("coach.mistakeOne"), two: t("coach.mistakeTwo"), many: t("coach.mistakes") })}</span>
              </div>
              <div className="saved-actions">
                <button type="button" className="secondary-button" onClick={() => reopen(row)}>
                  {t("profile.reviewsOpen")}
                </button>
                <button type="button" className="secondary-button" onClick={() => share(row)}>
                  {t("profile.reviewsShare")}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
