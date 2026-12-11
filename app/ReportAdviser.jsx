"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Square,
  Crosshair,
  Paperclip,
  BookOpen,
  X,
  MapPin,
  Pin,
  ChevronDown,
} from "lucide-react";
import Voice from "./Voice";
import BibliographyDraft from "./BibliographyDraft";
import GuideSource from "./GuideSource";
import { prepareImage, reviewImage } from "../lib/reviewer-images";
import { post, localCompletion } from "../lib/client";
import { reviewContext, adviserInstruction } from "../lib/report-adviser";

import {
  reportRequest,
  rewriteScope,
  draftRevision,
  revisionGuidance,
  pageEvidence,
  pageReviewReply,
} from "../lib/report-actions";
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
  readPage,
  onApply,
  onReference,
}) {
  const [text, T] = useState(""),
    [messages, M] = useState([]),
    [busy, B] = useState(""),
    [error, E] = useState(""),
    [partial, setPartial] = useState(""),
    [voice, V] = useState("idle");
  const [attachments, setAttachments] = useState([]),
    [preparing, setPreparing] = useState(false);
  const attachBusy = useRef(false),
    fileInput = useRef(null),
    lastImages = useRef(null);
  const ctl = useRef(null),
    bottom = useRef(null),
    input = useRef(null);
  const tr = (fr, en) => (english ? en : fr);
  useEffect(() => () => ctl.current?.abort(), []);
  useEffect(() => {
    if (open && !picking && bottom.current)
      bottom.current.scrollTop = bottom.current.scrollHeight;
  }, [open, messages, busy, picking, partial]);
  const pageLabel = point?.page
    ? tr("Page ", "Page ") + point.page + tr(" épinglée", " pinned")
    : issue?.anchor?.page
      ? "Page " + issue.anchor.page
      : "";
  const target = point
    ? point.text || pageLabel
    : (english && issue?.en?.title) || issue?.title;
  async function attach(files) {
    if (attachBusy.current || ctl.current || disabled) return;
    setOpen(true);
    E("");
    const list = Array.from(files);
    if (list.length + attachments.length > 2) {
      E(
        tr(
          "Joignez deux images au maximum par message.",
          "Attach up to two images per message.",
        ),
      );
      return;
    }
    attachBusy.current = true;
    setPreparing(true);
    try {
      const items = await Promise.all(
        list.map((f) => prepareImage(f, english)),
      );
      setAttachments((a) => [...a, ...items]);
    } catch (err) {
      E(err.message);
    } finally {
      attachBusy.current = false;
      setPreparing(false);
    }
  }
  async function ask(raw, useAttachments = true) {
    const attached = useAttachments ? attachments : [];
    const q =
      raw.trim() ||
      (attached.length
        ? tr(
            "Que montre cette image et que devrais-je vérifier ?",
            "What does this image show and what should I check?",
          )
        : "");
    if (attachBusy.current) return;
    if (!q || disabled || ctl.current || !report) return;
    const controller = new AbortController();
    ctl.current = controller;
    setPartial("");
    setOpen(true);
    T("");
    E("");
    const history = messages;
    const userTurn = {
      role: "user",
      text: q,
      images: attached.map(({ name, thumb, id }) => ({ name, thumb, id })),
    };
    M([...history, userTurn]);
    if (attached.length) setAttachments([]);
    B(tr("Lecture du passage…", "Reading the passage…"));
    try {
      const last = history.filter((m) => m.role === "assistant").at(-1);
      const previousImages = lastImages.current;
      const refersToImage =
        previousImages &&
        last?.visual &&
        /(?:image|capture|photo|diagram|sch[eé]ma|screenshot|fl[eè]che|arrow|couleur|color|cette figure)/i.test(
          q,
        );
      if (attached.length || refersToImage) {
        const files = attached.length ? attached : previousImages.files;
        const readings = [];
        for (const [i, file] of files.entries()) {
          readings.push(
            await reviewImage(
              file,
              q,
              report,
              english,
              B,
              controller.signal,
              attached.length
                ? undefined
                : previousImages.readings[i]?.transcript,
              point,
            ),
          );
        }
        controller.signal.throwIfAborted();
        lastImages.current = { files, readings };
        const one = readings.length === 1 ? readings[0] : {};
        M([
          ...history,
          userTurn,
          {
            ...one,
            role: "assistant",
            visual: true,
            version: report.version,
            text: readings
              .map((r, i) =>
                readings.length === 1 ? r.text : files[i].name + "\n" + r.text,
              )
              .join("\n\n"),
            transcripts: readings
              .filter((r) => r.transcript && r.text !== r.transcript)
              .map((r) => r.transcript),
            sources: readings.flatMap((r) => r.sources || []),
          },
        ]);
        return;
      }
      const agree =
        /^(?:(?:oui|ok|yes)[ ,]+)?(?:applique(?:r)?(?:[ -]la|[ -]le| ça| la correction| cette version)?|apply(?: it| this)?|valide(?: cette version)?|طبّق|طبق)[.! ]*$/i.test(
          q,
        );
      if (
        agree &&
        last?.issueId &&
        !last.applied &&
        last.version === report.version &&
        (!issue ||
          issue.id === last.issueId ||
          last.issueId === "revision-range")
      ) {
        const applied = await applyMessage(last, history.lastIndexOf(last));
        if (applied)
          M((rows) => [
            ...rows,
            {
              role: "assistant",
              text: tr(
                "La correction est enregistrée. Tu peux continuer la relecture.",
                "The correction has been saved. You can continue reviewing.",
              ),
            },
          ]);
        return;
      }
      let context;
      const getContext = () =>
        (context ??= reviewContext(report, q, point, issue, history, english));
      let reply = reportRequest(
        report,
        q,
        point,
        issue,
        history,
        english,
        getContext,
      );
      if (reply?.issueId && reply.issueId !== issue?.id)
        onReference?.(report.issues.find((i) => i.id === reply.issueId));
      if (reply?.rewrite) {
        const previous = history
          .filter((m) => m.scope && m.version === report.version)
          .at(-1);
        const contextId = JSON.stringify([
          point?.paragraph,
          point?.page,
          point?.text,
          issue?.id,
        ]);
        const followUp =
          previous &&
          previous.contextId === contextId &&
          !/page|chapitre|section|partie|introduction|conclusion/i.test(q);
        const scope = followUp
          ? {
              ...previous.scope,
              rows: previous.scope.rows.map((row) => ({
                ...row,
                draft: previous.changes.find(
                  (c) => c.paragraph === row.paragraph,
                )?.to,
              })),
            }
          : await rewriteScope(report, q, point, issue, readPage, english);
        scope.guidance = revisionGuidance(report, scope);
        const changes = await draftRevision(
          scope,
          q,
          english,
          async (system, prompt, signal) => {
            if (cloud)
              return (
                await post(
                  "report-advice",
                  {
                    purpose: "revision",
                    evidence: prompt,
                    language: english ? "en" : "fr",
                  },
                  false,
                  signal,
                )
              ).text;
            return localCompletion(system, prompt, B, signal, "", {
              maxTokens: Math.max(
                260,
                Math.min(1600, Math.ceil(prompt.length * 0.7)),
              ),
            });
          },
          B,
          controller.signal,
        );
        reply = {
          text: changes.length
            ? tr("Voici ma proposition pour ", "Here is my draft for ") +
              scope.label +
              "."
            : tr(
                "Ce passage est déjà identique à la proposition.",
                "The passage already matches the draft.",
              ),
          scope,
          contextId,
          changes,
          anchor: scope.rows[0],
          issueId: changes.length ? "revision-range" : undefined,
        };
      }
      let scoped, scopedPoint;
      if (
        !reply &&
        point?.page &&
        !issue &&
        !/\b(?:rapport entier|tout le rapport|whole report|chapitre|chapter|section)\b/i.test(
          q,
        )
      ) {
        const page = Number(q.match(/\bpage\s*(\d+)/i)?.[1]) || point.page;
        const visible = pageEvidence(report, await readPage(page), page);
        const anchor = page === point.page ? point : { page };
        scopedPoint = anchor;
        reply = pageReviewReply(visible, q, page, english);
        if (!reply) {
          scoped = reviewContext(visible, q, anchor, null, history, english);
          if (!scoped.facts.passages.length)
            scoped.facts.passages = visible.passages
              .slice(0, 4)
              .map((p) => ({ page, text: p.text.slice(0, 350) }));
        } else if (reply.issueId)
          onReference?.(report.issues.find((i) => i.id === reply.issueId));
      }
      if (!reply) {
        const { focus, evidence, facts } = scoped || getContext();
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
        const result = cloud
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
        reply = {
          text: result,
          anchor: scopedPoint || point || focus?.anchor || evidence[0],
          where: focus?.where,
        };
      }
      if (controller.signal.aborted) return;
      M([
        ...history,
        userTurn,
        { role: "assistant", ...reply, version: report.version },
      ]);
    } catch (err) {
      if (!controller.signal.aborted) {
        M([...history, userTurn, { role: "assistant", text: err.message }]);
      }
    } finally {
      if (!controller.signal.aborted) {
        B("");
        setPartial("");
      }
      ctl.current = null;
    }
  }
  async function applyMessage(m, index) {
    const finding =
      m.issueId === "revision-range"
        ? { id: m.issueId }
        : report?.issues.find((f) => f.id === m.issueId);
    if (
      !finding ||
      (finding.input && !(m.answer ?? finding.suggestion ?? "").trim())
    )
      return false;
    const ok = await onApply(finding, {
      version: m.version,
      changes: m.changes,
      answer: m.answer ?? finding.suggestion ?? "",
    });
    if (ok)
      M((list) =>
        list.map((row, i) => (i === index ? { ...row, applied: true } : row)),
      );
    return ok;
  }
  return (
    <section
      className={"report-adviser" + (open ? " is-open" : "")}
      aria-label={tr("Rapporteur Be Smart", "Be Smart reviewer")}
      onDragOver={(e) => {
        if (Array.from(e.dataTransfer.types).includes("Files"))
          e.preventDefault();
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files.length) {
          e.preventDefault();
          attach(e.dataTransfer.files);
        }
      }}
      onPaste={(e) => {
        const files = Array.from(e.clipboardData.files);
        if (files.length) {
          e.preventDefault();
          attach(files);
        }
      }}
    >
      {open && !picking && (
        <div className="adviser-conversation">
          <header>
            <img className="reviewer-avatar" src="/coach-avatar.webp" alt="" />

            <strong>{tr("Rapporteur Be Smart", "Be Smart reviewer")}</strong>
            <button
              aria-label={tr("Réduire la discussion", "Collapse chat")}
              onClick={() => setOpen(false)}
            >
              <ChevronDown size={16} />
            </button>
          </header>
          {!messages.length && !busy && (
            <button
              className="adviser-jury"
              type="button"
              disabled={disabled}
              onClick={() =>
                ask(
                  tr(
                    "Quels sont les critères du jury ?",
                    "What are the jury criteria?",
                  ),
                  false,
                )
              }
            >
              <BookOpen size={14} />
              {tr(
                "Quels sont les critères du jury ?",
                "What are the jury criteria?",
              )}
            </button>
          )}
          <div className="adviser-log" ref={bottom} role="log">
            {messages.map((m, i) => (
              <div key={i} className={"adviser-msg " + m.role}>
                <small>
                  {m.role === "user"
                    ? tr("Vous", "You")
                    : tr("Rapporteur", "Reviewer")}
                </small>
                {!!m.images?.length && (
                  <div className="reviewer-thumbs">
                    {m.images.map((a) => (
                      <img key={a.id} src={a.thumb} alt={a.name} />
                    ))}
                  </div>
                )}
                <p dir="auto">{m.text}</p>
                {!!m.transcripts?.length && (
                  <details className="reviewer-transcript">
                    <summary>
                      {tr(
                        "Texte lu dans la capture",
                        "Text read from the image",
                      )}
                    </summary>
                    <p dir="auto">{m.transcripts.join("\n\n")}</p>
                  </details>
                )}
                {m.sources?.map((src, i) =>
                  src.guide ? (
                    <GuideSource
                      key={i}
                      url={src.url}
                      reference={src.reference}
                      english={english}
                    >
                      {src.label}
                    </GuideSource>
                  ) : (
                    <a key={i} href={src.url} target="_blank" rel="noreferrer">
                      {src.label}
                    </a>
                  ),
                )}
                {!!m.scope?.protectedCount && (
                  <small>
                    {tr(
                      "Passages à mise en forme complexe conservés · ",
                      "Protected formatted passages kept · ",
                    )}
                    {m.scope.protectedCount}
                  </small>
                )}
                {m.changes?.length > 0 && (
                  <details className="adviser-preview" open>
                    <summary>
                      {tr("Version proposée", "Proposed version")} ·{" "}
                      {m.changes.length}
                    </summary>
                    {m.changes.map((c) => {
                      const page =
                        report?.version === m.version &&
                        report.passages?.find(
                          (p) => p.paragraph === c.paragraph,
                        )?.page;
                      return (
                        <div key={c.paragraph}>
                          <small>
                            {page
                              ? "Page " + page
                              : tr("Passage proposé", "Proposed passage")}
                          </small>
                          <p>{c.to}</p>
                        </div>
                      );
                    })}
                  </details>
                )}
                {m.issueId &&
                  (() => {
                    const finding = report?.issues.find(
                        (f) => f.id === m.issueId,
                      ),
                      eligible = m.issueId === "revision-range" || finding?.fix;
                    if (m.applied)
                      return (
                        <div className="adviser-done">
                          <strong className="adviser-applied">
                            {tr("Correction appliquée", "Correction applied")}
                          </strong>
                          {i === messages.length - 1 &&
                            !!report?.issues.length && (
                              <button
                                type="button"
                                disabled={disabled || !!busy}
                                onClick={() =>
                                  ask(
                                    tr(
                                      "Prochaine priorité",
                                      "What should I correct first?",
                                    ),
                                  )
                                }
                              >
                                {tr("Prochaine correction", "Next correction")}
                              </button>
                            )}
                        </div>
                      );
                    if (!eligible) return null;
                    return (
                      <div className="adviser-action">
                        {finding?.bibliography && (
                          <BibliographyDraft
                            draft={finding.bibliography}
                            value={m.answer ?? finding.suggestion ?? ""}
                            onChange={(value) =>
                              M((rows) =>
                                rows.map((r, j) =>
                                  i === j ? { ...r, answer: value } : r,
                                ),
                              )
                            }
                            english={english}
                            disabled={
                              disabled ||
                              !!busy ||
                              m.version !== report?.version
                            }
                            onLocate={onLocate}
                          />
                        )}
                        {finding?.input && !finding.bibliography && (
                          <textarea
                            aria-label={tr(
                              "Texte de la correction",
                              "Correction text",
                            )}
                            value={m.answer ?? finding.suggestion ?? ""}
                            onChange={(e) =>
                              M((rows) =>
                                rows.map((r, j) =>
                                  j === i
                                    ? { ...r, answer: e.target.value }
                                    : r,
                                ),
                              )
                            }
                          />
                        )}
                        <button
                          type="button"
                          disabled={
                            disabled ||
                            m.version !== report?.version ||
                            !!busy ||
                            (finding?.input &&
                              !(m.answer ?? finding.suggestion ?? "").trim())
                          }
                          onClick={() => applyMessage(m, i)}
                        >
                          {tr("Appliquer au rapport", "Apply to report")}
                        </button>
                      </div>
                    );
                  })()}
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
        </div>
      )}
      {target && (
        <div className="adviser-context">
          {pageLabel ? <Pin size={15} /> : <MapPin size={15} />}
          {pageLabel && <strong role="status">{pageLabel}</strong>}
          {(!point || !pageLabel || point.text) && <span>{target}</span>}
          <button
            onClick={clearPoint}
            title={tr("Retirer l’épingle", "Remove pin")}
          >
            <X size={12} />
          </button>
        </div>
      )}

      {open && target && !busy && !picking && (
        <div className="adviser-shortcuts">
          {issue && (
            <button
              type="button"
              disabled={disabled}
              onClick={() =>
                ask(tr("Explique ce point", "Explain this finding"), false)
              }
            >
              {tr("Examiner la correction", "Review correction")}
            </button>
          )}
          {point?.text && (
            <button
              type="button"
              disabled={disabled}
              onClick={() =>
                ask(tr("Reformule ce passage", "Rewrite this passage"), false)
              }
            >
              {tr("Réécrire le passage", "Rewrite passage")}
            </button>
          )}
          {point?.page && (
            <button
              type="button"
              disabled={disabled}
              onClick={() =>
                ask(
                  tr("Régénère la page ", "Rewrite page ") + point.page,
                  false,
                )
              }
            >
              {tr("Réécrire la page", "Rewrite page")}
            </button>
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
      {!!attachments.length && (
        <div className="reviewer-attachments">
          {attachments.map((a) => (
            <span key={a.id}>
              <img src={a.thumb} alt="" />
              <span>{a.name}</span>
              <button
                type="button"
                aria-label={tr("Retirer ", "Remove ") + a.name}
                onClick={() =>
                  setAttachments((items) => items.filter((i) => i.id !== a.id))
                }
              >
                <X size={14} />
              </button>
            </span>
          ))}
        </div>
      )}
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        multiple
        ref={fileInput}
        aria-label={tr("Images à joindre", "Images to attach")}
        onChange={(e) => {
          attach(e.target.files);
          e.target.value = "";
        }}
      />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(text);
        }}
        className="adviser-compose"
      >
        {!open && (
          <button
            className="reviewer-avatar-button"
            type="button"
            aria-label={tr(
              "Ouvrir le rapporteur Be Smart",
              "Open Be Smart reviewer",
            )}
            onClick={() => setOpen(true)}
          >
            <img className="reviewer-avatar" src="/coach-avatar.webp" alt="" />
          </button>
        )}
        <button
          type="button"
          title={tr(
            "Joindre une image ou coller une capture",
            "Attach an image or paste a screenshot",
          )}
          aria-label={tr("Joindre une image", "Attach an image")}
          disabled={disabled || !!busy || preparing}
          onClick={() => fileInput.current?.click()}
        >
          <Paperclip size={18} />
        </button>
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
            !report ||
            disabled ||
            (!text.trim() && !attachments.length) ||
            preparing ||
            !!busy ||
            voice !== "idle"
          }
        >
          <ArrowUp size={18} />
        </button>
      </form>
    </section>
  );
}
