"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Square,
  Crosshair,
  MessageCircle,
  X,
  MapPin,
  ChevronDown,
} from "lucide-react";
import Voice from "./Voice";
import { post, localCompletion } from "../lib/client";
import {
  directReportAnswer,
  reviewContext,
  adviserInstruction,
} from "../lib/report-adviser";

export default function ReportAdviser({
  report,
  english,
  cloud,
  issue,
  point,
  clearPoint,
  choosePoint,
  picking,
  open,
  setOpen,
  disabled,
  onLocate,
}) {
  const [text, T] = useState(""),
    [messages, M] = useState([]),
    [busy, B] = useState(""),
    [error, E] = useState(""),
    [partial, setPartial] = useState(""),
    [voice, V] = useState("idle");
  const ctl = useRef(null),
    bottom = useRef(null),
    input = useRef(null);
  const tr = (fr, en) => (english ? en : fr);
  useEffect(() => () => ctl.current?.abort(), []);
  useEffect(() => {
    if (open && !picking && bottom.current)
      bottom.current.scrollTop = bottom.current.scrollHeight;
  }, [open, messages, busy, picking, partial]);
  const target =
    point?.text ||
    (point
      ? tr("Page ", "Page ") + point.page
      : (english && issue?.en?.title) || issue?.title);
  async function ask(raw) {
    const q = raw.trim();
    if (!q || disabled || ctl.current || !report) return;
    const controller = new AbortController();
    ctl.current = controller;
    setPartial("");
    setOpen(true);
    T("");
    E("");
    const history = messages;
    M([...history, { role: "user", text: q }]);
    B(tr("Lecture du passage…", "Reading the passage…"));
    try {
      const { focus, evidence, facts } = reviewContext(
        report,
        q,
        point,
        issue,
        history,
        english,
      );
      let result;
      const direct = !point && !issue && directReportAnswer(report, q, english);
      const explain =
        /^(?:explique(?:r)? (?:ce point|le probl[eè]me)|pourquoi (?:la couverture|le fond|ce (?:point|passage))|comment corriger (?:ce point|ce probl[eè]me)|explain this (?:issue|finding)|why is (?:the cover|this flagged))\b/i.test(
          q,
        );
      const askAboutCover =
        focus?.group === "cover" &&
        /(?:3lech|3lach|alech|علاش|لماذا|why|pourquoi)/i.test(q) &&
        /(?:asfer|jaune|yellow|صفرا|صفراء|cover|couverture|garde)/i.test(q);
      if (direct) result = direct.text;
      else if (focus && (explain || askAboutCover)) {
        const f = english ? { ...focus, ...focus.en } : focus;
        result = f.observed + "\n\n" + f.action;
      } else {
        const context = JSON.stringify(
          cloud
            ? facts
            : {
                question: facts.question,
                ...(facts.point ? { point: facts.point } : {}),
                ...(facts.finding ? { finding: facts.finding } : {}),
                previous: facts.previous
                  .slice(-2)
                  .map((m) => ({ ...m, text: m.text.slice(0, 180) })),
                passages: facts.passages
                  .slice(0, 2)
                  .map((p) => ({ ...p, text: p.text.slice(0, 260) })),
                programme: facts.programme,
              },
        );
        result = cloud
          ? (
              await post(
                "report-advice",
                { evidence: context, language: english ? "en" : "fr" },
                false,
                controller.signal,
              )
            ).text
          : await localCompletion(
              adviserInstruction(english ? "en" : "fr"),
              context,
              B,
              controller.signal,
              "",
              {
                maxTokens: 230,
                onText: (value) => {
                  if (!controller.signal.aborted) setPartial(value);
                },
              },
            );
      }
      if (controller.signal.aborted) return;
      const source = direct?.anchor || point || focus?.anchor || evidence[0];
      M([
        ...history,
        { role: "user", text: q },
        {
          role: "assistant",
          text: result,
          anchor: source,
          where: focus?.where,
        },
      ]);
    } catch (err) {
      if (!controller.signal.aborted) {
        T(q);
        M(history);
        E(err.message);
      }
    } finally {
      if (!controller.signal.aborted) {
        B("");
        setPartial("");
      }
      ctl.current = null;
    }
  }
  return (
    <section
      className={"report-adviser" + (open ? " is-open" : "")}
      aria-label={tr("Rapporteur Be Smart", "Be Smart reviewer")}
    >
      {open && !picking && (
        <div className="adviser-conversation">
          <header>
            <MessageCircle size={17} />
            <strong>{tr("Rapporteur Be Smart", "Be Smart reviewer")}</strong>
            <button
              aria-label={tr("Réduire la discussion", "Collapse chat")}
              onClick={() => setOpen(false)}
            >
              <ChevronDown size={16} />
            </button>
          </header>
          <div className="adviser-log" ref={bottom} role="log">
            {messages.map((m, i) => (
              <div key={i} className={"adviser-msg " + m.role}>
                <small>
                  {m.role === "user"
                    ? tr("Vous", "You")
                    : tr("Rapporteur", "Reviewer")}
                </small>
                <p dir="auto">{m.text}</p>
                {m.anchor && (
                  <button
                    disabled={disabled}
                    onClick={() => onLocate(m.anchor, m.where)}
                  >
                    <MapPin size={13} />
                    {tr("Voir dans le rapport", "Show in report")}
                  </button>
                )}
              </div>
            ))}
            {partial && (
              <p className="adviser-stream" dir="auto">
                {partial}
              </p>
            )}
            {busy && (
              <div className="adviser-working">
                <span role="status">{busy}</span>
                <button
                  type="button"
                  onClick={() => {
                    ctl.current?.abort();
                    B("");
                    setPartial("");
                  }}
                  aria-label={tr("Arrêter la réponse", "Stop response")}
                >
                  <Square size={12} />
                  {tr("Arrêter", "Stop")}
                </button>
              </div>
            )}
            {error && <p role="alert">{error}</p>}
          </div>
          {target && (
            <div className="adviser-context">
              <MapPin size={13} />
              <span>{target}</span>
              <button
                onClick={clearPoint}
                title={tr("Détacher le passage", "Detach passage")}
              >
                <X size={12} />
              </button>
            </div>
          )}
        </div>
      )}
      {picking && (
        <p className="adviser-point-hint" role="status">
          {tr(
            "Cliquez sur le passage à discuter.",
            "Click the passage you want to discuss.",
          )}
        </p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(text);
        }}
        className="adviser-compose"
      >
        <button
          type="button"
          disabled={disabled || !!busy}
          aria-pressed={picking}
          onClick={choosePoint}
          title={tr("Pointer un passage", "Point to a passage")}
          aria-label={tr("Pointer un passage", "Point to a passage")}
        >
          <Crosshair size={19} />
        </button>
        <input
          ref={input}
          maxLength={1100}
          value={text}
          onFocus={() => setOpen(true)}
          onChange={(e) => T(e.target.value)}
          aria-label={tr("Question au rapporteur", "Ask the reviewer")}
          placeholder={tr("Demander au rapporteur…", "Ask about your report…")}
        />
        <Voice
          compact
          english={english}
          cloud={cloud}
          onState={V}
          disabled={disabled || !!busy || !report}
          onText={(s) => {
            setOpen(true);
            ask([text, s].filter(Boolean).join(" "));
          }}
        />
        <button
          className="adviser-send"
          type="submit"
          aria-label={tr("Envoyer la question", "Send question")}
          disabled={
            !report || disabled || !text.trim() || !!busy || voice !== "idle"
          }
        >
          <ArrowUp size={18} />
        </button>
      </form>
    </section>
  );
}
