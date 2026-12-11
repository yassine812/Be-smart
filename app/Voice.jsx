"use client";
import { useRef, useState, useEffect } from "react";
import { Mic, Square } from "lucide-react";
import { post } from "../lib/client";

export default function Voice({
  onText,
  onState,
  cloud,
  disabled,
  english,
  compact = false,
}) {
  const [phase, setPhase] = useState("idle");
  const [detail, setDetail] = useState("");
  const [error, setError] = useState("");
  const session = useRef(null);
  const callbacks = useRef(null);
  callbacks.current = { onText, onState };
  const t = (fr, en) => (english ? en : fr);

  useEffect(
    () => () => {
      const active = session.current;
      session.current = null;
      active?.abort();
    },
    [],
  );

  async function start() {
    if (session.current || disabled) return;
    let recorder, stream, timer;
    const controller = new AbortController();
    function release() {
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    }
    const run = {
      stop() {
        if (recorder?.state === "recording") recorder.stop();
      },
      abort() {
        controller.abort();
        run.stop();
        release();
      },
    };
    session.current = run;
    const current = () => session.current === run && !controller.signal.aborted;
    function status(p, message = "") {
      if (!current()) return;
      setPhase(p);
      setDetail(message);
      callbacks.current.onState(p);
    }
    function finish(message = "") {
      if (!current()) return;
      setError(message);
      status("idle");
      session.current = null;
    }
    setError("");
    status("requesting", t("Ouverture du micro…", "Opening microphone…"));
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!current()) {
        release();
        return;
      }
      recorder = new MediaRecorder(stream);
      const chunks = [];
      recorder.ondataavailable = ({ data }) => {
        if (data.size) chunks.push(data);
      };
      recorder.onerror = () => {
        release();
        finish(t("La dictée a été interrompue.", "Recording was interrupted."));
      };
      recorder.onstop = async () => {
        release();
        if (!current()) return;
        status(
          "transcribing",
          t("Transcription de ta réponse…", "Transcribing your answer…"),
        );
        try {
          const audio = new Blob(chunks, {
            type: recorder.mimeType || chunks[0]?.type,
          });
          const text = (
            cloud
              ? (await post("transcribe", { audio }, false, controller.signal))
                  .text
              : await (
                  await import("../lib/local-asr")
                ).transcribe(
                  audio,
                  (message) => status("transcribing", message),
                  controller.signal,
                  english,
                )
          ).trim();
          if (!text)
            throw Error(
              t(
                "Aucune parole reconnue. Tu peux réessayer.",
                "No speech was recognised. Try again.",
              ),
            );
          if (!current()) return;
          finish();
          callbacks.current.onText(text);
        } catch (e) {
          finish(
            e.message ||
              t("La transcription a échoué.", "Transcription failed."),
          );
        }
      };
      recorder.start();
      timer = setTimeout(run.stop, 90000);
      status(
        "listening",
        t("À ton écoute · 90 secondes maximum", "Listening · up to 90 seconds"),
      );
    } catch {
      release();
      finish(
        t(
          "Vérifie que ton navigateur a accès au micro.",
          "Check that your browser has microphone access.",
        ),
      );
    }
  }
  return (
    <div className={"voice" + (compact ? " voice-icon-only" : "")}>
      <button
        title={
          phase === "listening"
            ? t("Terminer la dictée", "Finish dictation")
            : t("Dicter ma réponse", "Dictate my answer")
        }
        aria-label={
          phase === "listening"
            ? t("Terminer la dictée", "Finish dictation")
            : t("Dicter ma réponse", "Dictate my answer")
        }
        type="button"
        className={
          "outline compact " + (phase === "listening" ? "recording" : "")
        }
        disabled={
          disabled || phase === "requesting" || phase === "transcribing"
        }
        onClick={() =>
          phase === "listening" ? session.current?.stop() : start()
        }
      >
        {phase === "listening" ? <Square /> : <Mic />}
        {!compact &&
          (phase === "listening"
            ? t("Terminer la dictée", "Finish dictation")
            : t("Dicter ma réponse", "Dictate my answer"))}
      </button>
      {detail && <small role="status">{detail}</small>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
