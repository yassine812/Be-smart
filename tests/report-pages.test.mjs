import assert from "node:assert/strict";
import test from "node:test";
import { indexWordPages } from "../office-frame/word-pages.js";
import { pageLocation, reportOnPages } from "../lib/report-pages.js";

const block = (id) => "/word/document.xml#" + id;
const fragment = (id) => ({
  kind: "paragraph",
  paragraphId: block(id),
  lines: [{ id: "line-" + id, spans: [{}] }],
});
test("Review locations follow the displayed sheets, including tables and floating titles", () => {
  const pages = [
    {
      index: 0,
      fragments: [fragment("a"), { ...fragment("long"), lines: [] }],
    },
    {
      index: 1,
      fragments: [
        fragment("long"),
        { kind: "table", rows: [{ cells: [{ blocks: [fragment("b")] }] }] },
      ],
    },
    {
      index: 2,
      fragments: [],
      anchoredDrawings: [{ textboxStory: { fragments: [fragment("frame")] } }],
    },
  ];
  const rows = [
    ["a", "Titre"],
    ["b", "Titre"],
    ["frame", "Résumé :"],
    ["long", "Suite"],
  ];
  const editor = {
    getParagraphs: () =>
      rows.map(([id, acceptedText]) => ({ blockId: block(id), acceptedText })),
  };
  const index = indexWordPages(editor, { pages });
  assert.equal(index.resolve({ text: "Titre" }), null);
  assert.equal(
    index.resolve({ text: "Titre", sourceBlock: block("b") }).page,
    2,
  );
  assert.equal(index.resolve({ text: "Suite" }).page, 2);
  assert.equal(
    index.resolve({ text: "Absent", sourceBlock: block("frame") }),
    null,
  );
  const anchor = {
    paragraph: 1694,
    text: "Résumé :",
    page: 12,
    bbox: [0, 0, 1, 0.1],
  };
  const raw = {
    issues: [
      { anchor, where: "Avant « Résumé : » · Page 12 · Paragraphe 1695" },
    ],
    review: { pageCount: 12 },
    passages: [{ ...anchor, sourceBlock: block("frame") }],
  };
  const word = reportOnPages(raw, index, false);
  assert.equal(word.issues[0].where, "Page 3 · Avant « Résumé : »");
  assert.equal(word.issues[0].anchor.lineId, "line-frame");
  assert.equal(word.review.displayedPages, 3);
  const pdf = reportOnPages(raw, index, true);
  assert.equal(pdf.issues[0].where, "Page 12 · Avant « Résumé : »");
  assert.deepEqual(pdf.issues[0].anchor.bbox, anchor.bbox);
  assert.equal(
    reportOnPages(raw, null, false).issues[0].anchor.page,
    undefined,
  );
});
test("Student quotations retain any numbers they contain", () => {
  assert.equal(
    pageLocation("Avant « Page 8 · Paragraphe 5 » · Paragraphe 800", 11),
    "Page 11 · Avant « Page 8 · Paragraphe 5 »",
  );
});
test("An edit on the second sheet of one paragraph opens the line containing the wording", () => {
  const blockId = block("split");
  const text = "Introduction. Remplacer cette expression.";
  const editor = {
    getParagraphs: () => [{ blockId, text, acceptedText: text }],
  };
  const pages = [0, 1].map((index) => ({
    index,
    fragments: [
      {
        kind: "paragraph",
        paragraphId: blockId,
        lines: [
          {
            id: "line" + index,
            range: index
              ? { start: 14, end: text.length }
              : { start: 0, end: 14 },
            spans: [{}],
          },
        ],
      },
    ],
  }));
  const index = indexWordPages(editor, { pages });
  assert.equal(index.resolve({ text }).page, 1);
  assert.deepEqual(index.resolve({ text, quote: "cette expression" }), {
    page: 2,
    lineId: "line1",
    blockId,
  });
});
