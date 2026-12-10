import { W, A, tags, attr, part } from "./office.js";
import { normalize } from "./catalog.js";
const children = (node, key) =>
  node
    ? Array.from(node.childNodes).filter(
        (n) => n.namespaceURI === W && n.localName === key,
      )
    : [];
const first = (node, key) => children(node, key)[0];
export function formatReader(o, { headingDetails = false } = {}) {
  const styles = o.files["word/styles.xml"]
      ? part(o.files, "word/styles.xml")
      : null,
    byId = new Map();
  let normal = null;
  for (const st of styles ? tags(styles, W, "style") : []) {
    byId.set(attr(st, W, "styleId"), st);
    if (attr(st, W, "type") === "paragraph" && attr(st, W, "default") === "1")
      normal = st;
  }
  const defaults = styles ? tags(styles, W, "docDefaults")[0] : null;
  const theme =
    headingDetails && o.files["word/theme/theme1.xml"]
      ? part(o.files, "word/theme/theme1.xml")
      : null;
  const themeFaces = {};
  if (theme) {
    for (const family of ["major", "minor"]) {
      const scheme = tags(theme, A, family + "Font")[0];
      if (scheme)
        themeFaces[family] = tags(scheme, A, "latin")[0]?.getAttribute(
          "typeface",
        );
    }
  }
  function chain(id) {
    const out = [],
      seen = new Set();
    let st = byId.get(id);
    while (st && !seen.has(st)) {
      seen.add(st);
      out.push(st);
      st = byId.get(attr(first(st, "basedOn"), W, "val"));
    }
    return out;
  }
  return (p) => {
    const pp = first(p, "pPr"),
      pstyle = attr(first(pp, "pStyle"), W, "val"),
      levels = byId.has(pstyle)
        ? chain(pstyle)
        : chain(attr(normal, W, "styleId"));
    const names = [
      pstyle,
      ...levels.map((s) => attr(first(s, "name"), W, "val")),
    ];
    const coverStyle = names.some((n) => /^(title|titre)$/i.test(n));
    const isBody =
      !coverStyle &&
      !/heading|titre|caption|legende|footnote|toc|subtitle/i.test(
        names.join(" "),
      ) &&
      !first(pp, "outlineLvl");
    const props = [
      pp,
      ...levels.map((s) => first(s, "pPr")),
      first(first(defaults, "pPrDefault"), "pPr"),
    ];
    const spacing = props
      .map((x) => first(x, "spacing"))
      .find((el) => attr(el, W, "line"));
    const runs = tags(p, W, "r")
      .map((r) => ({
        r,
        text: tags(r, W, "t")
          .map((t) => t.textContent)
          .join(""),
      }))
      .filter(({ text }) => text.trim())
      .map(({ r, text }) => {
        const rp = first(r, "rPr"),
          char = chain(attr(first(rp, "rStyle"), W, "val")),
          layers = [
            rp,
            ...[...char, ...levels].map((s) => first(s, "rPr")),
            first(first(defaults, "rPrDefault"), "rPr"),
          ];
        const prop = (tag, key) => {
          for (const layer of layers) {
            const v = attr(first(layer, tag), W, key);
            if (v) return v;
          }
          return "";
        };
        let font = "";
        for (const layer of layers) {
          const rf = first(layer, "rFonts");
          if (!rf) continue;
          const face = attr(rf, W, "asciiTheme") || attr(rf, W, "hAnsiTheme");
          if (face) {
            font = themeFaces[/^major/.test(face) ? "major" : "minor"] || "";
            break;
          }
          font = attr(rf, W, "ascii") || attr(rf, W, "hAnsi");
          if (font) break;
        }
        const run = {
          r,
          font,
          size: prop("sz", "val"),
          baseline: !["superscript", "subscript"].includes(
            prop("vertAlign", "val"),
          ),
        };
        if (headingDetails) {
          const complex =
            /\p{Script=Arabic}|\p{Script=Hebrew}/u.test(text) &&
            !/\p{Script=Latin}/u.test(text);
          run.complex = complex;
          if (complex) {
            run.font = prop("rFonts", "cs") || run.font;
            run.size = prop("szCs", "val") || run.size;
          }
          const flag = (key) => {
            const find = (layer) =>
              (complex && first(layer, key + "Cs")) || first(layer, key);
            const on = (el) =>
              !!el && !/^(0|false|off)$/i.test(attr(el, W, "val"));
            const direct = find(rp);
            if (direct) return on(direct);
            const inherited = layers
              .slice(1 + char.length)
              .map(find)
              .find(Boolean);
            const emphasis = layers
              .slice(1, 1 + char.length)
              .map(find)
              .find(Boolean);
            return on(emphasis) ? !on(inherited) : on(inherited);
          };
          run.bold = flag("b");
          run.italic = flag("i");
          run.underline = !["", "none", "0", "false", "off"].includes(
            prop("u", "val"),
          );
          run.weight = text.trim().length;
        }
        return run;
      });
    const alignment = props
      .map((p) => attr(first(p, "jc"), W, "val"))
      .find(Boolean);
    return {
      runs,
      spacing,
      alignment,
      isBody,
      coverStyle,
    };
  };
}
export function deviations(info, fmt) {
  return {
    sz: info.runs.filter(
      (r) =>
        fmt.fontSize &&
        r.baseline &&
        r.size &&
        Number(r.size) !== 2 * fmt.fontSize,
    ),
    rFonts: info.runs.filter(
      (r) =>
        r.baseline &&
        r.font &&
        fmt.fonts?.length &&
        !fmt.fonts.some((f) => normalize(f) === normalize(r.font)),
    ),
  };
}
export function obtain(doc, node, key, atStart = false) {
  let el = first(node, key);
  if (!el) {
    el = doc.createElementNS(W, "w:" + key);
    node.insertBefore(el, atStart ? node.firstChild : null);
  }
  return el;
}
export function applyFormat(o, i, key, fmt) {
  const p = o.ps[i],
    info = formatReader(o)(p);
  if (key === "alignment") {
    const pp = obtain(o.doc, p, "pPr", true),
      jc = obtain(o.doc, pp, "jc");
    jc.setAttributeNS(W, "w:val", fmt.alignment);
    return;
  }
  if (key === "spacing") {
    const pp = obtain(o.doc, p, "pPr", true),
      el = obtain(o.doc, pp, "spacing");
    el.setAttributeNS(W, "w:line", String(Math.round(fmt.lineSpacing * 240)));
    el.setAttributeNS(W, "w:lineRule", "auto");
    return;
  }
  for (const { r } of deviations(info, fmt)[key]) {
    const props = obtain(o.doc, r, "rPr", true),
      el = obtain(o.doc, props, key);
    if (key === "sz") el.setAttributeNS(W, "w:val", String(fmt.fontSize * 2));
    else
      for (const a of ["ascii", "hAnsi"]) {
        if (el.hasAttributeNS(W, a + "Theme"))
          el.removeAttributeNS(W, a + "Theme");
        el.setAttributeNS(W, "w:" + a, fmt.fonts[0]);
      }
  }
}
