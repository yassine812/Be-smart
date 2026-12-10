import test from "node:test";
import assert from "node:assert/strict";
import { focusReportLocation } from "../office-frame/word-location.js";

function exampleEditor() {
  const rows = [
    { blockId: "table-of-contents", text: "Résultats", paragraphIndex: 1 },
    { blockId: "chapter", text: "Résultats", paragraphIndex: 12 },
    { blockId: "table-cell", text: "Annexes\t140", paragraphIndex: 16 },
    {
      blockId: "footer",
      text: "Résultats",
      scope: { kind: "footer" },
      paragraphIndex: 0,
    },
  ];
  const changes = [];
  return {
    changes,
    getParagraphs: () => rows.map((r) => ({ ...r, acceptedText: r.text })),
    findMatches: (query) => rows.filter((r) => r.text.includes(query)),
    scrollToBlock: (id) => {
      changes.push(["scroll", id]);
      return true;
    },
    clearHighlights() {},
    setHighlights: (_, [range]) => changes.push(["mark", range.blockId]),
  };
}

test("Le doublon dans le sommaire ne détourne pas le repère du chapitre", () => {
  const editor = exampleEditor();
  assert.ok(
    focusReportLocation(editor, "", {
      paragraph: 12,
      occurrence: 1,
      text: "Résultats",
    }),
  );
  assert.deepEqual(editor.changes, [
    ["scroll", "chapter"],
    ["mark", "chapter"],
  ]);
  editor.changes.length = 0;
  assert.equal(
    focusReportLocation(editor, "", {
      paragraph: 1,
      occurrence: 1,
      text: "Résultats",
    }),
    false,
  );
  assert.equal(focusReportLocation(editor, "Avant « Résultats »"), false);
  assert.deepEqual(editor.changes, []);
});

test("Les séparateurs Word restent repérables lorsque le texte XML concatène les fragments", () => {
  const editor = exampleEditor();
  assert.ok(
    focusReportLocation(editor, "", {
      paragraph: 16,
      occurrence: 0,
      text: "Annexes140",
    }),
  );
  assert.deepEqual(editor.changes, [
    ["scroll", "table-cell"],
    ["mark", "table-cell"],
  ]);
});

test("Modifier dans Word sélectionne le texte du titre pour le ruban de mise en forme", () => {
  const editor = exampleEditor();
  editor.selectMatch = (range) => {
    editor.changes.push(["selection", range]);
    return { ok: true };
  };
  assert.equal(
    focusReportLocation(
      editor,
      "",
      { paragraph: 12, occurrence: 1, text: "Résultats" },
      true,
    ),
    true,
  );
  assert.deepEqual(editor.changes, [
    ["scroll", "chapter"],
    [
      "selection",
      { blockId: "chapter", start: 0, length: 9, expectedText: "Résultats" },
    ],
  ]);
});
