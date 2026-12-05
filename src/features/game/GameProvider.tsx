import { createContext, useContext, type ReactNode } from "react";
import { useChessGame, type ChessGame } from "./useChessGame.ts";

const GameContext = createContext<ChessGame | null>(null);

/** One game lives above the routes so the board, the coach and the PGN panel always see the same game. */
export function GameProvider({ children }: { children: ReactNode }) {
  const game = useChessGame();
  return <GameContext.Provider value={game}>{children}</GameContext.Provider>;
}

export function useGame(): ChessGame {
  const value = useContext(GameContext);
  if (!value) throw new Error("useGame must be used inside GameProvider");
  return value;
}
