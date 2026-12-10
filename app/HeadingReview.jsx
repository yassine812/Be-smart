"use client";
import { useState } from "react";
import { CaseSensitive, ChevronDown, Crosshair, Pencil } from "lucide-react";

function describe(style = {}, english) {
  const parts = [];
  if (style.size)
    parts.push(
      style.size.toLocaleString(english ? "en" : "fr", {
        maximumFractionDigits: 2,
      }) + " pt",
    );
  if (style.allowedSizes)
    parts.push(style.allowedSizes.join(english ? " or " : " ou ") + " pt");
  const align = english
    ? {
        center: "centred",
        left: "left aligned",
        right: "right aligned",
        both: "justified",
        justify: "justified",
      }
    : {
        center: "centré",
        left: "à gauche",
        right: "à droite",
        both: "justifié",
        justify: "justifié",
      };
  if (style.bold != null)
    parts.push(
      style.bold ? (english ? "bold" : "gras") : english ? "regular" : "normal",
    );
  if (style.italic) parts.push(english ? "italic" : "italique");
  if (style.underline) parts.push(english ? "underlined" : "souligné");
  if (align[style.align]) parts.push(align[style.align]);
  if (style.font) parts.push(style.font);
  return parts.join(" · ");
}

export default function HeadingReview({
  titles,
  english,
  original,
  guide,
  disabled,
  onLocate,
  onEdit,
  onIssue,
}) {
  const [limit, setLimit] = useState(0);
  if (!titles?.length) return null;
  const main =
    titles.find((t) => t.projectTitle) ||
    titles.find((t) => t.role === "coverHeading");
  const firstChapter = titles.find((t) => t.role === "chapter");
  const example = titles.find((t) => t.issueId);
  const initial = [
    ...new Set(
      [
        main,
        example || firstChapter,
        titles.find((t) => t.reportLabel) ||
          titles.find(
            (t) => t !== main && t !== example && t.role === "coverHeading",
          ),
      ].filter(Boolean),
    ),
  ];
  const rows = limit
    ? titles.slice(0, limit)
    : initial.length
      ? initial
      : titles.slice(0, 2);
  const tr = (fr, en) => (english ? en : fr);
  const labels = {
    coverHeading: tr("Couverture", "Cover"),
    chapter: tr("Chapitre", "Chapter"),
    heading: tr("Intertitre", "Subheading"),
    section: tr("Rubrique", "Section"),
  };
  return (
    <section
      className="rr-headings"
      aria-label={tr("Typographie des titres", "Heading typography")}
    >
      <header>
        <CaseSensitive size={21} />
        <h4>{tr("Typographie des titres", "Heading typography")}</h4>
        <span>{titles.length}</span>
      </header>
      {!guide && (
        <p className="rr-title-policy">
          {tr(
            "Les guides disponibles pour ce parcours ne précisent pas la taille des titres. La relecture compare les titres de même niveau.",
            "The available programme guides give no heading sizes. The review checks consistency across headings at the same level.",
          )}
        </p>
      )}
      <ul>
        {rows.map((t) => {
          const style = original && t.sourceStyle ? t.sourceStyle : t.current;
          const detail = describe(style, english);
          const expected = t.target && describe(t.target, english);
          return (
            <li key={t.anchor.paragraph}>
              <button
                type="button"
                className="rr-title-location"
                disabled={disabled}
                onClick={() => onLocate(t.anchor, t.where)}
              >
                <small>
                  {t.projectTitle
                    ? tr("Titre du projet", "Project title")
                    : labels[t.role]}
                  {t.anchor.page ? " · p. " + t.anchor.page : ""}
                </small>
                <strong dir="auto">{t.text}</strong>
                <Crosshair size={14} />
              </button>
              {original && (
                <button
                  className="rr-title-edit"
                  type="button"
                  disabled={disabled}
                  aria-label={
                    tr("Modifier dans Word · ", "Edit in Word · ") + t.text
                  }
                  title={tr(
                    "Modifier ce titre dans Word",
                    "Edit this heading in Word",
                  )}
                  onClick={() => onEdit(t.anchor, t.where)}
                >
                  <Pencil size={14} />
                </button>
              )}
              <p>{detail || tr("Style non mesurable", "Style unavailable")}</p>
              {t.issueId ? (
                <button
                  type="button"
                  className="rr-title-fix"
                  disabled={disabled}
                  onClick={() => onIssue(t.issueId)}
                >
                  {tr("Examiner la correction", "Review correction")} →
                </button>
              ) : t.state === "ok" && t.ruleSource ? (
                <small className="rr-title-guidance" title={t.ruleSource}>
                  {tr("Copie Word conforme", "Word copy matches guide")}
                  {expected ? " · " + expected : ""}
                </small>
              ) : null}
            </li>
          );
        })}
      </ul>
      {rows.length < titles.length && (
        <button
          type="button"
          className="rr-more"
          onClick={() => setLimit((n) => (n ? n + 20 : 15))}
        >
          {limit
            ? tr("Titres suivants", "More headings")
            : tr("Parcourir tous les titres", "Browse all headings")}
          <ChevronDown size={14} />
        </button>
      )}
      {limit > 0 && (
        <button type="button" className="rr-more" onClick={() => setLimit(0)}>
          {tr("Réduire", "Collapse")}
        </button>
      )}
    </section>
  );
}
