import { reportProgramme } from "../../../../lib/report-program.js";
import { revisionInstruction } from "../../../../lib/report-actions.js";
import { applyReportRevision } from "../../../../lib/report-revisions.js";
import { adviserInstruction } from "../../../../lib/report-adviser.js";
import {
  prepareWording,
  transcriptionPrompt,
  rewriteInstruction,
} from "../../../../lib/languages.js";
import { wikipedia, webScan } from "../../../../lib/review-services.js";
import { humanizerInstruction, stylePrompt } from "../../../../lib/humanize.js";
import {
  writingTasks,
  evidence,
  writingSystem,
} from "../../../../lib/drafting.js";
import {
  env,
  ownAccounts,
  studentId,
  attachUpload,
  requestOrigin,
  renderReportFigures,
} from "#be-smart-platform";
import { cleanOutline } from "../../../../lib/report-plan.js";
import { reportFields } from "../../../../lib/report-studio.js";
import { cleanDiagrams } from "../../../../lib/project-figures.js";
import { pngInfo } from "../../../../lib/report-media.js";
import { validSelection, defaultBrief } from "../../../../lib/catalog.js";
import { openOffice, writeOffice } from "../../../../lib/office.js";
import {
  inspect,
  inspectDocument,
  applyWord,
} from "../../../../lib/inspect.js";
import { applySlide } from "../../../../lib/patch-slides.js";
import {
  textReport,
  makeDeck,
  makeReport,
  presentationContent,
} from "../../../../lib/export.js";
import {
  balances,
  offer,
  redeem,
  checkout,
  verifyPayment,
  failure,
} from "../../../../lib/billing.js";
export const dynamic = "force-dynamic";
const send = (x, status = 200) =>
  Response.json(x, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const hash = async (v) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        typeof v === "string" ? new TextEncoder().encode(v) : v,
      ),
    ),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
