import { isInstitutionLogoLabel } from "./cover-logo.js";
import { pdfCoverArtwork } from "./pdf-pictures.js";
// PDF drawing coordinates are in points, measured here from the displayed
// page's upper-left corner. Word consumes an editable reading-order view of
// those marks; the PDF renderer remains the authoritative page view.
const rounded = (value) => Math.round(value * 100) / 100;
const normalized = (text) =>
  text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const compact = (text) => text.normalize("NFKC").replace(/[\s\p{Cf}]/gu, "");
const genericFonts = new Set([
  "serif",
  "sans-serif",
  "monospace",
  "cursive",
  "fantasy",
]);
const standardHeadings =
  /^(?:general introduction|introduction generale|introduction|conclusion generale|general conclusion|conclusion|abstract|resume|remerciements|acknowledg[e]?ments|references(?: bibliographiques)?|bibliographie|bibliography|annexes?|appendix|appendices|dedicaces?|dedication|liste des (?:abreviations|acronymes|symboles)|list of (?:abbreviations|acronyms|symbols)|glossary|glossaire)$/;
const indexTitle =
  /^(?:contents|table of contents|list of (?:figures|tables)|sommaire|table des (?:matieres|figures)|liste des (?:figures|tableaux))$/;
const caption =
  /^(?:fig(?:ure)?\.?|tableau|table)\s+(?:[IVXL]+|\d+)(?:\s|[.:–-])/iu;
const leaders = /(?:\.\s*){3,}|…+/u;
const chapter = /^(?:chapitre|chapter)\s+(?:[IVXLCDM]+|\d+)\b/iu;
const numbered = /^((?:\d{1,2}|[IVXLCDM]+)(?:\.\d{1,2}){0,5})[.)]?\s+\p{L}/u;

function fontStyle(page, id, style) {
  const data = page.commonObjs.has(id) ? page.commonObjs.get(id) : null;
  const fontName = data?.name?.replace(/^[A-Z]{6}\+/, "");
  let font = data?.cssFontInfo?.fontFamily || fontName;
  if (!font && style?.fontFamily && !genericFonts.has(style.fontFamily))
    font = style.fontFamily;
  if (font) {
    const known = [
      [/^LMRoman(?:\d+)?-/i, "Latin Modern Roman"],
      [/^LMSans(?:\d+)?-/i, "Latin Modern Sans"],
      [/^LMMono(?:\d+)?-/i, "Latin Modern Mono"],
      [/^NimbusRom(?:an)?No9L/i, "Nimbus Roman No9 L"],
      [/^TimesNewRoman/i, "Times New Roman"],
      [/^Times-(?:Roman|Bold|Italic)/i, "Times"],
      [/^Arial(?:MT|[-,])/i, "Arial"],
      [/^Calibri(?:[-,]|$)/i, "Calibri"],
      [/^DejaVuSansMono/i, "DejaVu Sans Mono"],
      [/^DejaVuSans/i, "DejaVu Sans"],
      [/^DejaVuSerif/i, "DejaVu Serif"],
    ].find(([pattern]) => pattern.test(font));
    font =
      known?.[1] ||
      font.replace(
        /[-,](?:Regular|Roman|Bold(?:Italic|Oblique)?|SemiBold|Italic|Oblique|Medium|Book)(?:MT|PS)?$/i,
        "",
      );
  }
  const weight = data?.cssFontInfo?.fontWeight;
  const bold = !!(
    data?.bold ||
    data?.black ||
    Number(weight) >= 600 ||
    /bold|demi|black|NimbusRomNo9L-Medi/i.test(fontName || "")
  );
  const italic = !!(
    data?.italic ||
    Number(data?.cssFontInfo?.italicAngle) ||
    /italic|oblique|(?:Medi|Regu)Ital/i.test(fontName || "")
  );
  return {
    font: font || null,
    fontName: fontName || null,
    bold: fontName || data ? bold : null,
    italic: fontName || data ? italic : null,
  };
}

