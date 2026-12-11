import {
  AutoProcessor,
  AutoModelForVision2Seq,
  RawImage,
  env,
} from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js";
env.allowLocalModels = false;
env.backends.onnx.wasm.numThreads = 1;
const id = "HuggingFaceTB/SmolVLM-256M-Instruct";
const revision = "d039ab0d4b9311b617e8ffec1d06c8464364aeb3";
let model, processor;
const downloads = new Map();
let lastProgress = 0;
self.onmessage = async ({ data: { blob, question, en } }) => {
  try {
    const opts = { revision };
    processor ??= await AutoProcessor.from_pretrained(id, opts);
    model ??= await AutoModelForVision2Seq.from_pretrained(id, {
      ...opts,
      device: "wasm",
      progress_callback: (event) => {
        if (
          event.status !== "progress" ||
          !event.file.endsWith(".onnx") ||
          !event.total
        )
          return;
        downloads.set(event.file, event);
        if (downloads.size < 3) return;
        const files = [...downloads.values()];
        const percent = Math.floor(
          (100 * files.reduce((n, f) => n + f.loaded, 0)) /
            files.reduce((n, f) => n + f.total, 0),
        );
        if (percent >= lastProgress + 5) {
          lastProgress = percent;
          self.postMessage({ progress: percent });
        }
      },
      dtype: {
        embed_tokens: "q4",
        vision_encoder: "q4",
        decoder_model_merged: "q4",
      },
    });
    self.postMessage({ reading: true });
    const image = await RawImage.fromBlob(blob);
    const prompt = processor.apply_chat_template(
      [
        {
          role: "user",
          content: [
            { type: "image" },
            {
              type: "text",
              text:
                (en
                  ? "Answer briefly in English about the visible image. "
                  : "Réponds brièvement en français à propos de l’image visible. ") +
                question,
            },
          ],
        },
      ],
      { add_generation_prompt: true },
    );
    const inputs = await processor(prompt, [image], {
      do_image_splitting: false,
    });
    const output = await model.generate({
      ...inputs,
      max_new_tokens: 90,
      do_sample: false,
    });
    const tokens = output.tolist()[0].slice(inputs.input_ids.dims.at(-1));
    self.postMessage({
      text: processor.tokenizer
        .decode(tokens, { skip_special_tokens: true })
        .trim(),
    });
  } catch (error) {
    self.postMessage({ failed: true, reason: error.message });
  }
};
