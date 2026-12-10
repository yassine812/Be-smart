import { compareSources } from "./similarity.js";
self.onmessage = ({ data }) => {
  try {
    self.postMessage({ result: compareSources(data.blocks, data.sources) });
  } catch {
    self.postMessage({
      error: "La comparaison n’a pas abouti. Essayez avec moins de sources.",
    });
  }
};
