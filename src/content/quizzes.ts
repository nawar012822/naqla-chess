import type { LevelId, LessonPractice, Localized } from "./lessons.ts";

export type Quiz = {
  /**
   * One level quiz per level. It is optional and gates nothing: lessons are a plain sequence and
   * the only required test in the academy is the ten-lesson review (src/features/academy/sequence.ts).
   * Passing a level quiz records that the person passed it and marks no lesson as done. Each quiz
   * covers the material of every level before it, not only its own.
   */
  level: LevelId;
  title: Localized;
  intro: Localized;
  questions: LessonPractice[];
};

/**
 * The optional level quizzes. Each question is a real position with a real answer, checked with
 * chess.js exactly like a lesson, and the tests prove every answer does what it claims.
 */
export const quizzes: Quiz[] = [
  {
    level: "beginner",
    title: { "ar-EG": "الاختبار الشامل للمستوى الأول", en: "Level 1 comprehensive quiz" },
    intro: {
      "ar-EG": "خمس مواقف على القطع وحركتها. اتحرك للمربع الأخضر في كل موقف. الاختبار اختياري: مش بيفتح ولا بيقفل دروس، وبس بيوريك مستواك. اضغط وريني لو محتاج مساعدة.",
      en: "Five positions on the pieces and how they move. In each one, move to the green square. This quiz is optional: it opens nothing and locks nothing, it only shows you where you stand. Press Show me if you need help.",
    },
    questions: [
      {
        fen: "7k/7p/8/8/8/8/R7/4K3 w - - 0 1",
        solutions: ["Ra7"],
        mark: "a7",
        prompt: { "ar-EG": "حرّك الرخ الأبيض (البرج) في خط مستقيم لفوق للمربع الأخضر.", en: "Move the white rook (the tower) straight up to the green square." },
        hint: { "ar-EG": "اضغط وريني.", en: "Press Show me." },
        expect: "any",
      },
      {
        fen: "7k/7p/8/8/8/8/8/4KB2 w - - 0 1",
        solutions: ["Ba6"],
        mark: "a6",
        prompt: { "ar-EG": "حرّك الفيل الأبيض (الطاقية) بالقطري للمربع الأخضر.", en: "Move the white bishop (the hat) diagonally to the green square." },
        hint: { "ar-EG": "اضغط وريني.", en: "Press Show me." },
        expect: "any",
      },
      {
        fen: "7k/7p/8/8/8/8/8/4K1N1 w - - 0 1",
        solutions: ["Nf3"],
        mark: "f3",
        prompt: { "ar-EG": "حرّك الحصان الأبيض (راس الحصان) بحركة حرف L للمربع الأخضر.", en: "Move the white knight (the horse's head) to the green square with an L move." },
        hint: { "ar-EG": "اضغط وريني.", en: "Press Show me." },
        expect: "any",
      },
      {
        fen: "7k/7p/8/8/8/1p6/8/3QK3 w - - 0 1",
        solutions: ["Qxb3"],
        mark: "b3",
        prompt: { "ar-EG": "الوزير الأبيض (التاج) يقدر ياخد البيدق الأسود. خده.", en: "The white queen (the crown) can take the black pawn. Take it." },
        hint: { "ar-EG": "اضغط وريني.", en: "Press Show me." },
        expect: "any",
      },
      {
        fen: "7k/7p/8/8/8/8/3P4/4K3 w - - 0 1",
        solutions: ["d3"],
        mark: "d3",
        prompt: { "ar-EG": "حرّك البيدق الأبيض (القطعة الصغيرة) خطوة واحدة لقدام.", en: "Move the white pawn (the small piece) one step forward." },
        hint: { "ar-EG": "اضغط وريني.", en: "Press Show me." },
        expect: "any",
      },
    ],
  },
  {
    level: "rules",
    title: { "ar-EG": "الاختبار الشامل للمستوى التاني", en: "Level 2 comprehensive quiz" },
    intro: {
      "ar-EG": "خمس مواقف من قواعد اللعبة. الاختبار اختياري: مش بيفتح ولا بيقفل دروس، وبس بيوريك مستواك. اضغط وريني لو محتاج مساعدة.",
      en: "Five positions on the rules of the game. This quiz is optional: it opens nothing and locks nothing, it only shows you where you stand. Press Show me if you need help.",
    },
    questions: [
      {
        fen: "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 1",
        solutions: ["O-O"],
        mark: "g1",
        prompt: { "ar-EG": "دور الأبيض. أمّن ملكك بالتبييت.", en: "White to move. Make the king safe by castling." },
        hint: { "ar-EG": "الملك والرخ على ناحية الملك بينهم مربع فاضي.", en: "The king and the rook on the king side have only empty squares between them." },
        expect: "any",
      },
      {
        fen: "4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1",
        solutions: ["Rxd5"],
        mark: "d5",
        prompt: { "ar-EG": "دور الأبيض. فيه قطعة تقيلة متساب. خدها.", en: "White to move. A heavy piece is hanging. Take it." },
        hint: { "ar-EG": "الرخ على d1 والوزير على نفس العمود.", en: "The rook is on d1 and the queen is on the same file." },
        expect: "any",
      },
      {
        fen: "7k/6pp/8/8/8/8/8/R5K1 w - - 0 1",
        solutions: ["Ra8#"],
        mark: "a8",
        prompt: { "ar-EG": "دور الأبيض. كش مات في نقلة.", en: "White to move. Mate in one." },
        hint: { "ar-EG": "ملك الأسود محبوس ورا بيادقه في الركن.", en: "The black king is boxed in behind its pawns in the corner." },
        expect: "mate",
      },
      {
        fen: "7k/4P3/8/8/8/8/8/K7 w - - 0 1",
        solutions: ["e8=Q+"],
        mark: "e8",
        prompt: { "ar-EG": "دور الأبيض. رقّي البيدق لوزير.", en: "White to move. Promote the pawn to a queen." },
        hint: { "ar-EG": "البيدق على e7 وخطوة واحدة تخليه يترقى.", en: "The pawn is on e7, one step from promotion." },
        expect: "promotion",
      },
      {
        fen: "4k3/8/8/8/3pP3/8/8/4K3 b - e3 0 1",
        solutions: ["dxe3"],
        mark: "e3",
        prompt: { "ar-EG": "دور الأسود. الأبيض لسه لعب البيدق نقلتين. خد بالتجاوز.", en: "Black to move. White just pushed that pawn two squares. Capture en passant." },
        hint: { "ar-EG": "البيدق الأسود على d4 بياخد على e3.", en: "The black pawn on d4 captures onto e3." },
        expect: "enpassant",
      },
    ],
  },
  {
    level: "intermediate",
    title: { "ar-EG": "الاختبار الشامل للمستوى التالت", en: "Level 3 comprehensive quiz" },
    intro: {
      "ar-EG": "سبع مواقف من كل اللي قبل المستوى التالت. الاختبار اختياري: مش بيفتح ولا بيقفل دروس، وبس بيوريك مستواك.",
      en: "Seven positions covering everything before level 3. This quiz is optional: it opens nothing and locks nothing, it only shows you where you stand.",
    },
    questions: [
      {
        fen: "6k1/8/8/3r4/6N1/8/8/6K1 w - - 0 1",
        solutions: ["Nf6+"],
        prompt: { "ar-EG": "دور الأبيض. اضرب الملك والرخ بنقلة واحدة.", en: "White to move. Hit the king and the rook with one move." },
        hint: { "ar-EG": "الحصان على g4. المربع f6 بيشوف الاتنين.", en: "The knight is on g4. The square f6 sees both." },
        expect: "check",
      },
      {
        fen: "3k4/3b4/8/8/8/8/8/R5K1 w - - 0 1",
        solutions: ["Rd1"],
        prompt: { "ar-EG": "دور الأبيض. ثبّت الفيل على الملك.", en: "White to move. Pin the bishop to the king." },
        hint: { "ar-EG": "الفيل على d7 والملك على d8. الرخ يجي على نفس العمود.", en: "The bishop is on d7 and the king on d8. Bring the rook to that file." },
        expect: "pin",
        pins: "d7",
      },
      {
        fen: "6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1",
        solutions: ["Re8#"],
        prompt: { "ar-EG": "دور الأبيض. كش مات في نقلة.", en: "White to move. Mate in one." },
        hint: { "ar-EG": "الصف الثامن فاضي، وملك الأسود محبوس ورا بيادقه.", en: "The eighth rank is empty and the black king sits behind its pawns." },
        expect: "mate",
      },
      {
        fen: "8/P7/8/8/8/8/8/k6K w - - 0 1",
        solutions: ["a8=Q"],
        prompt: { "ar-EG": "دور الأبيض. البيدق على وش الترقية. رقّيه لوزير.", en: "White to move. The pawn is one step from promotion. Make it a queen." },
        hint: { "ar-EG": "البيدق على a7، والصف التامن فاضي.", en: "The pawn is on a7 and the eighth rank is empty." },
        expect: "promotion",
      },
      {
        fen: "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1",
        solutions: ["exd6"],
        prompt: { "ar-EG": "دور الأبيض. الأسود لسه لعب البيدق نقلتين. خد بالتجاوز.", en: "White to move. Black just pushed that pawn two squares. Capture en passant." },
        hint: { "ar-EG": "البيدق الأبيض على e5 بياخد على d6.", en: "The white pawn on e5 captures onto d6." },
        expect: "enpassant",
      },
      {
        fen: "7k/8/5K2/8/8/8/8/6Q1 w - - 0 1",
        solutions: ["Qg7#"],
        prompt: { "ar-EG": "دور الأبيض. كش مات في نقلة. خلي بالك من الخنق: لو الملك مالوش نقلة من غير كش، تعادل.", en: "White to move. Mate in one. Beware of stalemate: a king with no move and no check is a draw." },
        hint: { "ar-EG": "الملكة جنب ملكك.", en: "The queen next to your king." },
        expect: "mate",
      },
      {
        fen: "r1bqkb1r/pp3ppp/2nppn2/6B1/3NP3/2N5/PPPQ1PPP/R3KB1R w KQkq - 0 1",
        solutions: ["O-O-O"],
        prompt: { "ar-EG": "دور الأبيض. بيّت ناحية الرخ البعيد على الشمال.", en: "White to move. Castle toward the far rook on the left." },
        hint: { "ar-EG": "الملك يتحرك خطوتين ناحية الشمال.", en: "The king steps two squares to the left." },
        expect: "castle",
      },
    ],
  },
  {
    level: "advanced",
    title: { "ar-EG": "الاختبار الشامل للمستوى الرابع", en: "Level 4 comprehensive quiz" },
    intro: {
      "ar-EG": "ست مواقف بتغطي كل اللي قبل المستوى الرابع: أساسيات، تكتيكات، ونهايات. الاختبار اختياري: مش بيفتح ولا بيقفل دروس، وبس بيوريك مستواك.",
      en: "Six positions covering everything before level 4: basics, tactics and endgames. This quiz is optional: it opens nothing and locks nothing, it only shows you where you stand.",
    },
    questions: [
      {
        fen: "4k3/8/8/8/8/8/8/6KR w - - 0 1",
        solutions: ["Rh8+"],
        prompt: { "ar-EG": "دور الأبيض. كش الملك من غير ما تحبسه.", en: "White to move. Check the king without trapping it." },
        hint: { "ar-EG": "الرخ على h1، والصف الثامن فاضي.", en: "The rook is on h1 and the eighth rank is empty." },
        expect: "check",
      },
      {
        fen: "7k/8/8/8/1p6/8/8/4K3 w - - 0 1",
        solutions: ["Kd2"],
        prompt: { "ar-EG": "دور الأبيض. بيدق الأسود جاي يترقّى. قرّب ملكك خطوة ناحيته.", en: "White to move. The black pawn is running. Step the king closer." },
        hint: { "ar-EG": "الملك على e1. قرّب لـ b4.", en: "The king is on e1. Get closer to b4." },
        expect: "approach",
        target: "b4",
      },
      {
        fen: "6k1/5ppp/8/8/8/8/PP6/1R4K1 w - - 0 1",
        solutions: ["Rc1"],
        prompt: { "ar-EG": "دور الأبيض. حط الرخ على عمود مفتوح.", en: "White to move. Put the rook on an open file." },
        hint: { "ar-EG": "عمود c فاضي من البيادق.", en: "The c-file has no pawns." },
        expect: "openfile",
      },
      {
        fen: "6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1",
        solutions: ["Qd8#"],
        prompt: { "ar-EG": "من الأساسيات: دور الأبيض. كش مات في نقلة.", en: "From the basics: white to move. Mate in one." },
        hint: { "ar-EG": "ملك الأسود محبوس ورا بيادقه على الصف التامن.", en: "The black king is boxed in behind its pawns on the eighth rank." },
        expect: "mate",
      },
      {
        fen: "3k4/3n4/8/8/8/8/8/R5K1 w - - 0 1",
        solutions: ["Rd1"],
        prompt: { "ar-EG": "من التكتيكات: دور الأبيض. ثبّت الحصان على الملك.", en: "From the tactics level: white to move. Pin the knight to the king." },
        hint: { "ar-EG": "الحصان على d7 والملك على d8. الرخ يجي على نفس العمود.", en: "The knight is on d7 and the king on d8. Bring the rook to that file." },
        expect: "pin",
        pins: "d7",
      },
      {
        fen: "7k/8/8/8/8/8/R7/1R5K w - - 0 1",
        solutions: ["Rb7", "Ra7", "Rg1"],
        prompt: { "ar-EG": "دور الأبيض. اقفل الصف قبل الأخير بالرخ، وبعدها كش مات.", en: "White to move. Close the second-to-last row with a rook, then mate." },
        hint: { "ar-EG": "الرخ اللي تحت يطلع.", en: "The bottom rook goes up." },
        expect: "mate2",
      },
    ],
  },
  {
    level: "expert",
    title: { "ar-EG": "الاختبار الشامل للمستوى الخامس", en: "Level 5 comprehensive quiz" },
    intro: {
      "ar-EG": "ست مواقف بتغطي كل اللي اتعلمته قبل المستوى الخامس. الاختبار اختياري: مش بيفتح ولا بيقفل دروس، وبس بيوريك مستواك.",
      en: "Six positions covering everything you learned before level 5. This quiz is optional: it opens nothing and locks nothing, it only shows you where you stand.",
    },
    questions: [
      {
        fen: "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 1",
        solutions: ["O-O"],
        prompt: { "ar-EG": "دور الأبيض. بيّت الملك ناحية اليمين.", en: "White to move. Castle the king to the right." },
        hint: { "ar-EG": "الملك يتحرك خطوتين ناحية الرخ.", en: "The king steps two squares toward the rook." },
        expect: "castle",
      },
      {
        fen: "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1",
        solutions: ["Rd8#"],
        prompt: { "ar-EG": "دور الأبيض. كش مات في نقلة.", en: "White to move. Mate in one." },
        hint: { "ar-EG": "ملك الأسود محبوس ورا بيادقه.", en: "The black king is shut in behind its pawns." },
        expect: "mate",
      },
      {
        fen: "3k4/3n4/8/8/8/8/8/R5K1 w - - 0 1",
        solutions: ["Rd1"],
        prompt: { "ar-EG": "دور الأبيض. ثبّت الحصان على الملك.", en: "White to move. Pin the knight to the king." },
        hint: { "ar-EG": "الحصان والملك على عمود d.", en: "The knight and king share the d-file." },
        expect: "pin",
        pins: "d7",
      },
      {
        fen: "3r4/8/8/8/3k4/8/8/R5K1 w - - 0 1",
        solutions: ["Rd1+"],
        prompt: { "ar-EG": "دور الأبيض. اعمل كش من تحت، والرخ اللي وراه يتاخد.", en: "White to move. Check from below, so the rook behind falls." },
        hint: { "ar-EG": "الرخ ينزل على عمود d.", en: "The rook goes to the d-file." },
        expect: "check",
      },
      {
        fen: "rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5",
        solutions: ["Nxe5"],
        prompt: { "ar-EG": "دور الأبيض. اضحّي بالملكة: خد البيدق اللي في النص بالحصان.", en: "White to move. Sacrifice the queen: take the pawn in the middle with the knight." },
        hint: { "ar-EG": "الحصان على f3 بيروح للبيدق الأسود.", en: "The knight on f3 goes to the black pawn." },
        expect: "any",
      },
      {
        fen: "8/4k3/8/8/3KP3/8/8/8 w - - 0 1",
        solutions: ["Ke5"],
        prompt: { "ar-EG": "دور الأبيض. حط ملكك قدام الأسود بمربع واحد بينهم.", en: "White to move. Face the black king with one square between." },
        hint: { "ar-EG": "الملك يروح تحت الملك الأسود.", en: "The king goes right below the black king." },
        expect: "opposition",
      },
    ],
  },
];

export function quizForLevel(level: string): Quiz | undefined {
  return quizzes.find((quiz) => quiz.level === level);
}
