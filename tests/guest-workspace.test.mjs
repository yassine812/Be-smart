import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GET, POST } from "../app/api/atelier/[action]/route.js";
import { transferEndpoint, sqlClient } from "../server/vercel-platform.js";
import { genericSchool, genericProgram } from "../lib/catalog.js";
import { openOffice } from "../lib/office.js";

test("a guest can correct both formats and export an approved project only in their own workspace", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "be-smart-guest-"));
  process.env.TURSO_DATABASE_URL = "file:" + join(dir, "test.db");
  const db = sqlClient();
  t.after(async () => {
    db.close();
    await rm(dir, { recursive: true, force: true });
  });
  for (const file of [
    "../drizzle/0001_approvals.sql",
    "../scripts/transient-uploads.sql",
  ])
    await db.executeMultiple(
      await readFile(new URL(file, import.meta.url), "utf8"),
    );
  const origin = "http://localhost",
    headers = { "x-be-smart-guest": crypto.randomUUID() },
    other = { "x-be-smart-guest": crypto.randomUUID() };
  const call = (action, fields, session = {}) => {
    const form = new FormData();
    for (const [k, v] of Object.entries({
      section: genericSchool,
      track: genericProgram,
      ...fields,
    }))
      form.set(k, v);
    return POST(
      new Request(origin + "/api/atelier/" + action, {
        method: "POST",
        headers: session,
        body: form,
      }),
      { params: { action } },
    );
  };
  const status = await (
    await GET(new Request(origin + "/api/atelier/status"))
  ).json();
  assert.equal(status.signed, false);
  assert.equal(status.account, null);
  const chat = "guest-project-demo";
  const brief = JSON.stringify({
    subject: "Contrôle des lots",
    student: "Test",
    explanation: "Suivre les lots.",
    method: "Comparer les mesures.",
    implementation: "Collecter les relevés.",
    results: "Relevés disponibles.",
    limits: "Un lot.",
  });
  assert.equal(
    (await call("approve", { kind: "report", chat, brief }, headers)).status,
    200,
  );
  assert.equal(
    (await call("generate", { kind: "report", chat, brief }, other)).status,
    409,
  );
  for (const [kind, ext] of [
    ["report", "docx"],
    ["slides", "pptx"],
  ]) {
    const file = new File(
      [
        await readFile(
          new URL("../public/exemples/exemple." + ext, import.meta.url),
        ),
      ],
      "test." + ext,
    );
    const review = await (await call("inspect", { kind, file })).json();
    const issue = review.issues.find((i) => i.fix && !i.input).id;
    let fields = { file };
    if (kind === "slides") {
      const upload = crypto.randomUUID();
      const url = origin + "/api/transfer?id=" + upload;
      const stride = 512 * 1024;
      for (let i = 0; i * stride < file.size; i++) {
        const sent = await transferEndpoint(
          new Request(url + "&part=" + i, {
            method: "PUT",
            headers,
            body: file.slice(i * stride, (i + 1) * stride),
          }),
        );
        assert.equal(sent.status, 204);
      }
      fields = { upload, uploadSize: String(file.size) };
      assert.equal(
        (await call("fix", { kind, issue, ...fields }, other)).status,
        409,
      );
    }
    const corrected = await call(
      "fix",
      { kind, issue, ...fields },
      kind === "report" ? {} : headers,
    );
    assert.equal(corrected.status, 200);
    const after = await (
      await call("inspect", {
        kind,
        file: new File([await corrected.blob()], file.name),
      })
    ).json();
    assert.ok(!after.issues.some((i) => i.id === issue));
    const generated = await call("generate", { kind, chat, brief }, headers);
    assert.equal(generated.status, 200);
    assert.ok(
      openOffice(
        new Uint8Array(await generated.arrayBuffer()),
        kind,
      ).blocks.some((b) => b.text.includes("Contrôle des lots")),
    );
  }
  assert.equal(
    (await call("web-status", { job: "test" }, headers)).status,
    401,
  );
});
