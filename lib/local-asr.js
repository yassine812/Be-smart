import { speechSegments, transcriptionPrefix } from "./whisper-input.js";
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
  const processor = new LogitsProcessorList();
  processor.push(transcriptionPrefix(config));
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
    const { text } = await pipe(segments[i], {
      decoder_input_ids: [config.decoder_start_token_id],
      logits_processor: processor,
      chunk_length_s: 25,
      stride_length_s: 4,
      return_timestamps: false,
    });
    if (text.trim()) texts.push(text.trim());
  }
  return texts.join(" ");
}
