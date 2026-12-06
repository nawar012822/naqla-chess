import type { Lesson, LevelId, Localized } from "./lessons.ts";

/**
 * The fifteen learning paths.
 *
 * A path is a named track inside a level: it says what the player is learning, in what order, and
 * which lessons belong to it. The lessons keep their own ids, so progress is keyed on the lesson
 * and a path can be reorganised without losing anything a player has finished.
 *
 * Every lesson belongs to exactly one path, and every path has at least one lesson, so the academy
 * page can show a path's own progress and its own next step.
 */
export type LearningPath = {
  id: string;
  level: LevelId;
  icon: string;
  title: Localized;
  goal: Localized;
  /** Lesson ids, in the order the path teaches them. */
  lessons: string[];
};

export const learningPaths: LearningPath[] = [
  {
    id: "board-rules",
    level: "beginner",
    icon: "▦",
    title: { "ar-EG": "تعلم قواعد الشطرنج", en: "Learn the rules of chess" },
    goal: {
      "ar-EG": "الرقعة، والأكل، وأول لعبة كاملة من غير ما تحتاج تعرف حاجة قبلها.",
      en: "The board, taking, and a first full game without needing to know anything beforehand.",
    },
    lessons: ["board", "capture"],
  },
  {
    id: "pieces",
    level: "beginner",
    icon: "♞",
    title: { "ar-EG": "التعرف على القطع وحركاتها", en: "The pieces and how they move" },
    goal: {
      "ar-EG": "كل قطعة بالاسم والشكل والحركة، على الرقعة بإيدك.",
      en: "Every piece by name, look and movement, with your own hand on the board.",
    },
    lessons: ["rook", "bishop", "queen", "knight", "king", "pawn"],
  },
  {
    id: "check-mate",
    level: "rules",
    icon: "♔",
    title: { "ar-EG": "فهم الكش والكش مات", en: "Understanding check and checkmate" },
    goal: {
      "ar-EG": "تعرف امتى الملك في خطر، وامتى اللعبة خلصت، وامتى هي متعادلة مش خلصت.",
      en: "Know when the king is in danger, when the game is over, and when it is drawn rather than finished.",
    },
    lessons: ["check", "mate", "stalemate"],
  },
  {
    id: "special-moves",
    level: "rules",
    icon: "♖",
    title: { "ar-EG": "التبييت والترقية والأخذ بالتجاوز", en: "Castling, promotion and en passant" },
    goal: {
      "ar-EG": "الحركات اللي بتفرق بين لاعب بيلعب ولاعب بيفهم.",
      en: "The moves that separate someone playing from someone who understands.",
    },
    lessons: ["promotion", "enpassant", "castling", "castlelong"],
  },
  {
    id: "opening-principles",
    level: "rules",
    icon: "♗",
    title: { "ar-EG": "المبادئ الأساسية للافتتاحيات", en: "Opening principles" },
    goal: {
      "ar-EG": "أول ست نقلات: طلّع قطعك، أمن ملكك، وقّف البيدق في النص، وافهم قيمة اللي بتبادله.",
      en: "The first six moves: develop, get your king safe, put a pawn in the centre, and know what a trade is worth.",
    },
    lessons: ["opening", "values"],
  },
  {
    id: "tactics",
    level: "intermediate",
    icon: "⚡",
    title: { "ar-EG": "التكتيكات", en: "Tactics" },
    goal: {
      "ar-EG": "أنماط بتكسب بيها مادة أو مات من غير ما تحسب عشر نقلات.",
      en: "Patterns that win material or mate without calculating ten moves.",
    },
    lessons: ["skewer", "backrank", "ladder", "luft"],
  },
  {
    id: "fork",
    level: "intermediate",
    icon: "♘",
    title: { "ar-EG": "الشوكة", en: "The fork" },
    goal: {
      "ar-EG": "قطعة واحدة تهاجم اتنين، والخصم يقدر ينقذ واحدة بس.",
      en: "One piece attacks two, and the opponent can only save one.",
    },
    lessons: ["fork", "pawnfork", "queenfork"],
  },
  {
    id: "pin",
    level: "intermediate",
    icon: "♗",
    title: { "ar-EG": "التثبيت", en: "The pin" },
    goal: {
      "ar-EG": "تجمّد قطعة الخصم في مكانها، وبعدها تهاجمها وهي مش قادرة تجري.",
      en: "Freeze an enemy piece where it stands, then attack it while it cannot run.",
    },
    lessons: ["pin"],
  },
  {
    id: "double-check",
    level: "intermediate",
    icon: "✚",
    title: { "ar-EG": "الكشف المزدوج", en: "Double check" },
    goal: {
      "ar-EG": "كش من قطعتين في نفس النقلة: مفيش حاجة تسده.",
      en: "Check from two pieces on one move: nothing can block it.",
    },
    lessons: ["discovered"],
  },
  {
    id: "discovered-attack",
    level: "intermediate",
    icon: "➶",
    title: { "ar-EG": "الهجوم المكتشف", en: "The discovered attack" },
    goal: {
      "ar-EG": "تحرّك قطعة، وتفتح الطريق لقطعة تانية تهاجم.",
      en: "Move one piece and open the road for another to attack.",
    },
    lessons: ["discoveredattack"],
  },
  {
    id: "sacrifice",
    level: "advanced",
    icon: "♕",
    title: { "ar-EG": "التضحية", en: "Sacrifice" },
    goal: {
      "ar-EG": "تدفع قطعة دلوقتي عشان تكسب أكتر منها بعد نقلتين.",
      en: "Pay a piece now to win more than it is worth two moves later.",
    },
    lessons: ["sacrifice"],
  },
  {
    id: "endgames",
    level: "advanced",
    icon: "♙",
    title: { "ar-EG": "النهايات", en: "Endgames" },
    goal: {
      "ar-EG": "المواقف اللي فيها قطع قليلة، وكل نقلة فيها بتفرق.",
      en: "The positions with few pieces, where every move decides something.",
    },
    lessons: ["endgame", "kingpawn", "rook7", "queenking", "passer"],
  },
  {
    id: "strategy",
    level: "advanced",
    icon: "◈",
    title: { "ar-EG": "التخطيط الاستراتيجي", en: "Strategic planning" },
    goal: {
      "ar-EG": "خطة لكل قطعة، وتبادل في وقتك، وملك مش مكشوف.",
      en: "A job for every piece, trades on your terms, and a king that is not exposed.",
    },
    lessons: ["strategy", "tradeahead", "defendmate"],
  },
  {
    id: "analysis",
    level: "expert",
    icon: "◧",
    title: { "ar-EG": "تحليل المباريات", en: "Analysing your games" },
    goal: {
      "ar-EG": "تقرا لعبتك وتلاقي النقلة اللي كلفتك، وتفهم إيه اللي شريط التقييم بيقوله.",
      en: "Read your own game, find the move that cost you, and understand what the evaluation bar says.",
    },
    lessons: ["analysis", "evalgraph", "reviewgame", "mistakes"],
  },
  {
    id: "advanced-play",
    level: "expert",
    icon: "♚",
    title: { "ar-EG": "استراتيجيات اللعب المتقدم", en: "Advanced play" },
    goal: {
      "ar-EG": "المواجهة، والخنق، وأنماط المات اللي المحترفين بيصطادوا بيها.",
      en: "The opposition, smothering, and the mating patterns experienced players hunt with.",
    },
    lessons: ["opposition", "smothered", "anastasia", "safecapture"],
  },
];

/** The paths of one level, in teaching order. */
export function pathsForLevel(level: LevelId): LearningPath[] {
  return learningPaths.filter((path) => path.level === level);
}

/** The path a lesson belongs to, or undefined if the catalog is out of step. */
export function pathForLesson(lessonId: string): LearningPath | undefined {
  return learningPaths.find((path) => path.lessons.includes(lessonId));
}

/** The lessons of one path, resolved against the visible lesson list, in path order. */
export function lessonsInPath(path: LearningPath, lessons: Lesson[]): Lesson[] {
  const byId = new Map(lessons.map((lesson) => [lesson.id, lesson]));
  return path.lessons.map((id) => byId.get(id)).filter((lesson): lesson is Lesson => Boolean(lesson));
}
