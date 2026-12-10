const equivalents = [
  ["مشروع ختم القراية", "مشروع التخرج"],
  ["مشروع ختم الدراسة", "مشروع التخرج"],
  ["مشروع التخرج متاعي", "مشروع تخرجي"],
  ["باش ينجموا", "لكي يتمكنوا من"],
  ["باش الطلبة", "حتى يتمكن الطلاب من أن"],
  ["الستاج متاعهم", "تدريبهم المهني"],
  ["الستاج متاعي", "تدريبي المهني"],
  ["ما نجمتش", "لم أتمكن من"],
  ["مازال ما", "لم"],
  ["نحب نعمل", "أرغب في إنجاز"],
  ["عملت", "قمت بإنجاز"],
  ["خدمت على", "عملت على"],
  ["خدمت في", "عملت في"],
  ["الستاج", "التدريب المهني"],
  ["ستاج", "تدريب مهني"],
  ["الطلبة", "الطلاب"],
  ["ينجموا يتبعوا", "يتابعوا"],
  ["ينجموا", "يمكنهم أن"],
  ["ينجم", "يمكنه أن"],
  ["نجمنا", "تمكنا من"],
  ["يتبعوا", "يتابعوا"],
  ["يبعثوا", "يرسلوا"],
  ["للمؤطر", "إلى المشرف"],
  ["المؤطر", "المشرف"],
  ["باش", "لكي"],
  ["خاطر", "لأن"],
  ["برشة", "الكثير من"],
  ["قسنا", "قمنا بقياس"],
  ["قست", "قمت بقياس"],
  ["حسبنا", "قمنا بحساب"],
  ["طورنا", "قمنا بتطوير"],
  ["لقينا", "وجدنا"],
  ["لقيناها", "وجدناها"],
  ["هاذي", "هذه"],
  ["هاذا", "هذا"],
  ["متاعنا", "الخاص بنا"],
  ["متاعي", "الخاص بي"],
  ["متاعهم", "الخاص بهم"],
];
export function standardize(notes) {
  let text = notes.normalize("NFKC").replace(/[\u064B-\u065F\u0670]/g, "");
  for (const [from, to] of equivalents)
    text = text.replace(
      new RegExp("(?<![\\p{L}])([وف]?)" + from + "(?![\\p{L}])", "gu"),
      (_, link) => link + to,
    );
  return text
    .replace(/من أن يتابعوا/g, "من متابعة")
    .replace(/من أن يمكنهم أن/g, "أن");
}
export function arabicNotes(notes) {
  return (notes.match(/\p{Script=Arabic}/gu) || []).length > 12;
}
function digits(text) {
  return (
    text
      .replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c)))
      .replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)))
      .match(/\d+/g) || []
  );
}
export function verifyNumbers(source, proposal) {
  const existing = new Set(digits(source));
  if (digits(proposal).some((d) => !existing.has(d)))
    throw Error(
      "La proposition introduit un chiffre absent de vos notes. Précisez les valeurs ou reformulez la phrase avant de réessayer.",
    );
  return proposal;
}
const pairs = {
  "ar-fr": ["OptimaMT/ar-fr", "84c826c7f62e6570fbc6892ed890680eccde5d3c"],
  "ar-en": ["Xenova/opus-mt-ar-en", "09c7556866400dcc53562ba8d7035119e7d9a2c1"],
  "en-fr": ["Xenova/opus-mt-en-fr", "28726206f80896b90035bd99cccd5cc1e151f916"],
  "fr-en": ["Xenova/opus-mt-fr-en", "6b166a182780e118c997879d0ad5be4b53671644"],
};
const translators = new Map();
export async function translateNotes(notes, from, to, progress, signal) {
  const pair = from + "-" + to;
  const [model, revision] = pairs[pair];
  const lib =
    "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js";
  const { pipeline, env } = await import(
    /* webpackIgnore: true */ /* @vite-ignore */ lib
  );
  env.allowLocalModels = false;
  env.backends.onnx.wasm.numThreads = 1;
  if (!translators.has(pair)) {
    progress("Chargement du traducteur " + pair.toUpperCase() + "…");
    translators.set(
      pair,
      pipeline("translation", model, {
        device: "wasm",
        dtype: "q8",
        revision,
        progress_callback: (e) => {
          if (e.status === "progress")
            progress(
              "Modèle de traduction · " + Math.round(e.progress || 0) + " %",
            );
        },
      }).catch((err) => {
        translators.delete(pair);
        throw err;
      }),
    );
  }
  const pipe = await translators.get(pair);
  const source = from === "ar" ? standardize(notes) : notes;
  const sentences = source.match(/[^.!?؟\n]+[.!?؟]*/g) || [notes];
  const out = [];
  for (const sentence of sentences) {
    const words = sentence.trim().split(/\s+/);
    for (let i = 0; i < words.length; i += 75) {
      if (signal?.aborted) throw new DOMException("Interrompu", "AbortError");
      progress(
        to === "en"
          ? "Translating your notes into English…"
          : "Traduction de vos notes en français…",
      );
      const [entry] = await pipe(words.slice(i, i + 75).join(" "), {
        max_new_tokens: 200,
        num_beams: 3,
      });
      out.push(entry.translation_text);
    }
  }
  const text = out.join(" ").trim();
  if (
    !text ||
    (arabicNotes(text) &&
      text.match(/\p{Script=Arabic}/gu).length > text.length * 0.25)
  )
    throw Error(
      "La traduction est incertaine. Essayez des phrases plus courtes.",
    );
  return verifyNumbers(notes, text);
}
