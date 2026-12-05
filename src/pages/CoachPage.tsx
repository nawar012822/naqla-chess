import { useState } from "react";
import { ChessComImport } from "../components/ChessComImport.tsx";
import { GameReview } from "../components/GameReview.tsx";
import { useGame } from "../features/game/GameProvider.tsx";
import { useI18n } from "../i18n/index.tsx";

export function CoachPage() {
  const game = useGame();
  const { t } = useI18n();
  const [reviewRun, setReviewRun] = useState(0);
  const [autoStart, setAutoStart] = useState(false);

  function importGame(pgn: string) {
    if (!game.loadPgnText(pgn)) return;
    setAutoStart(true);
    setReviewRun((run) => run + 1);
  }

  return (
    <section className="content-page coach-page">
      <div className="content-heading">
        <span className="eyebrow"><span className="eyebrow-dot" /> NAQLA / COACH</span>
        <h1>{t("coach.title")}</h1>
        <p>{t("coach.intro")}</p>
      </div>

      <ChessComImport onImport={importGame} />
      <GameReview key={reviewRun} pgn={game.pgnText} autoStart={autoStart} />
    </section>
  );
}
