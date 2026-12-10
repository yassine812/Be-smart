"use client";
import { interfaceText } from "../lib/interface-copy";
import { useState } from "react";
import { BookOpen, ExternalLink, GraduationCap, Search } from "lucide-react";
import {
  schools,
  programCount,
  directory,
  sources,
  matchingGuides,
  profileFor,
  validSelection,
  canonical,
  schoolName,
  programName,
} from "../lib/catalog";
import { SelectSection } from "./AcademicProfile";
export function GuideCard({ g, uiLanguage }) {
  const t = interfaceText(uiLanguage);
  const english = uiLanguage === "en";
  return (
    <article className="public-guide">
      <small>
        {g.kind === "report" ? t("Rapport") : t("Soutenance")} ·{" "}
        {g.year || t("Édition non datée")}
      </small>
      <h3>{g.title}</h3>
      <p>{g.school}</p>
      <details>
        <summary>
          {english
            ? "Scope and requirements"
            : "Champ d’application et consignes"}
        </summary>
        <p>
          {[g.degreeTerms?.join(" / "), g.programTerms?.join(", ")]
            .filter(Boolean)
            .join(" · ") ||
            t("Selon le périmètre indiqué par l’établissement.")}
        </p>
        <ul>
          {g.rules.map((r, i) => (
            <li key={i}>
              <b>{r.title}.</b> {r.action} <small>{r.reference}</small>
            </li>
          ))}
        </ul>
      </details>
      <a href={g.url} target="_blank" rel="noreferrer">
        {english
          ? "View institutional source"
          : "Consulter la source institutionnelle"}{" "}
        <ExternalLink size={14} />
      </a>
    </article>
  );
}
export default function Resources({
  section,
  track,
  change,
  uiLanguage = "fr",
}) {
  const t = interfaceText(uiLanguage);
  const english = uiLanguage === "en";
  const [mode, M] = useState("profil"),
    [q, Q] = useState(""),
    [k, K] = useState("all");
  const local = [
    ...matchingGuides(section, track, "report"),
    ...matchingGuides(section, track, "slides"),
  ];
  const matches = (mode === "profil" ? local : sources).filter(
    (g) =>
      (k === "all" || k === g.kind) &&
      canonical(
        [
          g.title,
          g.school,
          ...g.schoolAliases,
          ...g.programTerms,
          ...g.degreeTerms,
        ].join(" "),
      ).includes(canonical(q)),
  );
  return (
    <>
      <div className="page-title">
        <h1>
          {english ? (
            <>
              Degree <em>directory.</em>
            </>
          ) : (
            <>
              Annuaire des <em>formations.</em>
            </>
          )}
        </h1>
        <p>
          {schools.length}{" "}
          {english
            ? "public and private institutions"
            : "établissements publics et privés"}{" "}
          · {programCount.toLocaleString(english ? "en-GB" : "fr-FR")}{" "}
          {english
            ? "programmes listed in ATOFU."
            : "formations répertoriées dans l’ATOFU."}
        </p>
      </div>
      <section className="card guidebook">
        <div className="kindtabs">
          <button
            className={mode === "profil" ? "selected" : ""}
            onClick={() => {
              M("profil");
              Q("");
            }}
          >
            <GraduationCap />
            {english ? "My programme" : "Ma formation"}
          </button>
          <button
            className={mode === "all" ? "selected" : ""}
            onClick={() => M("all")}
          >
            <BookOpen />
            {english ? "Published guides" : "Guides publics"}
          </button>
        </div>
        {mode === "profil" ? (
          <>
            <SelectSection
              uiLanguage={uiLanguage}
              {...{ section, track, change }}
            />
            <p className="scope">
              {english
                ? "The ministry directory covers several academic years. Check current availability with your institution."
                : "L’annuaire du ministère comprend plusieurs promotions. Vérifiez l’ouverture de la filière auprès de l’établissement."}{" "}
              <a href={directory.url} target="_blank" rel="noreferrer">
                {english ? "Open ATOFU" : "Ouvrir l’ATOFU"}
              </a>
            </p>
            {validSelection(section, track) && (
              <h2>
                {english
                  ? "Guides for your programme"
                  : "Guides pour votre parcours"}
              </h2>
            )}
          </>
        ) : (
          <label>
            {english ? "Search for a guide" : "Rechercher un guide"}
            <input
              type="search"
              value={q}
              onChange={(e) => Q(e.target.value)}
              placeholder={
                english
                  ? "Institution, degree or discipline"
                  : "Établissement, diplôme ou discipline"
              }
            />
          </label>
        )}
        {(mode === "all" || local.length > 0) && (
          <label className="guidefilter">
            {english ? "Document type" : "Type de document"}
            <select value={k} onChange={(e) => K(e.target.value)}>
              <option value="all">
                {english ? "Report and defence" : "Rapport et soutenance"}
              </option>
              <option value="report">{english ? "Report" : "Rapport"}</option>
              <option value="slides">
                {english ? "Defence" : "Soutenance"}
              </option>
            </select>
          </label>
        )}
        {(mode === "all" || validSelection(section, track)) &&
          !matches.length && (
            <p className="notice">
              {mode === "profil"
                ? profileFor(section, track, k === "all" ? "report" : k)
                    .workshop
                  ? t(
                      "Aucun guide public pour cette sélection. Le diagnostic utilise les repères de rédaction de l’atelier pour ce parcours.",
                    )
                  : t(
                      "Aucun guide public vérifié pour cette sélection. Le diagnostic utilisera les conseils généraux de l’atelier.",
                    )
                : t("Aucun guide dans cette sélection.")}
            </p>
          )}
        {matches.map((g) => (
          <GuideCard uiLanguage={uiLanguage} key={g.id} g={g} />
        ))}
      </section>
    </>
  );
}
