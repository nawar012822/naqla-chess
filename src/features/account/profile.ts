import type { Lesson, Level } from "../../content/lessons.ts";

/**
 * The account-side rules that do not need a network: what a handle may look like, what the
 * privacy switches mean, how far the learner is, and how each achievement is measured.
 * Everything here is pure so the tests can prove it.
 */

export type Privacy = {
  /** A public profile exists at /player?u=<handle> at all. */
  public: boolean;
  showBio: boolean;
  showJoined: boolean;
  showLearning: boolean;
  showAchievements: boolean;
  showGames: boolean;
  showStats: boolean;
  showRatings: boolean;
  showTournaments: boolean;
};

/** Private by default: nothing is published until the owner turns it on. */
export const DEFAULT_PRIVACY: Privacy = {
  public: false,
  showBio: true,
  showJoined: true,
  showLearning: true,
  showAchievements: true,
  showGames: false,
  showStats: true,
  showRatings: true,
  showTournaments: true,
};

const PRIVACY_KEYS: (keyof Privacy)[] = [
  "public",
  "showBio",
  "showJoined",
  "showLearning",
  "showAchievements",
  "showGames",
  "showStats",
  "showRatings",
  "showTournaments",
];

/** Merge a stored jsonb value with the defaults, ignoring anything that is not a boolean. */
export function readPrivacy(value: unknown): Privacy {
  const source = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const result = { ...DEFAULT_PRIVACY };
  for (const key of PRIVACY_KEYS) {
    const stored = source[key];
    if (typeof stored === "boolean") result[key] = stored;
  }
  return result;
}

export const HANDLE_PATTERN = /^[a-z0-9_]{3,20}$/;

/** Handles are stored lowercase: the public address must not depend on capitalisation. */
export function normalizeHandle(input: string): string {
  return input.trim().toLowerCase();
}

/** Names that would collide with a route or imply an official account. */
export const RESERVED_HANDLES = [
  "admin",
  "api",
  "account",
  "coach",
  "help",
  "naqla",
  "owner",
  "player",
  "profile",
  "settings",
  "support",
  "system",
];

export type FieldProblem = "empty" | "format" | "reserved" | "short" | "long" | null;

export function validateHandle(input: string): FieldProblem {
  const handle = normalizeHandle(input);
  if (handle === "") return "empty";
  if (!HANDLE_PATTERN.test(handle)) return "format";
  if (RESERVED_HANDLES.includes(handle)) return "reserved";
  return null;
}

export function validateDisplayName(input: string): FieldProblem {
  const name = input.trim();
  if (name === "") return "empty";
  if (name.length < 2) return "short";
  if (name.length > 40) return "long";
  return null;
}

export function validateBio(input: string): FieldProblem {
  return input.trim().length > 300 ? "long" : null;
}

/** The public address of a profile. A plain link, not a router path: it carries a query string. */
export function publicProfilePath(handle: string | null): string | null {
  const clean = handle ? normalizeHandle(handle) : "";
  return clean ? `/player?u=${encodeURIComponent(clean)}` : null;
}

export type ActivitySummary = {
  games: number;
  reviews: number;
  tournaments: number;
  activeDays: number;
  lessons: number;
  quizPassed: boolean;
  progress: string[];
  /** Finished online games won, and the longest run of wins in a row. */
  wins: number;
  winStreak: number;
  /** How far the best chess rating rose from the first rated game, and the highest it reached. */
  ratingGain: number;
  peakRating: number;
  puzzlesSolved: number;
  puzzleRating: number;
  /** Longest run of consecutive days with the daily puzzle solved. */
  puzzleStreak: number;
  /** Longest run of consecutive days with the academy daily challenge done. */
  dailyLessonStreak: number;
  /** Academy level quizzes passed. */
  quizzes: number;
  tournamentPodiums: number;
  tournamentWins: number;
};

export const EMPTY_ACTIVITY: ActivitySummary = {
  games: 0,
  reviews: 0,
  tournaments: 0,
  activeDays: 0,
  lessons: 0,
  quizPassed: false,
  progress: [],
  wins: 0,
  winStreak: 0,
  ratingGain: 0,
  peakRating: 0,
  puzzlesSolved: 0,
  puzzleRating: 0,
  puzzleStreak: 0,
  dailyLessonStreak: 0,
  quizzes: 0,
  tournamentPodiums: 0,
  tournamentWins: 0,
};

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/** Turn the jsonb that my_activity_summary returns into typed numbers. */
export function readActivity(value: unknown): ActivitySummary {
  const source = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const progress = Array.isArray(source.progress)
    ? source.progress.filter((item): item is string => typeof item === "string")
    : [];
  return {
    games: count(source.games),
    reviews: count(source.reviews),
    tournaments: count(source.tournaments),
    activeDays: count(source.active_days),
    lessons: count(source.lessons),
    quizPassed: source.quiz_passed === true,
    progress,
    wins: count(source.wins),
    winStreak: count(source.win_streak),
    ratingGain: count(source.rating_gain),
    peakRating: count(source.peak_rating),
    puzzlesSolved: count(source.puzzles_solved),
    puzzleRating: count(source.puzzle_rating),
    puzzleStreak: count(source.puzzle_streak),
    dailyLessonStreak: count(source.daily_lesson_streak),
    quizzes: count(source.quizzes),
    tournamentPodiums: count(source.tournament_podiums),
    tournamentWins: count(source.tournament_wins),
  };
}

