import { useState } from "react";
import { ChessComImport } from "../components/ChessComImport.tsx";
import { CoachBoard } from "../components/CoachBoard.tsx";
import { GameReview } from "../components/GameReview.tsx";
import { useGame } from "../features/game/GameProvider.tsx";
import { useI18n } from "../i18n/index.tsx";
import type { ChessComGameSummary } from "../lib/chesscom.ts";
import { chessComGameIdFromUrl, type GameForSync } from "../lib/supabase.ts";

/** What to store when a review finishes: only the imported game carries an origin. */
function originFor(summary: ChessComGameSummary, pgn: string): GameForSync {
  return {
    source: "chesscom",
    externalId: chessComGameIdFromUrl(summary.url) ?? summary.url,
    pgn,
    timeClass: summary.timeClass,
    playedAt: new Date(summary.endTime * 1000).toISOString(),
  };
}

export function CoachPage() {
  const game = useGame();
  const { t } = useI18n();
  const [reviewRun, setReviewRun] = useState(0);
  const [autoStart, setAutoStart] = useState(false);
  const [imported, setImported] = useState<{ pgn: string; game: GameForSync } | null>(null);

  function importGame(pgn: string, summary: ChessComGameSummary) {
    if (!game.loadPgnText(pgn)) return;
    setImported({ pgn, game: originFor(summary, pgn) });
    setAutoStart(true);
    setReviewRun((run) => run + 1);
  }

  // A game played here after an import must not inherit the imported game's identity.
  const origin = imported && imported.pgn === game.pgnText ? imported.game : undefined;

  return (
    <section className="content-page coach-page">
      <div className="content-heading">
        <span className="eyebrow"><span className="eyebrow-dot" /> NAQLA / COACH</span>
        <h1>{t("coach.title")}</h1>
        <p>{t("coach.intro")}</p>
      </div>

      <CoachBoard />
      <ChessComImport onImport={importGame} />
      <GameReview key={reviewRun} pgn={game.pgnText} autoStart={autoStart} origin={origin} />
    </section>
  );
}
