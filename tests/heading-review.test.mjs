import test from "node:test";
import assert from "node:assert/strict";
import { strToU8, zipSync } from "fflate";
import {
  W,
  openOffice,
  writeOffice,
  wordP,
  wField,
  serialize,
} from "../lib/office.js";
import { mapReport } from "../lib/report-structure.js";
import { auditHeadings, applyHeadingFormat } from "../lib/heading-review.js";

const ti = {
  formatGuide: {
    title: "ISET de Zaghouan · Technologies de l’informatique, 2026",
  },
  sections: [],
};
const gp = {
  formatGuide: { title: "ISET de Zaghouan · Génie des procédés, 2020–2021" },
  sections: [],
};
const esprit = {
  guides: [{ id: "esprit-pfe", title: "ESPRIT" }],
  sections: [],
};
const styles =
  '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman"/><w:sz w:val="24"/></w:rPr></w:rPrDefault></w:docDefaults>' +
  '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
  '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:rPr><w:b/><w:sz w:val="48"/></w:rPr></w:style>' +
  '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style>' +
  '<w:style w:type="paragraph" w:styleId="CustomChapter"><w:name w:val="My chapter"/><w:basedOn w:val="Heading1"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:style>' +
  '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:rPr><w:sz w:val="28"/></w:rPr></w:style>';
function report(content) {
  return openOffice(
    zipSync({
      "word/styles.xml": strToU8(
        '<w:styles xmlns:w="' + W + '">' + styles + "</w:styles>",
      ),
      "word/document.xml": strToU8(
        '<w:document xmlns:w="' +
          W +
          '"><w:body>' +
          content +
          "</w:body></w:document>",
      ),
    }),
    "report",
  );
}
const paragraph = (style, runs) =>
  '<w:p><w:pPr><w:pStyle w:val="' + style + '"/></w:pPr>' + runs + "</w:p>";
const run = (text, formatting) =>
  "<w:r><w:rPr>" +
  formatting +
  '</w:rPr><w:t xml:space="preserve">' +
  text +
  "</w:t></w:r>";
const audit = (o, g) => auditHeadings(o, g, mapReport(o, g));

test("finds and fixes only the noncompliant heading runs using inherited Word styles", () => {
  const cover = wordP("Final-Year Project Report", "Title");
  const o = report(
    cover +
      paragraph(
        "CustomChapter",
        run("Chapter 1 · ", "") +
          run(
            "System design",
            '<w:b w:val="0"/><w:i/><w:u w:val="single"/><w:color w:val="0F34CB"/><w:sz w:val="18"/>',
          ),
      ) +
      wordP("1.1 Introduction", "Heading2") +
      wordP(
        "The body text is intentionally unchanged and includes a student citation [2].",
      ) +
      wField('TOC \\o "1-3"', "Chapter 1 · System design"),
  );
  const { titles, issues } = audit(o, ti);
  assert.deepEqual(
    titles.map((t) => t.role),
    ["coverHeading", "chapter", "heading"],
  );
  assert.equal(titles[0].current.size, 24);
  assert.equal(titles[1].current.font, "Times New Roman");
  assert.deepEqual(
    titles[1].current.mixed.size.sort((a, b) => a - b),
    [9, 16],
  );
  assert.equal(titles[2].state, "ok");
  assert.equal(issues.length, 1);
  assert.deepEqual(issues[0].target, {
    size: 16,
    bold: true,
    italic: false,
    underline: false,
  });
  assert.ok(issues[0].en.action.includes("16 pt"));
  assert.match(issues[0].source, /p\. 7/);
  const firstRun = serialize(o.ps[1].getElementsByTagNameNS(W, "r")[0]);
  const before = [0, 2, 3, 4].map((i) => serialize(o.ps[i]));
  applyHeadingFormat(o, issues[0]);
  assert.deepEqual(
    [0, 2, 3, 4].map((i) => serialize(o.ps[i])),
    before,
  );
  assert.equal(serialize(o.ps[1].getElementsByTagNameNS(W, "r")[0]), firstRun);
  assert.match(serialize(o.ps[1]), /0F34CB/);
  const fixed = openOffice(writeOffice(o), "report");
  assert.deepEqual(fixed.blocks, o.blocks);
  assert.equal(audit(fixed, ti).issues.length, 0);
});

test("each invalid run takes its closest permitted size and already permitted sizes stay intact", () => {
  const makeRun = (s, n) => run(s, '<w:sz w:val="' + n * 2 + '"/>');
  const o = report(
    paragraph(
      "Heading1",
      makeRun("Chapitre 1 ", 12) +
        makeRun("Essai ", 11) +
        makeRun("du ", 15) +
        makeRun("système", 14),
    ),
  );
  const issue = audit(o, gp).issues[0];
  assert.deepEqual(issue.allowedSizes, [12, 14]);
  assert.match(issue.action, /12 pt ou 14 pt/);
  applyHeadingFormat(o, issue);
  const next = audit(o, gp);
  assert.equal(next.issues.length, 0);
  assert.deepEqual(
    next.titles[0].current.mixed.size.sort((a, b) => a - b),
    [12, 14],
  );
  assert.deepEqual(
    Array.from(o.ps[0].getElementsByTagNameNS(W, "sz"), (n) =>
      n.getAttributeNS(W, "val"),
    ),
    ["24", "24", "28", "28"],
  );
});

