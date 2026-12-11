import { guestHeaders } from "./guest-workspace.js";
import { inputLanguage, polishFrench, polishEnglish } from "./conversation.js";
import { prepareWording, rewriteInstruction } from "./languages.js";
import { translateNotes, verifyNumbers } from "./translate.js";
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
          headers: ["generate", "approve"].includes(action)
            ? guestHeaders()
            : undefined,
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
export async function replaceDraftBlob(expected, blob) {
  const database = await library();
  return new Promise((resolve, reject) => {
    const tx = database.transaction("documents", "readwrite");
    const store = tx.objectStore("documents");
    const request = store.get(expected.id);
    let updated;
    request.onsuccess = () => {
      const latest = request.result;
      if (
        !latest ||
        latest.owner !== expected.owner ||
        latest.saveId !== expected.saveId ||
        latest.time !== expected.time
      ) {
        tx.abort();
        return;
      }
      updated = {
        ...latest,
        blob,
        time: Date.now(),
        saveId: crypto.randomUUID(),
      };
      store.put(updated);
    };
    tx.oncomplete = () => resolve(updated);
    tx.onabort = () =>
      reject(
        tx.error ||
          Error(
            "La copie a changé. Rouvrez-la avant d’appliquer la reformulation.",
          ),
      );
    tx.onerror = () => reject(tx.error);
  });
}
export async function suggestWording(
  notes,
  { target, field, purpose, cloud, progress, signal, spoken = false },
) {
  if (["student", "company", "projectType", "delivery"].includes(field))
    return notes.trim();
  const source = inputLanguage(notes, target);
  let result;
  if (cloud)
    result = (
      await post("rewrite", { notes, language: target, purpose }, false, signal)
    ).text;
  else if (
    spoken ||
    source !== target ||
    (purpose !== "outline" && notes.split(/\s+/).length > 45)
  )
    result = await localRewrite(
      notes,
      progress,
      signal,
      spoken ? "mixed" : source,
      target,
      purpose,
    );
  else if (purpose === "outline") result = notes;
  else
    result =
      target === "en"
        ? polishEnglish(notes, field)
        : polishFrench(notes, field);
  const checked = verifyNumbers(notes, String(result || "").trim());
  if (!checked)
    throw Error(
      target === "en"
        ? "No wording suggested. Please try again."
        : "Aucune formulation proposée. Réessaie.",
    );
  return checked;
}
let model;
export async function localRewrite(
  notes,
  progress,
  signal,
  from = "auto",
  to = "fr",
  purpose,
) {
  if (from === "auto") from = inputLanguage(notes, to);
  if (["ar", "fr", "en"].includes(from) && from !== to) {
    return translateNotes(notes, from, to, progress, signal);
  }
  const translated = await localCompletion(
    rewriteInstruction(to, purpose),
    prepareWording(notes, to),
    progress,
    signal,
  );
  const arabic = (translated.match(/\p{Script=Arabic}/gu) || []).length;
  if (arabic > Math.max(12, translated.length * 0.2))
    throw Error(
      "La reformulation est incertaine. Essayez des phrases plus courtes.",
    );
  return verifyNumbers(notes, translated);
}
export async function localCompletion(
  system,
  notes,
  progress,
  signal,
  prefix = "",
  { maxTokens = 600, onText } = {},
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
    nPredict: maxTokens,
    ...(onText
      ? {
          onNewToken: (_token, _bytes, current) =>
            onText(current.split("<|")[0]),
        }
      : {}),
    sampling: { temp: 0.15 },
    abortSignal: signal,
  });
  if (!text.trim())
    throw Error("Aucune reformulation produite. Précisez vos notes.");
  return (prefix + text).trim().split("<|")[0];
}
