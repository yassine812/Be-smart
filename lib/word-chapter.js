import { figureMarker } from "./figure-placement.js";
import { esc, wordP } from "./office.js";
function tableRows(lines, start) {
  const rows = [];
  for (let i = start; i < lines.length && /^\|.*\|$/.test(lines[i]); i++)
    rows.push(
      lines[i]
        .slice(1, -1)
        .split("|")
        .map((x) => x.trim()),
    );
  if (
    rows.length < 2 ||
    rows[0].length < 2 ||
    rows[0].length > 6 ||
    !rows.every((r) => r.length === rows[0].length)
  )
    return null;
  const body = rows.filter(
    (r, i) => i !== 1 || !r.every((x) => /^:?-+:?$/.test(x)),
  );
  return body.length > 1 ? { body, consumed: rows.length } : null;
}
function renderTable(rows) {
  const n = rows[0].length;
  return (
    '<w:tbl><w:tblPr><w:tblW w:w="4900" w:type="pct"/><w:tblBorders><w:bottom w:val="single" w:sz="4" w:color="8894A4"/><w:insideH w:val="single" w:sz="3" w:color="DFE2E8"/></w:tblBorders></w:tblPr><w:tblGrid>' +
    Array(n)
      .fill('<w:gridCol w:w="' + Math.floor(8200 / n) + '"/>')
      .join("") +
    "</w:tblGrid>" +
    rows
      .map(
        (r, i) =>
          "<w:tr><w:trPr><w:cantSplit/>" +
          (i === 0 ? "<w:tblHeader/>" : "") +
          "</w:trPr>" +
          r
            .map(
              (c) =>
                '<w:tc><w:tcPr><w:tcW w:w="' +
                Math.floor(4900 / n) +
                '" w:type="pct"/>' +
                (i === 0 ? '<w:shd w:fill="E8EDF2"/>' : "") +
                '</w:tcPr><w:p><w:pPr><w:spacing w:before="50" w:after="50" w:line="260" w:lineRule="auto"/><w:jc w:val="left"/></w:pPr><w:r><w:rPr>' +
                (i === 0 ? "<w:b/>" : "") +
                '</w:rPr><w:t xml:space="preserve">' +
                esc(c) +
                "</w:t></w:r></w:p></w:tc>",
            )
            .join("") +
          "</w:tr>",
      )
      .join("") +
    "</w:tbl>"
  );
}
export function wordChapter(
  text,
  roman,
  english,
  sequence,
  inserts = "",
  figures = new Map(),
) {
  const lines = (text || "")
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  let out = "";
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
      .replace(/^#{1,5}\s+/, "")
      .replace(/^\*\*(.+)\*\*$/, "$1");
    const marker = figureMarker(line);
    if (marker) {
      out += figures.get(marker) || "";
      continue;
    }
    if (/^conclusion$/i.test(line)) {
      out += inserts;
      inserts = "";
    }
    if (/^(?:introduction|conclusion)$/i.test(line)) {
      out += wordP(line, "SubTitle");
      continue;
    }
    const caption = /^(?:tableau|table)\s*(?:\d+)?\s*[·.:–—-]\s*(.+)$/iu.exec(
      line,
    );
    const table = caption && tableRows(lines, i + 1);
    if (table) {
      const title = english ? "Table" : "Tableau";
      out +=
        '<w:p><w:pPr><w:keepNext/></w:pPr><w:r><w:t xml:space="preserve">' +
        title +
        ' </w:t></w:r><w:fldSimple w:instr="SEQ ' +
        title +
        ' \\* ARABIC"><w:r><w:t>' +
        ++sequence.tables +
        '</w:t></w:r></w:fldSimple><w:r><w:t xml:space="preserve"> – ' +
        esc(caption[1]) +
        "</w:t></w:r></w:p>" +
        renderTable(table.body);
      i += table.consumed;
      continue;
    }
    const sub = (
      roman
        ? /^(\d+(?:\.\d+){0,2})[.)]?\s+\p{L}/u
        : /^(\d+(?:\.\d+){1,2})\.?\s+\p{L}/u
    ).exec(line);
    if (sub && line.length <= 110 && !/[.!?]$/.test(line)) {
      const depth = sub[1].split(".").length;
      out += wordP(
        line,
        (roman ? depth === 1 : depth === 2) ? "Heading2" : "Heading3",
      );
    } else out += wordP(line);
  }
  return out + inserts;
}
