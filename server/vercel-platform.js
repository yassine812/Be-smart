import { createClient } from "@libsql/client";
import { LibsqlDialect } from "@libsql/kysely-libsql";
import { betterAuth } from "better-auth";

export const ownAccounts = true;
export function requestOrigin(req) {
  const url = new URL(req.url);
  const host = req.headers.get("host") || url.host;
  return (process.env.VERCEL ? "https:" : url.protocol) + "//" + host;
}
let database, auth;
export function sqlClient() {
  if (!database) {
    const url = process.env.TURSO_DATABASE_URL;
    if (!url) throw new Error("TURSO_DATABASE_URL is required");
    database = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  }
  return database;
}

const DB = {
  prepare(sql) {
    return {
      bind(...args) {
        const query = () => sqlClient().execute({ sql, args });
        return {
          first: async () => (await query()).rows[0] ?? null,
          run: async () => ({
            meta: { changes: (await query()).rowsAffected },
          }),
        };
      },
    };
  },
};
export const env = { ...process.env, DB };

export function authOptions() {
  const baseURL =
    process.env.BETTER_AUTH_URL ||
    (process.env.VERCEL_ENV === "production"
      ? process.env.VERCEL_PROJECT_PRODUCTION_URL
      : process.env.VERCEL_URL);
  if (!baseURL || !process.env.BETTER_AUTH_SECRET)
    throw new Error("Be Smart auth configuration missing");
  return {
    appName: "Be Smart",
    baseURL: baseURL.includes("://") ? baseURL : "https://" + baseURL,
    secret: process.env.BETTER_AUTH_SECRET,
    database: {
      dialect: new LibsqlDialect({ client: sqlClient() }),
      type: "sqlite",
    },
    emailAndPassword: { enabled: true, minPasswordLength: 10 },
    rateLimit: { enabled: true, storage: "database" },
    advanced: { ipAddress: { ipAddressHeaders: ["x-vercel-forwarded-for"] } },
  };
}
function accounts() {
  return (auth ??= betterAuth(authOptions()));
}
export async function studentId(req) {
  if (!req.headers.has("cookie")) return null;
  const session = await accounts().api.getSession({ headers: req.headers });
  return session?.user?.id ?? null;
}
export async function authEndpoint(req) {
  return accounts().handler(req);
}
export { transferEndpoint, attachUpload } from "./transfers.js";

export async function renderReportFigures(diagrams) {
  if (!diagrams?.length) return [];
  const { default: sharp } = await import("sharp");
  const { diagramSvg } = await import("../lib/project-figures.js");
  return Promise.all(
    diagrams.map(async (d) => ({
      type: d.type,
      png: (
        await sharp(Buffer.from(diagramSvg(d)), { density: 115 })
          .png({ palette: true })
          .toBuffer()
      ).toString("base64"),
    })),
  );
}
