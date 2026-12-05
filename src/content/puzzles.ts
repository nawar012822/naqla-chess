/**
 * The puzzle bank: original positions composed for NAQLA.
 *
 * Every position here was written for this project; none is copied from a puzzle database,
 * a book or a website. docs/puzzle-sources.md records that and explains how each solution is
 * proven: scripts/check-puzzles.mjs and tests/puzzles.test.mjs replay every move of every line,
 * prove the goal the puzzle claims (mate, a stopped mate threat, a promotion, material won) and
 * prove that a one-move puzzle has exactly the accepted first moves and nothing else.
 *
 * Coordinates in `line` are UCI (from-square, to-square, promotion letter). Even indices are
 * the solver's moves; odd indices are the replies the puzzle plays for the opponent.
 */
import type { Locale } from "../i18n/translate.ts";
import { generatedPuzzles } from "./puzzle-bank.ts";

export type Localized = Record<Locale, string>;

export type PuzzleTheme = "tactic" | "mate" | "attack" | "defense" | "endgame";

export type PuzzleLevel = 1 | 2 | 3 | 4 | 5;

export type Puzzle = {
  id: string;
  theme: PuzzleTheme;
  /** Level the puzzle is filed under; it must match levelForRating(rating). */
  level: PuzzleLevel;
  /** Difficulty rating of the position, used to move the solver's rating. */
  rating: number;
  /** Start position. The side to move is the solver, and the board is shown from that side. */
  fen: string;
  /** The whole line: solver move, forced reply, solver move, ... */
  line: string[];
  /** Other first moves that win the same way, proven when the puzzle was authored. */
  alsoAccept?: string[];
  /** What the solver is asked to do, in one line. */
  goal: Localized;
  /** Why the solution works, shown after the puzzle is solved. */
  explain: Localized;
};

export const themeLabels: Record<PuzzleTheme, Localized> = {
  tactic: { "ar-EG": "تكتيك", en: "Tactic" },
  mate: { "ar-EG": "كش مات", en: "Checkmate" },
  attack: { "ar-EG": "هجوم", en: "Attack" },
  defense: { "ar-EG": "دفاع", en: "Defence" },
  endgame: { "ar-EG": "نهايات", en: "Endgame" },
};

