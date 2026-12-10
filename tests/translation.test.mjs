import test from "node:test";
import assert from "node:assert/strict";
import { standardize, verifyNumbers } from "../lib/translate.js";

import { prepareWording } from "../lib/languages.js";

test("Les expressions de derja gardent le sens du projet et les identifiants restent littéraux", () => {
  assert.equal(
    prepareWording("خدمت على une API. We used Python 3.", "fr"),
    "j’ai travaillé sur une API. We used Python 3.",
  );
  assert.equal(
    prepareWording("5demna 3la API_V2 mais ma najamtech déployer", "en"),
    "we worked on API_V2 mais I could not déployer",
  );
  assert.equal(
    prepareWording("خدمت على تطبيف pour les commandes", "fr"),
    "j’ai travaillé sur une application pour les commandes",
  );
  assert.equal(prepareWording("تطبيف", "en"), "تطبيف");
  assert.equal(prepareWording("SDK_Najemna; B2B", "fr"), "SDK_Najemna; B2B");
});

test("La préparation du texte conserve les valeurs et explicite les termes de stage", () => {
  const prepared = standardize("قسنا استهلاك ٣٠ لتر في الستاج متاعي.");
  assert.match(prepared, /بقياس/);
  assert.match(prepared, /٣٠/);
  assert.match(prepared, /تدريبي/);
});
test("Une reformulation qui invente un nombre est écartée", () => {
  assert.throws(() =>
    verifyNumbers("عملت تطبيق للطلبة", "Une application pour 10 étudiants."),
  );
  assert.equal(
    verifyNumbers("قسنا ٣٠ لتر", "Nous avons mesuré 30 litres."),
    "Nous avons mesuré 30 litres.",
  );
});
