// Transformers.js 3.8 defaults to English if no language is supplied. Let
// Whisper score its three language tokens, then decode in transcription mode.
export function transcriptionPrefix(config) {
  const languageIds = ["ar", "fr", "en"].map(
    (code) => config.lang_to_id["<|" + code + "|>"],
  );
  const prefix = [
    null,
    config.task_to_id.transcribe,
    config.no_timestamps_token_id,
  ];
  return (sequences, logits) => {
    const step = sequences[0].length - 1;
    if (step >= prefix.length) return logits;
    const scores = logits.data;
    const token =
      step === 0
        ? languageIds.reduce((best, id) =>
            scores[id] > scores[best] ? id : best,
          )
        : prefix[step];
    scores.fill(-Infinity);
    scores[token] = 0;
    return logits;
  };
}

// Split on sustained pauses so a new utterance can start in another language.
// For uninterrupted speech Whisper's overlapping windows handle long audio.
export function speechSegments(samples, rate = 16000) {
  const frame = Math.round(rate * 0.02),
    levels = [];
  for (let i = 0; i < samples.length; i += frame) {
    let sum = 0;
    const end = Math.min(i + frame, samples.length);
    for (let j = i; j < end; j++) sum += samples[j] ** 2;
    levels.push(Math.sqrt(sum / (end - i)));
  }
  const peak = Math.max(0, ...levels);
  if (peak < 0.0005) return [];
  const threshold = Math.max(0.0003, Math.min(0.012, peak * 0.04));
  const ranges = [];
  let first = -1,
    last = -1;
  function close() {
    if (first >= 0 && last - first >= 4)
      ranges.push(
        samples.subarray(
          Math.max(0, (first - 6) * frame),
          Math.min(samples.length, (last + 7) * frame),
        ),
      );
    first = -1;
    last = -1;
  }
  for (let i = 0; i < levels.length; i++) {
    if (levels[i] > threshold) {
      if (first < 0) first = i;
      last = i;
    } else if (first >= 0 && i - last >= 22) close();
  }
  close();
  return ranges;
}

// A speaker can switch languages at a word boundary without taking a breath.
// Probe either side of short gaps, keeping enough syllables for identification.
export function languageProbeRanges(samples, rate = 16000) {
  const frame = Math.max(1, Math.round(rate * 0.01));
  const levels = [];
  for (let i = 0; i < samples.length; i += frame) {
    const end = Math.min(i + frame, samples.length);
    let sum = 0;
    for (let j = i; j < end; j++) sum += samples[j] ** 2;
    levels.push(Math.sqrt(sum / (end - i)));
  }
  const threshold = Math.max(
    0.0003,
    Math.min(0.012, Math.max(...levels) * 0.04),
  );
  const pauses = [];
  for (let i = 0; i < levels.length; ) {
    if (levels[i] > threshold) {
      i++;
      continue;
    }
    const start = i;
    while (i < levels.length && levels[i] <= threshold) i++;
    if (i - start >= 7)
      pauses.push({
        at: Math.round(((start + i) * frame) / 2),
        length: i - start,
      });
  }
  const cuts = [0, samples.length];
  const minimum = rate * 0.75;
  for (const pause of pauses.sort((a, b) => b.length - a.length)) {
    if (cuts.every((cut) => Math.abs(cut - pause.at) >= minimum))
      cuts.push(pause.at);
  }
  cuts.sort((a, b) => a - b);
  return cuts.slice(1).map((end, i) => [cuts[i], end]);
}
