import { A, W, R, attr, tags, part } from "./office.js";
import { normalize } from "./catalog.js";

const vml = "urn:schemas-microsoft-com:vml";
const frontHeading =
  /^(?:(?:chapitre|chapter) (?:[ivxlcdm]+|[0-9]+)\b.*|remerciements|dedicaces?|sommaire|table des matieres|introduction generale|acknowledg(?:e)?ments|table of contents|general introduction)$/;
const institution =
  /\b(?:iset\w*|issig|institut\w*|universit\w*|facult\w*|ecole|school|college|etablissement|minist[èe]re)\b|المعهد|الجامعة|الكلية/;
const logoName = /\b(?:logo\w*|emblem\w*|blason|insigne|seal)\b|شعار/;
const projectCover =
  /projet de fin|rapport de|fin d etudes|final year|graduation project|master.s thesis|memoire|مشروع ختم|مذكرة/;
const coverDetails =
  /departement|encadr|soutenu|presente par|supervis|degree|licence|ingenieur|jury|department|diplome/;
export const isInstitutionLogoLabel = (name) => {
  const label = normalize(name);
  return (
    logoName.test(label) &&
    institution.test(label) &&
    !/entreprise|societe|company|minist[eè]re|ministry|etablissement d accueil/.test(
      label,
    )
  );
};
const merge = (a, b) =>
  a === "identified" || b === "identified"
    ? "identified"
    : a === "possible" || b === "possible"
      ? "possible"
      : "none";

function relationships(o, story = "word/document.xml") {
  const slash = story.lastIndexOf("/");
  const file =
    story.slice(0, slash + 1) + "_rels/" + story.slice(slash + 1) + ".rels";
  return new Map(
    o.files[file]
      ? Array.from(part(o.files, file).documentElement.childNodes)
          .filter(
            (n) =>
              n.nodeType === 1 && n.getAttribute("TargetMode") !== "External",
          )
          .map((n) => [
            n.getAttribute("Id"),
            new URL(
              n.getAttribute("Target"),
              "https://office.local/" + story,
            ).pathname.slice(1),
          ])
      : [],
  );
}
function imageState(el, rels, files) {
  const ns = el.namespaceURI,
    key = el.localName;
  const image =
    (ns === A && key === "blip") || (ns === vml && key === "imagedata");
  if (image) {
    let owner = el;
    while (
      owner.parentNode?.nodeType === 1 &&
      !["inline", "anchor", "shape", "rect", "pict"].includes(owner.localName)
    )
      owner = owner.parentNode;
    const meta = [
      owner,
      el,
      ...Array.from(owner.getElementsByTagName("*")).filter((n) =>
        ["docPr", "cNvPr"].includes(n.localName),
      ),
    ];
    const label = meta
      .flatMap((n) =>
        ["name", "alt", "title", "descr"].map((k) => n.getAttribute(k)),
      )
      .join(" ");
    const rid = attr(el, R, "embed") || attr(el, R, "id");
    const target = rels.get(rid);
    if (!target || !files[target]?.length) return "possible";
    return isInstitutionLogoLabel(label + " " + target.split("/").pop())
      ? "identified"
      : "possible";
  }
  if (
    (ns === A && key === "custGeom") ||
    (ns === vml && (key === "group" || key === "path")) ||
    (ns === vml &&
      key === "shape" &&
      !["#_x0000_t202", "#_x0000_t75"].includes(el.getAttribute("type"))) ||
    key === "wgp" ||
    (key === "graphicData" &&
      !/\/(picture|wordprocessingShape)$/.test(el.getAttribute("uri") || ""))
  )
    return "possible";
  return "none";
}
function firstWordSheet(o) {
  const body = tags(o.doc, W, "body")[0],
    rels = relationships(o);
  let state = "none",
    text = "",
    finished = false;
  function visit(n) {
    if (finished || n.nodeType !== 1) return;
    const w = n.namespaceURI === W,
      k = n.localName;
    if (
      (w && ["del", "moveFrom"].includes(k)) ||
      (n.namespaceURI === vml && k === "shapetype")
    )
      return;
    if (
      w &&
      k === "p" &&
      text.trim() &&
      frontHeading.test(
        normalize(
          tags(n, W, "t")
            .map((t) => t.textContent)
            .join(""),
        ),
      )
    ) {
      finished = true;
      return;
    }
    if (
      w &&
      (k === "lastRenderedPageBreak" ||
        (k === "br" && attr(n, W, "type") === "page") ||
        (k === "pageBreakBefore" &&
          text.trim() &&
          !["0", "false", "off"].includes(attr(n, W, "val"))) ||
        (k === "sectPr" &&
          !["continuous", "nextColumn"].includes(
            attr(tags(n, W, "type")[0], W, "val"),
          )))
    ) {
      finished = true;
      return;
    }
    if (w && k === "t") {
      text += " " + n.textContent;
      return;
    }
    state = merge(state, imageState(n, rels, o.files));
    for (
      let child = n.firstChild;
      child && !finished;
      child = child.nextSibling
    )
      visit(child);
  }
  visit(body);
  const sect = o.sections?.find(
    (s) =>
      s.parentNode?.localName === "body" || s.parentNode?.localName === "pPr",
  );
  if (sect) {
    const enabled = (n) =>
      !!n && !["false", "0", "off"].includes(attr(n, W, "val"));
    const first = enabled(tags(sect, W, "titlePg")[0]);
    const beginsEven =
      attr(tags(sect, W, "pgNumType")[0], W, "start") &&
      Number(attr(tags(sect, W, "pgNumType")[0], W, "start")) % 2 === 0;
    const settings = "word/settings.xml";
    const even =
      beginsEven &&
      o.files[settings] &&
      enabled(tags(part(o.files, settings), W, "evenAndOddHeaders")[0]);
    const variant = first ? "first" : even ? "even" : "default";
    for (const type of ["headerReference", "footerReference"]) {
      const ref = tags(sect, W, type).find(
        (n) => attr(n, W, "type") === variant,
      );
      if (!ref) continue;
      const target = rels.get(attr(ref, R, "id"));
      if (!target || !o.files[target]) {
        state = merge(state, "possible");
        continue;
      }
      const root = part(o.files, target);
      const headerRels = relationships(o, target);
      for (const node of Array.from(root.getElementsByTagName("*")))
        state = merge(state, imageState(node, headerRels, o.files));
    }
  }
  return { state, text };
}

