import {
  programKey,
  genericSchool,
  genericProgram,
  normalize,
  programName,
  schoolName,
  schoolFor,
  validSelection,
  matchingGuides,
  profileFor,
} from "./catalog.js";
import { openingDetails } from "./report-plan.js";

export function reportProgramme(blocks, section, track, manual = false) {
  const cover = [];
  for (const { text } of blocks.slice(0, 100)) {
    if (
      cover.length &&
      /^(remerciements|sommaire|table des matières|introduction générale|acknowledgements|table of contents)$/i.test(
        text.trim(),
      )
    )
      break;
    if (text.trim()) cover.push(text.trim());
    if (cover.join(" ").length > 4000) break;
  }
  const found = openingDetails(cover.join("\n"), "", "");
  if (!manual && found.section) {
    const degree = cover
      .map(
        (s) =>
          s.match(
            /(?:^|[:：]\s*|obtention (?:de |du |d.une? ))((?:licence|mast[eè]re|master|dipl[oô]me national d.ing[eé]nieur)\b[^:;]{2,145})$/i,
          )?.[1],
      )
      .find(Boolean);
    let chosen = found.track;
    if (chosen && degree) {
      const program = schoolFor(found.section)?.programs.find(
        (p) => programKey(p) === chosen,
      );
      if (
        program &&
        !normalize(degree).includes(normalize(program.degree).split(" ")[0])
      )
        chosen = "";
    }
    if (
      !chosen &&
      section === found.section &&
      validSelection(section, track) &&
      track !== genericProgram
    )
      chosen = track;
    section = found.section;
    track = chosen || (degree ? "libre:" + degree : genericProgram);
  }
  if (!validSelection(section, track)) {
    section = genericSchool;
    track = genericProgram;
  }
  const g = profileFor(section, track);
  return {
    section,
    track,
    school: section === genericSchool ? "" : schoolName(section),
    programme: track === genericProgram ? "" : programName(section, track),
    guides: [
      ...new Set([
        ...matchingGuides(section, track, "report").map((x) => x.title),
        ...(g.formatGuide ? [g.formatGuide.title] : []),
      ]),
    ],
    detected: !manual && !!found.section,
  };
}
