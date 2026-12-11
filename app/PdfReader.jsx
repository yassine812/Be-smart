"use client";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  ChevronLeft,
  ChevronRight,
  Maximize,
  Minus,
  Plus,
  RefreshCw,
} from "lucide-react";
import "./pdf-reader.css";

function PageContent({ engine, number, width, english }) {
  const host = useRef(null);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const container = host.current;
    let stopped = false,
      renderTask,
      textTask;
    const canvas = document.createElement("canvas");
    const layer = document.createElement("div");
    layer.className = "pdf-text-layer";
    container.replaceChildren(canvas, layer);
    setFailed(false);
    (async () => {
      const page = await engine.doc.getPage(number);
      if (stopped) return;
      const scale = width / page.getViewport({ scale: 1 }).width;
      const viewport = page.getViewport({ scale });
      const ratio = Math.min(
        window.devicePixelRatio || 1,
        2,
        2600 / Math.max(viewport.width, viewport.height),
      );
      canvas.width = Math.ceil(viewport.width * ratio);
      canvas.height = Math.ceil(viewport.height * ratio);
      renderTask = page.render({
        canvas,
        viewport,
        transform: [ratio, 0, 0, ratio, 0, 0],
      });
      await renderTask.promise;
      if (stopped) return;
      canvas.dataset.painted = "true";
      layer.style.setProperty(
        "--total-scale-factor",
        viewport.scale * viewport.userUnit,
      );
      textTask = new engine.lib.TextLayer({
        textContentSource: page.streamTextContent(),
        container: layer,
        viewport,
      });
      await textTask.render();
    })().catch(() => {
      if (!stopped && !canvas.dataset.painted) setFailed(true);
    });
    return () => {
      stopped = true;
      renderTask?.cancel();
      textTask?.cancel();
      container.replaceChildren();
    };
  }, [engine, number, width, attempt]);
  return (
    <>
      <div className="pdf-page-content" ref={host} />
      {failed && (
        <button className="pdf-retry" onClick={() => retry((n) => n + 1)}>
          <RefreshCw size={15} />
          {english ? "Reload page" : "Recharger la page"}
        </button>
      )}
    </>
  );
}

