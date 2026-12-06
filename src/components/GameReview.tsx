import { useEffect, useRef, useState } from "react";
import { Chess, type Square } from "chess.js";
import { StockfishAnalyzer, type EngineAnalysis } from "../lib/StockfishAnalyzer.ts";
import { classify, evaluationLoss, storableDepth, formatLossPawns, isEquivalentMove, isMateLoss, scoreAsWhite, scoreForMover, type MoveCategory } from "../lib/analysis.ts";
import { EvalGraph, type EvalPoint } from "./EvalGraph.tsx";
import { sanLine, sanMove } from "../features/coach/san.ts";
import { buildReportText, summarizePhases } from "../features/coach/report.ts";
import { CoachExplain } from "./CoachExplain.tsx";
import { currentUserId, gameForSave, isConfigured, saveReview, type GameForSync } from "../lib/supabase.ts";
import { useI18n, type MessageKey } from "../i18n/index.tsx";

type ReviewedMove = {
  ply: number;
  moveNumber: number;
  color: "w" | "b";
  san: string;
  from: string;
  to: string;
  /** The engine's move in readable notation, or an em dash when it is the move played. */
  bestMove: string;
  /** The engine's suggested continuation from this position, in readable notation. */
  bestLine: string[];
  bestScoreForMover: number | null;
  lossCp: number;
  category: MoveCategory;
  fen: string;
  bestMoveUci: string;
  /** Evaluation after this move, White perspective; null when the engine gave no score. */
  evalCp: number | null;
  /** The engine's best score for the mover before this move, centipawns. */
  bestCp: number | null;
};

type SavedReview = {
  date: string;
  moves: number;
  blunders: number;
  mistakes: number;
  inaccuracies: number;
};

const STORAGE_KEY = "naqla-coach-review-history-v1";
const BOARD_FILES = "abcdefgh";
const MAX_REVIEW_PLIES = 100;
const CATEGORY_KEYS: Record<MoveCategory, MessageKey> = {
  blunder: "coach.blunder",
  mistake: "coach.mistake",
  inaccuracy: "coach.inaccuracy",
  good: "coach.good",
};

const PIECE_SYMBOLS: Record<string, string> = {
  wk: "♔", wq: "♕", wr: "♖", wb: "♗", wn: "♘", wp: "♙",
  bk: "♚", bq: "♛", br: "♜", bb: "♝", bn: "♞", bp: "♟",
};

function readSavedReviews(): SavedReview[] {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) return [];
    const parsed: unknown = JSON.parse(saved);
    return Array.isArray(parsed) ? (parsed as SavedReview[]).slice(0, 12) : [];
  } catch {
    return [];
  }
}

type SaveState = "off" | "saving" | "saved" | "signin" | "failed";

/** A stalled network must not leave the panel saying "saving" forever. */
function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    work,
    new Promise<T>((_, reject) => {
      window.setTimeout(() => reject(new Error("timeout")), ms);
    }),
  ]);
}

