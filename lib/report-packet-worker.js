import { prepareReportPacket, restoreReportPacket } from "./report-packet.js";
self.onmessage = async ({ data: { file, corrected } }) => {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = corrected
      ? restoreReportPacket(
          bytes,
          new Uint8Array(await corrected.arrayBuffer()),
        )
      : prepareReportPacket(bytes);
    self.postMessage({ result }, [result.buffer]);
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
