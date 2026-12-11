import { normalize } from "./catalog.js";

const bizertePages = [
  ["table des matieres", 5],
  ["sommaire", 5],
  ["liste des figures", 6],
  ["table des figures", 6],
  ["liste des tableaux", 7],
  ["introduction generale", 8],
  ["chapitre", 9],
  ["conclusion generale", 12],
  ["bibliographie", 13],
  ["resume", 14],
  ["abstract", 14],
];
export function guidePreview(guide, reference = "") {
  if (!guide) return null;
  if (guide.id === "isetbz-ge-modele-2026") {
    const folder = "/guides/iset-bizerte-ge";
    return {
      pdf: folder + "/modele-pfe.pdf",
      folder,
      pages: 14,
      page:
        bizertePages.find(([term]) =>
          normalize(reference).includes(term),
        )?.[1] || 1,
    };
  }
  if (!/^https:\/\//i.test(guide.url) || !/\.pdf(?:$|[?#])/i.test(guide.url))
    return null;
  const page = Number(reference.match(/\b(?:pp?\.|pages?)\s*(\d+)/i)?.[1]) || 1;
  return { pdf: "/api/guides/" + encodeURIComponent(guide.id), page };
}
