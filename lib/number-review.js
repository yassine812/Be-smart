import { roman } from "./word-numbering.js";
import { locationOf } from "./report-structure.js";
import { patchOfficePassage } from "./style-passage.js";
import { pageNumberReview } from "./page-number-review.js";

function numberIssue(
  rule,
  row,
  id,
  title,
  enTitle,
  observed,
  enObserved,
  action,
  enAction,
) {
  const source = rule
    ? [rule.source, rule.reference].filter(Boolean).join(" · ")
    : "Be Smart · Cohérence du plan";
  return {
    id,
    category: "structure",
    group: "numbering",
    fix: false,
    input: false,
    title,
    observed,
    action,
    source,
    url: rule?.url,
    level: rule?.level === "required" ? "Exigence du guide" : "Conseil",
    anchor: row.anchor,
    where: locationOf(row),
    en: {
      title: enTitle,
      observed: enObserved,
      action: enAction,
      source: rule ? source : "Be Smart · Outline consistency",
      level:
        rule?.level === "required" ? "Guide requirement" : "Recommendation",
    },
  };
}
const edges =
  /^(?:introduction|conclusion)(?:\s+(?:du chapitre|partielle|of the chapter))?$/i;

function headingSequence(o, g, map) {
  const rule = g.chapterRules?.headingNumberScheme;
  const romanChapter = rule?.value === "romanSections";
  const issues = [],
    stack = [],
    last = [];
  const labelsByToken = new Map();
  const observedChildren = new Map();
  for (const row of map.outline) {
    if (!row.numbering) continue;
    const token = row.numbering.token.toUpperCase();
    if (!labelsByToken.has(token)) labelsByToken.set(token, []);
    labelsByToken.get(token).push(row);
  }
  let checked = 0;
  function record(depth, row, n) {
    stack.length = depth;
    last.length = depth;
    stack[depth - 1] = { row, n };
    last[depth - 1] = n;
  }
  for (const row of map.outline) {
    if (/^(?:partie|part)\s+(?:[IVXLCDM]+|\d+)\b/i.test(row.text)) {
      stack.length = 0;
      last.length = 0;
      continue;
    }
    const label = row.numbering;
    if (row.kind === "section" && !row.chapter && !label) {
      stack.length = 0;
      last.length = 0;
      continue;
    }
    if (!label) {
      if (row.autoNumber) {
        stack.length = 0;
        last.length = 0;
        continue;
      }
      if (row.kind === "chapter" && rule && row.section < 0) {
        issues.push(
          numberIssue(
            rule,
            row,
            "number-missing-" + row.i,
            "Numéro du chapitre absent",
            "Missing chapter number",
            "« " + row.title + " » ouvre un chapitre sans numéro lisible.",
            "“" + row.title + "” opens a chapter without a readable number.",
            "Numérotez ce chapitre dans la liste à plusieurs niveaux et actualisez le sommaire.",
            "Number the chapter in the multilevel list and update the contents.",
          ),
        );
      } else if (
        rule &&
        row.kind === "heading" &&
        row.chapter &&
        !edges.test(row.text) &&
        row.structuralLevel > 1
      ) {
        issues.push(
          numberIssue(
            rule,
            row,
            "number-missing-" + row.i,
            "Numéro du sous-titre absent",
            "Missing heading number",
            "Aucun numéro repéré sur « " + row.title + " ».",
            "No number was found on “" + row.title + "”.",
            "Vérifiez le rang de ce titre sous « " +
              row.chapter.title +
              " » et rattachez-le à la numérotation du plan.",
            "Check this heading’s level under “" +
              row.chapter.title +
              "” and link it to the outline numbering.",
          ),
        );
      }
      if (row.kind === "chapter") {
        stack.length = 0;
        last.length = 0;
        stack[0] = { row, n: null };
      }
      continue;
    }
    // With no prescribed scheme, a Word style depth does not establish a
    // missing parent. Only flag a repeated printed child under the same parent.
    if (!rule && row.kind !== "chapter") {
      if (!row.chapter || row.kind !== "heading") continue;
      const token = label.token.toUpperCase();
      const parentToken = token.split(".").slice(0, -1).join(".");
      const parent = labelsByToken
        .get(parentToken)
        ?.filter((r) => r.chapter === row.chapter && r.i < row.i)
        .at(-1);
      if (parent) {
        const key = parent.i + "|" + token;
        const first = observedChildren.get(key);
        if (first)
          issues.push(
            numberIssue(
              null,
              row,
              "number-heading-" + row.i,
              "Numéro « " + token + " » répété",
              "Repeated heading number “" + token + "”",
              "« " +
                first.title +
                " » et « " +
                row.title +
                " » portent le même numéro sous « " +
                parent.title +
                " ».",
              "“" +
                first.title +
                "” and “" +
                row.title +
                "” share a number under “" +
                parent.title +
                "”.",
              "Vérifiez ces deux entrées dans le sommaire.",
              "Check both entries in the contents.",
            ),
          );
        else observedChildren.set(key, row);
      }
      ++checked;
      continue;
    }
    const parts = label.parts;
    const styledDepth = row.structuralLevel;
    const printedDepth =
      parts.length +
      (romanChapter &&
      !label.chapter &&
      (parts.length > 1 || parts[0].fmt === "decimal")
        ? 1
        : 0);
    const depth = label.chapter
      ? 1
      : parts.length > 1 && rule
        ? printedDepth
        : row.kind === "chapter"
          ? 1
          : styledDepth || printedDepth;
    if (rule?.maxLevel && depth > rule.maxLevel) {
      if (rule.bulletAfter && depth > rule.bulletAfter) {
        checked++;
        issues.push(
          numberIssue(
            rule,
            row,
            "number-bullet-" + row.i,
            "Puces après le quatrième rang",
            "Bullets below the fourth level",
            "Le titre « " +
              row.title +
              " » porte un numéro au rang " +
              depth +
              ".",
            "“" + row.title + "” is numbered at level " + depth + ".",
            "Utilisez une puce pour cette subdivision.",
            "Use a bullet for this subdivision.",
          ),
        );
      }
      continue;
    }
    if (!Number.isInteger(depth) || depth < 1 || depth > 9) continue;
    const path = parts.map((v) => v.n),
      n = path.at(-1);
    ++checked;
    const prior = last[depth - 1],
      parent = depth > 1 ? stack[depth - 2] : null;
    const want = prior == null ? 1 : prior + 1;
    const problems = [],
      english = [];
    let prefixFix;
    const expectedFmt = romanChapter && depth === 1 ? "roman" : "decimal";
    const wrongForm =
      rule &&
      (parts.some((p) => p.fmt !== expectedFmt) ||
        (expectedFmt === "roman" && label.token !== label.token.toUpperCase()));
    if (wrongForm) {
      const desired =
        expectedFmt === "roman"
          ? roman(n)
          : path.every(Number.isInteger)
            ? path.join(".")
            : "";
      if (desired && (parts.length === 1 || expectedFmt === "decimal"))
        prefixFix = desired;
      problems.push(
        (rule.level === "advice"
          ? "Le guide privilégie ici "
          : "Ce niveau utilise ") +
          (expectedFmt === "roman"
            ? "des chiffres romains"
            : "des chiffres arabes") +
          (desired ? " (« " + desired + " »)." : "."),
      );
      english.push(
        (rule.level === "advice"
          ? "The guide recommends "
          : "This level uses ") +
          (expectedFmt === "roman" ? "Roman" : "Arabic") +
          " numerals" +
          (desired ? " (“" + desired + "”)." : "."),
      );
    }
    let ambiguous = false;
    const note = (fr, en) => {
      ambiguous = true;
      problems.push(fr);
      english.push(en);
    };
    if (styledDepth && styledDepth !== depth && !row.pdf && rule) {
      note(
        "Le numéro imprimé correspond au niveau " +
          depth +
          " et le plan Word indique le niveau " +
          styledDepth +
          ".",
        "The printed number belongs to level " +
          depth +
          " and the Word outline uses level " +
          styledDepth +
          ".",
      );
    }
    if (depth > 1 && !parent) {
      const missing =
        depth === 2 && romanChapter
          ? "I"
          : parts.length > 1
            ? label.token.split(".").slice(0, -1).join(".")
            : null;
      const later =
        missing &&
        labelsByToken
          .get(missing.toUpperCase())
          ?.find(
            (r) => r.i > row.i && (!row.chapter || r.chapter === row.chapter),
          );
      note(
        "Aucun titre parent de niveau " +
          (depth - 1) +
          " ne précède ce passage." +
          (missing ? " Repère attendu · " + missing + "." : "") +
          (later
            ? " « " +
              later.title +
              " » vient plus loin (" +
              locationOf(later) +
              ")."
            : ""),
        "No level " +
          (depth - 1) +
          " parent precedes this heading." +
          (missing ? " Expected label · " + missing + "." : "") +
          (later
            ? " “" +
              later.title +
              "” appears later (paragraph " +
              (later.i + 1) +
              ")."
            : ""),
      );
    } else if (depth > 1 && parent && n != null) {
      // In the mixed scheme the chapter number is external to the decimal path.
      const start = romanChapter ? 1 : 0;
      const expectedParents = stack.slice(start, depth - 1).map((p) => p?.n);
      if (
        (rule && parts.length !== depth - start) ||
        (parts.length > 1 &&
          expectedParents.length === parts.length - 1 &&
          expectedParents.some((x, i) => x != null && x !== path[i]))
      ) {
        if (expectedParents.every(Number.isInteger)) {
          const expected = [...expectedParents, n].join(".");
          note(
            "Sous « " +
              parent.row.title +
              " », vérifiez le préfixe « " +
              expected +
              " » ou déplacez le titre sous son véritable parent.",
            "Under “" +
              parent.row.title +
              "”, check the prefix “" +
              expected +
              "” or move the heading under its intended parent.",
          );
        }
      }
    }
    if (n != null && n !== want && (prior != null || rule || parent)) {
      note(
        (prior != null
          ? "Après le numéro " + prior + ", le prochain rang est "
          : "Le premier rang de cette série est ") +
          want +
          (expectedFmt === "roman" ? " (« " + roman(want) + " »)" : "") +
          ". Vérifiez si un titre manque, est répété ou a été déplacé.",
        (prior != null
          ? "After number " + prior + ", the next position is "
          : "The first position in this series is ") +
          want +
          (expectedFmt === "roman" ? " (“" + roman(want) + "”)" : "") +
          ". Check for a missing, repeated or misplaced heading.",
      );
    }
    if (problems.length) {
      const issue = numberIssue(
        rule,
        row,
        (depth === 1 && prior != null && n !== want
          ? "sequence-"
          : "number-heading-") + row.i,
        "Numérotation de « " + row.title + " »",
        "Numbering of “" + row.title + "”",
        "Numéro lu · " + label.token + ". " + problems.join(" "),
        "Observed label · " + label.token + ". " + english.join(" "),
        "Vérifiez l’ordre des titres et actualisez ensuite la table des matières.",
        "Check heading order, then update the table of contents.",
      );
      if (
        !ambiguous &&
        prefixFix &&
        !(
          romanChapter &&
          depth === 1 &&
          !label.chapter &&
          parts[0].fmt === "decimal"
        ) &&
        !row.autoNumber &&
        o.doc &&
        row.text === row.title
      ) {
        const replacement =
          row.text.slice(0, label.offset) +
          prefixFix +
          row.text.slice(label.offset + label.token.length);
        try {
          if (
            patchOfficePassage(
              o,
              "report",
              row.anchor,
              row.text,
              replacement,
              true,
            )
          ) {
            issue.fix = true;
            issue.replacement = replacement;
            issue.afterAnchor = {
              ...row.anchor,
              text: replacement,
              occurrence: o.blocks
                .slice(0, row.i)
                .filter((b) => b.text === replacement).length,
            };
            issue.action =
              "Remplacer le titre par « " +
              replacement +
              " ». Actualisez ensuite le sommaire.";
            issue.en.action =
              "Change the heading to “" +
              replacement +
              "”. Then update the contents.";
          }
        } catch {
          /* A field or tracked change needs editing in Word. */
        }
      } else if (row.autoNumber) {
        issue.action =
          "Vérifiez les paramètres de la liste à plusieurs niveaux dans Word, puis actualisez le sommaire.";
        issue.en.action =
          "Check the multilevel list settings in Word, then update the contents.";
      }
      issues.push(issue);
    }
    record(depth, row, n);
  }
  return {
    checked,
    issues,
    scheme: rule?.value,
    source: rule
      ? [rule.source, rule.reference].filter(Boolean).join(" · ")
      : null,
  };
}

export function auditNumbering(o, g, map, converted) {
  const headings = headingSequence(o, g, map);
  const pages = pageNumberReview(o, g, map, converted, numberIssue);
  return {
    issues: [...headings.issues, ...pages.issues],
    summary: {
      headings: headings.checked,
      scheme: headings.scheme,
      source: headings.source,
      pages: pages.checked,
      pagination: pages.description,
      pageSource: pages.source,
      unit: pages.unit,
    },
  };
}
