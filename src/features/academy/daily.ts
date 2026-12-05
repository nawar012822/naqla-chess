import { lessons as allLessons, type Lesson, type LessonPractice } from "../../content/lessons.ts";
import type { Quiz } from "../../content/quizzes.ts";

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Three practice positions for the day, picked from lessons the person has already finished, so a
 * daily challenge never asks about something that was not taught. The same date gives the same three
 * for everyone with the same progress. Someone who finished nothing gets the first lessons.
 */
export function dailyPractices(dateKey: string, completed: string[], lessons: Lesson[] = allLessons): { id: string; practice: LessonPractice }[] {
  const done = new Set(completed);
  const pool = lessons.filter((lesson) => done.has(lesson.id));
  const source = pool.length >= 3 ? pool : lessons.slice(0, 3);
  const picked: Lesson[] = [];
  let seed = hash(dateKey);
  const left = [...source];
  while (picked.length < Math.min(3, left.length + picked.length) && left.length > 0) {
    const index = seed % left.length;
    picked.push(left.splice(index, 1)[0]);
    seed = hash(String(seed) + dateKey);
  }
  return picked.map((lesson) => ({ id: lesson.id, practice: lesson.practice }));
}

export function dailyQuiz(dateKey: string, completed: string[], lessons: Lesson[] = allLessons): Quiz {
  return {
    level: "beginner",
    title: { "ar-EG": "تحدي النهارده", en: "Today's challenge" },
    intro: {
      "ar-EG": "تلات مواقف من اللي اتعلمته. حلهم النهارده وزوّد أيام تحديك ورا بعض.",
      en: "Three positions from what you have learned. Solve them today and add to your streak.",
    },
    questions: dailyPractices(dateKey, completed, lessons).map((item) => item.practice),
  };
}
