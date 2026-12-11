import { sources } from "../../../../lib/catalog";
import { guidePreview } from "../../../../lib/guide-preview";

export async function GET(request, { params }) {
  const { id } = await params;
  const guide = sources.find((source) => source.id === id);
  const preview = guidePreview(guide);
  if (!preview || preview.folder) return new Response(null, { status: 404 });
  try {
    const original = new URL(guide.url);
    let url = original;
    const signal = AbortSignal.any([
      request.signal,
      AbortSignal.timeout(18000),
    ]);
    for (let i = 0; i < 4; i++) {
      const result = await fetch(url, {
        redirect: "manual",
        cache: "no-store",
        signal,
      });
      if (result.status >= 300 && result.status < 400) {
        const href = result.headers.get("location");
        await result.body?.cancel();
        if (!href) break;
        url = new URL(href, url);
        if (url.origin !== original.origin) break;
        continue;
      }
      if (!result.ok || !result.body) break;
      const maxSize = 24 * 1024 * 1024;
      if (Number(result.headers.get("content-length")) > maxSize) {
        await result.body.cancel();
        break;
      }
      const reader = result.body.getReader();
      const prefix = [];
      let size = 0;
      while (size < 1024) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        prefix.push(value);
      }
      if (
        !(await new Blob(prefix).slice(0, 1024).text()).includes("%PDF-") ||
        size > maxSize
      ) {
        await reader.cancel();
        break;
      }
      const stream = new ReadableStream({
        start(controller) {
          for (const chunk of prefix) controller.enqueue(chunk);
        },
        async pull(controller) {
          const { value, done } = await reader.read();
          if (done) return controller.close();
          size += value.byteLength;
          if (size > maxSize) {
            await reader.cancel();
            throw Error("PDF trop volumineux.");
          }
          controller.enqueue(value);
        },
        cancel(reason) {
          return reader.cancel(reason);
        },
      });
      return new Response(stream, {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": 'inline; filename="' + guide.id + '.pdf"',
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "public, max-age=3600, s-maxage=86400",
        },
      });
    }
  } catch {
    /* The institution may be offline or its URL may have changed. */
  }
  return new Response(null, { status: 502 });
}
