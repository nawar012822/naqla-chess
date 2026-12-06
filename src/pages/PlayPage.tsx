import { useI18n } from "../i18n/index.tsx";
import { Board } from "../components/Board.tsx";
import { pieceSymbolFor } from "../lib/pieces.ts";
import { MoveList } from "../components/MoveList.tsx";
import { useGame } from "../features/game/GameProvider.tsx";
import { Link } from "../lib/router.tsx";
import { SKILL_PRESETS } from "../features/game/useChessGame.ts";
import { OFFLINE_TIME_CONTROLS, formatClock } from "../features/game/clock.ts";
import { useBoardStyle } from "../lib/boardStyle.tsx";
import { BOARD_THEMES } from "../lib/boardThemes.ts";

const PROMOTION_CHOICES = ["q", "r", "b", "n"] as const;

/** A shape as well as a colour, so the state is never carried by colour alone. */
const STATE_ICONS: Record<string, string> = { yourTurn: "●", turn: "●", opponentTurn: "○", thinking: "⋯", check: "!", finished: "■" };

export function PlayPage() {
  const { t } = useI18n();
  const game = useGame();
  // The same store /settings writes, so the two screens can never disagree.
  const { pieceSet, boardStyle, boardTheme, setPieceSet, setBoardStyle, setBoardTheme } = useBoardStyle();

  const promotionLabel = (choice: "q" | "r" | "b" | "n") =>
    choice === "q" ? t("play.queen") : choice === "r" ? t("play.rook") : choice === "b" ? t("play.bishop") : t("play.knight");

  // The board always states one thing in words: whose turn it is, that a king is in check, or how it ended.
  const state = game.boardState;
  const sideWord = (side: "w" | "b") => (side === "w" ? t("play.white") : t("play.black"));
  const stateLabel = state.labelSide ? t(state.labelKey, { side: sideWord(state.labelSide) }) : t(state.labelKey);
  const stateDetail = state.phase === "finished" && state.reasonKey
    ? t(state.reasonKey)
    : state.phase === "check" || state.phase === "thinking" || state.phase === "opponentTurn"
      ? t("play.turnTemplate", { side: sideWord(state.sideToMove) })
      : t("play.boardHint");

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
          </div>

          <div className="game-mode-switch" role="group" aria-label={t("play.modeLabel")}>
            <button type="button" className={game.gameMode === "local" ? "chosen" : ""} onClick={() => game.startMode("local")}>{t("play.local")}</button>
            <button type="button" className={game.gameMode === "computer" ? "chosen" : ""} onClick={() => game.startMode("computer")}>♞ {t("play.computerMode")}</button>
          </div>

          <details className="match-settings">
            <summary>{t("play.matchSettings")}</summary>
            <div className="match-settings-body">
          <div className="difficulty-row side-row">
            <span>{t("play.sideLabel")}</span>
            <div className="difficulty-options" role="group" aria-label={t("play.sideLabel")}>
              <button type="button" className={game.colorChoice === "w" ? "chosen" : ""} onClick={() => game.setColorChoice("w")}>{t("play.sideWhite")}</button>
              <button type="button" className={game.colorChoice === "random" ? "chosen" : ""} onClick={() => game.setColorChoice("random")}>{t("play.sideRandom")}</button>
              <button type="button" className={game.colorChoice === "b" ? "chosen" : ""} onClick={() => game.setColorChoice("b")}>{t("play.sideBlack")}</button>
            </div>
          </div>

          <div className="difficulty-row clock-row">
            <span>{t("play.clockLabel")}</span>
            <div className="difficulty-options clock-options" role="group" aria-label={t("play.clockLabel")}>
              {OFFLINE_TIME_CONTROLS.map((item) => (
                <button type="button" key={item.id} className={game.timeControlId === item.id ? "chosen" : ""} onClick={() => game.setTimeControl(item.id)}>{item.label}</button>
              ))}
            </div>
            <small className="side-hint clock-note">{t("play.clockNote")}</small>
          </div>

          <div className="play-board-controls">
            <div className="difficulty-row">
            <span>{t("settings.pieceSet")}</span>
            <div className="difficulty-options" role="group" aria-label={t("settings.pieceSet")}>
              <button type="button" className={pieceSet === "classic" ? "chosen" : ""} onClick={() => setPieceSet("classic")}>{t("settings.setClassic")}</button>
              <button type="button" className={pieceSet === "outline" ? "chosen" : ""} onClick={() => setPieceSet("outline")}>{t("settings.setOutline")}</button>
              <button type="button" className={pieceSet === "solid" ? "chosen" : ""} onClick={() => setPieceSet("solid")}>{t("settings.setSolid")}</button>
            </div>
            </div>
            <div className="difficulty-row">
            <span>{t("settings.display")}</span>
            <div className="difficulty-options" role="group" aria-label={t("settings.display")}>
              <button type="button" className={boardStyle === "2d" ? "chosen" : ""} onClick={() => setBoardStyle("2d")}>{t("settings.display2d")}</button>
              <button type="button" className={boardStyle === "3d" ? "chosen" : ""} onClick={() => setBoardStyle("3d")}>{t("settings.display3d")}</button>
            </div>
            </div>
            <div className="difficulty-row theme-row">
            <span>{t("settings.boardTheme")}</span>
            <div className="difficulty-options theme-options" role="group" aria-label={t("settings.boardTheme")}>
              {BOARD_THEMES.map((theme) => (
                <button
                  type="button"
                  key={theme.id}
                  className={boardTheme === theme.id ? "chosen" : ""}
                  aria-pressed={boardTheme === theme.id}
                  onClick={() => setBoardTheme(theme.id)}
                >
                  <span className="theme-swatch" style={{ "--sw-light": theme.light, "--sw-dark": theme.dark } as React.CSSProperties} aria-hidden="true" />
                  {t(theme.labelKey)}
                </button>
              ))}
            </div>
            </div>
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

            </div>
          </details>

          <div className="players-row">
            <div className={game.ended ? "player-card" : game.game.turn() === "b" ? "player-card active-player" : "player-card inactive-player"}>
              <span className="avatar black-avatar">♚</span>
              <span className="player-name">
                <strong>{game.gameMode === "computer" ? (game.playerColor === "b" ? t("play.you") : t("play.computerName")) : t("play.black")}</strong>
                <small>{game.gameMode === "computer" && game.playerColor !== "b" ? "Stockfish 19 · " + t("play.black") : t("play.darkPieces")}</small>
              </span>
              <span className="player-turn">{game.game.turn() === "b" && !game.ended ? "●" : ""}</span>
              {/* mm:ss has no spaces and the colon binds the digits, so it renders correctly in RTL.
                  Checked 2026-12-06; do not add dir here. */}
              <span className={game.clockRunning === "b" && !game.ended ? "player-clock running" : "player-clock"} data-side="b">{formatClock(game.clockRemaining("b"))}</span>
            </div>
            <div className={game.ended ? "player-card" : game.game.turn() === "w" ? "player-card active-player" : "player-card inactive-player"}>
              <span className="avatar white-avatar">♔</span>
              <span className="player-name">
                <strong>{game.gameMode === "computer" ? (game.playerColor === "w" ? t("play.you") : t("play.computerName")) : t("play.white")}</strong>
                <small>{game.gameMode === "computer" && game.playerColor !== "w" ? "Stockfish 19 · " + t("play.white") : t("play.lightPieces")}</small>
              </span>
              <span className="player-turn">{game.game.turn() === "w" && !game.ended ? "●" : ""}</span>
              <span className={game.clockRunning === "w" && !game.ended ? "player-clock running" : "player-clock"} data-side="w">{formatClock(game.clockRemaining("w"))}</span>
            </div>
          </div>

          <div className={`game-state game-state-${state.tone}`} data-phase={state.phase} role="status" aria-live="polite">
            <span className="game-state-icon" aria-hidden="true">{STATE_ICONS[state.phase] ?? "●"}</span>
            <span className="game-state-body">
              <strong>{stateLabel}</strong>
              <small>{stateDetail}</small>
            </span>
          </div>

          <Board
            board={game.board}
            flipped={game.flipped}
            selected={game.selected}
            legalTargets={game.legalTargets}
            lastMove={game.lastMove}
            checkSquare={game.checkSquare}
            flashSquare={game.flashSquare}
            disabled={game.ended || Boolean(game.promotion) || game.engineThinking || (game.gameMode === "computer" && game.game.turn() !== game.playerColor)}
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
            {game.engineError || game.tapHint || (game.ended ? t("play.boardLocked") : game.engineThinking ? t("play.computerThinking") : t("play.boardHint"))}
          </p>

          {game.ended && (
            <div className="game-result" data-outcome={state.outcome ?? (state.draw ? "draw" : "result")}>
              <div className="game-result-text">
                <strong>{t(state.resultKey ?? "play.gameOver")}</strong>
                <small>{state.reasonKey ? t(state.reasonKey) : t("play.gameOver")}</small>
              </div>
              <div className="game-result-actions">
                {game.reviewSave.status === "saved" && game.reviewSave.gameId && (
                  <Link className="primary-button" to={`/analysis?game=${game.reviewSave.gameId}`}>{t("online.reviewGame")}</Link>
                )}
                {game.reviewSave.status === "saving" && <span className="review-note" role="status">{t("play.reviewSaving")}</span>}
                {game.reviewSave.status === "saved" && <span className="review-note">{t("play.reviewSaved")}</span>}
                {game.reviewSave.status === "signedOut" && (
                  <Link className="secondary-button" to="/account">{t("play.reviewSignIn")}</Link>
                )}
                {game.reviewSave.status === "failed" && (
                  <>
                    <span className="review-note review-note-error" role="alert">{t("play.reviewFailed")}</span>
                    <button type="button" className="secondary-button" onClick={game.retryReviewSave}>{t("common.retry")}</button>
                  </>
                )}
              </div>
            </div>
          )}

          <div className="board-controls">
            <button type="button" className="primary-button" onClick={game.resetGame}><span>＋</span>{t("play.newGame")}</button>
            {game.history.length > 0 && (
              <Link className="secondary-button review-link" to="/coach">▤ {t("play.reviewWithCoach")}</Link>
            )}
            <button type="button" className="secondary-button" onClick={game.undoMove} disabled={game.history.length === 0 || game.engineThinking || game.ended}>↶ {t("play.undo")}</button>
            <button type="button" className="secondary-button" aria-label={t("settings.orientation")} onClick={() => game.setFlipped(!game.flipped)}>⇅ {t("play.flip")}</button>
          </div>
        </div>

        <aside className="side-column">
          <section className="side-card move-card">
            <div className="card-heading">
              <div><span className="card-kicker">01 / GAME</span><h2>{t("play.moves")}</h2></div>
              <span className="move-count">{game.history.length}</span>
            </div>
            <MoveList history={game.history} emptyLabel={t("play.noMoves")} />
            <div className="move-card-footer"><span className="live-indicator" />{game.ended ? t("play.gameOver") : game.gameMode === "computer" ? t("play.computerName") : t("play.local")}</div>
          </section>
          <section className="online-card online-card-live">
            <div className="online-symbol">⌁</div>
            <div>
              <strong>{t("play.onlineTitle")}</strong>
              <p>{t("play.onlineBody")}</p>
            </div>
            <Link className="primary-button online-card-cta" to="/play/online">{t("play.onlineCta")}</Link>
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
              {/* No move, no PGN: both controls stay off until there is something real to copy or download. */}
              <button type="button" className="text-button" onClick={() => void game.copyPgn()} disabled={!game.pgnText}>{t("play.copyPgn")}</button>
            </div>
            <pre>{game.pgnText || t("play.noPgn")}</pre>
            <button type="button" className="secondary-button" onClick={game.downloadPgn} disabled={!game.pgnText}>↓ {t("play.export")}</button>
          </div>
        </div>
      </section>
    </section>
  );
}
