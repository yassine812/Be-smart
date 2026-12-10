import { roman } from "./word-numbering.js";
const prefix =
  /^(?:(Chapitre|Chapter)\s+)?((?:\d{1,3}|[IVXLCDM]+|[A-Z])(?:\.(?:\d{1,3}|[IVXLCDM]+|[A-Z]))*)([.)\s:·–—-]+|$)/iu;
export function numberComponent(token) {
  if (/^\d+$/.test(token)) return { n: Number(token), fmt: "decimal" };
  const cap = token.toUpperCase(),
    v = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  const n = [...cap].reduce(
    (n, c, i) => n + ((v[c] || 0) < (v[cap[i + 1]] || 0) ? -v[c] : v[c] || 0),
    0,
  );
  if (n && roman(n) === cap) return { n, fmt: "roman" };
  return { n: null, fmt: "letter" };
}
export function headingNumber(text, knownHeading = false) {
  const m = prefix.exec(text);
  if (!m) return null;
  const [full, chapter, token, sep] = m;
  if (
    !chapter &&
    !knownHeading &&
    !/^\d/.test(token) &&
    !/^[.)·:–—-]/.test(sep)
  )
    return null;
  // A standalone article, "I am …" or "A New …", is not a reliable prefix.
  if (
    !chapter &&
    !/^\d/.test(token) &&
    token.length === 1 &&
    /^\s/.test(sep) &&
    (token !== token.toUpperCase() ||
      token === "A" ||
      /^I\s+(?:am|have|will|would|can|was|did)\b/i.test(text))
  )
    return null;
  if (
    !chapter &&
    !/^\d/.test(token) &&
    token !== token.toUpperCase() &&
    token.length > 1 &&
    !/^[.)]/.test(sep)
  )
    return null;
  const parts = token.split(".").map(numberComponent);
  return {
    token,
    chapter: !!chapter,
    parts,
    offset: full.indexOf(token, chapter?.length || 0),
  };
}

// In a GPR chapter, the Arabic section path starts afresh under the Roman label.
export function romanSectionLevel(label) {
  if (!label) return null;
  return label.chapter ||
    (label.parts.length === 1 && label.parts[0].fmt === "roman")
    ? 1
    : label.parts.length + 1;
}
