import assert from "node:assert/strict";
import test from "node:test";
import { strToU8 } from "fflate";
import {
  openOffice,
  wordP,
  writeOffice,
  W,
  attr,
  tags,
} from "../lib/office.js";
import { inspectDocument, applyWord } from "../lib/inspect.js";
import { packWord, makeReport } from "../lib/export.js";
import { schoolFor, programKey, outputFormat } from "../lib/catalog.js";
import { arrangeFigures } from "../lib/figure-placement.js";
import { reportOnPages } from "../lib/report-pages.js";

const track = (school, match) =>
  programKey(
    schoolFor(school).programs.find(
      (p) => match.test(p.name) && p.degree === "Licence",
    ),
  );
const bz = ["atofu-8217", track("atofu-8217", /Génie Electrique/i)];
const dsi = ["atofu-8241", track("atofu-8241", /Développement des Systèmes/i)];
const fmt = outputFormat(...bz);
const section = (format, start) =>
  "<w:sectPr>" +
  (format
    ? '<w:footerReference w:type="default" r:id="foot"/><w:pgNumType w:fmt="' +
      format +
      '"' +
      (start ? ' w:start="' + start + '"' : "") +
      "/>"
    : "") +
  "</w:sectPr>";
const endSection = (format, start) =>
  "<w:p><w:pPr>" + section(format, start) + "</w:pPr></w:p>";
const doc = (s) => openOffice(packWord(s, fmt, "fr"), "report");
const review = (o, programme = bz) =>
  inspectDocument(o, "report", ...programme);
test("Bizerte detects the verified missing list footer, introduction and later restart, then removes only the restart", () => {
  const o = doc(
    wordP("Sommaire", "Heading1") +
      endSection() +
      wordP("Introduction General", "Heading1") +
      wordP("Le contexte du projet et les objectifs.") +
      endSection("decimal", 1) +
      wordP("Chapitre I · Conception", "Heading1") +
      section("decimal", 1).replace(
        "<w:pgNumType",
        '<w:type w:val="oddPage"/><w:pgNumType',
      ),
  );
  let r = review(o);
  assert.equal(r.review.numbering.pagination, "romanListsDecimalBody");
  assert.ok(
    r.issues.some(
      (i) =>
        i.id.startsWith("number-page-missing-") && i.anchor.text === "Sommaire",
    ),
  );
  assert.ok(
    r.issues.some(
      (i) =>
        i.title === "Accorder le titre de l’introduction" &&
        i.suggestion === "Introduction générale",
    ),
  );
  const issue = r.issues.find((i) => i.id === "number-restart-2");
  assert.equal(issue.anchor.text, "Chapitre I · Conception");
  applyWord(o, issue.id, "", ...bz, false, issue);
  const after = openOffice(writeOffice(o), "report");
  assert.equal(
    attr(tags(after.sections[1], W, "pgNumType")[0], W, "start"),
    "1",
  );
  assert.equal(
    attr(tags(after.sections[2], W, "pgNumType")[0], W, "start"),
    "",
  );
  assert.equal(
    attr(tags(after.sections[2], W, "type")[0], W, "val"),
    "nextPage",
  );
  assert.ok(!review(after).issues.some((i) => i.id === issue.id));
});
test("Explicit introduction start can be reset to one; a static footer stays a manual case", () => {
  const o = doc(
    wordP("Introduction générale", "Heading1") + section("decimal", 7),
  );
  const issue = review(o).issues.find((i) => i.id.startsWith("number-start-"));
  assert.ok(issue.fix);
  applyWord(o, issue.id, "", ...bz, false, issue);
  assert.equal(attr(tags(o.sections[0], W, "pgNumType")[0], W, "start"), "1");
  o.files["word/footer1.xml"] = strToU8(
    '<w:ftr xmlns:w="' +
      W +
      '"><w:p><w:r><w:t>Page 1</w:t></w:r></w:p></w:ftr>',
  );
  assert.ok(
    !review(o).issues.some((i) => i.id.startsWith("number-page-missing")),
  );
});
test("Only actual shared sheets trigger the introduction page-break remark", () => {
  const o = doc(
    wordP("Remerciements", "Heading1") +
      wordP("Introduction générale", "Heading1") +
      section("decimal", 1),
  );
  const r = review(o);
  const has = (introPage) =>
    reportOnPages(
      r,
      {
        pageCount: 3,
        resolve: (a) => ({
          page: a.text === "Introduction générale" ? introPage : 1,
        }),
      },
      false,
    ).issues.some((i) => i.id === "number-intro-page");
  assert.ok(has(1));
  assert.ok(!has(2));
});
test("DSI design distinguishes a referenced UML diagram from an absent or misplaced caption", () => {
  const o = doc(
    wordP("Chapitre I · Conception", "Heading1") +
      wordP("Les figures 2 et 3 montrent les échanges.") +
      wordP("Figure 2 : Diagramme de séquence", "Caption") +
      wordP("Figure 3 : Diagramme d’activité", "Caption") +
      wordP("Chapitre II · Réalisation", "Heading1") +
      wordP("Figure 4 : Diagramme de classes", "Caption") +
      section(),
  );
  const d = review(o, dsi);
  assert.equal(d.review.designFigures.length, 3);
  assert.ok(d.issues.some((i) => i.id.startsWith("design-link-classes")));
  assert.ok(
    !d.issues.some(
      (i) =>
        i.id.startsWith("design-sequence") ||
        (i.id.startsWith("design-reference") &&
          i.anchor.text.includes("Figure 3")),
    ),
  );
  const hardware = review(
    doc(
      wordP("Chapitre I · Conception", "Heading1") +
        wordP("La figure 56 explique le câblage de la machine.") +
        wordP("Figure 56 : Câblage du système", "Caption") +
        section(),
    ),
  );
  assert.equal(hardware.review.designFigures[0].type, "wiring");
  assert.ok(!hardware.issues.some((i) => i.group === "design"));
});
test("Generated reports follow the Bizerte numbering model, and automatic diagrams follow the design chapter after reordering", () => {
  const o = openOffice(
    makeReport(
      {
        language: "fr",
        subject: "Machine",
        student: "Étudiant",
        explanation: "Contexte",
        ack: "Merci",
        method: "Mesures",
        results: "Essai",
      },
      ...bz,
    ),
    "report",
  );
  assert.ok(
    o.sections.some(
      (s) => attr(tags(s, W, "pgNumType")[0], W, "fmt") === "lowerRoman",
    ),
  );
  assert.ok(
    !review(o).issues.some(
      (i) =>
        i.id.startsWith("number-restart") || i.id.startsWith("number-start"),
    ),
  );
  const chapters = ["Contexte", "Conception détaillée", "Réalisation"].map(
    (title) => ({ title, text: "Introduction\nTexte\nConclusion" }),
  );
  const out = arrangeFigures(chapters, [{ type: "sequence" }]);
  assert.ok(out.chapters[1].text.includes("[[figure:sequence]]"));
  assert.ok(!out.chapters[2].text.includes("[[figure:sequence]]"));
});
