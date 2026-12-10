import { cp, mkdir, readdir } from "node:fs/promises";
import { build } from "vite";
import { fileURLToPath } from "node:url";
const local = (path) => fileURLToPath(new URL(path, import.meta.url));
await build({
  configFile: false,
  root: local("../office-frame/"),
  base: "/edition/",
  publicDir: false,
  build: {
    outDir: local("../public/edition/"),
    emptyOutDir: true,
    target: "es2022",
    cssCodeSplit: true,
  },
});

for (const pkg of [
  "@docx-editor.dev/core",
  "@docx-editor.dev/react",
  "@docx-editor.dev/i18n",
  "@docx-editor.dev/fonts",
  "@pptx-editor.dev/core",
  "@pptx-editor.dev/react",
]) {
  const source = local("../node_modules/" + pkg + "/");
  const destination = local("../public/edition/licences/" + pkg + "/");
  await mkdir(destination, { recursive: true });
  for (const name of await readdir(source)) {
    if (/^(license|licence|notice|third.party)/i.test(name))
      await cp(source + name, destination + name, { recursive: true });
  }
}
await cp(
  local("../office-frame/licences/"),
  local("../public/edition/licences/"),
  { recursive: true },
);

// The PDF viewer and importer share PDF.js's version-matched local resources.
for (const dir of ["cmaps", "standard_fonts", "wasm", "iccs"])
  await cp(
    local("../node_modules/pdfjs-dist/" + dir),
    local("../public/edition/pdf/" + dir),
    { recursive: true },
  );
