import { readFileSync, writeFileSync } from 'node:fs';
import { placeWord, facePath, bulkPath } from '../src/comic/lettering.ts';

const dir = new URL('../src/comic/', import.meta.url);
const read = (name) => readFileSync(new URL(name, dir), 'utf8');
const min = (svg) => svg.replace(/<!--[\s\S]*?-->/g, '').replace(/\s*\n\s*/g, '').trim();
const INK = '#1b1035';

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const r1 = (v) => Math.round(v * 10) / 10;

const CHARACTERS = ['boxer', 'pilot', 'granny', 'hen', 'kaiju', 'kaiju-arm', 'claws'];
const boxes = {};
const symbol = (name) => {
  const svg = read(`${name}.svg`);
  boxes[name] = svg.match(/viewBox="([^"]+)"/)[1];
  return `<symbol id="c-${name}" viewBox="${boxes[name]}">${min(svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, ''))}</symbol>`;
};

/** Manga focus lines: irregular wedges that leave the centre clear. */
function focus(cx, cy, count, inner, outer) {
  let d = '';
  for (let i = 0; i < count; i++) {
    const a = ((i + rnd() * 0.7) / count) * Math.PI * 2;
    const w = (0.12 + rnd() * 0.5) * (Math.PI / count);
    const r = inner * (0.8 + rnd() * 0.7);
    const p = (ang, rad) => `${r1(cx + Math.cos(ang) * rad)} ${r1(cy + Math.sin(ang) * rad)}`;
    d += `M${p(a, r)}L${p(a - w, outer)}L${p(a + w, outer)}Z`;
  }
  return d;
}

function star(cx, cy, points, rx, ry, depth, wobble) {
  const out = [];
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const k = (i % 2 ? depth : 1) * (1 - rnd() * wobble);
    out.push(`${r1(cx + Math.cos(a) * rx * k)},${r1(cy + Math.sin(a) * ry * k)}`);
  }
  return out.join(' ');
}

function wordSvg(text, { w, top, bottom, face, side, dx, dy, ink = 26, line = 9, gap = 9, cls = '' }) {
  const letters = placeWord(text, w, top, bottom, gap);
  const y0 = Math.min(...letters.map((l) => l.y0)) - ink;
  const y1 = Math.max(...letters.map((l) => l.y1)) + ink + dy;
  const bulk = letters.map((l) => bulkPath(l.contours, dx, dy)).join('');
  const faces = letters.map((l) => facePath(l.contours)).join('');
  const shine = letters.map((l) => {
    const c = l.contours[0];
    return facePath([c.slice(0, 2).concat([[c[1][0] - 5, c[1][1] + 14], [c[0][0] + 7, c[0][1] + 14]])]);
  }).join('');
  return `<svg class="${cls}" viewBox="${-ink} ${r1(y0)} ${w + ink * 2 + Math.max(dx, 0)} ${r1(y1 - y0)}"><g stroke-linejoin="round">`
    + `<path d="${bulk}${faces}" fill="${INK}" stroke="${INK}" stroke-width="${ink * 2}"/>`
    + `<path d="${bulk}" fill="${side}" stroke="${side}" stroke-width="2"/>`
    + `<path d="${faces}" fill="${face}" stroke="${INK}" stroke-width="${line}" fill-rule="evenodd"/>`
    + `<path d="${faces}" fill="url(#htl)" fill-rule="evenodd"/>`
    + `<path d="${shine}" fill="#fff" opacity=".9"/></g></svg>`;
}

const fx = (text, face, side) =>
  wordSvg(text, { w: 620, top: (u) => 60 - 60 * u + 26 * Math.sin(u * 9), bottom: (u) => 190 + 40 * u + 20 * Math.sin(u * 7 + 1), face, side, dx: 14, dy: 18, ink: 17, line: 8, gap: 7 });

