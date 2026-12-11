"use client";
import { interfaceText } from "../lib/interface-copy";
import { useState, useEffect, useRef } from "react";
import {
  LayoutDashboard,
  FolderOpen,
  NotebookPen,
  BookOpen,
  GraduationCap,
  Layers,
  Menu,
  X,
  FileText,
  Presentation,
  Mic,
  MapPin,
  CloudUpload,
  ScanLine,
  BookOpenCheck,
  AudioLines,
  Plus,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Download,
  Coins,
  Check,
  LoaderCircle,
  Search,
  SlidersHorizontal,
  Files,
  ClipboardCheck,
  Info,
  LogIn,
  History,
  ExternalLink,
  RefreshCw,
  LibraryBig,
  FileCheck2,
  FileSearch,
} from "lucide-react";
import {
  schools,
  programCount,
  schoolName,
  programName,
  validSelection,
  historicalProfile,
  genericSchool,
  genericProgram,
  matchingGuides,
  profileFor,
} from "../lib/catalog";
import {
  post,
  extractPdf,
  stored,
  download,
  replaceDraftBlob,
} from "../lib/client";
import Studio, { KindTabs } from "./Studio";
import { SelectSection } from "./AcademicProfile";
import Resources from "./Resources";
import Integrity from "./Integrity";
import AccountForm from "./AccountForm";
import OfficeWorkspace from "./OfficeWorkspace";
import { LanguageSelector, useUiLanguage } from "./InterfaceLanguage";
import Landing, { Brand } from "./Landing";
const nav = [
  ["atelier", "Mon atelier", LayoutDashboard],
  ["documents", "Mes documents", FolderOpen],
  ["studio", "Studio de rédaction", NotebookPen],
  ["guides", "Formations et guides", LibraryBig],
  ["plagiat", "Plagiat et style", FileSearch],
];
const labels = {
  ...Object.fromEntries(nav.map(([key, label]) => [key, label])),
  results: "Diagnostic",
  humanizer: "Plagiat et style",
  credits: "Mes crédits",
};
const fileEnding = (k) => (k === "report" ? "docx" : "pptx");
const typeLabel = (k) => (k === "report" ? "Rapport" : "Présentation");
function Wave() {
  return (
    <div className="wave" aria-hidden="true">
      {[
        4, 8, 15, 9, 22, 33, 16, 43, 24, 38, 53, 26, 44, 32, 16, 25, 11, 20, 9,
        5, 12, 6, 3,
      ].map((n, i) => (
        <i key={i} style={{ height: n + "px" }} />
      ))}
    </div>
  );
}
function Hero({ uiLanguage }) {
  const translate = interfaceText(uiLanguage);
  return (
    <div className="hero">
      <div className="hero-copy">
        <div className="hero-loc">
          <span className="flag" aria-hidden="true">
            ☾
          </span>{" "}
          {translate("Tunisie")} <span className="middot">/</span>{" "}
          {translate("Espace étudiant")}
        </div>
        <h1>
          {translate("Votre atelier")} <em>{translate("PFE.")}</em>
        </h1>
        <p>
          {translate("Relisez votre rapport, préparez votre soutenance")}
          <br className="widebr" />{" "}
          {translate("et rédigez à partir de vos idées.")}
        </p>
      </div>
      <div className="hero-art">
        <img src="/editor-report.svg" alt="" />
      </div>
    </div>
  );
}
export default function Atelier() {
  const [uiLanguage, setUiLanguage] = useUiLanguage();
  const translate = interfaceText(uiLanguage);
  const [view, V] = useState("home"),
    [mobile, M] = useState(false),
    [section, S] = useState(""),
    [track, T] = useState(""),
    [kind, K] = useState("report"),
    [file, F] = useState(null),
    [drag, G] = useState(false);
  const [doc, setDoc] = useState(null),
    [docId, setDocId] = useState(""),
    [reviewSource, setReviewSource] = useState(null);
  const [account, A] = useState(null),
    [accountReady, setAccountReady] = useState(false),
    [rows, H] = useState([]),
    [result, R] = useState(null),
    [payload, P] = useState(null),
    [busy, B] = useState(""),
    [error, E] = useState(""),
    [modal, Q] = useState(""),
    [answers, U] = useState({}),
    [active, I] = useState(""),
    [filter, Y] = useState("all"),
    [recentLimit, RL] = useState(10),
    [note, N] = useState(""),
    [progress, Z] = useState(0);
  const navigationDraft = useRef(null);
  const resumeAfterLogin = useRef(null);
  const input = useRef(),
    dialog = useRef(),
    currentRun = useRef(false);
  async function refresh() {
    try {
      const r = await fetch("/api/atelier/status", { cache: "no-store" });
      if (r.ok) {
        const a = await r.json();
        A(a);
        return a;
      }
    } catch {
    } finally {
      setAccountReady(true);
    }
  }
  useEffect(() => {
    try {
      const [s, t] = JSON.parse(
        sessionStorage.getItem("marsa-profile") || "[]",
      );
      if (validSelection(s, t)) {
        S(s);
        T(t);
      }
    } catch {}
  }, []);
  const owner = account?.account || "visiteur";
  const reviewingDraft = reviewSource?.owner === owner ? reviewSource : null;
  useEffect(() => {
    if (view !== "plagiat" && view !== "humanizer") setReviewSource(null);
  }, [view]);
  async function history(who = owner) {
    try {
      const all = await stored("getAll");
      H(all.filter((x) => x.owner === who).sort((a, b) => b.time - a.time));
    } catch {
      H([]);
    }
  }
  useEffect(() => {
    refresh();
    const sync = () => refresh();
    window.addEventListener("focus", sync);
    return () => window.removeEventListener("focus", sync);
  }, []);
  useEffect(() => {
    history(owner);
  }, [owner]);
  useEffect(() => {
    const read = async () => {
      const hash = location.hash.slice(1);
      const draft = navigationDraft.current;
      if (draft && hash !== "edition/" + draft.id) {
        try {
          await draft.flush();
        } catch (error) {
          if (location.hash.slice(1) === hash) {
            window.history.replaceState(null, "", "#edition/" + draft.id);
            E(error.message);
          }
          return;
        }
        if (location.hash.slice(1) !== hash) return;
      }
      const edition = /^edition\/([a-z0-9-]+)$/i.exec(hash);
      if (edition) {
        setDocId(edition[1]);
        V("editor");
        M(false);
        return;
      }
      const format = /^atelier\/(report|slides)$/.exec(hash)?.[1];
      const v = format ? "atelier" : hash;
      if (format) {
        K(format);
        F(null);
      }
      if (
        [
          "home",
          "atelier",
          "documents",
          "studio",
          "guides",
          "credits",
          "plagiat",
          "humanizer",
        ].includes(v)
      )
        V(v);
      else if (v === "results" && result) V(v);
      else V("home");
      M(false);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [!!result]);
  useEffect(() => {
    if (!modal) return;
    const el = dialog.current;
    el?.showModal();
    return () => {
      el?.close();
      if (modal === "login") {
        resumeAfterLogin.current?.(null);
        resumeAfterLogin.current = null;
      }
    };
  }, [modal]);
  useEffect(() => {
    const order = new URLSearchParams(location.search).get("paiement");
    if (order) {
      try {
        localStorage.setItem("marsa-order", order);
      } catch {}
      location.hash = "credits";
      V("credits");
    }
  }, []);
  const openDocumentMatches =
    doc?.id === docId && (doc?.owner === owner || doc?.owner === "visiteur");
  useEffect(() => {
    if (view !== "editor" || !docId || !accountReady || openDocumentMatches)
      return;
    let cancelled = false;
    stored("get", docId)
      .then((row) => {
        if (cancelled) return;
        if (row?.owner === owner) setDoc(row);
        else {
          go("documents");
          E(
            translate(
              "Ce document est disponible dans le navigateur et le compte qui l’ont enregistré.",
            ),
          );
        }
      })
      .catch(() => {
        if (!cancelled) {
          go("atelier");
          E(translate("Impossible de rouvrir la copie locale."));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [view, docId, openDocumentMatches, accountReady, owner]);
  useEffect(() => {
    if (view === "documents") history(owner);
  }, [view, owner]);
  function go(v) {
    if (currentRun.current) return;
    V(v);
    location.hash = v;
    M(false);
    E("");
    N("");
    window.scrollTo({ top: 0 });
  }
  function choose(s, t = "") {
    try {
      sessionStorage.setItem("marsa-profile", JSON.stringify([s, t]));
    } catch {}
    S(s);
    T(t);
    E("");
  }
  function chooseKind(k) {
    if (k !== kind) {
      F(null);
      K(k);
      E("");
    }
  }
  async function startEditor(
    f,
    k = kind,
    s = section,
    t = track,
    previous = null,
  ) {
    if (!f || currentRun.current) return;
    const extension = f.name.split(".").pop().toLowerCase();
    if (!["docx", "pptx", "pdf"].includes(extension)) {
      E(translate("Choisissez un document DOCX, PPTX ou PDF."));
      return;
    }
    const reportPdf = extension === "pdf" && k === "report";
    if (f.size > (reportPdf ? 25 : 10) * 1024 * 1024) {
      E(
        translate(
          reportPdf
            ? "Le PDF du rapport dépasse 25 Mo."
            : "La taille maximale est de 10 Mo.",
        ),
      );
      return;
    }
    currentRun.current = true;
    B(translate("Ouverture du fichier…"));
    E("");
    N("");
    try {
      const editorOwner = accountReady
        ? owner
        : (await refresh())?.account || "visiteur";
      const actualKind =
        extension === "docx" ? "report" : extension === "pptx" ? "slides" : k;
      let source = f,
        converted = previous?.converted || false;
      let originalPdf = previous?.originalPdf,
        pdfPageSizes = previous?.pdfPageSizes,
        pdfTextPages = previous?.pdfTextPages;
      if (extension === "pdf" && actualKind === "report") {
        const { importPdfReport } = await import("../lib/import-pdf-report.js");
        const prepared = await importPdfReport(
          f,
          s || genericSchool,
          t || genericProgram,
          uiLanguage,
          (page, total) => {
            B(
              uiLanguage === "en"
                ? `Reading PDF pages · ${page}/${total}`
                : `Lecture du PDF · ${page}/${total}`,
            );
          },
        );
        source = prepared.file;
        originalPdf = f;
        pdfPageSizes = prepared.pageSizes;
        pdfTextPages = prepared.textPages;
        converted = true;
      } else if (extension === "pdf") {
        const pages = JSON.parse(await extractPdf(f));
        const { makeDeck } = await import("../lib/export.js");
        const bytes = await makeDeck(
          pages.map((page) => {
            const [title, ...lines] = page.split("\n");
            return { title: title || " ", body: lines.join("\n") };
          }),
          s || genericSchool,
          true,
          t || genericProgram,
          uiLanguage,
        );
        source = new File(
          [bytes],
          f.name.replace(/\.pdf$/i, "." + fileEnding(actualKind)),
        );
        converted = true;
      }
      const row = {
        id: previous?.action === "Édition" ? previous.id : crypto.randomUUID(),
        action: "Édition",
        name: source.name,
        blob: source,
        owner: editorOwner,
        kind: actualKind,
        section: s,
        track: t,
        converted,
        originalPdf,
        pdfPageSizes,
        pdfTextPages,
        time: Date.now(),
      };
      try {
        await stored("put", row);
      } catch {
        row.volatile = true;
      }
      K(actualKind);
      F(source);
      setDoc(row);
      setDocId(row.id);
      V("editor");
      location.hash = "edition/" + row.id;
      M(false);
      window.scrollTo(0, 0);
    } catch (e) {
      E(e.message || translate("Impossible d’ouvrir le fichier."));
    } finally {
      B("");
      currentRun.current = false;
    }
  }
  function pick(f) {
    startEditor(f);
  }
  async function remember(
    blob,
    name,
    action,
    k = kind,
    s = section,
    t = track,
    diag = null,
    source = null,
  ) {
    try {
      await stored("put", {
        id: crypto.randomUUID(),
        name,
        action,
        owner,
        kind: k,
        section: s,
        track: t,
        blob,
        time: Date.now(),
        diag,
        source,
      });
      await history();
    } catch {
      N(translate("La sauvegarde sur cet appareil est indisponible."));
    }
  }
  async function save(blob, name, action) {
    const safe = name.replace(/[\\/:*?"<>|]/g, "-");
    download(blob, safe);
    await remember(blob, safe, action);
  }
  async function analyze(
    f = file,
    k = kind,
    s = section,
    t = track,
    saveHistory = true,
    sourceDraftId = null,
  ) {
    if (!f || currentRun.current) return;
    currentRun.current = true;
    B(translate("Lecture du document…"));
    E("");
    N("");
    try {
      const p = {
        kind: k,
        section: s,
        track: t,
        manualProfile: !!sourceDraftId,
      };
      if (f.name.toLowerCase().endsWith(".pdf") && k === "report") {
        const { importPdfReport } = await import("../lib/import-pdf-report.js");
        const prepared = await importPdfReport(f, s, t, uiLanguage);
        p.file = prepared.file;
        p.converted = true;
      } else if (f.name.toLowerCase().endsWith(".pdf"))
        p.pages = await extractPdf(f);
      else p.file = f;
      B(translate("Vérification du référentiel…"));
      const r = await post("inspect", p);
      if (r.programme) {
        s = p.section = r.programme.section;
        t = p.track = r.programme.track;
      }
      F(f);
      R({ ...r, name: f.name, k, s, t, pdf: !!p.pages, sourceDraftId });
      P(p);
      U({});
      I("");
      Y("all");
      RL(10);
      V("results");
      location.hash = "results";
      window.scrollTo({ top: 0 });
      if (saveHistory) await remember(f, f.name, "Analyse", k, s, t, r);
    } catch (e) {
      E(e.message);
    } finally {
      B("");
      currentRun.current = false;
    }
  }
  async function createBlank() {
    if (busy || currentRun.current) return;
    B(translate("Création du document…"));
    E("");
    try {
      const { blankOffice } = await import("../lib/export.js");
      const bytes = await blankOffice(
        kind,
        section || genericSchool,
        track || genericProgram,
        uiLanguage,
      );
      const label =
        kind === "report"
          ? translate("Mon rapport")
          : translate("Ma présentation");
      await startEditor(new File([bytes], label + "." + fileEnding(kind)));
    } catch (e) {
      E(e.message);
    } finally {
      B("");
    }
  }
  async function sample() {
    if (busy) return;
    E("");
    try {
      const ext = fileEnding(kind);
      const response = await fetch("/exemples/exemple." + ext);
      if (!response.ok) throw Error(translate("Exemple indisponible."));
      const name =
        translate(kind === "report" ? "Mon rapport" : "Ma présentation") +
        "." +
        ext;
      const f = new File([await response.blob()], name);
      await startEditor(f, kind, section, track);
    } catch (e) {
      E(e.message);
    }
  }
  function handleError(e) {
    if (e.status === 401) {
      Q("login");
      if (e.resume)
        return new Promise((resolve) => {
          resumeAfterLogin.current?.(null);
          resumeAfterLogin.current = resolve;
        });
    }
    if (e.status === 402) Q("limit");
  }
  async function fix(issue) {
    if (busy || currentRun.current) return;
    currentRun.current = true;
    B(translate("Application de la correction…"));
    E("");
    N("");
    try {
      const blob = await post(
        "fix",
        {
          ...payload,
          issue: issue.id,
          answer: answers[issue.id] ?? issue.suggestion ?? "",
        },
        true,
      );
      const suffix = fileEnding(result.k),
        name =
          result.name.replace(/\.[^.]+$/, "").replace(/ · corrigé$/, "") +
          " · corrigé." +
          suffix;
      const corrected = new File([blob], name, { type: blob.type });
      download(blob, name);
      await remember(
        corrected,
        name,
        "Correction",
        result.k,
        result.s,
        result.t,
      );
      await refresh();
      const p = {
        file: corrected,
        kind: result.k,
        section: result.s,
        track: result.t,
      };
      const next = await post("inspect", p);
      R({ ...next, k: result.k, s: result.s, t: result.t, name, pdf: false });
      P(p);
      F(corrected);
      I("");
      U({});
      N(
        translate(
          "Correction appliquée. Le diagnostic porte maintenant sur la copie téléchargée.",
        ),
      );
    } catch (e) {
      E(e.message);
      handleError(e);
    } finally {
      B("");
      currentRun.current = false;
    }
  }
  async function pay() {
    E("");
    B(translate("Ouverture du paiement…"));
    try {
      const r = await post("checkout", { kind });
      localStorage.setItem("marsa-order", r.id);
      location.assign(r.url);
    } catch (e) {
      handleError(e);
      E(e.message);
    } finally {
      B("");
    }
  }
  async function verify() {
    const id = localStorage.getItem("marsa-order") || account?.pending;
    if (!id) return;
    B(translate("Vérification du paiement…"));
    E("");
    try {
      const r = await post("verify", { order: id });
      if (r.settled) {
        localStorage.removeItem("marsa-order");
        await refresh();
        N(translate("Paiement confirmé. Vos crédits sont disponibles."));
      } else
        N(
          translate(
            "Le règlement est encore en attente de confirmation par Konnect.",
          ),
        );
    } catch (e) {
      handleError(e);
      E(e.message);
    } finally {
      B("");
    }
  }
  async function openDoc(x) {
    if (busy) return;
    const [school, program] = historicalProfile(x.section, x.track);
    choose(school, program);
    K(x.kind);
    const f = new File([x.blob], x.name, { type: x.blob.type });
    await startEditor(f, x.kind, school, program, x);
  }
  async function applyPassage(passage, original, replacement) {
    const source = reviewingDraft;
    const current = source && (await stored("get", source.id));
    const conflict =
      "La copie a changé. Rouvrez-la avant d’appliquer la reformulation.";
    if (
      !current ||
      current.owner !== owner ||
      current.blob.size !== source.file.size
    )
      throw Error(conflict);
    const [draftBuffer, sourceBuffer] = await Promise.all([
      current.blob.arrayBuffer(),
      source.file.arrayBuffer(),
    ]);
    const bytes = new Uint8Array(draftBuffer),
      expected = new Uint8Array(sourceBuffer);
    if (!bytes.every((byte, i) => byte === expected[i])) throw Error(conflict);
    const { reviseOfficePassage } = await import("../lib/style-passage");
    const updated = reviseOfficePassage(
      bytes,
      current.kind,
      passage,
      original,
      replacement,
    );
    const blob = new Blob([updated], { type: current.blob.type });
    const saved = await replaceDraftBlob(current, blob);
    setDoc(saved);
    F(new File([blob], saved.name, { type: blob.type }));
    location.hash = "edition/" + saved.id;
  }
  const filtered =
    result?.issues.filter((x) => filter === "all" || x.fix) || [];
  const status = error ? (
    <p className="error" role="alert">
      {error}
    </p>
  ) : null;
  const msg = note ? (
    <p className="success" role="status">
      {note}
    </p>
  ) : null;
  const busytext = busy ? (
    <p className="loading" role="status">
      <LoaderCircle />
      {busy}
    </p>
  ) : null;
  const logged = account?.signed;
  if (view === "home") {
    return (
      <Landing
        uiLanguage={uiLanguage}
        setUiLanguage={setUiLanguage}
        schools={schools.length}
        programs={programCount}
        enter={(page, format) => {
          if (format) chooseKind(format);
          go(page);
        }}
      />
    );
  }
  return (
    <div className={"shell" + (view === "editor" ? " editing-shell" : "")}>
      <a
        href="#main"
        className="skip"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main")?.focus();
        }}
      >
        {translate("Aller au contenu")}
      </a>
      {mobile && (
        <button
          className="scrim"
          aria-label={translate("Fermer le menu")}
          onClick={() => M(false)}
        />
      )}
      <aside className={"sidebar " + (mobile ? "open" : "")}>
        <button
          className="brandbtn"
          onClick={() => go("home")}
          aria-label={translate("Be Smart, accueil")}
        >
          <Brand />
        </button>
        <span className="side-label">{translate("ESPACE DE TRAVAIL")}</span>
        <nav>
          {nav.map(([v, l, Icon]) => (
            <button
              key={v}
              className={
                view === v ||
                (view === "results" && v === "atelier") ||
                (view === "humanizer" && v === "plagiat")
                  ? "active"
                  : ""
              }
              aria-current={view === v ? "page" : undefined}
              onClick={() => go(v)}
            >
              <Icon />
              {translate(l)}
            </button>
          ))}
        </nav>
        <div className="side-bottom">
          <div className="sidecredit">
            <div className="line">
              <div className="coin">
                <Coins />
              </div>
              <b>{translate("Mes crédits")}</b>
            </div>
            <p>
              {account?.balances
                ? uiLanguage === "en"
                  ? account.balances.report +
                    " report · " +
                    account.balances.slides +
                    " presentation"
                  : account.balances.report +
                    " rapport · " +
                    account.balances.slides +
                    " présentation"
                : translate("3 essais gratuits par format")}
            </p>
            <button className="creditlink" onClick={() => go("credits")}>
              {translate("Voir mon forfait")} <ChevronRight />
            </button>
          </div>
          <div className="profile">
            <span>
              <GraduationCap />
            </span>
            <div>
              <b>{translate("Espace étudiant")}</b>
              <small>{translate("Atelier personnel")}</small>
            </div>
          </div>
        </div>
      </aside>
      <div className="mainarea">
        <header>
          <div className="line">
            <button
              className="mobilemenu"
              aria-label={translate("Ouvrir le menu")}
              onClick={() => M(true)}
            >
              <Menu />
            </button>
            <span className="crumb">{translate("Espace étudiant")}</span>
            <span className="crumb slash">/</span>
            <b>{translate(labels[view])}</b>
          </div>
          <div className="line account-actions">
            <LanguageSelector value={uiLanguage} onChange={setUiLanguage} />
            {account?.ownAccounts && (
              <button
                className="account-link"
                onClick={async () => {
                  if (!logged) return Q("login");
                  try {
                    const response = await fetch("/api/auth/sign-out", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: "{}",
                    });
                    if (response.ok) {
                      window.location.hash = "atelier";
                      window.location.reload();
                    } else E(translate("La déconnexion a échoué. Réessayez."));
                  } catch {
                    E(translate("La déconnexion a échoué. Réessayez."));
                  }
                }}
              >
                {logged ? translate("Déconnexion") : translate("Connexion")}
              </button>
            )}
            <button className="creditbadge" onClick={() => go("credits")}>
              <span className="creditdot" />
              {account?.balances
                ? uiLanguage === "en"
                  ? `${account.balances[kind] ?? 0} ${translate(typeLabel(kind)).toLowerCase()} credit${account.balances[kind] === 1 ? "" : "s"}`
                  : (account.balances[kind] ?? 0) +
                    " crédit" +
                    (account.balances[kind] === 1 ? "" : "s") +
                    " " +
                    typeLabel(kind).toLowerCase()
                : translate("3 essais par format")}
            </button>
          </div>
        </header>
        <main id="main" tabIndex={-1}>
          {view === "editor" &&
            (openDocumentMatches && accountReady ? (
              <OfficeWorkspace
                cloud={!!(account?.cloudAI && account?.account)}
                uiLanguage={uiLanguage}
                key={doc.id}
                doc={doc}
                navigationDraft={navigationDraft}
                owner={owner}
                openError={error}
                onPersist={(row) =>
                  setDoc((prior) => (prior?.id === row.id ? row : prior))
                }
                leave={() => go("atelier")}
                openAnother={(f) =>
                  startEditor(f, doc.kind, doc.section, doc.track)
                }
                onLimit={handleError}
                refresh={refresh}
                history={() => history(owner)}
                detail={(f, k, s, t) => analyze(f, k, s, t, false, doc.id)}
                reviewText={(file, tool) => {
                  setReviewSource({ id: doc.id, file, owner });
                  go(tool);
                }}
              />
            ) : (
              <p className="office-loading" role="status">
                {translate("Ouverture de l’éditeur…")}
              </p>
            ))}
          {view === "atelier" && (
            <>
              <Hero uiLanguage={uiLanguage} />
              <div className="workgrid">
                <section className="card uploadcard">
                  <div className="cardhead">
                    <div className="iconbox blue">
                      <ScanLine />
                    </div>
                    <div>
                      <h2>{translate("Ouvrir un document")}</h2>
                      <p>
                        {translate(
                          "Retrouvez vos pages ou vos diapositives, leurs outils d’édition et les conseils de votre filière.",
                        )}
                      </p>
                    </div>
                  </div>
                  <KindTabs
                    uiLanguage={uiLanguage}
                    kind={kind}
                    change={chooseKind}
                  />
                  <SelectSection
                    uiLanguage={uiLanguage}
                    section={section}
                    track={track}
                    change={choose}
                    showTrack={false}
                  />
                  <input
                    ref={input}
                    type="file"
                    accept=".docx,.pptx,.pdf"
                    hidden
                    onChange={(e) => {
                      pick(e.target.files[0]);
                      e.target.value = "";
                    }}
                  />
                  <button
                    className={
                      "drop " + (drag ? "drag " : "") + (file ? "filled" : "")
                    }
                    onClick={() => input.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      G(true);
                    }}
                    onDragLeave={() => G(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      G(false);
                      pick(e.dataTransfer.files[0]);
                    }}
                  >
                    <span className="drop-icon">
                      {file ? <FileCheck2 /> : <CloudUpload />}
                    </span>
                    <strong>
                      {file
                        ? file.name
                        : uiLanguage === "en"
                          ? "Drop your " +
                            translate(typeLabel(kind)).toLowerCase() +
                            " here"
                          : "Glissez votre " +
                            typeLabel(kind).toLowerCase() +
                            " ici"}
                    </strong>
                    <span>
                      {file ? (
                        translate("Cliquer pour changer de fichier")
                      ) : (
                        <>
                          {translate("ou")}{" "}
                          <u>{translate("parcourez vos fichiers")}</u>
                        </>
                      )}
                    </span>
                    <small>
                      {kind === "report" ? (
                        translate("DOCX · 10 Mo max. / PDF · 25 Mo max.")
                      ) : (
                        <>PPTX {translate("ou PDF · 10 Mo max.")}</>
                      )}
                    </small>
                  </button>
                  {status}
                  {busytext}
                  <button
                    className="primary full"
                    disabled={!!busy || !accountReady}
                    onClick={() => input.current?.click()}
                  >
                    <FolderOpen />{" "}
                    {kind === "report"
                      ? translate("Ouvrir mon rapport")
                      : translate("Ouvrir ma présentation")}
                  </button>
                  <div className="office-start-options">
                    <button
                      className="sample"
                      onClick={createBlank}
                      disabled={!!busy || !accountReady}
                    >
                      <Plus size={15} />
                      {kind === "report"
                        ? translate("Rapport vierge")
                        : translate("Présentation vierge")}
                    </button>
                    <button
                      className="sample"
                      onClick={sample}
                      disabled={!!busy}
                    >
                      {translate("Essayer avec un exemple")}
                    </button>
                  </div>
                </section>
                <aside className="rightstack">
                  <section className="voicecard">
                    <div className="line between">
                      <div className="iconbox coral">
                        <Mic />
                      </div>
                      <Wave />
                    </div>
                    <h2>{translate("Studio de rédaction")}</h2>
                    <p>
                      {translate(
                        "Expliquez votre sujet en derja, en français ou en anglais. Préparez votre rapport ou votre présentation à partir de vos idées.",
                      )}
                    </p>
                    <button className="voicebtn" onClick={() => go("studio")}>
                      <NotebookPen />
                      {translate("Ouvrir le studio")}
                    </button>
                  </section>
                  <section className="card integrity-launch">
                    <div className="peekhead">
                      <FileSearch />
                      <h2>{translate("Plagiat et style")}</h2>
                    </div>
                    <div className="line wrap">
                      <button className="textbtn" onClick={() => go("plagiat")}>
                        {translate("Vérifier les similitudes")}
                      </button>
                      <button
                        className="textbtn"
                        onClick={() => go("humanizer")}
                      >
                        {translate("Reformuler un passage")}
                      </button>
                    </div>
                  </section>
                  <section className="card national-preview">
                    <div className="peekhead">
                      <GraduationCap />
                      <h2>{translate("Annuaire tunisien")}</h2>
                    </div>
                    <div className="national-counts">
                      <span>
                        <b>{schools.length}</b>
                        {translate("établissements")}
                      </span>
                      <span>
                        <b>{programCount.toLocaleString(uiLanguage)}</b>
                        {translate("formations")}
                      </span>
                    </div>
                    <button className="textbtn" onClick={() => go("guides")}>
                      {translate("Explorer les formations et les guides")}
                    </button>
                  </section>
                </aside>
              </div>
            </>
          )}
          {view === "studio" && !accountReady && (
            <p role="status">{translate("Ouverture du studio…")}</p>
          )}
          {view === "studio" && accountReady && (
            <Studio
              uiLanguage={uiLanguage}
              {...{ section, track, kind, account, save, handleError, refresh }}
              change={choose}
              setKind={chooseKind}
            />
          )}
          {["plagiat", "humanizer"].includes(view) && !accountReady && (
            <p role="status">{translate("Ouverture des outils…")}</p>
          )}
          {["plagiat", "humanizer"].includes(view) && accountReady && (
            <Integrity
              uiLanguage={uiLanguage}
              key={owner}
              view={view}
              go={go}
              account={account}
              selectedFile={reviewingDraft?.file || file}
              applyPassage={reviewingDraft && applyPassage}
              returnToEditor={
                reviewingDraft &&
                (async () => {
                  const row = await stored("get", reviewingDraft.id).catch(
                    () => null,
                  );
                  if (row?.owner === owner) setDoc(row);
                  location.hash = "edition/" + reviewingDraft.id;
                })
              }
              handleError={handleError}
            />
          )}
          {view === "guides" && (
            <Resources
              uiLanguage={uiLanguage}
              {...{ section, track }}
              change={choose}
            />
          )}
          {view === "results" && result && (
            <>
              <div className="page-title">
                <div className="eyeline">
                  <ClipboardCheck /> {translate("RÉSULTAT DE L’ANALYSE")}
                </div>
                <h1>
                  {translate("Votre")} <em>{translate("diagnostic.")}</em>
                </h1>
                <p>{result.name}</p>
                <button
                  className="outline"
                  onClick={() =>
                    startEditor(
                      payload?.file || file,
                      result.k,
                      result.s,
                      result.t,
                      doc?.id === result.sourceDraftId ? doc : null,
                    )
                  }
                >
                  <NotebookPen />
                  {translate("Ouvrir dans l’éditeur")}
                </button>
              </div>
              <div className="resulthead card">
                <div>
                  <span className="profile-caption">
                    {schoolName(result.s)}
                  </span>{" "}
                  <b>{translate(typeLabel(result.k))}</b>
                  <p>
                    {result.count} {translate(result.unit)}{" "}
                    {result.unit === "paragraphes"
                      ? translate("examinés")
                      : translate("examinées")}{" "}
                    · {programName(result.s, result.t)}
                  </p>
                </div>
                <button className="outline" onClick={() => go("atelier")}>
                  <Plus />
                  {translate("Autre document")}
                </button>
              </div>
              {result.pdf && (
                <p className="notice">
                  <Info />{" "}
                  {translate(
                    "Le PDF est analysé page par page. La correction produit une copie texte",
                  )}{" "}
                  {result.k === "report" ? "Word" : "PowerPoint"}
                  {translate(
                    ". Pour conserver les images et la mise en page, importez le fichier source.",
                  )}
                  {result.partial
                    ? translate(" Certaines pages sont sans texte extractible.")
                    : ""}
                </p>
              )}
              <p className="scope">
                {result.k === "report"
                  ? translate(
                      "Les intitulés sont des indices à confirmer. Les marges et les styles de texte identifiables se vérifient sur Word. Les polices de thème, les images et la qualité scientifique demandent une relecture.",
                    )
                  : translate(
                      "Vérifiez les numéros intégrés au masque et confirmez avec le jury les attentes de la soutenance.",
                    )}
              </p>
              <p className="notice">
                {matchingGuides(result.s, result.t, result.k).length
                  ? translate(
                      "Consignes institutionnelles applicables à ce parcours et conseils de l’atelier.",
                    )
                  : profileFor(result.s, result.t, result.k).workshop
                    ? translate(
                        "Repères de rédaction de l’atelier adaptés à votre parcours.",
                      )
                    : translate(
                        "Conseils généraux de l’atelier. Aucun guide institutionnel vérifié pour ce parcours et ce format.",
                      )}
              </p>
              {!!result.manuals?.length && (
                <details className="card manual-check">
                  <summary>
                    {translate("Consignes à vérifier à la lecture (")}
                    {result.manuals.length})
                  </summary>
                  {result.manuals.map((r, i) => (
                    <p key={i}>
                      <b>{r.title}.</b> {r.action}{" "}
                      {r.url ? (
                        <a href={r.url} target="_blank" rel="noreferrer">
                          {r.source} · {r.reference}
                        </a>
                      ) : (
                        <span>
                          {r.source} · {r.reference}
                        </span>
                      )}
                    </p>
                  ))}
                </details>
              )}
              {msg}
              {status}
              {busytext}
              <button
                className="outline compact review-from-file"
                onClick={() => go("plagiat")}
              >
                <FileSearch />
                {translate("Vérifier les similitudes de ce document")}
              </button>
              <div className="resultsbar">
                <h2>
                  {result.issues.length} {translate("point")}
                  {result.issues.length !== 1 ? "s" : ""}{" "}
                  {translate("à examiner")}
                </h2>
                <select
                  value={filter}
                  onChange={(e) => Y(e.target.value)}
                  aria-label={translate("Filtrer les points")}
                >
                  <option value="all">{translate("Tous les points")}</option>
                  <option value="fix">
                    {translate("Correction disponible")}
                  </option>
                </select>
              </div>
              {!filtered.length && (
                <div className="card empty">
                  <Check />
                  <h3>
                    {filter === "all"
                      ? translate(
                          "Aucun écart repéré par les contrôles disponibles.",
                        )
                      : translate(
                          "Aucune correction automatique dans cette sélection.",
                        )}
                  </h3>
                  <p>
                    {translate(
                      "Consultez le guide pour les vérifications complémentaires.",
                    )}
                  </p>
                </div>
              )}
              {filtered.slice(0, recentLimit).map((issue) => (
                <article className="card finding" key={issue.id}>
                  <div className="line wrap">
                    <span
                      className={
                        "severity " +
                        (issue.level === "Écart mesuré" ? "measured" : "")
                      }
                    >
                      {translate(issue.level)}
                    </span>
                    <small>
                      {issue.url ? (
                        <a href={issue.url} target="_blank" rel="noreferrer">
                          {issue.source}
                        </a>
                      ) : (
                        issue.source
                      )}
                    </small>
                  </div>
                  <h3>{issue.title}</h3>
                  <p className="location">
                    <MapPin />
                    {issue.where}
                  </p>
                  <p>{issue.observed}</p>
                  <div className="suggestion">
                    <BookOpenCheck />
                    {issue.action}
                  </div>
                  {issue.fix &&
                    (active === issue.id ? (
                      <div className="applybox">
                        {issue.input && (
                          <label>
                            {issue.original && (
                              <blockquote>{issue.original}</blockquote>
                            )}
                            {issue.original
                              ? uiLanguage === "en"
                                ? "Suggested wording"
                                : "Reformulation proposée"
                              : translate("Texte à insérer")}
                            <textarea
                              value={
                                answers[issue.id] ?? issue.suggestion ?? ""
                              }
                              rows={3}
                              onChange={(e) =>
                                U({ ...answers, [issue.id]: e.target.value })
                              }
                            />
                          </label>
                        )}
                        <small>
                          {uiLanguage === "en"
                            ? `Applying this change uses one ${translate(typeLabel(result.k)).toLowerCase()} credit and downloads the corrected file.`
                            : `Cette correction utilise un crédit ${typeLabel(result.k).toLowerCase()}. Le fichier corrigé sera téléchargé.`}
                        </small>
                        <div className="line">
                          <button
                            className="primary compact"
                            disabled={
                              !!busy ||
                              (issue.input &&
                                !(
                                  answers[issue.id] ?? issue.suggestion
                                )?.trim())
                            }
                            onClick={() => fix(issue)}
                          >
                            <Check />
                            {translate("Appliquer et télécharger")}
                          </button>
                          <button className="textbtn" onClick={() => I("")}>
                            {translate("Annuler")}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        className="outline compact"
                        onClick={() => I(issue.id)}
                      >
                        <SlidersHorizontal />
                        {issue.input
                          ? translate("Compléter et corriger")
                          : translate("Corriger automatiquement")}
                      </button>
                    ))}
                </article>
              ))}
              {filtered.length > recentLimit && (
                <button
                  className="outline"
                  onClick={() => RL(recentLimit + 10)}
                >
                  {translate("Afficher les points suivants")}
                </button>
              )}
            </>
          )}
          {view === "documents" && (
            <>
              <div className="page-title">
                <div className="eyeline">
                  <FolderOpen /> {translate("BIBLIOTHÈQUE PERSONNELLE")}
                </div>
                <h1>
                  {translate("Mes")} <em>{translate("documents.")}</em>
                </h1>
                <p>
                  {translate(
                    "Vos analyses et vos exports enregistrés sur cet appareil.",
                  )}
                </p>
              </div>
              {status}
              {busytext}
              {!rows.length ? (
                <div className="card empty">
                  <FolderOpen />
                  <h2>{translate("Votre bibliothèque est vide")}</h2>
                  <p>
                    {translate(
                      "Importez un document ou créez votre premier brouillon dans le studio.",
                    )}
                  </p>
                  <button className="primary" onClick={() => go("atelier")}>
                    <Plus />
                    {translate("Analyser un document")}
                  </button>
                </div>
              ) : (
                <div className="card docs">
                  {rows.map((x) => (
                    <div className="docrow" key={x.id}>
                      <div
                        className={
                          "iconbox " + (x.kind === "report" ? "blue" : "coral")
                        }
                      >
                        {x.kind === "report" ? <FileText /> : <Presentation />}
                      </div>
                      <div className="docname">
                        <h3>{x.name}</h3>
                        <small>
                          {translate(x.action)} ·{" "}
                          {schoolName(historicalProfile(x.section, x.track)[0])}{" "}
                          ·{" "}
                          {new Date(x.time).toLocaleDateString(
                            uiLanguage === "en" ? "en-GB" : "fr-TN",
                          )}
                        </small>
                      </div>
                      <button
                        className="outline compact"
                        disabled={!!busy}
                        onClick={() => openDoc(x)}
                      >
                        {translate("Ouvrir dans l’éditeur")}
                      </button>
                      <button
                        className="iconbtn"
                        aria-label={
                          (uiLanguage === "en" ? "Download " : "Télécharger ") +
                          x.name
                        }
                        onClick={() => download(x.blob, x.name)}
                      >
                        <Download />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
          {view === "credits" && (
            <>
              <div className="page-title">
                <div className="eyeline">
                  <Coins /> {translate("FORFAIT ÉTUDIANT")}
                </div>
                <h1>
                  {translate("Mes")} <em>{translate("crédits.")}</em>
                </h1>
                <p>
                  {translate(
                    "Trois utilisations offertes pour le rapport et trois pour la présentation.",
                  )}
                </p>
              </div>
              <div className="two">
                {["report", "slides"].map((k) => (
                  <div key={k} className="card balance">
                    <div
                      className={
                        "iconbox " + (k === "report" ? "blue" : "coral")
                      }
                    >
                      {k === "report" ? <FileText /> : <Presentation />}
                    </div>
                    <h2>{translate(typeLabel(k))}</h2>
                    <strong>{account?.balances?.[k] ?? "3"}</strong>
                    <p>
                      {logged
                        ? translate("crédits disponibles")
                        : translate("utilisations offertes à la connexion")}
                    </p>
                  </div>
                ))}
              </div>
              <div className="card billing">
                <h2>{translate("Utilisation des crédits")}</h2>
                <p>
                  {translate(
                    "L’analyse et la consultation des conseils sont gratuites. Une correction appliquée ou un document généré utilise un crédit du format choisi. Une nouvelle tentative à contenu identique est gratuite.",
                  )}
                </p>
                {!logged ? (
                  <button className="outline" onClick={() => Q("login")}>
                    <LogIn />
                    {translate("Accéder à mon solde")}
                  </button>
                ) : account?.offer ? (
                  <>
                    <KindTabs
                      uiLanguage={uiLanguage}
                      kind={kind}
                      change={chooseKind}
                    />
                    <p>
                      {uiLanguage === "en"
                        ? `${account.offer.credits} ${translate(typeLabel(kind)).toLowerCase()} credits`
                        : `${account.offer.credits} crédits ${typeLabel(kind).toLowerCase()}`}{" "}
                      ·{" "}
                      {(account.offer.amount / 1000).toLocaleString(
                        uiLanguage === "en" ? "en-GB" : "fr-TN",
                      )}{" "}
                      DT
                    </p>
                    <button className="primary" onClick={pay} disabled={!!busy}>
                      {translate("Payer avec Konnect")}
                    </button>
                  </>
                ) : (
                  <p className="notice">
                    {translate(
                      "L’achat de crédits ouvrira après la configuration du compte marchand et du tarif.",
                    )}
                  </p>
                )}
                {(account?.pending ||
                  (typeof window !== "undefined" &&
                    localStorage.getItem("marsa-order"))) && (
                  <button
                    className="outline"
                    onClick={verify}
                    disabled={!!busy}
                  >
                    <RefreshCw />
                    {translate("Vérifier mon paiement")}
                  </button>
                )}
                {status}
                {busytext}
                {msg}
              </div>
            </>
          )}
        </main>
        <footer>
          <span>{translate("Be Smart · Atelier PFE")}</span>
          <span>{translate("Enseignement supérieur · Tunisie")}</span>
        </footer>
      </div>
      {modal && (
        <dialog ref={dialog} onCancel={() => Q("")}>
          <button
            className="close"
            aria-label={translate("Fermer")}
            onClick={() => Q("")}
          >
            <X />
          </button>
          <div className="iconbox blue">
            {modal === "login" ? <LogIn /> : <Coins />}
          </div>
          <h2>
            {modal === "login"
              ? translate("Connexion à votre atelier")
              : translate("Crédits épuisés")}
          </h2>
          <p>
            {modal === "login"
              ? account?.ownAccounts
                ? translate("Retrouvez vos crédits avec votre compte Be Smart.")
                : translate(
                    "Connectez-vous dans le nouvel onglet, puis revenez ici pour reprendre votre travail.",
                  )
              : translate(
                  "Les trois utilisations gratuites de ce format ont été consommées.",
                )}
          </p>
          {modal === "login" && account?.ownAccounts ? (
            <AccountForm
              uiLanguage={uiLanguage}
              onSignedIn={async () => {
                const updated = await refresh();
                if (!updated?.signed)
                  throw new Error(translate("Connexion interrompue."));
                const resume = resumeAfterLogin.current;
                resumeAfterLogin.current = null;
                Q("");
                E("");
                resume?.(updated.account);
              }}
            />
          ) : modal === "login" ? (
            <div className="stack">
              <a
                className="primary"
                href="/signin-with-chatgpt?return_to=/"
                target="_blank"
                rel="noreferrer"
              >
                {translate("Se connecter")}
              </a>
              <button
                className="outline"
                onClick={async () => {
                  const a = await refresh();
                  if (a?.signed) {
                    Q("");
                    E("");
                  } else
                    E(translate("La connexion n’a pas encore été confirmée."));
                }}
              >
                {translate("Vérifier ma connexion")}
              </button>
            </div>
          ) : (
            <button
              className="primary"
              onClick={() => {
                Q("");
                go("credits");
              }}
            >
              {translate("Voir mes crédits")}
            </button>
          )}
        </dialog>
      )}
    </div>
  );
}
