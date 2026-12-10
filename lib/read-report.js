export async function readReport(fields, signal) {
  signal.throwIfAborted();
  if (typeof Worker === "undefined") {
    const { inspectLargeFile } = await import("./large-file.js");
    return inspectLargeFile(fields);
  }
  const worker = new Worker(
    new URL("./report-review-worker.js", import.meta.url),
    { type: "module" },
  );
  try {
    return await new Promise((resolve, reject) => {
      const abort = () =>
        reject(new DOMException("Review cancelled", "AbortError"));
      signal.addEventListener("abort", abort, { once: true });
      worker.onmessage = ({ data }) => {
        signal.removeEventListener("abort", abort);
        if (data.error) reject(new Error(data.error));
        else resolve(data.report);
      };
      worker.onerror = () => {
        signal.removeEventListener("abort", abort);
        import("./large-file.js")
          .then((m) => m.inspectLargeFile(fields))
          .then(resolve, reject);
      };
      worker.postMessage(fields);
    });
  } finally {
    worker.terminate();
  }
}
