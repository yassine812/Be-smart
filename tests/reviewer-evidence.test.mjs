import test from "node:test";
import assert from "node:assert/strict";
import { profileFor } from "../lib/catalog.js";
import { juryReading } from "../lib/jury-reading.js";
import {
  matchImagePassage,
  readReviewScreenshot,
} from "../lib/visual-reading.js";
import { reportRequest } from "../lib/report-actions.js";
test("Le jury cite uniquement les sources applicables et présente un palmarès comme exemple", () => {
  const school = "atofu-7689";
  const report = {
    programme: { section: school, programme: "Mastère de gestion", guides: [] },
    passages: [],
    manuals: [{ source: "Autre établissement", title: "Critère étranger" }],
    issues: [],
  };
  const reply = juryReading(report);
  assert.match(reply.text, /premier prix 2025/);
  assert.doesNotMatch(reply.text, /Critère étranger/);
  assert.match(reply.sources[0].url, /registre-entreprises/);
  assert.equal(
    juryReading({
      ...report,
      programme: { ...report.programme, programme: "Licence" },
    }).sources.length,
    0,
  );
  const finding = {
    id: "review-2",
    title: "Clarté",
    level: "Conseil",
    observed: "Deux idées dans la même phrase.",
    action: "Scindez la phrase.",
  };
  assert.match(
    reportRequest(
      report,
      "Est-ce obligatoire selon le guide ?",
      null,
      finding,
      [],
      false,
    ).text,
    /Observation de relecture/,
  );
  assert.ok(
    profileFor(
      "atofu-7989",
      "libre:Certificat d’études complémentaires",
    ).manual.some((m) => /Résultats et cohérence/.test(m.title)),
  );
  assert.ok(
    !profileFor("atofu-7989", "libre:Doctorat en médecine").manual.some((m) =>
      /Résultats et cohérence/.test(m.title),
    ),
  );
});
test("La capture est reliée à un extrait unique et le modèle de Bizerte reste propre à la filière", () => {
  const passage = { text: "Le banc mesure le temps de réponse.", paragraph: 4 };
  assert.equal(
    matchImagePassage("Le banc mesure le temps de réponse.", [passage]),
    passage,
  );
  assert.equal(
    matchImagePassage(passage.text, [passage, { ...passage, paragraph: 17 }]),
    undefined,
  );
  const text = "Vérifier le niveau de ce sous-titre";
  assert.equal(
    readReviewScreenshot(text, { programme: { guides: [] } }).sources,
    undefined,
  );
  assert.match(
    readReviewScreenshot(text, {
      programme: {
        guides: [
          "ISET Bizerte · Modèle PFE du département Génie électrique (2026)",
        ],
      },
    }).sources[0].url,
    /isetbz/,
  );
});
test("La capture d’un ancien diagnostic est relue à partir des rubriques du fichier ouvert", () => {
  const report = {
    review: {
      checkedSections: [
        { title: "Résumé", found: true, anchor: { paragraph: 8 } },
        { title: "Bibliographie et sitographie", found: false },
      ],
    },
  };
  const text =
    "Remarques\nVérifier le niveau de ce sous-titre\nRésumé\nBibliographie et sitographie";
  const reply = readReviewScreenshot(
    text,
    report,
    false,
    "Le résumé est-il absent ?",
  );
  assert.match(reply.text, /Résumé — titre retrouvé/);
  assert.equal(reply.anchor.paragraph, 8);
  assert.doesNotMatch(reply.text, /saut de style|Bibliographie/);
});
