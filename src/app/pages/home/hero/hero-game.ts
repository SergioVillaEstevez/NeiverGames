import { PlacedLetter, bulkPath, facePath, placeWord } from '../../../../comic/lettering';

const INK = '#1b1035';
const TAU = Math.PI * 2;
const SHIP_BOX = { x: 0, y: -20, w: 520, h: 350 };

type Sprite = HTMLCanvasElement;

interface Shard {
  sprite: Sprite;
  /** Resting centre, relative to the letter sprite. */
  hx: number;
  hy: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  loose: boolean;
  /** 0..1 while flying back home. */
  back: number;
  fromX: number;
  fromY: number;
  fromRot: number;
}

interface Letter {
  x: number;
  y: number;
  w: number;
  h: number;
  sprite: Sprite;
  hit: Path2D;
  shards: Shard[];
  broken: number;
  quiet: number;
  jolt: number;
  joltV: number;
  squash: number;
  returning: boolean;
}

interface Bolt {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  demo: boolean;
}

interface Chip {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  rot: number;
  life: number;
  max: number;
  color: string;
  kind: 'chip' | 'puff' | 'ring';
}

interface Shout {
  sprite: Sprite;
  x: number;
  y: number;
  t: number;
  life: number;
  size: number;
  tilt: number;
}

interface Fireball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  t: number;
}

export interface HeroParts {
  stage: HTMLElement;
  canvas: HTMLCanvasElement;
  kaiju: HTMLElement;
  kaijuFace: HTMLElement;
  pupils: SVGGElement;
  hen: HTMLElement;
  boxer: HTMLElement;
  caption: HTMLElement;
  onScore: (score: number) => void;
  onPower: (power: number) => void;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(items: T[]) => items[Math.floor(Math.random() * items.length)];
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const easeBack = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

function makeSprite(w: number, h: number, scale: number): [Sprite, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w * scale));
  c.height = Math.max(1, Math.ceil(h * scale));
  const g = c.getContext('2d')!;
  g.scale(scale, scale);
  g.lineJoin = 'round';
  return [c, g];
}

export class HeroGame {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private W = 0;
  private H = 0;
  private dpr = 1;
  private raf = 0;
  private last = 0;
  private time = 0;
  private visible = true;
  private started = false;
  paused = false;

  private letters: Letter[] = [];
  private bolts: Bolt[] = [];
  private chips: Chip[] = [];
  private shouts: Shout[] = [];
  private balls: Fireball[] = [];
  private zaps: { x: number; y: number; t: number; seed: number }[] = [];

  private shipArt: HTMLImageElement | null = null;
  private ship: Sprite | null = null;
  private words: Record<string, Sprite> = {};

  private px = 0;
  private py = 0;
  private pvx = 0;
  private aim = -0.6;
  private aimX = 0;
  private aimY = 0;
  private recoil = 0;
  private dizzy = 0;
  private cool = 0;
  private firing = false;
  private pending = 0;
  private keys = new Set<string>();
  private mode: 'demo' | 'pointer' | 'keys' = 'demo';
  private idle = 0;
  private demoTarget = 0;
  private demoShots = 0;
  private kickX = 0;
  private kickY = 0;
  private kickWait = 0;

  private score = 0;
  private combo = 0;
  private comboT = 0;
  private power = 1;
  private kaijuDown = 0;
  private kaijuHurt = 0;
  private spit = 3;
  private kaijuBox = { x: 0, y: 0, w: 0, h: 0 };
  private henTip = { x: 0, y: 0 };
  private captionBox = { top: 0, right: 0 };
  private readonly off: (() => void)[] = [];

  constructor(private readonly p: HeroParts) {
    this.ctx = p.canvas.getContext('2d')!;
  }

  async init(): Promise<void> {
    await this.loadShip();
    this.resize();
    this.bind();
    this.draw();
    this.p.stage.classList.add('is-live');
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.px = -160;
    this.py = this.H * 0.75;
    this.last = performance.now();
    this.wake();
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.started = false;
    this.off.forEach((fn) => fn());
  }

  togglePause(): boolean {
    this.paused = !this.paused;
    this.p.stage.classList.toggle('is-paused', this.paused);
    this.last = performance.now();
    this.wake();
    return this.paused;
  }

  // ---------------------------------------------------------------- set-up

