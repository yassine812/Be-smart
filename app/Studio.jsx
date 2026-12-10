"use client";
import { useState, useRef, useEffect } from "react";
import {
  Mic,
  AudioLines,
  FileText,
  Presentation,
  Sparkles,
  Check,
  BookOpen,
  Download,
  LoaderCircle,
} from "lucide-react";
import DraftEditor from "./DraftEditor";
import { arabicNotes, verifyNumbers } from "../lib/translate";
import Voice from "./Voice";
import { guides, tracks, defaultBrief, titlesFor } from "../lib/catalog";
import { post, localRewrite } from "../lib/client";
export function SelectSection({ section, track, change, showTrack = true }) {
  return (
    <div className="selectors">
      <label>
        Filière
        <select
          value={section}
          onChange={(e) => change(e.target.value, tracks[e.target.value][0])}
        >
          {Object.entries(guides).map(([k, g]) => (
            <option key={k} value={k}>
              {k} · {g.name}
            </option>
          ))}
        </select>
      </label>
      {showTrack && section === "TI" && (
        <label>
          Parcours
          <select
            value={track}
            onChange={(e) => change(section, e.target.value)}
          >
            {tracks.TI.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
export function KindTabs({ kind, change }) {
  return (
    <div className="kindtabs" aria-label="Format du document">
      {[
        ["report", "Rapport", FileText],
        ["slides", "Présentation", Presentation],
      ].map(([k, t, I]) => (
        <button
          type="button"
          aria-pressed={kind === k}
          className={kind === k ? "selected" : ""}
          key={k}
          onClick={() => change(k)}
        >
          <I />
          {t}
        </button>
      ))}
    </div>
  );
}
export default function Studio({
  section,
  track,
  change,
  kind,
  setKind,
  account,
  save,
  handleError,
  refresh,
}) {
  const [b, B] = useState(defaultBrief),
    [step, S] = useState(1),
    [draft, D] = useState(""),
    [busy, V] = useState(""),
    [err, E] = useState(""),
    [local, L] = useState(false),
    [complete, C] = useState("");
  const [parts, Parts] = useState({}),
    [composing, Composing] = useState(false);
  const cancel = useRef(null),
    loaded = useRef(false);
  const key = "marsa-brief-" + (account?.account || "visiteur");
  useEffect(() => {
    loaded.current = false;
    try {
      const x =
        sessionStorage.getItem(key) ||
        sessionStorage.getItem("marsa-brief-visiteur");
      if (x) {
        const d = JSON.parse(x);
        B({ ...defaultBrief, ...d });
      } else B(defaultBrief);
    } catch {}
    loaded.current = true;
  }, [key]);
  useEffect(() => () => cancel.current?.abort(), []);
  function upd(k, v) {
    Parts({});
    B((prev) => {
      const next = { ...prev, [k]: v };
      try {
        sessionStorage.setItem(key, JSON.stringify(next));
      } catch {}
      return next;
    });
    C("");
  }
  async function rewrite() {
    E("");
    V("Reformulation…");
    cancel.current = new AbortController();
    try {
      const out = account?.cloudAI
        ? (await post("rewrite", { notes: b.explanation })).text
        : await localRewrite(b.explanation, V, cancel.current.signal);
      D(verifyNumbers(b.explanation, out));
    } catch (e) {
      if (e.name !== "AbortError") E(e.message || "Reformulation interrompue.");
    } finally {
      V("");
      cancel.current = null;
    }
  }
  const field = (
    key,
    title,
    placeholder = "",
    required = false,
    short = false,
  ) => (
    <label key={key}>
      {title}
      {required && <span className="required"> *</span>}
      {short ? (
        <input
          value={b[key] || ""}
          maxLength={180}
          required={required}
          placeholder={placeholder}
          onChange={(e) => upd(key, e.target.value)}
        />
      ) : (
        <textarea
          value={b[key] || ""}
          maxLength={12000}
          required={required}
          rows={3}
          placeholder={placeholder}
          dir="auto"
          onChange={(e) => upd(key, e.target.value)}
        />
      )}
    </label>
  );
  async function submit(e) {
    e.preventDefault();
    E("");
    if (step < 3) {
      S(step + 1);
      return;
    }
    V("Création du document…");
    try {
      const blob = await post(
        "generate",
        { kind, section, track, brief: JSON.stringify({ ...b, parts }) },
        true,
      );
      await save(
        blob,
        b.subject + "." + (kind === "report" ? "docx" : "pptx"),
        "Génération",
      );
      await refresh();
      C(
        "Votre fichier a été téléchargé. Il est aussi disponible dans Mes documents.",
      );
    } catch (e) {
      E(e.message);
      handleError(e);
    } finally {
      V("");
    }
  }
  return (
    <>
      <div className="page-title">
        <div className="eyeline">
          <Mic /> STUDIO DE RÉDACTION
        </div>
        <h1>
          Racontez votre <em>projet.</em>
        </h1>
        <p>
          De vos notes de stage à un document que vous pouvez relire et
          modifier.
        </p>
      </div>
      <div className="workgrid studio">
        <section className="card">
          <div className="steps">
            {["Sujet", "Travail réalisé", "Export"].map((s, i) => (
              <button
                type="button"
                disabled={busy || composing || i + 1 >= step}
                className={i + 1 === step ? "current" : ""}
                onClick={() => {
                  Parts({});
                  S(i + 1);
                }}
                key={s}
              >
                {i + 1 < step ? <Check /> : <span>{i + 1}</span>}
                {s}
              </button>
            ))}
          </div>
          <form onSubmit={submit} className="stack form">
            {step === 1 && (
              <>
                <h2>Quel est votre sujet de PFE ?</h2>
                <SelectSection {...{ section, track, change }} />
                {field(
                  "subject",
                  "Titre du projet",
                  "Ex. Suivi des consommations d’eau en atelier",
                  true,
                  true,
                )}
                {field(
                  "explanation",
                  "Expliquez votre projet avec vos mots",
                  "Quel problème avez-vous rencontré et que voulez-vous améliorer ?",
                  true,
                )}
                <Voice
                  cloud={account?.cloudAI}
                  onText={(s) =>
                    B((prev) => {
                      const next = {
                        ...prev,
                        explanation: [prev.explanation, s]
                          .filter(Boolean)
                          .join(" "),
                      };
                      try {
                        sessionStorage.setItem(key, JSON.stringify(next));
                      } catch {}
                      return next;
                    })
                  }
                />
                {!account?.cloudAI && local && (
                  <p className="notice">
                    Le premier chargement du modèle représente environ{" "}
                    {arabicNotes(b.explanation) ? "115" : "986"} Mo. Vos notes
                    restent sur cet appareil.
                  </p>
                )}
                <div className="line wrap">
                  <button
                    type="button"
                    className="outline"
                    disabled={!!busy || !b.explanation.trim()}
                    onClick={() => {
                      if (!account?.cloudAI && !local) {
                        L(true);
                        return;
                      }
                      rewrite();
                    }}
                  >
                    <Sparkles />
                    {local && !account?.cloudAI
                      ? "Lancer la reformulation locale"
                      : "Reformuler en français"}
                  </button>
                  {busy && cancel.current && (
                    <button
                      type="button"
                      className="textbtn"
                      onClick={() => cancel.current.abort()}
                    >
                      Annuler
                    </button>
                  )}
                </div>
                {draft && (
                  <label className="proposal">
                    Proposition à valider
                    <textarea
                      value={draft}
                      rows={5}
                      onChange={(e) => D(e.target.value)}
                    />
                    <button
                      type="button"
                      className="outline compact"
                      onClick={() => {
                        upd("explanation", draft);
                        D("");
                      }}
                    >
                      <Check />
                      Utiliser cette version
                    </button>
                  </label>
                )}
              </>
            )}
            {step === 2 && (
              <>
                <h2>Votre contribution</h2>
                <p className="muted">
                  Ces éléments alimentent les chapitres et les diapositives.
                  Indiquez un résultat en attente s’il n’a pas encore été
                  mesuré.
                </p>
                <div className="two">
                  {field(
                    "student",
                    "Nom de l’étudiant",
                    "Prénom et nom",
                    true,
                    true,
                  )}
                  {field(
                    "company",
                    "Organisme d’accueil",
                    "Entreprise ou laboratoire",
                    false,
                    true,
                  )}
                </div>
                {field(
                  "method",
                  "Démarche et outils",
                  "Quelles méthodes avez-vous choisies, et pourquoi ?",
                  true,
                )}
                {field(
                  "implementation",
                  "Réalisation personnelle",
                  "Décrivez vos étapes, décisions et livrables.",
                  true,
                )}
                {section === "GPR" &&
                  field(
                    "literature",
                    "Synthèse bibliographique",
                    "Quels travaux avez-vous étudiés pour choisir votre méthode ?",
                    true,
                  )}
                {field(
                  "results",
                  "Résultats et validation",
                  "Qu’avez-vous observé ? Quelles mesures ou preuves avez-vous ?",
                  true,
                )}
                {field(
                  "limits",
                  "Limites et perspectives",
                  "Quelles difficultés subsistent ? Quelle serait la prochaine étape ?",
                  true,
                )}
                {field(
                  "sources",
                  "Références effectivement consultées",
                  "Une référence par ligne, avec sa date de consultation si nécessaire.",
                )}
                <details>
                  <summary>Compléter la couverture et les résumés</summary>
                  <div className="stack">
                    {field(
                      "supervisor",
                      "Encadrement",
                      "Noms et fonctions",
                      false,
                      true,
                    )}
                    {field("year", "Année universitaire", "", false, true)}
                    {field("ack", "Remerciements")}
                    {field("summary", "Résumé en français")}
                    {field("abstractEn", "Résumé en anglais")}
                    {field("abstractAr", "Résumé en arabe")}
                    {field("keywords", "Mots-clés français", "", false, true)}
                    {field("keywordsEn", "Mots-clés anglais", "", false, true)}
                    {field("keywordsAr", "Mots-clés arabes", "", false, true)}
                  </div>
                </details>
              </>
            )}
            {step === 3 && (
              <>
                <h2>Générer votre document</h2>
                <KindTabs
                  kind={kind}
                  change={(k) => {
                    if (!composing) {
                      setKind(k);
                      Parts({});
                    }
                  }}
                />
                <div className="inset">
                  <h3>{b.subject}</h3>
                  <p>{b.explanation}</p>
                  <small>
                    {section} · {track} · {b.student}
                  </small>
                </div>
                <p className="muted">
                  {kind === "report"
                    ? "Le fichier Word reprend vos faits, vos références et le plan de votre filière. Les rubriques non renseignées sont signalées dans le brouillon."
                    : "Le PowerPoint organise votre exposé avec une page de titre, le plan, votre démarche, vos résultats et vos perspectives."}
                </p>
                <DraftEditor
                  key={section + track + kind}
                  brief={b}
                  {...{ section, track, kind }}
                  cloud={account?.cloudAI}
                  onChange={Parts}
                  onBusy={Composing}
                />
                <small>
                  Un export utilise un crédit du format choisi. Retélécharger la
                  même version est gratuit.
                </small>
              </>
            )}
            {err && (
              <p className="error" role="alert">
                {err}
              </p>
            )}
            {busy && (
              <p role="status" className="loading">
                <LoaderCircle />
                {busy}
              </p>
            )}
            {complete && (
              <p className="success" role="status">
                {complete}
              </p>
            )}
            <div className="line wrap">
              {step > 1 && (
                <button
                  className="outline"
                  type="button"
                  disabled={!!busy || composing}
                  onClick={() => {
                    Parts({});
                    S(step - 1);
                  }}
                >
                  Retour
                </button>
              )}
              <button
                className="primary"
                disabled={!!busy || !!draft || composing}
                type="submit"
              >
                {step === 3 ? <Download /> : <Check />}
                {step === 3
                  ? "Générer et télécharger"
                  : step === 1
                    ? "Valider mon explication"
                    : "Préparer l’export"}
              </button>
            </div>
          </form>
        </section>
        <aside className="card sidecard">
          <div className="iconbox purple">
            <BookOpen />
          </div>
          <h2>Plan du projet</h2>
          <p>
            {guides[section].name} · {track}
          </p>
          <ol className="outline-list">
            {titlesFor(section, track).map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
          <small>
            Structure proposée selon le guide {section} de{" "}
            {guides[section].year}.
          </small>
        </aside>
      </div>
    </>
  );
}
