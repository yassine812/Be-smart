import test from "node:test";
import assert from "node:assert/strict";
import { inputLanguage, polishEnglish } from "../lib/conversation.js";
import { lightHumanize } from "../lib/humanize.js";
import { speechLanguage } from "../lib/languages.js";

test("all three dictation selections reach their native and transcription models", () => {
  for (const [locale, code, whisper] of [
    ["en-US", "en", "english"],
    ["ar-TN", "ar", "arabic"],
    ["fr-FR", "fr", "french"],
  ]) {
    assert.equal(speechLanguage(locale).code, code);
    assert.equal(speechLanguage(locale).whisper, whisper);
  }
});

test("English, French and Arabizi notes take distinct writing paths", () => {
  assert.equal(inputLanguage("I designed the 3D model.", "en-US", "fr"), "en");
  assert.equal(
    inputLanguage("We tested the B2B prototype.", "en-US", "fr", true),
    "en",
  );
  assert.equal(
    inputLanguage("Nous avons testé le prototype.", "ar-TN", "en"),
    "fr",
  );
  assert.equal(inputLanguage("khdemt 3la projet", "ar-TN", "en"), "arabizi");
  assert.equal(inputLanguage("مشروع ختم الدراسة", "ar-TN", "en"), "ar");
  assert.equal(
    polishEnglish("my project focuses on tracking water use", "subject"),
    "Tracking water use",
  );
  assert.equal(
    polishEnglish("i tested 3 sensors", "results"),
    "I tested 3 sensors.",
  );
});

test("English style edits preserve measurements, quotes and references", () => {
  assert.equal(
    lightHumanize(
      "In order to verify “the result”, we repeated 3 tests [12].",
      "report",
      "en",
    ),
    "To verify “the result”, we repeated 3 tests [12].",
  );
});
