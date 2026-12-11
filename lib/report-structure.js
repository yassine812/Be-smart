import { readCaptionLists, listKind, captionField } from "./caption-lists.js";
import { wordLabels } from "./word-numbering.js";
import { headingNumber, romanSectionLevel } from "./heading-number.js";
import { pdfReportHeadings } from "./pdf-report-headings.js";
import { normalize, titleText } from "./catalog.js";
import { includeEnglishHeadings } from "./document-language.js";
import { W, attr, tags, part } from "./office.js";

const bodyFlow = ["front", "body", "end"];
const explicitChapter =
  /^(?:chapitre|chapter)\s+(\d+|[ivxlcdm]+)(?=$|[\s.:·–—-])/i;
const contentTitle =
  /^(sommaire|table des mati[eè]res|table of contents|contents)$/i;
const backMatter =
  /^(?:bibliographie|references(?: bibliographiques)?|annexes?|appendices|abstract|resum[eé]|conclusion (?:g[eé]n[eé]rale|et perspectives))$/i;
const fieldType = (code) => /^\s*TOC\b/i.test(code) && !/\\[ca]\s/i.test(code);
const children = (node) =>
  Array.from(node?.childNodes || []).filter((n) => n.nodeType === 1);
const child = (node, key) =>
  children(node).find((n) => n.namespaceURI === W && n.localName === key);
const numberOf = (s) => {
  if (/^\d+$/.test(s)) return Number(s);
  if (
    !/^(?=[IVXLCDM]+$)M{0,3}(?:CM|CD|D?C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})$/i.test(
      s,
    )
  )
    return null;
  const roman = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  return [...s.toUpperCase()].reduce(
    (sum, c, i, chars) =>
      sum + (roman[c] < roman[chars[i + 1]] ? -roman[c] : roman[c]),
    0,
  );
};

function wordStyles(files) {
  const styles = files?.["word/styles.xml"]
    ? tags(part(files, "word/styles.xml"), W, "style")
    : [];
  const byId = new Map(
    styles.map((style) => [attr(style, W, "styleId"), style]),
  );
  const cache = new Map();
  return (id) => {
    if (cache.has(id)) return cache.get(id);
    const seen = new Set(),
      names = [id];
    let level = null,
      breakBefore = null;
    for (
      let s = byId.get(id);
      s && !seen.has(s);
      s = byId.get(attr(child(s, "basedOn"), W, "val"))
    ) {
      seen.add(s);
      names.push(attr(child(s, "name"), W, "val"));
      const props = child(s, "pPr"),
        outline = child(props, "outlineLvl"),
        br = child(props, "pageBreakBefore");
      if (level == null && outline) level = Number(attr(outline, W, "val")) + 1;
      if (breakBefore == null && br)
        breakBefore = !/^(0|false|off)$/.test(attr(br, W, "val"));
    }
    const joined = names.join(" ");
    if (level == null) {
      const m = joined.match(/(?:heading|titre)\s*([1-9])\b/i);
      if (m) level = Number(m[1]);
    }
    const result = {
      level,
      breakBefore,
      toc: /(?:^|\s)(?:toc|tdm|tm|table of contents)\s*[1-9]\b|table(?:of| of )(?:figures|illustrations)/i.test(
        joined,
      ),
      caption: /caption|l[eé]gende/i.test(joined),
    };
    cache.set(id, result);
    return result;
  };
}

// Track field boundaries across paragraphs. A contents entry is not a chapter.
function fieldInfo(p, stack) {
  const resultLink =
    p &&
    tags(p, W, "hyperlink")
      .map((n) => attr(n, W, "anchor"))
      .find((name) => /^Bs(?:Tab|Fig)_/.test(name));
  const captionKind = resultLink?.startsWith("BsTab_")
    ? "tables"
    : resultLink
      ? "figures"
      : null;
  const codes = [];
  let cached = stack.some((f) => f.toc),
    main = false;
  for (const n of Array.from(p?.getElementsByTagName("*") || [])) {
    if (n.namespaceURI !== W) continue;
    if (n.localName === "fldSimple") {
      const code = attr(n, W, "instr");
      if (/^\s*TOC\b/i.test(code)) {
        cached = true;
        codes.push(code);
        main ||= fieldType(code);
      }
    }
    if (n.localName === "instrText" && stack.length)
      stack.at(-1).code += n.textContent;
    if (n.localName !== "fldChar") continue;
    const op = attr(n, W, "fldCharType");
    if (op === "begin") stack.push({ code: "", toc: false });
    else if (op === "separate" && stack.length) {
      const f = stack.at(-1);
      f.toc = /^\s*TOC\b/i.test(f.code);
      cached ||= f.toc;
      if (f.toc) codes.push(f.code);
      main ||= fieldType(f.code) && !captionKind;
    } else if (op === "end") stack.pop();
  }
  return { cached, main, codes, captionKind };
}

