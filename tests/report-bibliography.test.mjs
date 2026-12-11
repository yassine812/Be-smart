import test from "node:test";
import assert from "node:assert/strict";
import { strToU8 } from "fflate";
import {
  openOffice,
  wordP,
  wordNodes,
  writeOffice,
  tags,
  W,
  R,
  attr,
} from "../lib/office.js";
import { textReport } from "../lib/export.js";
import { inspectDocument, applyWord } from "../lib/inspect.js";
import { genericSchool, genericProgram } from "../lib/catalog.js";
import { reportRequest } from "../lib/report-actions.js";
const profile = [genericSchool, genericProgram];
function report(body, parts = {}) {
  let o = openOffice(textReport([""], ...profile), "report");
  const story = tags(o.doc, W, "body")[0];
  for (const n of Array.from(story.childNodes))
    if (n.localName !== "sectPr") story.removeChild(n);
  for (const n of wordNodes(o.doc, body))
    story.insertBefore(n, tags(story, W, "sectPr")[0] || null);
  for (const [key, xml] of Object.entries(parts)) o.files[key] = strToU8(xml);
  return openOffice(writeOffice(o), "report");
}
const finding = (o) =>
  inspectDocument(o, "report", ...profile).issues.find((i) => i.bibliography);
test("Une bibliographie modifiable reprend les liens cités une seule fois et conserve le texte approuvé", () => {
  const link =
    '<w:hyperlink xmlns:r="' +
    R +
    '" r:id="rId42"><w:r><w:t>Debian</w:t></w:r></w:hyperlink>';
  const o = report(
    wordP("Chapitre I · Conception") +
      "<w:p>" +
      link +
      "</w:p><w:p>" +
      link +
      "</w:p>" +
      wordP("Nous avons entraîné le modèle Faster R-CNN sur nos images [7]."),
    {
      "word/_rels/document.xml.rels":
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId42" Type="' +
        R +
        '/hyperlink" TargetMode="External" Target="https://fr.wikipedia.org/wiki/Debian"/></Relationships>',
    },
  );
  const f = finding(o);
  assert.equal(f.bibliography.entries.length, 1);
  assert.match(f.suggestion, /Wikipédia. Debian/);
  assert.doesNotMatch(f.suggestion, /CNN|\[7\]/);
  assert.match(f.bibliography.candidates[0].title, /Ren, S\./);
  assert.deepEqual(
    f.bibliography.unresolved.map((x) => x.marker),
    ["[7]"],
  );
  const edited = f.suggestion + "\n[7] Source relue par l’étudiant.";
  applyWord(o, f.id, edited, ...profile, false, f);
  const after = openOffice(writeOffice(o), "report");
  assert.equal(finding(after), undefined);
  assert.ok(after.blocks.some((b) => b.text === edited.split("\n")[1]));
  assert.equal(
    tags(after.doc, W, "hyperlink").filter((h) => attr(h, R, "id") === "rId42")
      .length,
    2,
  );
});
test("Les DOI, sources attribuées et notices Word citées sont proposés sans remplir les appels incomplets", () => {
  const ns =
    "http://schemas.openxmlformats.org/officeDocument/2006/bibliography";
  const o = report(
    wordP("Mesure du débit [9] (Test, 2020). DOI: 10.1234/ABC.12.") +
      wordP("Source : Banque centrale de Tunisie, Rapport annuel 2022.") +
      '<w:p><w:fldSimple w:instr="CITATION Atlas22"><w:r><w:t>(Atlas, 2022)</w:t></w:r></w:fldSimple></w:p>',
    {
      "customXml/item1.xml":
        '<b:Sources xmlns:b="' +
        ns +
        '"><b:Source><b:Tag>Atlas22</b:Tag><b:Title>Atlas des mesures</b:Title><b:Year>2022</b:Year></b:Source><b:Source><b:Tag>Inutilisé</b:Tag><b:Title>Livre jamais cité</b:Title></b:Source></b:Sources>',
    },
  );
  const f = finding(o);
  assert.match(f.suggestion, /https:\/\/doi.org\/10.1234\/ABC.12(?:\n|$)/);
  assert.match(f.suggestion, /Banque centrale/);
  assert.match(f.suggestion, /Atlas des mesures/);
  assert.doesNotMatch(f.suggestion, /jamais cité|\[9\]/);
  assert.ok(f.bibliography.unresolved.some((m) => m.marker === "[9]"));
});
test("Un rapport sans source pose une question ciblée sans proposer de référence fictive", () => {
  const o = report(
    wordP("Chapitre I · Travaux réalisés") +
      wordP("Nous avons comparé les mesures [3]."),
  );
  const f = finding(o);
  assert.equal(f.suggestion, "");
  assert.deepEqual(f.bibliography.candidates, []);
  const reply = reportRequest(
    { issues: [f] },
    "Quoi mettre dans ma bibliographie ?",
    null,
    null,
    [],
    false,
  );
  assert.equal(reply.issueId, f.id);
  assert.match(reply.text, /compléter/);
});

test("Une source liée dans une note de bas de page est rattachée à son appel", () => {
  const o = report(
    wordP("Chapitre I · Méthode") +
      '<w:p><w:r><w:t>Enquête de terrain</w:t><w:footnoteReference w:id="3"/></w:r></w:p>',
    {
      "word/footnotes.xml":
        '<w:footnotes xmlns:w="' +
        W +
        '" xmlns:r="' +
        R +
        '"><w:footnote w:id="3"><w:p><w:hyperlink r:id="ref"><w:r><w:t>Catalogue des données</w:t></w:r></w:hyperlink></w:p></w:footnote></w:footnotes>',
      "word/_rels/footnotes.xml.rels":
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="ref" Type="' +
        R +
        '/hyperlink" TargetMode="External" Target="https://exemple.tn/catalogue"/></Relationships>',
    },
  );
  const f = finding(o);
  assert.match(
    f.suggestion,
    /Catalogue des données. https:\/\/exemple.tn\/catalogue/,
  );
  assert.equal(f.bibliography.entries[0].anchor.text, "Enquête de terrain");
});
