import { test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import {
  countWords,
  passages,
  analyse,
  classify,
} from "../lib/ai-detection.js";

const models = Object.fromEntries(
  ["fr", "en"].map((lang) => [
    lang,
    JSON.parse(
      readFileSync(
        new URL("../public/detection/" + lang + ".json", import.meta.url),
      ),
    ),
  ]),
);

test("Détection IA · passages complets sans perte de texte ni fin trop courte", () => {
  for (const n of [59, 60, 179, 180, 181, 222, 259, 361, 1472, 3000]) {
    const text = Array.from(
      { length: n },
      (_, i) => "mesure" + i + (i % 17 === 0 ? "." : ""),
    ).join(" ");
    const chunks = passages([{ text }]);
    if (n < 60) assert.deepEqual(chunks, []);
    else {
      assert.equal(chunks.map((p) => p.text).join(" "), text);
      assert.ok(
        chunks.every(
          (p) => countWords(p.text) >= 60 && countWords(p.text) <= 180,
        ),
      );
    }
  }
});

test("Détection IA · les repères de page suivent l’extrait", () => {
  const [part] = analyse(
    [
      { text: "mesure ".repeat(50), loc: "Page 4" },
      { text: "test ".repeat(30), loc: "Page 5" },
    ],
    models,
  );
  assert.equal(part.first, "Page 4");
  assert.equal(part.last, "Page 5");
  assert.equal(part.signal, "unknown");
});

test("Détection IA · langue reconnue indépendamment pour chaque extrait", () => {
  const fr =
    "Pour vérifier la consommation d’eau de cet atelier, nous avons relevé le débit au début et à la fin de chaque période de travail. ";
  const en =
    "We compared the meter readings with the figures from our workshop, and we recorded each observation in the project log. We did not know how much water the machines actually used. To find out, we timed the process and checked whether water was still flowing through the pipe when we turned the supply off. The results were different for each machine and for each day of the week.";
  assert.equal(classify(fr.repeat(4), models).language, "fr");
  assert.equal(classify(en, models).language, "en");
  for (const text of [
    "",
    fr,
    "مرحبا بكم في هذا المشروع ".repeat(40),
    "the ".repeat(100),
  ]) {
    assert.equal(classify(text, models).signal, "unknown");
  }
});

test("Détection IA · les indices sont tirés des mots du texte et ne se chevauchent pas", () => {
  const sample =
    "Il est important de noter que la consommation d’eau dépend de plusieurs facteurs. Il existe plusieurs façons de mesurer le débit dans un atelier. Par exemple, il est possible d’installer un capteur dans une conduite afin de connaître le volume utilisé. En outre, les données peuvent être utilisées pour identifier les fuites et améliorer la gestion de la consommation d’eau dans l’ensemble du bâtiment.";
  const { highlights, signal } = classify(sample, models);
  assert.equal(signal, "strong");
  assert.ok(highlights.length > 0);
  let previous = 0;
  for (const h of highlights) {
    assert.ok(h.start >= previous && h.end > h.start && h.end <= sample.length);
    assert.ok(
      models.fr.weights[
        sample.slice(h.start, h.end).toLowerCase().replace(/[’']/g, " ")
      ] > 0,
    );
    previous = h.end;
  }
});
