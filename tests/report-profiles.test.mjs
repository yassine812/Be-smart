import test from "node:test";
import assert from "node:assert/strict";
import {
  programKey,
  reviewProfileFor,
  profileFor,
  schoolFor,
  matchingGuides,
  schools,
  sources,
} from "../lib/catalog.js";

const zaghouan = "atofu-8241";
function localProfile(subject, degree = "Licence", kind = "report") {
  const program = schoolFor(zaghouan).programs.find(
    (p) => p.degree === degree && p.name.includes(subject),
  );
  assert.ok(program, subject);
  return profileFor(zaghouan, programKey(program), kind);
}
function publicProfile(guideId, resolve = profileFor) {
  for (const school of schools) {
    for (const p of school.programs) {
      const key = programKey(p);
      if (
        matchingGuides(school.id, key, "report").some((g) => g.id === guideId)
      )
        return resolve(school.id, key, "report");
    }
  }
  assert.fail(guideId);
}

test("Zaghouan TI et génie des procédés suivent des plans et des règles distincts", () => {
  const ti = localProfile("Développement des Systèmes");
  const gpr = localProfile("Procédés Chimiques");
  assert.equal(ti.chapterRules.tocMaxLevel.value, 3);
  assert.equal(ti.chapterRules.chapterConclusion.level, "required");
  assert.equal(ti.chapterRules.figureListAutomatic.reference, "p. 4, § 1.5");
  assert.equal(ti.chapterRules.tableListAutomatic.value, true);
  assert.equal(ti.chapterRules.chapterSection.level, "advice");
  assert.equal(ti.chapterRules.chapterSection.reference, "p. 4");
  assert.equal(ti.sections[0].key, "toc");
  assert.deepEqual(
    ti.sections.slice(1, 3).map((r) => r.key),
    ["figures", "tables"],
  );
  assert.equal(
    ti.sections.some((r) => r.key === "thanks"),
    false,
  );
  assert.ok(ti.manual.some((r) => r.action.includes("Scrum")));
  assert.equal(
    localProfile("Multimédia").manual.some((r) => r.action.includes("Scrum")),
    false,
  );
  assert.ok(
    localProfile("Réseaux et Services").manual.some(
      (r) => r.title === "Plan du projet réseaux",
    ),
  );
  assert.deepEqual(
    gpr.sections.slice(2, 5).map((r) => r.key),
    ["tables", "figures", "toc"],
  );
  assert.ok(gpr.sections.find((r) => r.key === "references").reference);
  assert.equal(gpr.chapterRules.tocAutomatic, undefined);
  assert.equal(gpr.chapterRules.chapterIntro, undefined);
  for (const profile of [ti, gpr]) {
    assert.equal(
      profile.sections.filter((r) => r.orderGroup === "abstracts").length,
      profile === ti ? 3 : 0,
    );
    assert.ok(
      profile.sections.every(
        (r) => r.guide.title && r.reference && !r.guide.url,
      ),
    );
    assert.equal(profile.chapterRules.sectionOrder.value, true);
  }
});

test("Le dossier historique SEG est limité à la licence appliquée en administration des affaires", () => {
  const seg = profileFor(
    zaghouan,
    "libre:Licence appliquée en Administration des Affaires",
  );
  assert.equal(seg.chapterRules.tocAlternative.value, "front-summary-end-toc");
  assert.equal(seg.sections[0].key, "thanks");
  assert.equal(
    seg.sections.some((r) => r.key === "figures" || r.key === "tables"),
    false,
  );
  assert.ok(
    seg.manual.some(
      (r) => r.title === "Table des illustrations" && r.level === "advice",
    ),
  );
  assert.equal(seg.format.margins.left, 2);
  assert.equal(seg.format.lineSpacing, undefined);
  assert.equal(localProfile("Management Industriel").workshop, false);
  assert.equal(
    localProfile("Procédés Chimiques", "Mastère Professionnel").workshop,
    false,
  );
  assert.equal(localProfile("Multimédia", "Licence", "slides").workshop, false);
  assert.equal(
    profileFor(
      "libre:Autre établissement",
      "libre:Licence appliquée en Administration des Affaires",
    ).workshop,
    false,
  );
  assert.equal(
    sources.some((g) => g.title.includes("ISET de Zaghouan")),
    false,
  );
});

