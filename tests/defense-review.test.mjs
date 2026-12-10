import test from "node:test";
import assert from "node:assert/strict";
import {
  matchingGuides,
  programKey,
  schools,
  genericSchool,
  genericProgram,
} from "../lib/catalog.js";
import { makeDeck, textReport } from "../lib/export.js";
import { openOffice, writeOffice, tags, P, A } from "../lib/office.js";
import { inspectDocument } from "../lib/inspect.js";
import { applySlide } from "../lib/patch-slides.js";
import { slideTextSizes } from "../lib/slide-review.js";
import { guideSuggestions, evaluateGuideRule } from "../lib/personal-guide.js";
const generic = [genericSchool, genericProgram];
function profile(id) {
  for (const school of schools)
    for (const p of school.programs) {
      const key = programKey(p);
      if (matchingGuides(school.id, key, "slides").some((g) => g.id === id))
        return [school.id, key];
    }
  throw Error("Profil introuvable " + id);
}
const pages = [
  { title: "Suivi du parc", body: "Travail de fin d’études" },
  { title: "Plan", body: "Fonctionnement et validation" },
  {
    title: "Validation",
    body: "Les résultats montrent une meilleure précision sur le trajet.",
  },
];
test("l’ESCT et l’ESPRIT ne partagent ni durée supposée ni contraintes de rapport", async () => {
  const deck = openOffice(await makeDeck(pages, genericSchool), "slides");
  const commerce = inspectDocument(
    deck,
    "slides",
    ...profile("esct-pfe-slides"),
  );
  assert.deepEqual(commerce.defense.duration.value, [10, 15]);
  assert.deepEqual(commerce.defense.targetCount.value, [25, 35]);
  assert.ok(
    commerce.issues.some(
      (i) => i.id === "slidecount" && /Guide/i.test(i.source),
    ),
  );
  const esprit = inspectDocument(
    deck,
    "slides",
    ...profile("esprit-ingenieur-jour-soutenance"),
  );
  assert.equal(esprit.defense.duration, undefined);
  assert.ok(esprit.manuals.length);
  assert.ok(
    !esprit.issues.some((i) => /^(?:section|chapter|margin)-/.test(i.id)),
  );
});
test("une police de projection se corrige dans sa zone et les diapos masquées restent exclues", async () => {
  const deck = openOffice(await makeDeck(pages, genericSchool), "slides");
  deck.slides[1].documentElement.setAttribute("show", "0");
  const body = tags(deck.slides[2], P, "sp").find((s) =>
    tags(s, A, "t").some((t) => t.textContent.includes("meilleure précision")),
  );
  const run = tags(body, A, "rPr")[0];
  run.setAttribute("sz", "900");
  run.setAttribute("b", "1");
  const original = tags(deck.slides[2], A, "t").map((t) => t.textContent);
  const d = inspectDocument(deck, "slides", ...generic);
  assert.equal(d.defense.visible, 2);
  const issue = d.issues.find(
    (i) => i.id.startsWith("projectfont-") && i.anchor.slide === 2,
  );
  assert.ok(issue?.fix);
  applySlide(deck, issue.id, "", issue.title, issue);
  const copy = openOffice(writeOffice(deck), "slides");
  assert.deepEqual(
    tags(copy.slides[2], A, "t").map((t) => t.textContent),
    original,
  );
  const shape = tags(copy.slides[2], P, "sp")[Number(issue.id.split("-")[2])];
  assert.ok(slideTextSizes(shape).every((r) => r.size >= 16));
  assert.equal(tags(shape, A, "rPr")[0].getAttribute("b"), "1");
  assert.ok(
    !inspectDocument(copy, "slides", ...generic).issues.some(
      (i) => i.id === issue.id,
    ),
  );
  assert.ok(
    !inspectDocument(deck, "slides", ...generic, true).issues.some((i) =>
      i.id.startsWith("projectfont-"),
    ),
  );
});
test("un PDF numéroté retrouve les chapitres et exclut les lignes repliées du sommaire", () => {
  const pages = [
    "Contents\n1 Project Overview 3\n1.2 Existing approaches 5\n3.5 An entry wrapped\nonto another line 9",
    "1 Project Overview\n1.1 Introduction\nThe project begins.",
    "System CHAPTER 1. PROJECT OVERVIEW\n1.2 Implementation",
    "2 Testing\n2.1 Introduction\nThe project was tested.",
  ];
  const d = inspectDocument(
    openOffice(textReport(pages, ...generic), "report"),
    "report",
    ...generic,
    true,
  );
  assert.deepEqual(
    d.review.outline.filter((r) => r.kind === "chapter").map((r) => r.title),
    ["1 Project Overview", "2 Testing"],
  );
  assert.ok(!d.review.outline.some((r) => r.title.startsWith("3.5")));
});
test("les consignes personnelles restent propres au document et au temps de parole", () => {
  const pages = [
    "La présentation dure entre 10 et 15 minutes. Les questions du jury durent entre 20 et 25 minutes. Le diaporama comporte 25 à 35 diapositives.\nLe rapport doit contenir une liste des figures.",
  ];
  const oral = guideSuggestions(pages, "slides");
  assert.deepEqual(
    oral.map((x) => [x.type, x.range]),
    [
      ["time", [10, 15]],
      ["count", [25, 35]],
    ],
  );
  const report = guideSuggestions(pages, "report");
  assert.deepEqual(
    report.map((x) => x.title),
    ["Liste des figures"],
  );
  assert.equal(
    evaluateGuideRule(oral[1], { defense: { visible: 24 } }).found,
    false,
  );
  assert.equal(
    evaluateGuideRule(report[0], {
      review: {
        outline: [{ title: "List of figures", anchor: { paragraph: 3 } }],
      },
    }).anchor.paragraph,
    3,
  );
});

test("une filière saisie retrouve le guide uniquement si le diplôme et la spécialité concordent", () => {
  const school = schools.find((s) =>
    /facult[eé] de m[eé]decine de tunis/i.test(s.name),
  );
  const match = (track) =>
    matchingGuides(school.id, "libre:" + track, "report").some(
      (g) => g.id === "fmt-biologie-humaine-report",
    );
  assert.ok(
    match("Mastère de recherche en biologie humaine appliquée à la santé"),
  );
  assert.equal(
    match("Licence en biologie humaine appliquée à la santé"),
    false,
  );
  assert.equal(match("Mastère de recherche en informatique médicale"), false);
});
