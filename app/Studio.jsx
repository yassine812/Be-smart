"use client";
import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  Check,
  CheckCheck,
  Download,
  FileText,
  GraduationCap,
  LoaderCircle,
  Mic,
  PenLine,
  Presentation,
  Send,
} from "lucide-react";
import Voice from "./Voice";
import { ProjectOpening, PlanReview } from "./PlanStudio";
import { proposeOutline } from "../lib/report-plan";
import { chapterNumber } from "../lib/report-studio";
import { schoolName, programName } from "../lib/catalog";
import { questionsFor, softwareProject } from "../lib/report-studio";
import { diagramSvg, diagramTypes } from "../lib/project-figures";
import {
  CompanySearch,
  DiagramEditor,
  LogoPicker,
  imageToPng,
} from "./ReportStudioTools";
import { writingTasks } from "../lib/drafting";
import ChapterReview from "./ChapterReview";
import DraftEditor from "./DraftEditor";
import { SelectSection } from "./AcademicProfile";
import { post, localRewrite, localCompletion } from "../lib/client";
import { verifyNumbers } from "../lib/translate";
import {
  validSelection,
  matchingGuides,
  profileFor,
  defaultBrief,
} from "../lib/catalog";
import {
  inputLanguage,
  polishEnglish,
  freshChat,
  approveTurn,
  polishFrench,
} from "../lib/conversation";
export function KindTabs({
  kind,
  change,
  uiLanguage = "fr",
  disabled = false,
}) {
  return (
    <div
      className="kindtabs"
      aria-label={
        uiLanguage === "en" ? "Document format" : "Format du document"
      }
    >
      {[
        ["report", uiLanguage === "en" ? "Report" : "Rapport", FileText],
        [
          "slides",
          uiLanguage === "en" ? "Presentation" : "Présentation",
          Presentation,
        ],
      ].map(([key, title, Icon]) => (
        <button
          type="button"
          disabled={disabled}
          aria-pressed={kind === key}
          className={kind === key ? "selected" : ""}
          key={key}
          onClick={() => change(key)}
        >
          <Icon />
          {title}
        </button>
      ))}
    </div>
  );
}
const extras = [
  ["company", "Organisme d’accueil"],
  ["supervisor", "Encadrement"],
  ["year", "Année universitaire"],
  ["sources", "Références consultées"],
  ["literature", "Travaux antérieurs étudiés"],
  ["ack", "Remerciements"],
  ["summary", "Résumé en français"],
  ["abstractEn", "Résumé en anglais"],
  ["abstractAr", "Résumé en arabe"],
  ["keywords", "Mots-clés en français"],
  ["keywordsEn", "Mots-clés en anglais"],
  ["keywordsAr", "Mots-clés en arabe"],
];
const extraEnglish = {
  company: "Host organisation",
  supervisor: "Supervisor",
  year: "Academic year",
  sources: "References consulted",
  literature: "Previous research",
  ack: "Acknowledgements",
  summary: "French abstract",
  abstractEn: "English abstract",
  abstractAr: "Arabic abstract",
  keywords: "French keywords",
  keywordsEn: "English keywords",
  keywordsAr: "Arabic keywords",
};
function Avatar({ phase, busy, english }) {
  const listening = phase === "listening",
    label = listening
      ? english
        ? "Listening"
        : "À votre écoute"
      : phase === "transcribing"
        ? english
          ? "Transcribing"
          : "Transcription en cours"
        : phase === "requesting"
          ? english
            ? "Opening microphone"
            : "Ouverture du micro"
          : busy
            ? english
              ? "Writing"
              : "En cours de rédaction"
            : english
              ? "Ready"
              : "Disponible";
  return (
    <div className={"coach-stage " + (listening ? "is-listening" : "")}>
      <div className="coach-portrait">
        <img
          src="/coach-avatar.webp"
          width="132"
          height="132"
          alt={
            english
              ? "Be Smart coach wearing headphones"
              : "Accompagnatrice Be Smart portant un casque"
          }
        />
      </div>
      <div>
        <span className="coach-state" role="status">
          <i />
          {label}
        </span>
        <h2>{english ? "Your project coach" : "Ton accompagnatrice PFE"}</h2>
        <p>
          {english
            ? "Speak or write in English, French or Tunisian Derja. Review each suggestion before it enters your project."
            : "Parle-moi en derja, français ou anglais. On construit ton rapport une réponse à la fois."}
        </p>
      </div>
      <div className="sound-bars" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((n) => (
          <i key={n} style={{ animationDelay: n * 0.13 + "s" }} />
        ))}
      </div>
    </div>
  );
}
export default function Studio(props) {
  const owner = props.account?.account || "visiteur";
  const [language, setLanguage] = useState(null);
  useEffect(() => {
    let preferred = props.uiLanguage === "en" ? "en" : "fr";
    try {
      const stored = localStorage.getItem("be-smart-writing-language");
      if (["en", "fr"].includes(stored)) preferred = stored;
    } catch {}
    setLanguage(preferred);
  }, [props.uiLanguage]);
  function chooseLanguage(value) {
    try {
      localStorage.setItem("be-smart-writing-language", value);
    } catch {}
    setLanguage(value);
  }
  return language ? (
    <Conversation
      key={owner + language + props.kind}
      {...props}
      owner={owner}
      language={language}
      chooseLanguage={chooseLanguage}
    />
  ) : null;
}
function Conversation({
  owner,
  language,
  chooseLanguage,
  section,
  track,
  change,
  kind,
  setKind,
  account,
  save,
  handleError,
  refresh,
}) {
  const english = language === "en";
  const report = kind === "report";
  const suffix = english ? "-en" : "";
  const legacyKey = "marsa-interview-v1-" + owner + suffix;
  const key = legacyKey + "-" + kind;
  const [spoken, setSpoken] = useState(english ? "en-US" : "ar-TN");
  const [c, setC] = useState(null),
    [text, T] = useState(""),
    [dictated, Dictated] = useState(""),
    [live, Live] = useState(""),
    [phase, Phase] = useState("idle"),
    [busy, B] = useState(""),
    [err, E] = useState(""),
    [done, Done] = useState(""),
    [mode, Mode] = useState("replace"),
    [editing, Edit] = useState(false),
    [langMode, LangMode] = useState("auto"),
    [parts, Parts] = useState({}),
    [composing, Composing] = useState(false),
    [savedError, SE] = useState(false);
  const ctl = useRef(null),
    lock = useRef(false),
    turnList = useRef(null),
    mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    let initial;
    try {
      initial = JSON.parse(
        sessionStorage.getItem(key) ||
          sessionStorage.getItem(legacyKey) ||
          "null",
      );
      if (
        owner !== "visiteur" &&
        !initial?.turns?.length &&
        !initial?.composer
      ) {
        const guestKey = "marsa-interview-v1-visiteur" + suffix + "-" + kind;
        const guest = JSON.parse(sessionStorage.getItem(guestKey) || "null");
        if (guest?.chat && (guest.turns?.length || guest.composer)) {
          initial = { ...guest, signature: "" };
          sessionStorage.setItem(key, JSON.stringify(initial));
          sessionStorage.removeItem(guestKey);
        }
      }
    } catch {}
    if (!initial?.chat || !Array.isArray(initial.turns)) {
      let previous = {};
      try {
        previous =
          JSON.parse(
            sessionStorage.getItem("marsa-brief-" + owner + suffix) || "{}",
          ) || {};
      } catch {}
      initial = freshChat(crypto.randomUUID(), {
        ...defaultBrief,
        ...previous,
        ...(english ? { language: "en" } : {}),
      });
    }
    if (report && initial.facts.reportVersion !== "2") {
      initial = {
        ...initial,
        facts: { ...initial.facts, reportVersion: "2", chapterStyle: "roman" },
        signature: "",
      };
      const next =
        questionsFor(kind, english, initial.facts).find(
          ([k]) => !initial.approvedFields.includes(k),
        )?.[0] || "";
      if (next !== initial.current)
        initial = {
          ...initial,
          current: next,
          proposal: "",
          composer: "",
          dictated: "",
        };
    }
    if (
      report &&
      !initial.facts.studioFlow &&
      !initial.turns.length &&
      !initial.proposal &&
      !initial.composer
    ) {
      initial = {
        ...initial,
        current: "opening",
        facts: { ...initial.facts, studioFlow: "plan" },
      };
    }
    if (["en-US", "fr-FR", "ar-TN"].includes(initial.spoken))
      setSpoken(initial.spoken);
    setC(initial);
    T(
      initial.composer ||
        (!initial.proposal && initial.facts[initial.current]) ||
        "",
    );
    Dictated(initial.dictated || "");
    Mode(initial.mode || "replace");
    return () => {
      mounted.current = false;
      ctl.current?.abort();
    };
  }, [key, owner]);
  useEffect(() => {
    if (c)
      try {
        sessionStorage.setItem(
          key,
          JSON.stringify({ ...c, composer: text, dictated, mode, spoken }),
        );
        SE(false);
      } catch {
        SE(true);
      }
  }, [c, key, text, dictated, mode, spoken]);
  useEffect(() => {
    Parts({});
    Done("");
  }, [section, track, kind]);
  useEffect(() => {
    if (turnList.current)
      turnList.current.scrollTop = turnList.current.scrollHeight;
  }, [c?.turns.length, c?.current]);
  useEffect(() => {
    if (
      !c?.planProfile ||
      c.current === "opening" ||
      !validSelection(section, track)
    )
      return;
    const [wasSchool, wasTrack] = JSON.parse(c.planProfile);
    if (wasSchool === section && wasTrack === track) return;
    setC((prev) => ({
      ...prev,
      current: "opening",
      openingReview: true,
      signature: "",
      proposal: "",
    }));
    T("");
    Dictated("");
  }, [section, track, c?.planProfile, c?.current]);
  if (!c)
    return (
      <p role="status">
        {english ? "Opening studio…" : "Ouverture du studio…"}
      </p>
    );
  const interview = questionsFor(kind, english, c.facts);
  const current = c.current,
    step = interview.find(([id]) => id === current),
    ready = validSelection(section, track),
    signature = JSON.stringify([section, track, c.facts]),
    approved = ready && !current && c.signature === signature;
  const locked = !!busy || composing,
    voiceActive = phase !== "idle";
  const forProfile = ready ? matchingGuides(section, track, kind) : [];
  const changes = (next) => {
    setC(next);
    Parts({});
    Done("");
    E("");
  };
  const planning = report && c.facts.studioFlow === "plan";
  const writing =
    planning &&
    current?.startsWith("write-") &&
    c.facts.outline?.find((ch) => "write-" + ch.id === current);
  const special =
    planning && (writing || ["opening", "outline"].includes(current));
  const focusChapter =
    planning &&
    !special &&
    c.facts.outline?.find((ch) => ch.sections.some((s) => s.field === current));
  function patchPlan(patch, extra = {}) {
    setC((prev) => ({
      ...prev,
      ...extra,
      facts: { ...prev.facts, ...patch },
      signature: "",
    }));
  }
  function startOutline(facts, note) {
    const same =
      c.planProfile ===
      JSON.stringify([
        section,
        track,
        facts.subject,
        facts.company,
        facts.delivery,
        facts.projectType,
      ]);
    const nextFacts = {
      ...facts,
      outline:
        same && facts.outline?.length
          ? facts.outline
          : proposeOutline(facts, section, track),
    };
    if (!same) {
      nextFacts.diagrams = [];
      nextFacts.topicSources = "";
    }
    changes({
      ...c,
      current: "outline",
      proposal: "",
      facts: nextFacts,
      openingReview: true,
      openingText: note,
      planProfile: JSON.stringify([
        section,
        track,
        facts.subject,
        facts.company,
        facts.delivery,
        facts.projectType,
      ]),
      signature: "",
      approvedFields: (same || !c.planProfile ? c.approvedFields : [])
        .filter(
          (id) =>
            !["opening", "outline", ...(!same ? ["models"] : [])].includes(id),
        )
        .concat("opening"),
      turns: [...c.turns, { role: "approval", field: "opening", text: note }],
    });
    T("");
    Dictated("");
  }
  function confirmPlan(plan) {
    const facts = { ...c.facts, outline: plan };
    const approvedFields = [
      ...new Set([
        ...c.approvedFields.filter(
          (k) =>
            !k.startsWith("write-") ||
            JSON.stringify(
              c.approvedOutline?.find((ch) => "write-" + ch.id === k),
            ) === JSON.stringify(plan.find((ch) => "write-" + ch.id === k)),
        ),
        "opening",
        "outline",
        ...(facts.student ? ["student"] : []),
      ]),
    ];
    const next =
      questionsFor(kind, english, facts).find(
        ([id]) => !approvedFields.includes(id),
      )?.[0] || "";
    changes({
      ...c,
      facts,
      approvedFields,
      approvedOutline: plan,
      signature: "",
      current: next,
      proposal: "",
      turns: [
        ...c.turns,
        {
          role: "approval",
          field: "outline",
          text: plan
            .map(
              (x, i) =>
                chapterNumber(c.facts, section, track, i + 1) + ". " + x.title,
            )
            .join(" · "),
        },
      ],
    });
    T(facts[next] || "");
    Dictated("");
  }
  function writeChapter(id, text) {
    setC((p) => {
      const markers = [...text.matchAll(/\[\[figure:([a-z0-9-]+)\]\]/g)].map(
        (m) => m[0],
      );
      const updated = { ...p.chapterTexts };
      for (const key of Object.keys(updated))
        if (key !== id)
          for (const m of markers)
            updated[key] = updated[key].split(m).join("");
      updated[id] = text;
      return { ...p, chapterTexts: updated };
    });
  }
  function approveChapter(ch, text) {
    const key = "write-" + ch.id,
      fields = [...new Set([...c.approvedFields, key])];
    const next = interview.find(([id]) => !fields.includes(id))?.[0] || "";
    changes({
      ...c,
      current: next,
      chapterTexts: { ...c.chapterTexts, [ch.id]: text },
      approvedFields: fields,
      proposal: "",
      signature: "",
      turns: [...c.turns, { role: "approval", field: key, text: ch.title }],
    });
    T(c.facts[next] || "");
    Dictated("");
  }
  function revisit(id) {
    if (locked || voiceActive) return;
    changes({
      ...c,
      current: id,
      proposal: ["outline", "opening"].includes(id) ? "" : c.facts[id] || "",
      approvedFields: c.approvedFields.filter((v) => v !== id),
      signature: "",
    });
    T("");
    Dictated("");
    Mode("replace");
    Edit(false);
  }
  function updateFacts(patch) {
    setC((p) => ({ ...p, facts: { ...p.facts, ...patch }, signature: "" }));
    Parts({});
    Done("");
  }
  function advance(value, patch = {}) {
    const cleaned = value.trim();
    const facts = { ...c.facts, ...patch, [current]: cleaned };
    let active = c.approvedFields;
    if (planning && c.facts[current] !== cleaned) {
      const affected = (facts.outline || [])
        .filter((ch) => ch.sections.some((s) => s.field === current))
        .map((ch) => "write-" + ch.id);
      active = active.filter((k) => !affected.includes(k));
    }
    if (current === "company" && cleaned !== c.facts.company) {
      Object.assign(facts, {
        companyResearch: "",
        companySource: "",
        companyChecked: "",
      });
      active = active.filter((x) => x !== "companyResearch");
    }
    if (current === "projectType" && !softwareProject(facts)) {
      for (const k of [
        "actors",
        "frameworks",
        "stackLanguages",
        "architecture",
      ])
        delete facts[k];
      active = active.filter(
        (x) =>
          !["actors", "frameworks", "stackLanguages", "architecture"].includes(
            x,
          ),
      );
    }
    if (current === "delivery" && cleaned !== "Scrum") {
      delete facts.iterations;
      active = active.filter((x) => x !== "iterations");
    }
    const next = approveTurn(
      { ...c, facts, approvedFields: active, proposal: cleaned },
      questionsFor(kind, english, facts),
    );
    changes(next);
    T(
      typeof next.facts[next.current] === "string"
        ? next.facts[next.current]
        : "",
    );
    Dictated("");
    Mode("replace");
    Edit(false);
  }
  function accept() {
    advance(c.proposal);
  }
  function pick(value) {
    changes({
      ...c,
      proposal: value,
      turns: [...c.turns, { role: "user", text: value, field: current }],
      signature: "",
    });
    T("");
    Dictated("");
  }
  async function message(e) {
    e.preventDefault();
    const notes = text.trim();
    if (!notes || lock.current || voiceActive) return;
    lock.current = true;
    const controller = new AbortController();
    ctl.current = controller;
    const prior = c.proposal,
      operation = prior ? mode : "replace",
      userTurn = {
        role: dictated ? "voice" : "user",
        text: notes,
        raw: dictated && dictated !== notes ? dictated : "",
        field: current,
        operation,
      };
    const turns = [...c.turns, userTurn];
    setC({ ...c, turns, signature: "" });
    T("");
    Dictated("");
    Edit(false);
    E("");
    Done("");
    B(english ? "Rewriting…" : "Reformulation…");
    try {
      let out;
      const source = inputLanguage(notes, spoken, language, !!dictated);
      if (operation === "revise") {
        const replace = notes.match(
          /^(?:remplace[rz]?|remplacer)\s+[«“"]?(.+?)[»”"]?\s+par\s+[«“"]?(.+?)[»”"]?[.!]?$/i,
        );
        const edit =
          replace ||
          notes.match(
            /^replace\s+[“"]?(.+?)[”"]?\s+with\s+[“"]?(.+?)[”"]?[.!]?$/i,
          );
        const where = edit
          ? prior
              .toLocaleLowerCase("fr")
              .indexOf(edit[1].toLocaleLowerCase("fr"))
          : -1;
        if (where >= 0)
          out =
            prior.slice(0, where) +
            edit[2] +
            prior.slice(where + edit[1].length);
        else if (account?.cloudAI)
          out = (await post("rewrite", { notes, previous: prior, language }))
            .text;
        else
          out = await localCompletion(
            english
              ? "Revise the proposal in academic English using the student’s clarification. Keep all other facts and return only the revised text."
              : "Révise la proposition en français selon la précision de l’étudiant. Conserve tous les faits encore valides. Réponds uniquement avec le nouveau texte.",
            JSON.stringify({ proposition: prior, precision: notes }),
            B,
            controller.signal,
          );
      } else {
        if (["student", "company", "projectType", "delivery"].includes(current))
          out = notes;
        else if (account?.cloudAI)
          out = (await post("rewrite", { notes, language })).text;
        else if (
          langMode === "model" ||
          source !== language ||
          (langMode === "auto" && notes.split(/\s+/).length > 45)
        )
          out = await localRewrite(
            notes,
            B,
            controller.signal,
            source,
            language,
          );
        else
          out = english
            ? polishEnglish(notes, current)
            : polishFrench(notes, current);
        if (operation === "add") out = [prior, out].join(" ");
      }
      if (controller.signal.aborted || !mounted.current) return;
      out = verifyNumbers(
        operation === "replace" ? notes : prior + " " + notes,
        String(out || "").trim(),
      );
      if (out.length > 14000)
        throw Error(
          "La proposition dépasse 14 000 caractères. Raccourcissez cette réponse avant de poursuivre.",
        );
      if (!out)
        throw Error(
          "La reformulation est vide. Réessayez ou saisissez votre proposition.",
        );
      setC((p) => ({
        ...p,
        proposal: out,
        turns: [...turns, { role: "assistant", text: out, field: current }],
      }));
      Mode("replace");
    } catch (ex) {
      if (mounted.current) {
        T(notes);
        Dictated(userTurn.role === "voice" ? userTurn.raw || notes : "");
        E(
          controller.signal.aborted
            ? "Reformulation interrompue. Votre réponse est conservée."
            : ex.message || "La reformulation a échoué.",
        );
      }
    } finally {
      if (mounted.current) {
        B("");
        lock.current = false;
        ctl.current = null;
      }
    }
  }
  function manual() {
    const out = text.trim();
    if (!out) return;
    changes({
      ...c,
      signature: "",
      proposal: out,
      turns: [
        ...c.turns,
        { role: "user", text: out, field: current },
        { role: "manual", text: out, field: current },
      ],
    });
    T("");
    Dictated("");
    Edit(false);
  }
  async function finish(action) {
    if (lock.current || !ready || current) return;
    lock.current = true;
    E("");
    Done("");
    B(
      action === "approve"
        ? english
          ? "Saving approval…"
          : "Enregistrement de votre accord…"
        : english
          ? "Creating your document…"
          : "Création du document…",
    );
    try {
      const params = {
        section,
        track,
        kind,
        chat: c.chat,
        brief: JSON.stringify(
          action === "approve" ? c.facts : { ...c.facts, parts },
        ),
      };
      if (action === "approve") {
        await post(action, params);
        setC((p) => ({ ...p, signature }));
      } else {
        if (report && !account?.ownAccounts && c.facts.diagrams?.length)
          params.figureImages = JSON.stringify(
            await Promise.all(
              c.facts.diagrams.map((d) =>
                imageToPng(
                  "data:image/svg+xml;charset=utf-8," +
                    encodeURIComponent(diagramSvg(d)),
                  1400,
                  1200,
                ),
              ),
            ),
          );
        const file = await post(action, params, true);
        await save(
          file,
          c.facts.subject + "." + (kind === "report" ? "docx" : "pptx"),
          "Génération",
        );
        await refresh();
        Done(
          english
            ? "Your file has been downloaded and added to My documents."
            : "Le fichier a été téléchargé et ajouté à Mes documents.",
        );
      }
    } catch (ex) {
      E(ex.message);
      if (ex.status === 409) setC((p) => ({ ...p, signature: "" }));
      handleError(ex);
    } finally {
      lock.current = false;
      B("");
    }
  }
  const messages = c.turns.filter((t) => t.field === current);
  const choices =
    current === "projectType"
      ? english
        ? ["Software", "Field study", "Technical project"]
        : ["Logiciel", "Étude de terrain", "Projet technique"]
      : current === "delivery"
        ? softwareProject(c.facts)
          ? [
              "Scrum",
              english ? "V-model" : "Cycle en V",
              english ? "Iterative" : "Itérative",
            ]
          : []
        : [];
  const canSkip = [
    "company",
    "companyResearch",
    "frameworks",
    "stackLanguages",
    "models",
    "entities",
    "workflow",
    "sources",
  ].includes(current);
  const full = report && c.facts.reportVersion === "2";
  const allWritten =
    !full ||
    writingTasks(section, track, kind, language, c.facts).every((t) =>
      parts[t.title]?.trim(),
    );
  return (
    <>
      <div className="page-title studio-title">
        <div className="eyeline">
          <Mic /> {english ? "WRITING STUDIO" : "STUDIO DE RÉDACTION"}
        </div>
        <h1>
          {english ? (
            <>
              Tell us about <em>your project.</em>
            </>
          ) : (
            <>
              Racontez votre <em>projet.</em>
            </>
          )}
        </h1>
        <KindTabs
          disabled={locked || voiceActive}
          uiLanguage={language}
          kind={kind}
          change={setKind}
        />
        <div className="studio-language">
          <label htmlFor="project-language">
            Langue du projet <span>/ Project language</span>
          </label>
          <select
            id="project-language"
            value={language}
            disabled={locked || voiceActive}
            onChange={(event) => chooseLanguage(event.target.value)}
          >
            <option value="fr">Français</option>
            <option value="en">English</option>
          </select>
        </div>
      </div>
      <div className="workgrid studio chat-layout">
        <section className="card chat-card report-conversation">
          <Avatar phase={phase} busy={busy} english={english} />
          {current ? (
            <div className="dialogue">
              <div
                ref={turnList}
                className="messages studio-thread"
                role="log"
                aria-live="polite"
              >
                {c.turns
                  .filter((t) => t.role === "approval" && t.field !== current)
                  .map((t, i) => (
                    <div className="past-exchange" key={i}>
                      <span>
                        {interview.find(([id]) => id === t.field)?.[1] ||
                          t.field}
                      </span>
                      <p dir="auto">
                        {t.text || (english ? "Skipped" : "Passé")}
                      </p>
                    </div>
                  ))}
                <div key={current} className="question-line coach-bubble">
                  <small>
                    Be Smart ·{" "}
                    {focusChapter
                      ? (english ? "Chapter " : "Chapitre ") +
                        chapterNumber(
                          c.facts,
                          section,
                          track,
                          c.facts.outline.indexOf(focusChapter) + 1,
                        ) +
                        " · " +
                        focusChapter.title
                      : step?.[1]}
                  </small>
                  <h3>{step?.[2]}</h3>
                </div>
                {messages.map((t, i) => (
                  <div key={i} className={"turn turn-" + t.role}>
                    <small>
                      {
                        {
                          voice: english
                            ? "Your transcript"
                            : "Votre transcription",
                          user: english ? "Your message" : "Votre message",
                          assistant: english
                            ? "Be Smart’s suggestion"
                            : "Reformulation de Be Smart",
                          approval: english
                            ? "Approved version"
                            : "Version approuvée",
                          manual: english
                            ? "Your wording"
                            : "Votre formulation",
                        }[t.role]
                      }
                    </small>
                    {t.raw && <p dir="auto">{t.raw}</p>}
                    {t.raw && (
                      <small>
                        {english
                          ? "Your edited transcript"
                          : "Votre transcription corrigée"}
                      </small>
                    )}
                    <p dir="auto">{t.text}</p>
                  </div>
                ))}
              </div>
              {writing && (
                <ChapterReview
                  key={writing.id}
                  chapter={writing}
                  value={c.chapterTexts?.[writing.id]}
                  b={c.facts}
                  {...{ section, track }}
                  en={english}
                  cloud={account?.cloudAI && !!account?.account}
                  write={(text) => writeChapter(writing.id, text)}
                  approve={(text) => approveChapter(writing, text)}
                />
              )}
              {planning && current === "opening" && (
                <ProjectOpening
                  c={c}
                  en={english}
                  {...{
                    section,
                    track,
                    change,
                    spoken,
                    setSpoken,
                    phase,
                    Phase,
                    live,
                    Live,
                  }}
                  patch={patchPlan}
                  next={startOutline}
                  cloud={account?.cloudAI && !!account?.account}
                />
              )}
              {planning && current === "outline" && (
                <PlanReview
                  b={c.facts}
                  en={english}
                  {...{ section, track }}
                  patch={patchPlan}
                  approve={confirmPlan}
                  back={() => revisit("opening")}
                />
              )}
              {choices.length > 0 && !c.proposal && (
                <div className="answer-choices">
                  {choices.map((v) => (
                    <button
                      type="button"
                      key={v}
                      disabled={locked || voiceActive}
                      onClick={() => pick(v)}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              )}
              {current === "companyResearch" && (
                <CompanySearch
                  key={c.facts.company}
                  name={c.facts.company}
                  en={english}
                  disabled={locked}
                  choose={(source) => {
                    changes({
                      ...c,
                      proposal: source.text,
                      facts: {
                        ...c.facts,
                        companySource: source.url,
                        companyChecked: source.checked,
                      },
                      signature: "",
                      turns: [
                        ...c.turns,
                        {
                          field: current,
                          role: "assistant",
                          text: source.text,
                        },
                      ],
                    });
                  }}
                />
              )}
              {current === "models" && (
                <>
                  <DiagramEditor
                    facts={c.facts}
                    value={c.facts.diagrams}
                    en={english}
                    disabled={locked}
                    update={(diagrams) => updateFacts({ diagrams })}
                  />
                  {!!c.facts.diagrams?.length && (
                    <button
                      type="button"
                      className="primary compact"
                      onClick={() =>
                        advance(
                          c.facts.diagrams
                            .map((d) => diagramTypes[d.type][english ? 1 : 0])
                            .join(", "),
                        )
                      }
                    >
                      <Check />
                      {english ? "Approve diagrams" : "Valider les diagrammes"}
                    </button>
                  )}
                </>
              )}
              {c.proposal && current !== "models" && (
                <div className="reply-actions">
                  {editing ? (
                    <label>
                      {english
                        ? "Edit the suggestion"
                        : "Ajuster la proposition"}
                      <textarea
                        rows={3}
                        maxLength={14000}
                        value={c.proposal}
                        onChange={(e) =>
                          setC({
                            ...c,
                            proposal: e.target.value,
                            signature: "",
                          })
                        }
                      />
                    </label>
                  ) : (
                    (!messages.length ||
                      messages.at(-1)?.text !== c.proposal) && (
                      <p dir="auto">{c.proposal}</p>
                    )
                  )}
                  {current === "companyResearch" && c.facts.companySource && (
                    <a
                      href={c.facts.companySource}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {c.facts.companySource}
                    </a>
                  )}
                  <div className="line wrap">
                    <button
                      type="button"
                      className="primary compact"
                      onClick={accept}
                      disabled={locked || voiceActive || !c.proposal.trim()}
                    >
                      <Check />
                      {english
                        ? "Approve this answer"
                        : "Approuver cette réponse"}
                    </button>
                    <button
                      className="textbtn"
                      type="button"
                      onClick={() => Edit(!editing)}
                      disabled={locked || voiceActive}
                    >
                      <PenLine />
                      {editing
                        ? english
                          ? "Close editor"
                          : "Fermer l’édition"
                        : english
                          ? "Edit text"
                          : "Modifier le texte"}
                    </button>
                  </div>
                </div>
              )}
              {!special &&
                current !== "models" &&
                current !== "companyResearch" && (
                  <form className="composer" onSubmit={message}>
                    {c.proposal && (
                      <label>
                        {english
                          ? "Continue with this answer"
                          : "Continuer sur cette réponse"}
                        <select
                          value={mode}
                          disabled={locked || voiceActive}
                          onChange={(e) => Mode(e.target.value)}
                        >
                          <option value="replace">
                            {english
                              ? "Replace this answer"
                              : "Proposer une autre réponse"}
                          </option>
                          <option value="add">
                            {english ? "Add a detail" : "Ajouter une précision"}
                          </option>
                          <option value="revise">
                            {english
                              ? "Request a change"
                              : "Demander une modification"}
                          </option>
                        </select>
                      </label>
                    )}
                    {live && (
                      <p
                        className="live-transcript"
                        aria-live="polite"
                        dir="auto"
                      >
                        <AudioLines />
                        {live}
                      </p>
                    )}
                    <label htmlFor="chat-input">
                      {dictated
                        ? english
                          ? "Review your transcript"
                          : "Votre transcription à relire"
                        : english
                          ? "Your answer"
                          : "Votre réponse"}
                    </label>
                    <textarea
                      id="chat-input"
                      dir="auto"
                      rows={3}
                      maxLength={9000}
                      value={text}
                      readOnly={locked || voiceActive}
                      placeholder={
                        c.proposal
                          ? english
                            ? "Tell Be Smart what you want to change…"
                            : "Dites à Be Smart ce que vous souhaitez changer…"
                          : english
                            ? "Type here or use your microphone…"
                            : "Écrivez ici ou utilisez le micro…"
                      }
                      onChange={(e) => T(e.target.value)}
                    />
                    <Voice
                      lang={spoken}
                      setLang={setSpoken}
                      english={english}
                      disabled={locked}
                      cloud={account?.cloudAI}
                      onInterim={Live}
                      onState={Phase}
                      onText={(v) => {
                        T((p) => [p.trim(), v].filter(Boolean).join(" "));
                        Dictated((p) => [p, v].filter(Boolean).join(" "));
                      }}
                    />
                    {!account?.cloudAI && (
                      <details className="model-options">
                        <summary>
                          {english
                            ? "Rewriting options"
                            : "Options de reformulation"}
                        </summary>
                        <label>
                          {english ? "Writing mode" : "Mode de rédaction"}
                          <select
                            value={langMode}
                            disabled={locked}
                            onChange={(e) => LangMode(e.target.value)}
                          >
                            <option value="auto">
                              {english
                                ? "Automatic · English, French and Derja"
                                : "Automatique · français, derja et anglais"}
                            </option>
                            <option value="model">
                              {english
                                ? "Advanced rewriting"
                                : "Reformulation linguistique approfondie"}
                            </option>
                          </select>
                        </label>
                        <small>
                          {english
                            ? "Short English answers can be revised immediately. Cross-language translation and advanced rewriting download a model on first use."
                            : "Les réponses courtes en français ou en anglais bénéficient d’une révision immédiate. La traduction et la rédaction approfondie téléchargent un modèle au premier usage."}
                        </small>
                      </details>
                    )}
                    <div className="compose-send">
                      <button
                        type="submit"
                        className="primary compact"
                        disabled={locked || voiceActive || !text.trim()}
                      >
                        <Send />
                        {english ? "Send to Be Smart" : "Envoyer à Be Smart"}
                      </button>
                      {!!err && text.trim() && !locked && (
                        <button
                          type="button"
                          className="textbtn"
                          onClick={manual}
                        >
                          {english
                            ? "Use my original text"
                            : "Proposer mon texte tel quel"}
                        </button>
                      )}
                      {ctl.current && (
                        <button
                          type="button"
                          className="textbtn"
                          onClick={() => ctl.current?.abort()}
                        >
                          {english ? "Stop" : "Interrompre"}
                        </button>
                      )}
                    </div>
                  </form>
                )}
              {canSkip && (
                <button
                  type="button"
                  className="textbtn skip-step"
                  disabled={locked || voiceActive}
                  onClick={() =>
                    advance(
                      "",
                      current === "models"
                        ? { diagrams: [] }
                        : current === "companyResearch"
                          ? { companySource: "", companyChecked: "" }
                          : {},
                    )
                  }
                >
                  {current === "company"
                    ? english
                      ? "Project without a host"
                      : "Projet sans organisme d’accueil"
                    : current === "companyResearch"
                      ? english
                        ? "Continue with my own notes"
                        : "Continuer avec mes observations"
                      : english
                        ? "Skip this step"
                        : "Passer cette étape"}
                </button>
              )}
            </div>
          ) : (
            <div className="dialogue review">
              <h2>
                {english
                  ? "Review your project brief"
                  : "Relisez votre fiche projet"}
              </h2>
              <dl>
                {interview.map(([id, label]) => (
                  <div key={id}>
                    <dt>
                      {label}
                      <button
                        disabled={locked}
                        className="textbtn"
                        type="button"
                        onClick={() => revisit(id)}
                      >
                        {english ? "Edit answer" : "Reprendre"}
                      </button>
                    </dt>
                    <dd dir="auto">
                      {id === "outline"
                        ? c.facts.outline?.map((ch) => ch.title).join(" · ")
                        : id === "opening"
                          ? c.openingText
                          : id.startsWith("write-")
                            ? english
                              ? "Chapter approved"
                              : "Chapitre validé"
                            : c.facts[id]}
                    </dd>
                  </div>
                ))}
              </dl>
              <details>
                <summary>
                  {english
                    ? "Cover, references and abstracts"
                    : "Couverture, références et résumés"}
                </summary>
                <div className="stack">
                  {extras
                    .filter(([id]) => !report || id !== "company")
                    .map(([id, label]) => (
                      <label key={id}>
                        {english ? extraEnglish[id] : label}
                        <textarea
                          disabled={locked}
                          rows={2}
                          maxLength={9000}
                          value={c.facts[id] || ""}
                          onChange={(e) =>
                            changes({
                              ...c,
                              facts: { ...c.facts, [id]: e.target.value },
                              signature: "",
                            })
                          }
                        />
                      </label>
                    ))}
                </div>
              </details>
              {!ready && (
                <p className="notice">
                  {english
                    ? "Choose your institution and programme before approving your brief."
                    : "Sélectionnez votre établissement et votre formation pour valider cette fiche."}
                </p>
              )}
              {!approved ? (
                <button
                  type="button"
                  className="primary"
                  disabled={!ready || locked}
                  onClick={() => finish("approve")}
                >
                  <CheckCheck />
                  {english
                    ? "Approve project brief"
                    : "J’approuve la fiche du projet"}
                </button>
              ) : (
                <div className="stack export-pane">
                  <p className="success">
                    <CheckCheck size={17} />{" "}
                    {english
                      ? "Project brief approved"
                      : "Fiche projet approuvée"}
                  </p>
                  <KindTabs
                    disabled={locked}
                    uiLanguage={language}
                    kind={kind}
                    change={(k) => {
                      if (!locked) setKind(k);
                    }}
                  />
                  <DraftEditor
                    chapterTexts={c.chapterTexts}
                    key={kind + signature}
                    brief={c.facts}
                    {...{ section, track, kind }}
                    chat={c.chat}
                    cloud={account?.cloudAI}
                    onChange={Parts}
                    onBusy={Composing}
                  />
                  <small>
                    {english
                      ? "Downloading uses one credit for the chosen format. An identical export is free."
                      : "Le téléchargement utilise un crédit du format choisi. Un nouvel export identique est gratuit."}
                  </small>
                  <button
                    type="button"
                    className="primary"
                    onClick={() => finish("generate")}
                    disabled={locked || !allWritten}
                  >
                    <Download />
                    {english
                      ? "Generate and download"
                      : "Générer et télécharger"}
                  </button>
                </div>
              )}
            </div>
          )}
          {busy && (
            <p className="chat-feedback loading" role="status">
              <LoaderCircle />
              {busy}
            </p>
          )}
          {err && (
            <p className="chat-feedback error" role="alert">
              {err}
            </p>
          )}
          {done && (
            <p className="chat-feedback success" role="status">
              {done}
            </p>
          )}
          {savedError && (
            <p className="chat-feedback notice">
              {english
                ? "Tab storage is full. Keep this tab open until you export."
                : "Le stockage de cet onglet est plein. Gardez-le ouvert jusqu’à l’export."}
            </p>
          )}
        </section>
        <aside className="card sidecard chat-sidebar">
          <div className="iconbox purple">
            <GraduationCap />
          </div>
          <h2>{english ? "Your programme" : "Votre parcours"}</h2>
          {planning ? (
            <div className="scope">
              <strong>
                {ready
                  ? schoolName(section)
                  : english
                    ? "Your institution"
                    : "Ton établissement"}
              </strong>
              {ready && <p>{programName(section, track)}</p>}
              {current !== "opening" && (
                <button
                  className="textbtn"
                  disabled={locked || voiceActive}
                  onClick={() => revisit("opening")}
                >
                  {english ? "Edit project details" : "Revoir mon projet"}
                </button>
              )}
            </div>
          ) : (
            <fieldset disabled={locked} className="profile-fieldset">
              <SelectSection
                uiLanguage={language}
                {...{ section, track, change }}
              />
            </fieldset>
          )}
          {ready && (
            <p className="scope">
              {forProfile.length
                ? english
                  ? "Institutional guidelines are available for this format."
                  : "Consignes institutionnelles disponibles pour ce format."
                : profileFor(section, track, kind).workshop
                  ? english
                    ? "Writing guidance is available for your programme."
                    : "Repères de rédaction adaptés à votre parcours."
                  : english
                    ? "General guidance for this format and programme."
                    : "Conseils généraux pour ce format et ce parcours."}
            </p>
          )}
          {report && ready && !planning && (
            <LogoPicker
              key={section}
              section={section}
              facts={c.facts}
              update={updateFacts}
              en={english}
              disabled={locked || voiceActive}
            />
          )}
          {report && (
            <div className="chapter-pref">
              <label>
                {english ? "Chapter numbering" : "Numérotation des chapitres"}
                <select
                  value={c.facts.chapterStyle || "roman"}
                  disabled={locked || voiceActive}
                  onChange={(e) =>
                    updateFacts({ chapterStyle: e.target.value })
                  }
                >
                  <option value="roman">Chapitre I, II, III</option>
                  <option value="guide">
                    {english
                      ? "Department guide"
                      : "Suivre le guide du parcours"}
                  </option>
                  <option value="decimal">Chapitre 1, 2, 3</option>
                </select>
              </label>
              {ready &&
                c.facts.chapterStyle === "roman" &&
                profileFor(section, track, "report").chapterRules
                  ?.headingNumberScheme?.value === "decimal" && (
                  <small>
                    {english
                      ? "Your programme guide illustrates decimal chapter numbers."
                      : "Le guide du parcours illustre les chapitres en chiffres arabes."}
                  </small>
                )}
            </div>
          )}
          {report && ready && (
            <details className="studio-sources">
              <summary>
                {english ? "Writing references" : "Repères de rédaction"}
              </summary>
              {forProfile.map((g) => (
                <p key={g.id}>
                  <a href={g.url} target="_blank" rel="noreferrer">
                    {g.title}
                  </a>
                </p>
              ))}
              {section === "atofu-8241" &&
                profileFor(section, track).workshop && (
                  <p>{profileFor(section, track).formatGuide?.title}</p>
                )}
              {softwareProject(c.facts) && (
                <p>
                  <a
                    href="https://www.omg.org/spec/UML/2.5.1"
                    target="_blank"
                    rel="noreferrer"
                  >
                    OMG · UML 2.5.1
                  </a>
                </p>
              )}
              {c.facts.delivery === "Scrum" && (
                <p>
                  <a
                    href="https://scrumguides.org/scrum-guide.html"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Schwaber &amp; Sutherland · Scrum Guide
                  </a>
                </p>
              )}
              {!forProfile.length &&
                !profileFor(section, track).workshop &&
                !softwareProject(c.facts) && (
                  <p>
                    {english
                      ? "General project-writing guidance applies."
                      : "Repères généraux de rédaction pour ce parcours."}
                  </p>
                )}
            </details>
          )}
          {report && !planning && (
            <button
              className="outline compact"
              onClick={() =>
                changes({
                  ...c,
                  current: "opening",
                  openingReview: true,
                  openingText: c.facts.subject,
                  signature: "",
                  facts: { ...c.facts, studioFlow: "plan" },
                })
              }
            >
              {english
                ? "Review my outline with the coach"
                : "Construire mon plan avec l’accompagnatrice"}
            </button>
          )}
          <div className="interview-index">
            <h3>{english ? "Your project brief" : "Votre fiche"}</h3>
            <ol>
              {interview.map(([id, label]) => (
                <li key={id} className={current === id ? "active" : ""}>
                  <button
                    type="button"
                    onClick={() => revisit(id)}
                    disabled={
                      locked || voiceActive || !c.approvedFields.includes(id)
                    }
                  >
                    {c.approvedFields.includes(id) ? (
                      <Check size={15} />
                    ) : (
                      <i />
                    )}
                    {label}
                  </button>
                </li>
              ))}
            </ol>
          </div>
          {c.turns.length > 0 && (
            <details className="archive-chat">
              <summary>
                {english ? "Conversation history" : "Historique de l’échange"}
              </summary>
              {c.turns.map((t, i) => (
                <p key={i} dir="auto">
                  <b>
                    {interview.find(([id]) => id === t.field)?.[1]} ·{" "}
                    {t.role === "assistant"
                      ? "Be Smart"
                      : t.role === "approval"
                        ? "Approbation"
                        : "Vous"}
                  </b>
                  <br />
                  {t.raw && t.raw + " · "}
                  {t.text}
                </p>
              ))}
            </details>
          )}
          {!current && (
            <button
              type="button"
              className="textbtn"
              disabled={locked}
              onClick={() => {
                if (
                  window.confirm(
                    english
                      ? "Start a new project and replace this conversation?"
                      : "Commencer un nouveau projet et remplacer la conversation de cet onglet ?",
                  )
                ) {
                  changes({
                    ...freshChat(crypto.randomUUID(), {
                      ...defaultBrief,
                      ...(report
                        ? {
                            reportVersion: "2",
                            chapterStyle: "roman",
                            studioFlow: "plan",
                          }
                        : {}),
                      ...(english ? { language: "en" } : {}),
                    }),
                    current: report ? "opening" : "subject",
                  });
                  T("");
                  Dictated("");
                  Edit(false);
                  Mode("replace");
                }
              }}
            >
              {english ? "Start a new project" : "Commencer un nouveau projet"}
            </button>
          )}
        </aside>
      </div>
    </>
  );
}
