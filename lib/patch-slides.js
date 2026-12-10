import { documentHeading, languageOfDocument } from "./document-language.js";
import { strToU8 } from "fflate";
import { A, P, R, attr, tags, xml, esc, part, setPart } from "./office.js";
import { slideTextSizes } from "./slide-review.js";
const append = (parent, ns, name, attrs) => {
  const node = parent.ownerDocument.createElementNS(ns, name);
  Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, String(v)));
  parent.appendChild(node);
  return node;
};
function shape(id, text, x, y, w, h, size, language) {
  return (
    '<p:sp><p:nvSpPr><p:cNvPr id="' +
    id +
    '" name="Texte ' +
    id +
    '"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="' +
    x +
    '" y="' +
    y +
    '"/><a:ext cx="' +
    w +
    '" cy="' +
    h +
    '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>' +
    text
      .split("\n")
      .map(
        (s) =>
          '<a:p><a:r><a:rPr lang="' +
          (language === "en" ? "en-US" : "fr-FR") +
          '" sz="' +
          size +
          '"><a:solidFill><a:srgbClr val="253654"/></a:solidFill></a:rPr><a:t>' +
          esc(s) +
          "</a:t></a:r></a:p>",
      )
      .join("") +
    "</p:txBody></p:sp>"
  );
}
function inject(d, parent, fragment) {
  const tree = xml(
    '<root xmlns:p="' + P + '" xmlns:a="' + A + '">' + fragment + "</root>",
  );
  for (const n of Array.from(tree.documentElement.childNodes))
    parent.appendChild(d.importNode(n, true));
}
export function applySlide(o, id, answer, title, issue = {}) {
  const language = languageOfDocument(o.blocks);
  const [act, ix] = id.split("-"),
    n = Number(ix),
    d = o.slides[n],
    pres = part(o.files, "ppt/presentation.xml"),
    sz = tags(pres, P, "sldSz")[0],
    width = Number(sz?.getAttribute("cx") || 12192000),
    height = Number(sz?.getAttribute("cy") || 6858000);
  if (act === "projectfont") {
    const target = tags(d, P, "sp")[Number(id.split("-")[2])];
    if (!target || !(issue.minPt > 0)) throw Error("Actualisez le diagnostic.");
    for (const { run, props, size } of slideTextSizes(target)) {
      if (size >= issue.minPt) continue;
      const style = props || d.createElementNS(A, "a:rPr");
      if (!props) run.insertBefore(style, run.firstChild);
      style.setAttribute("sz", String(issue.minPt * 100));
    }
    return;
  }
  if (act === "number") {
    const max = Math.max(
      1,
      ...tags(d, P, "cNvPr").map((x) => +x.getAttribute("id")),
    );
    inject(
      d,
      tags(d, P, "spTree")[0],
      shape(
        max + 1,
        String(n + 1),
        Math.round(width * 0.93),
        Math.round(height * 0.93),
        Math.round(width * 0.06),
        300000,
        1200,
        language,
      ),
    );
    return;
  }
  if (act === "dense") {
    const s = tags(d, P, "sp")[issue.shape],
      body = tags(s, P, "txBody")[0],
      old = tags(body, A, "p");
    if (!old.length) throw Error("Zone de texte indisponible.");
    const sample = old[0].cloneNode(true);
    for (const p of old) body.removeChild(p);
    for (const line of answer.split("\n").filter(Boolean)) {
      const p = sample.cloneNode(true),
        texts = tags(p, A, "t");
      if (texts.length) {
        texts[0].textContent = line;
        texts.slice(1).forEach((t) => (t.textContent = ""));
      } else {
        const run = d.createElementNS(A, "a:r"),
          t = d.createElementNS(A, "a:t");
        t.textContent = line;
        run.appendChild(t);
        p.appendChild(run);
      }
      body.appendChild(p);
    }
    return;
  }
  const relpath = "ppt/_rels/presentation.xml.rels",
    rels = part(o.files, relpath),
    ct = part(o.files, "[Content_Types].xml"),
    list = tags(pres, P, "sldIdLst")[0];
  let idx = 1;
  while (o.files["ppt/slides/slide" + idx + ".xml"]) idx++;
  const path = "ppt/slides/slide" + idx + ".xml",
    first = o.paths[0],
    firstRel = first.replace(/\/([^/]+)$/, "/_rels/$1.rels");
  const layout = Array.from(
    part(o.files, firstRel).documentElement.childNodes,
  ).find(
    (n) => n.nodeType === 1 && n.getAttribute("Type").endsWith("/slideLayout"),
  );
  if (!layout) throw Error("La disposition du masque est introuvable.");
  const slide = o.slides[0].cloneNode(true),
    tree = tags(slide, P, "spTree")[0];
  for (const child of Array.from(tree.childNodes))
    if (!["nvGrpSpPr", "grpSpPr"].includes(child.localName))
      tree.removeChild(child);
  // Remove inherited media and timings linked to the original cover.
  for (const key of ["timing", "transition", "extLst", "bg"])
    for (const el of tags(slide, P, key)) el.parentNode.removeChild(el);
  const agenda = o.blocks
    .slice(1)
    .map((b) => b.text.split("\n").filter((t) => t && !/^PFE\s*\//i.test(t))[0])
    .filter(Boolean)
    .slice(0, 7)
    .join("\n");
  const pos = (k, f) => Math.round(k * f);
  inject(
    slide,
    tree,
    shape(
      2,
      documentHeading(act === "discipline" ? title : "Plan", language),
      pos(width, 0.08),
      pos(height, 0.09),
      pos(width, 0.84),
      pos(height, 0.15),
      3200,
      language,
    ) +
      shape(
        3,
        act === "discipline" ? answer : agenda,
        pos(width, 0.08),
        pos(height, 0.3),
        pos(width, 0.84),
        pos(height, 0.62),
        2200,
        language,
      ),
  );
  let rid = "rIdMarsa" + idx;
  while (
    Array.from(rels.documentElement.childNodes).some(
      (x) => x.getAttribute?.("Id") === rid,
    )
  )
    rid += "x";
  append(
    rels.documentElement,
    rels.documentElement.namespaceURI,
    "Relationship",
    { Id: rid, Type: R + "/slide", Target: "slides/slide" + idx + ".xml" },
  );
  const ids = tags(pres, P, "sldId"),
    newId = pres.createElementNS(P, "p:sldId");
  newId.setAttribute(
    "id",
    String(Math.max(255, ...ids.map((e) => +e.getAttribute("id"))) + 1),
  );
  newId.setAttributeNS(R, "r:id", rid);
  list.insertBefore(
    newId,
    act === "discipline" ? ids[ids.length - 1] : ids[1] || null,
  );
  append(ct.documentElement, ct.documentElement.namespaceURI, "Override", {
    PartName: "/" + path,
    ContentType:
      "application/vnd.openxmlformats-officedocument.presentationml.slide+xml",
  });
  const lrel = xml(
    '<Relationships xmlns="' + rels.documentElement.namespaceURI + '"/>',
  );
  lrel.documentElement.appendChild(lrel.importNode(layout, true));
  setPart(o.files, path, slide);
  setPart(o.files, path.replace(/\/([^/]+)$/, "/_rels/$1.rels"), lrel);
  setPart(o.files, "ppt/presentation.xml", pres);
  setPart(o.files, relpath, rels);
  setPart(o.files, "[Content_Types].xml", ct);
}
