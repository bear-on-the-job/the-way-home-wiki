// The wiki's model and render path (#2729): the page (Wiki/index.html) and the wiki's parity check
// (Tools/CardEditor/wiki-parity.mjs, under node) both import this module, so the check runs the page's own code.
//
// The page has no text of its own for a card or a trait. At load it fetches the raw *.cards and *.traits files the site's
// manifest.json lists (the game's content root, and each parked class pack of Docs/Classes), hands each root's files to
// the card engine (the game's core in WebAssembly, Headless/CardEngine) and gets back the groups as the game loads them,
// with every card's and trait's text written by the game's own code (Headless/CardText: CardEngineApi.Wiki ->
// WikiSite.Group -> WikiText.Card / WikiText.Trait, and per card CardEngineApi.Face). A card is drawn by the card
// editor's own face module (cardface.mjs, copied into the site as cardface.js, #2729 W2): its rules are the game's face
// text (CardFaceRules.Text) and its tooltip the game's (CardTooltipRules: the card's own panel, then one per explained
// modifier), neither reordered nor filtered here. What this module adds is the page around them: the art (a drawn scene,
// or the group's sigil backdrop), the icons, the trait hexes, the tooltips' notes, float noise in a trait's lines
// (60.000004%) shown rounded.

import { cardFaceHtml, tooltipHtml, setModifierIconUrl } from './cardface.js';

export const RARITIES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
export const TYPE_COLOR = { Attack: '#b8382f', Defense: '#3f70ad', Action: '#d6a531', Base: '#8f8278' };
export const RARITY_COLOR = { Common: '#b3aaa2', Uncommon: '#82b07c', Rare: '#74a0c8', Epic: '#a98acb', Legendary: '#d0a45c' };
const TYPE_GLYPH = { Attack: 'CrossedSwords', Defense: 'Shield', Action: 'SpellBook', Base: 'SpellBook' };
const EMBLEM = { Attack: 'EmblemAttack', Defense: 'EmblemDefense', Utility: 'EmblemUtility' };
const COLUMN_ICON = { Attack: 'CrossedSwords', Defense: 'Shield', Utility: 'SpellBook' };

