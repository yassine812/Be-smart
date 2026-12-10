import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { zipSync, unzipSync } from "fflate";
import { enableSlideNotes } from "../lib/slide-notes.js";
import { P, R, attr, part, setPart, tags } from "../lib/office.js";

const fixture = await readFile(
  new URL("../public/exemples/exemple.pptx", import.meta.url),
);
const presentation = "ppt/presentation.xml";
const relationships = "ppt/_rels/presentation.xml.rels";
const contentTypes = "[Content_Types].xml";
function remove(el) {
  el.parentNode.removeChild(el);
}

test("Un masque de notes existant et les diapositives restent intacts", () => {
  assert.equal(enableSlideNotes(fixture), fixture);
});

test("Une présentation sans masque accepte un nouveau masque partagé avec son thème", () => {
  const files = unzipSync(fixture);
  const doc = part(files, presentation),
    rels = part(files, relationships);
  const types = part(files, contentTypes);
  remove(tags(doc, P, "notesMasterIdLst")[0]);
  for (const r of tags(
    rels,
    rels.documentElement.namespaceURI,
    "Relationship",
  )) {
    if (r.getAttribute("Type") === R + "/notesMaster") remove(r);
  }
  for (const o of tags(types, types.documentElement.namespaceURI, "Override")) {
    if (o.getAttribute("ContentType").endsWith(".notesMaster+xml")) remove(o);
  }
  for (const key of Object.keys(files))
    if (key.startsWith("ppt/notesMasters/")) delete files[key];
  setPart(files, presentation, doc);
  setPart(files, relationships, rels);
  setPart(files, contentTypes, types);
  const prepared = enableSlideNotes(zipSync(files));
  assert.equal(enableSlideNotes(prepared), prepared);
  const result = unzipSync(prepared);
  const deck = part(result, presentation);
  const id = attr(tags(deck, P, "notesMasterId")[0], R, "id");
  const links = part(result, relationships);
  const link = tags(
    links,
    links.documentElement.namespaceURI,
    "Relationship",
  ).find((r) => r.getAttribute("Id") === id);
  assert.equal(link.getAttribute("Type"), R + "/notesMaster");
  const target = "ppt/" + link.getAttribute("Target");
  assert.deepEqual(
    tags(part(result, target), P, "ph").map((n) => n.getAttribute("type")),
    ["sldImg", "body"],
  );
  const masterRels = part(
    result,
    target.replace(/\/([^/]+)$/, "/_rels/$1.rels"),
  );
  const theme = tags(
    masterRels,
    masterRels.documentElement.namespaceURI,
    "Relationship",
  )[0];
  assert.equal(theme.getAttribute("Type"), R + "/theme");
  assert.ok(result[theme.getAttribute("Target").slice(1)]);
  for (const key of Object.keys(files)) {
    if (![presentation, relationships, contentTypes].includes(key))
      assert.deepEqual(result[key], files[key], key);
  }
});
