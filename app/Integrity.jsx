"use client";
import AiDetector from "./AiDetector";
import { interfaceText } from "../lib/interface-copy";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  FileSearch,
  Feather,
  Paperclip,
  BookOpen,
  Globe,
  Plus,
  X,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
} from "lucide-react";
import { post, download, localCompletion } from "../lib/client";
import { words, searchProbes, minimumWords } from "../lib/similarity";
import {
  paragraphs,
  readDocument,
  runComparison,
  wikiSources,
} from "../lib/review-text";
import {
  lightHumanize,
  protect,
  restore,
  humanizerInstruction,
  stylePrompt,
} from "../lib/humanize";
const formats = ".pdf,.docx,.pptx,.txt";
const providers = [
  ["DupliChecker", "https://www.duplichecker.com/"],
  ["Quetext", "https://www.quetext.com/plagiarism-checker"],
  ["SmallSEOTools", "https://smallseotools.com/plagiarism-checker/"],
  ["Grammarly", "https://www.grammarly.com/plagiarism-checker"],
  ["Turnitin Similarity", "https://fr.turnitin.com/produits/similarity/"],
];
function FileButton({ label, multiple = false, onFiles, disabled }) {
  return (
    <label
      className={"file-choice outline compact " + (disabled ? "disabled" : "")}
    >
      <Paperclip />
      {label}
      <input
        type="file"
        accept={formats}
        disabled={disabled}
        multiple={multiple}
        onChange={(e) => {
          const files = Array.from(e.target.files);
          e.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
    </label>
  );
}
function ProviderLinks({ uiLanguage }) {
  const t = interfaceText(uiLanguage);
  return (
    <section className="card provider-card">
      <h2>
        <Globe />
        {t("Vérificateurs externes")}
      </h2>
      <p>{t("Ouvrez le service de votre choix pour y déposer un texte.")}</p>
      <ul>
        {providers.map(([name, url]) => (
          <li key={name}>
            <a href={url} target="_blank" rel="noreferrer">
              {name}
              <ExternalLink size={14} />
            </a>
          </li>
        ))}
      </ul>
      <small>
        {t(
          "PlagScan a fermé. Turnitin Similarity est destiné aux établissements.",
        )}
      </small>
    </section>
  );
}
function locationLabel(label, language) {
  if (language !== "en" || !label) return label;
  return label
    .replace(/^Paragraphe (\d+)$/, "Paragraph $1")
    .replace(/^Diapositive (\d+)/, "Slide $1");
}
function sampleContext(text, start, end) {
  return (
    <p className="passage" dir="auto">
      {start > 70 ? "…" : ""}
      {text.slice(Math.max(0, start - 70), start)}
      <mark>
        {text.slice(start, Math.min(end, start + 420))}
        {end - start > 420 ? "…" : ""}
      </mark>
      {text.slice(end, end + 70)}
      {end + 70 < text.length ? "…" : ""}
    </p>
  );
}
function Result({ report, blocks, uiLanguage }) {
  const t = interfaceText(uiLanguage);
  const [limit, L] = useState(10);
  const { sources = [], matches = [], shared, total, external, wiki } = report;
  return (
    <section className="card integrity-result" aria-live="polite">
      <h2>{t("Résultat de la comparaison")}</h2>
      <p className="scope">
        {external
          ? t("Web et publications · Quetext")
          : wiki
            ? t("Wikipédia · ") +
              t({ fr: "français", en: "anglais", ar: "arabe" }[wiki.language])
            : t("Sources ajoutées")}
        {wiki &&
          " · " +
            wiki.searches +
            (uiLanguage === "en" && wiki.searches === 1
              ? " excerpt searched"
              : t(" extrait(s) recherché(s)"))}
        {!external &&
          " · " +
            sources.length +
            (uiLanguage === "en" && sources.length === 1
              ? " source compared"
              : t(" source(s) comparée(s)"))}
      </p>
      {wiki && wiki.missed + wiki.unavailable + wiki.partial > 0 && (
        <p className="notice">
          {t("Couverture partielle.")} {wiki.missed}{" "}
          {t("recherche(s) interrompue(s),")} {wiki.unavailable}{" "}
          {t("article(s) indisponible(s),")} {wiki.partial}{" "}
          {t("article(s) consulté(s) en partie.")}
        </p>
      )}
      {!external && !sources.length ? (
        <p>
          {t(
            "Aucun article consultable pour ces extraits. Vous pouvez ajouter une source de comparaison.",
          )}
        </p>
      ) : (
        <>
          <div className="score-block">
            <b>
              {external
                ? report.score === null
                  ? "—"
                  : report.score.toLocaleString(uiLanguage) + " %"
                : ((100 * shared) / Math.max(1, total)).toLocaleString(
                    uiLanguage,
                    { maximumFractionDigits: 1 },
                  ) + " %"}
            </b>
            <span>
              {external
                ? t("Indice de similitude fourni par Quetext")
                : shared +
                  t(" mots communs sur ") +
                  total +
                  t(" mots analysés")}
            </span>
          </div>
          {!matches.length ? (
            <p>
              {t(
                "Aucun passage correspondant repéré dans les sources consultées.",
              )}
            </p>
          ) : (
            <>
              <p>
                {matches.length}{" "}
                {uiLanguage === "en"
                  ? matches.length === 1
                    ? "match"
                    : "matches"
                  : matches.length === 1
                    ? "correspondance"
                    : "correspondances"}
                {t(
                  ". Vérifiez les guillemets et l’attribution de chaque passage, y compris lorsqu’il est déjà cité.",
                )}
              </p>
              <ol className="match-list">
                {matches.slice(0, limit).map((m, i) => {
                  const b = blocks[m.block],
                    s = sources[m.source];
                  return (
                    <li key={i}>
                      <strong>
                        {locationLabel(b?.loc, uiLanguage) ||
                          t("Passage repéré par Quetext")}
                      </strong>
                      {m.count > 0 && (
                        <small>
                          {" "}
                          · {m.count} {t("mots communs")}
                        </small>
                      )}
                      {b ? (
                        sampleContext(b.text, m.start, m.end)
                      ) : (
                        <p className="passage" dir="auto">
                          <mark>{m.text}</mark>
                        </p>
                      )}
                      <span className="match-source">
                        Source ·{" "}
                        {s?.url || m.url ? (
                          <a
                            href={s?.url || m.url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {s?.name || m.url}
                            <ExternalLink size={13} />
                          </a>
                        ) : (
                          s?.name
                        )}
                        {m.reference &&
                          " · " + locationLabel(m.reference, uiLanguage)}
                      </span>
                    </li>
                  );
                })}
              </ol>
              {limit < matches.length && (
                <button
                  className="outline compact"
                  onClick={() => L(limit + 10)}
                >
                  {t("Afficher les passages suivants")}
                </button>
              )}
            </>
          )}
        </>
      )}
      {sources.length > 0 && (
        <details>
          <summary>{t("Sources effectivement comparées")}</summary>
          <ul>
            {sources.map((s, i) => (
              <li key={i}>
                {s.url ? (
                  <a href={s.url} target="_blank" rel="noreferrer">
                    {s.name}
                  </a>
                ) : (
                  s.name
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
function locateRemote(doc, matches) {
  let pos = 0;
  const locs = doc.map((b) => {
    const start = pos;
    pos += b.text.length + 2;
    return start;
  });
  return matches.map((m) => {
    if (!m.text) return m;
    let i = doc.findIndex(
      (b, i) =>
        typeof m.offset === "number" &&
        m.offset >= locs[i] &&
        m.offset < locs[i] + b.text.length &&
        b.text.slice(m.offset - locs[i]).startsWith(m.text),
    );
    if (i >= 0)
      return {
        ...m,
        block: i,
        start: m.offset - locs[i],
        end: m.offset - locs[i] + m.text.length,
      };
    const candidates = doc
      .map((b, block) => ({
        block,
        start: b.text.indexOf(m.text),
        last: b.text.lastIndexOf(m.text),
      }))
      .filter((o) => o.start >= 0);
    if (candidates.length === 1 && candidates[0].start === candidates[0].last)
      return {
        ...m,
        ...candidates[0],
        end: candidates[0].start + m.text.length,
      };
    return m;
  });
}
function delay(ms, signal) {
  return new Promise((ok, fail) => {
    const id = setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      ok();
    }, ms);
    function cancel() {
      clearTimeout(id);
      fail(new DOMException("Annulé", "AbortError"));
    }
    if (signal.aborted) cancel();
    else signal.addEventListener("abort", cancel, { once: true });
  });
}
function Plagiarism({
  uiLanguage = "fr",
  doc,
  account,
  loadFile,
  clearFile,
  fileBusy,
}) {
  const t = interfaceText(uiLanguage);
  const [text, T] = useState(""),
    [sources, S] = useState([]),
    [showEntry, Entry] = useState(false),
    [sourceText, ST] = useState(""),
    [sourceName, SN] = useState(""),
    [mode, Mode] = useState("local"),
    [wikiLanguage, Lang] = useState(null),
    [busy, B] = useState(""),
    [err, E] = useState(""),
    [report, R] = useState(null);
  const lang = wikiLanguage || uiLanguage;
  const ctl = useRef(null),
    owned = useRef(true);
  useEffect(() => {
    owned.current = true;
    return () => {
      owned.current = false;
      ctl.current?.abort();
    };
  }, []);
  useEffect(() => {
    ctl.current?.abort();
    R(null);
    E("");
  }, [doc]);
  const blocks = doc?.blocks || paragraphs(text),
    locked = !!busy || fileBusy;
  function invalidate() {
    R(null);
    E("");
  }
  function add(list) {
    if (
      sources.length + list.length > 8 ||
      [...sources, ...list].reduce(
        (n, s) => n + s.blocks.reduce((v, b) => v + b.text.length, 0),
        0,
      ) > 1500000
    )
      throw Error(
        t(
          "Comparez jusqu’à huit sources et 1,5 million de caractères à la fois.",
        ),
      );
    S([...sources, ...list]);
    invalidate();
  }
  async function files(selected) {
    if (locked) return;
    B(t("Lecture des sources…"));
    try {
      const all = [];
      for (const f of selected) {
        all.push(await readDocument(f));
        if (all.length > 8) throw Error(t("Huit sources maximum."));
      }
      if (owned.current) add(all);
    } catch (ex) {
      if (owned.current) E(ex.message);
    } finally {
      if (owned.current) B("");
    }
  }
  function addText() {
    try {
      const bs = paragraphs(sourceText);
      if (!bs.some((b) => words(b.text).length >= minimumWords))
        throw Error(
          t("La source doit contenir au moins huit mots consécutifs."),
        );
      add([
        {
          name: sourceName.trim() || "Source " + (sources.length + 1),
          blocks: bs,
        },
      ]);
      Entry(false);
      ST("");
      SN("");
    } catch (ex) {
      E(ex.message);
    }
  }
  async function scan() {
    if (locked || ctl.current) return;
    const controller = new AbortController(),
      signal = controller.signal;
    ctl.current = controller;
    E("");
    R(null);
    B(t("Comparaison des passages…"));
    try {
      if (!blocks.some((b) => words(b.text).length >= minimumWords))
        throw Error(t("Ajoutez un passage d’au moins huit mots consécutifs."));
      if (mode === "web") {
        B(t("Transmission du texte à Quetext…"));
        const { job } = await post(
          "web-start",
          { text: blocks.map((b) => b.text).join("\n\n") },
          false,
          signal,
        );
        let timeout = 2400;
        for (let poll = 0; poll < 45; poll++) {
          await delay(timeout, signal);
          let result;
          try {
            result = await post("web-status", { job }, false, signal);
          } catch (ex) {
            if (ex.status !== 429) throw ex;
            timeout = Math.min(timeout * 2, 12000);
            continue;
          }
          if (signal.aborted) return;
          if (result.done) {
            R({
              external: true,
              score: result.score,
              matches: locateRemote(blocks, result.matches),
            });
            return;
          }
          B(
            t("Recherche Quetext · ") +
              Math.round(result.progress * 100) +
              " %",
          );
        }
        throw Error(
          t(
            "Le rapport est encore en préparation. Relancez la vérification du même texte pour le retrouver.",
          ),
        );
      }
      let corpus = sources,
        wiki;
      if (mode === "wiki") {
        B(t("Recherche des extraits dans Wikipédia…"));
        wiki = await wikiSources(blocks, lang, signal);
        corpus = wiki.sources;
        B(t("Comparaison avec les articles trouvés…"));
      } else if (!corpus.length)
        throw Error(t("Ajoutez au moins une source à comparer."));
      const data = await runComparison(blocks, corpus, signal);
      if (!signal.aborted)
        R({
          ...data,
          sources: corpus.map(({ name, url }) => ({ name, url })),
          wiki: wiki && {
            language: lang,
            searches: wiki.searches,
            missed: wiki.missed,
            unavailable: wiki.unavailable,
            partial: wiki.partial,
          },
        });
    } catch (ex) {
      if (owned.current && !signal.aborted) {
        E(ex.message || t("La comparaison a échoué."));
      }
    } finally {
      ctl.current = null;
      if (owned.current) B("");
    }
  }
  return (
    <div className="integrity-grid">
      <div className="integrity-main">
        <section className="card integrity-form">
          <h2>{t("Texte à vérifier")}</h2>
          {doc ? (
            <div className="loaded-doc">
              <FileText />
              <span>
                {doc.name}
                <small>
                  {doc.blocks.length} {t("sections extraites")}
                </small>
              </span>
              <button
                disabled={locked}
                onClick={clearFile}
                aria-label={t("Retirer le document")}
              >
                <X />
              </button>
            </div>
          ) : (
            <label>
              {t("Passage de votre travail")}
              <textarea
                placeholder={t("Collez un paragraphe de votre PFE…")}
                dir="auto"
                rows={5}
                maxLength={600000}
                value={text}
                disabled={locked}
                onChange={(e) => {
                  T(e.target.value);
                  invalidate();
                }}
              />
            </label>
          )}
          <FileButton
            label={
              doc
                ? t("Changer de document")
                : t("Importer un rapport ou une présentation")
            }
            disabled={locked}
            onFiles={(f) => loadFile(f[0])}
          />
          <div className="review-source">
            <label>
              {t("Comparer avec")}
              <select
                value={mode}
                disabled={locked}
                onChange={(e) => {
                  Mode(e.target.value);
                  invalidate();
                }}
              >
                <option value="local">{t("Mes sources")}</option>
                <option value="wiki">{t("Wikipédia")}</option>
                {account?.webScan && (
                  <option value="web">
                    {t("Web et publications · Quetext")}
                  </option>
                )}
              </select>
            </label>
            {mode === "local" ? (
              <>
                <p>
                  {t(
                    "Ajoutez les documents ou les extraits à comparer. La recherche de suites de huit mots ou plus s’effectue sur votre appareil.",
                  )}
                </p>
                <div className="line wrap">
                  <FileButton
                    label={t("Importer des sources")}
                    multiple
                    disabled={locked}
                    onFiles={files}
                  />
                  <button
                    className="textbtn"
                    disabled={locked}
                    onClick={() => Entry(!showEntry)}
                  >
                    <Plus />
                    {t("Coller une source")}
                  </button>
                </div>
                {showEntry && (
                  <div className="source-entry">
                    <label>
                      {t("Nom de la source")}
                      <input
                        value={sourceName}
                        maxLength={140}
                        onChange={(e) => SN(e.target.value)}
                        disabled={locked}
                        placeholder={t("Auteur, ouvrage ou article")}
                      />
                    </label>
                    <label>
                      {t("Texte de la source")}
                      <textarea
                        value={sourceText}
                        maxLength={600000}
                        onChange={(e) => ST(e.target.value)}
                        rows={3}
                        disabled={locked}
                        dir="auto"
                      />
                    </label>
                    <button
                      className="outline compact"
                      disabled={locked || !sourceText.trim()}
                      onClick={addText}
                    >
                      {t("Ajouter cette source")}
                    </button>
                  </div>
                )}
                {!!sources.length && (
                  <ul className="source-chips">
                    {sources.map((s, i) => (
                      <li key={i}>
                        {s.name}
                        <button
                          aria-label={t("Retirer ") + s.name}
                          disabled={locked}
                          onClick={() => {
                            S(sources.filter((_, j) => j !== i));
                            invalidate();
                          }}
                        >
                          <X size={14} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : mode === "wiki" ? (
              <>
                <label>
                  {t("Langue de Wikipédia")}
                  <select
                    value={lang}
                    disabled={locked}
                    onChange={(e) => {
                      Lang(e.target.value);
                      invalidate();
                    }}
                  >
                    <option value="fr">{t("Français")}</option>
                    <option value="ar">{t("Arabe")}</option>
                    <option value="en">{t("Anglais")}</option>
                  </select>
                </label>
                <p>
                  {t(
                    "La recherche envoie jusqu’à cinq extraits de huit mots à Wikipédia pour retrouver des articles à comparer.",
                  )}
                </p>
                <details>
                  <summary>{t("Voir les extraits à envoyer")}</summary>
                  <ul>
                    {searchProbes(blocks).map((p) => (
                      <li key={p} dir="auto">
                        {p}
                      </li>
                    ))}
                  </ul>
                </details>
              </>
            ) : (
              <p>
                {t(
                  "La recherche étendue transmet le texte intégral à Quetext pour vérifier les correspondances avec ses sources.",
                )}
              </p>
            )}
          </div>
          <div className="line wrap">
            <button
              className="primary"
              disabled={
                locked ||
                !blocks.length ||
                (mode === "local" && !sources.length)
              }
              onClick={scan}
            >
              <FileSearch />
              {mode === "web"
                ? t("Vérifier avec Quetext")
                : mode === "wiki"
                  ? t("Rechercher sur Wikipédia")
                  : t("Comparer les textes")}
            </button>
            {ctl.current && (
              <button className="textbtn" onClick={() => ctl.current?.abort()}>
                {t("Interrompre")}
              </button>
            )}
          </div>
          {busy && <p role="status">{t(busy)}</p>}
          {err && (
            <p className="error" role="alert">
              {t(err)}
            </p>
          )}
        </section>
        {report && (
          <Result uiLanguage={uiLanguage} report={report} blocks={blocks} />
        )}
      </div>
      <ProviderLinks uiLanguage={uiLanguage} />
    </div>
  );
}
function Humanizer({
  uiLanguage = "fr",
  doc,
  account,
  loadFile,
  clearFile,
  fileBusy,
  applyPassage,
}) {
  const t = interfaceText(uiLanguage);
  const english = uiLanguage === "en";
  const [passageLanguage, setLanguage] = useState(null);
  const language = passageLanguage || uiLanguage;
  const [text, T] = useState(""),
    [index, I] = useState(""),
    [tone, Tone] = useState("report"),
    [mode, Mode] = useState("light"),
    [out, Out] = useState(null),
    [approved, A] = useState(false),
    [busy, B] = useState(""),
    [err, E] = useState(""),
    [note, N] = useState("");
  const ctl = useRef(null);
  const passages = doc?.passages || doc?.blocks;
  useEffect(() => () => ctl.current?.abort(), []);
  useEffect(() => {
    ctl.current?.abort();
    B("");
    I(doc ? "0" : "");
    T(passages?.[0]?.text || "");
    if (/\.pptx$/i.test(doc?.name)) Tone("oral");
    else if (/\.docx$/i.test(doc?.name)) Tone("report");
    reset();
  }, [doc]);
  function reset() {
    Out(null);
    A(false);
    E("");
    N("");
  }
  const locked = !!busy || fileBusy;
  async function rewrite() {
    if (ctl.current || locked) return;
    reset();
    const c = new AbortController();
    ctl.current = c;
    B(t("Révision en cours…"));
    try {
      if (text.length > 6000)
        throw Error(t("Sélectionnez un passage de 6 000 caractères maximum."));
      let proposed;
      if (mode === "light") proposed = lightHumanize(text, tone, language);
      else {
        const { masked, values } = protect(text);
        const raw = account?.cloudAI
          ? (
              await post(
                "humanize",
                { passage: masked, tone, language },
                false,
                c.signal,
              )
            ).text
          : await localCompletion(
              humanizerInstruction(language),
              stylePrompt(tone, masked),
              (s) => {
                if (!c.signal.aborted) B(s);
              },
              c.signal,
            );
        if (c.signal.aborted) return;
        proposed = restore(raw, values);
      }
      if (!proposed) throw Error(t("Aucune proposition produite."));
      if (!c.signal.aborted) {
        Out(proposed);
        if (proposed === text.trim())
          N(
            t(
              "La proposition reprend le passage d’origine. Vous pouvez le modifier avant validation.",
            ),
          );
      }
    } catch (ex) {
      if (!c.signal.aborted) {
        E(ex.message);
      }
    } finally {
      ctl.current = null;
      B("");
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(out);
      N(t("Version copiée."));
    } catch {
      N(t("Sélectionnez le texte pour le copier ou téléchargez la version."));
    }
  }
  async function apply() {
    if (locked || !approved || !applyPassage) return;
    B(t("Application de la reformulation…"));
    E("");
    try {
      await applyPassage(passages[Number(index)], text, out);
    } catch (ex) {
      E(ex.message);
    } finally {
      B("");
    }
  }
  return (
    <div className="integrity-grid">
      <section className="card integrity-form">
        <h2>{english ? "Your passage" : "Votre passage"}</h2>
        <FileButton
          label={doc ? t("Changer de document") : t("Importer un document")}
          onFiles={(f) => loadFile(f[0])}
          disabled={locked}
        />
        {doc && (
          <>
            <div className="loaded-doc">
              <FileText />
              <span>{doc.name}</span>
              <button
                disabled={locked}
                onClick={clearFile}
                aria-label={t("Retirer le document")}
              >
                <X />
              </button>
            </div>
            <label>
              {english ? "Document section" : "Partie du document"}
              <select
                disabled={locked}
                value={index}
                onChange={(e) => {
                  I(e.target.value);
                  T(passages[Number(e.target.value)].text);
                  reset();
                }}
              >
                {passages.map((b, i) => (
                  <option key={i} value={i}>
                    {locationLabel(b.loc, uiLanguage)} · {b.text.slice(0, 50)}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <label>
          {english ? "Passage language" : "Langue du passage"}
          <select
            value={language}
            disabled={locked}
            onChange={(event) => {
              setLanguage(event.target.value);
              reset();
            }}
          >
            <option value="fr">{t("Français")}</option>
            <option value="en">English</option>
          </select>
        </label>
        <label>
          {english ? "Original passage" : "Texte d’origine"}
          <textarea
            dir="auto"
            rows={6}
            disabled={locked}
            value={text}
            onChange={(e) => {
              T(e.target.value);
              reset();
            }}
            placeholder={t("Collez le passage à rendre plus naturel…")}
          />
        </label>
        <div className="two">
          <label>
            {english ? "Purpose" : "Destination"}
            <select
              disabled={locked}
              value={tone}
              onChange={(e) => {
                Tone(e.target.value);
                reset();
              }}
            >
              <option value="report">
                {english ? "Written report" : "Rapport écrit"}
              </option>
              <option value="oral">
                {english ? "Oral presentation" : "Soutenance orale"}
              </option>
            </select>
          </label>
          <label>
            {english ? "Revision type" : "Type de révision"}
            <select
              disabled={locked}
              value={mode}
              onChange={(e) => {
                Mode(e.target.value);
                reset();
              }}
            >
              <option value="light">
                {english ? "Quick revision" : "Révision rapide"}
              </option>
              <option value="model">
                {english ? "Advanced rewriting" : "Réécriture approfondie"}
              </option>
            </select>
          </label>
        </div>
        {mode === "model" && (
          <small>
            {account?.cloudAI
              ? t(
                  "La réécriture envoie ce passage au service linguistique Groq.",
                )
              : t(
                  "La réécriture s’effectue sur cet appareil. Le modèle télécharge environ 986 Mo au premier usage.",
                )}
          </small>
        )}
        <div className="line wrap">
          <button
            disabled={locked || !text.trim()}
            className="primary"
            onClick={rewrite}
          >
            <Feather />
            {english ? "Revise this passage" : "Rendre le texte plus naturel"}
          </button>
          {busy && (
            <button
              className="textbtn"
              onClick={() => {
                ctl.current?.abort();
                B(t("Interruption…"));
              }}
            >
              {english ? "Stop" : "Interrompre"}
            </button>
          )}
        </div>
        {busy && <p role="status">{t(busy)}</p>}
        {err && (
          <p className="error" role="alert">
            {t(err)}
          </p>
        )}
      </section>
      <section className="card integrity-form style-proposal">
        <div className="iconbox purple">
          <Feather />
        </div>
        <h2>{t("Proposition à relire")}</h2>
        {out === null ? (
          <p>
            {t(
              "La nouvelle version apparaîtra ici. Vous pourrez l’ajuster avant de la valider.",
            )}
          </p>
        ) : (
          <>
            <label>
              {approved ? t("Version approuvée") : t("Texte proposé")}
              <textarea
                rows={7}
                dir="auto"
                value={out}
                onChange={(e) => {
                  Out(e.target.value);
                  A(false);
                  N("");
                }}
              />
            </label>
            {approved ? (
              <div className="line wrap">
                {applyPassage && out !== text && (
                  <button className="primary" disabled={locked} onClick={apply}>
                    <Check />
                    {english
                      ? "Apply and open the document"
                      : "Appliquer et ouvrir le document"}
                  </button>
                )}
                <button className="outline compact" onClick={copy}>
                  <Copy />
                  {english ? "Copy" : "Copier"}
                </button>
                <button
                  className="outline compact"
                  onClick={() =>
                    download(
                      new Blob([out], { type: "text/plain;charset=utf-8" }),
                      "be-smart-passage.txt",
                    )
                  }
                >
                  <Download />
                  {t("Télécharger le texte")}
                </button>
              </div>
            ) : (
              <button
                disabled={!out.trim()}
                className="primary"
                onClick={() => {
                  A(true);
                  N(t("Version approuvée."));
                }}
              >
                <Check />
                {english ? "Approve this version" : "Approuver cette version"}
              </button>
            )}
          </>
        )}
        {note && (
          <p role="status" className="scope">
            {t(note)}
          </p>
        )}
      </section>
    </div>
  );
}
export default function Integrity({
  uiLanguage = "fr",
  view,
  go,
  account,
  selectedFile,
  applyPassage,
  returnToEditor,
}) {
  const t = interfaceText(uiLanguage);
  const [doc, D] = useState(null),
    [busy, B] = useState(false),
    [err, E] = useState("");
  const nonce = useRef(0);
  async function loadFile(f) {
    const n = ++nonce.current;
    B(true);
    E("");
    try {
      const file = await readDocument(f);
      if (n === nonce.current) D({ ...file, input: f });
    } catch (ex) {
      if (n === nonce.current)
        E(ex.message || t("Impossible de lire ce document."));
    } finally {
      if (n === nonce.current) B(false);
    }
  }
  useEffect(() => {
    if (selectedFile) loadFile(selectedFile);
    return () => {
      nonce.current++;
    };
  }, [selectedFile]);
  const english = uiLanguage === "en";
  const props = {
    uiLanguage,
    doc,
    account,
    loadFile,
    clearFile: () => {
      D(null);
      E("");
    },
    fileBusy: busy,
  };
  if (view === "detection-ia")
    return (
      <>
        {busy && <p role="status">{t("Lecture du document…")}</p>}
        {err && (
          <p role="alert" className="error">
            {t(err)}
          </p>
        )}
        <AiDetector
          {...props}
          FileButton={FileButton}
          returnToEditor={returnToEditor}
        />
      </>
    );
  return (
    <>
      <div className="page-title">
        {returnToEditor && (
          <button className="textbtn" onClick={returnToEditor}>
            <ArrowLeft size={16} />
            {english ? "Back to the editor" : "Retour à l’éditeur"}
          </button>
        )}
        <h1>
          {english ? (
            <>
              Similarity and <em>style.</em>
            </>
          ) : (
            <>
              Plagiat et <em>style.</em>
            </>
          )}
        </h1>
        <p>
          {view === "humanizer"
            ? english
              ? "Revise a French or English passage for a written report or a talk."
              : "Reformulez un passage en français ou en anglais pour votre rapport ou votre soutenance."
            : english
              ? "Find matching passages and check your citations."
              : "Repérez les passages communs et vérifiez comment vous citez leurs sources."}
        </p>
      </div>
      <div className="kindtabs integrity-tabs">
        <button
          aria-pressed={view === "plagiat"}
          className={view === "plagiat" ? "selected" : ""}
          onClick={() => go("plagiat")}
        >
          <FileSearch />
          {english ? "Similarity checker" : "Détecteur de similitudes"}
        </button>
        <button
          aria-pressed={view === "humanizer"}
          className={view === "humanizer" ? "selected" : ""}
          onClick={() => go("humanizer")}
        >
          <Feather />
          {english ? "Style editor" : "Reformulation naturelle"}
        </button>
      </div>
      {busy && <p role="status">{t("Lecture du document…")}</p>}
      {err && (
        <p className="error" role="alert">
          {t(err)}
        </p>
      )}
      <div hidden={view !== "plagiat"}>
        <Plagiarism {...props} />
      </div>
      <div hidden={view !== "humanizer"}>
        <Humanizer
          {...props}
          applyPassage={doc?.input === selectedFile ? applyPassage : null}
        />
      </div>
    </>
  );
}
