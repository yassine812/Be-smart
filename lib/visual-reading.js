import { sources } from "./catalog.js";
// Text read from a screenshot is evidence about that image. A document
// location is offered only when a sufficiently long excerpt matches uniquely.
const fold = (s = "") =>
  s
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
export function matchImagePassage(text, passages = []) {
  const lines = text
    .split("\n")
    .map(fold)
    .filter((s) => s.length >= 18 && s.split(" ").length >= 3);
  for (const line of lines.sort((a, b) => b.length - a.length)) {
    const hits = passages.filter((row) => fold(row.text).includes(line));
    if (hits.length === 1) return hits[0];
  }
}
export function readReviewScreenshot(text, report, en = false) {
  const t = fold(text);
  if (!/niveau de ce sous titre|level of this subheading/.test(t)) return null;
  const bizerte = report.programme?.guides?.find(
    (s) => /bizerte/i.test(s) && /lectrique/i.test(s),
  );
  const source = sources.find((g) => g.title === bizerte);
  const guide = source && {
    label: bizerte,
    guide: true,
    url: source.url,
    reference: bizerte + " · Modèle français, plan des chapitres",
  };
  return {
    text: en
      ? "The screenshot shows an alert about a subheading level. A jump in Word styles alone does not show that the report is badly structured. Check whether the heading belongs under the right section in the contents."
      : "La capture montre l’alerte « Vérifier le niveau de ce sous-titre ». Un saut de style Word ne suffit pas à conclure que le plan est incorrect. Le point à vérifier est le rattachement du titre à la bonne section dans le sommaire.",
    ...(guide
      ? {
          text: en
            ? "The Bizerte electrical engineering template shows numbered sections within a chapter. It gives no rule making these Word style jumps an error. Check the parent section in the contents only if it looks misplaced."
            : "Le modèle de génie électrique de l’ISET de Bizerte illustre des sections numérotées dans chaque chapitre. Je n’y ai trouvé aucune exigence qui justifie les sauts de style Word signalés dans la capture. Une vérification se justifie si le sommaire rattache réellement un titre au mauvais chapitre.",
          sources: [guide],
        }
      : {}),
  };
}
