import type { Locale } from "../i18n/translate.ts";

export type Localized = Record<Locale, string>;

export type LevelId = "beginner" | "rules" | "intermediate" | "advanced" | "expert";

export type Level = {
  id: LevelId;
  title: Localized;
  goal: Localized;
  icon: string;
};

/** The academy is a path: each level builds on the one before it. */
export const levels: Level[] = [
  {
    id: "beginner",
    icon: "\u265F",
    title: { "ar-EG": "المستوى الأول: الرقعة والقطع", en: "Level 1: the board and the pieces" },
    goal: {
      "ar-EG": "من الصفر: الرقعة، وكل قطعة بالاسم والشكل وإزاي بتتحرك وبتاكل.",
      en: "From zero: the board, and every piece by name, look, how it moves and how it takes.",
    },
  },
  {
    id: "rules",
    icon: "\u2656",
    title: { "ar-EG": "المستوى التاني: قواعد اللعبة", en: "Level 2: the rules of the game" },
    goal: {
      "ar-EG": "الكش والكش مات، والترقية، والحركات الخاصة، وقيمة القطع. تخرج وانت تعرف تلعب لعبة كاملة.",
      en: "Check and checkmate, promotion, the special moves and the value of the pieces. You leave able to play a whole game.",
    },
  },
  {
    id: "intermediate",
    icon: "\u265E",
    title: { "ar-EG": "المستوى التالت: التكتيكات", en: "Level 3: tactics" },
    goal: {
      "ar-EG": "الشوكة والتثبيت والسيخ والكشف وكش المات في الصف الأخير. تخرج بتشوف الخطة قبل ما تلعبها.",
      en: "Forks, pins, skewers, discoveries and mate on the back row. You leave seeing the idea before you play it.",
    },
  },
  {
    id: "advanced",
    icon: "\u265B",
    title: { "ar-EG": "المستوى الرابع: التضحية والنهايات والخطة", en: "Level 4: sacrifice, endings and planning" },
    goal: {
      "ar-EG": "تضحي عشان تكسب، وتكسب النهايات البسيطة، وتحط خطة لقطعك. تخرج بتلعب بهدف مش بس بتبص على نقلة واحدة.",
      en: "Sacrifice to win, win the simple endings, and give your pieces a plan. You leave playing with a goal, not only looking one move ahead.",
    },
  },
  {
    id: "expert",
    icon: "\u265A",
    title: { "ar-EG": "المستوى الخامس: الخبير", en: "Level 5: expert" },
    goal: {
      "ar-EG": "تحليل لعبتك، والمواجهة، وتحسب بدقة قبل ما تلعب. تخرج بتفكر زي لاعب متمرس.",
      en: "Analysing your own games, the opposition, and calculating carefully before you play. You leave thinking like an experienced player.",
    },
  },
];

export type LessonPractice = {
  fen: string;
  /** Every accepted answer, in SAN. */
  solutions: string[];
  prompt: Localized;
  hint: Localized;
  /** What the move should achieve, checked by the tests. */
  expect: "check" | "mate" | "any" | "promotion" | "enpassant" | "pin" | "approach" | "openfile" | "castle" | "sacrifice" | "opposition" | "mate2" | "defend" | "safecapture";
  /** For expect: "pin", the square of the piece that must be left with no legal move. */
  pins?: string;
  /** For expect: "approach", the square the king must move closer to. */
  target?: string;
  /** A square drawn on the board as the goal, for the first lessons where the move is shown rather than described. */
  mark?: string;
  /** One line on what the right move gained, shown when the learner finds it. */
  gain?: Localized;
  /** Why the move the learner played does not do this lesson's job, in one short sentence. */
  why?: Localized;
  /**
   * A tempting wrong move the position actually punishes. The player's move is shown, then the
   * opponent's answer is played on the board and `cost` says in one sentence what it lost.
   * `reply` is omitted only when the punishment is that there is no reply at all (stalemate).
   */
  trap?: { move: string; reply?: string; cost: Localized; soft?: boolean };
};

export type Lesson = {
  id: string;
  level: LevelId;
  index: string;
  icon: string;
  title: Localized;
  goal: Localized;
  /** One line for the card: what the learner can do after this lesson, in plain words. */
  can: Localized;
  /** How long the lesson takes, in minutes. A whole number; the card renders it with Latin digits. */
  minutes: number;
  points: Record<Locale, string[]>;
  practice: LessonPractice;
  /** When set, the lesson offers a button that opens the named page. */
  cta?: "coach";
};

/** Level 1 starts from zero: the board, then one piece per lesson, each with a tiny practice on the board. */

