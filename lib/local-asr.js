import {
  languageProbeRanges,
  speechSegments,
  transcriptionPrefix,
} from "./whisper-input.js";
let recognizer;

export async function transcribe(blob, progress, signal, english = false) {
  const ctx = new AudioContext();
  let decoded;
  try {
    decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
  } finally {
    await ctx.close();
  }
  const out = new OfflineAudioContext(
    1,
    Math.max(1, Math.round(decoded.duration * 16000)),
    16000,
  );
  const source = out.createBufferSource();
  source.buffer = decoded;
  source.connect(out.destination);
  source.start();
  const segments = speechSegments(
    (await out.startRendering()).getChannelData(0),
  );
  if (!segments.length) return "";
  signal?.throwIfAborted();
  const moduleURL =
    "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js";
  const { pipeline, env, LogitsProcessorList } = await import(
    /* webpackIgnore: true */ /* @vite-ignore */ moduleURL
  );
  env.allowLocalModels = false;
  env.backends.onnx.wasm.numThreads = 1;
  if (!recognizer) {
    progress(
      english ? "Downloading the speech model…" : "Chargement du modèle vocal…",
    );
    recognizer = pipeline(
      "automatic-speech-recognition",
      "Xenova/whisper-base",
      {
        revision: "64da57285918e20ea79ea5c88eed7197933abaa8",
        dtype: "q8",
        device: "wasm",
        progress_callback: (e) => {
          if (!signal?.aborted && e.status === "progress")
            progress(
              (english ? "Speech model" : "Modèle vocal") +
                " · " +
                Math.round(e.progress || 0) +
                " %",
            );
        },
      },
    ).catch((err) => {
      recognizer = null;
      throw err;
    });
  }
  const pipe = await recognizer;
  const config = pipe.model.generation_config;
  function options() {
    const processor = new LogitsProcessorList();
    processor.push(transcriptionPrefix(config));
    return {
      decoder_input_ids: [config.decoder_start_token_id],
      logits_processor: processor,
    };
  }
  async function identify(audio) {
    const { input_features } = await pipe.processor(audio);
    const tokens = await pipe.model.generate({
      inputs: input_features,
      ...options(),
      max_new_tokens: 1,
    });
    const languageId = Number(tokens.data.at(-1));
    tokens.dispose?.();
    input_features.dispose?.();
    return languageId;
  }
  const texts = [];
  for (let i = 0; i < segments.length; i++) {
    signal?.throwIfAborted();
    progress(
      (english ? "Transcribing" : "Transcription") +
        " · " +
        (i + 1) +
        "/" +
        segments.length,
    );
    const segment = segments[i];
    const ranges = languageProbeRanges(segment);
    const groups = [];
    for (const [start, end] of ranges) {
      signal?.throwIfAborted();
      const id =
        ranges.length === 1
          ? null
          : await identify(segment.subarray(start, end));
      const previous = groups.at(-1);
      if (previous && previous.id === id) previous.end = end;
      else groups.push({ start, end, id });
    }
    for (const { start, end, id } of groups) {
      signal?.throwIfAborted();
      const prefix =
        id === null
          ? options()
          : {
              decoder_input_ids: [
                config.decoder_start_token_id,
                id,
                config.task_to_id.transcribe,
                config.no_timestamps_token_id,
              ],
            };
      const { text } = await pipe(segment.subarray(start, end), {
        ...prefix,
        chunk_length_s: 25,
        stride_length_s: 4,
        return_timestamps: false,
      });
      if (text.trim()) texts.push(text.trim());
    }
  }
  return texts.join(" ");
}
