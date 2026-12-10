import { speechLanguage } from "./languages.js";
let recognizer;
export async function transcribe(blob, locale, progress) {
  const moduleURL =
    "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js";
  const { pipeline, env } = await import(
    /* webpackIgnore: true */ /* @vite-ignore */ moduleURL
  );
  env.allowLocalModels = false;
  env.backends.onnx.wasm.numThreads = 1;
  if (!recognizer) {
    progress("Chargement de Whisper sur cet appareil…");
    recognizer = pipeline(
      "automatic-speech-recognition",
      "Xenova/whisper-base",
      {
        dtype: "q8",
        device: "wasm",
        progress_callback: (e) => {
          if (e.status === "progress")
            progress("Modèle vocal · " + Math.round(e.progress || 0) + " %");
        },
      },
    ).catch((e) => {
      recognizer = null;
      throw e;
    });
  }
  const pipe = await recognizer;
  progress("Transcription de votre enregistrement…");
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
    ),
    source = out.createBufferSource();
  source.buffer = decoded;
  source.connect(out.destination);
  source.start();
  const mono = await out.startRendering();
  return (
    await pipe(mono.getChannelData(0), {
      language: speechLanguage(locale).whisper,
      task: "transcribe",
      chunk_length_s: 25,
      stride_length_s: 4,
    })
  ).text;
}
