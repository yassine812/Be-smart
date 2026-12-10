import { normalize, titleText } from "./catalog.js";
const sectionNames = [
  ["Introduction générale", ["introduction generale", "general introduction"]],
  ["Conclusion générale", ["conclusion generale", "general conclusion"]],
  [
    "Table des matières",
    ["table des matieres", "table of contents", "sommaire", "contents"],
  ],
  ["Liste des tableaux", ["liste des tableaux", "list of tables"]],
  ["Liste des figures", ["liste des figures", "list of figures"]],
  ["Remerciements", ["remerciements", "acknowledgements", "acknowledgments"]],
  [
    "Bibliographie",
    [
      "bibliographie",
      "bibliography",
      "references bibliographiques",
      "references",
    ],
  ],
  ["Annexes", ["annexes", "appendices"]],
];
const units = { count: "(?:diapositives?|slides?)", time: "(?:minutes?|min)" };
const forbiddenTiming =
  /questions?|discussions?|d[ée]lib[ée]ration|[ée]change avec le jury|total|questions? and answers/i;
export function guideSuggestions(lines, kind) {
  const found = new Map();
  const put = (key, value) => {
    if (!found.has(key)) found.set(key, value);
  };
  const addLine = (raw, page) => {
    const evidence = raw.trim().replace(/\s+/g, " ");
    if (evidence.length < 4 || evidence.length > 500) return;
    const common = { evidence, page };
    if (kind === "report") {
      for (const [title, aliases] of sectionNames) {
        const text = " " + normalize(evidence) + " ";
        if (aliases.some((alias) => text.includes(" " + alias + " ")))
          put(title, { ...common, type: "heading", title, aliases });
      }
      return;
    }
    for (const [type, unit] of Object.entries(units)) {
      if (
        type === "time" &&
        (forbiddenTiming.test(evidence) ||
          !/(?:expos[ée]|pr[ée]sentation|parole|oral|speaking|presenting|talk)/i.test(
            evidence,
          ))
      )
        continue;
      const span = evidence.match(
        new RegExp(
          "(\\d{1,3})\\s*(?:[-–—]|à|a|et|to|and)\\s*(\\d{1,3})\\s*" +
            unit +
            "\\b",
          "i",
        ),
      );
      const cap =
        evidence.match(
          new RegExp(
            "(?:maximum de|au plus|ne (?:doit|devra) pas (?:excéder|dépasser)|at most|up to|maximum of)\\s*(\\d{1,3})\\s*" +
              unit +
              "\\b",
            "i",
          ),
        ) ||
        evidence.match(
          new RegExp(
            "(\\d{1,3})\\s*" + unit + "\\s*(?:maximum|au maximum|max\\b)",
            "i",
          ),
        );
      const range = span ? [+span[1], +span[2]] : cap ? [0, +cap[1]] : null;
      if (range && range[1] > 0 && range[0] <= range[1] && range[1] <= 300)
        put(type + ":" + range, { ...common, type, range });
    }
  };
  lines.forEach((page, index) => {
    for (const line of page.split(/\n|(?<=[.!?])\s+/u))
      addLine(line, index + 1);
  });
  return [...found.values()];
}
export function evaluateGuideRule(rule, report) {
  if (!report) return null;
  if (rule.type === "heading" && report.review) {
    const matches = new Set(
      [rule.title, ...(rule.aliases || [])].map(normalize),
    );
    const located = report.review.outline.find(
      (row) =>
        matches.has(titleText(row.title)) || matches.has(normalize(row.title)),
    );
    return { found: !!located, anchor: located?.anchor };
  }
  if (rule.type === "count" && report.defense) {
    const count = report.defense.visible;
    return { count, found: count >= rule.range[0] && count <= rule.range[1] };
  }
  return null;
}
