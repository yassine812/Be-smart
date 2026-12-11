import React, { useRef, useState, useEffect } from "react";
import { DocxEditor, useFonts } from "@docx-editor.dev/react";
import { focusReportLocation, clearReportLocation } from "./word-location.js";
import { customFonts } from "@docx-editor.dev/core/editor";
import { packagedFonts } from "@docx-editor.dev/fonts";
import fr from "@docx-editor.dev/i18n/fr";
import "@docx-editor.dev/core/styles/editor.css";
import { indexWordPages } from "./word-pages.js";
import { pagePassages } from "./report-page.js";
import ReportRibbon from "./ReportRibbon";
import "./report.css";
const fontPack = packagedFonts();
const latinModern = customFonts({
  sources: [
    ["regular", 400, "normal"],
    ["italic", 400, "italic"],
    ["bold", 700, "normal"],
    ["bolditalic", 700, "italic"],
  ].map(([face, weight, style]) => ({
    family: "Latin Modern Roman",
    weight,
    style,
    url: "/fonts/latin-modern/lmroman10-" + face + ".otf",
  })),
});
const fit = { type: "fit", fit: "pageWidth", maxZoom: 1 };
export default function Word({ bytes, title, host, language }) {
  const [documentTitle, setDocumentTitle] = useState(title);
  const ref = useRef(null),
    fonts = useFonts(latinModern, fontPack);
  const [engine, setEngine] = useState(null),
    [dialog, setDialog] = useState("");
  const picking = useRef(null);
  const [advanced, setAdvanced] = useState(false);
  const [pinnedPage, setPinnedPage] = useState(null);
  useEffect(() => {
    if (!engine) return;
    let last, lastPending, frame;
    function publish() {
      const layout = engine.surface?.publishedLayout();
      const pending = !!document.querySelector(
        "[data-docx-opening-preview], [data-docx-layout-pending]",
      );
      if (!layout || (layout === last && pending === lastPending)) return;
      last = layout;
      lastPending = pending;
      host.pagination?.({ ...indexWordPages(engine, layout), pending });
    }
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(publish);
    }
    const observer = new MutationObserver(schedule);
    observer.observe(document.documentElement, {
      subtree: true,
      attributes: true,
      attributeFilter: [
        "data-docx-opening-preview",
        "data-docx-layout-pending",
      ],
    });
    const off = engine.on("selectionChange", schedule);
    const changed = engine.on("change", schedule);
    schedule();
    return () => {
      observer.disconnect();
      off();
      changed();
      cancelAnimationFrame(frame);
    };
  }, [engine, host]);
  useEffect(() => {
    if (!engine) return;
    let touch;
    function pin(event) {
      if (picking.current || !event.isPrimary || event.button !== 0) return;
      const path = event.composedPath();
      if (
        path.some((n) =>
          n?.matches?.(
            "button,select,[role=dialog],[role=toolbar],.report-ribbon,.reading-modes",
          ),
        )
      )
        return;
      const targetPage =
        path.find((n) => n?.matches?.(".docx-page[data-page-index]")) ||
        document
          .elementsFromPoint(event.clientX, event.clientY)
          .map((n) => n.closest(".docx-page[data-page-index]"))
          .find(Boolean);
      if (!targetPage) return;
      const page = Number(targetPage.dataset.pageIndex) + 1;
      if (!Number.isInteger(page) || page < 1) return;
      const fragment = document
        .elementsFromPoint(event.clientX, event.clientY)
        .map((n) => n.closest(".docx-paragraph-fragment[data-paragraph-id]"))
        .find((n) => n && targetPage.contains(n));
      const row =
        fragment &&
        engine.getParagraphText(fragment.dataset.paragraphId, {
          fields: "result",
        });
      host.point?.({
        page,
        text: row?.acceptedText.trim() || "",
        blockId: row?.blockId,
      });
    }
    function down(event) {
      if (event.pointerType === "touch")
        touch = { id: event.pointerId, x: event.clientX, y: event.clientY };
      else pin(event);
    }
    function up(event) {
      if (
        touch?.id === event.pointerId &&
        Math.hypot(event.clientX - touch.x, event.clientY - touch.y) < 8
      )
        pin(event);
      touch = null;
    }
    function cancel() {
      touch = null;
    }
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("pointerup", up, true);
    document.addEventListener("pointercancel", cancel, true);
    return () => {
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("pointerup", up, true);
      document.removeEventListener("pointercancel", cancel, true);
    };
  }, [engine, host]);
  function cancelPick() {
    picking.current?.();
    picking.current = null;
    document.documentElement.classList.remove("bs-point-mode");
  }
  useEffect(() => cancelPick, []);
  function pickPassage(editor, callback) {
    cancelPick();
    function click(event) {
      const page = event
        .composedPath()
        .find((n) => n?.classList?.contains("docx-page"));
      if (!page) return;
      event.preventDefault();
      event.stopPropagation();
      const point = editor.positionAtPoint(event.clientX, event.clientY);
      const row =
        point &&
        editor.getParagraphText(point.paragraphId, { fields: "result" });
      const pageNumber = Number(page.dataset.pageIndex) + 1;
      cancelPick();
      if (row?.acceptedText.trim())
        editor.setHighlights(
          "be-smart-review",
          [{ blockId: row.blockId, start: 0, length: row.text.length }],
          { className: "bs-passage-mark", color: "rgba(155,107,241,.23)" },
        );
      callback({
        page: pageNumber,
        blockId: row?.blockId,
        text: row?.acceptedText.trim() || "",
      });
    }
    function escape(event) {
      if (event.key === "Escape") {
        cancelPick();
        callback(null);
      }
    }
    document.documentElement.classList.add("bs-point-mode");
    document.addEventListener("pointerdown", click, true);
    document.addEventListener("keydown", escape, true);
    picking.current = () => {
      document.removeEventListener("pointerdown", click, true);
      document.removeEventListener("keydown", escape, true);
    };
  }
  return (
    <div className={"word-desk" + (advanced ? "" : " guided-reading")}>
      {Number.isInteger(pinnedPage) && pinnedPage > 0 && (
        <style>{`.docx-pages > .docx-page[data-page-index="${pinnedPage - 1}"] {outline: 2px solid #8660bf; outline-offset: 1px;}`}</style>
      )}
      <div className="reading-modes">
        <button
          type="button"
          aria-pressed={!advanced}
          onClick={() => setAdvanced(false)}
        >
          {language === "en" ? "Guided review" : "Relecture guidée"}
        </button>
        <button
          type="button"
          aria-pressed={advanced}
          onClick={() => setAdvanced(true)}
        >
          {language === "en" ? "Word tools" : "Outils Word"}
        </button>
      </div>
      <DocxEditor
        ref={ref}
        document={bytes}
        title={documentTitle}
        fonts={fonts}
        mode="edit"
        i18n={language === "en" ? undefined : fr}
        locale={language === "en" ? "en-GB" : "fr-TN"}
        zoomMode={fit}
        menu={{ reportIssue: false }}
        fontNotice={false}
        renderTitleBarLeft={() => (
          <span className="bs-menu-start" aria-hidden="true" />
        )}
        renderTitleBarRight={() => (
          <>
            <ReportRibbon
              engine={engine}
              en={language === "en"}
              openDialog={setDialog}
            />
            <DocxEditor.PageSetupDialog
              open={dialog === "page"}
              onClose={() => setDialog("")}
            />
            <DocxEditor.ParagraphDialog
              open={dialog === "paragraph"}
              onClose={() => setDialog("")}
            />
          </>
        )}
        rulers
        onOpen={() => host.open()}
        onSave={() => host.download()}
        onReady={(editor) => {
          setEngine(editor);
          host.ready({
            setPinnedPage,
            pagePassages: (n) => pagePassages(editor, n),
            showPage: (n) => editor.scrollToPage(n),
            pickPassage: (cb) => pickPassage(editor, cb),
            cancelPick,
            save: () => ref.current.save(),
            rename: setDocumentTitle,
            focusLocation: (where, anchor, edit) =>
              focusReportLocation(editor, where, anchor, edit),
            clearLocation: () => clearReportLocation(editor),
          });
        }}
        onChange={(change) => {
          if (change.source !== "load") host.changed();
        }}
      />
    </div>
  );
}
