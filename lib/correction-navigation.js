// Resolve against the amended file. Paragraph offsets can move when a section is inserted.
export function currentAnchor(anchor, report) {
  if (!anchor?.text || !report?.passages) return anchor;
  const matches = report.passages.filter((p) => p.text === anchor.text);
  const row =
    matches.length === 1
      ? matches[0]
      : matches.length === anchor.occurrences &&
          Number.isInteger(anchor.occurrence)
        ? matches[anchor.occurrence]
        : matches.find((p) => p.paragraph === anchor.paragraph);
  if (!row) return null;
  return {
    ...row,
    ...(anchor.quote && row.text.includes(anchor.quote)
      ? { quote: anchor.quote }
      : {}),
    occurrences: matches.length,
  };
}
export function correctedAnchor(issue, report, answer, change) {
  if (issue.id.startsWith("section-")) {
    return (
      report.review?.checkedSections?.find(
        (s) => s.found && s.title === issue.title,
      )?.anchor || currentAnchor(issue.afterAnchor, report)
    );
  }
  if (change)
    return currentAnchor(
      {
        paragraph: change.paragraph,
        text: change.text.replace(change.from, () => change.to),
      },
      report,
    );
  if (issue.afterAnchor) return currentAnchor(issue.afterAnchor, report);
  if (issue.id.startsWith("rewrite-"))
    return currentAnchor({ ...issue.anchor, text: answer.trim() }, report);
  return currentAnchor(issue.anchor, report);
}
export function addVisit(nav, entry) {
  const current = nav.entries[nav.index];
  if (
    current?.id === entry.id &&
    current?.version === entry.version &&
    current?.applied === entry.applied
  )
    return nav;
  const entries = [...nav.entries.slice(0, nav.index + 1), entry];
  return { entries, index: entries.length - 1 };
}
