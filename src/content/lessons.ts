import type { Locale } from "../i18n/translate.ts";

export type Localized = Record<Locale, string>;

export type LevelId = "beginner" | "rules" | "intermediate" | "advanced";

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
      "ar-EG": "الشوكة والتثبيت والكشف، ونهايات بسيطة. تخرج بتشوف الخطة قبل ما تلعبها.",
      en: "Forks, pins, discoveries and simple endgames. You leave seeing the idea before you play it.",
    },
  },
  {
    id: "advanced",
    icon: "\u265B",
    title: { "ar-EG": "المستوى الرابع: التخطيط", en: "Level 4: planning" },
    goal: {
      "ar-EG": "تحسين القطع وبناء خطة من غير استعجال. المستوى ده بيكبر درس ورا درس.",
      en: "Improving pieces and building a plan without rushing. This level grows lesson by lesson.",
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
  expect: "check" | "mate" | "any" | "promotion" | "enpassant" | "pin" | "approach" | "openfile";
  /** For expect: "pin", the square of the piece that must be left with no legal move. */
  pins?: string;
  /** For expect: "approach", the square the king must move closer to. */
  target?: string;
  /** A square drawn on the board as the goal, for the first lessons where the move is shown rather than described. */
  mark?: string;
};

export type Lesson = {
  id: string;
  level: LevelId;
  index: string;
  icon: string;
  title: Localized;
  goal: Localized;
  points: Record<Locale, string[]>;
  practice: LessonPractice;
};

const TAP_EN = "Tap the piece, then tap the green circle. If you are stuck, press Show me.";
const TAP_AR = "اضغط على القطعة، وبعدين اضغط على الدايرة الخضرا. لو تهت، اضغط وريني.";

/** Level 1 starts from zero: the board, then one piece per lesson, each with a tiny practice on the board. */
const beginnerLessons: Lesson[] = [
  {
    id: "board",
    level: "beginner",
    index: "",
    icon: "▦",
    title: { "ar-EG": "الرقعة والمربعات", en: "The board and its squares" },
    goal: {
      "ar-EG": "تتعرف على الرقعة وإزاي كل مربع له اسم.",
      en: "Get to know the board and how every square has a name.",
    },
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
      solutions: ["Ke2"],
      mark: "e2",
      prompt: {
        "ar-EG": "ده الملك الأبيض (القطعة اللي عليها صليب صغير). حرّكه خطوة لقدام للمربع الأخضر. " + TAP_AR,
        en: "This is the white king (the piece with a small cross). Move it one step forward to the green square. " + TAP_EN,
      },
      hint: { "ar-EG": "اضغط وريني.", en: "Press Show me." },
      expect: "any",
    },
  },
  {
    id: "rook",
    level: "beginner",
    index: "",
    icon: "♖",
    title: { "ar-EG": "الرخ (القلعة)", en: "The rook" },
    goal: {
      "ar-EG": "تعرف الرخ وإزاي بيتحرك.",
      en: "Know the rook and how it moves.",
    },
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
      fen: "7k/7p/8/8/8/8/8/R3K3 w - - 0 1",
      solutions: ["Ra5"],
      mark: "a5",
      prompt: {
        "ar-EG": "ده الرخ الأبيض (شكل البرج) في الركن. وديه للمربع الأخضر في خط مستقيم لفوق. " + TAP_AR,
        en: "This is the white rook (the tower) in the corner. Take it straight up to the green square. " + TAP_EN,
      },
      hint: { "ar-EG": "اضغط وريني.", en: "Press Show me." },
      expect: "any",
    },
  },
  {
    id: "bishop",
    level: "beginner",
    index: "",
    icon: "♗",
    title: { "ar-EG": "الفيل", en: "The bishop" },
    goal: {
      "ar-EG": "تعرف الفيل وإنه بيمشي بالقطري.",
      en: "Know the bishop and that it moves diagonally.",
    },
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
      fen: "7k/7p/8/8/8/8/8/2B1K3 w - - 0 1",
      solutions: ["Bg5"],
      mark: "g5",
      prompt: {
        "ar-EG": "ده الفيل الأبيض (الطاقية). وديه للمربع الأخضر بالقطري. " + TAP_AR,
        en: "This is the white bishop (the hat). Take it to the green square diagonally. " + TAP_EN,
      },
      hint: { "ar-EG": "اضغط وريني.", en: "Press Show me." },
      expect: "any",
    },
  },
  {
    id: "queen",
    level: "beginner",
    index: "",
    icon: "♕",
    title: { "ar-EG": "الوزير", en: "The queen" },
    goal: {
      "ar-EG": "تعرف الوزير: أقوى قطعة في اللعبة.",
      en: "Know the queen: the strongest piece in the game.",
    },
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
      fen: "7k/7p/8/8/8/8/8/3QK3 w - - 0 1",
      solutions: ["Qd6"],
      mark: "d6",
      prompt: {
        "ar-EG": "ده الوزير الأبيض (التاج). وديه للمربع الأخضر في خط مستقيم لفوق. " + TAP_AR,
        en: "This is the white queen (the crown). Take it straight up to the green square. " + TAP_EN,
      },
      hint: { "ar-EG": "اضغط وريني.", en: "Press Show me." },
      expect: "any",
    },
  },
  {
    id: "knight",
    level: "beginner",
    index: "",
    icon: "♘",
    title: { "ar-EG": "الحصان", en: "The knight" },
    goal: {
      "ar-EG": "تعرف الحصان وحركته المختلفة.",
      en: "Know the knight and its different move.",
    },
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
      fen: "7k/7p/8/8/8/8/8/1N2K3 w - - 0 1",
      solutions: ["Nc3"],
      mark: "c3",
      prompt: {
        "ar-EG": "ده الحصان الأبيض (راس الحصان). وديه للمربع الأخضر بحركة حرف L. " + TAP_AR,
        en: "This is the white knight (the horse's head). Take it to the green square with an L move. " + TAP_EN,
      },
      hint: { "ar-EG": "اضغط وريني.", en: "Press Show me." },
      expect: "any",
    },
  },
  {
    id: "king",
    level: "beginner",
    index: "",
    icon: "♔",
    title: { "ar-EG": "الملك", en: "The king" },
    goal: {
      "ar-EG": "تعرف الملك: أهم قطعة في اللعبة.",
      en: "Know the king: the most important piece.",
    },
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
      fen: "7k/7p/8/8/8/8/8/4K3 w - - 0 1",
      solutions: ["Kd2"],
      mark: "d2",
      prompt: {
        "ar-EG": "الملك الأبيض (الصليب) هيتحرك خطوة بالقطري للمربع الأخضر. " + TAP_AR,
        en: "The white king (the cross) will take one step diagonally to the green square. " + TAP_EN,
      },
      hint: { "ar-EG": "اضغط وريني.", en: "Press Show me." },
      expect: "any",
    },
  },
  {
    id: "pawn",
    level: "beginner",
    index: "",
    icon: "♙",
    title: { "ar-EG": "البيدق", en: "The pawn" },
    goal: {
      "ar-EG": "تعرف البيدق: أصغر قطعة وأكتر قطعة عندك.",
      en: "Know the pawn: the smallest piece and the one you have most of.",
    },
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
      fen: "7k/7p/8/8/8/8/4P3/4K3 w - - 0 1",
      solutions: ["e4"],
      mark: "e4",
      prompt: {
        "ar-EG": "ده البيدق الأبيض (القطعة الصغيرة قدام الملك). ده أول مرة هيتحرك، فخليه يمشي خطوتين للمربع الأخضر. " + TAP_AR,
        en: "This is the white pawn (the small piece in front of the king). It is its first move, so let it go two steps to the green square. " + TAP_EN,
      },
      hint: { "ar-EG": "اضغط وريني.", en: "Press Show me." },
      expect: "any",
    },
  },
  {
    id: "capture",
    level: "beginner",
    index: "",
    icon: "✕",
    title: { "ar-EG": "الأكل", en: "Capturing" },
    goal: {
      "ar-EG": "تتعلم إزاي تاخد قطعة الخصم.",
      en: "Learn how to take an enemy piece.",
    },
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
      fen: "7k/7p/8/3p4/8/8/8/3RK3 w - - 0 1",
      solutions: ["Rxd5"],
      mark: "d5",
      prompt: {
        "ar-EG": "الرخ الأبيض (البرج) يقدر ياخد البيدق الأسود. حرّكه لمربع البيدق الأخضر وخده. " + TAP_AR,
        en: "The white rook (the tower) can take the black pawn. Move it onto the green pawn square and take it. " + TAP_EN,
      },
      hint: { "ar-EG": "اضغط وريني.", en: "Press Show me." },
      expect: "any",
    },
  },
];

