import React, { useRef, useState } from "react";
import { DocxEditor, useFonts } from "@docx-editor.dev/react";
import { createDocumentSearch } from "@docx-editor.dev/core/editor";
import { packagedFonts } from "@docx-editor.dev/fonts";
import fr from "@docx-editor.dev/i18n/fr";
import "@docx-editor.dev/core/styles/editor.css";
const fontPack = packagedFonts();
const fit = { type: "fit", fit: "pageWidth", maxZoom: 1 };
export default function Word({ bytes, title, host, language }) {
  const [documentTitle, setDocumentTitle] = useState(title);
  const ref = useRef(null),
    fonts = useFonts(fontPack);
  return (
    <DocxEditor
      ref={ref}
      document={bytes}
      title={documentTitle}
      fonts={fonts}
      mode="edit"
      i18n={language === "en" ? undefined : fr}
      locale={language === "en" ? "en-GB" : "fr-TN"}
      zoomMode={fit}
      menu={{ reportIssue: false }}
      rulers
      onOpen={() => host.open()}
      onSave={() => host.download()}
      onReady={(editor) =>
        host.ready({
          save: () => ref.current.save(),
          rename: setDocumentTitle,
          focusLocation(where) {
            const text = where
              .match(/«\s*(.+?)\s*»/)?.[1]
              ?.replace(/…$/, "")
              .trim();
            if (!text) return false;
            const search = createDocumentSearch(editor);
            const found = search.find(text, {
              selectFirst: true,
              highlight: "active",
            });
            return !!found && (found.count ?? found.length ?? 1) > 0;
          },
        })
      }
      onChange={(change) => {
        if (change.source !== "load") host.changed();
      }}
    />
  );
}
