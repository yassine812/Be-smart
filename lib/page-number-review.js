import { numberComponent } from "./heading-number.js";
import { W, R, attr, part, tags } from "./office.js";
const generalIntro =
  /^(?:introduction g[ée]n[ée]rale?|general introduction|introduction)\s*[:.]?$/i;
const appendix = /^(?:annexes?|appendix|appendices)(?:$|\s+[A-Z0-9]\b)/i;
const end = /^(?:r[ée]sum[ée]|abstract|ملخص|الملخص|glossaire|glossary)$/i;
function pdfLabel(row) {
  const b = row.pdf?.bbox;
  if (
    !b ||
    (b[1] < 0.84 && b[1] + b[3] > 0.09) ||
    !["running", "body"].includes(row.pdf.role)
  )
    return null;
  // Text extraction can join the running title and an explicit “Page N” footer.
  const footer = row.text.trim().replace(/^.+?\s+(?=page\s+\d+\b)/i, "");
  const match =
    /^(?:[-–—]\s*)?(?:page\s+)?(\d{1,4}|[ivxlcdm]{1,8}|A\d{1,3})(?:\s*(?:\/|sur|of)\s*\d+)?(?:\s*[-–—])?$/i.exec(
      footer,
    );
  if (!match) return null;
  const label = match[1],
    fmt = /^\d+$/.test(label)
      ? "decimal"
      : /^A\d/i.test(label)
        ? "annex"
        : label === label.toLowerCase()
          ? "lowerRoman"
          : "upperRoman";
  const n = fmt === "annex" ? Number(label.slice(1)) : numberComponent(label).n;
  return n == null ? null : { row, label, fmt, n };
}

