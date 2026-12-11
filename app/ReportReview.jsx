"use client";
import BibliographyDraft from "./BibliographyDraft";
import GuideSource from "./GuideSource";
import { logoFileToPng } from "../lib/client-image";

import { useEffect, useId, useMemo, useState } from "react";
import {
  BookOpen,
  ImagePlus,
  Workflow,
  Palette,
  Type,
  AlignLeft,
  MessagesSquare,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Crosshair,
  ClipboardList,
  CircleDashed,
  FileCheck2,
  ListTree,
  ListOrdered,
  MapPin,
  RefreshCw,
  ScanText,
} from "lucide-react";
import { documentHeading } from "../lib/document-language";
import { interfaceText } from "../lib/interface-copy";
import { reportEnglish, reportLocation } from "./report-review-copy";
import { priorityIssues, officialRule } from "../lib/report-actions";
import HeadingReview from "./HeadingReview";
import "./report-review.css";

const categories = [
  ["cover", "Couverture", "Cover", Palette],
  ["structure", "Plan et rubriques", "Structure", ListTree],
  ["numbering", "Numérotation", "Numbering", ListOrdered],
  ["design", "Conception et diagrammes", "Design and diagrams", Workflow],
  ["format", "Typographie et mise en page", "Typography & layout", Type],
  ["writing", "Rédaction", "Writing", AlignLeft],
];
function groupFor(issue) {
  return ["cover", "numbering", "design"].includes(issue.group)
    ? issue.group
    : issueCategory(issue);
}
function issueCategory(issue) {
  if (["structure", "format", "writing"].includes(issue.category))
    return issue.category;
  if (/^(margin|font)-/.test(issue.id)) return "format";
  return "structure";
}

