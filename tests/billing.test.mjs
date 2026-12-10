import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { balances, redeem, verifyPayment, checkout } from "../lib/billing.js";

function database() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(
    readFileSync(
      new URL("../drizzle/0000_atelier.sql", import.meta.url),
      "utf8",
    ),
  );
  return {
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      return {
        bind(...values) {
          const numbered = /\?1/.test(sql);
          const parameters = numbered
            ? [Object.fromEntries(values.map((v, i) => [String(i + 1), v]))]
            : values;
          return {
            async first() {
              return statement.get(...parameters);
            },
            async run() {
              return {
                meta: { changes: statement.run(...parameters).changes },
              };
            },
          };
        },
      };
    },
  };
}
test("Un compte reçoit trois utilisations pour chaque format et les exports rejoués sont gratuits", async () => {
  const db = database();
  await Promise.all(
    Array.from({ length: 12 }, () => redeem(db, "etudiant", "report", "copie")),
  );
  assert.deepEqual(await balances(db, "etudiant"), { report: 2, slides: 3 });
  await Promise.all(["b", "c"].map((k) => redeem(db, "etudiant", "report", k)));
  await assert.rejects(
    redeem(db, "etudiant", "report", "d"),
    (e) => e.status === 402,
  );
  await redeem(db, "etudiant", "report", "copie");
  assert.deepEqual(await balances(db, "etudiant"), { report: 0, slides: 3 });
  assert.deepEqual(await balances(db, "autre"), { report: 3, slides: 3 });
});
test("Le paiement reste fermé sans compte marchand ni tarif", async () => {
  await assert.rejects(
    checkout({ DB: database() }, "u", "slides", "https://example.org"),
    (e) => e.status === 503,
  );
});
test("Une notification incomplète ne crédite rien, et une confirmation Konnect est idempotente", async (t) => {
  const db = database();
  await db
    .prepare(
      "INSERT INTO payments(id,student,kind,amount,credits,ref) VALUES (?,?,?,?,?,?)",
    )
    .bind("commande", "u", "slides", 9000, 4, "reference")
    .run();
  let payment = {
    id: "reference",
    orderId: "commande",
    token: "TND",
    reachedAmount: 9000,
    status: "pending",
  };
  t.mock.method(globalThis, "fetch", async () => Response.json({ payment }));
  const env = { DB: db, KONNECT_API_KEY: "test" };
  assert.deepEqual(await verifyPayment(env, "u", "commande"), {
    settled: false,
  });
  await assert.rejects(
    verifyPayment(env, "autre", "commande"),
    (e) => e.status === 404,
  );
  payment = { ...payment, status: "completed", reachedAmount: 3000 };
  await assert.rejects(
    verifyPayment(env, "u", "commande"),
    (e) => e.status === 409,
  );
  assert.deepEqual(await balances(db, "u"), { report: 3, slides: 3 });
  payment.reachedAmount = 9000;
  await Promise.all([
    verifyPayment(env, "u", "commande"),
    verifyPayment(env, "u", "commande"),
  ]);
  assert.deepEqual(await balances(db, "u"), { report: 3, slides: 7 });
});
