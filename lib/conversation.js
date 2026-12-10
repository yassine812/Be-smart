export const interview = [
  ["subject", "Sujet", "Quel est le sujet de votre PFE ?"],
  [
    "explanation",
    "Problématique",
    "À qui votre projet s’adresse-t-il et quel problème voulez-vous résoudre ?",
  ],
  [
    "method",
    "Démarche",
    "Comment avez-vous abordé le problème ? Expliquez vos méthodes et vos outils.",
  ],
  [
    "implementation",
    "Réalisation",
    "Qu’avez-vous réalisé personnellement pendant ce projet ?",
  ],
  [
    "results",
    "Résultats",
    "Qu’avez-vous obtenu ? Vous pouvez aussi préciser ce qui reste à mesurer.",
  ],
  [
    "limits",
    "Perspectives",
    "Quelle limite avez-vous rencontrée et quelle suite envisagez-vous ?",
  ],
  ["student", "Auteur", "Quel nom doit figurer sur votre document ?"],
];
export function freshChat(chat, previous = {}) {
  return {
    chat,
    facts: { ...previous },
    approvedFields: [],
    current: "subject",
    turns: [],
    proposal: "",
    signature: "",
  };
}
export function approveTurn(c) {
  const approvedFields = [...new Set([...c.approvedFields, c.current])];
  return {
    ...c,
    facts: { ...c.facts, [c.current]: c.proposal.trim() },
    approvedFields,
    turns: [
      ...c.turns,
      { role: "approval", field: c.current, text: c.proposal.trim() },
    ],
    current:
      interview.find(([key]) => !approvedFields.includes(key))?.[0] || "",
    proposal: "",
    signature: "",
  };
}
export function polishFrench(text, field) {
  const s = text.trim().replace(/\s+/g, " ");
  if (field === "student") return s;
  const cleaned = s
    .replace(/^(?:euh[ ,]+|ben[ ,]+|bah[ ,]+)+/i, "")
    .replace(
      /\bj['’]ai fait(?=\s+(?:un|une|les|le|la|des|ces|deux|trois|quatre|cinq)\b)/gi,
      "j’ai réalisé",
    )
    .replace(
      /\bon a fait(?=\s+(?:un|une|les|le|la|des|ces|deux|trois|quatre|cinq)\b)/gi,
      "nous avons réalisé",
    )
    .replace(/\bon a utilisé\b/gi, "nous avons utilisé")
    .replace(/\ble but c['’]est (?:de |d['’])/gi, "l’objectif est de ")
    .replace(/\bdu coup[ ,]+/gi, "ainsi, ")
    .replace(/(?<!il )\by a\b/gi, "il y a")
    .replace(/\bc['’]est pour ça que\b/gi, "c’est pourquoi")
    .replace(/l’objectif est de ([aeiouyàâéèêîôùû])/gi, "l’objectif est d’$1")
    .replace(/ de (un|une|autres?)\b/gi, " d’$1")
    .replace(/\s+([.,!?])/g, "$1");
  const titled =
    field === "subject"
      ? cleaned.replace(
          /^(?:mon sujet (?:de pfe )?(?:est|c['’]est)|(?:mon|le) projet porte sur)\s+/i,
          "",
        )
      : cleaned;
  const result = titled.charAt(0).toLocaleUpperCase("fr") + titled.slice(1);
  return field === "subject" || /[.!?…]$/.test(result) ? result : result + ".";
}
export function needsTranslation(text) {
  return (
    /\p{Script=Arabic}/u.test(text) ||
    /\b(?:[a-z]*[23789][a-z]+|(?:n|k|t)?khdem\w*|nheb\w*|mta3\w*|mte3\w*|bch|bech|besh|barcha|chn\w*|mouch|ena|kifech|famma|ell[iy]|taamel|yekhdem|belha[ck]|elpr[oô]jet)\b/i.test(
      text,
    )
  );
}
