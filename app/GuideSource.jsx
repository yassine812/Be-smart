"use client";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookOpen, ChevronLeft, ChevronRight, Download, X } from "lucide-react";
import { sources } from "../lib/catalog";
import { guidePreview } from "../lib/guide-preview";
import "./guide-source.css";

function GuideDialog({ guide, url, reference, english, close }) {
  const modal = useRef(null),
    canvas = useRef(null),
    viewport = useRef(null);
  const title = useId();
  const preview = guidePreview(guide, reference);
  const [page, setPage] = useState(preview?.page || 1);
  const [pdf, setPdf] = useState(null),
    [downloadUrl, setDownloadUrl] = useState("");
  const [failed, setFailed] = useState(false);
  const t = (fr, en) => (english ? en : fr);
  useEffect(() => {
    const dialog = modal.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const remote = preview && !preview.folder ? preview.pdf : null;
  useEffect(() => {
    if (!remote) return;
    const controller = new AbortController();
    let task, objectUrl;
    (async () => {
      const [response, engine] = await Promise.all([
        fetch(remote, { signal: controller.signal }),
        import("pdfjs-dist/build/pdf.mjs"),
      ]);
      if (!response.ok) throw Error();
      const blob = await response.blob(),
        bytes = await blob.arrayBuffer();
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setDownloadUrl(objectUrl);
      engine.GlobalWorkerOptions.workerSrc = "/engines/pdf.worker.min.mjs";
      task = engine.getDocument({
        data: new Uint8Array(bytes),
        isEvalSupported: false,
        useSystemFonts: true,
      });
      const doc = await task.promise;
      const labels = await doc.getPageLabels().catch(() => null);
      if (controller.signal.aborted) return;
      const printed =
        !/PDF\s+p\./i.test(reference) && labels
          ? labels.indexOf(String(preview.page))
          : -1;
      setPage(
        printed >= 0 ? printed + 1 : Math.min(preview.page, doc.numPages),
      );
      setPdf(doc);
    })().catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => {
      controller.abort();
      task?.destroy();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [remote, reference]);
  useEffect(() => {
    viewport.current?.scrollTo(0, 0);
    if (!pdf) return;
    let disposed = false,
      task;
    (async () => {
      const sheet = await pdf.getPage(page);
      if (disposed) return;
      const target = canvas.current;
      const view = sheet.getViewport({
        scale: Math.min(2, 1250 / sheet.getViewport({ scale: 1 }).width),
      });
      target.width = Math.ceil(view.width);
      target.height = Math.ceil(view.height);
      task = sheet.render({ canvas: target, viewport: view });
      await task.promise;
    })().catch(() => {
      if (!disposed) setFailed(true);
    });
    return () => {
      disposed = true;
      task?.cancel();
    };
  }, [pdf, page]);
  const total = preview?.pages || pdf?.numPages;
  const file = preview?.folder ? preview.pdf : downloadUrl;
  return createPortal(
    <dialog
      ref={modal}
      className="guide-dialog"
      aria-labelledby={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === modal.current) close();
      }}
    >
      <div className="guide-sheet">
        <header>
          <span className="guide-emblem">
            <BookOpen size={21} />
          </span>
          <h2 id={title}>
            {guide?.title || t("Source de la consigne", "Guideline source")}
          </h2>
          <button
            type="button"
            autoFocus
            onClick={close}
            aria-label={t("Fermer le guide", "Close guide")}
          >
            <X size={20} />
          </button>
        </header>
        {reference && <p className="guide-reference">{reference}</p>}
        <div className="guide-viewport" ref={viewport}>
          {preview?.folder ? (
            <img
              src={preview.folder + "/" + page + ".webp"}
              alt={
                t(
                  "Page du modèle institutionnel",
                  "Institutional template page",
                ) +
                " " +
                page
              }
            />
          ) : failed || !preview ? (
            <div className="guide-fallback">
              <p>
                {failed
                  ? t(
                      "Le PDF de l’établissement est momentanément inaccessible.",
                      "The institution’s PDF is currently unavailable.",
                    )
                  : t(
                      "L’établissement publie cette consigne sur son site.",
                      "The institution publishes this guidance on its website.",
                    )}
              </p>
              <a href={url} target="_blank" rel="noreferrer">
                {t(
                  "Ouvrir la source institutionnelle dans un nouvel onglet",
                  "Open the institutional source in a new tab",
                )}
              </a>
            </div>
          ) : pdf ? (
            <canvas
              ref={canvas}
              aria-label={t("Page du guide", "Guide page") + " " + page}
            />
          ) : (
            <p role="status">{t("Ouverture du PDF…", "Opening the PDF…")}</p>
          )}
        </div>
        <footer>
          {total ? (
            <div className="guide-pager">
              <button
                type="button"
                disabled={page <= 1}
                aria-label={t("Page précédente", "Previous page")}
                onClick={() => setPage(page - 1)}
              >
                <ChevronLeft size={18} />
              </button>
              <span aria-live="polite">
                Page {page} / {total}
              </span>
              <button
                type="button"
                disabled={page >= total}
                aria-label={t("Page suivante", "Next page")}
                onClick={() => setPage(page + 1)}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          ) : (
            <span />
          )}
          {file && (
            <a
              className="guide-download"
              href={file}
              download={(guide?.id || "guide") + ".pdf"}
            >
              <Download size={16} />
              {t("Télécharger le PDF", "Download PDF")}
            </a>
          )}
        </footer>
      </div>
    </dialog>,
    document.body,
  );
}
export default function GuideSource({
  url,
  reference = "",
  english = false,
  children,
}) {
  const [open, setOpen] = useState(false);
  const guide =
    sources.find(
      (g) => g.url === url && (reference.includes(g.title) || reference === ""),
    ) || sources.find((g) => g.url === url);
  const detail = reference.startsWith(guide?.title + " · ")
    ? reference.slice(guide.title.length + 3)
    : reference === guide?.title
      ? ""
      : reference;
  return (
    <>
      <button
        type="button"
        className="guide-source-link"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {children}
      </button>
      {open && (
        <GuideDialog
          {...{ guide, url, reference: detail, english }}
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}