export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const mask = (url, cls = '', style = '') => `<span class="mask ${cls}" style="-webkit-mask-image:url('${url}');mask-image:url('${url}');${style}"></span>`;
export const mix = (a, b, t) => {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); const [x, y] = [p(a), p(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
};

// ---------------------------------------------------------------- the manifest and the cache rules (#3236 slice 1, 12.2.1 section 1)
/**
 * The page's lists from the manifest's files (Wiki/build.py: every file with its path, source, sha256, bytes and role):
 * the shipped and parked pack paths in the manifest's order, the drawn scenes' paths and the icons' names
 * (`CrossedSwords`, `cleric/<slug>`). A manifest with no `files` (an older build) is answered as it is.
 */
export function manifestLists(m) {
  if (!m.files) return m;
  const of = role => m.files.filter(f => f.role === role).map(f => f.path);
  return { ...m, shipped: of('shipped'), parked: of('parked'), art: of('art'), icons: of('icon').map(p => p.slice('icons/'.length, -'.svg'.length)) };
}
let VERSION = '';
/** The page sets the manifest's commit once (setVersion); every file it names then loads as `<path>?v=<commit>`, so one
 *  publish's files load together whatever Pages' cache (max-age 600) still holds. Unset (the parity check), a plain path. */
export function setVersion(v) { VERSION = v || ''; }
export const asset = path => VERSION ? `${path}?v=${VERSION}` : path;

// ---------------------------------------------------------------- presentation of the game's text (from build.py)
const FLOAT = /(\d+\.\d{4,})/g;
/** A number printed with float noise (60.000004%) shown to two decimals, trailing zeros dropped. */
export const tidy = text => text ? text.replace(FLOAT, m => Number(m).toFixed(2).replace(/0+$/, '').replace(/\.$/, '')) : text;

const lines = ls => (ls || []).map(l => ({ name: l.name, color: l.color, rich: tidy(l.rich) }));

// ---------------------------------------------------------------- art: the drawn scene, or the group's sigil backdrop (#1901)
/** A scene with the sigil only, on its slot of the group's palette (the engine's drawing and palette), as a data URL. */
export function placeholder(backdrops, costType, palette, name) {
  const slot = palette[costType === 'Base' ? 'Action' : costType] || palette.Action;
  const body = backdrops.drawings[costType === 'Base' ? 'Action' : costType].split(backdrops.ground).join(slot.ground).split(backdrops.lines).join(slot.lines);
  const w = backdrops.width, h = backdrops.height;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * 2}" height="${h * 2}" preserveAspectRatio="xMidYMid slice"><title>${esc(name)}</title>${body}</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

// ---------------------------------------------------------------- the model: the engine's groups as the page shows them
/**
 * The page's groups from the engine's answers (CardEngineApi.Wiki, one per root): the shipped groups, then each parked
 * group whose id the game does not ship (the game's own is shown once). Marks the parked ones, resolves the icons and
 * the art against the manifest, and keeps the text as the engine wrote it, presented as above.
 */
export function buildGroups(shipped, parked, backdrops, manifest) {
  const lists = manifestLists(manifest);
  const art = new Set(lists.art || []), icons = new Set(lists.icons || []);
  // #3241: a card tooltip's modifier titles show the modifier's icon, the site's copy of its drawing (icons/modifiers/).
  setModifierIconUrl(icon => icons.has(`modifiers/${icon}`) ? asset(`icons/modifiers/${icon}.svg`) : null);
  const ids = new Set(shipped.groups.map(g => g.id));
  const page = [...shipped.groups.map(g => [g, 'game']), ...parked.groups.filter(g => !ids.has(g.id)).map(g => [g, 'parked'])];
  return page.map(([g, source]) => {
    const color = g.color || backdrops.noGroup;
    // The group's badge and type glyphs come once per group (WikiSite.Shared, #2729 W3); each face gets them back here,
    // unless it carries its own, so cardface.mjs draws the face the engine wrote.
    const shared = g.faceArt || { badge: null, glyphs: {} };
    const face = f => f && {
      ...f,
      badge: 'badge' in f ? f.badge : shared.badge ?? null,
      glyph: 'glyph' in f ? f.glyph : shared.glyphs?.[f.type] ?? null,
    };
    const card = (c, starting) => ({
      name: c.name, slug: c.slug, rarity: c.rarity, costType: c.costType, cost: c.cost, range: c.range,
      count: starting ? c.count : null, face: face(c.cardFace), placeholder: !!c.placeholder, warning: c.warning || null,
      art: c.placeholder ? null : art.has(`art/${g.id}/${c.slug}.svg`) ? asset(`art/${g.id}/${c.slug}.svg`)
        : placeholder(backdrops, c.costType, g.palette, c.name),
    });
    const trait = t => {
      // A parked class's own drawn icon (Art/Cards/trait-icons) first, then the game's icon of that name, else the column's.
      const own = `${g.id}/${t.slug}`;
      const icon = source === 'parked' && icons.has(own) ? own : icons.has(t.icon) ? t.icon : null;
      return { name: t.name, type: t.type || 'Utility', icon, description: t.description || t.warning || '', tags: t.tags || [], lines: lines(t.lines || []), panels: t.panels || [], warning: t.warning || null };
    };
    return {
      id: g.id, name: g.name, description: g.description || '', color, source, pack: g.pack || null, warnings: g.warnings || [],
      // #2774: the equipment pack's cards (WikiSite.EquipmentGroup), a group of no trait group, drawn after the classes.
      equipment: !!g.equipment,
      traits: g.traits.map(trait), startingCards: g.startingCards.map(c => card(c, true)), cards: g.cards.map(c => card(c, false)),
    };
  });
}

/** One root's groups: its pack files fetched (fetchText(path) -> text) and handed to the engine (CardEngineApi.Wiki). */
export async function loadRoot(engine, fetchText, paths, parked = false) {
  const files = await Promise.all((paths || []).map(async p => ({ file: p.split('/').pop(), text: await fetchText(p), parked })));
  const answer = JSON.parse(engine.Wiki(JSON.stringify(files)));
  answer.files = files;  // the texts, for the standard (standardOf)
  return answer;
}

/**
 * The pack standard's warnings on a parked class (#2744): CardEngineApi.Standard, the checker the tests and the Class
 * Editor run, on the group's two files as the site holds them, every other pack's card names beside them (the request
 * standard.js builds, as the editor's). Answers the finding lines, [] for a group with no pack of its own.
 */
export function standardOf(engine, g, roots, standardRequest) {
  if (!g.pack || g.source !== 'parked') return [];
  const packs = roots.flatMap(r => (r.files || []).map(f => ({ file: f.file, text: f.text, parked: !!f.parked })));
  const own = name => packs.find(p => p.parked && p.file === name)?.text;
  // The equipment pack (#2774) is a .cards file alone.
  if (own(g.pack + '.cards') === undefined || (!g.equipment && own(g.pack + '.traits') === undefined)) return [];
  const answer = JSON.parse(engine.Standard(standardRequest(g.pack, own(g.pack + '.cards'), own(g.pack + '.traits'), packs, t => engine.CardNames(t))));
  return [...answer.findings.map(f => f.text), ...answer.errors];
}

/** A class's warnings (#2744): what its pack could not draw and the pack standard's findings, as the class page lists them. */
export function warningsHtml(g, standard = []) {
  const all = [...(g.warnings || []), ...standard];
  if (!all.length) return '';
  return `<details class="warnings" open><summary>${all.length} warning${all.length === 1 ? '' : 's'} · a class in progress: the page draws what it can</summary>` +
    `<ul>${all.map(w => `<li>${esc(w)}</li>`).join('')}</ul></details>`;
}

// ---------------------------------------------------------------- the load units and the list before the engine (#3241)
/**
 * The pack files in the units the engine draws, in the manifest's order (#3241): the game's content root as one unit
 * (`content`), then each parked class's folder as one (`packs/classes/<Class>`). Drawing a class's own files alone gives
 * the same groups as the whole parked root (each class's .cards and .traits name only their own group); the WIKI check
 * holds the page's groups, drawn unit by unit through loadWiki, to the .NET oracle. Answers [{ key, parked, paths }].
 */
export function packUnits(lists) {
  const units = [];
  if ((lists.shipped || []).length) units.push({ key: 'content', parked: false, paths: [...lists.shipped] });
  const byFolder = new Map();
  for (const p of lists.parked || []) {
    const key = p.split('/').slice(0, -1).join('/');
    if (!byFolder.has(key)) { byFolder.set(key, { key, parked: true, paths: [] }); units.push(byFolder.get(key)); }
    byFolder.get(key).paths.push(p);
  }
  return units;
}

/** TraitGroupIconArt.Id: lower case, each run of anything but letters and digits one hyphen, none at either end. */
export function groupId(name) {
  const runs = String(name ?? '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return runs.length ? runs.join('-') : null;
}

/** WikiText.Hex of a pack colour ({ r, g, b, a } in 0..1): "#rrggbb", null for a colour left at zero. */
export function packColour(c) {
  if (!c || (!(c.a > 0) && !(c.r > 0) && !(c.g > 0) && !(c.b > 0))) return null;
  const even = x => { const f = Math.floor(x), d = x - f; return d > 0.5 || (d === 0.5 && f % 2) ? f + 1 : f; };  // Math.Round: half to even
  const ch = v => Math.min(255, Math.max(0, even(Math.fround(Math.fround(+v || 0) * 255)))).toString(16).padStart(2, '0');
  return `#${ch(c.r)}${ch(c.g)}${ch(c.b)}`;
}

/** A pack text read as the game's loader reads it: line and block comments and a trailing comma before ] or } allowed. */
export function packJson(text) {
  try { return JSON.parse(text); } catch { /* the loader's leniencies, below */ }
  try {
    return JSON.parse(String(text).replace(/^\uFEFF/, '')
      .replace(/("(?:[^"\\]|\\.)*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m, str) => str ?? ' ')
      .replace(/("(?:[^"\\]|\\.)*")|,(\s*[\]}])/g, (m, str, close) => str ?? close));
  } catch { return null; }
}

/**
 * The class list before the engine has drawn anything (#3241: "Should be instant"): each unit's trait groups as its
 * .traits files name them (name, id, colour, description), then the equipment pack (a .cards file named Equipment) after
 * them (a parked root's after every parked class, where the whole root's call puts it); a parked class the game ships
 * is shown once, as the game's. `texts`: Map(path -> text). Each entry is
 * { id, name, color, description, source, equipment, unit, pending: true }; the engine's group replaces it when its unit
 * is drawn (the page keeps the engine's word for everything it shows).
 */
export function listGroups(units, texts) {
  const list = [], shipped = new Set(), last = [];
  for (const unit of units) {
    const own = [], equipment = [];
    for (const path of unit.paths) {
      const json = packJson(texts.get(path) ?? '');
      if (!json) continue;
      if (path.endsWith('.traits')) {
        for (const g of json.traitGroups || []) {
          const id = groupId(g?.name);
          if (id) own.push({ id, name: g.name, color: packColour(g.color), description: g.description || '' });
        }
      } else if (path.endsWith('.cards') && json.name === 'Equipment') {
        equipment.push({ id: 'equipment', name: 'Equipment', color: null, description: '', equipment: true });
      }
    }
    for (const g of [...own, ...equipment]) {
      if (unit.parked && shipped.has(g.id)) continue;
      if (!unit.parked) shipped.add(g.id);
      if (list.some(x => x.id === g.id) || last.some(x => x.id === g.id)) continue;
      (unit.parked && g.equipment ? last : list).push({ ...g, equipment: !!g.equipment, source: unit.parked ? 'parked' : 'game', unit: unit.key, pending: true });
    }
  }
  return [...list, ...last];
}

/** One unit's files ({ file, text, parked }) from the texts the page fetched. */
export const unitFiles = (unit, texts) => unit.paths.map(p => ({ file: p.split('/').pop(), text: texts.get(p), parked: unit.parked }));

/**
 * One unit drawn by the engine (the page's worker, or the page itself with none): CardEngineApi.Wiki on its files
 * (`{ file, text, parked }`). Answers { groups, errors, files }, as loadRoot does.
 */
export function drawUnit(engine, files) {
  const answer = JSON.parse(engine.Wiki(JSON.stringify(files)));
  answer.files = files;
  return answer;
}

/**
 * The pack standard on each parked group of a drawn unit (standardOf, every pack file in `all` beside it), asked after
 * the drawing so the cards never wait for it. The CardNames answers are kept in `memo` (one per pack text), so the next
 * class asks none again. Answers { <group id>: [finding lines] }.
 */
export function unitStandard(engine, groups, files, all, standardRequest, memo = new Map()) {
  const standard = {};
  if (!files.length || !files.every(f => f.parked)) return standard;
  const cardNames = t => { if (!memo.has(t)) memo.set(t, engine.CardNames(t)); return memo.get(t); };
  const asked = { Standard: r => engine.Standard(r), CardNames: cardNames };
  for (const g of groups) {
    try { standard[g.id] = standardOf(asked, { ...g, source: 'parked', equipment: !!g.equipment }, [{ files: all }], standardRequest); }
    catch (e) { standard[g.id] = ['The standard did not run: ' + e.message]; }
  }
  return standard;
}

/**
 * Loads the wiki: the manifest's shipped and parked pack files, unit by unit through the engine as the page draws them
 * (packUnits), the groups built. Answers { groups, errors, timings }. The parity check calls it.
 */
export async function loadWiki(engine, fetchText, manifest) {
  const t0 = Date.now();
  const lists = manifestLists(manifest);
  const units = packUnits(lists);
  const shipped = await loadRoot(engine, fetchText, lists.shipped);
  const t1 = Date.now();
  const parked = { groups: [], errors: [], files: [] };
  for (const unit of units.filter(u => u.parked)) {
    const root = await loadRoot(engine, fetchText, unit.paths, true);
    parked.groups.push(...root.groups); parked.errors.push(...root.errors); parked.files.push(...root.files);
  }
  // the equipment pack's group after every class, where the whole root's call (WikiSite.Groups) puts it
  parked.groups = [...parked.groups.filter(g => !g.equipment), ...parked.groups.filter(g => g.equipment)];
  const t2 = Date.now();
  const backdrops = JSON.parse(engine.Backdrops());
  return {
    groups: buildGroups(shipped, parked, backdrops, manifest), shipped, parked, backdrops,
    errors: [...shipped.errors, ...parked.errors],
    timings: { shipped: t1 - t0, parked: t2 - t1 },
  };
}

// ---------------------------------------------------------------- render: the HTML the page shows
export function pills(tags) {
  if (!tags || !tags.length) return '';
  return `<div class="pills">${tags.map(t => `<span class="pill" style="${t.color ? `color:${t.color};border-color:${t.color}` : ''}">${esc(t.name)}</span>`).join('')}</div>`;
}

export const PARKED_NOTE = 'Parked class · Docs/Classes · not in the game yet';
export const EQUIPMENT_NOTE = 'Equipment cards · Docs/Classes/Equipment · conjured by gear, never offered or dealt';

export function traitTip(g, t) {
  return `<h3>${esc(t.name)}</h3>
    ${t.description ? `<p class="desc">${esc(t.description)}</p>` : ''}
    ${pills(t.tags)}
    ${t.lines.length ? `<div class="rulehair"></div>${t.lines.map(l => `<div class="line">${l.rich}</div>`).join('')}` : ''}
    ${(t.panels || []).map(p => `<div class="rulehair"></div><h3>${esc(p.title || '')}</h3><div class="line">${p.text || ''}</div>`).join('')}
    ${g.source === 'parked' ? '<div class="note">Parked class: not in the game yet.</div>' : ''}`;
}

export function hex(g, t) {
  const icon = asset(t.icon ? `icons/${t.icon}.svg` : `icons/${COLUMN_ICON[t.type]}.svg`);
  const index = g.traits.indexOf(t);
  return `<button class="hex" data-i="${index}" aria-label="${esc(t.name)}">
    ${mask(asset('icons/Hex.svg'), 'fill')}${mask(asset('icons/HexEdge.svg'), 'edge')}${mask(asset('icons/HexRim.svg'), 'rim')}
    ${mask(icon, 'icon')}
    <span class="line"></span>
  </button>`;
}

export function traitsHtml(g) {
  const cols = ['Attack', 'Defense', 'Utility'];
  return `<div class="columns">${cols.map(type => {
    const traits = g.traits.filter(t => t.type === type);
    const n = traits.length, hexH = 66, gap = 38;
    const bannerH = n ? 10 + n * hexH + (n - 1) * gap + 24 : 0;
    const banner = n ? `<svg class="cbanner" viewBox="0 0 88 ${bannerH + 20}" width="88" height="${bannerH + 20}" preserveAspectRatio="none">
        <path d="M44,0 L88,22 L88,${bannerH} L44,${bannerH + 18} L0,${bannerH} L0,22 Z"/></svg>` : '';
    return `<div class="column">
      <div class="emblem-box">${mask(asset(`icons/${EMBLEM[type]}.svg`), 'emblem')}</div>
      ${banner}
      <div class="hexes">${traits.map(t => hex(g, t)).join('')}</div>
    </div>`;
  }).join('')}</div>
  <p class="pickline">${g.traits.length} traits · up to 3 of them chosen per group · trait effects are applied at the start of each combat</p>`;
}

export function pipsSvg(n, color, size = 50) {
  const s = 5.6, layouts = {
    1: [[0, 0]], 2: [[-7.5, 0], [7.5, 0]], 3: [[-7.5, -5.5], [7.5, -5.5], [0, 7]], 4: [[0, -11], [-9.5, 0], [9.5, 0], [0, 11]],
    5: [180, 252, 324, 36, 108].map(a => [12.5 * Math.sin(a * Math.PI / 180), -12.5 * Math.cos(a * Math.PI / 180)]),
  };
  const body = (layouts[n] || layouts[1]).map(([x, y]) => `<path d="M${x},${y - s} L${x + s * .8},${y} L${x},${y + s} L${x - s * .8},${y} Z" fill="${color}"/>`).join('');
  return `<svg viewBox="-20 -20 40 40" width="${size}" height="${size}">${body}</svg>`;
}

/** A card as the game's face draws it (cardface.mjs on CardEngineApi.Face), with the wiki's art and the group's badge. */
export function cardHtml(g, c) {
  // #2744: a card the game's code cannot draw keeps its place, its name and its warning.
  if (c.placeholder || !c.face) return `<div class="cf-card placeholder" title="${esc(c.warning || '')}"><div class="ph-name">${esc(c.name)}</div>` +
    `<div class="ph-warning">${esc(c.warning || 'This card cannot be drawn yet.')}</div></div>`;
  return cardFaceHtml(c.face, { artUrl: c.art, badgeUrl: g.equipment ? null : asset(`badges/${g.id}.svg`) });
}

/**
 * A card's tooltip: the game's own panels (CardTooltipRules through CardEngineApi.Face: the card's panel, then one per
 * explained modifier), then the wiki's note (rarity, type, range; parked). A card the game explains nothing on shows its
 * name and the note only (the game shows no tooltip for it).
 */
export function cardTip(g, c) {
  if (c.placeholder) return `<div class="cf-stack"><div class="cf-tip"><h3>${esc(c.name)}</h3><p class="desc">${esc(c.warning || '')}</p></div></div>`;
  const note = `${esc(c.rarity)} · ${esc(c.costType)}${c.range ? ' · ' + esc(c.range) : ''}${g.source === 'parked' ? ' · parked class, not in the game yet' : ''}`;
  const panels = c.face?.tooltip ? tooltipHtml(c.face.tooltip) : `<div class="cf-tip"><h3>${esc(c.name)}</h3></div>`;
  return `<div class="cf-stack">${panels}<div class="cf-tip cf-note"><div class="note">${note}</div></div></div>`;
}

/**
 * The Cards tab in its parts, so the page can draw it a card at a time (#3241): the legend, then each section (its
 * heading, and its cards, each tile's HTML made when asked), then the line for a group with no cards. `cards` is in key
 * order. cardsHtml joins them; the page's drawing and the check's HTML are the same string.
 */
export function cardsPlan(g) {
  const all = [...g.startingCards, ...g.cards];
  const keyOf = c => all.indexOf(c);
  const head = `<div class="legend">${['Attack', 'Defense', 'Action'].map(t =>
    `<span class="item"><span class="swatch" style="background:${TYPE_COLOR[t]}"></span>${mask(asset(`icons/${TYPE_GLYPH[t]}.svg`))}${t}</span>`).join('')}
    ${RARITIES.map((r, i) => `<span class="item" style="color:${RARITY_COLOR[r]}">${pipsSvg(i + 1, RARITY_COLOR[r], 26)}${r}</span>`).join('')}</div>`;
  const section = (title, note, cards, labelOf) => cards.length ? {
    heading: `<hr class="rule"><h2>${esc(title)} <small>${esc(note)}</small></h2>`,
    tiles: cards.map(c => ({ key: keyOf(c), html: () => `<div class="ctile" data-key="${keyOf(c)}">${cardHtml(g, c)}<div class="tile-label">${esc(c.name)}<span>${labelOf(c)}</span></div></div>` })),
  } : null;
  const sections = [section('Starting cards', `${g.startingCards.reduce((n, c) => n + (c.count || 1), 0)} cards in the starting deck`, g.startingCards,
    c => `${c.costType.toUpperCase()} · ×${c.count || 1}`)];
  for (const r of RARITIES) {
    const cards = g.cards.filter(c => c.rarity === r);
    sections.push(section(r, `${cards.length} card${cards.length === 1 ? '' : 's'}`, cards, c => `${c.costType.toUpperCase()} · ${c.cost}`));
  }
  return { head, sections: sections.filter(Boolean), tail: all.length ? '' : '<p class="pickline">This group has no card package yet.</p>', cards: all };
}

/** The Cards tab: the legend, the starting deck with counts, then the reward pool by rarity. Answers the HTML and the cards in key order. */
export function cardsHtml(g) {
  const plan = cardsPlan(g);
  const body = plan.head + plan.sections.map(s => `${s.heading}<div class="grid">${s.tiles.map(t => t.html()).join('')}</div>`).join('') + plan.tail;
  return { html: body, cards: plan.cards };
}
