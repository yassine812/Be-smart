import { prepareReportPacket, restoreReportPacket } from "./report-packet.js";
import { openOffice, writeOffice } from "./office.js";
import { clearCoverFill } from "./cover-review.js";
import { insertCoverLogo } from "./insert-cover-logo.js";
self.onmessage = async ({ data: { file, corrected, coverIssue, logo } }) => {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (coverIssue) {
      const o = openOffice(bytes, "report");
      if (coverIssue === "cover-logo-missing") insertCoverLogo(o, logo);
      else clearCoverFill(o, coverIssue);
      const result = writeOffice(o);
      self.postMessage({ result }, [result.buffer]);
      return;
    }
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