// TextContent exposes text and positions but no fill colours. Match it to the
// operator stream and use a colour only when every glyph in the item agrees.
function colourReader(list, ops) {
  const parts = [],
    stack = [];
  let colour = "#000000",
    length = 0,
    cursor = 0,
    at = 0;
  for (let i = 0; i < list.fnArray.length; i++) {
    const id = list.fnArray[i],
      arg = list.argsArray[i];
    if (id === ops.save || id === ops.paintFormXObjectBegin) stack.push(colour);
    else if (id === ops.restore || id === ops.paintFormXObjectEnd)
      colour = stack.length ? stack.pop() : null;
    else if (id === ops.setFillRGBColor)
      colour = /^#[a-f\d]{6}$/i.test(arg?.[0]) ? arg[0] : null;
    else if (id === ops.setFillColorN) colour = null;
    else if (id === ops.showText && Array.isArray(arg?.[0])) {
      const text = compact(arg[0].map((g) => g?.unicode || "").join(""));
      if (text) {
        length += text.length;
        parts.push({ text, end: length, colour });
      }
    }
  }
  const text = parts.map((p) => p.text).join("");
  return (value) => {
    const match = compact(value);
    if (!match) return null;
    const skip = text.slice(cursor, cursor + match.length + 64).indexOf(match);
    if (skip < 0) return null;
    cursor += skip;
    while (at < parts.length && parts[at].end <= cursor) at++;
    const first = at;
    cursor += match.length;
    while (at < parts.length && parts[at].end < cursor) at++;
    if (!parts[first] || !parts[at]) return null;
    const same = parts
      .slice(first, at + 1)
      .every((p) => p.colour === parts[first].colour);
    return same ? parts[first].colour?.slice(1)?.toUpperCase() : null;
  };
}

