import { normalize } from "./catalog.js";
import { locationOf } from "./report-structure.js";

// Identify the purpose described by a caption. A picture or software logo
// alone does not establish the content or correctness of a diagram.
const types = [
  ["usecase", /cas d utilisation|use cases?/],
  ["sequence", /diagrammes? (?:de )?sequence|sequence diagrams?/],
  ["classes", /diagrammes? (?:de )?classes?|class diagrams?/],
  [
    "activity",
    /diagrammes? (?:d )?activite|activity diagrams?|organigramme (?:du|de l) (?:algorithme|processus)|grafcet|flowcharts?/,
  ],
  [
    "wiring",
    /cablage|schema (?:electrique|electronique)|wiring|circuit schematic/,
  ],
  [
    "network",
    /topolog(?:ie|y)|architecture (?:du )?reseau|network architecture/,
  ],
  [
    "assembly",
    /croquis|dessin d ensemble|plan d assemblage|assembly drawing|mechanical drawing/,
  ],
  [
    "architecture",
    /synoptique|schema (?:bloc|fonctionnel|de principe)|architecture (?:du systeme|logicielle|materielle)|system architecture|block diagram/,
  ],
];
const checks = {
  wiring: [
    "Identifiez l’alimentation, les signaux et les composants qu’ils relient.",
    "Identify the power supply, signals and components they connect.",
  ],
  assembly: [
    "Expliquez quelle cote, fixation ou contrainte d’assemblage justifie ce choix.",
    "Explain which dimension, mounting point or assembly constraint motivates this choice.",
  ],
  sequence: [
    "Nommez le scénario, les participants et le message qui déclenche l’échange.",
    "Name the scenario, participants and message that starts the exchange.",
  ],
  classes: [
    "Expliquez une association entre classes et la multiplicité retenue.",
    "Explain a class association and the multiplicity you selected.",
  ],
  usecase: [
    "Reliez un acteur, son objectif et le périmètre du système.",
    "Connect an actor and their goal to the system boundary.",
  ],
  activity: [
    "Précisez le déclencheur, les décisions et le résultat attendu.",
    "Identify the trigger, decisions and expected outcome.",
  ],
  network: [
    "Expliquez le rôle des équipements et le trajet d’un flux.",
    "Explain the role of each device and trace a traffic flow.",
  ],
  architecture: [
    "Reliez les blocs à leurs responsabilités et précisez ce qui circule entre eux.",
    "Relate each block to its responsibility and describe what flows between blocks.",
  ],
};
const designHeading =
  /\b(?:conception|system design|software design|detailed design|architectur(?:e|al design)|modelisation)\b/;
const refPattern =
  /\b(?:figures?|figs?)\.?\s*([0-9]+(?:[.\-–][0-9]+)*|[IVXLCDM]+)\b/giu;
