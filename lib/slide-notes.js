import { strToU8, unzipSync, zipSync } from "fflate";
import { A, P, R, part, setPart, tags, esc } from "./office.js";

const presentation = "ppt/presentation.xml";
const relationships = "ppt/_rels/presentation.xml.rels";
const types = "[Content_Types].xml";
const relNS = "http://schemas.openxmlformats.org/package/2006/relationships";
const noteType =
  "application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml";
const themeType = "application/vnd.openxmlformats-officedocument.theme+xml";

// The editor creates each slide's notes on its first edit. Some exporters omit
// the optional shared master that the editor needs for that operation.
function placeholder(id, type, x, y, cx, cy) {
  const body = type === "body";
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${type}"/><p:cNvSpPr/><p:nvPr><p:ph type="${type}"${body ? ' idx="1"' : ""}/></p:nvPr></p:nvSpPr>
    <p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
    ${body ? "<p:txBody><a:bodyPr/><a:lstStyle/><a:p/></p:txBody>" : ""}</p:sp>`;
}

function master(width, height) {
  const x = Math.round(width * 0.1),
    cx = width - 2 * x;
  return `<p:notesMaster xmlns:p="${P}" xmlns:a="${A}"><p:cSld><p:spTree>
    <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
    <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
    ${placeholder(2, "sldImg", x, Math.round(height * 0.06), cx, Math.round(height * 0.38))}
    ${placeholder(3, "body", x, Math.round(height * 0.49), cx, Math.round(height * 0.43))}
    </p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/></p:notesMaster>`;
}

function append(parent, name, attributes) {
  const node = parent.ownerDocument.createElementNS(parent.namespaceURI, name);
  for (const [key, value] of Object.entries(attributes))
    node.setAttribute(key, value);
  parent.appendChild(node);
  return node;
}

export function enableSlideNotes(bytes) {
  const names = new Set();
  let expanded = 0;
  const metadata = unzipSync(bytes, {
    filter(entry) {
      names.add(entry.name);
      expanded += entry.originalSize;
      return (
        [presentation, relationships, types].includes(entry.name) &&
        entry.originalSize <= 2 * 1024 * 1024
      );
    },
  });
  if (!metadata[presentation] || !metadata[relationships] || !metadata[types])
    return bytes;
  const doc = part(metadata, presentation);
  if (
    tags(doc, P, "notesMasterId").length ||
    !tags(doc, P, "presentation").length
  )
    return bytes;
  // Preserve packages that use signatures or exceed the application's Office reader limits.
  if (
    expanded > 48 * 1024 * 1024 ||
    names.size > 5000 ||
    [...names].some((name) => name.startsWith("_xmlsignatures/"))
  )
    return bytes;
  const content = part(metadata, types);
  const theme = tags(content, content.documentElement.namespaceURI, "Override")
    .find((el) => el.getAttribute("ContentType") === themeType)
    ?.getAttribute("PartName");
  if (!theme || !names.has(theme.slice(1))) return bytes;
  const rels = part(metadata, relationships);
  const present = rels.documentElement;
  const ids = new Set(
    tags(rels, relNS, "Relationship").map((el) => el.getAttribute("Id")),
  );
  let index = 1;
  while (
    names.has(`ppt/notesMasters/notesMaster${index}.xml`) ||
    names.has(`ppt/notesMasters/_rels/notesMaster${index}.xml.rels`)
  )
    index++;
  const basename = `notesMaster${index}.xml`;
  const target = "notesMasters/" + basename;
  let id = "rIdBeSmartNotes";
  while (ids.has(id)) id += "_";
  const root = doc.documentElement;
  let list = tags(doc, P, "notesMasterIdLst")[0];
  if (!list) {
    list = doc.createElementNS(P, "p:notesMasterIdLst");
    const next = Array.from(root.childNodes).find(
      (el) => el.nodeType === 1 && el.localName !== "sldMasterIdLst",
    );
    root.insertBefore(list, next || null);
  }
  append(list, "p:notesMasterId", {}).setAttributeNS(R, "r:id", id);
  append(present, "Relationship", {
    Id: id,
    Type: R + "/notesMaster",
    Target: target,
  });
  append(content.documentElement, "Override", {
    PartName: "/ppt/" + target,
    ContentType: noteType,
  });
  const size = tags(doc, P, "notesSz")[0];
  const files = unzipSync(bytes);
  files["ppt/" + target] = strToU8(
    master(
      Number(size?.getAttribute("cx")) || 6858000,
      Number(size?.getAttribute("cy")) || 9144000,
    ),
  );
  files["ppt/notesMasters/_rels/" + basename + ".rels"] = strToU8(
    `<Relationships xmlns="${relNS}"><Relationship Id="rIdTheme" Type="${R}/theme" Target="${esc(theme)}"/></Relationships>`,
  );
  setPart(files, presentation, doc);
  setPart(files, relationships, rels);
  setPart(files, types, content);
  return zipSync(files, { level: 1 });
}
