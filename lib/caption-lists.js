import { W, attr, tags, wordNodes, wordP, esc } from "./office.js";
import { renderIndexEntries } from "./report-indexes.js";
import { normalize } from "./catalog.js";

const captions = {
  tables:
    /^(?:tableau|table|tab\.?)\s+(?:\d+|[ivxlcdm]+)(?:[.\-–]\d+)*\s*[:.·–—-]\s*\S/iu,
  figures:
    /^(?:figure|fig\.?)\s+(?:\d+|[ivxlcdm]+)(?:[.\-–]\d+)*\s*[:.·–—-]\s*\S/iu,
};
export function listKind(title) {
  const t = normalize(title);
  if (
    /^(?:(?:liste|table|index) des (?:tables|tableaux)|list of tables)$/.test(t)
  )
    return "tables";
  if (/^(?:(?:liste|table|index) des figures|list of figures)$/.test(t))
    return "figures";
  return null;
}
const pieces = (el) =>
  Array.from(el?.childNodes || []).filter((n) => n.nodeType === 1);
const nextElement = (el) => {
  let next = el?.nextSibling;
  while (next && next.nodeType !== 1) next = next.nextSibling;
  return next;
};
function legacyField(heading, kind) {
  const p = nextElement(heading);
  if (p?.namespaceURI !== W || p.localName !== "p") return null;
  const kids = pieces(p);
  if (
    kids.length !== 1 ||
    kids[0].localName !== "fldSimple" ||
    kids[0].namespaceURI !== W
  )
    return null;
  const field = kids[0],
    label = tags(field, W, "t")
      .map((t) => t.textContent)
      .join("");
  if (
    !/^(?:Actualisez ce champ dans Word(?: pour afficher la liste)?\.|Update this field in Word(?: to display the list)?\.)$/.test(
      label,
    )
  )
    return null;
  if (
    !/^\s*TOC\s+\\c\s+"(Figure|Tableau|Table)"\s*$/i.test(
      attr(field, W, "instr"),
    )
  )
    return null;
  if ((/figure/i.test(attr(field, W, "instr")) ? "figures" : "tables") !== kind)
    return null;
  // Only the original, unedited Be Smart placeholder is disposable.
  return pieces(field).every(
    (r) =>
      r.namespaceURI === W &&
      r.localName === "r" &&
      pieces(r).every((t) => t.namespaceURI === W && t.localName === "t"),
  )
    ? p
    : null;
}
function legacyTitle(p) {
  const [props, run, ...rest] = pieces(p);
  return (
    !rest.length &&
    props?.localName === "pPr" &&
    pieces(props).length === 1 &&
    pieces(props)[0].localName === "pStyle" &&
    attr(pieces(props)[0], W, "val") === "TOCHeading" &&
    run?.localName === "r" &&
    pieces(run).length === 1 &&
    pieces(run)[0].localName === "t"
  );
}
export function readCaptionLists(map) {
  const lists = {
    tables: { entries: [], headings: [] },
    figures: { entries: [], headings: [] },
  };
  let frontList = null;
  for (const row of map.rows) {
    if (!row.inBody || !row.text || row.kind === "running") continue;
    const kind = listKind(row.text);
    if (kind && !row.tocEntry) {
      frontList = {
        row,
        entries: [],
        placeholder: legacyField(row.p, kind),
        kind,
      };
      lists[kind].headings.push(frontList);
      continue;
    }
    if (
      frontList &&
      (row.tocEntry ||
        (captions[frontList.kind].test(row.text) && !row.breakBefore))
    ) {
      if (captions[frontList.kind].test(row.text)) frontList.entries.push(row);
      continue;
    }
    frontList = null;
    if (row.tocEntry) continue;
    for (const key of ["tables", "figures"]) {
      if (captions[key].test(row.text) && row.p) lists[key].entries.push(row);
    }
  }
  return lists;
}
export function duplicateCaptionLists(lists) {
  const duplicates = [];
  for (const [kind, list] of Object.entries(lists)) {
    const existing = list.headings.find(
      (h) => h.entries.length && !h.placeholder,
    );
    if (!existing) continue;
    for (const heading of list.headings)
      if (heading.placeholder && legacyTitle(heading.row.p))
        duplicates.push({ kind, heading, existing });
  }
  return duplicates;
}
export function removeDuplicate(duplicate) {
  const { row, placeholder } = duplicate.heading;
  row.p.parentNode.removeChild(placeholder);
  row.p.parentNode.removeChild(row.p);
}
export function captionField(code, kind) {
  const label = kind === "tables" ? "tabl" : "fig";
  return new RegExp('\\\\[ca]\\s+"?' + label, "i").test(code);
}
const fieldRun = (code) =>
  '<w:fldSimple w:instr="' +
  esc(code) +
  '"><w:r><w:rPr><w:vanish/></w:rPr><w:t></w:t></w:r></w:fldSimple>';
