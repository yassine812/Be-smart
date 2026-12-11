import assert from "node:assert/strict";
import test from "node:test";
import { strToU8 } from "fflate";
import { packWord } from "../lib/export.js";
import { outputFormat, schoolFor, programKey } from "../lib/catalog.js";
import {
  openOffice,
  writeOffice,
  wordP,
  W,
  R,
  part,
  setPart,
} from "../lib/office.js";
import { inspectDocument } from "../lib/inspect.js";
import { insertCoverLogo } from "../lib/insert-cover-logo.js";
import { imageRun } from "../lib/word-picture.js";
import { pdfCoverArtwork } from "../lib/pdf-pictures.js";
import { structuredPdfWord } from "../lib/pdf-word.js";
import { reportRequest } from "../lib/report-actions.js";

const bizerte = ["atofu-8217", "libre:Licence en Génie Électrique"];
const gabes = [
  "atofu-7701",
  programKey(
    schoolFor("atofu-7701").programs.find((x) =>
      x.name.toLowerCase().includes("infirmi"),
    ),
  ),
];
const word = (src) =>
  openOffice(packWord(src, outputFormat(...bizerte), "fr"), "report");
const opening =
  wordP("Institut Supérieur des Études Technologiques de Bizerte") +
  wordP("Rapport de projet de fin d’études");
const findings = (o, track = bizerte) =>
  inspectDocument(o, "report", ...track).issues.filter((i) =>
    i.id.startsWith("cover-logo-"),
  );
const pic = (label) =>
  "<w:p>" + imageRun(23, 50, 30, "existing", label) + "</w:p>";
