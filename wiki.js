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

import { cardFaceHtml, tooltipHtml } from './cardface.js';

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
  const art = new Set(manifest.art || []), icons = new Set(manifest.icons || []);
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
      art: c.placeholder ? null : art.has(`art/${g.id}/${c.slug}.svg`) ? `art/${g.id}/${c.slug}.svg`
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

/**
 * Loads the wiki: the manifest's shipped and parked pack files, each root through the engine, the groups built.
 * Answers { groups, errors, timings }. The parity check calls it; the page calls loadRoot itself, to show the shipped
 * groups before the parked ones are loaded.
 */
export async function loadWiki(engine, fetchText, manifest) {
  const t0 = Date.now();
  const shipped = await loadRoot(engine, fetchText, manifest.shipped);
  const t1 = Date.now();
  const parked = await loadRoot(engine, fetchText, manifest.parked, true);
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
  const icon = t.icon ? `icons/${t.icon}.svg` : `icons/${COLUMN_ICON[t.type]}.svg`;
  const index = g.traits.indexOf(t);
  return `<button class="hex" data-i="${index}" aria-label="${esc(t.name)}">
    ${mask('icons/Hex.svg', 'fill')}${mask('icons/HexEdge.svg', 'edge')}${mask('icons/HexRim.svg', 'rim')}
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
      <div class="emblem-box">${mask(`icons/${EMBLEM[type]}.svg`, 'emblem')}</div>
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
  return cardFaceHtml(c.face, { artUrl: c.art, badgeUrl: `badges/${g.id}.svg` });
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

function section(title, note, cards, g, labelOf, keyOf) {
  if (!cards.length) return '';
  return `<hr class="rule"><h2>${esc(title)} <small>${esc(note)}</small></h2><div class="grid">${cards.map(c =>
    `<div class="ctile" data-key="${keyOf(c)}">${cardHtml(g, c)}<div class="tile-label">${esc(c.name)}<span>${labelOf(c)}</span></div></div>`).join('')}</div>`;
}

/** The Cards tab: the legend, the starting deck with counts, then the reward pool by rarity. Answers the HTML and the cards in key order. */
export function cardsHtml(g) {
  const all = [...g.startingCards, ...g.cards];
  const keyOf = c => all.indexOf(c);
  const legend = `<div class="legend">${['Attack', 'Defense', 'Action'].map(t =>
    `<span class="item"><span class="swatch" style="background:${TYPE_COLOR[t]}"></span>${mask(`icons/${TYPE_GLYPH[t]}.svg`)}${t}</span>`).join('')}
    ${RARITIES.map((r, i) => `<span class="item" style="color:${RARITY_COLOR[r]}">${pipsSvg(i + 1, RARITY_COLOR[r], 26)}${r}</span>`).join('')}</div>`;
  let body = legend;
  body += section('Starting cards', `${g.startingCards.reduce((n, c) => n + (c.count || 1), 0)} cards in the starting deck`, g.startingCards, g,
    c => `${c.costType.toUpperCase()} · ×${c.count || 1}`, keyOf);
  for (const r of RARITIES) {
    const cards = g.cards.filter(c => c.rarity === r);
    body += section(r, `${cards.length} card${cards.length === 1 ? '' : 's'}`, cards, g, c => `${c.costType.toUpperCase()} · ${c.cost}`, keyOf);
  }
  if (!all.length) body += '<p class="pickline">This group has no card package yet.</p>';
  return { html: body, cards: all };
}