const neiver = { face: '#fff', side: '#ff2e43' };
const games = { face: '#ffe600', side: '#ff2e43' };
const land = [
  wordSvg('NEIVER', { w: 1500, top: (u) => 70 - 80 * Math.sin(u * Math.PI) + 20 * u, bottom: (u) => 385 - 34 * u, dx: 20, dy: 40, ink: 24, line: 11, cls: 'ls', ...neiver }),
  wordSvg('GAMES', { w: 1500, top: (u) => 34 - 34 * u, bottom: (u) => 330 + 72 * Math.sin(u * Math.PI) - 10 * u, dx: 20, dy: 40, ink: 24, line: 11, cls: 'ls', ...games }),
];
const port = [
  wordSvg('NEIVER', { w: 1000, top: (u) => 90 - 90 * Math.sin(u * Math.PI), bottom: (u) => 560 - 40 * u, dx: 14, dy: 40, ink: 22, line: 11, gap: 7, cls: 'pt', ...neiver }),
  wordSvg('GAMES', { w: 1000, top: (u) => 40 - 40 * u, bottom: (u) => 450 + 80 * Math.sin(u * Math.PI), dx: 14, dy: 40, ink: 22, line: 11, gap: 7, cls: 'pt', ...games }),
];

const use = (name) => `<svg viewBox="${boxes[name]}"><use href="#c-${name}"/></svg>`;

/** Kaiju without pupils, so the hero can move them. */
const kaijuBlank = () => symbol('kaiju').replace('id="c-kaiju"', 'id="c-kaiju-b"').replace(/<g class="kj-pupils">.*?<\/g>/, '');

