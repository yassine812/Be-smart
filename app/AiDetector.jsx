"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ScanText,
  ArrowLeft,
  ChevronDown,
  ShieldCheck,
  FileText,
  X,
  Info,
  Sparkles,
} from "lucide-react";
import { countWords, minWords } from "../lib/ai-detection";
import "./ai-detection.css";

const example = {
  fr: "La gestion efficace de la consommation d’eau est un enjeu majeur pour les entreprises. Il existe plusieurs façons de surveiller la consommation d’eau dans un atelier. Par exemple, il est possible d’utiliser un capteur de débit pour mesurer la quantité d’eau qui circule dans une canalisation. En outre, les données recueillies peuvent être utilisées pour identifier les fuites et les anomalies. Il est important de noter que la précision des mesures dépend de plusieurs facteurs, notamment du type de capteur utilisé et de son emplacement.",
  en: "Effective water management is an important aspect of operating a workshop. There are several ways to monitor the amount of water used throughout the day. For example, a flow sensor can be used to measure the amount of water that flows through a pipe. In addition, the data collected can be used to identify leaks and other problems. It is important to note that the accuracy of these measurements depends on a variety of factors, including the type of sensor used and its location.",
};

function MarkedText({ text, highlights }) {
  let offset = 0;
  return (
    <p dir="auto" className="ai-excerpt">
      {highlights.map(({ start, end }) => {
        const before = text.slice(offset, start);
        offset = end;
        return (
          <span key={start}>
            {before}
            <mark>{text.slice(start, end)}</mark>
          </span>
        );
      })}
      {text.slice(offset)}
    </p>
  );
}

function resultLocation({ index, first, last }, en) {
  const label = (loc) => (en ? loc?.replace(/^Diapositive /, "Slide ") : loc);
  const part = (en ? "Passage " : "Extrait ") + index;
  if (!first || !/^(Page|Diapositive|Slide) \d+/i.test(first)) return part;
  return (
    [label(first), last && first !== last ? label(last) : null]
      .filter(Boolean)
      .join(" – ") +
    " · " +
    part
  );
}

function Results({ items, en }) {
  const [filter, setFilter] = useState("all"),
    [limit, setLimit] = useState(8);
  const signals = {
    strong: en ? "Strong similarity" : "Forte ressemblance",
    uncertain: en ? "Inconclusive" : "Indéterminé",
    low: en ? "Weak similarity" : "Faible ressemblance",
    unknown: en ? "Not assessed" : "Non évalué",
  };
  const labels = { all: en ? "All" : "Tous", ...signals };
  const filtered =
    filter === "all" ? items : items.filter((r) => r.signal === filter);
  const counts = { all: items.length };
  for (const r of items) counts[r.signal] = (counts[r.signal] || 0) + 1;
  const assessed = items.length - (counts.unknown || 0);
  return (
    <div className="card ai-results">
      <h2>{en ? "Writing patterns" : "Indices de rédaction"}</h2>
      <div role="status" className="ai-summary">
        {assessed ? (
          <>
            {en
              ? "Passages with a strong resemblance to AI-generated examples"
              : "Passages proches des exemples générés par IA"}
            <strong>
              {counts.strong || 0} / {assessed}
            </strong>
          </>
        ) : en ? (
          "No passage could be assessed. Use French or English text."
        ) : (
          "Aucun extrait exploitable. Utilisez un texte en français ou en anglais."
        )}
      </div>
      {assessed > 0 && counts.unknown > 0 && (
        <p className="ai-note">
          {en
            ? "Unassessed passages are excluded from this count. Check the language and length of the text."
            : "Les extraits non évalués sont exclus du décompte. Vérifiez la langue et la longueur du texte."}
        </p>
      )}
      {items.length > 1 && (
        <div className="ai-filters">
          {Object.keys(labels)
            .filter((k) => counts[k])
            .map((k) => (
              <button
                key={k}
                aria-pressed={k === filter}
                onClick={() => {
                  setFilter(k);
                  setLimit(8);
                }}
              >
                {labels[k]} · {counts[k]}
              </button>
            ))}
        </div>
      )}
      <p className="ai-limit">
        <Info size={16} />
        {en
          ? "Even a strong resemblance cannot establish who wrote a passage."
          : "Même une forte ressemblance ne prouve pas qui a écrit un passage."}
      </p>
      {filtered.slice(0, limit).map((item) => (
        <details className="ai-result" key={item.index}>
          <summary>
            <span>{resultLocation(item, en)}</span>
            <strong data-signal={item.signal}>{signals[item.signal]}</strong>
            <ChevronDown size={16} />
          </summary>
          <MarkedText {...item} />
          {item.highlights.length > 0 && (
            <p className="ai-note">
              {en
                ? "Highlighted phrases contributed to the result in combination. Each can occur naturally in human writing."
                : "Les expressions surlignées ont contribué ensemble au résultat. Un auteur humain peut aussi les employer."}
            </p>
          )}
          <p className="ai-advice">
            {item.signal === "unknown"
              ? en
                ? "Use at least 60 words of prose in French or English."
                : "Utilisez au moins 60 mots de prose en français ou en anglais."
              : item.signal === "low"
                ? en
                  ? "A weak match does not establish human authorship."
                  : "Une faible ressemblance ne garantit pas une rédaction humaine."
                : item.signal === "uncertain"
                  ? en
                    ? "The model cannot distinguish the two styles here. Review your sources and drafts."
                    : "Le modèle ne distingue pas les deux styles ici. Consultez vos sources et vos brouillons."
                  : en
                    ? "Check your field notes. Describe a decision you made, the method you used and the result you observed."
                    : "Reprenez vos notes de terrain. Décrivez un choix, la méthode utilisée et le résultat observé."}
          </p>
        </details>
      ))}
      {limit < filtered.length && (
        <button className="textbtn" onClick={() => setLimit(limit + 8)}>
          {en ? "Show more passages" : "Afficher plus d’extraits"}
        </button>
      )}
    </div>
  );
}