const oldPng =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==";
test("Cover review finds a missing school logo independently of background, body illustrations or the printed institution name", () => {
  const o = word(
    opening +
      '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' +
      pic("Logo de l’établissement") +
      "<w:sectPr/>",
  );
  const [finding] = findings(o);
  assert.equal(finding.id, "cover-logo-missing");
  assert.equal(finding.anchor.page, 1);
  assert.equal(finding.chooseLogo, true);
  assert.equal(finding.level, "Conseil");
  assert.match(finding.action, /sans logo visible/);
  assert.equal(findings(o, gabes)[0].level, "Exigence du guide");
  const [unclear] = findings(
    word(opening + pic("Logo de l’entreprise d’accueil")),
  );
  assert.equal(unclear.id, "cover-logo-check");
  assert.equal(unclear.chooseLogo, false);
  assert.equal(
    findings(
      word(
        wordP("Introduction générale", "Heading1") +
          wordP("Le projet concerne la commande des moteurs."),
      ),
    ).length,
    0,
  );
});
test("The active first-page header counts and a later default header does not", () => {
  const o = word(
    opening +
      '<w:sectPr><w:headerReference w:type="default" r:id="other"/><w:titlePg/></w:sectPr>',
  );
  const path = "word/_rels/document.xml.rels",
    rels = part(o.files, path),
    root = rels.documentElement,
    r = rels.createElementNS(root.namespaceURI, "Relationship");
  r.setAttribute("Id", "other");
  r.setAttribute("Target", "header8.xml");
  r.setAttribute("Type", R + "/header");
  root.appendChild(r);
  setPart(o.files, path, rels);
  o.files["word/header8.xml"] = strToU8(
    '<w:hdr xmlns:w="' +
      W +
      '" xmlns:r="' +
      R +
      '">' +
      pic("Logo ISET Bizerte") +
      "</w:hdr>",
  );
  assert.equal(findings(o)[0].id, "cover-logo-missing");
  o.sections[0]
    .getElementsByTagNameNS(W, "headerReference")[0]
    .setAttributeNS(W, "w:type", "first");
  o.files["word/_rels/header8.xml.rels"] = strToU8(
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="existing" Type="' +
      R +
      '/image" Target="media/logo.png"/></Relationships>',
  );
  o.files["word/media/logo.png"] = Uint8Array.from(atob(oldPng), (c) =>
    c.charCodeAt(0),
  );
  assert.equal(findings(o).length, 0);
  delete o.files["word/media/logo.png"];
  assert.equal(findings(o)[0]?.id, "cover-logo-check");
});
test("Inserting the selected logo survives reopening, preserves existing media and prevents a second insertion", () => {
  const o = word(opening + "<w:sectPr/>");
  o.files["word/media/faculty-logo-1.png"] = Uint8Array.of(1, 2, 3);
  insertCoverLogo(o, oldPng);
  const reopened = openOffice(writeOffice(o), "report");
  assert.equal(findings(reopened).length, 0);
  assert.deepEqual(
    [...reopened.files["word/media/faculty-logo-1.png"]],
    [1, 2, 3],
  );
  assert.ok(reopened.files["word/media/faculty-logo-2.png"]);
  assert.throws(() => insertCoverLogo(reopened, oldPng));
});
test("PDF review preserves first-page graphics evidence and asks for visual verification if it is incomplete", () => {
  const OPS = { paintImageXObject: 85, constructPath: 91, endPath: 28 };
  const path = (raw) => ({ fnArray: [91], argsArray: [[22, [raw], []]] });
  assert.equal(
    pdfCoverArtwork(path([0, 0, 0, 1, 99, 0, 1, 99, 99, 1, 0, 99, 4]), { OPS }),
    "none",
  );
  assert.equal(
    pdfCoverArtwork(path([0, 0, 0, 2, 3, 5, 23, 44, 11, 1, 4]), { OPS }),
    "possible",
  );
  assert.equal(
    pdfCoverArtwork({ fnArray: [85], argsArray: [[]] }, { OPS }),
    "possible",
  );
  const viewport = { width: 600, height: 840, transform: [1, 0, 0, 1, 0, 0] };
  const rect = [
    0, 300, 0, 1, 0, 0, 1, 0, 840, 1, 600, 840, 1, 600, 0, 1, 300, 0, 4,
  ];
  assert.equal(
    pdfCoverArtwork(
      { fnArray: [91], argsArray: [[22, [rect], [0, 0, 600, 840]]] },
      { OPS },
      viewport,
    ),
    "none",
  );
  assert.equal(
    pdfCoverArtwork(
      { fnArray: [91], argsArray: [[22, [rect], [35, 32, 80, 74]]] },
      { OPS },
      viewport,
    ),
    "possible",
  );
  for (const [state, expected] of [
    ["none", "cover-logo-missing"],
    ["possible", "cover-logo-check"],
    [undefined, "cover-logo-check"],
    ["identified", undefined],
  ]) {
    const text = "Rapport de projet de fin d’études",
      pages = [
        {
          width: 595,
          height: 842,
          coverArtwork: state,
          blocks: [
            {
              text,
              role: "title",
              x: 50,
              y: 55,
              width: 350,
              height: 24,
              align: "left",
              runs: [{ text, size: 16 }],
            },
          ],
        },
      ];
    const o = openOffice(
      structuredPdfWord({ pages }, ...bizerte, "fr"),
      "report",
    );
    assert.equal(findings(o)[0]?.id, expected);
    assert.ok(!findings(o)[0]?.chooseLogo);
  }
});
test("Asking about the logo and asking about the background select distinct cover findings", () => {
  const o = word(opening);
  const [logo] = findings(o);
  const colour = {
    id: "cover-shape-background",
    group: "cover",
    observed: "Fond jaune",
    anchor: { page: 1, region: "cover" },
  };
  const report = { issues: [logo, colour] };
  const ask = (q) => reportRequest(report, q, { page: 1 }, null, [], false);
  assert.equal(ask("le logo de la première page ?").issueId, logo.id);
  assert.equal(ask("le fond jaune de la première page").issueId, colour.id);
});
