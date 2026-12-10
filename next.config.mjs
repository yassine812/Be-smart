export default {
  env: { NEXT_PUBLIC_BE_SMART_VERCEL: "1" },
  serverExternalPackages: [
    "better-auth",
    "@libsql/client",
    "@libsql/kysely-libsql",
  ],
  typescript: { tsconfigPath: "tsconfig.vercel.json" },
};
