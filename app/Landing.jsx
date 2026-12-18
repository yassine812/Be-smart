"use client";
import { interfaceText } from "../lib/interface-copy";
import { LanguageSelector } from "./InterfaceLanguage";
import { useEffect, useState } from "react";
import { DemoGallery, DemoPlayer } from "./DemoCinema";
import { projectModules } from "./project-modules";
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
  ["studio", "mic", "Studio vocal"],
  ["plagiat", "links", "Détection de similitudes"],
  ["humanizer", "write", "Reformulation naturelle"],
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
            {projectModules.map(({ id, label, page, format }) => (
              <a key={id} {...link(page, format)}>
                {t(label)}
              </a>
            ))}
            <a href="#demo" onClick={() => setExpanded(false)}>
              {t("Démo")}
            </a>
            <a {...link("guides")}>{t("Guides")}</a>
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
                <i /> {t("Espaces de travail")}
              </div>
              <h2 id="bs-tools-title">
                {t("Les trois")} <em>{t("modules.")}</em>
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
            {projectModules.map(
              ({ id, page, format, theme, label, description, action }) => (
                <a
                  key={id}
                  {...link(page, format)}
                  className={"bs-tool bs-" + theme}
                >
                  <div className="bs-tool-art">
                    <img
                      width="560"
                      height="560"
                      alt=""
                      src={"/motion/" + id + ".webp"}
                      loading="lazy"
                    />
                  </div>
                  <div className="bs-tool-copy">
                    <h3>{t(label)}</h3>
                    <p>{t(description)}</p>
                    <strong>
                      {t(action)} <ArrowRight />
                    </strong>
                  </div>
                </a>
              ),
            )}
          </div>
          <nav className="bs-secondary-tools" aria-label={t("Outils PFE")}>
            {tools.map(([page, art, title]) => (
              <a key={page} {...link(page)}>
                <img
                  loading="lazy"
                  src={"/motion/" + art + ".webp"}
                  width="36"
                  height="36"
                  alt=""
                />
                {t(title)}
                <ArrowUpRight size={16} />
              </a>
            ))}
          </nav>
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
