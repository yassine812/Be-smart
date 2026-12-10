import { zipSync } from "fflate";
import { A, W, openOffice, serialize, setPart, tags } from "./office.js";

export function officePassages(office) {
  if (office.doc)
    return office.blocks
      .map(({ text, loc, i }) => ({
        text,
        loc,
        paragraph: i,
      }))
      .filter(({ text }) => text);
  return office.slides.flatMap((slide, i) =>
    tags(slide, A, "p")
      .map((p, paragraph) => ({
        text: tags(p, A, "t")
          .map((t) => t.textContent)
          .join("")
          .trim(),
        loc: "Diapositive " + (i + 1) + " · " + (paragraph + 1),
        slide: i,
        paragraph,
      }))
      .filter(({ text }) => text),
  );
}

const unsupported = () =>
  Error(
    "Ce passage contient une mise en forme ou un objet qui empêche un remplacement fidèle. Vous pouvez copier la proposition.",
  );
const elementChildren = (node) =>
  Array.from(node.childNodes).filter((n) => n.nodeType === 1);

export function reviseOfficePassage(
  bytes,
  kind,
  passage,
  original,
  replacement,
) {
  const office = openOffice(bytes, kind);
  if (!patchOfficePassage(office, kind, passage, original, replacement))
    return bytes;
  setPart(
    office.files,
    kind === "report" ? office.path : office.paths[passage.slide],
    kind === "report" ? office.doc : office.slides[passage.slide],
  );
  return zipSync(office.files, { level: 2 });
}

export function patchOfficePassage(
  office,
  kind,
  passage,
  original,
  replacement,
  validateOnly = false,
) {
  if (
    !original.trim() ||
    !replacement.trim() ||
    /[\u0000-\u001f\u007f]/u.test(replacement)
  )
    throw unsupported();
  const word = kind === "report";
  const ns = word ? W : A;
  const part = word ? office.doc : office.slides[passage.slide];
  const p = part && (word ? office.ps : tags(part, ns, "p"))[passage.paragraph];
  if (!p) throw unsupported();
  const nodes = tags(p, ns, "t");
  const text = nodes.map((n) => n.textContent).join("");
  const offset = text.indexOf(original);
  if (
    text.trim() !== passage.text ||
    offset < 0 ||
    offset !== text.lastIndexOf(original)
  )
    throw Error(
      "Sélectionnez un passage qui apparaît une seule fois dans cette partie du document.",
    );
  if (original === replacement) return false;

  // Preserve the location and formatting of unchanged text on either side.
  let head = 0,
    tail = 0;
  const before = Array.from(original),
    after = Array.from(replacement);
  while (
    head < Math.min(before.length, after.length) &&
    before[head] === after[head]
  )
    head++;
  while (
    tail < Math.min(before.length, after.length) - head &&
    before.at(-1 - tail) === after.at(-1 - tail)
  )
    tail++;
  const start = offset + before.slice(0, head).join("").length;
  const end =
    offset +
    original.length -
    before.slice(before.length - tail).join("").length;
  const insert = after.slice(head, after.length - tail).join("");
  const ranges = [];
  let pos = 0;
  for (const node of nodes) {
    const stop = pos + node.textContent.length;
    if (start !== end && start < stop && end > pos) ranges.push({ node, pos });
    pos = stop;
  }
  if (start === end) {
    // At a run boundary choose the side within the selected passage.
    let cursor = 0;
    const point = start === offset ? start : start - 1;
    for (const node of nodes) {
      if (point >= cursor && point < cursor + node.textContent.length) {
        ranges.push({ node, pos: cursor });
        break;
      }
      cursor += node.textContent.length;
    }
  }
  if (!ranges.length) throw unsupported();
  if (
    word &&
    ["fldChar", "instrText", "fldSimple"].some((tag) => tags(p, W, tag).length)
  )
    throw unsupported();
  if (word) {
    for (let n = p.parentNode; n; n = n.parentNode)
      if (
        n.namespaceURI === W &&
        ["fldSimple", "sdt", "ins", "del"].includes(n.localName)
      )
        throw unsupported();
  }

  // Only plain adjacent runs with equivalent formatting can share an edit.
  const runs = elementChildren(p);
  let signature,
    previous = -1;
  for (const { node } of ranges) {
    const run = node.parentNode,
      index = runs.indexOf(run);
    if (
      index < 0 ||
      run.namespaceURI !== ns ||
      run.localName !== "r" ||
      (previous >= 0 && index !== previous && index !== previous + 1)
    )
      throw unsupported();
    if (
      elementChildren(run).some(
        (n) => n.namespaceURI !== ns || !["t", "rPr"].includes(n.localName),
      )
    )
      throw unsupported();
    const properties = tags(run, ns, "rPr")[0];
    if (
      properties &&
      !word &&
      (tags(properties, ns, "hlinkClick").length ||
        tags(properties, ns, "hlinkMouseOver").length)
    )
      throw unsupported();
    const style = properties ? serialize(properties) : "";
    if (signature !== undefined && style !== signature) throw unsupported();
    signature = style;
    previous = index;
  }
  if (validateOnly) return true;
  for (const [i, { node, pos: from }] of ranges.entries()) {
    const old = node.textContent;
    const left = Math.max(0, start - from);
    const right = Math.min(old.length, end - from);
    node.textContent =
      old.slice(0, left) + (i === 0 ? insert : "") + old.slice(right);
    if (word && /^\s|\s$/u.test(node.textContent))
      node.setAttributeNS(
        "http://www.w3.org/XML/1998/namespace",
        "xml:space",
        "preserve",
      );
  }
  return true;
}
