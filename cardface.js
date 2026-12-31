// The card face and card tooltip (#2728), drawn as the game draws them: the wiki's .card2 layout (Wiki/template.html,
// itself the game's CardFace layout at 300 x 450) and its kit tooltip panel, with what goes in them from the card
// engine (CardEngineApi.CardFace: the core's own CardFaceRules, CardBackdropArt, TraitIconArt, TraitGroupIconArt and
// CardTooltipRules). The rules text is the game's face text itself (CardFaceRules.Text, the TextMesh Pro rich text
// ICard.Refresh writes, turned into HTML by tmpHtml); Tools/Test-CardEngine.ps1's FACE check holds every shipped and
// parked card's face lines and range word to the core's on .NET. One module, no framework, no globals but one <style> element, so the wiki
// (#2729) takes it as it is (Wiki/build.py copies it into the site as cardface.js; the wiki draws cardFaceHtml):
//
//   import { installCardFaceStyle, cardFace, cardFaceHtml, traitIcon } from './cardface.mjs';
//   installCardFaceStyle({ fonts: 'fonts/' });                 // once; where Kreon-400.ttf and Kreon-700.ttf are
//   const el = cardFace(face, null, { art: r => `art/${r}.png` }); // face: CardFace's "face"
//   container.append(el);                                      // the tooltip shows to the card's left on hover
//
// Everything is scoped under .cf- class names, so it sits beside the wiki's own .card2 or the editor's styles.

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Single-quoted and with ' escaped: it goes inside a double-quoted style attribute.
const svgUrl = svg => `url('data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg).replace(/'/g, '%27')}')`;

// A URL as a CSS url() inside a double-quoted style attribute: ' is percent-encoded on the URL itself (an entity is
// decoded back to ' before the CSS is parsed, so esc alone would not keep it inside the string), then the rest escaped.
const cssUrl = url => `url('${esc(String(url).replace(/'/g, '%27'))}')`;
// A mask's declarations for a style attribute. The drawings are the game's sources: white is kept and black cuts away
// (ModifierIconArt, TraitIconArt), so the mask reads luminance. The mask shorthand resets mask-mode to match-source,
// which is alpha for an image, and then a black cutting piece (the arrow in Fortitude's shield, #3241) is kept as if it
// were white; so the longhands come after it.
const MASK_LUMINANCE = 'mask-mode:luminance;-webkit-mask-source-type:luminance';
export const maskStyle = u => `-webkit-mask:${u} center/contain no-repeat;mask:${u} center/contain no-repeat;${MASK_LUMINANCE}`;

/** An SVG drawn in the current colour through a CSS mask, as the wiki's mask() draws its icons. */
function mask(svg, cls) {
  if (!svg) return '';
  return `<span class="${cls}" style="${maskStyle(svgUrl(svg))};background:currentColor;display:block"></span>`;
}

/** The rarity pips in the diamond layouts of the game's face (the wiki's pipsSvg). */
export function pipsSvg(n, color, size = 50) {
  const s = 5.6, layouts = {
    1: [[0, 0]], 2: [[-7.5, 0], [7.5, 0]], 3: [[-7.5, -5.5], [7.5, -5.5], [0, 7]], 4: [[0, -11], [-9.5, 0], [9.5, 0], [0, 11]],
    5: [180, 252, 324, 36, 108].map(a => [12.5 * Math.sin(a * Math.PI / 180), -12.5 * Math.cos(a * Math.PI / 180)]),
  };
  const body = (layouts[n] || layouts[1]).map(([x, y]) => `<path d="M${x},${y - s} L${x + s * .8},${y} L${x},${y + s} L${x - s * .8},${y} Z" fill="${color}"/>`).join('');
  return `<svg viewBox="-20 -20 40 40" width="${size}" height="${size}">${body}</svg>`;
}

const textSize = (text, sizes) => { const n = text.length; for (const [limit, size] of sizes) if (n <= limit) return size; return sizes[sizes.length - 1][1]; };

/**
 * How the rules fit their panel (#3635), as the game's text does (CardFaceLayout: its rules shrink from their size down to
 * RULES_TEXT_MIN, 11.4, on lines 1.15 of it). A text keeps the size its length gives it when it fits `height` (the hairline
 * under the panel is 4 px below); else it steps down to `least` on lines of `line`; then its lines close up to `tight`; and
 * a text too long for that too goes on down to `floor`, past the game's least, since nothing of a card's text may be cut.
 */
export const RULES_FIT = { height: 102, line: 1.3, tight: 1.15, least: 11.4, floor: 8, step: 0.2, lineStep: 0.05 };

