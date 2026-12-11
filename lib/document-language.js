import {
  genericProgram,
  genericSchool,
  programName,
  schoolName,
} from "./catalog.js";

const englishHeadings = {
  "Introduction générale": "Introduction",
  "Conclusion générale": "Conclusion",
  "Conclusion et perspectives": "Conclusions and future work",
  "Références bibliographiques": "References",
  Références: "References",
  Bibliographie: "Bibliography",
  "Table des matières": "Table of contents",
  Sommaire: "Contents",
  "Liste des figures": "List of figures",
  "Liste des tableaux": "List of tables",
  Remerciements: "Acknowledgements",
  Synthèse: "Executive summary",
  "Présentation de l’entreprise": "Host organization",
  "Synthèse bibliographique": "Literature review",
  "Matériel et méthodes": "Materials and methods",
  "Matériel et méthode": "Materials and methods",
  "Étude pratique": "Practical study",
  Résultats: "Results",
  "Contexte et intention": "Context and intent",
  "Recherche et références": "Research and references",
  "Développement de la proposition": "Design development",
  "Production finale et bilan": "Final work and evaluation",
  "Contexte et question étudiée": "Background and research question",
  "Travail réalisé": "Work completed",
  "Résultats et discussion": "Results and discussion",
  "Contexte et besoins": "Background and requirements",
  "Conception et choix techniques": "Design and technical decisions",
  Réalisation: "Implementation",
  "Tests et résultats": "Testing and results",
  "Contexte et problématique": "Background and problem statement",
  "Cadre d’analyse et méthode": "Analytical framework and methods",
  "Étude menée": "Study design and execution",
  "Démarche et méthode": "Approach and methods",
  "Contribution personnelle": "Individual contribution",
  Plan: "Outline",
  "Résumé en français": "French abstract",
  "Abstract en anglais": "English abstract",
  "Résumé en arabe": "Arabic abstract",
};
export function documentHeading(title, language) {
  return language === "en" ? englishHeadings[title] || title : title;
}
const alternatives = {
  Introduction: ["General introduction", "Introduction général"],
  Conclusion: ["Conclusions", "Conclusion and future work"],
  "List of tables": [
    "Liste des tables",
    "Table des tableaux",
    "Index des tableaux",
  ],
  "List of figures": ["Table des figures", "Index des figures"],
  "Table of contents": ["Contents"],
  Contents: ["Table of contents"],
  References: ["Bibliography"],
  Bibliography: ["References"],
  Acknowledgements: ["Acknowledgments"],
  Outline: ["Presentation outline", "Agenda"],
  "Materials and methods": ["Methods", "Materials and methodology"],
};
export function includeEnglishHeadings(aliases) {
  return [
    ...new Set(
      aliases.flatMap((label) => {
        const english = documentHeading(label, "en");
        return [label, english, ...(alternatives[english] || [])];
      }),
    ),
  ];
}
export function documentProfile(section, track, language) {
  return [
    language === "en" && section === genericSchool
      ? "General programme"
      : schoolName(section),
    language === "en" && track === genericProgram
      ? "Final-year project"
      : programName(section, track),
  ];
}

// XML's proofing locale can be inherited from an Office installation. Use the
// document's prose so a French report edited with English menus stays French.
export function languageOfDocument(blocks) {
  const sample = blocks
    .slice(0, 100)
    .map((block) => block.text.slice(0, 800))
    .join(" ");
  const en =
    sample.match(
      /\b(?:the|and|this|our|we|which|with|was|were|project|engineering|measurements|methodology|results|references|contents|student|summary|overview|system)\b/gi,
    )?.length || 0;
  const fr =
    sample.match(
      /\b(?:le|les|des|une|nous|avec|pour|qui|dans|projet|ingénierie|résultats|méthodes|travaux|système)\b/gi,
    )?.length || 0;
  return en >= 2 && en > fr ? "en" : "fr";
}
