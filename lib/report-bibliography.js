import { normalize } from "./catalog.js";
import { W, R, attr, tags, part } from "./office.js";

const B = "http://schemas.openxmlformats.org/officeDocument/2006/bibliography";
const referenceHeading =
  /^(?:bibliographie|sitographie|webographie|netographie|references|bibliography|works cited|reference list|sources)(?:$| et | bibliograph| and )/;
export function isReferenceSection(rule) {
  return (
    rule.key === "references" || referenceHeading.test(normalize(rule.title))
  );
}

// These are reading suggestions only. They enter the draft when the student
// confirms that the source was used in their own project.
const reading = [
  [
    /\bfaster[ -]?r[ -]?cnn\b/i,
    "Ren, S., He, K., Girshick, R. & Sun, J. (2015). Faster R-CNN: Towards Real-Time Object Detection with Region Proposal Networks.",
    "https://papers.nips.cc/paper_files/paper/2015/hash/14bfa6bb14875e45bba028a21ed38046-Abstract.html",
  ],
  [
    /\braspberry\s*pi\s*4\s*mod[eè]le?\s*b\b/i,
    "Raspberry Pi. Raspberry Pi 4 Model B.",
    "https://www.raspberrypi.com/products/raspberry-pi-4-model-b/",
  ],
  [
    /\bopencv\b/i,
    "OpenCV. OpenCV modules (4.x).",
    "https://docs.opencv.org/4.x/",
  ],
  [
    /\bpytorch\b/i,
    "PyTorch. PyTorch documentation.",
    "https://docs.pytorch.org/docs/stable/index.html",
  ],
];
function cleanUrl(value) {
  let url = value.trim();
  if (/^www\./i.test(url)) url = "https://" + url;
  if (!/^https?:\/\//i.test(url)) return "";
  try {
    // Some Word exports re-encode an already UTF-8 path as Latin-1.
    if (
      /[ÃÂ][\u0080-\u00bf]/u.test(url) &&
      [...url].every((c) => c.charCodeAt(0) < 256)
    ) {
      try {
        url = new TextDecoder("utf-8", { fatal: true }).decode(
          Uint8Array.from(url, (c) => c.charCodeAt(0)),
        );
      } catch {}
    }
    const parsed = new URL(url);
    if (parsed.username || parsed.password) return "";
    return parsed.href;
  } catch {
    return "";
  }
}
function linkText(url, label) {
  const u = new URL(url);
  if (
    /^(?:[a-z-]+\.)?wikipedia\.org$/i.test(u.hostname) &&
    u.pathname.startsWith("/wiki/")
  ) {
    let title = u.pathname.slice(6);
    try {
      title = decodeURIComponent(title);
    } catch {}
    return (
      (u.hostname.startsWith("fr.") ? "Wikipédia" : "Wikipedia") +
      ". " +
      title.replace(/_/g, " ") +
      ". " +
      url
    );
  }
  return label &&
    !/^(?:https?:|www\.|ici$|here$|lien$|link$|\[?\d+\]?$)/i.test(label)
    ? label.replace(/[.\s]+$/u, "") + ". " + url
    : url;
}
function documentLinks(o, story = "document") {
  const path = "word/_rels/" + story + ".xml.rels";
  if (!o.files?.[path]) return new Map();
  const rels = part(o.files, path).documentElement;
  return new Map(
    Array.from(rels.childNodes)
      .filter(
        (n) =>
          n.localName === "Relationship" &&
          n.getAttribute("TargetMode") === "External" &&
          n.getAttribute("Type")?.endsWith("/hyperlink"),
      )
      .map((n) => [n.getAttribute("Id"), n.getAttribute("Target")]),
  );
}
function wordSources(o, citations) {
  const result = [];
  if (!citations.size) return result;
  for (const path of Object.keys(o.files || {}).filter((p) =>
    /^customXml\/item\d+\.xml$/.test(p),
  )) {
    const doc = part(o.files, path);
    if (doc.documentElement.namespaceURI !== B) continue;
    for (const source of tags(doc, B, "Source")) {
      const get = (name) => tags(source, B, name)[0]?.textContent.trim() || "";
      const tag = get("Tag"),
        title = get("Title");
      if (!citations.has(tag) || !title) continue;
      const authorNode = tags(source, B, "Author")[0];
      const names = authorNode
        ? tags(authorNode, B, "Person")
            .map((p) =>
              ["Last", "First"]
                .map((n) => tags(p, B, n)[0]?.textContent.trim())
                .filter(Boolean)
                .join(", "),
            )
            .filter(Boolean)
        : [];
      const author =
        names.join(" & ") ||
        (authorNode && tags(authorNode, B, "Corporate")[0]?.textContent.trim());
      const url = cleanUrl(get("URL"));
      const line =
        [
          author,
          get("Year") && "(" + get("Year") + ")",
          title,
          get("JournalName") || get("Publisher"),
        ]
          .filter(Boolean)
          .join(". ") + ".";
      result.push({
        line: url ? line + " " + url : line,
        url,
        anchor: citations.get(tag),
      });
    }
  }
  return result;
}
const rawLink =
  /https?:\/\/[^\s<>"«»]+|\bwww\.[^\s<>"«»]+|\b10\.\d{4,9}\/[-._;()/:A-Z\d]+/gi;
function urlInText(raw) {
  let value = raw.replace(/[.,;:!?\]}]+$/g, "");
  while (
    value.endsWith(")") &&
    (value.match(/\)/g) || []).length > (value.match(/\(/g) || []).length
  )
    value = value.slice(0, -1);
  return cleanUrl(/^10\./.test(value) ? "https://doi.org/" + value : value);
}
export function reportBibliography(o, map) {
  const links = documentLinks(o),
    entries = new Map(),
    unresolved = new Map(),
    citations = new Map();
  const rows = map.rows.filter(
    (r) => !r.tocEntry && r.kind !== "running" && (r.text || r.p),
  );
  const add = (line, url, anchor) => {
    const key = url || line;
    if (!entries.has(key)) entries.set(key, { line, url, anchor });
  };
  const noteRows = [];
  for (const type of ["footnote", "endnote"]) {
    const path = "word/" + type + "s.xml";
    if (!o.files?.[path] || !o.doc) continue;
    const pointers = tags(o.doc, W, type + "Reference");
    if (!pointers.length) continue;
    const anchors = new Map(rows.map((row) => [row.p, row.anchor]));
    const notes = new Map(
      tags(part(o.files, path), W, type).map((note) => [
        attr(note, W, "id"),
        note,
      ]),
    );
    const noteLinks = documentLinks(o, type + "s");
    for (const pointer of pointers) {
      let parent = pointer.parentNode;
      while (parent && parent.localName !== "p") parent = parent.parentNode;
      const anchor = anchors.get(parent),
        note = notes.get(attr(pointer, W, "id"));
      if (!anchor || !note) continue;
      for (const p of tags(note, W, "p"))
        noteRows.push({
          p,
          anchor,
          text: tags(p, W, "t")
            .map((t) => t.textContent)
            .join(""),
          links: noteLinks,
        });
    }
  }
  for (const row of [...rows, ...noteRows]) {
    const { text, p, anchor } = row;
    if (p) {
      for (const link of tags(p, W, "hyperlink")) {
        const url = cleanUrl(
          (row.links || links).get(attr(link, R, "id")) || "",
        );
        if (url)
          add(
            linkText(
              url,
              tags(link, W, "t")
                .map((t) => t.textContent)
                .join("")
                .trim(),
            ),
            url,
            anchor,
          );
      }
      const fields = [
        ...tags(p, W, "fldSimple").map((f) => attr(f, W, "instr")),
        tags(p, W, "instrText")
          .map((t) => t.textContent)
          .join(""),
      ];
      for (const field of fields) {
        for (const hit of field.matchAll(
          /\bCITATION\s+(?:"([^"]+)"|([^\s\\]+))/gi,
        ))
          if (!citations.has(hit[1] || hit[2]))
            citations.set(hit[1] || hit[2], anchor);
        for (const hit of field.matchAll(
          /\bHYPERLINK\s+"(https?:\/\/[^"]+)"/gi,
        )) {
          const url = cleanUrl(hit[1]);
          if (url) add(linkText(url, text), url, anchor);
        }
      }
    }
    for (const line of text.split(/\r?\n/)) {
      const reference = line.match(/^\s*(\[\d{1,3}\])\s+(.{12,})/);
      const formal =
        reference &&
        /^\p{Lu}[\p{L}\p{M}\p{P}\s]{1,100}\((?:19|20)\d{2}[a-z]?\)[.,:]?\s+\S.{5}/u.test(
          reference[2],
        );
      const credited = line.match(
        /^(?:source(?:\s+de\s+(?:la figure|ce tableau))?|d.après)\s*:\s*(.{10,})$/iu,
      )?.[1];
      const credit =
        credited &&
        !/^(?:https?:|www\.)|(?:élaboration|travail|conception) personnel|réalisé par (?:moi|nous)|^auteur\b|^internet\b/i.test(
          credited,
        ) &&
        /\b(?:19|20)\d{2}\b|https?:\/\/|\bdoi\b/i.test(credited);

      const urls = [...line.matchAll(rawLink)]
        .map((m) => urlInText(m[0]))
        .filter(Boolean);
      if (formal) add(line.trim(), urls[0] || "", anchor);
      else if (credit) add(credited, urls[0] || "", anchor);
      for (const url of urls) add(linkText(url, ""), url, anchor);
      for (const m of line.matchAll(/\[\d{1,3}\]/g))
        if (!unresolved.has(m[0])) unresolved.set(m[0], anchor);
      for (const m of line.matchAll(
        /\(\p{Lu}[\p{L}’'-]+(?: et al\.)?,\s*(?:19|20)\d{2}[a-z]?\)/gu,
      ))
        if (!unresolved.has(m[0])) unresolved.set(m[0], anchor);
    }
  }
  for (const entry of wordSources(o, citations)) {
    entries.set(entry.url || entry.line, entry);
    const cached = entry.anchor?.text?.trim();
    if (cached && unresolved.has(cached)) unresolved.delete(cached);
  }
  const found = [...entries.values()];
  for (const e of found) {
    const marker = e.line.match(/^\[\d+\]/)?.[0];
    if (marker) unresolved.delete(marker);
  }
  const candidates = [];
  for (const [pattern, title, url] of reading) {
    const row = rows.find((r) => r.kind !== "caption" && pattern.test(r.text));
    if (row && !entries.has(url))
      candidates.push({
        line: title + " " + url,
        title,
        url,
        anchor: row.anchor,
      });
  }
  return {
    entries: found,
    candidates,
    unresolved: [...unresolved].map(([marker, anchor]) => ({ marker, anchor })),
  };
}