export function mapReport(o, g, converted = false) {
  const styles = wordStyles(o.files),
    occurrences = new Map(),
    fields = [],
    wordFields = [];
  const labels = g.sections.map(
    (rule) => new Set(includeEnglishHeadings(rule.aliases).map(normalize)),
  );
  const ordered = g.sections
    .map((rule, index) => ({ rule, index }))
    .sort(
      (a, b) =>
        bodyFlow.indexOf(a.rule.position) - bodyFlow.indexOf(b.rule.position),
    );
  const found = new Map(),
    outline = [],
    rows = [];

  let inChapterPreview = false;
  let previousBreak = false,
    activeChapter = null,
    mainField = false;
  const paragraphs = o.ps || o.blocks.map(() => null);
  const texts = paragraphs.map((p, i) =>
    o.pdfPages && p
      ? tags(p, W, "t")
          .map((t) => t.textContent)
          .join("")
          .trim()
      : (o.blocks[i]?.text || "").trim(),
  );
  const labelsInWord = wordLabels(o);
  const romanSections =
    g.chapterRules?.headingNumberScheme?.value === "romanSections";
  const hasChild = new Set();
  let nextNumber = null;
  for (let i = texts.length - 1; i >= 0; --i) {
    const num = headingNumber(texts[i]);
    if (!num) continue;
    if (
      nextNumber?.parts.length === 2 &&
      nextNumber.parts[1].n === 1 &&
      nextNumber.parts[0].n === num.parts[0].n &&
      num.parts.length === 1
    )
      hasChild.add(i);
    nextNumber = num;
  }
  const pdf =
    !o.pdfSource && (converted || o.pdfPages)
      ? pdfReportHeadings(paragraphs, texts)
      : null;
  for (let i = 0; i < paragraphs.length; i++) {
    const p = paragraphs[i],
      text = texts[i],
      auto = labelsInWord.get(i),
      heading = auto?.label
        ? auto.label + " " + text
        : pdf?.titles.get(i) || text;
    const occurrence = occurrences.get(text) || 0;
    occurrences.set(text, occurrence + 1);
    const bookmark =
      o.pdfSource &&
      p &&
      tags(p, W, "bookmarkStart")
        .map((el) => attr(el, W, "name"))
        .find((name) => /^BeSmartPdf[1-9]\d*$/.test(name));
    const source = bookmark
      ? o.pdfSource.records[Number(bookmark.slice(10)) - 1]
      : null;
    const anchor = {
      paragraph: i,
      text,
      occurrence,
      ...(source ? { page: source.page, bbox: source.bbox } : {}),
    };
    const props = child(p, "pPr"),
      style = styles(attr(child(props, "pStyle"), W, "val"));
    const lv = child(props, "outlineLvl");
    let level = lv ? Number(attr(lv, W, "val")) + 1 : style.level;
    if (level > 9) level = null;
    const num = auto && !auto.label ? null : headingNumber(heading, !!level);
    const single = num?.parts.length === 1,
      romanHead = single && num.parts[0].fmt === "roman";
    // The GPR guide restarts Arabic divisions inside each Roman chapter.
    // PDF outline levels are inferred from the printed label, unlike Word styles.
    const bare = num && !num.chapter && !auto;
    const likelyDivision =
      bare &&
      !/[;:]$/.test(text) &&
      text.length < 155 &&
      (level ||
        romanHead ||
        num.parts.length > 1 ||
        ((!source || romanSections) && hasChild.has(i)));
    if (romanSections && likelyDivision && (!level || source)) {
      level = romanSectionLevel(num);
    } else if (!level && likelyDivision && !auto) {
      level = num.parts.length;
    }
    const fld = fieldInfo(p, fields);
    mainField ||= fld.main;
    for (const code of fld.codes)
      wordFields.push({ code, index: i, captionKind: fld.captionKind });
    const tab = p && tags(p, W, "tab").length > 0;
    const tocEntry =
      source?.role === "contents" ||
      pdf?.contents.has(i) ||
      fld.cached ||
      style.toc ||
      /(?:(?:\.\s*){2,}|…+|\t+)\s*(?:\d+|[ivxl]+)\s*$/i.test(text) ||
      (tab && /\d+\s*$/.test(text));
    const inBody =
      !p ||
      p.parentNode?.localName === "body" ||
      p.parentNode?.localName === "sdtContent";
    const normalized = normalize(heading);
    const plain =
        normalized === "introduction general"
          ? "introduction generale"
          : normalized,
      name = titleText(heading);
    const breakProp = child(props, "pageBreakBefore");
    const breakBefore =
      previousBreak ||
      (breakProp
        ? !/^(0|false|off)$/.test(attr(breakProp, W, "val"))
        : style.breakBefore);
    const sect = child(props, "sectPr");
    const breakAfter =
      !!(p && tags(p, W, "br").some((n) => attr(n, W, "type") === "page")) ||
      (!!sect && attr(child(sect, "type"), W, "val") !== "continuous");
    previousBreak = breakAfter || (!text && previousBreak);
    const row = {
      i,
      text,
      anchor,
      p,
      inBody,
      tocEntry,
      level,
      section: -1,
      pdf: source,
      numbering: num,
      autoNumber: !!auto,
      kind: source?.role === "running" || pdf?.skip.has(i) ? "running" : "text",
      title: heading,
      chapter: activeChapter,
      breakBefore,
      sectionBreakAfter: !!sect,
      hasField: fld.main,
    };
    // A chapter-by-chapter list in the introduction is prose, even when its
    // entries begin with exactly the same labels as the real chapter titles.
    if (text) {
      if (
        inChapterPreview &&
        explicitChapter.test(text) &&
        /[\p{L}\d]/u.test(text.replace(explicitChapter, "")) &&
        !breakBefore &&
        !style.level
      ) {
        row.kind = "roadmap";
      } else {
        inChapterPreview =
          /(?:réparti|divis[ée]|organis[ée]|compos[ée]|structur[ée]|comprend|comporte|divided|organised|organized|structured|consists).*\b(?:chapitres|chapters)\s*[:.]?$/i.test(
            text,
          );
      }
      if (
        style.caption ||
        /^(?:fig(?:ure)?\.?|tableau|table)\s+(?:\d+|[IVXLCDM]+)(?:[.–-]\d+)*\s*[:.–—-]\s*\S/i.test(
          text,
        )
      ) {
        row.kind = "caption";
      }
    }
    rows.push(row);
    if (
      !text ||
      row.kind !== "text" ||
      !inBody ||
      tocEntry ||
      style.caption ||
      text.length > 260
    )
      continue;
    // Only a standalone title (not a mention in prose) satisfies a section.
    const ruleIndex = labels.findIndex(
      (set) => set.has(plain) || set.has(name),
    );
    const numberOnly =
      pdf?.numbers.get(i) ||
      (level === 1 &&
        num?.parts.length === 1 &&
        num.parts[0].n != null &&
        num.token);
    const ch =
      heading.match(explicitChapter) ||
      (numberOnly ? [heading, String(numberOnly)] : null);
    const sub = !level && text.match(/^(\d+(?:\.\d+){1,5})[.)\s]+\S/);
    const simpleBoundary =
      contentTitle.test(text) ||
      backMatter.test(plain) ||
      /^(?:introduction|introduction g[eé]n[eé]rale|general introduction|conclusion|general conclusion)$/i.test(
        plain,
      );
    if (!ch && !level && !sub && ruleIndex < 0 && !simpleBoundary) continue;
    row.section = ruleIndex;
    const localIntro =
      activeChapter &&
      /^(introduction|conclusion)$/i.test(plain) &&
      (!level || level > 1);
    // A simple Conclusion is often the general conclusion; only a marked
    // subordinate heading is unambiguously local when the profile is generic.
    const localHeading =
      localIntro && (g.chapterRules?.chapterIntro || (level && level > 1));
    if (
      ruleIndex >= 0 &&
      !localHeading &&
      !(ch && g.sections[ruleIndex]?.key === "intro") &&
      !found.has(ruleIndex)
    )
      found.set(ruleIndex, row);
    const isFrontOrBack =
      ruleIndex >= 0 && g.sections[ruleIndex].position !== "body";
    const numbered = ch ? numberOf(ch[1]) : null;
    const chapter =
      !!ch ||
      (level === 1 &&
        !isFrontOrBack &&
        !simpleBoundary &&
        !localHeading &&
        !/^(?:partie|part)\b/i.test(plain));
    row.kind = chapter
      ? "chapter"
      : level > 1 || sub || localHeading
        ? "heading"
        : "section";
    if (chapter) {
      activeChapter = row;
      row.number = numbered;
    } else if (
      !localHeading &&
      (isFrontOrBack ||
        backMatter.test(plain) ||
        /^(introduction generale|general introduction|conclusion generale|general conclusion)$/.test(
          plain,
        ))
    )
      activeChapter = null;
    row.chapter = activeChapter;
    row.structuralLevel =
      level || (sub ? sub[1].split(".").length : chapter ? 1 : null);
    outline.push(row);
  }
  // A table generated by Word may have no visible heading. It still satisfies
  // the corresponding section rule and its field remains available for review.
  for (const [index, section] of g.sections.entries()) {
    if (found.has(index)) continue;
    const title = section.key || normalize(section.title);
    const match = wordFields.find(({ code, captionKind }) => {
      if (["toc", "sommaire", "table des matieres"].includes(title))
        return fieldType(code) && !captionKind;
      if (["figures", "liste des figures"].includes(title))
        return captionKind === "figures" || captionField(code, "figures");
      if (["tables", "liste des tableaux"].includes(title))
        return captionKind === "tables" || captionField(code, "tables");
      return false;
    });
    if (match) found.set(index, rows[match.index]);
  }
  const explicit = outline.filter(
    (r) => r.kind === "chapter" && r.number != null,
  );
  if (explicit.length) {
    let chapter = null;
    for (const row of rows) {
      if (row.kind === "chapter" && row.number == null) row.kind = "section";
      if (row.kind === "chapter") chapter = row;
      else if (row.chapter == null) chapter = null;
      row.chapter = chapter;
    }
  }
  // Back covers often put the abstracts inside a drawing (and duplicate it in
  // the VML fallback). A real heading in that story still satisfies the rubric.
  for (const i of g.sections.keys()) {
    if (
      found.has(i) ||
      ![...labels[i]].some((label) =>
        /^(?:resume|abstract|english abstract|ملخص)(?:$| )/.test(label),
      )
    )
      continue;
    const boxed = rows.find((row) => {
      if (
        row.inBody ||
        row.tocEntry ||
        !row.p ||
        (explicit.length && row.i <= explicit[0].i)
      )
        return false;
      const text = normalize(row.text.split(/[:：]/u)[0]);
      if (!labels[i].has(text)) return false;
      for (let el = row.p.parentNode; el; el = el.parentNode) {
        if (el.localName === "txbxContent" || el.localName === "tc")
          return true;
      }
      return false;
    });
    if (boxed) found.set(i, boxed);
  }
  const captionLists = readCaptionLists({ rows });
  for (const [index, rule] of g.sections.entries()) {
    const kind = listKind(rule.title);
    const original =
      kind &&
      captionLists[kind].headings.find(
        (h) => h.entries.length && !h.placeholder,
      );
    if (original) found.set(index, original.row);
  }
  return {
    rows,
    captionLists,
    outline,
    found,
    ordered,
    wordFields,
    mainField,
    chapters: outline.filter((r) => r.kind === "chapter"),
  };
}