export type LearningSummary = {
  /** How many levels are finished, 0 to levels.length. */
  levelIndex: number;
  /** The level being worked on now, or null when every level is finished. */
  currentLevel: Level | null;
  lessonsDone: number;
  totalLessons: number;
  levelLessonsDone: number;
  levelLessonsTotal: number;
  nextLesson: Lesson | null;
};

function quizMarker(levelId: string): string {
  return "quiz:" + levelId;
}

/** How far the person is through the academy, from the stored lesson ids. */
export function learningSummary(completed: string[], levels: Level[], lessons: Lesson[]): LearningSummary {
  const done = new Set(completed);
  let levelIndex = 0;
  for (const level of levels) {
    const levelLessons = lessons.filter((lesson) => lesson.level === level.id);
    const finished =
      done.has(quizMarker(level.id)) || (levelLessons.length > 0 && levelLessons.every((lesson) => done.has(lesson.id)));
    if (!finished) break;
    levelIndex += 1;
  }

  const currentLevel = levels[levelIndex] ?? null;
  const currentLessons = currentLevel ? lessons.filter((lesson) => lesson.level === currentLevel.id) : [];
  const lessonsDone = lessons.filter((lesson) => done.has(lesson.id)).length;

  return {
    levelIndex,
    currentLevel,
    lessonsDone,
    totalLessons: lessons.length,
    levelLessonsDone: currentLessons.filter((lesson) => done.has(lesson.id)).length,
    levelLessonsTotal: currentLessons.length,
    nextLesson: lessons.find((lesson) => !done.has(lesson.id)) ?? null,
  };
}

export type AchievementCategory = "games" | "rating" | "puzzles" | "coach" | "academy" | "tournament" | "streak";

export type AchievementDef = {
  code: string;
  category: AchievementCategory;
  icon: string;
  /** The number that unlocks it. */
  goal: number;
};

/**
 * The catalogue the interface draws. The same codes exist in the achievements table, and the
 * database function is the only thing that grants them: this list never awards anything.
 */
export const ACHIEVEMENTS: AchievementDef[] = [
  { code: "first_game", category: "games", icon: "\u265F", goal: 1 },
  { code: "first_win", category: "games", icon: "\u265A", goal: 1 },
  { code: "wins_10", category: "games", icon: "\u265A", goal: 10 },
  { code: "win_streak_3", category: "games", icon: "\u265E", goal: 3 },
  { code: "win_streak_5", category: "games", icon: "\u265E", goal: 5 },
  { code: "rating_up_100", category: "rating", icon: "\u2191", goal: 100 },
  { code: "rating_1400", category: "rating", icon: "\u2191", goal: 1400 },
  { code: "rating_1600", category: "rating", icon: "\u2191", goal: 1600 },
  { code: "puzzles_10", category: "puzzles", icon: "\u2726", goal: 10 },
  { code: "puzzles_50", category: "puzzles", icon: "\u2726", goal: 50 },
  { code: "puzzles_200", category: "puzzles", icon: "\u2726", goal: 200 },
  { code: "puzzle_streak_3", category: "puzzles", icon: "\u2600", goal: 3 },
  { code: "puzzle_streak_7", category: "puzzles", icon: "\u2600", goal: 7 },
  { code: "puzzle_streak_30", category: "puzzles", icon: "\u2600", goal: 30 },
  { code: "puzzle_rating_1150", category: "puzzles", icon: "\u2605", goal: 1150 },
  { code: "puzzle_rating_1600", category: "puzzles", icon: "\u2605", goal: 1600 },
  { code: "first_review", category: "coach", icon: "\u270E", goal: 1 },
  { code: "reviews_5", category: "coach", icon: "\u270E", goal: 5 },
  { code: "reviews_20", category: "coach", icon: "\u270E", goal: 20 },
  { code: "lessons_3", category: "academy", icon: "\u25A3", goal: 3 },
  { code: "lessons_6", category: "academy", icon: "\u25A3", goal: 6 },
  { code: "level_quiz", category: "academy", icon: "\u2605", goal: 1 },
  { code: "quizzes_3", category: "academy", icon: "\u2605", goal: 3 },
  { code: "quizzes_5", category: "academy", icon: "\u2605", goal: 5 },
  { code: "daily_lesson_3", category: "academy", icon: "\u2600", goal: 3 },
  { code: "daily_lesson_7", category: "academy", icon: "\u2600", goal: 7 },
  { code: "first_tournament", category: "tournament", icon: "\u265C", goal: 1 },
  { code: "tournament_podium", category: "tournament", icon: "\u265C", goal: 1 },
  { code: "tournament_winner", category: "tournament", icon: "\u265C", goal: 1 },
  { code: "active_week", category: "streak", icon: "\u2600", goal: 3 },
];

