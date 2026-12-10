export const minimumWords = 8;
const wordPattern = /[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu;
export function words(text) {
  return Array.from(text.matchAll(wordPattern), (match) => ({
    key: match[0]
      .normalize("NFKD")
      .toLowerCase()
      .replace(/\p{M}|\u0640/gu, ""),
    start: match.index,
    end: match.index + match[0].length,
  }));
}
// A suffix automaton finds maximal contiguous matches in linear time, even for repetitive reports.
function referenceIndex(blocks) {
  const states = [{ length: 0, link: -1, next: new Map(), end: -1 }],
    locations = [];
  let last = 0;
  function extend(word, block) {
    const at = states.length,
      end = locations.push(block) - 1;
    states.push({
      length: states[last].length + 1,
      link: 0,
      next: new Map(),
      end,
    });
    let p = last;
    while (p >= 0 && !states[p].next.has(word)) {
      states[p].next.set(word, at);
      p = states[p].link;
    }
    if (p >= 0) {
      const q = states[p].next.get(word);
      if (states[p].length + 1 === states[q].length) states[at].link = q;
      else {
        const clone = states.length;
        states.push({
          ...states[q],
          length: states[p].length + 1,
          next: new Map(states[q].next),
        });
        while (p >= 0 && states[p].next.get(word) === q) {
          states[p].next.set(word, clone);
          p = states[p].link;
        }
        states[q].link = states[at].link = clone;
      }
    }
    last = at;
  }
  blocks.forEach((b, i) => {
    if (i) extend(null, -1);
    for (const t of words(b.text)) extend(t.key, i);
  });
  return { states, locations };
}
function spans(tokens, index) {
  const { states, locations } = index,
    found = [];
  let state = 0,
    length = 0,
    previous = null;
  for (let i = 0; i < tokens.length; i++) {
    const w = tokens[i].key;
    while (state && !states[state].next.has(w)) {
      state = states[state].link;
      length = Math.min(length, states[state].length);
    }
    if (states[state].next.has(w)) {
      state = states[state].next.get(w);
      length++;
    } else {
      state = 0;
      length = 0;
    }
    const start = i - length + 1;
    if (previous && (!length || start > previous.first)) {
      found.push(previous);
      previous = null;
    }
    if (length >= minimumWords)
      previous = {
        first: start,
        last: i,
        sourceBlock: locations[states[state].end],
      };
  }
  if (previous) found.push(previous);
  return found;
}
export function compareSources(blocks, sources) {
  const tokens = blocks.map((b) => words(b.text)),
    coverage = tokens.map((t) => new Int32Array(t.length + 1));
  const matches = [];
  for (const [sourceIndex, source] of sources.entries()) {
    const idx = referenceIndex(source.blocks);
    tokens.forEach((t, i) => {
      for (const hit of spans(t, idx)) {
        const start = t[hit.first].start,
          end = t[hit.last].end;
        coverage[i][hit.first]++;
        coverage[i][hit.last + 1]--;
        matches.push({
          block: i,
          start,
          end,
          count: hit.last - hit.first + 1,
          source: sourceIndex,
          reference: source.blocks[hit.sourceBlock].loc,
        });
      }
    });
  }
  let shared = 0,
    total = 0;
  tokens.forEach((t, i) => {
    total += t.length;
    let depth = 0;
    for (let j = 0; j < t.length; j++) {
      depth += coverage[i][j];
      if (depth) shared++;
    }
  });
  matches.sort(
    (a, b) => a.block - b.block || a.start - b.start || b.count - a.count,
  );
  return { total, shared, matches };
}
export function searchProbes(blocks) {
  const passages = blocks.flatMap((b, index) => {
    const tokens = words(b.text);
    if (tokens.length < minimumWords) return [];
    return Array.from(
      { length: Math.ceil((tokens.length - minimumWords + 1) / 24) },
      (_, i) => {
        const start = i * 24;
        return {
          text: b.text
            .slice(tokens[start].start, tokens[start + minimumWords - 1].end)
            .replace(/\s+/g, " "),
          block: index,
        };
      },
    );
  });
  const count = Math.min(5, passages.length);
  return [
    ...new Set(
      Array.from(
        { length: count },
        (_, i) =>
          passages[
            Math.round((i * (passages.length - 1)) / Math.max(1, count - 1))
          ].text,
      ),
    ),
  ];
}
