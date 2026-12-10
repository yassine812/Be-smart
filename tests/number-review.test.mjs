import test from "node:test";
import assert from "node:assert/strict";
import { strToU8 } from "fflate";
import {
  schoolFor,
  programKey,
  genericProgram,
  genericSchool,
} from "../lib/catalog.js";
import { packWord, makeReport } from "../lib/export.js";
import { inspectDocument, applyWord } from "../lib/inspect.js";
import {
  W,
  openOffice,
  writeOffice,
  wordP,
  wField,
  attr,
  tags,
} from "../lib/office.js";
import { structuredPdfWord } from "../lib/pdf-word.js";
const school = "atofu-8241";
const key = (name) =>
  programKey(schoolFor(school).programs.find((p) => p.name.includes(name)));
const gpr = key("Procédés Chimiques"),
  ti = key("Développement des Systèmes"),
  seg = "libre:Licence appliquée en Administration des Affaires";
const fmt = {
  fonts: ["Times New Roman"],
  fontSize: 12,
  headingPt: 16,
  margins: { left: 2, right: 2, top: 2, bottom: 2 },
};
const doc = (fragment, extras = {}) =>
  openOffice(packWord(fragment, fmt, "fr", extras), "report");
const H = (str, level) => wordP(str, level ? "Heading" + level : "");
const inspect = (o, track = gpr) => inspectDocument(o, "report", school, track);
const numIssues = (r) => r.issues.filter((i) => i.group === "numbering");

