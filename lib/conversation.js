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
export function approveTurn(c, questions = interview) {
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
      questions.find(([key]) => !approvedFields.includes(key))?.[0] || "",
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

export const interviewEnglish = [
  ["subject", "Topic", "What is the topic of your final-year project?"],
  [
    "explanation",
    "Problem",
    "Who is the project for, and what problem are you addressing?",
  ],
  [
    "method",
    "Method",
    "How did you approach the problem? Describe your methods and tools.",
  ],
  [
    "implementation",
    "Implementation",
    "What did you personally build or carry out?",
  ],
  [
    "results",
    "Results",
    "What results did you obtain? What still needs to be measured?",
  ],
  [
    "limits",
    "Next steps",
    "What limitations did you encounter, and what would you do next?",
  ],
  ["student", "Author", "What name should appear on your document?"],
];
export function polishEnglish(text, field) {
  if (field === "student") return text.trim();
  let s = text
    .trim()
    .replace(/\s+/g, " ")
    .replace(/^(?:(?:um|uh)[, ]+)+/i, "")
    .replace(/\bin order to\b/gi, "to")
    .replace(/\bdue to the fact that\b/gi, "because")
    .replace(/\bwe've\b/gi, "we have")
    .replace(/\bI've\b/gi, "I have")
    .replace(/\bi\b/g, "I");
  if (field === "subject")
    s = s.replace(
      /^(?:my (?:final.year )?project (?:is about|focuses on)|my topic is)\s+/i,
      "",
    );
  s = s.charAt(0).toUpperCase() + s.slice(1);
  return s && field !== "subject" && !/[.!?…]$/.test(s) ? s + "." : s;
}
// Route the whole utterance to the multilingual rewriter when it contains
// evidence of code switching. A saved dictation locale is never evidence.
export function inputLanguage(notes, target = "fr") {
  const prose = notes
    .normalize("NFKC")
    .replace(/(\b(?:chapter|chapitre)\s+)[ivxlcdm]+\b/gi, "$1")
    .replace(/\b(?:[23]d|b2[bc]|p2p|m2m|h2o|[a-z]+\d+[a-z]?\d+)\b/gi, "");
  const arabic = /\p{Script=Arabic}/u.test(prose);
  const latin = /\p{Script=Latin}/u.test(prose);
  const arabizi = needsTranslation(prose.replace(/\p{Script=Arabic}/gu, ""));
  const english =
    /\b(?:i|we|our|the|this|that|with|using|used|built|tested|developed|students|my|we're|and|it's|to|for|are|have|is|chapter|rename|move)\b/i.test(
      prose,
    );
  const french =
    /(?:\b(?:les?|la|des?|du|je|nous|mon|ma|avec|pour|dans|une?|est|j['’]ai|et|sur|chez|sont|chapitre|renomme|projet)\b|étudiant)/i.test(
      prose,
    );
  if (
    (arabic && latin) ||
    (arabizi && (english || french)) ||
    (english && french)
  )
    return "mixed";
  if (arabic) return "ar";
  if (arabizi) return "arabizi";
  if (english) return "en";
  if (french) return "fr";
  return target;
}