  private async loadShip(): Promise<void> {
    const defs = document.querySelector('#comic-defs defs');
    const art = document.getElementById('c-pilot');
    if (!defs || !art) return;
    const patterns = [...defs.querySelectorAll('pattern')].map((n) => n.outerHTML).join('');
    const { x, y, w, h } = SHIP_BOX;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}"><defs>${patterns}</defs>${art.innerHTML}</svg>`;
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    try {
      await img.decode();
      this.shipArt = img;
    } catch {
      this.shipArt = null;
    }
  }

  private listen<K extends string>(target: EventTarget, type: K, fn: (e: any) => void, opts?: AddEventListenerOptions) {
    target.addEventListener(type, fn, opts);
    this.off.push(() => target.removeEventListener(type, fn, opts));
  }

  private bind(): void {
    const { stage } = this.p;
    const onControl = (e: Event) => !!(e.target as Element).closest?.('a,button');
    const place = (e: PointerEvent) => {
      const box = stage.getBoundingClientRect();
      this.aimX = e.clientX - box.left;
      this.aimY = e.clientY - box.top;
      this.mode = 'pointer';
      this.idle = 0;
      this.wake();
    };

    this.listen(stage, 'pointermove', (e: PointerEvent) => {
      if (e.pointerType === 'mouse' || this.firing) place(e);
    });
    this.listen(stage, 'pointerdown', (e: PointerEvent) => {
      if (onControl(e) || e.button > 0) return;
      place(e);
      this.firing = true;
      this.pending = e.pointerType === 'mouse' ? 1 : 3;
    });
    const release = () => (this.firing = false);
    this.listen(window, 'pointerup', release);
    this.listen(window, 'pointercancel', () => {
      // The browser took the gesture for scrolling.
      release();
      this.pending = 0;
    });

    this.listen(window, 'keydown', (e: KeyboardEvent) => {
      if (!this.visible || e.metaKey || e.ctrlKey || e.altKey || document.documentElement.classList.contains('boot-on')) return;
      const active = document.activeElement;
      if (active && active !== document.body && active.id !== 'contenido') return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (!['ArrowLeft', 'ArrowRight', 'a', 'd', ' ', 'x'].includes(key)) return;
      // Only the space bar and the side arrows are taken, and only with the hero on screen.
      e.preventDefault();
      this.mode = 'keys';
      this.idle = 0;
      if ((key === ' ' || key === 'x') && !e.repeat) this.pending = Math.max(1, this.pending);
      this.keys.add(key);
      this.wake();
    });
    this.listen(window, 'keyup', (e: KeyboardEvent) => this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
    this.listen(window, 'blur', () => {
      this.keys.clear();
      release();
    });
    this.listen(document, 'visibilitychange', () => {
      this.last = performance.now();
      this.wake();
    });

    const sizes = new ResizeObserver(() => {
      const r = stage.getBoundingClientRect();
      // Mobile toolbars change the height by a few pixels while scrolling; ignore those.
      if (Math.abs(r.width - this.W) > 1 || Math.abs(r.height - this.H) > 90) this.resize();
      else this.measure();
      this.draw();
    });
    sizes.observe(stage);
    const seen = new IntersectionObserver(([entry]) => {
      this.visible = entry.intersectionRatio > 0.25;
      stage.classList.toggle('is-away', !entry.isIntersecting);
      this.last = performance.now();
      this.wake();
    }, { threshold: [0, 0.25, 0.5] });
    seen.observe(stage);
    this.off.push(() => sizes.disconnect(), () => seen.disconnect());
  }

  private measure(): void {
    const base = this.p.stage.getBoundingClientRect();
    const rel = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height };
    };
    if (!this.kaijuDown) this.kaijuBox = rel(this.p.kaijuFace);
    const hen = rel(this.p.hen);
    this.henTip = { x: hen.x + hen.w * 0.14, y: hen.y + hen.h * 0.08 };
    const cap = rel(this.p.caption);
    this.captionBox = { top: cap.y, right: cap.x + cap.w };
  }

  private resize(): void {
    const box = this.p.stage.getBoundingClientRect();
    this.W = box.width;
    this.H = box.height;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3.6e6 / Math.max(1, this.W * this.H)));
    this.p.canvas.width = Math.round(this.W * this.dpr);
    this.p.canvas.height = Math.round(this.H * this.dpr);
    this.measure();
    this.buildLetters();
    this.buildShip();
    this.buildWords();
    this.px = this.W * 0.5;
    this.py = this.H * 0.7;
  }

  private get portrait(): boolean {
    return this.W < 760 || this.W < this.H;
  }

  private buildLetters(): void {
    const { W, H } = this;
    const nameW = this.portrait ? Math.min(W - 26, 900) : Math.min(W * 0.58, H * 0.98);
    const rowH = this.portrait ? Math.min(nameW * 0.35, H * 0.165) : nameW * 0.245;
    const left = this.portrait ? (W - nameW) / 2 - 2 : Math.max(W * 0.035, 20);
    const top = this.portrait ? 62 : Math.max(20, H * 0.045);
    const depth = nameW * 0.03;
    const gap = this.portrait ? 6 : 8;
    const first = placeWord('NEIVER', nameW, (u) => rowH * 0.2 * (1 - Math.sin(u * Math.PI)) + rowH * 0.02, (u) => rowH * (1.1 - 0.06 * u), gap);
    const second = placeWord('GAMES', nameW * 0.84, (u) => rowH * (0.1 - 0.1 * u), (u) => rowH * (0.92 + 0.2 * Math.sin(u * Math.PI)), gap);
    this.letters = [
      ...first.map((l) => this.makeLetter(l, left, top, '#ffffff', depth)),
      ...second.map((l) => this.makeLetter(l, left + nameW * 0.08, top + rowH * 1.2, '#ffe600', depth)),
    ];
  }

  private makeLetter(l: PlacedLetter, ox: number, oy: number, face: string, depth: number): Letter {
    const ink = Math.max(4, depth * 0.42);
    const pad = ink + 3;
    const w = l.x1 - l.x0 + pad * 2 + depth * 0.5;
    const h = l.y1 - l.y0 + pad * 2 + depth;
    const local = l.contours.map((c) => c.map(([x, y]) => [x - l.x0 + pad, y - l.y0 + pad] as [number, number]));
    const bulk = new Path2D(bulkPath(local, depth * 0.5, depth));
    const front = new Path2D(facePath(local));
    const [sprite, g] = makeSprite(w, h, this.dpr);

    g.fillStyle = g.strokeStyle = INK;
    g.lineWidth = ink * 2;
    g.stroke(bulk);
    g.stroke(front);
    g.fill(bulk);
    g.fillStyle = '#ff2e43';
    g.fill(bulk);
    g.fillStyle = face;
    g.fill(front, 'evenodd');
    g.save();
    g.clip(front, 'evenodd');
    g.fillStyle = '#ff7a00';
    const step = Math.max(5, h * 0.052);
    for (let row = 0, y = h * 0.52; y < h; y += step * 0.86, row++) {
      const r = ((y - h * 0.5) / (h * 0.5)) * step * 0.5;
      for (let x = (row % 2) * step * 0.5; x < w; x += step) {
        g.beginPath();
        g.arc(x, y, r, 0, TAU);
        g.fill();
      }
    }
    g.restore();
    g.lineWidth = Math.max(2.5, ink * 0.55);
    g.strokeStyle = INK;
    g.stroke(front);

    const hit = new Path2D();
    hit.addPath(bulk);
    hit.addPath(front);

    // Irregular pieces: a jittered grid, so each one has its own ragged shape.
    const cols = l.ch === 'I' ? 2 : 3;
    const rows = 4;
    const grid: [number, number][][] = [];
    for (let j = 0; j <= rows; j++) {
      grid[j] = [];
      for (let i = 0; i <= cols; i++) {
        const edgeX = i === 0 || i === cols;
        const edgeY = j === 0 || j === rows;
        grid[j][i] = [
          (i / cols) * w + (edgeX ? 0 : rand(-0.3, 0.3) * (w / cols)),
          (j / rows) * h + (edgeY ? 0 : rand(-0.32, 0.32) * (h / rows)),
        ];
      }
    }
    const shards: Shard[] = [];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const quad = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]];
        const cx = quad.reduce((s, q) => s + q[0], 0) / 4;
        const cy = quad.reduce((s, q) => s + q[1], 0) / 4;
        const solid = [[cx, cy], ...quad.map((q) => [(q[0] + cx) / 2, (q[1] + cy) / 2])].some(([x, y]) =>
          this.ctx.isPointInPath(hit, x, y),
        );
        if (!solid) continue;
        const half = Math.max(...quad.map((q) => Math.max(Math.abs(q[0] - cx), Math.abs(q[1] - cy)))) + 2;
        const [piece, s] = makeSprite(half * 2, half * 2, this.dpr);
        s.translate(half - cx, half - cy);
        const cut = new Path2D('M' + quad.map((q) => q.join(' ')).join('L') + 'Z');
        s.save();
        s.clip(cut);
        s.drawImage(sprite, 0, 0, w, h);
        s.restore();
        s.globalCompositeOperation = 'source-atop';
        s.strokeStyle = INK;
        s.lineWidth = 4;
        s.stroke(cut);
        shards.push({ sprite: piece, hx: cx, hy: cy, x: 0, y: 0, vx: 0, vy: 0, rot: 0, spin: 0, loose: false, back: 0, fromX: 0, fromY: 0, fromRot: 0 });
      }
    }
    return { x: ox + l.x0 - pad, y: oy + l.y0 - pad, w, h, sprite, hit, shards, broken: 0, quiet: 0, jolt: 0, joltV: 0, squash: 0, returning: false };
  }

  private get shipW(): number {
    return this.portrait ? clamp(this.W * 0.34, 110, 190) : clamp(this.W * 0.135, 150, 220);
  }

  private buildShip(): void {
    const w = this.shipW;
    const h = (w * SHIP_BOX.h) / SHIP_BOX.w;
    const [c, g] = makeSprite(w, h, this.dpr);
    if (this.shipArt) g.drawImage(this.shipArt, 0, 0, w, h);
    this.ship = c;
  }

  private buildWords(): void {
    const size = this.portrait ? 120 : 190;
    const looks: [string, string, string][] = [
      ['¡PUM!', '#ffe600', '#ff2e43'],
      ['¡ZAS!', '#ffffff', '#2443ff'],
      ['¡CRAC!', '#ffffff', '#ff4fa3'],
      ['¡TOMA!', '#c6f432', '#8a3dff'],
      ['¡AY!', '#ffffff', '#ff7a00'],
      ['¡BOOM!', '#ffe600', '#ff2e43'],
      ['¡KO!', '#ffe600', '#ff2e43'],
    ];
    for (const [text, face, burst] of looks) {
      const w = text === '¡KO!' ? size * 2.1 : size;
      const h = w * 0.72;
      const [c, g] = makeSprite(w, h, this.dpr);
      const star = new Path2D();
      const spikes = 13;
      for (let i = 0; i < spikes * 2; i++) {
        const a = (i / (spikes * 2)) * TAU;
        const k = (i % 2 ? 0.7 : 1) * rand(0.88, 1);
        star.lineTo(w / 2 + Math.cos(a) * w * 0.48 * k, h / 2 + Math.sin(a) * h * 0.47 * k);
      }
      star.closePath();
      g.fillStyle = burst;
      g.strokeStyle = INK;
      g.lineWidth = w * 0.03;
      g.fill(star);
      g.stroke(star);
      const tw = w * 0.66;
      const th = h * 0.36;
      const letters = placeWord(text, tw, (u) => th * 0.18 * Math.sin(u * 8), (u) => th * (1 + 0.14 * Math.sin(u * 7 + 1)), 7);
      g.translate(w * 0.17, h * 0.33);
      g.rotate(-0.05);
      const d = letters.map((l) => facePath(l.contours)).join('');
      const path = new Path2D(d);
      const side = new Path2D(letters.map((l) => bulkPath(l.contours, w * 0.015, w * 0.03)).join(''));
      g.lineWidth = w * 0.055;
      g.stroke(path);
      g.stroke(side);
      g.fillStyle = INK;
      g.fill(side);
      g.fillStyle = face;
      g.fill(path, 'evenodd');
      this.words[text] = c;
    }
  }

  // ---------------------------------------------------------------- loop

  private wake(): void {
    if (this.raf || !this.started) return;
    this.raf = requestAnimationFrame((now) => this.frame(now));
  }

  private frame(now: number): void {
    this.raf = 0;
    if (this.paused || !this.visible || document.hidden) return;
    const dt = clamp((now - this.last) / 1000, 0, 0.04);
    this.last = now;
    this.time += dt;
    this.step(dt);
    this.draw();
    // Without motion the loop only runs while something the visitor did is still moving.
    if (!this.calm || this.idle < 6) this.wake();
  }

  private step(dt: number): void {
    this.idle += dt;
    if (this.mode !== 'demo' && this.idle > 9 && !this.calm) {
      this.mode = 'demo';
      this.demoShots = 0;
    }
    this.moveShip(dt);
    this.stepBolts(dt);
    this.stepLetters(dt);
    this.stepKaiju(dt);

    this.comboT -= dt;
    if (this.comboT <= 0) this.combo = 0;
    this.kickX *= Math.exp(-dt * 11);
    this.kickY *= Math.exp(-dt * 11);
    this.kickWait -= dt;
    this.recoil *= Math.exp(-dt * 14);

    for (const c of this.chips) {
      c.life -= dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      if (c.kind === 'chip') {
        c.vy += 1500 * dt;
        c.rot += c.vx * dt * 0.05;
      } else {
        c.vx *= 1 - 3 * dt;
        c.vy *= 1 - 3 * dt;
      }
    }
    this.chips = this.chips.filter((c) => c.life > 0);
    for (const s of this.shouts) s.t += dt;
    this.shouts = this.shouts.filter((s) => s.t < s.life);
    for (const z of this.zaps) z.t -= dt;
    this.zaps = this.zaps.filter((z) => z.t > 0);
  }

  private moveShip(dt: number): void {
    const { W, H } = this;
    let tx = this.px;
    let ty = H * 0.66 + Math.sin(this.time * 2.2) * 10;
    let shoot = false;

    if (this.mode === 'demo') {
      tx = W * (this.portrait ? 0.5 + 0.28 * Math.sin(this.time * 0.7 - 1) : 0.4 + 0.15 * Math.sin(this.time * 0.7 - 1));
      const target = this.letters[this.demoTarget % this.letters.length];
      if (target) {
        this.aimX += (target.x + target.w / 2 - this.aimX) * Math.min(1, dt * 7);
        this.aimY += (target.y + target.h * 0.5 - this.aimY) * Math.min(1, dt * 7);
      }
      if (!this.calm && this.time > 0.9 && this.cool <= 0) {
        shoot = true;
        this.demoShots++;
        if (this.demoShots % 3 === 0) {
          this.demoTarget += 4;
          this.cool = 1.1;
        }
      }
    } else if (this.mode === 'keys') {
      const dir = +(this.keys.has('ArrowRight') || this.keys.has('d')) - +(this.keys.has('ArrowLeft') || this.keys.has('a'));
      tx = clamp(this.px + dir * 260, 60, W - 60);
      shoot = this.keys.has(' ') || this.keys.has('x') || this.pending > 0;
      if (dir) this.idle = 0;
      const over = this.letters.find((l) => this.px > l.x && this.px < l.x + l.w && l.broken < l.shards.length * 0.8);
      const k = this.kaijuBox;
      this.aimX = this.px + dir * 40;
      this.aimY = over ? over.y + over.h / 2 : this.px > k.x && this.px < k.x + k.w ? k.y + k.h * 0.4 : 0;
    } else {
      tx = clamp(this.aimX + (this.portrait ? 0 : this.aimX < W * 0.5 ? 130 : -150), 60, W - 60);
      if (this.portrait) tx = clamp(W * 0.5 + (this.aimX - W * 0.5) * 0.7, 60, W - 60);
      ty = H * 0.62 + (this.aimY / H) * H * 0.14;
      shoot = this.firing || this.pending > 0;
    }
    // Stay above the caption so the buttons are never covered.
    const room = this.shipW * 0.42;
    if (this.portrait || tx - this.shipW / 2 < this.captionBox.right) ty = Math.min(ty, this.captionBox.top - room);

    const ease = 1 - Math.exp(-dt * (this.mode === 'demo' ? 3 : 7));
    const before = this.px;
    this.px += (tx - this.px) * ease;
    this.py += (ty - this.py) * ease;
    this.pvx = (this.px - before) / Math.max(dt, 0.001);

    if (this.dizzy > 0) {
      this.dizzy -= dt;
      this.aim += dt * 16;
      return;
    }
    const want = Math.atan2(this.aimY - this.py, this.aimX - this.px);
    let delta = want - this.aim;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    this.aim += delta * (1 - Math.exp(-dt * 16));

    this.cool -= dt;
    if (shoot && this.cool <= 0 && Math.abs(delta) < 0.5) {
      this.fire();
      this.pending = Math.max(0, this.pending - 1);
      this.cool = this.mode === 'demo' ? 0.3 : 0.13;
      if (this.mode !== 'demo') this.idle = 0;
    }
  }

  private nose(): { x: number; y: number } {
    const r = this.shipW * 0.5;
    return { x: this.px + Math.cos(this.aim) * r, y: this.py + Math.sin(this.aim) * r };
  }

  private fire(): void {
    const n = this.nose();
    const spread = this.mode === 'pointer' ? rand(-0.03, 0.03) : 0;
    const speed = Math.max(1150, this.H * 1.5);
    this.bolts.push({
      x: n.x, y: n.y,
      vx: Math.cos(this.aim + spread) * speed,
      vy: Math.sin(this.aim + spread) * speed,
      life: 1.2,
      demo: this.mode === 'demo',
    });
    this.recoil = 1;
    for (let i = 0; i < 3; i++) this.puff(n.x, n.y, rand(5, 10), '#fff');
  }

  private stepBolts(dt: number): void {
    for (const b of this.bolts) {
      b.life -= dt;
      for (let sub = 0; sub < 3 && b.life > 0; sub++) {
        b.x += (b.vx * dt) / 3;
        b.y += (b.vy * dt) / 3;
        if (this.hitAt(b)) b.life = 0;
      }
      if (b.x < -60 || b.x > this.W + 60 || b.y < -60 || b.y > this.H + 60) b.life = 0;
    }
    this.bolts = this.bolts.filter((b) => b.life > 0);
  }

  private hitAt(b: Bolt): boolean {
    for (const ball of this.balls) {
      if (Math.hypot(ball.x - b.x, ball.y - b.y) < ball.r + 14) {
        ball.t = 99;
        this.boom(ball.x, ball.y, '#ff7a00', 10);
        this.shout('¡ZAS!', ball.x, ball.y);
        this.add(50, b.demo);
        return true;
      }
    }
    for (const l of this.letters) {
      if (b.x < l.x || b.x > l.x + l.w || b.y < l.y || b.y > l.y + l.h) continue;
      const lx = b.x - l.x;
      const ly = b.y - l.y;
      let near: Shard | null = null;
      let best = Infinity;
      for (const s of l.shards) {
        const d = Math.hypot(s.hx - lx, s.hy - ly);
        if (d < best) {
          best = d;
          near = s;
        }
      }
      if (!near || near.loose || near.back > 0 || !this.ctx.isPointInPath(l.hit, lx, ly)) continue;
      this.breakLetter(l, lx, ly, b);
      return true;
    }
    const k = this.kaijuBox;
    if (!this.kaijuDown && ((b.x - k.x - k.w / 2) / (k.w * 0.44)) ** 2 + ((b.y - k.y - k.h * 0.42) / (k.h * 0.36)) ** 2 < 1) {
      this.hitKaiju(b);
      return true;
    }
    return false;
  }

  private breakLetter(l: Letter, lx: number, ly: number, b: Bolt): void {
    const reach = Math.max(l.w, l.h) * 0.33;
    const dir = Math.atan2(b.vy, b.vx);
    let gone = 0;
    for (const s of l.shards) {
      if (s.loose || s.back > 0) continue;
      const d = Math.hypot(s.hx - lx, s.hy - ly);
      if (d > reach) continue;
      const a = Math.atan2(s.hy - ly, s.hx - lx) * 0.5 + dir * 0.5 + rand(-0.6, 0.6);
      const power = rand(260, 560);
      Object.assign(s, {
        loose: true,
        x: l.x + s.hx, y: l.y + s.hy,
        vx: Math.cos(a) * power + rand(-120, 120),
        vy: Math.sin(a) * power - rand(120, 320),
        spin: rand(-9, 9), rot: 0,
      });
      gone++;
    }
    l.broken += gone;
    l.quiet = 0;
    l.joltV += 420;
    this.boom(b.x, b.y, pick(['#ffe600', '#ff2e43', '#fff']), 9);
    this.add(gone * 10, b.demo);
    this.kick(b.vx, b.vy, b.demo ? 3 : 7);
    const wiped = l.broken >= l.shards.length * 0.85;
    if (wiped) {
      this.add(100, b.demo);
      this.shout('¡CRAC!', l.x + l.w / 2, l.y + l.h / 2, 1.25);
    } else if (!b.demo || Math.random() < 0.6) {
      this.shout(pick(['¡PUM!', '¡ZAS!', '¡TOMA!', '¡PUM!']), b.x + rand(-20, 20), b.y - 10);
    }
    if (this.letters.every((o) => o.broken > o.shards.length * 0.6)) {
      this.shout('¡KO!', this.W * 0.42, this.H * 0.35, 1, 1.3);
      this.add(500, b.demo);
      this.letters.forEach((o) => (o.quiet = 1.3));
    }
  }

  private hitKaiju(b: Bolt): void {
    this.boom(b.x, b.y, '#c6f432', 9);
    this.kaijuHurt = 0.32;
    this.p.kaiju.classList.add('is-hurt');
    this.kick(b.vx, b.vy, 6);
    this.add(50, b.demo);
    this.power = Math.max(0, this.power - 1 / 14);
    this.p.onPower(this.power);
    if (this.power <= 0) {
      this.kaijuDown = 2.6;
      this.p.kaiju.classList.add('is-down');
      this.shout('¡KO!', this.kaijuBox.x + this.kaijuBox.w / 2, this.kaijuBox.y + this.kaijuBox.h * 0.4, 1, 1.4);
      this.add(1000, b.demo);
      this.p.boxer.classList.add('is-happy');
      this.balls = [];
      this.kickWait = 0;
      this.kick(0, 1, 20);
    } else if (Math.random() < 0.55) {
      this.shout(pick(['¡AY!', '¡BOOM!', '¡PUM!']), b.x, b.y - 16);
    }
  }

  private stepLetters(dt: number): void {
    for (const l of this.letters) {
      l.joltV += (-l.jolt * 500 - l.joltV * 38) * dt;
      l.jolt += l.joltV * dt;
      l.squash = Math.max(0, l.squash - dt * 3);
      if (!l.broken) continue;
      l.quiet += dt;
      for (const s of l.shards) {
        if (s.loose) {
          s.vy += 1500 * dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.rot += s.spin * dt;
          const floor = this.H - 12;
          if (s.y > floor && s.vy > 0) {
            s.y = floor;
            s.vy *= -0.42;
            s.vx *= 0.7;
            s.spin *= 0.6;
          }
        } else if (s.back > 0) {
          s.back += dt * 2.5;
          if (s.back >= 2) {
            s.back = 0;
            l.broken--;
          }
        }
      }
      if (!l.returning && l.quiet > 1.9) {
        l.returning = true;
        this.zaps.push({ x: l.x + l.w / 2, y: l.y + l.h / 2, t: 0.34, seed: Math.random() * 99 });
        this.p.hen.classList.remove('is-casting');
        void this.p.hen.offsetWidth;
        this.p.hen.classList.add('is-casting');
        for (const s of l.shards) {
          if (!s.loose) continue;
          Object.assign(s, { loose: false, back: rand(0.55, 1.05), fromX: s.x, fromY: s.y, fromRot: s.rot % TAU });
        }
      }
      if (l.broken <= 0) {
        l.broken = 0;
        l.returning = false;
        l.squash = 1;
        for (let i = 0; i < 5; i++) this.puff(l.x + rand(0, l.w), l.y + l.h * rand(0.7, 1), rand(7, 15), '#fff');
      }
    }
  }

  private stepKaiju(dt: number): void {
    const { kaiju, pupils } = this.p;
    if (this.kaijuHurt > 0) {
      this.kaijuHurt -= dt;
      if (this.kaijuHurt <= 0) kaiju.classList.remove('is-hurt');
    }
    if (this.kaijuDown > 0) {
      this.kaijuDown -= dt;
      if (this.kaijuDown <= 0) {
        this.kaijuDown = 0;
        this.power = 1;
        this.p.onPower(1);
        kaiju.classList.remove('is-down');
        this.p.boxer.classList.remove('is-happy');
      }
    }
    const k = this.kaijuBox;
    const a = Math.atan2(this.py - k.y - k.h * 0.32, this.px - k.x - k.w / 2);
    pupils.style.transform = `translate(${(Math.cos(a) * 26).toFixed(1)}px,${(Math.sin(a) * 22).toFixed(1)}px)`;

    if (this.mode !== 'demo' && !this.kaijuDown && !this.calm) {
      this.spit -= dt;
      if (this.spit <= 0) {
        this.spit = rand(2.6, 4);
        const x = k.x + k.w / 2;
        const y = k.y + k.h * 0.52;
        const d = Math.atan2(this.py - y, this.px - x);
        this.balls.push({ x, y, vx: Math.cos(d) * 330, vy: Math.sin(d) * 330, r: this.portrait ? 20 : 30, t: 0 });
        kaiju.classList.remove('is-spitting');
        void kaiju.offsetWidth;
        kaiju.classList.add('is-spitting');
      }
    }
    for (const f of this.balls) {
      f.t += dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if (f.t < 90 && this.dizzy <= 0 && Math.hypot(f.x - this.px, f.y - this.py) < f.r + this.shipW * 0.24) {
        f.t = 99;
        this.dizzy = 0.75;
        this.combo = 0;
        this.boom(this.px, this.py, '#ff7a00', 14);
        this.shout('¡AY!', this.px, this.py - 50, 1.2);
        this.kick(f.vx, f.vy, 12);
      }
    }
    this.balls = this.balls.filter((f) => f.t < 5 && f.y < this.H + 60);
  }

  /** One push that eases back. A random shake on every frame would flicker above three flashes a second. */
  private kick(vx: number, vy: number, size: number): void {
    if (this.calm || this.kickWait > 0) return;
    const d = Math.hypot(vx, vy) || 1;
    this.kickX = (vx / d) * size;
    this.kickY = (vy / d) * size;
    this.kickWait = 0.4;
  }

  private add(points: number, demo: boolean): void {
    if (demo) return;
    this.combo = Math.min(9, this.combo + 1);
    this.comboT = 1.4;
    this.score += points * Math.max(1, Math.floor(this.combo / 2));
    this.p.onScore(this.score);
  }

  private shout(word: string, x: number, y: number, size = 1, life = 0.62): void {
    if (this.shouts.length > 4) this.shouts.shift();
    const sprite = this.words[word];
    const half = sprite.width / this.dpr / 2;
    this.shouts.push({ sprite, x: clamp(x, half * 0.8, this.W - half * 0.8), y: Math.max(y, 50), t: 0, life, size, tilt: rand(-0.22, 0.22) });
  }

  private puff(x: number, y: number, r: number, color: string): void {
    this.chips.push({ x, y, vx: rand(-120, 120), vy: rand(-120, 60), r, rot: 0, life: 0.34, max: 0.34, color, kind: 'puff' });
  }

  private boom(x: number, y: number, color: string, count: number): void {
    this.chips.push({ x, y, vx: 0, vy: 0, r: 46, rot: 0, life: 0.2, max: 0.2, color: '#fff', kind: 'ring' });
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU);
      const v = rand(180, 620);
      this.chips.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 160, r: rand(5, 12), rot: rand(0, TAU),
        life: rand(0.4, 0.75), max: 0.75, color: pick([color, '#fff', '#ffe600']), kind: 'chip',
      });
    }
  }

  // ---------------------------------------------------------------- drawing

  private draw(): void {
    const g = this.ctx;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.W, this.H);
    g.translate(this.kickX, this.kickY);
    g.lineJoin = 'round';
    g.lineCap = 'round';

    for (const l of this.letters) this.drawLetter(l);
    for (const l of this.letters) if (l.broken) this.drawLoose(l);
    for (const z of this.zaps) this.drawZap(z);
    for (const f of this.balls) this.drawBall(f);
    for (const b of this.bolts) this.drawBolt(b);
    if (this.started) this.drawShip();
    for (const c of this.chips) this.drawChip(c);
    for (const s of this.shouts) this.drawShout(s);
  }

  private drawLetter(l: Letter): void {
    const g = this.ctx;
    const k = l.squash > 0 ? Math.sin(l.squash * Math.PI * 2) * 0.07 * l.squash : 0;
    g.save();
    g.translate(l.x + l.w / 2 + l.jolt * 0.4, l.y + l.h + l.jolt * 0.5);
    g.scale(1 + k, 1 - k);
    g.translate(-l.w / 2, -l.h);
    if (!l.broken) {
      g.drawImage(l.sprite, 0, 0, l.w, l.h);
    } else {
      for (const s of l.shards) {
        if (s.loose || s.back > 0) continue;
        const w = s.sprite.width / this.dpr;
        g.drawImage(s.sprite, s.hx - w / 2, s.hy - w / 2, w, w);
      }
    }
    g.restore();
  }

  private drawLoose(l: Letter): void {
    const g = this.ctx;
    for (const s of l.shards) {
      let { x, y, rot } = s;
      if (s.back > 0) {
        const t = clamp(s.back - 1, 0, 1);
        const e = easeBack(t);
        x = s.fromX + (l.x + s.hx - s.fromX) * e;
        y = s.fromY + (l.y + s.hy - s.fromY) * e - Math.sin(t * Math.PI) * 60;
        rot = s.fromRot * (1 - e);
      } else if (!s.loose) {
        continue;
      }
      const w = s.sprite.width / this.dpr;
      g.save();
      g.translate(x, y);
      g.rotate(rot);
      g.drawImage(s.sprite, -w / 2, -w / 2, w, w);
      g.restore();
    }
  }

  private inked(path: Path2D, fill: string, line = 5): void {
    this.ctx.fillStyle = fill;
    this.ctx.strokeStyle = INK;
    this.ctx.lineWidth = line;
    this.ctx.stroke(path);
    this.ctx.fill(path);
  }

  private drawShip(): void {
    if (!this.ship) return;
    const g = this.ctx;
    const w = this.shipW;
    const h = (w * SHIP_BOX.h) / SHIP_BOX.w;
    const flip = Math.cos(this.aim) < 0 ? -1 : 1;
    g.save();
    g.translate(this.px - Math.cos(this.aim) * this.recoil * 14, this.py - Math.sin(this.aim) * this.recoil * 14);
    g.rotate(this.aim);
    g.scale(1, flip);
    const tail = -w * 0.44;
    const len = w * (0.24 + Math.min(0.3, Math.abs(this.pvx) / 2200)) * (this.calm ? 1 : rand(0.8, 1.2));
    const flame = (k: number) => {
      const p = new Path2D();
      const t = w * 0.085 * k;
      p.moveTo(tail, h * 0.14 - t);
      p.lineTo(tail - len * 0.55 * k, h * 0.14 - t * 1.5);
      p.lineTo(tail - len * 0.45 * k, h * 0.14 - t * 0.4);
      p.lineTo(tail - len * 1.15 * k, h * 0.14);
      p.lineTo(tail - len * 0.45 * k, h * 0.14 + t * 0.5);
      p.lineTo(tail - len * 0.6 * k, h * 0.14 + t * 1.5);
      p.lineTo(tail, h * 0.14 + t);
      p.closePath();
      return p;
    };
    this.inked(flame(1), '#ff7a00', 7);
    g.fillStyle = '#ffe600';
    g.fill(flame(0.58));
    g.drawImage(this.ship, -w / 2, -h / 2, w, h);
    g.restore();
  }

  private drawBolt(b: Bolt): void {
    const g = this.ctx;
    g.save();
    g.translate(b.x, b.y);
    g.rotate(Math.atan2(b.vy, b.vx));
    g.fillStyle = 'rgba(255,255,255,.75)';
    g.fillRect(-92, -3, 60, 6);
    g.fillRect(-74, -12, 34, 4);
    this.inked(new Path2D('M26 0L6 -12L-2 -6L-38 -7L-20 0L-38 7L-2 6L6 12Z'), '#ffe600', 7);
    g.restore();
  }

  private drawBall(f: Fireball): void {
    const g = this.ctx;
    g.save();
    g.translate(f.x, f.y);
    g.rotate(Math.atan2(f.vy, f.vx));
    const p = new Path2D();
    const wob = Math.sin(f.t * 30) * 0.15;
    p.arc(0, 0, f.r, -1.9, 1.9);
    p.lineTo(-f.r * (1.9 + wob), f.r * 0.7);
    p.lineTo(-f.r * 1.2, f.r * 0.1);
    p.lineTo(-f.r * (2.4 - wob), -f.r * 0.2);
    p.lineTo(-f.r * 1.1, -f.r * 0.5);
    p.closePath();
    this.inked(p, '#ff4fa3', 8);
    g.fillStyle = '#ffe600';
    g.beginPath();
    g.arc(f.r * 0.1, 0, f.r * 0.58, 0, TAU);
    g.fill();
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(f.r * 0.25, -f.r * 0.1, f.r * 0.25, 0, TAU);
    g.fill();
    g.restore();
  }

  private drawZap(z: { x: number; y: number; t: number; seed: number }): void {
    const { x, y } = this.henTip;
    const p = new Path2D();
    p.moveTo(x, y);
    const n = 7;
    const phase = Math.floor(z.t * 14);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const off = Math.sin(z.seed + i * 7.3 + phase * 2.1) * 26;
      p.lineTo(x + (z.x - x) * t + off, y + (z.y - y) * t + off * 0.6);
    }
    p.lineTo(z.x, z.y);
    const g = this.ctx;
    for (const [color, width] of [[INK, 17], ['#21e6ff', 9], ['#fff', 3]] as const) {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.stroke(p);
    }
  }

  private drawChip(c: Chip): void {
    const g = this.ctx;
    const t = c.life / c.max;
    g.save();
    g.translate(c.x, c.y);
    if (c.kind === 'chip') {
      g.rotate(c.rot);
      const r = c.r * Math.min(1, t * 2);
      this.inked(new Path2D(`M${-r} ${-r * 0.7}L${r * 0.9} ${-r}L${r} ${r * 0.6}L${-r * 0.3} ${r}Z`), c.color, 5);
    } else if (c.kind === 'puff') {
      const p = new Path2D();
      p.arc(0, 0, c.r * (1.5 - t * 0.5) * Math.min(1, t * 2.5), 0, TAU);
      this.inked(p, c.color, 5);
    } else {
      const p = new Path2D();
      const r = c.r * (1.25 - t * 0.6);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU;
        p.lineTo(Math.cos(a) * r * (i % 2 ? 0.5 : 1), Math.sin(a) * r * (i % 2 ? 0.5 : 1));
      }
      p.closePath();
      this.inked(p, c.color, 7);
    }
    g.restore();
  }

  private drawShout(s: Shout): void {
    const g = this.ctx;
    const inT = clamp(s.t / 0.12, 0, 1);
    const out = clamp((s.life - s.t) / 0.1, 0, 1);
    const k = s.size * (inT < 1 ? 0.3 + 0.95 * inT : 1.25 - 0.25 * clamp((s.t - 0.12) / 0.08, 0, 1)) * out;
    const w = s.sprite.width / this.dpr;
    const h = s.sprite.height / this.dpr;
    g.save();
    g.translate(s.x, s.y - s.t * 30);
    g.rotate(s.tilt);
    g.scale(k, k);
    g.drawImage(s.sprite, -w / 2, -h / 2, w, h);
    g.restore();
  }
}