const PdfReader = forwardRef(function PdfReader(
  { file, sizes, english, pinnedPage },
  ref,
) {
  const scroll = useRef(null),
    pages = useRef([]),
    ticker = useRef(0);
  const [engine, setEngine] = useState(null),
    [error, setError] = useState(""),
    [attempt, retry] = useState(0);
  const [current, setCurrent] = useState(1),
    [input, setInput] = useState("1"),
    [zoom, setZoom] = useState(1);
  const [space, setSpace] = useState(0),
    [near, setNear] = useState(new Set([1])),
    [highlight, setHighlight] = useState(null);
  const total = sizes.length;
  useEffect(() => {
    let stopped = false,
      task;
    setEngine(null);
    setError("");
    (async () => {
      const lib = await import("pdfjs-dist/build/pdf.mjs");
      const bytes = await file.arrayBuffer();
      if (stopped) return;
      lib.GlobalWorkerOptions.workerSrc = "/engines/pdf.worker.min.mjs";
      task = lib.getDocument({
        data: new Uint8Array(bytes),
        cMapUrl: "/edition/pdf/cmaps/",
        cMapPacked: true,
        standardFontDataUrl: "/edition/pdf/standard_fonts/",
        wasmUrl: "/edition/pdf/wasm/",
        iccUrl: "/edition/pdf/iccs/",
        isEvalSupported: false,
      });
      const doc = await task.promise;
      if (!stopped) setEngine({ doc, lib });
    })().catch((e) => {
      if (!stopped) setError(e.message);
    });
    return () => {
      stopped = true;
      task?.destroy().catch(() => {});
    };
  }, [file, attempt]);
  useLayoutEffect(() => {
    const root = scroll.current;
    const measure = () => {
      if (root.clientWidth)
        setSpace(
          Math.max(150, root.clientWidth - (root.clientWidth < 550 ? 20 : 48)),
        );
    };
    const resize = new ResizeObserver(measure);
    resize.observe(root);
    measure();
    const observer = new IntersectionObserver(
      (entries) => {
        setNear((old) => {
          const next = new Set(old);
          for (const e of entries) {
            const n = Number(e.target.dataset.page);
            if (e.isIntersecting) next.add(n);
            else next.delete(n);
          }
          return next;
        });
      },
      { root, rootMargin: "450px 0px" },
    );
    pages.current.forEach((el) => el && observer.observe(el));
    return () => {
      resize.disconnect();
      observer.disconnect();
      cancelAnimationFrame(ticker.current);
    };
  }, [sizes]);
  useEffect(() => setInput(String(current)), [current]);
  function turn(number, bbox) {
    if (!Number.isFinite(number)) return false;
    const page = Math.max(1, Math.min(total, Math.round(number))),
      el = pages.current[page - 1],
      root = scroll.current;
    if (!el || !root) return false;
    const target =
      el.offsetTop +
      (bbox ? el.offsetHeight * bbox[1] - root.clientHeight * 0.26 : -12);
    const left = bbox
      ? Math.max(
          0,
          el.offsetLeft +
            el.offsetWidth * (bbox[0] + bbox[2] / 2) -
            root.clientWidth / 2,
        )
      : root.scrollLeft;
    root.scrollTo({ top: Math.max(0, target), left, behavior: "instant" });
    setInput(String(page));
    setCurrent(page);
    return true;
  }
  useImperativeHandle(ref, () => ({
    focusLocation(anchor) {
      if (!anchor?.page) return false;
      setHighlight(anchor.bbox ? anchor : null);
      return turn(anchor.page, anchor.bbox);
    },
    clear() {
      setHighlight(null);
    },
  }));
  function track() {
    if (ticker.current) return;
    ticker.current = requestAnimationFrame(() => {
      ticker.current = 0;
      const root = scroll.current;
      if (!root) return;
      const y = root.scrollTop + Math.min(root.clientHeight * 0.33, 220);
      let low = 0,
        high = total - 1;
      while (low < high) {
        const middle = Math.ceil((low + high) / 2);
        if (pages.current[middle]?.offsetTop <= y) low = middle;
        else high = middle - 1;
      }
      setCurrent(low + 1);
    });
  }
  const tr = (fr, en) => (english ? en : fr);
  function commit() {
    if (!input.trim() || !turn(Number(input))) setInput(String(current));
  }
  const width = Math.round(Math.min(860, space) * zoom);
  return (
    <div className="pdf-reader">
      <div
        className="pdf-controls"
        role="group"
        aria-label={tr("Navigation du PDF", "PDF navigation")}
      >
        <button
          disabled={current === 1}
          aria-label={tr("Page précédente", "Previous page")}
          onClick={() => turn(current - 1)}
        >
          <ChevronLeft />
        </button>
        <label>
          <span>Page</span>
          <input
            inputMode="numeric"
            aria-label={tr("Numéro de page", "Page number")}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                commit();
                e.currentTarget.blur();
              }
            }}
          />
          <span>/ {total}</span>
        </label>
        <button
          disabled={current === total}
          aria-label={tr("Page suivante", "Next page")}
          onClick={() => turn(current + 1)}
        >
          <ChevronRight />
        </button>
        <i aria-hidden="true" />
        <button
          aria-label={tr("Réduire le zoom", "Zoom out")}
          disabled={zoom <= 0.6}
          onClick={() => setZoom((z) => Math.max(0.6, z - 0.2))}
        >
          <Minus />
        </button>
        <button
          className="pdf-fit"
          title={tr("Ajuster à la largeur", "Fit width")}
          aria-label={tr("Ajuster à la largeur", "Fit width")}
          onClick={() => setZoom(1)}
        >
          <Maximize />
          <span>{Math.round(zoom * 100)} %</span>
        </button>
        <button
          aria-label={tr("Agrandir le zoom", "Zoom in")}
          disabled={zoom >= 2.19}
          onClick={() => setZoom((z) => Math.min(2.2, z + 0.2))}
        >
          <Plus />
        </button>
      </div>
      {error && (
        <div className="office-notice" role="alert">
          {tr(
            "La lecture du PDF a été interrompue.",
            "The PDF could not be opened.",
          )}
          <button onClick={() => retry((n) => n + 1)}>
            {tr("Réessayer", "Retry")}
          </button>
        </div>
      )}
      <div
        className="pdf-scroll"
        ref={scroll}
        onScroll={track}
        aria-label={tr("Pages du PDF original", "Original PDF pages")}
        tabIndex={0}
      >
        {sizes.map(([w, h], i) => (
          <div
            key={i}
            className="pdf-page"
            data-page={i + 1}
            data-pinned={pinnedPage === i + 1 || undefined}
            ref={(el) => {
              pages.current[i] = el;
            }}
            style={{ width: width || "96%", aspectRatio: w + "/" + h }}
            aria-label={"Page " + (i + 1)}
          >
            {engine && near.has(i + 1) && width > 0 && (
              <PageContent
                engine={engine}
                number={i + 1}
                width={width}
                english={english}
              />
            )}
            {highlight?.page === i + 1 && (
              <div
                className="pdf-highlight"
                aria-hidden="true"
                style={{
                  left: highlight.bbox[0] * 100 + "%",
                  top: highlight.bbox[1] * 100 + "%",
                  width: highlight.bbox[2] * 100 + "%",
                  height: highlight.bbox[3] * 100 + "%",
                }}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
});
export default PdfReader;
