import { zaghouanReportProfile } from "./zaghouan-report.js";
import national from "../data/tunisia-programs.json" with { type: "json" };
import publicSources from "../data/public-guides.json" with { type: "json" };
import otherSources from "../data/other-public-guides.json" with { type: "json" };
import additionalReports from "../data/additional-report-guides.json" with { type: "json" };
import defenseSearchCoverage from "../data/defense-search-coverage.json" with { type: "json" };
import searchCoverage from "../data/guide-search-coverage.json" with { type: "json" };
import additionalDefenses from "../data/defense-addendum.json" with { type: "json" };
import defenses from "../data/defense-guides.json" with { type: "json" };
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
const guideIndex = new Map(
  [...publicSources, ...otherSources, ...humanities, ...additionalReports].map(
    (g) => [g.id, g],
  ),
);
for (const guide of [...defenses, ...additionalDefenses]) {
  const previous = guideIndex.get(guide.id);
  guideIndex.set(guide.id, {
    ...previous,
    ...guide,
    rules: guide.rules?.length ? guide.rules : previous?.rules || [],
  });
}
export const sources = [...guideIndex.values()];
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
    sources.filter((g) => {
      if (g.schoolId || g.schoolIds?.length)
        return g.schoolId === s.id || g.schoolIds?.includes(s.id);
      return [g.school, ...(g.schoolAliases || [])].some(
        (alias) => canonical(alias) === name,
      );
    }),
  );
}
export function matchingGuides(id, track, kind) {
  const custom =
    typeof track === "string" && track.startsWith("libre:")
      ? track.slice(6).trim()
      : "";
  const p =
    programFor(id, track) || (custom && { name: custom, degree: custom });
  if (!p) return [];
  return (schoolGuides.get(id) || []).filter(
    (g) => g.kind === kind && appliesToProgram(g, p),
  );
}
function appliesToProgram(guide, p) {
  const name = canonical(p.name),
    degree = canonical(p.degree);
  return (
    (!guide.programTerms?.length ||
      guide.programTerms.some((t) => contains(name, canonical(t)))) &&
    (!guide.degreeTerms?.length ||
      guide.degreeTerms.some((t) => contains(degree, canonical(t))))
  );
}
export function coverageNotices(id, track) {
  const p = programFor(id, track);
  return p
    ? searchCoverage.notices.filter(
        (n) => n.schoolId === id && appliesToProgram(n, p),
      )
    : [];
}
export function coverageCounts() {
  const result = {
    searched: searchCoverage.schoolIds.length,
    searchedDefenses: defenseSearchCoverage.schoolIds.length,
    report: 0,
    slides: 0,
  };
  for (const school of schools) {
    const guides = schoolGuides.get(school.id);
    for (const kind of ["report", "slides"]) {
      if (
        guides.some(
          (g) =>
            g.kind === kind &&
            school.programs.some((p) => appliesToProgram(g, p)),
        ) ||
        (kind === "report" &&
          school.id === "atofu-8241" &&
          school.programs.some((p) =>
            localWorkshop(school.id, programKey(p), kind),
          ))
      )
        result[kind]++;
    }
  }
  return result;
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
  return zaghouanReportProfile(
    canonical(program?.name || programName(id, track)),
    program?.degree,
    track?.startsWith("libre:"),
  );
}
export function profileFor(id, track, kind = "report") {
  const guides = matchingGuides(id, track, kind),
    sections = [],
    manual = [],
    seen = new Set(),
    chapterRules = {};
  let format = {},
    formatGuide;
  for (const g of guides) {
    if (g.format && !formatGuide) {
      format = g.format;
      formatGuide = g;
    }
    for (const [key, rule] of Object.entries(g.chapterRules || {}))
      chapterRules[key] ??= { ...rule, source: g.title, url: g.url };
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
        position: rule.position || position,
      });
    }
  }
  const workshop = localWorkshop(id, track, kind);
  if (workshop) {
    const localHeadings = new Set(
      workshop.sections.map((r) => normalize(r.title)),
    );
    const complementary = sections.filter(
      (r) => !localHeadings.has(normalize(r.title)),
    );
    sections.splice(0, sections.length, ...workshop.sections, ...complementary);
    manual.push(...workshop.manual);
  } else if (kind === "report" && !sections.length) {
    for (const [title, aliases, hint, position] of generalHeadings)
      sections.push({ title, aliases, hint, position, level: "advice" });
  }
  return {
    guides,
    sections,
    manual,
    format: workshop?.format || format,
    formatGuide: workshop?.formatGuide || formatGuide,
    chapterRules: { ...chapterRules, ...workshop?.chapterRules },
    workshop: !!workshop,
  };
}
// Supplement a partially documented report during review. Existing rule indexes
// are also used when applying a correction, so additions follow the source rules.
export function reviewProfileFor(id, track, kind = "report") {
  const profile = profileFor(id, track, kind);
  if (kind !== "report" || !profile.guides.length) return profile;
  const covered = new Set(
    profile.sections.flatMap((section) => section.aliases.map(normalize)),
  );
  const additions = generalHeadings
    .filter(
      ([, aliases]) => !aliases.some((label) => covered.has(normalize(label))),
    )
    .map(([title, aliases, hint, position]) => ({
      title,
      aliases,
      hint,
      position,
      level: "advice",
      reviewOnly: true,
    }));
  return additions.length
    ? { ...profile, sections: [...profile.sections, ...additions] }
    : profile;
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