export function coverLogoFinding(o, g, map, converted = false) {
  if (!o.doc || (converted && !o.pdfSource)) return null;
  const pdf = o.pdfSource;
  const evidence = pdf
    ? {
        state: pdf.coverArtwork || "unknown",
        text: map.rows
          .filter((row) => row.pdf?.page === 1)
          .map((row) => row.text)
          .join(" "),
      }
    : firstWordSheet(o);
  const text = normalize(evidence.text);
  const rule = g.manual.find((r) => r.coverLogo === "institution");
  const model = g.guides.find((v) => v.id === "isetbz-ge-modele-2026");
  const scanned =
    pdf &&
    !text &&
    (rule || model) &&
    map.rows.some((r) => r.pdf?.page > 1 && r.text);
  if (
    evidence.state === "identified" ||
    !(
      scanned ||
      projectCover.test(text) ||
      (institution.test(text) && coverDetails.test(text)) ||
      (rule && institution.test(text))
    )
  )
    return null;
  const possible = evidence.state !== "none",
    required = rule?.level === "required";
  const guide = rule?.guide || model;
  const reference = rule?.reference || (model ? "Page de garde, p. 1" : "");
  const observed =
    evidence.state === "unknown"
      ? "La copie importée ne permet pas d’identifier le logo. Vérifiez la première page du PDF original."
      : possible
        ? "Un élément graphique figure sur la couverture. Son identité doit être vérifiée visuellement."
        : "Aucun logo de l’établissement repéré sur la première page.";
  const observedEn =
    evidence.state === "unknown"
      ? "Check the original PDF’s first page to identify the institution logo."
      : possible
        ? "The cover artwork could not be identified as the institution logo."
        : "No institution logo was identified on the first page.";
  const guidance = required
    ? [
        "Le guide de votre filière demande le logo de l’établissement.",
        "Your programme guide requires the institution logo.",
      ]
    : model
      ? [
          "La couverture du modèle de Génie électrique de l’ISET Bizerte présente le nom de l’institut, sans logo visible. Vous pouvez conserver cette présentation.",
          "The ISET Bizerte Electrical Engineering template shows the institute name without a visible logo. You can keep that layout.",
        ]
      : [
          "Vérifiez le modèle de votre filière avant d’ajouter son logo officiel.",
          "Check your programme template before adding the official institution logo.",
        ];
  const action = possible
    ? [
        "Comparez l’image avec le logo officiel avant tout ajout.",
        "Compare the artwork with the official institution logo before adding another image.",
      ]
    : required
      ? [
          "Placez le logo officiel sur la page de garde, à l’emplacement prévu par le guide.",
          "Place the official logo on the cover as shown in the guide.",
        ]
      : ["", ""];
  const source = guide
    ? guide.title + " · " + reference
    : "Be Smart · Relecture de la couverture";
  return {
    id: possible ? "cover-logo-check" : "cover-logo-missing",
    group: "cover",
    category: "format",
    fix: false,
    chooseLogo: !possible && !pdf,
    anchor: { page: 1, region: "cover" },
    where: "Page 1 · Couverture",
    title: possible
      ? "Vérifier le logo de l’établissement"
      : "Logo de l’établissement non repéré",
    observed,
    action: [guidance[0], action[0]].filter(Boolean).join(" "),
    level: required ? "Exigence du guide" : "Conseil",
    source,
    url: guide?.url,
    en: {
      title: possible
        ? "Check the institution logo"
        : "Institution logo not identified",
      observed: observedEn,
      action: [guidance[1], action[1]].filter(Boolean).join(" "),
      where: "Page 1 · Cover",
      level: required ? "Guide requirement" : "Advice",
      source: guide ? source : "Be Smart · Cover review",
    },
  };
}

export function canAddCoverLogo(o) {
  return !o.pdfSource && firstWordSheet(o).state === "none";
}