function appendRun(runs, run) {
  const last = runs.at(-1);
  if (
    last &&
    last.fontName === run.fontName &&
    last.font === run.font &&
    last.size === run.size &&
    last.bold === run.bold &&
    last.italic === run.italic &&
    last.color === run.color
  ) {
    last.text += run.text;
  } else runs.push({ ...run });
}
function bounds(target, source) {
  const right = Math.max(target.x + target.width, source.x + source.width);
  const bottom = Math.max(target.y + target.height, source.y + source.height);
  target.x = Math.min(target.x, source.x);
  target.y = Math.min(target.y, source.y);
  target.width = right - target.x;
  target.height = bottom - target.y;
}
function linesOf(page, content, list, pdf) {
  const viewport = page.getViewport({ scale: 1 }),
    scale = Math.hypot(...viewport.transform.slice(0, 2));
  const colours = colourReader(list, pdf.OPS),
    fonts = new Map(),
    lines = [];
  let pendingSpace = false;
  for (const item of content.items) {
    if (typeof item.str !== "string") continue;
    if (!item.str.trim()) {
      pendingSpace ||= !!item.str;
      continue;
    }
    const matrix = pdf.Util.transform(viewport.transform, item.transform);
    const [a, b, c, d, baseX, baseY] = matrix,
      length = Math.hypot(a, b);
    const size = Math.hypot(c, d);
    if (!size || !length || !Number.isFinite(size)) continue;
    const width = Math.abs(item.width * scale);
    const ux = a / length,
      uy = b / length;
    const style = content.styles[item.fontName];
    const asc = size * (style?.ascent ?? 0.8),
      desc = size * Math.abs(style?.descent ?? 0.2);
    const xs = [
      baseX + uy * asc,
      baseX - uy * desc,
      baseX + width * ux + uy * asc,
      baseX + width * ux - uy * desc,
    ];
    const ys = [
      baseY - ux * asc,
      baseY + ux * desc,
      baseY + width * uy - ux * asc,
      baseY + width * uy + ux * desc,
    ];
    const x = Math.min(...xs),
      y = Math.min(...ys);
    const box = {
      x,
      y,
      width: Math.max(...xs) - x,
      height: Math.max(...ys) - y,
    };
    if (!fonts.has(item.fontName))
      fonts.set(item.fontName, fontStyle(page, item.fontName, style));
    const text = item.str.normalize("NFC").trim();
    const run = { text, size: rounded(size), ...fonts.get(item.fontName) };
    const color = colours(text);
    if (color) run.color = color;
    const prior = lines.at(-1);
    const horizontal = Math.abs(uy) < 0.08 && ux > 0;
    const gap = prior ? x - prior.lastRight : 0;
    const sameLine =
      prior &&
      horizontal &&
      prior.horizontal &&
      Math.abs(baseY - prior.baseline) <=
        Math.max(1.6, Math.min(size, prior.size) * 0.35) &&
      (gap > -size * 0.8 || item.dir === "rtl");
    if (sameLine) {
      const bigGap = gap > Math.max(40, size * 3);
      const space = bigGap
        ? "\t"
        : pendingSpace ||
            /^\s/u.test(item.str) ||
            (gap > size * 0.16 && !/^[,.;:!?)}\]]/u.test(text))
          ? " "
          : "";
      appendRun(prior.runs, { ...run, text: space + text });
      prior.text += space + text;
      bounds(prior, box);
      prior.lastRight = x + box.width;
      prior.size = Math.max(prior.size, size);
      if (bigGap) prior.tabStops.push(rounded(x - prior.x));
    } else
      lines.push({
        ...box,
        text,
        runs: [run],
        baseline: baseY,
        lastRight: x + box.width,
        size,
        horizontal,
        dir: item.dir,
        tabStops: [],
      });
    pendingSpace = /\s$/u.test(item.str);
  }
  return { width: viewport.width, height: viewport.height, lines };
}
function mode(samples, fallback) {
  const votes = new Map();
  for (const [n, weight] of samples) votes.set(n, (votes.get(n) || 0) + weight);
  return [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] || fallback;
}
const contentSize = (lines) =>
  mode(
    lines.flatMap((l) =>
      l.runs.map((r) => [Math.round(r.size * 2) / 2, r.text.trim().length]),
    ),
    12,
  );
