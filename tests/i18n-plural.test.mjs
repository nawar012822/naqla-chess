import test from "node:test";
import assert from "node:assert/strict";
import { countLabel, countNoun } from "../src/i18n/plural.ts";
import { arEG } from "../src/i18n/locales/ar-EG.ts";
import { en } from "../src/i18n/locales/en.ts";

const arMistakes = { one: arEG["coach.mistakeOne"], two: arEG["coach.mistakeTwo"], many: arEG["coach.mistakes"] };
const arBlunders = { one: arEG["coach.blunderOne"], two: arEG["coach.blunderTwo"], many: arEG["coach.blunders"] };
const arInaccuracies = { one: arEG["coach.inaccuracyOne"], two: arEG["coach.inaccuracyTwo"], many: arEG["coach.inaccuracies"] };
const enMistakes = { one: en["coach.mistakeOne"], two: en["coach.mistakeTwo"], many: en["coach.mistakes"] };

test("Arabic uses singular, dual, plural, then singular again from eleven", () => {
  const cases = [
    [0, "أخطاء"],
    [1, "خطأ"],
    [2, "خطأين"],
    [3, "أخطاء"],
    [10, "أخطاء"],
    [11, "خطأ"],
    [100, "خطأ"],
  ];
  for (const [count, expected] of cases) {
    assert.equal(countNoun("ar-EG", count, arMistakes), expected, `count ${count}`);
  }
});

test("Arabic keeps the same boundaries for blunders and inaccuracies", () => {
  assert.deepEqual(
    [0, 1, 2, 3, 10, 11, 100].map((n) => countNoun("ar-EG", n, arBlunders)),
    ["أخطاء فادحة", "خطأ فادح", "خطأين فادحين", "أخطاء فادحة", "أخطاء فادحة", "خطأ فادح", "خطأ فادح"],
  );
  assert.deepEqual(
    [0, 1, 2, 3, 10, 11, 100].map((n) => countNoun("ar-EG", n, arInaccuracies)),
    ["عدم دقة", "عدم دقة", "عدم دقتين", "عدم دقة", "عدم دقة", "عدم دقة", "عدم دقة"],
  );
});

test("other locales take the singular for one and the plural otherwise", () => {
  for (const count of [0, 2, 3, 10, 11, 100]) {
    assert.equal(countNoun("en", count, enMistakes), "mistakes", `count ${count}`);
  }
  assert.equal(countNoun("en", 1, enMistakes), "mistake");
});

test("the label carries the number with the right noun", () => {
  assert.equal(countLabel("ar-EG", 1, arMistakes), "1 خطأ");
  assert.equal(countLabel("ar-EG", 0, arBlunders), "0 أخطاء فادحة");
  assert.equal(countLabel("ar-EG", 11, arBlunders), "11 خطأ فادح");
  assert.equal(countLabel("en", 1, enMistakes), "1 mistake");
  assert.equal(countLabel("en", 3, enMistakes), "3 mistakes");
});

test("negative and fractional counts do not break the choice", () => {
  assert.equal(countNoun("ar-EG", -1, arMistakes), "خطأ");
  assert.equal(countNoun("ar-EG", 1.7, arMistakes), "خطأ");
});