async function ready(request) {
  const id = await studentId(request);
  const pending = id
    ? await env.DB.prepare(
        "SELECT id FROM payments WHERE student=? AND settled=0 ORDER BY rowid DESC LIMIT 1",
      )
        .bind(id)
        .first()
    : null;
  return {
    pending: pending?.id || null,
    signed: !!id,
    ownAccounts,
    account: id ? await hash(id) : null,
    balances: id ? await balances(env.DB, id) : null,
    offer: offer(env),
    cloudAI: !!env.GROQ_API_KEY,
    webScan: !!env.QUETEXT_API_KEY,
  };
}
export async function GET(req) {
  try {
    return send(await ready(req));
  } catch {
    return send(
      { error: "L’espace des crédits est momentanément indisponible." },
      503,
    );
  }
}
function validBrief(b, section, partial = false) {
  if (!b || typeof b !== "object") throw failure("Fiche projet invalide.");
  const safe = {};
  for (const k of [
    ...Object.keys(defaultBrief),
    "supervisor",
    "year",
    "needs",
    "literature",
    "summary",
    "keywords",
    "keywordsAr",
    "keywordsEn",
  ])
    safe[k] = typeof b[k] === "string" ? b[k].trim().slice(0, 14000) : "";
  for (const k of [
    "subject",
    "student",
    "explanation",
    "method",
    "implementation",
    "results",
    "limits",
  ])
    if (!partial && !safe[k])
      throw failure("Complétez les champs requis de votre fiche projet.");
  if (b.language != null && !["fr", "en"].includes(b.language))
    throw failure("Langue du projet inconnue.");
  if (b.language === "en") safe.language = "en";
  if (b.reportVersion === "2") {
    for (const k of reportFields)
      safe[k] = typeof b[k] === "string" ? b[k].trim().slice(0, 14000) : "";
    safe.chapterStyle = ["guide", "decimal", "roman"].includes(b.chapterStyle)
      ? b.chapterStyle
      : "roman";
    try {
      if (b.studioFlow === "plan") safe.outline = cleanOutline(b.outline);
      safe.diagrams = cleanDiagrams(b.diagrams);
      if (b.logoSchool === section && b.facultyLogo) {
        pngInfo(b.facultyLogo);
        safe.facultyLogo = b.facultyLogo;
        safe.logoSchool = section;
      }
    } catch (err) {
      throw failure(err.message);
    }
  }
  safe.parts = {};
  if (b.parts && typeof b.parts === "object")
    for (const [k, v] of Object.entries(b.parts).slice(0, 15))
      if (
        k.length < 90 &&
        typeof v === "string" &&
        v.trim() &&
        !["__proto__", "constructor", "prototype"].includes(k)
      )
        safe.parts[k] = v.trim().slice(0, 12000);
  return safe;
}
async function approval(f, student, section, track, brief, create) {
  const chat = String(f.get("chat") || "");
  if (!/^[a-zA-Z0-9-]{12,64}$/.test(chat))
    throw failure("Approuvez la fiche du projet dans le studio.", 409);
  const { parts, ...facts } = brief;
  const digest = await hash(JSON.stringify([section, track, facts]));
  if (create) {
    await env.DB.prepare(
      "INSERT INTO approvals(student,chat,digest) VALUES(?,?,?) ON CONFLICT(student,chat) DO UPDATE SET digest=excluded.digest",
    )
      .bind(student, chat, digest)
      .run();
    return;
  }
  if (
    !(await env.DB.prepare(
      "SELECT 1 FROM approvals WHERE student=? AND chat=? AND digest=?",
    )
      .bind(student, chat, digest)
      .first())
  )
    throw failure(
      "La fiche a changé. Relisez-la et approuvez-la avant de générer.",
      409,
    );
}
async function getDoc(f, kind, section, track) {
  const file = f.get("file"),
    pdf = f.get("pages");
  if (typeof pdf === "string") {
    if (pdf.length > 1200000)
      throw failure("Le texte extrait est trop volumineux.", 413);
    const pages = JSON.parse(pdf);
    if (
      !Array.isArray(pages) ||
      !pages.length ||
      pages.length > 300 ||
      !pages.every((p) => typeof p === "string")
    )
      throw failure("Pages PDF invalides.");
    const bytes =
      kind === "report"
        ? textReport(pages, section, track)
        : await makeDeck(
            pages.map((p) => {
              const [title, ...lines] = p.split("\n");
              return { title: title || " ", body: lines.join("\n") };
            }),
            section,
            true,
          );
    const o = openOffice(bytes, kind);
    o.pdfPages = pages;
    o.blocks = pages.map((text, i) => ({
      text,
      i,
      loc: (kind === "report" ? "Page " : "Diapositive ") + (i + 1),
    }));
    return { o, token: await hash(pdf) };
  }
  if (!file?.size || file.size > 10 * 1024 * 1024)
    throw failure("Choisissez un fichier de 10 Mo au maximum.", 413);
  const b = new Uint8Array(await file.arrayBuffer());
  let o;
  try {
    o = openOffice(b, kind);
  } catch (err) {
    throw failure(
      err.message?.includes("limite")
        ? err.message
        : "Le fichier ne correspond pas au format choisi ou est endommagé.",
    );
  }
  return { o, token: await hash(b) };
}
export async function POST(req, ctx) {
  try {
    const { action } = await ctx.params,
      id = await studentId(req);
    const origin = requestOrigin(req);
    if (req.headers.get("origin") && req.headers.get("origin") !== origin)
      throw failure("Origine non autorisée.", 403);
    if (
      ![
        "inspect",
        "fix",
        "generate",
        "approve",
        "wiki",
        "web-start",
        "web-status",
        "humanize",
        "checkout",
        "verify",
        "rewrite",
        "compose",
        "chapter",
        "transcribe",
        "report-advice",
      ].includes(action)
    )
      throw failure("Action inconnue.", 404);
    if (!id && !["inspect", "wiki"].includes(action))
      throw failure(
        "Connectez-vous pour utiliser vos crédits et enregistrer votre export.",
        401,
      );
    if (Number(req.headers.get("content-length")) > 12 * 1024 * 1024)
      throw failure("Fichier trop volumineux.", 413);
    const f = await req.formData(),
      kind = f.get("kind"),
      section = f.get("section"),
      track = f.get("track");
    if (f.has("upload")) await attachUpload(f, id, action);
    if (action === "wiki") return send(await wikipedia(f));
    if (action === "web-start" || action === "web-status")
      return send(await webScan(env, id, f, action, hash));
    if (action === "verify")
      return send(await verifyPayment(env, id, String(f.get("order"))));
    if (
      [
        "rewrite",
        "compose",
        "chapter",
        "transcribe",
        "humanize",
        "report-advice",
      ].includes(action)
    ) {
      if (!env.GROQ_API_KEY)
        throw failure("Le modèle en ligne n’est pas activé.", 503);
      let endpoint,
        body,
        headers = { Authorization: "Bearer " + env.GROQ_API_KEY };
      if (action === "transcribe") {
        const audio = f.get("audio");
        if (!audio?.size || audio.size > 8 * 1024 * 1024)
          throw failure("Fichier audio trop volumineux.");
        body = new FormData();
        const extension = audio.type?.includes("mp4")
          ? "mp4"
          : audio.type?.includes("ogg")
            ? "ogg"
            : "webm";
        body.set("file", audio, "voice." + extension);
        body.set("model", "whisper-large-v3");
        body.set("prompt", transcriptionPrompt);
        endpoint = "audio/transcriptions";
      } else if (action === "report-advice") {
        const notes = String(f.get("evidence") || "");
        if (!notes.trim() || notes.length > 14000)
          throw failure("Contexte du rapport invalide.");
        endpoint = "chat/completions";
        headers["Content-Type"] = "application/json";
        body = JSON.stringify({
          model: env.GROQ_TEXT_MODEL || "llama-3.3-70b-versatile",
          temperature: 0.15,
          max_tokens: f.get("purpose") === "revision" ? 2048 : 420,
          messages: [
            {
              role: "system",
              content:
                f.get("purpose") === "revision"
                  ? revisionInstruction
                  : adviserInstruction(f.get("language")),
            },
            { role: "user", content: notes },
          ],
        });
      } else if (action === "humanize") {
        const passage = String(f.get("passage") || "").trim();
        if (!passage || passage.length > 6000)
          throw failure("Choisissez un passage de 6 000 caractères maximum.");
        endpoint = "chat/completions";
        headers["Content-Type"] = "application/json";
        body = JSON.stringify({
          model: env.GROQ_TEXT_MODEL || "llama-3.3-70b-versatile",
          temperature: 0.25,
          messages: [
            {
              role: "system",
              content: humanizerInstruction(f.get("language")),
            },
            { role: "user", content: stylePrompt(f.get("tone"), passage) },
          ],
        });
      } else if (action === "compose" || action === "chapter") {
        if (
          !validSelection(section, track) ||
          !["report", "slides"].includes(kind)
        )
          throw failure("Parcours invalide.");
        const b = validBrief(
            JSON.parse(f.get("brief")),
            section,
            action === "chapter",
          ),
          task = writingTasks(section, track, kind, b.language, b)[
            Number(f.get("index"))
          ];
        if (action === "chapter") {
          if (kind !== "report" || !b.outline?.[Number(f.get("index")) - 1])
            throw failure("Chapitre inconnu.");
        } else await approval(f, id, section, track, b, false);
        if (!task) throw failure("Partie inconnue.");
        endpoint = "chat/completions";
        headers["Content-Type"] = "application/json";
        body = JSON.stringify({
          model: env.GROQ_TEXT_MODEL || "llama-3.3-70b-versatile",
          temperature: 0.2,
          messages: [
            { role: "system", content: writingSystem },
            {
              role: "user",
              content: task.instruction + "\nNotes du projet\n" + evidence(b),
            },
          ],
        });
      } else {
        const notes = String(f.get("notes") || "").slice(0, 9500),
          previous = String(f.get("previous") || "").slice(0, 14000);
        if (!notes.trim()) throw failure("Ajoutez votre explication.");
        const prepared = prepareWording(notes, f.get("language"));
        endpoint = "chat/completions";
        headers["Content-Type"] = "application/json";
        body = JSON.stringify({
          model: env.GROQ_TEXT_MODEL || "llama-3.3-70b-versatile",
          temperature: 0.2,
          messages: [
            {
              role: "system",
              content: rewriteInstruction(f.get("language"), f.get("purpose")),
            },
            {
              role: "user",
              content: previous
                ? "Révise la proposition à partir de la précision. Conserve les autres faits. Données du projet\n" +
                  JSON.stringify({ proposition: previous, precision: prepared })
                : prepared,
            },
          ],
        });
      }
      const r = await fetch("https://api.groq.com/openai/v1/" + endpoint, {
        method: "POST",
        headers,
        body,
      });
      if (!r.ok)
        throw failure(
          "Le service linguistique est momentanément indisponible.",
          502,
        );
      const data = await r.json(),
        text = data.text || data.choices?.[0]?.message?.content;
      if (!text) throw failure("Aucun texte reconnu.", 422);
      return send({ text });
    }
    if (!["report", "slides"].includes(kind))
      throw failure("Type de document invalide.");
    if (action === "checkout")
      return send(await checkout(env, id, kind, origin));
    if (!validSelection(section, track))
      throw failure("Filière ou parcours invalide.");
    let bytes, operation;
    if (action === "generate" || action === "approve") {
      const b = validBrief(JSON.parse(f.get("brief") || "{}"), section);
      await approval(f, id, section, track, b, action === "approve");
      if (action === "approve") return send({ approved: true });
      if (
        kind === "report" &&
        b.reportVersion &&
        writingTasks(section, track, kind, b.language, b).some(
          (t) => !b.parts[t.title],
        )
      )
        throw failure(
          "Terminez les parties du rapport dans le studio avant le téléchargement.",
        );
      bytes =
        kind === "report"
          ? makeReport(
              b,
              section,
              track,
              await renderReportFigures(b.diagrams, f),
            )
          : await makeDeck(
              presentationContent(b, section, track),
              section,
              false,
              track,
              b.language,
            );
      operation = await hash(
        JSON.stringify(["generate", kind, section, track, b]),
      );
    } else {
      const { o, token } = await getDoc(f, kind, section, track);
      const converted = f.get("converted") === "true";
      if (action === "inspect") {
        if (kind === "report") {
          const programme = reportProgramme(
            o.blocks,
            section,
            track,
            f.get("manualProfile") === "true",
          );
          return send({
            ...inspectDocument(
              o,
              kind,
              programme.section,
              programme.track,
              converted,
            ),
            programme,
          });
        }
        return send(inspectDocument(o, kind, section, track, converted));
      }
      if (kind === "report" && f.get("issue") === "revision-range") {
        const changes = JSON.parse(String(f.get("changes") || "null"));
        applyReportRevision(o, changes);
        bytes = writeOffice(o);
        operation = await hash(
          JSON.stringify(["revision-range", id, token, changes]),
        );
      } else {
        const issues = inspect(o, kind, section, track, { converted });
        const selected = issues.find((x) => x.id === f.get("issue") && x.fix);
        if (!selected)
          throw failure(
            "Relancez l’analyse pour actualiser cette correction.",
            409,
          );
        const answer = String(f.get("answer") || "")
          .trim()
          .slice(0, 12000);
        if (selected.input && !answer)
          throw failure("Ajoutez le texte à insérer.");
        if (kind === "report")
          applyWord(
            o,
            selected.id,
            answer,
            section,
            track,
            converted,
            selected,
          );
        else applySlide(o, selected.id, answer, selected.title, selected);
        bytes = writeOffice(o);
        if (kind === "slides" && selected.id.startsWith("dense-")) {
          const updated = openOffice(bytes, "slides");
          if (
            inspect(updated, kind, section, track).some(
              (issue) => issue.id === selected.id,
            )
          )
            throw failure(
              "La diapositive dépasse encore le seuil indiqué. Raccourcissez la proposition avant de l’appliquer.",
              422,
            );
        }
        operation = await hash(
          JSON.stringify([
            "fix",
            kind,
            section,
            track,
            token,
            selected.id,
            answer,
          ]),
        );
      }
    }
    await redeem(env.DB, id, kind, operation);
    const ext = kind === "report" ? "docx" : "pptx";
    return new Response(new Blob([bytes]).stream(), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument." +
          (kind === "report"
            ? "wordprocessingml.document"
            : "presentationml.presentation"),
        "Content-Disposition":
          'attachment; filename="be-smart-pfe.' + ext + '"',
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    return send(
      {
        error: e.status
          ? e.message
          : e.name === "SyntaxError"
            ? "Données illisibles."
            : "Impossible de traiter ce document. Vérifiez son contenu et réessayez.",
      },
      e.status || 422,
    );
  }
}
