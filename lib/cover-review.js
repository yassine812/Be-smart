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
const direct = (el, ns, local) =>
  Array.from(el?.childNodes || []).find(
    (n) => n.namespaceURI === ns && n.localName === local,
  );
function vividFill(node) {
  const solid = direct(node, A, "solidFill");
  const color = direct(solid, A, "srgbClr");
  const opacity = direct(color, A, "alpha");
  return color &&
    vivid(color.getAttribute("val")) &&
    (!opacity || Number(opacity.getAttribute("val")) >= 70000)
    ? color
    : null;
}
function coverShape(o, part) {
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
      const fill = vividFill(props);
      const line = direct(props, A, "ln"),
        stroke = vividFill(line);
      const node = part === "stroke" ? stroke : fill;
      if (!node) continue;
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
        color: node.getAttribute("val").toUpperCase(),
        node,
        line,
        stroke,
        borderOnly: part === "stroke",
        matchingBorder:
          !!stroke &&
          !!fill &&
          stroke.getAttribute("val").toUpperCase() ===
            fill.getAttribute("val").toUpperCase(),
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
  const found =
    coverShape(o, "fill") || coverShape(o, "stroke") || background(o);
  if (!found) return null;
  const { color, global } = found,
    yellow = color === "FFFF00";
  const fr = (yellow ? "jaune vif" : "de couleur vive") + " (#" + color + ")";
  if (found.borderOnly)
    return {
      id: "cover-shape-border",
      category: "format",
      group: "cover",
      title: "Contour coloré de la couverture",
      where: "Page 1 · Couverture",
      anchor: { page: 1, region: "cover" },
      color,
      fix: true,
      observed: "Le trait du rectangle de couverture est " + fr + ".",
      action: "Retirer le contour du rectangle de la page 1.",
      source: "Conseil de lisibilité",
      level: "Conseil",
      en: {
        title: "Coloured cover outline",
        where: "Page 1 · Cover",
        observed:
          "The outline of the cover rectangle is " +
          (yellow ? "yellow " : "") +
          "(#" +
          color +
          ").",
        action: "Remove the rectangle’s outline on page 1.",
        source: "Readability guidance",
        level: "Advice",
      },
    };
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
        (found.matchingBorder ? ", avec un contour de la même couleur," : "") +
        " recouvre la majeure partie de la page, derrière le texte.",
    action: global
      ? "Vérifiez le modèle de votre établissement. Si ce fond est involontaire, appliquez un fond blanc au document."
      : found.matchingBorder
        ? "Passer le fond du rectangle en blanc et retirer son contour de la même couleur."
        : "Passer le fond du rectangle en blanc.",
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
          ") sits behind the cover text." +
          (found.matchingBorder ? " Its outline has the same colour." : ""),
      action: global
        ? "Check the faculty template. If unintended, set the document background to white."
        : found.matchingBorder
          ? "Set the rectangle to white and remove its matching outline."
          : "Set the rectangle to white.",
      source: "Readability guidance",
      level: "Advice",
    },
  };
}
export function clearCoverFill(o, id) {
  const found =
    id === "cover-shape-background"
      ? coverShape(o, "fill")
      : id === "cover-shape-border"
        ? coverShape(o, "stroke")
        : id === "cover-page-background"
          ? background(o)
          : null;
  if (!found) throw Error("La couverture a changé. Actualisez le diagnostic.");
  if (found.global) {
    found.node.setAttributeNS(W, "w:color", "FFFFFF");
    return;
  }
  if (!found.borderOnly) {
    found.node.setAttribute("val", "FFFFFF");
    if (found.fallback) {
      found.fallback.setAttribute("fillcolor", "#ffffff");
      for (const fill of tags(found.fallback, vml, "fill"))
        fill.setAttribute("color", "#ffffff");
    }
  }
  if (found.borderOnly || found.matchingBorder) {
    found.line.replaceChild(
      o.doc.createElementNS(A, "a:noFill"),
      found.stroke.parentNode,
    );
    if (found.fallback) {
      found.fallback.setAttribute("stroked", "f");
      for (const stroke of tags(found.fallback, vml, "stroke"))
        stroke.setAttribute("on", "f");
    }
  }
}
