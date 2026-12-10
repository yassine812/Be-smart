"use client";
import { useState } from "react";
import { BookOpen, ExternalLink, FileText, Presentation } from "lucide-react";
import { guides, oral } from "../lib/catalog";
export default function Resources({ section, change }) {
  const [mode, M] = useState("report");
  const g = guides[section];
  return (
    <>
      <div className="page-title">
        <div className="eyeline">
          <BookOpen /> RÉFÉRENTIELS
        </div>
        <h1>
          Les guides <em>PFE.</em>
        </h1>
        <p>
          Retrouvez l’origine des vérifications et les consignes applicables à
          votre parcours.
        </p>
      </div>
      <div className="card guidebook">
        <div className="kindtabs">
          <button
            className={mode === "report" ? "selected" : ""}
            onClick={() => M("report")}
          >
            <FileText />
            Rapport
          </button>
          <button
            className={mode === "slides" ? "selected" : ""}
            onClick={() => M("slides")}
          >
            <Presentation />
            Soutenance
          </button>
        </div>
        {mode === "report" ? (
          <>
            <div className="guidepills">
              {Object.keys(guides).map((k) => (
                <button
                  key={k}
                  className={section === k ? "chosen" : ""}
                  onClick={() => change(k)}
                >
                  {k}
                </button>
              ))}
            </div>
            <h2>{g.name}</h2>
            <p className="muted">
              {g.source} · {g.year} · Pages physiques du PDF fourni
            </p>
            {section === "SEG" && (
              <p className="notice">
                Ce guide s’applique à la licence appliquée en administration des
                affaires. Son édition date de 2015. Vérifiez auprès du
                département les consignes de votre promotion.
              </p>
            )}
            <h3>Présentation du manuscrit</h3>
            <p>
              {g.format.fonts.join(" ou ")} · {g.format.fontSize} pt · marges
              gauche {g.format.margins.left} cm, droite {g.format.margins.right}{" "}
              cm, haut {g.format.margins.top} cm et bas{" "}
              {g.format.margins.bottom} cm. <small>p. {g.format.pages}</small>
            </p>
            {g.sections.map((s) => (
              <details key={s.title}>
                <summary>
                  {s.title}
                  <span>p. {s.pages}</span>
                </summary>
                <p>{s.hint}</p>
              </details>
            ))}
            <h3>Consignes complémentaires</h3>
            {g.notes.map((s) => (
              <details key={s.title}>
                <summary>
                  {s.title}
                  <span>p. {s.pages}</span>
                </summary>
                <p>{s.text}</p>
              </details>
            ))}
          </>
        ) : (
          <>
            <h2>Préparer la soutenance</h2>
            <p className="notice">
              Ces établissements publient leurs propres consignes. Pour un PFE à
              Zaghouan, vérifiez la durée et les attentes auprès de votre jury.
            </p>
            {oral.map((s) => (
              <article key={s.name}>
                <div className="eyeline">
                  {s.name} · {s.year}
                </div>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
                <a href={s.url} target="_blank" rel="noreferrer">
                  Ouvrir la source · {s.page} <ExternalLink size={15} />
                </a>
              </article>
            ))}
          </>
        )}
      </div>
    </>
  );
}
