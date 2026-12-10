import { researchCompany } from "../../../server/company-research.js";
export const runtime = "nodejs";
export async function POST(req) {
  try {
    const { name, site, language } = await req.json();
    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 200 ||
      (site && (typeof site !== "string" || site.length > 1000))
    )
      return Response.json(
        { error: "Nom ou adresse invalide." },
        { status: 400 },
      );
    return Response.json({
      results: await researchCompany(name.trim(), site, language),
    });
  } catch (err) {
    return Response.json(
      {
        error:
          err.message?.includes("société") ||
          err.message?.includes("adresse") ||
          err.message?.includes("description")
            ? err.message
            : "Recherche indisponible. Vous pouvez préciser le site officiel ou continuer avec vos notes.",
      },
      { status: 422 },
    );
  }
}
