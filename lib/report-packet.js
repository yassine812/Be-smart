import { unzipSync, zipSync } from "fflate";
// Word corrections only write document.xml. Keep the original media, fonts,
// relationships and custom parts on the device during a correction.
export function prepareReportPacket(bytes) {
  let total = 0;
  const parts = unzipSync(bytes, {
    filter: (entry) => {
      const keep =
        /^word\/(?:[^/]+\.xml|theme\/[^/]+\.xml|_rels\/document\.xml\.rels)$/.test(
          entry.name,
        ) || entry.name === "customXml/itemBeSmartPdf.xml";
      if (keep && (total += entry.originalSize) > 48 * 1024 * 1024)
        throw Error("Document trop volumineux.");
      return keep;
    },
  });
  if (!parts["word/document.xml"]) throw Error("Document Word illisible.");
  // The server keys credit redemption to these bytes, including on a retry.
  return zipSync(parts, { level: 3, mtime: new Date(1980, 0, 1) });
}
export function restoreReportPacket(original, corrected) {
  let total = 0;
  const files = unzipSync(original, {
    filter: (entry) => {
      if ((total += entry.originalSize) > 48 * 1024 * 1024)
        throw Error("Document trop volumineux.");
      return true;
    },
  });
  const doc = unzipSync(corrected, {
    filter: (e) =>
      e.name === "word/document.xml" && e.originalSize <= 48 * 1024 * 1024,
  })["word/document.xml"];
  if (!doc?.length) throw Error("Correction incomplète.");
  files["word/document.xml"] = doc;
  return zipSync(files, { level: 2 });
}
