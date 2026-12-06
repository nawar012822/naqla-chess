import { useEffect, useMemo, useRef, useState } from "react";
import { Chess, type Square } from "chess.js";
import { StockfishClient } from "../../lib/StockfishClient.ts";
import { readPlayClock, readPlayColor, writePlayClock, writePlayColor } from "../../lib/prefs.ts";
import {
  afterMove,
  findTimeControl,
  flaggedSide,
  freshClock,
  handOver,
  remainingFor,
  type ClockState,
} from "./clock.ts";
import { otherSide, resolveSide, type ColorChoice, type Side } from "./side.ts";
import { checkedKingSquare } from "./check.ts";
import { playSound, soundForMove } from "../../lib/sound.ts";
import { boardStateView, pgnResultOf } from "./board-state.ts";
import { clearPendingOfflineGame, offlineExternalId, offlineFileName, offlineGameForSave, offlinePgnOf, readPendingOfflineGame, stashPendingOfflineGame } from "./offline-save.ts";
import { useAuth } from "../auth/useAuth.ts";
import { isConfigured, saveOfflineGame } from "../../lib/supabase.ts";
import { useI18n } from "../../i18n/index.tsx";

export type GameMode = "local" | "computer";
/** Where the finished game's review row stands: saved, saving, signed out, or failed. */
export type ReviewSave = { status: "idle" | "saving" | "saved" | "failed" | "signedOut"; gameId: string | null };
export type PromotionChoice = "q" | "r" | "b" | "n";
type PieceView = { type: string; color: "w" | "b" } | null;

const SKILL_PRESETS = { easy: 2, medium: 8, hard: 14 } as const;
export type SkillPreset = keyof typeof SKILL_PRESETS;

function moveTimeFor(skill: number): number {
  if (skill <= 3) return 450;
  if (skill <= 9) return 800;
  return 1200;
}

