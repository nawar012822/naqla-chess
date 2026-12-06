import { useEffect, useRef, useState } from "react";
import { Chess, type Square } from "chess.js";
import { Board } from "./Board.tsx";
import { Link } from "../lib/router.tsx";
import { glyphFor } from "../lib/pieces.ts";
import { useBoardStyle } from "../lib/boardStyle.tsx";
import { StockfishAnalyzer, type EngineAnalysis } from "../lib/StockfishAnalyzer.ts";
import { classify, evaluationLoss, isMateLoss, scoreAsWhite } from "../lib/analysis.ts";
import { sanMove } from "../features/coach/san.ts";
import { explainMove, explainPosition, type MoveExplanation } from "../features/coach/explain.ts";
import type { PieceKind } from "../features/coach/boardFacts.ts";
import { useI18n, type MessageKey } from "../i18n/index.tsx";
import "../styles/coach-board.css";

/**
 * The coach's own board: set up any position, or play a move, and get the engine's answer plus a
 * plain-language reason built only from the engine's numbers and facts on the board.
 *
 * This is the page's front door. It needs no account, no imported game and no model key, so the
 * coach does something useful the moment the page opens.
 */

const FILES = "abcdefgh";
const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const PALETTE: { type: PieceKind; color: "w" | "b" }[] = [
  { type: "k", color: "w" }, { type: "q", color: "w" }, { type: "r", color: "w" },
  { type: "b", color: "w" }, { type: "n", color: "w" }, { type: "p", color: "w" },
  { type: "k", color: "b" }, { type: "q", color: "b" }, { type: "r", color: "b" },
  { type: "b", color: "b" }, { type: "n", color: "b" }, { type: "p", color: "b" },
];

type Cell = { type: PieceKind; color: "w" | "b" };
type Pieces = Record<string, Cell>;

/**
 * Read the board out of a FEN directly instead of through chess.js: a position being set up is
 * allowed to have no kings yet, and chess.js refuses to load one. The board has to show what the
 * player has placed so far, not a fallback position.
 */
function parseFen(fen: string): { pieces: Pieces; turn: "w" | "b" } {
  const [field, turnField] = fen.split(" ");
  const pieces: Pieces = {};
  let rank = 8;
  for (const row of (field ?? "").split("/")) {
    let file = 0;
    for (const char of row) {
      if (/\d/.test(char)) {
        file += Number(char);
        continue;
      }
      const color = char === char.toUpperCase() ? "w" : "b";
      pieces[FILES[file] + rank] = { type: char.toLowerCase() as PieceKind, color };
      file += 1;
    }
    rank -= 1;
  }
  return { pieces, turn: turnField === "b" ? "b" : "w" };
}

/** The matrix the shared board component draws, from the same map the editor edits. */
function boardOf(pieces: Pieces): ({ type: PieceKind; color: "w" | "b" } | null)[][] {
  return Array.from({ length: 8 }, (_, row) =>
    Array.from({ length: 8 }, (_, column) => pieces[FILES[column] + (8 - row)] ?? null),
  );
}

function fenFromPieces(pieces: Pieces, turn: "w" | "b"): string {
  const rows: string[] = [];
  for (let rank = 8; rank >= 1; rank -= 1) {
    let row = "";
    let empty = 0;
    for (const file of FILES) {
      const cell = pieces[file + rank];
      if (!cell) {
        empty += 1;
        continue;
      }
      if (empty > 0) {
        row += String(empty);
        empty = 0;
      }
      row += cell.color === "w" ? cell.type.toUpperCase() : cell.type;
    }
    if (empty > 0) row += String(empty);
    rows.push(row);
  }
  // A position typed by hand carries no castling rights and no en-passant square; saying it does
  // would let the engine castle a king that has moved.
  return `${rows.join("/")} ${turn} - - 0 1`;
}

function sameAsStart(pieces: Pieces): boolean {
  const start = parseFen(START_FEN).pieces;
  const keys = new Set([...Object.keys(start), ...Object.keys(pieces)]);
  for (const key of keys) {
    const a = start[key];
    const b = pieces[key];
    if (!a || !b || a.type !== b.type || a.color !== b.color) return false;
  }
  return true;
}

