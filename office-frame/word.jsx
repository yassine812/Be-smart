import React, { useRef, useState } from "react";
import { DocxEditor, useFonts } from "@docx-editor.dev/react";
import { focusReportLocation, clearReportLocation } from "./word-location.js";
import { customFonts } from "@docx-editor.dev/core/editor";
import { packagedFonts } from "@docx-editor.dev/fonts";
import fr from "@docx-editor.dev/i18n/fr";
import "@docx-editor.dev/core/styles/editor.css";
const fontPack = packagedFonts();
const latinModern = customFonts({
  sources: [
    ["regular", 400, "normal"],
    ["italic", 400, "italic"],
    ["bold", 700, "normal"],
    ["bolditalic", 700, "italic"],
  ].map(([face, weight, style]) => ({
    family: "Latin Modern Roman",
    weight,
    style,
    url: "/fonts/latin-modern/lmroman10-" + face + ".otf",
  })),
});
const fit = { type: "fit", fit: "pageWidth", maxZoom: 1 };
export default function Word({ bytes, title, host, language }) {
  const [documentTitle, setDocumentTitle] = useState(title);
  const ref = useRef(null),
    fonts = useFonts(latinModern, fontPack);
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
          focusLocation: (where, anchor, edit) =>
            focusReportLocation(editor, where, anchor, edit),
          clearLocation: () => clearReportLocation(editor),
        })
      }
      onChange={(change) => {
        if (change.source !== "load") host.changed();
      }}
    />
  );
}
