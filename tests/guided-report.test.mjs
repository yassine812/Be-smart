import test from "node:test";
import assert from "node:assert/strict";
import { zipSync, unzipSync, strToU8 } from "fflate";
import { W, wordP, openOffice, writeOffice } from "../lib/office.js";
import { reportProgramme } from "../lib/report-program.js";
import {
  confirmsReportChange,
  reportRequest,
  rewriteScope,
  draftRevision,
  pageReviewReply,
  pageEvidence,
} from "../lib/report-actions.js";
import { applyReportRevision } from "../lib/report-revisions.js";
import {
  prepareReportPacket,
  restoreReportPacket,
} from "../lib/report-packet.js";
import { pageSlice } from "../office-frame/report-page.js";
const first = {
  paragraph: 1,
  text: "Le logiciel mesure la durée du contrôle.",
};
const second = {
  paragraph: 2,
  text: "La durée du contrôle dépend du capteur.",
};
const sample = {
  issues: [],
  passages: [first, second],
  review: {
    outline: [
      { paragraph: 0, kind: "chapter", title: "Chapitre I", level: 1 },
      { paragraph: 3, kind: "chapter", title: "Chapitre II", level: 1 },
    ],
  },
};
test("Tunisian voice approval needs an explicit, unambiguous command", () => {
  for (const answer of [
    "موافق على التعديل.",
    "موافق على هذا التعديل",
    "أنا موافق على التعديل هذا",
    "طبّق",
    "مُوَافِقْ!",
    "Oui, applique",
    "Apply it",
  ]) {
    assert.ok(confirmsReportChange(answer), answer);
  }
  for (const answer of [
    "موش موافق",
    "موافق؟",
    "طبّق؟",
    "تبقى تعديل",
    "طبّق كان التعديل الثاني",
  ]) {
    assert.ok(!confirmsReportChange(answer), answer);
  }
});
test("a dictated request in derja drafts a paragraph at the selected passage", async () => {
  const request =
    "كلّ نهار نقيسو كمّية الماء اللي نستعملوها باش نفطنو للتسرّبات. اكتبلي فقرة بالفرنسية.";
  const point = { paragraph: 1, text: "Nous mesurons la consommation d’eau." };
  const report = { ...sample, passages: [point, second] };
  for (const question of [request, "أكتب لي فقرة بالفرنسية"]) {
    assert.equal(
      reportRequest(report, question, point, null, [], false)?.rewrite,
      true,
    );
    const scope = await rewriteScope(report, question, point, null, null, false);
    assert.deepEqual(scope.rows.map((r) => r.paragraph), [1]);
    assert.ok(!reportRequest(report, question, null, null, [], false)?.rewrite);
  }
});
test("the cover identifies the department from the national directory and uses only matching guides", () => {
  const cover = [
    "Institut Supérieur des Études Technologiques de Bizerte",
    "En vue de l’obtention de : Licence Appliquée en Génie Électrique",
    "Auteur (AII)",
  ].map((text) => ({ text }));
  const p = reportProgramme(cover);
  assert.equal(p.section, "atofu-8217");
  assert.match(p.programme, /Automatismes/);
  assert.ok(p.guides.some((g) => g.includes("Génie électrique")));
  const other = reportProgramme([
    { text: cover[0].text },
    { text: "Licence en Comptabilité et Finance" },
  ]);
  assert.ok(!other.guides.some((g) => g.includes("Génie électrique")));
  const branch = reportProgramme(cover.slice(0, 2));
  assert.match(branch.track, /^libre:Licence Appliquée/);
  assert.ok(!branch.programme.includes("Automatismes"));
});
test("the student's explicit cover observation overrides page 15 and an unrelated finding", () => {
  const cover = {
    id: "cover-shape-background",
    group: "cover",
    observed: "Rectangle #FFFF00",
    action: "Passer en blanc",
    anchor: { region: "cover", page: 1 },
  };
  const r = reportRequest(
    { ...sample, issues: [cover] },
    "le background de first page et jaune",
    { page: 15 },
    { id: "outline-9" },
    [],
    false,
  );
  assert.equal(r.issueId, cover.id);
  assert.equal(r.anchor.page, 1);
  assert.match(r.text, /FFFF00/);
});
test("a page revision retains exact page fragments and a named chapter stops at the next chapter", async () => {
  const split = pageSlice(first.text, "la durée du contrôle.");
  assert.equal(split, "la durée du contrôle.");
  const scope = await rewriteScope(
    sample,
    "régénère la page 2",
    null,
    null,
    async () => [{ ...first, from: split }, second],
    false,
  );
  const edits = await draftRevision(
    scope,
    "Réécris en remplaçant « durée » par « période »",
    false,
    () => assert.fail("literal replacement needs no model"),
    () => {},
    new AbortController().signal,
  );
  assert.equal(edits[0].from, split);
  assert.equal(edits.length, 2);
  const chapter = await rewriteScope(
    sample,
    "régénère le chapitre 1",
    null,
    null,
    () => assert.fail(),
    false,
  );
  assert.equal(chapter.rows.length, 2);
});
test("apply a full revision atomically and restore all original document parts", () => {
  const doc = strToU8(
    '<w:document xmlns:w="' +
      W +
      '"><w:body>' +
      wordP("Chapitre I") +
      wordP(first.text) +
      wordP(second.text) +
      "</w:body></w:document>",
  );
  const media = new Uint8Array([1, 4, 9]);
  const original = zipSync({
    "word/document.xml": doc,
    "word/media/image1.png": media,
  });
  const small = prepareReportPacket(original);
  assert.equal(unzipSync(small)["word/media/image1.png"], undefined);
  const o = openOffice(small, "report");
  const changes = [first, second].map((p) => ({
    ...p,
    from: p.text,
    to: p.text.replace("durée", "période"),
  }));
  assert.throws(() =>
    applyReportRevision(o, [
      changes[0],
      { ...changes[1], text: "edited since preview" },
    ]),
  );
  assert.equal(o.ps[1].textContent, first.text);
  applyReportRevision(o, changes);
  const restored = restoreReportPacket(original, writeOffice(o));
  assert.equal(openOffice(restored, "report").blocks[2].text, changes[1].to);
  assert.deepEqual(unzipSync(restored)["word/media/image1.png"], media);
});

