import test from "node:test";
import assert from "node:assert/strict";
import {
  ACHIEVEMENTS,
  DEFAULT_PRIVACY,
  achievementProgress,
  learningSummary,
  normalizeHandle,
  publicProfilePath,
  readActivity,
  readPrivacy,
  validateBio,
  validateDisplayName,
  validateHandle,
} from "../src/features/account/profile.ts";
import { levels, lessons } from "../src/content/lessons.ts";

test("privacy starts private and only boolean values are trusted", () => {
  assert.equal(DEFAULT_PRIVACY.public, false);
  assert.equal(readPrivacy(null).public, false);
  assert.equal(readPrivacy({}).showBio, true);
  assert.equal(readPrivacy({ public: true }).public, true);
  // Strings and numbers are not booleans: a stored "false" must not read as on.
  assert.equal(readPrivacy({ public: "false" }).public, false);
  assert.equal(readPrivacy({ showGames: 1 }).showGames, false);
  assert.equal(readPrivacy(["public"]).public, false);
});

test("handles are lowercase, 3 to 20 characters, and reserved names are refused", () => {
  assert.equal(normalizeHandle("  Ahmed_1 "), "ahmed_1");
  assert.equal(validateHandle("Ahmed_1"), null);
  assert.equal(validateHandle("ab"), "format");
  assert.equal(validateHandle(""), "empty");
  assert.equal(validateHandle("has space"), "format");
  assert.equal(validateHandle("اسم"), "format");
  assert.equal(validateHandle("a".repeat(21)), "format");
  assert.equal(validateHandle("admin"), "reserved");
  assert.equal(validateHandle("naqla"), "reserved");
});

test("display names and bios have real limits", () => {
  assert.equal(validateDisplayName(""), "empty");
  assert.equal(validateDisplayName("a"), "short");
  assert.equal(validateDisplayName("أحمد"), null);
  assert.equal(validateDisplayName("a".repeat(41)), "long");
  assert.equal(validateBio("short"), null);
  assert.equal(validateBio("a".repeat(301)), "long");
});

test("the public address is a plain link with the handle encoded", () => {
  assert.equal(publicProfilePath("Ahmed_1"), "/player?u=ahmed_1");
  assert.equal(publicProfilePath(null), null);
  assert.equal(publicProfilePath("  "), null);
});

test("activity numbers are read as whole counts, never negative", () => {
  const activity = readActivity({
    games: 3.9,
    reviews: -2,
    tournaments: "4",
    active_days: 2,
    lessons: 5,
    quiz_passed: true,
    progress: ["opening", 7, "quiz:beginner"],
  });
  assert.equal(activity.games, 3);
  assert.equal(activity.reviews, 0);
  assert.equal(activity.tournaments, 0);
  assert.equal(activity.activeDays, 2);
  assert.equal(activity.lessons, 5);
  assert.equal(activity.quizPassed, true);
  assert.deepEqual(activity.progress, ["opening", "quiz:beginner"]);
  assert.deepEqual(readActivity(null).progress, []);
});

test("the learning level counts finished levels, not finished lessons", () => {
  const firstLevel = lessons.filter((lesson) => lesson.level === levels[0].id);
  const oneLesson = learningSummary([firstLevel[0].id], levels, lessons);
  assert.equal(oneLesson.levelIndex, 0);
  assert.equal(oneLesson.lessonsDone, 1);
  assert.equal(oneLesson.levelLessonsTotal, firstLevel.length);

  const levelOneDone = learningSummary(firstLevel.map((lesson) => lesson.id), levels, lessons);
  assert.equal(levelOneDone.levelIndex, 1);
  assert.equal(levelOneDone.currentLevel?.id, levels[1].id);
  assert.ok(levelOneDone.nextLesson);

  const quizOnly = learningSummary(["quiz:" + levels[0].id], levels, lessons);
  assert.equal(quizOnly.levelIndex, 1);

  const everything = learningSummary([...lessons.map((lesson) => lesson.id)], levels, lessons);
  assert.equal(everything.levelIndex, levels.length);
  assert.equal(everything.currentLevel, null);
  assert.equal(everything.nextLesson, null);
});

test("achievement progress is measured against the real counts and caps at the goal", () => {
  const activity = {
    games: 4,
    reviews: 6,
    tournaments: 0,
    activeDays: 9,
    lessons: 2,
    quizPassed: false,
    progress: [],
  };
  const progress = achievementProgress(activity, ["first_game", "reviews_5"]);
  const byCode = Object.fromEntries(progress.map((item) => [item.code, item]));
  assert.equal(byCode.first_game.earned, true);
  assert.equal(byCode.reviews_5.earned, true);
  assert.equal(byCode.reviews_20.earned, false);
  assert.equal(byCode.reviews_20.current, 6);
  assert.equal(byCode.active_week.current, 3);
  assert.equal(byCode.lessons_3.current, 2);
  assert.equal(byCode.level_quiz.earned, false);
  // A granted code that is not in the catalogue is ignored, not rendered.
  assert.equal(achievementProgress(activity, ["unknown_code"]).length, ACHIEVEMENTS.length);
});

test("review stats add up the real rows and only compare when there is enough to compare", async () => {
  const { summariseReviews } = await import("../src/features/account/profile.ts");
  const empty = summariseReviews([]);
  assert.equal(empty.games, 0);
  assert.equal(empty.blundersPerGame, 0);
  assert.equal(empty.trend, "unknown");

  const row = (blunders) => ({ created_at: "2026-12-05", plies: 40, blunders, mistakes: 1, inaccuracies: 2 });
  const two = summariseReviews([row(3), row(1)]);
  assert.equal(two.games, 2);
  assert.equal(two.blunders, 4);
  assert.equal(two.mistakes, 2);
  assert.equal(two.inaccuracies, 4);
  assert.equal(two.blundersPerGame, 2);
  assert.equal(two.flaggedPerGame, 5);
  assert.equal(two.trend, "unknown");

  // newest first: fewer blunders now than before reads as better
  const better = summariseReviews([row(1), row(1), row(1), row(4), row(4), row(4)]);
  assert.equal(better.trend, "better");
  const worse = summariseReviews([row(5), row(5), row(5), row(1), row(1), row(1)]);
  assert.equal(worse.trend, "worse");
  const steady = summariseReviews([row(2), row(2), row(2), row(2), row(2), row(2)]);
  assert.equal(steady.trend, "steady");
});
