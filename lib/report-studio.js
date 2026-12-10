import { roman } from "./word-numbering.js";
import { titlesFor, normalize, programName, profileFor } from "./catalog.js";
import { documentHeading } from "./document-language.js";
import { interview, interviewEnglish } from "./conversation.js";

export const reportFields = [
  "introDraft",
  "workflow",
  "entities",
  "topicSources",
  "studioFlow",
  "projectType",
  "existing",
  "stackLanguages",
  "frameworks",
  "delivery",
  "iterations",
  "validation",
  "actors",
  "architecture",
  "companyResearch",
  "companySource",
  "companyChecked",
  "chapterStyle",
  "reportVersion",
];
export function softwareProject(brief) {
  return /logiciel|software|application|informatique|développement|development/i.test(
    brief.projectType || "",
  );
}
export function scrumProject(brief) {
  return /^(?:scrum|agile scrum)$/i.test((brief.delivery || "").trim());
}
export function questionsFor(kind, en, facts) {
  const base = en ? interviewEnglish : interview;
  if (kind !== "report") return base;
  const q = (id, fr, label, prompt, question) => [
    id,
    en ? label : fr,
    en ? question : prompt,
  ];
  const get = (id) => base.find(([key]) => key === id);
  const questions = [
    q(
      "subject",
      "Sujet",
      "Topic",
      "Bonjour ! Quel sujet as-tu choisi pour ton PFE ? Même un titre provisoire suffit.",
      "Hi! What is your project about? A working title is fine.",
    ),
    q(
      "explanation",
      "Objectif",
      "Objective",
      "Pour qui réalises-tu ce projet ? Décris le problème concret et ce que tu voudrais améliorer.",
      "Who is this for? Describe the problem they face and what you want to improve.",
    ),
    q(
      "projectType",
      "Nature du projet",
      "Project type",
      "Quel type de projet as-tu réalisé ?",
      "What kind of project did you carry out?",
    ),
    q(
      "company",
      "Société d’accueil",
      "Host organisation",
      "Dans quelle société ou quel organisme as-tu travaillé ? Donne son nom exact pour que je puisse le rechercher.",
      "Which organisation hosted you? Give its exact name so I can look it up.",
    ),
    ...(facts.company
      ? [
          q(
            "companyResearch",
            "Source sur la société",
            "Company source",
            "J’ai recherché ton organisme. Quelle source correspond à la société où tu as travaillé ?",
            "I looked up your organisation. Which source describes your host?",
          ),
        ]
      : []),
    q(
      "existing",
      "Étude de l’existant",
      "Existing practice",
      "Comment les choses se passaient-elles avant ton projet ? Donne un exemple de difficulté observée.",
      "How did things work before your project? Give one difficulty you observed.",
    ),
    ...(softwareProject(facts)
      ? [
          q(
            "actors",
            "Besoins et acteurs",
            "Users and requirements",
            "Qui utilise ta solution et pour quelles actions ? Précise aussi une contrainte, comme le délai de réponse ou les droits d’accès.",
            "Who uses the solution, and for which tasks? Mention a constraint such as response time or access rights.",
          ),
          q(
            "stackLanguages",
            "Langages",
            "Languages",
            "Quels langages as-tu réellement utilisés ? Explique à quoi chacun a servi.",
            "Which programming languages did you use, and what was each one used for?",
          ),
          q(
            "frameworks",
            "Frameworks et outils",
            "Frameworks and tools",
            "Avec quels frameworks, bibliothèques ou bases de données as-tu travaillé ? Pourquoi les avoir choisis ?",
            "Which frameworks, libraries or databases did you use, and why did you choose them?",
          ),
        ]
      : []),
    q(
      "delivery",
      "Méthodologie",
      "Methodology",
      "Quelle démarche as-tu suivie sur le terrain ?",
      "Which approach did you actually use?",
    ),
    q(
      "method",
      "Déroulement",
      "Method in practice",
      scrumProject(facts)
        ? "Comment avez-vous organisé l’équipe, le backlog et les revues ?"
        : "Quelles étapes as-tu suivies et quels choix as-tu dû faire ?",
      "Describe the steps, decisions and responsibilities in your method.",
    ),
    ...(scrumProject(facts)
      ? [
          q(
            "iterations",
            "Sprints",
            "Sprints",
            "Quels sprints ont réellement eu lieu ? Pour chacun, indique l’objectif, le livrable et ce qui a été vérifié.",
            "Which sprints took place? Give each sprint’s objective, deliverable and verification.",
          ),
        ]
      : []),
    ...(softwareProject(facts)
      ? [
          q(
            "architecture",
            "Architecture et échanges",
            "Architecture and messages",
            "Raconte un scénario, dans l’ordre. Par exemple : « Le portail envoie la demande au serveur. Le serveur retourne le résultat au portail. » Quels échanges ont lieu dans ton projet ?",
            "Describe one real scenario in order. For example: “The portal sends a request to the server. The server returns the result to the portal.” What happens in your project?",
          ),
        ]
      : []),
    ...(facts.studioFlow === "plan" && softwareProject(facts)
      ? [
          q(
            "entities",
            "Classes et associations",
            "Classes and associations",
            "Quelles entités ton application mémorise-t-elle ? Décris une association, par exemple « Un dossier contient plusieurs pièces ».",
            "Which entities does your system store? Describe one relationship, such as “A case contains several documents”.",
          ),
          q(
            "workflow",
            "Activité métier",
            "Activity flow",
            "Décris un parcours métier dans l’ordre. Sépare les étapes par une flèche, puis indique les choix éventuels.",
            "Describe a workflow. Separate steps with arrows and mention any decisions.",
          ),
        ]
      : []),
    get("implementation"),
    q(
      "validation",
      "Vérification",
      "Validation",
      "Décris un test ou une vérification. Qu’attendais-tu, qu’as-tu observé et avec quelle preuve ?",
      "Describe one check or test. What was expected, what happened and what evidence did you keep?",
    ),
    q(
      "models",
      "Diagrammes",
      "Diagrams",
      "Quelles relations veux-tu montrer au jury ? Ajoute les acteurs, composants ou échanges réels et vérifie ton schéma.",
      "Which relationships will you show the jury? Add the actual participants, components or messages, then review the diagram.",
    ),
    get("results"),
    get("limits"),
    q(
      "sources",
      "Références",
      "References",
      "Quelles sources as-tu consultées ? Donne le titre, le lien et la date de consultation pour chaque site.",
      "Which references did you consult? For each website give the title, link and access date.",
    ),
    get("student"),
  ];
  if (facts.studioFlow !== "plan") return questions;
  const details = questions.filter(
    ([id]) =>
      ![
        "subject",
        "company",
        "projectType",
        "companyResearch",
        "delivery",
      ].includes(id),
  );
  const pending = new Map(details.map((v) => [v[0], v]));
  const content = [];
  for (const chapter of facts.outline || []) {
    for (const section of chapter.sections) {
      if (pending.has(section.field)) {
        content.push(pending.get(section.field));
        pending.delete(section.field);
      }
    }
    if (
      softwareProject(facts) &&
      chapter.sections.some((s) => s.field === "architecture") &&
      pending.has("models")
    ) {
      content.push(pending.get("models"));
      pending.delete("models");
    }
    content.push(
      q(
        "write-" + chapter.id,
        chapter.title,
        chapter.title,
        "Voici le texte de ce chapitre. Relis-le, place les figures et valide-le quand il te convient.",
        "Review this chapter, place its figures and approve it when you are satisfied.",
      ),
    );
  }
  return [
    q(
      "opening",
      "Ton projet",
      "Your project",
      "Parle-moi de ton sujet, de ta société d’accueil, de ta faculté et de ta filière. Tu peux tout dire dans le même message.",
      "Tell me about your topic, host, institution and programme in one message.",
    ),
    q(
      "outline",
      "Le plan proposé",
      "Proposed outline",
      "Voici le squelette de ton rapport. Est-ce qu’il te convient ? Tu peux encore changer les titres, les rubriques et leur ordre.",
      "Here is your report outline. Does it fit your project? You can still change titles, sections and their order.",
    ),
    ...content,
    ...pending.values(),
  ];
}
export function guidedChapters(brief, section, track, kind = "report") {
  if (kind === "report" && brief.outline?.length)
    return brief.outline.map((c) => c.title);
  if (
    kind !== "report" ||
    !brief.reportVersion ||
    !softwareProject(brief) ||
    (!/(informatique|informatiqu|information|logiciel|comput|numerique|digital|software|libre)/.test(
      normalize(programName(section, track)),
    ) &&
      !section?.startsWith("libre:"))
  )
    return titlesFor(section, track, kind);
  return scrumProject(brief)
    ? [
        "Cadre général du projet",
        "Besoins et préparation du projet",
        "Réalisation des sprints",
        "Tests et bilan des livraisons",
      ]
    : [
        "Cadre général du projet",
        "Étude préalable et besoins",
        "Conception de la solution",
        "Réalisation et environnement technique",
        "Tests et validation",
      ];
}
export function studioTitle(title, language) {
  const en = {
    "Cadre général du projet": "Project background",
    "Besoins et préparation du projet": "Requirements and project preparation",
    "Réalisation des sprints": "Sprint implementation",
    "Tests et bilan des livraisons": "Testing and delivery review",
    "Étude préalable et besoins": "Existing system and requirements",
    "Conception de la solution": "Solution design",
    "Réalisation et environnement technique":
      "Implementation and technical environment",
    "Tests et validation": "Testing and validation",
  };
  return (language === "en" && en[title]) || documentHeading(title, language);
}
export function companyReference(b) {
  return b.companySource && b.companyResearch
    ? [
        b.company,
        b.companySource,
        b.companyChecked &&
          (b.language === "en" ? "Accessed on " : "Consulté le ") +
            b.companyChecked,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
}

export function chapterNumber(b, section, track, n) {
  const useRoman =
    b.chapterStyle === "roman" ||
    (b.chapterStyle !== "decimal" &&
      profileFor(section, track).chapterRules?.headingNumberScheme?.value ===
        "romanSections");
  return useRoman ? roman(n) : String(n);
}
