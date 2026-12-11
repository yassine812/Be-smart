import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { getMigrations } from "better-auth/db/migration";
import {
  authOptions,
  authEndpoint,
  sqlClient,
} from "../server/vercel-platform.js";
import { GET, POST } from "../app/api/atelier/[action]/route.js";
import { genericSchool, genericProgram } from "../lib/catalog.js";
import { openOffice } from "../lib/office.js";
import { textReport, makeDeck } from "../lib/export.js";

test("a student can correct and generate four distinct reports and slide decks", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "be-smart-exports-"));
  const origin = "http://localhost:3000";
  process.env.TURSO_DATABASE_URL = "file:" + join(dir, "test.db");
  process.env.BETTER_AUTH_URL = origin;
  process.env.BETTER_AUTH_SECRET = randomBytes(32).toString("hex");
  const db = sqlClient();
  t.after(async () => {
    db.close();
    await rm(dir, { recursive: true, force: true });
  });
  await (await getMigrations(authOptions())).runMigrations();
  await db.execute(
    await readFile(
      new URL("../drizzle/0001_approvals.sql", import.meta.url),
      "utf8",
    ),
  );

  const signup = await authEndpoint(
    new Request(origin + "/api/auth/sign-up/email", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        origin,
        "x-vercel-forwarded-for": "127.0.0.1",
      },
      body: JSON.stringify({
        name: "Test",
        email: "student@example.test",
        password: randomBytes(18).toString("hex"),
      }),
    }),
  );
  assert.equal(signup.status, 200);
  const cookie = signup.headers
    .getSetCookie()
    .map((item) => item.split(";")[0])
    .join("; ");
  async function call(action, fields) {
    const form = new FormData();
    form.set("section", genericSchool);
    form.set("track", genericProgram);
    for (const [key, value] of Object.entries(fields)) form.set(key, value);
    const response = await POST(
      new Request(origin + "/api/atelier/" + action, {
        method: "POST",
        headers: { origin, cookie },
        body: form,
      }),
      { params: { action } },
    );
    if (!response.ok)
      assert.fail(
        action + " " + response.status + " " + (await response.text()),
      );
    return response;
  }
  const status = await (
    await GET(
      new Request(origin + "/api/atelier/status", { headers: { cookie } }),
    )
  ).json();
  assert.equal(status.signed, true);
  assert.ok(!("balances" in status) && !("offer" in status));
  for (let index = 1; index <= 4; index++) {
    const subject = "Suivi de la qualité du lot " + index,
      chat = "test-student-chat",
      brief = JSON.stringify({
        subject,
        student: "Étudiante de test",
        explanation: "Mesurer la qualité du lot.",
        method: "Comparer les mesures.",
        implementation: "Collecter les mesures.",
        results: "Mesures vérifiées.",
        limits: "Un seul lot.",
      });
    await call("approve", { kind: "report", chat, brief });
    for (const kind of ["report", "slides"]) {
      const generated = await call("generate", { kind, brief, chat });
      assert.ok(
        openOffice(
          new Uint8Array(await generated.arrayBuffer()),
          kind,
        ).blocks.some((b) => b.text.includes(subject)),
      );
      const report = kind === "report";
      const input = report
        ? textReport([subject], genericSchool, genericProgram)
        : await makeDeck(
            [
              { title: subject, body: "Mesures enregistrées." },
              { title: "Résultats", body: "Les relevés sont disponibles." },
            ],
            genericSchool,
          );
      const file = new File(
        [input],
        report ? "rapport.docx" : "presentation.pptx",
      );
      const { issues } = await (await call("inspect", { kind, file })).json();
      const finding = issues.find((i) => i.fix && !i.input);
      assert.ok(finding, kind);
      const fixed = await call("fix", { kind, file, issue: finding.id });
      const output = new File([await fixed.blob()], file.name);
      const checked = await (
        await call("inspect", { kind, file: output })
      ).json();
      assert.ok(!checked.issues.some((i) => i.id === finding.id), finding.id);
    }
  }
});
