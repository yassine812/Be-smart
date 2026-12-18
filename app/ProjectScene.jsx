"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  FileText,
  Play,
  Presentation,
} from "lucide-react";

const stages = [
  {
    image: "folder",
    label: "Aperçu",
    heading: "De l’idée à la",
    emphasis: "soutenance.",
    description:
      "Rédigez votre rapport, créez votre présentation et préparez votre soutenance avec un assistant adapté à votre filière.",
    action: "Commencer mon PFE",
    next: "Défiler pour ouvrir",
  },
  {
    image: "report",
    label: "Rapport",
    heading: "Votre rapport,",
    emphasis: "page par page.",
    description:
      "Importez votre document Word ou PDF. Retrouvez chaque remarque sur la bonne page et appliquez les corrections proposées.",
    action: "Ouvrir un rapport",
    next: "Découvrir les présentations",
    format: "report",
    icon: FileText,
  },
  {
    image: "slides",
    label: "Présentation",
    heading: "Vos idées,",
    emphasis: "à l’écran.",
    description:
      "Construisez votre diaporama, ajustez le contenu de chaque slide et préparez vos notes pour le jour de la soutenance.",
    action: "Ouvrir une présentation",
    next: "Explorer les outils",
    format: "slides",
    icon: Presentation,
  },
];

const framesPerStage = 36;
const sheetSide = 3;
const perSheet = sheetSide * sheetSide;
const lastFrame = (stages.length - 1) * framesPerStage;
const reduceMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)");