function NumberingReview({ summary, issues, english, onIssue, disabled }) {
  const [expanded, setExpanded] = useState(false);
  const tr = (fr, en) => (english ? en : fr);
  if (
    !summary.headings &&
    !summary.scheme &&
    !summary.pagination &&
    !issues.length
  )
    return null;
  const pageRules = {
    romanListsDecimalBody: tr(
      "Listes en i, ii, iii · Introduction générale à la page 1 · Numérotation continue dans les chapitres",
      "Lists i, ii, iii · General introduction on page 1 · Chapters continue the same series",
    ),
    lowerRomanFrontDecimalBody: tr(
      "Préliminaires en i, ii, iii · Introduction à partir de 1 · Annexes A1, A2",
      "Front matter i, ii, iii · Introduction starts at 1 · Appendices A1, A2",
    ),
    unnumberedFrontDecimalBody: tr(
      "Préliminaires sans numéro · Introduction à partir de 1",
      "Unnumbered front matter · Introduction starts at 1",
    ),
    mainAtIntroduction: tr(
      "La pagination principale commence à la première page de l’introduction.",
      "Main page numbering starts on the first page of the introduction.",
    ),
    startAtIntroduction: tr(
      "La pagination commence à l’introduction générale.",
      "Pagination starts at the general introduction.",
    ),
    optionalRomanFrontDecimalBody: tr(
      "Préliminaires éventuellement en i, ii, iii · Corps en chiffres arabes",
      "Optional i, ii, iii in the front matter · Arabic numerals in the body",
    ),
  };
  return (
    <details
      className="rr-outline rr-numbering"
      open={expanded}
      onToggle={(e) => setExpanded(e.currentTarget.open)}
    >
      <summary>
        <ListOrdered size={17} />
        <span>{tr("Numérotation du rapport", "Report numbering")}</span>
        {issues.length > 0 && <small>{issues.length}</small>}
        <ChevronDown size={15} className="rr-chevron" />
      </summary>
      <div>
        {summary.scheme && (
          <p>
            <b>{tr("Ordre des titres", "Heading order")}</b>
            <strong>
              {summary.scheme === "romanSections"
                ? "I. → 1. → 1.1."
                : "1 → 1.1 → 1.1.1"}
            </strong>
          </p>
        )}
        {summary.source && <small>{summary.source}</small>}
        <p>
          {summary.headings}{" "}
          {tr("titres numérotés lus", "numbered headings read")}
        </p>
        {pageRules[summary.pagination] && (
          <>
            <p>{pageRules[summary.pagination]}</p>
            <small>{summary.pageSource}</small>
            <p>
              {summary.pages
                ? summary.pages +
                  " " +
                  (summary.unit === "page"
                    ? tr(
                        "pages avec un numéro lisible",
                        "pages with readable numbers",
                      )
                    : tr("sections Word vérifiées", "Word sections checked"))
                : tr(
                    "Pagination à vérifier sur les pages imprimées.",
                    "Verify page numbering on the printed pages.",
                  )}
            </p>
          </>
        )}
        {issues.length > 0 && (
          <ul>
            {issues.map((i) => (
              <li key={i.id}>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onIssue(i.id)}
                >
                  {english ? i.en.title : i.title}
                  <ChevronRight size={13} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}

function Outline({ entries, english, onLocate, disabled }) {
  const [limit, setLimit] = useState(12);
  if (!entries.length) return null;
  return (
    <details className="rr-outline">
      <summary>
        <ListTree size={17} aria-hidden="true" />
        <span>{english ? "Report outline" : "Plan du rapport"}</span>
        <ChevronDown size={16} className="rr-chevron" aria-hidden="true" />
      </summary>
      <ol>
        {entries.slice(0, limit).map((entry) => {
          const number = entry.anchor?.paragraph ?? entry.paragraph;
          const location = entry.anchor?.page
            ? "Page " + entry.anchor.page
            : "";
          return (
            <li key={String(number) + "-" + entry.title}>
              <button
                type="button"
                disabled={disabled || !entry.anchor}
                onClick={() => onLocate(entry.anchor, location)}
              >
                <span>{entry.title}</span>
                {location && <small>{location}</small>}
              </button>
            </li>
          );
        })}
      </ol>
      {entries.length > limit && (
        <button
          type="button"
          className="rr-more"
          onClick={() => setLimit(limit + 16)}
        >
          {english ? "Show more headings" : "Afficher d’autres titres"}{" "}
          <ChevronDown size={14} />
        </button>
      )}
    </details>
  );
}

function Checks({ sections, manuals, english, onLocate, disabled }) {
  if (!sections.length && !manuals.length) return null;
  const translate = english ? reportEnglish : interfaceText("fr");
  return (
    <details className="rr-outline rr-checks">
      <summary>
        <ClipboardList size={17} aria-hidden="true" />
        <span>
          {english
            ? "Sections and manual checks"
            : "Rubriques et contrôles manuels"}
        </span>
        <ChevronDown size={16} className="rr-chevron" aria-hidden="true" />
      </summary>
      {sections.length > 0 && (
        <ul className="rr-check-list">
          {sections.map((entry, i) => {
            const status = entry.found
              ? english
                ? "Found"
                : "Repérée"
              : english
                ? "To check"
                : "À vérifier";
            const title = english
              ? documentHeading(translate(entry.title), "en")
              : entry.title;
            return (
              <li key={entry.title + i}>
                {entry.found ? (
                  <Check size={14} aria-hidden="true" />
                ) : (
                  <CircleDashed size={14} aria-hidden="true" />
                )}
                {entry.anchor && entry.found ? (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onLocate(entry.anchor, entry.title)}
                  >
                    {entry.documentTitle || title}
                  </button>
                ) : (
                  <span>{title}</span>
                )}
                <small>
                  {entry.entryCount > 0
                    ? entry.entryCount +
                      (english
                        ? entry.entryCount === 1
                          ? " entry"
                          : " entries"
                        : entry.entryCount === 1
                          ? " entrée"
                          : " entrées")
                    : status}
                </small>
              </li>
            );
          })}
        </ul>
      )}
      {manuals.length > 0 && (
        <div className="rr-manuals">
          <h4>
            {english ? "Check in the document" : "À vérifier dans le document"}
          </h4>
          <ul>
            {manuals.map((rule, i) => (
              <li key={rule.title + i}>
                <strong>{translate(rule.title)}</strong>
                <p>{translate(rule.action)}</p>
                {rule.source && (
                  <small>
                    {rule.url ? (
                      <GuideSource
                        url={rule.url}
                        reference={[rule.source, rule.reference || rule.title]
                          .filter(Boolean)
                          .join(" · ")}
                        english={english}
                      >
                        {rule.source} <BookOpen size={12} aria-hidden="true" />
                      </GuideSource>
                    ) : (
                      rule.source
                    )}
                    {rule.reference && " · " + rule.reference}
                  </small>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </details>
  );
}

function ReviewItem({
  issue,
  programme,
  open,
  english,
  answer,
  setAnswer,
  onSelect,
  onLocate,
  onCorrect,
  disabled,
  onDiscuss,
}) {
  const [logoError, setLogoError] = useState("");
  async function chooseLogo(file) {
    if (!file) return;
    setLogoError("");
    try {
      const png = await logoFileToPng(file, english);
      await onCorrect(issue, undefined, png);
    } catch (error) {
      setLogoError(error.message);
    }
  }
  const id = useId();
  const category = issueCategory(issue);
  const copy = english && issue.en ? { ...issue, ...issue.en } : issue;
  const translate = english ? reportEnglish : interfaceText("fr");
  const original = issue.original ?? issue.before ?? issue.anchor?.text;
  const fromGuide = officialRule(issue, programme);
  const basis = fromGuide
    ? issue.level?.includes("Exigence")
      ? english
        ? "Guide requirement"
        : "Exigence du guide"
      : english
        ? "Programme guidance"
        : "Conseil du parcours"
    : english
      ? "Editorial advice"
      : "Conseil de relecture";
  const hasBefore = category === "writing" && !!original;
  return (
    <li
      data-issue-id={issue.id}
      className={"rr-item rr-" + category + (open ? " rr-open" : "")}
    >
      <button
        type="button"
        className="rr-item-toggle"
        onClick={() => onSelect(issue)}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
      >
        <span className="rr-item-lead">
          <span className="rr-dot" aria-hidden="true" />
          <strong>
            {english
              ? documentHeading(translate(copy.title), "en")
              : copy.title}
          </strong>
          <ChevronDown size={16} aria-hidden="true" className="rr-chevron" />
        </span>
        <span className="rr-location">
          <MapPin size={13} aria-hidden="true" />
          <span>
            {[reportLocation(copy.where, english), basis]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
      </button>
      {open && (
        <div id={id} className="rr-detail">
          <strong className="rr-caption">
            {english ? "Observation" : "Constat"}
          </strong>
          <p className="rr-observed">{translate(copy.observed)}</p>
          {issue.anchor && (
            <button
              type="button"
              className="rr-locate"
              disabled={disabled}
              onClick={() => onLocate(issue.anchor, issue.where)}
            >
              <Crosshair size={15} aria-hidden="true" />
              {english ? "Show passage" : "Voir le passage"}
            </button>
          )}
          <strong className="rr-caption">
            {english ? "What to do" : "À faire"}
          </strong>
          <p className="rr-action">{translate(copy.action)}</p>
          {issue.entryPreview?.length > 0 && (
            <details className="rr-entry-preview">
              <summary>
                {english ? "Preview list entries" : "Aperçu des entrées"} ·{" "}
                {issue.entryCount}
              </summary>
              <ul>
                {issue.entryPreview.map((text, i) => (
                  <li key={i}>{text}</li>
                ))}
              </ul>
              {issue.entryCount > issue.entryPreview.length && (
                <small>
                  {english
                    ? "First three captions"
                    : "Trois premières légendes"}
                </small>
              )}
            </details>
          )}
          {hasBefore && (
            <div className="rr-before">
              <strong>{english ? "Original passage" : "Passage actuel"}</strong>
              <blockquote dir="auto">{original}</blockquote>
            </div>
          )}
          {issue.bibliography && issue.fix && (
            <BibliographyDraft
              draft={issue.bibliography}
              value={answer}
              onChange={setAnswer}
              english={english}
              disabled={disabled}
              onLocate={(a) => onLocate(a, a.page ? "Page " + a.page : "")}
            />
          )}
          {issue.input && issue.fix && !issue.bibliography && (
            <label className="rr-edit">
              {issue.suggestion != null || hasBefore
                ? english
                  ? "Proposed wording"
                  : "Reformulation proposée"
                : english
                  ? "Text to insert"
                  : "Texte à insérer"}
              <textarea
                rows={hasBefore ? 4 : 3}
                dir="auto"
                value={answer}
                onChange={(event) => setAnswer(event.target.value)}
                disabled={disabled}
              />
            </label>
          )}
          {!!issue.suggestion && (!issue.input || !issue.fix) && (
            <div className="rr-before rr-proposed">
              <strong>
                {english ? "Suggested wording" : "Proposition de rédaction"}
              </strong>
              <blockquote dir="auto">{issue.suggestion}</blockquote>
            </div>
          )}
          {issue.source && (
            <p className="rr-source">
              <BookOpen
                size={14}
                aria-label={english ? "Source" : "Source de la remarque"}
              />
              <span>
                {copy.level && <strong>{translate(copy.level)} · </strong>}
                {issue.languageReference ? (
                  <a
                    href={issue.languageReference}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {copy.source}
                  </a>
                ) : issue.url ? (
                  <GuideSource
                    url={issue.url}
                    reference={issue.source}
                    english={english}
                  >
                    {translate(copy.source)}{" "}
                    <BookOpen size={12} aria-hidden="true" />
                  </GuideSource>
                ) : (
                  translate(copy.source)
                )}
              </span>
            </p>
          )}
          <button
            className="rr-locate"
            type="button"
            disabled={disabled}
            onClick={() => onDiscuss(issue)}
          >
            <MessagesSquare size={15} />
            {english ? "Discuss this finding" : "Discuter de ce point"}
          </button>
          {issue.chooseLogo && (
            <label className="file-pick rr-logo-pick">
              <ImagePlus size={16} aria-hidden="true" />
              {english
                ? "Add my institution’s logo"
                : "Ajouter le logo de mon établissement"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={disabled}
                onChange={(event) => {
                  chooseLogo(event.target.files[0]);
                  event.target.value = "";
                }}
              />
            </label>
          )}
          {logoError && <small role="alert">{logoError}</small>}
          {issue.fix && (
            <button
              type="button"
              className="rr-apply"
              disabled={disabled || (issue.input && !answer.trim())}
              onClick={() => onCorrect(issue)}
            >
              <Check size={16} aria-hidden="true" />
              {issue.id.startsWith("duplicateindex-")
                ? english
                  ? "Remove empty block"
                  : "Retirer le bloc vide"
                : english
                  ? "Apply"
                  : "Appliquer"}
            </button>
          )}
        </div>
      )}
    </li>
  );
}

export default function ReportReview({
  report,
  original,
  textPages,
  onEdit,
  english,
  selected,
  onSelect,
  onLocate,
  onCorrect,
  answer = "",
  setAnswer,
  busy,
  stale,
  ready,
  onRefresh,
  locateNotice,
  onDiscuss,
}) {
  const issues = report?.issues ?? [];
  const [filter, setFilter] = useState(() => {
    const focused = issues.find((issue) => issue.id === selected);
    return focused ? groupFor(focused) : null;
  });
  const [limit, setLimit] = useState(() =>
    Math.max(
      8,
      issues
        .filter((issue) => groupFor(issue) === filter)
        .findIndex((issue) => issue.id === selected) + 1,
    ),
  );
  const groups = useMemo(
    () =>
      Object.fromEntries(
        categories.map(([id]) => [
          id,
          issues.filter((issue) => groupFor(issue) === id),
        ]),
      ),
    [issues],
  );
  const [all, setAll] = useState(false);
  const focused = issues.find((i) => i.id === selected);
  const first = priorityIssues(report)[0];
  const next = !all && !focused && !filter && first;
  const nextCopy = english && next?.en ? { ...next, ...next.en } : next;
  const nextGroup = next && categories.find(([id]) => id === groupFor(next));
  const GroupIcon = nextGroup?.[3];
  const filtered = filter
    ? groups[filter]
    : focused
      ? [focused]
      : first
        ? [first]
        : [];
  const review = report?.review;
  const disabled = !!busy || !ready || stale;
  // History arrows can select an issue outside the currently open category.
  useEffect(() => {
    if (!focused) return;
    const category = groupFor(focused);
    setFilter((value) => (value || all ? category : null));
    setLimit((value) =>
      Math.max(
        value,
        groups[category].findIndex((i) => i.id === focused.id) + 1,
      ),
    );
  }, [selected]);
  function showIssue(id) {
    const issue = issues.find((x) => x.id === id);
    if (!issue) return;
    const category = groupFor(issue);
    setFilter(category);
    setLimit(
      Math.max(
        8,
        issues
          .filter((x) => groupFor(x) === category)
          .findIndex((x) => x.id === id) + 1,
      ),
    );
    if (selected !== id) onSelect(issue);
    requestAnimationFrame(() =>
      document
        .querySelector('[data-issue-id="' + id + '"]')
        ?.scrollIntoView({ block: "nearest" }),
    );
  }
  const counts = [];
  if (review?.displayedPages)
    counts.push(
      review.displayedPages +
        (review.displayedPages === 1 ? " page" : " pages"),
    );
  if (Number.isInteger(review?.chapterCount)) {
    const n = review.chapterCount;
    counts.push(
      n +
        (english
          ? n === 1
            ? " chapter found"
            : " chapters found"
          : n > 1
            ? " chapitres repérés"
            : " chapitre repéré"),
    );
  }
  if (!report) {
    return (
      <section className="rr-review rr-pending" aria-live="polite">
        <ScanText aria-hidden="true" size={20} />
        {busy || !ready ? (
          <span>
            {english
              ? "Preparing your report review…"
              : "Préparation de la relecture…"}
          </span>
        ) : (
          <button type="button" onClick={onRefresh}>
            {english ? "Review the report" : "Analyser le rapport"}
          </button>
        )}
      </section>
    );
  }
  if (review?.paragraphCount === 0) {
    return (
      <section className="rr-review rr-blank" aria-live="polite">
        <ScanText size={21} aria-hidden="true" />
        <strong>
          {english
            ? "No readable paragraphs yet"
            : "Aucun paragraphe lisible pour le moment"}
        </strong>
        <p>
          {textPages === 0
            ? english
              ? "The scanned pages are visible in the original PDF. Import a PDF with text recognition (OCR) to measure and correct its headings."
              : "Les pages scannées sont visibles dans le PDF original. Importez un PDF avec reconnaissance de texte (OCR) pour mesurer et corriger ses titres."
            : english
              ? "Add text in Word, then refresh the review. For a scanned report, run text recognition on the source PDF first."
              : "Ajoutez du texte dans Word, puis actualisez la relecture. Pour un document scanné, effectuez d’abord une reconnaissance de texte sur le PDF source."}
        </p>
        <button
          type="button"
          className="rr-more"
          disabled={!!busy || !ready}
          onClick={onRefresh}
        >
          <RefreshCw size={15} aria-hidden="true" />
          {english ? "Refresh review" : "Actualiser le diagnostic"}
        </button>
      </section>
    );
  }
  return (
    <section
      className="rr-review"
      aria-label={english ? "Report findings" : "Résultats de la relecture"}
    >
      <div className="review-step">
        <div>
          <h3>
            {filter
              ? english
                ? "Findings"
                : "Remarques"
              : english
                ? "Next correction"
                : "Prochaine correction"}
          </h3>
        </div>
        <button
          className="rr-reload"
          type="button"
          onClick={onRefresh}
          disabled={!!busy || !ready}
          aria-label={english ? "Refresh review" : "Actualiser le diagnostic"}
        >
          <RefreshCw size={15} />
        </button>
      </div>
      {review?.pageCount && textPages > 0 && textPages < review.pageCount && (
        <p className="rr-scope">
          {english
            ? `Readable text on ${textPages} of ${review.pageCount} pages. The other pages need OCR.`
            : `Texte lisible sur ${textPages} des ${review.pageCount} pages. Les autres pages nécessitent une reconnaissance de texte.`}
        </p>
      )}
      {review?.converted && !review?.measuredPdf && (
        <p className="rr-scope">
          <ScanText size={14} aria-hidden="true" />
          {english
            ? "Text extracted from PDF. The original PDF layout cannot be assessed from this copy."
            : "Texte extrait d’un PDF. La mise en page du PDF original ne peut pas être évaluée sur cette copie."}
        </p>
      )}
      {stale && (
        <p className="rr-stale" role="status">
          {english
            ? "Your document or programme has changed."
            : "Le document ou le parcours a changé."}{" "}
          <button type="button" onClick={onRefresh} disabled={!!busy || !ready}>
            {english ? "Refresh review" : "Actualiser le diagnostic"}
          </button>
        </p>
      )}
      {next && (
        <article className="review-next" data-group={nextGroup[0]}>
          <span className="review-next-group">
            <GroupIcon size={15} />
            {nextGroup[english ? 2 : 1]}
          </span>
          <h4>
            {english
              ? documentHeading(reportEnglish(nextCopy.title), "en")
              : nextCopy.title}
          </h4>
          <p>
            {english ? reportEnglish(nextCopy.observed) : nextCopy.observed}
          </p>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onSelect(next)}
          >
            {english ? "Review in the report" : "Examiner dans le rapport"}{" "}
            <ChevronRight size={16} />
          </button>
        </article>
      )}
      <button
        className="review-all"
        type="button"
        aria-expanded={all}
        onClick={() => {
          setAll(!all);
          setFilter(null);
        }}
      >
        {english ? "All findings" : "Toutes les remarques"}{" "}
        <b>{issues.length}</b>
        <ChevronDown size={15} />
      </button>
      {all && !filter ? (
        <div
          className="review-categories"
          aria-label={
            english ? "Review categories" : "Catégories du diagnostic"
          }
        >
          {categories
            .filter(
              ([id]) =>
                groups[id].length ||
                (id === "design" && review?.designFigures?.length),
            )
            .map(([id, fr, en, Icon]) => (
              <button
                key={id}
                type="button"
                data-group={id}
                onClick={() => {
                  setFilter(id);
                  setLimit(8);
                }}
              >
                <span className="category-icon">
                  <Icon size={17} />
                </span>
                <strong>{english ? en : fr}</strong>
                <b>{groups[id].length}</b>
                <ChevronRight size={14} />
              </button>
            ))}
        </div>
      ) : (
        filter && (
          <div className="category-heading">
            <button type="button" onClick={() => setFilter(null)}>
              <ArrowLeft size={15} />
              {english ? "Categories" : "Catégories"}
            </button>
            <strong>
              {categories.find((x) => x[0] === filter)[english ? 2 : 1]} ·{" "}
              {filtered.length}
            </strong>
          </div>
        )
      )}
      {filter === "design" && review?.designFigures?.length > 0 && (
        <details className="rr-outline">
          <summary>
            <Workflow size={16} />
            {english
              ? "Diagrams identified by their captions"
              : "Schémas repérés par leur légende"}
          </summary>
          <ol>
            {review.designFigures.map((figure) => (
              <li key={figure.anchor.paragraph}>
                <button
                  disabled={disabled}
                  onClick={() => onLocate(figure.anchor, figure.where)}
                >
                  <span>
                    {figure.title}
                    <small className="design-check">
                      {figure.check[english ? 1 : 0]}
                    </small>
                  </span>
                  {figure.anchor.page && (
                    <small>Page {figure.anchor.page}</small>
                  )}
                </button>
              </li>
            ))}
          </ol>
        </details>
      )}
      {locateNotice &&
        selected &&
        !/surligné|highlighted/i.test(locateNotice) && (
          <p className="rr-notice" role="status">
            {locateNotice}
          </p>
        )}
      {next || (all && !filter && !focused) ? null : filtered.length ? (
        <ol className="rr-list">
          {filtered.slice(0, limit).map((issue) => (
            <ReviewItem
              programme={report.programme}
              key={issue.id}
              issue={issue}
              open={selected === issue.id}
              onDiscuss={onDiscuss}
              {...{
                english,
                answer,
                setAnswer,
                onSelect,
                onLocate,
                onCorrect,
                disabled,
              }}
            />
          ))}
        </ol>
      ) : (
        (filter || !issues.length) && (
          <p className="rr-empty" role="status">
            <FileCheck2 size={18} aria-hidden="true" />
            {english
              ? !filter
                ? "The checks run found no issues."
                : "No findings in this category."
              : !filter
                ? "Les contrôles effectués n’ont relevé aucun écart."
                : "Aucune remarque dans cette catégorie."}
          </p>
        )
      )}
      {filtered.length > limit && (
        <button
          type="button"
          className="rr-more"
          onClick={() => setLimit(limit + 12)}
        >
          {english ? "Show more" : "Afficher la suite"} (
          {Math.min(filtered.length, limit)}/{filtered.length})
          <ChevronRight size={15} aria-hidden="true" />
        </button>
      )}
      <details className="review-reference">
        <summary>
          <BookOpen size={15} />
          {english
            ? "Outline, headings and checks"
            : "Plan, titres et contrôles détaillés"}
        </summary>
        <p className="rr-counts">{counts.join(" · ")}</p>
        {review?.numbering && (
          <NumberingReview
            summary={review.numbering}
            issues={issues.filter((i) => i.group === "numbering")}
            english={english}
            onIssue={showIssue}
            disabled={disabled}
          />
        )}
        {(!review?.converted || review.measuredPdf) && (
          <HeadingReview
            titles={review?.titles}
            onEdit={onEdit}
            guide={review?.headingGuide}
            english={english}
            original={original}
            disabled={disabled}
            onLocate={onLocate}
            onIssue={showIssue}
          />
        )}
        <Outline
          entries={review?.outline || []}
          english={english}
          disabled={disabled}
          onLocate={onLocate}
        />
        <Checks
          sections={review?.checkedSections || []}
          manuals={report.manuals || []}
          english={english}
          onLocate={onLocate}
          disabled={disabled}
        />
      </details>
    </section>
  );
}