export default function AiDetector({
  uiLanguage,
  doc,
  fileBusy,
  clearFile,
  loadFile,
  FileButton,
  returnToEditor,
}) {
  const en = uiLanguage === "en";
  const [text, setText] = useState(""),
    [items, setItems] = useState(null),
    [busy, setBusy] = useState(false),
    [failed, setFailed] = useState(false);
  const worker = useRef(null),
    output = useRef(null);
  const blocks = useMemo(() => doc?.blocks || [{ text }], [text, doc]);
  const count = useMemo(
    () => blocks.reduce((n, b) => n + countWords(b.text), 0),
    [blocks],
  );
  function reset() {
    worker.current?.terminate();
    worker.current = null;
    setBusy(false);
    setFailed(false);
    setItems(null);
  }
  useEffect(() => {
    reset();
    return () => worker.current?.terminate();
  }, [doc]);
  useEffect(() => {
    if (
      items &&
      output.current.getBoundingClientRect().top > window.innerHeight * 0.65
    )
      output.current.scrollIntoView({
        block: "start",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
  }, [items]);
  function scan() {
    if (count < minWords || busy || fileBusy) return;
    reset();
    setBusy(true);
    try {
      const task = new Worker(
        new URL("../lib/ai-detection-worker.js", import.meta.url),
        { type: "module" },
      );
      worker.current = task;
      function finish(result) {
        if (worker.current !== task) return;
        task.terminate();
        worker.current = null;
        setBusy(false);
        if (result?.length) setItems(result);
        else setFailed(true);
      }
      task.onmessage = ({ data }) => finish(data.results);
      task.onerror = () => finish(null);
      task.postMessage(blocks);
    } catch {
      reset();
      setFailed(true);
    }
  }
  return (
    <div className="ai-tool">
      {returnToEditor && (
        <button className="textbtn" onClick={returnToEditor}>
          <ArrowLeft size={16} />
          {en ? "Back to the editor" : "Retour à l’éditeur"}
        </button>
      )}
      <div className="ai-title">
        <div>
          <span>
            <ScanText size={17} />
            {en ? "EXPERIMENTAL TOOL" : "OUTIL EXPÉRIMENTAL"}
          </span>
          <h1>
            {en ? (
              <>
                AI <em>detection</em>
              </>
            ) : (
              <>
                Détection <em>IA</em>
              </>
            )}
          </h1>
          <p>
            {en
              ? "Compare the writing style of a passage with human and AI-generated examples."
              : "Comparez le style d’un passage à celui d’exemples humains et générés par IA."}
          </p>
        </div>
        <img src="/motion/ai.webp" width="200" height="200" alt="" />
      </div>
      <div className="ai-layout">
        <section className="card ai-input">
          <div className="ai-row">
            <h2>{en ? "Your text" : "Votre texte"}</h2>
            <FileButton
              label={en ? "Import" : "Importer"}
              disabled={fileBusy || busy}
              onFiles={([f]) => {
                reset();
                loadFile(f);
              }}
            />
          </div>
          {doc ? (
            <div className="loaded-doc">
              <FileText size={18} />
              <span>{doc.name}</span>
              <button
                onClick={clearFile}
                aria-label={en ? "Remove document" : "Retirer le document"}
              >
                <X size={16} />
              </button>
            </div>
          ) : (
            <p className="ai-note">
              PDF · DOCX · PPTX · TXT &nbsp; · &nbsp; 10 {en ? "MB" : "Mo"} max.
            </p>
          )}
          {doc ? (
            <div className="ai-sample" dir="auto">
              {doc.blocks.map((b) => b.text).join("\n\n")}
            </div>
          ) : (
            <textarea
              aria-label={en ? "Text to analyse" : "Texte à analyser"}
              dir="auto"
              placeholder={
                en
                  ? "Paste at least 60 words in English or French…"
                  : "Collez au moins 60 mots en français ou en anglais…"
              }
              value={text}
              maxLength={600000}
              onChange={(e) => {
                reset();
                setText(e.target.value);
              }}
            />
          )}
          <div className="ai-row ai-count">
            <span>
              {count.toLocaleString(uiLanguage)} {en ? "words" : "mots"}{" "}
              {count < minWords && "· " + minWords + " min."}
            </span>
            {!doc &&
              (text ? (
                <button
                  onClick={() => {
                    reset();
                    setText("");
                  }}
                >
                  {en ? "Clear" : "Effacer"}
                </button>
              ) : (
                <button
                  onClick={() => {
                    reset();
                    setText(example[uiLanguage]);
                  }}
                >
                  {en ? "Try an example" : "Essayer un exemple"}
                </button>
              ))}
          </div>
          {busy ? (
            <button className="outline" onClick={reset}>
              {en ? "Cancel analysis" : "Annuler l’analyse"}
            </button>
          ) : (
            <button
              className="primary ai-submit"
              onClick={scan}
              disabled={count < minWords || fileBusy}
            >
              <ScanText size={18} />
              {en ? "Analyse my text" : "Analyser mon texte"}
            </button>
          )}
          {failed && (
            <p role="alert" className="error">
              {en
                ? "Analysis failed. Check your connection and try again."
                : "Analyse indisponible. Vérifiez votre connexion et réessayez."}
            </p>
          )}
          <div className="ai-privacy">
            <ShieldCheck size={17} />
            {en
              ? "Analysis runs on your device"
              : "Analyse sur votre appareil"}{" "}
            · FR / EN
          </div>
        </section>
        <section ref={output} className="ai-output">
          {items ? (
            <Results items={items} en={en} />
          ) : (
            <div className="card ai-empty">
              <span>
                <Sparkles size={24} />
              </span>
              <h2 role="status">
                {busy
                  ? en
                    ? "Analysing…"
                    : "Analyse en cours…"
                  : en
                    ? "How to read the results"
                    : "Comment lire les résultats"}
              </h2>
              <p>
                {en
                  ? "Open any passage to see its result. If there is a strong resemblance, highlighted expressions show which patterns influenced the analysis."
                  : "Ouvrez un extrait pour consulter son résultat. En cas de forte ressemblance, le surlignage montre les expressions qui ont influencé l’analyse."}
              </p>
              <p className="ai-limit">
                <Info size={16} />
                {en
                  ? "This tool can be wrong. It cannot determine who wrote a text."
                  : "L’outil peut se tromper. Il ne permet pas d’identifier l’auteur d’un texte."}
              </p>
            </div>
          )}
          <details className="ai-method">
            <summary>
              {en ? "Method and limitations" : "Méthode et limites"}
            </summary>
            <p>
              {en
                ? "Two statistical models compare common words and word pairs in passages of 60 to 180 words. They were trained on HC3 answers from 2023, including translated French examples. They have not been validated on Tunisian final-year reports. Formal language, translation or newer AI models can lead to errors."
                : "Deux modèles statistiques comparent les mots fréquents et les paires de mots sur des extraits de 60 à 180 mots. Ils ont été entraînés sur des réponses du corpus HC3 de 2023, dont des traductions en français. Ils n’ont pas été validés sur des PFE tunisiens. Un style académique, une traduction ou un modèle d’IA récent peuvent fausser le résultat."}
            </p>
            <a href="/detection/README.md" download>
              {en
                ? "Download method and sources"
                : "Télécharger la méthode et les sources"}{" "}
              · CC BY-SA 4.0
            </a>
          </details>
        </section>
      </div>
    </div>
  );
}
