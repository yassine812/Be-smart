"use client";
import { useEffect, useState } from "react";
import { Plus, Search, Trash2, ExternalLink, ImagePlus } from "lucide-react";
import {
  cleanDiagrams,
  proposeDiagrams,
  diagramSvg,
  diagramTypes,
} from "../lib/project-figures.js";
import { facultyLogo } from "../lib/report-media.js";

export async function imageToPng(url, width, height) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const ratio = Math.min(
    1,
    width / img.naturalWidth,
    height / img.naturalHeight,
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png").split(",")[1];
}
export function LogoPicker({ section, facts, update, en, disabled }) {
  const [err, E] = useState("");
  const custom = facts.logoSchool === section && facts.facultyLogo;
  const png = custom || facultyLogo(section);
  async function upload(file) {
    if (!file) return;
    E("");
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 8e6
    ) {
      E(
        en
          ? "Choose a PNG, JPEG or WebP under 8 MB."
          : "Choisissez un PNG, JPEG ou WebP de moins de 8 Mo.",
      );
      return;
    }
    const u = URL.createObjectURL(file);
    try {
      const b = await imageToPng(u, 490, 270);
      if (b.length > 480000) throw Error();
      update({ logoSchool: section, facultyLogo: b });
    } catch {
      E(en ? "Cannot read this image." : "Impossible de lire cette image.");
    } finally {
      URL.revokeObjectURL(u);
    }
  }
  return (
    <div className="faculty-logo">
      <strong>{en ? "Cover logo" : "Logo de couverture"}</strong>
      {png && (
        <img
          src={"data:image/png;base64," + png}
          alt={en ? "Institution logo" : "Logo de l’établissement"}
        />
      )}
      <label className="file-pick">
        <ImagePlus size={16} />
        {png
          ? en
            ? "Replace logo"
            : "Changer le logo"
          : en
            ? "Add the institution logo"
            : "Ajouter le logo de la faculté"}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={disabled}
          onChange={(e) => {
            upload(e.target.files[0]);
            e.target.value = "";
          }}
        />
      </label>
      {custom && (
        <button
          type="button"
          className="textbtn"
          disabled={disabled}
          onClick={() => update({ logoSchool: "", facultyLogo: "" })}
        >
          {en ? "Remove uploaded logo" : "Retirer le logo importé"}
        </button>
      )}
      {err && <small role="alert">{err}</small>}
    </div>
  );
}
export function CompanySearch({ name, en, choose, disabled }) {
  const [site, S] = useState(""),
    [query, Q] = useState({ site: "" }),
    [state, Set] = useState({ busy: true });
  useEffect(() => {
    const controller = new AbortController();
    Set({ busy: true });
    (async () => {
      try {
        const r = await fetch("/api/company", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            site: query.site,
            language: en ? "en" : "fr",
          }),
          signal: controller.signal,
        });
        const j = await r.json();
        if (!r.ok) throw Error(j.error);
        Set({ results: j.results });
      } catch (e) {
        if (!controller.signal.aborted) Set({ error: e.message });
      }
    })();
    return () => controller.abort();
  }, [name, en, query]);
  return (
    <div className="source-search">
      <p>
        <Search size={16} />
        <strong>{name}</strong>
      </p>
      {state.busy ? (
        <small role="status">
          {en ? "Searching public sources…" : "Recherche de sources publiques…"}
        </small>
      ) : state.results?.length ? (
        state.results.map((x) => (
          <article key={x.url}>
            <b>{x.title}</b>
            <p>{x.text}</p>
            <a href={x.url} target="_blank" rel="noreferrer">
              {new URL(x.url).hostname} <ExternalLink size={12} />
            </a>
            <button type="button" disabled={disabled} onClick={() => choose(x)}>
              {en ? "Use this source" : "Retenir cette source"}
            </button>
          </article>
        ))
      ) : (
        <small role="status">
          {state.error ||
            (en
              ? "No matching record. Try the official website."
              : "Aucune fiche trouvée. Essayez le site officiel.")}
        </small>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const u = site.trim();
          if (u) Q({ site: u.includes("://") ? u : "https://" + u });
        }}
      >
        <label>
          {en
            ? "Company website or About page"
            : "Site officiel ou page de présentation"}
          <input
            value={site}
            onChange={(e) => S(e.target.value)}
            placeholder="https://…"
            maxLength={1000}
          />
        </label>
        <button className="outline compact" disabled={disabled || !site.trim()}>
          {en ? "Read page" : "Lire la page"}
        </button>
      </form>
    </div>
  );
}
const fields = {
  usecase: [
    ["Acteur", "Objectif"],
    ["Actor", "Goal"],
  ],
  sequence: [
    ["Émetteur", "Message", "Destinataire"],
    ["Sender", "Message", "Receiver"],
  ],
  architecture: [
    ["Composant source", "Échange", "Composant cible"],
    ["Source component", "Exchange", "Target component"],
  ],
  classes: [
    ["Classe", "Association", "Classe liée"],
    ["Class", "Association", "Related class"],
  ],
};
export function DiagramEditor({ value = [], update, en, disabled, facts }) {
  const [type, S] = useState("usecase"),
    [cells, C] = useState(["", ""]),
    [error, E] = useState("");
  const existing = value.find((x) => x.type === type);
  function add() {
    try {
      const next = { type, rows: [...(existing?.rows || []), cells] };
      const diagrams = cleanDiagrams(
        existing
          ? value.map((d) => (d.type === type ? next : d))
          : [...value, next],
      );
      update(diagrams);
      C(cells.map(() => ""));
      E("");
    } catch (e) {
      E(e.message);
    }
  }
  return (
    <div className="diagram-builder">
      {proposeDiagrams(facts).some(
        (d) => !value.some((v) => v.type === d.type),
      ) && (
        <button
          type="button"
          className="outline compact"
          disabled={disabled}
          onClick={() => {
            update([
              ...value,
              ...proposeDiagrams(facts).filter(
                (d) => !value.some((v) => v.type === d.type),
              ),
            ]);
          }}
        >
          {en
            ? "Build diagrams from my answers"
            : "Tracer les diagrammes à partir de mes réponses"}
        </button>
      )}

      <label>
        {en ? "Diagram" : "Diagramme"}
        <select
          value={type}
          disabled={disabled}
          onChange={(e) => {
            S(e.target.value);
            C(fields[e.target.value][0].map(() => ""));
            E("");
          }}
        >
          {Object.entries(diagramTypes).map(([k, n]) => (
            <option value={k} key={k}>
              {n[en ? 1 : 0]}
            </option>
          ))}
        </select>
      </label>
      <div className="diagram-cells">
        {fields[type][en ? 1 : 0].map((k, i) => (
          <label key={i}>
            {k}
            <input
              maxLength={60}
              disabled={disabled}
              value={cells[i] || ""}
              onChange={(e) =>
                C(cells.map((v, j) => (j === i ? e.target.value : v)))
              }
            />
          </label>
        ))}
      </div>
      <button
        type="button"
        className="outline compact"
        disabled={disabled || cells.some((x) => !x.trim())}
        onClick={add}
      >
        <Plus size={16} />
        {en ? "Add relationship" : "Ajouter la relation"}
      </button>
      {error && <small role="alert">{error}</small>}
      {value.map((d) => (
        <figure key={d.type}>
          <figcaption>{diagramTypes[d.type][en ? 1 : 0]}</figcaption>
          <img
            alt={diagramTypes[d.type][en ? 1 : 0]}
            src={
              "data:image/svg+xml;charset=utf-8," +
              encodeURIComponent(diagramSvg(d))
            }
          />
          <details>
            <summary>
              {en ? "Edit relationships" : "Modifier les relations"}
            </summary>
            {d.rows.map((r, i) => (
              <div className="relation" key={i}>
                <span>{r.join(" · ")}</span>
                <button
                  disabled={disabled}
                  type="button"
                  aria-label={(en ? "Remove " : "Retirer ") + r.join(" ")}
                  onClick={() =>
                    update(
                      value
                        .map((v) =>
                          v === d
                            ? { ...v, rows: v.rows.filter((_, j) => j !== i) }
                            : v,
                        )
                        .filter((v) => v.rows.length),
                    )
                  }
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </details>
        </figure>
      ))}
    </div>
  );
}