const refKey = (s) => s.toLowerCase().replace(/[–-]/g, ".");
export function reviewDesign(map, profile) {
  const issues = [],
    figures = [];
  const rule = profile.chapterRules?.softwareDesignDiagrams;
  const refs = new Set(),
    referencesByRow = new Map();
  for (const row of map.rows) {
    if (!row.inBody || row.tocEntry || row.kind !== "text") continue;
    const inRow = new Set();
    for (const match of row.text.matchAll(refPattern)) {
      const first = refKey(match[1]);
      inRow.add(first);
      const tail = row.text.slice(match.index + match[0].length);
      const group =
        /^(?:(?:\s*(?:,|et|and|&)\s*)(?:\d+(?:[.–-]\d+)*|[ivxlcdm]+)\b)+/i.exec(
          tail,
        );
      if (group)
        for (const m of group[0].matchAll(
          /\b(?:\d+(?:[.–-]\d+)*|[ivxlcdm]+)\b/gi,
        ))
          inRow.add(refKey(m[0]));
      const range = /^\s+(?:à|to|through|–)\s+(\d+)\b/i.exec(tail);
      if (
        range &&
        /^\d+$/.test(first) &&
        Number(range[1]) - Number(first) < 200
      )
        for (let n = Number(first); n <= Number(range[1]); n++)
          inRow.add(String(n));
    }
    if (inRow.size) {
      referencesByRow.set(row.i, inRow);
      for (const number of inRow) refs.add(number);
    }
  }
  const examples = new Set();
  function add(row, key, fr, en, source) {
    issues.push({
      id: "design-" + key + "-" + row.i,
      group: "design",
      category: "structure",
      title: fr[0],
      observed: fr[1],
      action: fr[2],
      anchor: row.anchor,
      where: locationOf(row),
      source: source
        ? source.source + " · " + source.reference
        : "Be Smart · Conseil de relecture technique",
      url: source?.url,
      level: "Conseil",
      fix: false,
      en: { title: en[0], observed: en[1], action: en[2] },
    });
  }
  for (const row of map.captionLists.figures.entries) {
    const type = types.find(([, pattern]) =>
      pattern.test(normalize(row.text)),
    )?.[0];
    const ref = Array.from(row.text.matchAll(refPattern))[0];
    if (!type || !ref) continue;
    figures.push({
      title: row.text,
      type,
      number: ref[1],
      check: checks[type],
      anchor: row.anchor,
      where: locationOf(row),
    });
    const family = (row.chapter?.i ?? "") + "-" + type;
    if (refs.has(refKey(ref[1])) || examples.has(family)) continue;
    examples.add(family);
    const label = "figure " + ref[1];
    add(
      row,
      "reference",
      [
        "Relier la " + label + " à son explication",
        "La légende « " +
          row.text +
          " » est présente. Aucun renvoi explicite à la " +
          label +
          " n’a été repéré dans le texte courant.",
        "Dans le passage qui explique ce schéma, citez la " +
          label +
          ". " +
          checks[type][0],
      ],
      [
        "Refer to figure " + ref[1] + " in the explanation",
        "The caption “" +
          row.text +
          "” is present. No explicit reference to figure " +
          ref[1] +
          " was found in the body text.",
        "Refer to figure " +
          ref[1] +
          " where you explain the diagram. " +
          checks[type][1],
      ],
    );
  }
  // The Zaghouan DSI guide gives two example plans (Scrum and classical).
  // Its classes and interactions guidance belongs to that pathway only.
  const designSections = map.outline.filter((r) =>
    designHeading.test(normalize(r.title)),
  );
  const design = designSections[0];
  if (design && rule) {
    for (const [type, title, english, action, enAction] of [
      [
        "sequence",
        "séquence",
        "sequence",
        "Choisissez un scénario important et montrez, dans l’ordre, les messages échangés entre ses participants.",
        "Choose one significant scenario and show the messages exchanged by its participants in order.",
      ],
      [
        "classes",
        "classes",
        "class",
        "Présentez les classes métier et les associations utiles au projet, avec leurs multiplicités lorsqu’elles sont pertinentes.",
        "Show the domain classes, their associations and relevant multiplicities.",
      ],
    ]) {
      const matches = figures.filter((f) => f.type === type);
      if (matches.length) {
        const included = designSections.some((section) => {
          const until =
            map.outline.find(
              (r) =>
                r.i > section.i &&
                (r.structuralLevel || 1) <= (section.structuralLevel || 1),
            )?.i ?? map.rows.length;
          return matches.some((f) => {
            if (f.anchor.paragraph >= section.i && f.anchor.paragraph < until)
              return true;
            return map.rows
              .slice(section.i, until)
              .some((r) => referencesByRow.get(r.i)?.has(refKey(f.number)));
          });
        });
        if (!included) {
          const fig = matches[0];
          add(
            design,
            "link-" + type,
            [
              "Renvoyer au diagramme de " + title + " en conception",
              "La légende « " +
                fig.title +
                " » figure ailleurs dans le rapport.",
              "Dans la partie conception, renvoyez à la figure " +
                fig.number +
                " lorsque vous expliquez le modèle.",
            ],
            [
              "Reference the " + english + " diagram in design",
              "The caption “" +
                fig.title +
                "” appears elsewhere in the report.",
              "Reference figure " +
                fig.number +
                " in the design discussion where you explain the model.",
            ],
            rule,
          );
        }
        continue;
      }
      add(
        design,
        type,
        [
          "Diagramme de " + title + " à vérifier",
          "Aucune légende de diagramme de " +
            title +
            " repérée dans le rapport. Le plan proposé par le guide DSI aborde ce modèle en conception.",
          "Si le diagramme existe, identifiez-le dans sa légende. Sinon, vérifiez sa pertinence pour votre projet. " +
            action,
        ],
        [
          "Check the " + english + " diagram",
          "No " +
            english +
            " diagram caption was identified. The DSI guide’s example plan covers this model during design.",
          "If the diagram exists, name it in its caption. Otherwise, check its relevance to the project. " +
            enAction,
        ],
        rule,
      );
    }
  }
  if (design && !rule && !figures.length) {
    const technical = normalize(
      map.rows
        .filter((r) => r.inBody && !r.tocEntry && r.text)
        .map((r) => r.text)
        .join(" "),
    );
    const example =
      /cablage|alimentation electrique|carte electronique|moteur pas a pas/.test(
        technical,
      )
        ? ["un schéma de câblage", "a wiring diagram"]
        : /topologie|routage|routing/.test(technical)
          ? ["un schéma de topologie", "a topology diagram"]
          : /logiciel|software|api rest|application web/.test(technical)
            ? [
                "un schéma d’architecture ou de séquence",
                "an architecture or sequence diagram",
              ]
            : null;
    if (example)
      add(
        design,
        "illustration",
        [
          "Illustrer le choix de conception",
          "Aucune légende de schéma technique identifiée pour le projet.",
          "Vérifiez les illustrations de cette partie. Pour expliquer le fonctionnement, vous pouvez légender une figure existante ou ajouter " +
            example[0] +
            ".",
        ],
        [
          "Illustrate the design decision",
          "No technical diagram caption was identified for this project.",
          "Check the illustrations in this section. Caption an existing figure or add " +
            example[1] +
            " to explain the design.",
        ],
      );
  }
  return { issues, figures };
}
