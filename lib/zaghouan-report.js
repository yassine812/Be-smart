// Departmental requirements are scoped to the school and qualification in catalog.js.
// Page locators use the PDF page sequence, including the cover.
const sections = {
  thanks: [
    "Remerciements",
    ["Remerciement", "Acknowledgements", "Acknowledgments"],
    "front",
    "Remerciez les personnes qui ont accompagné le projet.",
  ],
  abbreviations: [
    "Liste des abréviations",
    [
      "Abréviations",
      "Liste des sigles",
      "Liste des acronymes",
      "List of abbreviations",
    ],
    "front",
    "Regroupez les sigles utilisés dans le mémoire et développez-les.",
  ],
  toc: [
    "Table des matières",
    ["Sommaire", "Table of contents", "Contents"],
    "front",
    "Répertoriez les titres du rapport avec leur pagination.",
  ],
  figures: [
    "Liste des figures",
    [
      "Table des figures",
      "Liste des illustrations",
      "Table des illustrations",
      "List of figures",
    ],
    "front",
    "Répertoriez les figures avec leur numéro, leur légende et leur page.",
  ],
  tables: [
    "Liste des tableaux",
    ["Table des tableaux", "List of tables"],
    "front",
    "Répertoriez les tableaux avec leur numéro, leur titre et leur page.",
  ],
  intro: [
    "Introduction générale",
    ["Introduction", "General introduction"],
    "body",
    "Présentez le contexte, la problématique, les objectifs et la démarche suivie.",
  ],
  company: [
    "Présentation de l’entreprise",
    [
      "Présentation de l’organisme d’accueil",
      "Présentation de l’organisme",
      "Organisme d’accueil",
      "Host organisation",
      "Host organization",
    ],
    "body",
    "Situez l’étude dans l’organisme d’accueil et précisez le périmètre de votre intervention.",
  ],
  literature: [
    "Synthèse bibliographique",
    [
      "Étude bibliographique",
      "Revue de littérature",
      "État de l’art",
      "Literature review",
    ],
    "body",
    "Reliez les travaux antérieurs à la question étudiée et citez vos sources.",
  ],
  methods: [
    "Matériel et méthodes",
    [
      "Matériels et méthodes",
      "Matériel et méthodologie",
      "Méthodologie",
      "Materials and methods",
    ],
    "body",
    "Précisez les appareils, les paramètres mesurés et les méthodes réellement utilisés.",
  ],
  practical: [
    "Étude pratique",
    [
      "Travail expérimental",
      "Étude expérimentale",
      "Résultats et discussion",
      "Experimental study",
    ],
    "body",
    "Présentez les observations, interprétez les résultats et discutez leurs limites.",
  ],
  conclusion: [
    "Conclusion générale",
    [
      "Conclusion",
      "Conclusions",
      "Conclusion et perspectives",
      "Conclusions et perspectives",
      "Conclusion générale et perspectives",
      "General conclusion",
      "Conclusion and outlook",
    ],
    "body",
    "Faites le bilan des résultats puis présentez les limites et les perspectives.",
  ],
  references: [
    "Références bibliographiques",
    [
      "Bibliographie",
      "Bibliographie et nétographie",
      "Bibliographie et netographie",
      "Bibliographie et webographie",
      "Références",
      "Bibliography",
      "References",
    ],
    "end",
    "Rassemblez les références réellement citées dans le rapport.",
  ],
  abstractFr: [
    "Résumé en français",
    ["Résumé", "Résumé français"],
    "end",
    "Sur la couverture arrière, résumez le projet en français et ajoutez les mots-clés.",
  ],
  abstractEn: [
    "Abstract en anglais",
    ["Abstract", "Summary", "English abstract"],
    "end",
    "Sur la couverture arrière, présentez l’abstract en anglais et ses mots-clés.",
  ],
  abstractAr: [
    "Résumé en arabe",
    ["ملخص", "الملخص", "المُلخّص"],
    "end",
    "Sur la couverture arrière, présentez le résumé en arabe et ses mots-clés.",
  ],
};

