import assert from "node:assert/strict";
import test from "node:test";
import { textReport } from "../lib/export.js";
import { inspectDocument, applyWord } from "../lib/inspect.js";
import {
  genericSchool,
  genericProgram,
  schools,
  programKey,
} from "../lib/catalog.js";
import {
  openOffice,
  wordP,
  wordNodes,
  writeOffice,
  tags,
  W,
  attr,
  wField,
} from "../lib/office.js";
const general = [genericSchool, genericProgram];
const z = schools.find((s) => s.id === "atofu-8241");
const ti = [
  z.id,
  programKey(
    z.programs.find(
      (p) =>
        p.degree === "Licence" &&
        /technologies de l.informatique/i.test(p.name),
    ),
  ),
];
function fromBody(content) {
  const file = openOffice(textReport([""], ...general), "report"),
    body = tags(file.doc, W, "body")[0];
  const sect = tags(body, W, "sectPr")[0];
  for (const n of Array.from(body.childNodes))
    if (n !== sect) body.removeChild(n);
  for (const n of wordNodes(file.doc, content)) body.insertBefore(n, sect);
  return openOffice(writeOffice(file), "report");
}
const mainField = 'TOC \\o "1-3" \\h \\u';
const student =
  "Dans le cadre de ce projet, nous avons analysé 20 mesures au laboratoire [2].";
const chapter = wordP("Chapitre 1 · Acquisition", "Heading1");
const body =
  wordP("Projet de fin d’études") +
  wordP("Sommaire") +
  wField(mainField, "Chapitre 1 · Acquisition") +
  wordP("Introduction générale", "Heading1") +
  chapter +
  wordP("Introduction") +
  wordP(student) +
  wordP("Chapitre 3 · Essais") +
  wordP("Nous avons effectué les vérifications prévues au laboratoire.") +
  wordP(student) +
  wordP("Conclusion générale", "Heading1") +
  wordP("Références bibliographiques", "Heading1");
test("le plan exclut le résultat du champ de sommaire et situe les deux occurrences réelles", () => {
  const doc = fromBody(body),
    r = inspectDocument(doc, "report", ...ti);
  assert.equal(r.review.chapterCount, 2);
  const ch = r.review.outline.find((x) => x.kind === "chapter");
  assert.equal(ch.anchor.occurrence, 1);
  assert.equal(ch.anchor.paragraph, 4);
  assert.equal(r.review.paragraphCount, 12);
  assert.ok(
    r.issues.some(
      (x) => x.id.startsWith("sequence-") && x.anchor.paragraph === 7,
    ),
  );
  assert.ok(!r.issues.some((x) => x.id.startsWith("tocfield-")));
  const writing = r.issues.filter((x) => x.id.startsWith("rewrite-"));
  assert.equal(writing.length, 2);
  assert.deepEqual(
    writing.map((x) => x.anchor.occurrence),
    [0, 1],
  );
  const last = writing.at(-1);
  assert.ok(last.fix);
  assert.match(last.where, /Chapitre 3/);
  assert.match(last.suggestion, /20 mesures.*\[2\]/);
  applyWord(doc, last.id, last.suggestion, ...ti);
  const reopened = openOffice(writeOffice(doc), "report");
  assert.equal(reopened.blocks[6].text, student);
  assert.equal(reopened.blocks[9].text, last.suggestion);
  const newReview = inspectDocument(reopened, "report", ...ti);
  assert.ok(!newReview.issues.some((x) => x.id === last.id));
});
test("un titre cité uniquement dans le sommaire ne valide pas une rubrique réelle", () => {
  const o = fromBody(
    wordP("Sommaire") +
      wField(mainField, "Introduction générale") +
      chapter +
      wordP("Introduction") +
      wordP("Ce chapitre décrit le besoin.") +
      wordP("Conclusion générale", "Heading1"),
  );
  const d = inspectDocument(o, "report", ...ti);
  assert.ok(d.issues.some((x) => x.title === "Introduction générale"));
  assert.ok(!d.issues.some((x) => x.title === "Table des matières"));
  assert.ok(
    d.review.checkedSections.some(
      (x) => x.title === "Table des matières" && x.found,
    ),
  );
});
test("le sommaire titré vide accueille un champ unique sans dupliquer son titre", () => {
  const doc = fromBody(wordP("Sommaire") + chapter);
  const r = inspectDocument(doc, "report", ...ti);
  const issue = r.issues.find((x) => x.id.startsWith("tocfield-"));
  assert.ok(issue.fix);
  applyWord(doc, issue.id, "", ...ti);
  const fixed = openOffice(writeOffice(doc), "report");
  assert.equal(fixed.blocks.filter((p) => p.text === "Sommaire").length, 1);
  assert.ok(
    attr(tags(fixed.doc, W, "fldSimple")[0], W, "instr").includes("TOC"),
  );
  assert.ok(
    !inspectDocument(fixed, "report", ...ti).issues.some((x) =>
      x.id.startsWith("tocfield-"),
    ),
  );
});
test("les mises en forme du Word reconstitué ne sont pas attribuées au PDF original", () => {
  const doc = fromBody(body),
    r = inspectDocument(doc, "report", ...ti, true);
  assert.equal(r.review.converted, true);
  assert.equal(r.review.chapterCount, 2);
  assert.ok(
    !r.issues.some(
      (x) =>
        x.category === "format" ||
        x.id.startsWith("outline-") ||
        x.id.startsWith("chapterbreak-"),
    ),
  );
});
test("une table des figures ne satisfait pas la table des matières", () => {
  const doc = fromBody(
    wordP("Liste des figures") +
      wField('TOC \\c "Figure"', "Figure 1 · Prototype") +
      chapter,
  );
  const issues = inspectDocument(doc, "report", ...ti).issues;
  assert.ok(issues.some((x) => x.title === "Table des matières"));
  assert.ok(!issues.some((x) => x.id.startsWith("listfield-")));
});