test("a revision retains formatting on surviving text across multiple Word runs", () => {
  const xml =
    '<w:document xmlns:w="' +
    W +
    '"><w:body><w:p><w:r><w:t>Le </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>capteur</w:t></w:r><w:r><w:t> est prêt.</w:t></w:r></w:p></w:body></w:document>';
  const o = openOffice(
    zipSync({ "word/document.xml": strToU8(xml) }),
    "report",
  );
  const text = "Le capteur est prêt.",
    to = "Notre capteur est opérationnel.";
  applyReportRevision(o, [{ paragraph: 0, text, from: text, to }]);
  const runs = o.ps[0].getElementsByTagNameNS(W, "r");
  assert.equal(o.ps[0].textContent, to);
  assert.equal(runs[1].getElementsByTagNameNS(W, "b").length, 1);
  assert.equal(runs[1].textContent, "capteur");
});
test("malformed group output is retried for each paragraph before a preview is offered", async () => {
  const calls = [];
  const generated = await draftRevision(
    { rows: [first, second] },
    "Reformule",
    false,
    async (_, prompt) => {
      const { paragraphs } = JSON.parse(prompt);
      calls.push(paragraphs.length);
      return paragraphs.length > 1
        ? "incomplet"
        : JSON.stringify([paragraphs[0].replace("durée", "période")]);
    },
    () => {},
    new AbortController().signal,
  );
  assert.deepEqual(calls, [2, 1, 1]);
  assert.equal(generated.length, 2);
});

test("a mixed-language follow-up about the pinned cover takes the immediate path", () => {
  const border = {
    id: "cover-shape-border",
    group: "cover",
    observed: "Contour jaune",
    action: "Retirer le trait.",
    anchor: { region: "cover", page: 1 },
  };
  for (const q of [
    "still there is cadre jaune in first page",
    "still there is cadre jaune in firist page",
    "le cadre est encore jaune",
    "le contour est encore là",
  ]) {
    const r = reportRequest(
      { ...sample, issues: [border] },
      q,
      { page: 1 },
      null,
      [],
      false,
      () => assert.fail("deterministic answer must skip context search"),
    );
    assert.equal(r.issueId, border.id);
  }
  const r = reportRequest(
    sample,
    "encore ce cadre jaune",
    { page: 1 },
    null,
    [],
    false,
    () => assert.fail(),
  );
  assert.equal(r.issueId, undefined);
  assert.match(r.text, /contour/);
});
test("page review includes only findings belonging to the pinned page", () => {
  const report = {
    ...sample,
    issues: [
      { id: "other", anchor: { paragraph: 1 } },
      {
        id: "here",
        title: "Titre",
        observed: "Titre isolé",
        anchor: { paragraph: 2 },
      },
    ],
  };
  const p = pageEvidence(
    report,
    [{ text: second.text, from: "dépend du capteur." }],
    4,
  );
  assert.deepEqual(
    p.issues.map((i) => i.id),
    ["here"],
  );
  assert.equal(p.passages[0].text, "dépend du capteur.");
  assert.equal(
    pageReviewReply(p, "Que dois-je corriger ici ?", 4, false).issueId,
    "here",
  );
});
