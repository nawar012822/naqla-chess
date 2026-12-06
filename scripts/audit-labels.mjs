// Label audit for the puzzle bank: does every puzzle's words match its board?
//
// The authoring check (scripts/check-puzzles.mjs) proves each line reaches its theme's goal.
// This one asks a different question: the text a player reads — theme, level, goal, explanation —
// must describe the position they are looking at. Nothing here uses an engine; every claim is
// measured on the board with chess.js.
//
// Usage: node scripts/audit-labels.mjs [--json]
import { Chess } from "chess.js";
import { puzzles } from "../src/content/puzzles.ts";
import { levelForRating } from "../src/features/puzzles/rating.ts";
import { tagsFor } from "../src/features/puzzles/tags.ts";

const PIECE_WORDS = [
  { type: "q", ar: ["وزير", "الوزير"], en: ["queen"] },
  { type: "r", ar: ["رخ", "الرخ"], en: ["rook"] },
  { type: "b", ar: ["فيل", "الفيل"], en: ["bishop"] },
  { type: "n", ar: ["حصان", "الحصان"], en: ["knight"] },
  { type: "p", ar: ["بيدق", "البيدق"], en: ["pawn"] },
];

function play(fen, uci) {
  const game = new Chess(fen);
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const promotion = uci.length > 4 ? uci.slice(4, 5) : undefined;
  const move = game.move({ from, to, ...(promotion ? { promotion } : {}) });
  if (!move) throw new Error(`illegal ${uci} in ${fen}`);
  return { game, move };
}

/** Every solver move in the line, with what it captured and whether it gave check. */
function solverMoves(puzzle) {
  let fen = puzzle.fen;
  const out = [];
  puzzle.line.forEach((uci, index) => {
    const { game, move } = play(fen, uci);
    if (index % 2 === 0) out.push({ uci, san: move.san, captured: move.captured ?? null, to: move.to, check: game.inCheck(), promotion: move.promotion ?? null, fenAfter: game.fen(), fenBefore: fen });
    fen = game.fen();
  });
  return out;
}

/** Is the captured piece defended: can the opponent legally take back on that square? */
function canRecapture(fenAfter, square) {
  const game = new Chess(fenAfter);
  return game.moves({ verbose: true }).some((move) => move.to === square && move.captured);
}

