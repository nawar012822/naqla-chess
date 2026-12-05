import { useEffect, useRef, useState } from "react";
import { Chess, type Square } from "chess.js";
import { StockfishAnalyzer, type EngineAnalysis } from "../lib/StockfishAnalyzer";

type Locale = "ar-EG" | "en";
type Category = "blunder" | "mistake" | "inaccuracy" | "good";
type ReviewedMove = {
  ply: number;
  moveNumber: number;
  color: "w" | "b";
  san: string;
  bestMove: string;
  lossCp: number;
  category: Category;
  fen: string;
  bestMoveUci: string;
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

function scoreAsWhite(analysis: EngineAnalysis, fen: string): number | null {
  const sideToMove = fen.split(" ")[1] === "b" ? "b" : "w";
  let score = analysis.scoreCp;
  if (score === null && analysis.mate !== null) {
    const distance = Math.min(900, Math.abs(analysis.mate));
    score = Math.sign(analysis.mate) * (10000 - distance * 10);
  }
  if (score === null) return null;
  return sideToMove === "w" ? score : -score;
}

function formatBestMove(move: string): string {
  if (!move || move.length < 4) return "—";
  return move.slice(0, 2) + " → " + move.slice(2, 4) + (move[4] ? "=" + move[4].toUpperCase() : "");
}

function classify(lossCp: number): Category {
  if (lossCp >= 300) return "blunder";
  if (lossCp >= 150) return "mistake";
  if (lossCp >= 60) return "inaccuracy";
  return "good";
}

export function GameReview({ pgn, locale }: { pgn: string; locale: Locale }) {
  const [phase, setPhase] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [moves, setMoves] = useState<ReviewedMove[]>([]);
  const [savedReviews, setSavedReviews] = useState<SavedReview[]>(readSavedReviews);
  const [error, setError] = useState("");
  const [truncated, setTruncated] = useState(false);
  const [trainingMove, setTrainingMove] = useState<ReviewedMove | null>(null);
  const [trainingSelection, setTrainingSelection] = useState<Square | null>(null);
  const [trainingMessage, setTrainingMessage] = useState("");
  const runId = useRef(0);
  const analyzerRef = useRef<StockfishAnalyzer | null>(null);
  const ar = locale === "ar-EG";

  useEffect(() => () => {
    runId.current += 1;
    analyzerRef.current?.terminate();
    analyzerRef.current = null;
  }, []);

  const labels = ar
    ? {
        title: "مدربك الشخصي",
        intro: "راجع مباراتك، افهم النقلة اللي ضيّعت منك الأفضلية، وحوّل الخطأ لدرس عملي.",
        review: "حلّل المباراة الحالية",
        noGame: "مفيش نقلات نحللها لسه. العب مباراة أو استورد ملف PGN الأول.",
        loading: "المحرك بيراجع النقلات واحدة واحدة...",
        progress: "موقف اتراجع",
        games: "مباريات اتراجعت",
        blunders: "نقلات كارثية",
        mistakes: "أخطاء",
        inaccuracies: "عدم دقة",
        report: "تقرير المباراة",
        best: "النقلة الأفضل",
        loss: "تراجع التقييم",
        good: "نقلة كويسة",
        inaccuracy: "عدم دقة",
        mistake: "خطأ",
        blunder: "غلطة كبيرة",
        noErrors: "ممتاز! التحليل المحدود ده ما رصدش أخطاء كبيرة في المباراة.",
        training: "واجبك التدريبي",
        trainingBody: "قبل كل نقلة، راجع بالترتيب: هل عندك كش؟ هل فيه قطعة ممكن تاخدها؟ وإيه التهديد اللي هيظهر بعد نقلتك؟ ارجع للمواقف اللي عليها علامة خطأ وحاول تلاقي النقلة الأفضل بنفسك.",
        privacy: "التحليل وسجل مراجعاتك بيتحفظوا على جهازك فقط. مفيش رفع للمباريات أو حسابات في النسخة الحالية.",
        note: "تصنيف الأخطاء تقديري حسب فرق تقييم Stockfish بزمن تحليل محدود، ومش تصنيف رسمي أو ضمان لدقة المحرك في كل موقف.",
        cancel: "إيقاف التحليل",
        retry: "إعادة التحليل",
        firstPart: "تم تحليل أول 100 نقلة فقط لتجنب تعليق المتصفح في المباريات الطويلة.",
        engineError: "محرك التحليل ما اشتغلش. حدّث الصفحة وجرب تاني.",
        practice: "اتدرّب على الموقف",
        puzzleTitle: "حلّ الموقف بنفسك",
        puzzleIntro: "العب النقلة الأقوى من الوضعية دي. المحرك اختارها بعد مراجعة المباراة.",
        puzzleHint: "اختار القطعة وبعدها المربع اللي عايز تتحرك له.",
        puzzleCorrect: "ممتاز! دي النقلة اللي اختارها المحرك. حاول تشرح لنفسك ليه هي أقوى.",
        puzzleTryAgain: "النقلة قانونية، بس مش هي اختيار المحرك الأفضل. جرّب تاني.",
        puzzleReset: "إعادة المحاولة",
        puzzleClose: "إغلاق التمرين",
        empty: "ابدأ بمباراة جديدة أو استورد PGN، وبعدها ارجع هنا لتحليلها.",
      }
    : {
        title: "Your personal coach",
        intro: "Review your game, understand where the evaluation slipped, and turn mistakes into practical lessons.",
        review: "Analyze current game",
        noGame: "There are no moves to analyze yet. Play a game or import a PGN first.",
        loading: "The engine is reviewing positions one by one...",
        progress: "positions reviewed",
        games: "games reviewed",
        blunders: "blunders",
        mistakes: "mistakes",
        inaccuracies: "inaccuracies",
        report: "Game report",
        best: "Best move",
        loss: "Evaluation drop",
        good: "Good move",
        inaccuracy: "Inaccuracy",
        mistake: "Mistake",
        blunder: "Blunder",
        noErrors: "Great! This limited review did not find major mistakes in the game.",
        training: "Your training focus",
        trainingBody: "Before each move, check for forcing moves in this order: checks, captures, and threats. Revisit the marked positions and try to find the stronger move yourself.",
        privacy: "Analysis and review history are stored on this device only. Games are not uploaded in this version.",
        note: "Move labels are estimates based on Stockfish evaluation changes with a limited analysis time; they are not an official rating or a guarantee of perfect engine accuracy.",
        cancel: "Stop analysis",
        retry: "Analyze again",
        firstPart: "Only the first 100 plies were analyzed to keep long games from blocking the browser.",
        engineError: "The analysis engine could not start. Refresh and try again.",
        practice: "Practice this position",
        puzzleTitle: "Solve the position yourself",
        puzzleIntro: "Find the strongest move in this position. The engine selected it during the game review.",
        puzzleHint: "Select a piece, then choose its destination square.",
        puzzleCorrect: "Excellent! That is the engine preferred move. Try to explain why it is stronger.",
        puzzleTryAgain: "That move is legal, but it is not the engine top choice. Try again.",
        puzzleReset: "Try again",
        puzzleClose: "Close exercise",
        empty: "Start a game or import a PGN, then return here to review it.",
      };

  const totals = savedReviews.reduce(
    (result, item) => ({
      games: result.games + 1,
      blunders: result.blunders + item.blunders,
      mistakes: result.mistakes + item.mistakes,
      inaccuracies: result.inaccuracies + item.inaccuracies,
    }),
    { games: 0, blunders: 0, mistakes: 0, inaccuracies: 0 },
  );

  function cancelAnalysis() {
    runId.current += 1;
    analyzerRef.current?.terminate();
    analyzerRef.current = null;
    setPhase("idle");
    setProgress({ done: 0, total: 0 });
  }

  async function startAnalysis() {
    const id = ++runId.current;
    let analyzer: StockfishAnalyzer | null = null;
    try {
      const source = new Chess();
      source.loadPgn(pgn.trim());
      const allMoves = source.history({ verbose: true });
      if (allMoves.length === 0) {
        setError(labels.noGame);
        setPhase("error");
        return;
      }

      const headers = source.header();
      const initialFen = headers.FEN || new Chess().fen();
      const replay = new Chess(initialFen);
      const gameMoves = allMoves.slice(0, 100);
      const fens = [replay.fen()];
      for (const move of gameMoves) {
        replay.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) });
        fens.push(replay.fen());
      }

      setError("");
      setTruncated(allMoves.length > gameMoves.length);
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
        const beforeForMover = before === null ? null : move.color === "w" ? before : -before;
        const afterForMover = after === null ? null : move.color === "w" ? after : -after;
        const lossCp = beforeForMover === null || afterForMover === null
          ? 0
          : Math.max(0, beforeForMover - afterForMover);
        const actual = move.from + move.to + (move.promotion || "");
        const best = evaluations[index].bestMove;
        return {
          ply: index + 1,
          moveNumber: Math.floor(index / 2) + 1,
          color: move.color,
          san: move.san,
          bestMove: best && best !== actual ? formatBestMove(best) : "—",
          lossCp,
          category: classify(lossCp),
          fen: fens[index],
          bestMoveUci: best,
        };
      });

      if (id !== runId.current) return;
      setMoves(reviewed);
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
          // The review remains available in memory when local storage is unavailable.
        }
        return next;
      });
    } catch {
      if (id === runId.current) {
        setError(labels.engineError);
        setPhase("error");
      }
    } finally {
      analyzer?.terminate();
      if (analyzerRef.current === analyzer) analyzerRef.current = null;
    }
  }

  const criticalMoves = moves
    .filter((move) => move.category !== "good")
    .sort((a, b) => b.lossCp - a.lossCp);
  const puzzleGame = trainingMove ? new Chess(trainingMove.fen) : null;
  const puzzleBoard = puzzleGame ? puzzleGame.board() : [];
  const puzzleTargets = puzzleGame && trainingSelection
    ? puzzleGame.moves({ square: trainingSelection, verbose: true }).map((move) => move.to)
    : [];

  function selectTrainingSquare(square: Square) {
    if (!trainingMove || !puzzleGame || trainingMessage === labels.puzzleCorrect) return;
    if (trainingSelection) {
      const candidates = puzzleGame.moves({ square: trainingSelection, verbose: true }).filter((move) => move.to === square);
      if (candidates.length > 0) {
        const expectedPromotion = trainingMove.bestMoveUci[4] || "";
        const chosen = candidates.find((move) => (move.promotion || "") === expectedPromotion);
        const attempted = chosen ? chosen.from + chosen.to + (chosen.promotion || "") : "";
        setTrainingMessage(attempted === trainingMove.bestMoveUci ? labels.puzzleCorrect : labels.puzzleTryAgain);
        setTrainingSelection(null);
        return;
      }
    }
    const piece = puzzleGame.get(square);
    setTrainingSelection(piece && piece.color === puzzleGame.turn() ? square : null);
  }

  function resetTraining() {
    setTrainingSelection(null);
    setTrainingMessage("");
  }

  return (
    <section className="content-page coach-page">
      <div className="content-heading">
        <span className="eyebrow"><span className="eyebrow-dot" /> NAQLA / COACH</span>
        <h1>{labels.title}</h1>
        <p>{labels.intro}</p>
      </div>

      <div className="coach-stats">
        <article className="coach-stat"><span>{labels.games}</span><strong>{totals.games}</strong></article>
        <article className="coach-stat"><span>{labels.blunders}</span><strong>{totals.blunders}</strong></article>
        <article className="coach-stat"><span>{labels.mistakes}</span><strong>{totals.mistakes}</strong></article>
        <article className="coach-stat"><span>{labels.inaccuracies}</span><strong>{totals.inaccuracies}</strong></article>
      </div>

      <div className="coach-review-panel">
        <div className="coach-review-copy">
          <span className="card-kicker">STOCKFISH / GAME REVIEW</span>
          <h2>{labels.report}</h2>
          <p>{pgn.trim() ? (ar ? "هنراجع النقلات باستخدام محرك Stockfish الموجود على جهازك." : "Positions are reviewed by the Stockfish engine running in your browser.") : labels.empty}</p>
        </div>
        {phase === "loading" ? (
          <button className="secondary-button" onClick={cancelAnalysis}>{labels.cancel}</button>
        ) : (
          <button className="primary-button" onClick={() => void startAnalysis()} disabled={!pgn.trim()}>
            {phase === "done" ? labels.retry : labels.review} <span>↗</span>
          </button>
        )}
        {phase === "loading" && (
          <div className="coach-progress" role="status" aria-live="polite">
            <div className="coach-progress-top"><span>{labels.loading}</span><strong>{progress.done}/{progress.total}</strong></div>
            <progress max={Math.max(progress.total, 1)} value={progress.done} />
            <small>{progress.done} {labels.progress}</small>
          </div>
        )}
        {phase === "error" && <p className="coach-error" role="alert">{error}</p>}
        {phase === "done" && truncated && <p className="coach-note">{labels.firstPart}</p>}
        {phase === "done" && <p className="coach-note">{labels.note}</p>}
      </div>

      {phase === "done" && (
        <>
          <div className="coach-results-heading"><div><span className="card-kicker">LEARN FROM EVERY MOVE</span><h2>{labels.report}</h2></div><span className="move-count">{moves.length}</span></div>
          {criticalMoves.length === 0 ? (
            <div className="coach-empty"><strong>✦</strong><p>{labels.noErrors}</p></div>
          ) : (
            <div className="coach-mistake-list">
              {criticalMoves.map((move) => (
                <article className="coach-mistake" data-category={move.category} key={move.ply}>
                  <div className="coach-mistake-main">
                    <span className="coach-move-number">{move.moveNumber}{move.color === "w" ? "." : "..."}</span>
                    <strong className="coach-san">{move.san}</strong>
                    <span className="coach-classification">{labels[move.category]}</span>
                    <span className="coach-loss">−{(move.lossCp / 100).toFixed(1)}</span>
                  </div>
                  <div className="coach-mistake-detail">
                    <span>{labels.loss}: {(move.lossCp / 100).toFixed(2)} {ar ? "بيدق" : "pawns"}</span>
                    {move.bestMove !== "—" && <strong>{labels.best}: {move.bestMove}</strong>}
                  </div>
                  {move.bestMoveUci && move.bestMove !== "—" && (
                    <button className="secondary-button coach-practice-button" onClick={() => { setTrainingMove(move); resetTraining(); }}>
                      ♞ {labels.practice}
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
          {trainingMove && puzzleGame && (
            <section className="coach-puzzle-panel">
              <div className="coach-puzzle-heading">
                <div><span className="card-kicker">MISTAKE REPLAY / PRACTICE</span><h2>{labels.puzzleTitle}</h2><p>{labels.puzzleIntro} · {trainingMove.moveNumber}{trainingMove.color === "w" ? "." : "..."} {trainingMove.san}</p></div>
                <button className="text-button" onClick={() => { setTrainingMove(null); resetTraining(); }}>{labels.puzzleClose}</button>
              </div>
              <div className="coach-puzzle-board" role="group" aria-label={labels.puzzleTitle}>
                {puzzleBoard.map((row, rowIndex) => row.map((piece, fileIndex) => {
                  const square = (BOARD_FILES[fileIndex] + (8 - rowIndex)) as Square;
                  const light = (rowIndex + fileIndex) % 2 === 0;
                  const selected = trainingSelection === square;
                  const target = puzzleTargets.includes(square);
                  return (
                    <button key={square} className={"coach-square " + (light ? "coach-square-light" : "coach-square-dark") + (selected ? " coach-square-selected" : "") + (target ? " coach-square-target" : "")} onClick={() => selectTrainingSquare(square)} aria-label={square}>
                      {piece && <span className={"coach-puzzle-piece " + (piece.color === "w" ? "coach-puzzle-white" : "coach-puzzle-black")}>{PIECE_SYMBOLS[piece.color + piece.type]}</span>}
                      {target && <span className={piece ? "coach-puzzle-ring" : "coach-puzzle-dot"} />}
                    </button>
                  );
                }))}
              </div>
              <div className={"coach-puzzle-message " + (trainingMessage === labels.puzzleCorrect ? "coach-puzzle-success" : "")} role="status">{trainingMessage || labels.puzzleHint}</div>
              <button className="secondary-button" onClick={resetTraining}>{labels.puzzleReset}</button>
            </section>
          )}
          <div className="coach-training">
            <span className="coach-training-icon">♞</span>
            <div><strong>{labels.training}</strong><p>{labels.trainingBody}</p></div>
          </div>
        </>
      )}

      <div className="privacy-note coach-privacy"><span>⌑</span><div><strong>{ar ? "خصوصيتك محفوظة" : "Your games stay private"}</strong><p>{labels.privacy}</p></div></div>
    </section>
  );
}
