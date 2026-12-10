"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpenCheck,
  ChevronDown,
  Download,
  Feather,
  FileSearch,
  FileText,
  LoaderCircle,
  PanelRightClose,
  Pencil,
  Presentation,
  ScanLine,
  Upload,
  X,
} from "lucide-react";
import { post, download, stored } from "../lib/client";
import {
  genericSchool,
  genericProgram,
  validSelection,
  programName,
} from "../lib/catalog";
import ReportReview from "./ReportReview";
import PdfReader from "./PdfReader";
import DefenseReview from "./DefenseReview";
import PersonalGuide from "./PersonalGuide";
import { readReport } from "../lib/read-report";
import { SelectSection } from "./AcademicProfile";
const media = {
  report:
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  slides:
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};
export default function OfficeWorkspace({
  doc,
  navigationDraft,
  uiLanguage = "fr",
  owner,
  leave,
  openAnother,
  onLimit,
  refresh,
  history,
  detail,
  reviewText,
  onPersist,
  openError,
}) {
  const [locale, setLocale] = useState(uiLanguage);
  const english = locale === "en";
  const localeRef = useRef(locale);
  localeRef.current = locale;
  useEffect(() => {
    let value;
    try {
      value = localStorage.getItem("be-smart-editor-language");
    } catch {}
    setLocale(value === "en" || value === "fr" ? value : uiLanguage);
  }, [uiLanguage]);
  useEffect(() => {
    frame.current?.contentWindow?.beSmartOffice?.setLanguage(locale);
  }, [locale]);
  const picker = useRef(null),
    frame = useRef(null),
    editor = useRef(null),
    current = useRef(doc),
    rev = useRef(0),
    saved = useRef(0),
    timer = useRef(null),
    queue = useRef(Promise.resolve()),
    active = useRef(true),
    generation = useRef(0),
    locked = useRef(false),
    creditOwner = useRef(owner),
    afterChange = useRef({});
  creditOwner.current = doc.owner === "visiteur" ? owner : doc.owner;
  const [boot, setBoot] = useState(0),
    [ready, setReady] = useState(false),
    [dirty, setDirty] = useState(false),
    [savedLocally, setLocal] = useState(!doc.volatile);
  const hasPdf =
    doc.kind === "report" && !!doc.originalPdf && !!doc.pdfPageSizes?.length;
  const reader = useRef(null),
    awaitingLocation = useRef(null);
  const [view, setView] = useState(hasPdf ? "pdf" : "word");
  const [wordStarted, setWordStarted] = useState(!hasPdf);
  const original = hasPdf && view === "pdf";
  const reviewReady = ready || original;
  const pdfName = doc.originalPdf?.name || doc.name.replace(/\.docx$/i, ".pdf");
  function showWord() {
    setWordStarted(true);
    setView("word");
  }
  const [panel, setPanel] = useState(
      () => !(hasPdf && window.matchMedia("(max-width: 760px)").matches),
    ),
    [profile, setProfile] = useState([doc.section || "", doc.track || ""]),
    [profileEdit, setProfileEdit] = useState(false),
    [report, setReport] = useState(null),
    [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [info, setInfo] = useState(""),
    [selected, select] = useState(""),
    [answer, setAnswer] = useState("");
  const [reviewRequest, setReviewRequest] = useState(0),
    [reading, setReading] = useState(false),
    [locateNotice, setLocateNotice] = useState("");
  const readTimer = useRef(null);
  const [personalTime, setPersonalTime] = useState(null);
  const [fileTitle, setFileTitle] = useState(null);
  const k = doc.kind,
    Icon = k === "report" ? FileText : Presentation;
  const actual = () =>
    validSelection(...profile) ? profile : [genericSchool, genericProgram];
  function update(fn, value) {
    if (active.current) fn(value);
  }
  function finishRename() {
    if (fileTitle === null) return;
    const ext = k === "report" ? ".docx" : ".pptx";
    const base = fileTitle
      .trim()
      .replace(/[/\\]/g, "-")
      .replace(/\.(docx|pptx)$/i, "")
      .trim();
    setFileTitle(null);
    if (!base) return;
    const name = base + ext;
    current.current = { ...current.current, name };
    editor.current?.rename?.(name);
    snapshot().catch((e) => update(setError, e.message));
  }
  async function putDraft() {
    const row = {
      ...current.current,
      owner: creditOwner.current,
      time: Date.now(),
      saveId: crypto.randomUUID(),
      action: "Édition",
    };
    delete row.volatile;
    onPersist(row);
    await stored("put", row);
    update(setLocal, true);
  }
  function snapshot() {
    const job = queue.current
      .catch(() => {})
      .then(async () => {
        const version = rev.current;
        if (version !== saved.current) {
          const bytes = await editor.current?.save();
          if (!bytes)
            throw Error(
              "Le fichier est encore en cours d’ouverture. Réessayez dans un instant.",
            );
          current.current = {
            ...current.current,
            blob: new Blob([bytes], { type: media[k] }),
          };
          saved.current = version;
        }
        try {
          await putDraft();
        } catch {
          update(setLocal, false);
        }
        if (rev.current === version) update(setDirty, false);
        return new File([current.current.blob], current.current.name, {
          type: media[k],
        });
      });
    queue.current = job;
    return job;
  }
  function autosave() {
    clearTimeout(timer.current);
    timer.current = setTimeout(
      () => snapshot().catch((e) => update(setError, e.message)),
      850,
    );
  }
  async function exportFile() {
    try {
      const file = await snapshot();
      download(file, file.name);
      update(setInfo, english ? "Copy downloaded." : "Copie téléchargée.");
    } catch (e) {
      update(setError, e.message);
    }
  }
  async function quit(action) {
    if (locked.current) return;
    try {
      await snapshot();
      await history();
      action();
    } catch (e) {
      setError(e.message);
    }
  }
  async function run(task, label) {
    if (locked.current) return;
    locked.current = true;
    setBusy(label);
    setError("");
    setInfo("");
    try {
      await task();
    } catch (e) {
      update(setError, e.message);
      onLimit(e);
    } finally {
      locked.current = false;
      update(setBusy, "");
    }
  }
  useEffect(() => {
    if (!panel || !reviewReady) return;
    const controller = new AbortController();
    const version = rev.current;
    const [section, track] = validSelection(...profile)
      ? profile
      : [genericSchool, genericProgram];
    setReading(true);
    setError("");
    (async () => {
      const row = current.current;
      const file =
        version === saved.current
          ? new File([row.blob], row.name, { type: media[k] })
          : await afterChange.current.save();
      if (controller.signal.aborted || rev.current !== version) return;
      const result = await readReport(
        { file, kind: k, section, track, converted: !!row.converted },
        controller.signal,
      );
      if (controller.signal.aborted || rev.current !== version) return;
      setReport({ ...result, version, section, track });
      select("");
      setAnswer("");
      setLocateNotice("");
      setStale(false);
    })()
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setReading(false);
      });
    return () => controller.abort();
  }, [k, reviewReady, panel, profile, reviewRequest, boot]);
  async function correct(issue) {
    await run(
      async () => {
        const file = await snapshot(),
          [section, track] = actual();
        if (
          !report ||
          report.version !== rev.current ||
          report.section !== section ||
          report.track !== track
        )
          throw Error(
            "Actualisez le diagnostic pour appliquer la correction à la dernière version.",
          );
        const blob = await post(
          "fix",
          {
            file,
            kind: k,
            section,
            track,
            issue: issue.id,
            answer,
            converted: !!current.current.converted,
          },
          true,
        );
        current.current = { ...current.current, blob, time: Date.now() };
        ++rev.current;
        saved.current = rev.current;
        try {
          await putDraft();
        } catch {
          update(setLocal, false);
        }
        update(setDirty, false);
        update(setReady, false);
        editor.current = null;
        if (hasPdf || issue.afterAnchor) {
          awaitingLocation.current = {
            where: issue.where,
            anchor: issue.afterAnchor || issue.anchor,
            edit: true,
          };
          showWord();
          if (window.matchMedia("(max-width: 760px)").matches) setPanel(false);
        }
        update(setBoot, (n) => n + 1);
        update(setReport, null);
        update(select, "");
        update(
          setInfo,
          english
            ? "Correction applied to the open document."
            : "Correction appliquée au document ouvert.",
        );
        await refresh();
      },
      english ? "Applying correction…" : "Application de la correction…",
    );
  }
  function changeProfile(s, t) {
    setProfile([s, t]);
    setStale(true);
    current.current = { ...current.current, section: s, track: t };
    autosave();
  }
  async function loadFrame() {
    const win = frame.current?.contentWindow,
      seq = ++generation.current;
    const alive = () => active.current && seq === generation.current;
    try {
      if (!win?.beSmartOffice)
        throw Error(
          "Impossible de charger l’éditeur. Rechargez-le pour continuer.",
        );
      await win.beSmartOffice.open(
        {
          bytes: await current.current.blob.arrayBuffer(),
          name: current.current.name,
          kind: k,
          language: localeRef.current,
        },
        {
          ready(api) {
            if (alive()) {
              editor.current = api;
              setReady(true);
              if (awaitingLocation.current?.anchor) {
                const target = awaitingLocation.current;
                awaitingLocation.current = null;
                requestAnimationFrame(() => {
                  if (alive())
                    api.focusLocation?.(
                      target.where,
                      target.anchor,
                      target.edit,
                    );
                });
              }
            }
          },
          changed() {
            if (alive()) {
              rev.current++;
              setDirty(true);
              setStale(true);
              {
                clearTimeout(readTimer.current);
                readTimer.current = setTimeout(
                  () => setReviewRequest((n) => n + 1),
                  1600,
                );
              }
              autosave();
            }
          },
          error(msg) {
            if (alive()) setError(msg);
          },
          open() {
            if (alive()) afterChange.current.open();
          },
          download() {
            if (alive()) afterChange.current.download();
          },
        },
      );
    } catch (e) {
      if (alive()) setError(e.message || "Impossible d’ouvrir le fichier.");
    }
  }
  afterChange.current = {
    open: () => picker.current?.click(),
    download: exportFile,
    save: snapshot,
  };
  useLayoutEffect(() => {
    active.current = true;
    const draft = { id: doc.id, flush: () => afterChange.current.save() };
    navigationDraft.current = draft;
    return () => {
      if (navigationDraft.current === draft) navigationDraft.current = null;
      active.current = false;
      clearTimeout(timer.current);
      clearTimeout(readTimer.current);
      if (rev.current !== saved.current)
        afterChange.current.save().catch(() => {});
    };
  }, []);
  useEffect(() => {
    function warn(e) {
      if (rev.current !== saved.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    }
    function hide() {
      if (
        document.visibilityState === "hidden" &&
        rev.current !== saved.current
      )
        afterChange.current.save().catch(() => {});
    }
    window.addEventListener("beforeunload", warn);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  function chooseIssue(issue) {
    select(selected === issue.id ? "" : issue.id);
    setAnswer(
      issue.suggestion ??
        (k === "slides" && issue.input ? issue.original || "" : ""),
    );
    setInfo("");
    setLocateNotice("");
    if (selected === issue.id) editor.current?.clearLocation?.();
    else if (
      issue.anchor &&
      !stale &&
      !window.matchMedia("(max-width: 760px)").matches
    )
      locate(issue.anchor, issue.where);
  }
  function editAt(anchor, where) {
    if (stale) return;
    showWord();
    if (window.matchMedia("(max-width: 760px)").matches) setPanel(false);
    if (ready)
      requestAnimationFrame(() =>
        editor.current?.focusLocation?.(where, anchor, true),
      );
    else awaitingLocation.current = { where, anchor, edit: true };
  }
  function locate(anchor, where) {
    if (stale) return;
    if (original && anchor?.page && reader.current?.focusLocation(anchor)) {
      setLocateNotice(
        (english ? "Original PDF · page " : "PDF original · page ") +
          anchor.page,
      );
      if (window.matchMedia("(max-width: 760px)").matches) setPanel(false);
      return;
    }
    if (original) {
      awaitingLocation.current = { where, anchor };
      showWord();
      if (window.matchMedia("(max-width: 760px)").matches) setPanel(false);
      if (!ready) return;
      awaitingLocation.current = null;
    }
    const found = editor.current?.focusLocation?.(where, anchor);
    setLocateNotice(
      found && k === "slides"
        ? english
          ? "Slide displayed in PowerPoint."
          : "Diapositive affichée dans PowerPoint."
        : found
          ? english
            ? "Passage highlighted in the document."
            : "Passage surligné dans le document."
          : english
            ? "The exact passage could not be located. Refresh the review."
            : "L’emplacement exact a changé ou ne peut pas être affiché. Actualisez la relecture.",
    );
    if (found && window.matchMedia("(max-width: 760px)").matches)
      setPanel(false);
  }
  return (
    <div
      className={
        "office-workspace " +
        (k === "slides" ? "office-slides" : "office-report")
      }
    >
      <input
        ref={picker}
        hidden
        type="file"
        accept=".docx,.pptx,.pdf"
        aria-label={
          english ? "Choose another document" : "Choisir un autre document"
        }
        onChange={(e) => {
          const next = e.target.files[0];
          e.target.value = "";
          if (next) quit(() => openAnother(next));
        }}
      />
      <div className="office-header">
        <button
          type="button"
          className="office-back"
          onClick={() => quit(leave)}
          disabled={!!busy}
          aria-label={english ? "Back to my workspace" : "Retour à mon atelier"}
          title={english ? "Back to my workspace" : "Retour à mon atelier"}
        >
          <ArrowLeft />
        </button>
        <span className="office-fileicon">
          <Icon />
        </span>
        <div className="office-identity">
          {original ? (
            <strong title={pdfName}>{pdfName}</strong>
          ) : fileTitle === null ? (
            <button
              type="button"
              className="office-rename"
              aria-label={(english ? "Rename " : "Renommer ") + doc.name}
              title={english ? "Rename document" : "Renommer le document"}
              onClick={() =>
                setFileTitle(doc.name.replace(/\.(docx|pptx)$/i, ""))
              }
            >
              <strong>{doc.name}</strong>
              <Pencil size={13} />
            </button>
          ) : (
            <input
              aria-label={english ? "Document name" : "Nom du document"}
              maxLength={160}
              autoFocus
              onFocus={(event) => event.target.select()}
              value={fileTitle}
              onChange={(event) => setFileTitle(event.target.value)}
              onBlur={finishRename}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.target.blur();
                if (event.key === "Escape") setFileTitle(null);
              }}
            />
          )}
          <small aria-live="polite">
            {dirty
              ? english
                ? "Saving…"
                : "Enregistrement…"
              : savedLocally
                ? english
                  ? "Saved on this device"
                  : "Enregistré sur cet appareil"
                : english
                  ? "In memory · download your copy"
                  : "Session en mémoire · téléchargez votre copie"}
          </small>
        </div>
        <div className="office-commands">
          <select
            className="office-locale"
            aria-label="Langue de l’éditeur / Editor language"
            value={locale}
            onChange={(event) => {
              const value = event.target.value;
              setLocale(value);
              try {
                localStorage.setItem("be-smart-editor-language", value);
              } catch {}
            }}
          >
            <option value="fr">FR</option>
            <option value="en">EN</option>
          </select>
          <button
            className="office-ghost"
            onClick={() => picker.current?.click()}
            disabled={!!busy}
            title={english ? "Open another file" : "Ouvrir un autre fichier"}
            aria-label={
              english ? "Open another file" : "Ouvrir un autre fichier"
            }
          >
            <Upload />
          </button>
          <button
            className={"office-review" + (panel ? " chosen" : "")}
            aria-expanded={panel}
            onClick={() => {
              setPanel(!panel);
              if (panel) editor.current?.clearLocation?.();
            }}
          >
            <BookOpenCheck />
            <span>{english ? "PFE review" : "Diagnostic PFE"}</span>
          </button>
          <button
            className="office-export"
            disabled={!!busy || !reviewReady}
            onClick={
              original ? () => download(doc.originalPdf, pdfName) : exportFile
            }
            title={
              original
                ? english
                  ? "Download original PDF"
                  : "Télécharger le PDF original"
                : english
                  ? "Download a copy"
                  : "Télécharger une copie"
            }
          >
            <Download />
            <span>{english ? "Download" : "Télécharger"}</span>
          </button>
        </div>
      </div>
      {hasPdf && (
        <div
          className="pdf-switch"
          role="group"
          aria-label={english ? "Document view" : "Vue du rapport"}
        >
          <button
            type="button"
            aria-pressed={original}
            onClick={() => setView("pdf")}
          >
            <ScanLine size={16} />
            {english ? "Original PDF" : "PDF original"}
          </button>
          <button type="button" aria-pressed={!original} onClick={showWord}>
            <Pencil size={15} />
            {english ? "Word copy" : "Copie Word"}
          </button>
          <small>
            {original
              ? english
                ? "Original layout"
                : "Mise en page d’origine"
              : english
                ? "Editable document"
                : "Document modifiable"}
          </small>
        </div>
      )}
      {doc.converted && !hasPdf && (
        <div className="office-pdf-note">
          {k === "report" ? (
            <>
              {english
                ? "Earlier text import. Reopen the PDF to see its pages and measure the headings."
                : "Ancien import texte. Rouvrez le PDF pour retrouver ses pages et mesurer les titres."}
              <button onClick={() => picker.current?.click()}>
                {english ? "Open PDF" : "Ouvrir le PDF"}
              </button>
            </>
          ) : english ? (
            "Editable copy of the text extracted from the PDF."
          ) : (
            "Copie éditable du texte extrait du PDF."
          )}
        </div>
      )}
      {openError && (
        <div className="office-notice" role="alert">
          {openError}
        </div>
      )}
      {error && (
        <div className="office-notice" role="alert">
          {error}
          <button
            aria-label={english ? "Dismiss message" : "Fermer le message"}
            onClick={() => setError("")}
          >
            <X />
          </button>
        </div>
      )}
      {!error && info && (
        <div className="office-notice ok" role="status">
          {info}
          <button
            aria-label={english ? "Dismiss message" : "Fermer le message"}
            onClick={() => setInfo("")}
          >
            <X />
          </button>
        </div>
      )}
      <div className="office-body">
        <div className="office-canvas">
          {hasPdf && (
            <div
              style={{ height: "100%", display: original ? "block" : "none" }}
            >
              <PdfReader
                file={doc.originalPdf}
                sizes={doc.pdfPageSizes}
                ref={reader}
                english={english}
              />
            </div>
          )}
          {wordStarted && (
            <iframe
              className={original ? "office-word-hidden" : undefined}
              aria-hidden={original || undefined}
              ref={frame}
              key={boot}
              title={
                k === "report"
                  ? english
                    ? "Word report editor"
                    : "Éditeur de rapport Word"
                  : english
                    ? "PowerPoint presentation editor"
                    : "Éditeur de présentation PowerPoint"
              }
              src="/edition/index.html"
              onLoad={loadFrame}
              allow="fullscreen; clipboard-write"
              allowFullScreen
              inert={!!busy || original}
            />
          )}
          {busy && (
            <div className="office-wait">
              <span>
                <LoaderCircle />
                {busy}
              </span>
            </div>
          )}
        </div>
        {panel && (
          <aside
            className={
              "office-panel" + (k === "report" ? " office-report-panel" : "")
            }
            aria-label={english ? "PFE review" : "Diagnostic PFE"}
          >
            <div className="office-panelhead">
              <span>
                <ScanLine />
              </span>
              <h2>
                {k === "slides"
                  ? english
                    ? "Defence review"
                    : "Diagnostic de soutenance"
                  : english
                    ? "PFE review"
                    : "Diagnostic PFE"}
              </h2>
              <button
                aria-label={english ? "Close review" : "Fermer le diagnostic"}
                onClick={() => {
                  setPanel(false);
                  editor.current?.clearLocation?.();
                }}
              >
                <PanelRightClose />
              </button>
            </div>
            <button
              className="office-profile"
              aria-expanded={profileEdit}
              onClick={() => setProfileEdit(!profileEdit)}
            >
              <span>
                <small>
                  {english ? "Programme guidelines" : "Référentiel du parcours"}
                </small>
                <strong>
                  {validSelection(...profile)
                    ? programName(...profile)
                    : english
                      ? "General guidelines"
                      : "Parcours général"}
                </strong>
              </span>
              <ChevronDown />
            </button>
            {profileEdit && (
              <SelectSection
                uiLanguage={locale}
                section={profile[0]}
                track={profile[1]}
                change={changeProfile}
              />
            )}
            {validSelection(...profile) && (
              <PersonalGuide
                key={JSON.stringify([profile, k])}
                profileKey={profile}
                kind={k}
                english={english}
                report={report}
                locate={locate}
                disabled={stale || !reviewReady}
                onTiming={setPersonalTime}
              />
            )}
            {k === "report" ? (
              <ReportReview
                original={original}
                textPages={doc.pdfTextPages}
                onEdit={editAt}
                report={report}
                english={english}
                selected={selected}
                onSelect={chooseIssue}
                onLocate={locate}
                onCorrect={correct}
                answer={answer}
                setAnswer={setAnswer}
                busy={busy || reading}
                stale={stale}
                ready={reviewReady}
                onRefresh={() => setReviewRequest((n) => n + 1)}
                locateNotice={locateNotice}
              />
            ) : (
              <DefenseReview
                personalTime={validSelection(...profile) ? personalTime : null}
                report={report}
                english={english}
                docId={doc.id}
                selected={selected}
                onSelect={chooseIssue}
                onLocate={locate}
                onCorrect={correct}
                answer={answer}
                setAnswer={setAnswer}
                busy={busy || reading}
                stale={stale}
                ready={reviewReady}
                onRefresh={() => setReviewRequest((n) => n + 1)}
                locateNotice={locateNotice}
                onDetail={() =>
                  run(
                    async () => detail(await snapshot(), k, ...actual()),
                    english ? "Opening review…" : "Ouverture du diagnostic…",
                  )
                }
              />
            )}
            <div className="office-text-tools">
              {[
                [
                  "plagiat",
                  FileSearch,
                  english ? "Check similarity" : "Vérifier les similitudes",
                ],
                [
                  "humanizer",
                  Feather,
                  english ? "Revise a passage" : "Reformuler un passage",
                ],
              ].map(([tool, ToolIcon, label]) => (
                <button
                  key={tool}
                  disabled={!!busy || !reviewReady}
                  onClick={() =>
                    run(
                      async () => reviewText(await snapshot(), tool),
                      english ? "Opening document…" : "Ouverture du document…",
                    )
                  }
                >
                  <ToolIcon size={15} />
                  {label}
                </button>
              ))}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
