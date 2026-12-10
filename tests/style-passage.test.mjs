import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { strFromU8, zipSync } from "fflate";
import { openOffice, setPart, tags, W, A } from "../lib/office.js";
import { officePassages, reviseOfficePassage } from "../lib/style-passage.js";

for (const [kind, ext, ns, prefix] of [
  ["report", "docx", W, "w"],
  ["slides", "pptx", A, "a"],
]) {
  test(
    kind +
      " edits one anchored passage and preserves the adjacent formatting and other parts",
    () => {
      const bytes = readFileSync(
        new URL("../public/exemples/exemple." + ext, import.meta.url),
      );
      const office = openOffice(bytes, kind);
      const part = office.doc || office.slides[0];
      const path = office.path || office.paths[0];
      const p = tags(part, ns, "p").find((el) => tags(el, ns, "t").length);
      const run = tags(p, ns, "t")[0].parentNode;
      const text = tags(run, ns, "t")[0];
      text.textContent = "Résultat : ";
      const second = run.cloneNode(true);
      tags(second, ns, "t")[0].textContent = "cinq jours.";
      let pr = tags(second, ns, "rPr")[0];
      if (!pr) {
        pr = part.createElementNS(ns, prefix + ":rPr");
        second.insertBefore(pr, second.firstChild);
      }
      if (kind === "report") pr.appendChild(part.createElementNS(W, "w:b"));
      else {
        pr.setAttribute("b", "1");
        pr.setAttribute("i", "1");
      }
      p.insertBefore(second, run.nextSibling);
      setPart(office.files, path, part);
      const source = zipSync(office.files);
      const passages = officePassages(openOffice(source, kind));
      const selected = passages.find((item) =>
        item.text.startsWith("Résultat : cinq jours."),
      );
      for (const [original, replacement] of [
        ["cinq", "six"],
        ["cinq", "cinquante"],
        ["jours", "jour"],
      ]) {
        const updated = openOffice(
          reviseOfficePassage(source, kind, selected, original, replacement),
          kind,
        );
        const updatedP = tags(updated.doc || updated.slides[0], ns, "p")[
          selected.paragraph
        ];
        assert.equal(tags(updatedP, ns, "t")[0].textContent, "Résultat : ");
        assert.equal(
          tags(updatedP, ns, "t")[1].textContent,
          "cinq jours.".replace(original, replacement),
        );
        assert.equal(
          kind === "report"
            ? tags(updatedP, W, "b").length > 0
            : tags(updatedP, A, "rPr").some(
                (el) => el.getAttribute("b") === "1",
              ),
          true,
        );
        for (const name of Object.keys(office.files).filter(
          (name) => name !== path,
        ))
          assert.deepEqual(updated.files[name], office.files[name]);
      }
      assert.throws(
        () =>
          reviseOfficePassage(
            source,
            kind,
            selected,
            "Résultat : cinq",
            "Bilan de six",
          ),
        /remplacement fidèle/,
      );
      assert.throws(
        () =>
          reviseOfficePassage(
            source,
            kind,
            { ...selected, text: "autre" },
            "cinq",
            "six",
          ),
        /une seule fois/,
      );
      assert.ok(strFromU8(office.files[path]).includes("cinq jours."));
    },
  );
}