export function useChessGame() {
  const { t } = useI18n();
  const gameRef = useRef(new Chess());
  const engineRef = useRef<StockfishClient | null>(null);
  const gameSessionRef = useRef(0);
  const [revision, setRevision] = useState(0);
  // A visitor lands on a game that is ready to play: against the computer, White, 10+0.
  const [gameMode, setGameMode] = useState<GameMode>("computer");
  const [skillLevel, setSkillLevel] = useState<number>(SKILL_PRESETS.medium);
  const [engineThinking, setEngineThinking] = useState(false);
  const [engineError, setEngineError] = useState("");
  const [selected, setSelected] = useState<Square | null>(null);
  const [promotion, setPromotion] = useState<{ from: Square; to: Square } | null>(null);
  // A stored black side opens on black's view; a random choice is resolved when the game starts.
  const [flipped, setFlipped] = useState(() => readPlayColor() === "b");
  const [colorChoice, setColorChoiceState] = useState<ColorChoice>(() => readPlayColor());
  /** The side the human actually has this game: a random choice is resolved when the game starts. */
  const [playerColor, setPlayerColor] = useState<Side>(() => {
    const stored = readPlayColor();
    return stored === "b" ? "b" : "w";
  });
  const [timeControlId, setTimeControlId] = useState<string>(() => readPlayClock());
  const timeControl = findTimeControl(timeControlId);
  const [clock, setClock] = useState<ClockState>(() => freshClock(findTimeControl(readPlayClock()), Date.now()));
  const [clockNow, setClockNow] = useState(() => Date.now());
  const [flagged, setFlagged] = useState<Side | null>(null);
  const prevTurnRef = useRef<Side>("w");
  const skipChargeRef = useRef(false);
  const [pgnInput, setPgnInput] = useState("");
  const [pgnMessage, setPgnMessage] = useState("");
  const [toast, setToast] = useState("");
  /** One line under the board when a tap cannot do anything, and the square that was tapped. */
  const [tapHint, setTapHint] = useState("");
  const [flashSquare, setFlashSquare] = useState<Square | null>(null);
  const tapTimer = useRef<number | null>(null);
  const toastTimer = useRef<number | null>(null);
  const auth = useAuth();
  /** Saving a finished offline game for review: the review link needs the row id. */
  const [reviewSave, setReviewSave] = useState<ReviewSave>({ status: "idle", gameId: null });
  const savedForSessionRef = useRef<number | null>(null);
  const lastRecordRef = useRef<ReturnType<typeof offlineGameForSave> | null>(null);
  const flushedPendingRef = useRef(false);

  const game = gameRef.current;
  const board = useMemo(() => game.board() as PieceView[][], [game, game.fen()]);
  const history = useMemo(() => game.history({ verbose: true }), [game, game.fen()]);
  const legalTargets = useMemo(
    () => (selected ? game.moves({ square: selected, verbose: true }).map((move) => move.to) : []),
    [game, selected, game.fen()],
  );
  const lastMove = history.length ? history[history.length - 1] : null;
  const ended = game.isGameOver() || flagged !== null;
  const engineColor = otherSide(playerColor);
  const fen = game.fen();
  // Spec 5.4/5.5: the checked king is marked on the board, so a refused move has a visible reason.
  const checkSquare = checkedKingSquare(fen);
  // Whose turn it is, whether a king is attacked and how the game ended, all in one decided state.
  const boardState = useMemo(
    () => boardStateView({ game, mode: gameMode, playerColor, engineThinking, flagged }),
    [fen, game, gameMode, playerColor, engineThinking, flagged],
  );

  // The clock reads the same game state the board does: every position change hands it over.
  useEffect(() => {
    const turn = game.turn();
    if (prevTurnRef.current === turn) return;
    const moved = prevTurnRef.current;
    prevTurnRef.current = turn;
    const at = Date.now();
    if (skipChargeRef.current) {
      skipChargeRef.current = false;
      setClock((current) => handOver(current, turn, at));
      return;
    }
    setClock((current) => afterMove(current, moved, at, timeControl.incrementMs));
  }, [fen, game, timeControl.incrementMs]);

  // A fallen flag ends an offline game as a loss for the side that ran out. Offline play is not rated.
  useEffect(() => {
    if (ended) return;
    const id = window.setInterval(() => {
      const at = Date.now();
      setClockNow(at);
      const loser = flaggedSide(clock, at);
      if (!loser) return;
      setFlagged(loser);
      setClock((current) => ({ ...current, [loser]: 0, running: null, startedAt: null }));
    }, 200);
    return () => window.clearInterval(id);
  }, [ended, clock]);

  const refresh = () => setRevision((value) => value + 1);

  const showToast = (message: string) => {
    setToast(message);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 2600);
  };

  useEffect(() => () => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    if (tapTimer.current !== null) window.clearTimeout(tapTimer.current);
    engineRef.current?.terminate();
  }, []);

  /** A refused tap must say why: a beginner taps a black piece on White's move and the board looks dead. */
  function showTap(square: Square, message: string) {
    setTapHint(message);
    setFlashSquare(square);
    if (tapTimer.current !== null) window.clearTimeout(tapTimer.current);
    tapTimer.current = window.setTimeout(() => {
      setTapHint("");
      setFlashSquare(null);
    }, 2400);
  }

  // The names a saved or exported game carries: against the computer the person is "You", the engine is Stockfish.
  const whiteName = gameMode === "computer" ? (playerColor === "w" ? t("play.you") : "Stockfish") : t("play.white");
  const blackName = gameMode === "computer" ? (playerColor === "b" ? t("play.you") : "Stockfish") : t("play.black");

  /** The PGN the export card shows, copies and downloads: real headers, and nothing before a first move. */
  const pgnText = useMemo(() => {
    if (history.length === 0) return "";
    try {
      return offlinePgnOf({
        mode: gameMode,
        moves: history.map((move) => move.san),
        result: pgnResultOf(boardState),
        whiteName,
        blackName,
        timeControlLabel: `${timeControl.initialMs / 60000}+${timeControl.incrementMs / 1000}`,
        timeClass: timeControl.id.split("-")[0],
        playedAt: new Date().toISOString(),
      });
    } catch {
      return "";
    }
  }, [history, boardState, whiteName, blackName, gameMode, timeControl]);

  /**
   * A finished offline game is saved the way an online game is: a public.games row the review page can
   * open. Signed out, the row waits in session storage, so the promise on the board ("sign in to save
   * this game for review") is kept rather than printed.
   */
  useEffect(() => {
    if (!ended) return;
    if (auth.status === "loading") return;
    const session = gameSessionRef.current;
    if (savedForSessionRef.current === session) return;
    const moves = game.history();
    if (moves.length === 0) return;
    let record: ReturnType<typeof offlineGameForSave>;
    try {
      record = offlineGameForSave({
        mode: gameMode,
        moves,
        result: pgnResultOf(boardState),
        whiteName,
        blackName,
        timeControlLabel: `${timeControl.initialMs / 60000}+${timeControl.incrementMs / 1000}`,
        timeClass: timeControl.id.split("-")[0],
        playedAt: new Date().toISOString(),
        externalId: offlineExternalId(),
      });
    } catch {
      // A move list chess.js cannot replay is a bug, not a reason to break the finished board.
      savedForSessionRef.current = session;
      setReviewSave({ status: "failed", gameId: null });
      return;
    }
    lastRecordRef.current = record;
    savedForSessionRef.current = session;
    if (auth.status !== "signedIn" || !isConfigured()) {
      stashPendingOfflineGame(record);
      setReviewSave({ status: "signedOut", gameId: null });
      return;
    }
    setReviewSave({ status: "saving", gameId: null });
    void saveOfflineGame(record)
      .then((gameId) => setReviewSave({ status: "saved", gameId }))
      .catch(() => setReviewSave({ status: "failed", gameId: null }));
  }, [ended, revision, auth.status, whiteName, blackName, gameMode, boardState, timeControl]);

  // Coming back signed in saves the game that was played before signing in.
  useEffect(() => {
    if (auth.status !== "signedIn" || !isConfigured() || flushedPendingRef.current) return;
    const pending = readPendingOfflineGame();
    if (!pending) return;
    flushedPendingRef.current = true;
    clearPendingOfflineGame();
    setReviewSave({ status: "saving", gameId: null });
    void saveOfflineGame(pending)
      .then((gameId) => setReviewSave({ status: "saved", gameId }))
      .catch(() => setReviewSave({ status: "failed", gameId: null }));
  }, [auth.status]);

  function retryReviewSave() {
    const record = lastRecordRef.current;
    if (!record) return;
    if (auth.status !== "signedIn") {
      stashPendingOfflineGame(record);
      setReviewSave({ status: "signedOut", gameId: null });
      return;
    }
    setReviewSave({ status: "saving", gameId: null });
    void saveOfflineGame(record)
      .then((gameId) => setReviewSave({ status: "saved", gameId }))
      .catch(() => setReviewSave({ status: "failed", gameId: null }));
  }

  const status = useMemo(() => {
    if (flagged) return t("play.clockTimeout", { side: flagged === "w" ? t("play.black") : t("play.white") });
    if (engineThinking) return t("play.computerThinking");
    if (game.isCheckmate()) {
      return game.turn() === "w"
        ? `${t("play.blackWins")} · ${t("play.checkmate")}`
        : `${t("play.whiteWins")} · ${t("play.checkmate")}`;
    }
    if (game.isDraw()) return t("play.draw");
    const side = game.turn() === "w" ? t("play.white") : t("play.black");
    const turn = t("play.turnTemplate", { side });
    return game.isCheck() ? `${t("play.check")} ${turn}` : turn;
  }, [game, engineThinking, t, revision, flagged]);

  async function requestComputerMove(mode: GameMode = gameMode, engineSide: Side = engineColor) {
    if (mode !== "computer" || game.isGameOver() || game.turn() !== engineSide || engineThinking) return;
    const session = gameSessionRef.current;
    const position = game.fen();
    setEngineThinking(true);
    setEngineError("");
    refresh();
    try {
      if (!engineRef.current) engineRef.current = new StockfishClient();
      const best = await engineRef.current.bestMove(position, skillLevel, moveTimeFor(skillLevel));
      if (session !== gameSessionRef.current || game.fen() !== position) return;
      if (!best) throw new Error("Stockfish returned no legal move.");
      const played = game.move({
        from: best.slice(0, 2) as Square,
        to: best.slice(2, 4) as Square,
        ...(best[4] ? { promotion: best[4] as PromotionChoice } : {}),
      });
      playSound(soundForMove({ captured: Boolean(played.captured), check: game.isCheck(), over: game.isGameOver() }));
    } catch {
      if (session === gameSessionRef.current) setEngineError(t("play.engineError"));
    } finally {
      if (session === gameSessionRef.current) {
        setEngineThinking(false);
        refresh();
      }
    }
  }

  function resetClock(control = timeControl) {
    setFlagged(null);
    setClock(freshClock(control, Date.now()));
    setClockNow(Date.now());
    prevTurnRef.current = "w";
  }

  /** Start a game on the chosen side: orientation, first move and the engine all follow it. */
  function beginGame(mode: GameMode) {
    const side = resolveSide(colorChoice);
    setPlayerColor(side);
    setFlipped(side === "b");
    if (mode === "computer" && side === "b") void requestComputerMove("computer", otherSide(side));
    return side;
  }

  function startMode(mode: GameMode) {
    gameSessionRef.current += 1;
    engineRef.current?.stop();
    game.reset();
    setGameMode(mode);
    resetClock();
    beginGame(mode);
    setEngineThinking(false);
    setEngineError("");
    setSelected(null);
    setPromotion(null);
    refresh();
  }

  function resetGame() {
    gameSessionRef.current += 1;
    engineRef.current?.stop();
    game.reset();
    resetClock();
    beginGame(gameMode);
    setSelected(null);
    setPromotion(null);
    setEngineThinking(false);
    setEngineError("");
    refresh();
  }

  function undoMove() {
    // A finished offline game (checkmate, draw or a fallen flag) is not undoable: start a new game.
    if (engineThinking || ended) return;
    const count = gameMode === "computer" && game.turn() === playerColor && game.history().length >= 2 ? 2 : 1;
    let changed = false;
    for (let index = 0; index < count; index += 1) changed = Boolean(game.undo()) || changed;
    if (changed) {
      skipChargeRef.current = true;
      gameSessionRef.current += 1;
      setSelected(null);
      setPromotion(null);
      setEngineError("");
      refresh();
    }
  }

  function makeMove(from: Square, to: Square, choice?: PromotionChoice) {
    try {
      if (ended || (gameMode === "computer" && game.turn() !== playerColor)) return;
      const played = game.move({ from, to, ...(choice ? { promotion: choice } : {}) });
      playSound(soundForMove({ captured: Boolean(played.captured), check: game.isCheck(), over: game.isGameOver() }));
      setSelected(null);
      setPromotion(null);
      refresh();
      if (gameMode === "computer" && game.turn() === engineColor && !game.isGameOver()) void requestComputerMove();
    } catch {
      setSelected(null);
    }
  }

  function chooseSquare(square: Square) {
    const turn = game.turn() as Side;
    const turnWords = t("play.turnTemplate", { side: turn === "w" ? t("play.white") : t("play.black") });
    const piece = game.get(square) as PieceView;

    if (ended) {
      showTap(square, t("play.boardLocked"));
      return;
    }
    if (promotion) return;
    // Against the computer the engine's turn is not the person's: say so instead of ignoring the tap.
    if (gameMode === "computer" && turn !== playerColor) {
      showTap(square, engineThinking ? t("play.computerThinking") : turnWords);
      return;
    }
    if (engineThinking) {
      showTap(square, t("play.computerThinking"));
      return;
    }

    if (selected) {
      const candidates = game.moves({ square: selected, verbose: true }).filter((move) => move.to === square);
      if (candidates.length) {
        if (candidates.some((move) => move.promotion)) setPromotion({ from: selected, to: square });
        else makeMove(selected, square);
        return;
      }
      // Tapping one of your own pieces moves the selection; anything else is refused out loud.
      if (piece && piece.color === turn) {
        setSelected(square);
        return;
      }
      showTap(square, piece ? turnWords : t("play.cannotReach"));
      return;
    }

    if (!piece) {
      showTap(square, t("play.selectFirst"));
      return;
    }
    if (piece.color !== turn) {
      showTap(square, turnWords);
      return;
    }
    setSelected(square);
  }

  function choosePromotion(choice: PromotionChoice) {
    if (!promotion) return;
    makeMove(promotion.from, promotion.to, choice);
  }

  function loadPgnText(text: string) {
    try {
      const candidate = new Chess();
      candidate.loadPgn(text.trim());
      gameSessionRef.current += 1;
      engineRef.current?.stop();
      gameRef.current = candidate;
      setGameMode("local");
      setFlagged(null);
      // A loaded game is a position to look at, not a running game: the clock waits for a move.
      setClock(freshClock(timeControl));
      prevTurnRef.current = candidate.turn();
      setEngineThinking(false);
      setSelected(null);
      setPromotion(null);
      setPgnMessage(t("play.importSuccess"));
      refresh();
      return true;
    } catch {
      setPgnMessage(t("play.importError"));
      return false;
    }
  }

  function loadPgn() {
    return loadPgnText(pgnInput);
  }

  function downloadPgn() {
    const contents = pgnText;
    if (!contents.trim()) {
      showToast(t("play.noPgn"));
      return;
    }
    const blob = new Blob([contents], { type: "application/x-chess-pgn;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    // In the document: a detached anchor drops the download name and the browser saves "download".
    anchor.download = offlineFileName({ playedAt: new Date().toISOString(), whiteName, blackName });
    anchor.style.display = "none";
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    showToast(t("play.exportReady"));
  }

  async function copyPgn() {
    try {
      await navigator.clipboard.writeText(pgnText);
      showToast(t("play.copied"));
    } catch {
      showToast(t("play.clipboardBlocked"));
    }
  }

  function setColorChoice(choice: ColorChoice) {
    setColorChoiceState(choice);
    writePlayColor(choice);
    gameSessionRef.current += 1;
    engineRef.current?.stop();
    game.reset();
    setSelected(null);
    setPromotion(null);
    setEngineThinking(false);
    setEngineError("");
    const side = resolveSide(choice);
    setPlayerColor(side);
    setFlipped(side === "b");
    resetClock();
    refresh();
    if (gameMode === "computer" && side === "b") void requestComputerMove("computer", otherSide(side));
  }

  function setTimeControl(id: string) {
    const control = findTimeControl(id);
    setTimeControlId(control.id);
    writePlayClock(control.id);
    gameSessionRef.current += 1;
    engineRef.current?.stop();
    game.reset();
    setSelected(null);
    setPromotion(null);
    setEngineThinking(false);
    setEngineError("");
    resetClock(control);
    const side = resolveSide(colorChoice);
    setPlayerColor(side);
    setFlipped(side === "b");
    refresh();
    if (gameMode === "computer" && side === "b") void requestComputerMove("computer", otherSide(side));
  }

  return {
    game,
    pgnText,
    board,
    history,
    lastMove,
    legalTargets,
    checkSquare,
    tapHint,
    flashSquare,
    boardState,
    reviewSave,
    retryReviewSave,
    selected,
    status,
    ended,
    gameMode,
    skillLevel,
    setSkillLevel,
    engineThinking,
    engineError,
    promotion,
    flipped,
    setFlipped,
    playerColor,
    colorChoice,
    setColorChoice,
    timeControl,
    timeControlId,
    setTimeControl,
    clockRemaining: (side: Side) => remainingFor(clock, side, clockNow),
    clockRunning: clock.running,
    flagged,
    pgnInput,
    setPgnInput,
    pgnMessage,
    setPgnMessage,
    toast,
    startMode,
    resetGame,
    undoMove,
    chooseSquare,
    choosePromotion,
    cancelPromotion: () => setPromotion(null),
    loadPgn,
    loadPgnText,
    downloadPgn,
    copyPgn,
  };
}

export type ChessGame = ReturnType<typeof useChessGame>;
export { SKILL_PRESETS };
