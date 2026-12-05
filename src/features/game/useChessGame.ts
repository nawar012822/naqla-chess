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
import { useI18n } from "../../i18n/index.tsx";

export type GameMode = "local" | "computer";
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
  const [gameMode, setGameMode] = useState<GameMode>("local");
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
  const toastTimer = useRef<number | null>(null);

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
    engineRef.current?.terminate();
  }, []);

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
      game.move({
        from: best.slice(0, 2) as Square,
        to: best.slice(2, 4) as Square,
        ...(best[4] ? { promotion: best[4] as PromotionChoice } : {}),
      });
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
      game.move({ from, to, ...(choice ? { promotion: choice } : {}) });
      setSelected(null);
      setPromotion(null);
      refresh();
      if (gameMode === "computer" && game.turn() === engineColor && !game.isGameOver()) void requestComputerMove();
    } catch {
      setSelected(null);
    }
  }

  function chooseSquare(square: Square) {
    if (ended || promotion || engineThinking || (gameMode === "computer" && game.turn() !== playerColor)) return;
    const piece = game.get(square) as PieceView;
    if (selected) {
      const candidates = game.moves({ square: selected, verbose: true }).filter((move) => move.to === square);
      if (candidates.length) {
        if (candidates.some((move) => move.promotion)) setPromotion({ from: selected, to: square });
        else makeMove(selected, square);
        return;
      }
    }
    setSelected(piece && piece.color === game.turn() ? square : null);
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
      setClock(handOver(freshClock(timeControl, Date.now()), candidate.turn(), Date.now()));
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
    const contents = game.pgn({ maxWidth: 80, newline: "\n" });
    if (!contents.trim()) {
      showToast(t("play.noPgn"));
      return;
    }
    const blob = new Blob([contents], { type: "application/x-chess-pgn;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "naqla-game.pgn";
    anchor.click();
    URL.revokeObjectURL(url);
    showToast(t("play.exportReady"));
  }

  async function copyPgn() {
    try {
      await navigator.clipboard.writeText(game.pgn({ maxWidth: 80, newline: "\n" }));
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
    pgnText: game.pgn({ maxWidth: 80, newline: "\n" }),
    board,
    history,
    lastMove,
    legalTargets,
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