export function buildCaptionIndex(o, entries, kind) {
  if (!entries.length)
    throw Error("Ajoutez une légende numérotée avant de créer cette liste.");
  const marks = tags(o.doc, W, "bookmarkStart");
  let id = Math.max(
    0,
    ...marks.map((m) => Number(attr(m, W, "id")) || 0),
    ...tags(o.doc, W, "bookmarkEnd").map((m) => Number(attr(m, W, "id")) || 0),
  );
  const names = new Set(marks.map((m) => attr(m, W, "name").toLowerCase()));
  const seq = entries.map(({ p }) => {
    const codes = [
      ...tags(p, W, "fldSimple").map((el) => attr(el, W, "instr")),
      tags(p, W, "instrText")
        .map((el) => el.textContent)
        .join(""),
    ];
    return codes
      .map(
        (code) =>
          code.match(/^\s*SEQ\s+"?(Tableau|Table|Figure)"?(?=\s|$)/i)?.[1],
      )
      .find(Boolean);
  });
  const common =
    seq[0] &&
    seq.every((label) => label?.toLowerCase() === seq[0].toLowerCase())
      ? seq[0]
      : null;
  let identifier;
  if (!common) {
    // Word's TC identifiers are single letters. Do not reuse a student's index.
    const codes = [
      ...tags(o.doc, W, "fldSimple").map((n) => attr(n, W, "instr")),
      tags(o.doc, W, "instrText")
        .map((n) => n.textContent)
        .join(" "),
    ].join(" ");
    const used = new Set(
      [...codes.matchAll(/\\f\s+"?([a-z])\b/gi)].map((m) => m[1].toUpperCase()),
    );
    identifier = [..."BFGHIJKLMNOPQRSTUVWXYZACDE"].find(
      (letter) => !used.has(letter),
    );
    if (!identifier)
      throw Error("Les identifiants de listes Word sont déjà utilisés.");
  }
  const items = entries.map(({ p, text }) => {
    let target;
    do {
      target = (kind === "tables" ? "BsTab_" : "BsFig_") + ++id;
    } while (names.has(target.toLowerCase()));
    names.add(target.toLowerCase());
    const [start, end] = wordNodes(
      o.doc,
      '<w:bookmarkStart w:id="' +
        id +
        '" w:name="' +
        target +
        '"/><w:bookmarkEnd w:id="' +
        id +
        '"/>',
    );
    const first = pieces(p).find((n) => n.localName !== "pPr");
    p.insertBefore(start, first || null);
    p.appendChild(end);
    if (identifier) {
      const quoted = text.replace(/([\\"])/g, "\\$1");
      p.appendChild(
        wordNodes(o.doc, fieldRun('TC "' + quoted + '" \\f ' + identifier))[0],
      );
    }
    return { title: text, target, level: 1 };
  });
  const firstSection = o.sections?.[0];
  const page = firstSection && tags(firstSection, W, "pgSz")[0],
    margins = firstSection && tags(firstSection, W, "pgMar")[0];
  const width = Math.max(
    1800,
    (Number(attr(page, W, "w")) || 11906) -
      (Number(attr(margins, W, "left")) || 1440) -
      (Number(attr(margins, W, "right")) || 1440),
  );
  return renderIndexEntries(
    common ? 'TOC \\c "' + common + '" \\h' : "TOC \\f " + identifier + " \\h",
    items,
    width,
  );
}
export function startListPage(p) {
  if (!p || p.localName !== "p") return;
  let props = pieces(p).find((el) => el.localName === "pPr");
  if (!props) {
    props = p.ownerDocument.createElementNS(W, "w:pPr");
    p.insertBefore(props, p.firstChild);
  }
  const existing = tags(props, W, "pageBreakBefore")[0];
  if (existing) existing.setAttributeNS(W, "w:val", "1");
  else {
    const br = p.ownerDocument.createElementNS(W, "w:pageBreakBefore");
    props.insertBefore(
      br,
      pieces(props).find(
        (n) => !["pStyle", "keepNext", "keepLines"].includes(n.localName),
      ) || null,
    );
  }
}

// Match the neighbouring front-matter heading without copying its text,
// numbering, section boundary or bookmarks.
export function captionListHeading(o, map, title) {
  const peer = Object.values(map.captionLists)
    .flatMap((l) => l.headings)
    .find((h) => !h.placeholder && h.row.p)?.row.p;
  const heading = wordNodes(o.doc, wordP(title))[0];
  const props = o.doc.createElementNS(W, "w:pPr");
  const copy = (from, to, allowed) => {
    for (const n of pieces(from))
      if (n.namespaceURI === W && allowed.includes(n.localName))
        to.appendChild(n.cloneNode(true));
  };
  copy(peer && tags(peer, W, "pPr")[0], props, [
    "keepNext",
    "spacing",
    "ind",
    "jc",
  ]);
  if (!tags(props, W, "jc").length)
    props.appendChild(wordNodes(o.doc, '<w:jc w:val="center"/>')[0]);
  heading.insertBefore(props, heading.firstChild);
  const run = tags(heading, W, "r")[0],
    peerRun = peer && tags(peer, W, "r")[0];
  const textStyle = o.doc.createElementNS(W, "w:rPr");
  copy(peerRun && tags(peerRun, W, "rPr")[0], textStyle, [
    "rFonts",
    "b",
    "i",
    "sz",
    "color",
    "smallCaps",
  ]);
  if (!textStyle.hasChildNodes())
    for (const n of wordNodes(o.doc, '<w:b/><w:sz w:val="32"/>'))
      textStyle.appendChild(n);
  run.insertBefore(textStyle, run.firstChild);
  return heading;
}
