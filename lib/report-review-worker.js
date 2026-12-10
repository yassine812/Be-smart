import { inspectLargeFile } from "./large-file.js";

self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ report: await inspectLargeFile(data) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
