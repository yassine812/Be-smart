import test from "node:test";
import assert from "node:assert/strict";
import { standardize, verifyNumbers } from "../lib/translate.js";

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
