import { readFile, readdir } from "node:fs/promises";
import { getMigrations } from "better-auth/db/migration";
import { authOptions, sqlClient } from "../server/vercel-platform.js";

if (
  process.argv.includes("--build") &&
  !process.env.TURSO_DATABASE_URL &&
  process.env.VERCEL_ENV !== "production"
)
  process.exit(0);
const db = sqlClient();
const folder = new URL("../drizzle/", import.meta.url);
await db.execute(
  "CREATE TABLE IF NOT EXISTS be_smart_migrations (name TEXT PRIMARY KEY)",
);
for (const filename of (await readdir(folder))
  .filter((n) => n.endsWith(".sql"))
  .sort()) {
  const tx = await db.transaction("write");
  try {
    const seen = await tx.execute({
      sql: "SELECT 1 FROM be_smart_migrations WHERE name=?",
      args: [filename],
    });
    if (!seen.rows.length) {
      const sql = await readFile(new URL(filename, folder), "utf8");
      for (const statement of sql
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean)) {
        await tx.execute(statement);
      }
      await tx.execute({
        sql: "INSERT INTO be_smart_migrations(name) VALUES(?)",
        args: [filename],
      });
    }
    await tx.commit();
  } finally {
    tx.close();
  }
}
await db.executeMultiple(
  await readFile(new URL("./transient-uploads.sql", import.meta.url), "utf8"),
);
const migration = await getMigrations(authOptions());
await migration.runMigrations();
db.close();
