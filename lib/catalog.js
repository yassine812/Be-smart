import national from "../data/tunisia-programs.json" with { type: "json" };
import publicSources from "../data/public-guides.json" with { type: "json" };
import otherSources from "../data/other-public-guides.json" with { type: "json" };
import humanities from "../data/humanities-guides.json" with { type: "json" };

export const kinds = { report: "Rapport", slides: "Présentation" };
export const defaultBrief = {
  subject: "",
  explanation: "",
  student: "",
  company: "",
  method: "",
  implementation: "",
  results: "",
  limits: "",
  sources: "",
  ack: "",
  abstractEn: "",
  abstractAr: "",
};
export const schools = national.schools;
export const directory = national.sources[0];
export const programCount = schools.reduce(
  (sum, s) => sum + s.programs.length,
  0,
);
export const sources = [
  ...new Map(
    [...publicSources, ...otherSources, ...humanities].map((g) => [g.id, g]),
  ).values(),
];
const byId = new Map(schools.map((s) => [s.id, s]));
export const normalFormat = {
  fonts: ["Times New Roman"],
  fontSize: 12,
  lineSpacing: 1.5,
  margins: { left: 2.5, right: 2.5, top: 2.5, bottom: 2.5 },
};
export function normalize(s) {
  return String(s ?? "")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
export function titleText(s) {
  return normalize(s).replace(
    /^(?:(?:chapitre|chapter|partie|part|section) )?(?:\d+(?: \d+)*|[ivxl]+) /,
    "",
  );
}
export function programKey(p) {
  return JSON.stringify([p.degree, p.name]);
}
export function schoolFor(id) {
  return byId.get(id);
}
export function schoolName(id) {
  return (
    schoolFor(id)?.name ||
    (typeof id === "string" && id.startsWith("libre:")
      ? id.slice(6)
      : "Établissement à préciser")
  );
}
export function programFor(id, key) {
  const s = byId.get(id);
  return s?.programs.find((p) => programKey(p) === key);
}
export function programName(id, key) {
  return (
    programFor(id, key)?.name ||
    (typeof key === "string" && key.startsWith("libre:")
      ? key.slice(6)
      : "Parcours à préciser")
  );
}
export function validSelection(id, key) {
  if (
    typeof id !== "string" ||
    typeof key !== "string" ||
    id.length > 230 ||
    key.length > 900
  )
    return false;
  const custom = (s) =>
    s.startsWith("libre:") &&
    s.slice(6).trim().length >= 2 &&
    s.slice(6).trim().length <= 220;
  if (custom(id)) return custom(key);
  return !!byId.get(id) && (custom(key) || !!programFor(id, key));
}
export const genericSchool = "libre:Parcours général",
  genericProgram = "libre:Projet de fin d’études";
export function historicalProfile(id, track) {
  return validSelection(id, track)
    ? [id, track]
    : [
        byId.has("atofu-8241") && ["SEG", "TI", "GPR"].includes(id)
          ? "atofu-8241"
          : genericSchool,
        "libre:" + String(track || "Parcours à préciser").slice(0, 220),
      ];
}
export function canonical(s) {
  return normalize(s)
    .split(" ")
    .filter(
      (w) =>
        ![
          "d",
          "de",
          "du",
          "des",
          "en",
          "et",
          "l",
          "la",
          "le",
          "les",
          "a",
        ].includes(w),
    )
    .join(" ");
}
const contains = (a, b) => b && (" " + a + " ").includes(" " + b + " ");
const schoolGuides = new Map();
for (const s of schools) {
  const name = canonical(s.name);
  schoolGuides.set(
    s.id,
    sources.filter(
      (g) =>
        g.schoolId === s.id ||
        g.schoolIds?.includes(s.id) ||
        [g.school, ...(g.schoolAliases || [])].some(
          (alias) => canonical(alias) === name,
        ),
    ),
  );
}
export function matchingGuides(id, track, kind) {
  const p = programFor(id, track);
  if (!p) return [];
  const name = canonical(p.name),
    degree = canonical(p.degree);
  return (schoolGuides.get(id) || []).filter(
    (g) =>
      g.kind === kind &&
      (!g.programTerms?.length ||
        g.programTerms.some((t) => contains(name, canonical(t)))) &&
      (!g.degreeTerms?.length ||
        g.degreeTerms.some((t) => contains(degree, canonical(t)))),
  );
}
export function guidesAt(id) {
  return schoolGuides.get(id) || [];
}
const generalHeadings = [
  [
    "Introduction générale",
    ["Introduction générale", "Introduction"],
    "Présentez le contexte, le besoin et l’objectif du projet.",
    "body",
  ],
  [
    "Conclusion et perspectives",
    ["Conclusion générale", "Conclusion", "Conclusion et perspectives"],
    "Reliez les résultats à l’objectif, puis indiquez une limite ou une perspective.",
    "body",
  ],
  [
    "Références bibliographiques",
    ["Bibliographie", "Références", "Références bibliographiques", "Sources"],
    "Rassemblez les références effectivement consultées.",
    "end",
  ],
  [
    "Table des matières",
    ["Sommaire", "Table des matières"],
    "Insérez une table des matières et actualisez-la dans Word.",
    "front",
  ],
];
function localWorkshop(id, track, kind) {
  if (kind !== "report" || id !== "atofu-8241") return null;
  const program = programFor(id, track);
  if (program?.degree !== "Licence") return null;
  const name = canonical(program.name);
  const computing = name.includes("technologies informatique"),
    process = name.includes("genie procedes");
  if (!computing && !process) return null;
  const extra = computing
    ? [
        [
          "Liste des figures",
          ["Table des figures", "Table des illustrations"],
          "Générez la liste à partir des légendes des figures utilisées.",
          "front",
        ],
        [
          "Liste des tableaux",
          ["Table des tableaux"],
          "Générez la liste à partir des légendes des tableaux utilisés.",
          "front",
        ],
      ]
    : [
        [
          "Présentation de l’entreprise",
          ["Organisme d’accueil", "Présentation de l’organisme"],
          "Situez le périmètre de votre étude dans l’organisme d’accueil.",
          "body",
        ],
        [
          "Synthèse bibliographique",
          ["État de l’art", "Travaux antérieurs"],
          "Expliquez les travaux consultés qui justifient votre démarche.",
          "body",
        ],
        [
          "Matériel et méthodes",
          ["Matériels et méthodes", "Méthodologie"],
          "Indiquez les équipements et la méthode effectivement employés.",
          "body",
        ],
        [
          "Étude pratique",
          ["Réalisation", "Travail expérimental"],
          "Présentez vos observations, résultats et limites.",
          "body",
        ],
      ];
  const abstracts = [
    [
      "Résumé en français",
      ["Résumé"],
      "Résumez le problème, la méthode et les résultats en français.",
      "end",
    ],
    [
      "Abstract en anglais",
      ["Abstract", "Summary"],
      "Ajoutez la version anglaise validée du résumé et ses mots-clés.",
      "end",
    ],
    [
      "Résumé en arabe",
      ["ملخص", "الملخص"],
      "Ajoutez la version arabe validée du résumé et ses mots-clés.",
      "end",
    ],
  ];
  return {
    process,
    extra: [...extra, ...abstracts],
    format: {
      fonts: computing ? ["Calibri", "Times New Roman"] : ["Times New Roman"],
      fontSize: 12,
      lineSpacing: 1.5,
      margins: {
        left: 2.5,
        right: 2,
        top: computing ? 2.5 : 2,
        bottom: computing ? 2.5 : 2,
      },
      ...(computing ? { gutter: 1, headingPt: 16 } : {}),
    },
  };
}
export function profileFor(id, track, kind = "report") {
  const guides = matchingGuides(id, track, kind),
    sections = [],
    manual = [],
    seen = new Set();
  let format = {},
    formatGuide;
  for (const g of guides) {
    if (g.format && !formatGuide) {
      format = g.format;
      formatGuide = g;
    }
    for (const rule of g.rules) {
      const entry = { ...rule, guide: g };
      if (rule.type !== "heading") {
        manual.push(entry);
        continue;
      }
      const key = normalize(rule.title);
      if (seen.has(key)) continue;
      seen.add(key);
      const position = /sommaire|table des mati|remerciement|liste des/i.test(
        key,
      )
        ? "front"
        : /bibliogra|references|annex|abstract|resume/i.test(key)
          ? "end"
          : "body";
      sections.push({
        ...entry,
        aliases: [...new Set([rule.title, ...rule.aliases])],
        hint: rule.action,
        position,
      });
    }
  }
  if (kind === "report" && !sections.length)
    for (const [title, aliases, hint, position] of generalHeadings)
      sections.push({ title, aliases, hint, position, level: "advice" });
  const workshop = guides.length ? null : localWorkshop(id, track, kind);
  if (workshop)
    for (const [title, aliases, hint, position] of workshop.extra)
      sections.push({
        title,
        aliases: [title, ...aliases],
        hint,
        position,
        level: "advice",
      });
  return {
    guides,
    sections,
    manual,
    format: workshop?.format || format,
    formatGuide,
    workshop: !!workshop,
  };
}
export function outputFormat(id, track) {
  const f = profileFor(id, track).format;
  return {
    ...normalFormat,
    ...f,
    margins: { ...normalFormat.margins, ...f.margins },
  };
}
export function titlesFor(id, track, kind = "report") {
  const sections = profileFor(id, track, kind).sections;
  if (localWorkshop(id, track, kind)?.process)
    return [
      "Présentation de l’entreprise",
      "Synthèse bibliographique",
      "Matériel et méthodes",
      "Étude pratique",
    ];
  const method = sections.find((r) => /^Matériel et méthod/i.test(r.title));
  if (method && sections.some((r) => r.title === "Discussion"))
    return [method.title, "Résultats", "Discussion"];
  const name = normalize(programName(id, track));
  if (/design|architecture d interieur|arts|cinema|audiovisuel/.test(name))
    return [
      "Contexte et intention",
      "Recherche et références",
      "Développement de la proposition",
      "Production finale et bilan",
    ];
  if (
    /sante|medecine|infirm|biolog|pharma|physiother|chimie|agronom|procedes/.test(
      name,
    )
  )
    return [
      "Contexte et question étudiée",
      "Matériel et méthodes",
      "Travail réalisé",
      "Résultats et discussion",
    ];
  if (
    /informatique|logiciel|reseau|telecom|ingenierie|genie|computer|automatique|industri/.test(
      name,
    )
  )
    return [
      "Contexte et besoins",
      "Conception et choix techniques",
      "Réalisation",
      "Tests et résultats",
    ];
  if (/droit|lettres|langue|histoire|sociolog|education|journalisme/.test(name))
    return [
      "Contexte et problématique",
      "Cadre d’analyse et méthode",
      "Étude menée",
      "Résultats et discussion",
    ];
  return [
    "Contexte et problématique",
    "Démarche et méthode",
    "Contribution personnelle",
    "Résultats et discussion",
  ];
}
