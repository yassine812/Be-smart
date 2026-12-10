import { numberComponent } from "./heading-number.js";
import { W, R, attr, part, tags } from "./office.js";
const generalIntro =
  /^(?:introduction g[ée]n[ée]rale|general introduction|introduction)$/i;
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
  const match =
    /^(?:[-–—]\s*)?(?:page\s+)?(\d{1,4}|[ivxlcdm]{1,8}|A\d{1,3})(?:\s*(?:\/|sur|of)\s*\d+)?(?:\s*[-–—])?$/i.exec(
      row.text,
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
    fieldCache = new Map(),
    spans = [];
  const rowIndex = new Map(map.rows.map((r) => [r.p, r.i]));
  let first = 0;
  for (const section of o.sections || []) {
    const end =
      rowIndex.get(section.parentNode?.parentNode) ?? map.rows.length - 1;
    const pg = tags(section, W, "pgNumType")[0];
    for (const k of ["headerReference", "footerReference"])
      for (const ref of tags(section, W, k))
        refs.set(
          k + "/" + (attr(ref, W, "type") || "default"),
          rels.get(attr(ref, R, "id")),
        );
    const codes = [];
    for (const [key, file] of refs) {
      if (!key.endsWith("/default") || !file || !o.files[file]) continue;
      if (!fieldCache.has(file)) {
        const h = part(o.files, file);
        const values = tags(h, W, "fldSimple").map((f) => attr(f, W, "instr"));
        for (const p of tags(h, W, "p"))
          values.push(
            tags(p, W, "instrText")
              .map((n) => n.textContent)
              .join(""),
          );
        fieldCache.set(
          file,
          values.filter((v) => /^\s*PAGE(?:\s|$)/i.test(v)),
        );
      }
      codes.push(...fieldCache.get(file));
    }
    const fieldFormats = new Set(
      codes.map((code) => {
        const key = /\\\*\s+(ROMAN|roman|Arabic)\b/.exec(code)?.[1];
        return key === "ROMAN"
          ? "upperRoman"
          : key === "roman"
            ? "lowerRoman"
            : key === "Arabic"
              ? "decimal"
              : attr(pg, W, "fmt") || "decimal";
      }),
    );
    const row = map.rows.slice(first, end + 1).find((r) => r.text && r.inBody);
    if (row)
      spans.push({
        first,
        end,
        row,
        fmt: fieldFormats.size === 1 ? [...fieldFormats][0] : null,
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
  if (!rule || (!o.pdfSource && (!o.doc || converted))) return result;
  const intro = map.outline.find(
    (r) => generalIntro.test(r.text) && !r.chapter,
  );
  if (!intro) return result;
  const annex = map.outline.find((r) => r.i > intro.i && appendix.test(r.text));
  const back = map.outline.find(
    (r) => r.i > intro.i && end.test(r.text) && !r.chapter,
  );
  const policy = rule.value;
  function expected(zone) {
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
  function wrongStart(row, label) {
    result.issues.push(
      issueFactory(
        rule,
        row,
        "number-start-" + row.i,
        "Début de la pagination principale",
        "Start of main pagination",
        "L’introduction générale commence au numéro " + label + ".",
        "The general introduction starts at " + label + ".",
        "Commencez une nouvelle série à 1 sur la première page de l’introduction générale.",
        "Start a new series at 1 on the first page of the general introduction.",
      ),
    );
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
    for (const [i, s] of spans.entries()) {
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
      if (hasFront && policy !== "optionalRomanFrontDecimalBody") {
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
        continue;
      }
      const zone = containsIntro ? "main" : upper;
      // A section format alone does not prove a printed number. Unknown or
      // conditional fields can only be verified from the rendered pages.
      if (!s.fmt) continue;
      if (
        zone === "front" &&
        !map.rows
          .slice(s.first, s.end + 1)
          .some((r) => r.kind === "section" || r.section >= 0)
      )
        continue;
      check(s.row, s.fmt, zone, fmtLabels[s.fmt]?.[0] || s.fmt, i);
      if (
        containsIntro &&
        s.start &&
        Number(s.start) !== 1 &&
        policy !== "optionalRomanFrontDecimalBody"
      )
        wrongStart(intro, s.start);
    }
  }
  return result;
}
