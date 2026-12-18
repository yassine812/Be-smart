import { FileText, Presentation, ScanText } from "lucide-react";

// The three entry points share the same order, titles and routes across the site.
export const projectModules = [
  {
    id: "report",
    page: "atelier",
    format: "report",
    label: "Rapport",
    icon: FileText,
    theme: "purple",
    description:
      "Importez votre document Word ou PDF. Retrouvez chaque remarque sur la bonne page et appliquez les corrections proposées.",
    action: "Ouvrir un rapport",
  },
  {
    id: "slides",
    page: "atelier",
    format: "slides",
    label: "Présentation",
    icon: Presentation,
    theme: "peach",
    description:
      "Construisez votre diaporama, ajustez le contenu de chaque slide et préparez vos notes pour le jour de la soutenance.",
    action: "Ouvrir une présentation",
  },
  {
    id: "ai",
    page: "detection-ia",
    label: "Détection IA",
    icon: ScanText,
    theme: "mint",
    description:
      "Repérez les passages dont le style ressemble à celui de textes générés par IA. Examinez les indices et leurs limites.",
    action: "Analyser mon texte",
  },
];