// Each sheet contains nine successive renders. Keep the active sheet and its
// neighbours decoded, so a phone never has to hold the entire sequence.
function sequence(canvas) {
  const sheets = new Map();
  const context = canvas.getContext("2d");
  let selected = 0;
  function paint() {
    const index = Math.floor((selected - 1) / perSheet);
    const image = sheets.get(index);
    if (!image?.naturalWidth || selected % framesPerStage === 0) {
      canvas.hidden = true;
      return;
    }
    const cell = (selected - 1) % perSheet;
    const size = image.naturalWidth / sheetSide;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(
      image,
      (cell % sheetSide) * size,
      Math.floor(cell / sheetSide) * size,
      size,
      size,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    canvas.hidden = false;
  }
  function load(index) {
    if (index < 0 || index >= lastFrame / perSheet || sheets.has(index)) return;
    const image = new Image();
    image.decoding = "async";
    image.onload = paint;
    image.src = "/motion/open-" + index + ".webp";
    sheets.set(index, image);
  }
  return {
    show(frame, animate) {
      selected = frame;
      if (animate && context) {
        const sheet = Math.max(0, Math.floor((frame - 1) / perSheet));
        for (const [key, image] of sheets) {
          if (Math.abs(sheet - key) > 1) {
            image.onload = null;
            sheets.delete(key);
          }
        }
        load(sheet);
        load(sheet + 1);
        load(sheet - 1);
        paint();
      } else {
        canvas.hidden = true;
        this.dispose();
      }
    },
    dispose() {
      for (const image of sheets.values()) image.onload = null;
      sheets.clear();
    },
  };
}

export default function ProjectScene({ t, link }) {
  const track = useRef(null);
  const canvas = useRef(null);
  const [stage, setStage] = useState(0);
  const current = stages[stage];
  const Icon = current.icon;
  const nextStage = (stage + 1) % stages.length;
  function jump(index) {
    const el = track.current;
    const behavior = reduceMotion().matches ? "instant" : "smooth";
    if (index === stages.length) {
      document.getElementById("outils").scrollIntoView({ behavior });
      return;
    }
    const distance = el.offsetHeight - el.firstElementChild.offsetHeight;
    const top =
      el.getBoundingClientRect().top + (distance * index) / (stages.length - 1);
    window.scrollBy({ top, behavior });
  }
  useEffect(() => {
    const el = track.current;
    const sheet = sequence(canvas.current);
    const reduced = reduceMotion();
    const saveData = navigator.connection?.saveData;
    let raf = 0,
      previous = -1,
      visual = 0,
      lastTime = 0;
    function draw(now = performance.now()) {
      raf = 0;
      const rect = el.getBoundingClientRect();
      const range = rect.height - el.firstElementChild.offsetHeight;
      const target =
        Math.max(0, Math.min(1, -rect.top / Math.max(1, range))) * lastFrame;
      const animate = !reduced.matches && !saveData;
      // Smooth wheel steps without taking over native scrolling or touch inertia.
      const elapsed = Math.min(32, now - lastTime);
      lastTime = now;
      if (
        !animate ||
        previous < 0 ||
        rect.bottom <= 0 ||
        Math.abs(visual - target) < 0.4
      ) {
        visual = target;
      } else {
        visual += (target - visual) * (1 - Math.exp(-elapsed / 48));
        update();
      }
      const progress = visual / lastFrame;
      const frame = Math.round(visual);
      if (frame === previous) return;
      previous = frame;
      const stage = Math.round(frame / framesPerStage);
      setStage(stage);
      sheet.show(frame, animate);
      el.style.setProperty("--progress", progress);
      el.style.setProperty("--lift", Math.sin(progress * Math.PI * 2));
    }
    function update() {
      if (!raf) raf = requestAnimationFrame(draw);
    }
    function resize() {
      previous = -1;
      update();
    }
    function follow(event) {
      if (reduced.matches || event.pointerType !== "mouse") return;
      el.style.setProperty(
        "--mx",
        ((event.clientX / window.innerWidth - 0.5) * 2).toFixed(3),
      );
      el.style.setProperty(
        "--my",
        ((event.clientY / window.innerHeight - 0.5) * 2).toFixed(3),
      );
    }
    function reset() {
      el.style.removeProperty("--mx");
      el.style.removeProperty("--my");
    }
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    draw();
    window.addEventListener("scroll", update, { passive: true });
    reduced.addEventListener("change", resize);
    el.addEventListener("pointermove", follow);
    el.addEventListener("pointerleave", reset);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("scroll", update);
      reduced.removeEventListener("change", resize);
      el.removeEventListener("pointermove", follow);
      el.removeEventListener("pointerleave", reset);
      sheet.dispose();
    };
  }, []);

  return (
    <section
      className="project-story"
      ref={track}
      aria-label={t("L’atelier PFE tunisien")}
    >
      <div className="project-pin" data-stage={stage}>
        <div className="project-layout bs-wrap">
          <div className="bs-intro" key={stage}>
            <div className="bs-kicker">
              {Icon ? (
                <Icon size={18} />
              ) : (
                <span className="bs-flag" aria-hidden="true">
                  <i />
                </span>
              )}
              {Icon ? t(current.label) : t("L’atelier PFE tunisien")}
            </div>
            <h1 id="bs-title">
              <span>{t(current.heading)}</span>
              <em>{t(current.emphasis)}</em>
            </h1>
            <p>{t(current.description)}</p>
            <div className="bs-actions">
              <a
                className="bs-btn bs-btn-purple"
                {...link("atelier", current.format)}
              >
                {t(current.action)} <ArrowUpRight />
              </a>
              <a className="bs-demo-link" href="#demo">
                <span>
                  <Play fill="currentColor" />
                </span>
                <span className="demo-long">{t("Voir la démo")}</span>
                <span className="demo-short">{t("Démo")}</span>
              </a>
            </div>
          </div>
          <div className="project-art">
            <div className="orbit orbit-one">
              <i />
            </div>
            <div className="orbit orbit-two">
              <i />
            </div>
            <div className="project-shadow" />
            <button
              type="button"
              className="project-model"
              aria-label={t(stages[nextStage].label)}
              onClick={() => jump(nextStage)}
            >
              <span className="project-visual">
                {stages.map(({ image }, index) => (
                  <img
                    key={image}
                    src={"/motion/" + image + ".webp"}
                    width="1440"
                    height="1440"
                    alt=""
                    hidden={stage !== index}
                    fetchPriority={index ? "low" : "high"}
                  />
                ))}
                <canvas hidden width="880" height="880" ref={canvas} />
              </span>
            </button>
            {["star", "pencil", "coil", "check", "orb"].map((prop) => (
              <div key={prop} className={"project-prop prop-" + prop}>
                <img
                  src={"/motion/" + prop + ".webp"}
                  width="448"
                  height="448"
                  alt=""
                />
              </div>
            ))}
          </div>
          <div className="project-foot">
            <button className="bs-scroll" onClick={() => jump(stage + 1)}>
              <span>
                <ArrowDown />
              </span>{" "}
              {t(current.next)}
            </button>
            <nav aria-label={t("Espaces de travail")} className="bs-chapters">
              {stages.map(({ label }, i) => (
                <button
                  type="button"
                  key={label}
                  aria-pressed={stage === i}
                  onClick={() => jump(i)}
                >
                  {t(label)}
                </button>
              ))}
              <button
                type="button"
                className="chapter-next"
                onClick={() => jump(nextStage)}
                aria-label={t(stages[nextStage].label)}
              >
                <ArrowRight />
              </button>
            </nav>
          </div>
        </div>
      </div>
      <div id="editeurs" aria-hidden="true" />
    </section>
  );
}