/** The SAN token an explanation quotes, e.g. "Bxf3" or "g8=Q". */
function quotedSan(text) {
  const match = text.match(/\b([KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x?[a-h][1-8]=[QRBN]|[a-h][1-8]=[QRBN])[+#]?\b/);
  return match ? match[1] : null;
}


/** Does some slider of the side to move pin an enemy piece to its king or queen? */
function pinExists(fen) {
  const game = new Chess(fen);
  const board = game.board(); // board[0] is rank 8
  const mine = game.turn();
  const at = (file, rank) => (file >= 0 && file < 8 && rank >= 0 && rank < 8 ? board[7 - rank][file] : null);
  const RAYS = {
    r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
    b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
    q: [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]],
  };
  for (let rank = 0; rank < 8; rank++) {
    for (let file = 0; file < 8; file++) {
      const piece = at(file, rank);
      if (!piece || piece.color !== mine || !RAYS[piece.type]) continue;
      for (const [df, dr] of RAYS[piece.type]) {
        let x = file + df;
        let y = rank + dr;
        let screened = null;
        while (x >= 0 && x < 8 && y >= 0 && y < 8) {
          const square = at(x, y);
          if (square) {
            if (square.color === mine) break;
            if (!screened) screened = square;
            else {
              if (screened.type !== "k" && (square.type === "k" || square.type === "q")) return true;
              break;
            }
          }
          x += df;
          y += dr;
        }
      }
    }
  }
  return false;
}

/** The motif a goal names in words, if it names one. */
function claimedMotif(goalAr, goalEn) {
  const text = `${goalAr} ${goalEn}`;
  if (/شوك/.test(text) || /fork/i.test(text)) return "fork";
  if (/ثبي|مثبّت|مثبت/.test(text) || /pin/i.test(text)) return "pin";
  if (/شيش/.test(text) || /skewer/i.test(text)) return "skewer";
  if (/تضحي|تضحية/.test(text) || /sacrifice/i.test(text)) return "sacrifice";
  return null;
}

const findings = [];
const add = (puzzle, kind, detail) => findings.push({ id: puzzle.id, theme: puzzle.theme, kind, detail });

for (const puzzle of puzzles) {
  // 1. The level a puzzle is filed under must follow from its own rating.
  const expectedLevel = levelForRating(puzzle.rating);
  if (puzzle.level !== expectedLevel) add(puzzle, "level", `level ${puzzle.level} but rating ${puzzle.rating} is level ${expectedLevel}`);

  // 0. The position has to be a legal chess position before any label can mean anything.
  let startGame;
  try {
    startGame = new Chess(puzzle.fen);
  } catch (error) {
    add(puzzle, "illegal-fen", String(error && error.message ? error.message : error));
    continue;
  }
  const startBoard = startGame.board().flat().filter(Boolean);
  const kingsOf = (color) => startBoard.filter((square) => square.type === "k" && square.color === color).length;
  if (kingsOf("w") !== 1 || kingsOf("b") !== 1) add(puzzle, "illegal-kings", `${kingsOf("w")} white kings, ${kingsOf("b")} black kings`);
  // A position is illegal when the side that is NOT to move is in check: flip the turn and ask.
  const flippedFen = puzzle.fen.split(" ").map((part, index) => (index === 1 ? (part === "w" ? "b" : "w") : index === 3 ? "-" : part)).join(" ");
  if (new Chess(flippedFen).inCheck()) add(puzzle, "illegal-check", "the side that is not to move is in check");
  if (startGame.isCheckmate()) add(puzzle, "illegal-mate", "the side to move is already mated");
  if (startGame.isStalemate()) add(puzzle, "illegal-stalemate", "the side to move has no legal move and is not in check");

  const moves = solverMoves(puzzle);
  const first = moves[0];
  const capturedTypes = new Set(moves.map((move) => move.captured).filter(Boolean));
  const goalAr = puzzle.goal["ar-EG"];
  const goalEn = puzzle.goal.en;
  const explainAr = puzzle.explain["ar-EG"];
  const explainEn = puzzle.explain.en;

  // 2. A goal that names a piece must involve that piece in the solution.
  for (const word of PIECE_WORDS) {
    const named = word.ar.some((w) => goalAr.includes(w)) || word.en.some((w) => new RegExp(`\\b${w}\\b`, "i").test(goalEn));
    if (!named) continue;
    const appears = capturedTypes.has(word.type) || moves.some((move) => {
      const board = new Chess(move.fenBefore).board().flat();
      return board.some((square) => square && square.type === word.type);
    });
    if (!appears) add(puzzle, "goal-piece", `goal names a ${word.type} but the solution never touches one`);
  }

  // 3. "Take it" means a capture, and it means the piece the goal just described.
  const takeAr = /خدها|خده|خد الوزير|خد الرخ|خد الفيل|خد الحصان|خد البيدق/.test(goalAr);
  const takeEn = /\b(take it|win it|win the material)\b/i.test(goalEn);
  if ((takeAr || takeEn) && !first.captured) add(puzzle, "goal-capture", `goal says take, first move ${first.san} captures nothing`);

  // 4. "With check" means the first move gives check.
  const checkAr = /بكش|بالكش|كش\./.test(goalAr) && !/كش مات/.test(goalAr);
  const checkEn = /with check|give check|check and/i.test(goalEn);
  if ((checkAr || checkEn) && !first.check) add(puzzle, "goal-check", `goal promises check, ${first.san} gives none`);

  // 5. The explanation must quote the move that is actually the answer, on the square it lands.
  for (const text of [explainAr, explainEn]) {
    const san = quotedSan(text);
    if (!san) continue;
    const bare = san.replace(/[+#]/g, "");
    const actual = first.san.replace(/[+#]/g, "");
    // A defence explanation names the threat it is answering, and that is not the answer move.
    const threatWord = /threat|التهديد|بيهدد|مات|mate/i.test(text);
    if (bare !== actual && !(puzzle.theme === "defense" && threatWord)) {
      add(puzzle, "explain-san", `explanation quotes ${san}, the answer is ${first.san}`);
    }
  }

  // 6. "Nothing defends it" means the capture cannot be taken back.
  const undefendedAr = /مفيش حاجة بتحميه|مفيش حاجة بتحميها/.test(explainAr);
  const undefendedEn = /nothing defends it|nothing can take it/i.test(explainEn);
  if ((undefendedAr || undefendedEn) && first.captured && canRecapture(first.fenAfter, first.to)) {
    add(puzzle, "explain-defended", `explanation says nothing defends it, but ${first.to} can be recaptured`);
  }

  // 7. A mate goal is a mate goal: one move, and the move mates.
  if (puzzle.theme === "mate") {
    const finalFen = moves.at(-1).fenAfter;
    const finalGame = new Chess(finalFen);
    if (!finalGame.isCheckmate()) add(puzzle, "theme-mate", "filed as mate but the line does not end in mate");
    if (/كش مات في نقلة واحدة/.test(goalAr) && moves.length !== 1) add(puzzle, "goal-mate-length", `goal says mate in one, line has ${moves.length} solver moves`);
  }

  // 8. An endgame puzzle must actually be an endgame: few pieces, or a promotion in the line.
  if (puzzle.theme === "endgame") {
    const pieces = new Chess(puzzle.fen).board().flat().filter(Boolean).length;
    const promotes = moves.some((move) => move.promotion);
    if (pieces > 12 && !promotes) add(puzzle, "theme-endgame", `${pieces} pieces on the board and no promotion`);
  }

  // 10. A goal that promises material "for free" has to be a line that wins that piece and keeps
  // it. Seven attack puzzles promised a free capture the first move never made, and the audit did
  // not notice because it only checked that the line reached the theme.
  const freeText = `${goalAr} ${goalEn}`;
  if (/for free|من غير ما تخسر|مجان/i.test(freeText)) {
    const promised = PIECE_WORDS.find((word) => [...word.ar, ...word.en].some((name) => freeText.toLowerCase().includes(name.toLowerCase())));
    if (!promised) {
      add(puzzle, "free-claim-unnamed", "the goal promises material for free without naming the piece");
    } else {
      const winning = moves.find((move) => move.captured === promised.type);
      if (!winning) {
        add(puzzle, "free-claim-not-won", `the goal promises a free ${promised.type} but the line never takes one`);
      } else if (canRecapture(winning.fenAfter, winning.to)) {
        add(puzzle, "free-claim-recaptured", `${winning.san} takes the ${promised.type} but it can be taken straight back`);
      }
    }
  }

  // 11. If the goal says the king moves before the piece is won, the opponent's reply has to be a
  // king move. The corrected Arabic wording on the attack puzzles made that claim, and on one of
  // them black actually answers with a rook block.
  if (/بعد ما الملك يتحرك|once the king moves|after the king moves/i.test(freeText)) {
    const reply = (() => {
      try {
        const game = new Chess(puzzle.fen);
        game.move({ from: puzzle.line[0].slice(0, 2), to: puzzle.line[0].slice(2, 4) });
        const move = game.move({ from: puzzle.line[1].slice(0, 2), to: puzzle.line[1].slice(2, 4) });
        return move ? { piece: move.piece, san: move.san } : null;
      } catch {
        return null;
      }
    })();
    if (!reply || reply.piece !== "k") {
      add(puzzle, "king-move-claim", `the goal says the king moves, but black answers ${reply?.san ?? "with nothing legal"}`);
    }
  }

  // 9. A tactic or attack puzzle must carry a motif the board proves, or one the goal names and
  // the position really has. A pin or a sacrifice is often consumed by the answer itself, so the
  // tags (measured after the move) come back empty while the claim is still true.
  if (puzzle.theme === "tactic" || puzzle.theme === "attack") {
    const claimed = claimedMotif(goalAr, goalEn);
    const sacrifice = puzzle.line[1] && puzzle.line[1].slice(2, 4) === first.to;
    const proven =
      tagsFor(puzzle).length > 0 ||
      (claimed === "pin" && pinExists(puzzle.fen)) ||
      (claimed === "sacrifice" && Boolean(sacrifice)) ||
      (claimed === "skewer" && tagsFor(puzzle).includes("skewer"));
    if (!proven) add(puzzle, "theme-tactic", `${first.san} leaves no motif the board can name (goal claims ${claimed ?? "none"})`);
  }
}

const byKind = {};
for (const finding of findings) byKind[finding.kind] = (byKind[finding.kind] ?? 0) + 1;

if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ puzzles: puzzles.length, findings }, null, 1));
} else {
  console.log(`${puzzles.length} puzzles checked, ${findings.length} label problems`);
  for (const [kind, count] of Object.entries(byKind)) console.log(`  ${kind}: ${count}`);
  for (const finding of findings) console.log(`  ${finding.id} [${finding.theme}] ${finding.kind}: ${finding.detail}`);
}

// A label problem is a defect in the bank, so the script fails the build like any other check.
process.exitCode = findings.length > 0 ? 1 : 0;
