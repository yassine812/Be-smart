import {
  isReferenceSection,
  reportBibliography,
} from "./report-bibliography.js";
import {
  captionListHeading,
  buildCaptionIndex,
  listKind,
  startListPage,
  removeDuplicate,
  duplicateCaptionLists,
} from "./caption-lists.js";
import { coverLogoFinding } from "./cover-logo.js";
import { coverFinding, clearCoverFill } from "./cover-review.js";
import { reviewDesign } from "./design-review.js";
import { auditNumbering } from "./number-review.js";
import { auditHeadings, applyHeadingFormat } from "./heading-review.js";
import { reviewSlides } from "./slide-review.js";
import {
  mapReport,
  placeSection,
  publicReview,
  locationOf,
} from "./report-structure.js";
import { reportFindings } from "./report-findings.js";
import { patchOfficePassage } from "./style-passage.js";
import { documentHeading, languageOfDocument } from "./document-language.js";
import { formatReader, deviations, applyFormat } from "./word-format.js";
import { reviewProfileFor as profileFor } from "./catalog.js";
import {
  W,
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
export function inspectDocument(o, kind, section, track, converted = false) {
  const g = profileFor(section, track, kind);
  converted = converted || !!o.pdfSource;
  const map = kind === "report" ? mapReport(o, g, converted) : null;
  const slides = kind === "slides" ? reviewSlides(o, g, converted) : null;
  const headings =
    map &&
    auditHeadings(o, g, map, { legacyConverted: converted && !o.pdfSource });
  const design = map && reviewDesign(map, g);
  const numbering = map && auditNumbering(o, g, map, converted);
  const issues =
    slides?.issues ||
    inspect(o, kind, section, track, {
      g,
      map,
      headings,
      design,
      numbering,
      converted,
    });
  return {
    issues,
    ...(slides ? { defense: slides.review } : {}),
    ...(map
      ? {
          review: {
            ...publicReview(map, g),
            numbering: numbering.summary,
            designFigures: design.figures,
            titles: headings.titles,
            headingGuide: headings.hasGuideRules,
            measuredPdf: !!o.pdfSource,
            pageCount: o.pdfSource?.pageSizes.length,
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
  if (o.pdfSource) options = { ...options, converted: true };
  const g = options.g || profileFor(section, track, kind);
  if (kind === "slides") return reviewSlides(o, g, options.converted).issues;
  const issues = [],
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
  {
    const map = options.map || mapReport(o, g, options.converted);
    const headings =
      options.headings ||
      auditHeadings(o, g, map, {
        legacyConverted: !!options.converted && !o.pdfSource,
      });
    const numbering =
      options.numbering || auditNumbering(o, g, map, options.converted);
    if (o.doc && !options.converted && !o.pdfPages) {
      const cover = coverFinding(o);
      if (cover) issues.push(cover);
    }
    const logo = coverLogoFinding(o, g, map, options.converted);
    if (logo) issues.push(logo);
    issues.push(
      ...numbering.issues,
      ...headings.issues,
      ...(options.design || reviewDesign(map, g)).issues,
    );
    for (const [n, r] of g.sections.entries()) {
      if (
        map.found.has(n) ||
        r.optional ||
        (map.mainField && /^(?:Table des matières|Sommaire)$/i.test(r.title))
      )
        continue;
      const captionKind = listKind(r.title);
      const captions = captionKind && map.captionLists[captionKind].entries;
      if (captionKind && !captions.length && r.level !== "required") continue;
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
        captionKind
          ? captions.length
            ? (captions.length === 1
                ? "Une légende numérotée repérée"
                : captions.length + " légendes numérotées repérées") +
              " dans le rapport. La liste correspondante est absente."
            : "Aucune légende numérotée repérée pour cette liste."
          : "Aucun titre de cette rubrique repéré dans le corps du rapport.",
        captionKind
          ? captions.length
            ? "Créer une page de liste avec les légendes du rapport et un lien vers chaque emplacement."
            : "Vérifiez si le rapport contient des éléments à légender avant de créer la liste demandée."
          : r.hint,
        r.guide
          ? r.guide.title + " · " + r.reference
          : "Conseil général de rédaction",
        r.guide && r.level === "required" ? "Exigence à vérifier" : "Conseil",
        !!o.doc &&
          !!row &&
          !uncertain &&
          (!captionKind ||
            (!!captions.length &&
              before &&
              row.p?.parentNode?.localName === "body")),
        !captionKind && !fieldFor(r.title),
        r.guide?.url,
      );
      const bibliography = isReferenceSection(r)
        ? reportBibliography(o, map)
        : null;
      if (bibliography?.entries.length) {
        const count = bibliography.entries.length;
        const item = issues.at(-1);
        item.observed =
          count +
          (count === 1 ? " source repérée" : " sources repérées") +
          " dans le texte. Aucune rubrique bibliographique identifiée pour les regrouper.";
        item.action =
          "Vérifiez les références proposées ci-dessous, puis insérez la bibliographie.";
        item.en = {
          observed:
            count +
            (count === 1 ? " source was" : " sources were") +
            " found in the text. No bibliography section was identified.",
          action: "Check the references below, then insert the bibliography.",
        };
      }
      Object.assign(issues.at(-1), {
        category: "structure",
        ...(bibliography
          ? {
              bibliography,
              suggestion: bibliography.entries.map((e) => e.line).join("\n"),
            }
          : {}),
        ...(captionKind && captions.length
          ? {
              entryPreview: captions.slice(0, 3).map((c) => c.text),
              entryCount: captions.length,
              en: {
                title: documentHeading(r.title, "en"),
                observed:
                  captions.length +
                  " numbered caption" +
                  (captions.length === 1 ? "" : "s") +
                  " found. The corresponding list is missing.",
                action:
                  "Create a separate list page with a link to each caption.",
              },
            }
          : {}),
        anchor: row?.anchor,
        afterAnchor: row && {
          paragraph: row.i,
          text: documentHeading(r.title, languageOfDocument(o.blocks)),
        },
      });
    }
    issues.push(
      ...reportFindings(o, g, map, options.converted, numbering.issues),
    );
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
  }
  {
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
}
export function applyWord(
  o,
  id,
  input,
  section,
  track,
  converted = false,
  selected,
) {
  const [action, idx, key] = id.split("-"),
    g = profileFor(section, track);
  if (
    [
      "cover-shape-background",
      "cover-page-background",
      "cover-shape-border",
    ].includes(id)
  )
    return clearCoverFill(o, id);
  if (action === "number") {
    const issue =
      selected ||
      inspect(o, "report", section, track, { converted }).find(
        (x) => x.id === id,
      );
    if (
      issue?.fix &&
      Number.isInteger(issue.sectionIndex) &&
      (issue.id === "number-restart-" + issue.sectionIndex ||
        issue.id === "number-start-" + issue.anchor.paragraph)
    ) {
      const targetSection = o.sections[issue.sectionIndex];
      const setting = tags(targetSection, W, "pgNumType")[0];
      const pageBreak = tags(targetSection, W, "type")[0];
      if (
        !setting ||
        attr(setting, W, "start") !== issue.restart ||
        (issue.pageBreak && attr(pageBreak, W, "val") !== issue.pageBreak)
      )
        throw Error("Actualisez la relecture avant de modifier la pagination.");
      if (issue.firstNumber === 1) setting.setAttributeNS(W, "w:start", "1");
      else setting.removeAttributeNS(W, "start");
      if (issue.pageBreak) pageBreak.setAttributeNS(W, "w:val", "nextPage");
      return;
    }
    if (!issue?.fix || !issue.replacement)
      throw Error("Actualisez le diagnostic de la numérotation.");
    return patchOfficePassage(
      o,
      "report",
      issue.anchor,
      issue.anchor.text,
      issue.replacement,
    );
  }
  if (action === "titleformat") {
    const issue =
      selected ||
      inspect(o, "report", section, track, { converted }).find(
        (item) => item.id === id,
      );
    if (!issue)
      throw Error("Actualisez le diagnostic du titre avant de le corriger.");
    return applyHeadingFormat(o, issue);
  }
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
  if (["duplicateindex", "populateindex", "listfield"].includes(action)) {
    const map = mapReport(o, g, converted);
    if (action === "duplicateindex") {
      const duplicate = duplicateCaptionLists(map.captionLists).find(
        (d) => d.heading.row.i === +idx,
      );
      if (!duplicate)
        throw Error("La liste a changé. Actualisez le diagnostic.");
      removeDuplicate(duplicate);
      return;
    }
    const p = o.ps[+idx],
      kind = listKind(map.rows[+idx]?.text);
    const heading =
      kind && map.captionLists[kind].headings.find((h) => h.row.i === +idx);
    if (
      !heading ||
      heading.entries.length ||
      !map.captionLists[kind].entries.length ||
      (action === "populateindex" && !heading.placeholder)
    )
      throw Error("La liste a changé. Actualisez le diagnostic.");
    const nodes = wordNodes(
      o.doc,
      buildCaptionIndex(o, map.captionLists[kind].entries, kind),
    );
    const at = heading.placeholder || p.nextSibling;
    for (const node of nodes) p.parentNode.insertBefore(node, at);
    if (heading.placeholder) p.parentNode.removeChild(heading.placeholder);
    startListPage(p);
    const following = map.rows
      .slice(+idx + 1)
      .find((row) => row.text && row.p !== heading.placeholder);
    if (following && following.inBody && !following.breakBefore)
      startListPage(following.p);
    return;
  }
  if (action === "tocfield") {
    const p = o.ps[+idx];
    p.parentNode.insertBefore(
      wordNodes(
        o.doc,
        wField(
          fieldFor("Table des matières"),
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
  if (isReferenceSection(r) && map.found.has(+idx))
    throw Error(
      "La bibliographie figure déjà dans le rapport. Actualisez la relecture.",
    );
  const { row, before } = placeSection(map, +idx);
  let anchor = row?.p;
  while (anchor && anchor.parentNode !== body) anchor = anchor.parentNode;
  if (anchor && !before) anchor = anchor.nextSibling;
  const captionKind = listKind(r.title);
  if (captionKind) {
    if (map.found.has(+idx) || !row || !anchor || !before)
      throw Error(
        "Actualisez le diagnostic pour vérifier l’emplacement de la liste.",
      );
    const entries = map.captionLists[captionKind].entries;
    const result = buildCaptionIndex(o, entries, captionKind);
    const heading = captionListHeading(
      o,
      map,
      documentHeading(r.title, languageOfDocument(o.blocks)),
    );
    // The destination's own page break stays with that paragraph.
    const preceding = map.rows[row.i - 1];
    const previousBreak =
      preceding?.sectionBreakAfter ||
      (preceding?.p &&
        tags(preceding.p, W, "br").some(
          (br) => attr(br, W, "type") === "page",
        ));
    if (!previousBreak) startListPage(heading);
    startListPage(anchor);
    body.insertBefore(heading, anchor);
    for (const n of wordNodes(o.doc, result)) body.insertBefore(n, anchor);
    return;
  }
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
