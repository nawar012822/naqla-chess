# Where the puzzle content comes from

## The bank

Every position in `src/content/puzzles.ts` was composed for NAQLA by the person building the
platform. Nothing was copied from a puzzle database (Lichess, Chess.com, Chesstempo or similar),
a book, a website or an engine's game, so no third-party puzzle licence applies to the bank.

That is the whole of the content: 28 positions across five kinds (tactic, checkmate, attack,
defence, endgame) and the five learning levels. Each one carries its own Arabic and English
goal line and its own explanation, also written for the project.

## How each solution is proven

Nothing in the bank is taken on trust. Two things check it:

- `scripts/check-puzzles.mjs` is the authoring check. It replays every move of every line with
  chess.js and fails when a move is illegal, when the line does not reach the goal the puzzle
  claims (mate, a stopped mate-in-one threat, a promotion, material won, or a safe seventh-rank
  pawn), when a mate line leaves the opponent a choice instead of forcing the reply, or when a
  one-move puzzle has a winning first move that the bank does not accept.
- `tests/puzzles.test.mjs` runs in the project's test suite and proves the same things against
  the shipped file, plus that hints point at a real piece and a real destination, that playing
  the authored moves through the real solve path ends in a solved puzzle, and that a wrong move
  is rejected without changing the board.

The same suite checks that the SQL seed in `docs/migrations/2026-12-05-puzzles.sql` still matches
the shipped bank, so the difficulty ratings in the database cannot drift from the positions in
the app.

## If licensed content is added later

The commissioning document allows a licensed puzzle database, and requires its source and terms
to be documented here first. If that happens, add for each source: the database name and link,
its licence and the exact clause that permits use, the attribution it requires, the date it was
imported, and the id range that came from it. Do not import anything into the bank until that
paragraph exists.
