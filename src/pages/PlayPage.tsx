import { useI18n } from "../i18n/index.tsx";
import { Board } from "../components/Board.tsx";
import { pieceSymbolFor } from "../lib/pieces.ts";
import { MoveList } from "../components/MoveList.tsx";
import { useGame } from "../features/game/GameProvider.tsx";
import { SKILL_PRESETS } from "../features/game/useChessGame.ts";

const PROMOTION_CHOICES = ["q", "r", "b", "n"] as const;

export function PlayPage() {
  const { t } = useI18n();
  const game = useGame();

  const promotionLabel = (choice: "q" | "r" | "b" | "n") =>
    choice === "q" ? t("play.queen") : choice === "r" ? t("play.rook") : choice === "b" ? t("play.bishop") : t("play.knight");

  return (
    <section className="content-page play-page">
      <div className="content-heading">
        <span className="eyebrow"><span className="eyebrow-dot" /> {t("play.eyebrow")}</span>
        <h1>{t("play.title")}</h1>
        <p>{t("play.subtitle")}</p>
      </div>

      <section className="play-layout">
        <div className="board-panel">
          <div className="board-panel-head">
            <div className="game-mode">
              <span className="mode-icon">♟</span>
              <span>
                <strong>{game.gameMode === "computer" ? t("play.computerMode") : t("play.local")}</strong>
                <small>{game.gameMode === "computer" ? t("play.computerName") : t("play.live")}</small>
              </span>
            </div>
            <span className={game.ended ? "status-pill ended" : "status-pill"}><i />{game.status}</span>
          </div>

          <div className="game-mode-switch" role="group" aria-label={t("play.modeLabel")}>
            <button type="button" className={game.gameMode === "local" ? "chosen" : ""} onClick={() => game.startMode("local")}>{t("play.local")}</button>
            <button type="button" className={game.gameMode === "computer" ? "chosen" : ""} onClick={() => game.startMode("computer")}>♞ {t("play.computerMode")}</button>
          </div>

          {game.gameMode === "computer" && (
            <div className="difficulty-row">
              <span>{t("play.computerDifficulty")}</span>
              <div className="difficulty-options">
                <button type="button" className={game.skillLevel === SKILL_PRESETS.easy ? "chosen" : ""} onClick={() => game.setSkillLevel(SKILL_PRESETS.easy)}>{t("play.difficultyEasy")}</button>
                <button type="button" className={game.skillLevel === SKILL_PRESETS.medium ? "chosen" : ""} onClick={() => game.setSkillLevel(SKILL_PRESETS.medium)}>{t("play.difficultyMedium")}</button>
                <button type="button" className={game.skillLevel === SKILL_PRESETS.hard ? "chosen" : ""} onClick={() => game.setSkillLevel(SKILL_PRESETS.hard)}>{t("play.difficultyHard")}</button>
              </div>
            </div>
          )}

          <div className="players-row">
            <div className={game.game.turn() === "b" && !game.ended ? "player-card active-player" : "player-card"}>
              <span className="avatar black-avatar">♚</span>
              <span>
                <strong>{game.gameMode === "computer" ? t("play.computerName") : t("play.black")}</strong>
                <small>{game.gameMode === "computer" ? "Stockfish 19 · " + t("play.black") : t("play.darkPieces")}</small>
              </span>
              <span className="player-turn">{game.game.turn() === "b" && !game.ended ? "●" : ""}</span>
            </div>
            <div className={game.game.turn() === "w" && !game.ended ? "player-card active-player" : "player-card"}>
              <span className="avatar white-avatar">♔</span>
              <span>
                <strong>{game.gameMode === "computer" ? t("play.you") : t("play.white")}</strong>
                <small>{t("play.lightPieces")}</small>
              </span>
              <span className="player-turn">{game.game.turn() === "w" && !game.ended ? "●" : ""}</span>
            </div>
          </div>

          <Board
            board={game.board}
            flipped={game.flipped}
            selected={game.selected}
            legalTargets={game.legalTargets}
            lastMove={game.lastMove}
            disabled={game.ended || Boolean(game.promotion) || game.engineThinking || (game.gameMode === "computer" && game.game.turn() !== "w")}
            onSelect={game.chooseSquare}
            label={t("play.boardLabel")}
          />

          {game.promotion && (
            <div className="promotion-panel">
              <strong>{t("play.choosePromotion")}</strong>
              <div className="promotion-options">
                {PROMOTION_CHOICES.map((choice) => (
                  <button type="button" key={choice} onClick={() => game.choosePromotion(choice)}>
                    <span>{pieceSymbolFor(game.game.turn(), choice)}</span>
                    {promotionLabel(choice)}
                  </button>
                ))}
                <button type="button" className="cancel-promotion" onClick={game.cancelPromotion}>{t("common.cancel")}</button>
              </div>
            </div>
          )}

          <p className="board-hint">
            {game.engineError || (game.ended ? t("play.gameOver") : game.engineThinking ? t("play.computerThinking") : t("play.boardHint"))}
          </p>

          <div className="board-controls">
            <button type="button" className="primary-button" onClick={game.resetGame}><span>＋</span>{t("play.newGame")}</button>
            <button type="button" className="secondary-button" onClick={game.undoMove} disabled={game.history.length === 0 || game.engineThinking}>↶ {t("play.undo")}</button>
            <button type="button" className="secondary-button" onClick={() => game.setFlipped(!game.flipped)}>⇅ {t("play.flip")}</button>
            <button type="button" className="secondary-button export-button" onClick={game.downloadPgn}>↓ {t("play.export")}</button>
          </div>
        </div>

        <aside className="side-column">
          <section className="side-card move-card">
            <div className="card-heading">
              <div><span className="card-kicker">01 / GAME</span><h2>{t("play.moves")}</h2></div>
              <span className="move-count">{game.history.length}</span>
            </div>
            <MoveList history={game.history} emptyLabel={t("play.noMoves")} />
            <div className="move-card-footer"><span className="live-indicator" />{game.ended ? t("play.gameOver") : game.status}</div>
          </section>
          <section className="side-card note-card">
            <span className="card-kicker">02 / NOTE</span>
            <h3>{t("play.tipTitle")}</h3>
            <p>{t("play.tipBody")}</p>
          </section>
          <section className="online-card">
            <div className="online-symbol">⌁</div>
            <div><strong>{t("play.onlineTitle")}</strong><p>{t("play.onlineBody")}</p></div>
            <span className="coming-tag">{t("common.comingSoon")}</span>
          </section>
        </aside>
      </section>

      <section className="pgn-section" aria-labelledby="pgn-heading">
        <div className="section-head">
          <span className="card-kicker">PGN</span>
          <h2 id="pgn-heading">{t("play.importTitle")}</h2>
          <p>{t("play.importIntro")}</p>
        </div>
        <div className="pgn-grid">
          <div className="pgn-card">
            <label htmlFor="pgn-input">PGN</label>
            <textarea
              id="pgn-input"
              value={game.pgnInput}
              onChange={(event) => { game.setPgnInput(event.target.value); game.setPgnMessage(""); }}
              placeholder={t("play.pgnPlaceholder")}
              spellCheck={false}
            />
            <div className="pgn-actions">
              <button type="button" className="primary-button" onClick={() => game.loadPgn()} disabled={!game.pgnInput.trim()}>{t("play.import")} <span>↗</span></button>
              {game.pgnMessage && <span className={game.pgnMessage === t("play.importSuccess") ? "success-message" : "error-message"}>{game.pgnMessage}</span>}
            </div>
          </div>
          <div className="pgn-card exported-card">
            <div className="card-heading">
              <div><span className="card-kicker">CURRENT GAME</span><h2>{t("play.currentGame")}</h2></div>
              <button type="button" className="text-button" onClick={() => void game.copyPgn()}>{t("play.copyPgn")}</button>
            </div>
            <pre>{game.pgnText || t("play.noPgn")}</pre>
            <button type="button" className="secondary-button" onClick={game.downloadPgn}>↓ {t("play.export")}</button>
          </div>
        </div>
      </section>
    </section>
  );
}