/**
 * The academy lessons are written for NAQLA. Positions are FEN strings and every answer is checked
 * by the app with chess.js, so a lesson cannot claim a move that is not legal.
 */
export const lessons: Lesson[] = [
  ...beginnerLessons,
  {
    id: "check",
    level: "rules",
    index: "05",
    icon: "\u2654",
    title: { "ar-EG": "الكش والكش مات", en: "Check and checkmate" },
    goal: {
      "ar-EG": "تفرّق بين الكش والكش مات، وتعرف الردود الثلاثة على الكش.",
      en: "Tell check apart from checkmate, and know the three answers to a check.",
    },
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
    },
  },
  {
    id: "mate",
    level: "rules",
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
    id: "promotion",
    level: "rules",
    index: "08",
    icon: "\u2659",
    title: { "ar-EG": "الترقية", en: "Promotion" },
    goal: {
      "ar-EG": "توصل بيدقك للصف الأخير وتحوّله لملكة.",
      en: "Walk a pawn to the last rank and turn it into a queen.",
    },
    points: {
      "ar-EG": [
        "أي بيدق يوصل للصف الأخير بيتحوّل لأي قطعة تختارها، إلا الملك.",
        "الملكة أقوى اختيار في أغلب الحالات.",
        "الحصان أحيانًا أحسن لو عايز كش أو شوكة.",
        "بيدق على الصف السابع قيمته أكبر من بيدق عادي بكتير.",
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
    },
  },
  {
    id: "enpassant",
    level: "rules",
    index: "09",
    icon: "\u265F",
    title: { "ar-EG": "الأخذ بالتجاوز", en: "En passant" },
    goal: {
      "ar-EG": "تاخد بيدق عدا جنب بيدقك بنقلتين في نقلة واحدة.",
      en: "Capture a pawn that slipped past yours in one move.",
    },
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
    },
  },

  {
    id: "opening",
    level: "rules",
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
    level: "rules",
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
    id: "fork",
    level: "intermediate",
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

  {
    id: "pin",
    level: "intermediate",
    index: "06",
    icon: "\u2657",
    title: { "ar-EG": "التثبيت", en: "The pin" },
    goal: {
      "ar-EG": "تجمّد قطعة الخصم في مكانها لأنها لو اتحركت تكشف ملكه.",
      en: "Freeze an enemy piece in place, because moving it would expose its king.",
    },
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
    },
  },
  {
    id: "discovered",
    level: "intermediate",
    index: "07",
    icon: "\u2658",
    title: { "ar-EG": "الكشف المزدوج", en: "Double check" },
    goal: {
      "ar-EG": "تحرّك قطعة فتفتح الطريق لقطعة تانية تكش، والاتنين يكشّوا مع بعض.",
      en: "Move one piece out of the way so another checks too, with both attacking at once.",
    },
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
    },
  },
  {
    id: "endgame",
    level: "intermediate",
    index: "10",
    icon: "\u265A",
    title: { "ar-EG": "النهايات: الملك بيوقف البيدق", en: "Endgames: the king stops the pawn" },
    goal: {
      "ar-EG": "تعرف امتى ملكك يقدر يلحق البيدق قبل ما يترقّى.",
      en: "Know when your king can catch a running pawn before it promotes.",
    },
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
    },
  },
  {
    id: "strategy",
    level: "advanced",
    index: "11",
    icon: "\u2656",
    title: { "ar-EG": "التخطيط: حسّن أسوأ قطعة", en: "Strategy: improve your worst piece" },
    goal: {
      "ar-EG": "تلاقي القطعة اللي مش بتعمل حاجة وتحطها في مكان بتشتغل فيه.",
      en: "Find the piece that does nothing and put it where it works.",
    },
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
    },
  },
];

lessons.forEach((lesson, position) => {
  lesson.index = String(position + 1).padStart(2, "0");
});
