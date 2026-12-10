import React, { useRef } from "react";
import { packagedFonts } from "@docx-editor.dev/fonts";
import { PptxEditor, useFonts } from "@pptx-editor.dev/react";
import "@pptx-editor.dev/core/styles/editor.css";
import french from "./slides-fr.js";
export { enableSlideNotes as prepare } from "../lib/slide-notes.js";
const fontPack = packagedFonts();
export default function Slides({ bytes, host, language }) {
  const fonts = useFonts(fontPack);
  const ref = useRef(null),
    revision = useRef(null);
  return (
    <PptxEditor
      ref={ref}
      fonts={fonts}
      document={bytes}
      mode="edit"
      locale={language === "en" ? undefined : french}
      menu
      colorMode="light"
      onReady={(editor) =>
        host.ready({
          save: () => ref.current.save(),
          focusLocation(where, anchor) {
            const index =
              anchor?.slide ??
              Number(where?.match(/diapositive\s+(\d+)/i)?.[1]) - 1;
            if (!Number.isInteger(index) || index < 0) return false;
            editor.goToSlide(index);
            return true;
          },
        })
      }
      onChange={(editor) => {
        const state = editor.snapshot();
        if (state.status === "error") {
          host.error(
            "Impossible de lire la présentation. Vérifiez le fichier PowerPoint.",
          );
          return;
        }
        if (state.status !== "ready") return;
        const next = editor.getDocumentHandle()?.revision;
        if (
          next != null &&
          revision.current != null &&
          revision.current !== next
        )
          host.changed();
        revision.current = next;
      }}
    />
  );
}