/** Level 1: the board and the pieces, in the order the academy teaches it (see src/content/paths.ts). */
const beginnerLessons: Lesson[] = [
  {
    id: "board",
    level: "beginner",
    index: "01",
    icon: "▦",
    title: { "ar-EG": "الرقعة والمربعات", en: "The board and its squares" },
    goal: {
      "ar-EG": "تتعرف على الرقعة وإزاي كل مربع له اسم.",
      en: "Get to know the board and how every square has a name.",
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتعرف أسماء المربعات وتحرّك الملك على الرقعة", en: "Name the squares and move the king on the board" },
    minutes: 4,
    points: {
      "ar-EG": [
        "الشطرنج لعبة بين لاعبين على رقعة فيها 64 مربع، فاتح وغامق بالتبادل.",
        "كل لاعب معاه 16 قطعة. الأبيض بيبدأ دايمًا من تحت، والأسود من فوق.",
        "الحروف تحت الرقعة والأرقام على جنبها هما اللي بيسمّوا المربعات. المربع e2 هو تقاطع الحرف e مع الرقم 2. متحتاجش تحفظهم دلوقتي.",
        "كل لاعب بيلعب نقلة واحدة في دوره، وبالتناوب. الأبيض بيبدأ.",
      ],
      en: [
        "Chess is a game for two players on a board of 64 squares, light and dark in turn.",
        "Each player has 16 pieces. White always starts at the bottom and Black at the top.",
        "The letters under the board and the numbers beside it name the squares. e2 is where letter e meets number 2. You do not need to memorise them yet.",
        "Each player makes one move per turn, taking turns. White goes first.",
      ],
    },
    practice: {
      fen: "7k/7p/8/8/8/8/8/4K3 w - - 0 1",
      solutions: ["Kd2"],
      prompt: {
        "ar-EG": "الملك على e1. حرّكه لمربع d2. اسم المربع هو حرف العمود ورقم الصف، ومفيش مربع أخضر يساعدك.",
        en: "The king is on e1. Move it to d2. A square's name is its file letter and its rank number, and no green square is there to help.",
      },
      hint: {
        "ar-EG": "عمود d هو رابع عمود من الشمال، وصف 2 هو الصف اللي جنبك. اضغط على الملك وبعدين على المربع.",
        en: "The d file is the fourth from the left and rank 2 is the row nearest you. Tap the king, then the square.",
      },
      expect: "any",
      gain: { "ar-EG": "الملك وقف على d2: عمود d مع صف 2. كده بقيت تقرا اسم أي مربع على الرقعة.", en: "The king stands on d2: the d file with rank 2. You can read the name of any square on the board now." },
      why: { "ar-EG": "المطلوب d2: عمود d مع صف 2. أي مربع تاني ليه حرف أو رقم مختلف.", en: "The task names d2: the d file with rank 2. Any other square has a different letter or number." },
    },
  },
  {
    id: "capture",
    level: "beginner",
    index: "02",
    icon: "✕",
    title: { "ar-EG": "الأكل", en: "Capturing" },
    goal: {
      "ar-EG": "تتعلم إزاي تاخد قطعة الخصم.",
      en: "Learn how to take an enemy piece.",
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتاخد قطعة الخصم من على الرقعة", en: "Take an enemy piece off the board" },
    minutes: 4,
    points: {
      "ar-EG": [
        "عشان تاخد قطعة الخصم، حرّك قطعتك على مربعها. القطعة المأخوذة بتتشال من الرقعة.",
        "كل قطعة بتاخد بنفس الطريقة اللي بتتحرك بيها، إلا البيدق: بيتحرك لقدام لكن بياخد بالقطري خطوة واحدة.",
        "مينفعش تاخد قطعة من لونك.",
        "الملك مبيتاخدش. اللعبة بتنتهي قبل كده بـ كش مات، وهنتعلمه في المستوى الجاي.",
      ],
      en: [
        "To take an enemy piece, move your piece onto its square. The captured piece leaves the board.",
        "Each piece takes the same way it moves, except the pawn: it moves forward but takes one step diagonally.",
        "You can never take a piece of your own colour.",
        "The king is never taken. The game ends earlier with checkmate, which we learn in the next level.",
      ],
    },
    practice: {
      fen: "6k1/8/2p5/3pp3/8/5N2/8/3RK3 w - - 0 1",
      solutions: ["Nxe5"],
      prompt: {
        "ar-EG": "قدامك بيدقين للأسود: واحد على d5 وواحد على e5. خد اللي محدش بيحميه.",
        en: "Black has two pawns you can take: one on d5 and one on e5. Take the one nothing defends.",
      },
      hint: {
        "ar-EG": "شوف مين بيحمي كل بيدق قبل ما تاخد. اللي وراه حامي هيكلفك أكتر من اللي هتكسبه.",
        en: "Check what guards each pawn before you take. The guarded one costs you more than it gives.",
      },
      expect: "any",
      gain: { "ar-EG": "خدت البيدق اللي محدش بيحميه، وسيبت اللي وراه حامي.", en: "You took the pawn nothing defended and left the guarded one alone." },
      why: { "ar-EG": "الأكل مش على أول قطعة تشوفها: البيدق اللي على d5 محمي، واللي على e5 محدش بيحميه.", en: "Capturing is not about the first piece you see: the pawn on d5 is guarded and the one on e5 is not." },
      trap: {
        move: "Rxd5",
        reply: "cxd5",
        cost: { "ar-EG": "البيدق على d5 محمي بالبيدق c6: cxd5 خد الرخ. البيدق اللي على e5 كان محدش بيحميه.", en: "The pawn on d5 is guarded by the c6 pawn: cxd5 took your rook. The pawn on e5 was the free one." },
      },
    },
  },
  {
    id: "rook",
    level: "beginner",
    index: "03",
    icon: "♖",
    title: { "ar-EG": "الرخ (القلعة)", en: "The rook" },
    goal: {
      "ar-EG": "تعرف الرخ وإزاي بيتحرك.",
      en: "Know the rook and how it moves.",
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتحرّك الرخ في الصف والعمود وتاخد بيه", en: "Move the rook along ranks and files, and take with it" },
    minutes: 5,
    points: {
      "ar-EG": [
        "الرخ شكله زي برج القلعة. بيبدأ في أركان الرقعة.",
        "بيتحرك في خط مستقيم: لقدام أو لورا أو يمين أو شمال، أي عدد من المربعات.",
        "مبيقدرش يقفز فوق قطعة. لو قطعة قدامه، بيقف قبلها.",
      ],
      en: [
        "The rook looks like a castle tower. It starts in the corners of the board.",
        "It moves in a straight line: forward, back, left or right, any number of squares.",
        "It cannot jump over a piece. If a piece is in the way, it stops before it.",
      ],
    },
    practice: {
      fen: "3r2k1/3p4/8/8/3R2p1/8/8/4K3 w - - 0 1",
      solutions: ["Rxg4"],
      prompt: {
        "ar-EG": "الرخ بيمشي في صف واحد. خد البيدق اللي محدش بيحميه.",
        en: "The rook travels along one rank. Take the pawn that nothing defends.",
      },
      hint: {
        "ar-EG": "البيدق اللي على d7 وراه رخ أسود على نفس العمود. البيدق اللي على g4 لوحده على نفس صفك.",
        en: "The pawn on d7 has a black rook behind it on the same file. The pawn on g4 stands alone on your rank.",
      },
      expect: "any",
      gain: { "ar-EG": "الرخ مشي على نفس الصف وخد البيدق اللي محدش بيحميه.", en: "The rook travelled along its own rank and took the pawn nothing defended." },
      why: { "ar-EG": "الرخ بيمشي في صف أو عمود واحد. البيدق اللي على d7 محمي بالرخ اللي وراه.", en: "A rook travels one rank or one file. The pawn on d7 is guarded by the rook behind it." },
      trap: {
        move: "Rxd7",
        reply: "Rxd7",
        cost: { "ar-EG": "البيدق على d7 كان محمي بالرخ اللي وراه: Rxd7 خد الرخ بتاعك.", en: "The pawn on d7 was guarded by the rook behind it: Rxd7 took your rook." },
      },
    },
  },
  {
    id: "bishop",
    level: "beginner",
    index: "04",
    icon: "♗",
    title: { "ar-EG": "الفيل", en: "The bishop" },
    goal: {
      "ar-EG": "تعرف الفيل وإنه بيمشي بالقطري.",
      en: "Know the bishop and that it moves diagonally.",
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتحرّك الفيل بالقطري على لونه", en: "Move the bishop diagonally on its colour" },
    minutes: 5,
    points: {
      "ar-EG": [
        "الفيل عليه شق من فوق، زي طاقية. بيبدأ جنب الملك والوزير.",
        "بيتحرك بالقطري بس، أي عدد من المربعات.",
        "بيفضل طول اللعبة على نفس لون المربعات اللي بدأ عليه: فاتحة أو غامقة.",
      ],
      en: [
        "The bishop has a slit at the top, like a hat. It starts beside the king and the queen.",
        "It moves only diagonally, any number of squares.",
        "It stays on the colour of square it started on for the whole game: light or dark.",
      ],
    },
    practice: {
      fen: "6k1/1p6/p7/5p2/8/3B4/8/4K3 w - - 0 1",
      solutions: ["Bxf5"],
      prompt: {
        "ar-EG": "الفيل بيمشي بالقطري. خد البيدق اللي محدش بيحميه.",
        en: "The bishop travels diagonally. Take the pawn that nothing defends.",
      },
      hint: {
        "ar-EG": "البيدق اللي على a6 محمي بالبيدق b7. البيدق اللي على f5 لوحده على نفس القطري.",
        en: "The pawn on a6 is guarded by the b7 pawn. The pawn on f5 stands alone on your diagonal.",
      },
      expect: "any",
      gain: { "ar-EG": "الفيل مشي بالقطري وخد البيدق اللي محدش بيحميه.", en: "The bishop travelled its diagonal and took the pawn nothing defended." },
      why: { "ar-EG": "الفيل بيمشي بالقطري بس. البيدق اللي على a6 محمي بالبيدق b7.", en: "A bishop only travels diagonals. The pawn on a6 is guarded by the b7 pawn." },
      trap: {
        move: "Bxa6",
        reply: "bxa6",
        cost: { "ar-EG": "البيدق على a6 محمي بالبيدق b7: bxa6 خد الفيل.", en: "The pawn on a6 is guarded by the b7 pawn: bxa6 took your bishop." },
      },
    },
  },
  {
    id: "queen",
    level: "beginner",
    index: "05",
    icon: "♕",
    title: { "ar-EG": "الوزير", en: "The queen" },
    goal: {
      "ar-EG": "تعرف الوزير: أقوى قطعة في اللعبة.",
      en: "Know the queen: the strongest piece in the game.",
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتحرّك الوزير في أي اتجاه على الرقعة", en: "Move the queen in any direction" },
    minutes: 5,
    points: {
      "ar-EG": [
        "الوزير عليه تاج. بيبدأ جنب الملك، على المربع بلونه.",
        "بيتحرك زي الرخ والفيل مع بعض: خط مستقيم أو قطري، أي عدد من المربعات.",
        "عشان كده هو أقوى قطعة. خد بالك عليه ومتخسروش بسهولة.",
      ],
      en: [
        "The queen wears a crown. It starts next to the king, on the square of its own colour.",
        "It moves like the rook and the bishop together: straight or diagonal, any number of squares.",
        "That is why it is the strongest piece. Look after it and do not lose it cheaply.",
      ],
    },
    practice: {
      fen: "3r2k1/3p4/1p6/8/3Q4/8/8/4K3 w - - 0 1",
      solutions: ["Qxb6"],
      prompt: {
        "ar-EG": "الوزير بيجمع حركة الرخ والفيل: صفوف وأعمدة وقطريات. خد البيدق اللي محدش بيحميه.",
        en: "The queen moves like the rook and the bishop together: ranks, files and diagonals. Take the pawn that nothing defends.",
      },
      hint: {
        "ar-EG": "البيدق اللي على d7 وراه رخ على d8. البيدق اللي على b6 على قطري الوزير ومحدش بيحميه.",
        en: "The pawn on d7 has a rook behind it on d8. The pawn on b6 sits on your diagonal with nothing guarding it.",
      },
      expect: "any",
      gain: { "ar-EG": "الوزير مشي بالقطري وخد البيدق اللي محدش بيحميه: بياخد زي الرخ وزي الفيل.", en: "The queen travelled a diagonal and took the pawn nothing defended: it captures like a rook and like a bishop." },
      why: { "ar-EG": "الوزير بيمشي في الصفوف والأعمدة والقطريات. البيدق اللي على d7 محمي بالرخ اللي على d8.", en: "The queen travels ranks, files and diagonals. The pawn on d7 is guarded by the rook on d8." },
      trap: {
        move: "Qxd7",
        reply: "Rxd7",
        cost: { "ar-EG": "البيدق على d7 محمي بالرخ على d8: Rxd7 خد الوزير. البيدق اللي على b6 كان محدش بيحميه.", en: "The pawn on d7 is guarded by the rook on d8: Rxd7 took your queen. The pawn on b6 was the free one." },
      },
    },
  },
  {
    id: "knight",
    level: "beginner",
    index: "06",
    icon: "♘",
    title: { "ar-EG": "الحصان", en: "The knight" },
    goal: {
      "ar-EG": "تعرف الحصان وحركته المختلفة.",
      en: "Know the knight and its different move.",
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتحرّك الحصان على شكل حرف L", en: "Move the knight in its L shape" },
    minutes: 6,
    points: {
      "ar-EG": [
        "الحصان شكله راس حصان.",
        "بيتحرك على شكل حرف L: مربعين في اتجاه ومربع في الاتجاه التاني.",
        "هو القطعة الوحيدة اللي بتقفز فوق القطع التانية.",
      ],
      en: [
        "The knight looks like a horse's head.",
        "It moves in an L shape: two squares one way and one square the other way.",
        "It is the only piece that can jump over other pieces.",
      ],
    },
    practice: {
      fen: "6k1/8/6p1/1pp1pp2/3N4/8/8/4K3 w - - 0 1",
      solutions: ["Nxb5"],
      prompt: {
        "ar-EG": "الحصان بينط بشكل L وبينط فوق القطع اللي حواليه. خد البيدق اللي محدش بيحميه.",
        en: "The knight jumps in an L and jumps over the pieces around it. Take the pawn that nothing defends.",
      },
      hint: {
        "ar-EG": "البيدق اللي على f5 وراه بيدق g6. اللي على b5 محدش بيحميه، والحصان يوصل له بالطنطنة من غير ما يتوقف.",
        en: "The pawn on f5 has the g6 pawn behind it. Nothing guards the pawn on b5, and the knight reaches it without stopping.",
      },
      expect: "any",
      gain: { "ar-EG": "الحصان نط بره الطوق وخد البيدق اللي محدش بيحميه.", en: "The knight jumped out of the ring and took the pawn nothing defended." },
      why: { "ar-EG": "الحصان بينط فوق القطع ومش بيمشي في خط مستقيم. البيدق اللي على f5 محمي بالبيدق g6.", en: "A knight jumps over pieces instead of travelling in a line. The pawn on f5 is guarded by the g6 pawn." },
      trap: {
        move: "Nxf5",
        reply: "gxf5",
        cost: { "ar-EG": "البيدق على f5 محمي بالبيدق g6: gxf5 خد الحصان. البيدق اللي على b5 كان محدش بيحميه.", en: "The pawn on f5 is guarded by the g6 pawn: gxf5 took your knight. The pawn on b5 was the free one." },
      },
    },
  },
  {
    id: "king",
    level: "beginner",
    index: "07",
    icon: "♔",
    title: { "ar-EG": "الملك", en: "The king" },
    goal: {
      "ar-EG": "تعرف الملك: أهم قطعة في اللعبة.",
      en: "Know the king: the most important piece.",
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتحرّك الملك مربع واحد وتعرف ليه هو أهم قطعة", en: "Move the king one square and see why it matters most" },
    minutes: 4,
    points: {
      "ar-EG": [
        "لو الملك اتحاصر وماقدرش ينقذ نفسه، اللعبة بتنتهي وبتخسر.",
        "بيتحرك خطوة واحدة بس، في أي اتجاه: لقدام أو لورا أو جنب أو بالقطري.",
        "مينفعش يروح مربع فيه خطر، يعني مربع قطعة الخصم بتهاجمه.",
      ],
      en: [
        "If the king is trapped and cannot be saved, the game ends and you lose.",
        "It moves only one step, in any direction: forward, back, sideways or diagonally.",
        "It can never go to a square in danger, one that an enemy piece attacks.",
      ],
    },
    practice: {
      fen: "6k1/8/8/P7/8/4K3/4p3/8 w - - 0 1",
      solutions: ["Kxe2"],
      prompt: {
        "ar-EG": "الملك بيمشي مربع واحد. البيدق الأسود على e2 على بعد نقلة من الترقية، والملك جنبه. خده.",
        en: "The king moves one square. The black pawn on e2 is one move from promoting and the king is next to it. Take it.",
      },
      hint: {
        "ar-EG": "الملك على e3 والبيدق على e2: مربع واحد بينهم. لو سيبته هيبقي وزير.",
        en: "The king is on e3 and the pawn on e2: one square apart. Leave it and it becomes a queen.",
      },
      expect: "any",
      gain: { "ar-EG": "الملك مشي مربع واحد وخد البيدق قبل ما يترقى.", en: "The king moved one square and took the pawn before it could promote." },
      why: { "ar-EG": "البيدق اللي على e2 كان على بعد نقلة من الترقية. الملك بيمشي مربع واحد، فالمربع اللي جنبه هو اللي بيوصله.", en: "The pawn on e2 was one move from promoting. The king moves one square, so the square next to it is the one that saves you." },
      trap: {
        move: "Kd3",
        reply: "e1=Q",
        soft: true,
        cost: { "ar-EG": "سيبت البيدق على e2 يترقى: e1=Q. بقى وزير وانت واقف جنبه.", en: "You left the pawn on e2 to promote: e1=Q. It became a queen while you stood next to it." },
      },
    },
  },
  {
    id: "pawn",
    level: "beginner",
    index: "08",
    icon: "♙",
    title: { "ar-EG": "البيدق", en: "The pawn" },
    goal: {
      "ar-EG": "تعرف البيدق: أصغر قطعة وأكتر قطعة عندك.",
      en: "Know the pawn: the smallest piece and the one you have most of.",
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتحرّك البيدق لقدام وتاخد بيه بالقطري", en: "Push a pawn forward and take with it diagonally" },
    minutes: 6,
    points: {
      "ar-EG": [
        "عندك 8 بيادق، في الصف التاني قدام باقي القطع. البيدق أصغر قطعة.",
        "البيدق بيمشي لقدام بس، خطوة واحدة. أول مرة بيتحرك فيها يقدر يمشي خطوتين لو حب.",
        "البيدق مبيرجعش لورا أبدًا.",
        "ولو وصل لآخر الرقعة بيتحول لقطعة أقوى. هنتعلم ده بعدين.",
      ],
      en: [
        "You have 8 pawns, in the second row in front of the other pieces. The pawn is the smallest piece.",
        "A pawn moves forward only, one step. On its very first move it may go two steps if you like.",
        "A pawn never moves backward.",
        "If it reaches the far end of the board it turns into a stronger piece. We will learn that later.",
      ],
    },
    practice: {
      fen: "6k1/8/6p1/3p1p2/4P3/8/8/4K3 w - - 0 1",
      solutions: ["exd5"],
      prompt: {
        "ar-EG": "البيدق بيمشي لقدام وبياكل بالقطري. قدامك بيدقين تقدر تاكلهم، واحد على d5 وواحد على f5. خد اللي محدش بيحميه.",
        en: "A pawn walks forward and captures diagonally. Two pawns are there to take, one on d5 and one on f5. Take the one nothing defends.",
      },
      hint: {
        "ar-EG": "شوف مين بيحمي كل بيدق قبل ما تاكل. البيدق اللي على f5 وراه بيدق g6.",
        en: "Check what guards each pawn before you take. The pawn on f5 has the g6 pawn behind it.",
      },
      expect: "any",
      gain: { "ar-EG": "البيدق مشي بالقطري وخد البيدق اللي محدش بيحميه.", en: "The pawn captured diagonally and took the pawn nothing defended." },
      why: { "ar-EG": "البيدق بياكل بالقطري بس. البيدق اللي على f5 محمي بالبيدق g6، واللي على d5 محدش بيحميه.", en: "A pawn only captures diagonally. The pawn on f5 is guarded by the g6 pawn and the one on d5 is not." },
      trap: {
        move: "exf5",
        reply: "gxf5",
        soft: true,
        cost: { "ar-EG": "البيدق على f5 محمي بالبيدق g6: gxf5 خد البيدق. اللي على d5 كان محدش بيحميه.", en: "The pawn on f5 is guarded by the g6 pawn: gxf5 took your pawn. The one on d5 was free." },
      },
    },
  },
];

/** Level 2: the rules of the game, in the order the academy teaches it (see src/content/paths.ts). */
const rulesLessons: Lesson[] = [
  {
    id: "check",
    level: "rules",
    index: "09",
    icon: "\u2654",
    title: { "ar-EG": "الكش والكش مات", en: "Check and checkmate" },
    goal: {
      "ar-EG": "تفرّق بين الكش والكش مات، وتعرف الردود الثلاثة على الكش.",
      en: "Tell check apart from checkmate, and know the three answers to a check.",
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتشوف الكش وتلاقي الرد المناسب عليه", en: "Spot a check and answer it" },
    minutes: 6,
    points: {
      "ar-EG": [
        "الكش معناه إن ملكك مهدد، ولازم ترد عليه في نفس النقلة.",
        "فيه ثلاث ردود بس: حرّك الملك، خد القطعة اللي بتكش، أو حط قطعة بينهم.",
        "مش كل كش كش مات. الكش مات لما مفيش أي رد من الثلاثة.",
        "لما تكش، بص الأول: ملك الخصم بيروح فين؟",
      ],
      en: [
        "A check means your king is attacked and you must answer it on that move.",
        "There are only three answers: move the king, take the checking piece, or block the line.",
        "Not every check is mate. Mate is when none of those three answers exist.",
        "When you give a check, look first at where the enemy king can go.",
      ],
    },
    practice: {
      fen: "4k3/8/8/8/8/8/8/R6K w - - 0 1",
      solutions: ["Ra8+"],
      prompt: {
        "ar-EG": "دور الأبيض. كش الملك من غير ما تحبسه.",
        en: "White to move. Check the king without trapping it.",
      },
      hint: {
        "ar-EG": "الرخ على a1، والصف الثامن فاضي تمامًا.",
        en: "The rook is on a1, and the whole eighth rank is empty.",
      },
      expect: "check",
      gain: { "ar-EG": "كش من على نفس الصف: الملك لازم يتحرك، أو تحط قطعة في النص، أو تاخد الرخ.", en: "A check along the rank: the king must move, a piece must block, or the rook must be taken." },
      why: { "ar-EG": "النقلة دي مش كش: الرخ لازم يقف على صف الملك (الصف التامن) عشان يهدده.", en: "That move is not a check: the rook has to stand on the king's rank, the eighth, to threaten it." },
    },
  },
  {
    id: "mate",
    level: "rules",
    index: "10",
    icon: "♖",
    title: { "ar-EG": "الكش مات في نقلة", en: "Mate in one" },
    goal: {
      "ar-EG": "تشوف الكش مات قبل ما تلعبه، وتعرف ليه الملك مش لاقي مكان.",
      en: "See a mate before you play it, and know why the king has nowhere to go.",
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتدّي كش مات في نقلة واحدة", en: "Play checkmate in one move" },
    minutes: 6,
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
      gain: { "ar-EG": "الملك محبوس ورا بيادقه، والرخ على الصف التامن سدّ كل مربعات الهروب: كش مات.", en: "The king was boxed in by its own pawns, and the rook on the eighth took every escape square: mate." },
      why: { "ar-EG": "النقلة دي سابت للملك مربع يهرب منه. المات محتاج الرخ على الصف التامن.", en: "That move left the king a square to run to. The mate needs the rook on the eighth rank." },
    },
  },
  {
    id: "stalemate",
    level: "rules",
    index: "11",
    icon: "♔",
    title: { "ar-EG": "الخنق: لما اللعبة تتعادل", en: "Stalemate: when the game is a draw" },
    goal: { "ar-EG": "تعرف إن الملك اللي مالوش نقلة ومش في كش معناه تعادل، مش فوز.", en: "Know that a king with no move who is not in check means a draw, not a win." },
    points: {
      "ar-EG": [
        "الخنق إن دور لاعب وهو مش في كش، ومفيش أي قطعة عنده تقدر تتحرك.",
        "في الحالة دي اللعبة تتعادل فورًا، حتى لو انت كسبان بقطع كتير.",
        "أكتر غلطة للمبتدئين: يحاصروا الملك من كل ناحية من غير ما يكشوا.",
        "قبل ما تلعب، اسأل: الملك ده لسه عنده مربع يمشي له؟ ولا ده كش مات؟",
      ],
      en: [
        "Stalemate is when it is a player's turn, he is not in check, and none of his pieces can move.",
        "The game is a draw at once, even if you have many more pieces.",
        "The most common beginner mistake: boxing the king in from every side without giving check.",
        "Before you move, ask: does that king still have a square to go to? Or is this checkmate?",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتفرّق بين التعادل والفوز لما الملك يتقفل", en: "Tell a draw from a win when the king is stuck" },
    minutes: 5,
    practice: {
      fen: "7k/8/5K2/8/8/8/8/6Q1 w - - 0 1",
      solutions: ["Qg7#"],
      prompt: { "ar-EG": "دور الأبيض. اعمل كش مات، وخلي بالك: لو حبست الملك من غير كش تبقى تعادل.", en: "White to move. Give checkmate, and be careful: boxing the king in without check is a draw." },
      hint: { "ar-EG": "الملكة تقرب جنب ملكك عشان تتحمى وهي بتكش.", en: "The queen comes next to your king, so it is protected while it gives check." },
      expect: "mate",
      gain: { "ar-EG": "كش ومفيش مربع للملك: كش مات، مش تعادل.", en: "Check with no square for the king: mate, not a draw." },
      why: { "ar-EG": "لو حبست الملك من غير كش تبقى تعادل، مش فوز.", en: "Boxing the king in without check is a draw, not a win." },
      trap: {
        move: "Qg6",
        cost: { "ar-EG": "الملك مش في كش ومالوش نقلة: ده تعادل. الفرصة دي كانت فوز.", en: "The king is not in check and has no move: that is a draw. That chance was a win." },
      },
    },
  },
  {
    id: "promotion",
    level: "rules",
    index: "12",
    icon: "\u2659",
    title: { "ar-EG": "الترقية", en: "Promotion" },
    goal: {
      "ar-EG": "توصل بيدقك للصف الأخير وتحوّله لملكة.",
      en: "Walk a pawn to the last rank and turn it into a queen.",
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتوصل بالبيدق لآخر صف وتبدّله بملكة", en: "Walk a pawn to the last rank and promote it" },
    minutes: 5,
    points: {
      "ar-EG": [
        "أي بيدق يوصل للصف الأخير بيتحوّل لأي قطعة تختارها، إلا الملك.",
        "الملكة أقوى اختيار في أغلب الحالات.",
        "أحيانًا الحصان يبقى أنسب، لأنه بيتحرك حركة مختلفة عن الباقي.",
        "بيدق قرّب من آخر الرقعة قيمته أكبر من بيدق عادي بكتير.",
      ],
      en: [
        "A pawn that reaches the last rank becomes any piece you choose, except a king.",
        "The queen is the strongest choice almost every time.",
        "A knight is sometimes better when you need a check or a fork.",
        "A pawn on the seventh rank is worth far more than an ordinary pawn.",
      ],
    },
    practice: {
      fen: "k7/4P3/8/8/8/8/8/4K3 w - - 0 1",
      solutions: ["e8=Q+"],
      prompt: {
        "ar-EG": "دور الأبيض. البيدق على e7 على بعد خطوة من الترقية. رقّيه لملكة.",
        en: "White to move. The pawn on e7 is one step from promoting. Promote it to a queen.",
      },
      hint: {
        "ar-EG": "قدّم البيدق للصف الثامن واختار الملكة.",
        en: "Push the pawn to the eighth rank and choose the queen.",
      },
      expect: "promotion",
      gain: { "ar-EG": "البيدق وصل آخر صف وبقى ملكة، والملك بقى في كش كمان.", en: "The pawn reached the last rank and became a queen, and the king is in check as well." },
      why: { "ar-EG": "البيدق لازم يوصل آخر صف ويتحوّل لملكة. أي نقلة تانية بتضيع الفرصة.", en: "The pawn has to reach the last rank and promote. Any other move throws that chance away." },
    },
  },
  {
    id: "enpassant",
    level: "rules",
    index: "13",
    icon: "\u265F",
    title: { "ar-EG": "الأخذ بالتجاوز", en: "En passant" },
    goal: {
      "ar-EG": "تاخد بيدق عدا جنب بيدقك بنقلتين في نقلة واحدة.",
      en: "Capture a pawn that slipped past yours in one move.",
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتاخد بيدق عدا جنب بيدقك", en: "Take a pawn that runs past yours" },
    minutes: 5,
    points: {
      "ar-EG": [
        "لما بيدق الخصم يتحرك نقلتين ويقف جنب بيدقك، تقدر تاخده كأنه كان نقلة واحدة.",
        "الفرصة بتدوم نقلة واحدة بس، وبعدها بتروح.",
        "بتتنفذ على المربع اللي البيدق عدّاه، مش على مربع البيدق نفسه.",
        "دي قاعدة استثنائية، ومش كل اللاعبين بيشوفوها.",
      ],
      en: [
        "When an enemy pawn moves two squares and lands beside yours, you may take it as if it had moved one.",
        "The chance lasts for one move only, then it is gone.",
        "You capture on the square the pawn passed over, not on the pawn itself.",
        "It is an exception to the normal rules, and players miss it all the time.",
      ],
    },
    practice: {
      fen: "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1",
      solutions: ["exd6"],
      prompt: {
        "ar-EG": "دور الأبيض. بيدق الأسود عدّى جنب بيدقك. خده بالتجاوز.",
        en: "White to move. The black pawn has just run past yours. Take it en passant.",
      },
      hint: {
        "ar-EG": "البيدق الأبيض على e5 بيتحرك قطري لمربع فاضي: d6.",
        en: "The white pawn on e5 steps diagonally to an empty square: d6.",
      },
      expect: "enpassant",
      gain: { "ar-EG": "خدت البيدق اللي عدّى جنبك، وبيدقك وقف على d6 وراه.", en: "You took the pawn that slipped past yours, and your pawn landed on d6 behind it." },
      why: { "ar-EG": "الأخذ بالتجاوز بيحصل في النقلة اللي بعد ما بيدق الخصم يعدّي مربعين جنب بيدقك، وبعدها مش ينفع.", en: "Taking in passing only works on the move right after an enemy pawn runs two squares past yours. After that it is gone." },
    },
  },
  {
    id: "castling",
    level: "rules",
    index: "14",
    icon: "♖",
    title: { "ar-EG": "التبييت: الملك والرخ مع بعض", en: "Castling: the king and rook together" },
    goal: { "ar-EG": "تحط ملكك في أمان وتطلع الرخ للعب في نقلة واحدة.", en: "Tuck your king away and bring your rook into play in one move." },
    points: {
      "ar-EG": [
        "التبييت نقلة واحدة بتحرك الملك والرخ مع بعض.",
        "الملك بيتحرك خطوتين ناحية الرخ، والرخ بيقفز من فوقه ويقف جنبه.",
        "ينفع بس لو الملك والرخ لسه ما اتحركوش، ومفيش قطع بينهم.",
        "ميتبيتش لو الملك في كش، أو بيعدي على مربع عليه هجوم.",
      ],
      en: [
        "Castling is one move that moves the king and a rook together.",
        "The king steps two squares toward the rook, and the rook jumps over it to stand beside it.",
        "It only works if neither the king nor that rook has moved, and nothing stands between them.",
        "You cannot castle out of check, or through a square that is under attack.",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتبيّت ملكك وتطلّع الرخ في نقلة واحدة", en: "Castle to safety and bring the rook out in one move" },
    minutes: 5,
    practice: {
      fen: "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 1",
      solutions: ["O-O"],
      prompt: { "ar-EG": "دور الأبيض. بيّت الملك ناحية الرخ اللي على اليمين (التبييت القصير).", en: "White to move. Castle the king toward the rook on the right (short castling)." },
      hint: { "ar-EG": "حرّك الملك خطوتين ناحية اليمين. الرخ هيتحرك لوحده.", en: "Move the king two squares to the right. The rook moves by itself." },
      expect: "castle",
      gain: { "ar-EG": "التبييت القصير: الملك اتحرك خطوتين والرخ عدّى جنبه، كله في نقلة واحدة.", en: "Short castling: the king went two squares and the rook jumped beside it, all in one move." },
      why: { "ar-EG": "النقلة دي مش تبييت. التبييت محتاج المربعات بين الملك والرخ فاضية، ومفيش كش على الملك.", en: "That move is not castling. Castling needs the squares between the king and the rook empty, and no check on the king." },
      trap: {
        move: "Bf4",
        reply: "exf4",
        cost: { "ar-EG": "الفيل على f4 مش محمي وقدام بيدق e5: exf4 خده، وخسرت فيل.", en: "The bishop on f4 had nothing defending it and stood in front of the e5 pawn: exf4 took it, and you lost a bishop." },
      },
    },
  },
  {
    id: "castlelong",
    level: "rules",
    index: "15",
    icon: "♖",
    title: { "ar-EG": "التبييت الطويل", en: "Long castling" },
    goal: { "ar-EG": "تبيّت ناحية الرخ البعيد، والملك بيتحرك خطوتين برضه.", en: "Castle toward the far rook, where the king also moves two squares." },
    points: {
      "ar-EG": [
        "فيه تبييت قصير ناحية الرخ القريب، وتبييت طويل ناحية الرخ البعيد.",
        "في الطويل الملك بيتحرك خطوتين ناحية الشمال، والرخ يقفز جنبه.",
        "لازم المربعات اللي بين الملك والرخ تكون فاضية.",
        "القواعد زي القصير: لا ملك اتحرك، ولا رخ اتحرك، ولا كش.",
      ],
      en: [
        "There is short castling toward the near rook and long castling toward the far rook.",
        "In long castling the king moves two squares to the left and the rook jumps beside it.",
        "Every square between the king and the rook must be empty.",
        "The rules are the same as short castling: neither the king nor the rook has moved, and no check.",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتبيّت ناحية الرخ البعيد", en: "Castle on the far side of the board" },
    minutes: 5,
    practice: {
      fen: "r1bqkb1r/pp3ppp/2nppn2/6B1/3NP3/2N5/PPPQ1PPP/R3KB1R w KQkq - 0 1",
      solutions: ["O-O-O"],
      prompt: { "ar-EG": "دور الأبيض. بيّت ناحية الرخ اللي على الشمال (التبييت الطويل).", en: "White to move. Castle toward the rook on the left (long castling)." },
      hint: { "ar-EG": "حرّك الملك خطوتين ناحية الشمال.", en: "Move the king two squares to the left." },
      expect: "castle",
      gain: { "ar-EG": "التبييت الطويل: الملك وقف على c1 والرخ طلع على d1 في نقلة واحدة.", en: "Long castling: the king landed on c1 and the rook came out to d1 in one move." },
      why: { "ar-EG": "التبييت الطويل محتاج المربعات b1 و c1 و d1 فاضية ومفيش كش على الملك.", en: "Long castling needs b1, c1 and d1 empty, and no check on the king." },
    },
  },
  {
    id: "opening",
    level: "rules",
    index: "16",
    icon: "♙",
    title: { "ar-EG": "أول ست نقلات", en: "The first six moves" },
    goal: {
      "ar-EG": "تطلع قطعك، تأمّن ملكك، وتوصل لموقف مريح من غير مغامرات.",
      en: "Get your pieces out, keep the king safe, and reach a comfortable position without adventures.",
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتفتح لعبتك وتأمّن ملكك في أول ست نقلات", en: "Open the game and keep your king safe in six moves" },
    minutes: 8,
    points: {
      "ar-EG": [
        "ابدأ بتحريك بيدق من اللي في النص قدام الملك أو الملكة، عشان يفتح طريق الفيل والملكة.",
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
        "ar-EG": "دور الأبيض. قدامك طريقتين تطلّع بيهم قطعة: الفيل على f4، أو التبييت. إيه اللي بيعمله لاعب فاهم الفتحة؟",
        en: "White to move. Two ways to get a piece working: the bishop out to f4, or castling. Which one does a player who understands the opening choose?",
      },
      hint: {
        "ar-EG": "الملك والفيل لسه في مكانهم الأصلي. فيه نقلة واحدة بتنقل الاتنين بأمان.",
        en: "The king and a bishop are still on their starting squares. One move puts both somewhere safer.",
      },
      expect: "any",
      gain: { "ar-EG": "التبييت حمى الملك وطلّع الرخ في نقلة واحدة: دي أول حاجة تظبطها في الفتحة.", en: "Castling hid the king and brought the rook out in one move: the first thing to fix in an opening." },
      why: { "ar-EG": "النقلة دي مش بتأمّن الملك. في الفتحة: طلّع القطع، وبعدين بيّت.", en: "That move does not make the king safe. In an opening: get the pieces out, then castle." },
      trap: {
        move: "Bf4",
        reply: "exf4",
        cost: { "ar-EG": "الفيل على f4 واقف قدام بيدق e5 ومحدش بيحميه: exf4 خده. الملك فضل في النص وانت خسرت فيل.", en: "The bishop on f4 stood in front of the e5 pawn with nothing defending it: exf4 took it. Your king stayed in the middle and you lost a bishop." },
      },
    },
  },
  {
    id: "values",
    level: "rules",
    index: "17",
    icon: "♗",
    title: { "ar-EG": "قيمة القطع", en: "What the pieces are worth" },
    goal: {
      "ar-EG": "تعرف امتى تاخد قطعة وامتى تسيبها، وليه البيدق مش زي الملكة.",
      en: "Know when to trade and when to hold, and why a pawn is not a queen.",
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتعرف قيمة كل قطعة وامتى تبدّل", en: "Learn what each piece is worth and when to trade" },
    minutes: 6,
    points: {
      "ar-EG": [
        "البيدق 1، الحصان والفيل 3، الرخ 5، الملكة 9.",
        "التبادل (تاخد قطعة وهو ياخد قطعة) مفيد لما تكون كسبت قطع أكتر منه.",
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
      fen: "6k1/8/4p3/3r4/8/2N5/8/3RK3 w - - 0 1",
      solutions: ["Nxd5"],
      prompt: {
        "ar-EG": "دور الأبيض. الرخ الأسود على d5 تقدر تاخده بحصانك أو برخك. مين القطعة اللي تاخد بيها؟",
        en: "White to move. The black rook on d5 can be taken by your knight or by your rook. Which piece should make the capture?",
      },
      hint: {
        "ar-EG": "الرخ اللي على d5 محمي بالبيدق e6، فالقطعة اللي بتاخد بيه هي اللي بتخسّرها.",
        en: "The rook on d5 is guarded by the e6 pawn, so the piece you capture with is the piece you lose.",
      },
      expect: "any",
      gain: { "ar-EG": "خدت الرخ بحصانك: دفعت 3 وخدت 5. الحصان أرخص من الرخ، فده مكسب.", en: "You took the rook with your knight: you paid 3 and got 5. The knight is cheaper than the rook, so that is a gain." },
      why: { "ar-EG": "الرخ اللي على d5 محمي بالبيدق e6، فلازم تاخده بأرخص قطعة عندك. الحصان بـ3 والرخ بـ5.", en: "The rook on d5 is guarded by the e6 pawn, so you take it with your cheapest piece. The knight is worth 3 and the rook 5." },
      trap: {
        move: "Rxd5",
        reply: "exd5",
        soft: true,
        cost: { "ar-EG": "خدت الرخ بالرخ: exd5، فبقى 5 مقابل 5 بدل ما الحصان ياخده ويبقى 3 مقابل 5. الأرخص هو اللي بياخد الأغلى.", en: "You took the rook with your rook: exd5, so it was 5 for 5 instead of the knight's 3 for 5. The cheaper piece takes the more valuable one." },
      },
    },
  },
];

/** Level 3: tactics, in the order the academy teaches it (see src/content/paths.ts). */
const intermediateLessons: Lesson[] = [
  {
    id: "skewer",
    level: "intermediate",
    index: "18",
    icon: "♖",
    title: { "ar-EG": "السيخ: الكبيرة الأول", en: "The skewer: the big piece first" },
    goal: { "ar-EG": "تهاجم قطعة كبيرة، ولما تهرب تاخد اللي وراها.", en: "Attack a big piece, and when it runs away, take the one behind it." },
    points: {
      "ar-EG": [
        "السيخ عكس التثبيت: القطعة الأهم هي اللي قدام.",
        "لما الملك يتكش لازم يتحرك، وبعدها تاخد القطعة اللي كانت وراه.",
        "الرخ والفيل والوزير بيعملوا سيخ لأنهم بيمشوا على خطوط طويلة.",
        "دور على قطعتين على نفس الخط، والكبيرة قدام.",
      ],
      en: [
        "A skewer is the opposite of a pin: the more valuable piece stands in front.",
        "When the king is in check it must move, and then you take the piece that was behind it.",
        "Rooks, bishops and queens skewer because they move along long lines.",
        "Look for two pieces on the same line, with the bigger one in front.",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتشوك قطعتين وتكسب اللي وراها", en: "Skewer two pieces and win the one behind" },
    minutes: 6,
    practice: {
      fen: "3r4/8/8/8/3k4/8/8/R5K1 w - - 0 1",
      solutions: ["Rd1+"],
      prompt: { "ar-EG": "دور الأبيض. الملك الأسود والرخ الأسود على نفس العمود. اعمل كش من تحت.", en: "White to move. The black king and black rook share a file. Give check from below." },
      hint: { "ar-EG": "الرخ الأبيض ينزل على عمود d. الملك لازم يتحرك والرخ وراه يتاخد.", en: "The white rook goes to the d-file. The king must move and the rook behind it falls." },
      expect: "check",
      gain: { "ar-EG": "كش من تحت: الملك لازم يتحرك، والرخ اللي وراه بقى مكشوف.", en: "A check from below: the king has to move, and the rook behind it is left hanging." },
      why: { "ar-EG": "المطلوب كش على العمود اللي فيه الملك والرخ: الرخ ينزل لـ d1، مش يطلع.", en: "This needs a check on the file that holds the king and the rook: the rook comes down to d1, not up the board." },
      trap: {
        move: "Ra8",
        reply: "Rxa8",
        cost: { "ar-EG": "الرخ طلع لـ a8 بدل ما يعمل كش: الرخ الأسود خده على طول.", en: "The rook went up to a8 instead of giving check: the black rook took it straight away." },
      },
    },
  },
  {
    id: "backrank",
    level: "intermediate",
    index: "19",
    icon: "♖",
    title: { "ar-EG": "كش مات في الصف الأخير", en: "Mate on the back row" },
    goal: { "ar-EG": "تعمل كش مات على ملك محبوس ورا بيادقه.", en: "Checkmate a king trapped behind its own pawns." },
    points: {
      "ar-EG": [
        "الملك لما يفضل في الصف الأخير وبيادقه قدامه، مبيلاقيش مربع يهرب له.",
        "رخ واحد على الصف الأخير كفاية يعمل كش مات.",
        "اللي بيدافع بيعمل 'شباك' للملك: بيحرك بيدق قدامه عشان يطلع له مربع.",
        "اسأل نفسك: ملك الخصم عنده مربع يهرب له ولا لأ؟",
      ],
      en: [
        "A king that stays on the back row behind its own pawns has no square to run to.",
        "One rook on the back row is enough to give mate.",
        "The defender makes a little window: one pawn move gives the king a square.",
        "Ask yourself: does the enemy king have a square to run to?",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتعمل مات على ملك محبوس ورا بيادقه", en: "Mate a king trapped behind its own pawns" },
    minutes: 6,
    practice: {
      fen: "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1",
      solutions: ["Rd8#"],
      prompt: { "ar-EG": "دور الأبيض. ملك الأسود محبوس ورا بيادقه. اعمل كش مات.", en: "White to move. The black king is shut in behind its pawns. Give checkmate." },
      hint: { "ar-EG": "الرخ ينزل على آخر صف عند عمود d.", en: "The rook goes to the last row, on the d-file." },
      expect: "mate",
      gain: { "ar-EG": "الرخ على الصف التامن: الملك محبوس ورا بيادقه ومفيش مربع يهرب منه.", en: "The rook on the eighth rank: the king is boxed in by its own pawns with no square to run to." },
      why: { "ar-EG": "ملك الخصم ورا بيادقه، فالصف التامن هو اللي بيقفل عليه. أي نقلة تانية بتديه فرصة.", en: "The enemy king sits behind its own pawns, so the eighth rank is what closes it in. Any other move gives it a way out." },
    },
  },
  {
    id: "ladder",
    level: "intermediate",
    index: "20",
    icon: "♖",
    title: { "ar-EG": "السلم: رخين يدفعوا الملك لآخر الرقعة", en: "The ladder: two rooks push the king to the edge" },
    goal: { "ar-EG": "تستخدم رخين عشان تقفل صف كامل وبعده تدّي كش مات.", en: "Use two rooks to close off a whole row, then give checkmate." },
    points: {
      "ar-EG": [
        "رخ واحد يقفل صف كامل، فالملك مبيقدرش يعدي.",
        "الرخ التاني يدّي الكش على آخر صف لما الملك يكون محبوس.",
        "كل نقلة بتدفع الملك خطوة لحد الحافة، زي ما بتطلع سلم.",
        "حرّك رخ واحد بس في كل نقلة، والتاني يفضل حاميه.",
      ],
      en: [
        "One rook closes off a whole row, so the king cannot cross it.",
        "The other rook gives check on the last row once the king is trapped.",
        "Each move pushes the king one step toward the edge, like climbing a ladder.",
        "Move only one rook at a time, and keep the other protecting it.",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتعمل مات بالرخين نقلة ورا نقلة", en: "Mate with two rooks, one step at a time" },
    minutes: 7,
    practice: {
      fen: "7k/8/8/8/8/8/R7/1R5K w - - 0 1",
      solutions: ["Rb7", "Ra7", "Rg1"],
      prompt: { "ar-EG": "دور الأبيض. حط رخ على الصف قبل الأخير عشان الملك ميعدّيش. بعدها الرخ التاني هيدّي كش مات.", en: "White to move. Put a rook on the second-to-last row so the king cannot cross. After that the other rook gives mate." },
      hint: { "ar-EG": "الرخ اللي تحت يطلع للصف السابع.", en: "The bottom rook goes up to the seventh row." },
      expect: "mate2",
      gain: { "ar-EG": "الرخ طلع للصف السابع: الملك مقفول ومش هيعدّي، والرخ التاني جاي يعمل كش مات.", en: "The rook climbed to the seventh rank: the king is cut off and cannot pass, and the other rook comes to mate." },
      why: { "ar-EG": "السلم محتاج رخ على الصف السابع يقفل على الملك، وبعدين الرخ التاني يطلع يعمل كش مات.", en: "The ladder needs one rook on the seventh to cut the king off, then the other rook comes up to mate." },
    },
  },
  {
    id: "luft",
    level: "intermediate",
    index: "21",
    icon: "♔",
    title: { "ar-EG": "اعمل شباك لملكك", en: "Make a window for your king" },
    goal: { "ar-EG": "تشوف تهديد كش مات على ملكك وتفتحله مربع يهرب له.", en: "See a mate threat against your king and open a square for it to run to." },
    points: {
      "ar-EG": [
        "قبل ما تهاجم، اسأل: الخصم بيهدد إيه؟",
        "ملك محبوس ورا بيادقه ممكن يتكش مات من رخ في الصف الأخير.",
        "حرّك بيدق واحد قدام الملك، فيطلع له مربع يمشي له.",
        "الشباك أرخص حماية من كش المات في الصف الأخير.",
      ],
      en: [
        "Before you attack, ask: what is the opponent threatening?",
        "A king shut in behind its pawns can be mated by a rook on the last row.",
        "Move one pawn in front of the king, and it gets a square to go to.",
        "A window is the cheapest protection against mate on the last row.",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتفتح مربع هروب لملكك قبل ما المات يجي", en: "Make room for your king before the mate lands" },
    minutes: 5,
    practice: {
      fen: "r5k1/5ppp/8/8/8/8/5PPP/6K1 w - - 0 1",
      solutions: ["h3", "g3", "f3", "h4", "g4", "f4"],
      prompt: { "ar-EG": "دور الأبيض. الأسود بيهدد بكش مات في الصف الأخير. افتح لملكك مربع يهرب له.", en: "White to move. Black threatens mate on the last row. Open a square for your king." },
      hint: { "ar-EG": "حرّك أي بيدق من الثلاثة اللي قدام الملك.", en: "Move any one of the three pawns in front of the king." },
      expect: "defend",
      gain: { "ar-EG": "فتحت لملكك مربع يهرب له، فكش المات على الصف الأخير بقى مش موجود.", en: "You made an escape square for your king, so the back-rank mate is gone." },
      why: { "ar-EG": "الأسود بيهدد كش مات على الصف الأخير. حرّك بيدق قدام ملكك عشان تفتحله مربع.", en: "Black is threatening mate on the back rank. Move a pawn in front of your king to give it a square." },
    },
  },
  {
    id: "fork",
    level: "intermediate",
    index: "22",
    icon: "♘",
    title: { "ar-EG": "الشوكة", en: "The fork" },
    goal: {
      "ar-EG": "تهاجم قطعتين بنقلة واحدة، وتكسب واحدة منهم.",
      en: "Attack two pieces with one move, and win one of them.",
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتهاجم قطعتين بنقلة واحدة وتكسب واحدة", en: "Attack two pieces with one move and win one" },
    minutes: 6,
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
      gain: { "ar-EG": "الشوكة: كش على الملك وهجوم على الرخ في نقلة واحدة، وواحدة منهم هتقع.", en: "The fork: check on the king and an attack on the rook in one move, and one of them falls." },
      why: { "ar-EG": "المربع ده مش بيكش الملك ومش بيهدد الرخ. الحصان محتاج مربع يشوف الاتنين.", en: "That square neither checks the king nor threatens the rook. The knight needs a square that sees both." },
      trap: {
        move: "Ne7",
        reply: "Kxe7",
        cost: { "ar-EG": "الحصان على e7 مش بيكش، والملك خده على طول: ضيعت حصان من غير سبب.", en: "The knight on e7 gives no check, and the king simply took it: a knight thrown away." },
      },
    },
  },
  {
    id: "pawnfork",
    level: "intermediate",
    index: "23",
    icon: "♙",
    title: { "ar-EG": "شوكة البيدق: أرخص قطعة بتهاجم اتنين", en: "The pawn fork: the cheapest piece hits two" },
    goal: { "ar-EG": "تحرك بيدق لمربع يهاجم قطعتين كبار مع بعض.", en: "Move a pawn to a square that attacks two bigger pieces at once." },
    points: {
      "ar-EG": [
        "البيدق بياخد قطري لقدام، يعني مربعين جنب بعض.",
        "لو قطعتين للخصم واقفين على المربعين دول، البيدق يهاجمهم الاتنين.",
        "هنا البيدق كمان بيفتح الطريق للملكة تكش: الخصم لازم يرد على الكش، وبعدين تاخد رخ.",
        "قبل ما تلعب، اتأكد إن مفيش قطعة هتاخد البيدق.",
      ],
      en: [
        "A pawn takes diagonally forward, so it attacks two squares side by side.",
        "If two enemy pieces stand on those squares, the pawn attacks both.",
        "Here the pawn also opens the line for the queen to give check: he must answer the check, and then you take a rook.",
        "Before you play it, make sure nothing can take the pawn.",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتعمل شوكة ببيدق على قطعتين كبار", en: "Fork two big pieces with a pawn" },
    minutes: 6,
    practice: {
      fen: "7k/8/2r1r3/8/3P4/8/8/Q5K1 w - - 0 1",
      solutions: ["d5+"],
      prompt: { "ar-EG": "دور الأبيض. حرّك البيدق خطوة: الملكة هتكش، والبيدق يهاجم الرخين مع بعض.", en: "White to move. Push the pawn one step: the queen gives check, and the pawn attacks both rooks." },
      hint: { "ar-EG": "البيدق يتقدم خطوة وبيفتح طريق الملكة.", en: "The pawn goes forward one step and opens the queen's line." },
      expect: "check",
      gain: { "ar-EG": "البيدق مشي وفتح الطريق للملكة تعمل كش، والبيدق نفسه بيهدد الرخين مع بعض.", en: "The pawn stepped forward, opening the queen's line to check, and the pawn itself attacks both rooks at once." },
      why: { "ar-EG": "المطلوب نقلة بيدق تفتح الطريق للملكة وتخلي البيدق يهاجم الرخين. النقلة دي مش بتعمل ده.", en: "This needs a pawn move that opens the queen's line and puts the pawn on both rooks. That move does neither." },
    },
  },
  {
    id: "queenfork",
    level: "intermediate",
    index: "24",
    icon: "♕",
    title: { "ar-EG": "شوكة الملكة: كش وهجوم", en: "The queen fork: check and attack" },
    goal: { "ar-EG": "الملكة تعمل كش على الملك وتهاجم رخ في نفس الوقت.", en: "The queen gives check and attacks a rook at the same time." },
    points: {
      "ar-EG": [
        "الملكة بتشوف في كل الاتجاهات، فبتعمل شوكة بسهولة.",
        "لما الشوكة فيها كش، الخصم لازم يرد على الكش، وانت تاخد القطعة التانية.",
        "اتأكد إن المربع اللي رايحاله مفيش حد بيهاجمه.",
        "دور على قطعة من غير حماية على نفس القطري أو الصف.",
      ],
      en: [
        "The queen sees in every direction, so forks come easily.",
        "When the fork includes a check, the opponent must answer the check, and you take the other piece.",
        "Make sure nothing attacks the square you are going to.",
        "Look for an unprotected piece on the same diagonal or row.",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتكش وتاخد في نفس النقلة", en: "Check and take on the same move" },
    minutes: 6,
    practice: {
      fen: "6k1/8/8/8/2r5/8/PP6/3Q2K1 w - - 0 1",
      solutions: ["Qd5+"],
      prompt: { "ar-EG": "دور الأبيض. حرّك الملكة بحيث تكش الملك وتهاجم الرخ الأسود مع بعض.", en: "White to move. Move the queen so that it checks the king and attacks the black rook together." },
      hint: { "ar-EG": "الملكة تطلع على القطري اللي فيه الملك والرخ.", en: "The queen goes to the diagonal that reaches both the king and the rook." },
      expect: "check",
      gain: { "ar-EG": "كش وفورك في نقلة: الملك يتحرك، والرخ اللي على c4 بقى في مرمى الملكة.", en: "Check and a fork in one move: the king moves, and the rook on c4 is in the queen's sights." },
      why: { "ar-EG": "المربع ده مش بيكش ومش بيهدد الرخ. عايز مربع يشوف الاتنين مع بعض.", en: "That square neither checks nor threatens the rook. The queen needs a square that sees both." },
      trap: {
        move: "Qc2",
        reply: "Rxc2",
        cost: { "ar-EG": "الملكة على c2 كانت في مرمى الرخ: Rxc2 خدها. الفورك محتاج مربع يشوف الملك والرخ مع بعض.", en: "The queen on c2 stood in the rook's line: Rxc2 took it. A fork needs a square that sees the king and the rook at once." },
      },
    },
  },
  {
    id: "pin",
    level: "intermediate",
    index: "25",
    icon: "\u2657",
    title: { "ar-EG": "التثبيت", en: "The pin" },
    goal: {
      "ar-EG": "تجمّد قطعة الخصم في مكانها لأنها لو اتحركت تكشف ملكه.",
      en: "Freeze an enemy piece in place, because moving it would expose its king.",
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتجمّد قطعة الخصم في مكانها", en: "Pin an enemy piece so it cannot move" },
    minutes: 6,
    points: {
      "ar-EG": [
        "التثبيت قطعة قدام قطعة أهم منها على نفس الخط.",
        "التثبيت على الملك اسمه تثبيت مطلق: القطعة مش قادرة تتحرك خالص.",
        "الفيل والرخ أحسن قطعتين في التثبيت لأنهم بيشتغلوا على خطوط طويلة.",
        "بعد التثبيت، هاجم القطعة المثبتة ببيدق أو حصان وكسبها.",
      ],
      en: [
        "A pin puts a piece in front of something more valuable on the same line.",
        "A pin against the king is absolute: the pinned piece cannot move at all.",
        "Bishops and rooks are the best pinning pieces because they work on long lines.",
        "Once the piece is pinned, attack it with a pawn or a knight and win it.",
      ],
    },
    practice: {
      fen: "4k3/4n3/8/8/8/8/8/R6K w - - 0 1",
      solutions: ["Re1"],
      prompt: {
        "ar-EG": "دور الأبيض. ثبّت الحصان الأسود على ملكه.",
        en: "White to move. Pin the black knight to its king.",
      },
      hint: {
        "ar-EG": "الحصان على e7 والملك على e8 على نفس العمود. الرخ بيقف فين؟",
        en: "The knight on e7 and the king on e8 share a file. Where does the rook belong?",
      },
      expect: "pin",
      pins: "e7",
      gain: { "ar-EG": "الرخ على e1: الحصان مربوط قدام ملكه، ولو اتحرك يبقى ملكه في كش.", en: "The rook on e1 pins the knight in front of its king: if the knight moves, the king is in check." },
      why: { "ar-EG": "التثبيت معناه إن الرخ يقف على نفس العمود اللي فيه الحصان والملك.", en: "A pin means the rook stands on the same file as the knight and its king." },
    },
  },
  {
    id: "discovered",
    level: "intermediate",
    index: "26",
    icon: "\u2658",
    title: { "ar-EG": "الكشف المزدوج", en: "Double check" },
    goal: {
      "ar-EG": "تحرّك قطعة فتفتح الطريق لقطعة تانية تكش، والاتنين يكشّوا مع بعض.",
      en: "Move one piece out of the way so another checks too, with both attacking at once.",
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتكش بقطعتين في نفس الوقت", en: "Give check with two pieces at once" },
    minutes: 7,
    points: {
      "ar-EG": [
        "الكشف لما قطعة تتحرك وتفتح الطريق لقطعة تانية على نفس الخط.",
        "لو الاتنين كشّوا مع بعض، ده كشف مزدوج: الملك لازم يتحرك، مفيش صد ولا أخذ.",
        "الكشف المزدوج أقوى نقلة كش في الشطرنج.",
        "دور على قطعة واقفة قدام رخ أو فيل بتاعك.",
      ],
      en: [
        "A discovery is when one piece moves and opens the line for another.",
        "If both pieces check at once, it is a double check: the king must move, nothing else helps.",
        "Double check is the strongest kind of check in chess.",
        "Look for your own piece standing in front of your rook or bishop.",
      ],
    },
    practice: {
      fen: "6k1/8/8/8/6N1/8/8/6RK w - - 0 1",
      solutions: ["Nf6+"],
      prompt: {
        "ar-EG": "دور الأبيض. الحصان واقف قدام الرخ. إيه النقلة اللي تكش بيهم الاتنين؟",
        en: "White to move. The knight blocks the rook. Which move checks with both?",
      },
      hint: {
        "ar-EG": "الحصان على g4 بيشوف f6، وf6 بتكش الملك على g8.",
        en: "The knight on g4 sees f6, and f6 checks the king on g8.",
      },
      expect: "check",
      gain: { "ar-EG": "الحصان مشي من قدام الرخ، فالرخ بقى بيكش، والحصان بيكش كمان: كش مزدوج.", en: "The knight stepped off the rook's line, so the rook checks, and the knight checks too: double check." },
      why: { "ar-EG": "الحصان واقف قدام الرخ. لازم يتحرك لمربع يكش منه هو كمان، عشان يبقى كش مزدوج.", en: "The knight stands in front of the rook. It has to move to a square where it also checks, so both pieces attack at once." },
    },
  },
  {
    id: "discoveredattack",
    level: "intermediate",
    index: "27",
    icon: "♘",
    title: { "ar-EG": "الكشف: تتحرك وتفتح الطريق", en: "The discovery: move and open the line" },
    goal: { "ar-EG": "تحرك قطعة وتاخد بيها حاجة، والقطعة اللي وراها تكش في نفس الوقت.", en: "Move a piece and take something with it, while the piece behind it gives check." },
    points: {
      "ar-EG": [
        "الكشف إن قطعتك تتحرك، فقطعتك اللي وراها تهاجم على الخط المفتوح.",
        "لو القطعة اللي اتحركت بتاخد حاجة، الخصم مشغول بالكش ومش هيلحق ينقذها.",
        "الحصان بيعمل كشف كويس لأنه بيتحرك بعيد عن الخط.",
        "اسأل: لو نقلت القطعة دي، مين وراها يهاجم؟",
      ],
      en: [
        "A discovery is when your piece moves and the piece behind it attacks along the open line.",
        "If the piece that moved also takes something, the opponent is busy with the check and cannot save it.",
        "The knight makes a good discovery because it jumps off the line.",
        "Ask: if I move this piece, who is behind it and what does it attack?",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتاخد حاجة وتكش في نفس النقلة", en: "Win a piece and give check with one move" },
    minutes: 7,
    practice: {
      fen: "4k3/8/8/8/4N3/2q5/8/4R1K1 w - - 0 1",
      solutions: ["Nxc3+"],
      prompt: { "ar-EG": "دور الأبيض. حصانك واقف قدام الرخ. خد الوزير الأسود بالحصان، والرخ هيكش.", en: "White to move. Your knight blocks your rook. Take the black queen with the knight, and the rook gives check." },
      hint: { "ar-EG": "الحصان بياخد الوزير على c3.", en: "The knight takes the queen on c3." },
      expect: "check",
      gain: { "ar-EG": "خدت الوزير وكش مكتشف في نفس النقلة: الرخ اللي ورا الحصان هو اللي بيكش.", en: "You took the queen and gave discovered check in the same move: the rook behind the knight does the checking." },
      why: { "ar-EG": "الحصان مش هو اللي بيكش، الرخ اللي وراه هو اللي بيكش. النقلة الصح تاخد الوزير وتفتح الطريق للرخ.", en: "The knight is not the piece giving check, the rook behind it is. The right move takes the queen and opens the rook's line." },
      trap: {
        move: "Nc5",
        reply: "Qxe1",
        cost: { "ar-EG": "الكش جه من الرخ اللي ورا الحصان، والوزير خد الرخ: الحصان كان لازم ياخد الوزير الأول.", en: "The check came from the rook behind the knight, and the queen took that rook: the knight had to take the queen first." },
      },
    },
  },
];

/** Level 4: sacrifice, endings and planning, in the order the academy teaches it (see src/content/paths.ts). */
const advancedLessons: Lesson[] = [
  {
    id: "sacrifice",
    level: "advanced",
    index: "28",
    icon: "♕",
    title: { "ar-EG": "التضحية: تدفع قطعة عشان تكسب كل حاجة", en: "The sacrifice: pay a piece to win everything" },
    goal: { "ar-EG": "تسيب قطعة تتاخد عشان توصل لكش مات.", en: "Let a piece be taken in order to reach checkmate." },
    points: {
      "ar-EG": [
        "التضحية إنك تدّي قطعة بإرادتك، لسبب أكبر.",
        "السبب ممكن يكون كش مات، أو كسب قطعة أغلى.",
        "قبل ما تضحي، احسب كل رد ممكن للخصم، مش رد واحد.",
        "في المثال ده لو الأسود أخد الملكة: فيل بياخد بيدق بكش، وبعدين الحصان يكش مات.",
      ],
      en: [
        "A sacrifice is giving up a piece on purpose, for a bigger reason.",
        "The reason can be checkmate, or winning something worth more.",
        "Before you sacrifice, count every reply the opponent has, not just one.",
        "In this example, if Black takes the queen: the bishop takes a pawn with check, and then the knight gives mate.",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتضحي بقطعة عشان توصل للمات", en: "Give up a piece to reach the mate" },
    minutes: 7,
    practice: {
      fen: "rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5",
      solutions: ["Nxe5"],
      prompt: {
        "ar-EG": "دور الأبيض. فيل الأسود على g4 مثبّت حصانك، والوزير على d1 مربوط وراه. فيه نقلة واحدة بتضحي بالوزير، ولو أخده فيه كش مات في تلات نقلات. لاقيها.",
        en: "White to move. Black's bishop on g4 has pinned your knight, and your queen on d1 is tied up behind it. One move offers the queen, and if Black takes it there is mate in three. Find it.",
      },
      hint: {
        "ar-EG": "الحصان على f3 بيروح للبيدق الأسود اللي في النص. لو الوزير خد الحصان، شوف الفيل على c4 بيعمل إيه.",
        en: "The knight on f3 goes to the black pawn in the middle. If the queen takes the knight, look at what the bishop on c4 does.",
      },
      expect: "any",
      gain: { "ar-EG": "ضحّيت بالوزير: خدت البيدق بالحصان، ولو أخده يبقى في كش مات في تلات نقلات.", en: "You offered the queen: the knight took the pawn, and if it is taken there is mate in three." },
      why: { "ar-EG": "الوزير على d1 مربوط بالفيل اللي على g4. أي نقلة تحرك الحصان من غير ما تعمل حاجة بتخلي الفيل ياخد الوزير.", en: "The queen on d1 is tied to the bishop on g4. Any move that shifts the knight without doing damage lets the bishop take the queen." },
      trap: {
        move: "Nd4",
        reply: "Bxd1",
        cost: { "ar-EG": "الحصان مشي من غير ما يعمل حاجة، والفيل خد الوزير: Bxd1.", en: "The knight stepped away without achieving anything, and the bishop took the queen: Bxd1." },
      },
    },
  },
  {
    id: "endgame",
    level: "advanced",
    index: "29",
    icon: "\u265A",
    title: { "ar-EG": "النهايات: الملك بيوقف البيدق", en: "Endgames: the king stops the pawn" },
    goal: {
      "ar-EG": "تعرف امتى ملكك يقدر يلحق البيدق قبل ما يترقّى.",
      en: "Know when your king can catch a running pawn before it promotes.",
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتعرف ملكك يلحق البيدق ولا لأ", en: "Know whether your king catches the pawn" },
    minutes: 6,
    points: {
      "ar-EG": [
        "الملك بيقف قدام البيدق، مش وراه.",
        "قاعدة المربع: ارسم مربع من البيدق للصف الأخير، لو ملكك جواه يبقى بيلحقه.",
        "قرب ملكك خطوة كل نقلة، ومتستعجلش بالبيدق.",
        "في النهاية، الملك قطعة قوية زي أي قطعة تانية.",
      ],
      en: [
        "The king belongs in front of the pawn, not behind it.",
        "The square rule: draw the square from the pawn to its promotion rank. If your king is inside it, the pawn is caught.",
        "Walk your king one square closer every move instead of rushing with a pawn.",
        "In the endgame the king is a strong piece, not a liability.",
      ],
    },
    practice: {
      fen: "7k/8/8/8/1p6/8/8/K7 w - - 0 1",
      solutions: ["Kb2"],
      prompt: {
        "ar-EG": "دور الأبيض. بيدق الأسود على b4 جاي يترقّى. قرّب ملكك خطوة ناحيته.",
        en: "White to move. The black pawn on b4 is running. Step your king closer to it.",
      },
      hint: {
        "ar-EG": "الملك على a1. المربع اللي بيلحق البيدق هو b2.",
        en: "The king is on a1. The square that catches the pawn is b2.",
      },
      expect: "approach",
      target: "b4",
      gain: { "ar-EG": "الملك قرّب ناحية البيدق، وده اللي بيلحقه قبل ما يوصل للترقية.", en: "The king stepped toward the pawn, which is how it catches it before it promotes." },
      why: { "ar-EG": "الملك هو اللي بيلحق البيدق، فلازم يمشي ناحيته مش بعيد عنه.", en: "The king is what catches a running pawn, so it has to walk toward it, not away." },
    },
  },
  {
    id: "kingpawn",
    level: "advanced",
    index: "30",
    icon: "♚",
    title: { "ar-EG": "نهاية الملك والبيدق: الملك قدام", en: "King and pawn ending: king in front" },
    goal: { "ar-EG": "تكسب نهاية فيها ملك وبيدق ضد ملك بس.", en: "Win an ending with a king and a pawn against a lone king." },
    points: {
      "ar-EG": [
        "البيدق لوحده بيتوقف بسهولة، لكن الملك قدامه بيفتح له الطريق.",
        "حط ملكك قدام البيدق، مش وراه.",
        "لو ملكك على الصف السادس قدام البيدق، تكسب في الغالب.",
        "متستعجلش بالبيدق. اللي بيدفع الملك بيكسب.",
      ],
      en: [
        "A lone pawn is easy to stop, but a king in front of it clears the way.",
        "Put your king in front of the pawn, not behind it.",
        "If your king is on the sixth row in front of the pawn, you almost always win.",
        "Do not rush the pawn. Clear the way with the king first.",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتكسب نهاية ملك وبيدق ضد ملك", en: "Win king and pawn against a lone king" },
    minutes: 8,
    practice: {
      fen: "4k3/8/4K3/4P3/8/8/8/8 w - - 0 1",
      solutions: ["Kd6", "Kf6"],
      prompt: {
        "ar-EG": "دور الأبيض. ملكك على e6 قدام البيدق، والبيدق مش قادر يتقدم لأن ملكك واقف قصاده. لاقي النقلة اللي تفتح له الطريق.",
        en: "White to move. Your king is on e6 in front of the pawn, and the pawn cannot move because your own king stands on its square. Find the move that opens the way.",
      },
      hint: {
        "ar-EG": "الملك بيتحرك خطوة واحدة على نفس الصف. لو رجعت لورا، ملك الخصم هو اللي هيمسك الموقف.",
        en: "The king steps one square along the same row. Step back, and the enemy king takes the position instead.",
      },
      expect: "any",
      gain: { "ar-EG": "ملكك بقى جنب ملك الخصم والبيدق حر وراك: الخصم مش قادر يعدّي.", en: "Your king is beside the enemy king and the pawn is free behind it: the enemy cannot get past." },
      why: { "ar-EG": "الملك لازم يزحزح ملك الخصم بمربع واحد بينهم، وإلا البيدق مش هيتحرك.", en: "The king has to push the enemy king back with one square between them, otherwise the pawn never moves." },
      trap: {
        move: "Kd5",
        reply: "Kd7",
        soft: true,
        cost: { "ar-EG": "رجعت بالملك لورا، وKd7 وقف قدام بيدقك: لو قدمت البيدق، Kxe6 هياخده. الملك كان لازم يفضل قدام البيدق.", en: "You took the king backwards and Kd7 stepped in front of your pawn: push it now and Kxe6 takes it. The king belonged in front of the pawn." },
      },
    },
  },
  {
    id: "rook7",
    level: "advanced",
    index: "31",
    icon: "♖",
    title: { "ar-EG": "الرخ على الصف السابع", en: "The rook on the seventh row" },
    goal: { "ar-EG": "تحط الرخ في صف بيادق الخصم وتهاجم أكتر من بيدق.", en: "Put the rook on the row of the enemy pawns and attack more than one." },
    points: {
      "ar-EG": [
        "الصف السابع هو الصف اللي بيدافع بيادق الخصم عليه، قبل آخر صف عنده.",
        "رخ هناك بيهاجم البيادق من الجنب، وبيحبس الملك على الصف الأخير.",
        "بيادق الخصم القاعدة جنب بعض مبتتحمّيش من الرخ.",
        "حط رخك على عمود مفتوح الأول، وبعدين اطلع بيه للصف السابع.",
      ],
      en: [
        "The seventh row is where the enemy pawns start, one row before his last row.",
        "A rook there attacks the pawns from the side and keeps the king on the last row.",
        "Enemy pawns standing side by side cannot all be defended from a rook.",
        "Put your rook on an open file first, then go up to the seventh row.",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتحط الرخ في الصف السابع وتاكل بيادق", en: "Put the rook on the seventh rank and eat pawns" },
    minutes: 6,
    practice: {
      fen: "7k/pp3pp1/7p/8/8/8/PP3PPP/3R2K1 w - - 0 1",
      solutions: ["Rd7"],
      prompt: {
        "ar-EG": "دور الأبيض. الرخ على d1 ومش بيهدد ولا بيدق. لاقي المربع اللي يخلي الرخ يهدد أكتر من بيدق في نقلة واحدة.",
        en: "White to move. The rook on d1 threatens no pawn at all. Find the square where it hits more than one pawn in a single move.",
      },
      hint: {
        "ar-EG": "شوف الصف اللي واقف عليه بيادق الخصم، وشوف الرخ يقدر يوصل له من العمود d.",
        en: "Look at the row the enemy pawns stand on, and at what the rook can reach up the d-file.",
      },
      expect: "any",
      gain: { "ar-EG": "الرخ على d7: بيهدد بيدقين في نفس الوقت، وواحد منهم هيتاخد.", en: "The rook on d7 threatens two pawns at once, and one of them is coming off." },
      why: { "ar-EG": "الرخ في مكانه مش بيهدد حاجة، ولو طلع صف أقل مش هيوصل للبيادق. الصف السابع هو اللي فيه بيادق الخصم.", en: "Where it stands the rook threatens nothing, and a row lower does not reach the pawns. The seventh row is where the enemy pawns are." },
    },
  },
  {
    id: "queenking",
    level: "advanced",
    index: "32",
    icon: "♕",
    title: { "ar-EG": "الملكة والملك: ضيّق الخناق", en: "King and queen: tighten the net" },
    goal: { "ar-EG": "تستخدم ملكك كمان عشان تقفل الملك التاني، وبعدين الملكة تدّي كش مات.", en: "Use your king too, to shut the other king in, then the queen gives mate." },
    points: {
      "ar-EG": [
        "الملكة لوحدها مش بتعمل كش مات. محتاجة ملكك جنبها.",
        "قرّب ملكك من ملك الخصم لحد ما يبقى بينهم مربع واحد.",
        "نقلات الملك الهادية أحيانًا أقوى من كش، لأنها بتخلي الخصم مالوش غير رد واحد.",
        "احسب ردود الخصم كلها قبل ما تلعب، وخلي بالك من الخنق.",
      ],
      en: [
        "A queen alone cannot give mate. You need your king beside it.",
        "Bring your king close to the enemy king until one square is left between them.",
        "A quiet king move is sometimes stronger than a check, because it leaves the opponent one reply only.",
        "Count all the replies before you play, and watch out for stalemate.",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتعمل مات بملكك ووزيرك مع بعض", en: "Mate with your king and queen together" },
    minutes: 7,
    practice: {
      fen: "7k/8/4K3/8/8/8/Q7/8 w - - 0 1",
      solutions: ["Kf7"],
      prompt: { "ar-EG": "دور الأبيض. من غير كش: قرّب ملكك خطوة، فالأسود مالوش غير رد واحد، وبعدها الملكة تدّي كش مات.", en: "White to move. No check: bring your king one step closer, so Black has only one reply, and then the queen gives mate." },
      hint: { "ar-EG": "الملك يروح مربع جنب الملك الأسود بمسافة واحدة.", en: "The king goes to a square one step away from the black king's escape squares." },
      expect: "mate2",
      gain: { "ar-EG": "الملك قرّب من غير كش: الأسود مالوش غير رد واحد، وبعدها الملكة تدّي كش مات.", en: "The king stepped closer without checking: Black has one reply only, and then the queen mates." },
      why: { "ar-EG": "الملكة لوحدها مبتعملش مات. الملك لازم يقف جنب ملك الخصم ويقفله الأول.", en: "A queen alone does not mate. The king has to stand next to the enemy king and box it in first." },
    },
  },
  {
    id: "passer",
    level: "advanced",
    index: "33",
    icon: "\u2659",
    title: { "ar-EG": "البيدق الحر: امشي بيه", en: "The passed pawn: run it" },
    goal: { "ar-EG": "تعرف البيدق الحر وتحركه في الوقت الصح قبل ما الخصم يوصلك.", en: "Know a passed pawn and push it at the right moment, before the opponent gets there." },
    points: {
      "ar-EG": [
        "البيدق الحر هو اللي مفيش بيدق للخصم قدامه ولا على العمودين اللي جنبه، فمفيش حاجة بتوقفه غير القطع.",
        "في النهاية أول شغلة: قدّم البيدق الحر خطوة. كل خطوة بتقربك من الترقية.",
        "لو الخصم بيجري ببيدق في الناحية التانية، احسب مين يوصل الأول: بيدق فاضله خطوتين بيكسب اللي فاضله تلاتة.",
        "ملكك يمشي ورا البيدق ويحميه، والبيدق بيفتح الطريق للملك.",
      ],
      en: [
        "A passed pawn has no enemy pawn in front of it or on the files beside it, so only pieces can stop it.",
        "In the ending the first job is to push it one square: every step brings promotion closer.",
        "If the opponent runs with a pawn on the other side, count who arrives first: a pawn needing two moves beats one needing three.",
        "Your king walks behind the pawn and protects it, and the pawn makes room for the king.",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتحرّك البيدق الحر في الوقت الصح", en: "Push a passed pawn at the right moment" },
    minutes: 6,
    practice: {
      fen: "8/6k1/1P6/8/7p/8/8/6K1 w - - 0 1",
      solutions: ["b7"],
      prompt: {
        "ar-EG": "دور الأبيض. عندك بيدق حر على b6، وبيدق الخصم على h4 محتاج تلات نقلات عشان يترقى. إيه أسرع حاجة تعملها؟",
        en: "White to move. Your passed pawn is on b6 and the enemy pawn on h4 is three moves from promoting. What gets you there first?",
      },
      hint: {
        "ar-EG": "البيدق في b6، والخطوة اللي بعدها b7، وبعدها b8 يترقى. عُد النقلات للاتنين.",
        en: "The pawn is on b6. One step is b7, and after that b8 promotes. Count the moves for both pawns.",
      },
      expect: "any",
      gain: { "ar-EG": "البيدق الحر مشي: بقاله خطوة ويترقّى، وبيدق الخصم لسه محتاج تلاتة.", en: "The passed pawn moved: it is one step from promoting and the enemy pawn still needs three." },
      why: { "ar-EG": "كل نقلة بتقرّب البيدق الحر من الترقية، وكل نقلة تضيعها بتقرّب بيدق الخصم. البيدق هو اللي بيمشي، مش الملك.", en: "Every move brings a passed pawn closer to promoting, and every move you waste brings the enemy pawn closer. The pawn moves, not the king." },
      trap: {
        move: "Kg2",
        reply: "h3",
        soft: true,
        cost: { "ar-EG": "الملك مش محتاج يجري ورا البيدق دلوقتي: ضيّعت نقلة، وبعد h3 بقى بيدق الخصم هيترقى هو كمان. كان لازم تقدّم بيدقك الأول.", en: "The king is not needed behind the pawn yet: you lost a move, and after h3 the enemy pawn promotes too. Pushing your pawn first wins the race." },
      },
    },
  },
  {
    id: "strategy",
    level: "advanced",
    index: "34",
    icon: "\u2656",
    title: { "ar-EG": "التخطيط: حسّن أسوأ قطعة", en: "Strategy: improve your worst piece" },
    goal: {
      "ar-EG": "تلاقي القطعة اللي مش بتعمل حاجة وتحطها في مكان بتشتغل فيه.",
      en: "Find the piece that does nothing and put it where it works.",
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتحسّن أسوأ قطعة عندك", en: "Improve your worst piece" },
    minutes: 7,
    points: {
      "ar-EG": [
        "قبل أي خطة، اسأل: إيه أسوأ قطعة عندي؟",
        "الرخ المحبوس ورا بيادقه مالهوش قيمة. حطّه على عمود مفتوح.",
        "العمود المفتوح مفيش عليه بيادق، فالرخ بيوصل لآخر الرقعة.",
        "حسّن أسوأ قطعة الأول، وبعدها فكّر في الهجوم.",
      ],
      en: [
        "Before any plan, ask which of your pieces is doing the least.",
        "A rook stuck behind its own pawns is worth almost nothing. Put it on an open file.",
        "An open file has no pawns on it, so the rook reaches the whole board.",
        "Improve your worst piece first, then think about attacking.",
      ],
    },
    practice: {
      fen: "6k1/5ppp/8/8/8/8/PP6/R5K1 w - - 0 1",
      solutions: ["Rd1"],
      prompt: {
        "ar-EG": "دور الأبيض. الرخ واقف ورا بيدقه. حطّه على العمود المفتوح.",
        en: "White to move. The rook sits behind its own pawn. Put it on the open file.",
      },
      hint: {
        "ar-EG": "عمود d فاضي من البيادق. الرخ يقدر يوصل له في نقلة.",
        en: "The d-file has no pawns. The rook can reach it in one move.",
      },
      expect: "openfile",
      gain: { "ar-EG": "الرخ على العمود المفتوح: بقى عنده صف كامل يشتغل فيه، مش واقف ورا بيدقه.", en: "The rook is on the open file: a whole file to work with instead of standing behind its own pawn." },
      why: { "ar-EG": "الرخ ورا البيدق مش بيعمل حاجة. حطّه على العمود المفتوح اللي مفيش فيه بيادق.", en: "A rook behind its own pawn does nothing. Put it on the open file where no pawns stand." },
    },
  },
  {
    id: "tradeahead",
    level: "advanced",
    index: "35",
    icon: "♕",
    title: { "ar-EG": "اتبادل لما تكون كسبان", en: "Trade when you are ahead" },
    goal: { "ar-EG": "لما تكون معاك قطع أكتر، بدّل الملكة بالملكة عشان تبسّط اللعبة.", en: "When you have more pieces, trade queen for queen to simplify the game." },
    points: {
      "ar-EG": [
        "لما تكسب قطع أكتر، كل تبادل بيقرّبك من الفوز.",
        "الملكة هي أقوى قطعة عند الخصم، فبدّلها الأول.",
        "اتأكد إن التبادل مش بيدّي الخصم كش أو أخذ تاني.",
        "لما تكون خسران، اعمل العكس: خلّي القطع على الرقعة.",
      ],
      en: [
        "When you are ahead in pieces, each trade brings you closer to winning.",
        "The queen is the strongest piece he has, so trade it first.",
        "Make sure the trade does not give him a check or another capture.",
        "When you are behind, do the opposite: keep the pieces on the board.",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتبسّط اللعبة وانت متقدم بتبديل الوزراء", en: "Trade queens and simplify while you are ahead" },
    minutes: 6,
    practice: {
      fen: "3qk3/8/8/8/8/8/3Q4/R3K3 w - - 0 1",
      solutions: ["Qxd8+"],
      prompt: { "ar-EG": "دور الأبيض. أنت متقدم رخ، والوزيرين على نفس العمود بيواجهوا بعض. إيه أحسن حاجة تعملها بوزيرك؟", en: "White to move. You are a rook ahead and the two queens face each other on the same file. What is the best thing to do with your queen?" },
      hint: { "ar-EG": "الملكة تاخد الملكة السودا على نفس العمود.", en: "The queen takes the black queen on the same file." },
      expect: "any",
      gain: { "ar-EG": "بدّلت الوزير بالوزير وانت متقدم رخ: اللعبة بقت أبسط وانت لسه كسبان.", en: "You traded queens while a rook up: the game got simpler and you are still winning." },
      why: { "ar-EG": "مش لازم تخسر الوزير على طول، بس انت متقدم رخ: كل تبديل بيقرّبك من الفوز، وأي نقلة تانية بتسيب وزيره على الرقعة. والتبديل هنا مضمون لأن ملكه هو اللي بيرد.", en: "You do not lose the queen at once, but you are a rook ahead: every trade brings the win closer, and anything else leaves his queen on the board. Here the trade is safe because his king has to recapture." },
      trap: {
        move: "Qd3",
        reply: "Qxd3",
        cost: { "ar-EG": "الملكة على d3 ملهاش حماية: Qxd3 خدها، وخسرت الوزير بدل ما تبدّله.", en: "The queen on d3 had nothing defending it: Qxd3 took it, and you lost the queen instead of trading it." },
      },
    },
  },
  {
    id: "defendmate",
    level: "advanced",
    index: "36",
    icon: "\u265A",
    title: { "ar-EG": "اسد تهديد المات", en: "Stop the mate threat" },
    goal: { "ar-EG": "تشوف مات جاي في نقلة واحدة وتلاقي النقلة اللي بتقفله.", en: "See a mate coming in one move and find the move that stops it." },
    points: {
      "ar-EG": [
        "قبل أي نقلة، بص على ملكك انت الأول: إيه أخطر نقلة ممكنة للخصم؟",
        "لو الخصم بيهدد مات في نقلة، مفيش نقلة أهم من إنك تسده.",
        "أسهل سد: تدّي ملكك مربع يهرب فيه بخطوة بيدق صغيرة، أو تقفل الخط اللي جاي منه الهجوم.",
        "بعد ما تسد المات، أي هجوم تاني بيستنى. الملك الأول دايمًا.",
      ],
      en: [
        "Before any move, look at your own king first: what is the opponent's most dangerous reply?",
        "If the opponent threatens mate in one, no move matters more than stopping it.",
        "The easiest way is to give your king an escape square with a small pawn move, or to close the line the attack comes down.",
        "Once the mate is stopped, every other plan can wait. The king comes first.",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتلاقي النقلة اللي بتقفل المات الجاي", en: "Find the move that stops mate in one" },
    minutes: 6,
    practice: {
      fen: "6k1/2b2ppp/8/1b6/7q/8/PPP2PPP/R1RQ2K1 w - - 0 1",
      solutions: ["h3", "g3"],
      prompt: { "ar-EG": "دور الأبيض. الوزير الأسود على h4 والفيل على c7 بيهددوا مات على h2. العب نقلة بتقفل المات.", en: "White to move. The black queen on h4 and the bishop on c7 threaten mate on h2. Play a move that stops it." },
      hint: { "ar-EG": "الفيل على c7 بيحمي h2، فالملك مش هيقدر ياخد. ادّي ملكك مربع يهرب فيه.", en: "The bishop on c7 defends h2, so your king cannot take. Give the king a square to run to." },
      expect: "defend",
      gain: { "ar-EG": "البيدق اللي اتحرك فتح مربع لملكك، فمات h2 اللي كان جاي بقى مش موجود.", en: "The pawn move opened a square for your king, so the mate on h2 is gone." },
      why: { "ar-EG": "الوزير والفيل بيهددوا مات على h2. لازم نقلة تفتح مربع للملك أو تقفل الطريق.", en: "The queen and bishop threaten mate on h2. You need a move that opens a square for the king or blocks the way." },
    },
  },
];

/** Level 5: expert, in the order the academy teaches it (see src/content/paths.ts). */
const expertLessons: Lesson[] = [
  {
    id: "analysis",
    level: "expert",
    index: "37",
    icon: "♛",
    title: { "ar-EG": "تحليل لعبتك: دور على الغلطة", en: "Analysing your game: find the mistake" },
    goal: { "ar-EG": "تقرأ الموقف وتلاقي اللي الخصم سابه من غير حماية.", en: "Read the position and find what the opponent left unprotected." },
    points: {
      "ar-EG": [
        "بعد اللعبة، ارجع لكل نقلة واسأل: مين كان بيتهدد وقتها؟",
        "أكتر غلطة بتتكرر: قطعة من غير حماية.",
        "قبل كل نقلة اسأل: إيه اللي اتحرك عند الخصم؟ وإيه اللي بيهدده؟",
        "اكتب أخطاءك المتكررة. اللي تعرفه عن نفسك بيحسّن لعبك أسرع.",
      ],
      en: [
        "After a game, go back through each move and ask: what was under threat then?",
        "The most common mistake is a piece left without protection.",
        "Before every move ask: what did my opponent just move, and what does it attack?",
        "Write down your repeating mistakes. Knowing your own habits improves you fastest.",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتلاقي القطعة اللي سايبها الخصم من غير حماية", en: "Find what your opponent left undefended" },
    minutes: 7,
    practice: {
      fen: "6k1/8/8/3q4/8/4N3/8/4K3 w - - 0 1",
      solutions: ["Nxd5"],
      prompt: { "ar-EG": "دور الأبيض. الخصم لسه بيتحرك. شوف إيه اللي سابه من غير حماية، وخده.", en: "White to move. The opponent just moved. Find what he left unprotected, then take it." },
      hint: { "ar-EG": "حصانك على e3 بيشوف d5.", en: "Your knight on e3 sees d5." },
      expect: "any",
      gain: { "ar-EG": "الوزير كان مكشوف: خدته بحصانك من غير ما تخسر حاجة.", en: "The queen was hanging: you took it with your knight and lost nothing." },
      why: { "ar-EG": "الخصم سايب وزيره من غير حماية. دور على القطعة المكشوفة وخدها.", en: "The opponent left the queen undefended. Look for the loose piece and take it." },
      trap: {
        move: "Nf5",
        reply: "Qxf5",
        cost: { "ar-EG": "النقلة دي عرضت حصانك للوزير: Qxf5 خده. الوزير هو اللي كان مكشوف، مش الحصان.", en: "That move put your knight in the queen's way: Qxf5 took it. The queen was the loose piece, not your knight." },
      },
    },
  },
  {
    id: "evalgraph",
    level: "expert",
    index: "38",
    icon: "\u2261",
    title: { "ar-EG": "شريط التقييم: إيه اللي بيقوله", en: "The evaluation bar: what it tells you" },
    goal: { "ar-EG": "تقرأ شريط التقييم وتعرف إمتى اللعبة اتقلبت وإيه النقلة اللي قلبتها.", en: "Read the evaluation bar, know when the game turned, and which move turned it." },
    points: {
      "ar-EG": [
        "شريط التقييم رقم بيقول مين أحسن دلوقتي: الموجب للأبيض والسالب للأسود، والواحد معناه بيدق زيادة.",
        "الشريط مش بيقول مين هيكسب. بيقول مين أحسن في اللحظة دي، واللاعب بيكمل غلط بعدها عادي.",
        "أهم حاجة في الشريط هي النطة: النقلة اللي الرقم بيتغير فيها فجأة هي اللي تستاهل إنك تقف عندها.",
        "لما الرقم ينط لصالحك، فيه حاجة اتفتحت في الموقف: قطعة من غير حماية، أو كش بيكسب مادة.",
      ],
      en: [
        "The bar is a number for who stands better: plus is White, minus is Black, and one means a pawn up.",
        "It does not say who will win, only who is better right now. A player can still go wrong after it.",
        "The part that matters is the jump: the move where the number moves suddenly is the one worth stopping at.",
        "When the number jumps your way, something opened in the position: a loose piece, or a check that wins material.",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتقرأ شريط التقييم وتعرف فين اللعبة اتقلبت", en: "Read the evaluation bar and find the turning point" },
    minutes: 6,
    practice: {
      fen: "3q3k/8/8/4N3/8/8/8/6K1 w - - 0 1",
      solutions: ["Nf7+"],
      prompt: { "ar-EG": "دور الأبيض. في الموقف ده الشريط بينط لصالحك بنقلة واحدة. لاقيها.", en: "White to move. In this position the bar jumps your way with one move. Find it." },
      hint: { "ar-EG": "حصانك على e5. المربع f7 بيعمل كش وبيشوف الوزير على d8 في نفس الوقت.", en: "Your knight is on e5. The square f7 gives check and sees the queen on d8 at the same time." },
      expect: "check",
      gain: { "ar-EG": "كش بالحصان، والحصان في نفس الوقت بيهدد الوزير اللي على d8.", en: "Check with the knight, and the same knight threatens the queen on d8." },
      why: { "ar-EG": "الشريط بيتحرك لما تكسب مادة. دور على نقلة تهدد الملك والوزير مع بعض.", en: "The bar moves when you win material. Look for a move that hits the king and the queen at once." },
    },
    cta: "coach",
  },
  {
    id: "reviewgame",
    level: "expert",
    index: "39",
    icon: "\u21BA",
    title: { "ar-EG": "راجع لعبتك: النقلة اللي كلفتك", en: "Review your game: the move that cost you" },
    goal: { "ar-EG": "ترجع للموقف اللي اللعبة اتقلبت فيه وتلاقي النقلة الصح اللي كانت تتلعب.", en: "Go back to the position where the game turned and find the move you should have played." },
    points: {
      "ar-EG": [
        "بعد اللعبة ابدأ من النقلة اللي حسيت إن اللعبة اتقلبت فيها، مش من أول نقلة.",
        "في كل موقف اسأل سؤال واحد: القطعة اللي هاخدها، مين بيحميها؟",
        "الأخذ اللي بيخلي قطعتك تتاخد بعده مش مكسب، ده خسارة. الأخذ الآمن بس هو اللي بيتحسب.",
        "اكتب غلطتك في سطر واحد بعد كل لعبة، واقراها قبل اللعبة الجاية.",
      ],
      en: [
        "After the game, start from the move where it turned, not from the first move.",
        "In every position ask one question: the piece I am about to take, who defends it?",
        "A capture that lets your own piece be taken back is not a win. Only the safe capture counts.",
        "Write the mistake in one line after each game, and read those lines before the next one.",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هترجع لموقف غلط وتلاقي النقلة الصح", en: "Go back to a wrong turn and find the right move" },
    minutes: 8,
    practice: {
      fen: "r4k2/p2n1ppp/8/8/Q7/8/PP3PPP/6K1 w - - 0 1",
      solutions: ["Qxd7"],
      prompt: { "ar-EG": "دور الأبيض. البيدق اللي على a7 طُعم: الرخ بيحميه. خد البيدق التاني اللي محدش بيحميه.", en: "White to move. The pawn on a7 is bait: the rook defends it. Take the other pawn that nothing defends." },
      hint: { "ar-EG": "الوزير على a4. عمود a بيوصلك لـ a7، والقطر بيوصلك لـ d7.", en: "The queen is on a4. The a-file reaches a7, and the diagonal reaches d7." },
      expect: "safecapture",
      gain: { "ar-EG": "خدت الحصان اللي محدش بيحميه، وسيبت البيدق المسموم اللي الرخ بيحميه.", en: "You took the knight nobody defended and left the poisoned pawn the rook was guarding." },
      why: { "ar-EG": "البيدق على a7 محمي بالرخ. القطعة اللي محدش بيحميها هي اللي تتاخد.", en: "The pawn on a7 is guarded by the rook. The piece nobody guards is the one to take." },
    },
    cta: "coach",
  },
  {
    id: "mistakes",
    level: "expert",
    index: "40",
    icon: "!",
    title: { "ar-EG": "أخطاء المبتدئين: المربع f7", en: "Beginner mistakes: the f7 square" },
    goal: { "ar-EG": "تعرف أشهر غلطة في البدايات وتعاقبها، ومتعملهاش في لعبتك.", en: "Know the most common opening mistake, punish it, and never allow it in your own game." },
    points: {
      "ar-EG": [
        "أشهر مات في البدايات بينزل على f7، لأن الوزير والفيل بيضربوا المربع ده مع بعض.",
        "الغلطة مش إنك تلعب قطعة جديدة، الغلطة إنك تسيب المربع ده ضعيف وأنت مش واخد بالك.",
        "قبل أي نقلة في البداية اسأل: الخصم بيهدد إيه؟ لو فيه مات في نقلة، سده الأول.",
        "أشهر سد: خطوة بيدق صغيرة قدام الملك (g6)، أو وزيرك في e7 يدافع، أو بيدق d5 يفتح الطريق لقطعك.",
      ],
      en: [
        "The most common mate in the opening lands on f7, because the queen and the bishop hit that square together.",
        "The mistake is not playing a new piece; it is leaving that square weak without noticing.",
        "Before any opening move ask what the opponent threatens. If there is a mate in one, stop it first.",
        "The usual fix is a small pawn move in front of the king (g6), your queen on e7 to defend, or d5 to open your pieces.",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتعاقب أشهر غلطة في البدايات", en: "Punish the most common opening mistake" },
    minutes: 6,
    practice: {
      fen: "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/5N2/PPPP1PPP/RNB1K2R w KQkq - 4 3",
      solutions: ["Qxf7#"],
      prompt: { "ar-EG": "دور الأبيض. الخصم ساب f7 محمي بملكه بس. اضرب المربع ده بالوزير.", en: "White to move. The opponent left f7 defended by the king alone. Hit that square with the queen." },
      hint: { "ar-EG": "الوزير على h5 والفيل على c4 بيحموا f7 مع بعض.", en: "The queen on h5 and the bishop on c4 cover f7 together." },
      expect: "mate",
      gain: { "ar-EG": "الوزير ضرب f7: المربع محمي بالملك بس، فده كش مات في أول اللعبة.", en: "The queen hit f7: that square is guarded by the king alone, so it is mate in the opening." },
      why: { "ar-EG": "f7 محمي بملك الأسود بس، وده المربع اللي بيتعاقب في البداية. الوزير هو اللي بيضربه.", en: "f7 is guarded by the enemy king alone, and it is the square beginners get punished on. The queen is the piece that hits it." },
    },
    cta: "coach",
  },
  {
    id: "opposition",
    level: "expert",
    index: "41",
    icon: "♚",
    title: { "ar-EG": "المواجهة: الملوك وجه لوجه", en: "The opposition: kings face to face" },
    goal: { "ar-EG": "تحط ملكك قدام ملك الخصم بمربع واحد بينهم، فهو اللي يتراجع.", en: "Put your king facing the enemy king with one square between, so he has to give way." },
    points: {
      "ar-EG": [
        "المواجهة إن الملكين على نفس العمود أو الصف ومربع واحد بينهم.",
        "اللي دوره يتحرك وهو في مواجهة بيضطر يتراجع.",
        "عشان كده تاخد المواجهة وبعدين تدّي الدور للخصم.",
        "المواجهة هي مفتاح نهايات الملك والبيدق.",
      ],
      en: [
        "The opposition is when the two kings stand on the same file or row with one square between them.",
        "The side that has to move while facing like this must give way.",
        "So take the opposition and hand the move to your opponent.",
        "The opposition is the key to king and pawn endings.",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتقفل ملك الخصم وتكسب النهاية", en: "Take the opposition and win the ending" },
    minutes: 7,
    practice: {
      fen: "8/4k3/8/8/3KP3/8/8/8 w - - 0 1",
      solutions: ["Ke5"],
      prompt: { "ar-EG": "دور الأبيض. حط ملكك قدام الملك الأسود بمربع واحد بينهم، عشان البيدق يعدي.", en: "White to move. Place your king facing the black king with one square between them, so the pawn can get through." },
      hint: { "ar-EG": "الملك يتحرك قدام وناحية العمود اللي فيه الملك الأسود.", en: "The king goes forward onto the file of the black king." },
      expect: "opposition",
      gain: { "ar-EG": "الملكين قدام بعض بمربع واحد، ودور الخصم: هو اللي يتراجع والبيدق يعدّي.", en: "The kings face each other with one square between them and it is the enemy's turn: it steps back and the pawn goes." },
      why: { "ar-EG": "لازم ملكك يقف قدام ملك الخصم بمربع واحد بينهم. أي مسافة أكبر بتخلي الخصم يعدّي.", en: "Your king has to stand in front of the enemy king with one square between them. More distance lets it through." },
    },
  },
  {
    id: "smothered",
    level: "expert",
    index: "42",
    icon: "♘",
    title: { "ar-EG": "الخنق بالحصان: تضحي بالملكة", en: "The smothered mate: give up the queen" },
    goal: { "ar-EG": "تضحي بالملكة عشان الحصان يدّي كش مات والملك محبوس بقطعه هو.", en: "Give up the queen so the knight gives mate while the king is shut in by his own pieces." },
    points: {
      "ar-EG": [
        "الملك اللي حواليه قطعه هو مبيلاقيش مكان يهرب له.",
        "الحصان بيكش من غير ما يتحجب، لأنه بيقفز.",
        "الملكة بتروح مربع مضروب، والخصم لازم ياخدها بالرخ.",
        "بعد ما الرخ ياخد، الحصان يكمّل بكش مات. احسب النقلتين قبل ما تضحي.",
      ],
      en: [
        "A king surrounded by his own pieces has nowhere to run.",
        "The knight can give check without being blocked, because it jumps.",
        "The queen goes to a square that can be taken, and the opponent has to take it with the rook.",
        "After the rook takes, the knight finishes with mate. Count both moves before you sacrifice.",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتعمل مات على ملك محبوس بقطعه", en: "Mate a king smothered by its own pieces" },
    minutes: 7,
    practice: {
      fen: "5r1k/6pp/4Q3/4N3/2B5/8/5PPP/6K1 w - - 0 1",
      solutions: ["Qg8+", "Ng6+"],
      prompt: { "ar-EG": "دور الأبيض. الملكة تروح للركن بكش. الرخ لازم ياخدها، وبعدها الحصان يكش مات.", en: "White to move. The queen goes to the corner with check. The rook has to take it, and then the knight gives mate." },
      hint: { "ar-EG": "الملكة على g8 بكش. الفيل بيحميها.", en: "The queen goes to g8 with check. The bishop protects it." },
      expect: "sacrifice",
      gain: { "ar-EG": "الملكة راحت للركن بكش، والرخ اضطر ياخدها، فالحصان عمل كش مات والملك محبوس بقطعه.", en: "The queen went to the corner with check, the rook had to take it, and the knight mated a king smothered by its own pieces." },
      why: { "ar-EG": "الملك محبوس بقطعه. لازم تضحية تجبر الرخ يتحرك من مكانه.", en: "The king is smothered by its own pieces. It takes a sacrifice to force the rook off its square." },
    },
  },
  {
    id: "anastasia",
    level: "expert",
    index: "43",
    icon: "♘",
    title: { "ar-EG": "مات أنستاسيا: الحصان والرخ", en: "Anastasia's mate: knight and rook" },
    goal: { "ar-EG": "تستخدم الحصان يقفل المربعات، والرخ يدّي كش مات على الحافة.", en: "Use the knight to shut squares, and the rook gives mate on the edge." },
    points: {
      "ar-EG": [
        "بيدق الخصم جنب ملكه بيقفل عليه مربع، وانت تقفل الباقي.",
        "الحصان بيغطي مربعين مهمين حوالين الملك.",
        "الرخ بيدّي الكش على العمود لحد الحافة.",
        "شكل الفكرة: اقفل كل المربعات، وبعدين كش.",
      ],
      en: [
        "The enemy's own pawn beside his king shuts one square, and you shut the rest.",
        "The knight covers two key squares around the king.",
        "The rook gives check along the file to the edge.",
        "The idea: shut every square, then give check.",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتعمل مات على الحافة بالحصان والرخ", en: "Mate on the edge with knight and rook" },
    minutes: 7,
    practice: {
      fen: "8/4N1pk/8/8/8/8/1K6/R7 w - - 0 1",
      solutions: ["Rh1#"],
      prompt: { "ar-EG": "دور الأبيض. الحصان بيقفل مربعات حوالين الملك الأسود. الرخ يدّي كش مات على العمود.", en: "White to move. The knight shuts squares around the black king. The rook gives mate along the file." },
      hint: { "ar-EG": "الرخ يروح للركن اللي تحت ناحية اليمين.", en: "The rook goes to the bottom corner on the right." },
      expect: "mate",
      gain: { "ar-EG": "الحصان قافل مربعات الهروب، والرخ كش مات على العمود من تحت.", en: "The knight covers the escape squares, and the rook mates up the file." },
      why: { "ar-EG": "الملك على h7 والحصان بيقفل g8 و g6. الرخ محتاج يطلع على نفس العمود ويكش.", en: "The king is on h7 and the knight covers g8 and g6. The rook has to come up that file and check." },
    },
  },
  {
    id: "safecapture",
    level: "expert",
    index: "44",
    icon: "♘",
    title: { "ar-EG": "خد اللي مش محمي", en: "Take what is not protected" },
    goal: { "ar-EG": "بين قطعتين تتاخدوا، تختار اللي ملهاش حماية.", en: "Out of two pieces you can take, choose the one with no protection." },
    points: {
      "ar-EG": [
        "قبل ما تاخد، اسأل: لو خدت، هل أي قطعة هتاخد قطعتي؟",
        "القطعة المحمية لما تاخدها، الخصم بيرجّع ياخد، فبتبقى تبادل بس.",
        "القطعة اللي مفيش حد بيحميها بتتاخد ببلاش.",
        "ده أهم سؤال بعد اللعبة كمان: كان فيه قطعة مش محمية فوّتناها؟",
      ],
      en: [
        "Before you take, ask: if I take, can anything take my piece back?",
        "A protected piece, when you take it, gets taken back, so it is only a trade.",
        "A piece nobody protects is won for free.",
        "This is also the key question after a game: was there an unprotected piece we missed?",
      ],
    },
    /** One line for the card: what the learner walks away able to do, and how long it takes. */
    can: { "ar-EG": "هتختار القطعة الآمنة لما يبقى قدامك اختيارين", en: "Choose the safe capture when two are offered" },
    minutes: 5,
    practice: {
      fen: "4k3/8/2p5/3n3b/5N2/8/8/4K3 w - - 0 1",
      solutions: ["Nxh5"],
      prompt: { "ar-EG": "دور الأبيض. حصانك يقدر ياخد قطعتين. خد اللي مفيش حد بيحميها.", en: "White to move. Your knight can take two pieces. Take the one nobody protects." },
      hint: { "ar-EG": "الفيل الأسود على الحافة من غير حماية.", en: "The black bishop on the edge has no protection." },
      expect: "safecapture",
      gain: { "ar-EG": "خدت الفيل اللي محدش بيحميه، وسيبت الحصان المحمي بالبيدق.", en: "You took the bishop nobody defended and left the knight the pawn was guarding." },
      why: { "ar-EG": "قدامك قطعتين: واحدة محمية والتانية لأ. خد اللي مفيش حد بيحميها.", en: "Two pieces are on offer: one is guarded, one is not. Take the one nobody guards." },
    },
  },
];

/**
 * The academy's one sequence: level by level, and inside a level in learning-path order. This array
 * order is what the page shows, what "the next lesson" means, and where the ten-lesson review
 * checkpoints fall, so tests/academy-order.test.mjs fails if it ever drifts from src/content/paths.ts.
 */
export const lessons: Lesson[] = [
  ...beginnerLessons,
  ...rulesLessons,
  ...intermediateLessons,
  ...advancedLessons,
  ...expertLessons,
];
lessons.forEach((lesson, position) => {
  lesson.index = String(position + 1).padStart(2, "0");
});

/** The learning level a number of finished lessons reaches, one-based. */
export function levelFromLessonsDone(lessonsDone: number): number {
  let covered = 0;
  let reached = 1;
  for (const level of levels) {
    covered += lessons.filter((lesson) => lesson.level === level.id).length;
    if (lessonsDone >= covered) reached = Math.min(levels.length, levels.indexOf(level) + 2);
    else break;
  }
  return reached;
}
