import { extractPdf, post } from "./client.js";
import { searchProbes } from "./similarity.js";
export function paragraphs(text) {
  return text
    .split(/\r?\n\s*\r?\n|\r?\n/g)
    .map((s, i) => ({ text: s.trim(), loc: "Paragraphe " + (i + 1) }))
    .filter((b) => b.text);
}
export async function readDocument(file) {
  if (!file || file.size > 10 * 1024 * 1024)
    throw Error("Choisissez un fichier de 10 Mo maximum.");
  const ext = file.name.split(".").pop().toLowerCase();
  let blocks, passages;
  if (ext === "pdf")
    blocks = JSON.parse(await extractPdf(file)).map((text, i) => ({
      text,
      loc: "Page " + (i + 1),
    }));
  else if (ext === "txt") blocks = paragraphs(await file.text());
  else if (ext === "docx" || ext === "pptx") {
    const { openOffice } = await import("./office.js");
    const office = openOffice(
      new Uint8Array(await file.arrayBuffer()),
      ext === "docx" ? "report" : "slides",
    );
    blocks = office.blocks;
    const { officePassages } = await import("./style-passage.js");
    passages = officePassages(office);
  } else throw Error("Formats acceptés : PDF, DOCX, PPTX et TXT.");
  blocks = blocks
    .filter((b) => b.text.trim())
    .map(({ text, loc }) => ({ text, loc }));
  if (!blocks.length) throw Error("Aucun texte extractible dans ce fichier.");
  if (blocks.reduce((n, b) => n + b.text.length, 0) > 600000)
    throw Error(
      "Le texte dépasse 600 000 caractères. Importez un chapitre à la fois.",
    );
  return { name: file.name, blocks, passages };
}
export function runComparison(blocks, sources, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Annulé", "AbortError"));
      return;
    }
    const worker = new Worker(new URL("./similarity-worker.js", import.meta.url), {
      type: "module",
    });
    function stop() {
      worker.terminate();
      signal.removeEventListener("abort", abort);
    }
    function abort() {
      stop();
      reject(new DOMException("Annulé", "AbortError"));
    }
    signal.addEventListener("abort", abort, { once: true });
    worker.onmessage = ({ data }) => {
      stop();
      data.error ? reject(Error(data.error)) : resolve(data.result);
    };
    worker.onerror = () => {
      stop();
      reject(Error("Le navigateur n’a pas pu terminer la comparaison."));
    };
    worker.postMessage({ blocks, sources });
  });
}
export async function wikiSources(blocks, language, signal) {
  const probes = searchProbes(blocks);
  if (!probes.length)
    throw Error("Ajoutez un passage d’au moins huit mots consécutifs.");
  const seen = new Set();
  let searches = 0,
    missed = 0,
    unavailable = 0,
    partial = 0;
  for (const probe of probes) {
    try {
      const { titles } = await post(
        "wiki",
        { lang: language, probe },
        false,
        signal,
      );
      searches++;
      titles.forEach((title) => seen.add(title));
    } catch (e) {
      if (signal.aborted) throw e;
      missed++;
    }
  }
  if (!searches)
    throw Error(
      "Wikipédia est indisponible. Réessayez ou comparez avec vos sources.",
    );
  const sources = [];
  for (const title of seen) {
    try {
      const article = await post(
        "wiki",
        { lang: language, title },
        false,
        signal,
      );
      sources.push({
        name: article.name,
        url: article.url,
        blocks: article.paragraphs.map((text, i) => ({
          text,
          loc: "Paragraphe " + (i + 1),
        })),
      });
      if (article.partial) partial++;
    } catch (e) {
      if (signal.aborted) throw e;
      unavailable++;
    }
  }
  return { sources, searches, missed, unavailable, partial };
}
