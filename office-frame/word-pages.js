// Index the published sheets, including content on pages outside the viewport.
// Reading this layout does not force synchronous pagination while the user types.
export const comparableText = (value) =>
  (value || "").replace(/[\t\r\n\uFFFC]/gu, "").trim();

export function indexWordPages(editor, layout) {
  const positions = new Map();
  function drawing(record, page) {
    blocks(record.textboxStory?.fragments, page);
    for (const member of record.groupTextboxStories || [])
      blocks(member.story.fragments, page);
  }
  function blocks(fragments, page) {
    for (const f of fragments || []) {
      if (f.kind === "table") {
        for (const row of f.rows)
          for (const cell of row.cells) blocks(cell.blocks, page);
      } else if (f.kind === "paragraph") {
        for (const line of f.lines) {
          if (line.spans.length || line.drawings?.length) {
            const lines = positions.get(f.paragraphId) || [];
            lines.push({ page, lineId: line.id, range: line.range });
            positions.set(f.paragraphId, lines);
          }
          for (const d of line.drawings || []) drawing(d, page);
        }
      }
    }
  }
  for (const p of layout.pages) {
    blocks(p.fragments, p.index + 1);
    for (const d of p.anchoredDrawings || []) drawing(d, p.index + 1);
  }
  const byId = new Map(),
    byText = new Map();
  for (const row of editor.getParagraphs({ fields: "result" })) {
    const value = comparableText(row.acceptedText);
    if (!value || !row.blockId.startsWith("/word/document.xml#")) continue;
    byId.set(row.blockId, { value, text: row.text });
    byText.set(value, byText.has(value) ? null : row.blockId);
  }
  return {
    pageCount: layout.pages.length,
    resolve(anchor) {
      if (!anchor) return null;
      if (anchor.region === "cover") return { page: 1 };
      const value = comparableText(anchor.text);
      const hint = anchor.blockId || anchor.sourceBlock;
      const blockId =
        hint && byId.get(hint)?.value === value ? hint : byText.get(value);
      const lines = positions.get(blockId);
      if (!lines?.length) return null;
      const offset = anchor.quote
        ? byId.get(blockId)?.text?.indexOf(anchor.quote)
        : -1;
      const line = lines.find(
        (l) => l.range && l.range.start <= offset && offset < l.range.end,
      );
      const { page, lineId } = line || lines[0];
      return { page, lineId, blockId };
    },
  };
}
