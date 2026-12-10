import { zipSync, strToU8 } from "fflate";
import pptxgen from "pptxgenjs";
import {
  outputFormat,
  profileFor,
  schoolName,
  programName,
  titlesFor,
} from "./catalog.js";
import { W, R, esc, wordP, wField, fieldFor, twips } from "./office.js";
const rel = "http://schemas.openxmlformats.org/package/2006/relationships";
const types = "http://schemas.openxmlformats.org/package/2006/content-types";
const pageBreak = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
function sectionsXml(fmt, numbered = "", start = 1) {
  const margins = Object.entries({ ...fmt.margins, gutter: fmt.gutter || 0 })
    .map(([k, v]) => "w:" + k + '="' + twips(v) + '"')
    .join(" ");
  return (
    "<w:sectPr>" +
    (numbered ? '<w:footerReference w:type="default" r:id="foot"/>' : "") +
    '<w:type w:val="nextPage"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar ' +
    margins +
    ' w:header="560" w:footer="560"/>' +
    (numbered
      ? '<w:pgNumType w:fmt="' + numbered + '" w:start="' + start + '"/>'
      : "") +
    "</w:sectPr>"
  );
}
function packWord(body, f) {
  const font = f.fonts[0],
    files = {},
    put = (p, s) =>
      (files[p] = strToU8(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + s,
      ));
  const parts = {
    document: "document.main",
    styles: "styles",
    settings: "settings",
    footer1: "footer",
  };
  put(
    "[Content_Types].xml",
    '<Types xmlns="' +
      types +
      '"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      Object.entries(parts)
        .map(
          ([p, t]) =>
            '<Override PartName="/word/' +
            p +
            '.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.' +
            t +
            '+xml"/>',
        )
        .join("") +
      "</Types>",
  );
  put(
    "_rels/.rels",
    '<Relationships xmlns="' +
      rel +
      '"><Relationship Id="doc" Type="' +
      R +
      '/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  put(
    "word/_rels/document.xml.rels",
    '<Relationships xmlns="' +
      rel +
      '">' +
      [
        ["style", "styles", "styles"],
        ["settings", "settings", "settings"],
        ["foot", "footer", "footer1"],
      ]
        .map(
          ([id, k, p]) =>
            '<Relationship Id="' +
            id +
            '" Type="' +
            R +
            "/" +
            k +
            '" Target="' +
            p +
            '.xml"/>',
        )
        .join("") +
      "</Relationships>",
  );
  put(
    "word/document.xml",
    '<w:document xmlns:w="' +
      W +
      '" xmlns:r="' +
      R +
      '"><w:body>' +
      body +
      "</w:body></w:document>",
  );
  const style = (id, name, size, level) =>
    '<w:style w:type="paragraph" w:styleId="' +
    id +
    '"><w:name w:val="' +
    name +
    '"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/>' +
    (level ? '<w:outlineLvl w:val="0"/>' : "") +
    '</w:pPr><w:rPr><w:b/><w:sz w:val="' +
    2 * size +
    '"/></w:rPr></w:style>';
  put(
    "word/styles.xml",
    '<w:styles xmlns:w="' +
      W +
      '"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="' +
      font +
      '" w:hAnsi="' +
      font +
      '" w:cs="' +
      font +
      '"/><w:sz w:val="' +
      2 * f.fontSize +
      '"/><w:szCs w:val="' +
      2 * f.fontSize +
      '"/><w:lang w:val="fr-FR" w:bidi="ar-TN"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:spacing w:before="' +
      (f.beforePt || 0) * 20 +
      '" w:after="100" ' +
      (f.lineSpacing
        ? 'w:line="' + f.lineSpacing * 240 + '" w:lineRule="auto"'
        : "") +
      '/><w:jc w:val="both"/></w:pPr></w:style>' +
      style("Heading1", "heading 1", f.headingPt || 14, true) +
      style("SubTitle", "Subtitle", 14, false) +
      style("Title", "Title", 24, false) +
      "</w:styles>",
  );
  put(
    "word/settings.xml",
    '<w:settings xmlns:w="' +
      W +
      '"><w:updateFields w:val="true"/></w:settings>',
  );
  put(
    "word/footer1.xml",
    '<w:ftr xmlns:w="' +
      W +
      '"><w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:fldSimple w:instr="PAGE"><w:r><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>',
  );
  return zipSync(files, { level: 2 });
}
export function textReport(pages, section, track) {
  const f = outputFormat(section, track);
  return packWord(
    pages
      .map((p) =>
        p
          .split("\n")
          .map((t) => wordP(t))
          .join(""),
      )
      .join(pageBreak) + sectionsXml(f, "decimal"),
    f,
  );
}
export async function blankOffice(kind, section, track) {
  if (kind === "report") return textReport([""], section, track);
  const deck = new pptxgen();
  deck.layout = "LAYOUT_WIDE";
  deck.author = "Be Smart";
  deck.lang = "fr-FR";
  deck.addSlide();
  return deck.write({ outputType: "arraybuffer", compression: true });
}
function sentences(s) {
  return (
    s
      .match(/[^.!?\n]+(?:[.!?]+|$)/g)
      ?.map((x) => x.trim())
      .filter(Boolean) || [s]
  );
}
function briefChapters(b, section, track, kind = "report") {
  const titles = titlesFor(section, track, kind),
    context = b.company
      ? "Le projet a été mené au sein de l’organisme « " +
        b.company +
        " ». " +
        b.explanation
      : b.explanation;
  const content = titles.includes("Étude pratique")
    ? [
        context,
        b.literature || "[Ajoutez les travaux effectivement consultés.]",
        b.method,
        [b.implementation, b.results].join("\n"),
      ]
    : titles.includes("Discussion")
      ? [
          [b.method, b.implementation].join("\n"),
          b.results,
          [b.literature, b.limits].filter(Boolean).join("\n"),
        ]
      : [context, b.method, b.implementation, b.results];
  return titles.map((title, i) => ({
    title,
    text: b.parts?.[title] || content[i],
  }));
}
export function makeReport(b, section, track) {
  const f = outputFormat(section, track),
    sect = (format) =>
      "<w:p><w:pPr>" + sectionsXml(f, format) + "</w:pPr></w:p>";
  const cover =
    wordP(schoolName(section), "SubTitle") +
    wordP(programName(section, track)) +
    wordP("Projet de fin d’études", "SubTitle") +
    wordP(b.subject, "Title") +
    wordP("Présenté par " + b.student) +
    (b.company ? wordP("Organisme d’accueil · " + b.company) : "") +
    (b.supervisor ? wordP("Encadrement · " + b.supervisor) : "") +
    (b.year ? wordP("Année universitaire · " + b.year) : "");
  const rules = profileFor(section, track).sections;
  let doc = cover + sect("");
  if (
    b.ack ||
    profileFor(section, track).sections.some((r) =>
      /remerciement/i.test(r.title),
    )
  ) {
    doc +=
      wordP("Remerciements", "SubTitle") +
      wordP(b.ack || "[Préciser les personnes qui ont contribué au projet.]") +
      pageBreak;
  }
  const lists = profileFor(section, track)
    .sections.map((r) => r.title)
    .filter((t) => fieldFor(t));
  for (const t of lists.length ? lists : ["Table des matières"]) {
    doc +=
      wordP(t, "SubTitle") +
      wField(fieldFor(t), "Actualiser les champs dans Word.");
  }
  if (rules.some((r) => r.title === "Synthèse"))
    doc +=
      pageBreak +
      wordP("Synthèse", "SubTitle") +
      wordP([b.explanation, b.method, b.results, b.limits].join(" "));
  const chapters = briefChapters(b, section, track),
    heading = (t) => wordP(t, "Heading1"),
    paras = (s) =>
      (s || "")
        .split(/\n+/)
        .filter(Boolean)
        .map((t) => wordP(t))
        .join("");
  doc +=
    sect("") +
    heading("Introduction générale") +
    paras(b.parts?.["Introduction générale"] || b.explanation) +
    wordP(
      "Le rapport présente successivement " +
        chapters.map((x) => x.title.toLocaleLowerCase("fr")).join(", ") +
        ".",
    );
  chapters.forEach((c, i) => {
    doc +=
      pageBreak +
      heading("Chapitre " + (i + 1) + " · " + c.title) +
      paras(c.text);
  });
  doc +=
    pageBreak +
    heading("Conclusion et perspectives") +
    paras(
      b.parts?.["Conclusion et perspectives"] ||
        [b.results, b.limits].join("\n"),
    ) +
    pageBreak +
    heading("Références bibliographiques") +
    paras(b.sources || "[Renseigner les références effectivement consultées.]");
  doc +=
    pageBreak +
    wordP("Résumé", "SubTitle") +
    paras(
      b.parts?.["Résumé"] ||
        b.summary ||
        [b.explanation, b.method, b.results].join(" "),
    ) +
    (b.parts?.["Résumé"]
      ? ""
      : wordP("Mots-clés · " + (b.keywords || "[à compléter]"))) +
    wordP("Abstract", "SubTitle") +
    paras(
      b.parts?.["Abstract"] ||
        b.abstractEn ||
        "[Ajouter la version anglaise validée.]",
    ) +
    (b.parts?.["Abstract"]
      ? ""
      : wordP("Keywords · " + (b.keywordsEn || "[à compléter]"))) +
    wordP("ملخص", "SubTitle") +
    paras(
      b.parts?.["ملخص"] ||
        b.abstractAr ||
        "[Ajouter la version arabe validée.]",
    ) +
    (b.parts?.["ملخص"]
      ? ""
      : wordP("الكلمات المفتاحية · " + (b.keywordsAr || "[à compléter]"))) +
    sectionsXml(f, "decimal");
  return packWord(doc, f);
}
export function presentationContent(b, section, track) {
  const chapters = briefChapters(b, section, track, "slides");
  return [
    {
      title: b.subject,
      body: [
        b.student,
        schoolName(section),
        programName(section, track),
        b.company,
      ]
        .filter(Boolean)
        .join("\n"),
    },
    { title: "Plan", body: chapters.map((x) => x.title).join("\n") },
    ...chapters.map((c) => ({ title: c.title, body: c.text })),
    { title: "Bilan et perspectives", body: b.limits },
    { title: "Échanges avec le jury", body: b.subject },
  ];
}
export async function makeDeck(pages, section, keepAll = false, track = "") {
  const guides = profileFor(section, track, "slides").guides;
  const maximum = guides.find((g) => g.slideWords)?.slideWords.max;
  const coverWithoutNumber = guides.some((g) => g.unnumberedCover);
  const slideFont = guides.find((g) => g.slideFont)?.slideFont;
  const pptx = new pptxgen();
  pptx.layout = "LAYOUT_WIDE";
  pptx.author = "Be Smart";
  pptx.title = pages[0].title;
  pptx.lang = "fr-FR";
  let sequence = 0;
  for (const [i, page] of pages.entries()) {
    const lines = String(page.body || "")
        .split(/\n+/)
        .filter(Boolean),
      parts = [];
    if (keepAll) parts.push([lines.join("\n")]);
    else if (maximum) {
      const titleWords = page.title.trim().split(/\s+/).length;
      const room = maximum - titleWords - 3;
      if (room < 1)
        throw Object.assign(
          Error(
            "Raccourcissez le titre pour respecter la limite de " +
              maximum +
              " mots par diapositive.",
          ),
          { status: 422 },
        );
      const words = lines.join(" ").split(/\s+/).filter(Boolean);
      for (let start = 0; start < words.length; start += room)
        parts.push([words.slice(start, start + room).join(" ")]);
      if (!parts.length) parts.push([]);
    } else {
      let chunk = [];
      let length = 0;
      for (const s of lines.flatMap(sentences)) {
        const words = s.split(/\s+/);
        for (let n = 0; n < words.length; n += 44) {
          const piece = words.slice(n, n + 44).join(" ");
          if (length + piece.length > 360 && chunk.length) {
            parts.push(chunk);
            chunk = [];
            length = 0;
          }
          chunk.push(piece);
          length += piece.length;
        }
      }
      if (chunk.length || !parts.length) parts.push(chunk);
    }
    for (const [j, items] of parts.entries()) {
      const slide = pptx.addSlide();
      const cover = i === 0 && !keepAll;
      sequence++;
      slide.background = { color: cover ? "193EAD" : "FCFBF7" };
      if (!keepAll && !maximum)
        slide.addText("PROJET DE FIN D’ÉTUDES", {
          x: 0.7,
          y: 0.45,
          w: 9,
          h: 0.35,
          fontSize: 14,
          bold: true,
          color: cover ? "E5E9FF" : "2148B0",
          margin: 0,
        });
      slide.addText(page.title + (j ? " · suite" : ""), {
        x: 0.72,
        y: cover ? 1.7 : 1.1,
        w: 11.9,
        h: cover ? 2.3 : 1.15,
        fontSize: cover ? 38 : 32,
        fontFace: slideFont?.face || "Aptos Display",
        bold: true,
        color: cover ? "FFFFFF" : "182B48",
        margin: 0,
        fit: "shrink",
        breakLine: false,
      });
      if (items.length)
        slide.addText(items.join("\n\n"), {
          x: 0.75,
          y: cover ? 4.45 : 2.55,
          w: 11.75,
          h: cover ? 1.8 : 3.9,
          fontSize: cover ? 22 : slideFont?.size || 23,
          color: cover ? "FFFFFF" : "243450",
          valign: "top",
          fontFace: slideFont?.face || "Aptos",
          margin: 0,
          fit: "shrink",
        });
      if (!keepAll && !(cover && coverWithoutNumber))
        slide.addText(String(sequence), {
          x: 11.95,
          y: 6.85,
          w: 0.65,
          h: 0.27,
          fontSize: 13,
          color: cover ? "FFFFFF" : "536482",
          align: "right",
          margin: 0,
        });
    }
  }
  return new Uint8Array(
    await pptx.write({ outputType: "arraybuffer", compression: true }),
  );
}