function wordSections(o, map) {
  const path = "word/_rels/document.xml.rels";
  const rels = new Map(
    o.files[path]
      ? Array.from(part(o.files, path).documentElement.childNodes)
          .filter(
            (n) =>
              n.nodeType === 1 && n.getAttribute("TargetMode") !== "External",
          )
          .map((n) => [
            n.getAttribute("Id"),
            new URL(
              n.getAttribute("Target"),
              "https://office.local/word/",
            ).pathname.slice(1),
          ])
      : [],
  );
  const refs = new Map(),
    cache = new Map(),
    spans = [];
  const enabled = (node) =>
    !!node && !/^(?:0|false|off)$/i.test(attr(node, W, "val"));
  const evenOdd =
    o.files["word/settings.xml"] &&
    enabled(
      tags(part(o.files, "word/settings.xml"), W, "evenAndOddHeaders")[0],
    );
  function read(file) {
    if (!file || !o.files[file]) return { codes: [], uncertain: true };
    if (cache.has(file)) return cache.get(file);
    const h = part(o.files, file);
    const codes = tags(h, W, "fldSimple").map((f) => attr(f, W, "instr"));
    for (const p of tags(h, W, "p"))
      codes.push(
        tags(p, W, "instrText")
          .map((n) => n.textContent)
          .join(""),
      );
    const result = {
      codes: codes.filter((v) => /^\s*PAGE(?:\s|$)/i.test(v)),
      uncertain:
        codes.some((v) => v.trim()) ||
        tags(h, W, "t").some((t) =>
          /\d|^\s*[ivxlcdm]+\s*$/i.test(t.textContent),
        ) ||
        ["drawing", "pict", "object"].some((tag) => tags(h, W, tag).length),
    };
    cache.set(file, result);
    return result;
  }
  function format(variant, sectionFormat) {
    const fields = ["headerReference", "footerReference"]
      .map((k) => k + "/" + variant)
      .filter((k) => refs.has(k))
      .map((k) => read(refs.get(k)));
    const formats = new Set(
      fields
        .flatMap((f) => f.codes)
        .map((code) => {
          const key = /\\\*\s+(ROMAN|roman|Arabic)\b/.exec(code)?.[1];
          return key === "ROMAN"
            ? "upperRoman"
            : key === "roman"
              ? "lowerRoman"
              : key === "Arabic"
                ? "decimal"
                : sectionFormat || "decimal";
        }),
    );
    if (formats.size) return formats.size === 1 ? [...formats][0] : null;
    return fields.some((f) => f.uncertain) ? null : "none";
  }
  const rowIndex = new Map(map.rows.map((r) => [r.p, r.i]));
  let first = 0;
  for (const [index, section] of (o.sections || []).entries()) {
    if (
      section.parentNode?.localName !== "body" &&
      !rowIndex.has(section.parentNode?.parentNode)
    )
      continue;
    const end =
      rowIndex.get(section.parentNode?.parentNode) ?? map.rows.length - 1;
    const pg = tags(section, W, "pgNumType")[0],
      fmt = attr(pg, W, "fmt");
    for (const k of ["headerReference", "footerReference"])
      for (const ref of tags(section, W, k))
        refs.set(
          k + "/" + (attr(ref, W, "type") || "default"),
          rels.get(attr(ref, R, "id")),
        );
    const normal = format("default", fmt);
    const firstFmt = enabled(tags(section, W, "titlePg")[0])
      ? format("first", fmt)
      : normal;
    const even = evenOdd ? format("even", fmt) : normal;
    const row = map.rows
      .slice(first, end + 1)
      .find((r) => r.text && r.inBody && !r.tocEntry);
    if (row)
      spans.push({
        first,
        end,
        row,
        index,
        fmt: normal,
        firstFmt,
        even,
        breakType: attr(tags(section, W, "type")[0], W, "val"),
        start: attr(pg, W, "start"),
      });
    first = end + 1;
  }
  return spans;
}
const fmtLabels = {
  decimal: ["1, 2, 3", "1, 2, 3"],
  lowerRoman: ["i, ii, iii", "i, ii, iii"],
  upperRoman: ["I, II, III", "I, II, III"],
  annex: ["A1, A2", "A1, A2"],
  none: ["sans numéro", "unnumbered"],
};
export function pageNumberReview(o, g, map, converted, issueFactory) {
  const rule = g.chapterRules?.startPageNumbering;
  const result = {
    checked: 0,
    issues: [],
    unit: o.pdfSource ? "page" : "section",
    description: rule?.value,
    source: rule
      ? [rule.source, rule.reference].filter(Boolean).join(" · ")
      : null,
  };
  if (!o.pdfSource && (!o.doc || converted)) return result;
  const intro = map.outline.find(
    (r) => generalIntro.test(r.text) && !r.chapter,
  );
  if (!intro) return result;
  const annex = map.outline.find((r) => r.i > intro.i && appendix.test(r.text));
  const back = map.outline.find(
    (r) => r.i > intro.i && end.test(r.text) && !r.chapter,
  );
  const policy = rule?.value || "workshopMain";
  const lists = map.rows.find(
    (r) =>
      r.i < intro.i &&
      r.inBody &&
      !r.tocEntry &&
      /^(?:table des mati[èe]res|sommaire|table des figures|liste des (?:figures|tableaux)|table of contents|list of (?:figures|tables))$/i.test(
        r.text,
      ),
  );
  const previous = map.rows
    .slice(0, intro.i)
    .reverse()
    .find((r) => r.inBody && r.text && r.kind !== "running");
  if (previous)
    result.introBoundary = {
      before: { ...previous.anchor, quote: previous.text.slice(-60) },
      intro: intro.anchor,
      issue: issueFactory(
        rule,
        intro,
        "number-intro-page",
        "Commencer l’introduction sur une nouvelle page",
        "Start the introduction on a new page",
        "Du contenu des préliminaires précède le titre sur la même page.",
        "Front matter appears above the introduction on the same sheet.",
        "Insérez un saut de page avant le titre, ou un saut de section si la pagination doit redémarrer.",
        "Insert a page break before the heading, or a section break to restart numbering.",
      ),
    };
  function missing(row, id, zone, pdf = false) {
    result.issues.push(
      issueFactory(
        rule,
        row,
        "number-page-missing-" + id,
        pdf ? "Numéro de page à vérifier" : "Pagination à vérifier",
        "Check the page number",
        pdf
          ? "Aucun numéro de page lisible dans les marges de cette page."
          : "Aucun champ de numéro de page repéré dans les en-têtes et pieds de page de cette partie.",
        pdf
          ? "No readable page number in the margins of this sheet."
          : "No automatic page number was found in the headers or footers of this part.",
        zone === "front"
          ? "Vérifiez les pages de listes et ajoutez une numérotation romaine i, ii, iii."
          : "Vérifiez le numéro imprimé. S’il manque, insérez un numéro de page automatique et contrôlez la continuité depuis l’introduction.",
        zone === "front"
          ? "Check the lists and add Roman page numbers i, ii, iii."
          : "Check the printed page. If the number is missing, insert an automatic page number and check continuity from the introduction.",
      ),
    );
  }
  function expected(zone) {
    if (policy === "workshopMain" && zone !== "main") return null;
    if (
      zone === "cover" ||
      (zone === "front" &&
        ["unnumberedFrontDecimalBody", "startAtIntroduction"].includes(policy))
    )
      return "none";
    if (zone === "front")
      return policy === "mainAtIntroduction" ? null : "lowerRoman";
    if (zone === "main") return "decimal";
    if (zone === "annex" && policy === "lowerRomanFrontDecimalBody")
      return "annex";
    if (zone === "annex" && policy === "unnumberedFrontDecimalBody")
      return "lowerRoman";
    return null;
  }
  function check(row, fmt, zone, label, id) {
    const target = expected(zone);
    if (!target) return;
    result.checked++;
    if (
      target === fmt ||
      (policy === "optionalRomanFrontDecimalBody" &&
        zone === "front" &&
        fmt === "decimal")
    )
      return;
    const [fr, en] = fmtLabels[target];
    result.issues.push(
      issueFactory(
        rule,
        row,
        "number-page-" + id,
        "Format du numéro de page",
        "Page number format",
        "Numérotation repérée · " + label + ".",
        "Observed page numbering · " + label + ".",
        "Appliquez la pagination « " + fr + " » à cette partie du rapport.",
        "Use “" + en + "” pagination for this part of the report.",
      ),
    );
  }
  function wrongStart(row, label, span) {
    const issue = issueFactory(
      rule,
      row,
      "number-start-" + row.i,
      "Début de la pagination principale",
      "Start of main pagination",
      "L’introduction générale commence au numéro " + label + ".",
      "The general introduction starts at " + label + ".",
      "Commencez une nouvelle série à 1 sur la première page de l’introduction générale.",
      "Start a new series at 1 on the first page of the general introduction.",
    );
    if (span)
      Object.assign(issue, {
        fix: true,
        sectionIndex: span.index,
        restart: label,
        firstNumber: 1,
      });
    result.issues.push(issue);
  }
  if (o.pdfSource) {
    const introPage = intro.pdf?.page;
    if (!introPage) return result;
    const byPage = new Map();
    for (const row of map.rows) {
      const sample = pdfLabel(row);
      if (sample) {
        const page = row.pdf.page;
        const vals = byPage.get(page) || [];
        vals.push(sample);
        byPage.set(page, vals);
      }
    }
    if (result.introBoundary?.before.page === introPage)
      result.issues.push(result.introBoundary.issue);
    const readable = new Map();
    for (const row of map.rows) {
      if (
        row.pdf &&
        row.text &&
        row.kind !== "running" &&
        !row.tocEntry &&
        !readable.has(row.pdf.page)
      )
        readable.set(row.pdf.page, row);
    }
    let lastMissing = -2;
    for (const [page, row] of readable) {
      if (
        byPage.has(page) ||
        (page < introPage &&
          (!lists?.pdf ||
            page < lists.pdf.page ||
            expected("front") !== "lowerRoman" ||
            policy === "optionalRomanFrontDecimalBody")) ||
        (annex?.pdf && page >= annex.pdf.page) ||
        (back?.pdf && page >= back.pdf.page)
      )
        continue;
      if (page !== lastMissing + 1 || page === introPage)
        missing(
          page === introPage ? intro : row,
          page,
          page < introPage ? "front" : "main",
          true,
        );
      lastMissing = page;
    }
    let previous;
    for (const [page, values] of byPage) {
      if (new Set(values.map((v) => v.label)).size !== 1) continue;
      if (
        back?.pdf?.page &&
        page >= back.pdf.page &&
        !(
          annex?.pdf?.page &&
          annex.pdf.page > back.pdf.page &&
          page >= annex.pdf.page
        )
      )
        continue;
      const { row, label, fmt, n } = values[0],
        zone =
          annex?.pdf?.page && page >= annex.pdf.page
            ? "annex"
            : page >= introPage
              ? "main"
              : page === 1 &&
                  map.rows.some(
                    (r) => r.pdf?.page === 1 && r.pdf.role === "title",
                  )
                ? "cover"
                : "front";
      if (
        zone === "front" &&
        policy === "romanListsDecimalBody" &&
        (!lists?.pdf || page < lists.pdf.page)
      )
        continue;
      check(row, fmt, zone, label, page);
      if (fmt === expected(zone)) {
        if (
          zone === "main" &&
          page === introPage &&
          n !== 1 &&
          policy !== "optionalRomanFrontDecimalBody"
        )
          wrongStart(row, label);
        else if (
          previous?.page === page - 1 &&
          previous.zone === zone &&
          previous.fmt === fmt &&
          n !== previous.n + 1
        )
          result.issues.push(
            issueFactory(
              rule,
              row,
              "number-page-sequence-" + page,
              "Suite des numéros de page",
              "Page number sequence",
              "Deux pages consécutives portent " +
                previous.n +
                " puis " +
                n +
                ".",
              "Two consecutive pages show " + previous.n + " then " + n + ".",
              "Vérifiez le redémarrage de la pagination. Le numéro suivant attendu est " +
                (previous.n + 1) +
                ".",
              "Check for a numbering restart. The next expected number is " +
                (previous.n + 1) +
                ".",
            ),
          );
        previous = { page, n, zone, fmt };
      }
    }
  } else {
    const spans = wordSections(o, map);
    const introSection = spans.find(
      (s) => s.first <= intro.i && intro.i <= s.end,
    );
    let mainStart,
      lastMissingEnd = -2;
    for (const s of spans) {
      const i = s.index;
      if (back && s.first >= back.i) continue;
      const containsIntro = s.first <= intro.i && intro.i <= s.end;
      const upper =
        annex && s.first >= annex.i
          ? "annex"
          : s.first >= intro.i
            ? "main"
            : "front";
      const hasFront =
        containsIntro && map.rows.slice(s.first, intro.i).some((r) => r.text);
      if (hasFront && rule && policy !== "optionalRomanFrontDecimalBody") {
        result.checked++;
        result.issues.push(
          issueFactory(
            rule,
            intro,
            "number-page-boundary-" + i,
            "Transition de pagination à l’introduction",
            "Pagination at the introduction",
            "Les préliminaires et l’introduction générale se trouvent dans la même section Word.",
            "The front matter and the general introduction share a Word section.",
            "Vérifiez le pied de page et insérez un saut de section avant l’introduction pour y démarrer la série principale à 1.",
            "Check the footer and insert a section break before the introduction to start the main series at 1.",
          ),
        );
      }
      const zone = containsIntro ? "main" : upper;
      if (
        zone === "front" &&
        !map.rows.slice(s.first, s.end + 1).some((r) => r.section >= 0)
      )
        continue;
      if (
        zone === "front" &&
        policy === "romanListsDecimalBody" &&
        (!lists || s.end < lists.i)
      )
        continue;
      const reference = containsIntro
        ? intro
        : zone === "front" && lists && lists.i >= s.first && lists.i <= s.end
          ? lists
          : s.row;
      const target = expected(zone);
      const fmt = containsIntro && !hasFront ? s.firstFmt : s.fmt;
      if (
        (zone === "main" ||
          (zone === "front" &&
            target === "lowerRoman" &&
            policy !== "optionalRomanFrontDecimalBody")) &&
        fmt === "none" &&
        ((containsIntro && !hasFront) ||
          (s.firstFmt === "none" && s.even === "none"))
      ) {
        if (
          lastMissingEnd !== s.first - 1 ||
          containsIntro ||
          reference === lists
        )
          missing(reference, i, zone);
        lastMissingEnd = s.end;
      } else if (
        fmt &&
        fmt !== "none" &&
        ((containsIntro && !hasFront) || s.even === s.fmt)
      )
        check(reference, fmt, zone, fmtLabels[fmt]?.[0] || fmt, i);
      if (zone !== "main" || s.fmt !== "decimal") continue;
      if (
        containsIntro &&
        !hasFront &&
        s.start &&
        Number(s.start) !== 1 &&
        policy !== "optionalRomanFrontDecimalBody"
      )
        wrongStart(intro, s.start, s.firstFmt === "decimal" ? s : null);
      const start = s.start === "" ? null : Number(s.start);
      if (
        !containsIntro &&
        !["continuous", "nextColumn"].includes(s.breakType) &&
        start != null &&
        mainStart != null &&
        start <= mainStart
      ) {
        const issue = issueFactory(
          rule,
          s.row,
          "number-restart-" + i,
          "La pagination recommence à " + start,
          "Page numbering restarts at " + start,
          "Cette section redémarre au numéro " +
            start +
            " alors que la série principale a déjà atteint ce numéro.",
          "This section restarts at " +
            start +
            " after the main page series has already reached that number.",
          "Continuez la numérotation de la section précédente, puis actualisez la table des matières.",
          "Continue numbering from the previous section, then update the contents.",
        );
        Object.assign(issue, { fix: true, sectionIndex: i, restart: s.start });
        if (
          policy === "romanListsDecimalBody" &&
          introSection?.index + 1 === i &&
          s.row.kind === "chapter" &&
          ["oddPage", "evenPage"].includes(s.breakType)
        ) {
          issue.pageBreak = s.breakType;
          issue.observed +=
            s.breakType === "oddPage"
              ? " Word impose aussi un début de chapitre en page impaire."
              : " Word impose aussi un début de chapitre en page paire.";
          issue.en.observed +=
            s.breakType === "oddPage"
              ? " Word also forces this chapter onto an odd page."
              : " Word also forces this chapter onto an even page.";
          issue.action =
            "Commencer le chapitre sur la page suivante et poursuivre la numérotation de l’introduction, comme dans le modèle. Actualisez ensuite la table des matières.";
          issue.en.action =
            "Start the chapter on the next page and continue numbering from the introduction, as shown in the template. Then update the table of contents.";
        }
        result.issues.push(issue);
      }
      if (start != null) mainStart = start;
    }
  }
  return result;
}
