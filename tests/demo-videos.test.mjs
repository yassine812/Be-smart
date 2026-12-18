import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const asset = (filename) =>
  new URL("../public/demos/" + filename, import.meta.url);
for (const id of ["tour", "report", "slides", "ai", "studio", "sim", "rewrite"]) {
  test(
    "Démo " +
      id +
      " · lecture progressive, affiche et sous-titres synchronisés",
    async () => {
      const mp4 = await readFile(asset(id + ".mp4"));
      const metadata = mp4.indexOf("moov");
      assert.ok(metadata > 0 && metadata < mp4.indexOf("mdat"));
      assert.ok(mp4.includes("avc1") && mp4.includes("mp4a"));
      const poster = await readFile(asset(id + ".webp"));
      assert.equal(poster.toString("ascii", 8, 12), "WEBP");
      const languages = id === "report" ? ["fr", "en", "ar-TN"] : ["fr", "en"];
      const cues = await Promise.all(
        languages.map(async (language) => {
          const source = await readFile(
            asset(id + "." + language + ".vtt"),
            "utf8",
          );
          assert.ok(source.startsWith("WEBVTT\n\n"));
          const ranges = source.trim().split("\n\n").slice(1);
          assert.ok(ranges.length > 5);
          let previous = 0;
          return ranges.map((block) => {
            const [timing, ...caption] = block.split("\n");
            assert.ok(caption.join(" ").trim());
            const [start, end] = timing
              .split(" --> ")
              .map((value) =>
                value.split(":").reduce((t, n) => 60 * t + Number(n), 0),
              );
            assert.ok(start >= previous && end > start);
            previous = end;
            return timing;
          });
        }),
      );
      for (const track of cues.slice(1)) assert.deepEqual(track, cues[0]);
    },
  );
}
