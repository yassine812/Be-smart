import { readPdfLayout } from "./pdf-layout.js";
import { pictureCollector } from "./pdf-pictures.js";
import { structuredPdfWord } from "./pdf-word.js";
export async function importPdfReport(
  file,
  section,
  track,
  language,
  onProgress,
) {
  const layout = await readPdfLayout(file, {
    onPage: pictureCollector(),
    onProgress,
  });
  const bytes = structuredPdfWord(layout, section, track, language);
  return {
    file: new File([bytes], file.name.replace(/\.pdf$/i, ".docx"), {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    }),
    pageSizes: layout.pages.map((p) => [p.width, p.height]),
    textPages: layout.pages.filter((p) => p.blocks.some((b) => b.text.trim()))
      .length,
  };
}
