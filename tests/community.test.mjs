import test from "node:test";
import assert from "node:assert/strict";
import { communityErrorCode, visibilityHintKey } from "../src/features/community/api.ts";

test("database errors become the codes the page translates", () => {
  assert.equal(communityErrorCode("Please sign in to post"), "notSignedIn");
  assert.equal(communityErrorCode("This account is suspended"), "suspended");
  assert.equal(communityErrorCode("Too many posts, slow down"), "tooMany");
  assert.equal(communityErrorCode("Post is too short"), "tooShort");
  assert.equal(communityErrorCode("Post body is empty"), "tooShort");
  assert.equal(communityErrorCode("Post is too long"), "tooLong");
  assert.equal(communityErrorCode("This post is not available to you"), "notVisible");
  assert.equal(communityErrorCode("Only the author can delete this post"), "forbidden");
  assert.equal(communityErrorCode("permission denied for function delete_post"), "forbidden");
  assert.equal(communityErrorCode("You can only share your own game"), "ownGameOnly");
  assert.equal(communityErrorCode("socket hang up"), "failed");
  assert.equal(communityErrorCode(""), "failed");
});

test("longer phrases win over the shorter ones inside them", () => {
  assert.equal(communityErrorCode("Comment is too long"), "tooLong");
  assert.equal(communityErrorCode("Comment is too short"), "tooShort");
});

test("every visibility explains itself in the composer", () => {
  assert.equal(visibilityHintKey("public"), "community.visPublicHint");
  assert.equal(visibilityHintKey("friends"), "community.visFriendsHint");
  assert.equal(visibilityHintKey("private"), "community.visPrivateHint");
});
