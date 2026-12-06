import { useEffect, useState } from "react";
import type { Localized, Puzzle, PuzzleLevel, PuzzleTheme } from "../../content/puzzles.ts";
import { loadAuthoredBank, type AuthoredPuzzle } from "./admin/api.ts";

/**
 * Puzzles an administrator wrote in the panel.
 *
 * They live in the database, not in the shipped bundle, so the page reads them and treats them
 * exactly like a bank puzzle: same card, same filters, same board. Only the two languages an author
 * typed are stored, so a puzzle written in one language shows that language in the other catalog
 * rather than an empty card.
 */
function localized(ar: string | null, en: string | null): Localized {
  const arabic = (ar ?? "").trim();
  const english = (en ?? "").trim();
  // A puzzle typed in one language still reads in the other rather than showing an empty card.
  return { "ar-EG": arabic || english, en: english || arabic };
}

export function toPuzzle(row: AuthoredPuzzle): Puzzle {
  return {
    id: row.id,
    theme: row.theme as PuzzleTheme,
    level: row.level as PuzzleLevel,
    rating: row.rating,
    fen: row.fen,
    line: Array.isArray(row.line) ? row.line : [],
    goal: localized(row.goalAr, row.goalEn),
    explain: localized(row.explainAr, row.explainEn),
  };
}

/** The authored puzzles, once per mount. A failed read means "none": the bank still shows. */
export function useAuthoredPuzzles(): Puzzle[] {
  const [rows, setRows] = useState<Puzzle[]>([]);
  useEffect(() => {
    let cancelled = false;
    void loadAuthoredBank().then((list) => {
      if (!cancelled) setRows(list.map(toPuzzle));
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return rows;
}