const computing = {
  title: "ISET de Zaghouan · Technologies de l’informatique, 2026",
  sections: [
    [
      "toc",
      "3–4",
      "Générez la table dans Word à partir des styles de titres, jusqu’à trois niveaux.",
    ],
    [
      "figures",
      "4",
      "Insérez la liste automatique des figures à partir des légendes.",
    ],
    [
      "tables",
      "4",
      "Insérez la liste automatique des tableaux à partir des légendes.",
    ],
    ["intro", "4"],
    ["conclusion", "4–5"],
    ["references", "5"],
    ["abstractFr", "3, 6"],
    ["abstractEn", "3, 6"],
    ["abstractAr", "3, 6"],
  ],
  format: {
    fonts: ["Calibri", "Times New Roman"],
    fontLevel: "advice",
    beforePt: 6,
    fontSize: 12,
    lineSpacing: 1.5,
    margins: { left: 2.5, right: 2, top: 2.5, bottom: 2.5 },
    gutter: 1,
    headingPt: 16,
    pages: "p. 6",
  },
  rules: {
    sectionOrder: [true, "2"],
    tocAutomatic: [true, "3–4"],
    figureListAutomatic: [true, "4, § 1.5"],
    tableListAutomatic: [true, "4, § 1.6"],
    tocMaxLevel: [3, "3–4"],
    chapterIntro: [true, "4"],
    chapterConclusion: [true, "4"],
    chapterUnnumberedEdges: [true, "4"],
    chapterSection: [true, "4", "advice"],
    chapterNumbering: ["decimal", "7"],
    headingNumberScheme: ["decimal", "7, § 2.5–2.6"],
    headingHierarchy: [true, "7"],
    figureCaption: ["below", "4"],
    tableCaption: ["above", "4"],
    abstractWordRange: [[100, 150], "6"],
    abstractKeywords: [true, "6"],
    webAccessDate: [true, "5"],
    startPageNumbering: ["lowerRomanFrontDecimalBody", "2, 8"],
    bodyAlignment: ["both", "6"],
    headingSizes: [[16, 14], "7"],
  },
  manual: [
    [
      "Page de garde",
      "Contrôlez le modèle du département, la spécialité, les auteurs, le jury et la date de soutenance.",
      "2–3",
    ],
    [
      "Pagination des parties",
      "Utilisez les chiffres romains pour les préliminaires, puis les chiffres arabes depuis l’introduction générale. Vérifiez séparément les annexes présentes.",
      "2, 8",
    ],
    [
      "Couverture arrière",
      "Comptez 100 à 150 mots par résumé. Vérifiez dans chacune des trois langues le contexte, les objectifs, la méthode, les résultats et les mots-clés.",
      "3, 6",
    ],
    [
      "Sources en ligne",
      "Pour chaque site effectivement consulté, indiquez son adresse et la date de consultation.",
      "5",
    ],
  ],
};

const process = {
  title: "ISET de Zaghouan · Génie des procédés, 2020–2021",
  sections: [
    ["thanks", "8, 11"],
    ["abbreviations", "8"],
    ["tables", "8"],
    ["figures", "8"],
    ["toc", "8, 11"],
    ["intro", "8, 11–12"],
    ["company", "8, 12"],
    ["literature", "8, 12"],
    ["methods", "8, 12–13"],
    ["practical", "8, 13"],
    ["conclusion", "8, 13"],
    ["references", "8–9, 13–14"],
    ["abstractFr", "8, 14"],
    ["abstractEn", "8, 14"],
    ["abstractAr", "8, 14"],
  ],
  format: {
    fonts: ["Times New Roman"],
    fontSize: 12,
    lineSpacing: 1.5,
    margins: { left: 2.5, right: 2, top: 2, bottom: 2 },
    pages: "p. 9–10",
  },
  rules: {
    sectionOrder: [true, "8"],
    headingHierarchy: [true, "10"],
    chapterNumbering: ["roman", "10"],
    headingNumberScheme: ["romanSections", "10"],
    figureCaption: ["below", "17"],
    tableCaption: ["above", "16"],
    abstractKeywords: [true, "14"],
    abstractKeywordsMax: [5, "14"],
    abstractOrder: [true, "14"],
    startPageNumbering: ["unnumberedFrontDecimalBody", "8–9"],
    bodyAlignment: ["both", "9"],
  },
  manual: [
    [
      "Page de garde",
      "Vérifiez le modèle de l’institut et les informations d’identification du projet et de ses encadrants.",
      "8, 11",
    ],
    [
      "Pagination des parties",
      "Laissez les préliminaires sans numéro. Utilisez les chiffres arabes de l’introduction aux références, puis les chiffres romains minuscules pour les annexes présentes.",
      "8–9",
    ],
    [
      "Classement des références",
      "Classez les références selon leur première apparition dans le texte.",
      "9, 13",
    ],
    [
      "Couverture arrière",
      "Vérifiez les trois résumés et limitez les mots-clés à cinq par langue.",
      "8, 14",
    ],
  ],
};

