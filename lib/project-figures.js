import { esc } from "./office.js";
export const diagramTypes = {
  usecase: ["Cas d’utilisation", "Use cases"],
  sequence: ["Diagramme de séquence", "Sequence diagram"],
  architecture: ["Architecture du système", "System architecture"],
  classes: ["Diagramme de classes", "Class diagram"],
  activity: ["Diagramme d’activité", "Activity diagram"],
};
export function cleanDiagrams(value) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 16)
    throw Error("Maximum seize diagrammes par rapport.");
  const ids = new Set();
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
    const id = d.id || d.type;
    if (!/^[a-z][a-z0-9-]{0,50}$/.test(id) || ids.has(id))
      throw Error("Identifiant de figure invalide ou dupliqué.");
    ids.add(id);
    const result = { type: d.type, rows };
    if (d.id) result.id = id;
    if (typeof d.caption === "string" && d.caption.trim())
      result.caption = d.caption.trim().slice(0, 120);
    if (d.chapter && /^ch-[a-z0-9-]{1,40}$/.test(d.chapter))
      result.chapter = d.chapter;
    if (d.section && typeof d.section === "string")
      result.section = d.section.trim().slice(0, 85);
    return result;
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
  if (d.type === "activity") {
    const nodes = [...new Set(d.rows.flatMap(([a, , b]) => [a, b]))],
      edges = d.rows;
    const incoming = (n) => edges.filter((e) => e[2] === n),
      outgoing = (n) => edges.filter((e) => e[0] === n);
    const starts = nodes.filter((n) => !incoming(n).length),
      ends = nodes.filter((n) => !outgoing(n).length);
    const roots = starts.length ? starts : [nodes[0]];
    const depth = new Map(),
      queue = roots.map((n) => [n, 0]);
    while (queue.length) {
      const [n, k] = queue.shift();
      if (depth.has(n)) continue;
      depth.set(n, k);
      for (const e of outgoing(n)) queue.push([e[2], k + 1]);
    }
    for (const n of nodes) if (!depth.has(n)) depth.set(n, 0);
    const layers = Array.from(
      { length: Math.max(...depth.values()) + 1 },
      (_, i) => nodes.filter((n) => depth.get(n) === i),
    );
    const pos = new Map();
    layers.forEach((row, i) =>
      row.forEach((n, j) =>
        pos.set(n, {
          x: 55 + ((j + 0.5) * 790) / row.length,
          y: 100 + i * 119,
          w: Math.min(310, 750 / row.length),
        }),
      ),
    );
    height = 195 + (layers.length - 1) * 119;
    for (const n of roots) {
      const { x, y } = pos.get(n);
      graph +=
        '<circle cx="' +
        x +
        '" cy="20" r="8" fill="#263746"/>' +
        arrow(x, 30, x, y - 38);
    }
    for (const [i, [a, guard, b]] of edges.entries()) {
      const p = pos.get(a),
        q = pos.get(b),
        next = q.y > p.y,
        start = p.y + 34,
        end = q.y - 35;
      const via = next
        ? " V" + (start + end) / 2 + " H" + q.x + " V" + end
        : " H" + (12 + i * 6) + " V" + (q.y - 46) + " H" + q.x + " V" + end;
      graph +=
        '<path d="M' +
        p.x +
        " " +
        start +
        via +
        '" fill="none" stroke="#586b83" stroke-width="2" marker-end="url(#tip)"/>';
      if (guard !== "—")
        graph += label(
          "[" + guard + "]",
          (p.x + q.x) / 2 + (p.x === q.x ? 90 : 0),
          (start + end) / 2 - 5,
          24,
          13,
        );
    }
    for (const n of ends) {
      const { x, y } = pos.get(n);
      graph +=
        arrow(x, y + 34, x, y + 68) +
        '<circle cx="' +
        x +
        '" cy="' +
        (y + 78) +
        '" r="10" fill="white" stroke="#263746" stroke-width="2"/><circle cx="' +
        x +
        '" cy="' +
        (y + 78) +
        '" r="6" fill="#263746"/>';
    }
    for (const n of nodes) {
      const { x, y, w } = pos.get(n);
      const decision = outgoing(n).length > 1;
      graph += decision
        ? '<polygon points="' +
          x +
          "," +
          (y - 34) +
          " " +
          (x + w / 2) +
          "," +
          y +
          " " +
          x +
          "," +
          (y + 34) +
          " " +
          (x - w / 2) +
          "," +
          y +
          '" fill="#f4f1fb" stroke="#526c88" stroke-width="2"/>'
        : box(x - w / 2, y - 31, w, 62);
      graph += label(
        n,
        x,
        y + 4,
        Math.max(10, Math.floor(w / (decision ? 16 : 10))),
        14,
      );
    }
  } else if (d.type === "usecase") {
    const actors = [...new Set(d.rows.map((r) => r[0]))],
      goals = [...new Set(d.rows.map((r) => r[1]))];
    height = 80 + Math.max(actors.length, goals.length) * 110;
    const yp = (i, count) => 38 + ((i + 0.5) * (height - 60)) / count;
    graph += box(410, 10, 475, height - 20, "#fafaff");
    for (const [a, g] of d.rows)
      graph += arrow(
        120,
        yp(actors.indexOf(a), actors.length) - 10,
        465,
        yp(goals.indexOf(g), goals.length),
        false,
      );
    actors.forEach((a, i) => {
      const y = yp(i, actors.length) - 16;
      graph +=
        '<g stroke="#344657" stroke-width="3" fill="white"><circle cx="103" cy="' +
        (y - 18) +
        '" r="10"/><path d="M103 ' +
        (y - 8) +
        " v27 m-19 -19 h38 M103 " +
        (y + 19) +
        ' l-15 17 m15 -17 l15 17"/></g>' +
        label(a, 103, y + 54, 24, 15);
    });
    goals.forEach((g, i) => {
      const y = yp(i, goals.length);
      graph +=
        '<ellipse cx="658" cy="' +
        y +
        '" rx="193" ry="45" fill="#f1f0fc" stroke="#7666a7" stroke-width="2"/>' +
        label(g, 658, y + 5, 34, 16);
    });
  } else if (d.type === "classes") {
    height = 18 + d.rows.length * 135;
    const cls = (v, x, y) => {
      const [name, attrs = "", ops = ""] = v.split("/").map((t) => t.trim());
      return (
        '<rect x="' +
        x +
        '" y="' +
        y +
        '" width="242" height="115" fill="#f8f9fc" stroke="#526c88" stroke-width="2"/>' +
        label(name, x + 121, y + 23, 25, 15) +
        arrow(x, y + 40, x + 242, y + 40, false) +
        label(attrs, x + 121, y + 62, 28, 12) +
        arrow(x, y + 78, x + 242, y + 78, false) +
        label(ops, x + 121, y + 98, 29, 12)
      );
    };
    d.rows.forEach(([a, r, b], i) => {
      const y = 8 + i * 135;
      const mult = r.match(/^\[([^\]]+)\]\s*(.*?)\s*\[([^\]]+)\]$/);
      graph +=
        cls(a, 10, y) +
        cls(b, 648, y) +
        arrow(252, y + 61, 648, y + 61, false) +
        label(mult ? mult[2] : r, 450, y + 40, 28, 15);
      if (mult)
        graph +=
          label(mult[1], 282, y + 80, 10, 13) +
          label(mult[3], 616, y + 80, 10, 13);
    });
  } else if (d.type === "sequence") {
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
      } else {
        const path = arrow(a, y, b);
        graph += /retour|return|réponse|response/i.test(msg)
          ? path.replace('fill="none"', 'fill="none" stroke-dasharray="6 4"')
          : path;
      }
      graph += label(i + 1 + ". " + msg, (a + b) / 2, y - 23, 34, 15);
    });
  } else {
    height = d.rows.length * 110 + 20;
    d.rows.forEach((row, i) => {
      const y = 65 + i * 110;
      graph +=
        box(15, y - 40, 240, 80) +
        label(row[0], 135, y + 4) +
        arrow(258, y + 15, 639, y + 15, d.type !== "classes") +
        label(row[1], 450, y - 10, 29, 15) +
        box(645, y - 40, 240, 80, "#eaf5f1") +
        label(row[2], 765, y + 4);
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
  const relations = capture(
    facts.entities,
    [
      /^(.+?)\s*\|\s*(.+?)\s*\|\s*(.+)$/u,
      /^(.+?)\s+(contient|regroupe|appartient à|référence|possède|contains|has|belongs to)\s+(.+)$/iu,
    ],
    3,
  );
  if (relations.length) diagrams.push({ type: "classes", rows: relations });
  const steps = (facts.workflow || "")
    .split(/\s*(?:→|->|=>)\s*/u)
    .map((x) => x.trim().replace(/[.!;]+$/, ""));
  if (
    steps.length > 1 &&
    steps.length <= 7 &&
    steps.every((x) => x.length && x.length <= 60)
  )
    diagrams.push({
      type: "activity",
      rows: steps.slice(1).map((x, i) => [steps[i], "—", x]),
    });
  return diagrams;
}
