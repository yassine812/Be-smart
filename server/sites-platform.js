import { env } from "cloudflare:workers";
export { env };
export const ownAccounts = false;
export const requestOrigin = (req) => new URL(req.url).origin;
export async function studentId(req) {
  return req.headers.get("oai-authenticated-user-id");
}
export async function authEndpoint() {
  return new Response(null, { status: 404 });
}
export const transferEndpoint = authEndpoint;
export async function attachUpload() {}

export async function renderReportFigures(diagrams, form) {
  if (!diagrams?.length) return [];
  const images = JSON.parse(form.get("figureImages") || "[]");
  if (images.length !== diagrams.length)
    throw Error("Relisez les diagrammes avant de générer le rapport.");
  return diagrams.map((d, i) => ({ type: d.type, png: images[i] }));
}
