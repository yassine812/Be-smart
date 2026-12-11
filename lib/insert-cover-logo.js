import { W, R, tags, part, setPart, xml } from "./office.js";
import { pngInfo } from "./report-media.js";
import { imageRun } from "./word-picture.js";
import { canAddCoverLogo } from "./cover-logo.js";

export function insertCoverLogo(o, image) {
  if (!canAddCoverLogo(o))
    throw Error("Vérifiez la couverture avant d’ajouter un autre logo.");
  const { bytes, width, height } = pngInfo(image);
  const relPath = "word/_rels/document.xml.rels",
    typePath = "[Content_Types].xml";
  const rels = part(o.files, relPath),
    types = part(o.files, typePath);
  const body = tags(o.doc, W, "body")[0];
  const relNs = rels.documentElement.namespaceURI,
    typeNs = types.documentElement.namespaceURI;
  const used = new Set(
    tags(rels, relNs, "Relationship").map((r) => r.getAttribute("Id")),
  );
  let index = 1;
  while (
    used.has("FacultyLogo" + index) ||
    o.files["word/media/faculty-logo-" + index + ".png"]
  )
    index++;
  const name = "media/faculty-logo-" + index + ".png",
    id = "FacultyLogo" + index;
  const wp =
    "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing";
  const docId =
    tags(o.doc, wp, "docPr").reduce(
      (max, n) => Math.max(max, Number(n.getAttribute("id")) || 0),
      0,
    ) + 1;
  const scale = Math.min(1, 100 / width, 60 / height);
  const data = xml(
    '<w:p xmlns:w="' +
      W +
      '" xmlns:r="' +
      R +
      '"><w:pPr><w:jc w:val="center"/></w:pPr>' +
      imageRun(
        docId,
        width * scale,
        height * scale,
        id,
        "Logo de l’établissement",
      ) +
      "</w:p>",
  );
  const logo = o.doc.importNode(data.documentElement, true);
  // Keep cover-page floating shapes anchored to their existing paragraphs.
  // Prefer unused space immediately below the institution's name.
  const first = Array.from(body.childNodes).filter((n) => n.nodeType === 1);
  const school = first.slice(0, 10).findIndex(
    (n) =>
      n.localName === "p" &&
      /institut|universit|facult|school|école/i.test(
        tags(n, W, "t")
          .map((t) => t.textContent)
          .join(" "),
      ),
  );
  const after = school >= 0 ? first[school + 1] : null;
  const onlyFormatting =
    after?.localName === "p" &&
    Array.from(after.childNodes)
      .filter((n) => n.nodeType === 1)
      .every(
        (n) =>
          n.namespaceURI === W &&
          (n.localName === "pPr" ||
            (n.localName === "r" &&
              Array.from(n.childNodes)
                .filter((c) => c.nodeType === 1)
                .every(
                  (c) =>
                    c.namespaceURI === W &&
                    (c.localName === "rPr" ||
                      (c.localName === "t" && !c.textContent.trim())),
                ))),
      ) &&
    !["sectPr", "pageBreakBefore", "pPrChange"].some(
      (k) => tags(after, W, k).length,
    );
  if (onlyFormatting) {
    const props = tags(after, W, "pPr")[0];
    if (props) {
      const align = tags(props, W, "jc")[0];
      if (align) align.setAttributeNS(W, "w:val", "center");
      else
        props.insertBefore(
          tags(logo, W, "jc")[0],
          tags(props, W, "rPr")[0] || null,
        );
    } else after.insertBefore(tags(logo, W, "pPr")[0], after.firstChild);
    after.appendChild(tags(logo, W, "r")[0]);
  } else body.insertBefore(logo, after || first[0] || null);
  const rel = rels.createElementNS(relNs, "Relationship");
  for (const [k, v] of Object.entries({
    Id: id,
    Type: R + "/image",
    Target: name,
  }))
    rel.setAttribute(k, v);
  rels.documentElement.appendChild(rel);
  if (
    !tags(types, typeNs, "Default").some(
      (n) => n.getAttribute("Extension")?.toLowerCase() === "png",
    )
  ) {
    const entry = types.createElementNS(typeNs, "Default");
    entry.setAttribute("Extension", "png");
    entry.setAttribute("ContentType", "image/png");
    types.documentElement.insertBefore(entry, types.documentElement.firstChild);
  }
  o.files["word/" + name] = bytes;
  setPart(o.files, relPath, rels);
  setPart(o.files, typePath, types);
}