type Answer =
  | { kind: "position"; bestSan: string; explanation: MoveExplanation; scoreCp: number | null; mate: number | null }
  | { kind: "compare"; san: string; bestSan: string | null; explanation: MoveExplanation; lossCp: number; mateLoss: boolean };

export function CoachBoard() {
  const { t } = useI18n();
  const { pieceSet } = useBoardStyle();
  const [fen, setFen] = useState(START_FEN);
  const [mode, setMode] = useState<"play" | "edit">("play");
  const [palette, setPalette] = useState<{ type: PieceKind; color: "w" | "b" } | null>(null);
  const [erase, setErase] = useState(false);
  const [selected, setSelected] = useState<Square | null>(null);
  const [note, setNote] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const analyzerRef = useRef<StockfishAnalyzer | null>(null);
  const bestRef = useRef<{ fen: string; analysis: EngineAnalysis } | null>(null);

  useEffect(() => () => {
    analyzerRef.current?.terminate();
    analyzerRef.current = null;
  }, []);

  const parsed = parseFen(fen);
  const pieces = parsed.pieces;
  const turn = parsed.turn;
  const board = boardOf(pieces);
  // chess.js only loads a position that is actually playable; the editor is allowed to hold one
  // that is not, so the rules are asked for only when the position is valid.
  const game = (() => {
    try {
      return new Chess(fen);
    } catch {
      return null;
    }
  })();
  const legalTargets: Square[] =
    mode === "play" && selected && game
      ? game.moves({ square: selected, verbose: true }).map((move) => move.to as Square)
      : [];

  const endState: MessageKey | null = !game
    ? null
    : game.isCheckmate()
      ? "coachBoard.checkmate"
      : game.isStalemate()
        ? "coachBoard.stalemate"
        : game.isDraw()
          ? "coachBoard.draw"
          : null;

  /** What stops this position from being one the engine can read, or null when it is fine. */
  function problemWith(candidate: string): MessageKey | null {
    let chess: Chess;
    try {
      chess = new Chess(candidate);
    } catch {
      return "coachBoard.invalid";
    }
    const kings = { w: 0, b: 0 };
    for (const row of chess.board()) {
      for (const cell of row) if (cell && cell.type === "k") kings[cell.color] += 1;
    }
    if (kings.w !== 1 || kings.b !== 1) return "coachBoard.invalid";
    const parts = candidate.split(" ");
    const flipped = [parts[0], parts[1] === "w" ? "b" : "w", ...parts.slice(2)].join(" ");
    try {
      if (new Chess(flipped).isCheck()) return "coachBoard.invalid";
    } catch {
      return "coachBoard.invalid";
    }
    return null;
  }

  function ensureAnalyzer(): StockfishAnalyzer {
    if (!analyzerRef.current) analyzerRef.current = new StockfishAnalyzer();
    return analyzerRef.current;
  }

  function reset(next: string) {
    setFen(next);
    setSelected(null);
    setAnswer(null);
    setNote(null);
    setHistory([]);
    bestRef.current = null;
  }

  async function ask() {
    const problem = problemWith(fen);
    if (problem) {
      setNote(problem);
      return;
    }
    const chess = new Chess(fen);
    if (chess.isGameOver()) {
      setAnswer(null);
      return;
    }
    setBusy(true);
    setNote(null);
    try {
      const analyzer = ensureAnalyzer();
      const result = await analyzer.analyze(fen, 700);
      if (!result.bestMove) {
        setAnswer(null);
        return;
      }
      const bestSan = sanMove(fen, result.bestMove);
      bestRef.current = { fen, analysis: result };
      setAnswer({
        kind: "position",
        bestSan,
        scoreCp: result.scoreCp,
        mate: result.mate,
        explanation: explainPosition({ fen, side: chess.turn(), bestUci: result.bestMove, bestSan, scoreCp: result.scoreCp, mate: result.mate }, t),
      });
    } catch {
      setNote("coachBoard.engineError");
    } finally {
      setBusy(false);
    }
  }

  async function playMove(from: Square, to: Square) {
    const before = fen;
    const chess = new Chess(before);
    let move = null;
    try {
      move = chess.move({ from, to });
    } catch {
      try {
        move = new Chess(before).move({ from, to, promotion: "q" });
      } catch {
        setNote("coachBoard.illegal");
        return;
      }
    }
    const fenAfter = chess.fen();
    setSelected(null);
    setNote(null);
    setBusy(true);
    try {
      const analyzer = ensureAnalyzer();
      const beforeAnalysis =
        bestRef.current && bestRef.current.fen === before ? bestRef.current.analysis : await analyzer.analyze(before, 700);
      const afterAnalysis = await analyzer.analyze(fenAfter, 700);
      const bestUci = beforeAnalysis.bestMove;
      const bestSan = bestUci ? sanMove(before, bestUci) : null;
      const playedUci = move.from + move.to + (move.promotion ?? "");
      const differs = Boolean(bestUci) && bestUci !== playedUci;
      const lossCp = evaluationLoss(scoreAsWhite(beforeAnalysis, before), scoreAsWhite(afterAnalysis, fenAfter), move.color);
      const mateLoss = isMateLoss(lossCp);
      const category = classify(lossCp);
      setAnswer({
        kind: "compare",
        san: move.san,
        bestSan: differs ? bestSan : null,
        lossCp,
        mateLoss,
        explanation: explainMove(
          {
            fenBefore: before,
            played: { from: move.from, to: move.to, promotion: move.promotion, san: move.san },
            bestUci: differs ? bestUci : null,
            bestSan: differs ? bestSan : null,
            lossCp,
            mateLoss,
            category,
          },
          t,
        ),
      });
      setHistory((current) => [...current, before]);
      setFen(fenAfter);
      bestRef.current = { fen: fenAfter, analysis: afterAnalysis };
    } catch {
      setNote("coachBoard.engineError");
    } finally {
      setBusy(false);
    }
  }

  function selectSquare(square: Square) {
    if (mode === "edit") {
      const next = { ...pieces };
      const existing = next[square];
      if (erase) {
        delete next[square];
        setFen(fenFromPieces(next, turn));
        return;
      }
      if (palette) {
        if (palette.type === "k") {
          // One king per side: placing a second one moves the first instead of duplicating it.
          for (const key of Object.keys(next)) {
            if (next[key].type === "k" && next[key].color === palette.color) delete next[key];
          }
        }
        next[square] = { ...palette };
        setFen(sameAsStart(next) && turn === "w" ? START_FEN : fenFromPieces(next, turn));
        return;
      }
      if (existing) {
        setPalette({ type: existing.type, color: existing.color });
        delete next[square];
        setFen(fenFromPieces(next, turn));
      }
      return;
    }

    if (!game) return;
    if (selected) {
      if (selected === square) {
        setSelected(null);
        return;
      }
      if (legalTargets.includes(square)) {
        void playMove(selected, square);
        return;
      }
    }
    const piece = game.get(square);
    if (piece && piece.color === game.turn()) {
      setSelected(square);
      setNote(null);
      return;
    }
    if (piece) {
      setNote("coachBoard.notYourPiece");
      return;
    }
    setSelected(null);
  }

  function flipTurn() {
    const next = turn === "w" ? "b" : "w";
    setFen(sameAsStart(pieces) && next === "w" ? START_FEN : fenFromPieces(pieces, next));
    setAnswer(null);
    setSelected(null);
    bestRef.current = null;
  }

  function undo() {
    const previous = history[history.length - 1];
    if (!previous) return;
    setHistory((current) => current.slice(0, -1));
    setFen(previous);
    setAnswer(null);
    setSelected(null);
    bestRef.current = null;
  }

  const statusLine = endState
    ? t(endState)
    : game?.isCheck()
      ? t("coachBoard.check")
      : mode === "edit"
        ? t("coachBoard.placeHint")
        : !game
          ? t("coachBoard.invalid")
          : t("coachBoard.moveHint");

  return (
    <section className="coach-board-panel">
      <div className="coach-board-head">
        <span className="card-kicker">{t("coachBoard.kicker")}</span>
        <h2>{t("coachBoard.title")}</h2>
        <p>{t("coachBoard.intro")}</p>
      </div>

      <div className="coach-board-body">
        <div className="coach-board-stage">
          <Board
            board={board}
            flipped={false}
            selected={selected}
            legalTargets={legalTargets}
            lastMove={null}
            disabled={false}
            onSelect={selectSquare}
            label={t("coachBoard.title")}
          />
          <p className="coach-board-status" role="status">{statusLine}</p>
          <div className="coach-board-turn">
            <span>{t("coachBoard.turn")}</span>
            <strong>{turn === "w" ? t("coachBoard.white") : t("coachBoard.black")}</strong>
            <button type="button" className="text-button" onClick={flipTurn}>{t("coachBoard.flip")} ↺</button>
          </div>
        </div>

        <div className="coach-board-side">
          <div className="coach-board-modes">
            <button
              type="button"
              className={mode === "play" ? "primary-button" : "secondary-button"}
              onClick={() => { setMode("play"); setPalette(null); setErase(false); setSelected(null); setNote(null); }}
            >
              {t("coachBoard.done")}
            </button>
            <button
              type="button"
              className={mode === "edit" ? "primary-button" : "secondary-button"}
              onClick={() => { setMode("edit"); setSelected(null); setAnswer(null); setNote(null); }}
            >
              {t("coachBoard.edit")}
            </button>
          </div>

          {mode === "edit" && (
            <>
              <div className="coach-board-palette" role="group" aria-label={t("coachBoard.paletteLabel")}>
                {PALETTE.map((option) => (
                  <button
                    type="button"
                    key={option.color + option.type}
                    className={"coach-palette-button" + (palette && palette.type === option.type && palette.color === option.color ? " coach-palette-on" : "")}
                    aria-pressed={Boolean(palette && palette.type === option.type && palette.color === option.color)}
                    aria-label={option.color + option.type}
                    onClick={() => { setPalette(option); setErase(false); }}
                  >
                    <span className={option.color === "w" ? "coach-puzzle-white" : "coach-puzzle-black"}>{glyphFor(option, pieceSet)}</span>
                  </button>
                ))}
                <button
                  type="button"
                  className={"coach-palette-button" + (erase ? " coach-palette-on" : "")}
                  aria-pressed={erase}
                  onClick={() => { setErase(true); setPalette(null); }}
                >
                  ⌫
                </button>
              </div>
              <div className="coach-board-resets">
                <button type="button" className="secondary-button" onClick={() => reset(START_FEN)}>{t("coachBoard.start")}</button>
                <button type="button" className="secondary-button" onClick={() => { setPalette(null); setErase(false); setFen(fenFromPieces({}, turn)); }}>{t("coachBoard.clear")}</button>
              </div>
            </>
          )}

          <button type="button" className="primary-button coach-board-ask" onClick={() => void ask()} disabled={busy}>
            {busy ? t("coachBoard.asking") : t("coachBoard.ask")}
          </button>

          {history.length > 0 && (
            <div className="coach-board-resets">
              <button type="button" className="secondary-button" onClick={undo}>{t("coachBoard.undo")}</button>
              <button type="button" className="secondary-button" onClick={() => reset(START_FEN)}>{t("coachBoard.newPosition")}</button>
            </div>
          )}

          {note && <p className="coach-board-note" role="alert">{t(note)}</p>}

          {answer && (
            <div className="coach-board-answer" role="status">
              <div className="coach-board-answer-top">
                <span>{answer.kind === "position" ? t("coachBoard.bestMove") : t("coachBoard.yourMove", { move: answer.san })}</span>
                <strong dir="ltr">{answer.kind === "position" ? answer.bestSan : answer.bestSan ?? "—"}</strong>
              </div>
              <p className="coach-board-headline">{t(answer.explanation.headline.key)}</p>
              {answer.explanation.lines.length === 0 ? (
                <p className="coach-board-line">{t("explain.nothing")}</p>
              ) : (
                <ul className="coach-explain-points">
                  {answer.explanation.lines.map((line, index) => (
                    <li key={line.key + index}>{t(line.key, line.vars)}</li>
                  ))}
                </ul>
              )}
              <span className="coach-explain-note">{t("explain.source")}</span>
            </div>
          )}

          <p className="coach-board-link">
            <Link className="text-button" to="/analysis">{t("coachBoard.fromGame")} ↗</Link>
          </p>
        </div>
      </div>
    </section>
  );
}
