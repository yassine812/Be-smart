import { Download, ExternalLink, FileText, Presentation } from "lucide-react";

const films = [
  {
    id: "rapport",
    icon: FileText,
    theme: "report",
    format: "DOCX",
    author: "Amine Chtiwi · ENIS · 2026",
    title: ["Réviser un rapport de PFE", "Review a final-year report"],
    description: [
      "Ouvrez un extrait du rapport sur un banc d’essai en génie électrique. Modifiez un titre, consultez le diagnostic, insérez la table des matières et rouvrez votre export Word.",
      "Open an excerpt from an electrical engineering report about a test bench. Edit a heading, review the findings, insert a table of contents and reopen the exported Word file.",
    ],
    link: "https://github.com/aminechtiwi/D-veloppement-d-un-syst-me-d-acquisition-temps-r-el-pour-un-banc-d-essai-didactique/blob/main/report-pfe/Rapport_PFE_Amine_Chtiwi_ENIS.pdf",
    original: ["Rapport original", "Original report"],
  },
  {
    id: "presentation",
    icon: Presentation,
    theme: "slides",
    format: "PPTX",
    author: "Malek Ben Othmane & Islem Ziadi · ISET de Nabeul · 2024–2025",
    title: ["Préparer une soutenance", "Prepare a project defence"],
    description: [
      "Suivez le parcours sur un PowerPoint d’exercice créé à partir du projet de tourisme médical KLINIQA. Organisez les diapositives, préparez vos notes, lancez le diaporama et exportez.",
      "Follow along with a practice deck based on KLINIQA, a medical tourism project. Organise slides, prepare speaker notes, run the slide show and export the presentation.",
    ],
    link: "https://github.com/malakbenothmen/malakbenothmen/blob/master/docs/pfe-presentation.pdf",
    original: ["Soutenance originale", "Original defence slides"],
  },
];

export default function DemoFilms({ uiLanguage = "fr" }) {
  const english = uiLanguage === "en";
  const i = english ? 1 : 0;
  return (
    <section
      className="bs-films bs-wrap"
      id="videos"
      aria-labelledby="films-title"
    >
      <div className="bs-sectionhead">
        <div>
          <div className="bs-overline">
            <i />
            {english ? "Video tutorials" : "Tutoriels vidéo"}
          </div>
          <h2 id="films-title">
            {english ? (
              <>
                From upload <em>to export.</em>
              </>
            ) : (
              <>
                Du dépôt <em>à l’export.</em>
              </>
            )}
          </h2>
        </div>
        <p>
          {english
            ? "See how students’ work looks in Be Smart. Download the practice files to follow along in your workspace."
            : "Découvrez les gestes de l’atelier sur deux projets étudiants tunisiens. Téléchargez les fichiers d’exercice pour suivre les vidéos à votre rythme."}
        </p>
      </div>
      <div className="film-grid">
        {films.map((film) => {
          const Icon = film.icon,
            path = "/demos/" + film.id;
          return (
            <article
              id={"video-" + film.id}
              key={film.id}
              className={"film-card " + film.theme}
            >
              <video
                key={uiLanguage}
                controls
                preload="none"
                playsInline
                poster={path + ".webp"}
                aria-label={film.title[i]}
              >
                <source src={path + ".mp4"} type="video/mp4" />
                <track
                  kind="captions"
                  srcLang="fr"
                  label="Français"
                  src={path + ".fr.vtt"}
                  default={!english}
                />
                <track
                  kind="subtitles"
                  srcLang="en"
                  label="English"
                  src={path + ".en.vtt"}
                  default={english}
                />
                <a href={path + ".mp4"}>
                  {english ? "Download video" : "Télécharger la vidéo"}
                </a>
              </video>
              <div className="film-info">
                <div className="film-title">
                  <span>
                    <Icon size={20} />
                  </span>
                  <h3>{film.title[i]}</h3>
                </div>
                <p>{film.description[i]}</p>
                <div className="film-credit">{film.author}</div>
                <div className="film-actions">
                  <a
                    className="film-download"
                    href={path + "-exemple." + film.format.toLowerCase()}
                    download
                  >
                    <Download size={15} />
                    {english ? "Practice file" : "Fichier d’exercice"} ·{" "}
                    {film.format}
                  </a>
                  <a href={film.link} target="_blank" rel="noreferrer">
                    {film.original[i]}
                    <ExternalLink size={14} />
                  </a>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
