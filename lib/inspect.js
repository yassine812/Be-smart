import {
  mapReport,
  placeSection,
  publicReview,
  locationOf,
} from "./report-structure.js";
import { reportFindings } from "./report-findings.js";
import { patchOfficePassage } from "./style-passage.js";
import {
  documentHeading,
  includeEnglishHeadings,
  languageOfDocument,
} from "./document-language.js";
import { formatReader, deviations, applyFormat } from "./word-format.js";
import {
  reviewProfileFor as profileFor,
  normalize,
  titleText,
} from "./catalog.js";
import {
  W,
  A,
  P,
  tags,
  attr,
  twips,
  fieldFor,
  wordNodes,
  wordP,
  wField,
  xml,
  esc,
} from "./office.js";
const sides = {
  left: "gauche",
  right: "droite",
  top: "haute",
  bottom: "basse",
  gutter: "de reliure",
};
const quote = (s) => (s.length > 115 ? s.slice(0, 112) + "…" : s);
function matches(block, aliases) {
  const labels = includeEnglishHeadings(aliases).map(normalize);
  return block.text.split(/\n/).some((line) => {
    const s = titleText(line);
    return labels.some(
      (a) =>
        s === a ||
        (s.startsWith(a + " ") && s.length < a.length + 32 && !/\d$/.test(s)),
    );
  });
}
export function inspectDocument(o, kind, section, track, converted = false) {
  const g = profileFor(section, track, kind);
  const map = kind === "report" ? mapReport(o, g, converted) : null;
  const issues = inspect(o, kind, section, track, { g, map, converted });
  return {
    issues,
    ...(map
      ? {
          review: {
            ...publicReview(map, g),
            converted: converted || !!o.pdfPages,
          },
        }
      : {}),
    manuals: g.manual.map((r) => ({
      title: r.title,
      action: r.action,
      reference: r.reference,
      level: r.level,
      source: r.guide.title,
      url: r.guide.url,
    })),
    count: o.blocks.length,
    unit: o.pdfPages
      ? "pages"
      : kind === "report"
        ? "paragraphes"
        : "diapositives",
    partial: !!o.pdfPages && o.pdfPages.some((p) => !p.trim()),
  };
}
export function inspect(o, kind, section, track, options = {}) {
  const g = options.g || profileFor(section, track, kind),
    issues = [],
    blocks = o.blocks.filter((b) => b.text.trim());
  if (!blocks.length) {
    if (kind === "report" && !o.pdfPages) return [];
    throw Error(
      "Aucun texte lisible. Pour un scan, effectuez une reconnaissance de texte ou importez le fichier source.",
    );
  }
  const add = (
    id,
    title,
    where,
    observed,
    action,
    source,
    level,
    fix,
    input = false,
    url = "",
  ) =>
    issues.push({
      id,
      title,
      where,
      observed,
      url,
      action,
      source,
      level,
      fix,
      input,
    });
  const formatSource = g.formatGuide
    ? g.formatGuide.title +
      " · " +
      (g.format.pages && /^\d/.test(g.format.pages) ? "p. " : "") +
      (g.format.pages || "Mise en forme")
    : "Repère de mise en forme de l’atelier pour ce parcours";
  if (kind === "report") {
    const map = options.map || mapReport(o, g, options.converted);
    for (const [n, r] of g.sections.entries()) {
      if (
        map.found.has(n) ||
        r.optional ||
        (map.mainField && /^(?:Table des matières|Sommaire)$/i.test(r.title))
      )
        continue;
      const { row, before, uncertain } = placeSection(map, n);
      const where = uncertain
        ? "Après la couverture · emplacement à confirmer dans Word"
        : row
          ? (before ? "Avant" : "Après") +
            " « " +
            quote(row.text) +
            " » · " +
            locationOf(row)
          : "Dans le rapport";
      add(
        "section-" + n,
        r.title,
        where,
        "Aucun titre de cette rubrique repéré dans le corps du rapport.",
        r.hint,
        r.guide
          ? r.guide.title + " · " + r.reference
          : "Conseil général de rédaction",
        r.guide && r.level === "required" ? "Exigence à vérifier" : "Conseil",
        !!o.doc && !!row && !uncertain,
        !fieldFor(r.title),
        r.guide?.url,
      );
      Object.assign(issues.at(-1), {
        category: "structure",
        anchor: row?.anchor,
      });
    }
    issues.push(...reportFindings(o, g, map, options.converted));
    const fmt = g.format;
    if (o.doc && !o.pdfPages && !options.converted)
      o.sections.forEach((sect, i) => {
        const pg = tags(sect, W, "pgMar")[0];
        if (!pg) return;
        for (const [side, cm] of Object.entries({
          ...fmt.margins,
          ...(fmt.gutter ? { gutter: fmt.gutter } : {}),
        })) {
          const value = attr(pg, W, side);
          if (value === "" && side !== "gutter") continue;
          if (Math.abs(Number(value) - twips(cm)) <= 12) continue;
          add(
            "margin-" + i + "-" + side,
            "Marge " + sides[side],
            "Section Word " + (i + 1),
            "Valeur mesurée · " +
              Number(((Number(value) * 2.54) / 1440).toFixed(2)).toLocaleString(
                "fr-FR",
              ) +
              " cm",
            "Régler la marge " +
              sides[side] +
              " à " +
              cm.toLocaleString("fr-FR") +
              " cm.",
            formatSource,
            "Écart mesuré",
            true,
            false,
            g.formatGuide?.url,
          );
        }
      });
    if (
      (g.formatGuide || g.workshop) &&
      o.ps &&
      !o.pdfPages &&
      !options.converted
    ) {
      const readFormat = formatReader(o);
      o.ps.forEach((p, i) => {
        const block = o.blocks[i];
        const row = map.rows[i];
        if (!block.text || !row?.inBody || row.tocEntry) return;
        const info = readFormat(p);
        const headingSizes = g.chapterRules?.headingSizes;
        if (
          headingSizes &&
          row.kind !== "text" &&
          row.structuralLevel &&
          row.chapter
        ) {
          const expected = headingSizes.value[row.structuralLevel - 1];
          const sizes = [
            ...new Set(
              info.runs
                .filter(
                  (r) =>
                    r.baseline &&
                    r.size &&
                    expected &&
                    Number(r.size) !== expected * 2,
                )
                .map((r) => Number(r.size) / 2),
            ),
          ];
          if (sizes.length) {
            issues.push({
              id: "headsize-" + i + "-" + row.structuralLevel,
              title: "Taille du titre",
              where: locationOf(row),
              anchor: row.anchor,
              category: "format",
              observed: "Taille repérée · " + sizes.join(", ") + " pt",
              action: "Régler les fragments du titre à " + expected + " pt.",
              source: headingSizes.source + " · " + headingSizes.reference,
              level: "Écart mesuré",
              fix: true,
              input: false,
            });
          }
        }
        if (row.kind !== "text" || !info.isBody) return;
        const alignment = g.chapterRules?.bodyAlignment;
        if (
          alignment &&
          row.chapter &&
          info.alignment &&
          info.alignment !== alignment.value &&
          !/^(?:figure|tableau|table)\b/i.test(block.text)
        ) {
          issues.push({
            id: "align-" + i,
            title: "Alignement du paragraphe",
            where: locationOf(row),
            anchor: row.anchor,
            category: "format",
            observed: "Le corps de ce paragraphe n’est pas justifié.",
            action: "Justifier ce paragraphe entre les deux marges.",
            source: alignment.source + " · " + alignment.reference,
            level: "Écart mesuré",
            fix: true,
            input: false,
          });
        }
        const where = block.loc + " · « " + quote(block.text) + " »",
          source = formatSource;
        for (const [key, runs] of Object.entries(deviations(info, fmt))) {
          if (!runs.length) continue;
          const size = key === "sz",
            values = [
              ...new Set(
                runs.map((r) => (size ? Number(r.size) / 2 + " pt" : r.font)),
              ),
            ].join(", ");
          add(
            "font-" + i + "-" + key,
            size ? "Taille du texte" : "Police du texte",
            where,
            "Valeur effective dans le texte · " + values,
            size
              ? "Passer les fragments concernés à " + fmt.fontSize + " pt."
              : "Appliquer " + fmt.fonts[0] + " aux fragments concernés.",
            source,
            !size && fmt.fontLevel === "advice" ? "Conseil" : "Écart mesuré",
            true,
            false,
            g.formatGuide?.url,
          );
        }
        const line = attr(info.spacing, W, "line"),
          rule = attr(info.spacing, W, "lineRule");
        if (
          fmt.lineSpacing &&
          line &&
          ((rule && rule !== "auto") ||
            Math.abs(Number(line) / 240 - fmt.lineSpacing) > 0.01)
        )
          add(
            "font-" + i + "-spacing",
            "Interligne du paragraphe",
            where,
            "Interligne actuel · " +
              (rule && rule !== "auto"
                ? Number(line) / 20 + " pt"
                : (Number(line) / 240).toLocaleString("fr-FR")),
            "Appliquer l’interligne " +
              fmt.lineSpacing.toLocaleString("fr-FR") +
              " dans ce paragraphe.",
            source,
            "Écart mesuré",
            true,
            false,
            g.formatGuide?.url,
          );
      });
    }
    let start = 0;
    const sectionStarts =
      o.sections?.map((sect) => {
        const row = map.rows.slice(start).find((r) => r.text && r.inBody);
        const end = map.rows.findIndex(
          (r) => r.p && sect.parentNode?.parentNode === r.p,
        );
        if (end >= 0) start = end + 1;
        return row;
      }) || [];
    for (const item of issues) {
      if (item.category) continue;
      const [type, index] = item.id.split("-");
      const row =
        type === "font"
          ? map.rows[Number(index)]
          : sectionStarts[Number(index)];
      if (row) {
        item.anchor = row.anchor;
        item.where =
          (type === "margin" ? item.where + " · " : "") +
          locationOf(row) +
          " · « " +
          quote(row.text) +
          " »";
      }
      item.category = "format";
    }
  } else {
    const pages = o.blocks;
    const densityGuide = g.guides.find((guide) => guide.slideWords);
    const cap = densityGuide?.slideWords.max || 65;
    if (
      !pages
        .slice(0, 4)
        .some((b) =>
          matches(b, [
            "plan",
            "sommaire",
            "déroulé",
            "agenda",
            "plan de la présentation",
            "Outline",
            "Presentation outline",
          ]),
        )
    )
      add(
        "plan",
        "Annoncer le plan",
        "Après la diapositive de titre",
        "Aucun titre de plan repéré sur les premières diapositives.",
        "Insérez une diapositive de plan et reprenez les principaux titres de votre exposé.",
        "Conseil général de soutenance",
        "Conseil",
        !!o.slides && pages.length > 1,
      );
    pages.forEach((b, i) => {
      if (!b.text.trim()) return;
      const lines = b.text.split("\n"),
        wc = b.text.trim().split(/\s+/).length;
      if (wc > cap)
        add(
          "dense-" + i,
          "Alléger le texte",
          b.loc + " · « " + quote(lines[0]) + " »",
          wc + " mots sur cette diapositive.",
          densityGuide
            ? "Ramenez cette diapositive à " +
                cap +
                " mots maximum, titre compris. Conservez l’idée principale."
            : "Conservez le titre et saisissez les idées à projeter, une par ligne. Le repère de 65 mots est celui de l’atelier.",
          densityGuide
            ? densityGuide.title + " · " + densityGuide.slideWords.reference
            : "Repère de lisibilité de l’atelier",
          densityGuide ? "Écart mesuré" : "Conseil",
          !!o.slides && !!replaceableShape(o.slides[i]),
          true,
          densityGuide?.url,
        );
      if (
        i > 0 &&
        !lines.some((t) =>
          /^\s*(?:diapo(?:sitive)?\s*)?\d+(?:\s*\/\s*\d+)?\s*$/i.test(t),
        ) &&
        !(
          o.slides &&
          tags(o.slides[i], P, "ph").some(
            (n) => n.getAttribute("type") === "sldNum",
          )
        )
      ) {
        add(
          "number-" + i,
          "Vérifier le numéro de diapositive",
          b.loc + " · « " + quote(lines[0]) + " »",
          "Aucun numéro détecté dans le texte. Un numéro peut déjà figurer sur le masque.",
          "Si le masque ne l’affiche pas, ajouter le numéro " +
            (i + 1) +
            " dans le pied de la diapositive.",
          "Conseil général de soutenance",
          "Conseil",
          !!o.slides,
        );
      }
    });
    const all = normalize(pages.map((b) => b.text).join(" "));
    for (const [index, r] of g.sections.entries()) {
      if (pages.some((b) => matches(b, r.aliases))) continue;
      add(
        "discipline-" + index,
        r.title,
        "Avant la dernière diapositive",
        "Aucun titre correspondant repéré dans les diapositives.",
        r.hint,
        r.guide.title + " · " + r.reference,
        r.level === "required" ? "Exigence à vérifier" : "Conseil",
        !!o.slides && pages.length > 1,
        true,
        r.guide.url,
      );
    }
    if (
      !/resultat|results?|findings|evaluation|validation|bilan|performance/.test(
        all,
      )
    )
      add(
        "results",
        "Montrer un résultat",
        "Avant la conclusion",
        "Aucun repère textuel de résultat détecté.",
        "Présentez un résultat de votre projet et l’élément qui permet de le vérifier.",
        "Conseil général de soutenance",
        "Conseil",
        false,
      );
  }
  if (kind === "report") {
    // Surface each family near the top; all observations remain available by category.
    const sorted = issues.sort(
      (a, b) =>
        (a.anchor?.paragraph ?? Infinity) - (b.anchor?.paragraph ?? Infinity),
    );
    const first = ["structure", "writing", "format"]
      .map((category) => sorted.find((item) => item.category === category))
      .filter(Boolean);
    return [...first, ...sorted.filter((item) => !first.includes(item))];
  }
  return issues.sort(
    (a, b) =>
      Number(b.level === "Écart mesuré") - Number(a.level === "Écart mesuré"),
  );
}
function shapeText(s) {
  return tags(s, A, "p")
    .map((p) =>
      tags(p, A, "t")
        .map((t) => t.textContent)
        .join(""),
    )
    .join("\n");
}
export function replaceableShape(d) {
  return tags(d, P, "sp")
    .filter(
      (s) =>
        !["title", "ctrTitle", "sldNum", "ftr", "dt"].includes(
          tags(s, P, "ph")[0]?.getAttribute("type"),
        ),
    )
    .map((s) => [s, shapeText(s).length])
    .sort((a, b) => b[1] - a[1])
    .find(([, len]) => len > 70)?.[0];
}
export function applyWord(o, id, input, section, track, converted = false) {
  const [action, idx, key] = id.split("-"),
    g = profileFor(section, track);
  if (action === "margin") {
    tags(o.sections[+idx], W, "pgMar")[0].setAttributeNS(
      W,
      "w:" + key,
      twips(
        key === "gutter" ? g.format.gutter : g.format.margins[key],
      ).toString(),
    );
    return;
  }
  if (action === "align") {
    applyFormat(o, +idx, "alignment", {
      alignment: g.chapterRules.bodyAlignment.value,
    });
    return;
  }
  if (action === "headsize") {
    applyFormat(o, +idx, "sz", {
      fontSize: g.chapterRules.headingSizes.value[Number(key) - 1],
    });
    return;
  }
  if (action === "font") {
    applyFormat(o, +idx, key, g.format);
    return;
  }
  if (action === "rewrite") {
    const text = tags(o.ps[+idx], W, "t")
      .map((n) => n.textContent)
      .join("")
      .trim();
    if (
      !patchOfficePassage(o, "report", { paragraph: +idx, text }, text, input)
    )
      throw Error("La proposition est identique au texte initial.");
    return;
  }
  if (action === "outline") {
    const p = o.ps[+idx];
    let props = tags(p, W, "pPr")[0];
    if (!props) {
      props = o.doc.createElementNS(W, "w:pPr");
      p.insertBefore(props, p.firstChild);
    }
    let level = tags(props, W, "outlineLvl")[0];
    if (!level) {
      level = o.doc.createElementNS(W, "w:outlineLvl");
      const before = Array.from(props.childNodes).find((n) =>
        ["divId", "cnfStyle", "sectPr", "pPrChange"].includes(n.localName),
      );
      props.insertBefore(level, before || null);
    }
    level.setAttributeNS(W, "w:val", "0");
    return;
  }
  if (action === "tocfield" || action === "listfield") {
    const p = o.ps[+idx];
    const map = mapReport(o, g, converted);
    const title =
      action === "tocfield"
        ? "Table des matières"
        : g.sections.find(
            (rule, n) =>
              map.found.get(n)?.i === +idx &&
              ["tables", "figures"].includes(rule.key),
          )?.title;
    if (!fieldFor(title))
      throw Error("Actualisez le diagnostic avant de créer la liste.");
    p.parentNode.insertBefore(
      wordNodes(
        o.doc,
        wField(
          fieldFor(title),
          languageOfDocument(o.blocks) === "en"
            ? "Update this field in Word."
            : "Actualisez ce champ dans Word.",
        ),
      )[0],
      p.nextSibling,
    );
    return;
  }
  const r = g.sections[+idx],
    body = tags(o.doc, W, "body")[0],
    map = mapReport(o, g, converted);
  const { row, before } = placeSection(map, +idx);
  let anchor = row?.p;
  while (anchor && anchor.parentNode !== body) anchor = anchor.parentNode;
  if (anchor && !before) anchor = anchor.nextSibling;
  const field = fieldFor(r.title);
  const language = languageOfDocument(o.blocks);
  const content =
    wordP(
      documentHeading(r.title, language),
      field ? "TOCHeading" : "Heading1",
    ) +
    (field
      ? wField(
          field,
          language === "en"
            ? "Update this field in Word to display the list."
            : "Actualisez ce champ dans Word pour afficher la liste.",
        )
      : input
          .split("\n")
          .map((t) => wordP(t))
          .join(""));
  for (const n of wordNodes(o.doc, content))
    body.insertBefore(
      n,
      anchor ||
        Array.from(body.childNodes).find((n) => n.localName === "sectPr") ||
        null,
    );
}