test("GPR accepts I → 1 → 1.1, then resets the section numbers under II", () => {
  const o = doc(
    H("I. Analyse", 1) +
      H("1. Mesures", 2) +
      H("1.1. Résultats", 3) +
      H("2. Validation", 2) +
      H("II. Essais", 1) +
      H("1. Instruments", 2) +
      H("1.1. Étalonnage", 3),
  );
  const r = inspect(o);
  assert.equal(r.review.chapterCount, 2);
  assert.equal(r.review.numbering.headings, 7);
  assert.deepEqual(numIssues(r), []);
});
test("GPR locates missing Roman and Arabic parents, duplicates, jumps and wrong parent paths", () => {
  for (const [titles, index, pattern] of [
    [
      [
        ["1. Mesures", 2],
        ["1.1. Essais", 3],
      ],
      0,
      /parent de niveau 1.*I\./,
    ],
    [
      [
        ["I. Analyse", 1],
        ["1.1. Essais", 3],
        ["1. Mesures", 2],
      ],
      1,
      /parent de niveau 2.*1\./,
    ],
    [
      [
        ["I. Analyse", 1],
        ["1. Mesures", 2],
        ["2.1. Essais", 3],
      ],
      2,
      /préfixe « 1\.1 »/,
    ],
    [
      [
        ["I. Analyse", 1],
        ["1. Mesures", 2],
        ["1. Mesures bis", 2],
      ],
      2,
      /prochain rang est 2/,
    ],
    [
      [
        ["I. Analyse", 1],
        ["1. Mesures", 2],
        ["3. Résultats", 2],
      ],
      2,
      /prochain rang est 2/,
    ],
    [[["II. Essais", 1]], 0, /premier rang.*1/],
  ]) {
    const r = inspect(doc(titles.map(([s, l]) => H(s, l)).join("")));
    const found = numIssues(r).find(
      (i) => i.anchor.paragraph === index && pattern.test(i.observed),
    );
    assert.ok(found, JSON.stringify(numIssues(r)));
    assert.match(found.source, /Génie des procédés.*10/);
    assert.equal(found.fix, false);
  }
});
test("GPR finds unstyled printed hierarchy, excludes the TOC and numbered prose lists", () => {
  const o = doc(
    H("Sommaire") +
      wField('TOC \\o "1-3"', "I. Analyse") +
      H("1.1. Essais") +
      H("I. Analyse") +
      H("1. Mesures") +
      H("1.1. Essais") +
      H("1. Une liste :"),
  );
  const r = inspect(o);
  assert.equal(r.review.chapterCount, 1);
  assert.equal(r.review.numbering.headings, 4);
  assert.equal(
    numIssues(r).filter((i) => i.id.startsWith("number-heading-")).length,
    1,
  );
});
test("TI uses a decimal chapter, preserves title styling, and rechecking the corrected file clears the finding", () => {
  const body =
    H("Chapitre I · Analyse", 1) +
    H("1.1 Objectifs", 2) +
    H("1.1.1 Méthode", 3);
  const o = doc(body),
    r = inspect(o, ti),
    issues = numIssues(r);
  assert.equal(issues.length, 1);
  const issue = issues[0];
  assert.equal(issue.fix, true);
  assert.match(issue.source, /informatique.*7/);
  applyWord(o, issue.id, "", school, ti, false, issue);
  const after = openOffice(writeOffice(o), "report");
  assert.equal(after.blocks[0].text, "Chapitre 1 · Analyse");
  assert.equal(attr(tags(after.ps[0], W, "pStyle")[0], W, "val"), "Heading1");
  assert.equal(numIssues(inspect(after, ti)).length, 0);
  const advisory = numIssues(inspect(doc(body), seg));
  assert.ok(advisory.some((i) => i.level === "Conseil"));
  assert.deepEqual(
    numIssues(
      inspectDocument(doc(body), "report", genericSchool, genericProgram),
    ),
    [],
  );
});
test("Word resolves inherited multilevel labels, restart overrides, and leaves list-generated labels editable in the list settings", () => {
  const levels = [
    ["upperRoman", "%1."],
    ["decimal", "%2."],
    ["decimal", "%2.%3."],
  ]
    .map(
      ([format, pattern], i) =>
        '<w:lvl w:ilvl="' +
        i +
        '"><w:start w:val="1"/><w:numFmt w:val="' +
        format +
        '"/><w:lvlText w:val="' +
        pattern +
        '"/></w:lvl>',
    )
    .join("");
  const lists =
    '<w:numbering xmlns:w="' +
    W +
    '"><w:abstractNum w:abstractNumId="4">' +
    levels +
    '</w:abstractNum><w:num w:numId="7"><w:abstractNumId w:val="4"/></w:num><w:num w:numId="9"><w:abstractNumId w:val="4"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="4"/></w:lvlOverride></w:num></w:numbering>';
  const style =
    '<w:style w:type="paragraph" w:styleId="MyGpr"><w:basedOn w:val="Heading1"/><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="7"/></w:numPr></w:pPr></w:style>';
  const num = (l, t, id = 7) =>
    '<w:p><w:pPr><w:pStyle w:val="Heading' +
    (l + 1) +
    '"/><w:numPr><w:ilvl w:val="' +
    l +
    '"/><w:numId w:val="' +
    id +
    '"/></w:numPr></w:pPr><w:r><w:t>' +
    t +
    "</w:t></w:r></w:p>";
  const o = doc(
    wordP("Analyse", "MyGpr") +
      num(1, "Mesures") +
      num(2, "Résultats") +
      num(0, "Essais") +
      num(1, "Tests") +
      num(0, "Autre", 9),
    { styles: style, files: { "word/numbering.xml": strToU8(lists) } },
  );
  const r = inspect(o);
  assert.deepEqual(
    r.review.outline.map((t) => t.title),
    [
      "I. Analyse",
      "1. Mesures",
      "1.1. Résultats",
      "II. Essais",
      "1. Tests",
      "IV. Autre",
    ],
  );
  const issues = numIssues(r);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].anchor.text, "Autre");
  assert.equal(issues[0].fix, false);
});
const block = (text, role, level, y = 110) => ({
  text,
  role,
  level,
  y,
  x: 45,
  width: 200,
  height: 12,
  align: "left",
  runs: [{ text, font: "Times", size: 12, bold: false }],
});
const page = (entries) => ({ width: 600, height: 800, blocks: entries });
test("PDF headings are anchored to their original page and numeric footers stay out of the outline", () => {
  const pages = [
    page([block("Sommaire", "heading", 1), block("i", "running", null, 760)]),
    page([
      block("Introduction générale", "heading", 1),
      block("1", "running", null, 760),
    ]),
    page([
      block("I. Analyse", "heading", 1),
      block("1.1. Mesures", "heading", 2),
      block("2", "running", null, 760),
    ]),
  ];
  const o = openOffice(structuredPdfWord({ pages }, school, gpr), "report");
  const r = inspect(o);
  assert.equal(r.review.numbering.pages, 3);
  const bad = numIssues(r).find((i) => i.id.startsWith("number-heading-"));
  assert.equal(bad.anchor.page, 3);
  assert.match(bad.observed, /parent de niveau 2/);
  const front = numIssues(r).find((i) => i.id.startsWith("number-page-"));
  assert.equal(front.anchor.page, 1);
  assert.match(front.action, /sans numéro/);
  assert.equal(r.review.numbering.headings, 2);
});
test("Word generation uses the chosen guide for chapter labels and front-to-body pagination", () => {
  const brief = {
    subject: "Mesures",
    student: "Équipe",
    explanation: "Contexte.",
    method: "Mesure.",
    implementation: "Essai.",
    results: "Résultats.",
    language: "fr",
  };
  for (const [track, front, chapter] of [
    [gpr, null, "Chapitre I"],
    [ti, "lowerRoman", "Chapitre 1"],
  ]) {
    const o = openOffice(makeReport(brief, school, track), "report");
    assert.ok(o.blocks.some((b) => b.text.startsWith(chapter + " ·")));
    const fmts = o.sections.map(
      (s) => attr(tags(s, W, "pgNumType")[0], W, "fmt") || null,
    );
    assert.deepEqual(fmts.slice(0, 3), [null, front, "decimal"]);
    assert.equal(fmts.length, track === ti ? 8 : 3);
    assert.ok(fmts.slice(3).every((fmt) => fmt === "decimal"));
    assert.ok(
      o.sections
        .slice(3)
        .every((s) => !attr(tags(s, W, "pgNumType")[0], W, "start")),
    );
    assert.deepEqual(numIssues(inspect(o, track)), []);
  }
});
test("a wrong Word outline level does not conceal an orphan 1.1 under the Roman chapter", () => {
  const r = inspect(doc(H("I. Projet", 1) + H("1.1. Essais", 2)));
  assert.match(numIssues(r)[0].observed, /parent de niveau 2.*1\./);
});
test("pagination checks Roman preliminaries, a decimal restart at the introduction, and actual adjacent PDF footers", () => {
  const p = (title, footer) =>
    page([block(title, "heading", 1), block(footer, "running", null, 762)]);
  const o = openOffice(
    structuredPdfWord(
      {
        pages: [
          p("Remerciements", "i"),
          p("Sommaire", "iii"),
          p("Introduction générale", "7"),
          p("Chapitre 1 · Analyse", "7"),
        ],
      },
      school,
      ti,
    ),
    "report",
  );
  const r = inspect(o, ti);
  assert.equal(r.review.numbering.pages, 4);
  assert.ok(
    numIssues(r).some(
      (i) => i.id.startsWith("number-page-sequence-") && i.anchor.page === 2,
    ),
  );
  assert.ok(
    numIssues(r).some(
      (i) => i.id.startsWith("number-start-") && i.anchor.page === 3,
    ),
  );
  assert.ok(
    numIssues(r).some(
      (i) => i.id.startsWith("number-page-sequence-") && i.anchor.page === 4,
    ),
  );
});
