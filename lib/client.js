import { arabicToFrench, verifyNumbers } from "./translate.js";
export async function post(action, values, binary = false, signal) {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) if (v != null) f.set(k, v);
  const large = values.file || values.audio;
  const split =
    process.env.NEXT_PUBLIC_BE_SMART_VERCEL === "1" &&
    large?.size > 3.5 * 1024 * 1024;
  if (split && action === "inspect")
    return (await import("./large-file.js")).inspectLargeFile(values);
  const r =
    split && ["fix", "transcribe"].includes(action)
      ? await (
          await import("./large-file.js")
        ).sendLargeFile(action, large, f, signal)
      : await fetch("/api/atelier/" + action, {
          method: "POST",
          body: f,
          signal,
        });
  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    throw Object.assign(
      new Error(e.error || "La requête a échoué. Réessayez."),
      { status: r.status },
    );
  }
  return binary ? r.blob() : r.json();
}
export function download(blob, name) {
  const href = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 60000);
}
export async function extractPdf(file) {
  const pdf = await import("pdfjs-dist/build/pdf.mjs");
  pdf.GlobalWorkerOptions.workerSrc = "/engines/pdf.worker.min.mjs";
  const d = await pdf.getDocument({
    data: await file.arrayBuffer(),
    isEvalSupported: false,
    useSystemFonts: true,
  }).promise;
  try {
    if (d.numPages > 300) throw Error("Le PDF dépasse la limite de 300 pages.");
    const pages = [];
    for (let i = 1; i <= d.numPages; i++) {
      const p = await d.getPage(i),
        c = await p.getTextContent();
      let text = "",
        y;
      for (const item of c.items) {
        if (!("str" in item)) continue;
        const line = item.transform[5];
        if (y !== undefined && Math.abs(line - y) > 3 && !text.endsWith("\n"))
          text += "\n";
        text += item.str + (item.hasEOL ? "\n" : " ");
        y = line;
      }
      pages.push(text.trim());
    }
    if (!pages.some((p) => p.trim()))
      throw Error(
        "Ce PDF est un scan sans texte. Importez le fichier Word ou PowerPoint, ou appliquez une reconnaissance de texte.",
      );
    return JSON.stringify(pages);
  } finally {
    await d.destroy();
  }
}
let db;
function library() {
  if (!db)
    db = new Promise((resolve, reject) => {
      const q = indexedDB.open("marsa-documents", 1);
      q.onupgradeneeded = () =>
        q.result.createObjectStore("documents", { keyPath: "id" });
      q.onsuccess = () => resolve(q.result);
      q.onerror = () => reject(q.error);
    });
  return db;
}
export async function stored(op, value) {
  const database = await library();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(
        "documents",
        op === "getAll" ? "readonly" : "readwrite",
      ),
      s = tx.objectStore("documents");
    const r = op === "getAll" ? s.getAll() : s[op](value);
    tx.oncomplete = () => resolve(r.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
let model;
export async function localRewrite(notes, progress, signal) {
  if (/\p{Script=Arabic}/u.test(notes))
    return arabicToFrench(notes, progress, signal);
  const translated = await localCompletion(
    "Reformule uniquement en français académique les notes de PFE en derja, arabizi ou français. Préserve les faits et les chiffres. Réponds seulement par le paragraphe reformulé.",
    "Translate the following student notes from Tunisian Arabic or French into polished French. Answer in French.\nExemples de vocabulaire tunisien : khdemt / خدمت = j’ai travaillé, عملت = j’ai réalisé, باش = pour, الستاج = le stage, مؤطر = encadrant.\nNotes à reformuler : " +
      notes,
    progress,
    signal,
    "Dans le cadre de ce projet, ",
  );
  const arabic = (translated.match(/\p{Script=Arabic}/gu) || []).length;
  if (arabic > Math.max(12, translated.length * 0.2))
    throw Error(
      "Le modèle n’a pas produit une version française fiable. Précisez le sujet ou fractionnez votre explication.",
    );
  return verifyNumbers(notes, translated);
}
export async function localCompletion(
  system,
  notes,
  progress,
  signal,
  prefix = "",
) {
  if (!navigator.storage?.getDirectory)
    throw Error(
      "Ce navigateur ne prend pas en charge le modèle local. Essayez Chrome ou Edge sur ordinateur.",
    );
  const { Wllama } = await import("@wllama/wllama/esm/index.js");
  if (!model) {
    const instance = new Wllama({
      "single-thread/wllama.wasm": "/engines/wllama.wasm",
    });
    try {
      await instance.loadModelFromUrl(
        "https://huggingface.co/bartowski/Qwen2.5-1.5B-Instruct-GGUF/resolve/9eadc66189c7641e1ddd226b8267a9119b2ce2d4/Qwen2.5-1.5B-Instruct-Q4_K_M.gguf",
        {
          n_ctx: 4096,
          n_threads: 1,
          signal,
          progressCallback: ({ loaded, total }) =>
            progress(
              "Chargement du modèle · " +
                Math.round((100 * loaded) / (total || 986048768)) +
                " %",
            ),
        },
      );
      model = instance;
    } catch (e) {
      await instance.exit().catch(() => {});
      if (/space|quota/i.test(e.message))
        throw Error(
          "Espace insuffisant pour le modèle. Ouvrez une fenêtre normale avec au moins 1,2 Go de stockage libre. L’export direct de vos notes reste disponible.",
        );
      throw e;
    }
  }
  progress("Rédaction en cours…");
  const prompt =
    "<|im_start|>system\n" +
    system +
    "<|im_end|>\n<|im_start|>user\n" +
    notes.slice(0, 8000).replaceAll("<|", "") +
    "<|im_end|>\n<|im_start|>assistant\n" +
    prefix;
  const text = await model.createCompletion(prompt, {
    nPredict: 600,
    sampling: { temp: 0.15 },
    abortSignal: signal,
  });
  if (!text.trim())
    throw Error("Aucune reformulation produite. Précisez vos notes.");
  return (prefix + text).trim().split("<|")[0];
}
