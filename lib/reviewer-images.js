import { matchImagePassage, readReviewScreenshot } from "./visual-reading.js";
const dir = "/engines/reader/";
export async function prepareImage(file, en) {
  const fail = (fr, eng) => new Error(en ? eng : fr);
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type))
    throw fail(
      "Choisissez une image PNG, JPEG ou WebP.",
      "Choose a PNG, JPEG or WebP image.",
    );
  if (file.size > 12 * 1024 * 1024)
    throw fail("Cette image dépasse 12 Mo.", "This image exceeds 12 MB.");
  const img = await createImageBitmap(file).catch(() => {
    throw fail(
      "Impossible d’ouvrir cette image.",
      "This image could not be opened.",
    );
  });
  try {
    const scale = Math.min(1, 1800 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.9));
    if (!blob)
      throw fail(
        "Conversion de l’image impossible.",
        "Image conversion failed.",
      );
    const thumb = document.createElement("canvas");
    const small = Math.min(1, 180 / Math.max(canvas.width, canvas.height));
    thumb.width = Math.max(1, Math.round(canvas.width * small));
    thumb.height = Math.max(1, Math.round(canvas.height * small));
    thumb.getContext("2d").drawImage(canvas, 0, 0, thumb.width, thumb.height);
    return {
      blob,
      name: file.name || (en ? "Screenshot" : "Capture"),
      thumb: thumb.toDataURL("image/jpeg", 0.7),
      id: crypto.randomUUID(),
    };
  } finally {
    img.close();
  }
}
async function ocr(blob, signal) {
  const url = dir + "tesseract.esm.min.js";
  const { default: T } = await import(
    /* webpackIgnore: true */ /* @vite-ignore */ url
  );
  signal.throwIfAborted();
  const worker = await T.createWorker(["fra", "eng", "ara"], 1, {
    workerPath: dir + "worker.min.js",
    corePath: dir + "tesseract-core-lstm.wasm.js",
    langPath: dir,
    workerBlobURL: false,
  });
  let stop;
  try {
    signal.throwIfAborted();
    const cancelled = new Promise((_, reject) => {
      stop = () => reject(signal.reason);
      signal.addEventListener("abort", stop, { once: true });
    });
    const { data } = await Promise.race([worker.recognize(blob), cancelled]);
    return data.confidence >= 45 && /[\p{L}\p{N}]{2}/u.test(data.text)
      ? data.text.trim().slice(0, 6500)
      : "";
  } finally {
    if (stop) signal.removeEventListener("abort", stop);
    await worker.terminate();
  }
}
let cachedWorker, idleTimer;
function visualDescription(blob, question, en, progress, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    clearTimeout(idleTimer);
    const worker = (cachedWorker ??= new Worker(dir + "vision-worker.mjs", {
      type: "module",
    }));
    const release = () => {
      worker.terminate();
      if (cachedWorker === worker) cachedWorker = null;
    };
    const done = (fn, value) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", stop);
      worker.onerror = null;
      worker.onmessage = null;
      if (fn === resolve && value) {
        idleTimer = setTimeout(release, 45000);
      } else release();
      fn(value);
    };
    const stop = () => done(reject, signal.reason);
    const timer = setTimeout(() => done(resolve, ""), 180000);
    signal.addEventListener("abort", stop, { once: true });
    worker.onerror = () => done(resolve, "");
    worker.onmessage = ({ data }) => {
      if (data.reading)
        progress(en ? "Examining the image…" : "Examen de l’image…");
      else if (data.progress != null)
        progress(
          (en ? "Visual model" : "Modèle visuel") +
            " · " +
            data.progress +
            " %",
        );
      else done(resolve, data.text || "");
    };
    worker.postMessage({ blob, question, en });
  });
}
export async function reviewImage(
  attachment,
  question,
  report,
  en,
  progress,
  signal,
  previousText,
  point,
) {
  const say = (fr, eng) => (en ? eng : fr);
  progress(say("Lecture de la capture…", "Reading the image…"));
  const transcript =
    previousText ?? (await ocr(attachment.blob, signal).catch(() => ""));
  signal.throwIfAborted();
  const anchor = matchImagePassage(transcript, report.passages);
  const screenshot = readReviewScreenshot(transcript, report, en, question);
  const visualQuestion =
    /diagram|figure|photo|couleur|color|layout|fond|background|fl[eè]che|arrow|sch[eé]ma|image.*montr|image.*show/i.test(
      question,
    );
  const readOnly =
    /transcri|recopi|texte (?:lu|visible)|read the text|extract.*text|extraire.*texte/i.test(
      question,
    );
  if (transcript && readOnly) return { text: transcript, anchor, transcript };
  if (screenshot && !visualQuestion)
    return { ...screenshot, transcript, anchor: screenshot.anchor || anchor };
  const issue =
    anchor &&
    report.issues?.find(
      (i) =>
        Number.isInteger(anchor.paragraph) &&
        i.anchor?.paragraph === anchor.paragraph,
    );
  if (issue && !visualQuestion)
    return {
      text: [
        en ? issue.en?.observed || issue.observed : issue.observed,
        en ? issue.en?.action || issue.action : issue.action,
      ]
        .filter(Boolean)
        .join("\n\n"),
      anchor,
      issueId: issue.id,
      transcript,
    };
  progress(
    say(
      "Chargement de la lecture visuelle sur cet appareil…",
      "Loading visual analysis on this device…",
    ),
  );
  const excerpt = anchor?.text || point?.text;
  const prompt = [
    question,
    excerpt &&
      (en
        ? "Excerpt from the open report for context: "
        : "Extrait du rapport pour contexte : ") + excerpt.slice(0, 320),
  ]
    .filter(Boolean)
    .join("\n");
  const description = await visualDescription(
    attachment.blob,
    prompt,
    en,
    progress,
    signal,
  );
  const text =
    description ||
    (transcript
      ? say(
          "J’ai pu lire le texte ci-dessous. L’interprétation visuelle n’a pas abouti sur cet appareil.",
          "I could read the text below. Visual interpretation did not finish on this device.",
        )
      : say(
          "La lecture visuelle n’a pas abouti et je n’ai pas pu lire de texte. Essayez un recadrage sur le détail à examiner.",
          "Visual interpretation did not finish and I could not read any text. Try cropping to the detail you want reviewed.",
        ));
  return { text, transcript, anchor };
}
