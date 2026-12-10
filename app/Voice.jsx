"use client";
import { useRef, useState, useEffect } from "react";
import { Mic, Square, AudioLines } from "lucide-react";
import { post } from "../lib/client";
export default function Voice({ onText, cloud }) {
  const [state, setState] = useState(""),
    [err, setErr] = useState(""),
    [mode, setMode] = useState("ar-TN");
  const stop = useRef(null),
    alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stop.current?.();
    };
  }, []);
  async function start() {
    if (stop.current) {
      stop.current();
      return;
    }
    setErr("");
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR && !cloud) {
      const rec = new SR();
      rec.lang = mode;
      rec.continuous = true;
      rec.interimResults = false;
      rec.onresult = (e) => {
        if (!alive.current) return;
        let out = "";
        for (let i = e.resultIndex; i < e.results.length; i++)
          if (e.results[i].isFinal) out += " " + e.results[i][0].transcript;
        if (out.trim()) onText(out.trim());
      };
      rec.onerror = (e) => {
        if (alive.current)
          setErr(
            e.error === "not-allowed"
              ? "Autorisez l’accès au micro dans votre navigateur."
              : "La dictée du navigateur est indisponible. Utilisez l’enregistrement local ci-dessous.",
          );
      };
      rec.onend = () => {
        stop.current = null;
        if (alive.current) setState("");
      };
      try {
        rec.start();
        stop.current = () => rec.stop();
        setState("Écoute en cours");
      } catch {
        setErr("Le micro est indisponible.");
      }
    } else await record();
  }
  async function record() {
    if (stop.current) return;
    setErr("");
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const recorder = new MediaRecorder(stream);
      const chunks = [];
      recorder.ondataavailable = (e) => chunks.push(e.data);
      const timer = setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 90000);
      stop.current = () => {
        if (recorder.state === "recording") recorder.stop();
      };
      recorder.onstop = async () => {
        clearTimeout(timer);
        stream.getTracks().forEach((t) => t.stop());
        stop.current = null;
        if (!alive.current) return;
        setState("Transcription en cours…");
        try {
          const blob = new Blob(chunks, { type: recorder.mimeType });
          let result;
          if (cloud) result = (await post("transcribe", { audio: blob })).text;
          else {
            const { transcribe } = await import("../lib/local-asr");
            result = await transcribe(
              blob,
              mode,
              (s) => alive.current && setState(s),
            );
          }
          if (!result?.trim()) throw Error("Aucune parole reconnue.");
          if (alive.current) onText(result.trim());
        } catch {
          if (alive.current)
            setErr(
              "Transcription indisponible. Vérifiez votre connexion pour charger le modèle ou utilisez la saisie.",
            );
        } finally {
          if (alive.current) setState("");
        }
      };
      recorder.start();
      setState("Enregistrement · 90 s maximum");
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      setErr(
        "Le micro nécessite une connexion sécurisée et l’autorisation du navigateur.",
      );
      setState("");
    }
  }
  return (
    <div className="voice">
      <div className="line wrap">
        <button
          type="button"
          className={"outline compact " + (stop.current ? "recording" : "")}
          disabled={!!state && !stop.current}
          onClick={start}
        >
          {stop.current ? <Square /> : <Mic />}
          {stop.current ? "Terminer la dictée" : "Dicter mes idées"}
        </button>
        <select
          aria-label="Langue de dictée"
          className="smallselect"
          value={mode}
          disabled={!!state}
          onChange={(e) => setMode(e.target.value)}
        >
          <option value="ar-TN">Derja tunisienne</option>
          <option value="fr-FR">Français</option>
        </select>
      </div>
      <small>
        {cloud
          ? "La transcription en ligne envoie l’enregistrement à Groq. "
          : "La dictée native dépend du service vocal du navigateur. "}
        Relisez les noms et les termes techniques.
      </small>
      {state && (
        <p role="status">
          <AudioLines size={16} /> {state}
        </p>
      )}
      {err && <p role="alert">{err}</p>}
      {!cloud && (
        <details>
          <summary>Autre mode de dictée</summary>
          <p>
            Le modèle multilingue Whisper traite l’audio sur cet appareil. Le
            premier chargement télécharge environ 150 Mo.
          </p>
          <button
            type="button"
            className="outline compact"
            onClick={record}
            disabled={!!state}
          >
            <Mic />
            Enregistrer en local
          </button>
        </details>
      )}
    </div>
  );
}