// [x, width, height, colour, side colour, roof detail]
const NEAR = [
  [-30, 150, 250, '#ff4fa3', '#c81f74', 'tank'], [112, 140, 290, '#ffd400', '#e09600', 'sign'], [246, 148, 200, '#ff7a00', '#c94c00', 'stick'],
  [388, 130, 210, '#21c7a8', '#0d8f7c', 'mast'], [512, 150, 270, '#ff2e43', '#b0112c', 'tank'], [656, 176, 190, '#ffd400', '#e09600', 'dome'],
  [826, 130, 190, '#8be01f', '#4f9c0b', 'mast'], [946, 164, 285, '#ff4fa3', '#c81f74', 'sign'], [1104, 128, 180, '#16b8ff', '#0a78c4', 'tank'],
  [1226, 170, 160, '#ff7a00', '#c94c00', 'dome'], [1390, 140, 280, '#ff2e43', '#b0112c', 'stick'], [1524, 130, 210, '#21c7a8', '#0d8f7c', 'mast'],
];
const ROOFS = {
  tank: '<path fill="#b0622b" d="M30-70h60v46H30zM24-70l36-30 36 30z"/><path fill="none" d="M38-24V0M82-24V0M30-48h60"/>',
  mast: '<path fill="none" d="M60 0v-92M40-60h40M48-78h24"/><circle fill="#ff2e43" cx="60" cy="-98" r="8"/>',
  stick: '<path fill="#1b1035" d="M28-22h84V0H28z"/><path fill="#fff" d="M62-84h14v62H62z"/><circle fill="#ff2e43" cx="69" cy="-100" r="28"/><path fill="#fff" stroke="none" d="M52-108c4-8 10-12 18-12l-4 10z"/>',
  dome: '<path fill="#21e6ff" d="M30 0c0-70 100-70 100 0z"/><path fill="none" d="M80-52V0M50-38c-6 12-8 24-8 38M110-38c6 12 8 24 8 38"/><path fill="none" d="M80-52v-30"/>',
  sign: '',
};
function city() {
  let out = '';
  for (const [x, w, h, color, side, roof] of NEAR) {
    const y = 460 - h;
    const lean = r1((rnd() - 0.5) * 5);
    let b = `<g transform="translate(${x} ${y}) rotate(${lean} ${w / 2} ${h})"><path fill="${color}" d="M0 0h${w}v${h + 40}H0z"/><path fill="${side}" stroke="none" d="M${w - 30} 4h26v${h + 30}h-26z"/>`;
    b += `<path fill="url(#ht)" stroke="none" opacity=".35" d="M4 ${h * 0.45}h${w - 8}v${h * 0.6}H4z"/>`;
    b += `<path fill="#fff" d="M-8-14h${w + 16}v24H-8z"/>`;
    const cols = Math.max(2, Math.floor((w - 30) / 38));
    for (let row = 0; row * 46 + 32 < h; row++) {
      for (let c = 0; c < cols; c++) {
        const lit = rnd() > 0.35;
        b += `<path stroke-width="5" fill="${lit ? '#fffbd0' : '#3b2a7a'}" d="M${r1(14 + c * ((w - 40) / cols))} ${30 + row * 46}h22v28h-22z"/>`;
      }
    }
    b += `<g transform="translate(${w / 2 - 65} -14)">${ROOFS[roof]}</g>`;
    if (roof === 'sign') {
      b += `<g transform="translate(${w / 2 - 74} -98) scale(.24)">${wordSvg('¡BOOM!', { w: 620, top: () => 0, bottom: () => 190, face: '#fff', side: '#ff2e43', dx: 14, dy: 18, ink: 20, line: 10 }).replace('<svg class="" viewBox', '<svg width="690" height="290" viewBox')}</g><path fill="none" d="M${w / 2 - 30}-36v22M${w / 2 + 30}-36v22"/>`;
    }
    out += b + '</g>';
  }
  return `<symbol id="c-city" viewBox="0 0 1600 460"><g stroke="${INK}" stroke-width="8" stroke-linejoin="round" stroke-linecap="round">${out}</g></symbol>`;
}
function skyline() {
  let d = 'M0 460';
  for (let x = 0; x < 1600; ) {
    const w = 50 + rnd() * 80;
    const h = 130 + rnd() * 250;
    d += `V${r1(460 - h)}h${r1(w * 0.3)}v-${r1(rnd() * 30)}h${r1(w * 0.3)}v${r1(rnd() * 20)}H${r1(x + w)}`;
    x += w;
  }
  return `<symbol id="c-skyline" viewBox="0 0 1600 460"><path fill="#7a5cff" d="${d}V460Z"/><path fill="url(#htw)" opacity=".28" d="${d}V460Z"/></symbol>`;
}
const cloud = `<symbol id="c-cloud" viewBox="-10 -10 420 190"><path fill="#fff" stroke="${INK}" stroke-width="9" stroke-linejoin="round" d="M60 160c-70 4-76-76-14-82-4-50 66-70 92-34 20-54 110-54 122 4 44-22 94 10 80 54 60 4 54 62 4 60z"/><path fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round" d="M110 104c6-16 20-22 36-20M252 90c12-10 26-10 36 0"/><path fill="#bfeeff" d="M62 154c-26 2-44-10-48-30 60 24 240 24 352 2 6 18-10 28-26 28z"/></symbol>`;
// Lettering for the hero while the game is not running (no JS, before the canvas starts).
const logo = (id, art) => art.map((svg, i) => svg.replace(/^<svg class="\w+"/, `<symbol id="${id}${i}"`).replace(/<\/svg>$/, '</symbol>')).join('');

const defs = min(read('defs.svg')) + CHARACTERS.map(symbol).join('') + kaijuBlank() + city() + skyline() + cloud + logo('c-logo', land)
  + `<symbol id="c-focus" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice"><path d="${focus(500, 500, 64, 250, 1100)}"/></symbol>`;

const panel = (key, bg, lines, name, word, land8, port8, flip) => `<div class="bx-p p${key}"><div class="bg" style="background:${bg}"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><use href="#c-focus" fill="${lines}" width="100" height="100"/></svg></div>`
  + `<svg class="bx-frame ls" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="${land8}"/></svg><svg class="bx-frame pt" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="${port8}"/></svg>`
  + `<div class="bx-ch"><div${flip ? ' style="transform:scaleX(-1)"' : ''}>${use(name)}</div></div><div class="bx-w">${word}</div></div>`;

const cover = (cls, name, flip) => `<div class="bx-ch ${cls}"><div>${flip ? `<div style="transform:scaleX(-1)">${use(name)}</div>` : use(name)}</div></div>`;

