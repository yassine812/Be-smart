"use client";
import { useEffect, useState } from "react";
import { Plus, Search, Trash2, ExternalLink, ImagePlus } from "lucide-react";
import {
  cleanDiagrams,
  proposeDiagrams,
  diagramSvg,
  diagramTypes,
} from "../lib/project-figures.js";
import { Pager, useSwipe } from "./ReportPager";
import { facultyLogo } from "../lib/report-media.js";

export async function imageToPng(url, width, height) {
  const img = new Image();
  if (/^https:\/\//.test(url)) img.crossOrigin = "anonymous";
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
  activity: [
    ["Activité de départ", "Condition (ou —)", "Activité suivante"],
    ["Source activity", "Guard (or —)", "Next activity"],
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
  const [active, SetActive] = useState(0);
  const index = Math.min(active, Math.max(0, value.length - 1)),
    figure = value[index];
  const swipe = useSwipe(index, value.length, SetActive),
    enIndex = en ? 1 : 0;
  const plan = facts.outline || [];
  function commit(next) {
    try {
      update(cleanDiagrams(next));
      E("");
      return true;
    } catch (e) {
      E(e.message);
      return false;
    }
  }
  function place(d) {
    const key = {
      usecase: "actors",
      sequence: "architecture",
      classes: "entities",
      activity: "workflow",
      architecture: "architecture",
    }[d.type];
    const chapter =
      plan.find((c) => c.sections.some((s) => s.field === key)) || plan[0];
    return chapter
      ? {
          ...d,
          chapter: chapter.id,
          section:
            chapter.sections.find((s) => s.field === key)?.title ||
            chapter.sections[0].title,
        }
      : d;
  }
  const selected = plan.find((c) => c.id === figure?.chapter);
  function edit(patch) {
    update(value.map((v, i) => (i === index ? { ...v, ...patch } : v)));
  }
  function add(newFigure) {
    const same = !newFigure && figure?.type === type;
    const d = same
      ? { ...figure, rows: [...figure.rows, cells] }
      : place({ type, id: "fig-" + crypto.randomUUID(), rows: [cells] });
    if (
      commit(same ? value.map((v, i) => (i === index ? d : v)) : [...value, d])
    ) {
      if (!same) SetActive(value.length);
      C(cells.map(() => ""));
    }
  }
  const proposals = proposeDiagrams(facts).filter(
    (d) => !value.some((f) => f.type === d.type),
  );
  return (
    <div className="diagram-builder">
      {!!proposals.length && (
        <button
          type="button"
          className="outline compact"
          disabled={disabled}
          onClick={() => commit([...value, ...proposals.map(place)])}
        >
          {en
            ? "Build diagrams from my answers"
            : "Tracer les diagrammes à partir de mes réponses"}
        </button>
      )}
      {figure && (
        <figure {...swipe}>
          <Pager
            index={index}
            total={value.length}
            set={SetActive}
            en={en}
            label="Figure"
          />
          <figcaption>
            {figure.caption || diagramTypes[figure.type][enIndex]}
          </figcaption>
          <img
            alt={figure.caption || diagramTypes[figure.type][enIndex]}
            src={
              "data:image/svg+xml;charset=utf-8," +
              encodeURIComponent(diagramSvg(figure))
            }
          />
          <label>
            {en ? "Figure caption" : "Légende de la figure"}
            <input
              maxLength={120}
              disabled={disabled}
              value={figure.caption || ""}
              placeholder={diagramTypes[figure.type][enIndex]}
              onChange={(e) => edit({ caption: e.target.value })}
            />
          </label>
          {!!plan.length && (
            <div className="plan-row">
              <label>
                {en ? "Chapter" : "Chapitre"}
                <select
                  value={figure.chapter || ""}
                  disabled={disabled}
                  onChange={(e) => {
                    const c = plan.find((x) => x.id === e.target.value);
                    edit({ chapter: c.id, section: c.sections[0].title });
                  }}
                >
                  <option disabled value="">
                    —
                  </option>
                  {plan.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {en ? "After section" : "Après la rubrique"}
                <select
                  disabled={disabled || !selected}
                  value={figure.section || ""}
                  onChange={(e) => edit({ section: e.target.value })}
                >
                  <option value="">
                    {en ? "End of chapter" : "Fin du chapitre"}
                  </option>
                  {selected?.sections.map((s) => (
                    <option key={s.title}>{s.title}</option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <details>
            <summary>
              {en ? "Edit relationships" : "Modifier les relations"}
            </summary>
            {figure.rows.map((r, i) => (
              <div className="relation" key={i}>
                <span>{r.join(" · ")}</span>
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={(en ? "Remove " : "Retirer ") + r.join(" ")}
                  onClick={() => {
                    const rows = figure.rows.filter((_, j) => j !== i);
                    if (rows.length) edit({ rows });
                    else update(value.filter((_, j) => j !== index));
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </details>
        </figure>
      )}
      <label>
        {en ? "Diagram type" : "Type de diagramme"}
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
            <option key={k} value={k}>
              {n[enIndex]}
            </option>
          ))}
        </select>
      </label>
      {type === "classes" && (
        <small>
          {en
            ? "Class / attributes / operations. Multiplicities: [1] contains [0..*]."
            : "Classe / attributs / opérations. Multiplicités possibles : [1] contient [0..*]."}
        </small>
      )}
      <div className="diagram-cells">
        {fields[type][enIndex].map((k, i) => (
          <label key={i}>
            {k}
            <input
              maxLength={60}
              value={cells[i] || ""}
              disabled={disabled}
              onChange={(e) =>
                C(cells.map((v, j) => (i === j ? e.target.value : v)))
              }
            />
          </label>
        ))}
      </div>
      <div className="line wrap">
        <button
          type="button"
          className="outline compact"
          disabled={disabled || cells.some((x) => !x.trim())}
          onClick={() => add(false)}
        >
          <Plus size={15} />
          {en ? "Add relationship" : "Ajouter la relation"}
        </button>
        {figure?.type === type && (
          <button
            className="textbtn"
            disabled={disabled || cells.some((x) => !x.trim())}
            onClick={() => add(true)}
          >
            {en ? "Start another figure" : "Créer une autre figure"}
          </button>
        )}
      </div>
      {error && <small role="alert">{error}</small>}
    </div>
  );
}
