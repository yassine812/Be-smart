import { A, esc } from "./office.js";
const drawing =
  "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing";
const picture = "http://schemas.openxmlformats.org/drawingml/2006/picture";
export function imageRun(
  id,
  width,
  height,
  relationship = "PdfImage" + id,
  description = "Illustration " + id,
) {
  const w = Math.round(width * 12700),
    h = Math.round(height * 12700);
  return (
    '<w:r><w:drawing><wp:inline xmlns:wp="' +
    drawing +
    '" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' +
    w +
    '" cy="' +
    h +
    '"/><wp:docPr id="' +
    id +
    '" name="' +
    esc(description) +
    '"/><wp:cNvGraphicFramePr/><a:graphic xmlns:a="' +
    A +
    '"><a:graphicData uri="' +
    picture +
    '"><pic:pic xmlns:pic="' +
    picture +
    '"><pic:nvPicPr><pic:cNvPr id="0" name="' +
    esc(description) +
    '"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="' +
    esc(relationship) +
    '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' +
    w +
    '" cy="' +
    h +
    '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>'
  );
}
