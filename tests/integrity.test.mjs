import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { compareSources, searchProbes, words } from "../lib/similarity.js";
import { protect, restore, lightHumanize } from "../lib/humanize.js";
import { webScan } from "../lib/review-services.js";

const blocks = (...items) =>
  items.map((text, i) => ({ text, loc: "Paragraphe " + (i + 1) }));
test("le détecteur localise les passages et compte une fois les mots présents dans deux sources", () => {
  const phrase =
    "les résultats de cette étude confirment les premières observations";
  const text = "Ainsi, " + phrase + " publiées.";
  const r = compareSources(blocks(text), [
    { blocks: blocks("Autre paragraphe.", phrase) },
    { blocks: blocks(phrase.toUpperCase()) },
  ]);
  assert.equal(r.total, 11);
  assert.equal(r.shared, 9);
  assert.equal(r.matches.length, 2);
  assert.equal(r.matches[0].reference, "Paragraphe 2");
  assert.equal(text.slice(r.matches[0].start, r.matches[0].end), phrase);
  assert.equal(
    compareSources(blocks("les résultats de cette étude confirment les"), [
      { blocks: blocks(phrase) },
    ]).shared,
    0,
  );
  assert.equal(
    compareSources(blocks(phrase), [
      {
        blocks: blocks(
          "les résultats de cette",
          "étude confirment les premières observations",
        ),
      },
    ]).shared,
    0,
  );
});
test("une longue répétition, des chevauchements et la vocalisation arabe conservent la couverture exacte", () => {
  const seq =
    "un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize".split(
      " ",
    );
  const s = [seq.slice(0, 10).join(" "), seq.slice(7).join(" ")];
  const r = compareSources(blocks(seq.join(" ")), [{ blocks: blocks(...s) }]);
  assert.equal(r.shared, 16);
  assert.equal(r.matches.length, 2);
  const ar = "تتناول هذه الدراسة نَتائج المشروع بعد قياس مستوى الاستهلاك";
  assert.equal(
    compareSources(blocks(ar), [
      { blocks: blocks(ar.replace("نَتائج", "نتائج")) },
    ]).shared,
    9,
  );
  const lots = "analyse ".repeat(6500);
  assert.equal(
    compareSources(blocks(lots), [{ blocks: blocks(lots) }]).matches.length,
    1,
  );
  assert.ok(searchProbes(blocks(lots, ...s)).length <= 5);
  assert.ok(words("L’étude").length > 0);
});
test("les révisions rapides et génératives conservent valeurs, citations et références", () => {
  const original =
    "Il convient de noter que les résultats atteignent 17,5 % [12]. « Afin de vérifier » (Ben Ali, 2022).";
  assert.equal(
    lightHumanize(original, "report"),
    "Les résultats atteignent 17,5 % [12]. « Afin de vérifier » (Ben Ali, 2022).",
  );
  const p = protect(original);
  assert.equal(restore(p.masked, p.values), original);
  assert.throws(() => restore(p.masked.replace("⟦M0⟧", "21"), p.values));
  assert.throws(() => restore(p.masked + " 24", p.values));
  assert.match(
    lightHumanize("Par conséquent, nous avons vérifié les résultats.", "oral"),
    /^Donc,/,
  );
});
test("la recherche étendue réutilise le rapport de son propriétaire et attend la réponse du prestataire", async (t) => {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(
    readFileSync(
      new URL("../drizzle/0002_web_scans.sql", import.meta.url),
      "utf8",
    ),
  );
  t.after(() => sqlite.close());
  const DB = {
    prepare(sql) {
      const st = sqlite.prepare(sql);
      return {
        bind(...values) {
          return {
            first: async () => st.get(...values),
            run: async () => st.run(...values),
          };
        },
      };
    },
  };
  const env = { DB, QUETEXT_API_KEY: "test" };
  const calls = [];
  let progress = 0.4;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(opts.headers["X-API-Key"], "test");
    calls.push(url);
    return Response.json({
      status: true,
      data:
        opts.method === "POST"
          ? { id: "sample" }
          : url.includes("report-progress")
            ? { progress }
            : {
                status: "completed",
                score: 13,
                matches: [
                  {
                    input_text_match: "texte",
                    source: { url: "https://example.org/article" },
                  },
                ],
              },
    });
  });
  const f = new FormData();
  f.set("text", "un mot de test ".repeat(8));
  const hash = async () => "digest";
  const [x, y] = await Promise.all([
    webScan(env, "A", f, "web-start", hash),
    webScan(env, "A", f, "web-start", hash),
  ]);
  assert.equal(x.job, y.job);
  assert.equal(calls.length, 1);
  f.set("job", x.job);
  await assert.rejects(webScan(env, "B", f, "web-status", hash), /introuvable/);
  assert.equal((await webScan(env, "A", f, "web-status", hash)).progress, 0.4);
  progress = 1;
  const result = await webScan(env, "A", f, "web-status", hash);
  assert.equal(result.score, 13);
  assert.equal(result.matches[0].url, "https://example.org/article");
});
