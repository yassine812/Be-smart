"use client";
import { useState } from "react";
import { BookOpen, Check, Plus, ExternalLink, MapPin } from "lucide-react";

export default function BibliographyDraft({
  draft,
  value,
  onChange,
  english = false,
  disabled = false,
  onLocate,
}) {
  const tr = (fr, en) => (english ? en : fr);
  const [editing, setEditing] = useState(false),
    [adding, setAdding] = useState(false);
  const [title, setTitle] = useState(""),
    [author, setAuthor] = useState(""),
    [link, setLink] = useState(""),
    [marker, setMarker] = useState("");
  const append = (line) =>
    onChange([value.trimEnd(), line].filter(Boolean).join("\n"));
  function manual() {
    const line = [
      marker,
      [author.trim(), title.trim()].filter(Boolean).join(". "),
      link.trim(),
    ]
      .filter(Boolean)
      .join(" ");
    if (!title.trim() && !link.trim()) return;
    append(line);
    setTitle("");
    setAuthor("");
    setLink("");
    setMarker("");
    setAdding(false);
    setEditing(true);
  }
  const openForm = (tag = "") => {
    setMarker(tag);
    setAdding(true);
  };
  const count = draft.entries.length;
  const unresolved = draft.unresolved.filter(
    (item) =>
      !value
        .split("\n")
        .some((line) => line.trim().startsWith(item.marker + " ")),
  );
  return (
    <div className="bibliography-draft">
      <label className="bib-title">
        <strong>
          <BookOpen size={15} />
          {tr("Bibliographie proposée", "Suggested bibliography")}
        </strong>
        {(count > 0 || value || editing) && (
          <textarea
            aria-label={tr("Bibliographie proposée", "Suggested bibliography")}
            rows={Math.min(8, Math.max(3, value.split("\n").length * 2))}
            dir="auto"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
          />
        )}
      </label>
      {count > 0 && (
        <details className="bib-evidence">
          <summary>
            {count}{" "}
            {count === 1
              ? tr(
                  "référence repérée dans le rapport",
                  "reference found in the report",
                )
              : tr(
                  "références repérées dans le rapport",
                  "references found in the report",
                )}
          </summary>
          <ul>
            {draft.entries.map((entry, i) => (
              <li key={i}>
                <span>{entry.line}</span>
                {onLocate && entry.anchor && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onLocate(entry.anchor)}
                    aria-label={
                      tr("Voir le passage pour ", "Show passage for ") +
                      entry.line
                    }
                  >
                    <MapPin size={13} />
                    {entry.anchor.page
                      ? "p. " + entry.anchor.page
                      : tr("Voir le passage", "Show passage")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      {!count && !value && (
        <p>
          {tr(
            "Aucune référence complète repérée. Ajoutez une source que vous avez consultée pour préparer la rubrique.",
            "No complete reference found. Add a source you consulted to draft the section.",
          )}
        </p>
      )}
      {!!unresolved.length && (
        <details open className="bib-evidence">
          <summary>
            {tr("Appels de citation à compléter", "Citations to complete")} ·{" "}
            {unresolved.length}
          </summary>
          <ul>
            {unresolved.map((item) => (
              <li key={item.marker}>
                <span>
                  <b>{item.marker}</b> {item.anchor.text.slice(0, 135)}
                </span>
                <button
                  disabled={disabled}
                  type="button"
                  onClick={() => openForm(item.marker)}
                >
                  {tr("Compléter", "Complete")}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {!!draft.candidates.length && (
        <details className="bib-reading" open={!count}>
          <summary>
            {tr(
              "Sources à consulter pour ce projet",
              "Suggested reading for this project",
            )}{" "}
            · {draft.candidates.length}
          </summary>
          <ul>
            {draft.candidates.map((item) => {
              const included = value.includes(item.url);
              return (
                <li key={item.url}>
                  <a href={item.url} target="_blank" rel="noreferrer">
                    {item.title}
                    <ExternalLink size={12} />
                  </a>
                  <button
                    type="button"
                    disabled={disabled || included}
                    onClick={() => append(item.line)}
                  >
                    {included ? <Check size={13} /> : <Plus size={13} />}{" "}
                    {included
                      ? tr("Ajoutée", "Added")
                      : tr("J’ai utilisé cette source", "I used this source")}
                  </button>
                </li>
              );
            })}
          </ul>
        </details>
      )}
      {!adding && (
        <div className="bib-controls">
          <button type="button" disabled={disabled} onClick={() => openForm()}>
            <Plus size={14} />
            {tr("Ajouter ma source", "Add my source")}
          </button>
          {!value && !count && !editing && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => setEditing(true)}
            >
              {tr("Coller mes références", "Paste my references")}
            </button>
          )}
        </div>
      )}
      {adding && (
        <div className="bib-form">
          <strong>
            {marker
              ? tr("Compléter ", "Complete ") + marker
              : tr("Ajouter une référence", "Add a reference")}
          </strong>
          <label>
            {tr("Titre du document ou de la page", "Document or page title")}
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={disabled}
            />
          </label>
          <label>
            {tr(
              "Auteur ou organisme, année si connue",
              "Author or organisation, year if known",
            )}
            <input
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              disabled={disabled}
            />
          </label>
          <label>
            {tr("Lien ou DOI, si disponible", "Link or DOI, if available")}
            <input
              value={link}
              onChange={(e) => setLink(e.target.value)}
              disabled={disabled}
            />
          </label>
          <div className="bib-controls">
            <button
              type="button"
              disabled={disabled || (!title.trim() && !link.trim())}
              onClick={manual}
            >
              <Plus size={14} />
              {tr("Ajouter au brouillon", "Add to draft")}
            </button>
            <button type="button" onClick={() => setAdding(false)}>
              {tr("Fermer", "Close")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
