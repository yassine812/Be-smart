import { validSelection, schoolName } from "../../../lib/catalog.js";
import { facultyLogo } from "../../../lib/report-media.js";
export const runtime = "nodejs";
const headers = {
  "User-Agent": "BeSmartPFE/1.0 (https://besmart-one.vercel.app)",
};
async function json(url, params) {
  const r = await fetch(url + "?" + new URLSearchParams(params), {
    headers,
    signal: AbortSignal.timeout(5000),
    next: { revalidate: 86400 },
  });
  if (!r.ok) throw Error("Source indisponible");
  return r.json();
}
async function topicWorks(topic) {
  const result = await json("https://api.crossref.org/works", {
    "query.bibliographic": topic,
    rows: "3",
    select: "title,DOI,published",
  });
  return (result.message?.items || [])
    .filter((w) => w.title?.length && /^10\.\d+\//.test(w.DOI))
    .map((w) => ({
      title: w.title[0].replace(/<[^>]+>/g, "").slice(0, 240),
      url: "https://doi.org/" + w.DOI,
      year: w.published?.["date-parts"]?.[0]?.[0] || "",
    }));
}
async function logoFor(section) {
  if (facultyLogo(section)) return null;
  const name = schoolName(section),
    base = "https://www.wikidata.org/w/api.php";
  const found = await json(base, {
    action: "wbsearchentities",
    search: name.split(" / ")[0],
    language: "fr",
    format: "json",
    limit: 3,
  });
  const norm = (t) =>
    t
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/[^\p{L}\d]+/gu, " ")
      .trim();
  const candidate = found.search?.find((x) =>
    [x.label, x.match?.text].some(
      (l) => l && norm(name).includes(norm(l)) && norm(l).length > 10,
    ),
  );
  if (!candidate) return null;
  const entity = await json(base, {
    action: "wbgetentities",
    ids: candidate.id,
    props: "claims",
    format: "json",
  });
  const file = entity.entities?.[candidate.id]?.claims?.P154?.find(
    (c) => c.rank !== "deprecated",
  )?.mainsnak?.datavalue?.value;
  if (typeof file !== "string") return null;
  const wiki = await json("https://commons.wikimedia.org/w/api.php", {
    action: "query",
    format: "json",
    formatversion: 2,
    titles: "File:" + file,
    prop: "imageinfo",
    iiprop: "url",
    iiurlwidth: 500,
  });
  const info = wiki.query?.pages?.[0]?.imageinfo?.[0];
  if (!info?.thumburl?.startsWith("https://upload.wikimedia.org/")) return null;
  return {
    image: info.thumburl,
    source: info.descriptionurl,
    title: candidate.label,
  };
}
export async function POST(req) {
  const { subject, section, track } = await req.json();
  if (
    typeof subject !== "string" ||
    subject.length > 900 ||
    !subject.trim() ||
    !validSelection(section, track)
  )
    return Response.json({ error: "Projet incomplet" }, { status: 400 });
  const [works, logo] = await Promise.allSettled([
    topicWorks(subject),
    logoFor(section),
  ]);
  return Response.json({
    works: works.value || [],
    topicUnavailable: works.status === "rejected",
    logo: logo.value || null,
  });
}