const curatedPuzzles: Puzzle[] = [
  {
    id: "p-tac-hang-01",
    theme: "tactic",
    level: 1,
    rating: 700,
    fen: "r3k3/8/2n5/1B6/8/8/8/4K3 w - - 0 1",
    line: ["b5c6"],
    goal: { "ar-EG": "قطعة سودا مكشوفة. خدها بكش.", en: "A black piece is loose. Take it with check." },
    explain: { "ar-EG": "الفيل على b5 بيضرب الحصان على c6، ومفيش حاجة بتحميه. Bxc6 كمان كش على الملك.", en: "The bishop on b5 hits the knight on c6 and nothing defends it. Bxc6 is also a check." },
  },
  {
    id: "p-tac-hang-02",
    theme: "tactic",
    level: 1,
    rating: 750,
    fen: "4k3/8/8/8/3q4/4P3/8/4K3 w - - 0 1",
    line: ["e3d4"],
    goal: { "ar-EG": "الوزير الأسود واقف لوحده. خده بالبيدق.", en: "The black queen stands alone. Take it with the pawn." },
    explain: { "ar-EG": "البيدق على e3 بياخد الوزير على d4. الوزير كان بيضرب البيدق، بس مفيش حاجة بتحميه.", en: "The pawn on e3 takes the queen on d4. The queen was attacking the pawn, but nothing defended the queen." },
  },
  {
    id: "p-fork-r-02",
    theme: "tactic",
    level: 1,
    rating: 800,
    fen: "8/2r1k3/8/8/8/2N5/8/6K1 w - - 0 1",
    line: ["c3d5", "e7e8", "d5c7"],
    goal: { "ar-EG": "شوكة بالحصان على الملك والرخ.", en: "A knight fork on the king and the rook." },
    explain: { "ar-EG": "Nd5+ بيكش الملك على e7 وبيضرب الرخ على c7 في نفس الوقت. الملك لازم يتحرك، وبعدها Nxc7.", en: "Nd5+ checks the king on e7 and attacks the rook on c7 at the same time. The king must move, then Nxc7." },
  },
  {
    id: "p-fork-q-01",
    theme: "tactic",
    level: 1,
    rating: 800,
    fen: "2q1k3/6pp/8/5N2/8/8/8/4K3 w - - 0 1",
    line: ["f5d6", "e8d8", "d6c8"],
    goal: { "ar-EG": "شوكة بالحصان تكسب الوزير.", en: "A knight fork wins the queen." },
    explain: { "ar-EG": "Nd6+ بيكش الملك على e8 وبيضرب الوزير على c8. الملك يتحرك، والحصان ياخد الوزير.", en: "Nd6+ checks the king on e8 and attacks the queen on c8. The king moves, and the knight takes the queen." },
  },
  {
    id: "p-defense-03",
    theme: "defense",
    level: 1,
    rating: 750,
    fen: "4r1k1/8/8/8/8/8/5PPP/6K1 w - - 0 1",
    line: ["h2h3"],
    goal: { "ar-EG": "فيه تهديد كش مات في نقلة. أوقفه.", en: "There is a mate in one threat. Stop it." },
    explain: { "ar-EG": "الرخ الأسود مستني Re1 مات. حرّك بيدق يفتح مربع هروب للملك، وبعدها الملك يهرب.", en: "The black rook is waiting to play Re1 mate. Move a pawn to open an escape square for the king." },
  },
  {
    id: "p-mate-backrank-01",
    theme: "mate",
    level: 1,
    rating: 700,
    fen: "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1",
    line: ["a1a8"],
    goal: { "ar-EG": "كش مات في نقلة واحدة.", en: "Mate in one." },
    explain: { "ar-EG": "الرخ بيطلع a8 ويقفل الصف التامن، والملك على g8 محبوس ورا بيادقه.", en: "The rook goes to a8 and takes the eighth rank; the king on g8 is boxed in by its own pawns." },
  },
  {
    id: "p-mate-queen-01",
    theme: "mate",
    level: 1,
    rating: 750,
    fen: "7k/7p/5KQ1/8/8/8/8/8 w - - 0 1",
    line: ["g6g7"],
    alsoAccept: ["g6e8"],
    goal: { "ar-EG": "كش مات في نقلة واحدة.", en: "Mate in one." },
    explain: { "ar-EG": "الوزير بيدخل g7 جنب الملك ومحمي بالملك الأبيض على f6، فالملك مش قادر ياخده.", en: "The queen lands on g7 beside the king, protected by the white king on f6, so the king cannot take it." },
  },
  {
    id: "p-endgame-key-01",
    theme: "endgame",
    level: 1,
    rating: 800,
    fen: "6k1/8/5K2/4P3/8/8/8/8 w - - 0 1",
    line: ["e5e6", "g8f8", "e6e7", "f8g8", "e7e8q"],
    goal: { "ar-EG": "وصّل البيدق للترقية.", en: "Walk the pawn to promotion." },
    explain: { "ar-EG": "الملك الأبيض قدام البيدق بيحميه لحد الترقية، والملك الأسود مش قادر يوقفه.", en: "The white king stays in front of the pawn and shields it all the way; the black king cannot stop it." },
  },
  {
    id: "p-fork-r-01",
    theme: "tactic",
    level: 2,
    rating: 1000,
    fen: "4k3/8/8/1q3N2/8/8/8/4K3 w - - 0 1",
    line: ["f5d6", "e8d8", "d6b5"],
    goal: { "ar-EG": "شوكة على الملك والوزير.", en: "Fork the king and the queen." },
    explain: { "ar-EG": "Nd6+ بيكش الملك على e8 وبيضرب الوزير على b5، فالوزير بيضيع.", en: "Nd6+ checks the king on e8 and attacks the queen on b5, so the queen is lost." },
  },
  {
    id: "p-pin-01",
    theme: "tactic",
    level: 2,
    rating: 1000,
    fen: "3qk3/8/5n2/4P1B1/8/8/8/6K1 w - - 0 1",
    line: ["e5f6"],
    alsoAccept: ["g5f6"],
    goal: { "ar-EG": "الحصان مثبّت على الوزير. خده.", en: "The knight is pinned to the queen. Take it." },
    explain: { "ar-EG": "الفيل على g5 مثبّت الحصان على f6 في اتجاه الوزير على d8، والبيدق بياخده من e5.", en: "The bishop on g5 pins the knight on f6 to the queen on d8, and the pawn takes it from e5." },
  },
  {
    id: "p-skewer-01",
    theme: "tactic",
    level: 2,
    rating: 1050,
    fen: "8/6q1/5k2/8/8/B7/8/7K w - - 0 1",
    line: ["a3b2", "f6g6", "b2g7"],
    goal: { "ar-EG": "تثبيت بالكش، وبعده الوزير.", en: "A skewer with check, then the queen." },
    explain: { "ar-EG": "Bb2+ بيحط الملك على f6 والوزير على g7 على نفس القطر. الملك يتحرك، وبعدها Bxg7.", en: "Bb2+ puts the king on f6 and the queen on g7 on the same diagonal. The king moves, then Bxg7." },
  },
  {
    id: "p-fork-n-01",
    theme: "tactic",
    level: 2,
    rating: 1000,
    fen: "2q3k1/5p1p/6N1/8/8/8/8/6K1 w - - 0 1",
    line: ["g6e7", "g8f8", "e7c8"],
    goal: { "ar-EG": "شوكة بالحصان على الملك والوزير.", en: "A knight fork on the king and the queen." },
    explain: { "ar-EG": "Ne7+ بيكش الملك على g8 وبيضرب الوزير على c8. الحصان كان مضروب، فالشوكة بتكسب الوزير.", en: "Ne7+ checks the king on g8 and hits the queen on c8. The knight was attacked, and the fork wins the queen." },
  },
  {
    id: "p-fork-p-01",
    theme: "tactic",
    level: 2,
    rating: 950,
    fen: "6k1/pp6/3n1n2/8/4P3/8/8/6K1 w - - 0 1",
    line: ["e4e5", "d6b5", "e5f6"],
    goal: { "ar-EG": "شوكة بالبيدق على حصانين.", en: "A pawn fork on two knights." },
    explain: { "ar-EG": "e5 بيضرب الحصانين على d6 و f6 في نفس الوقت. واحد بس يهرب، والتاني بيضيع.", en: "e5 attacks the knights on d6 and f6 at once. Only one can escape, and the other is lost." },
  },
  {
    id: "p-mate-qd8-01",
    theme: "mate",
    level: 2,
    rating: 900,
    fen: "6k1/5ppp/8/8/8/8/8/3Q2K1 w - - 0 1",
    line: ["d1d8"],
    goal: { "ar-EG": "كش مات في نقلة.", en: "Mate in one." },
    explain: { "ar-EG": "الوزير بيطلع d8 ويقفل الصف التامن، والملك محبوس ورا بيادقه.", en: "The queen goes to d8 and takes the eighth rank while the king is boxed in by its own pawns." },
  },
  {
    id: "p-mate-rook-kh8",
    theme: "mate",
    level: 2,
    rating: 900,
    fen: "7k/6pp/8/8/8/8/8/R5K1 w - - 0 1",
    line: ["a1a8"],
    goal: { "ar-EG": "كش مات في نقلة.", en: "Mate in one." },
    explain: { "ar-EG": "Ra8 بيقفل الصف التامن، والملك على h8 محبوس بـ g7 و h7.", en: "Ra8 takes the eighth rank; the king on h8 is boxed in by g7 and h7." },
  },
  {
    id: "p-mate-bishop-01",
    theme: "mate",
    level: 2,
    rating: 950,
    fen: "7k/6pp/6Q1/8/8/8/8/B5K1 w - - 0 1",
    line: ["g6g7"],
    alsoAccept: ["g6e8"],
    goal: { "ar-EG": "كش مات في نقلة.", en: "Mate in one." },
    explain: { "ar-EG": "الوزير بياخد g7 ومحمي بالفيل من a1، فالملك مش قادر ياخده.", en: "The queen takes g7 protected by the bishop on a1, so the king cannot take it." },
  },
  {
    id: "p-defense-01",
    theme: "defense",
    level: 2,
    rating: 1100,
    fen: "4r1k1/5ppp/8/8/8/2N5/5PPP/6K1 w - - 0 1",
    line: ["h2h3"],
    goal: { "ar-EG": "الرخ الأسود بيهدد كش مات. لاقي الدفاع.", en: "The black rook threatens mate. Find the defence." },
    explain: { "ar-EG": "التهديد Re1 مات. حرّك بيدق يفتح مربع هروب للملك، وبعدها الملك يهرب من الكش.", en: "The threat is Re1 mate. Move a pawn to open an escape square, and the king escapes the check." },
  },
  {
    id: "p-endgame-promote-01",
    theme: "endgame",
    level: 2,
    rating: 950,
    fen: "3k4/8/3KP3/8/8/8/8/8 w - - 0 1",
    line: ["e6e7", "d8c8", "e7e8q"],
    goal: { "ar-EG": "رقّي البيدق.", en: "Promote the pawn." },
    explain: { "ar-EG": "e7+ بتكش الملك، وبعد ما يتحرك، البيدق بيترقى لوزير.", en: "e7+ checks the king, and after it moves the pawn promotes." },
  },
  {
    id: "p-pin-q-01",
    theme: "tactic",
    level: 3,
    rating: 1300,
    fen: "4k3/4q3/2n5/3N4/8/8/8/4R1K1 w - - 0 1",
    line: ["d5e7", "c6e7"],
    alsoAccept: ["e1e7"],
    goal: { "ar-EG": "الوزير مثبّت على الملك. خده.", en: "The queen is pinned to the king. Take it." },
    explain: { "ar-EG": "الرخ على e1 مثبّت الوزير على e7 في اتجاه الملك، والحصان على d5 بياخده. حتى لو الحصان الأسود أخد، إحنا كسبانين وزير بحصان.", en: "The rook on e1 pins the queen on e7 to the king, and the knight on d5 takes it. Even after the black knight recaptures, we win a queen for a knight." },
  },
  {
    id: "p-mate-smother-01",
    theme: "mate",
    level: 3,
    rating: 1200,
    fen: "6rk/6pp/8/4N3/8/8/8/4K3 w - - 0 1",
    line: ["e5f7"],
    goal: { "ar-EG": "كش مات في نقلة.", en: "Mate in one." },
    explain: { "ar-EG": "Nf7 كش، والملك على h8 محبوس بـ g7 و h7 والرخ على g8، فمفيش نقلة.", en: "Nf7 checks, and the king on h8 is boxed in by g7, h7 and its own rook on g8, so there is no move." },
  },
  {
    id: "p-mate-sac-01",
    theme: "mate",
    level: 3,
    rating: 1300,
    fen: "6k1/5ppp/8/3b4/4Q3/8/8/R5K1 w - - 0 1",
    line: ["a1a8", "d5a8", "e4a8"],
    goal: { "ar-EG": "كش مات في نقتلين، والتضحية هي المفتاح.", en: "Mate in two, and a sacrifice is the key." },
    explain: { "ar-EG": "Ra8+ بيتضحي بالرخ، والفيل مجبور ياخده، وبعدها Qxa8 مات.", en: "Ra8+ sacrifices the rook; the bishop is forced to take it, and then Qxa8 is mate." },
  },
  {
    id: "p-attack-disc-01",
    theme: "attack",
    level: 3,
    rating: 1250,
    fen: "3q1k2/8/8/8/3N4/8/8/3R2K1 w - - 0 1",
    line: ["d4e6", "f8e7", "d1d8"],
    goal: { "ar-EG": "كشف هجوم بالرخ وكش بالحصان.", en: "A discovered attack with the rook and a knight check." },
    explain: { "ar-EG": "Ne6+ بيكش الملك ويفتح الطريق للرخ على d1 ناحية الوزير. الملك يتحرك، والرخ ياخد الوزير.", en: "Ne6+ checks the king and opens the d-file for the rook on d1 toward the queen. The king moves and the rook takes the queen." },
  },
  {
    id: "p-attack-sac-01",
    theme: "attack",
    level: 3,
    rating: 1250,
    fen: "3qk3/5ppp/8/8/2B5/8/8/3Q2K1 w - - 0 1",
    line: ["c4f7", "e8f7", "d1d8"],
    goal: { "ar-EG": "تضحية على f7 تفتح الطريق للوزير.", en: "A sacrifice on f7 opens the way for the queen." },
    explain: { "ar-EG": "Bxf7+ تضحية بالفيل. لو الملك أخده، الوزير بياخد على d8.", en: "Bxf7+ sacrifices the bishop. If the king takes it, the queen takes on d8." },
  },
  {
    id: "p-defense-02",
    theme: "defense",
    level: 3,
    rating: 1250,
    fen: "6k1/8/2bR4/8/8/7q/5PPP/6K1 w - - 0 1",
    line: ["d6c6"],
    goal: { "ar-EG": "الوزير بيهدد مات على g2. شيل الحماية.", en: "The queen threatens mate on g2. Remove the protection." },
    explain: { "ar-EG": "الوزير على h3 بيهدد Qxg2 مات، والفيل على c6 هو اللي بيحمي الوزير على g2. Rxc6 بيشيل الحماية، والملك يقدر ياخد الوزير.", en: "The queen on h3 threatens Qxg2 mate, and the bishop on c6 is what protects it on g2. Rxc6 removes that protection, and the king can take the queen." },
  },
  {
    id: "p-endgame-race-01",
    theme: "endgame",
    level: 3,
    rating: 1150,
    fen: "6k1/8/8/P6p/8/8/8/6K1 w - - 0 1",
    line: ["a5a6", "h5h4", "a6a7", "h4h3", "a7a8q"],
    goal: { "ar-EG": "سباق بيادق، وإنت أسرع.", en: "A pawn race, and you are faster." },
    explain: { "ar-EG": "البيدق الأبيض بيوصل الترقية الأول، والترقية بتيجي بكش فبتكسب وقت.", en: "The white pawn promotes first, and the promotion comes with check, which wins the tempo." },
  },
  {
    id: "p-mate-smother-sac",
    theme: "mate",
    level: 4,
    rating: 1400,
    fen: "5r1k/6pp/7N/8/8/1Q6/8/6K1 w - - 0 1",
    line: ["b3g8", "f8g8", "h6f7"],
    goal: { "ar-EG": "كش مات في نقتلين بالتضحية بالوزير.", en: "Mate in two by sacrificing the queen." },
    explain: { "ar-EG": "Qg8+ تضحية بالوزير. الرخ مجبور ياخده، وبعدها Nf7 مات على الملك المحبوس.", en: "Qg8+ sacrifices the queen; the rook is forced to take it, and then Nf7 mates the boxed-in king." },
  },
  {
    id: "p-endgame-break-01",
    theme: "endgame",
    level: 4,
    rating: 1500,
    fen: "7k/pp6/8/PPP5/8/8/8/7K w - - 0 1",
    line: ["b5b6", "a7b6", "c5c6", "b7c6", "a5a6", "h8h7", "a6a7"],
    goal: { "ar-EG": "اختراق البيادق: التضحية ببيدقين هي اللي بتكسب.", en: "Pawn breakthrough: giving two pawns is what wins." },
    explain: { "ar-EG": "b6 و c6 تضحيات بتفتح الطريق لبيدق a يترقى من غير ما حد يوقفه.", en: "b6 and c6 are sacrifices that clear the way for the a-pawn to promote unopposed." },
  },
  {
    id: "p-endgame-race-02",
    theme: "endgame",
    level: 5,
    rating: 1620,
    fen: "8/7k/P7/8/8/7p/8/5K2 w - - 0 1",
    line: ["a6a7", "h3h2", "a7a8q", "h2h1q", "a8h1"],
    goal: { "ar-EG": "الاتنين هيترقوا. إنت اللي بتكسب.", en: "Both sides promote. You come out ahead." },
    explain: { "ar-EG": "بعد ما الاتنين يترقوا، الوزير الأبيض بياخد الوزير الأسود على h1 لأنهم على نفس القطر.", en: "After both pawns promote, the white queen takes the black queen on h1 because they share a diagonal." },
  },
];

export function puzzleById(id: string): Puzzle | undefined {
  return puzzles.find((puzzle) => puzzle.id === id);
}

export const themeOrder: PuzzleTheme[] = ["tactic", "mate", "attack", "defense", "endgame"];

/** The shipped bank: the curated positions above, then the generated and proven ones. */
export const puzzles: Puzzle[] = [...curatedPuzzles, ...generatedPuzzles];
