import type { Localized } from "./lessons.ts";

/**
 * The one lesson the home page features, carried as data.
 *
 * The home page is the only route left in the entry bundle, so it must not import
 * src/content/lessons.ts (127 KB of lesson text) to read a single title. This module holds the
 * first lesson in the academy order and nothing else; tests/home-sections.test.mjs fails if it
 * stops matching the real lesson, so the card cannot drift away from the academy.
 */
export const featuredLesson: {
  id: string;
  index: string;
  icon: string;
  minutes: number;
  title: Localized;
  can: Localized;
} = {
  id: "board",
  index: "01",
  icon: "\u25a6",
  minutes: 4,
  title: { "ar-EG": "الرقعة والمربعات", en: "The board and its squares" },
  can: {
    "ar-EG": "هتعرف أسماء المربعات وتحرّك الملك على الرقعة",
    en: "Name the squares and move the king on the board",
  },
};
