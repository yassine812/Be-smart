import { strToU8 } from "fflate";
import { packWord } from "./export.js";
import { headingNumber, romanSectionLevel } from "./heading-number.js";
import { outputFormat, profileFor } from "./catalog.js";
import { A, W, R, esc } from "./office.js";

const drawing =
  "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing";
const picture = "http://schemas.openxmlformats.org/drawingml/2006/picture";
const ticks = (pt) => Math.round(pt * 20);
const half = (pt) => Math.max(2, Math.min(800, Math.round(pt * 2)));
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
const small = (v) => Math.round(v * 100) / 100;
const q = (s) => '"' + esc(s) + '"';
function runXML(run) {
  if (!run.text) return "";
  const font = run.font;
  const size =
    run.size > 0
      ? '<w:sz w:val="' +
        half(run.size) +
        '"/><w:szCs w:val="' +
        half(run.size) +
        '"/>'
      : "";
  const color = /^#?[0-9a-f]{6}$/i.test(run.color || "")
    ? '<w:color w:val="' + run.color.replace("#", "") + '"/>'
    : "";
  const faces = font
    ? "<w:rFonts w:ascii=" +
      q(font) +
      " w:hAnsi=" +
      q(font) +
      " w:cs=" +
      q(font) +
      " w:eastAsia=" +
      q(font) +
      "/>"
    : "";
  const weight =
    run.bold == null
      ? ""
      : '<w:b w:val="' +
        (run.bold ? 1 : 0) +
        '"/><w:bCs w:val="' +
        (run.bold ? 1 : 0) +
        '"/>';
  const italic =
    run.italic == null
      ? ""
      : '<w:i w:val="' +
        (run.italic ? 1 : 0) +
        '"/><w:iCs w:val="' +
        (run.italic ? 1 : 0) +
        '"/>';
  const rtl = /^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(run.text);
  return (
    "<w:r><w:rPr>" +
    faces +
    weight +
    italic +
    color +
    size +
    (rtl ? "<w:rtl/>" : "") +
    "</w:rPr>" +
    run.text
      .split(/(\t|\n)/u)
      .map((part) =>
        part === "\n"
          ? "<w:br/>"
          : part === "\t"
            ? "<w:tab/>"
            : '<w:t xml:space="preserve">' + esc(part) + "</w:t>",
      )
      .join("") +
    "</w:r>"
  );
}
function geometry(page) {
  const body = page.blocks.filter(
    (b) => b.role === "body" && b.width > page.width * 0.35,
  );
  const left = body.length
    ? Math.min(...body.map((b) => b.x))
    : page.width * 0.09;
  const right = body.length
    ? Math.min(...body.map((b) => page.width - b.x - b.width))
    : page.width * 0.09;
  return {
    left: clamp(left, 20, page.width * 0.15),
    right: clamp(right, 20, page.width * 0.15),
    top: Math.min(40, page.height * 0.06),
    bottom: Math.min(32, page.height * 0.06),
  };
}
function section(page, margin) {
  return (
    '<w:sectPr><w:type w:val="nextPage"/><w:pgSz w:w="' +
    ticks(page.width) +
    '" w:h="' +
    ticks(page.height) +
    '"/><w:pgMar ' +
    Object.entries(margin)
      .map(([k, v]) => "w:" + k + '="' + ticks(v) + '"')
      .join(" ") +
    ' w:header="0" w:footer="0"/></w:sectPr>'
  );
}
function headingStyle(level) {
  return (
    '<w:style w:type="paragraph" w:styleId="Heading' +
    level +
    '"><w:name w:val="heading ' +
    level +
    '"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:outlineLvl w:val="' +
    (level - 1) +
    '"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>'
  );
}
function imageRun(id, width, height) {
  const w = Math.round(width * 12700),
    h = Math.round(height * 12700);
  return (
    '<w:r><w:drawing><wp:inline xmlns:wp="' +
    drawing +
    '" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' +
    w +
    '" cy="' +
    h +
    '"/><wp:docPr id="' +
    id +
    '" name="Illustration ' +
    id +
    '"/><wp:cNvGraphicFramePr/><a:graphic xmlns:a="' +
    A +
    '"><a:graphicData uri="' +
    picture +
    '"><pic:pic xmlns:pic="' +
    picture +
    '"><pic:nvPicPr><pic:cNvPr id="0" name="PDF ' +
    id +
    '"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="PdfImage' +
    id +
    '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' +
    w +
    '" cy="' +
    h +
    '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>'
  );
}
function dominant(runs, property) {
  const counts = new Map();
  for (const r of runs) {
    const v = r[property];
    if (v != null) counts.set(v, (counts.get(v) || 0) + r.text.trim().length);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}
export function structuredPdfWord(layout, sectionId, track, language = "fr") {
  const mixed =
    profileFor(sectionId, track).chapterRules?.headingNumberScheme?.value ===
    "romanSections";
  const files = {},
    records = [],
    rels = [],
    body = [];
  const pageSizes = layout.pages.map((p) => [small(p.width), small(p.height)]);
  let serial = 0,
    images = 0;
  for (const [pageNo, page] of layout.pages.entries()) {
    const margin = geometry(page);
    let bottom = margin.top;
    const items = [...page.blocks];
    // Preserve the extractor’s reading order, including a multi-column page.
    for (const pic of page.pictures || []) {
      const n = items.findIndex((item) => item.y > pic.y + pic.height * 0.45);
      items.splice(n < 0 ? items.length : n, 0, { ...pic, role: "picture" });
    }
    if (!items.length)
      items.push({
        role: "empty",
        x: margin.left,
        y: margin.top,
        width: 1,
        height: 1,
      });
    const last = pageNo === layout.pages.length - 1;
    const pgSection = section(page, margin);
    const next = layout.pages[pageNo + 1];
    const varied =
      next &&
      (Math.abs(page.width - next.width) > 1 ||
        Math.abs(page.height - next.height) > 1);
    const prev = layout.pages[pageNo - 1];
    const needsBreak =
      !!prev &&
      Math.abs(page.width - prev.width) <= 1 &&
      Math.abs(page.height - prev.height) <= 1;
    for (const [idx, b] of items.entries()) {
      const role = b.role,
        level = clamp(
          Math.round(
            (mixed &&
              role === "heading" &&
              romanSectionLevel(headingNumber(b.text, true))) ||
              b.level ||
              1,
          ),
          1,
          9,
        );
      const style =
        role === "heading"
          ? "Heading" + level
          : role === "title"
            ? "Title"
            : role === "caption"
              ? "Caption"
              : role === "contents"
                ? "TOC1"
                : "Normal";
      const pageBreak = idx === 0 && needsBreak ? "<w:pageBreakBefore/>" : "";
      const gap = clamp(b.y - bottom, 0, pageNo === 0 ? page.height * 0.3 : 32);
      const align =
        b.align === "justify"
          ? "both"
          : ["both", "right", "center", "left"].includes(b.align)
            ? b.align
            : "left";
      const indentation =
        align === "left" && b.x > margin.left + 3
          ? '<w:ind w:left="' +
            ticks(clamp(b.x - margin.left, 0, page.width * 0.62)) +
            '"/>'
          : "";
      const tabs = b.tabStops?.length
        ? "<w:tabs>" +
          b.tabStops
            .map(
              (pt) =>
                '<w:tab w:val="left" w:pos="' +
                ticks(Math.max(0, b.x - margin.left + pt)) +
                '"/>',
            )
            .join("") +
          "</w:tabs>"
        : "";
      const direction = b.dir === "rtl" ? "<w:bidi/>" : "";
      const leading =
        b.leading ||
        (pageNo === 0 && b.runs?.length
          ? Math.max(...b.runs.map((r) => r.size || 0)) * 1.1
          : 0);
      const spacing =
        leading > 0
          ? 'w:line="' + ticks(leading) + '" w:lineRule="exact"'
          : 'w:line="240" w:lineRule="auto"';
      const props =
        '<w:pPr><w:pStyle w:val="' +
        style +
        '"/>' +
        pageBreak +
        tabs +
        direction +
        '<w:spacing w:before="' +
        ticks(gap) +
        '" w:after="0" ' +
        spacing +
        "/>" +
        indentation +
        '<w:jc w:val="' +
        align +
        '"/>' +
        (!last && varied && idx === items.length - 1 ? pgSection : "") +
        "</w:pPr>";
      if (role === "picture") {
        ++images;
        const path = "media/pdf-" + images + ".jpeg";
        files["word/" + path] = b.bytes;
        rels.push(
          '<Relationship Id="PdfImage' +
            images +
            '" Type="' +
            R +
            '/image" Target="' +
            path +
            '"/>',
        );
        const fit = Math.min(
          1,
          (page.width - margin.left - margin.right) / b.width,
          (page.height - margin.top - margin.bottom - 12) / b.height,
        );
        body.push(
          "<w:p>" +
            props +
            imageRun(images, b.width * fit, b.height * fit) +
            "</w:p>",
        );
      } else if (!b.text) {
        body.push("<w:p>" + props + "</w:p>");
      } else {
        const id = ++serial,
          name = "BeSmartPdf" + id;
        const runs = b.runs?.length ? b.runs : [{ text: b.text }];
        const source = {
          page: pageNo + 1,
          role,
          level: role === "heading" ? level : null,
          bbox: [
            b.x / page.width,
            b.y / page.height,
            b.width / page.width,
            b.height / page.height,
          ].map((v) => Math.round(clamp(v, 0, 1) * 100000) / 100000),
        };
        if (
          role === "heading" ||
          role === "title" ||
          (pageNo === 0 &&
            dominant(runs, "bold") &&
            dominant(runs, "size") >= 15)
        ) {
          if (role !== "heading" && role !== "title")
            source.role = "coverHeading";
          source.originalStyle = {
            align: b.align || null,
            size: small(dominant(runs, "size") || 0) || null,
            font: dominant(runs, "font") || null,
            bold: dominant(runs, "bold") ?? null,
            italic: dominant(runs, "italic") ?? null,
          };
        }
        records.push(source);
        body.push(
          "<w:p>" +
            props +
            '<w:bookmarkStart w:id="' +
            id +
            '" w:name="' +
            name +
            '"/>' +
            runs.map(runXML).join("") +
            '<w:bookmarkEnd w:id="' +
            id +
            '"/></w:p>',
        );
      }
      bottom = Math.max(margin.top, b.y + b.height);
    }
    if (last) body.push(pgSection);
  }
  // Store source positions, never the original PDF. Bookmark names survive
  // insertions and let a revised paragraph still point to its source page.
  const ns = "urn:be-smart:source-layout:1";
  files["customXml/itemBeSmartPdf.xml"] = strToU8(
    '<source xmlns="' +
      ns +
      '">' +
      esc(JSON.stringify({ version: 1, pageSizes, records })) +
      "</source>",
  );
  rels.push(
    '<Relationship Id="PdfSource" Type="' +
      R +
      '/customXml" Target="../customXml/itemBeSmartPdf.xml"/>',
  );
  const styles =
    Array.from({ length: 8 }, (_, i) => headingStyle(i + 2)).join("") +
    '<w:style w:type="paragraph" w:styleId="TOC1"><w:name w:val="toc 1"/><w:basedOn w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Caption"><w:name w:val="Caption"/><w:basedOn w:val="Normal"/></w:style>';
  return packWord(body.join(""), outputFormat(sectionId, track), language, {
    files,
    rels: rels.join(""),
    styles,
    types: images ? '<Default Extension="jpeg" ContentType="image/jpeg"/>' : "",
  });
}
