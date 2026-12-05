import type { Locale } from "../i18n/translate.ts";

export type Localized = Record<Locale, string>;

export type LessonPractice = {
  fen: string;
  /** Every accepted answer, in SAN. */
  solutions: string[];
  prompt: Localized;
  hint: Localized;
  /** What the move should achieve, checked by the tests. */
  expect: "check" | "mate" | "any";
};

export type Lesson = {
  id: string;
  index: string;
  icon: string;
  title: Localized;
  goal: Localized;
  points: Record<Locale, string[]>;
  practice: LessonPractice;
};

/**
 * The academy lessons are written for NAQLA. Positions are FEN strings and every answer is checked
 * by the app with chess.js, so a lesson cannot claim a move that is not legal.
 */
export const lessons: Lesson[] = [
  {
    id: "opening",
    index: "01",
    icon: "♙",
    title: { "ar-EG": "أول ست نقلات", en: "The first six moves" },
    goal: {
      "ar-EG": "تطلع قطعك، تأمّن ملكك، وتوصل لموقف مريح من غير مغامرات.",
      en: "Get your pieces out, keep the king safe, and reach a comfortable position without adventures.",
    },
    points: {
      "ar-EG": [
        "ابدأ ببيدق في الوسط: e4 أو d4 بيفتحوا طريق الفيل والملكة.",
        "طلع الحصان والفيل قبل ما تحرك الملكة.",
        "بيّت في أول فرصة: الملك في الركن أأمن من النص.",
        "متخرجش الملكة بدري عشان ما تتلقطش.",
      ],
      en: [
        "Start with a central pawn: e4 or d4 opens the bishop and the queen.",
        "Develop the knights and bishops before moving the queen.",
        "Castle at the first safe chance: a castled king is safer than one in the centre.",
        "Do not bring the queen out early where it can be chased.",
      ],
    },
    practice: {
      fen: "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 4 5",
      solutions: ["O-O"],
      prompt: {
        "ar-EG": "دور الأبيض. إيه أحسن نقلة تحمي بيها ملكك؟",
        en: "White to move. What is the best way to make the king safe?",
      },
      hint: {
        "ar-EG": "الملك والفيل لسه في مكانهم الأصلي. فيه نقلة واحدة بتنقل الاتنين بأمان.",
        en: "The king and a bishop are still on their starting squares. One move puts both somewhere safer.",
      },
      expect: "any",
    },
  },
  {
    id: "values",
    index: "02",
    icon: "♗",
    title: { "ar-EG": "قيمة القطع", en: "What the pieces are worth" },
    goal: {
      "ar-EG": "تعرف امتى تبدّل وامتى تحافظ، وليه البيدق مش زي الملكة.",
      en: "Know when to trade and when to hold, and why a pawn is not a queen.",
    },
    points: {
      "ar-EG": [
        "البيدق 1، الحصان والفيل 3، الرخ 5، الملكة 9.",
        "التبديل مفيد لما تكون متقدم في المادة أو عايز تبسّط الموقف.",
        "خد قطعة أكبر من اللي هتخسرها، وبس.",
        "الملك مش قطعة تتحسب، لكن أمانه أغلى من أي قطعة.",
      ],
      en: [
        "Pawn 1, knight and bishop 3, rook 5, queen 9.",
        "Trading helps when you are ahead in material or want a simpler position.",
        "Take a piece worth more than the one you give up, and nothing less.",
        "The king has no number, but its safety is worth more than any piece.",
      ],
    },
    practice: {
      fen: "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4",
      solutions: ["Nxe5"],
      prompt: {
        "ar-EG": "دور الأبيض. فيه قطعة سوداء مكشوفة، تقدر تاخدها بأمان؟",
        en: "White to move. A black piece is loose. Can you take it safely?",
      },
      hint: {
        "ar-EG": "الحصان في f3 بيشوف البيدق في e5، والفيل في c4 بيشوف f7.",
        en: "The knight on f3 sees the pawn on e5, and the bishop on c4 sees f7.",
      },
      expect: "any",
    },
  },
  {
    id: "mate",
    index: "03",
    icon: "♖",
    title: { "ar-EG": "الكش مات في نقلة", en: "Mate in one" },
    goal: {
      "ar-EG": "تشوف الكش مات قبل ما تلعبه، وتعرف ليه الملك مش لاقي مكان.",
      en: "See a mate before you play it, and know why the king has nowhere to go.",
    },
    points: {
      "ar-EG": [
        "قبل أي نقلة، بص على ملك الخصم: حواليه قطع بتقفله؟",
        "الرخ على الصف الأخير بيكش الملك اللي محبوس ورا بيادقه.",
        "الكش مات هو كش والملك مالوش نقلة ولا حد يقدر ياخد القطعة.",
        "لو لقيت مات في نقلة، دوّر على مات أحسن منه قبل ما تلعب.",
      ],
      en: [
        "Before any move, look at the enemy king: what is blocking its escape squares?",
        "A rook on the back rank checks a king trapped behind its own pawns.",
        "Checkmate is check plus no legal king move and no way to take the piece.",
        "If you see a mate in one, look for a better mate before you play it.",
      ],
    },
    practice: {
      fen: "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1",
      solutions: ["Ra8#", "Ra8+"],
      prompt: {
        "ar-EG": "دور الأبيض. ملك الأسود محبوس ورا بيادقه. إيه النقلة؟",
        en: "White to move. The black king is stuck behind its pawns. What is the move?",
      },
      hint: {
        "ar-EG": "الرخ على a1. الصف الثامن فاضي.",
        en: "The rook is on a1. The eighth rank is empty.",
      },
      expect: "mate",
    },
  },
  {
    id: "fork",
    index: "04",
    icon: "♘",
    title: { "ar-EG": "الشوكة", en: "The fork" },
    goal: {
      "ar-EG": "تهاجم قطعتين بنقلة واحدة، وتكسب واحدة منهم.",
      en: "Attack two pieces with one move, and win one of them.",
    },
    points: {
      "ar-EG": [
        "الحصان أفضل قطعة في الشوكة لأنه بيغير اتجاهه فجأة.",
        "الشوكة على الملك أقوى شوكة: الخصم لازم يرد على الكش الأول.",
        "دوّر على المربعات اللي الحصان بيشوف منها قطعتين مع بعض.",
        "قبل الشوكة، اتأكد إن مفيش قطعة هتاخد الحصان.",
      ],
      en: [
        "The knight is the best forking piece because it changes direction suddenly.",
        "A fork that checks the king is the strongest: the opponent must answer the check first.",
        "Look for squares where the knight sees two pieces at once.",
        "Before the fork, make sure nothing can take the knight.",
      ],
    },
    practice: {
      fen: "r3k3/8/8/3N4/8/8/8/6K1 w - - 0 1",
      solutions: ["Nc7+"],
      prompt: {
        "ar-EG": "دور الأبيض. الحصان بيشوف مربع واحد فيه كش وفيه كمان رخ مكشوف.",
        en: "White to move. One knight move checks the king and hits the loose rook.",
      },
      hint: {
        "ar-EG": "المربع بين الملك والرخ على نفس الخط.",
        en: "The square sits between the king and the rook on the same line.",
      },
      expect: "check",
    },
  },
];
