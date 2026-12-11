import { sourceBlockPaths } from "./report-pages.js";
import { guestHeaders } from "./guest-workspace.js";
export async function inspectLargeFile({
  file,
  kind,
  section,
  track,
  converted = false,
  manualProfile = false,
}) {
  const [{ openOffice }, { inspectDocument }] = await Promise.all([
    import("./office.js"),
    import("./inspect.js"),
  ]);
  const office = openOffice(new Uint8Array(await file.arrayBuffer()), kind);
  const programme =
    kind === "report"
      ? (await import("./report-program.js")).reportProgramme(
          office.blocks,
          section,
          track,
          manualProfile,
        )
      : null;
  if (programme) ({ section, track } = programme);
  const result = inspectDocument(
    office,
    kind,
    section,
    track,
    converted === true || converted === "true",
  );
  if (kind === "report") {
    result.programme = programme;
    const { canReviseParagraph } = await import("./report-revisions.js");
    const seen = new Map();
    const paths = sourceBlockPaths(office);
    result.passages = office.blocks
      .filter((b) => b.text.trim())
      .map((b) => {
        const occurrence = seen.get(b.text) || 0;
        seen.set(b.text, occurrence + 1);
        const bookmark =
          office.pdfSource &&
          office.ps[b.i]?.getElementsByTagNameNS(
            "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
            "bookmarkStart",
          );
        const id =
          bookmark &&
          Array.from(bookmark)
            .map((n) => n.getAttribute("w:name"))
            .find((n) => /^BeSmartPdf[1-9]\d*$/.test(n));
        const source = id && office.pdfSource.records[Number(id.slice(10)) - 1];
        const editable = canReviseParagraph(office, b);
        return {
          editable,
          sourceBlock: paths[b.i],
          paragraph: b.i,
          text: b.text,
          occurrence,
          ...(source ? { page: source.page, bbox: source.bbox } : {}),
        };
      });
    for (const row of [
      ...result.issues,
      ...(result.review?.outline || []),
      ...(result.review?.titles || []),
    ]) {
      if (row.anchor?.text) row.anchor.occurrences = seen.get(row.anchor.text);
    }
  }
  return result;
}
export async function sendLargeFile(action, blob, fields, signal) {
  const id = crypto.randomUUID();
  const url = "/api/transfer?id=" + id;
  const size = 512 * 1024;
  const headers = action === "fix" ? guestHeaders() : undefined;
  try {
    for (let i = 0; i * size < blob.size; i++) {
      const r = await fetch(url + "&part=" + i, {
        method: "PUT",
        headers,
        body: blob.slice(i * size, (i + 1) * size),
        signal,
      });
      if (!r.ok)
        throw Object.assign(
          new Error(
            (await r.json().catch(() => ({}))).error || "Transfert interrompu.",
          ),
          { status: r.status },
        );
    }
    fields.delete(action === "fix" ? "file" : "audio");
    fields.set("upload", id);
    fields.set("uploadSize", String(blob.size));
    return await fetch("/api/atelier/" + action, {
      method: "POST",
      headers,
      body: fields,
      signal,
    });
  } finally {
    fetch(url, { method: "DELETE", headers, keepalive: true }).catch(() => {});
  }
}