/** The size and line of a rules text whose length gives it `size`; `heightOf(size, line)`: how tall it is laid out so. */
export function fitRules(size, heightOf) {
  const f = RULES_FIT, round = n => Math.round(n * 100) / 100, fits = (s, l) => heightOf(s, l) <= f.height + 0.01;
  for (let s = size; s > f.least; s = round(s - f.step)) if (fits(s, f.line)) return { size: s, line: f.line };
  for (let s = Math.min(size, f.least); s >= f.floor; s = round(s - f.step))
    if (fits(s, f.tight)) {   // the largest size that fits at all, on the loosest lines it fits on
      let line = f.line;
      while (line > f.tight && !fits(s, line)) line = round(line - f.lineStep);
      return { size: s, line };
    }
  return { size: f.floor, line: f.tight };
}

const CSS = fonts => `
@font-face{font-family:"CF Kreon";src:url("${fonts}Kreon-400.ttf") format("truetype");font-weight:400}
@font-face{font-family:"CF Kreon";src:url("${fonts}Kreon-700.ttf") format("truetype");font-weight:700}
.cf-wrap{position:relative;display:inline-block;font-family:"CF Kreon",Georgia,serif}
.cf-card{position:relative;width:300px;height:450px;background:#1b1716;border-radius:14px;overflow:hidden;color:#e8e0d8;
  box-shadow:0 6px 14px #0007,inset 0 0 0 1px #3a302c;isolation:isolate;cursor:default}
.cf-card .cf-art{position:absolute;left:0;top:0;width:300px;height:276px;overflow:hidden;background:#141110}
.cf-card .cf-art img{width:100%;height:100%;object-fit:cover;object-position:50% 34%;display:block}
.cf-card .cf-bar{position:absolute;left:0;right:0;top:271px;height:9px;z-index:3}
.cf-card .cf-cost{position:absolute;left:10px;top:245px;width:60px;height:60px;z-index:5}
.cf-card .cf-cost span{position:absolute;inset:0;display:grid;place-items:center;font-size:30px;font-weight:700;color:#f6efe3;line-height:1;padding-bottom:1px}
.cf-card .cf-cost em{position:absolute;left:8px;right:8px;top:53px;text-align:center;font-style:normal;font-size:13px;font-weight:700;color:#f6efe3;border-radius:3px;padding:1px 0;z-index:2}
.cf-card .cf-badge{position:absolute;left:250px;top:257px;width:38px;height:38px;z-index:5}
.cf-card .cf-badge .cf-sig{position:absolute;left:11px;top:11px;width:16px;height:16px;color:#e8e0d8}
.cf-card .cf-name{position:absolute;left:82px;top:285px;right:16px;font-weight:700;white-space:nowrap;line-height:1.1;letter-spacing:.2px;overflow:hidden;text-overflow:ellipsis}
.cf-card .cf-hair{position:absolute;height:1px;background:#e8e0d855;left:80px;right:16px}
.cf-card .cf-side{position:absolute;left:10px;width:60px;display:flex;justify-content:center;z-index:4}
.cf-card .cf-side .cf-glyph{width:24px;height:24px;color:#d8ccbe}
.cf-card .cf-desc{position:absolute;left:82px;right:16px;top:320px;height:${RULES_FIT.height}px;color:#cfc3b6;overflow:hidden;line-height:${RULES_FIT.line}}
.cf-card .cf-desc b{color:#f6efe3;font-weight:700}.cf-card .cf-desc .cf-effect+.cf-effect{margin-top:2px}
.cf-card .cf-desc .cf-break{height:1px;background:#e8e0d855;margin:5px 0 4px}
.cf-card .cf-range{position:absolute;right:16px;top:430px;font:10px Arial,sans-serif;letter-spacing:1px;color:#8f8278;text-transform:uppercase}
.cf-tips{position:absolute;right:calc(100% + 12px);top:0;width:280px;display:none;flex-direction:column;gap:6px;z-index:50;pointer-events:none}
.cf-wrap:hover .cf-tips,.cf-wrap.cf-pinned .cf-tips{display:flex}
.cf-tip{position:relative;background:#4a3f3c;padding:13px 15px;isolation:isolate;color:#e8e0d8;
  clip-path:polygon(6px 0,calc(100% - 6px) 0,100% 6px,100% calc(100% - 6px),calc(100% - 6px) 100%,6px 100%,0 calc(100% - 6px),0 6px)}
.cf-tip::before{content:"";position:absolute;inset:1px;z-index:-1;background:#221d1e;
  clip-path:polygon(5px 0,calc(100% - 5px) 0,100% 5px,100% calc(100% - 5px),calc(100% - 5px) 100%,5px 100%,0 calc(100% - 5px),0 5px)}
.cf-tip h3{margin:0 0 4px;font-size:18px;font-weight:700;line-height:1.15}
.cf-tip .cf-rulehair{height:1px;background:#4a3f3c;margin:0 0 8px}
.cf-tip .cf-line{font-size:14px;margin:0;color:#e8e0d8;white-space:pre-line}
.cf-tip h3.cf-mod{display:flex;align-items:center;gap:7px}
.cf-micon{flex:none;width:18px;height:18px;background:currentColor}
.cf-icon{display:inline-block;width:22px;height:22px;color:#d8ccbe;vertical-align:middle}
`;

