import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { readBoardStyle, readBoardTheme, readPieceSet, writeBoardStyle, writeBoardTheme, writePieceSet, type BoardStyle, type PieceSet } from "./prefs.ts";
import type { BoardThemeId } from "./boardThemes.ts";
import { loadBoardPreferences, saveBoardPreferences } from "./supabase.ts";

type BoardStyleValue = {
  pieceSet: PieceSet;
  boardStyle: BoardStyle;
  boardTheme: BoardThemeId;
  setPieceSet: (next: PieceSet) => void;
  setBoardStyle: (next: BoardStyle) => void;
  setBoardTheme: (next: BoardThemeId) => void;
};

const BoardStyleContext = createContext<BoardStyleValue | null>(null);

/**
 * How the board is drawn: which piece set and whether it is the flat 2D board or the shaded 3D one.
 * The choice is kept on this device; it is not part of the account yet.
 */
export function BoardStyleProvider({ children }: { children: ReactNode }) {
  const [pieceSet, setPieceSetState] = useState<PieceSet>(readPieceSet);
  const [boardStyle, setBoardStyleState] = useState<BoardStyle>(readBoardStyle);
  // The board colour is this device's choice; the account carries only pieces and 2D/3D today.
  const [boardTheme, setBoardThemeState] = useState<BoardThemeId>(readBoardTheme);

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

  useEffect(() => {
    document.documentElement.dataset.boardTheme = boardTheme;
  }, [boardTheme]);

  const value = useMemo<BoardStyleValue>(() => ({
    pieceSet,
    boardStyle,
    boardTheme,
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
    setBoardTheme: (next) => {
      setBoardThemeState(next);
      writeBoardTheme(next);
    },
  }), [pieceSet, boardStyle, boardTheme]);

  return <BoardStyleContext.Provider value={value}>{children}</BoardStyleContext.Provider>;
}

export function useBoardStyle(): BoardStyleValue {
  const value = useContext(BoardStyleContext);
  if (!value) throw new Error("useBoardStyle must be used inside BoardStyleProvider");
  return value;
}
