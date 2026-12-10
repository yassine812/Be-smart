"use client";
import { useRef, useState, useEffect } from "react";
import { Check, ImagePlus, Sparkles } from "lucide-react";
import {
  assembleReport,
  evidence,
  writingSystem,
  writingTasks,
} from "../lib/drafting";
import { localCompletion, post } from "../lib/client";
import { diagramTypes } from "../lib/project-figures";
import { chapterNumber } from "../lib/report-studio";
export function FigureInsertion({ figures, en, insert }) {
  const [chosen, C] = useState("");
  if (!figures?.length) return null;
  const selected =
    figures.find((f) => (f.id || f.type) === chosen) || figures[0];
  return (
    <div className="line wrap">
      <select
        aria-label={en ? "Figure to insert" : "Figure à insérer"}
        value={selected.id || selected.type}
        onChange={(e) => C(e.target.value)}
      >
        {figures.map((f, i) => (
          <option key={f.id || f.type} value={f.id || f.type}>
            {i + 1 + ". " + (f.caption || diagramTypes[f.type][en ? 1 : 0])}
          </option>
        ))}
      </select>
      <button
        className="outline compact"
        type="button"
        onClick={() => insert(selected.id || selected.type)}
      >
        <ImagePlus size={15} />
        {en ? "Insert at cursor" : "Insérer au curseur"}
      </button>
    </div>
  );
}
export function placeAtCursor(text, offset, id) {
  const token = "[[figure:" + id + "]]",
    cut = Math.min(Math.max(0, offset), text.length);
  const strip = (s) => s.split(token).join("");
  return [
    strip(text.slice(0, cut)).trimEnd(),
    token,
    strip(text.slice(cut)).trimStart(),
  ]
    .filter(Boolean)
    .join("\n\n");
}
export default function ChapterReview({
  chapter,
  b,
  section,
  track,
  value,
  write,
  approve,
  cloud,
  en,
}) {
  const index = b.outline.findIndex((c) => c.id === chapter.id),
    area = useRef(null),
    ctl = useRef(null),
    [progress, P] = useState(""),
    [error, E] = useState("");
  const seed = assembleReport(b, section, track)[chapter.title] || "",
    text = value ?? seed;
  useEffect(() => () => ctl.current?.abort(), []);
  async function draft() {
    const controller = new AbortController();
    ctl.current = controller;
    P(en ? "Writing…" : "Rédaction…");
    E("");
    try {
      const task = writingTasks(section, track, "report", b.language, b)[
          index + 1
        ],
        result = cloud
          ? (
              await post(
                "chapter",
                {
                  kind: "report",
                  section,
                  track,
                  brief: JSON.stringify(b),
                  index: index + 1,
                },
                false,
                controller.signal,
              )
            ).text
          : await localCompletion(
              writingSystem,
              task.instruction + "\n" + evidence(b, true),
              P,
              controller.signal,
            );
      if (!controller.signal.aborted) write(result);
    } catch (e) {
      if (!controller.signal.aborted) E(e.message);
    } finally {
      if (!controller.signal.aborted) P("");
    }
  }
  return (
    <div className="chapter-sheet">
      <span className="cover-kicker">
        {en ? "Chapter " : "Chapitre "}
        {chapterNumber(b, section, track, index + 1)}
      </span>
      <h3>{chapter.title}</h3>
      <ol>
        {chapter.sections.map((s) => (
          <li key={s.title}>{s.title}</li>
        ))}
      </ol>
      <label>
        {en ? "Chapter text" : "Texte du chapitre"}
        <textarea
          ref={area}
          rows={12}
          maxLength={12000}
          value={text}
          disabled={!!progress}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      <FigureInsertion
        figures={b.diagrams}
        en={en}
        insert={(id) =>
          write(
            placeAtCursor(
              text,
              area.current?.selectionStart ?? text.length,
              id,
            ),
          )
        }
      />
      <div className="line wrap">
        <button
          type="button"
          className="outline compact"
          onClick={draft}
          disabled={!!progress}
        >
          <Sparkles size={15} />
          {en ? "Develop this chapter" : "Développer ce chapitre"}
        </button>
        <button
          className="primary compact"
          disabled={
            !!progress ||
            !text.trim() ||
            !text
              .split(/\n/)
              .some(
                (l) =>
                  l.trim() && !/^\d+\./.test(l) && !l.startsWith("[[figure:"),
              )
          }
          onClick={() => approve(text)}
        >
          <Check size={15} />
          {en ? "Approve chapter" : "Valider le chapitre"}
        </button>
      </div>
      {!cloud && (
        <small>
          {en
            ? "Assisted drafting downloads a local model on first use."
            : "La rédaction assistée télécharge un modèle local au premier usage."}
        </small>
      )}
      {progress && (
        <p role="status">
          {progress}{" "}
          <button
            type="button"
            onClick={() => {
              ctl.current?.abort();
              P("");
            }}
          >
            {en ? "Stop" : "Interrompre"}
          </button>
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