export function GameReview({ pgn, autoStart = false, origin, onSaved }: { pgn: string; autoStart?: boolean; origin?: GameForSync; onSaved?: () => void }) {
  const { t } = useI18n();
  const [phase, setPhase] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [saveState, setSaveState] = useState<SaveState>("off");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [moves, setMoves] = useState<ReviewedMove[]>([]);
  const [savedReviews, setSavedReviews] = useState<SavedReview[]>(readSavedReviews);
  const [error, setError] = useState("");
  const [truncated, setTruncated] = useState(false);
  const [trainingMove, setTrainingMove] = useState<ReviewedMove | null>(null);
  const [trainingSelection, setTrainingSelection] = useState<Square | null>(null);
  const [trainingMessage, setTrainingMessage] = useState("");
  const [trainingSolved, setTrainingSolved] = useState(false);
  const [trainingFen, setTrainingFen] = useState<string | null>(null);
  const [fens, setFens] = useState<string[]>([]);
  const [points, setPoints] = useState<EvalPoint[]>([]);
  const [viewPly, setViewPly] = useState(0);
  const [playing, setPlaying] = useState(false);
  const runId = useRef(0);
  const autoStarted = useRef(false);
  const analyzerRef = useRef<StockfishAnalyzer | null>(null);
  const practiceRef = useRef<StockfishAnalyzer | null>(null);

  useEffect(() => () => {
    runId.current += 1;
    analyzerRef.current?.terminate();
    analyzerRef.current = null;
    practiceRef.current?.terminate();
    practiceRef.current = null;
  }, []);

  useEffect(() => {
    if (!autoStart || autoStarted.current || !pgn.trim()) return;
    autoStarted.current = true;
    void startAnalysis();
    // startAnalysis is rebuilt every render; the ref keeps the automatic run to one per mount.
  }, [autoStart, pgn]);

  const totals = savedReviews.reduce(
    (accumulator, review) => ({
      games: accumulator.games + 1,
      blunders: accumulator.blunders + review.blunders,
      mistakes: accumulator.mistakes + review.mistakes,
      inaccuracies: accumulator.inaccuracies + review.inaccuracies,
    }),
    { games: 0, blunders: 0, mistakes: 0, inaccuracies: 0 },
  );

  // Saving to the account is the default for a finished review; signed-out visitors keep it on the device.
  // The save is bounded to 20 seconds; when it fails the page offers the same save again rather
  // than leaving a reader with an error and no way forward.
  const lastSave = useRef<{ reviewed: ReviewedMove[]; truncated: boolean; headers: Record<string, string | null>; depth?: number } | null>(null);

  async function saveToAccount(reviewed: ReviewedMove[], wasTruncated: boolean, headers: Record<string, string | null>, depth?: number) {
    lastSave.current = { reviewed, truncated: wasTruncated, headers, depth };
    if (!isConfigured()) {
      setSaveState("off");
      return;
    }
    setSaveState("saving");
    try {
      if (!(await withTimeout(currentUserId(), 8000))) {
        setSaveState("signin");
        return;
      }
      await withTimeout(saveReview(
        gameForSave(origin, headers, pgn),
        {
          plies: reviewed.length,
          blunders: reviewed.filter((move) => move.category === "blunder").length,
          mistakes: reviewed.filter((move) => move.category === "mistake").length,
          inaccuracies: reviewed.filter((move) => move.category === "inaccuracy").length,
          truncated: wasTruncated,
          depth,
        },
        reviewed.map((move) => ({
          ply: move.ply,
          moveNumber: move.moveNumber,
          color: move.color,
          san: move.san,
          from: move.from,
          to: move.to,
          bestMoveUci: move.bestMoveUci,
          lossCp: move.lossCp,
          category: move.category,
          evalCp: move.evalCp,
          bestCp: move.bestCp,
        })),
      ), 20000);
      setSaveState("saved");
      onSaved?.();
    } catch {
      setSaveState("failed");
    }
  }

  async function startAnalysis() {
    if (!pgn.trim()) return;
    runId.current += 1;
    const id = runId.current;
    analyzerRef.current?.terminate();
    analyzerRef.current = null;

    let analyzer: StockfishAnalyzer | null = null;
    try {
      const source = new Chess();
      source.loadPgn(pgn);
      const allMoves = source.history({ verbose: true });
      if (allMoves.length === 0) {
        setPhase("error");
        return;
      }

      const headers: Record<string, string | null> = source.header();
      const initialFen = headers.FEN || new Chess().fen();
      const replay = new Chess(initialFen);
      const gameMoves = allMoves.slice(0, MAX_REVIEW_PLIES);
      const fens = [replay.fen()];
      for (const move of gameMoves) {
        replay.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) });
        fens.push(replay.fen());
      }

      const wasTruncated = allMoves.length > gameMoves.length;
      setError("");
      setTruncated(wasTruncated);
      setMoves([]);
      setPhase("loading");
      setProgress({ done: 0, total: fens.length });
      analyzer = new StockfishAnalyzer();
      analyzerRef.current = analyzer;

      const evaluations: EngineAnalysis[] = [];
      for (let index = 0; index < fens.length; index += 1) {
        if (id !== runId.current) return;
        evaluations.push(await analyzer.analyze(fens[index], 260));
        if (id !== runId.current) return;
        setProgress({ done: index + 1, total: fens.length });
      }

      const reviewed: ReviewedMove[] = gameMoves.map((move, index) => {
        const before = scoreAsWhite(evaluations[index], fens[index]);
        const after = scoreAsWhite(evaluations[index + 1], fens[index + 1]);
        const lossCp = evaluationLoss(before, after, move.color);
        const best = evaluations[index].bestMove;
        const actual = move.from + move.to + (move.promotion || "");
        return {
          ply: index + 1,
          moveNumber: Math.floor(index / 2) + 1,
          color: move.color,
          san: move.san,
          from: move.from,
          to: move.to,
          bestMove: best && best !== actual ? sanMove(fens[index], best) : "—",
          bestLine: best && best !== actual ? sanLine(fens[index], evaluations[index].principalVariation ?? []) : [],
          bestScoreForMover: scoreForMover(before, move.color),
          lossCp,
          category: classify(lossCp),
          fen: fens[index],
          bestMoveUci: best,
          evalCp: after,
          bestCp: scoreForMover(before, move.color),
        };
      });

      if (id !== runId.current) return;
      setMoves(reviewed);
      setFens(fens);
      setPoints(fens.map((fen, index) => ({
        ply: index,
        scoreCp: scoreAsWhite(evaluations[index], fen),
        category: index === 0 ? "good" : (reviewed[index - 1]?.category ?? "good"),
      })));
      setViewPly(0);
      setPlaying(false);
      setPhase("done");
      const summary: SavedReview = {
        date: new Date().toISOString(),
        moves: reviewed.length,
        blunders: reviewed.filter((move) => move.category === "blunder").length,
        mistakes: reviewed.filter((move) => move.category === "mistake").length,
        inaccuracies: reviewed.filter((move) => move.category === "inaccuracy").length,
      };
      setSavedReviews((current) => {
        const next = [summary, ...current].slice(0, 12);
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          // The review stays available in memory when local storage is unavailable.
        }
        return next;
      });
      // The shallowest depth reached anywhere, so "at least this deep" is true for every position.
      const shallowest = evaluations.reduce((lowest, entry) => (entry.depth > 0 && entry.depth < lowest ? entry.depth : lowest), Number.POSITIVE_INFINITY);
      // The stored depth is clamped into the range the database accepts, so a save never fails on it.
      void saveToAccount(reviewed, wasTruncated, headers, storableDepth(Number.isFinite(shallowest) ? shallowest : null) ?? undefined);
    } catch {
      if (id === runId.current) {
        setError(t("coach.engineError"));
        setPhase("error");
      }
    } finally {
      analyzer?.terminate();
      if (analyzerRef.current === analyzer) analyzerRef.current = null;
    }
  }

  function cancelAnalysis() {
    runId.current += 1;
    analyzerRef.current?.stop();
    analyzerRef.current?.terminate();
    analyzerRef.current = null;
    setPhase("idle");
  }

  useEffect(() => {
    if (!playing) return;
    if (viewPly >= moves.length) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setViewPly((ply) => Math.min(ply + 1, moves.length)), 650);
    return () => window.clearTimeout(timer);
  }, [playing, viewPly, moves.length]);

  const viewFen = fens[viewPly] ?? null;
  const viewMove = viewPly > 0 ? moves[viewPly - 1] : null;
  const viewBoard = (() => {
    if (!viewFen) return [];
    try {
      return new Chess(viewFen).board();
    } catch {
      return [];
    }
  })();

  const phaseSummary = summarizePhases(moves);

  /** A plain text report of this review: phases, then the critical moves with the best move. */
  function exportReport() {
    let headers: Record<string, string | null> = {};
    try {
      const source = new Chess();
      source.loadPgn(pgn);
      headers = source.header();
    } catch {
      headers = {};
    }
    const text = buildReportText({
      white: headers.White ?? "?",
      black: headers.Black ?? "?",
      result: headers.Result ?? "*",
      moves,
      labels: {
        title: t("coach.report"),
        phases: { opening: t("coach.phase.opening"), middlegame: t("coach.phase.middlegame"), endgame: t("coach.phase.endgame") },
        moves: t("coach.phaseMoves"),
        blunders: t("coach.blunders"),
        mistakes: t("coach.mistakes"),
        inaccuracies: t("coach.inaccuracies"),
        averageLoss: t("coach.avgLoss"),
        critical: t("coach.critical"),
        best: t("coach.best"),
        categories: {
          blunder: t("coach.blunder"),
          mistake: t("coach.mistake"),
          inaccuracy: t("coach.inaccuracy"),
          good: t("coach.good"),
        },
        mateLoss: t("coach.lossMate"),
        line: t("coach.line"),
      },
    });
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "naqla-review-" + new Date().toISOString().slice(0, 10) + ".txt";
    link.click();
    URL.revokeObjectURL(url);
  }

  const criticalMoves = moves
    .filter((move) => move.category !== "good")
    .sort((a, b) => b.lossCp - a.lossCp);
  const puzzleGame = trainingMove ? new Chess(trainingFen ?? trainingMove.fen) : null;
  const puzzleBoard = puzzleGame ? puzzleGame.board() : [];
  const puzzleTargets = puzzleGame && trainingSelection
    ? puzzleGame.moves({ square: trainingSelection, verbose: true }).map((move) => move.to)
    : [];

  function resetTraining() {
    setTrainingSelection(null);
    setTrainingMessage("");
    setTrainingSolved(false);
    setTrainingFen(null);
  }

  async function judgeAttempt(attemptedUci: string, afterFen: string, move: ReviewedMove) {
    if (attemptedUci === move.bestMoveUci) {
      setTrainingMessage(t("coach.puzzleCorrect"));
      setTrainingSolved(true);
      return;
    }
    setTrainingMessage(t("coach.puzzleHint"));
    try {
      if (!practiceRef.current) practiceRef.current = new StockfishAnalyzer();
      const result = await practiceRef.current.analyze(afterFen, 300);
      const attemptScore = scoreForMover(scoreAsWhite(result, afterFen), move.color);
      if (isEquivalentMove(attemptScore, move.bestScoreForMover)) {
        setTrainingMessage(t("coach.puzzleEquivalent"));
        setTrainingSolved(true);
      } else {
        setTrainingMessage(t("coach.puzzleTryAgain"));
      }
    } catch {
      setTrainingMessage(t("coach.puzzleTryAgain"));
    }
  }

  function selectTrainingSquare(square: Square) {
    if (!trainingMove || !puzzleGame || trainingSolved) return;
    if (trainingSelection) {
      const candidates = puzzleGame.moves({ square: trainingSelection, verbose: true }).filter((move) => move.to === square);
      if (candidates.length > 0) {
        const expectedPromotion = trainingMove.bestMoveUci[4] || "";
        const chosen = candidates.find((move) => (move.promotion || "") === expectedPromotion) ?? candidates[0];
        const attempted = chosen.from + chosen.to + (chosen.promotion || "");
        puzzleGame.move({ from: chosen.from, to: chosen.to, ...(chosen.promotion ? { promotion: chosen.promotion } : {}) });
        const afterFen = puzzleGame.fen();
        setTrainingSelection(null);
        setTrainingFen(afterFen);
        void judgeAttempt(attempted, afterFen, trainingMove);
        return;
      }
    }
    const piece = puzzleGame.get(square);
    setTrainingSelection(piece && piece.color === puzzleGame.turn() ? square : null);
  }

  const categoryLabel = (category: MoveCategory) => t(CATEGORY_KEYS[category]);

  return (
    <>
      <div className="coach-stats">
        <article className="coach-stat"><span>{t("coach.games")}</span><strong>{totals.games}</strong></article>
        <article className="coach-stat"><span>{t("coach.blunders")}</span><strong>{totals.blunders}</strong></article>
        <article className="coach-stat"><span>{t("coach.mistakes")}</span><strong>{totals.mistakes}</strong></article>
        <article className="coach-stat"><span>{t("coach.inaccuracies")}</span><strong>{totals.inaccuracies}</strong></article>
      </div>

      <div className="coach-review-panel">
        <div className="coach-review-copy">
          <span className="card-kicker">STOCKFISH / GAME REVIEW</span>
          <h2>{t("coach.report")}</h2>
          <p>{pgn.trim() ? t("coach.intro") : t("coach.empty")}</p>
        </div>
        {phase === "loading" ? (
          <button type="button" className="secondary-button" onClick={cancelAnalysis}>{t("coach.cancel")}</button>
        ) : (
          <button
            type="button"
            className="primary-button"
            onClick={() => void startAnalysis()}
            disabled={!pgn.trim()}
            aria-describedby={pgn.trim() ? undefined : "coach-needs-game"}
          >
            {phase === "done" ? t("coach.retry") : t("coach.review")} <span>↗</span>
          </button>
        )}
        {/* A disabled button with no explanation reads as a broken page: say what is missing. */}
        {!pgn.trim() && <p className="coach-note" id="coach-needs-game">{t("coach.empty")}</p>}
        {phase === "loading" && (
          <div className="coach-progress" role="status" aria-live="polite">
            <div className="coach-progress-top"><span>{t("coach.loading")}</span><strong>{progress.done}/{progress.total}</strong></div>
            <progress max={Math.max(progress.total, 1)} value={progress.done} />
            <small>{progress.done} {t("coach.progress")}</small>
          </div>
        )}
        {phase === "error" && <p className="coach-error" role="alert">{error}</p>}
        {phase === "done" && truncated && <p className="coach-note">{t("coach.firstPart")}</p>}
        {phase === "done" && saveState === "saving" && <p className="coach-save" role="status">{t("coach.saveSaving")}</p>}
        {phase === "done" && saveState === "saved" && <p className="coach-save coach-save-ok" role="status">{t("coach.saveSaved")}</p>}
        {phase === "done" && saveState === "signin" && <p className="coach-save">{t("coach.saveSignin")}</p>}
        {phase === "done" && saveState === "failed" && (
          <p className="coach-save coach-save-error" role="alert">
            {t("coach.saveFailed")}{" "}
            <button
              type="button"
              className="text-button"
              onClick={() => {
                const last = lastSave.current;
                if (last) void saveToAccount(last.reviewed, last.truncated, last.headers, last.depth);
              }}
            >
              {t("common.retry")}
            </button>
          </p>
        )}
        {phase === "done" && <p className="coach-note">{t("coach.note")}</p>}
      </div>

      {phase === "done" && (
        <>
          <div className="coach-results-heading">
            <div><span className="card-kicker">LEARN FROM EVERY MOVE</span><h2>{t("coach.report")}</h2></div>
            <span className="move-count">{moves.length}</span>
          </div>
          <section className="coach-phases" aria-label={t("coach.phasesTitle")}>
            <div className="coach-phases-head">
              <h3>{t("coach.phasesTitle")}</h3>
              <button type="button" className="secondary-button" onClick={exportReport}>{t("coach.export")}</button>
            </div>
            <ul>
              {phaseSummary.map((summary) => (
                <li key={summary.phase}>
                  <strong>{t(("coach.phase." + summary.phase) as never)}</strong>
                  <span>{summary.moves} {t("coach.phaseMoves")}</span>
                  <span>{t("coach.blunders")} {summary.blunders}</span>
                  <span>{t("coach.mistakes")} {summary.mistakes}</span>
                  <span>{t("coach.inaccuracies")} {summary.inaccuracies}</span>
                  {summary.mateLosses > 0 && <span>{t("coach.lossMate")} {summary.mateLosses}</span>}
                  <span className="coach-phase-avg">{t("coach.avgLoss")} <bdi dir="ltr">{(summary.averageLossCp / 100).toFixed(2)}</bdi></span>
                </li>
              ))}
            </ul>
          </section>
          <EvalGraph
            points={points}
            viewPly={viewPly}
            onSelect={(ply) => { setViewPly(ply); setPlaying(false); }}
            label={t("coach.graphTitle")}
            hint={t("coach.graphHint")}
          />
          <section className="coach-replay" aria-label={t("coach.replayTitle")}>
            <div className="coach-replay-board" role="group" aria-label={t("coach.replayTitle")}>
              {viewBoard.map((row, rowIndex) => row.map((piece, fileIndex) => {
                const square = (BOARD_FILES[fileIndex] + (8 - rowIndex)) as Square;
                const light = (rowIndex + fileIndex) % 2 === 0;
                const played = viewMove && (viewMove.from === square || viewMove.to === square);
                return (
                  <div
                    key={square}
                    className={"coach-square " + (light ? "coach-square-light" : "coach-square-dark") + (played ? " coach-square-played" : "")}
                  >
                    {piece && <span className={"coach-puzzle-piece " + (piece.color === "w" ? "coach-puzzle-white" : "coach-puzzle-black")}>{PIECE_SYMBOLS[piece.color + piece.type]}</span>}
                  </div>
                );
              }))}
            </div>
            <div className="coach-replay-side">
              <div className="coach-replay-status" role="status" aria-live="polite">
                <strong>{viewMove ? <bdi dir="ltr">{`${viewMove.moveNumber}${viewMove.color === "w" ? "." : "..."} ${viewMove.san}`}</bdi> : t("coach.startPosition")}</strong>
                <span><bdi dir="ltr">{viewPly} / {moves.length}</bdi> {t("coach.phaseMoves")}</span>
                {viewMove && (
                  <span className={"coach-replay-tag"} data-category={viewMove.category}>
                    {categoryLabel(viewMove.category)} · {isMateLoss(viewMove.lossCp) ? t("coach.lossMate") : formatLossPawns(viewMove.lossCp)}
                  </span>
                )}
                {viewMove && viewMove.bestMove !== "—" && <span>{t("coach.best")}: <bdi dir="ltr">{viewMove.bestMove}</bdi></span>}
              </div>
              <div className="coach-replay-controls">
                <button type="button" className="secondary-button" onClick={() => { setPlaying(false); setViewPly(0); }} aria-label={t("coach.first")}>⏮</button>
                <button type="button" className="secondary-button" onClick={() => { setPlaying(false); setViewPly((ply) => Math.max(0, ply - 1)); }} aria-label={t("coach.prev")}>‹</button>
                <button type="button" className="primary-button" onClick={() => { if (viewPly >= moves.length) setViewPly(0); setPlaying((value) => !value); }} aria-label={playing ? t("coach.pause") : t("coach.play")}>
                  {playing ? "⏸" : "▶"}
                </button>
                <button type="button" className="secondary-button" onClick={() => { setPlaying(false); setViewPly((ply) => Math.min(moves.length, ply + 1)); }} aria-label={t("coach.next")}>›</button>
                <button type="button" className="secondary-button" onClick={() => { setPlaying(false); setViewPly(moves.length); }} aria-label={t("coach.last")}>⏭</button>
              </div>
            </div>
          </section>
          {criticalMoves.length === 0 ? (
            <div className="coach-empty"><strong>✦</strong><p>{t("coach.noErrors")}</p></div>
          ) : (
            <div className="coach-mistake-list">
              {criticalMoves.map((move) => (
                <article className="coach-mistake" data-category={move.category} key={move.ply}>
                  <div className="coach-mistake-main">
                    <span className="coach-move-number">{move.moveNumber}{move.color === "w" ? "." : "..."}</span>
                    <strong className="coach-san">{move.san}</strong>
                    <span className="coach-classification">{categoryLabel(move.category)}</span>
                    <span className="coach-loss">{isMateLoss(move.lossCp) ? t("coach.lossMate") : "−" + formatLossPawns(move.lossCp)}</span>
                  </div>
                  <div className="coach-mistake-detail">
                    <span>{t("coach.loss")}: {isMateLoss(move.lossCp) ? t("coach.lossMate") : formatLossPawns(move.lossCp)}</span>
                    {move.bestMove !== "—" && <strong>{t("coach.best")}: {move.bestMove}</strong>}
                    {move.bestLine.length > 1 && <span className="coach-best-line" dir="ltr">{t("coach.line")}: {move.bestLine.join(" ")}</span>}
                    <button type="button" className="text-button coach-jump" onClick={() => { setViewPly(move.ply - 1); setPlaying(false); }}>
                      ↺ {t("coach.showPosition")}
                    </button>
                  </div>
                  <CoachExplain
                    input={{
                      fenBefore: move.fen,
                      played: { from: move.from, to: move.to, san: move.san },
                      bestUci: move.bestMoveUci && move.bestMove !== "—" ? move.bestMoveUci : null,
                      bestSan: move.bestMove !== "—" ? move.bestMove : null,
                      lossCp: move.lossCp,
                      mateLoss: isMateLoss(move.lossCp),
                      category: move.category,
                    }}
                  />
                  {move.bestMoveUci && move.bestMove !== "—" && (
                    <button type="button" className="secondary-button coach-practice-button" onClick={() => { setTrainingMove(move); resetTraining(); }}>
                      ♞ {t("coach.practice")}
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
          {trainingMove && puzzleGame && (
            <section className="coach-puzzle-panel">
              <div className="coach-puzzle-heading">
                <div>
                  <span className="card-kicker">MISTAKE REPLAY / PRACTICE</span>
                  <h2>{t("coach.puzzleTitle")}</h2>
                  <p>{t("coach.puzzleIntro")} · {trainingMove.moveNumber}{trainingMove.color === "w" ? "." : "..."} {trainingMove.san}</p>
                </div>
                <button type="button" className="text-button" onClick={() => { setTrainingMove(null); resetTraining(); }}>{t("coach.puzzleClose")}</button>
              </div>
              <div className="coach-puzzle-board" role="group" aria-label={t("coach.puzzleTitle")}>
                {puzzleBoard.map((row, rowIndex) => row.map((piece, fileIndex) => {
                  const square = (BOARD_FILES[fileIndex] + (8 - rowIndex)) as Square;
                  const light = (rowIndex + fileIndex) % 2 === 0;
                  const selected = trainingSelection === square;
                  const target = puzzleTargets.includes(square);
                  return (
                    <button
                      type="button"
                      key={square}
                      className={"coach-square " + (light ? "coach-square-light" : "coach-square-dark") + (selected ? " coach-square-selected" : "") + (target ? " coach-square-target" : "")}
                      onClick={() => selectTrainingSquare(square)}
                      aria-label={square}
                    >
                      {piece && <span className={"coach-puzzle-piece " + (piece.color === "w" ? "coach-puzzle-white" : "coach-puzzle-black")}>{PIECE_SYMBOLS[piece.color + piece.type]}</span>}
                      {target && <span className={piece ? "coach-puzzle-ring" : "coach-puzzle-dot"} />}
                    </button>
                  );
                }))}
              </div>
              <div className={"coach-puzzle-message " + (trainingSolved ? "coach-puzzle-success" : "")} role="status">
                {trainingMessage || t("coach.puzzleHint")}
              </div>
              <button type="button" className="secondary-button" onClick={resetTraining}>{t("coach.puzzleReset")}</button>
            </section>
          )}
          <div className="coach-training">
            <span className="coach-training-icon">♞</span>
            <div><strong>{t("coach.training")}</strong><p>{t("coach.trainingBody")}</p></div>
          </div>
        </>
      )}

      <p className="coach-note coach-method-note">{t("coach.puzzleTolerance")}</p>

      <div className="privacy-note coach-privacy"><span>⌑</span><div><strong>{t("coach.privacy")}</strong></div></div>
    </>
  );
}
