import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { readBoardStyle, readPieceSet, writeBoardStyle, writePieceSet, type BoardStyle, type PieceSet } from "./prefs.ts";

type BoardStyleValue = {
  pieceSet: PieceSet;
  boardStyle: BoardStyle;
  setPieceSet: (next: PieceSet) => void;
  setBoardStyle: (next: BoardStyle) => void;
};

const BoardStyleContext = createContext<BoardStyleValue | null>(null);

/**
 * How the board is drawn: which piece set and whether it is the flat 2D board or the shaded 3D one.
 * The choice is kept on this device; it is not part of the account yet.
 */
export function BoardStyleProvider({ children }: { children: ReactNode }) {
  const [pieceSet, setPieceSetState] = useState<PieceSet>(readPieceSet);
  const [boardStyle, setBoardStyleState] = useState<BoardStyle>(readBoardStyle);

  useEffect(() => {
    document.documentElement.dataset.pieceSet = pieceSet;
  }, [pieceSet]);

  useEffect(() => {
    document.documentElement.dataset.board = boardStyle;
  }, [boardStyle]);

  const value = useMemo<BoardStyleValue>(() => ({
    pieceSet,
    boardStyle,
    setPieceSet: (next) => {
      setPieceSetState(next);
      writePieceSet(next);
    },
    setBoardStyle: (next) => {
      setBoardStyleState(next);
      writeBoardStyle(next);
    },
  }), [pieceSet, boardStyle]);

  return <BoardStyleContext.Provider value={value}>{children}</BoardStyleContext.Provider>;
}

export function useBoardStyle(): BoardStyleValue {
  const value = useContext(BoardStyleContext);
  if (!value) throw new Error("useBoardStyle must be used inside BoardStyleProvider");
  return value;
}
