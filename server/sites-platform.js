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