function pageLines(page, bodySize, index) {
  const lines = page.lines;
  const defaultStep = mode(
    lines.slice(1).flatMap((l, i) => {
      const prev = lines[i],
        step = l.baseline - prev.baseline;
      return Math.abs(l.size - bodySize) < 1 &&
        Math.abs(prev.size - bodySize) < 1 &&
        step > bodySize &&
        step < bodySize * 2.5
        ? [[Math.round(step), 1]]
        : [];
    }),
    bodySize * 1.55,
  );
  const left = mode(
    lines
      .filter((l) => l.text.length > 30 && Math.abs(l.size - bodySize) < 1.5)
      .map((l) => [Math.round(l.x / 3) * 3, Math.min(100, l.text.length)]),
    page.width * 0.12,
  );
  const mainWidth = mode(
    lines
      .filter((l) => l.text.length > 40 && Math.abs(l.x - left) < 14)
      .map((l) => [Math.round(l.width / 12) * 12, l.text.length]),
    page.width - left * 2,
  );
  const topLabels = lines.slice(0, 5).map((l) => normalized(l.text));
  const listPage =
    topLabels.some((label) =>
      /(?:\bcontents\b|table of contents|list of (?:figures|tables)|table des (?:figures|matieres)|sommaire|liste des (?:figures|tableaux))/.test(
        label,
      ),
    ) &&
    lines.filter(
      (l) => leaders.test(l.text) || /\s(\d+|[ivxl]+)$/i.test(l.text),
    ).length >= 2;
  for (const [i, l] of lines.entries()) {
    const label = normalized(l.text),
      isNumbered = l.text.match(numbered);
    const boldLength = l.runs.reduce(
      (n, r) => n + (r.bold ? r.text.length : 0),
      0,
    );
    const bold = boldLength >= l.text.length * 0.62;
    l.align =
      l.dir === "rtl"
        ? "right"
        : Math.abs(l.x + l.width / 2 - page.width / 2) <
              Math.max(5, page.width * 0.018) && l.width < page.width * 0.84
          ? "center"
          : "left";
    if (
      Math.abs(l.x - left) < 9 &&
      l.text.length > 65 &&
      l.width > mainWidth * 0.94 &&
      !bold
    )
      l.align = "justify";
    l.role = "body";
    delete l.level;
    if (
      l.edgeRunning ||
      (/^(?:page )?(?:\d+|[ivxl]+)$/i.test(label) && l.y > page.height * 0.87)
    )
      l.role = "running";
    else if (index === 0 && page.cover) continue;
    else if (indexTitle.test(label)) {
      l.role = "heading";
      l.level = 1;
    } else if (listPage || leaders.test(l.text)) l.role = "contents";
    else if (caption.test(l.text)) l.role = "caption";
    else if (
      chapter.test(l.text) &&
      l.text.length <= 150 &&
      !/[?!]\s*$/.test(l.text)
    ) {
      l.role = "heading";
      l.level = 1;
    } else if (standardHeadings.test(label)) {
      l.role = "heading";
      l.level = 1;
    } else if (isNumbered && l.text.length <= 155) {
      const token = isNumbered[1],
        depth = token.split(".").length;
      const next = lines[i + 1]?.text || "";
      if (
        depth > 1 ||
        (/^[IVXLCDM]+$/.test(token) && /^[IVXLCDM]+[.)]\s/.test(l.text)) ||
        (l.size > bodySize * 1.28 &&
          l.text.length < 96 &&
          !/[:;]$/.test(l.text)) ||
        next.startsWith(token + ".1 ") ||
        next.startsWith(token + ".1. ")
      ) {
        l.role = "heading";
        l.level = Math.min(9, depth);
      }
    } else if (
      l.horizontal &&
      l.size > bodySize * 1.15 &&
      bold &&
      l.text.length < 135 &&
      !l.tabStops.length &&
      !/[.!?;:]$/u.test(l.text)
    ) {
      l.role = "heading";
      l.level = 2;
    }
  }
  return { left, mainWidth, defaultStep };
}
function mergeLines(block, l, separator) {
  if (separator)
    appendRun(block.runs, { ...block.runs.at(-1), text: separator });
  for (const run of l.runs) appendRun(block.runs, run);
  block.text += separator + l.text;
  bounds(block, l);
}
function blocksOf(page, bodySize, index) {
  const { left, mainWidth, defaultStep } = pageLines(page, bodySize, index);
  const out = [];
  for (const [i, l] of page.lines.entries()) {
    const prev = page.lines[i - 1],
      last = out.at(-1);
    const step = prev ? l.baseline - prev.baseline : 0;
    const aligned =
      prev && Math.abs(l.x - prev.x) < Math.max(4, bodySize * 0.42);
    const continuation =
      prev &&
      (aligned ||
        (Math.abs(l.x - left) < 8 &&
          prev.x >= left - 8 &&
          prev.x < left + bodySize * 2.4) ||
        (l.align === "center" && prev.align === "center"));
    const similar =
      prev && Math.abs(l.size - prev.size) < Math.max(1.1, l.size * 0.08);
    const close =
      step > l.size * 0.65 &&
      step <= Math.max(defaultStep * 1.3, l.size * 1.63);
    const bodyWrap =
      l.role === "body" &&
      prev?.role === "body" &&
      !/^(?:[•▪◦]|[-–]\s|\d+[.)]\s|\[\d+\]\s)/u.test(l.text) &&
      !(prev.width < mainWidth * 0.84 && /[.?!:;]$/u.test(prev.text)) &&
      ((l.align === "center" && prev.align === "center") ||
        !(l.x > left + bodySize * 0.8 && prev.x < l.x - bodySize * 0.6)) &&
      (!page.cover ||
        (l.align === "center" &&
          prev.align === "center" &&
          prev.width > page.width * 0.4));
    const titleWrap =
      l.role === "heading" &&
      prev?.role === "heading" &&
      !chapter.test(l.text) &&
      !numbered.test(l.text) &&
      !standardHeadings.test(normalized(l.text)) &&
      !indexTitle.test(normalized(l.text)) &&
      prev.width > mainWidth * 0.74;
    if (
      last &&
      similar &&
      close &&
      l.horizontal &&
      prev.horizontal &&
      !l.tabStops.length &&
      !prev.tabStops.length &&
      ((bodyWrap && continuation) || titleWrap)
    ) {
      // Keep lexical hyphens. A discretionary PDF soft hyphen alone can go.
      if (last.text.endsWith("\u00ad")) {
        last.text = last.text.slice(0, -1);
        last.runs.at(-1).text = last.runs.at(-1).text.slice(0, -1);
      }
      const sep =
        /[-\u2010]$/u.test(prev.text) || prev.text.endsWith("\u00ad")
          ? ""
          : " ";
      last.leading = last.leading ? (last.leading + step) / 2 : step;
      mergeLines(last, l, sep);
    } else
      out.push({
        text: l.text,
        runs: l.runs.map((r) => ({ ...r })),
        x: l.x,
        y: l.y,
        width: l.width,
        height: l.height,
        role: l.role,
        align: l.align,
        dir: l.dir,
        ...(l.level ? { level: l.level } : {}),
        ...(l.tabStops.length ? { tabStops: l.tabStops } : {}),
      });
  }
  // Some typeset reports put “Chapitre”, its number and the section name on
  // separate baselines. Retain each measured run in one navigable heading.
  for (let i = 0; i < out.length - 2; i++) {
    const [prefix, num, name] = out.slice(i, i + 3);
    if (
      !/^(chapitre|chapter)$/i.test(prefix.text) ||
      !/^(?:\d+|[IVXL]+)$/i.test(num.text) ||
      name.role !== "heading" ||
      name.text.length > 200
    )
      continue;
    prefix.role = "heading";
    prefix.level = 1;
    mergeLines(prefix, num, " ");
    mergeLines(prefix, name, " · ");
    out.splice(i + 1, 2);
  }
  if (index === 0 && page.cover) {
    const auxiliary =
      /^(?:republique|ministere|ecole |universit|institut |faculte |en vue|du diplome|diplome|academic year|field |student|present[eé] par|supervisor|soutenu|annee |par$)/;
    const type =
      /^(?:(?:final year|end of studies|graduation) project report|(?:rapport|projet|memoire)(?: de)? fin d etudes?)/;
    const labelAt = out.findIndex((b) => type.test(normalized(b.text)));
    const candidates = out.filter(
      (b, i) =>
        i > labelAt &&
        b.role === "body" &&
        b.text.length >= 4 &&
        !b.tabStops?.length &&
        b.y < page.height * 0.83 &&
        !auxiliary.test(normalized(b.text)) &&
        !type.test(normalized(b.text)),
    );
    const weight = (b) =>
      mode(
        b.runs.map((r) => [r.size, r.text.length]),
        0,
      );
    const prominent = candidates
      .filter((b) => weight(b) >= bodySize * 1.15)
      .sort((a, b) => weight(b) - weight(a))[0];
    // A project name directly below the report label remains a title even
    // when the author accidentally typed it at ordinary body size.
    const next = out[labelAt + 1];
    const main =
      prominent ||
      (labelAt >= 0 &&
      candidates.includes(next) &&
      next.text.length >= 6 &&
      next.align === "center" &&
      !/[:;]$/.test(next.text)
        ? next
        : null);
    if (main) main.role = "title";
  }
  for (const b of out)
    for (const key of ["x", "y", "width", "height"]) b[key] = rounded(b[key]);
  return out;
}

