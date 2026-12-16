// The wiki's engine worker (#3241): the card engine (the game's core in WebAssembly) runs here, off the page's thread, so
// the page answers a click while a class is drawn or the others are preloaded. Copied into the site as wiki-worker.js by
// Wiki/build.py. The page sends one job at a time (index.html's queue puts a clicked class first): a unit's drawing
// (wiki.mjs drawUnit, the call loadWiki makes in the WIKI check) or, later, its pack standard (unitStandard). With no
// worker the page makes the same calls on its own engine.
// In: { init: { framework, version } } (load the engine), { all: [{ file, text, parked }] } (every pack file, for the
// standard), { key, kind: 'draw' | 'standard', files }. Out: { ready, backdrops } once loaded, { key, kind, answer, ms }
// (a drawing's { groups, errors }, or a standard's { <group id>: [lines] }) or { key, kind, error }, and { initError }.
import { loadEngine } from './engine.js';
import { drawUnit, unitStandard } from './wiki.js';
import { standardRequest } from './standard.js';

let ready = null, all = [];
const memo = new Map(), groups = new Map();   // CardNames per pack text; each drawn unit's groups, for its standard

self.onmessage = async ({ data }) => {
  if (data?.init) {
    ready = loadEngine(data.init.framework, data.init.version);
    ready.then(engine => self.postMessage({ ready: true, backdrops: engine.Backdrops() }),
      e => self.postMessage({ initError: String(e?.message || e) }));
    return;
  }
  if (data?.all) { all = data.all; return; }
  const { key, kind, files } = data;
  try {
    const engine = await ready;
    const t0 = performance.now();
    let answer;
    if (kind === 'standard') answer = unitStandard(engine, groups.get(key) || [], files, all, standardRequest, memo);
    else {
      const drawn = drawUnit(engine, files);
      groups.set(key, drawn.groups);
      answer = { groups: drawn.groups, errors: drawn.errors };   // the page holds the texts already
    }
    self.postMessage({ key, kind, answer, ms: Math.round(performance.now() - t0) });
  } catch (e) {
    self.postMessage({ key, kind, error: String(e?.message || e) });
  }
};
