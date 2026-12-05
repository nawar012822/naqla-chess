import type { Lesson, LevelId } from "../../content/lessons.ts";

/**
 * Hard gate: a lesson opens only when every lesson before it is finished, or when the
 * person passed the placement quiz for that lesson's level (or a later one). Passing a
 * level quiz counts every earlier lesson as done, which is what the owner asked for.
 */
export function quizMarker(levelId: LevelId): string {
  return "quiz:" + levelId;
}

export function lessonsBefore(all: Lesson[], lesson: Lesson): Lesson[] {
  return all.slice(0, all.findIndex((item) => item.id === lesson.id));
}

export function isLessonUnlocked(all: Lesson[], lesson: Lesson, completed: string[], levelOrder?: LevelId[]): boolean {
  const done = new Set(completed);
  if (done.has(lesson.id)) return true;
  if (done.has(quizMarker(lesson.level))) return true;
  // A quiz for a later level also covers this lesson (levels were added over time, so older saved progress may not list every lesson).
  if (levelOrder) {
    const from = levelOrder.indexOf(lesson.level);
    if (from >= 0 && levelOrder.slice(from + 1).some((level) => done.has(quizMarker(level)))) return true;
  }
  return lessonsBefore(all, lesson).every((item) => done.has(item.id));
}

/** Lessons a passed quiz should mark as done: everything up to and including that level. */
export function lessonsCoveredByQuiz(all: Lesson[], levelId: LevelId, levels: { id: LevelId }[]): string[] {
  const order = levels.map((level) => level.id);
  const cut = order.indexOf(levelId);
  if (cut < 0) return [];
  const allowed = new Set(order.slice(0, cut + 1));
  return all.filter((lesson) => allowed.has(lesson.level)).map((lesson) => lesson.id);
}
