import { esc } from "./office.js";
export const diagramTypes = {
  usecase: ["Cas d’utilisation", "Use cases"],
  sequence: ["Diagramme de séquence", "Sequence diagram"],
  architecture: ["Architecture du système", "System architecture"],
  classes: ["Associations entre classes", "Class associations"],
};
export function cleanDiagrams(value) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 4)
    throw Error("Maximum quatre diagrammes par rapport.");
  return value.map((d) => {
    if (
      !d ||
      !Object.hasOwn(diagramTypes, d.type) ||
      !Array.isArray(d.rows) ||
      !d.rows.length ||
      d.rows.length > 6
    )
      throw Error("Diagramme incomplet.");
    const arity = d.type === "usecase" ? 2 : 3;
    const rows = d.rows.map((row) => {
      if (
        !Array.isArray(row) ||
        row.length !== arity ||
        row.some(
          (x) => typeof x !== "string" || !x.trim() || x.trim().length > 60,
        )
      )
        throw Error(
          "Complétez chaque relation (60 caractères par champ au maximum).",
        );
      return row.map((x) => x.trim());
    });
    if (
      d.type === "sequence" &&
      new Set(rows.flatMap((r) => [r[0], r[2]])).size > 5
    )
      throw Error("Un scénario peut afficher jusqu’à cinq participants.");
    return { type: d.type, rows };
  });
}
function lines(text, max) {
  const words =
    text.match(
      new RegExp(".{1," + max + "}(?:\\s+|$)|.{1," + max + "}", "gu"),
    ) || [];
  return words.map((w) => w.trim()).filter(Boolean);
}
function label(text, x, y, max = 23, size = 16) {
  const chunks = lines(text, max);
  return (
    '<text text-anchor="middle" fill="#203147" font-family="DejaVu Sans, Arial, sans-serif" font-size="' +
    size +
    '" x="' +
    x +
    '" y="' +
    (y - (chunks.length - 1) * size * 0.52) +
    '">' +
    chunks
      .map(
        (t, i) =>
          '<tspan x="' +
          x +
          '" dy="' +
          (i ? size * 1.13 : 0) +
          '">' +
          esc(t) +
          "</tspan>",
      )
      .join("") +
    "</text>"
  );
}
export function diagramSvg(d) {
  const width = 900,
    id = "tip",
    prefix =
      '<defs><marker id="' +
      id +
      '" markerWidth="10" markerHeight="10" refX="8" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8" fill="none" stroke="#586b83" stroke-width="1.6"/></marker></defs>';
  const arrow = (x, y, end, yy = y, directed = true) =>
    '<path d="M' +
    x +
    " " +
    y +
    " L" +
    end +
    " " +
    yy +
    '" fill="none" stroke="#586b83" stroke-width="2" ' +
    (directed ? 'marker-end="url(#tip)"' : "") +
    "/>";
  const box = (x, y, w, h, fill = "#eef3fa") =>
    '<rect x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    w +
    '" height="' +
    h +
    '" rx="9" fill="' +
    fill +
    '" stroke="#526c88" stroke-width="1.6"/>';
  let graph = "",
    height;
  if (d.type === "sequence") {
    const people = [...new Set(d.rows.flatMap((r) => [r[0], r[2]]))],
      col = width / people.length,
      pos = (p) => (people.indexOf(p) + 0.5) * col;
    height = 125 + d.rows.length * 87;
    for (const p of people) {
      const x = pos(p);
      graph +=
        box(x - col * 0.44, 8, col * 0.88, 74) +
        label(p, x, 49, Math.min(33, Math.floor(col / 10)), 15) +
        '<path d="M' +
        x +
        " 82 V" +
        (height - 12) +
        '" stroke="#789" stroke-dasharray="6 5"/>';
    }
    d.rows.forEach(([from, msg, to], i) => {
      const a = pos(from),
        b = pos(to),
        y = 150 + i * 87;
      if (a === b) {
        const delta = a < width / 2 ? 72 : -72;
        graph +=
          '<path d="M' +
          a +
          " " +
          y +
          " h" +
          delta +
          " v20 h" +
          -delta +
          '" fill="none" stroke="#586b83" stroke-width="2" marker-end="url(#tip)"/>';
      } else graph += arrow(a, y, b);
      graph += label(i + 1 + ". " + msg, (a + b) / 2, y - 23, 34, 15);
    });
  } else {
    height = d.rows.length * 110 + 20;
    d.rows.forEach((row, i) => {
      const y = 65 + i * 110;
      if (d.type === "usecase") {
        graph +=
          '<g stroke="#3d5069" stroke-width="3" fill="none"><circle cx="75" cy="' +
          (y - 22) +
          '" r="10"/><path d="M75 ' +
          (y - 12) +
          " v29 m-19 -18 h38 M75 " +
          (y + 17) +
          ' l-15 18 m15 -18 l15 18"/></g>' +
          label(row[0], 212, y + 3, 17) +
          arrow(331, y, 514, y, false) +
          '<ellipse cx="690" cy="' +
          y +
          '" rx="165" ry="49" fill="#f1f0fc" stroke="#7666a7" stroke-width="2"/>' +
          label(row[1], 690, y + 4, 30);
      } else {
        graph +=
          box(15, y - 40, 240, 80) +
          label(row[0], 135, y + 4) +
          arrow(258, y + 15, 639, y + 15, d.type !== "classes") +
          label(row[1], 450, y - 10, 29, 15) +
          box(645, y - 40, 240, 80, "#eaf5f1") +
          label(row[2], 765, y + 4);
      }
    });
  }
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
    width +
    " " +
    height +
    '" width="' +
    width +
    '" height="' +
    height +
    '"><rect width="100%" height="100%" fill="white"/>' +
    prefix +
    graph +
    "</svg>"
  );
}

// Recognise explicit relationships in approved notes. Each proposed edge retains
// its source labels and is reviewed in the diagram step before export.
export function proposeDiagrams(facts) {
  const diagrams = [];
  const capture = (text, patterns, arity) => {
    const rows = [];
    for (const sentence of (text || "").split(/[;\n.!?]+/u)) {
      const source = sentence.trim().replace(/^[-•]\s*/, "");
      if (!source) continue;
      const match = patterns.map((r) => source.match(r)).find(Boolean);
      if (!match) continue;
      const row = match.slice(1, arity + 1).map((s) => s.trim());
      if (
        row.every((x) => x && x.length <= 60) &&
        !rows.some((r) => r.join("|") === row.join("|"))
      )
        rows.push(row);
    }
    return rows.slice(0, 6);
  };
  const actors = capture(
    facts.actors,
    [/^(.+?)\s+(?:peut|peuvent|can)\s+(.+)$/iu, /^(.+?)\s*[:→|]\s*(.+)$/u],
    2,
  );
  if (actors.length) diagrams.push({ type: "usecase", rows: actors });
  const messages = capture(
    facts.architecture,
    [
      /^(.+?)\s+(?:envoie|transmet|retourne|sends|returns)\s+(.+?)\s+(?:à|au|to)\s+(.+)$/iu,
      /^(.+?)\s*\|\s*(.+?)\s*\|\s*(.+)$/u,
    ],
    3,
  );
  if (
    messages.length &&
    new Set(messages.flatMap((r) => [r[0], r[2]])).size <= 5
  )
    diagrams.push({ type: "sequence", rows: messages });
  return diagrams;
}
