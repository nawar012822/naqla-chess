import { useMemo, useState } from "react";
import { Chess } from "chess.js";
import { Board } from "./Board.tsx";
import { EvalGraph, type EvalPoint } from "./EvalGraph.tsx";
import { accuracyFor, isMateLoss, MIN_ACCURACY_MOVES } from "../lib/analysis.ts";
import { CoachExplain } from "./CoachExplain.tsx";
import { sanMove } from "../features/coach/san.ts";
import { shareReviewDraft } from "../features/community/review-share.ts";
import { useRouter } from "../lib/router.tsx";
import { useI18n, type MessageKey } from "../i18n/index.tsx";
import { formatDate } from "../i18n/translate.ts";
import type { SavedReviewRow, StoredMoveRow } from "../lib/supabase.ts";

const CATEGORY_KEY: Record<string, MessageKey> = {
  blunder: "coach.blunder",
  mistake: "coach.mistake",
  inaccuracy: "coach.inaccuracy",
  good: "coach.good",
};

/**
 * A review read back from the account: the same graph, marked moves and jump-to-move board as the live
 * review, drawn only from what was stored, so it opens without running the engine again.
 */
export function StoredReviewView({ review, moves }: { review: SavedReviewRow; moves: StoredMoveRow[] }) {
  const { t, locale } = useI18n();
  const { navigate } = useRouter();
  const [viewPly, setViewPly] = useState(0);

  /** Every position of the game, replayed from the stored pgn, so the board can jump to any ply. */
  const positions = useMemo(() => {
    const fens = [new Chess().fen()];
    const pgn = review.games?.pgn ?? "";
    if (!pgn.trim()) return fens;
    try {
      const parsed = new Chess();
      parsed.loadPgn(pgn);
      const replay = new Chess();
      for (const move of parsed.history({ verbose: true })) {
        replay.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) });
        fens.push(replay.fen());
      }
    } catch {
      // An unreadable pgn keeps the starting position rather than a broken board.
    }
    return fens;
  }, [review.games?.pgn]);

  const points: EvalPoint[] = useMemo(
    () => [{ ply: 0, scoreCp: null, category: "good" as const }, ...moves.map((move) => ({ ply: move.ply, scoreCp: move.eval_cp, category: move.category }))],
    [moves],
  );

  /**
   * The played moves, replayed from the same pgn as the positions: the stored row carries the move
   * number, the notation, the engine's move and the loss, but not the squares, and the explanation
   * needs the squares to read the board.
   */
  const playedMoves = useMemo(() => {
    const out: { from: string; to: string; promotion?: string }[] = [];
    const pgn = review.games?.pgn ?? "";
    if (!pgn.trim()) return out;
    try {
      const parsed = new Chess();
      parsed.loadPgn(pgn);
      for (const move of parsed.history({ verbose: true })) {
        out.push({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) });
      }
    } catch {
      // An unreadable pgn leaves the list empty rather than pointing at the wrong squares.
    }
    return out;
  }, [review.games?.pgn]);

  const lastPly = positions.length - 1;
  const shownPly = Math.min(viewPly, lastPly);
  const fen = positions[shownPly] ?? positions[0];
  const board = useMemo(() => new Chess(fen).board(), [fen]);
  const white = accuracyFor(moves, "w");
  const black = accuracyFor(moves, "b");
  const tooShort = moves.length < MIN_ACCURACY_MOVES * 2;
  // One date style for the whole app. The numeric style reordered under RTL and read as 062026/12/.
  const stamp = review.games?.played_at ?? review.created_at;
  const played = new Date(stamp);
  const when = Number.isNaN(played.getTime()) ? "" : formatDate(locale, played);

  /** The explanation input for one stored move, or null when the board for it is not available. */
  function explainInput(move: StoredMoveRow) {
    const fenBefore = positions[move.ply - 1];
    const played = playedMoves[move.ply - 1];
    if (!fenBefore || !played) return null;
    const playedUci = played.from + played.to + (played.promotion ?? "");
    const better = move.best_uci && move.best_uci !== playedUci ? move.best_uci : null;
    return {
      fenBefore,
      played: { ...played, san: move.san },
      bestUci: better,
      bestSan: better ? sanMove(fenBefore, better) : null,
      lossCp: move.loss_cp,
      mateLoss: isMateLoss(move.loss_cp),
      category: move.category,
    };
  }

  function jump(ply: number) {
    setViewPly(Math.max(0, Math.min(lastPly, ply)));
  }

  return (
    <section className="stored-review">
      <div className="content-heading">
        <span className="eyebrow"><span className="eyebrow-dot" /> NAQLA / ANALYSIS</span>
        <h2 dir="ltr">
          {review.games?.white_name || "?"} <span className="saved-vs">—</span> {review.games?.black_name || "?"}
        </h2>
        <p className="saved-meta">
          <span dir="ltr">{[review.games?.result, review.games?.time_class].filter(Boolean).join(" · ")}</span>
          {when && <bdi className="saved-when"> · {when}</bdi>}
        </p>
      </div>

      <div className="review-graph">
        <EvalGraph
          points={points}
          viewPly={shownPly}
          onSelect={jump}
          label={t("analysis.graphLabel")}
          hint={t("analysis.graphHint")}
        />
      </div>

      <div className="review-board">
        <div className="lesson-board">
          <Board board={board} flipped={false} selected={null} legalTargets={[]} lastMove={null} disabled onSelect={() => undefined} label={t("analysis.boardLabel")} />
        </div>
        <div className="review-jump">
          <button type="button" className="text-button" onClick={() => jump(shownPly - 1)} aria-label={t("analysis.jumpBack")}>◀</button>
          <span className="review-ply" dir="ltr">{shownPly} / {lastPly}</span>
          <button type="button" className="text-button" onClick={() => jump(shownPly + 1)} aria-label={t("analysis.jumpForward")}>▶</button>
        </div>
      </div>

      <div className="review-limits">
        <p>{t("analysis.depth")}: <span dir="ltr">{review.depth ?? "—"}</span></p>
        <p>{t("analysis.localEngine")}</p>
      </div>

      <div className="review-accuracy">
        <h3>{t("analysis.accuracy")}</h3>
        {tooShort ? (
          <p className="saved-note">{t("analysis.tooShort")}</p>
        ) : (
          <ul className="review-accuracy-list" dir="ltr">
            <li>
              <span>{review.games?.white_name || "?"}</span>
              {white ? <strong>{white.percent}%</strong> : <span className="saved-note">{t("analysis.tooShort")}</span>}
              {white && <span className="saved-meta">{white.sample} {t("analysis.moves")}</span>}
            </li>
            <li>
              <span>{review.games?.black_name || "?"}</span>
              {black ? <strong>{black.percent}%</strong> : <span className="saved-note">{t("analysis.tooShort")}</span>}
              {black && <span className="saved-meta">{black.sample} {t("analysis.moves")}</span>}
            </li>
          </ul>
        )}
      </div>

      <div className="review-moves">
        <h3>{t("analysis.moveList")}</h3>
        <ol className="review-move-list" dir="ltr">
          {moves.map((move) => (
            <li key={move.ply} className={`review-move review-move-${move.category}`}>
              <button type="button" className="review-move-button" onClick={() => jump(move.ply)} aria-current={shownPly === move.ply}>
                <span className="review-move-number">{move.move_number}{move.colour === "w" ? "." : "…"}</span>
                <span className="review-move-san">{move.san}</span>
                {move.category !== "good" && (
                  <span className="review-move-tag"><bdi>{t(CATEGORY_KEY[move.category])}</bdi> · <bdi dir="ltr">{(move.loss_cp / 100).toFixed(2)}</bdi></span>
                )}
              </button>
              {/* Why the move was flagged, from the stored engine numbers and the board it was played on. */}
              {move.category !== "good" && explainInput(move) && <CoachExplain input={explainInput(move)!} />}
            </li>
          ))}
        </ol>
      </div>

      <div className="review-actions">
        <button type="button" className="secondary-button" onClick={() => shareReviewDraft(review, t, locale, navigate)}>
          {t("analysis.share")}
        </button>
      </div>
    </section>
  );
}
