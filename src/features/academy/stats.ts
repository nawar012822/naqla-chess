import { lessons as allLessons, levels as allLevels, type Lesson, type LevelId } from "../../content/lessons.ts";

export type AcademyStats = {
  lessonsDone: number;
  lessonsTotal: number;
  /** 1 to 5: the highest level whose lessons are all done, plus one, capped at the last level. */
  learningLevel: number;
  levelsCompleted: LevelId[];
  quizzesPassed: LevelId[];
  dailyDone: number;
  dailyStreak: number;
};

export function dailyMarker(dateKey: string): string {
  return "daily:" + dateKey;
}

/** Consecutive days ending today (or yesterday, so a streak survives until the day is over). */
export function streakFrom(dates: string[], todayKey: string): number {
  const set = new Set(dates);
  const day = (key: string, back: number) => {
    const [y, m, d] = key.split("-").map(Number);
    const date = new Date(Date.UTC(y, m - 1, d - back));
    return date.toISOString().slice(0, 10);
  };
  let start = set.has(todayKey) ? 0 : set.has(day(todayKey, 1)) ? 1 : -1;
  if (start < 0) return 0;
  let count = 0;
  while (set.has(day(todayKey, start + count))) count += 1;
  return count;
}

export function academyStats(
  completed: string[],
  todayKey: string = new Date().toLocaleDateString("en-CA"),
  lessons: Lesson[] = allLessons,
  levels: { id: LevelId }[] = allLevels,
): AcademyStats {
  const done = new Set(completed);
  const quizzesPassed = levels.map((level) => level.id).filter((id) => done.has("quiz:" + id));
  // A level is complete when its lessons are: the optional quiz no longer counts lessons as done,
  // so passing one can never make a level look finished that the person never worked through.
  const levelsCompleted = levels
    .map((level) => level.id)
    .filter((id) => {
      const inLevel = lessons.filter((lesson) => lesson.level === id);
      return inLevel.length > 0 && inLevel.every((lesson) => done.has(lesson.id));
    });
  let prefix = 0;
  for (const level of levels) {
    if (levelsCompleted.includes(level.id)) prefix += 1;
    else break;
  }
  const days = completed.filter((id) => id.startsWith("daily:")).map((id) => id.slice(6));
  return {
    lessonsDone: lessons.filter((lesson) => done.has(lesson.id)).length,
    lessonsTotal: lessons.length,
    learningLevel: Math.min(prefix + 1, levels.length),
    levelsCompleted,
    quizzesPassed,
    dailyDone: new Set(days).size,
    dailyStreak: streakFrom(days, todayKey),
  };
}
