"use client";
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
export function GuideCard({ g }) {
  return (
    <article className="public-guide">
      <small>
        {g.kind === "report" ? "Rapport" : "Soutenance"} ·{" "}
        {g.year || "Édition non datée"}
      </small>
      <h3>{g.title}</h3>
      <p>{g.school}</p>
      <details>
        <summary>Champ d’application et consignes</summary>
        <p>
          {[g.degreeTerms?.join(" / "), g.programTerms?.join(", ")]
            .filter(Boolean)
            .join(" · ") || "Selon le périmètre indiqué par l’établissement."}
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
        Consulter la source institutionnelle <ExternalLink size={14} />
      </a>
    </article>
  );
}
export default function Resources({ section, track, change }) {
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
          Annuaire des <em>formations.</em>
        </h1>
        <p>
          {schools.length} établissements publics et privés ·{" "}
          {programCount.toLocaleString("fr-FR")} formations répertoriées dans
          l’ATOFU.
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
            Ma formation
          </button>
          <button
            className={mode === "all" ? "selected" : ""}
            onClick={() => M("all")}
          >
            <BookOpen />
            Guides publics
          </button>
        </div>
        {mode === "profil" ? (
          <>
            <SelectSection {...{ section, track, change }} />
            <p className="scope">
              L’annuaire du ministère comprend plusieurs promotions. Vérifiez
              l’ouverture de la filière auprès de l’établissement.{" "}
              <a href={directory.url} target="_blank" rel="noreferrer">
                Ouvrir l’ATOFU
              </a>
            </p>
            {validSelection(section, track) && (
              <h2>Guides pour votre parcours</h2>
            )}
          </>
        ) : (
          <label>
            Rechercher un guide
            <input
              type="search"
              value={q}
              onChange={(e) => Q(e.target.value)}
              placeholder="Établissement, diplôme ou discipline"
            />
          </label>
        )}
        {(mode === "all" || local.length > 0) && (
          <label className="guidefilter">
            Type de document
            <select value={k} onChange={(e) => K(e.target.value)}>
              <option value="all">Rapport et soutenance</option>
              <option value="report">Rapport</option>
              <option value="slides">Soutenance</option>
            </select>
          </label>
        )}
        {(mode === "all" || validSelection(section, track)) &&
          !matches.length && (
            <p className="notice">
              {mode === "profil"
                ? profileFor(section, track, k === "all" ? "report" : k)
                    .workshop
                  ? "Aucun guide public pour cette sélection. Le diagnostic utilise les repères de rédaction de l’atelier pour ce parcours."
                  : "Aucun guide public vérifié pour cette sélection. Le diagnostic utilisera les conseils généraux de l’atelier."
                : "Aucun guide dans cette sélection."}
            </p>
          )}
        {matches.map((g) => (
          <GuideCard key={g.id} g={g} />
        ))}
      </section>
    </>
  );
}
