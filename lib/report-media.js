import logos from "../data/faculty-logos.json" with { type: "json" };
import { imageRun } from "./word-picture.js";
import { R, esc } from "./office.js";
import { diagramTypes } from "./project-figures.js";
export const facultyLogo = (section) => logos[section]?.png || "";
export function pngInfo(base64) {
  if (
    typeof base64 !== "string" ||
    base64.length > 480000 ||
    !/^[a-z0-9+/]+=*$/i.test(base64)
  )
    throw Error("Image PNG invalide.");
  const bytes = Uint8Array.from(atob(base64), (s) => s.charCodeAt(0));
  if (
    bytes.length < 33 ||
    [137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82].some(
      (x, i) => x !== bytes[i],
    )
  )
    throw Error("Image PNG invalide.");
  const v = new DataView(bytes.buffer),
    width = v.getUint32(16),
    height = v.getUint32(20);
  if (!width || !height || width > 2400 || height > 2400)
    throw Error("Dimensions de l’image invalides.");
  return { bytes, width, height };
}
export function reportMedia(b, section, figures = []) {
  let rels = "",
    id = 0;
  const files = {};
  function picture(base64, title, maxW, maxH) {
    const { width, height, bytes } = pngInfo(base64),
      scale = Math.min(maxW / width, maxH / height);
    const name = "ReportImage" + ++id,
      path = "media/" + name + ".png";
    files["word/" + path] = bytes;
    rels +=
      '<Relationship Id="' +
      name +
      '" Type="' +
      R +
      '/image" Target="' +
      path +
      '"/>';
    return (
      '<w:p><w:pPr><w:keepNext/><w:jc w:val="center"/></w:pPr>' +
      imageRun(id, width * scale, height * scale, name, title) +
      "</w:p>"
    );
  }
  const cover =
    b.reportVersion &&
    ((b.logoSchool === section && b.facultyLogo) || facultyLogo(section));
  const logo = cover ? picture(cover, "Logo de l’établissement", 115, 70) : "";
  const blocks = figures.map((f, i) => {
    const name = f.caption || diagramTypes[f.type][b.language === "en" ? 1 : 0];
    return (
      picture(f.png, name, 405, 320) +
      '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:t xml:space="preserve">Figure </w:t></w:r><w:fldSimple w:instr="SEQ Figure \\* ARABIC"><w:r><w:t>' +
      (i + 1) +
      '</w:t></w:r></w:fldSimple><w:r><w:t xml:space="preserve"> – ' +
      esc(name) +
      "</w:t></w:r></w:p>"
    );
  });
  return {
    logo,
    blocks,
    files,
    rels,
    types: id ? '<Default Extension="png" ContentType="image/png"/>' : "",
  };
}
