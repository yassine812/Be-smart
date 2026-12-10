"use client";
import { useEffect, useId, useState } from "react";
import { BookMarked, ChevronDown, MapPin, Trash2 } from "lucide-react";
import { extractPdf } from "../lib/client";
import { evaluateGuideRule, guideSuggestions } from "../lib/personal-guide";
const empty = { name: "", rules: [] };
function range(r) {
  return r[0] === r[1] ? String(r[1]) : !r[0] ? "≤ " + r[1] : r.join("–");
}
export default function PersonalGuide({
  profileKey,
  kind,
  english,
  report,
  locate,
  disabled,
  onTiming,
}) {
  const storageKey =
    "besmart-personal-guide-v1-" + JSON.stringify([profileKey, kind]);
  const id = useId();
  const [saved, setSaved] = useState(empty),
    [draft, setDraft] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [page, setPage] = useState(0),
    [manual, setManual] = useState("");
  useEffect(() => {
    let value = empty;
    try {
      const v = JSON.parse(localStorage.getItem(storageKey));
      if (v?.name && Array.isArray(v.rules)) value = v;
    } catch {}
    setSaved(value);
    onTiming?.(value.rules.find((r) => r.type === "time")?.range || null);
  }, [storageKey, onTiming]);
  function save(value) {
    if (
      ["count", "time"].some(
        (type) => value.rules.filter((r) => r.type === type).length > 1,
      )
    ) {
      setError(
        english
          ? "Choose one slide-count target and one speaking-time target at most."
          : "Choisissez au maximum une fourchette de diapositives et une durée d’exposé.",
      );
      return false;
    }
    setError("");
    try {
      if (value.rules.length)
        localStorage.setItem(storageKey, JSON.stringify(value));
      else localStorage.removeItem(storageKey);
    } catch {
      setError(
        english
          ? "Storage unavailable on this device."
          : "Le stockage local est indisponible sur cet appareil.",
      );
      return false;
    }
    setSaved(value);
    onTiming?.(value.rules.find((r) => r.type === "time")?.range || null);
    return true;
  }
  async function load(file) {
    if (!file) return;
    setBusy(true);
    setError("");
    setDraft(null);
    setManual("");
    setPage(0);
    try {
      if (file.size > 10 * 1024 * 1024)
        throw Error(
          english
            ? "Choose a guide up to 10 MB."
            : "Choisissez un guide de 10 Mo maximum.",
        );
      const pages = /\.pdf$/i.test(file.name)
        ? JSON.parse(await extractPdf(file))
        : /\.txt$/i.test(file.name)
          ? [await file.text()]
          : null;
      if (!pages?.some((p) => p.trim()))
        throw Error(
          english
            ? "Choose a readable PDF or TXT file."
            : "Choisissez un PDF texte ou un fichier TXT lisible.",
        );
      setDraft({
        name: file.name,
        pages,
        rules: guideSuggestions(pages, kind)
          .slice(0, 25)
          .map((r) => ({ ...r, selected: false })),
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const label = (r) =>
    r.type === "heading"
      ? r.title
      : r.type === "count"
        ? range(r.range) + (english ? " slides" : " diapositives")
        : r.type === "time"
          ? range(r.range) + " min"
          : r.evidence;
  return (
    <details className="personal-guide">
      <summary>
        <BookMarked size={14} />
        <span>
          {saved.rules.length
            ? english
              ? "My department’s guidelines"
              : "Consignes de mon département"
            : english
              ? "Add my department’s guide"
              : "Ajouter le guide de mon département"}
        </span>
        <ChevronDown size={14} />
      </summary>
      <div className="pg-body">
        {saved.rules.length > 0 && (
          <>
            <strong>{saved.name}</strong>
            <ul>
              {saved.rules.map((r, i) => {
                const result = evaluateGuideRule(r, report);
                return (
                  <li key={i}>
                    <strong>{label(r)}</strong>
                    <small>
                      {r.type === "manual"
                        ? english
                          ? "Manual check"
                          : "À vérifier manuellement"
                        : r.type === "time"
                          ? english
                            ? "For rehearsal"
                            : "Pour la répétition"
                          : result
                            ? (r.type === "count"
                                ? result.count +
                                  (english ? " visible · " : " visibles · ")
                                : "") +
                              (result.found
                                ? english
                                  ? r.type === "heading"
                                    ? "Heading found"
                                    : "Within target"
                                  : r.type === "heading"
                                    ? "Titre repéré"
                                    : "Dans la fourchette"
                                : r.type === "heading"
                                  ? english
                                    ? "Check in the report outline"
                                    : "À vérifier dans le plan du rapport"
                                  : english
                                    ? "Outside target"
                                    : "Hors fourchette")
                            : ""}{" "}
                      · p. {r.page}
                    </small>
                    {r.type !== "manual" && <q>{r.evidence}</q>}
                    {result?.anchor && (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => locate(result.anchor, r.title)}
                      >
                        <MapPin size={12} />
                        {english ? "Locate" : "Localiser"}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            <button type="button" onClick={() => save(empty)}>
              <Trash2 size={13} />
              {english ? "Remove these guidelines" : "Retirer mes consignes"}
            </button>
          </>
        )}
        <p>
          {english
            ? "Choose the passages that apply to this programme and document. Your selection stays in this browser."
            : "Choisissez les passages qui s’appliquent à cette filière et à ce document. Votre sélection reste dans ce navigateur."}
        </p>
        <label htmlFor={id}>
          {kind === "report"
            ? english
              ? "Report guide"
              : "Guide du rapport"
            : english
              ? "Defence guide"
              : "Guide de soutenance"}{" "}
          · PDF / TXT
        </label>
        <input
          id={id}
          type="file"
          accept=".pdf,.txt"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files[0];
            e.target.value = "";
            load(file);
          }}
        />
        {busy && (
          <p role="status">
            {english ? "Reading guide…" : "Lecture du guide…"}
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        {draft && (
          <>
            <strong>{draft.name}</strong>
            <p>
              {english
                ? "Select applicable rules, or copy a passage for manual review."
                : "Cochez les consignes applicables ou choisissez un passage à vérifier manuellement."}
            </p>
            {draft.rules.map((r, i) => (
              <label className="pg-choice" key={i}>
                <input
                  type="checkbox"
                  checked={r.selected}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      rules: draft.rules.map((v, n) =>
                        i === n ? { ...v, selected: e.target.checked } : v,
                      ),
                    })
                  }
                />
                <span>
                  <strong>{label(r)}</strong>
                  <small>
                    p. {r.page} · {r.evidence}
                  </small>
                </span>
              </label>
            ))}
            <label>
              {english ? "Source page" : "Page du guide"}
              <select
                value={page}
                onChange={(e) => {
                  setPage(Number(e.target.value));
                  setManual("");
                }}
              >
                {draft.pages.map((_, i) => (
                  <option key={i} value={i}>
                    {i + 1}
                  </option>
                ))}
              </select>
            </label>
            <div className="pg-page" tabIndex={0}>
              {draft.pages[page]}
            </div>
            <label>
              {english ? "Excerpt to keep" : "Extrait à conserver"}
              <textarea
                value={manual}
                rows={2}
                maxLength={450}
                onChange={(e) => setManual(e.target.value)}
              />
            </label>
            <button
              type="button"
              disabled={
                !manual.trim() ||
                !draft.pages[page]
                  .replace(/\s+/g, " ")
                  .includes(manual.trim().replace(/\s+/g, " "))
              }
              onClick={() => {
                setDraft({
                  ...draft,
                  rules: [
                    ...draft.rules,
                    {
                      type: "manual",
                      evidence: manual.trim(),
                      page: page + 1,
                      selected: true,
                    },
                  ],
                });
                setManual("");
              }}
            >
              {english ? "Add this excerpt" : "Ajouter cet extrait"}
            </button>
            <button
              type="button"
              disabled={!draft.rules.some((r) => r.selected)}
              onClick={() => {
                if (
                  save({
                    name: draft.name,
                    rules: draft.rules
                      .filter((r) => r.selected)
                      .map(({ selected, ...r }) => r),
                  })
                )
                  setDraft(null);
              }}
            >
              {english
                ? "Use selected guidelines"
                : "Utiliser les consignes choisies"}
            </button>
          </>
        )}
      </div>
    </details>
  );
}
