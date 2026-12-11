import { guestOwner } from "../lib/guest-workspace.js";
import { failure } from "../lib/http-error.js";
import { sqlClient, studentId, requestOrigin } from "./vercel-platform.js";

const chunkBytes = 512 * 1024;
const partLimit = 20;
const validId = (id) => typeof id === "string" && /^[a-f0-9-]{36}$/.test(id);
async function remove(db, student, id) {
  await db.execute({
    sql: "DELETE FROM transient_uploads WHERE student=? AND upload=?",
    args: [student, id],
  });
}
export async function transferEndpoint(req) {
  try {
    const url = new URL(req.url);
    if (
      req.headers.get("origin") &&
      req.headers.get("origin") !== requestOrigin(req)
    )
      throw failure("Origine non autorisée.", 403);
    const student = (await studentId(req)) || (await guestOwner(req));
    if (!student) throw failure("Session de transfert manquante.", 400);
    const id = url.searchParams.get("id"),
      part = Number(url.searchParams.get("part"));
    if (!validId(id)) throw failure("Transfert invalide.");
    const db = sqlClient();
    if (req.method === "DELETE") {
      await remove(db, student, id);
      return new Response(null, { status: 204 });
    }
    if (
      !url.searchParams.has("part") ||
      !Number.isInteger(part) ||
      part < 0 ||
      part >= partLimit
    )
      throw failure("Partie invalide.");
    if (Number(req.headers.get("content-length")) > chunkBytes)
      throw failure("Partie trop volumineuse.", 413);
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (!bytes.length || bytes.length > chunkBytes)
      throw failure("Partie trop volumineuse.", 413);
    const result = await db.batch(
      [
        "DELETE FROM transient_uploads WHERE expires <= unixepoch()",
        {
          sql: "INSERT INTO transient_uploads(student,upload,part,data,expires) SELECT ?,?,?,?,unixepoch()+600 WHERE (SELECT COUNT(*) FROM transient_uploads WHERE student=?) < 60 ON CONFLICT(student,upload,part) DO NOTHING",
          args: [student, id, part, bytes, student],
        },
        {
          sql: "SELECT 1 FROM transient_uploads WHERE student=? AND upload=? AND part=?",
          args: [student, id, part],
        },
      ],
      "write",
    );
    if (!result[2].rows.length)
      throw failure(
        "Trop de transferts en cours. Réessayez dans dix minutes.",
        429,
      );
    return new Response(null, { status: 204 });
  } catch (e) {
    return Response.json(
      { error: e.status ? e.message : "Transfert indisponible. Réessayez." },
      { status: e.status || 503 },
    );
  }
}

export async function attachUpload(form, student, action) {
  const id = form.get("upload");
  if (!id) return;
  if (!validId(id) || !student || !["fix", "transcribe"].includes(action))
    throw failure("Transfert invalide.");
  const size = Number(form.get("uploadSize")),
    count = Math.ceil(size / chunkBytes);
  if (!Number.isSafeInteger(size) || size < 1 || count > partLimit)
    throw failure("Taille de transfert invalide.");
  const db = sqlClient(),
    parts = [];
  for (let part = 0; part < count; part++) {
    const result = await db.execute({
      sql: "SELECT data FROM transient_uploads WHERE student=? AND upload=? AND part=? AND expires>unixepoch()",
      args: [student, id, part],
    });
    const data = result.rows[0]?.data;
    if (data?.byteLength !== Math.min(chunkBytes, size - part * chunkBytes))
      throw failure("Le transfert est incomplet ou a expiré. Réessayez.", 409);
    parts.push(data);
  }
  form.set(
    action === "fix" ? "file" : "audio",
    new Blob(parts, { type: "application/octet-stream" }),
    "document",
  );
  await remove(db, student, id);
}