// Torn edge from right (38 %) to left (62 %), shared by both halves.
const edge = [];
for (let i = 0; i <= 26; i++) {
  const t = i / 26;
  edge.push([r1(100 - 100 * t), r1(38 + 24 * t + (i % 2 ? 2.6 : -2.2) * (0.35 + rnd()))]);
}
const pct = (pts) => pts.map(([x, y]) => `${x}% ${y}%`).join(',');
const halfA = [[0, 0], [100, 0], ...edge];
const halfB = [[100, 100], [0, 100], ...[...edge].reverse()];
const lip = (pts, s) => pts.map(([x, y], i) => (i < 2 ? `${x},${y}` : `${x},${r1(y + s * (1.5 + rnd() * 1.6))}`)).join(' ');
const paper = (pts, s) => `<svg class="bx-paper" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="${lip(pts, s * 1.25)}" fill="${INK}"/><polygon points="${lip(pts, s)}" fill="#fff"/></svg>`;

const boot = `<div class="bx-half ha">${paper(halfA, 1)}${paper(halfB, -1).replace('bx-paper', 'bx-paper pb')}<div class="bx-clip"><div class="bx-stage"><div class="bx-in"><div class="bx-rays"></div><div class="bx-dots"></div>`
  + panel('A', '#ffd400', '#ff7a00', 'boxer', fx('¡PUM!', '#ff2e43', '#fff'), '0,0 45,0 33,100 0,100', '0,0 100,0 100,29 0,36')
  + panel('B', '#16c8ff', '#fff', 'granny', fx('¡BRUUM!', '#ffe600', '#ff2e43'), '46.2,0 100,0 100,41 41,51', '0,37.4 100,30.4 100,51 0,58')
  + panel('C', '#ff7a00', '#ffd400', 'hen', fx('¡ZAS!', '#21e6ff', '#2443ff'), '40.6,54.2 70.5,49.2 65,100 35.1,100', '0,59.4 54,55.6 45,100 0,100')
  + panel('D', '#c6f432', '#fff', 'kaiju', fx('¡GRAAA!', '#ff4fa3', '#7a0f2b'), '71.8,49 100,44.2 100,100 66.3,100', '57,55.4 100,52.4 100,100 48,100')
  + `<div class="bx-fly">${use('pilot')}</div>`
  + `<div class="bx-cover"><div class="bx-burst bx-wash"><svg viewBox="0 0 1000 620"><polygon points="${star(500, 310, 17, 1000, 1000, 0.8, 0.1)}" fill="#ff3d8b"/><path d="${focus(500, 310, 60, 330, 1300)}" fill="#ff6fa8"/></svg></div>`
  + `<div class="bx-burst"><svg viewBox="0 0 1000 620"><polygon points="${star(500, 310, 19, 480, 300, 0.74, 0.16)}" fill="#16c8ff" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/><polygon points="${star(500, 310, 19, 410, 246, 0.74, 0.16)}" fill="#fff"/></svg></div>`
  + cover('cK', 'kaiju') + cover('cP', 'pilot') + cover('cH', 'hen', true)
  + `<div class="bx-name"><div class="bx-row r1">${land[0]}${port[0]}<div class="bx-claw k1">${use('claws')}</div><div class="bx-claw k2">${use('claws')}</div></div><div class="bx-row r2">${land[1]}${port[1]}</div></div>`
  + cover('cB', 'boxer') + cover('cG', 'granny', true)
  + `</div></div></div></div></div>`;

const css = read('boot.css').replace(/\/\*.*?\*\//g, '').replace(/\n/g, '')
  + `#boot-screen{--ca:${pct(halfA)};--cb:${pct(halfB)}}.ha .pb,.hb .bx-paper:not(.pb){display:none!important}`;

const html = read('index.template.html')
  .replace('/*BOOTCSS*/', () => css)
  .replace('<!--DEFS-->', () => defs)
  .replace('<!--BOOT-->', () => boot);
writeFileSync(new URL('../src/index.html', import.meta.url), html);
console.log(`src/index.html ${(html.length / 1024).toFixed(0)} kB`);