let installed = null;
/** Adds the card face's style to the page once. <c>fonts</c>: the folder (with a trailing slash) of Kreon-400/700.ttf. */
export function installCardFaceStyle({ fonts = 'fonts/' } = {}) {
  if (installed) return installed;
  installed = document.createElement('style');
  installed.id = 'cardface-style';
  installed.textContent = CSS(fonts);
  document.head.append(installed);
  return installed;
}

/**
 * TextMesh Pro rich text (what the game's face writes: CardFaceRules.Text) as HTML: <b>, <i>, <color=#rrggbb[aa]>,
 * <alpha=#aa> (a dim span, as the face dims a line its owner's gear cannot fill) kept; <indent> read by faceRules (a
 * child line's row); <size>, <link> and any other
 * tag dropped; the text escaped. Spans close in the order TextMesh Pro reads them, reopened across a tag closed out of
 * order, so the HTML always nests.
 */
export function tmpHtml(text) {
  const out = [];
  const open = [];   // { kind, html }
  const close = kind => {
    const at = open.map(o => o.kind).lastIndexOf(kind);
    if (at < 0) return;
    const above = open.splice(at);
    for (let k = above.length - 1; k >= 0; k--) out.push(above[k].kind === 'b' ? '</b>' : above[k].kind === 'i' ? '</i>' : '</span>');
    for (const o of above.slice(1)) { out.push(o.html); open.push(o); }
  };
  const push = (kind, html) => { out.push(html); open.push({ kind, html }); };
  for (const piece of String(text ?? '').split(/(<[^>]*>)/)) {
    if (!piece) continue;
    const tag = /^<(\/?)([a-z]+)(?:=([^>]*))?>$/i.exec(piece);
    if (!tag) { out.push(esc(piece)); continue; }
    const [, end, name, value] = tag;
    const n = name.toLowerCase();
    if (n === 'b' || n === 'i') { if (end) close(n); else push(n, `<${n}>`); }
    else if (n === 'color') {
      if (end) close('color');
      else push('color', `<span style="color:${esc(String(value).replace(/"/g, ''))}">`);
    } else if (n === 'alpha') {
      const a = parseInt(String(value).replace('#', ''), 16);
      close('alpha');
      if (a < 255) push('alpha', `<span class="cf-dim" style="opacity:${(a / 255).toFixed(2)}">`);
    }
  }
  for (let k = open.length - 1; k >= 0; k--) out.push(open[k].kind === 'b' ? '</b>' : open[k].kind === 'i' ? '</i>' : '</span>');
  return out.join('');
}

/**
 * The card's rules as the face lays them out: its own lines, then a break and its equipment's (CardFaceRules.BREAK),
 * one HTML line each: [{ html, indent } | { break: true }], indent true for a child line (TextMesh Pro's <indent>).
 */
export function faceRules(face) {
  const rules = String(face?.rules ?? '');
  const parts = face?.break ? rules.split(face.break) : [rules];
  const rows = [];
  parts.forEach((part, k) => {
    if (k > 0) rows.push({ break: true });
    // A line that opens with TextMesh Pro's <indent> is kept as an indented row. Since #2738 T3 no shared card text
    // writes one (Combo and Bolster write sentences), so it serves only a pack's own text.
    for (const line of part.split('\n')) if (line.replace(/<[^>]*>/g, '').trim()) rows.push({ html: tmpHtml(line), indent: /^\s*<indent=/i.test(line) });
  });
  return rows;
}

