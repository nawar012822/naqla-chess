import { levels, type Lesson, type LessonPractice, type Level, type LevelId } from "../../content/lessons.ts";
import type { Quiz } from "../../content/quizzes.ts";

/**
 * The academy sequence: the order the lessons come in, what follows a lesson, and the ten-lesson
 * reviews that sit in it.
 *
 * The order is the lesson catalog's own array order (src/content/lessons.ts), which is also the
 * order the page draws and the order the owner reads. Nothing here decides the order:
 * tests/academy-order.test.mjs holds the catalog to src/content/paths.ts so the two cannot drift.
 *
 * Lessons carry no gate between them. The one thing that stands in the sequence is a review every
 * ten lessons, and it only gates the lessons after it, never a lesson already finished.
 */

/** A review checkpoint sits after every tenth lesson of the sequence. */
export const REVIEW_EVERY = 10;

export type ReviewCheckpoint = {
  /** Stored in progress, e.g. "review:10". */
  id: string;
  /** Position of the last lesson the review covers; it must be passed before anything after it opens. */
  after: number;
  /** First and last lesson positions it covers, one-based. */
  from: number;
  to: number;
  /** The five covered lessons it asks about: every other one, in sequence order. */
  questionIds: string[];
};

/** Progress marker for a passed level quiz. The quiz is optional and marks no lesson as done. */
export function quizMarker(levelId: LevelId): string {
  return "quiz:" + levelId;
}

export function reviewMarker(after: number): string {
  return "review:" + after;
}

/**
 * The reviews in a sequence of this length. A review exists only where it gates something, so 44
 * lessons get reviews after 10, 20, 30 and 40, and the last block of four has none after it: there
 * is nothing left to unlock, and a test that gates nothing would only be a formality.
 */
export function reviewCheckpointsFor(sequence: Lesson[]): ReviewCheckpoint[] {
  const out: ReviewCheckpoint[] = [];
  for (let after = REVIEW_EVERY; after < sequence.length; after += REVIEW_EVERY) {
    const covered = sequence.slice(after - REVIEW_EVERY, after);
    out.push({
      id: reviewMarker(after),
      after,
      from: after - REVIEW_EVERY + 1,
      to: after,
      questionIds: covered.filter((_, index) => index % 2 === 0).map((lesson) => lesson.id),
    });
  }
  return out;
}

/** One-based position of a lesson in the sequence, or 0 when it is not in it. */
export function positionOf(sequence: Lesson[], lessonId: string): number {
  return sequence.findIndex((lesson) => lesson.id === lessonId) + 1;
}

/**
 * The review standing between this lesson and the person, or null when the lesson is open.
 * A lesson already finished is never re-gated: what someone has done stays theirs.
 */
export function gateForLesson(
  sequence: Lesson[],
  lesson: Lesson,
  completed: string[],
  checkpoints: ReviewCheckpoint[],
): ReviewCheckpoint | null {
  if (completed.includes(lesson.id)) return null;
  const position = positionOf(sequence, lesson.id);
  if (position < 1) return null;
  return checkpoints.find((checkpoint) => checkpoint.after < position && !completed.includes(checkpoint.id)) ?? null;
}

export type NextTarget =
  | { kind: "lesson"; lesson: Lesson }
  | { kind: "level"; level: Level; lesson: Lesson }
  | { kind: "end" };

export type NextStep = {
  target: NextTarget;
  /** The review that has to be passed before the target opens, when there is one. */
  gate: ReviewCheckpoint | null;
};

/** What comes after a lesson: the next lesson, the first lesson of the next level, or the end. */
export function nextStepAfter(
  sequence: Lesson[],
  lessonId: string,
  completed: string[],
  checkpoints: ReviewCheckpoint[],
): NextStep | null {
  const index = sequence.findIndex((lesson) => lesson.id === lessonId);
  if (index < 0) return null;
  const next = sequence[index + 1];
  if (!next) return { target: { kind: "end" }, gate: null };
  const gate = gateForLesson(sequence, next, completed, checkpoints);
  const level = next.level === sequence[index].level ? null : levels.find((item) => item.id === next.level) ?? null;
  return { target: level ? { kind: "level", level, lesson: next } : { kind: "lesson", lesson: next }, gate };
}

/** The review as a quiz: the covered lessons' own positions, prompts and answers. */
export function reviewQuiz(checkpoint: ReviewCheckpoint, sequence: Lesson[]): Quiz {
  const byId = new Map(sequence.map((lesson) => [lesson.id, lesson]));
  const covered = sequence.slice(checkpoint.from - 1, checkpoint.to);
  const last = covered[covered.length - 1] ?? sequence[0];
  return {
    level: last.level,
    title: {
      "ar-EG": `مراجعة الدروس من ${checkpoint.from} إلى ${checkpoint.to}`,
      en: `Review of lessons ${checkpoint.from} to ${checkpoint.to}`,
    },
    intro: {
      "ar-EG": "خمس مواقف من العشر دروس اللي فاتوا. المراجعة دي بتفتح اللي بعدها، ومش بتقفل أي درس وراك.",
      en: "Five positions from the ten lessons before this point. Passing it opens what comes next, and nothing behind you is ever locked.",
    },
    questions: checkpoint.questionIds
      .map((id) => byId.get(id)?.practice)
      .filter((practice): practice is LessonPractice => Boolean(practice)),
  };
}
