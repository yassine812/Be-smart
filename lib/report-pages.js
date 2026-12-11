// Word's imported node ids follow the element path within the package part.
// Use this only as a hint: the live editor verifies the accepted text too.
export function sourceBlockPaths(office) {
  const paths = new WeakMap([[office.doc.documentElement, "0"]]);
  function path(node) {
    if (!paths.has(node)) {
      const parent = node.parentNode;
      const prefix = path(parent);
      let index = 0;
      for (let child = parent.firstChild; child; child = child.nextSibling)
        if (child.nodeType === 1) paths.set(child, prefix + "." + index++);
    }
    return paths.get(node);
  }
  return office.ps.map((p) => "/" + office.path + "#" + path(p));
}

export function pageLocation(where, page) {
  // Excerpts may themselves contain a page or paragraph number.
  const parts = [""];
  for (const token of (where || "").split(/(«[^»]*»| · )/u)) {
    if (token === " · ") parts.push("");
    else parts[parts.length - 1] += token;
  }
  const labels = parts
    .map((p) => p.trim())
    .filter((p) => p && !/^(?:paragraphe?|page)\s+\d+$/iu.test(p));
  if (page) labels.unshift("Page " + page);
  return labels.join(" · ");
}

// Project the same analysis into the currently displayed reader. PDF and Word
// paginate independently. Internal paragraph indices still address DOCX edits.
export function reportOnPages(report, pagination, original) {
  if (!report?.review) return report;
  const rows = new Map(report.passages?.map((p) => [p.paragraph, p]));
  function place(anchor) {
    if (!anchor || original || anchor.region === "cover") return anchor;
    const sourceBlock = rows.get(anchor.paragraph)?.sourceBlock;
    const target = pagination?.resolve({ ...anchor, sourceBlock });
    return { ...anchor, page: undefined, ...target };
  }
  function item(row) {
    const anchor = place(row.anchor);
    const label = (where) => pageLocation(where, anchor?.page);
    const next = { ...row, anchor };
    if (row.where) next.where = label(row.where);
    if (row.en?.where) next.en = { ...row.en, where: label(row.en.where) };
    if (row.bibliography)
      next.bibliography = {
        ...row.bibliography,
        entries: row.bibliography.entries.map(item),
      };
    return next;
  }
  const review = report.review;
  const issues = report.issues.map(item);
  const boundary = review.numbering?.introBoundary;
  if (!original && !review.measuredPdf && pagination && boundary) {
    const before = place(boundary.before),
      intro = place(boundary.intro);
    if (intro?.page && before?.page === intro.page)
      issues.push(item(boundary.issue));
  }
  return {
    ...report,
    issues,
    passages: report.passages?.map(place),
    review: {
      ...review,
      displayedPages: original ? review.pageCount : pagination?.pageCount,
      outline: review.outline?.map(item),
      designFigures: review.designFigures?.map(item),
      checkedSections: review.checkedSections?.map(item),
      titles: review.titles?.map(item),
    },
  };
}
