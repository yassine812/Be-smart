export async function inspectLargeFile({ file, kind, section, track }) {
  const [{ openOffice }, { inspect }, { profileFor }] = await Promise.all([
    import("./office.js"),
    import("./inspect.js"),
    import("./catalog.js"),
  ]);
  const office = openOffice(new Uint8Array(await file.arrayBuffer()), kind);
  return {
    issues: inspect(office, kind, section, track),
    count: office.blocks.length,
    unit: kind === "report" ? "paragraphes" : "diapositives",
    partial: false,
    manuals: profileFor(section, track, kind).manual.map((r) => ({
      title: r.title,
      action: r.action,
      reference: r.reference,
      level: r.level,
      source: r.guide.title,
      url: r.guide.url,
    })),
  };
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
