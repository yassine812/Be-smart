import { normalize } from "./catalog.js";
import { W, attr, tags } from "./office.js";

// The text-only Word import inserts a hard break between original PDF pages.
// Repeated running heads and a chapter title split over several lines are
// layout artefacts of the PDF, not additional chapters.
export function pdfReportHeadings(paragraphs, texts) {
  const pages = [[]],
    skip = new Set(),
    titles = new Map(),
    numbers = new Map(),
    contents = new Set(),
    edges = new Map();
  for (let i = 0; i < paragraphs.length; i++) {
    if (
      paragraphs[i] &&
      tags(paragraphs[i], W, "br").some((br) => attr(br, W, "type") === "page")
    )
      pages.push([]);
    const text = texts[i].replace(/\s+/g, " ").trim();
    if (text) pages.at(-1).push({ text, i });
  }
  const splitNumbers = new Set();
  for (const [pageIndex, page] of pages.entries()) {
    // A chapter may begin with its number alone: “1 Project Overview”
    // followed on the same page by “1.1 Introduction”. A contents entry ends
    // in a page reference; it cannot establish a chapter here.
    const top = page[0],
      next = page[1];
    // Lists of figures and contents can span pages. Their running heads and
    // page references identify wrapped entries that have no dot leader.
    const listHeader =
      /(?:^| )(?:contents|table of contents|list of (?:figures|tables)|sommaire|table des matieres|liste des (?:figures|tableaux))$/;
    const beginsList = top && listHeader.test(normalize(top.text));
    if (
      beginsList &&
      page.slice(1).filter((row) => /\s(?:\d+|[ivxl]+)$/i.test(row.text))
        .length >= 2
    ) {
      for (const [n, row] of page.entries()) {
        if (!n) continue;
        const nextLine = page[n + 1]?.text;
        if (
          /^(?:general introduction|introduction g[eé]n[eé]rale|general conclusion|conclusion g[eé]n[eé]rale)$/i.test(
            row.text,
          ) &&
          nextLine?.length > 50 &&
          !/(?:\.\s*){2,}|\s(?:\d+|[ivxl]+)$/i.test(nextLine)
        )
          break;
        if (
          /^(?:chapitre|chapter)\s+(?:\d+|[ivxl]+)/i.test(row.text) &&
          !/\s\d+$/.test(row.text)
        )
          break;
        contents.add(row.i);
      }
    }
    const numbered = top?.text.match(/^(\d{1,2})[.)]?\s+([^.!?]{2,130})$/u);
    if (
      numbered &&
      next &&
      !/\s\d+$/.test(top.text) &&
      next.text.startsWith(numbered[1] + ".1 ") &&
      !/(?:\.\s*){2,}|\s\d+$/.test(next.text)
    ) {
      numbers.set(top.i, Number(numbered[1]));
      splitNumbers.add(numbered[1]);
    }
    for (let j = 0; j < page.length - 2; j++) {
      const label = page[j],
        num = page[j + 1],
        name = page[j + 2];
      if (
        !/^(?:chapitre|chapter)$/i.test(label.text) ||
        !/^(?:\d{1,3}|[IVXL]+)$/i.test(num.text) ||
        name.text.length > 160
      )
        continue;
      let title = name.text;
      const last = page[j + 3];
      if (
        last &&
        last.i === name.i + 1 &&
        /^\p{Ll}/u.test(last.text) &&
        last.text.length < 65 &&
        !/[.!?;:]$/.test(title)
      ) {
        title += " " + last.text;
        skip.add(last.i);
      }
      titles.set(name.i, label.text + " " + num.text + " · " + title);
      splitNumbers.add(normalize(num.text));
      skip.add(label.i);
      skip.add(num.i);
    }
    for (const row of new Set([...page.slice(0, 3), ...page.slice(-2)])) {
      const text = normalize(row.text);
      if (text.length < 4) continue;
      if (!edges.has(text)) edges.set(text, new Map());
      const perPage = edges.get(text);
      if (!perPage.has(pageIndex)) perPage.set(pageIndex, []);
      perPage.get(pageIndex).push(row.i);
    }
  }
  for (const [text, occurrences] of edges) {
    if (occurrences.size < 2) continue;
    const num = text.match(/\b(?:chapitre|chapter) (\d+|[ivxl]+)\b/)?.[1];
    // Short recurring labels such as “Introduction” can be genuine chapter
    // subsections. Remove only running heads with an explicit chapter number.
    if (!num) continue;
    // Where only the header names the chapter, retain its first occurrence.
    const repeats = [...occurrences.values()].flat();
    if (!splitNumbers.has(num)) repeats.shift();
    for (const i of repeats) if (!titles.has(i)) skip.add(i);
  }
  return { skip, titles, numbers, contents };
}
