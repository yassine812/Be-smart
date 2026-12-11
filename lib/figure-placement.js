import { normalize } from "./catalog.js";
const token = /^\[\[figure:([a-z][a-z0-9-]{0,50})\]\]$/;
export const figureMarker = (line) => token.exec(line)?.[1];
const stripHeading = (s) =>
  normalize(
    s.replace(/^\s*#+\s*|\*\*/g, "").replace(/^\d+(?:\.\d+)*[.)]?\s+/, ""),
  );
const isHeading = (line) =>
  /^\s*(?:#{1,4}\s|\d+(?:\.\d+)*[.)]?\s+\p{L}|(?:\*\*)?(?:Introduction|Conclusion)(?:\*\*)?$)/iu.test(
    line,
  );
export function arrangeFigures(chapters, figures, outline = []) {
  const texts = chapters.map((ch) => (ch.text || "").split(/\r?\n/)),
    ids = new Set(figures.map((f) => f.id || f.type));
  const placed = new Set();
  for (const lines of texts)
    for (let i = 0; i < lines.length; i++) {
      const key = figureMarker(lines[i].trim());
      if (!key) continue;
      if (!ids.has(key) || placed.has(key)) lines[i] = "";
      else placed.add(key);
    }
  for (const f of figures) {
    const key = f.id || f.type;
    if (placed.has(key)) continue;
    const specified = outline.findIndex((ch) => ch.id === f.chapter);
    const role =
      f.type === "usecase"
        ? /\b(?:besoins|requirements|prealable|use cases|needs)\b/
        : /\b(?:conception|design|architecture|modelisation)\b/;
    const field = {
      usecase: "actors",
      sequence: "architecture",
      architecture: "architecture",
      classes: "entities",
      activity: "workflow",
    }[f.type];
    const byTitle = chapters.findIndex((ch) => role.test(normalize(ch.title)));
    const byField = outline.findIndex((ch) =>
      ch.sections?.some((s) => s.field === field),
    );
    const i =
      specified >= 0
        ? specified
        : byTitle >= 0
          ? byTitle
          : byField >= 0
            ? byField
            : Math.min(f.type === "usecase" ? 1 : 2, chapters.length - 1);
    const lines = texts[i];
    if (!lines) continue;
    const section =
      f.section || outline[i]?.sections?.find((s) => s.field === field)?.title;
    const match = section
      ? lines.findIndex((s) => stripHeading(s) === normalize(section))
      : -1;
    const end =
      match >= 0
        ? lines.findIndex((s, j) => j > match && isHeading(s))
        : lines.findIndex((s) => /^conclusion$/i.test(s.trim()));
    lines.splice(end < 0 ? lines.length : end, 0, "[[figure:" + key + "]]");
  }
  const ordered = texts
    .flatMap((lines) =>
      lines.map((s) => figureMarker(s.trim())).filter(Boolean),
    )
    .map((key) => figures.find((f) => (f.id || f.type) === key));
  return {
    chapters: chapters.map((ch, i) => ({ ...ch, text: texts[i].join("\n") })),
    figures: ordered,
  };
}
