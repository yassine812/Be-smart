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
  const doc = fromBody(
    wordP("Liste des figures") +
      chapter +
      '<w:p><w:r><w:t>Figure </w:t></w:r><w:fldSimple w:instr="SEQ Figure"><w:r><w:t>1</w:t></w:r></w:fldSimple><w:r><w:t> : Prototype</w:t></w:r></w:p>',
  );
  const result = inspectDocument(doc, "report", ...ti);
  const issue = result.issues.find((x) => x.id.startsWith("listfield-"));
  assert.ok(issue?.fix);
  applyWord(doc, issue.id, "", ...ti);
  const reopened = openOffice(writeOffice(doc), "report");
  assert.ok(
    tags(reopened.doc, W, "instrText").some((t) =>
      t.textContent.includes('\\c "Figure"'),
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

const listName = wordP("Liste des tables");
const manualEntry = (text, n) =>
  '<w:p><w:pPr><w:pStyle w:val="TableofFigures"/></w:pPr><w:r><w:t>' +
  text +
  "</w:t><w:tab/><w:t>" +
  n +
  "</w:t></w:r></w:p>";
const existingList =
  listName +
  manualEntry("Table 1 : Mesures", 7) +
  manualEntry("Table 2 : Résultats", 12);
const staleList =
  wordP("Liste des tableaux", "TOCHeading") +
  wField(
    'TOC \\c "Tableau"',
    "Actualisez ce champ dans Word pour afficher la liste.",
  );
const realCaptions =
  wordP("Table 1 : Mesures") +
  wordP("Texte de discussion.") +
  wordP("Table 2 : Résultats");
test("la liste de Bizerte est reconnue sous son titre d’origine et les entrées sont comptées", () => {
  const o = fromBody(
    existingList + wordP("Introduction General") + chapter + realCaptions,
  );
  const r = inspectDocument(o, "report", ...ti);
  const s = r.review.checkedSections.find(
    (x) => x.title === "Liste des tableaux",
  );
  assert.equal(s.documentTitle, "Liste des tables");
  assert.equal(s.entryCount, 2);
  assert.ok(
    r.review.checkedSections.find((x) => x.title === "Introduction générale")
      .found,
  );
  assert.ok(
    !r.issues.some(
      (i) => i.title === "Liste des tableaux" && i.id.startsWith("section-"),
    ),
  );
  assert.ok(
    !r.issues.some(
      (i) => i.fix && /^(?:listfield|duplicateindex|populateindex)-/.test(i.id),
    ),
  );
});
test("le nettoyage d’une ancienne correction conserve le document d’origine à l’identique", () => {
  const original = fromBody(existingList + chapter + realCaptions);
  for (const body of [
    existingList + staleList + chapter + realCaptions,
    staleList + existingList + chapter + realCaptions,
  ]) {
    const o = fromBody(body),
      issues = inspectDocument(o, "report", ...ti).issues;
    const fix = issues.find((i) => i.id.startsWith("duplicateindex-"));
    assert.equal(fix.afterAnchor.text, "Liste des tables");
    assert.match(fix.observed, /2 entrées/);
    assert.ok(!issues.some((i) => i.id.startsWith("populateindex-")));
    applyWord(o, fix.id, "", ...ti);
    assert.equal(o.doc.toString(), original.doc.toString());
  }
});
test("une deuxième rubrique éditée par l’étudiant ne peut pas être supprimée comme doublon vide", () => {
  const authored =
    wordP("Liste des tableaux", "TOCHeading") +
    wordP("Tableau 1 : Travail personnel");
  const o = fromBody(existingList + authored + chapter + realCaptions);
  assert.ok(
    !inspectDocument(o, "report", ...ti).issues.some((i) =>
      i.id.startsWith("duplicateindex-"),
    ),
  );
});
test("sans légendes vérifiables, le bouton ne peut pas ajouter un champ vide", () => {
  const o = fromBody(
    wordP("Liste des figures") +
      chapter +
      wordP("La figure 2 apparaît dans cet exemple."),
  );
  const issues = inspectDocument(o, "report", ...ti).issues;
  assert.equal(issues.find((i) => i.id.startsWith("listfield-"))?.fix, false);
  assert.ok(!issues.some((i) => i.title === "Liste des tableaux" && i.fix));
});
test("la nouvelle liste contient les vraies légendes, des renvois uniques et des sauts de page", () => {
  const o = fromBody(
    wordP("Sommaire") +
      wField(mainField, "Chapitre I") +
      wordP("Introduction générale", "Heading1") +
      chapter +
      realCaptions,
  );
  const fix = inspectDocument(o, "report", ...ti).issues.find(
    (i) => i.title === "Liste des tableaux" && i.fix,
  );
  assert.deepEqual(fix.entryPreview, [
    "Table 1 : Mesures",
    "Table 2 : Résultats",
  ]);
  applyWord(o, fix.id, "", ...ti);
  const updated = openOffice(writeOffice(o), "report");
  const idx = updated.blocks.findIndex((p) => p.text === "Liste des tableaux");
  assert.deepEqual(
    updated.blocks.slice(idx + 1, idx + 4).map((p) => p.text),
    ["Table 1 : Mesures", "Table 2 : Résultats", "Introduction générale"],
  );
  assert.equal(tags(updated.ps[idx], W, "pageBreakBefore").length, 1);
  assert.equal(tags(updated.ps[idx + 3], W, "pageBreakBefore").length, 1);
  for (const p of updated.ps.slice(idx + 1, idx + 3)) {
    const target = attr(tags(p, W, "hyperlink")[0], W, "anchor");
    assert.ok(
      tags(updated.doc, W, "bookmarkStart").some(
        (b) => attr(b, W, "name") === target,
      ),
    );
    assert.ok(
      attr(tags(p, W, "fldSimple")[0], W, "instr").includes(
        "PAGEREF " + target,
      ),
    );
  }
  const r = inspectDocument(updated, "report", ...ti);
  assert.equal(
    r.review.checkedSections.find((s) => s.title === "Liste des tableaux")
      .entryCount,
    2,
  );
  assert.ok(
    !r.issues.some(
      (i) =>
        i.id.startsWith("duplicateindex-") ||
        (i.id.startsWith("listfield-") && i.fix),
    ),
  );
});

test("Bizerte : des styles Word irréguliers ne suffisent pas à invalider le plan et les résumés en zone de texte comptent", () => {
  const school = schools.find((s) =>
    s.name.includes("Technologiques de Bizerte"),
  );
  const track = "libre:Licence appliquée en génie électrique";
  const box = (t) =>
    "<w:p><w:r><w:pict><w:txbxContent>" +
    wordP(t) +
    "</w:txbxContent></w:pict></w:r></w:p>";
  const doc = fromBody(
    wordP("Chapitre 1 · Réalisation", "Heading1") +
      wordP("I. Montage", "Heading5") +
      wordP("I.1. Matériel", "Heading8") +
      wordP("L’aluminium 5 mm est disponible dans le stock.", "Heading6") +
      box("Résumé :") +
      box("Abstract :") +
      wordP("Adresse postale"),
  );
  const d = inspectDocument(doc, "report", school.id, track);
  for (const title of ["Résumé", "Abstract"])
    assert.ok(
      d.review.checkedSections.find((s) => s.title === title)?.found,
      title,
    );
  assert.match(
    d.issues.find((i) => i.title === "Bibliographie et sitographie").where,
    /Avant « Résumé/,
  );
  assert.ok(!d.issues.some((i) => /^(hierarchy-|number-heading-)/.test(i.id)));
});

test("La longueur d’une phrase seule ne crée aucune remarque de rédaction", () => {
  const words =
    "Ce chapitre présente les méthodes choisies pour analyser les mesures recueillies par les étudiants au laboratoire".split(
      " ",
    );
  for (const count of [47, 48, 49, 85]) {
    const long =
      Array.from({ length: count }, (_, i) => words[i % words.length]).join(
        " ",
      ) + ".";
    const report = inspectDocument(
      fromBody(chapter + wordP(long)),
      "report",
      ...ti,
    );
    assert.deepEqual(
      report.issues.filter((i) => i.category === "writing"),
      [],
    );
  }
});

test("La relecture cite la graphie précise, conserve les citations et applique la correction au bon paragraphe", () => {
  const quote =
    "Le texte cité contient « au sein du quel » et conserve sa graphie d’origine.";
  const text =
    "Nous décrivons l’organisme d’accueil au sein du quel le stage a été effectué.";
  const o = fromBody(chapter + wordP(quote) + wordP(text)),
    r = inspectDocument(o, "report", ...ti);
  const items = r.issues.filter((i) => i.category === "writing");
  assert.equal(items.length, 1);
  const i = items[0];
  assert.equal(i.anchor.paragraph, 2);
  assert.match(i.observed, /au sein du quel/);
  assert.match(i.source, /Académie française/);
  assert.ok(i.fix);
  assert.equal(i.suggestion, text.replace("du quel", "duquel"));
  applyWord(o, i.id, i.suggestion, ...ti);
  const after = openOffice(writeOffice(o), "report");
  assert.equal(after.blocks[1].text, quote);
  assert.equal(after.blocks[2].text, i.suggestion);
  assert.equal(
    inspectDocument(after, "report", ...ti).issues.filter(
      (i) => i.category === "writing",
    ).length,
    0,
  );
});
