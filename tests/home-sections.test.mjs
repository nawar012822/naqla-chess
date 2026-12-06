import test from "node:test";
import assert from "node:assert/strict";
import { featuredLesson } from "../src/content/featured-lesson.ts";
import { lessons } from "../src/content/lessons.ts";
import { catalogs } from "../src/i18n/translate.ts";

/**
 * The home page features a lesson and describes the coach and the community. These tests hold the
 * two things that can silently go wrong: the featured lesson drifting away from the academy it
 * claims to be from, and a section shipping without its words in one of the ten languages.
 */

test("the featured lesson is the lesson the academy starts with, word for word", () => {
  const lesson = lessons.find((entry) => entry.id === featuredLesson.id);
  assert.ok(lesson, "the featured lesson id exists in the academy");
  assert.equal(lesson, lessons[0], "the home page features the first lesson the academy teaches");
  assert.equal(featuredLesson.title["ar-EG"], lesson.title["ar-EG"]);
  assert.equal(featuredLesson.title.en, lesson.title.en);
  assert.equal(featuredLesson.can["ar-EG"], lesson.can["ar-EG"]);
  assert.equal(featuredLesson.can.en, lesson.can.en);
  assert.equal(featuredLesson.minutes, lesson.minutes);
  assert.equal(featuredLesson.icon, lesson.icon);
});

test("every new home section has its copy in every language", () => {
  const keys = [
    "home.loading",
    "home.lessonKicker", "home.lessonTitle", "home.lessonMinutes", "home.lessonCount", "home.lessonCta",
    "home.coachKicker", "home.coachTitle", "home.coachLead", "home.coachCardTitle", "home.coachCardBody",
    "home.coachPoint1", "home.coachPoint2", "home.coachPoint3", "home.coachCta",
    "home.analysisCardTitle", "home.analysisCardBody", "home.analysisPoint1", "home.analysisPoint2",
    "home.analysisPoint3", "home.analysisCta",
    "home.communityKicker", "home.communityTitle", "home.communityLead", "home.communityPostsLabel",
    "home.communityTopicsLabel", "home.communityCta", "home.communityEmpty", "home.communityFailed",
    "home.communityMeta", "home.communitySticker", "home.communityImage",
  ];
  for (const [locale, catalog] of Object.entries(catalogs)) {
    for (const key of keys) {
      assert.ok(String(catalog[key] ?? "").trim().length > 0, `${locale} is missing ${key}`);
    }
  }
});
