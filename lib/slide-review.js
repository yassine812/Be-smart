// Presentation checks operate on projected slides. Speaker notes, hidden slides
// and Word formatting conventions are deliberately outside this comparison.
import { A, P, tags, part } from "./office.js";
import { includeEnglishHeadings } from "./document-language.js";
import { normalize } from "./catalog.js";
const child = (el, ns, name) =>
  Array.from(el?.childNodes || []).find(
    (n) => n.namespaceURI === ns && n.localName === name,
  );
const general = "Conseil général de soutenance";
const words = (s) =>
  s.trim().match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu) || [];
const hidden = (el) => /^(0|false|off)$/i.test(el?.getAttribute("show") || "");
const placeholder = (shape) =>
  tags(shape, P, "ph")[0]?.getAttribute("type") || "";
const skipType = new Set(["ftr", "dt", "sldNum", "hdr"]);
const titleType = new Set(["title", "ctrTitle"]);
const manualRule = (profile, key) =>
  profile.guides.find((g) => g.slideRules?.[key]);
function ruleFor(profile, key) {
  const guide = manualRule(profile, key);
  return (
    guide && { ...guide.slideRules[key], source: guide.title, url: guide.url }
  );
}
export function rangedLabel(range) {
  if (!range) return "";
  const [lo, hi] = range;
  return lo === hi ? String(hi) : lo === 0 ? "≤ " + hi : lo + "–" + hi;
}
function entry(slide, title, observed, action, rule, extra = {}) {
  return {
    title,
    observed,
    action,
    source: rule ? rule.source + " · " + rule.reference : general,
    url: rule?.url || "",
    level: rule?.level === "required" ? "Exigence à vérifier" : "Conseil",
    where:
      "Diapositive " +
      (slide.i + 1) +
      (slide.title ? " · « " + slide.title.slice(0, 85) + " »" : ""),
    anchor: { slide: slide.i },
    category: "projection",
    fix: false,
    input: false,
    ...extra,
  };
}
function relPart(o, path, kind, cache) {
  const key = path + "#" + kind;
  if (cache.has(key)) return cache.get(key);
  let out;
  const rp = path.replace(/\/([^/]+)$/, "/_rels/$1.rels");
  if (o.files[rp]) {
    const rel = Array.from(part(o.files, rp).documentElement.childNodes).find(
      (n) =>
        n.getAttribute?.("Type")?.endsWith("/" + kind) &&
        n.getAttribute("TargetMode") !== "External",
    );
    if (rel) {
      const target = new URL(
        rel.getAttribute("Target"),
        "https://office.local/" + path,
      ).pathname.slice(1);
      if (o.files[target]) out = { path: target, doc: part(o.files, target) };
    }
  }
  cache.set(key, out);
  return out;
}
function numberOnShape(d) {
  return tags(d, P, "sp").some(
    (sp) =>
      placeholder(sp) === "sldNum" ||
      tags(sp, A, "fld").some((f) => f.getAttribute("type") === "slidenum"),
  );
}
function usesNumber(o, slide, cache) {
  if (numberOnShape(slide.doc)) return true;
  if (!o.files || !o.paths?.[slide.i]) return false;
  const layout = relPart(o, o.paths[slide.i], "slideLayout", cache);
  if (!layout || slide.doc.documentElement.getAttribute("showMasterSp") === "0")
    return false;
  const master = relPart(o, layout.path, "slideMaster", cache);
  // A dormant placeholder on a template alone is not proof of a displayed
  // number. Avoid proposing a second footer where inheritance is ambiguous.
  return [layout, master].some((x) => x && numberOnShape(x.doc));
}
function shapesOf(doc) {
  return doc
    ? tags(doc, P, "sp").map((sp, index) => {
        const paragraphs = tags(sp, A, "p");
        const lines = paragraphs
          .map((p) =>
            tags(p, A, "t")
              .map((t) => t.textContent)
              .join(""),
          )
          .filter((s) => s.trim());
        const type = placeholder(sp);
        return { index, sp, type, lines, text: lines.join(" "), paragraphs };
      })
    : [];
}
export function slideTextSizes(shape) {
  return tags(shape, A, "r").flatMap((run) => {
    const txt = tags(run, A, "t")
      .map((t) => t.textContent)
      .join("")
      .trim();
    if (!txt) return [];
    const props = child(run, A, "rPr");
    const inherited = child(child(run.parentNode, A, "pPr"), A, "defRPr");
    const size = Number(
      props?.getAttribute("sz") || inherited?.getAttribute("sz"),
    );
    return size > 0 ? [{ run, props, size: size / 100 }] : [];
  });
}
function titleShape(shapes) {
  return (
    shapes.find((s) => titleType.has(s.type) && s.text) ||
    shapes.find(
      (s) =>
        s.text &&
        !skipType.has(s.type) &&
        !/^(?:\s*\d+\s*|projet de fin d[’' ]études|final-year project|end-of-studies internship defen[cs]e|(?:chapter|chapitre)\s+\d+)$/i.test(
          s.text,
        ),
    )
  );
}
const agenda =
  /^(?:plan(?: de (?:la presentation|l expose|soutenance))?|sommaire|deroule|agenda|outline|presentation outline|table of contents)$/;
const results =
  /\b(resultats?|results?|findings|tests?|testing|evaluation|validation|bilan|performances?|demonstration|demo|realisation|mise en oeuvre|implementation)\b/;
export function reviewSlides(o, g, converted = false) {
  const list = o.blocks.map((block, i) => {
    const doc = o.slides?.[i],
      shapes = shapesOf(doc);
    const lines = block.text
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const coverTitle = titleShape(shapes);
    return {
      i,
      doc,
      shapes,
      lines,
      coverTitle,
      title: coverTitle?.text || lines[0] || "",
      text: block.text,
      visible: !hidden(doc?.documentElement),
    };
  });
  const live = list.filter((s) => s.visible),
    first = live[0],
    last = live.at(-1),
    native = !!o.slides && !converted && !o.pdfPages;
  const review = {
    total: list.length,
    visible: live.length,
    converted: !!converted || !!o.pdfPages,
    scope: g.guides.map((gu) => ({
      title: gu.title,
      url: gu.url,
      year: gu.year,
    })),
    duration: ruleFor(g, "durationMinutes"),
    targetCount: ruleFor(g, "slideCount"),
    outline: live.map((s) => ({ slide: s.i, title: s.title })),
  };
  const issues = [];
  if (!first) return { review, issues };
  const add = (s, id, title, observed, action, rule, extra) =>
    issues.push(entry(s, title, observed, action, rule, { id, ...extra }));
  const range = review.targetCount;
  if (range && (live.length < range.value[0] || live.length > range.value[1]))
    add(
      first,
      "slidecount",
      "Ajuster le nombre de diapositives",
      live.length + " diapositives visibles.",
      "Le guide indique " +
        rangedLabel(range.value) +
        " diapositives. Rééquilibrez la durée de chaque partie.",
      range,
      { category: "story" },
    );
  const readable = live.some((s) => s.text.trim()),
    haveUnknown = live.some((s) => !s.text.trim());
  if (!readable)
    return {
      review,
      issues: [
        ...issues,
        entry(
          first,
          "Vérifier le support visuellement",
          "Aucun texte de diapositive exploitable.",
          "Parcourez les visuels et vérifiez le déroulé dans PowerPoint.",
          null,
          { id: "visual", category: "projection" },
        ),
      ],
    };
  if (
    !haveUnknown &&
    !live.slice(0, 4).some((s) => agenda.test(normalize(s.title)))
  )
    add(
      first,
      "plan",
      "Annoncer le plan",
      "Aucun titre de plan repéré sur les premières diapositives.",
      "Insérez un plan près du début du support, avec les principaux titres de votre exposé.",
      ruleFor(g, "agenda"),
      {
        category: "story",
        fix: !!o.slides && live.length > 1 && first.i === 0,
        afterAnchor: { slide: 1 },
      },
    );
  const cache = new Map();
  const densityGuide = g.guides.find((x) => x.slideWords);
  const maxWords = densityGuide?.slideWords?.max || 65;
  const usedSections = new Set();
  const guideNumbers = ruleFor(g, "slideNumbers");
  for (const [pos, s] of live.entries()) {
    const text = s.text.trim();
    if (!text) {
      add(
        s,
        "visual-" + s.i,
        "Vérifier le support visuellement",
        "Aucun texte de diapositive exploitable.",
        "Parcourez les visuels et vérifiez le déroulé dans PowerPoint.",
        null,
      );
      continue;
    }
    for (const [idx, section] of g.sections.entries()) {
      if (
        includeEnglishHeadings(section.aliases).some(
          (alias) => normalize(s.title) === normalize(alias),
        )
      )
        usedSections.add(idx);
    }
    const count = words(text).length;
    if (count > maxWords) {
      const body = s.shapes
        .filter(
          (sh) =>
            !skipType.has(sh.type) &&
            !titleType.has(sh.type) &&
            sh !== s.coverTitle,
        )
        .sort((a, b) => b.text.length - a.text.length)[0];
      add(
        s,
        "dense-" + s.i,
        "Alléger le texte",
        count + " mots sur cette diapositive.",
        densityGuide
          ? "Ramenez la diapositive à " + maxWords + " mots, titre compris."
          : "Gardez l’idée et la preuve à l’écran. Placez les explications dans vos notes. Le repère de l’atelier est de " +
              maxWords +
              " mots.",
        densityGuide && {
          ...densityGuide.slideWords,
          source: densityGuide.title,
          url: densityGuide.url,
          level: "advice",
        },
        {
          fix:
            !!body &&
            body.text.length > 70 &&
            !["hlinkClick", "fld", "hlinkMouseOver"].some(
              (name) => tags(body.sp, A, name).length,
            ),
          input: true,
          original: body?.lines.join("\n"),
          shape: body?.index,
        },
      );
    }
    if (pos === 0) continue;
    if (
      native &&
      guideNumbers &&
      !s.lines.some((l) =>
        /^\s*(?:(?:diapo(?:sitive)?|slide)\s*)?\d+(?:\s*\/\s*\d+)?\s*$/i.test(
          l,
        ),
      ) &&
      !usesNumber(o, s, cache)
    ) {
      add(
        s,
        "number-" + s.i,
        "Vérifier le numéro de diapositive",
        "Aucun numéro détecté sur la diapositive ou dans son masque.",
        "Ajouter le numéro " + (s.i + 1) + " en pied de diapositive.",
        guideNumbers,
        { fix: true },
      );
    }
    if (!native) continue;
    const bulletRule = ruleFor(g, "maxBullets");
    const bullets = s.shapes.reduce(
      (n, sh) =>
        n +
        sh.paragraphs.filter((p) =>
          ["buChar", "buAutoNum", "buBlip"].some(
            (tag) => tags(p, A, tag).length,
          ),
        ).length,
      0,
    );
    if (bulletRule && bullets > bulletRule.value)
      add(
        s,
        "bullets-" + s.i,
        "Réduire le nombre de puces",
        bullets + " puces explicites sur cette diapositive.",
        "Le guide indique " +
          bulletRule.value +
          " puces au maximum. Regroupez les idées liées et développez-les à l’oral.",
        bulletRule,
      );
    for (const role of ["title", "body"]) {
      const fontRule = ruleFor(
        g,
        role === "title" ? "minTitlePt" : "minBodyPt",
      );
      if (!fontRule && role === "title") continue;
      const minimum = fontRule?.value || 16;
      const candidates = s.shapes.filter(
        (sh) =>
          !skipType.has(sh.type) &&
          (role === "title"
            ? sh === s.coverTitle
            : sh !== s.coverTitle && (fontRule || words(sh.text).length >= 5)),
      );
      let target = null;
      for (const sh of candidates) {
        const small = slideTextSizes(sh.sp).filter((r) => r.size < minimum);
        if (!small.length) continue;
        const lowest = Math.min(...small.map((t) => t.size));
        if (!target || lowest < target.lowest) target = { sh, lowest };
      }
      if (target) {
        const { sh, lowest } = target;
        add(
          s,
          "projectfont-" + s.i + "-" + sh.index,
          "Agrandir " + (role === "title" ? "le titre" : "le texte projeté"),
          lowest + " pt dans « " + sh.text.slice(0, 90) + " ».",
          "Porter les fragments concernés de cette zone à " +
            minimum +
            " pt, puis vérifier que le texte tient dans le cadre.",
          fontRule,
          {
            fix: true,
            minPt: minimum,
            original: sh.text,
            englishTitle:
              role === "title"
                ? "Enlarge the title"
                : "Enlarge the projected text",
            englishObserved: lowest + " pt in “" + sh.text.slice(0, 90) + "”.",
            englishAction:
              "Raise the smaller text runs in this box to " +
              minimum +
              " pt, then check that the text fits.",
          },
        );
      }
    }
  }
  if (!haveUnknown) {
    for (const [idx, section] of g.sections.entries()) {
      if (usedSections.has(idx)) continue;
      add(
        last,
        "discipline-" + idx,
        section.title,
        "Aucun titre correspondant repéré dans les diapositives.",
        section.hint,
        {
          source: section.guide.title,
          reference: section.reference,
          url: section.guide.url,
          level: section.level,
        },
        {
          category: "story",
          fix: live.length > 1 && last.i === list.length - 1,
          afterAnchor: { slide: last.i },
          input: true,
        },
      );
    }
    if (!live.slice(1).some((s) => results.test(normalize(s.title))))
      add(
        last,
        "results",
        "Montrer un résultat",
        "Aucun titre de diapositive n’annonce explicitement une démonstration ou un résultat.",
        "Vérifiez où vous montrez une preuve du travail réalisé. Un résultat peut déjà figurer dans une illustration.",
        null,
        { category: "story" },
      );
  }
  return { review, issues };
}