const business = {
  title: "ISET de Zaghouan · Administration des affaires, 2015",
  sections: [
    ["thanks", "4"],
    [
      "toc",
      "3, 5–6",
      "Placez un sommaire en tête ou utilisez la table détaillée à cet emplacement si elle tient sur trois pages.",
    ],
    ["intro", "6–7"],
    ["conclusion", "8"],
    ["references", "8–9"],
    ["abstractFr", "10"],
    ["abstractEn", "10"],
    ["abstractAr", "10"],
  ],
  format: {
    fonts: ["Times New Roman"],
    fontSize: 12,
    margins: { left: 2, right: 2, top: 2, bottom: 2 },
    pages: "p. 11",
  },
  rules: {
    sectionOrder: [true, "3"],
    tocAlternative: ["front-summary-end-toc", "3, 5–6"],
    abstractKeywords: [true, "10"],
    chapterIntro: [true, "11"],
    chapterConclusion: [true, "11"],
    headingHierarchy: [true, "11"],
    headingNumberScheme: ["decimal", "11", "advice"],
    startPageNumbering: ["startAtIntroduction", "11"],
  },
  manual: [
    [
      "Couverture et page de titre",
      "Vérifiez la couverture et la page de titre selon le modèle du département.",
      "3–4",
    ],
    [
      "Titres de chapitre",
      "Donnez à chaque chapitre un titre informatif et rappelez-le dans l’en-tête correspondant.",
      "11",
    ],
    [
      "Table des illustrations",
      "Si vous la préparez, placez-la après le sommaire ou après les annexes. Vérifiez les légendes, les numéros et les renvois aux pages.",
      "3, 6",
      "advice",
    ],
    [
      "Couverture arrière",
      "Relisez les résumés et les mots-clés dans les trois langues.",
      "10",
    ],
  ],
};

function chooseProfile(name, degree, declared) {
  // A free-text department name does not establish which degree the student is pursuing.
  if (degree === "Licence" || (declared && /\blicence\b/.test(name))) {
    if (/\btechnologies? informatique\b/.test(name)) return computing;
    if (/\bgenie procedes\b/.test(name)) return process;
    if (/\blicence appliquee administration affaires\b/.test(name))
      return business;
  }
  return null;
}

export function zaghouanReportProfile(name, degree, declared = false) {
  const policy = chooseProfile(name, degree, declared);
  if (!policy) return null;
  const guide = { title: policy.title };
  const reference = (pages) => "p. " + pages;
  const manual = policy.manual.map(
    ([title, action, pages, level = "required"]) => ({
      type: "manual",
      title,
      action,
      reference: reference(pages),
      level,
      guide,
    }),
  );
  const dsi =
    policy === computing && /\bdeveloppement systemes information\b/.test(name);
  if (policy === computing) {
    if (dsi) {
      manual.push({
        type: "manual",
        title: "Plan du développement informatique",
        action:
          "Suivant la démarche réellement employée, confrontez vos chapitres au modèle Scrum ou au modèle classique.",
        reference: reference("9–13"),
        level: "advice",
        guide,
      });
    }
    if (/\breseaux services informatiques\b/.test(name)) {
      manual.push({
        type: "manual",
        title: "Plan du projet réseaux",
        action:
          "Vérifiez l’enchaînement du contexte, de l’étude préalable, de la conception, de la mise en place et de la validation de la solution.",
        reference: reference("14–18"),
        level: "advice",
        guide,
      });
    }
  }
  return {
    process: policy === process,
    format: policy.format,
    formatGuide: guide,
    manual,
    sections: policy.sections.map(([key, pages, specific]) => {
      const [title, aliases, position, hint] = sections[key];
      return {
        key,
        ...(policy !== process && key.startsWith("abstract")
          ? { orderGroup: "abstracts" }
          : {}),
        title,
        aliases: [title, ...aliases],
        position,
        hint: specific || hint,
        level: "required",
        reference: reference(pages),
        guide,
      };
    }),
    chapterRules: Object.fromEntries(
      Object.entries({
        ...policy.rules,
        ...(dsi ? { softwareDesignDiagrams: [true, "10–12", "advice"] } : {}),
      }).map(([key, [value, pages, level = "required"]]) => [
        key,
        { value, level, reference: reference(pages), source: policy.title },
      ]),
    ),
  };
}
