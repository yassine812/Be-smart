import {
  canonical,
  normalize,
  programKey,
  schools,
  programName,
  schoolName,
  profileFor,
} from "./catalog.js";
import { guidedChapters, studioTitle } from "./report-studio.js";
import { documentHeading } from "./document-language.js";

const labels = {
  companyResearch: ["Organisme d’accueil", "Host organisation"],
  existing: ["Fonctionnement actuel", "Current practice"],
  explanation: ["Problème et objectifs", "Problem and objectives"],
  actors: ["Acteurs et cas d’utilisation", "Actors and use cases"],
  method: ["Démarche retenue", "Method and rationale"],
  architecture: ["Scénario et échanges", "Scenario and interactions"],
  entities: ["Modèle de classes", "Class model"],
  workflow: ["Déroulement de l’activité", "Activity flow"],
  stackLanguages: ["Langages utilisés", "Programming languages"],
  frameworks: ["Environnement technique", "Technical environment"],
  implementation: ["Réalisation du projet", "Project implementation"],
  validation: ["Protocole de vérification", "Validation procedure"],
  results: ["Résultats observés", "Observed results"],
  limits: ["Limites et perspectives", "Limitations and future work"],
  iterations: ["Organisation des sprints", "Sprint organisation"],
  literature: ["Travaux antérieurs", "Related research"],
};
const structuralTitles = [
  "Introduction générale",
  "Conclusion et perspectives",
  "Références bibliographiques",
  "Résumé",
  "Abstract",
  "ملخص",
  "Table des matières",
  "Liste des figures",
  "Liste des tableaux",
];
export function cleanOutline(value) {
  if (!Array.isArray(value) || !value.length || value.length > 10)
    throw Error("Prévoyez entre un et dix chapitres.");
  const seen = new Set(
    structuralTitles.flatMap((t) => [
      normalize(t),
      normalize(documentHeading(t, "en")),
    ]),
  );
  const ids = new Set();
  return value.map((c) => {
    const title = typeof c?.title === "string" && c.title.trim();
    if (
      !title ||
      title.length > 85 ||
      !normalize(title) ||
      seen.has(normalize(title)) ||
      ["__proto__", "constructor", "prototype"].includes(title)
    )
      throw Error(
        "Chaque chapitre doit avoir un titre distinct de 1 à 85 caractères.",
      );
    if (
      !/^ch-[a-z0-9-]{1,40}$/.test(c.id) ||
      ids.has(c.id) ||
      !Array.isArray(c.sections) ||
      !c.sections.length ||
      c.sections.length > 12
    )
      throw Error("Chapitre ou rubriques invalides.");
    seen.add(normalize(title));
    ids.add(c.id);
    const sub = new Set();
    return {
      id: c.id,
      title,
      sections: c.sections.map((s) => {
        if (
          typeof s?.title !== "string" ||
          !s.title.trim() ||
          s.title.trim().length > 85 ||
          sub.has(normalize(s.title)) ||
          !Object.hasOwn(labels, s.field)
        )
          throw Error("Vérifiez les intitulés des rubriques du chapitre.");
        sub.add(normalize(s.title));
        return { field: s.field, title: s.title.trim() };
      }),
    };
  });
}
export function proposeOutline(b, school, track) {
  const en = b.language === "en",
    soft = /logiciel|software/i.test(b.projectType);
  const titles = guidedChapters({ ...b, outline: undefined }, school, track);
  return titles.map((name, i) => {
    const t = normalize(name);
    let fields;
    if (/bibliograph|recherche et ref/.test(t))
      fields = ["literature", "explanation"];
    else if (/discussion|resultat|validation|bilan des livraisons/.test(t))
      fields = ["validation", "results", "limits"];
    else if (/sprint/.test(t))
      fields = [
        "iterations",
        "architecture",
        "entities",
        "workflow",
        "implementation",
      ];
    else if (/conception/.test(t))
      fields = soft
        ? ["architecture", "entities", "workflow"]
        : ["method", "implementation"];
    else if (/preparation|prealable/.test(t))
      fields = ["existing", "actors", "method"];
    else if (/method|demarche/.test(t)) fields = ["method", "validation"];
    else if (
      /realis|developp|production|contribution|pratique|travail realise|etude menee/.test(
        t,
      )
    )
      fields = soft
        ? ["stackLanguages", "frameworks", "implementation"]
        : ["method", "implementation", "results"];
    else
      fields =
        i === 0
          ? [
              ...(b.company ? ["companyResearch"] : []),
              "existing",
              "explanation",
            ]
          : ["explanation", "method"];
    const subject = (b.subject || "").trim();
    return {
      id: "ch-" + (i + 1),
      title: studioTitle(name, b.language),
      sections: fields.map((field) => {
        let title = labels[field][en ? 1 : 0];
        if (field === "explanation" && subject && subject.length < 59)
          title = (en ? "Objectives · " : "Objectifs · ") + subject;
        if (field === "companyResearch" && b.company?.length < 52)
          title =
            (en ? "Project setting at " : "Cadre du projet chez ") +
            b.company.replace(/[.]$/, "");
        return { field, title };
      }),
    };
  });
}
export function openingDetails(text, currentSchool, currentTrack) {
  const segments = text
    .split(
      /[\n;]+|[.!?]\s+(?=(?:je |mon |ma |my |i |société|filière|faculté))|,\s*(?=(?:je |chez |à |en |fili[eè]re|section|facult|soci[eé]t[eé]|company|at |my ))/i,
    )
    .map((s) => s.trim())
    .filter(Boolean);
  const schoolTokens = canonical(text),
    matches = schools.filter((s) => {
      const n = canonical(s.name),
        words = n.split(" ");
      const town = words.at(-1);
      return (
        (n.length > 7 && schoolTokens.includes(n)) ||
        (["atofu-7669", "atofu-7997", "atofu-7957", "atofu-8457"].includes(
          s.id,
        ) &&
          (" " + schoolTokens + " ").includes(
            " " +
              {
                "atofu-7669": "insat",
                "atofu-7997": "fst",
                "atofu-7957": "enit",
                "atofu-8457": "esprit",
              }[s.id] +
              " ",
          )) ||
        (n.includes("etudes technologiques") &&
          schoolTokens.includes("iset " + town))
      );
    });
  const school =
    matches.length === 1
      ? matches[0]
      : schools.find((s) => s.id === currentSchool);
  const hay = normalize(text);
  const programs = (school?.programs || []).filter((p) => {
    const name = normalize(p.name.split(/—/).at(-1));
    const acronym = canonical(p.name.split(/—/).at(-1))
      .split(" ")
      .map((w) => w[0])
      .join("");
    return (
      name.length > 5 &&
      (hay.includes(name) ||
        (acronym.length >= 3 &&
          (" " + hay + " ").includes(" " + acronym + " ")))
    );
  });
  const company =
    text
      .match(
        /(?:\bchez\s+|(?:société|entreprise|company|host(?: organisation)?|organisme|société mte3i|الشركة)\s*(?:[:=]|is|est|هي)\s*|(?:internship|interning|work|worked|stage)\s+(?:at|with|chez)\s+)([^.;,،\n]+)/iu,
      )?.[1]
      ?.trim() || "";
  const subject = (
    segments.find((s) =>
      /^(?:(?:mon|my)\s+)?(?:sujet|topic|subject|projet)\b/i.test(s),
    ) ||
    segments[0] ||
    ""
  )
    .replace(
      /^(?:(?:mon|my)\s+)?(?:sujet|topic|subject|projet|pfe)(?: de PFE)?\s*(?:est|is|porte sur|[:=])\s*/iu,
      "",
    )
    .split(/\s+chez\s+|\s+à l[’'](?:ISET|université)/iu)[0]
    .trim();
  return {
    subject,
    company,
    section: school?.id || currentSchool,
    track:
      programs.length === 1
        ? programKey(programs[0])
        : school?.id === currentSchool
          ? currentTrack
          : "",
  };
}
export function frontMatter(b, section, track) {
  const p = profileFor(section, track),
    en = b.language === "en";
  const headings = p.sections.map((s) => s.title);
  const list = [
    ...new Set(
      headings.filter((t) =>
        /^(?:sommaire|table des matières|liste des figures|liste des tableaux)$/i.test(
          t,
        ),
      ),
    ),
  ];
  if (!list.some((t) => /sommaire|table des matières/i.test(t)))
    list.unshift("Table des matières");
  for (const t of ["Liste des figures", "Liste des tableaux"])
    if (!list.includes(t)) list.push(t);
  return {
    institution: schoolName(section),
    programme: programName(section, track),
    lists: list.map((t) => documentHeading(t, en ? "en" : "fr")),
    ack: !!b.ack || headings.some((t) => /remerciement/i.test(t)),
    synthesis: headings.includes("Synthèse"),
  };
}

export function reviseOutline(plan, message, en = false) {
  const normal = message.trim().replace(/[.!?]+$/, "");
  const number = (token) => {
    if (/^\d+$/.test(token)) return Number(token) - 1;
    return [
      "I",
      "II",
      "III",
      "IV",
      "V",
      "VI",
      "VII",
      "VIII",
      "IX",
      "X",
    ].indexOf(token.toUpperCase());
  };
  const chapterNo = "(?:le\\s+|the\\s+)?(?:chapitre|chapter)\\s+([ivx]+|\\d+)";
  let m = normal.match(
    new RegExp(
      "^(?:renomme(?:r)?|rename)\\s+" + chapterNo + "\\s+(?:en|to|as)\\s+(.+)$",
      "i",
    ),
  );
  if (m && plan[number(m[1])])
    return cleanOutline(
      plan.map((c, i) =>
        i === number(m[1])
          ? { ...c, title: m[2].replace(/^[«“\"]|[»”\"]$/g, "").trim() }
          : c,
      ),
    );
  m = normal.match(
    new RegExp(
      "^(?:déplace(?:r)?|move)\\s+" +
        chapterNo +
        "\\s+(avant|après|before|after)\\s+" +
        chapterNo +
        "$",
      "i",
    ),
  );
  if (m) {
    const a = plan[number(m[1])],
      b = plan[number(m[3])];
    if (a && b && a !== b) {
      const result = plan.filter((c) => c !== a);
      result.splice(
        result.indexOf(b) + Number(/après|after/i.test(m[2])),
        0,
        a,
      );
      return result;
    }
  }
  m = normal.match(
    new RegExp(
      "^(?:ajoute(?:r)?|add)\\s+(?:la rubrique|une rubrique|section)\\s+(.+?)\\s+(?:au|dans le|to)\\s+" +
        chapterNo +
        "$",
      "i",
    ),
  );
  if (m && plan[number(m[2])])
    return cleanOutline(
      plan.map((c, i) =>
        i === number(m[2])
          ? {
              ...c,
              sections: [
                ...c.sections,
                { field: "implementation", title: m[1] },
              ],
            }
          : c,
      ),
    );
  throw Error(
    en
      ? "Try “Rename chapter II to Requirements”, or edit the chapter above."
      : "Essaie « Renomme le chapitre II en Étude des besoins » ou modifie directement le chapitre.",
  );
}
