import test from "node:test";
import assert from "node:assert/strict";
import {
  schools,
  programKey,
  matchingGuides,
  profileFor,
  sources,
  genericSchool,
  genericProgram,
} from "../lib/catalog.js";
import {
  approveTurn,
  freshChat,
  interview,
  polishFrench,
} from "../lib/conversation.js";
import { inspect } from "../lib/inspect.js";
import { makeDeck, presentationContent, makeReport } from "../lib/export.js";
import { openOffice } from "../lib/office.js";
function firstCovered(id) {
  for (const school of schools)
    for (const p of school.programs) {
      const key = programKey(p);
      if (
        matchingGuides(school.id, key, "report")
          .concat(matchingGuides(school.id, key, "slides"))
          .some((g) => g.id === id)
      )
        return [school.id, key];
    }
  throw Error("Unmatched profile " + id);
}
const facts = {
  subject: "Suivi des stages",
  student: "Amel",
  method: "Une grille de suivi.",
  implementation: "Un prototype.",
  results: "Une première mesure.",
  limits: "Élargir le test.",
  explanation: "Documenter les besoins du service.",
  parts: {},
};
test("un chiffre de soutenance est mesuré exclusivement dans le parcours prévu", async () => {
  const [school, program] = firstCovered("iseahm-education-slides");
  const pages = {
    blocks: [
      { text: Array(28).fill("travail").join(" "), loc: "Diapositive 1" },
    ],
  };
  const scoped = inspect(pages, "slides", school, program).find(
    (x) => x.id === "dense-0",
  );
  assert.match(scoped.where, /Diapositive 1/);
  assert.match(scoped.action, /25 mots/);
  assert.ok(scoped.url);
  assert.ok(
    !inspect(pages, "slides", genericSchool, genericProgram).some(
      (x) => x.id === "dense-0",
    ),
  );
  const b = {
    ...facts,
    explanation: "Les observations et les résultats sont documentés. ".repeat(
      35,
    ),
  };
  const deck = openOffice(
    await makeDeck(
      presentationContent(b, school, program),
      school,
      false,
      program,
    ),
    "slides",
  );
  assert.ok(deck.blocks.length > 7);
  assert.ok(
    !inspect(deck, "slides", school, program).some((x) =>
      x.id.startsWith("dense-"),
    ),
  );
});
test("le manuscrit fait apparaître les rubriques propres au parcours de santé", () => {
  const [s, p] = firstCovered("upsat-sante-licences-report");
  const doc = openOffice(makeReport(facts, s, p), "report");
  const missing = inspect(doc, "report", s, p).filter((x) =>
    /Matériel et méthode|Discussion|Résultats/.test(x.title),
  );
  assert.deepEqual(
    missing.map((x) => x.title),
    [],
  );
});
test("les repères internes de Zaghouan restent limités à la licence concernée", () => {
  const s = schools.find((s) => s.id === "atofu-8241");
  for (const p of s.programs.filter((p) =>
    p.name.includes("Génie des Procédés"),
  )) {
    assert.equal(
      profileFor(s.id, programKey(p)).workshop,
      p.degree === "Licence",
    );
  }
  assert.equal(sources.filter((s) => s.schoolId === "atofu-8241").length, 0);
});
test("une réponse n’est retenue qu’après validation de la proposition affichée", () => {
  let c = freshChat("chat-123456789");
  const first = "j’ai fait un prototype";
  c = { ...c, proposal: polishFrench(first, "implementation") };
  assert.equal(c.proposal, "J’ai réalisé un prototype.");
  assert.deepEqual(c.approvedFields, []);
  c = { ...c, proposal: "Prototype de suivi" };
  c = approveTurn(c);
  assert.equal(c.facts.subject, "Prototype de suivi");
  assert.equal(c.current, "explanation");
  for (const [field] of interview.slice(1)) {
    assert.equal(c.current, field);
    c = approveTurn({ ...c, proposal: field });
  }
  assert.equal(c.current, "");
  assert.equal(c.signature, "");
  assert.equal(
    polishFrench("il y a cinq retours", "results"),
    "Il y a cinq retours.",
  );
});