test("Les options de sommaire et les pages préparatoires suivent le guide public du parcours", () => {
  const mit = publicProfile("mit-licences-report");
  assert.equal(
    mit.chapterRules.tocAlternative.value,
    "front-summary-or-end-toc",
  );
  const esip = publicProfile("esip-gafsa-ingenieur-report");
  assert.equal(
    esip.sections.find((r) => r.title === "Résumé").position,
    "front",
  );
  assert.equal(
    esip.sections.find((r) => r.title === "Remerciements").level,
    "required",
  );
  const isgis = publicProfile("isgis-format-report");
  assert.equal(
    isgis.sections.find((r) => r.title === "Résumé").position,
    "front",
  );
  assert.equal(isgis.chapterRules.chapterIntro.level, "advice");
  assert.ok(isgis.chapterRules.chapterIntro.url.startsWith("https://"));
});

test("Une charte partielle ajoute uniquement les repères de relecture manquants", () => {
  const source = publicProfile("issig-gabes-soins-report");
  const review = publicProfile("issig-gabes-soins-report", reviewProfileFor);
  assert.deepEqual(
    review.sections.slice(0, source.sections.length),
    source.sections,
  );
  assert.deepEqual(
    review.sections.filter((rule) => rule.reviewOnly).map((rule) => rule.title),
    [
      "Introduction générale",
      "Conclusion et perspectives",
      "Références bibliographiques",
    ],
  );
  assert.ok(
    review.sections
      .filter((rule) => rule.reviewOnly)
      .every((rule) => rule.level === "advice" && !rule.guide),
  );
  assert.deepEqual(review.format, source.format);
  assert.deepEqual(review.chapterRules, source.chapterRules);
  const complete = publicProfile("esip-gafsa-ingenieur-report");
  assert.deepEqual(
    publicProfile("esip-gafsa-ingenieur-report", reviewProfileFor),
    complete,
  );
  assert.deepEqual(
    reviewProfileFor("libre:Parcours général", "libre:Projet de fin d’études"),
    profileFor("libre:Parcours général", "libre:Projet de fin d’études"),
  );
});

test("le générateur TI suit la longueur documentée et produit des niveaux Word navigables", async () => {
  const { writingTasks } = await import("../lib/drafting.js");
  const { makeReport } = await import("../lib/export.js");
  const { openOffice, W, tags, attr } = await import("../lib/office.js");
  const key = programKey(
    schoolFor(zaghouan).programs.find((p) =>
      p.name.includes("Développement des Systèmes"),
    ),
  );
  const tasks = writingTasks(zaghouan, key, "report");
  assert.match(
    tasks.find((t) => t.title === "Abstract").instruction,
    /100 à 150/,
  );
  assert.match(
    tasks.find((t) => t.title === "Contexte et besoins").instruction,
    /1\.1/,
  );
  const file = openOffice(
    makeReport(
      {
        subject: "Étude",
        student: "Exemple",
        parts: {
          "Contexte et besoins":
            "Introduction\n1.1 Besoin métier\n1.1.1 Périmètre\nConclusion",
        },
      },
      zaghouan,
      key,
    ),
    "report",
  );
  const styleAt = (text) =>
    attr(
      tags(
        file.ps[file.blocks.findIndex((b) => b.text === text)],
        W,
        "pStyle",
      )[0],
      W,
      "val",
    );
  assert.equal(styleAt("1.1 Besoin métier"), "Heading2");
  assert.equal(styleAt("1.1.1 Périmètre"), "Heading3");
  assert.equal(styleAt("Introduction"), "SubTitle");
});
