import { post } from "./client.js";
const wordType =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
function packet(file, corrected, coverIssue, logo) {
  const worker = new Worker(
    new URL("./report-packet-worker.js", import.meta.url),
    { type: "module" },
  );
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => {
      worker.terminate();
      if (data.error) reject(Error(data.error));
      else resolve(new Blob([data.result], { type: wordType }));
    };
    worker.onerror = () => {
      worker.terminate();
      reject(Error("La correction du document a échoué."));
    };
    worker.postMessage({ file, corrected, coverIssue, logo });
  });
}
export async function correctReportFile(file, fields, logo) {
  if (fields.issue === "cover-logo-missing" && logo)
    return packet(file, null, fields.issue, logo);
  if (
    [
      "cover-shape-border",
      "cover-shape-background",
      "cover-page-background",
    ].includes(fields.issue)
  )
    return packet(file, null, fields.issue);
  const reduced = await packet(file);
  const edited = await post(
    "fix",
    {
      ...fields,
      file: new File([reduced], "rapport.docx", { type: wordType }),
      kind: "report",
    },
    true,
  );
  return packet(file, edited);
}
