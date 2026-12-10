import { test } from "node:test";
import assert from "node:assert/strict";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { readPdfLayout } from "../lib/pdf-layout.js";

// An ASCII-only PDF generated in the test keeps the student examples private.
function fixture(pages) {
  const pageObject = (i) => 6 + 2 * i;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pages.map((_, i) => pageObject(i) + " 0 R").join(" ")}] /Count ${pages.length} >>`,
    ...["Times-Roman", "Times-Bold", "Times-Italic"].map(
      (name) => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} >>`,
    ),
  ];
  pages.forEach((rows, i) => {
    const stream = rows
      .map(
        ([font, size, x, y, text, color = "0 0 0"]) =>
          `BT /${font} ${size} Tf ${color} rg 1 0 0 1 ${x} ${y} Tm (${text}) Tj ET\n`,
      )
      .join("");
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${pageObject(i) + 1} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
    );
  });
  let pdf = "%PDF-1.4\n";
  const offsets = [];
  objects.forEach((object, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefAt = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets)
    pdf += String(offset).padStart(10, "0") + " 00000 n \n";
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  return new Blob([pdf], { type: "application/pdf" });
}

test("recovers observed title formats, small semantic headings, paragraphs and empty pages", async () => {
  const pdf = fixture([
    [
      ["F2", 24, 165, 650, "Final-Year Project Report"],
      ["F2", 20.5, 219, 560, "Campus Notebook", "1 0 0"],
      ["F1", 12, 215, 400, "A student"],
    ],
    [
      ["F1", 9, 65, 650, "Chapitre 1 : Validation"],
      ["F3", 11, 65, 605, "1.1 Mesures"],
      [
        "F1",
        12,
        65,
        510,
        "Le prototype mesure la temperature et enregistre les donnees",
      ],
      ["F1", 12, 65, 494, "pour chaque essai."],
      ["F2", 12, 65, 440, "1. Parametres du prototype:"],
      ["F1", 11, 290, 36, "Page 2"],
    ],
    [],
  ]);
  const events = [];
  const { pages } = await readPdfLayout(pdf, {
    pdfjs,
    onPage: async (proxy, page) => {
      assert.equal(proxy.pageNumber, events.length + 1);
      page.pictures = ["page marker"];
    },
    onProgress: (completed, total) => events.push([completed, total]),
  });
  const title = pages[0].blocks.find((b) => b.role === "title");
  assert.equal(title.text, "Campus Notebook");
  assert.equal(title.runs[0].size, 20.5);
  assert.equal(title.runs[0].font, "Times");
  assert.equal(title.runs[0].bold, true);
  assert.equal(title.runs[0].color, "FF0000");
  assert.equal(title.x, 219);
  assert.ok(title.y > 200 && title.y < 240);
  const [chapter, section, body, item, footer] = pages[1].blocks;
  assert.equal(chapter.role, "heading");
  assert.equal(chapter.level, 1);
  assert.equal(chapter.runs[0].size, 9);
  assert.equal(chapter.runs[0].bold, false);
  assert.equal(section.level, 2);
  assert.equal(section.runs[0].italic, true);
  assert.equal(
    body.text,
    "Le prototype mesure la temperature et enregistre les donnees pour chaque essai.",
  );
  assert.equal(item.role, "body");
  assert.equal(footer.role, "running");
  assert.equal(footer.level, undefined);
  assert.deepEqual(pages[2], {
    width: 600,
    height: 800,
    blocks: [],
    pictures: ["page marker"],
  });
  assert.deepEqual(events, [
    [1, 3],
    [2, 3],
    [3, 3],
  ]);
});

test("keeps contents rows and repeated running headings outside the outline", async () => {
  const header = ["F2", 13, 60, 765, "Chapter 2 Background"];
  const pdf = fixture([
    [
      ["F2", 22, 60, 660, "Table of Contents"],
      ["F2", 13, 60, 585, "Chapter 2 Background .... 5"],
      ["F1", 12, 60, 560, "2.1 Protocol .... 7"],
    ],
    [header, ["F2", 21, 60, 580, "Chapter 2 Background"]],
    [header, ["F1", 12, 60, 620, "The experiments continue."]],
  ]);
  const { pages } = await readPdfLayout(pdf, { pdfjs });
  assert.deepEqual(
    pages[0].blocks.map((b) => b.role),
    ["heading", "contents", "contents"],
  );
  assert.deepEqual(
    pages[1].blocks.map((b) => [b.role, b.level]),
    [
      ["running", undefined],
      ["heading", 1],
    ],
  );
  assert.equal(pages[2].blocks[0].role, "running");
});
