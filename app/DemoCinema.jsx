"use client";

import { interfaceText } from "../lib/interface-copy";
import { projectModules } from "./project-modules";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Captions,
  ChevronRight,
  Clapperboard,
  Play,
  RotateCcw,
  X,
} from "lucide-react";
import "./demo-cinema.css";

const captionNames = { fr: "Français", en: "English", "ar-TN": "تونسي" };
const videos = [
  {
    id: "tour",
    art: "folder",
    duration: 48,
    page: "atelier",
    title: ["Découvrir Be Smart", "Discover Be Smart"],
    action: ["Commencer mon PFE", "Start my project"],
    chapters: [
      [0, "Bienvenue", "Welcome"],
      [8.26, "Studio", "Studio"],
      [20.3, "Guides", "Guides"],
      [28.18, "Relecture", "Review"],
      [39.3, "Soutenance", "Defence"],
    ],
  },
  {
    id: "report",
    art: "report",
    duration: 54,
    page: "atelier",
    format: "report",
    title: ["Le rapport en derja", "Report help in Tunisian Arabic"],
    action: ["Tester sur mon rapport", "Try with my report"],
    chapters: [
      [0, "Le dépôt", "Deadline"],
      [10.68, "Guide", "Guide"],
      [13.98, "Titres", "Headings"],
      [21.04, "À la voix", "Voice"],
      [29.1, "Mise en page", "Layout"],
      [32.58, "Rédaction", "Writing"],
    ],
  },
  {
    id: "slides",
    art: "slides",
    duration: 45,
    page: "atelier",
    format: "slides",
    title: ["Préparer une soutenance", "Prepare a defence"],
    action: ["Ouvrir une présentation", "Open a presentation"],
    chapters: [
      [0, "Import", "Import"],
      [9.72, "Diagnostic", "Review"],
      [15.79, "Plan", "Outline"],
      [28.72, "Notes", "Notes"],
      [32.29, "Répétition", "Rehearsal"],
      [39.95, "Export", "Export"],
    ],
  },
  {
    id: "ai",
    art: "ai",
    duration: 38,
    page: "detection-ia",
    title: ["Détection IA", "AI detection"],
    action: ["Analyser mon texte", "Analyse my text"],
    chapters: [
      [0, "Détection IA", "AI detection"],
      [3.22, "Import", "Import"],
      [10.02, "Analyse", "Analysis"],
      [19.44, "Limites", "Limits"],
      [23.58, "Indices", "Patterns"],
      [28.33, "Relecture", "Review"],
    ],
  },
  {
    id: "studio",
    art: "mic",
    duration: 52,
    page: "studio",
    title: ["Dicter son projet au studio", "Dictate your project"],
    action: ["Ouvrir le studio", "Open the studio"],
    chapters: [
      [0, "Studio", "Studio"],
      [7.57, "Dictée", "Dictation"],
      [16.7, "Parcours", "Programme"],
      [26.98, "Plan", "Outline"],
      [40.01, "Chapitres", "Chapters"],
    ],
  },
  {
    id: "sim",
    art: "links",
    duration: 41,
    page: "plagiat",
    title: ["Vérifier ses citations", "Check citations"],
    action: ["Comparer un passage", "Check a passage"],
    chapters: [
      [0, "Passage", "Text"],
      [8.97, "Sources", "Sources"],
      [16.09, "Comparaison", "Compare"],
      [22.77, "Résultats", "Results"],
      [29.52, "Citation", "Citation"],
    ],
  },
  {
    id: "rewrite",
    art: "write",
    duration: 36,
    page: "humanizer",
    title: ["Reformuler un passage", "Rephrase a passage"],
    action: ["Reformuler un texte", "Edit a passage"],
    chapters: [
      [0, "Passage", "Text"],
      [8.98, "Destination", "Audience"],
      [15.54, "Révision", "Revision"],
      [19.16, "Avant / après", "Before / after"],
      [29.48, "Validation", "Approval"],
    ],
  },
];
const clock = (seconds) =>
  Math.floor(seconds / 60) +
  ":" +
  String(Math.floor(seconds % 60)).padStart(2, "0");

