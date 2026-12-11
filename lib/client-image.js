export async function imageToPng(url, width, height) {
  const img = new Image();
  if (/^https:\/\//.test(url)) img.crossOrigin = "anonymous";
  img.src = url;
  await img.decode();
  const ratio = Math.min(
    1,
    width / img.naturalWidth,
    height / img.naturalHeight,
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png").split(",")[1];
}

export async function logoFileToPng(file, english = false) {
  if (
    !file ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 8e6
  )
    throw Error(
      english
        ? "Choose a PNG, JPEG or WebP under 8 MB."
        : "Choisissez un PNG, JPEG ou WebP de moins de 8 Mo.",
    );
  const url = URL.createObjectURL(file);
  try {
    const data = await imageToPng(url, 490, 270);
    if (data.length > 480000) throw Error();
    return data;
  } catch {
    throw Error(
      english ? "Cannot read this image." : "Impossible de lire cette image.",
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
