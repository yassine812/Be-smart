// A list label is normally absent from w:t. Resolve its effective list and
// advance the counters in document order, including intervening list items.
import { W, attr, part, tags } from "./office.js";
const direct = (el, name) =>
  Array.from(el?.childNodes || []).find(
    (n) => n.namespaceURI === W && n.localName === name,
  );
const val = (el, name) => attr(direct(el, name), W, "val");
export function roman(n) {
  if (!Number.isInteger(n) || n < 1 || n > 3999) return "";
  let out = "";
  for (const [amount, token] of [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ]) {
    while (n >= amount) {
      out += token;
      n -= amount;
    }
  }
  return out;
}
function listValue(n, fmt) {
  if (fmt === "decimal") return String(n);
  if (fmt === "decimalZero") return String(n).padStart(2, "0");
  if (fmt === "upperRoman" || fmt === "lowerRoman")
    return fmt === "upperRoman" ? roman(n) : roman(n).toLowerCase();
  if (["lowerLetter", "upperLetter"].includes(fmt) && n >= 1 && n <= 26)
    return String.fromCharCode((fmt === "lowerLetter" ? 96 : 64) + n);
  return "";
}
export function wordLabels(o) {
  const result = new Map();
  if (!o.files?.["word/numbering.xml"] || !o.ps) return result;
  const doc = part(o.files, "word/numbering.xml");
  const by = (arr, key) => new Map(arr.map((e) => [attr(e, W, key), e]));
  const nums = by(tags(doc, W, "num"), "numId"),
    abstracts = by(tags(doc, W, "abstractNum"), "abstractNumId");
  const styles = o.files["word/styles.xml"]
    ? by(tags(part(o.files, "word/styles.xml"), W, "style"), "styleId")
    : new Map();
  const lists = new Map();
  for (const [i, p] of o.ps.entries()) {
    const prop = direct(p, "pPr"),
      styleId = val(prop, "pStyle");
    const layers = [prop],
      visited = new Set();
    for (
      let id = styleId;
      id && !visited.has(id) && styles.has(id);
      id = val(styles.get(id), "basedOn")
    ) {
      visited.add(id);
      layers.push(direct(styles.get(id), "pPr"));
    }
    const numbering = layers.map((pp) => direct(pp, "numPr")).filter(Boolean);
    const id = numbering.map((n) => val(n, "numId")).find(Boolean);
    if (!id || id === "0") continue;
    result.set(i, { automatic: true }); // Unknown/cross-linked formats never authorize a literal fix.
    const num = nums.get(id),
      abstract = abstracts.get(val(num, "abstractNumId"));
    if (!abstract) continue;
    if (!lists.has(id)) {
      const definitions = new Map(),
        overrides = by(tags(num, W, "lvlOverride"), "ilvl");
      for (const lvl of tags(abstract, W, "lvl")) {
        const k = attr(lvl, W, "ilvl"),
          override = overrides.get(k),
          base = direct(override, "lvl");
        const get = (name) => val(base, name) || val(lvl, name);
        definitions.set(+k, {
          format: get("numFmt"),
          pattern: get("lvlText"),
          start: Number(val(override, "startOverride") || get("start") || 1),
          restart: get("lvlRestart"),
          pstyle: get("pStyle"),
          legal:
            !!direct(base || lvl, "isLgl") &&
            !/^(0|off|false)$/.test(get("isLgl")),
        });
      }
      lists.set(id, { definitions, counts: [] });
    }
    const { definitions, counts } = lists.get(id);
    const ilvl = numbering.map((n) => val(n, "ilvl")).find((s) => s !== "");
    const level =
      ilvl === undefined
        ? ([...definitions].find(
            ([, l]) => l.pstyle && visited.has(l.pstyle),
          )?.[0] ?? 0)
        : Number(ilvl);
    const def = definitions.get(level);
    if (!def || level < 0 || level > 8) continue;
    counts[level] = (counts[level] ?? def.start - 1) + 1;
    for (let k = level + 1; k <= 8; k++) {
      const restart = definitions.get(k)?.restart;
      if (restart !== "0" && level < (restart ? Number(restart) : k))
        counts[k] = undefined;
    }
    let known = true;
    const label = def.pattern.replace(/%([1-9])/g, (_, one) => {
      const k = Number(one) - 1,
        d = definitions.get(k);
      const s =
        d && listValue(counts[k] ?? d.start, def.legal ? "decimal" : d.format);
      if (!s) known = false;
      return s || "";
    });
    if (known && /%[1-9]/.test(def.pattern))
      result.set(i, { automatic: true, label, level: level + 1 });
  }
  return result;
}
