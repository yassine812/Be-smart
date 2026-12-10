import { documentHeading } from "../lib/document-language";
import { interfaceText } from "../lib/interface-copy";

const labels = {
  "Taille du titre": "Heading size",
  "Vérifier la forme du numéro de chapitre":
    "Check the chapter numbering format",
  "Vérifier la longueur du résumé": "Check the abstract length",
  "Vérifier le titre du tableau": "Check the table caption",
  "Vérifier la légende de la figure": "Check the figure caption",
  "Alignement du paragraphe": "Paragraph alignment",
  "Le corps de ce paragraphe n’est pas justifié.":
    "This body paragraph is not justified.",
  "Justifier ce paragraphe entre les deux marges.":
    "Justify this paragraph between the margins.",
  "Liste des figures automatique": "Automatic list of figures",
  "Liste des tableaux automatique": "Automatic list of tables",
  "Insérez le champ de liste sous le titre, puis actualisez ses entrées dans Word.":
    "Insert the list field under the heading and update its entries in Word.",
  "Après la couverture · emplacement à confirmer dans Word":
    "After the cover · confirm the insertion point in Word",
  "Table des matières automatique": "Automatic table of contents",
  "Identifier les chapitres du rapport": "Identify the report chapters",
  "Vérifier la numérotation du chapitre": "Check the chapter number",
  "Relier ce chapitre au plan Word": "Include this chapter in the Word outline",
  "Vérifier l’introduction": "Check the chapter introduction",
  "Vérifier la conclusion du chapitre": "Check the chapter conclusion",
  "Numérotation de l’intertitre": "Subheading numbering",
  "Séparer les chapitres dans Word": "Separate the chapters in Word",
  "Vérifier le niveau de ce sous-titre": "Check the subheading level",
  "Limiter les niveaux du sommaire": "Limit the depth of the table of contents",
  "Alléger la formulation": "Simplify the wording",
  "Clarifier une phrase longue": "Clarify a long sentence",
  "Taille du texte": "Text size",
  "Police du texte": "Font family",
  "Interligne du paragraphe": "Paragraph line spacing",
  "Conseil de lecture de l’atelier": "Be Smart editorial guidance",
  "Conseil général de rédaction": "General writing guidance",
  "Repère de mise en forme de l’atelier pour ce parcours":
    "Be Smart formatting guidance for this programme",
  "Aucun titre de cette rubrique repéré dans le corps du rapport.":
    "No matching heading was found in the body of the report.",
  "Le titre est présent. Aucun champ Word de table des matières n’a été repéré.":
    "The heading is present. No Word table-of-contents field was found.",
  "Le titre est présent sans champ Word de table des matières.":
    "The heading is present without a Word table-of-contents field.",
  "Vérifiez les entrées existantes et leurs renvois, puis remplacez la liste manuelle par une table automatique dans Word.":
    "Check the existing entries and their references, then replace the manual list with an automatic table of contents in Word.",
  "Insérez un champ de table sous ce titre, puis actualisez-le dans Word.":
    "Insert a table-of-contents field below this heading, then update it in Word.",
  "Aucun chapitre numéroté ou titre principal de chapitre reconnu.":
    "No numbered chapter or main chapter heading was recognised.",
  "Vérifiez les limites des chapitres. Donnez à chaque titre principal un style Word de niveau 1.":
    "Check where each chapter begins and ends. Apply a level-one Word heading style to each chapter title.",
  "Vérifiez qu’un chapitre n’a pas été omis ou dupliqué, puis alignez la numérotation du titre et du sommaire.":
    "Check for a missing or duplicated chapter, then make the numbers in the headings and contents match.",
  "Définir le niveau de plan 1 sur ce paragraphe pour le rendre repérable dans le volet Navigation et dans un sommaire utilisant les niveaux de plan.":
    "Set this paragraph to outline level 1 so it appears in the Navigation pane and in a table of contents built from outline levels.",
  "Relisez l’ouverture du chapitre. Si le passage manque, ajoutez l’objectif et le déroulement du chapitre.":
    "Read the opening of the chapter. If it lacks an introduction, state its aim and outline what follows.",
  "Relisez les derniers paragraphes du chapitre. Si le passage manque, ajoutez un bilan de ce chapitre et la transition vers la suite.":
    "Read the last paragraphs. If they lack a conclusion, summarise the chapter and add a transition to what follows.",
  "Retirez son numéro tout en conservant le texte et son rôle de titre.":
    "Remove the number while keeping the text and its heading level.",
  "Aucun changement de section Word repéré à l’ouverture de ce chapitre.":
    "No Word section break was found at the start of this chapter.",
  "Vérifiez le début du chapitre. Pour changer ses en-têtes ou sa pagination indépendamment, insérez un saut de section avant son titre.":
    "Check the chapter opening. To set its headers or page numbering independently, insert a section break before the title.",
  "Rattachez ce titre à sa section parente ou corrigez son niveau dans Word.":
    "Place this heading under its parent section or adjust its level in Word.",
  "Ce paragraphe contient une tournure qui peut être simplifiée.":
    "This paragraph uses wording that can be simplified.",
  "Comparez les deux versions. Vous pouvez modifier la proposition avant de l’appliquer.":
    "Compare both versions. You can edit the suggestion before applying it.",
  "Distinguez l’idée principale de son explication, puis choisissez où couper la phrase.":
    "Identify the main idea and its explanation, then decide where to split the sentence.",
  "Présentez le contexte, le besoin et l’objectif du projet.":
    "Introduce the context, the need and the aim of the project.",
  "Reliez les résultats à l’objectif, puis indiquez une limite ou une perspective.":
    "Connect the results to the aim of the project, then discuss a limitation or propose further work.",
  "Rassemblez les références effectivement consultées.":
    "List the references you actually consulted.",
  "Insérez une table des matières et actualisez-la dans Word.":
    "Insert a table of contents and update it in Word.",
  "Dans le rapport": "In the report",
};
const sides = {
  gauche: "left",
  droite: "right",
  haute: "top",
  basse: "bottom",
  "de reliure": "gutter",
};
const patterns = [
  [
    /^(.+) · ordre des rubriques$/,
    (_, s) => documentHeading(s, "en") + " · section order",
  ],
  [
    /^Cette rubrique précède « (.+) » dans le document\.$/,
    "This section appears before “$1” in the document.",
  ],
  [
    /^Placez « (.+) » après « (.+) », en déplaçant aussi son contenu\.$/,
    "Move “$1” and its contents after “$2”.",
  ],
  [/^« (.+) » est suivi de « (.+) »\.$/, "“$1” is followed by “$2”."],
  [
    /^Le titre « (.+) » ne porte pas de niveau de plan Word\.$/,
    "“$1” has no Word outline level.",
  ],
  [
    /^Aucun intertitre « (.+) » repéré dans « (.+) »\.$/,
    "No subheading reading “$1” was found in “$2”.",
  ],
  [
    /^L’intertitre de (introduction|conclusion) du chapitre porte une numérotation\.$/,
    "The chapter $1 subheading is numbered.",
  ],
  [
    /^Le plan passe du niveau (\d+) au niveau (\d+)\.$/,
    "The outline jumps from level $1 to level $2.",
  ],
  [
    /^Le champ Word inclut les titres jusqu’au niveau (\d+)\.$/,
    "The Word field includes headings down to level $1.",
  ],
  [
    /^Dans les paramètres du sommaire, affichez au maximum (\d+) niveaux\.$/,
    "Set the table of contents to show at most $1 levels.",
  ],
  [
    /^Une phrase de ce paragraphe compte (\d+) mots\.$/,
    "One sentence in this paragraph contains $1 words.",
  ],
  [
    /^Marge (gauche|droite|haute|basse|de reliure)$/,
    (_, s) => sides[s][0].toUpperCase() + sides[s].slice(1) + " margin",
  ],
  [
    /^Régler la marge (gauche|droite|haute|basse|de reliure) à ([\d,]+) cm\.$/,
    (_, s, n) =>
      "Set the " + sides[s] + " margin to " + n.replace(",", ".") + " cm.",
  ],
  [
    /^Valeur mesurée · ([\d,]+) cm$/,
    (_, n) => "Measured value · " + n.replace(",", ".") + " cm",
  ],
  [
    /^Valeur effective dans le texte · (.+)$/,
    "Effective value in the text · $1",
  ],
  [
    /^Passer les fragments concernés à ([\d.]+) pt\.$/,
    "Set the affected text to $1 pt.",
  ],
  [
    /^Appliquer (.+) aux fragments concernés\.$/,
    "Apply $1 to the affected text.",
  ],
  [/^Interligne actuel · (.+)$/, "Current line spacing · $1"],
  [
    /^Appliquer l’interligne ([\d,]+) dans ce paragraphe\.$/,
    (_, n) =>
      "Apply " + n.replace(",", ".") + " line spacing to this paragraph.",
  ],
];
const fallback = interfaceText("en");

export function reportEnglish(value) {
  if (!value) return value;
  if (labels[value]) return labels[value];
  for (const [pattern, replacement] of patterns) {
    if (pattern.test(value)) return value.replace(pattern, replacement);
  }
  return fallback(value);
}

// The location can contain a chapter name or a verbatim excerpt in any language.
export function reportLocation(value, english) {
  if (!english || !value) return value;
  return reportEnglish(value)
    .split(/(«[\s\S]*?»)/)
    .map((part, i) =>
      i % 2
        ? part
        : part
            .replace(/^Avant (?=«|$)/, "Before ")
            .replace(/^Après (?=«|$)/, "After ")
            .replace(/(^| · )Paragraphe (\d+)/g, "$1Paragraph $2")
            .replace(/(^| · )Section Word (\d+)/g, "$1Word section $2"),
    )
    .join("");
}
