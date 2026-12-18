import { analyse } from "./ai-detection.js";

self.onmessage = async ({ data: blocks }) => {
  try {
    const [fr, en] = await Promise.all(
      ["fr", "en"].map(async (key) => {
        const response = await fetch("/detection/" + key + ".json");
        if (!response.ok) throw Error("Model unavailable");
        return response.json();
      }),
    );
    self.postMessage({ results: analyse(blocks, { fr, en }) });
  } catch {
    self.postMessage({ error: true });
  }
};