const unescape = s => s.replace(/&(amp|lt|gt|quot|#39);/g, (m, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }[e]));
/** The plain lines of the card's rules as the face draws them (the parity check compares them with the game's). */
export function faceLines(face) {
  return faceRules(face).filter(r => !r.break).map(r => unescape(r.html.replace(/<[^>]*>/g, '')).trim()).filter(Boolean);
}

let modifierIconUrl = () => null;
/**
 * Where a modifier icon's drawing is (#3241): `url(icon)` answers the URL of the drawing named `icon` (a panel's `icon`,
 * ModifierIconArt's name: Bleed, Block, ...), or null when the page has none. The wiki points it at its copies of the
 * drawings, the Class Editor at the engine's ModifierIcon; unset, a title shows no icon.
 */
export function setModifierIconUrl(url) { modifierIconUrl = typeof url === 'function' ? url : () => null; }

/** A modifier panel's title as the game's modifier tooltip draws it: its icon beside it, both in its keyword colour. */
function modifierTitle(p) {
  const url = p.icon ? modifierIconUrl(p.icon) : null;
  const icon = url ? `<span class="cf-micon" aria-hidden="true" style="${maskStyle(cssUrl(url))}"></span>` : '';
  const style = p.colour ? ` style="color:${esc(p.colour)}"` : '';
  return icon || style ? `<h3 class="cf-mod"${style}>${icon}<span>${esc(p.title)}</span></h3>` : `<h3>${esc(p.title)}</h3>`;
}

/**
 * The tooltip panels as the game lays them out: the card's own (name, rule, its text), then one per explained modifier,
 * its title in the modifier's keyword colour beside its icon (#3241, as the Gear Roll's modifier tooltips and the game's).
 */
export function tooltipHtml(tooltip) {
  if (!tooltip) return '';
  const own = `<div class="cf-tip"><h3>${esc(tooltip.title)}</h3>${tooltip.text ? `<div class="cf-rulehair"></div><div class="cf-line">${tooltip.text}</div>` : ''}</div>`;
  const panels = (tooltip.panels || []).map(p =>
    `<div class="cf-tip">${modifierTitle(p)}<div class="cf-rulehair"></div><div class="cf-line">${p.text || ''}</div></div>`).join('');
  return own + panels;
}

/**
 * The card face's HTML (the .cf-card element), no DOM needed: the editor's cardFace below and the wiki's page and check
 * (#2729 W2, Wiki/wiki.mjs) draw this one string. <c>face</c>: CardEngineApi.CardFace's "face". Options: <c>artUrl</c>,
 * the art's URL (the wiki's drawn scene or its sigil backdrop; else <c>art(face.art)</c> when the card has its own art,
 * else the face's backdrop); <c>badgeUrl</c>, a badge drawing's URL for a group the core does not draw (face.badge null).
 */
export function cardFaceHtml(face, { art = null, artUrl = null, badgeUrl = null } = {}) {
  const col = face.colour || '#8f8278';
  const name = face.name || '';
  const rows = faceRules(face);
  const fs = textSize(faceLines(face).join(' '), [[60, 14.5], [95, 13.4], [135, 12.4], [999, 11.4]]);
  const own = face.art && art ? art(face.art) : null;
  const backdrop = face.backdrop ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(face.backdrop)}` : '';
  const src = artUrl || own || backdrop;
  const badge = face.badge ? mask(face.badge, 'cf-sig')
    : badgeUrl ? `<span class="cf-sig" style="${maskStyle(cssUrl(badgeUrl))};background:currentColor;display:block"></span>` : '';
  return `<div class="cf-card" aria-label="${esc(name)}, ${esc(face.type)}, cost ${esc(face.cost)}${face.costTag ? esc(face.costTag) : ''}, ${esc(face.rarity)}">
    <div class="cf-art"><img loading="lazy" alt="${artUrl || own ? 'Art for ' + esc(name) : 'Sigil backdrop'}" src="${esc(src)}"${backdrop && src !== backdrop ? ` data-backdrop="${esc(backdrop)}"` : ''}></div>
    <div class="cf-bar" style="background:${col}"></div>
    <div class="cf-cost"><svg viewBox="0 0 60 60" width="60" height="60"><circle cx="30" cy="30" r="26" fill="${col}"/><circle cx="30" cy="30" r="21.5" fill="#141110"/></svg><span>${esc(face.cost)}</span>${face.costTag ? `<em style="background:${col};color:${face.type === 'Action' ? '#141110' : '#f6efe3'}">${esc(face.costTag)}</em>` : ''}</div>
    <div class="cf-badge"><svg viewBox="-19 -19 38 38" width="38" height="38"><rect x="-13" y="-13" width="26" height="26" rx="2" transform="rotate(45)" fill="${col}"/><rect x="-10" y="-10" width="20" height="20" rx="1" transform="rotate(45)" fill="#141110"/></svg>${badge}</div>
    <div class="cf-name" style="font-size:${Math.round((face.nameSize || 21) * 10) / 10}px">${esc(name)}</div>
    <div class="cf-hair" style="top:311px"></div>
    <div class="cf-side" style="top:318px">${mask(face.glyph, 'cf-glyph')}</div>
    <div class="cf-side" style="top:350px">${pipsSvg(face.pips || 1, face.pipColour || '#b3aaa2')}</div>
    <div class="cf-desc" style="font-size:${fs}px">${rows.map(r => r.break ? '<div class="cf-break"></div>' : `<div class="cf-effect">${r.indent ? `<span class="cf-indent" style="display:block;padding-left:1em;text-align:left">${r.html}</span>` : r.html}</div>`).join('')}</div>
    ${face.range ? `<div class="cf-range">${esc(face.range)}</div>` : ''}
    <div class="cf-hair" style="top:426px;background:#e8e0d840"></div>
  </div>`;
}

/**
 * The card face as an element, with its tooltip to the left on hover. <c>face</c>: CardEngineApi.CardFace's "face";
 * <c>text</c>: unused since E3 (the face carries its range), kept for callers; <c>art</c>: a function from the card's art
 * resource to a URL (the card's own art is shown when it has one, else the sigil backdrop of its type and group).
 * <c>tooltip</c>: false to leave it off. The tooltip's text is the engine's own HTML (escaped text in colour spans).
 * <c>artUrl</c> (#3516): the card's drawn picture, shown before either when it has one.
 */
export function cardFace(face, text, { art = null, tooltip = true, artUrl = null } = {}) {
  installCardFaceStyle();
  const wrap = document.createElement('div');
  wrap.className = 'cf-wrap';
  wrap.innerHTML = cardFaceHtml(face, { art, artUrl }) + (tooltip && face.tooltip ? `<div class="cf-tips">${tooltipHtml(face.tooltip)}</div>` : '');
  fitCardRules(wrap);
  const img = wrap.querySelector('.cf-art img');
  if (img.dataset.backdrop) img.addEventListener('error', e => { e.target.src = e.target.dataset.backdrop; }, { once: true });
  return wrap;
}

const fitted = new Map();   // a rules text at its size -> its fit, measured in the face's own font
let faceFonts = null;       // the font's loading, asked for once
/** Whether Kreon is there to measure with; if not, `then` runs once it is. */
function fontsReady(then) {
  const both = ['400 12px "CF Kreon"', '700 12px "CF Kreon"'];
  if (both.every(f => document.fonts.check(f))) return true;
  faceFonts ??= Promise.all(both.map(f => document.fonts.load(f)));
  faceFonts.then(then, () => { });   // no font file: the fallback's fit stands
  return false;
}

/**
 * Fits a card face's rules to their panel (fitRules), measured on a copy off the page, so the face may be in no document
 * yet. A face made before its font has loaded is fitted to the fallback font and again once Kreon is there. A page that
 * writes cardFaceHtml itself calls it on each .cf-card (or its wrap).
 */
export function fitCardRules(face) {
  const desc = face.querySelector('.cf-desc');
  if (!desc) return;
  const size = parseFloat(desc.dataset.size ??= parseFloat(desc.style.fontSize));
  const ready = fontsReady(() => fitCardRules(face));
  const key = `${size}|${desc.innerHTML}`;
  let fit = ready ? fitted.get(key) : null;
  if (!fit) {
    const host = document.createElement('div');
    host.className = 'cf-wrap';
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'position:fixed;left:-9999px;top:0;visibility:hidden';
    host.innerHTML = '<div class="cf-card"></div>';
    const copy = desc.cloneNode(true);
    copy.style.height = 'auto';
    host.firstChild.append(copy);
    document.body.append(host);
    fit = fitRules(size, (s, l) => {
      copy.style.fontSize = `${s}px`;
      copy.style.lineHeight = l;
      return copy.getBoundingClientRect().height;
    });
    host.remove();
    if (ready) { if (fitted.size > 2000) fitted.clear(); fitted.set(key, fit); }
  }
  desc.style.fontSize = `${fit.size}px`;
  desc.style.lineHeight = fit.line === RULES_FIT.line ? '' : fit.line;
}

/** A trait's icon (CardEngineApi.TraitIcon's "svg") as an inline element in the current colour, with a title. */
export function traitIcon(svg, title = '') {
  installCardFaceStyle();
  const span = document.createElement('span');
  span.className = 'cf-icon';
  span.title = title;
  span.innerHTML = mask(svg, 'cf-icon-inner');
  if (span.firstChild) Object.assign(span.firstChild.style, { width: '100%', height: '100%' });
  return span;
}
