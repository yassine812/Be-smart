"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Check,
  BookOpenCheck,
  ChevronDown,
  Download,
  Feather,
  FileSearch,
  ScanText,
  FileText,
  LoaderCircle,
  PanelRightClose,
  Pencil,
  Presentation,
  ScanLine,
  Upload,
  MoreHorizontal,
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
import {
  addVisit,
  correctedAnchor,
  currentAnchor,
} from "../lib/correction-navigation";
import { priorityIssues } from "../lib/report-actions";
import { correctReportFile } from "../lib/report-correction";
import ReportAdviser from "./ReportAdviser";
import "./report-desk.css";
import PdfReader from "./PdfReader";
import DefenseReview from "./DefenseReview";
import PersonalGuide from "./PersonalGuide";
import { reportLocation } from "./report-review-copy";
import { reportOnPages } from "../lib/report-pages";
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
  cloud,
  uiLanguage = "fr",
  owner,
  leave,
  openAnother,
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
    draftOwner = useRef(owner),
    afterChange = useRef({});
  draftOwner.current = doc.owner === "visiteur" ? owner : doc.owner;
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
    [rawReport, setReport] = useState(null),
    [pagination, setPagination] = useState(null),
    [stale, setStale] = useState(false);
  const report = useMemo(
    () => reportOnPages(rawReport, ready ? pagination : null, original),
    [rawReport, pagination, ready, original],
  );
  const [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [info, setInfo] = useState(""),
    [selected, select] = useState(""),
    [answer, setAnswer] = useState("");
  const [chatOpen, setChatOpen] = useState(false),
    [point, setPoint] = useState(null),
    [picking, setPicking] = useState(false),
    [callout, setCallout] = useState(null);
  const [reviewRequest, setReviewRequest] = useState(0),
    [reading, setReading] = useState(false),
    [locateNotice, setLocateNotice] = useState("");
  const [pageRequest, setPageRequest] = useState(null);
  const readTimer = useRef(null);
  const pendingCorrection = useRef(null);
  const [navigation, setNavigation] = useState({ entries: [], index: -1 });
  const [navigationError, setNavigationError] = useState(false);
  const pendingVisit = navigation.entries[navigation.index];
  function visit(issue, anchor, version, applied = false) {
    if (!anchor) return;
    const entry = {
      id: issue.id,
      title: issue.title || (english ? "Revised passage" : "Passage reformulé"),
      englishTitle: issue.en?.title,
      where: issue.where,
      anchor,
      applied,
      version,
    };
    setNavigation((old) => addVisit(old, entry));
    setNavigationError(false);
  }
  const [personalTime, setPersonalTime] = useState(null);
  const [fileTitle, setFileTitle] = useState(null);
  const k = doc.kind,
    Icon = k === "report" ? FileText : Presentation;
  const actual = () =>
    k === "report" && report?.programme
      ? [report.programme.section, report.programme.track]
      : validSelection(...profile)
        ? profile
        : [genericSchool, genericProgram];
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
      owner: draftOwner.current,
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
    } finally {
      locked.current = false;
      update(setBusy, "");
    }
  }
  useEffect(() => {
    if (
      (k !== "report" && !panel && !chatOpen && !pendingCorrection.current) ||
      (!reviewReady && k !== "report")
    ) {
      setReading(false);
      return;
    }
    const controller = new AbortController();
    const version = rev.current;
    const [section, track] = validSelection(...profile)
      ? profile
      : [genericSchool, genericProgram];
    if (
      report?.version === version &&
      report.requestSection === section &&
      report.requestTrack === track &&
      report.request === reviewRequest
    ) {
      setReading(false);
      return;
    }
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
        {
          file,
          kind: k,
          section,
          track,
          converted: !!row.converted,
          manualProfile: !!row.manualProfile,
        },
        controller.signal,
      );
      if (controller.signal.aborted || rev.current !== version) return;
      setReport({
        ...result,
        version,
        section: result.programme?.section || section,
        track: result.programme?.track || track,
        requestSection: section,
        requestTrack: track,
        request: reviewRequest,
      });
      setCallout(null);
      setPoint((previous) => {
        if (!previous?.text) return previous;
        const matches =
          result.passages?.filter((p) => p.text === previous.text) || [];
        const row =
          matches.length === 1
            ? matches[0]
            : matches.find((p) => p.paragraph === previous.paragraph);
        return row
          ? { ...previous, ...row, page: previous.page }
          : previous.page
            ? { page: previous.page }
            : null;
      });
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
  }, [
    k,
    k === "report" || reviewReady,
    k === "report" || panel || chatOpen,
    profile,
    reviewRequest,
    boot,
  ]);
  async function correct(issue, proposal, logo) {
    let applied = false;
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
        if (proposal && proposal.version !== report.version)
          throw Error(
            "Ce passage a changé. Demandez une nouvelle proposition.",
          );
        const fields = {
          kind: k,
          section,
          track,
          issue: issue.id,
          answer: proposal?.answer ?? answer,
          converted: !!current.current.converted,
          ...(proposal?.changes
            ? { changes: JSON.stringify(proposal.changes) }
            : {}),
        };
        const blob =
          k === "report"
            ? await correctReportFile(file, fields, logo)
            : await post("fix", { ...fields, file }, true);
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
        setPagination(null);
        const firstChange = proposal?.changes?.[0];
        visit(issue, issue.anchor || firstChange, report.version);
        pendingCorrection.current = {
          issue,
          answer: fields.answer,
          firstChange,
          version: rev.current,
        };
        awaitingLocation.current = null;
        if (hasPdf) showWord();
        if (window.matchMedia("(max-width: 760px)").matches) setPanel(false);
        update(setBoot, (n) => n + 1);
        update(setReport, null);
        update(select, "");
        update(setInfo, "");
        applied = true;
      },
      english ? "Applying correction…" : "Application de la correction…",
    );
    return applied;
  }
  function changeProfile(s, t) {
    setProfile([s, t]);
    setStale(true);
    current.current = {
      ...current.current,
      section: s,
      track: t,
      manualProfile: true,
    };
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
          point(chosen) {
            if (alive()) afterChange.current.pin(chosen);
          },
          pagination(index) {
            if (alive()) setPagination(index);
          },
          ready(api) {
            if (alive()) {
              editor.current = api;
              setReady(true);
              if (awaitingLocation.current?.anchor) {
                const target = awaitingLocation.current;
                awaitingLocation.current = null;
                requestAnimationFrame(() => {
                  if (!alive()) return;
                  const located = api.focusLocation?.(
                    target.where,
                    target.anchor,
                    target.edit,
                  );
                  if (located && target.issue) setCallout(target.issue);
                });
              }
            }
          },
          changed() {
            if (alive()) {
              rev.current++;
              setDirty(true);
              setStale(true);
              setCallout(null);
              setPoint((p) => (p?.page ? { page: p.page } : null));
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
    pin: attachPassage,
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
  useEffect(() => {
    const pending = pendingCorrection.current;
    if (!ready || !pending || report?.version !== pending.version) return;
    if (k === "report" && !pagination?.pageCount) return;
    const { issue, answer, firstChange } = pending;
    const anchor = correctedAnchor(issue, report, answer, firstChange);
    if (k === "report" && pagination?.pending && anchor && !anchor.page) return;
    pendingCorrection.current = null;
    const located =
      anchor && editor.current?.focusLocation?.(issue.where, anchor);
    if (Number.isInteger(issue.afterAnchor?.slide)) {
      setNavigation((old) => ({
        ...old,
        entries: old.entries.map((entry) =>
          entry.anchor.slide >= issue.afterAnchor.slide
            ? {
                ...entry,
                anchor: { ...entry.anchor, slide: entry.anchor.slide + 1 },
              }
            : entry,
        ),
      }));
    }
    if (anchor) visit(issue, anchor, report.version, true);
    // Carry rewritten passages forward so a previous visit can still be revisited.
    const before = firstChange || issue.anchor;
    if (
      before?.text &&
      anchor?.text &&
      before.text !== anchor.text &&
      !issue.id.startsWith("section-")
    ) {
      setNavigation((old) => ({
        ...old,
        entries: old.entries.map((entry) =>
          entry.anchor.paragraph === before.paragraph &&
          entry.anchor.text === before.text
            ? { ...entry, anchor }
            : entry,
        ),
      }));
    }
    setNavigationError(!located);
    if (!located)
      setInfo(
        english
          ? "Correction applied. The passage could not be displayed."
          : "Correction appliquée. L’emplacement exact n’a pas pu être affiché.",
      );
  }, [ready, report, pagination]);
  function followVisit(index) {
    setPageRequest(null);
    const entry = navigation.entries[index];
    if (!entry || !report) return;
    const row = currentAnchor(entry.anchor, report);
    const anchor =
      row && !original && row.quote
        ? { ...row, ...pagination?.resolve(row) }
        : row;
    setNavigation((old) => ({ ...old, index }));
    setCallout(null);
    setPoint(null);
    setInfo("");
    const finding =
      !entry.applied &&
      report.issues.find(
        (i) =>
          i.id === entry.id &&
          (i.anchor?.text
            ? i.anchor.text === anchor?.text
            : i.anchor?.region === anchor?.region &&
              i.anchor?.slide === anchor?.slide),
      );
    select(finding?.id || "");
    setAnswer(
      finding?.suggestion ||
        (finding?.input && k === "slides" ? finding.original || "" : ""),
    );
    if (original && anchor?.page && !entry.applied) {
      setNavigationError(!reader.current?.focusLocation(anchor));
    } else if (anchor) {
      if (original) showWord();
      if (!ready) awaitingLocation.current = { where: entry.where, anchor };
      setNavigationError(
        ready && !editor.current?.focusLocation?.(entry.where, anchor),
      );
    } else setNavigationError(true);
    if (window.matchMedia("(max-width: 760px)").matches) setPanel(false);
  }
  function chooseIssue(issue, fromArrow = false) {
    setPageRequest(null);
    select(selected === issue.id ? "" : issue.id);
    setAnswer(
      issue.suggestion ??
        (k === "slides" && issue.input ? issue.original || "" : ""),
    );
    setInfo("");
    setLocateNotice("");
    setPoint(null);
    if (selected === issue.id) {
      editor.current?.clearLocation?.();
      reader.current?.clear?.();
      setCallout(null);
    } else if (
      issue.anchor &&
      !stale &&
      (k === "report" ||
        fromArrow ||
        !window.matchMedia("(max-width: 760px)").matches)
    ) {
      visit(issue, issue.anchor, report.version);
      locate(issue.anchor, issue.where, issue);
      if (k === "report") setChatOpen(true);
    } else setCallout(null);
  }
  function editAt(anchor, where) {
    setPageRequest(null);
    if (stale) return;
    showWord();
    if (window.matchMedia("(max-width: 760px)").matches) setPanel(false);
    if (ready)
      requestAnimationFrame(() =>
        editor.current?.focusLocation?.(where, anchor, true),
      );
    else awaitingLocation.current = { where, anchor, edit: true };
  }
  function locate(anchor, where, issue, finalAttempt = false) {
    setPageRequest(null);
    setCallout(null);
    if (stale) return;
    if (original && anchor?.page && reader.current?.focusLocation(anchor)) {
      if (issue) setCallout(issue);
      setLocateNotice(
        (english ? "Original PDF · page " : "PDF original · page ") +
          anchor.page,
      );
      if (window.matchMedia("(max-width: 760px)").matches) setPanel(false);
      return;
    }
    if (original) {
      awaitingLocation.current = { where, anchor, issue };
      showWord();
      if (window.matchMedia("(max-width: 760px)").matches) setPanel(false);
      if (!ready) return;
      awaitingLocation.current = null;
    }
    if (
      k === "report" &&
      issue &&
      !anchor?.page &&
      (!pagination?.pageCount || pagination.pending) &&
      !finalAttempt
    ) {
      setPageRequest({
        id: issue.id,
        version: report.version,
      });
      setLocateNotice(english ? "Locating the page…" : "Recherche de la page…");
      return;
    }
    const found = editor.current?.focusLocation?.(where, anchor);
    if (found && issue && k === "report") setCallout(issue);
    setLocateNotice(
      found && k === "slides"
        ? english
          ? "Slide displayed in PowerPoint."
          : "Diapositive affichée dans PowerPoint."
        : found && anchor?.page
          ? "Page " + anchor.page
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
  useEffect(() => {
    if (
      !pageRequest ||
      selected !== pageRequest.id ||
      stale ||
      original ||
      report?.version !== pageRequest.version
    )
      return;
    const issue = report.issues.find((i) => i.id === selected);
    if (!issue) return;
    // Large imports publish distant sheets after their remarks are selectable.
    if (issue.anchor?.page || (pagination?.pageCount && !pagination.pending))
      locate(issue.anchor, issue.where, issue, true);
  }, [pageRequest, selected, report, pagination, stale, original]);
  function attachPassage(chosen) {
    setPageRequest(null);
    if (!chosen || k !== "report") return;
    const hits = chosen.text
      ? report?.passages?.filter((p) => p.text === chosen.text)
      : [];
    setPoint({ ...(hits?.length === 1 ? hits[0] : {}), ...chosen });
    select("");
    setCallout(null);
    setLocateNotice("");
  }
  useEffect(() => {
    if (ready)
      editor.current?.setPinnedPage?.(
        point?.page || callout?.anchor?.page || null,
      );
  }, [ready, point?.page, callout?.anchor?.page, boot]);
  async function readPage(page) {
    if (original) return report.passages.filter((p) => p.page === page);
    return (await editor.current?.pagePassages?.(page)) || [];
  }
  function choosePoint() {
    if (picking) {
      editor.current?.cancelPick?.();
      setPicking(false);
      return;
    }
    setChatOpen(true);
    setPicking(true);
    setCallout(null);
    editor.current?.clearLocation?.();
    if (window.matchMedia("(max-width: 760px)").matches) setPanel(false);
    if (original) return;
    if (!editor.current?.pickPassage) {
      setPicking(false);
      return;
    }
    editor.current.pickPassage((chosen) => {
      setPicking(false);
      if (!chosen) return;
      attachPassage(chosen);
    });
  }
  useEffect(() => {
    if (!picking) return;
    function escape(event) {
      if (event.key === "Escape") {
        editor.current?.cancelPick?.();
        setPicking(false);
      }
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [picking]);
  function pickPdf(event) {
    if (!original) return;
    const el = event.target.closest(".pdf-page");
    if (!el) return;
    const bounds = el.getBoundingClientRect(),
      page = Number(el.dataset.page);
    const x = (event.clientX - bounds.left) / bounds.width,
      y = (event.clientY - bounds.top) / bounds.height;
    const row = report?.passages
      ?.filter((p) => p.page === page && p.bbox)
      .find(
        ({ bbox: [l, t, w, h] }) =>
          x >= l && x <= l + w && y >= t && y <= t + h,
      );
    const anchor = row || {
      page,
      bbox: [Math.max(0, x - 0.02), Math.max(0, y - 0.015), 0.04, 0.03],
      text: "",
    };
    if (picking) reader.current?.focusLocation(anchor);
    attachPassage(anchor);
    setPicking(false);
  }
  function discuss(issue) {
    select(issue.id);
    setPoint(null);
    setChatOpen(true);
    setCallout(null);
    if (window.matchMedia("(max-width: 760px)").matches) setPanel(false);
    requestAnimationFrame(() =>
      document.querySelector(".adviser-compose input")?.focus(),
    );
  }
  const textTools = (
    <div className="office-text-tools">
      {[
        ["detection-ia", ScanText, english ? "AI detection" : "Détection IA"],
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
  );
  const languageControl = (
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
  );
  const currentIssue = report?.issues.find((i) => i.id === selected);
  const visitTitle =
    english && pendingVisit?.englishTitle
      ? pendingVisit.englishTitle
      : pendingVisit?.title;
  const nextUnvisited = (
    k === "report" ? priorityIssues(report) : report?.issues || []
  ).find(
    (i) =>
      i.anchor &&
      !navigation.entries.some(
        (e) =>
          !e.applied &&
          e.id === i.id &&
          (e.version === report.version ||
            (i.anchor.text && i.anchor.text === e.anchor.text)),
      ),
  );
  const navDisabled = !!busy || stale || !reviewReady || !report;
  const note =
    callout &&
    (english && callout.en ? { ...callout, ...callout.en } : callout);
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
          {k === "report" ? (
            <details className="desk-options">
              <summary
                aria-label={
                  english ? "Document options" : "Options du document"
                }
                title={english ? "Document options" : "Options du document"}
              >
                <MoreHorizontal size={20} />
              </summary>
              <div>
                <button
                  type="button"
                  onClick={() => setProfileEdit(!profileEdit)}
                >
                  {english ? "Programme and guide" : "Parcours et guide"}
                </button>
                {profileEdit && (
                  <div className="desk-programme">
                    <p>
                      {[report?.programme?.school, report?.programme?.programme]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <SelectSection
                      uiLanguage={locale}
                      section={actual()[0]}
                      track={actual()[1]}
                      change={changeProfile}
                    />
                    {validSelection(...actual()) && (
                      <PersonalGuide
                        key={actual().join("/")}
                        profileKey={actual()}
                        kind={k}
                        english={english}
                        report={report}
                        locate={locate}
                        disabled={stale || !reviewReady}
                      />
                    )}
                  </div>
                )}
                {textTools}
                <label>
                  {english ? "Editor language" : "Langue de l’éditeur"}
                  {languageControl}
                </label>
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={(event) => {
                    event.currentTarget.closest("details").open = false;
                    picker.current?.click();
                  }}
                >
                  <Upload size={14} />
                  {english ? "Open another file" : "Ouvrir un autre fichier"}
                </button>
              </div>
            </details>
          ) : (
            <>
              {languageControl}{" "}
              <button
                className="office-ghost"
                onClick={() => picker.current?.click()}
                disabled={!!busy}
                title={
                  english ? "Open another file" : "Ouvrir un autre fichier"
                }
                aria-label={
                  english ? "Open another file" : "Ouvrir un autre fichier"
                }
              >
                <Upload />
              </button>
            </>
          )}
          <button
            className={"office-review" + (panel ? " chosen" : "")}
            aria-expanded={panel}
            onClick={() => {
              setPanel(!panel);
              if (panel) editor.current?.clearLocation?.();
            }}
          >
            <BookOpenCheck />
            <span>
              {k === "report"
                ? english
                  ? "Review"
                  : "Diagnostic"
                : english
                  ? "PFE review"
                  : "Diagnostic PFE"}
            </span>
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
            <span>
              {k === "report"
                ? english
                  ? "Export"
                  : "Exporter"
                : english
                  ? "Download"
                  : "Télécharger"}
            </span>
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
        <div className="desk-column">
          {pendingVisit && (
            <nav
              className="correction-nav"
              aria-label={
                english ? "Correction history" : "Parcours des corrections"
              }
            >
              <div aria-live="polite">
                {pendingVisit.applied ? (
                  <Check size={16} />
                ) : (
                  <MapPin size={15} />
                )}
                <span>
                  {navigationError
                    ? english
                      ? "Location unavailable"
                      : "Emplacement indisponible"
                    : pendingVisit.applied
                      ? english
                        ? "Correction applied"
                        : "Correction appliquée"
                      : english
                        ? "Reviewing"
                        : "Point examiné"}{" "}
                  <b>{visitTitle}</b>
                </span>
              </div>
              <button
                type="button"
                disabled={navDisabled || navigation.index < 1}
                onClick={() => followVisit(navigation.index - 1)}
                title={
                  english ? "Previous correction" : "Correction précédente"
                }
                aria-label={
                  english ? "Previous correction" : "Correction précédente"
                }
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                disabled={
                  navDisabled ||
                  !(
                    navigation.index + 1 < navigation.entries.length ||
                    nextUnvisited
                  )
                }
                onClick={() =>
                  navigation.index + 1 < navigation.entries.length
                    ? followVisit(navigation.index + 1)
                    : chooseIssue(nextUnvisited, true)
                }
                title={english ? "Next correction" : "Correction suivante"}
                aria-label={english ? "Next correction" : "Correction suivante"}
              >
                <ChevronRight size={18} />
              </button>
            </nav>
          )}
          <div
            className={"office-canvas" + (picking ? " is-pointing" : "")}
            onClickCapture={pickPdf}
          >
            {hasPdf && (
              <div
                style={{ height: "100%", display: original ? "block" : "none" }}
              >
                <PdfReader
                  file={doc.originalPdf}
                  pinnedPage={point?.page}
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
            {note && !stale && (
              <div className="desk-callout" role="status">
                <div>
                  <small>
                    {k === "report"
                      ? reportLocation(note.where, english)
                      : note.where}
                  </small>
                  <strong>{note.title}</strong>
                  <p>{note.observed}</p>
                  <p>{note.action}</p>
                  {!panel && (
                    <button
                      className="desk-discuss"
                      type="button"
                      onClick={() => setPanel(true)}
                    >
                      {english ? "Review correction" : "Voir la correction"}
                    </button>
                  )}
                  <button
                    className="desk-discuss"
                    type="button"
                    onClick={() => discuss(callout)}
                  >
                    {english ? "Ask the reviewer" : "En parler au rapporteur"}
                  </button>
                </div>
                <button
                  aria-label={
                    english ? "Close annotation" : "Fermer l’annotation"
                  }
                  onClick={() => setCallout(null)}
                >
                  <X size={15} />
                </button>
              </div>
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
          {k === "report" && (
            <ReportAdviser
              key={doc.id}
              report={report}
              english={english}
              cloud={cloud}
              readPage={readPage}
              onApply={correct}
              onReference={(i) => {
                if (i) {
                  select(i.id);
                  setAnswer(i.suggestion ?? "");
                  if (i.anchor) locate(i.anchor, i.where);
                }
              }}
              disabled={!!busy || !reviewReady || stale}
              open={chatOpen}
              setOpen={setChatOpen}
              issue={currentIssue}
              point={point}
              picking={picking}
              choosePoint={choosePoint}
              clearPoint={() => {
                setPoint(null);
                setCallout(null);
                select("");
                editor.current?.clearLocation?.();
                reader.current?.clear?.();
              }}
              onLocate={(a, w) => {
                if (
                  Number.isInteger(a.paragraph) ||
                  a.region ||
                  a.blockId ||
                  original
                )
                  locate(a, w);
                else if (a.page) editor.current?.showPage?.(a.page);
              }}
            />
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
            {k === "slides" && (
              <>
                <button
                  className="office-profile"
                  aria-expanded={profileEdit}
                  onClick={() => setProfileEdit(!profileEdit)}
                >
                  <span>
                    <small>
                      {english
                        ? "Programme guidelines"
                        : "Référentiel du parcours"}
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
              </>
            )}
            {k === "report" ? (
              <ReportReview
                onDiscuss={discuss}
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
            {k === "slides" && textTools}
          </aside>
        )}
      </div>
    </div>
  );
}