export function placeSection(map, index) {
  const current = map.ordered.findIndex((r) => r.index === index);
  const rule = map.ordered[current].rule;
  let next = null;
  for (const entry of map.ordered.slice(current + 1)) {
    const row = map.found.get(entry.index);
    if (row && (!next || row.i < next.i)) next = row;
  }
  if (rule.position === "front" || /^Introduction/.test(rule.title)) {
    const first = map.chapters[0];
    if (first && (!next || first.i < next.i)) next = first;
  }
  if (next) return { row: next, before: true };
  const hasCover = map.outline.some(
    (r) => r.section >= 0 || r.kind === "chapter",
  );
  if (rule.position === "front" && !hasCover) {
    const afterCover = map.rows.find((r) => r.text && r.i > 0 && r.breakBefore);
    if (afterCover) return { row: afterCover, before: true };
  }
  return {
    row: map.rows.filter((r) => r.text && r.inBody).at(-1),
    before: false,
    uncertain:
      rule.position === "front" &&
      map.rows.filter((r) => r.text && r.inBody).length > 1,
  };
}
export function locationOf(row) {
  if (!row) return "Dans le rapport";
  const chapter =
    row.chapter && row.chapter !== row ? row.chapter.title + " · " : "";
  return (
    (row.pdf?.page ? "Page " + row.pdf.page + " · " : "") +
    chapter +
    "Paragraphe " +
    (row.i + 1)
  );
}
export function publicReview(map, g) {
  return {
    paragraphCount: map.rows.filter((r) => r.text).length,
    chapterCount: map.chapters.length,
    outline: map.outline.map((r) => ({
      title: r.title,
      kind: r.kind,
      paragraph: r.i,
      anchor: r.anchor,
      level: r.structuralLevel,
    })),
    scopeLabel: [
      ...new Set([
        ...g.guides.map((guide) => guide.title),
        ...(g.formatGuide ? [g.formatGuide.title] : []),
      ]),
    ].join(" · "),
    checkedSections: g.sections.map((s, i) => {
      const row = map.found.get(i);
      const list = map.captionLists[listKind(s.title)]?.headings.find(
        (h) => h.row === row,
      );
      return {
        title: s.title,
        found: !!row,
        anchor: row?.anchor,
        ...(list
          ? { documentTitle: row.text, entryCount: list.entries.length }
          : {}),
      };
    }),
  };
}
