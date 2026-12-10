"use client";
import { useEffect, useRef, useState } from "react";
import { Sparkles, Square, LoaderCircle } from "lucide-react";
import { evidence, writingSystem, writingTasks } from "../lib/drafting";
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
}) {
  const english = brief.language === "en";
  const tasks = writingTasks(section, track, kind, brief.language),
    [progress, P] = useState(""),
    [err, E] = useState(""),
    [open, O] = useState(false);
  const [parts, Set] = useState({});
  const ctl = useRef(null);
  useEffect(() => () => ctl.current?.abort(), []);
  function write(value) {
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
              await post("compose", {
                kind,
                section,
                chat,
                track,
                brief: JSON.stringify(brief),
                index: i,
              })
            ).text
          : await localCompletion(
              writingSystem,
              task.instruction + "\n\nNotes du projet\n" + evidence(brief),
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
            <button
              type="button"
              className="outline compact"
              disabled={
                !!progress || tasks.every((t) => parts[t.title]?.trim())
              }
              onClick={develop}
            >
              <Sparkles />
              {english ? "Draft the sections" : "Rédiger les parties"}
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
          {tasks
            .filter((t) => parts[t.title] != null)
            .map((t) => (
              <label key={t.title}>
                {t.title}
                <textarea
                  rows={4}
                  disabled={!!progress}
                  value={parts[t.title]}
                  onChange={(e) =>
                    write({ ...parts, [t.title]: e.target.value })
                  }
                />
              </label>
            ))}
        </>
      )}
    </div>
  );
}
