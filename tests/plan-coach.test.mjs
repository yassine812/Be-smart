import test from "node:test";
import assert from "node:assert/strict";
import {
  openingDetails,
  proposeOutline,
  cleanOutline,
  reviseOutline,
} from "../lib/report-plan.js";
import { questionsFor } from "../lib/report-studio.js";
import { arrangeFigures } from "../lib/figure-placement.js";
import { cleanDiagrams, proposeDiagrams } from "../lib/project-figures.js";
import { makeReport } from "../lib/export.js";
import { renderReportFigures } from "../server/vercel-platform.js";
import { openOffice, W, tags } from "../lib/office.js";
import { writingTasks, assembleReport } from "../lib/drafting.js";

const f = openingDetails(
  "Mon sujet est Suivi de dossiers; chez TELNET; ISET de Zaghouan; DSI",
  "",
  "",
);
const b = {
  subject: f.subject,
  company: f.company,
  projectType: "Logiciel",
  reportVersion: "2",
  studioFlow: "plan",
  chapterStyle: "roman",
  existing: "Un service papier.",
  actors: "Un agent peut consulter le dossier.",
  architecture: "Le portail envoie le dossier au serveur.",
  entities: "Un dossier contient plusieurs pièces.",
  workflow: "Ouvrir le dossier → Vérifier la pièce → Enregistrer la décision",
};
test("le plan relie le message libre à la vraie filière et précède tous les chapitres", () => {
  assert.equal(f.section, "atofu-8241");
  assert.match(f.track, /Développement/);
  assert.equal(f.company, "TELNET");
  const base = proposeOutline(b, f.section, f.track);
  const edited = reviseOutline(
    base,
    "Renomme le chapitre III en Conception du dossier",
  );
  const moved = reviseOutline(
    edited,
    "Déplace le chapitre III avant le chapitre II",
  );
  assert.equal(moved[1].title, "Conception du dossier");
  assert.equal(base[2].title, "Conception de la solution");
  assert.throws(() => cleanOutline([base[0], base[0]]));
  const facts = { ...b, outline: moved };
  const steps = questionsFor("report", false, facts).map((x) => x[0]);
  assert.deepEqual(steps.slice(0, 2), ["opening", "outline"]);
  assert.equal(steps.filter((k) => k.startsWith("write-")).length, 5);
  assert.ok(
    steps.indexOf("architecture") < steps.indexOf("write-" + moved[1].id),
  );
  assert.ok(
    writingTasks(f.section, f.track, "report", "fr", facts)
      .find((t) => t.title === moved[1].title)
      .instruction.includes(moved[1].sections[0].title),
  );
  assert.match(
    assembleReport(facts, f.section, f.track)[moved[1].title],
    /Modèle de classes/,
  );
});
test("les quatre UML sont exportés une fois, dans l’ordre du texte et à l’ancre choisie", async () => {
  const outline = proposeOutline(b, f.section, f.track),
    figs = cleanDiagrams(proposeDiagrams(b)).map((d) => ({
      ...d,
      chapter: outline[2].id,
      section: outline[2].sections[0].title,
      caption: "Dessin " + d.type,
    }));
  assert.deepEqual(
    figs.map((x) => x.type),
    ["usecase", "sequence", "classes", "activity"],
  );
  const parts = {
    [outline[0].title]: "Avant.\n[[figure:classes]]\nAprès.",
    [outline[2].title]:
      "1. " +
      outline[2].sections[0].title +
      "\nScénario réel.\n2. Suite\nAprès les figures.",
  };
  const ch = outline.map((c) => ({ title: c.title, text: parts[c.title] }));
  assert.equal(arrangeFigures(ch, figs, outline).figures[0].type, "classes");
  const doc = openOffice(
    makeReport(
      { ...b, outline, parts, diagrams: figs },
      f.section,
      f.track,
      await renderReportFigures(figs),
    ),
    "report",
  );
  const words = doc.blocks.map((x) => x.text).join("\n");
  assert.match(words, /Avant\.[\s\S]*Figure 1 – Dessin classes[\s\S]*Après\./);
  assert.equal(tags(doc.doc, W, "drawing").length, 5);
  assert.ok(!words.includes("[[figure:"));
  assert.ok(!words.includes("présente successivement"));
});
