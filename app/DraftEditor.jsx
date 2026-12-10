"use client";
import { useEffect, useRef, useState } from "react";
import { Sparkles, Square, LoaderCircle } from "lucide-react";
import {
  assembleReport,
  evidence,
  writingSystem,
  writingTasks,
} from "../lib/drafting";
import { Pager, useSwipe } from "./ReportPager";
import { FigureInsertion, placeAtCursor } from "./ChapterReview";
import { post, localCompletion } from "../lib/client";
export default function DraftEditor({
  brief,
  section,
  chat,
  track,
  kind,
  cloud,
  onChange,
  onBusy,
  chapterTexts,
}) {
  const english = brief.language === "en";
  const full = kind === "report" && brief.reportVersion === "2";
  const signature = JSON.stringify(
    chapterTexts ? [brief, chapterTexts] : brief,
  );
  const cacheKey =
    "besmart-writing:" +
    JSON.stringify([chat, section, track, kind, brief.language || "fr"]);
  const tasks = writingTasks(section, track, kind, brief.language, brief),
    [progress, P] = useState(""),
    [err, E] = useState(""),
    [open, O] = useState(full);
  const [parts, Set] = useState({});
  const ctl = useRef(null),
    area = useRef(null);
  const [page, Page] = useState(0),
    task = tasks[page],
    paged = full && brief.studioFlow === "plan";
  const swipe = useSwipe(page, tasks.length, Page);
  function suppliedSummaries() {
    const entries = [
      ["Résumé", brief.summary, brief.keywords, "Mots-clés"],
      ["Abstract", brief.abstractEn, brief.keywordsEn, "Keywords"],
      ["ملخص", brief.abstractAr, brief.keywordsAr, "الكلمات المفتاحية"],
    ];
    return Object.fromEntries(
      entries
        .filter(([, text]) => text?.trim())
        .map(([key, text, terms, label]) => [
          key,
          [text, terms && label + " · " + terms].filter(Boolean).join("\n"),
        ]),
    );
  }
  useEffect(() => () => ctl.current?.abort(), []);
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(cacheKey) || "null");
      if (saved?.signature === signature) {
        Set(saved.parts);
        onChange(saved.parts);
      } else if (full) {
        const existing = {
          ...suppliedSummaries(),
          ...Object.fromEntries(
            (brief.outline || [])
              .filter((c) => chapterTexts?.[c.id])
              .map((c) => [c.title, chapterTexts[c.id]]),
          ),
        };
        Set(existing);
        onChange(existing);
      }
    } catch {}
  }, [cacheKey, signature, onChange]);
  function write(value) {
    try {
      sessionStorage.setItem(
        cacheKey,
        JSON.stringify({ signature, parts: value }),
      );
    } catch {}
    Set(value);
    onChange(value);
  }
  async function develop() {
    const controller = new AbortController();
    ctl.current = controller;
    onBusy(true);
    E("");
    let current = { ...parts };
    try {
      for (let i = 0; i < tasks.length; i++) {
        const task = tasks[i];
        if (current[task.title]?.trim()) continue;
        const label = i + 1 + "/" + tasks.length + " · " + task.title;
        P(label);
        const text = cloud
          ? (
              await post(
                "compose",
                {
                  kind,
                  section,
                  chat,
                  track,
                  brief: JSON.stringify(brief),
                  index: i,
                },
                false,
                controller.signal,
              )
            ).text
          : await localCompletion(
              writingSystem,
              task.instruction +
                "\n\nNotes du projet\n" +
                evidence(brief, true),
              (s) => P(label + " · " + s),
              controller.signal,
            );
        if (controller.signal.aborted) break;
        current = { ...current, [task.title]: text };
        write(current);
      }
    } catch (e) {
      if (!controller.signal.aborted)
        E("Rédaction interrompue. " + (e.message || "Réessayez."));
    } finally {
      P("");
      ctl.current = null;
      onBusy(false);
    }
  }
  return (
    <div className="drafteditor">
      {!full && (
        <label>
          <input
            type="checkbox"
            checked={open}
            disabled={!!progress}
            onChange={(e) => {
              O(e.target.checked);
              onChange(e.target.checked ? parts : {});
            }}
          />{" "}
          {english
            ? "Develop sections with the writing assistant"
            : "Développer le texte avec l’assistant"}
        </label>
      )}
      {open && (
        <>
          <p>
            {english
              ? "Review each section before exporting."
              : "Relisez chaque proposition avant de l’exporter."}
            {cloud
              ? english
                ? " Drafting uses the online language service."
                : " La rédaction utilise le service linguistique en ligne."
              : english
                ? " The on-device model downloads about 986 MB on first use."
                : " Le modèle local télécharge environ 986 Mo à sa première utilisation."}
          </p>
          <div className="line wrap">
            {full && (
              <button
                type="button"
                className="outline compact"
                disabled={
                  !!progress ||
                  tasks
                    .filter(
                      (t) => !["Résumé", "Abstract", "ملخص"].includes(t.title),
                    )
                    .every((t) => parts[t.title]?.trim())
                }
                onClick={() => {
                  const seed = assembleReport(brief, section, track);
                  write({
                    ...seed,
                    ...Object.fromEntries(
                      Object.entries(parts).filter(([, v]) => v.trim()),
                    ),
                  });
                }}
              >
                {english
                  ? "Assemble my approved notes"
                  : "Assembler mes réponses validées"}
              </button>
            )}
            <button
              type="button"
              className="outline compact"
              disabled={
                !!progress || tasks.every((t) => parts[t.title]?.trim())
              }
              onClick={develop}
            >
              <Sparkles />
              {full
                ? english
                  ? "Draft full report"
                  : "Rédiger le rapport complet"
                : english
                  ? "Draft the sections"
                  : "Rédiger les parties"}
            </button>
            {progress && (
              <button
                type="button"
                className="textbtn"
                onClick={() => ctl.current?.abort()}
              >
                {english ? "Stop" : "Interrompre"}
              </button>
            )}
          </div>
          {progress && (
            <p className="loading" role="status">
              <LoaderCircle />
              {progress}
            </p>
          )}
          {err && <p className="error">{err}</p>}
          {full && (
            <p role="status">
              {Object.values(parts).filter((t) => t.trim()).length} /{" "}
              {tasks.length} {english ? "sections ready" : "parties rédigées"}
            </p>
          )}
          {paged && (
            <section className="plan-paper chapter-sheet" {...swipe}>
              <Pager
                index={page}
                set={Page}
                total={tasks.length}
                en={english}
                label={english ? "Report section" : "Partie du rapport"}
              />
              <label>
                {task.title}
                <textarea
                  ref={area}
                  rows={12}
                  maxLength={12000}
                  disabled={!!progress}
                  value={parts[task.title] || ""}
                  onChange={(e) =>
                    write({ ...parts, [task.title]: e.target.value })
                  }
                />
              </label>
              {brief.outline.some((c) => c.title === task.title) && (
                <FigureInsertion
                  en={english}
                  figures={brief.diagrams}
                  insert={(id) => {
                    const next = Object.fromEntries(
                      Object.entries(parts).map(([k, v]) => [
                        k,
                        v.split("[[figure:" + id + "]]").join(""),
                      ]),
                    );
                    next[task.title] = placeAtCursor(
                      parts[task.title] || "",
                      area.current?.selectionStart || 0,
                      id,
                    );
                    write(next);
                  }}
                />
              )}
            </section>
          )}
          {!paged &&
            tasks
              .filter((t) => full || parts[t.title] != null)
              .map((t) => (
                <details key={t.title}>
                  <summary>
                    {parts[t.title]?.trim() ? "✓ " : ""}
                    {t.title}
                  </summary>
                  <label>
                    {t.title}
                    <textarea
                      rows={4}
                      disabled={!!progress}
                      value={parts[t.title] || ""}
                      onChange={(e) =>
                        write({ ...parts, [t.title]: e.target.value })
                      }
                    />
                  </label>
                </details>
              ))}
        </>
      )}
    </div>
  );
}