export async function readPdfLayout(
  file,
  { onPage, onProgress, signal, pdfjs } = {},
) {
  const pdf = pdfjs || (await import("pdfjs-dist/build/pdf.mjs"));
  if (!pdfjs) pdf.GlobalWorkerOptions.workerSrc = "/engines/pdf.worker.min.mjs";
  signal?.throwIfAborted();
  const task = pdf.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    cMapUrl: "/edition/pdf/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/edition/pdf/standard_fonts/",
    wasmUrl: "/edition/pdf/wasm/",
    iccUrl: "/edition/pdf/iccs/",
    fontExtraProperties: true,
    isEvalSupported: false,
    useSystemFonts: true,
  });
  const abort = () => task.destroy();
  signal?.addEventListener("abort", abort, { once: true });
  try {
    const doc = await task.promise;
    if (doc.numPages > 300)
      throw Error("Le PDF dépasse la limite de 300 pages.");
    const pages = [],
      edgeCounts = new Map();
    let chars = 0;
    for (let i = 0; i < doc.numPages; i++) {
      signal?.throwIfAborted();
      const page = await doc.getPage(i + 1);
      try {
        const content = await page.getTextContent();
        chars += content.items.reduce(
          (n, item) => n + (item.str?.length || 0),
          0,
        );
        if (chars > 2400000)
          throw Error("Le texte du PDF dépasse la capacité de la copie Word.");
        const op = content.items.some((item) => item.str?.trim())
          ? await page.getOperatorList()
          : { fnArray: [], argsArray: [] };
        const result = linesOf(page, content, op, pdf);
        if (i === 0) {
          result.coverArtwork = content.items.some((item) => item.str?.trim())
            ? pdfCoverArtwork(op, pdf, page.getViewport({ scale: 1 }))
            : "unknown";
          if (result.coverArtwork === "possible") {
            const tree = await page.getStructTree().catch(() => null);
            const hasLogo = (node) =>
              (node?.role === "Figure" && isInstitutionLogoLabel(node.alt)) ||
              node?.children?.some(hasLogo);
            if (hasLogo(tree)) result.coverArtwork = "identified";
          }
        }
        result.cover =
          i === 0 &&
          result.lines.some((l) =>
            /final.year project report|projet de fin d[’' ]étude|rapport de (?:projet|stage|fin)|mémoire de fin/i.test(
              l.text,
            ),
          );
        result.blocks = blocksOf(result, contentSize(result.lines), i);
        pages.push(result);
        const encountered = new Set();
        for (const line of result.lines) {
          if (line.y > result.height * 0.12 && line.y < result.height * 0.88)
            continue;
          const sig =
            Math.round((line.y / result.height) * 100) +
            ":" +
            normalized(line.text);
          if (!sig.endsWith(":") && !encountered.has(sig)) {
            edgeCounts.set(sig, (edgeCounts.get(sig) || 0) + 1);
            encountered.add(sig);
          }
        }
        await onPage?.(page, result, pdf);
        onProgress?.(i + 1, doc.numPages);
      } finally {
        page.cleanup();
      }
    }
    const bodySize = contentSize(
      pages.slice(pages.length > 1 ? 1 : 0).flatMap((p) => p.lines),
    );
    for (const [i, page] of pages.entries()) {
      for (const l of page.lines) {
        if (l.y < page.height * 0.12 || l.y > page.height * 0.88) {
          const key =
            Math.round((l.y / page.height) * 100) + ":" + normalized(l.text);
          l.edgeRunning = edgeCounts.get(key) >= 2;
        }
      }
      page.blocks = blocksOf(page, bodySize, i);
      delete page.lines;
      delete page.cover;
    }
    return { pages };
  } finally {
    signal?.removeEventListener("abort", abort);
    await task.destroy();
  }
}
