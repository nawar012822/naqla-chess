import type { LevelId, LessonPractice, Localized } from "./lessons.ts";

export type Quiz = {
  /** One placement quiz per level; passing it marks that level ready. Nothing is locked. */
  level: LevelId;
  title: Localized;
  intro: Localized;
  questions: LessonPractice[];
};

/**
 * Placement quizzes. Each question is a real position with a real answer, checked with
 * chess.js exactly like a lesson, and the tests prove every answer does what it claims.
 */
export const quizzes: Quiz[] = [
  {
    level: "intermediate",
    title: { "ar-EG": "اختبار المستوى التاني", en: "Level 2 placement quiz" },
    intro: {
      "ar-EG": "ثلاث مواقف من الأساسيات. لو حليتهم كلهم، المستوى التاني يبقى جاهز ليك.",
      en: "Three positions from the basics. Solve them all and level 2 counts as ready for you.",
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
    ],
  },
  {
    level: "advanced",
    title: { "ar-EG": "اختبار المستوى التالت", en: "Level 3 placement quiz" },
    intro: {
      "ar-EG": "ثلاث مواقف من التكتيكات والنهايات. لو حليتهم كلهم، المستوى التالت يبقى جاهز ليك.",
      en: "Three positions from tactics and endgames. Solve them all and level 3 counts as ready for you.",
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
    ],
  },
];

export function quizForLevel(level: string): Quiz | undefined {
  return quizzes.find((quiz) => quiz.level === level);
}
