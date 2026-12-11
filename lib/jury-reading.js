// Public awards describe individual projects. Only the matched faculty guide
// supplies programme requirements, independently of these examples.
import { normalize } from "./catalog.js";
const rne =
  "https://home.registre-entreprises.tn/le-registre-national-des-entreprises-decerne-des-prix-dencouragement-aux-laureats-de-ledition-2025-de-son-prix/";
const examples = [
  {
    school: "atofu-7605",
    degree: /architect/,
    fr: "Dans son mémoire sur un pôle multimodal à Tunis, Mouhib Ouhibi relie la congestion et les correspondances aux choix de circulation dans son projet. Comparez, dans votre mémoire, un constat de terrain avec la décision de conception qu’il justifie.",
    en: "In his thesis on a multimodal hub in Tunis, Mouhib Ouhibi connects congestion and transfers to the circulation plan. Compare one field observation with the design decision it supports in your thesis.",
    url: "https://heyzine.com/flip-book/8fbd50d15b.html",
    label: "ENAU · Mémoire de Mouhib Ouhibi",
  },
  {
    school: "atofu-7689",
    degree: /mast/,
    fr: "Le premier prix 2025 du RNE en gestion a distingué un travail sur les normes IFRS S1 et S2 et le reporting ESG tunisien. Pour votre propre sujet, précisez comment votre cadre d’analyse s’applique au terrain étudié.",
    en: "The RNE’s 2025 first prize in management recognised a project on IFRS S1 and S2 and Tunisian ESG reporting. Explain how your analytical framework applies to your own field study.",
    url: rne,
    label: "RNE · Palmarès 2025",
  },
  {
    school: "atofu-8029",
    degree: /mast/,
    fr: "Le deuxième prix 2025 du RNE en gestion a distingué une étude empirique sur l’IA et les comportements innovants au travail. Pour une étude empirique, montrez comment vos observations étayent votre conclusion.",
    en: "The RNE’s 2025 second prize in management recognised an empirical study on AI and innovative work behaviour. Show which observations support your own conclusion.",
    url: rne,
    label: "RNE · Palmarès 2025",
  },
  {
    school: "atofu-7681",
    degree: /mast/,
    fr: "Le premier prix 2025 du RNE en droit a distingué un mémoire consacré à la récusation de l’arbitre. Dans votre argumentation, identifiez la question juridique, la source applicable et le raisonnement qui les relie.",
    en: "The RNE’s 2025 first prize in law recognised a thesis about challenging an arbitrator. Identify your legal question, the applicable authority and the reasoning connecting them.",
    url: rne,
    label: "RNE · Palmarès 2025",
  },
  {
    school: "atofu-7985",
    degree: /mast/,
    fr: "Le deuxième prix 2025 du RNE en droit a distingué un mémoire sur le contrat de financement participatif à titre onéreux. Précisez comment vous qualifiez juridiquement le contrat étudié et quelle source fonde cette qualification.",
    en: "The RNE’s 2025 second prize in law recognised a thesis on crowdfunding contracts for consideration. Explain how you classify the contract you study and which authority supports that classification.",
    url: rne,
    label: "RNE · Palmarès 2025",
  },
];
export function juryReading(report, en = false) {
  const p = report?.programme;
  const matched = (report?.manuals || []).filter((m) =>
    p?.guides?.includes(m.source),
  );
  const relevant = matched.filter((m) =>
    /évaluat|critère|qualité|contribution|méthod|résultat|validation|argument|démarche|apport/i.test(
      [m.title, m.reference].join(" "),
    ),
  );
  const criteria = relevant.slice(0, 3);
  const example = examples.find(
    (x) =>
      x.school === p?.section && x.degree.test(normalize(p.programme || "")),
  );
  const lines = [],
    sources = [];
  if (criteria.length) {
    lines.push(
      en
        ? "Your programme’s guidance, in its original wording:"
        : "Dans les documents de votre filière, voici les points à examiner.",
    );
    for (const m of criteria) {
      lines.push("• " + m.title + " — " + m.action + " (" + m.reference + ")");
      if (m.url && !sources.some((s) => s.url === m.url))
        sources.push({
          label: m.source,
          url: m.url,
          reference: m.source + " · " + m.reference,
          guide: true,
        });
    }
  } else
    lines.push(
      en
        ? "For this programme I have no verified marking criterion on the substance of this passage. As a reviewer, I would ask what you personally contributed and which result demonstrates it."
        : "Pour ce parcours, je n’ai pas de critère de notation vérifié sur le fond de ce passage. Comme rapporteur, je demanderais ce que vous avez réalisé personnellement et quel résultat le démontre.",
    );
  const result = (report?.passages || []).find(
    (row) =>
      row.text.length >= 45 &&
      row.text.length < 600 &&
      /(?:limit[eé]|r[eé]sultat|pr[eé]cision|performance|accuracy|latency|limitation)/i.test(
        row.text,
      ) &&
      /\b\d+(?:[.,]\d+)?\s*(?:%|cm\b|mm\b|km\b|ms\b|s\b|secondes?\b|minutes?\b|échantillons?\b|mesures?\b|essais?\b|patients?\b)/i.test(
        row.text,
      ) &&
      !/\.{3,}/.test(row.text),
  );
  if (result)
    lines.push(
      (en ? "In your report: “" : "Dans votre rapport, « ") +
        result.text.slice(0, 240) +
        (en
          ? "”. What test or observation supports this statement?"
          : " ». Quel essai ou quelle observation permet de soutenir cette affirmation ?"),
    );
  if (example) {
    lines.push(
      (en
        ? "Example from your institution. "
        : "Exemple de votre établissement. ") + (en ? example.en : example.fr),
    );
    sources.push({ label: example.label, url: example.url });
  }
  return { text: lines.join("\n\n"), sources, anchor: result };
}
