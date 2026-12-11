import test from "node:test";
import assert from "node:assert/strict";
import { inputLanguage, polishEnglish } from "../lib/conversation.js";
import { lightHumanize } from "../lib/humanize.js";
import {
  languageProbeRanges,
  speechSegments,
  transcriptionPrefix,
} from "../lib/whisper-input.js";

test("Un changement de langue rapide peut être vérifié entre deux mots", () => {
  const pcm = new Float32Array(36000).fill(0.08);
  pcm.fill(0, 16000, 17600);
  pcm.fill(0, 23000, 23480);
  assert.deepEqual(languageProbeRanges(pcm), [
    [0, 16800],
    [16800, 36000],
  ]);
});

test("voice uses acoustic language scores, then transcribes the original words", () => {
  const tokens = transcriptionPrefix({
    lang_to_id: { "<|ar|>": 1, "<|fr|>": 2, "<|en|>": 3 },
    task_to_id: { transcribe: 4 },
    no_timestamps_token_id: 5,
  });
  for (const id of [1, 2, 3]) {
    const scores = Float32Array.of(100, 0, 0, 0, 0, 0);
    scores[id] = 20;
    assert.equal(tokens([[0]], { data: scores }).data.indexOf(0), id);
  }
  assert.equal(
    tokens([[0, 1]], { data: new Float32Array(6) }).data.indexOf(0),
    4,
  );
  assert.equal(
    tokens([[0, 1, 4]], { data: new Float32Array(6) }).data.indexOf(0),
    5,
  );
  const pcm = new Float32Array(16000 * 4);
  pcm.fill(0.3, 600, 16000);
  pcm.fill(0.12, 32000, 48000);
  assert.equal(speechSegments(pcm).length, 2);
  assert.equal(speechSegments(new Float32Array(16000)).length, 0);
});

test("English, French and Arabizi notes take distinct writing paths", () => {
  assert.equal(inputLanguage("I designed the 3D model.", "fr"), "en");
  assert.equal(inputLanguage("We tested the B2B prototype.", "fr"), "en");
  assert.equal(inputLanguage("Nous avons testé le prototype.", "en"), "fr");
  assert.equal(inputLanguage("khdemt 3la", "en"), "arabizi");
  assert.equal(inputLanguage("مشروع ختم الدراسة", "en"), "ar");
  assert.equal(
    inputLanguage("Renomme le chapitre I en Cadre du service", "fr"),
    "fr",
  );
  for (const mixed of [
    "خدمت على une application and we used Python",
    "khdemt avec Django and we tested it",
    "Nous avons fini and we tested it",
    "حبيت API Flask",
  ])
    assert.equal(inputLanguage(mixed, "fr"), "mixed");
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
