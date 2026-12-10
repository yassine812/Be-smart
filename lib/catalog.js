import guides from "../data/guides.json";
export { guides };
export const kinds = { report: "Rapport", slides: "Présentation" };
export const oral = [
  {
    name: "ISET Siliana",
    year: "2025",
    title: "Préparer le support et l’oral",
    page: "§ 7, Soutenance",
    url: "https://isetsl.rnu.tn/fr/article/656/stages",
    text: "À Siliana, le repère annoncé est de 15 à 20 minutes. Prévoyez un plan et numérotez les diapositives. Préférez des caractères lisibles et peu de texte.",
  },
  {
    name: "MIT Tunis",
    year: "2024–2025",
    title: "Ce que le jury observe",
    page: "p. 27, § 4.3.5",
    url: "https://admin.mit-monplaisir.tn/media/uploads/2022/04/25/livret_licences2021-2022-2-1-1.pdf#page=27",
    text: "Le jury de licence apprécie l’explication de la démarche, la qualité des supports visuels, la synthèse et le respect du temps attribué.",
  },
  {
    name: "ESIET / UAS",
    year: "2022",
    title: "Mettre en valeur sa contribution",
    page: "p. 13–14",
    url: "https://uas.ens.tn/wp-content/uploads/2022/09/GUIDE-DES-STAGES-ESIET.pdf#page=13",
    text: "Le guide du cycle ingénieur prévoit 20 minutes d’exposé et 40 minutes de débat. Il propose environ 10 à 12 diapositives et conseille d’expliquer sa contribution et les perspectives.",
  },
];
export const tracks = {
  TI: ["DSI · Méthode classique", "DSI · Scrum", "RSI · Réseaux et systèmes"],
  GPR: ["Génie des procédés"],
  SEG: ["Administration des affaires"],
};
export function normalize(s) {
  return String(s)
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
export function titleText(s) {
  return normalize(s).replace(
    /^(?:(?:chapitre|partie|section) )?(?:\d+(?: \d+)*|[ivxl]+) /,
    "",
  );
}
export function titlesFor(section, track) {
  if (section === "TI" && track === tracks.TI[1])
    return [
      "Cadre du projet",
      "Préparation du projet et backlog",
      "Réalisation des sprints",
      "Tests et validation",
    ];
  if (section === "TI" && track === tracks.TI[2])
    return [
      "Cadre du projet",
      "Étude préalable et choix techniques",
      "Conception et mise en place",
      "Tests et validation",
    ];
  if (section === "TI")
    return [
      "Organisme d’accueil et contexte",
      "Étude préalable et besoins",
      "Conception de la solution",
      "Réalisation",
      "Tests et validation",
    ];
  if (section === "GPR")
    return [
      "Présentation de l’entreprise",
      "Synthèse bibliographique",
      "Matériel et méthodes",
      "Étude pratique et discussion",
    ];
  return [
    "Organisme d’accueil et contexte",
    "Démarche et missions réalisées",
    "Analyse des résultats et recommandations",
  ];
}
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
