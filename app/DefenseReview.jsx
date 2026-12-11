"use client";
import GuideSource from "./GuideSource";
import { useEffect, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  MapPin,
  MonitorPlay,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Timer,
} from "lucide-react";
import { interfaceText } from "../lib/interface-copy";
import "./defense-review.css";
const rangeText = ([a, b]) =>
  a === b ? String(a) : a === 0 ? "≤ " + b : a + "–" + b;
const blankClock = { elapsed: 0, start: null };
function Rehearsal({ id, english, duration, personalTime }) {
  const key = "besmart-rehearsal-" + id;
  const [stamp, setStamp] = useState(blankClock),
    [now, setNow] = useState(Date.now);
  useEffect(() => {
    try {
      const data = JSON.parse(sessionStorage.getItem(key));
      if (
        data &&
        typeof data.elapsed === "number" &&
        (data.start === null || typeof data.start === "number")
      )
        setStamp(data);
      else setStamp(blankClock);
    } catch {
      setStamp(blankClock);
    }
    setNow(Date.now());
  }, [key]);
  useEffect(() => {
    if (!stamp.start) return;
    const tick = setInterval(() => setNow(Date.now()), 350);
    return () => clearInterval(tick);
  }, [stamp.start]);
  const elapsed =
    stamp.elapsed + (stamp.start ? Math.max(0, now - stamp.start) : 0);
  function change(next) {
    setNow(Date.now());
    setStamp(next);
    try {
      sessionStorage.setItem(key, JSON.stringify(next));
    } catch {}
  }
  const seconds = Math.floor(elapsed / 1000);
  return (
    <div className="def-clock">
      <div className="def-clock-header">
        <Timer aria-hidden="true" size={16} />
        <strong>{english ? "Rehearse aloud" : "Répéter à voix haute"}</strong>
        <time aria-label={english ? "Elapsed time" : "Temps écoulé"}>
          {String(Math.floor(seconds / 60)).padStart(2, "0")}:
          {String(seconds % 60).padStart(2, "0")}
        </time>
      </div>
      {duration && (
        <p>
          {english
            ? "Speaking time in the guide"
            : "Durée de l’exposé selon le guide"}{" "}
          · <strong>{rangeText(duration.value)} min</strong>
        </p>
      )}
      {personalTime && (
        <p>
          {english ? "Your selected guideline" : "Votre consigne sélectionnée"}{" "}
          · <strong>{rangeText(personalTime)} min</strong>
        </p>
      )}
      <div className="def-actions">
        <button
          type="button"
          onClick={() =>
            change(
              stamp.start
                ? {
                    elapsed:
                      stamp.elapsed + Math.max(0, Date.now() - stamp.start),
                    start: null,
                  }
                : { elapsed: stamp.elapsed, start: Date.now() },
            )
          }
        >
          {stamp.start ? <Pause size={14} /> : <Play size={14} />}{" "}
          {stamp.start
            ? "Pause"
            : stamp.elapsed
              ? english
                ? "Resume"
                : "Reprendre"
              : english
                ? "Start rehearsal"
                : "Chronométrer"}
        </button>
        {(stamp.elapsed > 0 || stamp.start) && (
          <button
            type="button"
            aria-label={english ? "Reset timer" : "Remettre le compteur à zéro"}
            onClick={() => change(blankClock)}
          >
            <RotateCcw size={14} />
          </button>
        )}
      </div>
      {duration && seconds > duration.value[1] * 60 && (
        <small>
          {english
            ? "Your rehearsal exceeds the guide’s time."
            : "La répétition dépasse la durée indiquée."}
        </small>
      )}
    </div>
  );
}
const copyEN = {
  "Annoncer le plan": "Introduce the outline",
  "Ajuster le nombre de diapositives": "Review the slide count",
  "Alléger le texte": "Reduce slide text",
  "Vérifier le numéro de diapositive": "Check slide numbering",
  "Montrer un résultat": "Show a result",
  "Réduire le nombre de puces": "Reduce the number of bullets",
  "Vérifier le support visuellement": "Inspect the slide visuals",
  "Conseil général de soutenance": "General presentation advice",
  Conseil: "Advice",
  "Exigence à vérifier": "Requirement to check",
  "Aucun titre de plan repéré sur les premières diapositives.":
    "No outline heading was detected on the opening slides.",
  "Insérez un plan près du début du support, avec les principaux titres de votre exposé.":
    "Add an outline near the beginning with the main topics of your talk.",
  "Aucun numéro détecté sur la diapositive ou dans son masque.":
    "No number was detected on the slide or its master.",
  "Aucun titre de diapositive n’annonce explicitement une démonstration ou un résultat.":
    "No slide title explicitly announces a result or demonstration.",
  "Vérifiez où vous montrez une preuve du travail réalisé. Un résultat peut déjà figurer dans une illustration.":
    "Identify where you show evidence of your work. An illustration may already provide a result.",
  "Aucun texte de diapositive exploitable.":
    "No readable slide text was detected.",
  "Parcourez les visuels et vérifiez le déroulé dans PowerPoint.":
    "Check the slide visuals and review the story in PowerPoint.",
  "Aucun titre correspondant repéré dans les diapositives.":
    "No corresponding slide heading was detected.",
};
function englishCopy(s, translate) {
  if (!s) return "";
  if (copyEN[s]) return copyEN[s];
  return translate(s)
    .replace(/^(\d+) mots sur cette diapositive\.$/, "$1 words on this slide.")
    .replace(/^(\d+) diapositives visibles\.$/, "$1 visible slides.")
    .replace(
      /^(\d+) puces explicites sur cette diapositive\.$/,
      "$1 explicit bullet points on this slide.",
    )
    .replace(
      /^Ajouter le numéro (\d+) en pied de diapositive\.$/,
      "Add slide number $1 in the footer.",
    )
    .replace(
      /^Le guide indique (.+) diapositives\. Rééquilibrez la durée de chaque partie\.$/,
      "The guide specifies $1 slides. Adjust the time for each section.",
    )
    .replace(
      /^Ramenez la diapositive à (\d+) mots, titre compris\.$/,
      "Keep the slide, including its title, within $1 words.",
    )
    .replace(
      /^Gardez l’idée .* de (\d+) mots\.$/,
      "Keep the idea and the evidence on screen. Move explanations to the notes. The workshop benchmark is $1 words.",
    )
    .replace(
      /^Le guide indique (\d+) puces au maximum.*$/,
      "The guide suggests up to $1 bullet points. Group related ideas and elaborate aloud.",
    );
}
export default function DefenseReview({
  report,
  personalTime,
  english,
  docId,
  selected,
  onSelect,
  onLocate,
  onCorrect,
  answer,
  setAnswer,
  busy,
  ready,
  stale,
  onRefresh,
  locateNotice,
  onDetail,
}) {
  const [tab, setTab] = useState("all"),
    [limit, setLimit] = useState(8);
  const defense = report?.defense,
    disabled = busy || stale || !ready;
  const t = (s) => (english ? englishCopy(s, interfaceText("en")) : s);
  useEffect(() => {
    const target = report?.issues.find((i) => i.id === selected);
    if (!target) return;
    const scope = tab === "all" ? "all" : target.category;
    setTab(scope);
    setLimit((n) =>
      Math.max(
        n,
        report.issues
          .filter((i) => scope === "all" || i.category === scope)
          .indexOf(target) + 1,
      ),
    );
  }, [selected]);
  if (!defense)
    return (
      <div className="rr-review rr-pending">
        <MonitorPlay size={19} />
        {ready && !busy ? (
          <button onClick={onRefresh}>
            {english ? "Review the presentation" : "Analyser le diaporama"}
          </button>
        ) : (
          <span>
            {english ? "Reading slides…" : "Lecture des diapositives…"}
          </span>
        )}
      </div>
    );
  const issues = report.issues.filter(
    (i) => tab === "all" || i.category === tab,
  );
  return (
    <section
      className="rr-review def-review"
      aria-label={english ? "Defence review" : "Relecture de la soutenance"}
    >
      <div className="rr-overview def-overview">
        <div className="rr-overview-row">
          <h3>
            <b>{defense.visible}</b>
            <span>
              {english
                ? defense.visible === 1
                  ? "slide to present"
                  : "slides to present"
                : defense.visible === 1
                  ? "diapositive à présenter"
                  : "diapositives à présenter"}
            </span>
          </h3>
          <button
            className="rr-reload"
            disabled={busy || !ready}
            onClick={onRefresh}
            aria-label={english ? "Refresh review" : "Actualiser le diagnostic"}
          >
            <RefreshCw size={16} />
          </button>
        </div>
        <p className="rr-counts">
          {report.issues.length}{" "}
          {english
            ? report.issues.length === 1
              ? "item to review"
              : "items to review"
            : report.issues.length > 1
              ? "points à examiner"
              : "point à examiner"}
          {defense.total > defense.visible
            ? " · " +
              (defense.total - defense.visible) +
              (english
                ? " hidden"
                : defense.total - defense.visible === 1
                  ? " masquée"
                  : " masquées")
            : ""}
          {defense.targetCount
            ? " · " +
              "Guide" +
              " " +
              rangeText(defense.targetCount.value) +
              (english ? " slides" : " diapos")
            : ""}
        </p>
      </div>
      <p className="rr-scope">
        <BookOpen size={15} />
        <span>
          {defense.scope.length
            ? defense.scope
                .map((g) => [g.title, g.year].filter(Boolean).join(" · "))
                .join(" / ")
            : english
              ? "General oral presentation advice for this programme."
              : "Repères généraux de soutenance pour ce parcours."}
        </span>
      </p>
      {defense.converted && (
        <p className="rr-scope">
          {english
            ? "PDF text copy. Check projection and layout on the original slides."
            : "Copie texte du PDF. Vérifiez la projection et la mise en page sur le support original."}
        </p>
      )}
      <Rehearsal
        id={docId}
        english={english}
        duration={defense.duration}
        personalTime={personalTime}
      />
      <details className="rr-outline def-outline">
        <summary>
          <MonitorPlay size={16} />
          <span>
            {english ? "Presentation outline" : "Déroulé du diaporama"}
          </span>
          <ChevronDown size={15} />
        </summary>
        <ol>
          {defense.outline.map((s) => (
            <li key={s.slide}>
              <button
                disabled={disabled}
                onClick={() => onLocate({ slide: s.slide }, "")}
              >
                <small>{s.slide + 1}</small>
                <span>
                  {s.title ||
                    (english ? "Slide without text" : "Diapositive sans texte")}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </details>
      {!!report.manuals?.length && (
        <details className="rr-outline def-manual">
          <summary>
            <BookOpen size={16} />
            <span>
              {english
                ? "Jury and speaking guidelines"
                : "Consignes du jury et de l’oral"}
            </span>
            <ChevronDown size={15} />
          </summary>
          {report.manuals.map((m, i) => (
            <div key={i}>
              <strong>{t(m.title)}</strong>
              <p>{t(m.action)}</p>
              <small>
                {m.url ? (
                  <GuideSource
                    url={m.url}
                    reference={[m.source, m.reference || m.title]
                      .filter(Boolean)
                      .join(" · ")}
                    english={english}
                  >
                    {m.source}
                  </GuideSource>
                ) : (
                  m.source
                )}{" "}
                · {m.reference}
              </small>
            </div>
          ))}
        </details>
      )}
      <div className="rr-filters">
        <button
          aria-pressed={tab === "all"}
          onClick={() => {
            setTab("all");
            setLimit(8);
          }}
        >
          {english ? "All" : "Tout"}
        </button>
        <button
          aria-pressed={tab === "story"}
          onClick={() => {
            setTab("story");
            setLimit(8);
          }}
        >
          {english ? "Story" : "Déroulé"}
        </button>
        <button
          aria-pressed={tab === "projection"}
          onClick={() => {
            setTab("projection");
            setLimit(8);
          }}
        >
          {english ? "Projection" : "Projection"}
        </button>
      </div>
      {stale && (
        <p className="rr-stale">
          {english
            ? "Refreshing the slide review…"
            : "Actualisation de la relecture…"}
        </p>
      )}
      {locateNotice && (
        <p className="rr-notice" role="status">
          {locateNotice}
        </p>
      )}
      <ol className="rr-list">
        {issues.slice(0, limit).map((issue) => {
          const open = selected === issue.id;
          return (
            <li key={issue.id} className={"rr-item" + (open ? " rr-open" : "")}>
              <button
                className="rr-item-toggle"
                aria-expanded={open}
                onClick={() => onSelect(issue)}
              >
                <span className="rr-item-lead">
                  <strong>
                    {(english && issue.englishTitle) || t(issue.title)}
                  </strong>
                  <small>
                    <MapPin size={13} />{" "}
                    {issue.where.replace(
                      "Diapositive",
                      english ? "Slide" : "Diapositive",
                    )}
                  </small>
                </span>
                <ChevronDown size={15} />
              </button>
              {open && (
                <div className="rr-item-body def-item-body">
                  <p>
                    {(english && issue.englishObserved) || t(issue.observed)}
                  </p>
                  <button
                    className="rr-locate"
                    disabled={disabled}
                    onClick={() => onLocate(issue.anchor, issue.where)}
                  >
                    <MonitorPlay size={14} />
                    {english ? "Show slide" : "Voir la diapositive"}
                  </button>
                  <p>{(english && issue.englishAction) || t(issue.action)}</p>
                  {issue.input && issue.fix && (
                    <label className="rr-edit">
                      {english ? "Text to project" : "Texte à projeter"}
                      <textarea
                        value={answer}
                        onChange={(e) => setAnswer(e.target.value)}
                        rows={4}
                      />
                    </label>
                  )}
                  <small className="rr-source">
                    {t(issue.level)} ·{" "}
                    {issue.url ? (
                      <GuideSource
                        url={issue.url}
                        reference={issue.source}
                        english={english}
                      >
                        {t(issue.source)}
                      </GuideSource>
                    ) : (
                      t(issue.source)
                    )}
                  </small>
                  {issue.fix && (
                    <button
                      className="rr-apply"
                      disabled={disabled || (issue.input && !answer.trim())}
                      onClick={() => onCorrect(issue)}
                    >
                      {english ? "Apply" : "Appliquer"}
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {!issues.length && (
        <p className="rr-scope">
          {english
            ? "No items detected in this category."
            : "Aucun point détecté dans cette catégorie."}
        </p>
      )}
      {issues.length > limit && (
        <button className="rr-more" onClick={() => setLimit(limit + 12)}>
          {english ? "Show more" : "Afficher la suite"}
        </button>
      )}
      <button className="rr-more" onClick={onDetail} disabled={disabled}>
        {english ? "Open full review" : "Consulter le diagnostic détaillé"}
      </button>
    </section>
  );
}
