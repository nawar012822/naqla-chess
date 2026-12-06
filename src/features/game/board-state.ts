import { Chess } from "chess.js";
import { otherSide } from "./side.ts";

/**
 * What the board is telling the person looking at it (spec 5.4/5.5).
 *
 * A player who cannot tell whose turn it is, or whether the game is over, cannot play: the owner
 * reported exactly that on the offline board. The board therefore always shows one of these states
 * in words, and this module decides which one, so the wording is testable without a browser.
 */

export type Side = "w" | "b";
export type GameMode = "local" | "computer";

/** The label and reason keys this module can return, so the page can pass them to t() unchecked. */
export type BoardLabelKey =
  | "play.stateYourTurn"
  | "play.stateOpponentTurn"
  | "play.computerThinking"
  | "play.checkYours"
  | "play.checkOn"
  | "play.turnTemplate"
  | "play.youWon"
  | "play.youLost"
  | "play.draw"
  | "play.whiteWins"
  | "play.blackWins";

export type BoardReasonKey =
  | "play.byTime"
  | "play.checkmate"
  | "play.byStalemate"
  | "play.byInsufficient"
  | "play.byRepetition"
  | "play.byFifty"
  | "play.draw"
  | "play.gameOver";

export type BoardPhase = "yourTurn" | "opponentTurn" | "thinking" | "check" | "finished" | "turn";

export type BoardStateView = {
  /** Exactly one of the states the player must be able to tell apart at a glance. */
  phase: BoardPhase;
  /** "active" while play continues, "check" when a king is attacked, "ended" when it is over. */
  tone: "active" | "check" | "ended";
  sideToMove: Side;
  /** The side whose king is in check, or null. */
  checkedSide: Side | null;
  /** The i18n key of the line that says what is happening now. */
  labelKey: BoardLabelKey;
  /** When the label takes a {side}, the side whose name fills it. */
  labelSide?: Side;
  /** Finished only: the winner, or null for a draw. */
  winner: Side | null;
  draw: boolean;
  /** Finished only: win/loss from the person's side in a game against the computer. */
  outcome: "win" | "loss" | "draw" | null;
  /** Finished only: the result in words ("You won", "Black wins", "Draw"). */
  resultKey: BoardLabelKey | null;
  /** Finished only: why the game ended. */
  reasonKey: BoardReasonKey | null;
};

export type EndReason = { reasonKey: BoardReasonKey; winner: Side | null; draw: boolean };

/** Why a game is over. The flag is checked first, the way the clock decides it. */
export function endReason(game: Chess, flagged: Side | null): EndReason {
  if (flagged) return { reasonKey: "play.byTime", winner: otherSide(flagged), draw: false };
  if (game.isCheckmate()) return { reasonKey: "play.checkmate", winner: otherSide(game.turn() as Side), draw: false };
  if (game.isStalemate()) return { reasonKey: "play.byStalemate", winner: null, draw: true };
  if (game.isInsufficientMaterial()) return { reasonKey: "play.byInsufficient", winner: null, draw: true };
  if (game.isThreefoldRepetition()) return { reasonKey: "play.byRepetition", winner: null, draw: true };
  if (game.isDrawByFiftyMoves()) return { reasonKey: "play.byFifty", winner: null, draw: true };
  if (game.isDraw()) return { reasonKey: "play.draw", winner: null, draw: true };
  return { reasonKey: "play.gameOver", winner: null, draw: false };
}

/** The PGN result tag for a finished position. */
export function pgnResultOf(state: BoardStateView): "1-0" | "0-1" | "1/2-1/2" | "*" {
  if (state.draw) return "1/2-1/2";
  if (state.winner === "w") return "1-0";
  if (state.winner === "b") return "0-1";
  return "*";
}

/**
 * The state of a live game. The game object is passed rather than its FEN because threefold repetition
 * lives in its move history, and a FEN round trip would lose it: a repeated position would read as a
 * game still in progress.
 */
export function boardStateView(input: {
  game: Chess;
  mode: GameMode;
  playerColor: Side;
  engineThinking: boolean;
  flagged: Side | null;
}): BoardStateView {
  const game = input.game;
  const turn = game.turn() as Side;
  const ended = Boolean(input.flagged) || game.isGameOver();
  const checkedSide = game.isCheck() ? turn : null;

  if (ended) {
    const end = endReason(game, input.flagged);
    // Against the computer the words are about the person; between two people they name the side.
    const resultKey = end.draw
      ? "play.draw"
      : input.mode === "computer"
        ? end.winner === input.playerColor ? "play.youWon" : "play.youLost"
        : end.winner === "w" ? "play.whiteWins" : "play.blackWins";
    const outcome: BoardStateView["outcome"] = end.draw
      ? "draw"
      : input.mode === "computer"
        ? end.winner === input.playerColor ? "win" : "loss"
        : null;
    return {
      phase: "finished",
      tone: "ended",
      sideToMove: turn,
      checkedSide,
      labelKey: resultKey,
      winner: end.winner,
      draw: end.draw,
      outcome,
      resultKey,
      reasonKey: end.reasonKey,
    };
  }

  // Check is its own state: the words name the attacked king, so a refused move has a stated reason.
  if (checkedSide) {
    const labelKey = input.mode === "computer" && checkedSide === input.playerColor ? "play.checkYours" : "play.checkOn";
    return {
      phase: "check",
      tone: "check",
      sideToMove: turn,
      checkedSide,
      labelKey,
      labelSide: checkedSide,
      winner: null,
      draw: false,
      outcome: null,
      resultKey: null,
      reasonKey: null,
    };
  }

  if (input.mode === "computer") {
    if (turn === input.playerColor) {
      return {
        phase: "yourTurn",
        tone: "active",
        sideToMove: turn,
        checkedSide: null,
        labelKey: "play.stateYourTurn",
        winner: null,
        draw: false,
        outcome: null,
        resultKey: null,
        reasonKey: null,
      };
    }
    return {
      phase: input.engineThinking ? "thinking" : "opponentTurn",
      tone: "active",
      sideToMove: turn,
      checkedSide: null,
      labelKey: input.engineThinking ? "play.computerThinking" : "play.stateOpponentTurn",
      winner: null,
      draw: false,
      outcome: null,
      resultKey: null,
      reasonKey: null,
    };
  }

  // Two people at one board: name the side to move, never the colour of a highlight.
  return {
    phase: "turn",
    tone: "active",
    sideToMove: turn,
    checkedSide: null,
    labelKey: "play.turnTemplate",
    labelSide: turn,
    winner: null,
    draw: false,
    outcome: null,
    resultKey: null,
    reasonKey: null,
  };
}
