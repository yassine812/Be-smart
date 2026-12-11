export async function inspectLargeFile({
  file,
  kind,
  section,
  track,
  converted = false,
}) {
  const [{ openOffice }, { inspectDocument }] = await Promise.all([
    import("./office.js"),
    import("./inspect.js"),
  ]);
  const office = openOffice(new Uint8Array(await file.arrayBuffer()), kind);
  const result = inspectDocument(
    office,
    kind,
    section,
    track,
    converted === true || converted === "true",
  );
  if (kind === "report") {
    const seen = new Map();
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
        return {
          paragraph: b.i,
          text: b.text,
          occurrence,
          ...(source ? { page: source.page, bbox: source.bbox } : {}),
        };
      });
  }
  return result;
}
export async function sendLargeFile(action, blob, fields, signal) {
  const id = crypto.randomUUID();
  const url = "/api/transfer?id=" + id;
  const size = 512 * 1024;
  try {
    for (let i = 0; i * size < blob.size; i++) {
      const r = await fetch(url + "&part=" + i, {
        method: "PUT",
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
      body: fields,
      signal,
    });
  } finally {
    fetch(url, { method: "DELETE", keepalive: true }).catch(() => {});
  }
}
