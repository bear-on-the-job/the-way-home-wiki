// The pack standard's request (#2744): what the Class Editor, the wiki and the parity check ask the engine's Standard
// (Headless/CardText/CardEngineApi.cs), built one way for all three, as Headless/WikiExport's StandardRequest builds it
// on .NET. The checker is the game's own C# (PackStandard over PackRules, the tests' one checker): no rule is here.

/**
 * The request for one class: its stem, its two files' text and every other pack's card names by the pack that holds
 * it, a shipped pack as `knight.cards`, a parked one as `parked rogue.cards` (the name rule's holders, as the tests
 * write them). `packs`: `[{ file, text, parked }]`, every pack file the page knows; `cardNames(text)`: the engine's
 * CardNames answer (a JSON array) of a `.cards` text.
 */
export function standardRequest(pack, cardsText, traitsText, packs, cardNames) {
  const others = packs
    .filter(p => p.file.endsWith('.cards') && !(p.parked && p.file === pack + '.cards'))
    .map(p => ({ holder: (p.parked ? 'parked ' : '') + p.file, names: JSON.parse(cardNames(p.text)) }));
  // The loaded trait groups' names (#2774): no package of the equipment pack may take one.
  // A .traits file may carry // and /* */ comments, which the C# loader ignores (#2911): strip them, outside strings.
  // The loader also takes a trailing comma before ] or }: drop it, outside strings, once the comments are gone.
  const stripComments = text => text
    .replace(/("(?:[^"\\]|\\.)*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m, str) => str ?? ' ')
    .replace(/("(?:[^"\\]|\\.)*")|,(\s*[\]}])/g, (m, str, close) => str ?? close);
  const groups = packs
    .filter(p => p.file.endsWith('.traits') && !p.parked)
    .flatMap(p => { try { return (JSON.parse(stripComments(p.text)).traitGroups || []).map(g => g?.name).filter(n => typeof n === 'string'); } catch { return []; } });
  return JSON.stringify({ pack, cards: cardsText ?? '', traits: traitsText ?? '', others, groups });
}

/** The findings of a Standard answer by the card or trait they name: Map(`card:<name>` or `trait:<name>` -> [text]); the rest under ''. */
export function findingsByItem(answer) {
  const by = new Map();
  for (const f of answer?.findings || []) {
    const key = f.item ? `${f.kind}:${f.item}` : '';
    if (!by.has(key)) by.set(key, []);
    by.get(key).push(f.text);
  }
  for (const e of answer?.errors || []) {
    if (!by.has('')) by.set('', []);
    by.get('').push(e);
  }
  return by;
}
