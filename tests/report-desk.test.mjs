import test from "node:test";
import assert from "node:assert/strict";
import { strToU8, zipSync } from "fflate";
import { W, A, openOffice, writeOffice, wordP } from "../lib/office.js";
import { coverFinding, clearCoverFill } from "../lib/cover-review.js";
import { mapReport } from "../lib/report-structure.js";
import { reviewContext } from "../lib/report-adviser.js";
const body = (s) =>
  openOffice(
    zipSync({
      "word/document.xml": strToU8(
        `<w:document xmlns:w="${W}" xmlns:a="${A}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:v="urn:schemas-microsoft-com:vml"><w:body>${s}</w:body></w:document>`,
      ),
    }),
    "report",
  );
const shape = (width, behind, opacity = 100000) =>
  `<w:p><w:r><mc:AlternateContent><mc:Choice Requires="wps"><wp:anchor behindDoc="${behind}"><wp:extent cx="${width}" cy="10000000"/><wps:spPr><a:prstGeom prst="rect"/><a:solidFill><a:srgbClr val="FFFF00"><a:alpha val="${opacity}"/></a:srgbClr></a:solidFill></wps:spPr></wp:anchor></mc:Choice><mc:Fallback><v:rect fillcolor="#ffff00"/></mc:Fallback></mc:AlternateContent></w:r></w:p>`;
test("cover correction changes the background shape and its fallback, preserving other artwork", () => {
  const doc = body(
    shape(500000, 1) + shape(7400000, 1) + wordP("Projet photovoltaïque"),
  );
  const finding = coverFinding(doc);
  assert.equal(finding.id, "cover-shape-background");
  assert.deepEqual(finding.anchor, { page: 1, region: "cover" });
  clearCoverFill(doc, finding.id);
  const fixed = openOffice(writeOffice(doc), "report");
  assert.equal(coverFinding(fixed), null);
  assert.deepEqual(fixed.blocks, doc.blocks);
  assert.deepEqual(
    [
      ...Array.from(fixed.doc.getElementsByTagNameNS(A, "srgbClr"), (n) =>
        n.getAttribute("val"),
      ),
    ],
    ["FFFF00", "FFFFFF"],
  );
  assert.deepEqual(
    Array.from(fixed.doc.getElementsByTagName("v:rect"), (n) =>
      n.getAttribute("fillcolor"),
    ),
    ["#ffff00", "#ffffff"],
  );
});
test("a small logo, foreground drawing or transparent background is not a bright cover", () => {
  assert.equal(
    coverFinding(
      body(shape(1000, 1) + shape(7400000, 0) + shape(7400000, 1, 0)),
    ),
    null,
  );
});
test("chapter previews and numbered figure captions stay out of the outline", () => {
  const doc = body(
    wordP("Ce rapport est organisé en deux chapitres :") +
      wordP("Chapitre I : présentation.", "ListParagraph") +
      wordP("Chapitre II : conception.", "ListParagraph") +
      wordP("Chapitre I") +
      wordP("Figure 21 : logo OpenCV", "Heading8") +
      wordP("Chapitre II"),
  );
  const map = mapReport(doc, { sections: [] });
  assert.deepEqual(
    map.chapters.map((x) => x.i),
    [3, 5],
  );
  assert.deepEqual(
    map.rows.map((x) => x.kind),
    ["text", "roadmap", "roadmap", "chapter", "caption", "chapter"],
  );
});
test("the reviewer grounds a mixed-language cover question and a pointed duplicate in the requested passage", () => {
  const cover = {
    id: "bg",
    group: "cover",
    title: "Fond coloré",
    anchor: { page: 1, region: "cover" },
  };
  const issues = [
    cover,
    ...[2, 8].map((n) => ({
      title: "Texte",
      anchor: { text: "test", paragraph: n },
    })),
  ];
  const report = {
    issues,
    passages: [{ text: "test", paragraph: 8, page: 3 }],
  };
  assert.equal(
    reviewContext(report, "3lech el cover page jaune?", null, null).focus,
    cover,
  );
  const ctx = reviewContext(
    report,
    "Peux-tu reformuler ?",
    { text: "test", paragraph: 8 },
    cover,
  );
  assert.equal(ctx.focus, issues[2]);
  assert.equal(ctx.evidence[0].paragraph, 8);
  assert.deepEqual(ctx.facts.passages[0], { page: 3, text: "test" });
});

test("fresh and already whitened cover rectangles retain no yellow outline in Word or its VML fallback", () => {
  const original = shape(7400000, 1)
    .replace(
      "</wps:spPr>",
      '<a:ln><a:solidFill><a:srgbClr val="FFFF00"/></a:solidFill></a:ln></wps:spPr>',
    )
    .replace("<v:rect ", '<v:rect strokecolor="yellow" ');
  for (const whitened of [false, true]) {
    const o = body(
      whitened
        ? original
            .replace('val="FFFF00"', 'val="FFFFFF"')
            .replace('fillcolor="#ffff00"', 'fillcolor="#ffffff"')
        : original,
    );
    const finding = coverFinding(o);
    assert.equal(
      finding.id,
      whitened ? "cover-shape-border" : "cover-shape-background",
    );
    clearCoverFill(o, finding.id);
    const fixed = openOffice(writeOffice(o), "report");
    assert.equal(coverFinding(fixed), null);
    assert.equal(fixed.doc.getElementsByTagNameNS(A, "noFill").length, 1);
    assert.equal(
      fixed.doc.getElementsByTagName("v:rect")[0].getAttribute("stroked"),
      "f",
    );
  }
});
