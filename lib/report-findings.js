import { duplicateCaptionLists, captionField } from "./caption-lists.js";
import { normalize } from "./catalog.js";
import { lightHumanize, protect, restore } from "./humanize.js";
import { W, R, tags, attr, fieldFor, part } from "./office.js";
import { patchOfficePassage } from "./style-passage.js";
import { languageOfDocument } from "./document-language.js";
import { locationOf } from "./report-structure.js";

const workshop = "Conseil de lecture de l’atelier";
function cited(rule) {
  return rule
    ? [rule.source, rule.reference].filter(Boolean).join(" · ")
    : workshop;
}
function finding(id, title, row, observed, action, rule, extra = {}) {
  return {
    id,
    title,
    where: locationOf(row),
    anchor: row?.anchor,
    observed,
    action,
    source: cited(rule),
    url: rule?.url || "",
    level: rule?.level === "required" ? "Exigence à vérifier" : "Conseil",
    fix: false,
    input: false,
    category: "structure",
    ...extra,
  };
}
function reportWording(text, language) {
  // Restrict this spelling correction to an unambiguous relative clause.
  const relative =
    /(?<!\p{L})(?:[Aa]u (?:sein|cours|terme)|[Àà] (?:partir|l[’']issue)) du[ \u00a0\u202f]+quel(?![\p{L}\p{M}])/u;
  if (relative.test(text)) {
    const { masked, values } = protect(text);
    const before = masked.match(relative)?.[0];
    if (before) {
      const after = before.replace(/du[ \u00a0\u202f]+quel$/u, "duquel");
      return {
        quote: before,
        title: "Écrire « duquel » en un mot",
        observed:
          "Dans « " +
          before +
          " », le pronom relatif « duquel » s’écrit en un mot.",
        action: "Remplacez « " + before + " » par « " + after + " ».",
        source:
          "Dictionnaire de l’Académie française, 9ᵉ édition · « lequel, laquelle »",
        languageReference:
          "https://www.dictionnaire-academie.fr/article/A9L0590",
        en: {
          title: "Write “duquel” as one word",
          observed:
            "In “" +
            before +
            "”, the French relative pronoun “duquel” is one word.",
          action: "Replace “" + before + "” with “" + after + "”.",
        },
        suggestion: restore(masked.replace(relative, after), values),
      };
    }
  }
  let first;
  const suggestion = lightHumanize(text, "report", language, (from, to) => {
    first ??= { from, to };
  });
  if (!first || suggestion === text) return null;
  const { from, to } = first;
  return {
    quote: from,
    title: "Alléger la formulation",
    observed: to
      ? "Vous pouvez remplacer « " + from + " » par « " + to + " »."
      : "La proposition supprime l’expression « " +
        from +
        " » pour entrer directement dans le propos.",
    action:
      "Comparez les deux versions. Vous pouvez modifier la proposition avant de l’appliquer.",
    en: {
      title: "Simplify the wording",
      action:
        "Compare the two versions. You can edit the suggestion before applying it.",
      observed: to
        ? "An optional shorter wording for “" + from + "” is “" + to + "”."
        : "The proposed edit removes “" +
          from +
          "” to get to the point directly.",
    },
    suggestion,
  };
}
const romanOrArabic = /^\s*(?:\d+(?:\.\d+)*|[IVXL]+)[.\s)–—:-]+/i;
function chapterBoundaries(map) {
  const end = map.rows.length;
  return map.chapters.map((chapter, i) => {
    let stop = map.chapters[i + 1]?.i ?? end;
    const tail = map.outline.find(
      (r) => r.i > chapter.i && r.i < stop && !r.chapter,
    );
    if (tail) stop = tail.i;
    return { chapter, body: map.rows.slice(chapter.i + 1, stop) };
  });
}

const keywordLabels = {
  abstractFr: /(?:^|[\s.!?])mots?[\s‐‑–-]*cl[ée]s?\s*(?:[:·–—-]\s*|(?=\n|$))/iu,
  abstractEn: /(?:^|[\s.!?])key[ -]?words?\s*(?:[:·–—-]\s*|(?=\n|$))/iu,
  abstractAr:
    /(?:^|[\s.!؟])(?:ال)?كلمات\s+(?:ال)?(?:مفتاحي[ةه]|مفاتيح)\s*(?:[:：·–—-]\s*|(?=\n|$))/u,
};
const dateValue =
  /(?:\b\d{1,4}[-/.]\d{1,2}[-/.]\d{2,4}\b|\b\d{1,2}(?:er)?\s+\p{L}{3,}\.?\s+\d{4}\b|\b\p{L}{3,}\s+\d{1,2},?\s+\d{4}\b)/iu;
const accessLabel =
  /(?:consult[ée]e?s?\s+(?:le|en)|date de consultation|(?:last )?accessed(?: on)?|retrieved(?: on)?|vu le|visité le|تاريخ الاطلاع)/iu;
function hasAccessDate(text) {
  const label = accessLabel.exec(text);
  if (
    label &&
    dateValue.test(
      text.slice(
        label.index + label[0].length,
        label.index + label[0].length + 45,
      ),
    )
  )
    return true;
  return /[[(]\s*\d{1,4}[./-]\d{1,2}[./-]\d{2,4}\s*[)\]]\s*\.?$/u.test(text);
}
function webReferenceFindings(o, map, g) {
  const issues = [],
    rule = g.chapterRules.webAccessDate;
  const reference = map.found.get(
    g.sections.findIndex((s) => s.key === "references"),
  );
  const path = "word/_rels/document.xml.rels";
  const links = new Set(
    o.files?.[path]
      ? Array.from(part(o.files, path).documentElement.childNodes)
          .filter(
            (n) =>
              n.nodeType === 1 &&
              /\/hyperlink$/.test(n.getAttribute("Type")) &&
              /^https?:/i.test(n.getAttribute("Target")),
          )
          .map((n) => n.getAttribute("Id"))
      : [],
  );
  let active = false;
  const rows = map.rows.filter(
    (row) => row.text && !row.tocEntry && row.kind !== "running",
  );
  for (const [i, row] of rows.entries()) {
    if (
      row === reference ||
      /^(?:n[eé]tographie|w[eé]bographie|sitographie|web references)$/iu.test(
        row.text,
      )
    ) {
      active = true;
      continue;
    }
    if (row.kind === "section" || row.kind === "chapter" || row.level === 1)
      active = false;
    if (!active) continue;
    const url =
      /(?:https?:\/\/|\bwww\.)/i.test(row.text) ||
      (row.p &&
        tags(row.p, W, "hyperlink").some((node) =>
          links.has(attr(node, R, "id")),
        ));
    if (!url) continue;
    const continuation = rows[i + 1]?.text || "";
    if (
      hasAccessDate(row.text) ||
      (/^[\s[(]*(?:consult|date de consultation|accessed|retrieved|last accessed|vu le|visité le|تاريخ الاطلاع|\d+[./-])/iu.test(
        continuation,
      ) &&
        hasAccessDate(continuation))
    )
      continue;
    issues.push(
      finding(
        "web-date-" + row.i,
        "Préciser la date de consultation",
        row,
        "Une source en ligne est citée sans date de consultation identifiable.",
        "Ajoutez à cette référence la date à laquelle vous avez consulté la source.",
        rule,
      ),
    );
  }
  return issues;
}

export function reportFindings(
  o,
  g,
  map,
  converted = false,
  numberedFindings = [],
) {
  const out = [],
    r = g.chapterRules || {};
  const intro = map.outline.find(
    (row) =>
      !row.chapter && /^introduction g[ée]n[ée]ral\s*[:.]?$/i.test(row.text),
  );
  if (intro && languageOfDocument(o.blocks) === "fr") {
    const suggestion = "Introduction générale";
    let editable = false;
    try {
      editable =
        !!o.doc &&
        patchOfficePassage(
          o,
          "report",
          intro.anchor,
          intro.text,
          suggestion,
          true,
        );
    } catch {
      /* The title can also be read-only, for example in a field. */
    }
    out.push(
      finding(
        "rewrite-" + intro.i,
        "Accorder le titre de l’introduction",
        intro,
        "Le titre est écrit « " +
          intro.text +
          " ». En français, « générale » s’accorde avec « introduction ».",
        "Remplacez le titre par « Introduction générale ».",
        null,
        {
          category: "writing",
          original: intro.text,
          suggestion,
          fix: editable,
          input: true,
          en: {
            title: "Correct the French introduction heading",
            observed:
              "The French heading reads “" +
              intro.text +
              "”. The adjective takes the feminine form “générale”.",
            action: "Change the heading to “Introduction générale”.",
          },
        },
      ),
    );
  }
  const native = !!o.doc && !converted && !o.pdfPages;
  const contents = g.sections.findIndex(
    (s) => !!fieldFor(s.title)?.includes("\\o"),
  );
  const toc = map.found.get(contents);
  if (toc && native && !map.mainField) {
    const next = map.outline.find((h) => h.i > toc.i && h.level);
    const after = map.rows.slice(toc.i + 1, next?.i);
    const first = after.find((b) => b.text);
    const manual = !!first && (first.tocEntry || first.kind === "text");
    out.push(
      finding(
        "tocfield-" + toc.i,
        "Table des matières automatique",
        toc,
        manual
          ? "Le titre est présent. Aucun champ Word de table des matières n’a été repéré."
          : "Le titre est présent sans champ Word de table des matières.",
        manual
          ? "Vérifiez les entrées existantes et leurs renvois, puis remplacez la liste manuelle par une table automatique dans Word."
          : "Insérez un champ de table sous ce titre, puis actualisez-le dans Word.",
        r.tocAutomatic,
        { fix: !manual },
      ),
    );
  }
  if (o.doc) {
    const duplicates = duplicateCaptionLists(map.captionLists);
    for (const { heading, existing } of duplicates) {
      const original = existing.row.text,
        count = existing.entries.length;
      out.push(
        finding(
          "duplicateindex-" + heading.row.i,
          "Retirer le doublon vide",
          heading.row,
          "« " +
            original +
            " » contient déjà " +
            count +
            (count === 1 ? " entrée." : " entrées.") +
            " Une seconde rubrique contient seulement une consigne de Be Smart.",
          "Retirer le titre ajouté et la consigne, puis afficher « " +
            original +
            " ».",
          null,
          {
            fix: true,
            afterAnchor: existing.row.anchor,
            en: {
              title: "Remove the empty duplicate",
              observed:
                "“" +
                original +
                "” already contains " +
                count +
                " entries. A second heading contains only a Be Smart placeholder.",
              action:
                "Remove the extra heading and placeholder, then show the existing list.",
            },
          },
        ),
      );
    }
    for (const kind of ["tables", "figures"]) {
      const list = map.captionLists[kind];
      const fieldRule =
        kind === "tables" ? r.tableListAutomatic : r.figureListAutomatic;
      for (const heading of list.headings) {
        if (duplicates.some((d) => d.heading === heading)) continue;
        if (
          heading.placeholder &&
          list.headings.some(
            (other) =>
              other !== heading && !other.placeholder && other.entries.length,
          )
        )
          continue;
        const row = heading.row,
          legacy = !!heading.placeholder;
        if (
          !legacy &&
          (!fieldRule ||
            !native ||
            map.wordFields.some(
              (f) => f.captionKind === kind || captionField(f.code, kind),
            ))
        )
          continue;
        const first = map.rows.slice(row.i + 1).find((item) => item.text);
        const empty =
          legacy ||
          (!heading.entries.length &&
            (!first || ["chapter", "heading", "section"].includes(first.kind)));
        const count = list.entries.length,
          canFill = empty && count > 0;
        out.push(
          finding(
            (legacy ? "populateindex-" : "listfield-") + row.i,
            legacy ? "Remplir la liste vide" : row.text + " automatique",
            row,
            legacy
              ? "La rubrique contient encore la consigne d’actualisation."
              : heading.entries.length
                ? "La liste contient déjà des entrées saisies."
                : "Aucune liste automatique repérée sous ce titre.",
            canFill
              ? "Insérer " +
                  (count === 1
                    ? "la légende du rapport et son lien."
                    : "les " + count + " légendes du rapport avec leurs liens.")
              : empty
                ? "Vérifiez les légendes numérotées dans le corps du rapport avant de remplir la liste."
                : "Vérifiez la correspondance entre les entrées existantes et les légendes du rapport.",
            fieldRule,
            {
              fix: canFill,
              ...(canFill
                ? {
                    entryPreview: list.entries.slice(0, 3).map((e) => e.text),
                    entryCount: count,
                  }
                : {}),
            },
          ),
        );
      }
    }
  }
  if (r.sectionOrder) {
    let highest = null;
    for (const { index, rule } of map.ordered) {
      const row = map.found.get(index);
      if (!row || rule.optional) continue;
      if (!rule.guide) continue;
      const alternative =
        index === contents &&
        (r.tocAlternative?.value === "front-summary-or-end-toc" ||
          (r.tocAlternative &&
            map.outline.some(
              (t) => /^sommaire$/i.test(t.text) && t.i < row.i,
            )));
      if (alternative) continue;
      if (
        highest &&
        row.i < highest.i &&
        !(
          rule.orderGroup &&
          rule.orderGroup === g.sections[highest.section]?.orderGroup
        )
      ) {
        out.push(
          finding(
            "order-" + index,
            rule.title + " · ordre des rubriques",
            row,
            "Cette rubrique précède « " + highest.text + " » dans le document.",
            "Placez « " +
              row.text +
              " » après « " +
              highest.text +
              " », en déplaçant aussi son contenu.",
            (rule.key?.startsWith("abstract") && r.abstractOrder) ||
              r.sectionOrder,
          ),
        );
      } else highest = row;
    }
  }
  const allChapters = chapterBoundaries(map);
  if (!allChapters.length && map.rows.filter((row) => row.text).length >= 12) {
    const place =
      map.outline.find((x) => /introduction/i.test(x.text)) ||
      map.rows.find((x) => x.text);
    out.push(
      finding(
        "chapters-unmarked",
        "Identifier les chapitres du rapport",
        place,
        "Aucun chapitre numéroté ou titre principal de chapitre reconnu.",
        "Vérifiez les limites des chapitres. Donnez à chaque titre principal un style Word de niveau 1.",
        r.headingHierarchy,
      ),
    );
  }
  for (const { chapter, body } of allChapters) {
    if (
      native &&
      r.headingHierarchy &&
      !chapter.level &&
      chapter.p &&
      chapter.number != null
    )
      out.push(
        finding(
          "outline-" + chapter.i,
          "Relier ce chapitre au plan Word",
          chapter,
          "Le titre « " +
            chapter.title +
            " » ne porte pas de niveau de plan Word.",
          "Définir le niveau de plan 1 sur ce paragraphe pour le rendre repérable dans le volet Navigation et dans un sommaire utilisant les niveaux de plan.",
          r.headingHierarchy,
          { fix: true, level: "Conseil" },
        ),
      );
    for (const [key, term] of [
      ["chapterIntro", "introduction"],
      ["chapterConclusion", "conclusion"],
    ]) {
      const rule = r[key];
      if (!rule) continue;
      const label = term === "introduction" ? "introduction" : "conclusion";
      // A section may be written without a heading. Ask the student to check it;
      // do not assert the underlying discussion is absent.
      const seen = body.find(
        (p) =>
          !p.tocEntry &&
          new RegExp(
            "^" + term + "(?: (?:du chapitre|partielle|of the chapter))?$",
            "i",
          ).test(normalize(p.text.replace(romanOrArabic, ""))),
      );
      if (!seen) {
        const near =
          term === "introduction"
            ? chapter
            : body.filter((x) => x.text).at(-1) || chapter;
        out.push(
          finding(
            key + "-" + chapter.i,
            "Vérifier l’" + label,
            near,
            "Aucun intertitre « " +
              term +
              " » repéré dans « " +
              chapter.title +
              " ».",
            "Relisez " +
              (term === "introduction"
                ? "l’ouverture"
                : "les derniers paragraphes") +
              " du chapitre. Si le passage manque, ajoutez " +
              (term === "introduction"
                ? "l’objectif et le déroulement du chapitre."
                : "un bilan de ce chapitre et la transition vers la suite."),
            rule,
          ),
        );
        if (term === "conclusion")
          out.at(-1).title = "Vérifier la conclusion du chapitre";
      } else if (
        r.chapterUnnumberedEdges &&
        (romanOrArabic.test(seen.text) ||
          (native && seen.p && tags(seen.p, W, "numPr").length))
      )
        out.push(
          finding(
            "unnumbered-" + seen.i,
            "Numérotation de l’intertitre",
            seen,
            "L’intertitre de " + term + " du chapitre porte une numérotation.",
            "Retirez son numéro tout en conservant le texte et son rôle de titre.",
            rule,
          ),
        );
    }
    if (r.chapterSection && native && previousChapterNeedsSection(map, chapter))
      out.push(
        finding(
          "chapterbreak-" + chapter.i,
          "Séparer les chapitres dans Word",
          chapter,
          "Aucun changement de section Word repéré à l’ouverture de ce chapitre.",
          "Vérifiez le début du chapitre. Pour changer ses en-têtes ou sa pagination indépendamment, insérez un saut de section avant son titre.",
          r.chapterSection,
        ),
      );
  }
  const explained = new Set(
    numberedFindings
      .filter((i) => i.id.startsWith("number-heading-"))
      .map((i) => i.anchor.paragraph),
  );
  if (native && r.headingHierarchy) {
    let previous;
    for (const h of map.outline) {
      if (h.kind === "chapter" || h.kind === "section") {
        previous = h.kind === "chapter" ? h : null;
        continue;
      }
      if (
        !h.chapter ||
        !h.structuralLevel ||
        h.kind !== "heading" ||
        !h.numbering ||
        explained.has(h.i)
      )
        continue;
      const parent = previous?.chapter === h.chapter ? previous : null;
      if (
        parent?.structuralLevel &&
        h.structuralLevel > parent.structuralLevel + 1
      ) {
        out.push(
          finding(
            "hierarchy-" + h.i,
            "Rattachement de « " + h.text + " »",
            h,
            "Dans le plan Word, « " +
              parent.text +
              " » est au niveau " +
              parent.structuralLevel +
              " et « " +
              h.text +
              " » au niveau " +
              h.structuralLevel +
              ".",
            "Vérifiez si le sommaire place ce titre sous le bon parent. Corrigez son niveau uniquement si le rattachement est incorrect.",
            r.headingHierarchy,
            {
              level: "Conseil",
              en: {
                title: "Parent heading for “" + h.text + "”",
                observed:
                  "The Word outline moves from level " +
                  parent.structuralLevel +
                  " to level " +
                  h.structuralLevel +
                  ".",
                action:
                  "Check the parent in the contents. Change the level only if the title sits under the wrong heading.",
              },
            },
          ),
        );
      }
      previous = h;
    }
  }
  if (r.tocMaxLevel && native) {
    const codes = map.wordFields.map((f) => f.code);
    const depth = codes
      .map((c) => /^\s*TOC\b.*?\\o\s+"?\d+-(\d+)/i.exec(c))
      .find((match) => match && Number(match[1]) > Number(r.tocMaxLevel.value));
    if (depth)
      out.push(
        finding(
          "toc-depth",
          "Limiter les niveaux du sommaire",
          toc || map.rows.find((row) => row.hasField),
          "Le champ Word inclut les titres jusqu’au niveau " + depth[1] + ".",
          "Dans les paramètres du sommaire, affichez au maximum " +
            r.tocMaxLevel.value +
            " niveaux.",
          r.tocMaxLevel,
        ),
      );
  }
  if (native && (r.tableCaption || r.figureCaption))
    out.push(...captionFindings(o, map, r));
  if (r.webAccessDate) out.push(...webReferenceFindings(o, map, g));
  for (const [index, section] of g.sections.entries()) {
    const head = map.found.get(index);
    const marker = keywordLabels[section.key];
    if (!head || !marker || !(r.abstractWordRange || r.abstractKeywords))
      continue;
    const until =
      map.outline.find((next) => next.i > head.i)?.i ?? map.rows.length;
    const body = map.rows
      .slice(head.i + 1, until)
      .filter((row) => row.text && row.kind !== "running" && !row.tocEntry);
    const content = body.map((row) => row.text).join("\n");
    const label = marker.exec(content);
    const terms = label
      ? content.slice(label.index + label[0].length).trim()
      : "";
    if (r.abstractKeywords && !terms)
      out.push(
        finding(
          "keywords-missing-" + index,
          "Ajouter les mots-clés du résumé",
          head,
          "Aucune liste de mots-clés identifiée pour « " + head.text + " ».",
          "À la fin de ce résumé, indiquez les termes de recherche dans la même langue, sur une ligne identifiée.",
          r.abstractKeywords,
        ),
      );
    if (terms && r.abstractKeywordsMax) {
      const count = terms.split(/[,;،؛•\n]+/u).filter((t) => t.trim()).length;
      if (count > r.abstractKeywordsMax.value)
        out.push(
          finding(
            "keywords-count-" + index,
            "Réduire la liste de mots-clés",
            body.find((row) => marker.test(row.text)) || head,
            count +
              " mots ou groupes de mots dans la liste de « " +
              head.text +
              " ».",
            "Gardez au maximum " +
              r.abstractKeywordsMax.value +
              " termes distinctifs dans cette langue.",
            r.abstractKeywordsMax,
          ),
        );
    }
    if (!r.abstractWordRange) continue;
    const length =
      content
        .slice(0, label?.index ?? content.length)
        .match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)?.length || 0;
    const [low, high] = r.abstractWordRange.value;
    if (length < low || length > high)
      out.push(
        finding(
          "abstract-length-" + index,
          "Vérifier la longueur du résumé",
          head,
          length + " mots repérés dans le texte de ce résumé, hors mots-clés.",
          "Visez " +
            low +
            " à " +
            high +
            " mots et vérifiez que le texte expose l’objectif, la démarche et le résultat.",
          r.abstractWordRange,
        ),
      );
  }
  // Examine every body paragraph, keeping bibliographies, headings, tables,
  // cached fields, quotations and captions out of automatic prose edits.
  let references = false;
  for (const row of map.rows) {
    if (row.kind === "running") continue;
    if (row.kind !== "text") {
      if (row.kind !== "heading")
        references =
          /^(bibliographie|r[eé]f[eé]rences|references|bibliography|annexes?|appendices)\b/i.test(
            row.text,
          );
      continue;
    }
    if (
      references ||
      row.tocEntry ||
      !row.inBody ||
      !row.text ||
      row.text.length < 35 ||
      /^(?:figure|tableau|table|fig\.)\s+\d|^\s*[[«“"]/i.test(row.text)
    )
      continue;
    const text = row.text;
    const english =
      /\b(?:in order to|due to the fact that|at the present time|by means of|with regard to|we conducted an analysis of|important to note)\b/i.test(
        text,
      );
    if (text.length > 6000 || text.includes("\n")) continue;
    let wording;
    try {
      wording = reportWording(text, english ? "en" : "fr");
    } catch {
      // A reserved marker cannot be safely rewritten.
      continue;
    }
    if (!wording) continue;
    let fix = false;
    if (o.doc) {
      try {
        fix = patchOfficePassage(
          o,
          "report",
          { paragraph: row.i, text },
          text,
          wording.suggestion,
          true,
        );
      } catch {
        // Mixed runs can be revised manually.
      }
    }
    out.push(
      finding(
        "rewrite-" + row.i,
        wording.title,
        row,
        wording.observed,
        wording.action,
        null,
        {
          category: "writing",
          fix,
          input: true,
          original: text,
          anchor: { ...row.anchor, quote: wording.quote },
          suggestion: wording.suggestion,
          en: wording.en,
          ...(wording.source
            ? {
                source: wording.source,
                languageReference: wording.languageReference,
              }
            : {}),
        },
      ),
    );
  }
  return out;
}
function previousChapterNeedsSection(map, chapter) {
  if (chapter === map.chapters[0]) return false;
  for (let i = chapter.i - 1; i >= 0; i--) {
    const row = map.rows[i];
    if (row.sectionBreakAfter) return false;
    if (row.text) break;
  }
  return true;
}

function captionFindings(o, map, rules) {
  const results = [],
    body = tags(o.doc, W, "body")[0],
    byNode = new Map(map.rows.map((row) => [row.p, row]));
  if (!body) return results;
  const elements = Array.from(body.childNodes).filter((n) => n.nodeType === 1);
  const neighbour = (index, direction) => {
    for (
      let i = index + direction;
      i >= 0 && i < elements.length;
      i += direction
    ) {
      const el = elements[i];
      if (el.localName !== "p") return null;
      const row = byNode.get(el);
      if (row?.text) return row;
      if (tags(el, W, "drawing").length || tags(el, W, "pict").length) break;
    }
    return null;
  };
  for (const [i, el] of elements.entries()) {
    const table = el.localName === "tbl",
      figure =
        el.localName === "p" &&
        (tags(el, W, "drawing").length || tags(el, W, "pict").length);
    if (!table && !figure) continue;
    const rule = table ? rules.tableCaption : rules.figureCaption;
    if (!rule) continue;
    const previous = neighbour(i, -1),
      next = neighbour(i, 1);
    const first = table
      ? tags(el, W, "p")
          .map((p) => byNode.get(p))
          .find((r) => r?.text)
      : byNode.get(el);
    const around = first?.text ? first : next || previous;
    if (!around?.chapter || around.tocEntry) continue;
    const correct = rule.value === "above" ? previous : next,
      other = rule.value === "above" ? next : previous;
    const isCaption = (row) =>
      row &&
      (table
        ? /^(?:tableau|table)\s+[\dIVX]+/i
        : /^(?:figure|fig\.?)\s+[\dIVX]+/i
      ).test(row.text);
    if (isCaption(correct) || (figure && isCaption(first))) continue;
    const location = rule.value === "above" ? "au-dessus" : "au-dessous";
    const noun = table ? "du tableau" : "de la figure";
    const obs = isCaption(other)
      ? "Une légende est repérée de l’autre côté de l’objet."
      : "Aucune légende numérotée repérée " + location + " " + noun + ".";
    results.push(
      finding(
        (table ? "table-caption-" : "figure-caption-") + i,
        table
          ? "Vérifier le titre du tableau"
          : "Vérifier la légende de la figure",
        around,
        obs,
        "Vérifiez la légende " +
          location +
          " " +
          noun +
          " et sa correspondance avec la liste du rapport.",
        rule,
      ),
    );
  }
  return results;
}
