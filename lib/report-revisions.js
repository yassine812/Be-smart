import diff from "fast-diff";
import { W } from "./office.js";
import { patchOfficePassage } from "./style-passage.js";

const children = (node) =>
  Array.from(node.childNodes).filter((n) => n.nodeType === 1);
function textRuns(p) {
  if (!p) return null;
  for (let parent = p.parentNode; parent; parent = parent.parentNode) {
    if (
      parent.namespaceURI === W &&
      ["sdt", "ins", "del", "fldSimple", "txbxContent"].includes(
        parent.localName,
      )
    )
      return null;
  }
  const nodes = [];
  for (const child of children(p)) {
    if (child.namespaceURI !== W) return null;
    if (
      ["pPr", "proofErr", "bookmarkStart", "bookmarkEnd"].includes(
        child.localName,
      )
    )
      continue;
    if (child.localName !== "r") return null;
    for (const item of children(child)) {
      if (item.namespaceURI !== W || !["t", "rPr"].includes(item.localName))
        return null;
      if (item.localName === "t" && item.textContent) nodes.push(item);
    }
  }
  return nodes.length ? nodes : null;
}
export function canReviseParagraph(office, b) {
  if (textRuns(office.ps[b.i])) return true;
  try {
    return patchOfficePassage(
      office,
      "report",
      { paragraph: b.i, text: b.text },
      b.text,
      "◇",
      true,
    );
  } catch {
    return false;
  }
}
function planChange(office, change) {
  const { paragraph, text, from, to } = change,
    nodes = textRuns(office.ps[paragraph]);
  if (!nodes) {
    patchOfficePassage(office, "report", change, from, to, true);
    return () => patchOfficePassage(office, "report", change, from, to);
  }
  const source = nodes.map((n) => n.textContent).join(""),
    start = source.indexOf(from),
    end = start + from.length;
  if (source.trim() !== text || start < 0 || source.lastIndexOf(from) !== start)
    throw Error("Le texte a changé depuis la proposition.");
  // Replay a character diff into the original Word runs. Equal characters keep
  // their formatting. Inserted text inherits the run at its insertion point.
  const values = nodes.map(() => "");
  let index = 0,
    offset = 0;
  function consume(length, keep) {
    while (length > 0) {
      const value = nodes[index].textContent;
      const take = Math.min(length, value.length - offset);
      if (keep) values[index] += value.slice(offset, offset + take);
      offset += take;
      length -= take;
      if (offset === value.length) {
        index++;
        offset = 0;
      }
    }
  }
  consume(start, true);
  let consumed = 0;
  for (const [op, part] of diff(from, to)) {
    if (op === 1) {
      const target =
        consumed === from.length && offset === 0 ? index - 1 : index;
      values[Math.max(0, Math.min(nodes.length - 1, target))] += part;
    } else {
      consume(part.length, op === 0);
      consumed += part.length;
    }
  }
  consume(source.length - end, true);
  return () =>
    nodes.forEach((n, i) => {
      if (n.textContent !== values[i]) {
        n.textContent = values[i];
        if (/^\s|\s$/u.test(values[i]))
          n.setAttributeNS(
            "http://www.w3.org/XML/1998/namespace",
            "xml:space",
            "preserve",
          );
      }
    });
}
export function applyReportRevision(office, changes) {
  if (!Array.isArray(changes) || !changes.length || changes.length > 1500)
    throw Error("Proposition de réécriture invalide.");
  const seen = new Set(),
    plans = [];
  for (const change of changes) {
    if (
      !Number.isInteger(change?.paragraph) ||
      change.paragraph < 0 ||
      seen.has(change.paragraph) ||
      ![change.text, change.from, change.to].every(
        (s) => typeof s === "string" && s.trim() && s.length <= 20000,
      ) ||
      /[\u0000-\u001f\u007f]/u.test(change.to) ||
      change.from === change.to
    )
      throw Error("Passage de réécriture invalide.");
    seen.add(change.paragraph);
    plans.push(planChange(office, change));
  }
  for (const apply of plans) apply();
}
