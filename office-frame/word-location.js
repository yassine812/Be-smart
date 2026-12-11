const mark = "be-smart-review";
import { comparableText as sourceText } from "./word-pages.js";

// Word stores tabs, breaks and drawings as nodes between its text runs. The
// diagnostic reads the runs; the editor also exposes these nodes as characters.
function matchingParagraphs(editor, expected, partial) {
  if (!expected) return [];
  const candidates = new Map();
  const probes = new Set();
  for (const paragraph of editor.getParagraphs({ fields: "result" })) {
    const actual = sourceText(paragraph.acceptedText);
    if (partial ? !actual.includes(expected) : actual !== expected) continue;
    const words = paragraph.acceptedText.match(/[^\s\uFFFC]+/gu);
    if (!words?.length) continue;
    candidates.set(paragraph.blockId, paragraph);
    // A short, contiguous piece of the model text can be found even when a
    // tab, field or drawing splits what was concatenated from the XML runs.
    probes.add(
      words.reduce((a, b) => (a.length >= b.length ? a : b)).slice(0, 80),
    );
  }
  const matches = new Map();
  for (const probe of probes) {
    for (const hit of editor.findMatches(probe, { matchCase: true })) {
      const paragraph = candidates.get(hit.blockId);
      if (paragraph && (!hit.scope || hit.scope.kind === "body"))
        matches.set(hit.blockId, { index: hit.paragraphIndex, paragraph });
    }
  }
  return [...matches.values()].sort((a, b) => a.index - b.index);
}

let cancelReveal;
function revealPaginatedBlock(editor, blockId, anchor) {
  if (!globalThis.document) return;
  const pageSelector =
    anchor?.lineId && Number.isInteger(anchor.page)
      ? '.docx-pages > .docx-page[data-page-index="' + (anchor.page - 1) + '"]'
      : "";
  const selector = pageSelector
    ? pageSelector + " [data-line-id=" + CSS.escape(anchor.lineId) + "]"
    : ".docx-paragraph-fragment[data-paragraph-id=" + CSS.escape(blockId) + "]";
  // Word materialises distant pages after the scroll request. Keep the pointer
  // on the same paragraph when its final page becomes available.
  const style = document.createElement("style");
  style.textContent =
    selector +
    "{outline:2px solid #8552d6;outline-offset:3px;border-radius:3px}";
  document.head.append(style);
  const input = new AbortController();
  let timeout,
    attempts = 0,
    visibleChecks = 0;
  const stop = () => {
    clearTimeout(timeout);
    input.abort();
  };
  cancelReveal = () => {
    stop();
    style.remove();
  };
  for (const event of ["wheel", "pointerdown", "keydown", "touchstart"])
    document.addEventListener(event, stop, {
      capture: true,
      passive: true,
      signal: input.signal,
    });
  function check() {
    const el = document.querySelector(selector);
    const rect = el?.getBoundingClientRect();
    if (
      rect?.height &&
      rect.bottom > 65 &&
      rect.top < window.innerHeight - 20
    ) {
      if (++visibleChecks >= 3) {
        stop();
        return;
      }
    } else {
      visibleChecks = 0;
      if (rect?.height)
        el.scrollIntoView({ block: "center", behavior: "instant" });
      else if (pageSelector) editor.scrollToPage(anchor.page);
      else
        editor.scrollToBlock(blockId, {
          block: "centerIfNeeded",
          behavior: "instant",
        });
    }
    if (++attempts < 24) timeout = setTimeout(check, 150);
    else stop();
  }
  timeout = setTimeout(check, 100);
}
export function focusReportLocation(editor, where, anchor, edit = false) {
  clearReportLocation(editor);
  if (anchor?.region === "cover" && anchor.page === 1) {
    const shown = editor.scrollToPage(1);
    if (shown)
      globalThis.document?.documentElement.classList.add("bs-cover-focus");
    return shown;
  }
  let match;
  if (anchor?.blockId && anchor.text) {
    const paragraph = editor.getParagraphText(anchor.blockId, {
      fields: "result",
    });
    if (
      !paragraph ||
      sourceText(paragraph.acceptedText) !== sourceText(anchor.text)
    )
      return false;
    match = { paragraph };
  } else if (anchor) {
    if (
      !Number.isInteger(anchor.paragraph) ||
      anchor.paragraph < 0 ||
      typeof anchor.text !== "string"
    )
      return false;
    const candidates = matchingParagraphs(
      editor,
      sourceText(anchor.text),
      false,
    );
    match = candidates[anchor.occurrence ?? 0];
    if (
      !match ||
      (match.index !== anchor.paragraph &&
        candidates.length !== 1 &&
        candidates.length !== anchor.occurrences) ||
      (anchor.occurrence == null && candidates.length !== 1)
    )
      return false;
  } else {
    const excerpt = where
      ?.match(/«\s*([\s\S]+)\s*»/u)?.[1]
      ?.trim()
      .replace(/…$/u, "");
    if (!excerpt) return false;
    const candidates = matchingParagraphs(editor, sourceText(excerpt), true);
    if (candidates.length !== 1) return false;
    [match] = candidates;
  }
  const { blockId, text } = match.paragraph;
  const page = anchor?.lineId && anchor.page;
  if (
    !(page && editor.scrollToPage(page)) &&
    !editor.scrollToBlock(blockId, {
      block: "centerIfNeeded",
      behavior: "instant",
      offsetPx: 24,
    })
  )
    return false;
  if (!edit) revealPaginatedBlock(editor, blockId, anchor);
  if (text.length) {
    const offset = !edit && anchor?.quote ? text.indexOf(anchor.quote) : -1;
    const excerpt = offset >= 0 ? anchor.quote : text;
    const range = {
      blockId,
      start: Math.max(0, offset),
      length: excerpt.length,
      expectedText: excerpt,
    };
    if (edit) {
      // Formatting commands and the toolbar read the editor selection.
      return editor.selectMatch(range).ok;
    }
    editor.setHighlights(mark, [range], {
      color: "rgba(155, 107, 241, 0.23)",
      className: "bs-passage-mark",
      priority: 20,
    });
  }
  return true;
}

export function clearReportLocation(editor) {
  cancelReveal?.();
  cancelReveal = undefined;
  globalThis.document?.documentElement.classList.remove("bs-cover-focus");
  editor.clearHighlights(mark);
}
