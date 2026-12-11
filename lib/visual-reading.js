import { sentenceCountReply } from "./report-adviser.js";
import { sources, profileFor } from "./catalog.js";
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
export function readReviewScreenshot(text, report, en = false, question = "") {
  const t = fold(text),
    q = fold(question);
  if (!t) return null;
  const subheading = /niveau de ce sous titre|level of this subheading/.test(t);
  const reviewPanel =
    subheading ||
    /diagnostic pfe|remarques|what i found|conseil de relecture|report findings/.test(
      t,
    );
  if (!reviewPanel) return null;
  if (
    /une phrase de ce paragraphe compte \d+ mots|one sentence in this paragraph contains \d+ words/.test(
      t,
    ) &&
    (!q ||
      /mots|words|phrase|sentence|pourquoi|why|problem|erreur|guide|source/.test(
        q,
      ))
  )
    return sentenceCountReply(en);
  const sections = (report.review?.checkedSections || []).filter((section) =>
    t.includes(fold(section.title)),
  );
  const requested = sections.filter((section) =>
    q.includes(fold(section.title)),
  );
  const paragraphs = [],
    links = [];
  let anchor;
  if (subheading && !requested.length) {
    const programme = report.programme;
    const guide = sources.find(
      (g) =>
        g.id === "isetbz-ge-modele-2026" &&
        programme?.guides?.includes(g.title),
    );
    const hierarchy =
      programme?.section &&
      programme.track &&
      profileFor(programme.section, programme.track).chapterRules
        ?.headingHierarchy;
    if (guide) {
      paragraphs.push(
        en
          ? "The Bizerte electrical engineering template illustrates numbered sections within a chapter. I found no requirement that makes the Word style jumps in the screenshot an error."
          : "Le modèle de génie électrique de l’ISET de Bizerte illustre des sections numérotées dans chaque chapitre. Je n’y ai trouvé aucune exigence qui justifie les sauts de style Word signalés dans la capture.",
      );
      links.push({
        label: guide.title,
        url: guide.url,
        reference: guide.title + " · Modèle français, plan des chapitres",
        guide: true,
      });
    } else if (hierarchy) {
      paragraphs.push(
        (en
          ? "Your programme has guidance on heading hierarchy. "
          : "Votre parcours donne des consignes sur la hiérarchie des titres. ") +
          [hierarchy.source, hierarchy.reference].filter(Boolean).join(" · "),
      );
      if (hierarchy.url)
        links.push({
          label: hierarchy.source,
          url: hierarchy.url,
          reference: [hierarchy.source, hierarchy.reference].join(" · "),
          guide: true,
        });
    }
    paragraphs.push(
      en
        ? "A Word style jump alone does not establish an outline error. Check whether the heading actually appears under the wrong section in the contents."
        : "Un saut de style Word ne suffit pas à conclure que le plan est incorrect. Vérifiez si le titre apparaît réellement sous la mauvaise section dans le sommaire.",
    );
  }
  for (const section of (requested.length ? requested : sections).slice(0, 4)) {
    paragraphs.push(
      section.title +
        " — " +
        (section.found
          ? en
            ? "heading found in the current report."
            : "titre retrouvé dans le rapport ouvert."
          : en
            ? "heading not identified. Check whether it appears under another name."
            : "titre non repéré. Vérifiez si la rubrique figure sous un autre nom."),
    );
    if (requested.length === 1 && section.found) anchor = section.anchor;
  }
  if (!paragraphs.length) {
    const matches = (report.issues || []).filter(
      (i) => i.title?.length > 10 && t.includes(fold(i.title)),
    );
    const hit =
      matches.find((i) => q.includes(fold(i.title))) ||
      (matches.length === 1 ? matches[0] : null);
    if (!hit) return null;
    const copy = en ? { ...hit, ...hit.en } : hit;
    paragraphs.push(copy.title, copy.observed, copy.action);
    anchor = hit.anchor;
    if (
      hit.url &&
      report.programme?.guides?.some((g) => hit.source?.includes(g))
    )
      links.push({
        url: hit.url,
        label: hit.source,
        reference: hit.source,
        guide: true,
      });
  }
  return {
    text: paragraphs.filter(Boolean).join("\n\n"),
    anchor,
    ...(links.length ? { sources: links } : {}),
  };
}
