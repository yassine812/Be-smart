"use client";
import { interfaceText } from "../lib/interface-copy";
import { LanguageSelector } from "./InterfaceLanguage";
import { useEffect, useState } from "react";
import { DemoGallery, DemoPlayer } from "./DemoCinema";
import ProjectScene from "./ProjectScene";
import {
  Globe2,
  ChevronDown,
  ArrowRight,
  ArrowUpRight,
  FolderOpen,
  GraduationCap,
  Menu,
  X,
} from "lucide-react";

export function Brand() {
  return (
    <span className="bs-brand">
      <img src="/favicon.svg" width="38" height="38" alt="" />
      Be Smart<span aria-hidden="true">.</span>
    </span>
  );
}

const tools = [
  {
    page: "atelier",
    model: "review",
    theme: "purple",
    title: "Diagnostic ciblé",
    detail:
      "Importez un rapport ou des slides. Retrouvez le passage à revoir, la consigne de votre filière et les corrections applicables.",
    action: "Analyser mon document",
  },
  {
    page: "studio",
    model: "mic",
    theme: "peach",
    title: "Studio vocal",
    detail:
      "Expliquez votre projet en derja, en français ou en anglais. Relisez la transcription, ajustez la reformulation et validez vos idées avant l’export Word ou PowerPoint.",
    action: "Parler de mon sujet",
  },
  {
    page: "plagiat",
    model: "links",
    theme: "mint",
    title: "Détection de similitudes",
    detail:
      "Comparez votre texte à vos sources ou à des articles Wikipédia. Repérez les passages communs et vérifiez où ajouter une citation.",
    action: "Comparer un passage",
  },
  {
    page: "humanizer",
    model: "write",
    theme: "blue",
    title: "Reformulation naturelle",
    detail:
      "Travaillez une phrase qui sonne trop rigide dans le rapport ou à l’oral. Comparez les versions et retenez celle qui vous ressemble.",
    action: "Retravailler mon texte",
  },
];
export default function Landing({
  enter,
  schools,
  programs,
  uiLanguage = "fr",
  setUiLanguage,
}) {
  const t = interfaceText(uiLanguage);
  const [demo, setDemo] = useState(null),
    [expanded, setExpanded] = useState(false);
  useEffect(() => {
    const header = document.querySelector(".bs-header");
    function updateHeader() {
      header.classList.toggle("is-scrolled", window.scrollY > 20);
    }
    function escape(event) {
      if (event.key === "Escape") setExpanded(false);
    }
    updateHeader();
    window.addEventListener("scroll", updateHeader, { passive: true });
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("scroll", updateHeader);
      window.removeEventListener("keydown", escape);
    };
  }, []);

  function link(page, format) {
    return {
      href: "#" + page + (format ? "/" + format : ""),
      onClick: (event) => {
        if (
          event.button ||
          event.metaKey ||
          event.ctrlKey ||
          event.altKey ||
          event.shiftKey
        )
          return;
        event.preventDefault();
        setExpanded(false);
        enter(page, format);
      },
    };
  }
  return (
    <div className="bs">
      <a
        className="skip"
        href="#bs-main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("bs-main")?.focus();
        }}
      >
        {t("Aller au contenu")}
      </a>
      <div className="bs-header" role="banner">
        <div className="bs-wrap bs-headrow">
          <a
            className="bs-logo-link"
            aria-label={t("Be Smart, accueil")}
            {...link("home")}
          >
            <Brand />
          </a>
          <nav
            className={"bs-nav" + (expanded ? " bs-nav-open" : "")}
            id="bs-navigation"
            aria-label={t("Navigation principale")}
          >
            <a href="#editeurs" onClick={() => setExpanded(false)}>
              {t("Éditeurs")}
            </a>
            <a href="#outils" onClick={() => setExpanded(false)}>
              {t("Outils PFE")}
            </a>
            <a href="#demo" onClick={() => setExpanded(false)}>
              {t("Démo")}
            </a>
            <a {...link("guides")}>{t("Formations et guides")}</a>
          </nav>
          <div className="bs-nav-actions">
            <label className="bs-lang">
              <Globe2 />
              <span aria-hidden="true">{uiLanguage.toUpperCase()}</span>
              <ChevronDown />
              <LanguageSelector value={uiLanguage} onChange={setUiLanguage} />
            </label>
            <a className="bs-btn bs-btn-ink bs-head-cta" {...link("atelier")}>
              {t("Mon atelier")} <ArrowUpRight />
            </a>
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls="bs-navigation"
              aria-label={
                expanded ? t("Fermer la navigation") : t("Ouvrir la navigation")
              }
              className="bs-mobile-toggle"
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </div>
      <main className="bs-main" id="bs-main" tabIndex={-1}>
        <ProjectScene t={t} link={link} openDemo={setDemo} />
        <section
          className="bs-section bs-wrap"
          id="outils"
          aria-labelledby="bs-tools-title"
        >
          <div className="bs-sectionhead">
            <div>
              <div className="bs-overline">
                <i /> {t("Les fonctionnalités")}
              </div>
              <h2 id="bs-tools-title">
                {t("Votre boîte à")} <em>{t("outils.")}</em>
              </h2>
            </div>
            <a className="bs-guides-link" {...link("guides")}>
              <GraduationCap />
              {schools.toLocaleString(uiLanguage)} {t("établissements ·")}{" "}
              {programs.toLocaleString(uiLanguage)} {t("formations")}
              <ArrowUpRight />
            </a>
          </div>
          <div className="bs-cards">
            {tools.map(({ page, model, theme, title, detail, action }) => (
              <a key={page} {...link(page)} className={"bs-tool bs-" + theme}>
                <div className="bs-tool-art">
                  <img
                    width="560"
                    height="560"
                    alt=""
                    src={"/motion/" + model + ".webp"}
                    loading="lazy"
                  />
                </div>
                <div className="bs-tool-copy">
                  <h3>{t(title)}</h3>
                  <p>{t(detail)}</p>
                  <strong>
                    {t(action)} <ArrowRight />
                  </strong>
                </div>
              </a>
            ))}
          </div>
        </section>
        <DemoGallery open={setDemo} language={uiLanguage} />
      </main>
      {demo && (
        <DemoPlayer
          id={demo}
          open={setDemo}
          close={() => setDemo(null)}
          link={link}
          language={uiLanguage}
        />
      )}
      <div role="contentinfo" className="bs-footer bs-wrap">
        <a
          className="bs-logo-link"
          aria-label={t("Be Smart, retour à l’accueil")}
          {...link("home")}
        >
          <Brand />
        </a>
        <div>
          <a {...link("documents")}>
            <FolderOpen /> {t("Mes documents")}
          </a>
          <a {...link("guides")}>{t("Formations et guides")}</a>
        </div>
      </div>
    </div>
  );
}
