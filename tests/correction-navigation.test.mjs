import assert from "node:assert/strict";
import test from "node:test";
import {
  correctedAnchor,
  currentAnchor,
  addVisit,
} from "../lib/correction-navigation.js";
import { guidePreview } from "../lib/guide-preview.js";
import { sources } from "../lib/catalog.js";
test("La liste ajoutée est visée dans le corps du document corrigé", () => {
  const inserted = { text: "List of tables", paragraph: 105, occurrence: 1 };
  const report = {
    review: {
      checkedSections: [
        { title: "Liste des tableaux", found: true, anchor: inserted },
      ],
    },
  };
  assert.deepEqual(
    correctedAnchor(
      {
        id: "section-3",
        title: "Liste des tableaux",
        anchor: { paragraph: 107, text: "Chapter I" },
      },
      report,
    ),
    inserted,
  );
});
test("Un passage reformulé est résolu avec son nouveau texte", () => {
  const row = { text: "Mesures validées", paragraph: 18, occurrence: 0 };
  const report = { passages: [row] };
  assert.equal(
    correctedAnchor(
      {
        id: "rewrite-18",
        anchor: { paragraph: 18, text: "Nos mesures sont validées" },
      },
      report,
      row.text,
    ).paragraph,
    18,
  );
  assert.equal(
    correctedAnchor({ id: "revision-range" }, report, "", {
      paragraph: 18,
      text: "Mesures testées",
      from: "testées",
      to: "validées",
    }).text,
    row.text,
  );
  assert.equal(
    currentAnchor({ text: "Texte disparu", paragraph: 18 }, report),
    null,
  );
});
test("Les visites suivent les doublons quand un ajout déplace les paragraphes", () => {
  const report = {
    passages: [
      { text: "Résultats", paragraph: 10, occurrence: 0 },
      { text: "Résultats", paragraph: 12, occurrence: 1 },
    ],
  };
  assert.equal(
    currentAnchor(
      { text: "Résultats", paragraph: 10, occurrences: 2, occurrence: 1 },
      report,
    ).paragraph,
    12,
  );
  const prev = { id: "a", version: 0 },
    applied = { id: "a", version: 1, applied: true };
  let h = addVisit({ entries: [], index: -1 }, prev);
  h = addVisit(h, applied);
  assert.equal(addVisit(h, applied), h);
  assert.deepEqual(
    addVisit({ ...h, index: 0 }, { id: "b", version: 1 }).entries.map(
      (x) => x.id,
    ),
    ["a", "b"],
  );
});
test("Les références de Bizerte et les PDF institutionnels ouvrent la page citée", () => {
  const guide = sources.find((g) => g.id === "isetbz-ge-modele-2026");
  for (const [title, n] of [
    ["Liste des tableaux", 7],
    ["Table des figures", 6],
    ["Abstract", 14],
    ["chapitres 1 à 3", 9],
  ])
    assert.equal(guidePreview(guide, title).page, n);
  const pdf = guidePreview(
    sources.find((g) => g.id === "esct-pfe-slides"),
    "p. 17",
  );
  assert.equal(pdf.page, 17);
  assert.match(pdf.pdf, /^\/api\/guides\//);
  assert.equal(guidePreview({ url: "https://example.edu/page" }), null);
});
