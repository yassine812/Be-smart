"use client";
import { useRef, useState, useEffect } from "react";
import { Mic, Square } from "lucide-react";
import { post } from "../lib/client";
import { speechLanguages } from "../lib/languages";
export default function Voice({
  onText,
  onInterim,
  onState,
  cloud,
  disabled,
  lang,
  setLang,
  english,
}) {
  const [phase, P] = useState("idle"),
    [detail, D] = useState(""),
    [error, E] = useState("");
  const alive = useRef(true),
    active = useRef(false),
    stop = useRef(null),
    callbacks = useRef(null);
  callbacks.current = { onText, onInterim, onState };
  function status(next, message = "") {
    if (!alive.current) return;
    P(next);
    D(message);
    callbacks.current.onState(next);
  }
  function finish() {
    stop.current = null;
    active.current = false;
    if (alive.current) {
      callbacks.current.onInterim("");
      status("idle");
    }
  }
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stop.current?.();
    };
  }, []);
  async function record() {
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const recorder = new MediaRecorder(stream),
        chunks = [];
      recorder.ondataavailable = (e) => chunks.push(e.data);
      stop.current = () => {
        if (recorder.state === "recording") recorder.stop();
      };
      const timer = setTimeout(() => stop.current?.(), 90000);
      recorder.onstop = async () => {
        clearTimeout(timer);
        stream.getTracks().forEach((t) => t.stop());
        stop.current = null;
        if (!alive.current) return;
        status(
          "transcribing",
          english ? "Transcribing your voice…" : "Transcription de votre voix…",
        );
        try {
          const audio = new Blob(chunks, { type: recorder.mimeType });
          const text = cloud
            ? (await post("transcribe", { audio, language: lang })).text
            : await (
                await import("../lib/local-asr")
              ).transcribe(audio, lang, (s) => status("transcribing", s));
          if (!text?.trim())
            throw Error(
              english
                ? "No speech recognised. Try again or type your answer."
                : "Aucune parole reconnue. Réessayez ou saisissez le texte.",
            );
          if (alive.current) callbacks.current.onText(text.trim());
        } catch (e) {
          if (alive.current)
            E(
              e.message ||
                (english
                  ? "Transcription failed."
                  : "La transcription a échoué."),
            );
        } finally {
          finish();
        }
      };
      recorder.start();
      status(
        "listening",
        english
          ? "Recording · up to 90 seconds"
          : "Enregistrement · 90 secondes maximum",
      );
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      if (alive.current)
        E(
          english
            ? "Check your microphone connection and browser permissions."
            : "Vérifiez que le micro est connecté et autorisé dans votre navigateur.",
        );
      finish();
    }
  }
  async function start(local = false) {
    if (stop.current) {
      stop.current();
      return;
    }
    if (active.current || disabled) return;
    active.current = true;
    E("");
    status(
      "requesting",
      english ? "Opening microphone…" : "Ouverture du micro…",
    );
    const Engine = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Engine || cloud || local) {
      await record();
      return;
    }
    let rec,
      timer,
      confirmed = "",
      heard = "";
    try {
      rec = new Engine();
      rec.lang = lang;
      rec.continuous = true;
      rec.interimResults = true;
      rec.onstart = () =>
        status(
          "listening",
          english ? "Dictate your answer" : "Dictez votre réponse",
        );
      rec.onresult = (e) => {
        if (!alive.current) return;
        const results = Array.from(e.results);
        heard = results
          .map((r) => r[0].transcript.trim())
          .filter(Boolean)
          .join(" ");
        confirmed = results
          .filter((r) => r.isFinal)
          .map((r) => r[0].transcript.trim())
          .filter(Boolean)
          .join(" ");
        callbacks.current.onInterim(heard);
      };
      rec.onerror = (e) => {
        if (alive.current)
          E(
            e.error === "not-allowed"
              ? english
                ? "Allow microphone access in your browser."
                : "Autorisez le micro dans votre navigateur."
              : english
                ? "Browser dictation is unavailable. Try on-device dictation."
                : "La dictée du navigateur est indisponible. Essayez le mode local.",
          );
      };
      rec.onend = () => {
        clearTimeout(timer);
        if (alive.current && (heard || confirmed))
          callbacks.current.onText(heard || confirmed);
        finish();
      };
      rec.start();
      stop.current = () => rec.stop();
      timer = setTimeout(() => stop.current?.(), 90000);
    } catch {
      clearTimeout(timer);
      E(
        english
          ? "Microphone unavailable. Try on-device dictation."
          : "Le micro est indisponible. Essayez le mode local.",
      );
      finish();
    }
  }
  return (
    <div className="voice">
      <div className="line wrap">
        <button
          className={
            "outline compact " + (phase === "listening" ? "recording" : "")
          }
          type="button"
          disabled={disabled || ["requesting", "transcribing"].includes(phase)}
          onClick={() => start()}
        >
          {phase === "listening" ? <Square /> : <Mic />}
          {phase === "listening"
            ? english
              ? "Finish dictation"
              : "Terminer la dictée"
            : english
              ? "Dictate my answer"
              : "Dicter ma réponse"}
        </button>
        <select
          aria-label={english ? "Dictation language" : "Langue de dictée"}
          value={lang}
          onChange={(e) => setLang(e.target.value)}
          disabled={disabled || phase !== "idle"}
        >
          {Object.entries(speechLanguages).map(([value, language]) => (
            <option key={value} value={value}>
              {language.label}
            </option>
          ))}
        </select>
      </div>
      {detail && <small role="status">{detail}</small>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <details>
        <summary>
          {english ? "Transcription options" : "Options de transcription"}
        </summary>
        <small>
          {cloud
            ? english
              ? "The recording is sent to Groq for transcription."
              : "L’enregistrement est envoyé au service de transcription Groq."
            : english
              ? "Browser dictation depends on your browser. On-device dictation downloads the Whisper model (about 150 MB) the first time you use it."
              : "La dictée native dépend de votre navigateur. Le mode local utilise Whisper sur cet appareil et télécharge environ 150 Mo au premier usage."}
        </small>
        {!cloud && (
          <button
            type="button"
            className="textbtn"
            onClick={() => start(true)}
            disabled={disabled || phase !== "idle"}
          >
            {english
              ? "Use on-device dictation"
              : "Utiliser le micro en mode local"}
          </button>
        )}
      </details>
    </div>
  );
}
