import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { readBoardStyle, readPieceSet, writeBoardStyle, writePieceSet, type BoardStyle, type PieceSet } from "./prefs.ts";
import { loadBoardPreferences, saveBoardPreferences } from "./supabase.ts";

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

  // Signed in, the account wins: the choice follows the person to another device.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const saved = await loadBoardPreferences();
      if (cancelled || !saved) return;
      setPieceSetState(saved.pieceSet);
      setBoardStyleState(saved.boardStyle);
      writePieceSet(saved.pieceSet);
      writeBoardStyle(saved.boardStyle);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.pieceSet = pieceSet;
  }, [pieceSet]);

  useEffect(() => {
    document.documentElement.dataset.board = boardStyle;
  }, [boardStyle]);

  const value = useMemo<BoardStyleValue>(() => ({
    pieceSet,
    boardStyle,
    // Read the pair back from storage so two quick changes cannot save each other's old value.
    setPieceSet: (next) => {
      setPieceSetState(next);
      writePieceSet(next);
      void saveBoardPreferences({ pieceSet: readPieceSet(), boardStyle: readBoardStyle() });
    },
    setBoardStyle: (next) => {
      setBoardStyleState(next);
      writeBoardStyle(next);
      void saveBoardPreferences({ pieceSet: readPieceSet(), boardStyle: readBoardStyle() });
    },
  }), [pieceSet, boardStyle]);

  return <BoardStyleContext.Provider value={value}>{children}</BoardStyleContext.Provider>;
}

export function useBoardStyle(): BoardStyleValue {
  const value = useContext(BoardStyleContext);
  if (!value) throw new Error("useBoardStyle must be used inside BoardStyleProvider");
  return value;
}
