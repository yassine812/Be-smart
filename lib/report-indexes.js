import { esc, twips } from "./office.js";
const unescape = (s) =>
  s.replace(
    /&(amp|lt|gt|quot|apos);/g,
    (_, k) => ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" })[k],
  );
const field = (type) => '<w:r><w:fldChar w:fldCharType="' + type + '"/></w:r>';
// Populate the field result with actual Word headings and caption bookmarks.
// Word lays out PAGEREF on opening or updating the document.
export function indexReport(body, format, language) {
  const lists = { toc: [], figures: [], tables: [] };
  let seq = 0;
  const marked = body.replace(/<w:p>([\s\S]*?)<\/w:p>/g, (raw, inside) => {
    const head = inside.match(/<w:pStyle w:val="Heading([123])"/);
    const caption = inside.match(/w:instr="SEQ (Figure|Tableau|Table) /);
    if (!head && !caption) return raw;
    const title = [...inside.matchAll(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>/g)]
      .map((m) => unescape(m[1]))
      .join("");
    const id = ++seq,
      target = "PFE_" + id;
    lists[head ? "toc" : caption[1] === "Figure" ? "figures" : "tables"].push({
      target,
      title,
      level: Number(head?.[1] || 1),
    });
    const start =
      '<w:bookmarkStart w:id="' + id + '" w:name="' + target + '"/>';
    return (
      raw.includes("</w:pPr>")
        ? raw.replace("</w:pPr>", "</w:pPr>" + start)
        : raw.replace("<w:p>", "<w:p>" + start)
    ).replace("</w:p>", '<w:bookmarkEnd w:id="' + id + '"/></w:p>');
  });
  const width =
    11906 -
    twips(format.margins.left) -
    twips(format.margins.right) -
    twips(format.gutter || 0);
  return marked.replace(
    /<bsIndex kind="(toc|figures|tables)"\/>/g,
    (_, kind) => {
      const code =
        kind === "toc"
          ? 'TOC \\o "1-3" \\h \\z \\u'
          : 'TOC \\c "' +
            (kind === "figures"
              ? "Figure"
              : language === "en"
                ? "Table"
                : "Tableau") +
            '" \\h';
      const entries = lists[kind].length
        ? lists[kind]
        : [{ title: "—", level: 1 }];
      return entries
        .map(({ target, title, level }, i) => {
          const begin =
            i === 0
              ? field("begin") +
                '<w:r><w:instrText xml:space="preserve"> ' +
                esc(code) +
                " </w:instrText></w:r>" +
                field("separate")
              : "";
          const item = "<w:r><w:t>" + esc(title) + "</w:t></w:r>";
          const link = target
            ? '<w:hyperlink w:anchor="' +
              target +
              '">' +
              item +
              '</w:hyperlink><w:r><w:tab/></w:r><w:fldSimple w:instr="PAGEREF ' +
              target +
              ' \\h"><w:r><w:t></w:t></w:r></w:fldSimple>'
            : item;
          return (
            '<w:p><w:pPr><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="' +
            width +
            '"/></w:tabs><w:spacing w:before="0" w:after="40" w:line="260" w:lineRule="auto"/><w:ind w:left="' +
            (level - 1) * 180 +
            '"/><w:jc w:val="left"/></w:pPr>' +
            begin +
            link +
            (i === entries.length - 1 ? field("end") : "") +
            "</w:p>"
          );
        })
        .join("");
    },
  );
}
