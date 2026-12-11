import typography from "../data/heading-typography.json" with { type: "json" };
import { W } from "./office.js";
import { locationOf } from "./report-structure.js";
import { formatReader, obtain } from "./word-format.js";

const properties = ["size", "bold", "italic", "underline"];
const coverLabel =
  /^(?:final[ -]year (?:project )?report|rapport (?:de (?:projet de )?fin d[’']études|de pfe)|mémoire de fin d[’']études)$/i;
const frontMatter =
  /^(?:(?:table of |table des )?(?:contents|matières)|sommaire|(?:list(?:e)? (?:of|des) )?(?:figures|tables|tableaux|acronyms|acronymes|sigles|abbreviations|abréviations|symbols|symboles)|glossary|glossaire|acknowledg(?:e)?ments|remerciements|résumé|abstract|dedication|dédicace)$/i;
const point = (value, en) => value.toLocaleString(en ? "en" : "fr") + " pt";

function counted(values) {
  const counts = new Map();
  for (const [value, weight] of values) {
    if (value != null) counts.set(value, (counts.get(value) || 0) + weight);
  }
  return [...counts].sort((a, b) => b[1] - a[1]);
}

function dominant(runs) {
  const style = {};
  for (const key of ["size", "font", "bold", "italic", "underline"]) {
    const values = counted(runs.map((r) => [r[key], r.weight || 1]));
    if (values.length) style[key] = values[0][0];
    if (values.length > 1) (style.mixed ||= {})[key] = values.map(([v]) => v);
  }
  return style;
}

function wordSamples(info) {
  return info.runs
    .filter((r) => r.baseline)
    .map((r) => ({
      ...r,
      size: Number(r.size) > 0 ? Number(r.size) / 2 : undefined,
      font: r.font || undefined,
    }));
}

function headingRole(row, coverStyle, current) {
  const pdf = row.pdf;
  if (
    pdf?.role === "title" ||
    pdf?.role === "coverHeading" ||
    coverStyle ||
    (pdf?.page === 1 &&
      coverLabel.test(row.text) &&
      current.bold &&
      current.size >= 15)
  )
    return "coverHeading";
  if (
    frontMatter.test(row.text) &&
    (row.kind !== "text" || pdf?.role === "heading")
  )
    return "section";
  if (row.kind === "chapter" || pdf?.role === "chapter") return "chapter";
  if (row.kind === "section") return "section";
  if (row.kind === "heading" || pdf?.role === "heading") return "heading";
  return null;
}

function closest(size, choices) {
  return choices.reduce((best, n) =>
    Math.abs(n - size) < Math.abs(best - size) ? n : best,
  );
}

function guidance(profile) {
  const rules = new Map();
  for (const guide of [profile.formatGuide, ...(profile.guides || [])]) {
    if (!guide) continue;
    for (const rule of typography[guide.id] || typography[guide.title] || []) {
      if (!rules.has(rule.level)) rules.set(rule.level, { rule, guide });
    }
  }
  return rules;
}

function targetOf(rule) {
  return Object.fromEntries(
    [...properties, "allowedSizes"]
      .filter((k) => rule[k] != null)
      .map((k) => [k, rule[k]]),
  );
}

// Only compare other titles of the same kind and level. A single peer, a
// competing pattern, or unnumbered front matter is weak evidence for a change.
function peerPattern(group) {
  if (group.length < 4) return null;
  const counts = counted(
    group
      .filter((t) => !t.current.mixed && !!t.current.size)
      .map((t) => {
        const { size, bold, italic } = t.current;
        return [JSON.stringify({ size, bold, italic }), 1];
      }),
  );
  const [signature, count] = counts[0] || [];
  return count >= 3 && count >= group.length * 0.75
    ? { style: JSON.parse(signature), count }
    : null;
}
function hierarchyAdvice(title, peers, bodySize) {
  const pattern = peers.get(title.role + "/" + title.level);
  const size = title.current.size;
  if (!size || title.current.mixed?.size) return null;
  if (pattern) {
    const target = {},
      peerSize = pattern.style.size;
    if (
      Math.abs(size - peerSize) >= 2 &&
      Math.abs(size - peerSize) >= peerSize * 0.14
    )
      target.size = peerSize;
    for (const key of ["bold", "italic"]) {
      if (
        typeof pattern.style[key] === "boolean" &&
        typeof title.current[key] === "boolean" &&
        !title.current.mixed?.[key] &&
        title.current[key] !== pattern.style[key]
      )
        target[key] = pattern.style[key];
    }
    if (Object.keys(target).length) return { target, peers: pattern.count };
  }
  if (
    title.role === "chapter" &&
    title.current.bold === false &&
    bodySize &&
    size <= bodySize - 2
  ) {
    // Restore emphasis using a measured point size; the school has no rule here.
    return { target: { size: bodySize, bold: true }, body: bodySize };
  }
  return null;
}

function differences(samples, target) {
  const changes = {};
  const observed = {};
  for (const key of properties) {
    const choices = key === "size" ? target.allowedSizes : null;
    if (!choices && target[key] == null) continue;
    const values = counted(samples.map((s) => [s[key], s.weight || 1]));
    const wrong = values
      .map(([v]) => v)
      .filter((v) => (choices ? !choices.includes(v) : v !== target[key]));
    if (wrong.length) {
      observed[key] = wrong;
      changes[key] = choices ? closest(wrong[0], choices) : target[key];
    }
  }
  return { changes, observed };
}

function formatValues(values, en) {
  const labels = en
    ? {
        bold: ["regular weight", "bold"],
        italic: ["upright", "italic"],
        underline: ["no underline", "underlined"],
      }
    : {
        bold: ["sans gras", "gras"],
        italic: ["droit", "italique"],
        underline: ["sans soulignement", "souligné"],
      };
  return Object.entries(values)
    .map(([key, value]) =>
      []
        .concat(value)
        .map((v) => (key === "size" ? point(v, en) : labels[key][Number(v)]))
        .join(" / "),
    )
    .join(", ");
}

function issueCopy(entry, observed, changes, target, advice, en) {
  const text = en ? "“" + entry.text + "”" : "« " + entry.text + " »";
  const observedStyle = formatValues(observed, en);
  const changeStyle = formatValues(changes, en);
  let context = "";
  if (advice?.peers)
    context = en
      ? ` ${advice.peers} headings at this level use ${changeStyle}.`
      : ` ${advice.peers} titres de ce niveau utilisent « ${changeStyle} ».`;
  if (advice?.body)
    context = en
      ? ` The body text uses ${point(advice.body, en)}.`
      : ` Le corps du texte est en ${point(advice.body, en)}.`;
  let action = en
    ? `Set the affected text to ${changeStyle}.`
    : `Appliquer « ${changeStyle} » aux passages concernés.`;
  if (target.allowedSizes && changes.size != null) {
    const options = target.allowedSizes
      .map((v) => point(v, en))
      .join(en ? " or " : " ou ");
    action = en
      ? `The guide allows ${options}. Apply the closest allowed size to each affected run.`
      : `Le guide autorise ${options}. Appliquer la taille autorisée la plus proche à chaque passage concerné.`;
  }
  return {
    title: advice
      ? en
        ? "Heading hierarchy"
        : "Hiérarchie visuelle du titre"
      : en
        ? "Heading formatting"
        : "Mise en forme du titre",
    observed:
      (en
        ? `${text} includes text set to ${observedStyle}.`
        : `${text} contient du texte en ${observedStyle}.`) + context,
    action,
    level: advice
      ? en
        ? "Recommendation"
        : "Conseil"
      : en
        ? "Measured difference"
        : "Écart mesuré",
    source:
      advice && en
        ? "Be Smart · Consistency within this report"
        : entry.ruleSource,
  };
}

export function auditHeadings(o, g, map, { legacyConverted = false } = {}) {
  const rules = guidance(g);
  const read =
    o.doc && o.files ? formatReader(o, { headingDetails: true }) : null;
  const titles = [],
    issues = [],
    candidates = [],
    bodySizes = [],
    peers = new Map();
  for (const row of map.rows) {
    if (
      !row.text ||
      row.inBody === false ||
      row.tocEntry ||
      ["running", "roadmap", "caption"].includes(row.kind) ||
      ["running", "caption", "contents"].includes(row.pdf?.role)
    )
      continue;
    const pdf = row.pdf;
    const measured = !!pdf?.originalStyle;
    const unmeasured = (legacyConverted || o.pdfPages) && !pdf;
    const info = read && row.p && !unmeasured ? read(row.p) : null;
    const sourceStyle = measured ? pdf.originalStyle : undefined;
    let samples = info ? wordSamples(info) : [];
    // A source-only analysis is possible before a Word copy has been opened.
    if (!samples.length && sourceStyle)
      samples = [
        {
          ...sourceStyle,
          size: sourceStyle.size
            ? Math.round(sourceStyle.size * 2) / 2
            : undefined,
        },
      ];
    const current = dominant(samples);
    if (info?.alignment) current.align = info.alignment;
    const role = headingRole(row, info?.coverStyle, current);
    if (!role) {
      if (
        row.kind === "text" &&
        row.text.length >= 35 &&
        current.size &&
        (!pdf || pdf.role === "body")
      )
        bodySizes.push([current.size, row.text.length]);
      continue;
    }
    const level =
      role === "coverHeading"
        ? null
        : row.structuralLevel ||
          pdf?.level ||
          row.level ||
          (role === "chapter" ? 1 : null);
    const anchor = { ...row.anchor };
    if (pdf?.page) anchor.page = pdf.page;
    if (pdf?.bbox) anchor.bbox = pdf.bbox;
    let where = locationOf(row);
    if (anchor.page && !/\bpage\s+\d/i.test(where))
      where = "Page " + anchor.page + " · " + where;
    const entry = {
      text: row.title || row.text,
      role,
      level,
      anchor,
      where,
      current,
      state: "observed",
    };
    if (role === "coverHeading") {
      // A Word Title style can also label the ministry, school or department.
      // Only identify a project by role when the source supplies that role.
      if (pdf?.role === "title") entry.projectTitle = true;
      if (coverLabel.test(row.text)) entry.reportLabel = true;
    }
    if (sourceStyle) entry.sourceStyle = { ...sourceStyle };
    titles.push(entry);
    const chapterHeading =
      role === "chapter" ||
      (role === "heading" && (level > 1 || !!row.chapter)) ||
      (role === "section" && level > 1 && !!row.chapter);
    if (
      !chapterHeading ||
      frontMatter.test(row.text) ||
      unmeasured ||
      (pdf && !measured) ||
      !samples.length
    )
      continue;
    // The PDF import measures fonts but e.g. painted underline strokes may
    // be unobservable. Never claim an unmeasured property of the original.
    if (sourceStyle)
      samples = samples.map((run) =>
        Object.fromEntries(
          Object.entries(run).filter(
            ([key]) => !properties.includes(key) || sourceStyle[key] != null,
          ),
        ),
      );
    const peerKey = role + "/" + level;
    if (!peers.has(peerKey)) peers.set(peerKey, []);
    peers.get(peerKey).push(entry);
    candidates.push({ entry, samples, row });
  }
  const bodySize = counted(bodySizes)[0]?.[0];
  const patterns = new Map(
    Array.from(peers, ([key, group]) => [key, peerPattern(group)]),
  );
  for (const { entry, samples, row } of candidates) {
    const match = rules.get(entry.level);
    const advice = !match && hierarchyAdvice(entry, patterns, bodySize);
    if (!match && !advice) continue;
    const target = match ? targetOf(match.rule) : advice.target;
    entry.target = target;
    entry.ruleSource = match
      ? match.guide.title + " · " + match.rule.reference
      : "Be Smart · Cohérence de ce rapport";
    const { changes, observed } = differences(samples, target);
    if (!Object.keys(changes).length) {
      const complete = properties.every(
        (key) =>
          (target[key] == null && !(key === "size" && target.allowedSizes)) ||
          samples.every((s) => s[key] != null),
      );
      if (match && complete) entry.state = "ok";
      continue;
    }
    entry.state = "issue";
    entry.issueId = "titleformat-" + row.i;
    issues.push({
      id: entry.issueId,
      category: "format",
      fix: !!(o.doc && row.p),
      input: false,
      anchor: entry.anchor,
      where: entry.where,
      target: changes,
      ...(target.allowedSizes ? { allowedSizes: target.allowedSizes } : {}),
      ...(match?.guide.url ? { url: match.guide.url } : {}),
      ...issueCopy(entry, observed, changes, target, advice, false),
      en: issueCopy(entry, observed, changes, target, advice, true),
    });
  }
  return { titles, issues, hasGuideRules: rules.size > 0 };
}

export function applyHeadingFormat(o, issue) {
  const p = o.ps?.[issue.anchor?.paragraph];
  if (!p || !issue.fix || !issue.target)
    throw Error("Actualisez le diagnostic du titre avant de le corriger.");
  const samples = wordSamples(formatReader(o, { headingDetails: true })(p));
  for (const run of samples) {
    for (const key of properties) {
      let value = issue.target[key];
      if (value == null || run[key] == null) continue;
      if (key === "size" && issue.allowedSizes)
        value = closest(run.size, issue.allowedSizes);
      if (value === run[key]) continue;
      const rPr = obtain(o.doc, run.r, "rPr", true);
      const baseTag = { size: "sz", bold: "b", italic: "i", underline: "u" }[
        key
      ];
      const tag = run.complex && key !== "underline" ? baseTag + "Cs" : baseTag;
      const prop = obtain(o.doc, rPr, tag);
      const xmlValue =
        key === "size"
          ? String(Math.round(value * 2))
          : key === "underline"
            ? value
              ? "single"
              : "none"
            : value
              ? "1"
              : "0";
      prop.setAttributeNS(W, "w:val", xmlValue);
    }
  }
}