test("les en-têtes PDF répétés et les entrées à points espacés ne dédoublent pas les chapitres", () => {
  const pages = [
    "Sommaire\nChapitre 1 Contexte . . . . 4\nChapitre 2 Essais . . . . 8",
    "CHAPITRE 1. CONTEXTE\nChapitre\n1\nContexte\nIntroduction\nLe projet commence.",
    "CHAPITRE 1. CONTEXTE\nLa conception se poursuit.",
    "CHAPITRE 2. ESSAIS\nChapitre\n2\nEssais\nIntroduction\nUne série de mesures débute.",
    "CHAPITRE 2. ESSAIS\nLa série se termine.",
  ];
  const doc = openOffice(textReport(pages, ...ti), "report");
  const { review } = inspectDocument(doc, "report", ...ti, true);
  assert.deepEqual(
    review.outline.filter((x) => x.kind === "chapter").map((x) => x.title),
    ["Chapitre 1 · Contexte", "Chapitre 2 · Essais"],
  );
  assert.equal(
    review.outline.filter((x) => x.title === "Introduction").length,
    2,
  );
});

test("une correction ajoute la liste des figures sous son titre et se vérifie en relisant le fichier", () => {
  const doc = fromBody(wordP("Liste des figures") + chapter);
  const result = inspectDocument(doc, "report", ...ti);
  const issue = result.issues.find((x) => x.id.startsWith("listfield-"));
  assert.ok(issue?.fix);
  applyWord(doc, issue.id, "", ...ti);
  const reopened = openOffice(writeOffice(doc), "report");
  assert.ok(
    attr(tags(reopened.doc, W, "fldSimple")[0], W, "instr").includes(
      '\\c "Figure"',
    ),
  );
  assert.equal(
    reopened.blocks.filter((p) => p.text === "Liste des figures").length,
    1,
  );
  assert.ok(
    !inspectDocument(reopened, "report", ...ti).issues.some((x) =>
      x.id.startsWith("listfield-"),
    ),
  );
});

test("les vérifications des résumés et de la nétographie respectent la filière et situent la source", () => {
  const gpr = [
    z.id,
    programKey(
      z.programs.find(
        (p) => p.degree === "Licence" && p.name.includes("Procédés Chimiques"),
      ),
    ),
  ];
  const content = [
    "Introduction générale",
    "Un premier site https://corps.example cité dans le texte.",
    "Références bibliographiques",
    "[1] Source A https://a.example/2023-12-01",
    "[2] Source B https://b.example",
    "[Consulté le : 12/03/2026]",
    "Résumé",
    "Un résumé.",
    "Mots-clés : un terme, deux, trois, quatre, cinq, six",
    "ملخص",
    "هذا ملخص.",
    "الكلمات المفتاحية : النقل، تونس",
    "Abstract",
    "An abstract without a keyword list.",
  ]
    .map((t) => wordP(t))
    .join("");
  const run = (profile) =>
    inspectDocument(fromBody(content), "report", ...profile).issues;
  const issues = run(ti);
  assert.deepEqual(
    issues
      .filter((x) => x.id.startsWith("web-date"))
      .map((x) => x.anchor.paragraph),
    [3],
  );
  assert.equal(
    issues.filter((x) => x.id.startsWith("keywords-missing")).length,
    1,
  );
  assert.ok(!issues.some((x) => x.id.startsWith("keywords-count")));
  const process = run(gpr);
  assert.equal(
    process.find((x) => x.id.startsWith("keywords-count")).anchor.paragraph,
    8,
  );
  assert.ok(
    process.some(
      (x) => x.id.startsWith("order-") && x.source.endsWith("p. 14"),
    ),
  );
  assert.ok(!process.some((x) => x.id.startsWith("web-date")));
  assert.ok(!run(general).some((x) => /^(web-date|keywords-)/.test(x.id)));
});
