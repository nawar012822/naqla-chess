import type React from "react";
import type { Square } from "chess.js";
import { glyphFor } from "../lib/pieces.ts";
import { useBoardStyle } from "../lib/boardStyle.tsx";
import { boardThemeFor, boardThemeVars } from "../lib/boardThemes.ts";

type PieceView = { type: string; color: "w" | "b" } | null;

const files = "abcdefgh";

export type BoardProps = {
  board: (PieceView)[][];
  flipped: boolean;
  selected: Square | null;
  legalTargets: Square[];
  lastMove: { from: Square; to: Square } | null;
  disabled: boolean;
  onSelect: (square: Square) => void;
  label: string;
  /** A square shown as "the goal" (static ring). */
  markSquare?: Square | null;
  /** The king that is in check: marked so the refusal of every other move is visible. */
  checkSquare?: Square | null;
  /** A square whose tap was refused: nudged so the person sees the tap landed. */
  flashSquare?: Square | null;
  /** The show-me demonstration: the piece, where it can go, and an animated trip to the goal. */
  demo?: { from: Square; to: Square; glyph: string; white: boolean } | null;
};

function squareAt(file: number, row: number): Square {
  return `${files[file]}${8 - row}` as Square;
}

export function Board({ board, flipped, selected, legalTargets, lastMove, disabled, onSelect, label, markSquare = null, checkSquare = null, flashSquare = null, demo = null }: BoardProps) {
  const { pieceSet, boardTheme } = useBoardStyle();
  // The chosen colours are handed to the board as custom properties, so the picker and the board
  // cannot disagree and every screen that renders this board gets the same colours.
  const themeStyle = boardThemeVars(boardThemeFor(boardTheme)) as React.CSSProperties;
  const order = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  return (
    <div className="board-stage" style={themeStyle} data-board-theme={boardTheme}>
      <div className="board-coordinates board-files">
        {(flipped ? [...files].reverse() : [...files]).map((file) => <span key={file}>{file}</span>)}
      </div>
      <div className="board-with-ranks">
        <div className="board-coordinates board-ranks">
          {(flipped ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1]).map((rank) => <span key={rank}>{rank}</span>)}
        </div>
        <div className="chessboard" role="group" aria-label={label}>
          {order.map((row) =>
            order.map((file) => {
              const square = squareAt(file, row);
              const piece = board[row][file];
              const isLight = (row + file) % 2 === 0;
              const isSelected = selected === square;
              const isTarget = legalTargets.includes(square);
              const isLast = lastMove?.from === square || lastMove?.to === square;
              return (
                <button
                  key={square}
                  type="button"
                  className={`square ${isLight ? "light-square" : "dark-square"} ${isSelected ? "selected-square" : ""} ${isLast ? "last-square" : ""} ${isTarget ? "legal-target" : ""} ${markSquare === square ? "mark-square" : ""} ${checkSquare === square ? "check-square" : ""} ${flashSquare === square ? "flash-square" : ""} ${demo?.from === square ? "demo-from" : ""}`}
                  onClick={() => onSelect(square)}
                  aria-label={piece ? `${square} ${piece.color === "w" ? "white" : "black"} ${piece.type}` : square}
                  aria-pressed={isSelected}
                  disabled={disabled}
                >
                  {piece && <span className={`chess-piece ${piece.color === "w" ? "white-piece" : "black-piece"}`}>{glyphFor(piece, pieceSet)}</span>}
                  {isTarget && <span className={piece ? "target-ring" : "target-dot"} />}
                </button>
              );
            }),
          )}
          {demo && (() => {
            const col = (sq: Square) => order.indexOf(files.indexOf(sq[0]));
            const row = (sq: Square) => order.indexOf(8 - Number(sq[1]));
            const style = { "--fx": `${col(demo.from) * 100}%`, "--fy": `${row(demo.from) * 100}%`, "--tx": `${col(demo.to) * 100}%`, "--ty": `${row(demo.to) * 100}%` } as React.CSSProperties;
            return <span className={`demo-ghost ${demo.white ? "white-piece" : "black-piece"}`} style={style} aria-hidden="true">{demo.glyph}</span>;
          })()}
        </div>
      </div>
    </div>
  );
}


