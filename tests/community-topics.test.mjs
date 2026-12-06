import test from "node:test";
import assert from "node:assert/strict";
import { TOPICS, composerTopic, isTopic, topicEmptyKey, topicLabelKey, topicOf } from "../src/features/community/topics.ts";
import { catalogs } from "../src/i18n/translate.ts";

/**
 * The topics are a contract between three places: the database check constraint on posts.topic,
 * the chip row, and the composer. These tests hold the client side of it still, so a topic added
 * in one place and forgotten in another fails here instead of showing an empty chip in Arabic.
 */
test("the feed has the five topics the database allows, in order", () => {
  assert.deepEqual([...TOPICS], ["general", "games", "analysis", "beginners", "tournaments"]);
  assert.equal(new Set(TOPICS).size, TOPICS.length);
});

test("every topic has a label and an empty-state line in every locale", () => {
  for (const [locale, catalog] of Object.entries(catalogs)) {
    for (const topic of TOPICS) {
      const label = topicLabelKey[topic];
      const empty = topicEmptyKey[topic];
      assert.ok(catalog[label], `${locale} is missing ${label}`);
      assert.ok(catalog[empty], `${locale} is missing ${empty}`);
      assert.notEqual(catalog[label].trim(), "", `${locale}.${label} is empty`);
    }
    assert.ok(catalog["community.topicAll"], `${locale} is missing community.topicAll`);
    assert.ok(catalog["community.emptyTopicAction"], `${locale} is missing community.emptyTopicAction`);
  }
});

test("an unknown or missing topic falls back to general instead of breaking the card", () => {
  assert.equal(topicOf("analysis"), "analysis");
  assert.equal(topicOf("spam"), "general");
  assert.equal(topicOf(null), "general");
  assert.equal(topicOf(undefined), "general");
  assert.equal(topicOf(7), "general");
});

test("the composer starts in the topic being read, and in general when nothing is picked", () => {
  assert.equal(composerTopic(null), "general");
  assert.equal(composerTopic("beginners"), "beginners");
});

test("isTopic only accepts the exact slugs", () => {
  assert.equal(isTopic("games"), true);
  assert.equal(isTopic("Games"), false);
  assert.equal(isTopic(""), false);
  assert.equal(isTopic(undefined), false);
});
