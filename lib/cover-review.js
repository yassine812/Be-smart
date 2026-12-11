import { W, A, tags, attr } from "./office.js";

const wp =
  "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing";
const wps = "http://schemas.microsoft.com/office/word/2010/wordprocessingShape";
const mc = "http://schemas.openxmlformats.org/markup-compatibility/2006";
const vml = "urn:schemas-microsoft-com:vml";
function vivid(hex) {
  if (!/^[a-f0-9]{6}$/i.test(hex)) return false;
  const rgb = hex.match(/../g).map((x) => parseInt(x, 16));
  return Math.max(...rgb) - Math.min(...rgb) >= 94;
}
function shapeFill(o) {
  const size = tags(o.sections?.[0] || o.doc, W, "pgSz")[0];
  const width = Number(attr(size, W, "w") || 11906) * 635;
  const height = Number(attr(size, W, "h") || 16838) * 635;
  for (const p of o.ps.slice(0, 16)) {
    if (
      tags(p, W, "lastRenderedPageBreak").length ||
      tags(p, W, "br").some((b) => attr(b, W, "type") === "page")
    )
      break;
    for (const anchor of tags(p, wp, "anchor")) {
      if (!["1", "true"].includes(anchor.getAttribute("behindDoc"))) continue;
      const extent = tags(anchor, wp, "extent")[0];
      if (
        !(
          Number(extent?.getAttribute("cx")) >= width * 0.72 &&
          Number(extent?.getAttribute("cy")) >= height * 0.7
        )
      )
        continue;
      const props = tags(anchor, wps, "spPr")[0];
      if (
        !props ||
        tags(props, A, "prstGeom")[0]?.getAttribute("prst") !== "rect"
      )
        continue;
      const fill = Array.from(props.childNodes).find(
        (n) => n.namespaceURI === A && n.localName === "solidFill",
      );
      const color = fill && tags(fill, A, "srgbClr")[0];
      if (!color || !vivid(color.getAttribute("val"))) continue;
      const opacity = tags(color, A, "alpha")[0];
      if (opacity && Number(opacity.getAttribute("val")) < 70000) continue;
      let alternate = anchor.parentNode;
      while (
        alternate &&
        !(
          alternate.namespaceURI === mc &&
          alternate.localName === "AlternateContent"
        )
      )
        alternate = alternate.parentNode;
      const fallback = alternate && tags(alternate, mc, "Fallback")[0];
      return {
        color: color.getAttribute("val").toUpperCase(),
        node: color,
        fallback: fallback && tags(fallback, vml, "rect")[0],
      };
    }
  }
  return null;
}
function background(o) {
  const node = tags(o.doc, W, "background")[0];
  const color = attr(node, W, "color");
  if (!attr(node, W, "themeColor") && vivid(color))
    return { color: color.toUpperCase(), node, global: true };
}
export function coverFinding(o) {
  const found = shapeFill(o) || background(o);
  if (!found) return null;
  const { color, global } = found,
    yellow = color === "FFFF00";
  const fr = (yellow ? "jaune vif" : "de couleur vive") + " (#" + color + ")";
  return {
    id: global ? "cover-page-background" : "cover-shape-background",
    category: "format",
    group: "cover",
    title: global ? "Fond coloré du document" : "Fond coloré de la couverture",
    where: "Page 1 · Couverture",
    anchor: { page: 1, region: "cover" },
    color,
    observed: global
      ? "Le fond du document est " + fr + "."
      : "Un rectangle " +
        fr +
        " recouvre la majeure partie de la page, derrière le texte.",
    action: global
      ? "Vérifiez le modèle de votre établissement. Si ce fond est involontaire, appliquez un fond blanc au document."
      : "Vérifiez le modèle de votre établissement. Pour une couverture sobre, passez le rectangle en blanc. Le titre et les logos restent en place.",
    source: "Conseil de lisibilité",
    level: "Conseil",
    fix: true,
    en: {
      title: global ? "Document background colour" : "Cover background colour",
      where: "Page 1 · Cover",
      observed: global
        ? "The document uses background #" + color + "."
        : "A large " +
          (yellow ? "bright yellow" : "strongly coloured") +
          " rectangle (#" +
          color +
          ") sits behind the cover text.",
      action: global
        ? "Check the faculty template. If unintended, set the document background to white."
        : "Check the faculty template. Set the rectangle to white for a neutral cover and retain its title and logos.",
      source: "Readability guidance",
      level: "Advice",
    },
  };
}
export function clearCoverFill(o, id) {
  const found = id === "cover-shape-background" ? shapeFill(o) : background(o);
  if (!found) throw Error("Le fond a changé. Actualisez le diagnostic.");
  if (found.global) found.node.setAttributeNS(W, "w:color", "FFFFFF");
  else {
    found.node.setAttribute("val", "FFFFFF");
    if (found.fallback) {
      found.fallback.setAttribute("fillcolor", "#ffffff");
      for (const fill of tags(found.fallback, vml, "fill"))
        fill.setAttribute("color", "#ffffff");
    }
  }
}
