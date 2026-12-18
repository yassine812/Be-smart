// Keep the tokenizer and binary L2 features aligned with scripts/train-detector.py.
export const minWords = 60;
const maxWords = 180;
const latin = /[a-zà-öø-ÿœ]+/giu;
const languageMarkers = {
  fr: new Set(
    "les le des la l un une d du dans au aux avec de et nous en est pour à sur ce ou qui cette par plus il que ont sont ces pas s se aussi qu elle comme notre on a été peut afin leur".split(
      " ",
    ),
  ),
  en: new Set(
    "the and of to in for it that this by we an on with was is as at when but are from have be or not you has can our which were their each if will these also into more".split(
      " ",
    ),
  ),
};

export function countWords(text) {
  return text.match(/\p{L}+/gu)?.length || 0;
}

// Preserve the original text offsets, including page and slide boundaries.
export function passages(blocks) {
  const tokens = [];
  let combined = "";
  blocks.forEach(({ text, loc }, index) => {
    if (!text.trim()) return;
    if (combined) combined += "\n\n";
    const offset = combined.length;
    combined += text;
    for (const m of text.matchAll(/\p{L}+/gu)) {
      tokens.push({ start: offset + m.index, loc, index });
    }
  });
  if (tokens.length < minWords) return [];
  const result = [];
  for (let start = 0; start < tokens.length; ) {
    const remaining = tokens.length - start;
    let end =
      start +
      Math.min(
        maxWords,
        Math.ceil(remaining / Math.ceil(remaining / maxWords)),
      );
    if (end < tokens.length) {
      // Prefer a sentence boundary near the split. Keep the tail long enough to review.
      const stop = Math.min(
        start + maxWords,
        tokens.length - minWords,
        end + 35,
      );
      for (let j = stop; j >= Math.max(start + minWords, end - 35); j--) {
        if (
          /[.!?؟]\s|\n/.test(
            combined.slice(tokens[j - 1].start, tokens[j].start),
          )
        ) {
          end = j;
          break;
        }
      }
    }
    result.push({
      text: combined
        .slice(start ? tokens[start].start : 0, tokens[end]?.start)
        .trim(),
      first: tokens[start].loc,
      last: tokens[end - 1].loc,
      index: result.length + 1,
    });
    start = end;
  }
  return result;
}

export function classify(text, models) {
  const tokens = Array.from(text.matchAll(latin));
  const words = tokens.map((m) => m[0].toLowerCase());
  const abstain = { signal: "unknown", highlights: [] };
  if (words.length < minWords || words.length < countWords(text) * 0.85)
    return abstain;
  const score = (lang) =>
    words.filter((w) => languageMarkers[lang].has(w)).length;
  const fr = score("fr"),
    en = score("en");
  if (
    Math.max(fr, en) < 0.14 * words.length ||
    Math.min(fr, en) > 0.45 * Math.max(fr, en)
  )
    return abstain;
  const language = fr > en ? "fr" : "en";
  const { bias, threshold, weights } = models[language];
  const found = new Map();
  function feature(key, i, j) {
    if (!Object.hasOwn(weights, key) || found.has(key)) return;
    found.set(key, {
      start: tokens[i].index,
      end: tokens[j].index + tokens[j][0].length,
      weight: weights[key],
      pair: i !== j,
    });
  }
  words.forEach((w, i) => {
    feature(w, i, i);
    if (i) feature(words[i - 1] + " " + w, i - 1, i);
  });
  if (found.size < 15) return abstain;
  const matches = Array.from(found.values());
  const margin =
    bias + matches.reduce((s, f) => s + f.weight, 0) / Math.sqrt(found.size);
  const signal =
    margin >= threshold ? "strong" : margin <= -threshold ? "low" : "uncertain";
  const highlights = [];
  if (signal === "strong") {
    for (const f of matches.sort((a, b) => b.weight - a.weight)) {
      if (highlights.length === 4 || f.weight <= 0) break;
      if (
        !f.pair ||
        f.end - f.start > 45 ||
        /[\n.!?]/.test(text.slice(f.start, f.end))
      )
        continue;
      if (!highlights.some((h) => h.end > f.start && h.start < f.end))
        highlights.push({ start: f.start, end: f.end });
    }
    highlights.sort((a, b) => a.start - b.start);
  }
  return { language, signal, highlights };
}

export function analyse(blocks, models) {
  return passages(blocks).map((p) => ({ ...p, ...classify(p.text, models) }));
}
