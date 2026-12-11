import { failure } from "./http-error.js";
const wikiAgent =
  "BeSmartPFE/1.0 (https://marsa-atelier-pfe-tn.tuftedgrackle1.chatgpt.site)";
export async function wikipedia(form) {
  const lang = String(form.get("lang")),
    title = form.get("title"),
    probe = form.get("probe");
  if (!["fr", "ar", "en"].includes(lang)) throw failure("Langue inconnue.");
  const base = "https://" + lang + ".wikipedia.org";
  let url;
  if (probe && typeof probe === "string" && probe.length <= 320) {
    const q = new URLSearchParams({
      action: "query",
      list: "search",
      srsearch: '"' + probe.replace(/["«»]/g, " ") + '"',
      srlimit: "2",
      srprop: "",
      format: "json",
    });
    url = base + "/w/api.php?" + q;
  } else if (
    typeof title === "string" &&
    title.length > 0 &&
    title.length < 300 &&
    !/^[.]{1,2}$/.test(title)
  ) {
    url =
      base +
      "/w/rest.php/v1/page/" +
      encodeURIComponent(title.replaceAll(" ", "_")) +
      "/html";
  } else throw failure("Recherche invalide.");
  const r = await fetch(url, {
    headers: { "User-Agent": wikiAgent },
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw failure("Wikipédia est momentanément indisponible.", 503);
  if (probe) {
    const data = await r.json();
    if (!Array.isArray(data.query?.search))
      throw failure("Recherche indisponible.", 503);
    return { titles: data.query.search.map((s) => s.title) };
  }
  // Only plain text is returned. The upstream article is never embedded as HTML.
  const paragraphs = [];
  let buffer = "",
    n = 0,
    skipping = 0;
  const parsed = new HTMLRewriter()
    .on("p", {
      element(el) {
        buffer = "";
        el.onEndTag(() => {
          const t = buffer.trim();
          if (t && n < 160000) {
            paragraphs.push(t);
            n += t.length;
          }
        });
      },
      text(node) {
        if (!skipping && n < 160000) buffer += node.text;
      },
    })
    .on("p sup,p style,p script", {
      element(el) {
        skipping++;
        el.onEndTag(() => {
          skipping--;
        });
      },
    })
    .transform(r);
  await parsed.arrayBuffer();
  if (!paragraphs.length) throw failure("Aucun paragraphe consultable.", 422);
  return {
    paragraphs,
    name: title,
    url: base + "/wiki/" + encodeURIComponent(title.replaceAll(" ", "_")),
    partial: n >= 160000,
  };
}
async function quetext(env, path, body) {
  const r = await fetch("https://www.quetext.com/api/v2/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "X-API-Key": env.QUETEXT_API_KEY,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok)
    throw Object.assign(
      failure(
        r.status === 402
          ? "Le forfait de recherche Web de Be Smart est épuisé."
          : r.status === 429
            ? "Quetext reçoit trop de demandes. Réessayez dans quelques instants."
            : "Quetext n’a pas pu traiter la demande.",
        r.status === 429 ? 429 : 503,
      ),
      { providerStatus: r.status },
    );
  const response = await r.json();
  if (!response.status || !response.data)
    throw failure("Réponse Quetext indisponible.", 502);
  return response.data;
}
export async function webScan(env, student, form, action, hash) {
  if (!env.QUETEXT_API_KEY)
    throw failure("La recherche Web étendue n’est pas activée.", 503);
  if (action === "web-start") {
    const text = String(form.get("text") || "").trim(),
      count = text.split(/\s+/).length;
    if (count < 20 || count > 50000 || text.length > 600000)
      throw failure("Quetext accepte entre 20 et 50 000 mots.");
    const digest = await hash(text),
      job = crypto.randomUUID();
    const row = await env.DB.prepare(
      "INSERT INTO web_scans(id,student,digest) VALUES(?,?,?) ON CONFLICT(student,digest) DO NOTHING RETURNING id",
    )
      .bind(job, student, digest)
      .first();
    if (!row) {
      const existing = await env.DB.prepare(
        "SELECT id FROM web_scans WHERE student=? AND digest=?",
      )
        .bind(student, digest)
        .first();
      return { job: existing.id };
    }
    try {
      const data = await quetext(env, "report", {
        text,
        title: "Be Smart " + job,
      });
      if (!data.id)
        throw failure(
          "La création du rapport reste à confirmer chez Quetext.",
          502,
        );
      await env.DB.prepare(
        "UPDATE web_scans SET external_id=? WHERE id=? AND student=?",
      )
        .bind(String(data.id), job, student)
        .run();
    } catch (e) {
      if (e.providerStatus >= 400 && e.providerStatus < 500)
        await env.DB.prepare("DELETE FROM web_scans WHERE id=? AND student=?")
          .bind(job, student)
          .run();
      throw e;
    }
    return { job };
  }
  const job = String(form.get("job") || "");
  const row = await env.DB.prepare(
    "SELECT external_id,created_at FROM web_scans WHERE student=? AND id=?",
  )
    .bind(student, job)
    .first();
  if (!row) throw failure("Analyse introuvable.", 404);
  if (!row.external_id) {
    const age = Date.now() / 1000 - row.created_at;
    if (age < 25) return { progress: 0 };
    const recent = await quetext(env, "reports?page=1&limit=50");
    const located =
      Array.isArray(recent) &&
      recent.find(
        (item) =>
          item.title === "Be Smart " + job || item.title === "Marsa " + job,
      );
    if (located?.id) {
      row.external_id = String(located.id);
      await env.DB.prepare(
        "UPDATE web_scans SET external_id=? WHERE id=? AND student=?",
      )
        .bind(row.external_id, job, student)
        .run();
    } else if (age > 90)
      throw failure(
        "Transmission à confirmer auprès de Quetext. Communiquez la référence " +
          job +
          " au responsable de Be Smart.",
        503,
      );
    else return { progress: 0 };
  }
  const id = encodeURIComponent(row.external_id),
    progress = (await quetext(env, "report-progress/" + id)).progress;
  if (typeof progress !== "number" || progress < 0 || progress > 1)
    throw failure("Avancement indisponible.", 503);
  if (progress < 1) return { progress };
  const data = await quetext(env, "report/" + id);
  if (data.status !== "completed") return { progress: 0.99 };
  return {
    done: true,
    score: typeof data.score === "number" ? data.score : null,
    matches: (data.matches || []).map((m) => ({
      text: String(m.input_text_match || ""),
      offset: m.input_text_offset,
      url: /^https?:\/\//i.test(m.source?.url || "") ? m.source.url : "",
    })),
  };
}
