import test from "node:test";
import assert from "node:assert/strict";
import { schoolFor, programKey, matchingGuides } from "../lib/catalog.js";
import { questionsFor, guidedChapters } from "../lib/report-studio.js";
import {
  cleanDiagrams,
  proposeDiagrams,
  diagramSvg,
} from "../lib/project-figures.js";
import { writingTasks, evidence } from "../lib/drafting.js";
import { makeReport } from "../lib/export.js";
import { openOffice, W, tags } from "../lib/office.js";
import { renderReportFigures } from "../server/vercel-platform.js";
import { researchCompany } from "../server/company-research.js";
const s = "atofu-8241",
  t = programKey(
    schoolFor(s).programs.find((p) =>
      p.name.includes("Développement des Systèmes"),
    ),
  );
const brief = {
  reportVersion: "2",
  projectType: "Logiciel",
  delivery: "Scrum",
  chapterStyle: "roman",
  subject: "Projet de catalogue",
  company: "TELNET",
  companySource: "https://groupe-telnet.com/fr/about-us/",
  companyResearch: "Une société d’ingénierie.",
  companyChecked: "2026-12-10",
  student: "Exemple",
  actors: "L’agent peut chercher une ligne.",
  architecture:
    "Le portail envoie la demande au serveur. Le serveur retourne la réponse au portail.",
};
test("le parcours logiciel dépend des réponses et les diapos gardent leur propre entretien", () => {
  const keys = (kind, b) => questionsFor(kind, false, b).map((x) => x[0]);
  assert.ok(keys("report", brief).includes("iterations"));
  assert.ok(
    !keys("report", {
      ...brief,
      projectType: "Étude de terrain",
      delivery: "Observation",
    }).includes("stackLanguages"),
  );
  assert.ok(
    !keys("report", { ...brief, company: "" }).includes("companyResearch"),
  );
  assert.ok(!keys("slides", brief).includes("models"));
  assert.equal(guidedChapters(brief, s, t).length, 4);
  assert.equal(
    guidedChapters({ ...brief, delivery: "Cycle en V" }, s, t).length,
    5,
  );
});
test("le rapport Word embarque le vrai logo, les figures approuvées, les légendes et la source", async () => {
  const diagrams = cleanDiagrams(proposeDiagrams(brief));
  assert.deepEqual(
    diagrams.map((d) => d.type),
    ["usecase", "sequence"],
  );
  const figures = await renderReportFigures(diagrams);
  const parts = Object.fromEntries(
    writingTasks(s, t, "report", "fr", brief).map((x) => [
      x.title,
      "Introduction\n1. Choix opérés\n1.1 Détails\nTableau – Vérifications\n| Action | Attendu |\n| Lecture | Résultat |\nConclusion",
    ]),
  );
  const doc = openOffice(
    makeReport({ ...brief, diagrams, parts }, s, t, figures),
    "report",
  );
  assert.equal(tags(doc.doc, W, "drawing").length, 3);
  assert.ok(tags(doc.doc, W, "tbl").length >= 4);
  assert.match(
    doc.blocks.map((b) => b.text).join("\n"),
    /Chapitre IV · Tests et bilan/,
  );
  assert.ok(doc.blocks.some((b) => b.text.includes(brief.companySource)));
  assert.match(evidence({ ...brief, diagrams }), /serveur/);
  assert.throws(() =>
    cleanDiagrams([{ type: "sequence", rows: [["A", "", "B"]] }]),
  );
  assert.ok(
    !diagramSvg({ type: "usecase", rows: [["<script>", "Lire"]] }).includes(
      "<script>",
    ),
  );
});
test("les guides supplémentaires sont rattachés à l’établissement et à la filière", () => {
  const school = schoolFor("atofu-8225");
  const ti = school.programs.find((p) =>
    /technologies de l.informatique/i.test(p.name),
  );
  const other = school.programs.find((p) => /civil/i.test(p.name));
  assert.ok(
    matchingGuides(school.id, programKey(ti), "report").some(
      (g) => g.id === "isett-ti-redaction-2025",
    ),
  );
  assert.ok(
    !matchingGuides(school.id, programKey(other), "report").some(
      (g) => g.id === "isett-ti-redaction-2025",
    ),
  );
});
test("la recherche sur une société identifiée conserve le lien de la source officielle", async () => {
  const [record] = await researchCompany("Telnet", "", "fr");
  assert.equal(record.url, brief.companySource);
  await assert.rejects(researchCompany("Démo", "http://127.0.0.1", "fr"));
});

test("un brouillon assemblé conserve les faits et numérote les rubriques présentes", async () => {
  const { assembleReport } = await import("../lib/drafting.js");
  const parts = assembleReport(
    {
      ...brief,
      companyResearch: "",
      existing: "Classement papier",
      explanation: "Retrouver un dossier.",
    },
    s,
    t,
  );
  assert.match(
    parts["Cadre général du projet"],
    /^1\. Étude de l’existant\nClassement papier/,
  );
});
