import { useEffect, useState } from "react";
import { useI18n } from "../i18n/index.tsx";
import { Link, useRouter } from "../lib/router.tsx";
import { PageHeading } from "../components/PageHeading.tsx";
import { SavedReviews } from "../components/SavedReviews.tsx";
import { StoredReviewView } from "../components/StoredReviewView.tsx";
import { GameReview } from "../components/GameReview.tsx";
import { useAuth } from "../features/auth/useAuth.ts";
import {
  isConfigured,
  loadGameForReview,
  loadReviewForGame,
  type GameForReview,
  type GameForSync,
  type SavedReviewRow,
  type StoredMoveRow,
} from "../lib/supabase.ts";

type Phase = "idle" | "loading" | "missing" | "stored" | "run" | "error" | "signedout";

function originFor(game: GameForReview): GameForSync {
  // An online game's saved review belongs to the row the bridge wrote for it. Recording it as
  // "local" wrote a second row for the same game and split the player's history in two.
  const source = game.source === "chesscom" || game.source === "pgn" || game.source === "local" || game.source === "online"
    ? game.source
    : "local";
  return {
    source,
    externalId: game.external_id ?? undefined,
    pgn: game.pgn,
    whiteName: game.white_name ?? undefined,
    blackName: game.black_name ?? undefined,
    result: (game.result as GameForSync["result"]) ?? undefined,
    timeClass: game.time_class ?? undefined,
    playedAt: game.played_at ?? undefined,
  };
}

/**
 * Analysis: the list of saved reviews, or one review. The address carries the game it is about
 * (/analysis?game=<gameId>), so a game-over screen can send someone straight here; when no review is
 * stored yet the engine runs on that game and the result is saved to the account.
 */
export function AnalysisPage() {
  const { t } = useI18n();
  const { search } = useRouter();
  const auth = useAuth();
  const gameId = new URLSearchParams(search).get("game");
  const [phase, setPhase] = useState<Phase>("idle");
  const [reviewSaved, setReviewSaved] = useState(false);
  const [game, setGame] = useState<GameForReview | null>(null);
  const [stored, setStored] = useState<{ review: SavedReviewRow; moves: StoredMoveRow[] } | null>(null);

  useEffect(() => {
    if (!gameId) {
      setPhase("idle");
      setStored(null);
      setGame(null);
      return;
    }
    if (!isConfigured()) {
      setPhase("error");
      return;
    }
    if (auth.status !== "signedIn") {
      setPhase("signedout");
      return;
    }
    let cancelled = false;
    setPhase("loading");
    void (async () => {
      try {
        const found = await loadGameForReview(gameId);
        if (cancelled) return;
        if (!found) {
          setPhase("missing");
          return;
        }
        setGame(found);
        const review = await loadReviewForGame(gameId);
        if (cancelled) return;
        if (review) {
          setStored(review);
          setPhase("stored");
        } else {
          setStored(null);
          setPhase("run");
        }
      } catch {
        if (!cancelled) setPhase("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [gameId, auth.status, auth.userId]);

  return (
    <section className="content-page analysis-page">
      <PageHeading eyebrow={t("analysis.eyebrow")} title={t("analysis.title")} intro={t("analysis.intro")}>
        {/* The coach link belongs where there is nothing stored yet; on a stored review it reads as if the review is elsewhere. */}
        {phase !== "stored" && phase !== "run" && phase !== "loading" && (
          <Link className="secondary-button" to="/coach">{t("analysis.goCoach")} <span>↗</span></Link>
        )}
      </PageHeading>

      {phase === "signedout" && (
        <div className="saved-reviews">
          <p className="saved-note">{t("analysis.signIn")}</p>
          <Link className="primary-button" to="/account">{t("analysis.signInAction")}</Link>
        </div>
      )}
      {phase === "missing" && <p className="saved-note" role="alert">{t("analysis.gameMissing")}</p>}
      {phase === "error" && <p className="saved-note saved-note-error" role="alert">{t("analysis.loadError")}</p>}
      {phase === "loading" && <p className="saved-note" role="status">{t("analysis.loading")}</p>}
      {phase === "run" && game && (
        <>
          {/* The note is a live status, so it goes when the review is saved: leaving it there tells a
              reader the engine is still working on a review they can already read. */}
          {!reviewSaved && <p className="saved-note" role="status">{t("analysis.running")}</p>}
          <GameReview pgn={game.pgn} autoStart origin={originFor(game)} onSaved={() => setReviewSaved(true)} />
        </>
      )}
      {phase === "stored" && stored && <StoredReviewView review={stored.review} moves={stored.moves} />}
      {phase === "idle" && (
        <>
          {isConfigured() && auth.status === "signedIn" && <SavedReviews />}
          {(!isConfigured() || auth.status !== "signedIn") && (
            <div className="saved-reviews">
              <p className="saved-note">{t("analysis.signIn")}</p>
              {isConfigured() && <Link className="primary-button" to="/account">{t("analysis.signInAction")}</Link>}
            </div>
          )}
        </>
      )}
    </section>
  );
}