/** The order the panel groups the catalogue in. */
export const ACHIEVEMENT_CATEGORIES: AchievementCategory[] = ["games", "rating", "puzzles", "academy", "coach", "tournament", "streak"];

/** How many real events the person has towards one achievement. */
export function achievementCurrent(code: string, activity: ActivitySummary): number {
  // `?? 0` keeps an older summary (without the newer keys) from turning into NaN.
  switch (code) {
    case "first_game":
      return activity.games;
    case "first_win":
    case "wins_10":
      return activity.wins ?? 0;
    case "win_streak_3":
    case "win_streak_5":
      return activity.winStreak ?? 0;
    case "rating_up_100":
      return activity.ratingGain ?? 0;
    case "rating_1400":
    case "rating_1600":
      return activity.peakRating ?? 0;
    case "puzzles_10":
    case "puzzles_50":
    case "puzzles_200":
      return activity.puzzlesSolved ?? 0;
    case "puzzle_streak_3":
    case "puzzle_streak_7":
    case "puzzle_streak_30":
      return activity.puzzleStreak ?? 0;
    case "puzzle_rating_1150":
    case "puzzle_rating_1600":
      return activity.puzzleRating ?? 0;
    case "first_review":
    case "reviews_5":
    case "reviews_20":
      return activity.reviews;
    case "lessons_3":
    case "lessons_6":
      return activity.lessons;
    case "level_quiz":
      return activity.quizPassed ? 1 : 0;
    case "quizzes_3":
    case "quizzes_5":
      return activity.quizzes ?? 0;
    case "daily_lesson_3":
    case "daily_lesson_7":
      return activity.dailyLessonStreak ?? 0;
    case "first_tournament":
      return activity.tournaments;
    case "tournament_podium":
      return activity.tournamentPodiums ?? 0;
    case "tournament_winner":
      return activity.tournamentWins ?? 0;
    case "active_week":
      return activity.activeDays;
    default:
      return 0;
  }
}

export type AchievementProgress = AchievementDef & { current: number; earned: boolean };

export function achievementProgress(activity: ActivitySummary, earnedCodes: string[]): AchievementProgress[] {
  const earned = new Set(earnedCodes);
  return ACHIEVEMENTS.map((def) => ({
    ...def,
    current: Math.min(achievementCurrent(def.code, activity), def.goal),
    earned: earned.has(def.code),
  }));
}

export type ReviewRow = {
  created_at: string;
  plies: number;
  blunders: number;
  mistakes: number;
  inaccuracies: number;
};

export type ReviewStats = {
  games: number;
  blunders: number;
  mistakes: number;
  inaccuracies: number;
  /** Flagged moves per game, one decimal place: a real average, not a rounded guess. */
  blundersPerGame: number;
  flaggedPerGame: number;
  /** The newest half against the older half, when there are enough games to compare. */
  trend: "better" | "worse" | "steady" | "unknown";
};

/** Turn the saved reviews into the numbers the profile shows. Nothing is invented. */
export function summariseReviews(rows: ReviewRow[]): ReviewStats {
  const games = rows.length;
  const sum = (pick: (row: ReviewRow) => number) => rows.reduce((total, row) => total + Math.max(0, pick(row) || 0), 0);
  const blunders = sum((row) => row.blunders);
  const mistakes = sum((row) => row.mistakes);
  const inaccuracies = sum((row) => row.inaccuracies);
  const flagged = blunders + mistakes + inaccuracies;

  let trend: ReviewStats["trend"] = "unknown";
  if (games >= 6) {
    // rows are newest first
    const half = Math.floor(games / 2);
    const recent = rows.slice(0, half);
    const older = rows.slice(half);
    const average = (list: ReviewRow[]) => list.reduce((total, row) => total + row.blunders, 0) / Math.max(1, list.length);
    const change = average(recent) - average(older);
    trend = change <= -0.5 ? "better" : change >= 0.5 ? "worse" : "steady";
  }

  return {
    games,
    blunders,
    mistakes,
    inaccuracies,
    blundersPerGame: games ? Math.round((blunders / games) * 10) / 10 : 0,
    flaggedPerGame: games ? Math.round((flagged / games) * 10) / 10 : 0,
    trend,
  };
}
