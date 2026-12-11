import {
  guidedChapters,
  studioTitle,
  companyReference,
} from "./report-studio.js";
import { diagramTypes } from "./project-figures.js";
import { indexReport } from "./report-indexes.js";
import { arrangeFigures } from "./figure-placement.js";
import { wordChapter } from "./word-chapter.js";
import { reportMedia } from "./report-media.js";
import { roman } from "./word-numbering.js";
import { zipSync, strToU8 } from "fflate";
import pptxgen from "pptxgenjs";
import { outputFormat, profileFor } from "./catalog.js";
import { documentHeading, documentProfile } from "./document-language.js";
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
      ? '<w:pgNumType w:fmt="' +
        numbered +
        '"' +
        (start == null ? "" : ' w:start="' + start + '"') +
        "/>"
      : "") +
    "</w:sectPr>"
  );
}
export function packWord(body, f, language = "fr", additions = {}) {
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
      (additions.types || "") +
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
      (additions.rels || "") +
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
    (additions.reportDesign ? '<w:jc w:val="left"/>' : "") +
    (level ? '<w:outlineLvl w:val="' + (Number(level) - 1) + '"/>' : "") +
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
      '"/><w:lang w:val="' +
      (language === "en" ? "en-US" : "fr-FR") +
      '" w:bidi="ar-TN"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:widowControl/><w:spacing w:before="' +
      (f.beforePt || 0) * 20 +
      '" w:after="100" ' +
      (f.lineSpacing
        ? 'w:line="' + f.lineSpacing * 240 + '" w:lineRule="auto"'
        : "") +
      '/><w:jc w:val="' +
      (additions.reportDesign ? additions.bodyAlignment || "left" : "both") +
      '"/></w:pPr></w:style>' +
      style("Heading1", "heading 1", f.headingPt || 14, 1) +
      (additions.chapterStyles
        ? style("Heading2", "heading 2", additions.chapterStyles[1] || 14, 2) +
          style("Heading3", "heading 3", f.fontSize, 3)
        : "") +
      (additions.styles || "") +
      style("SubTitle", "Subtitle", 14, false) +
      style("Title", "Title", 24, false) +
      "</w:styles>",
  );
  put(
    "word/settings.xml",
    '<w:settings xmlns:w="' +
      W +
      '">' +
      (additions.reportDesign
        ? '<w:autoHyphenation w:val="true"/><w:consecutiveHyphenLimit w:val="2"/><w:doNotHyphenateCaps/>'
        : "") +
      '<w:updateFields w:val="true"/></w:settings>',
  );
  put(
    "word/footer1.xml",
    '<w:ftr xmlns:w="' +
      W +
      '"><w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:fldSimple w:instr="PAGE"><w:r><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>',
  );
  return zipSync(Object.assign(files, additions.files), { level: 2 });
}
export function textReport(pages, section, track, language = "fr") {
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
    language,
  );
}
export async function blankOffice(kind, section, track, language = "fr") {
  if (kind === "report") return textReport([""], section, track, language);
  const deck = new pptxgen();
  deck.layout = "LAYOUT_WIDE";
  deck.author = "Be Smart";
  deck.lang = language === "en" ? "en-US" : "fr-FR";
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
  const english = b.language === "en";
  const titles = guidedChapters(b, section, track, kind),
    context = b.company
      ? (english
          ? `The project was carried out at ${b.company}. `
          : `Le projet a été mené au sein de l’organisme « ${b.company} ». `) +
        b.explanation
      : b.explanation;
  const content = titles.includes("Étude pratique")
    ? [
        context,
        b.literature ||
          (english
            ? "[Add the works you consulted.]"
            : "[Ajoutez les travaux effectivement consultés.]"),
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
    title: b.outline?.[i]?.title || studioTitle(title, b.language),
    text:
      b.parts?.[b.outline?.[i]?.title || studioTitle(title, b.language)] ||
      content[i],
  }));
}
export function makeReport(b, section, track, figures = []) {
  const arranged = arrangeFigures(
    briefChapters(b, section, track),
    figures.map((f, i) => ({ ...b.diagrams?.[i], ...f })),
    b.outline,
  );
  const chapters = arranged.chapters;
  figures = arranged.figures;
  const media = reportMedia(b, section, figures);
  const sequence = { tables: 0 };
  const english = b.language === "en";
  const label = (title) => documentHeading(title, b.language);
  const [institution, programme] = documentProfile(section, track, b.language);
  const missing = english ? "[to complete]" : "[à compléter]";
  const f = outputFormat(section, track),
    sect = (format, start = 1) =>
      '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>' +
      sectionsXml(f, format, start) +
      "</w:pPr></w:p>";
  if (b.reportVersion && f.fonts.includes("Times New Roman"))
    f.fonts = ["Times New Roman"];
  const images = new Map(
    figures.map((f, i) => [f.id || f.type, media.blocks[i]]),
  );
  const romanChapters =
    b.chapterStyle === "roman" ||
    (b.chapterStyle !== "decimal" &&
      profileFor(section, track).chapterRules?.headingNumberScheme?.value ===
        "romanSections");
  const chapterName = (i) =>
    (english ? "Chapter " : "Chapitre ") +
    (romanChapters ? roman(i + 1) : i + 1) +
    " · " +
    chapters[i].title;
  const cover =
    media.logo +
    wordP(institution, "SubTitle") +
    wordP(programme) +
    wordP(
      english ? "Final-year project" : "Projet de fin d’études",
      "SubTitle",
    ) +
    wordP(b.subject, b.reportVersion ? "ReportTitle" : "Title") +
    wordP((english ? "Presented by " : "Présenté par ") + b.student) +
    (b.company
      ? wordP(
          (english ? "Host organization · " : "Organisme d’accueil · ") +
            b.company,
        )
      : "") +
    (b.supervisor
      ? wordP((english ? "Supervised by · " : "Encadrement · ") + b.supervisor)
      : "") +
    (b.year
      ? wordP(
          (english ? "Academic year · " : "Année universitaire · ") + b.year,
        )
      : "");
  const profile = profileFor(section, track);
  const rules = profile.sections;
  const pagePolicy = profile.chapterRules?.startPageNumbering?.value;
  let doc = cover + sect("");
  if (
    b.ack ||
    profileFor(section, track).sections.some((r) =>
      /remerciement/i.test(r.title),
    )
  ) {
    doc +=
      wordP(label("Remerciements"), "SubTitle") +
      wordP(
        b.ack ||
          (english
            ? "[Acknowledge the people who contributed to the project.]"
            : "[Préciser les personnes qui ont contribué au projet.]"),
      ) +
      (pagePolicy === "romanListsDecimalBody" ? sect("") : pageBreak);
  }
  const lists = profileFor(section, track)
    .sections.map((r) => r.title)
    .filter((t) => fieldFor(t));
  if (!lists.some((t) => /sommaire|table des matières/i.test(t)))
    lists.unshift("Table des matières");
  if (b.studioFlow === "plan")
    for (const list of ["Liste des figures", "Liste des tableaux"])
      if (!lists.includes(list)) lists.push(list);
  if (b.reportVersion && figures.length && !lists.includes("Liste des figures"))
    lists.push("Liste des figures");
  const captions = chapters.flatMap((c) =>
    [
      ...(c.text || "").matchAll(
        /^(?:Tableau|Table)\s*(?:\d+)?\s*[·.:–—-]\s*(.+)\n\|/gim,
      ),
    ].map((m) => m[1]),
  );
  if (
    b.reportVersion &&
    captions.length &&
    !lists.includes("Liste des tableaux")
  )
    lists.push("Liste des tableaux");
  for (const [index, t] of lists.entries()) {
    if (b.reportVersion) {
      const breakList =
        index > 0 &&
        fieldFor(lists[index - 1]).includes("\\o") &&
        (figures.length || captions.length);
      doc += wordP(
        label(t),
        "SubTitle",
        !!breakList || (pagePolicy === "romanListsDecimalBody" && index > 0),
      );
      doc +=
        '<bsIndex kind="' +
        (t === "Liste des figures"
          ? "figures"
          : t === "Liste des tableaux"
            ? "tables"
            : "toc") +
        '"/>';
      continue;
    }
    doc +=
      wordP(
        label(t),
        "SubTitle",
        pagePolicy === "romanListsDecimalBody" && index > 0,
      ) +
      wField(
        english ? fieldFor(t).replace('"Tableau"', '"Table"') : fieldFor(t),
        english
          ? "Update this field in Word."
          : "Actualiser les champs dans Word.",
      );
  }
  if (rules.some((r) => r.title === "Synthèse"))
    doc +=
      pageBreak +
      wordP(label("Synthèse"), "SubTitle") +
      wordP([b.explanation, b.method, b.results, b.limits].join(" "));
  const heading = (t, startPage = false) => wordP(t, "Heading1", startPage),
    paras = (s, style = "") =>
      (s || "")
        .split(/\n+/)
        .filter(Boolean)
        .map((t) => wordP(t, style))
        .join("");
  doc +=
    sect(
      ["lowerRomanFrontDecimalBody", "romanListsDecimalBody"].includes(
        pagePolicy,
      )
        ? "lowerRoman"
        : "",
    ) +
    heading(label("Introduction générale")) +
    paras(b.parts?.[label("Introduction générale")] || b.explanation);
  const separateChapters = !!profile.chapterRules?.chapterSection?.value;
  chapters.forEach((c, i) => {
    if (separateChapters) doc += sect("decimal", i === 0 ? 1 : null);
    let insert = "";
    if (
      i === 0 &&
      b.companyResearch &&
      b.companySource &&
      !c.text?.includes(b.companyResearch)
    )
      insert +=
        wordP(
          english ? "Host organisation" : "Organisme d’accueil",
          "SubTitle",
        ) +
        paras(b.companyResearch) +
        wordP("Source · " + b.companySource);
    doc +=
      heading(
        (english ? "Chapter " : "Chapitre ") +
          (romanChapters ? roman(i + 1) : i + 1) +
          " · " +
          c.title,
        !separateChapters,
      ) + wordChapter(c.text, romanChapters, english, sequence, insert, images);
  });
  if (separateChapters) doc += sect("decimal", null);
  doc +=
    heading(label("Conclusion et perspectives"), !separateChapters) +
    paras(
      b.parts?.[label("Conclusion et perspectives")] ||
        [b.results, b.limits].join("\n"),
    ) +
    heading(label("Références bibliographiques"), true) +
    paras(
      [b.sources, b.topicSources, companyReference(b)]
        .filter(Boolean)
        .join("\n") ||
        (english
          ? "[List the sources you consulted.]"
          : "[Renseigner les références effectivement consultées.]"),
    );
  doc +=
    wordP("Résumé", b.reportVersion ? "SummaryTitle" : "SubTitle", true) +
    paras(
      b.parts?.["Résumé"] ||
        b.summary ||
        (english
          ? "[Ajouter la version française validée.]"
          : [b.explanation, b.method, b.results].join(" ")),
      b.reportVersion ? "SummaryText" : "",
    ) +
    (b.parts?.["Résumé"]
      ? ""
      : wordP("Mots-clés · " + (b.keywords || "[à compléter]"))) +
    wordP("Abstract", b.reportVersion ? "SummaryTitle" : "SubTitle") +
    paras(
      b.parts?.["Abstract"] ||
        b.abstractEn ||
        (english
          ? [b.explanation, b.method, b.results].join(" ")
          : "[Ajouter la version anglaise validée.]"),
      b.reportVersion ? "SummaryText" : "",
    ) +
    (b.parts?.["Abstract"]
      ? ""
      : wordP("Keywords · " + (b.keywordsEn || missing))) +
    wordP("ملخص", b.reportVersion ? "SummaryTitle" : "SubTitle") +
    paras(
      b.parts?.["ملخص"] ||
        b.abstractAr ||
        (english
          ? "[أضف الملخّص العربي بعد مراجعته.]"
          : "[Ajouter la version arabe validée.]"),
      b.reportVersion ? "SummaryText" : "",
    ) +
    (b.parts?.["ملخص"]
      ? ""
      : wordP(
          "الكلمات المفتاحية · " +
            (b.keywordsAr || (english ? "[للاستكمال]" : "[à compléter]")),
        )) +
    sectionsXml(f, "decimal", separateChapters ? null : 1);
  if (b.reportVersion) {
    doc = indexReport(doc, f, b.language);
    if (!english)
      doc = doc.replace(/<w:t(?: [^>]*)?>[^<]*<\/w:t>/g, (run) =>
        run.replace(/ ([:;!?»])/g, " $1").replace(/« /g, "« "),
      );
  }
  return packWord(doc, f, b.language, {
    reportDesign: !!b.reportVersion,
    bodyAlignment:
      profile.chapterRules?.bodyAlignment?.value ||
      (profile.format?.justify ? "both" : "left"),
    chapterStyles: profile.chapterRules?.headingSizes?.value || [],
    styles: b.reportVersion
      ? '<w:style w:type="paragraph" w:styleId="SummaryTitle"><w:name w:val="Summary title"/><w:basedOn w:val="SubTitle"/><w:pPr><w:spacing w:before="40" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:style><w:style w:type="paragraph" w:styleId="SummaryText"><w:name w:val="Summary text"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="35" w:after="0"/></w:pPr></w:style><w:style w:type="paragraph" w:styleId="ReportTitle"><w:name w:val="Report cover title"/><w:basedOn w:val="Title"/><w:pPr><w:keepNext/><w:spacing w:before="720" w:after="480"/><w:jc w:val="left"/></w:pPr><w:rPr><w:b/><w:sz w:val="50"/></w:rPr></w:style>'
      : "",
    files: media.files,
    rels: media.rels,
    types: media.types,
  });
}
export function presentationContent(b, section, track) {
  const chapters = briefChapters(b, section, track, "slides");
  const english = b.language === "en";
  return [
    {
      title: b.subject,
      body: [
        b.student,
        ...documentProfile(section, track, b.language),
        b.company,
      ]
        .filter(Boolean)
        .join("\n"),
    },
    {
      title: english ? "Outline" : "Plan",
      body: chapters.map((x) => x.title).join("\n"),
    },
    ...chapters.map((c) => ({ title: c.title, body: c.text })),
    {
      title: english ? "Conclusions and next steps" : "Bilan et perspectives",
      body: b.limits,
    },
    { title: english ? "Questions" : "Échanges avec le jury", body: b.subject },
  ];
}
export async function makeDeck(
  pages,
  section,
  keepAll = false,
  track = "",
  language = "fr",
) {
  const guides = profileFor(section, track, "slides").guides;
  const maximum = guides.find((g) => g.slideWords)?.slideWords.max;
  const coverWithoutNumber = guides.some((g) => g.unnumberedCover);
  const slideFont = guides.find((g) => g.slideFont)?.slideFont;
  const titlePt =
    guides.find((g) => g.slideRules?.minTitlePt)?.slideRules.minTitlePt.value ||
    0;
  const bodyPt =
    guides.find((g) => g.slideRules?.minBodyPt)?.slideRules.minBodyPt.value ||
    0;
  const pptx = new pptxgen();
  pptx.layout = "LAYOUT_WIDE";
  pptx.author = "Be Smart";
  pptx.title = pages[0].title;
  const english = language === "en";
  const lang = english ? "en-US" : "fr-FR";
  pptx.lang = lang;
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
        slide.addText(
          english ? "FINAL-YEAR PROJECT" : "PROJET DE FIN D’ÉTUDES",
          {
            lang,
            x: 0.7,
            y: 0.45,
            w: 9,
            h: 0.35,
            fontSize: 14,
            bold: true,
            color: cover ? "E5E9FF" : "2148B0",
            margin: 0,
          },
        );
      slide.addText(
        page.title + (j ? (english ? " · continued" : " · suite") : ""),
        {
          lang,
          x: 0.72,
          y: cover ? 1.7 : 1.1,
          w: 11.9,
          h: cover ? 2.3 : 1.15,
          fontSize: Math.max(titlePt, cover ? 38 : 32),
          fontFace: slideFont?.face || "Aptos Display",
          bold: true,
          color: cover ? "FFFFFF" : "182B48",
          margin: 0,
          fit: "shrink",
          breakLine: false,
        },
      );
      if (items.length)
        slide.addText(items.join("\n\n"), {
          lang,
          x: 0.75,
          y: cover ? 4.45 : 2.55,
          w: 11.75,
          h: cover ? 1.8 : 3.9,
          fontSize: Math.max(bodyPt, cover ? 22 : slideFont?.size || 23),
          color: cover ? "FFFFFF" : "243450",
          valign: "top",
          fontFace: slideFont?.face || "Aptos",
          margin: 0,
          fit: "shrink",
        });
      if (!keepAll && !(cover && coverWithoutNumber))
        slide.addText(String(sequence), {
          lang,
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
