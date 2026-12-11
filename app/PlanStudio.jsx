"use client";
import GuideSource from "./GuideSource";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Plus,
  Trash2,
  BookOpen,
} from "lucide-react";
import {
  reviseOutline,
  openingDetails,
  proposeOutline,
  cleanOutline,
  frontMatter,
} from "../lib/report-plan";
import {
  validSelection,
  matchingGuides,
  profileFor,
  programName,
  directory,
  schoolName,
} from "../lib/catalog";
import { chapterNumber } from "../lib/report-studio";
import { facultyLogo } from "../lib/report-media";
import { LogoPicker, CompanySearch, imageToPng } from "./ReportStudioTools";
import { SelectSection } from "./AcademicProfile";
import Voice from "./Voice";
import { suggestWording } from "../lib/client";
import { Pager, useSwipe } from "./ReportPager";
export function ProjectOpening({
  c,
  en,
  section,
  track,
  change,
  patch,
  next,
  cloud,
  phase,
  Phase,
}) {
  const t = (fr, eng) => (en ? eng : fr),
    b = c.facts,
    [note, N] = useState(c.openingText || ""),
    [review, R] = useState(!!c.openingReview);
  const [status, Status] = useState(""),
    [notice, Notice] = useState("");
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function capture(raw = note, originalOnly = false, spoken = false) {
    if (controller.current || !raw.trim()) return;
    const abort = new AbortController();
    controller.current = abort;
    Status(t("Reformulation…", "Rewriting…"));
    Notice("");
    let interpreted = raw;
    try {
      if (!originalOnly)
        interpreted = await suggestWording(raw, {
          target: en ? "en" : "fr",
          purpose: "opening",
          spoken,
          cloud,
          progress: Status,
          signal: abort.signal,
        });
      if (abort.signal.aborted) return;
    } catch (err) {
      if (!abort.signal.aborted)
        Notice(
          err.message || t("La reformulation a échoué.", "Rewriting failed."),
        );
      return;
    } finally {
      controller.current = null;
      if (!abort.signal.aborted) Status("");
    }
    const original = openingDetails(raw, section, track);
    const f = openingDetails(
      interpreted,
      original.section || section,
      original.track || track,
    );
    f.company = original.company || f.company;
    if (f.section && (f.section !== section || f.track !== track))
      change(f.section, f.track);
    patch(
      { subject: f.subject || b.subject, company: f.company || b.company },
      {
        openingReview: true,
        openingText: raw,
        openingInterpretation: interpreted !== raw ? interpreted : "",
      },
    );
    R(true);
  }
  const type =
    b.projectType ||
    (/informatique|logiciel|software|computer/i.test(
      programName(section, track),
    )
      ? en
        ? "Software"
        : "Logiciel"
      : "");
  return (
    <div className="plan-flow">
      {!review ? (
        <>
          <label>
            {t("Ton premier message", "Your first message")}
            <textarea
              rows={3}
              value={note}
              readOnly={!!status || phase !== "idle"}
              maxLength={3000}
              onChange={(e) => {
                N(e.target.value);
                patch({}, { openingText: e.target.value });
              }}
              placeholder={t(
                "Mon sujet est… Je fais mon stage chez… J’étudie à… en…",
                "My topic is… My host is… I study at… in…",
              )}
            />
          </label>
          {status && <small role="status">{status}</small>}
          {notice && (
            <p role="alert">
              {notice}{" "}
              <button
                type="button"
                className="textbtn"
                onClick={() => capture(note, true)}
              >
                {t("Utiliser mon texte", "Use my wording")}
              </button>
            </p>
          )}
          <Voice
            english={en}
            cloud={cloud}
            disabled={!!status}
            onState={Phase}
            onText={(s) => {
              const value = [note.trim(), s].filter(Boolean).join(" ");
              N(value);
              patch({}, { openingText: value });
              capture(value, false, true);
            }}
          />
          <button
            className="primary compact"
            disabled={!!status || !note.trim() || phase !== "idle"}
            onClick={() => capture()}
          >
            {t("Envoyer mon message", "Send my message")}{" "}
            <ArrowRight size={15} />
          </button>
        </>
      ) : (
        <>
          <blockquote dir="auto">{note}</blockquote>
          {c.openingInterpretation && (
            <p dir="auto">{c.openingInterpretation}</p>
          )}
          {notice && <p>{notice}</p>}
          <p>
            {t(
              "Voici ce que j’ai compris. Précise les éléments manquants et je chercherai les sources pour préparer ton plan.",
              "Here is what I understood. Fill in any missing details and I’ll look up sources for your outline.",
            )}
          </p>
          <label>
            {t("Sujet du rapport", "Report topic")}
            <input
              maxLength={450}
              value={b.subject || ""}
              onChange={(e) => patch({ subject: e.target.value })}
            />
          </label>
          <label>
            {t(
              "Société d’accueil, si applicable",
              "Host organisation, if applicable",
            )}
            <input
              maxLength={160}
              value={b.company || ""}
              onChange={(e) =>
                patch({
                  company: e.target.value,
                  companyResearch: "",
                  companySource: "",
                  companyChecked: "",
                })
              }
            />
          </label>
          <SelectSection
            {...{ section, track, change, uiLanguage: en ? "en" : "fr" }}
          />
          <div className="plan-row">
            <label>
              {t("Nature du projet", "Project type")}
              <select
                value={type}
                onChange={(e) => patch({ projectType: e.target.value })}
              >
                <option value="">{t("Choisir", "Choose")}</option>
                {(en
                  ? ["Software", "Field study", "Technical project"]
                  : ["Logiciel", "Étude de terrain", "Projet technique"]
                ).map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              {t("Méthode, si connue", "Method, if known")}
              <input
                list="plan-methods"
                value={b.delivery || ""}
                maxLength={80}
                onChange={(e) => patch({ delivery: e.target.value })}
              />
              <datalist id="plan-methods">
                {["Scrum", "Kanban", "Cycle en V"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </datalist>
            </label>
          </div>
          <button
            className="primary"
            disabled={
              !validSelection(section, track) || !b.subject?.trim() || !type
            }
            onClick={() => next({ ...b, projectType: type }, note)}
          >
            {t("Préparer mon plan", "Prepare my outline")}{" "}
            <ArrowRight size={16} />
          </button>
          <button
            className="textbtn"
            onClick={() => {
              R(false);
              patch({}, { openingReview: false });
            }}
          >
            {t("Reprendre mon message", "Edit my message")}
          </button>
        </>
      )}
    </div>
  );
}
export function PlanReview({
  b,
  en,
  section,
  track,
  patch,
  approve,
  back,
  cloud,
}) {
  const t = (fr, eng) => (en ? eng : fr);
  const plan = b.outline || proposeOutline(b, section, track),
    front = frontMatter(b, section, track),
    total = plan.length + 3;
  const [request, Request] = useState(""),
    [reply, Reply] = useState(""),
    [speaking, Speaking] = useState("idle"),
    [rawRequest, RawRequest] = useState(""),
    [wordingStatus, WordingStatus] = useState("");
  const rewriting = useRef(null);
  useEffect(() => () => rewriting.current?.abort(), []);
  async function prepareRequest(raw, spoken = false) {
    const ctl = new AbortController();
    rewriting.current = ctl;
    WordingStatus(t("Reformulation…", "Rewriting…"));
    try {
      return await suggestWording(raw, {
        target: en ? "en" : "fr",
        purpose: "outline",
        spoken,
        cloud,
        progress: WordingStatus,
        signal: ctl.signal,
      });
    } finally {
      if (!ctl.signal.aborted) WordingStatus("");
      rewriting.current = null;
    }
  }
  const [index, I] = useState(0),
    [error, E] = useState(""),
    [research, S] = useState(null),
    [adding, A] = useState(false);
  useEffect(() => {
    const ctl = new AbortController();
    S(null);
    fetch("/api/plan-research", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject: b.subject, section, track }),
      signal: ctl.signal,
    })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(S)
      .catch(() => {
        if (!ctl.signal.aborted) S({ topicUnavailable: true });
      });
    return () => ctl.abort();
  }, [b.subject, section, track]);
  const chapter = plan[index - 2],
    shown = Math.min(index, total - 1),
    swipe = useSwipe(shown, total, I);
  const edit = (next) => {
    patch({ outline: next });
    E("");
  };
  const editChapter = (diff) =>
    edit(plan.map((c, i) => (i === index - 2 ? { ...c, ...diff } : c)));
  function move(delta) {
    const next = [...plan],
      i = index - 2;
    [next[i], next[i + delta]] = [next[i + delta], next[i]];
    edit(next);
    I(index + delta);
  }
  async function useLogo() {
    A(true);
    try {
      const png = await imageToPng(research.logo.image, 490, 270);
      patch({ facultyLogo: png, logoSchool: section });
    } catch {
      E(
        t(
          "Importe l’image depuis la page source.",
          "Import the image from its source page.",
        ),
      );
    } finally {
      A(false);
    }
  }
  function confirm() {
    try {
      approve(cleanOutline(plan));
    } catch (e) {
      E(e.message);
    }
  }
  const gu = matchingGuides(section, track, "report"),
    profile = profileFor(section, track);
  return (
    <div className="plan-flow">
      <section className="plan-paper" {...swipe}>
        <Pager
          index={shown}
          set={I}
          total={total}
          en={en}
          label={t("Aperçu du rapport", "Report preview")}
        />
        {index === 0 ? (
          <>
            <div className="plan-cover">
              <div className="cover-kicker">
                {t("Projet de fin d’études", "Final-year project")}
              </div>
              {((b.logoSchool === section && b.facultyLogo) ||
                facultyLogo(section)) && (
                <img
                  alt={t("Logo de la faculté", "Institution logo")}
                  src={
                    "data:image/png;base64," +
                    ((b.logoSchool === section && b.facultyLogo) ||
                      facultyLogo(section))
                  }
                />
              )}
              <h3>{b.subject}</h3>
              <p>
                {front.institution}
                <br />
                {front.programme}
              </p>
              <p>
                {[b.student, b.company, b.year].filter(Boolean).join(" · ")}
              </p>
            </div>
            <details>
              <summary>{t("Modifier la couverture", "Edit cover")}</summary>
              {[
                ["student", "Auteur", "Author"],
                ["supervisor", "Encadrement", "Supervisor"],
                ["year", "Année universitaire", "Academic year"],
              ].map(([k, f, e]) => (
                <label key={k}>
                  {t(f, e)}
                  <input
                    value={b[k] || ""}
                    maxLength={140}
                    onChange={(x) => patch({ [k]: x.target.value })}
                  />
                </label>
              ))}
              <LogoPicker {...{ section, facts: b, update: patch, en }} />
            </details>
            {!facultyLogo(section) && !b.facultyLogo && (
              <small>
                {!research ? (
                  t("Recherche du logo…", "Looking for the logo…")
                ) : research.logo ? (
                  <>
                    <a
                      href={research.logo.source}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {research.logo.title}
                    </a>{" "}
                    <button type="button" disabled={adding} onClick={useLogo}>
                      {t("Utiliser ce logo", "Use this logo")}
                    </button>
                  </>
                ) : (
                  t(
                    "Logo non identifié. Tu peux l’ajouter dans la couverture.",
                    "Logo not identified. You can add it to the cover.",
                  )
                )}
              </small>
            )}
          </>
        ) : index === 1 ? (
          <>
            <h3>{t("Sommaire du rapport", "Report contents")}</h3>
            <ol className="outline-list">
              {[
                ...(front.ack ? [t("Remerciements", "Acknowledgements")] : []),
                ...front.lists,
                ...(front.synthesis ? [t("Synthèse", "Synthesis")] : []),
                t("Introduction générale", "General introduction"),
                ...plan.map(
                  (c, i) =>
                    (en ? "Chapter " : "Chapitre ") +
                    chapterNumber(b, section, track, i + 1) +
                    " · " +
                    c.title,
                ),
                t("Conclusion et perspectives", "Conclusion and future work"),
                t("Références bibliographiques", "References"),
                "Résumé · Abstract · ملخص",
              ].map((v, i) => (
                <li key={i}>{v}</li>
              ))}
            </ol>
            <small>
              {t(
                "Les listes de figures et de tableaux seront alimentées par leurs légendes dans Word.",
                "Figure and table lists use the actual Word captions.",
              )}
            </small>
            <details>
              <summary>
                {t("Introduction générale", "General introduction")}
              </summary>
              <label>
                {t("Ouverture du rapport", "Opening paragraph")}
                <textarea
                  rows={4}
                  value={
                    b.introDraft ??
                    (en
                      ? "This project examines “" +
                        b.subject +
                        "”" +
                        (b.company ? " at " + b.company : "") +
                        "."
                      : "Ce projet porte sur « " +
                        b.subject +
                        " »" +
                        (b.company ? " au sein de " + b.company : "") +
                        ".")
                  }
                  onChange={(e) => patch({ introDraft: e.target.value })}
                />
              </label>
              <small>
                {t(
                  "La problématique et la démarche seront précisées au fil de l’entretien.",
                  "The interview will establish the problem and method.",
                )}
              </small>
            </details>
          </>
        ) : chapter ? (
          <>
            <div className="cover-kicker">
              {t("Chapitre ", "Chapter ")}
              {chapterNumber(b, section, track, index - 1)}
            </div>
            <label>
              {t("Titre du chapitre", "Chapter title")}
              <input
                maxLength={85}
                value={chapter.title}
                onChange={(e) => editChapter({ title: e.target.value })}
              />
            </label>
            <p>
              {t(
                "Ce chapitre développera les rubriques suivantes.",
                "This chapter will develop the following sections.",
              )}
            </p>
            {chapter.sections.map((s, j) => (
              <label key={j}>
                {j + 1}.
                <input
                  aria-label={t("Rubrique ", "Section ") + (j + 1)}
                  maxLength={85}
                  value={s.title}
                  onChange={(e) =>
                    editChapter({
                      sections: chapter.sections.map((v, k) =>
                        k === j ? { ...v, title: e.target.value } : v,
                      ),
                    })
                  }
                />
              </label>
            ))}
            <div className="line wrap">
              <button disabled={index === 2} onClick={() => move(-1)}>
                ↑ {t("Avancer", "Earlier")}
              </button>
              <button
                disabled={index === plan.length + 1}
                onClick={() => move(1)}
              >
                ↓ {t("Reculer", "Later")}
              </button>
              <button
                disabled={plan.length < 2}
                onClick={() => {
                  edit(plan.filter((c) => c.id !== chapter.id));
                  I(index - 1);
                }}
              >
                <Trash2 size={14} />
                {t("Retirer", "Remove")}
              </button>
            </div>
          </>
        ) : (
          <>
            <h3>
              {t(
                "Conclusion, références et résumés",
                "Conclusion, references and abstracts",
              )}
            </h3>
            <p>
              {t(
                "La conclusion reprendra les résultats, leurs limites et les perspectives. Le résumé français, l’abstract anglais et le ملخص arabe se rédigent une fois les résultats connus.",
                "The conclusion will cover results, limitations and next steps. The French, English and Arabic abstracts follow once the results are known.",
              )}
            </p>
            {[
              [
                "summary",
                "Résumé",
                "Ce projet porte sur « " + b.subject + " ».",
              ],
              [
                "abstractEn",
                "Abstract",
                "This project examines “" + b.subject + "”.",
              ],
              [
                "abstractAr",
                "ملخص",
                "يتناول هذا المشروع موضوع «" + b.subject + "».",
              ],
            ].map(([key, title, seed]) => (
              <details key={key}>
                <summary>{title}</summary>
                <label>
                  {t(
                    "Ébauche à compléter avec tes résultats",
                    "Draft to complete with your results",
                  )}
                  <textarea
                    rows={3}
                    dir={key === "abstractAr" ? "rtl" : "auto"}
                    value={b[key] ?? seed}
                    placeholder={seed}
                    onChange={(e) => patch({ [key]: e.target.value })}
                  />
                </label>
              </details>
            ))}
          </>
        )}
      </section>
      <div className="line wrap">
        <select
          aria-label={t("Aller à une page du plan", "Go to outline page")}
          value={shown}
          onChange={(e) => I(+e.target.value)}
        >
          {[
            t("Couverture", "Cover"),
            t("Sommaire", "Contents"),
            ...plan.map((c) => c.title),
            t("Fin du rapport", "End matter"),
          ].map((v, i) => (
            <option key={i} value={i}>
              {v}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={plan.length >= 10}
          onClick={() => {
            edit([
              ...plan,
              {
                id: "ch-" + crypto.randomUUID(),
                title: t("Nouveau chapitre", "New chapter"),
                sections: [
                  {
                    field: "implementation",
                    title: t("Travail réalisé", "Work carried out"),
                  },
                ],
              },
            ]);
            I(plan.length + 2);
          }}
        >
          <Plus size={15} />
          {t("Chapitre", "Chapter")}
        </button>
      </div>
      <details className="plan-request">
        <summary>
          {t("Demander un changement au plan", "Ask for an outline change")}
        </summary>
        <label>
          {t("Ta demande", "Your request")}
          <textarea
            value={request}
            readOnly={!!wordingStatus || speaking !== "idle"}
            rows={2}
            maxLength={300}
            onChange={(e) => Request(e.target.value)}
            placeholder={t(
              "Renomme le chapitre II en Étude des besoins",
              "Rename chapter II to Requirements",
            )}
          />
        </label>
        <small>
          {t(
            "Tu peux renommer un chapitre, le déplacer avant ou après un autre, ou lui ajouter une rubrique.",
            "Rename a chapter, move it before or after another, or add a section to it.",
          )}
        </small>
        {rawRequest && <blockquote dir="auto">{rawRequest}</blockquote>}
        <Voice
          english={en}
          cloud={cloud}
          onState={Speaking}
          disabled={!!wordingStatus}
          onText={async (s) => {
            const raw = [request.trim(), s].filter(Boolean).join(" ");
            RawRequest(raw);
            Request(raw);
            Reply("");
            try {
              Request(await prepareRequest(raw, true));
            } catch (e) {
              if (e.name !== "AbortError") Reply(e.message);
            }
          }}
        />
        {wordingStatus && <small role="status">{wordingStatus}</small>}
        <button
          className="outline compact"
          disabled={!request.trim() || speaking !== "idle" || !!wordingStatus}
          onClick={async () => {
            try {
              const command = rawRequest
                ? request
                : await prepareRequest(request);
              const revised = reviseOutline(plan, command, en);
              edit(revised);
              const changed = revised.findIndex(
                (c, i) => JSON.stringify(c) !== JSON.stringify(plan[i]),
              );
              I(Math.max(2, changed + 2));
              Reply(
                t(
                  "J’ai modifié le plan. Tu peux vérifier la proposition ci-dessus.",
                  "I updated your outline. Review the proposed chapter above.",
                ),
              );
              Request("");
              RawRequest("");
            } catch (e) {
              Reply(e.message);
            }
          }}
        >
          {t("Modifier le plan", "Update the outline")}
        </button>
        {reply && <p role="status">{reply}</p>}
      </details>
      <details className="plan-research" open>
        <summary>
          <BookOpen size={16} />{" "}
          {t("Recherches pour ton projet", "Research for your project")}
        </summary>
        <p>
          {front.institution} · {front.programme}{" "}
          <a href={directory.url} target="_blank" rel="noreferrer">
            {t("Annuaire du ministère", "Ministry directory")}
          </a>
        </p>
        {gu.map((g) => (
          <p key={g.id}>
            <GuideSource url={g.url} reference={g.title} english={en}>
              {g.title}
            </GuideSource>
          </p>
        ))}
        {profile.workshop && <p>{profile.formatGuide?.title}</p>}
        {!gu.length && !profile.workshop && (
          <small>
            {t(
              "Aucun guide vérifié pour cette filière. Le plan proposé reste modifiable.",
              "No verified guide for this programme. The proposed outline is editable.",
            )}
          </small>
        )}
        {b.company &&
          (b.companySource ? (
            <p>
              {b.companyResearch}{" "}
              <a href={b.companySource} target="_blank" rel="noreferrer">
                {b.company}
              </a>{" "}
              <button
                type="button"
                onClick={() =>
                  patch({
                    companyResearch: "",
                    companySource: "",
                    companyChecked: "",
                  })
                }
              >
                {t("Changer", "Change")}
              </button>
            </p>
          ) : (
            <CompanySearch
              name={b.company}
              en={en}
              choose={(s) =>
                patch({
                  companyResearch: s.text,
                  companySource: s.url,
                  companyChecked: s.checked,
                })
              }
            />
          ))}
        <h4>{t("Lectures en lien avec le sujet", "Reading on your topic")}</h4>
        {!research ? (
          <small role="status">
            {t("Recherche bibliographique…", "Searching publications…")}
          </small>
        ) : research.works?.length ? (
          research.works.map((w) => {
            const entry = [w.title, w.year, w.url].filter(Boolean).join(" · "),
              items = (b.topicSources || "").split("\n").filter(Boolean);
            return (
              <label key={w.url} className="plan-ref">
                <input
                  type="checkbox"
                  checked={items.includes(entry)}
                  onChange={(e) =>
                    patch({
                      topicSources: (e.target.checked
                        ? [...items, entry]
                        : items.filter((s) => s !== entry)
                      ).join("\n"),
                    })
                  }
                />
                <a href={w.url} target="_blank" rel="noreferrer">
                  {w.title} {w.year}
                </a>
              </label>
            );
          })
        ) : (
          <small>
            {research.topicUnavailable
              ? t(
                  "La recherche bibliographique est momentanément indisponible.",
                  "Publication search is temporarily unavailable.",
                )
              : t(
                  "Aucun résultat pour ce sujet.",
                  "No publications found for this topic.",
                )}
          </small>
        )}
      </details>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="line wrap">
        <button className="primary" onClick={confirm}>
          <Check size={16} />
          {t("Ce plan me convient", "Approve this outline")}
        </button>
        <button className="textbtn" onClick={back}>
          {t("Revoir mon projet", "Revisit my project")}
        </button>
      </div>
    </div>
  );
}
