import test from "node:test";
import assert from "node:assert/strict";
import {
  genericSchool,
  genericProgram,
  schools,
  programKey,
  matchingGuides,
} from "../lib/catalog.js";
import { writingTasks } from "../lib/drafting.js";
import { makeReport, presentationContent, makeDeck } from "../lib/export.js";
import { applySlide } from "../lib/patch-slides.js";
import { applyWord, inspect } from "../lib/inspect.js";
import {
  writeOffice,
  openOffice,
  tags,
  part,
  attr,
  A,
  W,
} from "../lib/office.js";
const profile = [genericSchool, genericProgram];
const facts = {
  language: "en",
  student: "Test student",
  subject: "Water monitoring",
  explanation: "The project compares readings.",
  method: "Measurements were grouped by workshop.",
  implementation: "I built a dashboard.",
  results: "Twelve records were verified.",
  limits: "The pilot covers one workshop.",
  parts: { "Individual contribution": "I designed the import form." },
};
test("an English report uses the approved English chapters, Office locale and abstracts in their requested languages", () => {
  const report = openOffice(makeReport(facts, ...profile), "report");
  const lines = report.blocks.map((block) => block.text);
  for (const expected of [
    "Presented by Test student",
    "Table of contents",
    "Chapter 3 · Individual contribution",
    facts.parts["Individual contribution"],
    "Conclusions and future work",
    "References",
  ])
    assert.ok(lines.includes(expected), expected);
  assert.equal(
    attr(tags(part(report.files, "word/styles.xml"), W, "lang")[0], W, "val"),
    "en-US",
  );
  assert.deepEqual(
    inspect(report, "report", ...profile).filter((issue) =>
      issue.id.startsWith("section-"),
    ),
    [],
  );
  const abstract = report.blocks[lines.indexOf("Abstract") + 1];
  assert.ok(abstract.text.includes(facts.results));
  assert.ok(
    !report.blocks[lines.indexOf("Résumé") + 1].text.includes(facts.results),
  );
  const tasks = writingTasks(...profile, "report", "en");
  assert.ok(
    tasks.some(
      (task) =>
        task.title === "Individual contribution" &&
        task.instruction.includes("academic English"),
    ),
  );
});
test("a Tunisian health guide recognizes its English chapter headings", () => {
  for (const school of schools) {
    const programme = school.programs.find((p) =>
      matchingGuides(school.id, programKey(p), "report").some(
        (g) => g.id === "upsat-sante-licences-report",
      ),
    );
    if (!programme) continue;
    const key = programKey(programme);
    const report = openOffice(makeReport(facts, school.id, key), "report");
    assert.ok(
      report.blocks.some((b) => b.text === "Chapter 1 · Materials and methods"),
    );
    assert.deepEqual(
      inspect(report, "report", school.id, key).filter((x) =>
        /Matériel et méthode|Discussion|Résultats/.test(x.title),
      ),
      [],
    );
    return;
  }
  assert.fail("Health programme missing from catalogue");
});
test("English slides carry the text language and satisfy the outline and results checks", async () => {
  const pages = presentationContent(facts, ...profile);
  const deck = openOffice(
    await makeDeck(pages, genericSchool, false, genericProgram, "en"),
    "slides",
  );
  assert.equal(pages[1].title, "Outline");
  assert.equal(pages.at(-1).title, "Questions");
  assert.ok(deck.blocks.some((b) => b.text.includes("FINAL-YEAR PROJECT")));
  assert.ok(
    deck.slides.every((slide) =>
      tags(slide, A, "rPr").every((r) => r.getAttribute("lang") === "en-US"),
    ),
  );
  assert.deepEqual(
    inspect(deck, "slides", ...profile).filter((x) =>
      ["plan", "results"].includes(x.id),
    ),
    [],
  );
});

test("automatic additions follow the language of imported report and slide content", async () => {
  const { textReport } = await import("../lib/export.js");
  const report = openOffice(
    textReport(["The project compares data from the workshop."], ...profile),
    "report",
  );
  const toc = inspect(report, "report", ...profile).find(
    (item) => item.title === "Table des matières",
  );
  assert.ok(toc?.fix);
  applyWord(report, toc.id, "", ...profile);
  assert.ok(
    openOffice(writeOffice(report), "report").blocks.some(
      (block) => block.text === "Table of contents",
    ),
  );
  const slides = openOffice(
    await makeDeck(
      [
        { title: "The project", body: "Our first slide" },
        { title: "Testing", body: "We tested the system." },
      ],
      profile[0],
      true,
      profile[1],
      "en",
    ),
    "slides",
  );
  const missing = inspect(slides, "slides", ...profile).find((item) =>
    item.id === "plan",
  );
  assert.ok(missing?.fix);
  applySlide(slides, missing.id, "", missing.title);
  assert.ok(
    openOffice(writeOffice(slides), "slides").blocks.some((block) =>
      block.text.includes("Outline"),
    ),
  );
});
