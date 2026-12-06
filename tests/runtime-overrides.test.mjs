import test from "node:test";
import assert from "node:assert/strict";
import { setRuntimeOverrides, runtimeOverrideCount, translate } from "../src/i18n/translate.ts";

// The panel writes text into translation_overrides; this is the merge that puts it on screen.

test("saved text replaces the shipped string for that locale only", () => {
  setRuntimeOverrides({ "ar-EG": { "footer.tagline": "نص من اللوحة" } });
  try {
    assert.equal(translate("ar-EG", "footer.tagline"), "نص من اللوحة");
    assert.notEqual(translate("en", "footer.tagline"), "نص من اللوحة");
    assert.equal(runtimeOverrideCount("ar-EG"), 1);
    assert.equal(runtimeOverrideCount("en"), 0);
  } finally {
    setRuntimeOverrides(null);
  }
});

test("clearing the overrides puts the catalog back exactly as it shipped", () => {
  const shipped = translate("ar-EG", "footer.tagline");
  setRuntimeOverrides({ "ar-EG": { "footer.tagline": "نص من اللوحة" } });
  setRuntimeOverrides(null);
  assert.equal(translate("ar-EG", "footer.tagline"), shipped);
  assert.equal(runtimeOverrideCount("ar-EG"), 0);
});

test("an empty or blank saved value never blanks the interface", () => {
  setRuntimeOverrides({ "ar-EG": { "footer.tagline": "   ", "nav.play": "" } });
  try {
    assert.notEqual(translate("ar-EG", "footer.tagline").trim(), "");
    assert.notEqual(translate("ar-EG", "nav.play").trim(), "");
  } finally {
    setRuntimeOverrides(null);
  }
});

test("placeholders in saved text are filled the same way as in the catalog", () => {
  setRuntimeOverrides({ "ar-EG": { "admin.svcDbDetail": "من اللوحة: {profiles}" } });
  try {
    assert.equal(translate("ar-EG", "admin.svcDbDetail", { profiles: 7 }), "من اللوحة: 7");
  } finally {
    setRuntimeOverrides(null);
  }
});

test("a key the panel saved for a locale falls back to the catalog for other keys", () => {
  setRuntimeOverrides({ "ar-EG": { "footer.tagline": "نص من اللوحة" } });
  try {
    assert.equal(translate("ar-EG", "nav.play"), "العب");
  } finally {
    setRuntimeOverrides(null);
  }
});
