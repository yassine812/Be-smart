// Read only the painted body fragments of the requested page. A paragraph can
// flow over a page break, so preserve the precise substring on this page.
export function pageSlice(text, painted) {
  const offsets = [];
  for (let i = 0; i < text.length; i++)
    if (!/\s/u.test(text[i])) offsets.push(i);
  const source = offsets.map((i) => text[i]).join("");
  const needle = painted.replace(/\s/gu, "");
  if (!needle) return null;
  const pos = source.indexOf(needle);
  if (pos < 0 || source.indexOf(needle, pos + 1) !== -1) return null;
  return text.slice(offsets[pos], offsets[pos + needle.length - 1] + 1);
}
export async function pagePassages(editor, page) {
  if (!Number.isInteger(page) || page < 1 || page > 4000) return [];
  let nextScroll = 0;
  const deadline = performance.now() + 6500;
  let elements = [];
  do {
    const el = document.querySelector(
      '.docx-pages > .docx-page[data-page-index="' +
        (page - 1) +
        '"][data-materialized="true"]',
    );
    elements = Array.from(
      el?.querySelectorAll(".docx-paragraph-fragment[data-paragraph-id]") || [],
    ).filter((e) => !e.closest(".docx-hf,.docx-drawing"));
    if (elements.length) break;
    if (performance.now() >= nextScroll) {
      editor.scrollToPage(page);
      nextScroll = performance.now() + 350;
    }
    await new Promise((done) => requestAnimationFrame(done));
  } while (performance.now() < deadline);
  const runs = new Map();
  for (const el of elements) {
    const id = el.dataset.paragraphId;
    const visible = Array.from(el.querySelectorAll(":scope > .docx-line"))
      .map((n) => n.textContent)
      .join("");
    runs.set(id, (runs.get(id) || "") + visible);
  }
  const result = [];
  for (const [blockId, visible] of runs) {
    const row = editor.getParagraphText(blockId, { fields: "result" });
    const from = row && pageSlice(row.acceptedText, visible);
    if (from)
      result.push({ text: row.acceptedText.trim(), from, blockId, page });
  }
  return result;
}
