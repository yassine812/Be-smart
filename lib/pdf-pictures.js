// Crop embedded illustrations from the actual rendered page, respecting PDF
// rotation, clipping and colour transforms. Leave text-bearing backdrops in
// the original viewer to avoid duplicating a page behind its editable text.
function imageAreas(page, ops, lib) {
  const { OPS, Util } = lib,
    viewport = page.getViewport({ scale: 1 }),
    stack = [],
    areas = [];
  let matrix = viewport.transform;
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i],
      args = ops.argsArray[i];
    if (fn === OPS.save || fn === OPS.paintFormXObjectBegin) {
      stack.push(matrix);
      if (fn === OPS.paintFormXObjectBegin && args?.[0])
        matrix = Util.transform(matrix, args[0]);
      continue;
    }
    if (fn === OPS.restore || fn === OPS.paintFormXObjectEnd) {
      matrix = stack.pop() || viewport.transform;
      continue;
    }
    if (fn === OPS.transform) {
      matrix = Util.transform(matrix, args);
      continue;
    }
    if (fn !== OPS.paintImageXObject && fn !== OPS.paintInlineImageXObject)
      continue;
    const [a, b, c, d, e, f] = matrix;
    const x = Math.max(0, Math.min(e, e + a, e + c, e + a + c)),
      y = Math.max(0, Math.min(f, f + b, f + d, f + b + d));
    const width =
        Math.min(viewport.width, Math.max(e, e + a, e + c, e + a + c)) - x,
      height =
        Math.min(viewport.height, Math.max(f, f + b, f + d, f + b + d)) - y;
    if (width >= 16 && height >= 12) areas.push({ x, y, width, height });
  }
  return areas;
}
function overlapping(a, b) {
  return (
    Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))
  );
}
export function pictureCollector() {
  let budget = 4 * 1024 * 1024;
  return async (page, model, pdf) => {
    if (budget < 1200 || typeof document === "undefined") return;
    let canvas, crop;
    try {
      const noText = !model.blocks.some((b) => b.text.trim());
      const candidates = noText
        ? [{ x: 0, y: 0, width: model.width, height: model.height }]
        : imageAreas(page, await page.getOperatorList(), pdf);
      const selected = [];
      for (const rect of candidates) {
        const duplicatesText = model.blocks.some(
          (b) =>
            b.text.trim().length > 10 &&
            overlapping(rect, b) > b.width * b.height * 0.65,
        );
        if (
          duplicatesText ||
          selected.some(
            (r) => overlapping(rect, r) > 0.9 * rect.width * rect.height,
          )
        )
          continue;
        selected.push(rect);
      }
      if (!selected.length) return;
      const scale = Math.min(1.5, 1400 / Math.max(model.width, model.height)),
        viewport = page.getViewport({ scale });
      canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({
        canvas,
        viewport,
        annotationMode: pdf.AnnotationMode.DISABLE,
      }).promise;
      crop = document.createElement("canvas");
      for (const rect of selected) {
        crop.width = Math.max(1, Math.round(rect.width * scale));
        crop.height = Math.max(1, Math.round(rect.height * scale));
        crop
          .getContext("2d")
          .drawImage(
            canvas,
            rect.x * scale,
            rect.y * scale,
            crop.width,
            crop.height,
            0,
            0,
            crop.width,
            crop.height,
          );
        const blob = await new Promise((resolve) =>
          crop.toBlob(resolve, "image/jpeg", 0.82),
        );
        if (!blob || blob.size > budget) continue;
        budget -= blob.size;
        (model.pictures ??= []).push({
          ...rect,
          bytes: new Uint8Array(await blob.arrayBuffer()),
        });
      }
    } catch {
      /* Unsupported artwork remains available on the original page. */
    } finally {
      if (canvas) canvas.width = 0;
      if (crop) crop.width = 0;
    }
  };
}

// Graphics evidence is collected before the lossy crop/export. Raster images,
// image masks and vector artwork may depict a logo even when no crop survives.
function framePath(data) {
  // pdf.js may begin a rectangle midway along an edge and revisit that point.
  if (!data?.length || data.length > 24 || data[0] !== 0) return false;
  const points = [];
  for (let i = 0; i < data.length; ) {
    const cmd = data[i++];
    if (cmd === 4 && i === data.length) break;
    if ((cmd !== 0 || points.length) && cmd !== 1) return false;
    points.push([data[i++], data[i++]]);
  }
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...ys),
    bottom = Math.max(...ys);
  return points.every(([x, y], i) => {
    const [px, py] = points[(i + 1) % points.length];
    return (
      (x === px && (x === left || x === right)) ||
      (y === py && (y === top || y === bottom))
    );
  });
}
export function pdfCoverArtwork(ops, lib, viewport) {
  const { OPS, Util } = lib;
  const graphicOps = new Set(
    Object.entries(OPS)
      .filter(([name]) => /^(paint.*Image|shadingFill|rawFillPath)/.test(name))
      .map(([, code]) => code),
  );
  const stack = [];
  let matrix = viewport?.transform || [1, 0, 0, 1, 0, 0],
    plainMarks = 0;
  for (let i = 0; i < ops.fnArray.length; i++) {
    const op = ops.fnArray[i],
      args = ops.argsArray[i];
    if (op === OPS.save || op === OPS.paintFormXObjectBegin) {
      stack.push(matrix);
      if (op === OPS.paintFormXObjectBegin && args?.[0])
        matrix = Util.transform(matrix, args[0]);
    } else if (op === OPS.restore || op === OPS.paintFormXObjectEnd)
      matrix = stack.pop() || matrix;
    else if (op === OPS.transform) matrix = Util.transform(matrix, args);
    if (graphicOps.has(op)) return "possible";
    if (op !== OPS.constructPath) continue;
    const [paint, paths, bounds] = args || [];
    if (paint === OPS.endPath) continue;
    if (!framePath(paths?.[0]) || ++plainMarks > 48) return "possible";
    if (viewport && bounds?.length === 4) {
      const [a, b, c, d, e, f] = matrix,
        [x0, y0, x1, y1] = bounds;
      const corners = [
        [x0, y0],
        [x0, y1],
        [x1, y0],
        [x1, y1],
      ];
      const xs = corners.map(([x, y]) => a * x + c * y + e),
        ys = corners.map(([x, y]) => b * x + d * y + f);
      const width =
          Math.min(viewport.width, Math.max(...xs)) -
          Math.max(0, Math.min(...xs)),
        height =
          Math.min(viewport.height, Math.max(...ys)) -
          Math.max(0, Math.min(...ys));
      // Retain compact filled graphics. A full-page backdrop or a thin
      // divider, including the visible sliver of an off-sheet box, is decor.
      if (
        width > 3 &&
        height > 3 &&
        (width < viewport.width * 0.7 || height < viewport.height * 0.7) &&
        paint !== OPS.stroke
      )
        return "possible";
    }
  }
  return "none";
}
