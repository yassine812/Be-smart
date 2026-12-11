"use client";
import GuideSource from "./GuideSource";
import { interfaceText } from "../lib/interface-copy";
import { useMemo, useState } from "react";
import { BookOpen, GraduationCap, Search } from "lucide-react";
import {
  schools,
  programCount,
  coverageCounts,
  coverageNotices,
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
      <GuideSource url={g.url} reference={g.title} english={english}>
        {english
          ? "View institutional source"
          : "Consulter la source institutionnelle"}{" "}
        <BookOpen size={12} aria-hidden="true" />
      </GuideSource>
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
  const counts = useMemo(coverageCounts, []);
  const notices = coverageNotices(section, track);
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
          ...(g.schoolAliases || []),
          ...(g.programTerms || []),
          ...(g.degreeTerms || []),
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
        {mode === "all" && (
          <p className="scope">
            {english
              ? `Institutional guidance was searched for by name: ${counts.searched} institutions for reports and ${counts.searchedDefenses} for defences. Verified instructions currently cover ${counts.report} institutions for reports and ${counts.slides} for defences, for the programmes indicated.`
              : `La recherche a porté sur ${counts.searched} établissements pour le rapport et ${counts.searchedDefenses} pour la soutenance. Des consignes vérifiées sont intégrées pour ${counts.report} établissements côté rapport et ${counts.slides} côté soutenance, pour les parcours indiqués.`}
          </p>
        )}
        {mode === "profil" && validSelection(section, track) && (
          <div className="profile-coverage">
            {["report", "slides"]
              .filter((type) => k === "all" || k === type)
              .map((type) => {
                const profile = profileFor(section, track, type);
                const count = profile.guides.length;
                return (
                  <div key={type}>
                    <strong>
                      {type === "report"
                        ? english
                          ? "Written report"
                          : "Rapport écrit"
                        : english
                          ? "Oral defence"
                          : "Soutenance orale"}
                    </strong>
                    <small>
                      {count
                        ? english
                          ? count +
                            " institutional source" +
                            (count > 1 ? "s" : "")
                          : count +
                            " source" +
                            (count > 1 ? "s" : "") +
                            " institutionnelle" +
                            (count > 1 ? "s" : "")
                        : profile.workshop
                          ? english
                            ? "Departmental guidelines integrated"
                            : "Consignes du département intégrées"
                          : english
                            ? "General guidance · no verified guide for this programme"
                            : "Conseils généraux · guide du parcours à confirmer"}
                    </small>
                  </div>
                );
              })}
          </div>
        )}
        {mode === "all" && !matches.length && (
          <p className="notice">{t("Aucun guide dans cette sélection.")}</p>
        )}
        {mode === "profil" &&
          k !== "slides" &&
          notices.map((n) => (
            <p className="scope" key={n.url}>
              {english
                ? "A department guide has been announced. The public notice does not give the detailed instructions."
                : n.detail}{" "}
              <a href={n.url} target="_blank" rel="noreferrer">
                {english ? "Department notice" : "Annonce du département"}
              </a>
            </p>
          ))}
        {matches.map((g) => (
          <GuideCard uiLanguage={uiLanguage} key={g.id} g={g} />
        ))}
      </section>
    </>
  );
}
