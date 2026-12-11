import React, { useState } from "react";
import {
  Columns2,
  ListTree,
  RefreshCw,
  Hash,
  TextQuote,
  Table2,
  Pilcrow,
  FilePlus2,
  AlignVerticalSpaceAround,
  Scaling,
} from "lucide-react";
export default function ReportRibbon({ engine, en, openDialog }) {
  const [tab, setTab] = useState("layout"),
    [notice, setNotice] = useState("");
  const tr = (fr, eng) => (en ? eng : fr);
  function command(payload) {
    const result = engine?.exec(payload);
    setNotice(
      result?.ok
        ? ""
        : tr(
            "Placez le curseur dans un paragraphe modifiable.",
            "Place the cursor in an editable paragraph.",
          ),
    );
  }
  const actions =
    tab === "layout"
      ? [
          [
            Scaling,
            tr("Marges et orientation", "Margins & orientation"),
            () => openDialog("page"),
          ],
          [
            Pilcrow,
            tr("Paragraphe", "Paragraph"),
            () => openDialog("paragraph"),
          ],
          [
            AlignVerticalSpaceAround,
            tr("Interligne 1,5", "1.5 line spacing"),
            () =>
              command({ type: "setLineSpacing", rule: "multiple", value: 1.5 }),
          ],
        ]
      : [
          [
            ListTree,
            RefreshCw,
            Hash,
            TextQuote,
            tr("Table des matières", "Table of contents"),
            () => command({ type: "insertToc" }),
          ],
          [
            RefreshCw,
            tr("Actualiser le sommaire", "Update contents"),
            () => command({ type: "refreshToc", mode: "entire" }),
          ],
          [
            TextQuote,
            tr("Note de bas de page", "Footnote"),
            () => command({ type: "insertNote", noteKind: "footnote" }),
          ],
          [
            Hash,
            tr("Numéro de page au curseur", "Page number at cursor"),
            () => command({ type: "insertPageField", field: "PAGE" }),
          ],
          [
            Table2,
            tr("Tableau 3 × 3", "3 × 3 table"),
            () => command({ type: "insertTable", rows: 3, cols: 3 }),
          ],
          [
            FilePlus2,
            tr("Saut de page", "Page break"),
            () => command({ type: "insertBreak", kind: "page" }),
          ],
        ];
  return (
    <div className="report-ribbon">
      <div
        className="ribbon-tabs"
        role="group"
        aria-label={tr("Outils du rapport", "Report tools")}
      >
        <Columns2 size={15} />
        {[
          ["layout", tr("Mise en page", "Layout")],
          ["insert", tr("Insertion et références", "Insert & references")],
        ].map(([id, name]) => (
          <button
            key={id}
            aria-pressed={tab === id}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setTab(id);
              setNotice("");
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="ribbon-actions">
        {actions.map(([Icon, label, run]) => (
          <button
            disabled={!engine}
            key={label}
            onMouseDown={(e) => e.preventDefault()}
            onClick={run}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>
      {notice && <small role="status">{notice}</small>}
    </div>
  );
}
