import test from "node:test";
import assert from "node:assert/strict";
import { structuredPdfWord } from "../lib/pdf-word.js";
import { applyWord, inspectDocument } from "../lib/inspect.js";
import { openOffice, writeOffice, tags, attr, W } from "../lib/office.js";
import { schoolFor, programKey } from "../lib/catalog.js";

const school = "atofu-8241";
const programme = programKey(
  schoolFor(school).programs.find((p) =>
    p.name.includes("Développement des Systèmes"),
  ),
);
const read = (doc) => inspectDocument(doc, "report", school, programme);
function block(text, role, size, bold, extra = {}) {
  return {
    text,
    role,
    x: 50,
    y: 100,
    width: 350,
    height: size,
    align: "left",
    runs: [{ text, font: "Times", size, bold, italic: false }],
    ...extra,
  };
}

test("fresh PDF copy and corrected DOCX locate the same heading and keep the original style", () => {
  const bytes = structuredPdfWord(
    {
      pages: [
        {
          width: 600,
          height: 800,
          blocks: [
            block("Banc de mesure", "title", 20.66, true, { align: "center" }),
          ],
        },
        {
          width: 600,
          height: 800,
          blocks: [
            block("Chapitre 1 : Validation", "heading", 9, false, { level: 1 }),
            block(
              "Une phrase du rapport sert à vérifier le dimensionnement du prototype.",
              "body",
              12,
              false,
              { y: 150 },
            ),
          ],
        },
      ],
    },
    school,
    programme,
  );
  const o = openOffice(bytes, "report"),
    first = read(o);
  assert.equal(first.review.measuredPdf, true);
  assert.equal(first.review.chapterCount, 1);
  const project = first.review.titles.find((t) => t.projectTitle);
  assert.equal(project.sourceStyle.size, 20.66);
  assert.equal(project.sourceStyle.align, "center");
  assert.equal(project.current.size, 20.5);
  const issue = first.issues.find((i) => i.id.startsWith("titleformat-"));
  assert.equal(issue.anchor.page, 2);
  assert.deepEqual(issue.target, { size: 16, bold: true });
  applyWord(o, issue.id, "", school, programme, true, issue);
  const after = read(openOffice(writeOffice(o), "report")).review.titles.find(
    (t) => t.role === "chapter",
  );
  assert.equal(after.issueId, undefined);
  assert.equal(after.current.size, 16);
  assert.equal(after.current.bold, true);
  assert.equal(after.sourceStyle.size, 9);
  assert.equal(after.sourceStyle.bold, false);
  assert.deepEqual(after.anchor.bbox, issue.anchor.bbox);
});

test("PDF tab stops, reading direction and image-only pages survive DOCX serialization", () => {
  const bytes = structuredPdfWord(
    {
      pages: [
        {
          width: 600,
          height: 800,
          blocks: [
            block("النتيجة\tالقيمة", "body", 12, false, {
              dir: "rtl",
              tabStops: [160],
            }),
          ],
        },
        {
          width: 600,
          height: 800,
          blocks: [],
          pictures: [
            {
              x: 0,
              y: 0,
              width: 600,
              height: 800,
              bytes: new Uint8Array([255, 216, 255, 217]),
            },
          ],
        },
      ],
    },
    school,
    programme,
  );
  const o = openOffice(bytes, "report");
  assert.equal(tags(o.ps[0], W, "bidi").length, 1);
  assert.ok(
    tags(o.ps[0], W, "tab").some((el) => Number(attr(el, W, "pos")) > 0),
  );
  assert.equal(tags(o.doc, W, "drawing").length, 1);
  assert.ok(o.files["word/media/pdf-1.jpeg"]);
  assert.equal(read(o).review.pageCount, 2);
});