test("unknown school rule distinguishes a measurable inconsistency from a consistent hierarchy", () => {
  const small = '<w:sz w:val="18"/><w:b w:val="0"/>';
  const o = report(
    paragraph("Heading1", run("Chapter 1 Overview", small)) +
      wordP(
        "Text of this report explaining the methods and assumptions of the experiment.",
      ),
  );
  const r = audit(o, esprit);
  assert.equal(r.issues.length, 1);
  assert.match(r.issues[0].source, /Be Smart/);
  assert.match(r.issues[0].observed, /corps du texte est en 12 pt/);
  assert.deepEqual(r.issues[0].target, { size: 12, bold: true });
  applyHeadingFormat(o, r.issues[0]);
  assert.equal(audit(o, esprit).issues.length, 0);
  const clean = report(
    wordP("Chapter 1 Overview", "Heading1") +
      wordP("1.1 Introduction", "Heading2") +
      wordP("We carried out the measurements in a series of experiments."),
  );
  assert.deepEqual(
    audit(clean, esprit).titles.map((t) => t.state),
    ["observed", "observed"],
  );
});

test("an outlier among four comparable chapters is advice supported by its actual peers", () => {
  const o = report(
    [1, 2, 3]
      .map((n) => wordP("Chapter " + n + " Methods", "Heading1"))
      .join("") +
      paragraph(
        "Heading1",
        run("Chapter 4 Results", '<w:b w:val="0"/><w:sz w:val="18"/>'),
      ),
  );
  const issues = audit(o, esprit).issues;
  assert.deepEqual(
    issues.map((x) => x.id),
    ["titleformat-3"],
  );
  assert.match(issues[0].observed, /3 titres de ce niveau/);
  assert.deepEqual(issues[0].target, { size: 16, bold: true });
  applyHeadingFormat(o, issues[0]);
  assert.equal(audit(o, esprit).issues.length, 0);
});

test("PDF measurements stay separate from editable half points, bounds survive corrections and legacy imports never claim a measured style", () => {
  const o = report(
    paragraph(
      "Normal",
      run("Final-Year Project Report", '<w:b/><w:sz w:val="50"/>'),
    ) +
      paragraph("Heading1", run("1 Project Overview", '<w:sz w:val="50"/>')) +
      paragraph(
        "Heading2",
        run("1.1 Introduction", '<w:b/><w:sz w:val="34"/>'),
      ),
  );
  const map = mapReport(o, esprit);
  for (const [i, row] of map.rows.entries()) {
    row.pdf = {
      page: i === 0 ? 1 : 15,
      role: i === 0 ? "body" : "heading",
      level: i || null,
      bbox: [0.2, 0.35, 0.6, 0.04],
      originalStyle: {
        size: [24.79, 24.79, 17.22][i],
        font: "LM Roman",
        bold: true,
        italic: false,
      },
    };
  }
  const original = auditHeadings(o, esprit, map, { legacyConverted: true });
  assert.equal(original.issues.length, 0);
  assert.equal(original.titles[0].role, "coverHeading");
  assert.equal(original.titles[1].sourceStyle.size, 24.79);
  assert.equal(original.titles[1].current.size, 25);
  assert.equal(original.titles[1].anchor.page, 15);
  assert.deepEqual(original.titles[1].anchor.bbox, [0.2, 0.35, 0.6, 0.04]);
  const fromGuided = auditHeadings(o, ti, map);
  const issue = fromGuided.issues.find((x) => x.id === "titleformat-1");
  assert.equal(issue.target.size, 16);
  applyHeadingFormat(o, issue);
  const fixed = auditHeadings(o, ti, map).titles[1];
  assert.equal(fixed.sourceStyle.size, 24.79);
  assert.equal(fixed.current.size, 16);
  assert.equal(fixed.issueId, undefined);
  const legacy = auditHeadings(o, ti, mapReport(o, ti), {
    legacyConverted: true,
  });
  assert.deepEqual(legacy.issues, []);
  assert.deepEqual(
    legacy.titles.map((t) => t.current),
    [{}, {}],
  );
});

test("matches public guide ids and keeps a URL attached to a measured finding", () => {
  const g = {
    sections: [],
    guides: [
      {
        id: "esip-gafsa-ingenieur-report",
        title: "ESIP Gafsa",
        url: "https://www.esip.tn/",
      },
    ],
  };
  const o = report(
    paragraph(
      "Heading2",
      run("1.1 Choix", '<w:b w:val="0"/><w:sz w:val="22"/>'),
    ),
  );
  const issue = audit(o, g).issues[0];
  assert.equal(issue.url, "https://www.esip.tn/");
  assert.deepEqual(issue.target, { size: 14, bold: true });
  assert.match(issue.source, /PDF p\. 7/);
});
