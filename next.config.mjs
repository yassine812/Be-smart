export default {
  env: { NEXT_PUBLIC_BE_SMART_VERCEL: "1" },
  serverExternalPackages: [
    "better-auth",
    "@libsql/client",
    "@libsql/kysely-libsql",
  ],
  webpack(config, { isServer, webpack }) {
    if (!isServer) {
      // Let PptxGenJS resolve its browser shims for Node-prefixed imports.
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(
          /^node:(fs|https)$/,
          (resource) => {
            resource.request = resource.request.slice(5);
          },
        ),
      );
    }
    return config;
  },
  typescript: { tsconfigPath: "tsconfig.vercel.json" },
};
