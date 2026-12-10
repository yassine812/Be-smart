import { formatReader, deviations, applyFormat } from "./word-format.js";
import { guides, normalize, titleText, oral, tracks } from "./catalog.js";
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
  return block.text.split(/\n/).some((line) => {
    const s = titleText(line);
    return aliases.some(
      (a) =>
        s === normalize(a) ||
        (s.startsWith(normalize(a) + " ") &&
          s.length < normalize(a).length + 32 &&
          !/\d$/.test(s)),
    );
  });
}
function sectionAnchor(blocks, g, index) {
  const r = g.sections[index],
    pattern = (block) => /^chapitre\s+/i.test(block.text);
  const next = blocks.find((b) =>
    g.sections.slice(index + 1).some((s) => matches(b, s.aliases)),
  );
  if (r.position === "front" || /^Introduction/.test(r.title))
    return (
      blocks.find(
        (b) =>
          matches(b, ["Introduction générale", "Introduction"]) || pattern(b),
      ) || next
    );
  return next;
}
export function inspect(o, kind, section, track) {
  const g = guides[section],
    issues = [],
    blocks = o.blocks.filter((b) => b.text.trim());
  if (!blocks.length)
    throw Error(
      "Aucun texte lisible. Pour un scan, effectuez une reconnaissance de texte ou importez le fichier source.",
    );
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
  ) =>
    issues.push({
      id,
      title,
      where,
      observed,
      action,
      source,
      level,
      fix,
      input,
    });
  if (kind === "report") {
    for (const [n, r] of g.sections.entries()) {
      if (blocks.some((b) => matches(b, r.aliases))) continue;
      const front = r.position === "front",
        end = r.position === "end",
        intro = /^Introduction/i.test(r.title);
      const anchor = sectionAnchor(blocks, g, n);
      const where = anchor
        ? "Avant « " + quote(anchor.text.split("\n")[0]) + " »"
        : front || intro
          ? "Après la page de titre"
          : end
            ? "En fin de rapport"
            : "Dans le corps du rapport";
      let fix =
        !!o.doc && (!!fieldFor(r.title) || !!anchor || end || intro || front);
      add(
        "section-" + n,
        r.title,
        where,
        "Aucun intitulé correspondant repéré dans le texte extrait.",
        r.hint,
        "Guide " + section + " · p. " + r.pages,
        "À vérifier",
        fix,
        !fieldFor(r.title),
      );
    }
    const fmt = g.format;
    if (o.doc && !o.pdfPages)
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
            "Guide " + section + " · p. " + fmt.pages,
            "Écart mesuré",
            true,
          );
        }
      });
    if (o.ps && !o.pdfPages) {
      const readFormat = formatReader(o);
      o.ps.forEach((p, i) => {
        const block = o.blocks[i];
        if (block.text.split(/\s+/).length < 16) return;
        const info = readFormat(p);
        if (!info.isBody) return;
        const where = block.loc + " · « " + quote(block.text) + " »",
          source = "Guide " + section + " · p. " + fmt.pages;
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
            fmt.fontLevel === "advice" ? "Conseil" : "Écart mesuré",
            true,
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
          );
      });
    }
    if (section === "TI" && track) {
      const idx = tracks.TI.indexOf(track);
      const rec = [
        ["tests", "validation"],
        ["sprint", "backlog"],
        ["architecture", "topologie"],
      ][idx];
      if (
        rec &&
        !blocks.some((b) => rec.some((s) => normalize(b.text).includes(s)))
      )
        add(
          "track",
          "Contenu du parcours " + track,
          "Chapitres de développement",
          "Les termes attendus pour ce parcours n’ont pas été repérés.",
          [
            "Précisez votre stratégie de tests et les résultats observés.",
            "Décrivez votre backlog, vos sprints et ce que chaque itération a livré.",
            "Présentez la topologie et les choix d’architecture de votre solution.",
          ][idx],
          "Guide TI · p. " + ["12–13", "9–11", "15–18"][idx],
          "Conseil",
          false,
        );
    }
  } else {
    const pages = o.blocks;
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
          ]),
        )
    )
      add(
        "plan",
        "Annoncer le plan",
        "Après la diapositive de titre",
        "Aucun titre de plan repéré sur les premières diapositives.",
        "Insérez une diapositive de plan et reprenez les principaux titres de votre exposé.",
        "ISET Siliana · § 7 (2025)",
        "Conseil externe",
        !!o.slides && pages.length > 1,
      );
    pages.forEach((b, i) => {
      if (!b.text.trim()) return;
      const lines = b.text.split("\n"),
        wc = b.text.trim().split(/\s+/).length;
      if (wc > 65)
        add(
          "dense-" + i,
          "Alléger le texte",
          b.loc + " · « " + quote(lines[0]) + " »",
          wc + " mots sur cette diapositive.",
          "Conservez le titre et saisissez les idées à projeter, une par ligne. Le repère de 65 mots est celui de l’atelier.",
          "ISET Siliana · lisibilité (§ 7)",
          "Conseil",
          !!o.slides && !!replaceableShape(o.slides[i]),
          true,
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
          "ISET Siliana · § 7 (2025)",
          "Conseil externe",
          !!o.slides,
        );
      }
    });
    const all = normalize(pages.map((b) => b.text).join(" "));
    const emphasis =
      section === "GPR"
        ? {
            pattern: /protocole|materiel|methode|mesure/,
            title: "Matériel et méthodes",
            action:
              "Ajoutez votre protocole, les équipements et les conditions de mesure utiles pour comprendre les résultats.",
            pages: "12–13",
          }
        : section === "SEG"
          ? {
              pattern: /mission|analyse|diagnostic|recommandation/,
              title: "Analyse des missions",
              action:
                "Expliquez une mission concrète, votre contribution et la recommandation issue de votre analyse.",
              pages: "7–8",
            }
          : track === tracks.TI[2]
            ? {
                pattern: /architecture|topologie|infrastructure/,
                title: "Architecture de la solution",
                action:
                  "Montrez l’architecture retenue et justifiez le choix qui répond au besoin.",
                pages: "15–17",
              }
            : track === tracks.TI[1]
              ? {
                  pattern: /sprint|backlog|iteration/,
                  title: "Réalisation des sprints",
                  action:
                    "Présentez un sprint, son objectif et l’incrément que vous avez réellement livré.",
                  pages: "9–11",
                }
              : {
                  pattern: /test|validation|conception|architecture/,
                  title: "Conception et validation",
                  action:
                    "Expliquez un choix de conception et le test qui vous a permis de le valider.",
                  pages: "12–13",
                };
    if (!emphasis.pattern.test(all))
      add(
        "discipline",
        emphasis.title,
        "Avant la dernière diapositive",
        "Le texte extrait ne permet pas de repérer cette contribution.",
        emphasis.action,
        "Adaptation à l’oral · guide " + section + " p. " + emphasis.pages,
        "Conseil de filière",
        !!o.slides && pages.length > 1,
        true,
      );
    if (!/resultat|evaluation|validation|bilan|performance/.test(all))
      add(
        "results",
        "Montrer un résultat",
        "Avant la conclusion",
        "Aucun repère textuel de résultat détecté.",
        "Présentez un résultat de votre projet et l’élément qui permet de le vérifier.",
        "MIT Tunis · 2024–2025, p. 27",
        "Conseil externe",
        false,
      );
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
export function applyWord(o, id, input, section) {
  const [action, idx, key] = id.split("-"),
    g = guides[section];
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
  if (action === "font") {
    applyFormat(o, +idx, key, g.format);
    return;
  }
  const r = g.sections[+idx],
    body = tags(o.doc, W, "body")[0],
    ps = o.ps.filter((p) => p.parentNode === body);
  const block = (p) => ({
    text: tags(p, W, "t")
      .map((t) => t.textContent)
      .join(""),
  });
  const anchored = sectionAnchor(
    ps.map((p) => ({ ...block(p), p })),
    g,
    +idx,
  );
  let anchor = anchored?.p;
  if (!anchor && (r.position === "front" || /^Introduction/.test(r.title)))
    anchor =
      ps
        .slice(1)
        .find(
          (p) =>
            tags(p, W, "br").length || tags(p, W, "pageBreakBefore").length,
        ) || ps[1];
  const field = fieldFor(r.title);
  const content =
    wordP(r.title, field ? "TOCHeading" : "Heading1") +
    (field
      ? wField(field, "Actualisez ce champ dans Word pour afficher la liste.")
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