export function DemoButton({ id, open, t }) {
  const video = videos.find((item) => item.id === id);
  return (
    <button
      type="button"
      className="bs-demo-link"
      aria-label={t("Voir la démo")}
      aria-haspopup="dialog"
      onClick={() => open(id)}
    >
      <span>
        <Play fill="currentColor" />
      </span>
      <span className="demo-long">{t("Voir la démo")}</span>
      <span className="demo-short">{t("Démo")}</span>
      <time>{clock(video.duration)}</time>
    </button>
  );
}

export function DemoGallery({ open, language }) {
  const lang = language === "en" ? 1 : 0;
  const main = projectModules.map((module) =>
    videos.find((v) => v.id === module.id),
  );
  const tutorials = videos.filter((v) => !main.includes(v));
  return (
    <section id="demo" className="bs-demobg" aria-labelledby="bs-demo-title">
      <div className="bs-wrap">
        <div className="bs-overline">
          <Clapperboard />
          {lang ? "Video guides" : "Démos vidéo"}
        </div>
        <h2 id="bs-demo-title">
          Be Smart <em>{lang ? "in action." : "en action."}</em>
        </h2>
        <div className="cinema-library">
          {main.map(({ id, duration }, i) => (
            <button
              key={id}
              className="cinema-feature"
              type="button"
              onClick={() => open(id)}
              aria-haspopup="dialog"
            >
              <img
                src={"/demos/" + id + ".webp"}
                width="1280"
                height="720"
                alt=""
                loading="lazy"
              />
              <span className="cinema-feature-caption">
                <span className="cinema-play">
                  <Play fill="currentColor" />
                </span>
                <strong>
                  {interfaceText(language)(projectModules[i].label)}
                </strong>
                <time>{clock(duration)}</time>
              </span>
            </button>
          ))}
          <div className="cinema-list">
            {tutorials.map(({ id, title, art, duration }) => (
              <button
                type="button"
                key={id}
                onClick={() => open(id)}
                aria-haspopup="dialog"
              >
                <span className={"cinema-art cinema-" + art}>
                  <img
                    src={"/motion/" + art + ".webp"}
                    width="64"
                    height="64"
                    alt=""
                    loading="lazy"
                  />
                </span>
                <strong>{title[lang]}</strong>
                <time>{clock(duration)}</time>
                <span className="cinema-play">
                  <Play fill="currentColor" />
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

// The dialog stays mounted when changing chapters or videos. Only the active
// stream is requested. Closing the dialog releases it and restores focus.
export function DemoPlayer({ id, open, close, link, language }) {
  const dialog = useRef(null);
  const video = useRef(null);
  const lang = language === "en" ? 1 : 0;
  const i = videos.findIndex((item) => item.id === id);
  const current = videos[i];
  const captionCodes = id === "report" ? ["fr", "en", "ar-TN"] : ["fr", "en"];
  const next = videos[(i + 1) % videos.length];
  const [active, setActive] = useState(0);
  const [ended, setEnded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [captionLanguage, setCaptionLanguage] = useState(
    language === "en" ? "en" : null,
  );
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  useLayoutEffect(() => {
    const player = video.current;
    setActive(0);
    setFailed(false);
    setEnded(false);
    setReady(false);
    player.play().catch(() => {
      /* Native play remains available when autoplay is blocked. */
    });
    return () => player.pause();
  }, [id]);
  useEffect(() => {
    const tracks = video.current.textTracks;
    const sync = () =>
      setCaptionLanguage(
        Array.from(tracks).find((track) => track.mode === "showing")
          ?.language ?? null,
      );
    // The next video may not have the Tunisian track.
    if (captionLanguage === "ar-TN" && id !== "report") selectCaptions(null);
    tracks.addEventListener("change", sync);
    return () => tracks.removeEventListener("change", sync);
  }, [id]);
  function selectCaptions(selected) {
    for (const track of video.current.textTracks)
      track.mode = track.language === selected ? "showing" : "disabled";
    setCaptionLanguage(selected);
  }
  function seek(time) {
    const player = video.current;
    player.currentTime = time;
    player.play().catch(() => {});
  }
  function syncChapter(event) {
    const time = event.currentTarget.currentTime;
    setActive(current.chapters.findLastIndex(([start]) => start <= time));
  }
  return (
    <dialog
      className="cinema"
      ref={dialog}
      aria-labelledby="cinema-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="cinema-inner">
        <div className="cinema-top">
          <img width="30" height="30" src="/favicon.svg" alt="" />
          <strong id="cinema-title">{current.title[lang]}</strong>
          {id === "report" ? (
            <label className="cinema-track-picker">
              <Captions size={20} aria-hidden="true" />
              <span>
                {captionLanguage === "ar-TN"
                  ? "TN"
                  : captionLanguage?.toUpperCase()}
              </span>
              <select
                aria-label={lang ? "Subtitles" : "Sous-titres"}
                value={captionLanguage || ""}
                onChange={(e) => selectCaptions(e.target.value || null)}
              >
                <option value="">{lang ? "Off" : "Désactivés"}</option>
                {captionCodes.map((code) => (
                  <option key={code} value={code} lang={code}>
                    {captionNames[code]}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <button
              type="button"
              aria-label={lang ? "Subtitles" : "Sous-titres"}
              aria-pressed={Boolean(captionLanguage)}
              onClick={() => selectCaptions(captionLanguage ? null : language)}
            >
              <Captions />
            </button>
          )}
          <button
            type="button"
            className="cinema-close"
            aria-label={lang ? "Close video" : "Fermer la vidéo"}
            onClick={close}
          >
            <X />
          </button>
        </div>
        <div className="cinema-stage">
          <video
            key={id}
            ref={video}
            controls
            playsInline
            data-subtitled={Boolean(captionLanguage)}
            preload="auto"
            poster={"/demos/" + id + ".webp"}
            src={"/demos/" + id + ".mp4"}
            aria-label={current.title[lang]}
            onLoadedMetadata={() => setReady(true)}
            onTimeUpdate={syncChapter}
            onPlay={() => setEnded(false)}
            onEnded={() => setEnded(true)}
            onError={() => setFailed(true)}
          >
            {captionCodes.map((code) => (
              <track
                key={code}
                kind="subtitles"
                src={"/demos/" + id + "." + code + ".vtt"}
                srcLang={code}
                label={captionNames[code]}
                default={code === captionLanguage}
              />
            ))}
          </video>
          {failed && (
            <div className="cinema-error">
              <p>
                {lang
                  ? "The video could not be played."
                  : "La lecture de la vidéo a échoué."}
              </p>
              <a href={"/demos/" + id + ".mp4"} download>
                {lang ? "Download the video" : "Télécharger la vidéo"}
              </a>
            </div>
          )}
        </div>
        <nav
          className="cinema-chapters"
          aria-label={lang ? "Video chapters" : "Chapitres de la vidéo"}
        >
          {current.chapters.map(([time, fr, en], index) => (
            <button
              key={time}
              type="button"
              disabled={!ready || failed}
              aria-current={index === active ? "step" : undefined}
              onClick={() => seek(time)}
            >
              <time>{clock(time)}</time>
              {lang ? en : fr}
            </button>
          ))}
        </nav>
        <div className="cinema-bottom">
          <a {...link(current.page, current.format)}>
            {current.action[lang]} <ArrowUpRight />
          </a>
          {ended && (
            <button
              type="button"
              onClick={() => seek(0)}
              aria-label={lang ? "Play again" : "Revoir"}
            >
              <RotateCcw />
            </button>
          )}
          <button
            type="button"
            className="cinema-next"
            onClick={() => open(next.id)}
          >
            <span>{lang ? "Next video" : "Vidéo suivante"}</span>
            <strong>{next.title[lang]}</strong> <ChevronRight />
          </button>
        </div>
      </div>
    </dialog>
  );
}
