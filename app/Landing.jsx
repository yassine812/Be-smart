"use client";
import DemoFilms from "./DemoFilms";
import { interfaceText } from "../lib/interface-copy";
import { LanguageSelector } from "./InterfaceLanguage";
import { useState } from "react";
import {
  ArrowDown,
  LayoutGrid,
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  BookOpen,
  Check,
  FileSearch,
  FileText,
  FolderOpen,
  GraduationCap,
  Menu,
  Mic,
  PenLine,
  Play,
  Presentation,
  ScanLine,
  Sparkles,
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

const wave = [6, 13, 8, 21, 15, 28, 19, 10, 23, 32, 15, 25, 9, 18, 12, 7];
function SoundWave() {
  return (
    <span className="bs-wave" aria-hidden="true">
      {wave.map((height, i) => (
        <i key={i} style={{ height, animationDelay: -(i % 6) * 0.12 + "s" }} />
      ))}
    </span>
  );
}
const tools = [
  {
    page: "atelier",
    icon: ScanLine,
    theme: "purple",
    title: "Diagnostic ciblé",
    detail:
      "Importez un rapport ou des slides. Retrouvez le passage à revoir, la consigne de votre filière et les corrections applicables.",
    action: "Analyser mon document",
  },
  {
    page: "studio",
    icon: Mic,
    theme: "peach",
    title: "Studio vocal",
    detail:
      "Expliquez votre projet en derja, en français ou en anglais. Relisez la transcription, ajustez la reformulation et validez vos idées avant l’export Word ou PowerPoint.",
    action: "Parler de mon sujet",
  },
  {
    page: "plagiat",
    icon: FileSearch,
    theme: "mint",
    title: "Détection de similitudes",
    detail:
      "Comparez votre texte à vos sources ou à des articles Wikipédia. Repérez les passages communs et vérifiez où ajouter une citation.",
    action: "Comparer un passage",
  },
  {
    page: "humanizer",
    icon: PenLine,
    theme: "blue",
    title: "Reformulation naturelle",
    detail:
      "Travaillez une phrase qui sonne trop rigide dans le rapport ou à l’oral. Comparez les versions et retenez celle qui vous ressemble.",
    action: "Retravailler mon texte",
  },
];
const demos = [
  {
    name: "Rapport",
    icon: FileText,
    theme: "purple",
    meta: "Rapport Word · Paragraphe 12",
    from: "« L’application permet de suivre les stages. » Le paragraphe est en interligne simple.",
    to: "Passer l’interligne de 1 à 1,5 dans ce paragraphe.",
    note: "Dans cet exemple, le parcours prévoit un interligne de 1,5. Vous pouvez appliquer ce réglage directement au fichier Word.",
    button: "Analyser mon rapport",
    page: "atelier",
    format: "report",
  },
  {
    name: "Présentation",
    icon: Presentation,
    theme: "peach",
    meta: "Présentation · Après la diapositive 1",
    from: "Après la page de titre, le diaporama passe directement à la description de l’application de suivi des stages.",
    to: "Insérer une diapositive « Plan »\n• Besoins des étudiants\n• Démonstration de l’application\n• Résultats des tests",
    note: "Le diagnostic signale le plan manquant. La correction ajoute une diapositive qui reprend les titres de votre présentation.",
    button: "Analyser mes slides",
    page: "atelier",
    format: "slides",
  },
  {
    name: "Studio vocal",
    icon: Mic,
    theme: "mint",
    meta: "Conversation · Sujet du PFE",
    from: "عملت تطبيقة باش الطلبة يتبعوا الستاج متاعهم.",
    to: "J’ai développé une application qui permet aux étudiants de suivre leur stage.",
    note: "Le studio transcrit vos mots et propose une formulation que vous pouvez ajuster avant de la valider.",
    button: "Ouvrir le studio",
    page: "studio",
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
  const [mode, setMode] = useState(0),
    [expanded, setExpanded] = useState(false);
  const demo = demos[mode];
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
            <LanguageSelector value={uiLanguage} onChange={setUiLanguage} />
            <a href="#editeurs" onClick={() => setExpanded(false)}>
              <LayoutGrid /> {t("Éditeurs")}
            </a>
            <a href="#outils" onClick={() => setExpanded(false)}>
              {t("Outils PFE")}
            </a>
            <a href="#videos" onClick={() => setExpanded(false)}>
              {t("Démo")}
            </a>
            <a {...link("guides")}>{t("Formations et guides")}</a>
          </nav>
          <div className="bs-nav-actions">
            <a className="bs-btn bs-btn-ink bs-head-cta" {...link("atelier")}>
              <FolderOpen /> {t("Mon atelier")}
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
        <div className="home-stage">
          <section className="bs-hero bs-wrap" aria-labelledby="bs-title">
            <div className="bs-intro">
              <div className="bs-kicker">
                <span className="bs-flag" aria-hidden="true">
                  🇹🇳
                </span>{" "}
                {t("L’atelier PFE tunisien")}
              </div>
              <h1 id="bs-title">
                {t("Votre PFE,")}
                <br />
                <em>{t("à vous de jouer.")}</em>
              </h1>
              <p>
                {t(
                  "Rédigez votre rapport, composez vos diapositives et répétez votre soutenance dans un atelier pensé pour les étudiants en Tunisie.",
                )}
              </p>
              <div className="bs-actions">
                <a className="bs-btn bs-btn-purple" {...link("atelier")}>
                  <FolderOpen /> {t("Commencer mon PFE")}
                </a>
                <a className="bs-demo-link" href="#videos">
                  <span>
                    <Play fill="currentColor" />
                  </span>
                  {t("Voir la démo")}
                </a>
              </div>
              <div className="bs-trial">
                <span>
                  <Check />
                </span>
                {t("3 essais rapport + 3 essais présentation")}
              </div>
            </div>
            <div className="bs-visual">
              <div className="bs-photo">
                <img
                  src="/be-smart-hero.webp"
                  width="1402"
                  height="1122"
                  fetchPriority="high"
                  alt={t(
                    "Une étudiante tunisienne, casque orange autour du cou, travaille sur son ordinateur.",
                  )}
                />
              </div>
              <span className="bs-sun" aria-hidden="true">
                <Sparkles />
              </span>
              <a className="bs-audio-card" {...link("studio")}>
                <span className="bs-audio-icon">
                  <Mic />
                </span>
                <span>
                  <small>{t("Studio vocal")}</small>
                  <strong>Derja · Français · English</strong>
                </span>
                <SoundWave />
              </a>
            </div>
          </section>
        </div>
        <section
          id="editeurs"
          className="home-editors bs-wrap"
          aria-labelledby="editeurs-title"
        >
          <div className="home-editors-heading">
            <div>
              <div className="bs-overline">
                <i /> {t("Espaces de travail")}
              </div>
              <h2 id="editeurs-title">
                {t("Que préparez-")}
                <em>{t("vous ?")}</em>
              </h2>
            </div>
            <a {...link("guides")}>
              <GraduationCap />
              <span>
                {schools.toLocaleString(uiLanguage)} {t("établissements ·")}{" "}
                {programs.toLocaleString(uiLanguage)} {t("formations")}
              </span>
            </a>
          </div>
          <div className="home-portals">
            <a {...link("atelier", "report")} className="home-portal report">
              <div>
                <span className="portal-glyph">
                  <FileText />
                </span>
                <h3>{t("Mon rapport")}</h3>
                <p>
                  {t("Écrivez, annotez et mettez en page votre document Word.")}
                </p>
                <strong>{t("Ouvrir un rapport")}</strong>
              </div>
              <img src="/editor-report.svg" width="720" height="400" alt="" />
            </a>
            <a {...link("atelier", "slides")} className="home-portal slides">
              <div>
                <span className="portal-glyph">
                  <Presentation />
                </span>
                <h3>{t("Ma présentation")}</h3>
                <p>
                  {t(
                    "Travaillez vos slides, vos visuels et vos notes de soutenance.",
                  )}
                </p>
                <strong>{t("Ouvrir une présentation")}</strong>
              </div>
              <img src="/editor-slides.svg" width="720" height="400" alt="" />
            </a>
          </div>
        </section>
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
            <p>
              {t(
                "Un rapport à relire, une idée à formuler, une soutenance à préparer. Choisissez votre point de départ.",
              )}
            </p>
          </div>
          <div className="bs-cards">
            {tools.map(({ page, icon: Icon, theme, title, detail, action }) => (
              <a key={page} {...link(page)} className={"bs-tool bs-" + theme}>
                <div className="bs-tool-top">
                  <span className="bs-tool-icon">
                    <Icon />
                  </span>
                  <span className="bs-tool-arr">
                    <ArrowUpRight />
                  </span>
                </div>
                <h3>{t(title)}</h3>
                <p>{t(detail)}</p>
                <strong>
                  {t(action)} <ArrowRight />
                </strong>
              </a>
            ))}
          </div>
        </section>
        <DemoFilms uiLanguage={uiLanguage} />
        <section
          className="bs-demobg"
          id="demo"
          aria-labelledby="bs-demo-title"
        >
          <div className="bs-wrap bs-demo-grid">
            <div className="bs-demo-copy">
              <div className="bs-overline">
                <i /> {t("Démo interactive")}
              </div>
              <h2 id="bs-demo-title">
                {t("Voyez la différence")}
                <br />
                <em>{t("sur un exemple.")}</em>
              </h2>
              <p>
                {t(
                  "Choisissez un extrait pour voir une correction de rapport, une diapositive allégée ou une idée reformulée depuis la derja.",
                )}
              </p>
              <div
                className="bs-choices"
                role="group"
                aria-label={t("Choisir un exemple")}
              >
                {demos.map(({ name, icon: Icon }, i) => (
                  <button
                    type="button"
                    aria-pressed={i === mode}
                    key={t(name)}
                    onClick={() => setMode(i)}
                  >
                    <Icon />
                    {t(name)}
                  </button>
                ))}
              </div>
            </div>
            <div
              className={"bs-example bs-" + demo.theme}
              key={demo.name}
              aria-live="polite"
            >
              <div className="bs-examplebar">
                <span aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                {t(demo.meta)}
              </div>
              <div className="bs-examplebody">
                <small>
                  {mode === 2
                    ? t("Transcription en derja")
                    : t("Extrait initial")}
                </small>
                <p
                  lang={mode === 2 ? "ar-TN" : uiLanguage}
                  dir={mode === 2 ? "rtl" : "ltr"}
                >
                  {t(demo.from)}
                </p>
                <div className="bs-example-rule">
                  <ArrowDown />
                </div>
                <small>
                  {mode === 2
                    ? t("Reformulation proposée")
                    : t("Proposition dans cet exemple")}
                </small>
                <strong>{t(demo.to)}</strong>
                <p className="bs-note">{t(demo.note)}</p>
                <a {...link(demo.page, demo.format)}>
                  {t(demo.button)} <ArrowRight />
                </a>
              </div>
            </div>
          </div>
        </section>
        <section className="bs-wrap bs-end" id="essais">
          <div className="bs-end-card">
            <div>
              <div className="bs-overline">
                <i /> {t("Les essais gratuits")}
              </div>
              <h2>
                {t("Trois essais")} <em>{t("par format.")}</em>
              </h2>
              <p>
                {t(
                  "Le diagnostic et les conseils sont gratuits. À la connexion, vous disposez de trois crédits rapport et trois crédits présentation pour appliquer une correction ou générer un fichier.",
                )}
              </p>
            </div>
            <div className="bs-end-actions">
              <a className="bs-btn bs-btn-ink" {...link("atelier")}>
                {t("Ouvrir mon atelier")} <ArrowRight />
              </a>
              <a className="bs-under" {...link("credits")}>
                {t("Voir mes crédits")}
              </a>
            </div>
          </div>
        </section>
      </main>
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
          <a href="#essais">{t("Essais gratuits")}</a>
        </div>
      </div>
    </div>
  );
}
