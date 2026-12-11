import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
export const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  A = "http://schemas.openxmlformats.org/drawingml/2006/main",
  P = "http://schemas.openxmlformats.org/presentationml/2006/main",
  R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
export const esc = (s) =>
  String(s ?? "")
    .replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&apos;",
        })[c],
    )
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
export const tags = (node, ns, key) =>
  Array.from(node.getElementsByTagNameNS(ns, key));
export const attr = (node, ns, key) => node?.getAttributeNS(ns, key) || "";
export const xml = (s) => new DOMParser().parseFromString(s, "application/xml");
export const serialize = (doc) => new XMLSerializer().serializeToString(doc);
export const part = (files, path) => {
  if (!files[path]) throw Error("Le fichier Office est incomplet.");
  return xml(strFromU8(files[path]));
};
export const setPart = (files, path, doc) => {
  files[path] = strToU8(serialize(doc));
};
function sourceLayout(files) {
  const path = "customXml/itemBeSmartPdf.xml";
  if (!files[path]) return null;
  try {
    const root = part(files, path).documentElement;
    if (root.namespaceURI !== "urn:be-smart:source-layout:1") return null;
    const data = JSON.parse(root.textContent);
    if (
      data.version !== 1 ||
      !Array.isArray(data.pageSizes) ||
      !data.pageSizes.length ||
      data.pageSizes.length > 300 ||
      !Array.isArray(data.records)
    )
      return null;
    const validSizes = data.pageSizes.every(
      (v) =>
        Array.isArray(v) &&
        v.length === 2 &&
        v.every((n) => Number.isFinite(n) && n > 0),
    );
    if (!validSizes) return null;
    const records = data.records.map((record) => {
      if (
        !record ||
        !Number.isInteger(record.page) ||
        record.page < 1 ||
        record.page > data.pageSizes.length ||
        !Array.isArray(record.bbox) ||
        record.bbox.length !== 4 ||
        !record.bbox.every((n) => Number.isFinite(n) && n >= 0 && n <= 1)
      )
        return null;
      const source = {
        page: record.page,
        bbox: record.bbox,
        role: String(record.role || "body"),
        level: Number.isInteger(record.level) ? record.level : null,
      };
      const style = record.originalStyle;
      if (style && typeof style === "object")
        source.originalStyle = {
          align: ["center", "left", "right", "justify", "both"].includes(
            style.align,
          )
            ? style.align
            : null,
          font:
            typeof style.font === "string" ? style.font.slice(0, 160) : null,
          size:
            Number.isFinite(style.size) && style.size > 0 ? style.size : null,
          bold: typeof style.bold === "boolean" ? style.bold : null,
          italic: typeof style.italic === "boolean" ? style.italic : null,
        };
      return source;
    });
    return {
      pageSizes: data.pageSizes,
      records,
      ...(["none", "possible", "identified", "unknown"].includes(
        data.coverArtwork,
      )
        ? { coverArtwork: data.coverArtwork }
        : {}),
    };
  } catch {
    return null;
  }
}

export function openOffice(bytes, kind) {
  let size = 0,
    count = 0;
  const files = unzipSync(bytes, {
    filter(entry) {
      size += entry.originalSize;
      count++;
      if (size > 48 * 1024 * 1024 || count > 5000)
        throw Error("Le contenu décompressé dépasse la limite de lecture.");
      return true;
    },
  });
  if (kind === "report") {
    const path = "word/document.xml",
      doc = part(files, path),
      ps = tags(doc, W, "p");
    return {
      files,
      doc,
      path,
      ps,
      pdfSource: sourceLayout(files),
      blocks: ps.map((p, i) => ({
        loc: "Paragraphe " + (i + 1),
        text: tags(p, W, "t")
          .map((t) => t.textContent)
          .join("")
          .trim(),
        i,
      })),
      sections: tags(doc, W, "sectPr"),
    };
  }
  const pres = part(files, "ppt/presentation.xml"),
    rels = part(files, "ppt/_rels/presentation.xml.rels");
  const targets = Object.fromEntries(
    Array.from(rels.documentElement.childNodes)
      .filter((x) => x.nodeType === 1)
      .map((x) => [x.getAttribute("Id"), x.getAttribute("Target")]),
  );
  const paths = tags(pres, P, "sldId").map((el) => {
    const target = targets[attr(el, R, "id")];
    return new URL(
      target,
      "https://office.local/ppt/presentation.xml",
    ).pathname.slice(1);
  });
  if (!paths.length || paths.length > 300)
    throw Error("Le diaporama doit contenir entre 1 et 300 diapositives.");
  const slides = paths.map((path) => part(files, path));
  const blocks = slides.map((d, i) => {
    const paragraphs = tags(d, A, "p")
      .map((p) =>
        tags(p, A, "t")
          .map((x) => x.textContent)
          .join(""),
      )
      .filter(Boolean);
    return { loc: "Diapositive " + (i + 1), i, text: paragraphs.join("\n") };
  });
  return { files, slides, paths, blocks };
}
export function writeOffice(o) {
  if (o.doc) setPart(o.files, o.path, o.doc);
  if (o.slides) o.slides.forEach((s, i) => setPart(o.files, o.paths[i], s));
  return zipSync(o.files, { level: 2 });
}
export function wordP(text, style = "", startPage = false) {
  const rtl = /^[\s\d\p{P}]*[\u0600-\u06ff]/u.test(text);
  const pPr =
    (style ? '<w:pStyle w:val="' + style + '"/>' : "") +
    (startPage ? "<w:pageBreakBefore/>" : "") +
    (rtl ? "<w:bidi/>" : "");
  return (
    "<w:p>" +
    (pPr ? "<w:pPr>" + pPr + "</w:pPr>" : "") +
    "<w:r>" +
    (rtl ? "<w:rPr><w:rtl/></w:rPr>" : "") +
    '<w:t xml:space="preserve">' +
    esc(text) +
    "</w:t></w:r></w:p>"
  );
}
export const wField = (code, label) =>
  '<w:p><w:fldSimple w:instr="' +
  esc(code) +
  '"><w:r><w:t>' +
  esc(label) +
  "</w:t></w:r></w:fldSimple></w:p>";
export function wordNodes(doc, fragment) {
  const temp = xml('<root xmlns:w="' + W + '">' + fragment + "</root>");
  return Array.from(temp.documentElement.childNodes).map((n) =>
    doc.importNode(n, true),
  );
}
export const twips = (cm) => Math.round((cm * 1440) / 2.54);
export function fieldFor(title) {
  if (/^(table des matières|sommaire)$/i.test(title))
    return 'TOC \\o "1-3" \\h \\z \\u';
  if (title === "Liste des figures") return 'TOC \\c "Figure"';
  if (title === "Liste des tableaux") return 'TOC \\c "Tableau"';
  return null;
}
