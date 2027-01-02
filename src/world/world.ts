import {
  AdditiveBlending,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  DirectionalLight,
  FogExp2,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoToneMapping,
  Object3D,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Plane,
  PointLight,
  Raycaster,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { build, GLOW, Library, loadLibrary } from './assets';
import { clamp, damp, Key, lerp, random, smooth, spring, track, v3 } from './math';
import { DROP, EMBER, MIST, Particles, SMOKE } from './particles';
import { Post } from './post';
import { createSky, SUN } from './sky';
import { createWater } from './water';

/** Moment of the intro in which the page underneath is handed over to the visitor. */
const HANDOFF = 2.2;
const INTRO_END = 3.3;
const LIFT = 1.16;
const TOP_Y = 10.55;
const GRAVITY = 58;

export interface Boot {
  progress(p: number): void;
  live(): void;
  leave(): void;
  fail(): void;
  skipped: boolean;
}

interface Letter {
  root: Group;
  home: Vector3;
  yaw: number;
  row: number;
  at: number;
  hover: number;
  kick: number;
  landed: boolean;
  burst: boolean;
  half: number;
}

const NARROW = { N: 8.6, E: 7.9, I: 3.1, V: 9, R: 8.5, G: 8.2, A: 9, M: 10.2, S: 8 } as Record<string, number>;

export async function start(canvas: HTMLCanvasElement, boot: Boot): Promise<void> {
  const low = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 560;
  const renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.toneMapping = NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;

  const library = await loadLibrary('world/world.glb', low, (p) => boot.progress(0.15 + p * 0.55));
  const world = new World(renderer, library, low, boot);
  boot.progress(0.8);
  await world.prepare();
  boot.progress(1);
  world.run();
}

class World {
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(40, 1, 0.5, 3000);
  private readonly post: Post;
  private readonly sky;
  private readonly water;
  private readonly fx: Particles;
  private readonly rnd = random(42);
  private readonly letters: Letter[] = [];
  private readonly key = new DirectionalLight('#ffe9d0', 3.6);
  private readonly blast = new PointLight('#ff8a3c', 0, 90, 1.6);
  private readonly ship = new Group();
  private readonly wing: Group[] = [];
  private readonly car = new Group();
  private readonly carBody = new Group();
  private readonly wheels: Group[] = [];
  private readonly pad = new Group();
  private readonly sword = new Group();
  private readonly head = new Group();
  private jaw = new Group();
  private readonly segments: InstancedMesh[] = [];
  private readonly segmentCount: number;
  private readonly rocks: { mesh: InstancedMesh; data: { p: Vector3; v: Vector3; r: Vector3; s: number; end: Vector3; at: number }[] }[] = [];
  private readonly flames: Mesh[] = [];
  private readonly glow: Record<string, MeshStandardMaterial> = {};

  private introTime = 0;
  private clock = 0;
  private last = 0;
  private speed = 1;
  private shake = 0;
  private flash = 0;
  private handed = false;
  private visible = true;
  private ratio = 1;
  private frames = 0;
  private slow = 1 / 60;
  private carryEmit = 0;
  private roar = 0;
  private readonly pointer = new Vector2();
  private readonly look = new Vector2();
  private hasPointer = false;
  private scroll = 0;
  private readonly ray = new Raycaster();
  private readonly cam: number[] = [];
  private portrait = 0;

  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly lib: Library,
    private readonly low: boolean,
    private readonly boot: Boot,
  ) {
    this.post = new Post(renderer, low);
    this.segmentCount = low ? 50 : 68;
    this.sky = createSky(renderer, low);
    const w = Math.min(innerWidth * Math.min(devicePixelRatio, 1.35), 1920);
    const h = Math.min(innerHeight * Math.min(devicePixelRatio, 1.35), 1200);
    const k = low ? 0.6 : 0.75;
    this.water = createWater(Math.round(w * k), Math.round(h * k), low);
    this.fx = new Particles(low ? 2600 : 6000);
    const s = this.scene;
    s.environment = this.sky.environment;
    s.environmentIntensity = 1.08;
    s.fog = new FogExp2('#8a5236', 0.0013);
    s.add(this.sky.mesh, this.water.mesh, this.fx.mesh);
    this.lights();
    this.horizon();
    this.title();
    this.cast();
    this.debris();
    for (const name of Object.keys(GLOW)) {
      const part = Object.values(lib).flat().find((p) => p.material.name === name);
      if (part) this.glow[name] = part.material as MeshStandardMaterial;
    }
    this.resize();
    this.listen();
  }

  private lights() {
    const { key } = this;
    key.position.set(-48, 50, 44);
    key.target.position.set(2, 6, 0);
    key.castShadow = true;
    key.shadow.mapSize.setScalar(this.low ? 1024 : 2048);
    const c = key.shadow.camera;
    c.left = -50;
    c.right = 50;
    c.top = 40;
    c.bottom = -34;
    c.near = 10;
    c.far = 190;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.06;
    key.shadow.radius = 3;
    const rim = new DirectionalLight('#ff8b3d', 6.5);
    rim.position.copy(SUN).multiplyScalar(100).setY(24);
    const cool = new DirectionalLight('#5fd6e6', 1.5);
    cool.position.set(70, 18, -12);
    this.scene.add(key, key.target, rim, cool, new HemisphereLight('#6fb4c0', '#7a3f22', 0.42), this.blast);
  }

  /** Mesas and mountains that give the plain its size. */
  private horizon() {
    const rnd = random(9);
    const layers: [number, number, string, string][] = [
      [980, 78, '#3a6268', '#d98a50'],
      [640, 46, '#1f464e', '#a85a32'],
      [400, 20, '#0f2f37', '#6b341f'],
    ];
    for (const [radius, height, cold, warm] of layers) {
      const n = 420;
      const positions: number[] = [];
      const colors: number[] = [];
      const index: number[] = [];
      const sunAz = Math.atan2(SUN.x, -SUN.z);
      const bumps = Array.from({ length: 46 }, () => [rnd() * Math.PI * 2, 0.02 + rnd() * 0.12, rnd(), rnd() > 0.55 ? 1 : 0]);
      const a = new Color(cold);
      const b = new Color(warm);
      for (let i = 0; i <= n; i++) {
        const az = (i / n) * Math.PI * 2 - Math.PI;
        let y = 0;
        for (const [c, w, h, mesa] of bumps) {
          let d = Math.abs(((az - c + Math.PI * 3) % (Math.PI * 2)) - Math.PI) / w;
          d = mesa ? smooth(1, 0.72, d) : Math.max(0, 1 - d);
          y = Math.max(y, d * h);
        }
        y = (y + (rnd() - 0.5) * 0.035 * (y > 0.05 ? 1 : 0)) * height + 1;
        const x = Math.sin(az) * radius;
        const z = -Math.cos(az) * radius;
        positions.push(x, -1, z, x, y, z);
        const k = Math.exp(-(((az - sunAz) * 1.1) ** 2));
        const c = a.clone().lerp(b, k);
        const base = c.clone().lerp(new Color('#ffb070'), 0.22 + k * 0.4);
        colors.push(base.r, base.g, base.b, c.r, c.g, c.b);
        if (i < n) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
      }
      const g = new BufferGeometry();
      g.setIndex(index);
      g.setAttribute('position', new Float32BufferAttribute(positions, 3));
      g.setAttribute('color', new Float32BufferAttribute(colors, 3));
      const m = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, fog: false, side: 2 }));
      m.frustumCulled = false;
      this.scene.add(m);
    }
  }

  private title() {
    const rows: [string, string, number][] = [
      ['NEIVER', 'cream', 1.02],
      ['GAMES', 'red', 1.04],
    ];
    rows.forEach(([word, colour, gap], row) => {
      const space = row === 0 ? 0.75 : 1.3;
      const total = [...word].reduce((s, c) => s + NARROW[c], 0) + space * (word.length - 1);
      let x = -total / 2;
      [...word].forEach((ch, i) => {
        const w = NARROW[ch];
        const cx = x + w / 2;
        x += w + space;
        const root = new Group();
        root.add(build(this.lib[`L_${ch}_${colour}`]));
        this.scene.add(root);
        const px = cx * gap;
        this.letters.push({
          root,
          home: v3(px, row === 0 ? TOP_Y : -0.35, (px / 24) ** 2 * 3.4 - (row === 0 ? 0.6 : 0)),
          yaw: -px * 0.0125,
          row,
          at: row === 0 ? 0.42 + i * 0.1 : LIFT + Math.abs(i - 2) * 0.035,
          hover: 0,
          kick: -99,
          landed: false,
          burst: false,
          half: w / 2,
        });
      });
    });
  }

  private flame(radius: number, length: number, color: string, power: number): Mesh {
    const g = new ConeGeometry(radius, length, 16, 1, true);
    g.translate(0, length / 2, 0);
    g.rotateX(-Math.PI / 2);
    const m = new Mesh(
      g,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: 2,
        uniforms: { c: { value: new Color(color).multiplyScalar(power) }, len: { value: length }, t: { value: 0 } },
        vertexShader: 'varying float k; varying vec3 n,v; uniform float len; void main(){ k=-position.z/len; vec4 mv=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
        fragmentShader: 'varying float k; varying vec3 n,v; uniform vec3 c; uniform float t; void main(){ float e=pow(abs(dot(n,v)),1.6); float a=pow(1.-k,2.2)*e*(.85+.15*sin(t*70.+k*30.)); gl_FragColor=vec4(mix(c,vec3(c.g+c.b+c.r)*.6,pow(1.-k,6.))*a,a); }',
      }),
    );
    this.flames.push(m);
    return m;
  }

  private cast() {
    const { lib, scene } = this;
    const makeShip = () => {
      const g = build(lib['ship']);
      for (const s of [-1, 1]) {
        const f = this.flame(0.62, 9, '#4fd8ff', 7);
        f.position.set(s * 2.15, 0.42, -5.4);
        g.add(f);
      }
      return g;
    };
    this.ship.add(makeShip());
    scene.add(this.ship);
    for (let i = 0; i < 2; i++) {
      const g = makeShip();
      g.scale.setScalar(0.62);
      this.wing.push(g);
      scene.add(g);
    }

    this.carBody.add(build(lib['car']));
    this.car.add(this.carBody);
    for (const [x, z] of [[-1.95, 2.9], [1.95, 2.9], [-1.95, -2.75], [1.95, -2.75]]) {
      const w = build(lib['wheel']);
      const hub = new Group();
      hub.add(w);
      hub.position.set(x, 1.15, z);
      this.wheels.push(hub);
      this.car.add(hub);
    }
    scene.add(this.car);

    this.pad.add(build(lib['pad']));
    this.sword.add(build(lib['sword']));
    scene.add(this.pad, this.sword);

    for (const p of lib['segment']) {
      const m = new InstancedMesh(p.geometry, p.material, this.segmentCount);
      m.castShadow = m.receiveShadow = !(p.material.name in GLOW);
      m.frustumCulled = false;
      this.segments.push(m);
      scene.add(m);
    }
    this.head.add(build(lib['head']));
    this.jaw = build(lib['jaw']);
    this.jaw.position.set(0, -0.32, 0);
    this.head.add(this.jaw);
    scene.add(this.head);
  }

  private debris() {
    const r = this.rnd;
    const perKind = this.low ? 26 : 56;
    for (const name of ['rock_a', 'rock_b', 'rock_c']) {
      const part = this.lib[name][0];
      const mesh = new InstancedMesh(part.geometry, part.material, perKind);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      const data = Array.from({ length: perKind }, (_, i) => {
        const big = name === 'rock_c' ? i < 12 : i < 15;
        const x = (r() * 2 - 1) * 29;
        const front = r() > 0.4;
        const end = big ? v3(x, -0.5 - r() * 0.5, front ? 4.5 + r() * 3.5 : -4 - r() * 4) : v3((r() * 2 - 1) * 44, -0.25, 6 + r() * 24);
        return {
          p: v3(x * 0.9, -1, front ? 2.5 : -2.5),
          v: v3((end.x - x * 0.9) * 0.9 + (r() - 0.5) * 8, big ? 8 + r() * 9 : 18 + r() * 26, (front ? 1 : -1) * (6 + r() * 20)),
          r: v3(r() * 9 - 4.5, r() * 9 - 4.5, r() * 9 - 4.5),
          s: big ? 1.1 + r() * 1.5 : 0.16 + r() * r() * 0.75,
          end,
          at: LIFT + r() * 0.08,
        };
      });
      this.rocks.push({ mesh, data });
      this.scene.add(mesh);
    }
  }

  private listen() {
    addEventListener('resize', () => this.resize());
    addEventListener('pointermove', (e) => {
      this.pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
      this.hasPointer = e.pointerType !== 'touch';
    }, { passive: true });
    addEventListener('pointerdown', (e) => {
      if (!this.handed || (e.target as HTMLElement).closest?.('a,button')) return;
      this.pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
      const hit = this.pick();
      if (hit && this.clock - hit.kick > 1) hit.kick = this.clock;
      else if (!hit) this.splashAtPointer();
    }, { passive: true });
    const onScroll = () => {
      const hero = document.querySelector('.hero');
      const height = hero ? hero.getBoundingClientRect().height : innerHeight;
      this.scroll = clamp(scrollY / (height - innerHeight * 0.6));
      this.visible = scrollY < height + 40;
      document.documentElement.style.setProperty('--travel', this.scroll.toFixed(3));
    };
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.renderer.domElement;
    if (!w || !h) return;
    const cap = this.low ? 1.35 : 1.6;
    const pr = Math.min(devicePixelRatio || 1, cap) * this.ratio;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.post.size(Math.round(w * pr), Math.round(h * pr));
    this.camera.aspect = w / h;
    this.portrait = smooth(1.25, 0.62, w / h);
  }

  async prepare() {
    this.pose(0.0001, 0);
    await this.renderer.compileAsync(this.scene, this.camera);
    // One hidden frame with everything in view uploads all buffers before the clock starts.
    this.pose(HANDOFF, 0);
    this.post.render(this.scene, this.camera, 0);
    for (const l of this.letters) l.landed = l.burst = false;
    // Show the opening frame, not the warm-up frame, as soon as the canvas appears.
    this.pose(0.0001, 0);
    this.post.render(this.scene, this.camera, 0);
  }

  run() {
    if (this.boot.skipped) this.introTime = INTRO_END;
    this.boot.live();
    let stopped = false;
    const giveUp = () => {
      stopped = true;
      this.boot.fail();
    };
    this.renderer.domElement.addEventListener('webglcontextlost', giveUp);
    const frame = (now: number) => {
      if (stopped) return;
      requestAnimationFrame(frame);
      const raw = this.last ? (now - this.last) / 1000 : 1 / 60;
      this.last = now;
      if (!this.visible || document.hidden) return;
      if (this.adapt(raw)) {
        giveUp();
        return;
      }
      const dt = Math.min(raw, 1 / 12);
      this.step(dt);
    };
    requestAnimationFrame(frame);
  }

  /** Lowers the resolution on machines that cannot keep up. Returns true when even that is hopeless. */
  private adapt(raw: number): boolean {
    if (raw > 0.5) return false;
    this.frames++;
    this.slow = lerp(this.slow, raw, 0.07);
    if (this.frames > 16 && this.slow > 0.1) return true;
    if (this.frames > 45 && this.slow > 0.025 && this.ratio > 0.5) {
      this.ratio *= 0.82;
      this.frames = 0;
      this.slow = 1 / 60;
      this.resize();
    }
    return false;
  }

  private step(dt: number) {
    if (this.boot.skipped && this.introTime < INTRO_END) this.speed = 7;
    else this.speed = 1;
    const d = dt * this.speed;
    this.clock += d;
    const before = this.introTime;
    if (this.introTime < INTRO_END) this.introTime += d;
    if (!this.handed && this.introTime >= HANDOFF) {
      this.handed = true;
      this.boot.leave();
    }
    this.events(before, this.introTime);
    this.interact(d);
    this.pose(this.introTime, d);
    this.emitters(d);
    this.fx.update(this.clock);
    this.post.render(this.scene, this.camera, this.clock);
  }

  // ------------------------------------------------------------ impacts
  private splash(x: number, z: number, power: number, width = 3) {
    const r = this.rnd;
    const t = this.clock;
    const q = this.low ? 0.45 : 1;
    for (let i = 0; i < 90 * power * q; i++) {
      const a = r() * Math.PI * 2;
      const s = (7 + r() * 20) * Math.sqrt(power);
      this.fx.emit(DROP, t, 0.7 + r() * 0.9, 0.12 + r() * r() * 0.5, x + Math.cos(a) * width, 0.2, z + Math.sin(a) * 2.6, Math.cos(a) * s * 0.6, (12 + r() * 26) * Math.sqrt(power), Math.sin(a) * s * 0.6, r());
    }
    for (let i = 0; i < 11 * Math.sqrt(power) * q; i++) {
      const a = r() * Math.PI * 2;
      const s = 10 + r() * 24;
      this.fx.emit(MIST, t, 0.55 + r() * 0.75, 2.5 + r() * 4, x + Math.cos(a) * width, 0.6, z + Math.sin(a) * 2, Math.cos(a) * s, 4 + r() * 15, Math.sin(a) * s * 0.7, r());
    }
    for (let i = 0; i < 26 * power * q; i++) {
      const a = r() * Math.PI * 2;
      this.fx.emit(EMBER, t, 0.5 + r() * 1.1, 0.14 + r() * 0.26, x + Math.cos(a) * width, 0.8, z + Math.sin(a) * 2, Math.cos(a) * (8 + r() * 26), 8 + r() * 26, Math.sin(a) * (8 + r() * 26), r());
    }
    this.water.ring(x, z, t, power);
  }

  private events(a: number, b: number) {
    for (const l of this.letters) {
      if (l.row === 0 && !l.landed && b >= l.at) {
        l.landed = true;
        if (b < INTRO_END) {
          this.splash(l.home.x, l.home.z + 1, 1, l.half);
          this.shake = Math.max(this.shake, 0.75);
          this.blast.position.set(l.home.x, 4, l.home.z + 9);
          this.blast.intensity = 1700;
        }
      }
      if (l.row === 1 && !l.burst && b >= l.at) {
        l.burst = true;
        if (b >= INTRO_END) continue;
        this.splash(l.home.x, l.home.z + 2, 2.3, l.half);
        this.splash(l.home.x, l.home.z - 3, 1.2, l.half);
        this.shake = 1.7;
        this.flash = Math.max(this.flash, 0.26);
        this.blast.position.set(0, 7, 14);
        this.blast.intensity = 4200;
      }
      if (this.clock - l.kick < 1.2 && l.kick > 0) {
        const since = this.clock - l.kick;
        if (since >= 0.62 && since - (b - a || 1 / 60) < 0.62 && l.row === 1) {
          this.splash(l.home.x, l.home.z + 3, 0.8, l.half);
          this.shake = Math.max(this.shake, 0.35);
        }
      }
    }
    if (a < 1.75 && b >= 1.75) this.roar = this.clock;
  }

  private splashAtPointer() {
    this.ray.setFromCamera(this.pointer, this.camera);
    const hit = this.ray.ray.intersectPlane(new Plane(v3(0, 1, 0), 0), v3());
    if (hit && hit.distanceTo(this.camera.position) < 130) this.splash(hit.x, hit.z, 0.35, 0.6);
  }

  private pick(): Letter | undefined {
    this.ray.setFromCamera(this.pointer, this.camera);
    let best: Letter | undefined;
    for (const l of this.letters) {
      const p = this.ray.ray.intersectPlane(new Plane(v3(0, 0, 1), -l.home.z - 3), v3());
      if (p && Math.abs(p.x - l.home.x) < l.half + 0.4 && p.y > l.home.y && p.y < l.home.y + 10) best = l;
    }
    return best;
  }

  private interact(dt: number) {
    this.look.x = damp(this.look.x, this.pointer.x, 3, dt);
    this.look.y = damp(this.look.y, this.pointer.y, 3, dt);
    const over = this.handed && this.hasPointer ? this.pick() : undefined;
    for (const l of this.letters) l.hover = damp(l.hover, l === over ? 1 : 0, 7, dt);
  }

  // ------------------------------------------------------------ pose
  private readonly dummy = new Object3D();

  private pose(t: number, dt: number) {
    const time = this.clock;
    const open = smooth(0.12, 0.85, this.scroll);

    for (const l of this.letters) {
      const o = l.root;
      o.position.copy(l.home);
      o.rotation.set(0, l.yaw, 0);
      if (l.row === 0) {
        const fall = 0.36;
        const since = t - l.at;
        if (since < 0) {
          const p = clamp(1 + since / fall);
          const e = p * p * 0.55 + p * 0.45;
          o.visible = p > 0;
          o.position.set(lerp(l.home.x * 2.1, l.home.x, e), lerp(74, 0, e), lerp(74, l.home.z, e));
          o.rotation.set((1 - e) * -2.6, l.yaw + (1 - e) * (l.home.x > 0 ? -2.2 : 2.2), (1 - e) * 1.4);
        } else {
          o.visible = true;
          const sink = -1.9 * Math.exp(-11 * since) * Math.cos(since * 24);
          const up = spring(t - LIFT - 0.015 - Math.abs(l.home.x) * 0.0015, 6.2, 10.5);
          o.position.y = sink + up * TOP_Y;
          const wob = Math.exp(-4.4 * Math.max(0, t - LIFT)) * (t > LIFT ? 1 : 0);
          o.rotation.x = -0.1 * Math.exp(-9 * since) * Math.cos(since * 21) + wob * 0.34 * Math.sin((t - LIFT) * 13 + l.home.x);
          o.rotation.z = (l.home.x > 0 ? 1 : -1) * 0.07 * Math.exp(-7 * since) * Math.cos(since * 19) + wob * 0.16 * Math.sin((t - LIFT) * 11 + l.home.x * 2);
        }
      } else {
        const since = t - l.at;
        o.visible = since > 0;
        const up = spring(since, 7.4, 10);
        o.position.y = lerp(-13, l.home.y, up);
        o.position.z += (1 - up) * -3;
        o.rotation.x = Math.exp(-6 * Math.max(0, since)) * -0.35 * Math.cos(since * 14);
      }
      if (this.handed) {
        o.position.z += l.hover * 2.6;
        o.rotation.x += -l.hover * 0.07 - this.look.y * 0.02;
        o.rotation.y += this.look.x * 0.045;
        o.position.y += Math.sin(time * 0.9 + l.home.x * 0.14) * 0.12 * (l.row === 0 ? 1 : 0);
        const k = time - l.kick;
        if (l.kick > 0 && k < 1.1) {
          const jump = k < 0.62 ? Math.sin((k / 0.62) * Math.PI) : 0;
          o.position.y += jump * 5;
          o.rotation.y += k < 0.62 ? smooth(0, 0.62, k) * Math.PI * 2 : 0;
        }
      }
      // While scrolling the title opens like a gate and lets the camera through.
      o.position.x += Math.sign(l.home.x || 0.4) * open * (l.row === 0 ? 9 : 17);
      o.position.y += open * (l.row === 0 ? 11 : 0);
      o.rotation.y += Math.sign(l.home.x) * open * -0.5;
      o.rotation.z += (l.row === 0 ? 1 : 0) * open * 0.14 * Math.sign(l.home.x);
    }

    this.poseRocks(t);
    this.poseShip(t, time);
    this.poseCar(t, time, dt);
    this.poseProps(t, time);
    this.poseWyrm(t, time);
    this.poseCamera(t, time, dt);

    this.blast.intensity *= Math.exp(-7 * dt);
    const heat = 1 + 2.6 * Math.exp(-3 * Math.max(0, t - LIFT)) * (t > LIFT ? 1 : 1.2);
    if (this.glow['glow_hot']) this.glow['glow_hot'].emissiveIntensity = GLOW['glow_hot'] * heat * (0.9 + 0.1 * Math.sin(time * 2.1));
    for (const f of this.flames) (f.material as ShaderMaterial).uniforms['t'].value = time;
    this.water.uniforms['uTime'].value = time;
  }

  private poseRocks(t: number) {
    const d = this.dummy;
    for (const { mesh, data } of this.rocks) {
      data.forEach((k, i) => {
        const s = t - k.at;
        if (s < 0) d.scale.setScalar(0);
        else {
          const y = k.p.y + k.v.y * s - 0.5 * GRAVITY * s * s;
          const flight = (2 * k.v.y) / GRAVITY;
          const e = clamp(s / flight);
          d.position.set(lerp(k.p.x, k.end.x, e), Math.max(y, k.end.y), lerp(k.p.z, k.end.z, e));
          const turn = Math.min(s, flight);
          d.rotation.set(k.r.x * turn, k.r.y * turn, k.r.z * turn);
          d.scale.setScalar(k.s);
        }
        d.updateMatrix();
        mesh.setMatrixAt(i, d.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  // ------------------------------------------------------------ ship
  private readonly flyIn = new CatmullRomCurve3([v3(9, 9, 150), v3(7, 7, 96), v3(-3, 8, 40), v3(-22, 20, -10), v3(-46, 34, -60), v3(-90, 46, -130)]);

  private aim(o: Object3D, p: Vector3, next: Vector3, bank: number) {
    o.position.copy(p);
    o.up.set(0, 1, 0);
    o.lookAt(next);
    o.rotateZ(bank);
  }

  private poseShip(t: number, time: number) {
    const inIntro = t < 2.1;
    if (inIntro) {
      const u = clamp(t / 1.5) ** 0.85;
      const p = this.flyIn.getPoint(u);
      this.aim(this.ship, p, this.flyIn.getPoint(Math.min(1, u + 0.01)).add(u >= 0.99 ? v3(-1, 0, -1) : v3()), -u * 1.1 + 0.2);
      this.ship.scale.setScalar(1);
    } else {
      const w = time * 0.55;
      const k = smooth(2.1, 3.1, t);
      const roll = smooth(0.86, 1, (time / 13) % 1);
      const p = v3(
        lerp(-21, -13, this.portrait) + Math.sin(w) * 4.5 + this.look.x * 2,
        lerp(30.5, 37, this.portrait) + Math.sin(w * 1.7) * 1.2 + this.look.y * 1.5,
        3 + Math.cos(w) * 4 - (1 - k) * 190,
      );
      const head = v3(0.62 + Math.cos(w) * 0.16 - (1 - k) * 0.4, -0.14 + Math.cos(w * 1.7) * 0.06, 1);
      this.aim(this.ship, p, head.add(p), -0.3 + Math.sin(w) * 0.25 + roll * roll * (3 - 2 * roll) * Math.PI * 2);
      this.ship.scale.setScalar(1.05);
    }
    this.wing.forEach((w, i) => {
      if (inIntro) {
        const u = clamp((t - 0.12 - i * 0.14) / 1.5);
        const off = v3(i ? 16 : -13, 5 + i * 5, 10);
        this.aim(w, this.flyIn.getPoint(u).add(off), this.flyIn.getPoint(Math.min(1, u + 0.01)).add(off).add(u >= 0.99 ? v3(-1, 0, -1) : v3()), -u * 0.9);
      } else {
        const a = time * 0.16 + i * 0.32;
        const p = v3(Math.cos(a) * (120 + i * 14), 46 + i * 7, -95 + Math.sin(a) * 50);
        this.aim(w, p, v3(Math.cos(a + 0.02) * (120 + i * 14), 46 + i * 7, -95 + Math.sin(a + 0.02) * 50), -0.45);
      }
    });
  }

  // ------------------------------------------------------------ car
  private readonly track = new CatmullRomCurve3(
    [v3(-16, 0, 23), v3(4, 0, 25), v3(25, 0, 21), v3(44, 0, 2), v3(34, 0, -24), v3(0, 0, -32), v3(-36, 0, -24), v3(-46, 0, 4), v3(-33, 0, 20)],
    true,
    'centripetal',
  );
  private carSpeed = 0;
  private readonly carDir = v3(0, 0, 1);

  private poseCar(t: number, time: number, dt: number) {
    const c = this.car;
    let p: Vector3;
    let dir: Vector3;
    let slide = 0;
    if (t < 1.5) {
      // Races alongside the camera during the approach.
      const z = lerp(84, -4, clamp(t / 1.25) ** 0.9);
      p = v3(lerp(-3, -33, smooth(0.15, 1.3, t)), 0, z);
      dir = v3(-0.42 * smooth(0.1, 0.6, t), 0, -1).normalize();
      this.carSpeed = 70;
      slide = Math.sin(t * 7) * 0.1 - 0.2 * smooth(0.5, 1.2, t);
    } else {
      const u = ((time - 1.5) / 11.5 + 0.86) % 1;
      p = this.track.getPointAt(u);
      dir = this.track.getTangentAt(u);
      const n = this.track.getTangentAt((u + 0.02) % 1);
      slide = clamp((dir.x * n.z - dir.z * n.x) * 3.2, -0.55, 0.55);
      this.carSpeed = 17;
    }
    c.position.copy(p);
    c.rotation.set(0, Math.atan2(dir.x, dir.z) + slide, 0);
    c.scale.setScalar(1.12);
    this.carDir.copy(dir);
    this.carBody.position.y = 0.06 * Math.sin(time * 23) + 0.05 * Math.sin(time * 37) + 0.05;
    this.carBody.rotation.set(-0.025, 0, clamp(slide * 0.28, -0.12, 0.12));
    this.wheels.forEach((w, i) => {
      w.rotation.set(0, i < 2 ? -slide * 1.1 : 0, 0);
      w.children[0].rotation.x += dt * this.carSpeed * 0.7;
    });
  }

  // ------------------------------------------------------------ sword, gamepad
  private poseProps(t: number, time: number) {
    const wide = 1 - this.portrait;
    const s = clamp((t - 1.34) / 0.24);
    const k = s * s;
    const thud = s >= 1 ? Math.exp(-6 * (t - 1.58)) * Math.cos((t - 1.58) * 34) * 0.05 : 0;
    const sx = lerp(-17, -28.6, wide);
    const sz = lerp(17, 7, wide);
    this.sword.position.set(sx, lerp(70, 13.2, k), sz);
    this.sword.rotation.set(0.1 + thud, 0.42, 0.17 + thud);
    this.sword.scale.setScalar(1.28);
    this.sword.visible = s > 0;
    if (dtCross(this.prevProp, t, 1.58)) this.splash(sx, sz, 0.9, 1);

    const g = clamp((t - 1.5) / 0.34);
    const e = g * g;
    const settle = g >= 1 ? Math.exp(-4 * (t - 1.84)) * Math.cos((t - 1.84) * 15) : 0;
    const px = lerp(13, 24, wide);
    const pz = lerp(22, 15, wide);
    this.pad.position.set(px + (1 - e) * 16, lerp(46, 2.9, e) - settle * 1.1 + Math.sin(time * 0.8) * 0.1, pz + (1 - e) * 10);
    this.pad.rotation.set(-0.42 + (1 - e) * 4 + settle * 0.1, -0.5 - (1 - e) * 2, 0.3 + (1 - e) * 3 + Math.sin(time * 0.7) * 0.012);
    this.pad.scale.setScalar(lerp(0.95, 1.12, wide));
    this.pad.visible = g > 0;
    if (dtCross(this.prevProp, t, 1.84)) this.splash(px, pz, 1.2, 4);
    this.prevProp = t;
    if (this.glow['glow_cyan']) this.glow['glow_cyan'].emissiveIntensity = GLOW['glow_cyan'] * (0.75 + 0.35 * Math.sin(time * 2.6));
  }
  private prevProp = 0;

  // ------------------------------------------------------------ wyrm
  private readonly spine = Array.from({ length: 11 }, () => v3());
  private readonly spineCurve = new CatmullRomCurve3(this.spine, false, 'centripetal');

  private poseWyrm(t: number, time: number) {
    const rise = smooth(1.3, 2.5, t);
    const p = this.portrait;
    const sway = Math.sin(time * 0.7);
    const sway2 = Math.sin(time * 0.53 + 1);
    const roarK = smooth(0, 0.35, time - this.roar) * smooth(1.9, 1.1, time - this.roar) * (this.roar > 0 ? 1 : 0);
    const loop = Math.max(0, Math.sin(time * 0.31)) ** 12;
    const snarl = Math.max(roarK, loop * 0.8);
    const set = (i: number, x: number, y: number, z: number) => this.spine[i].set(x, y - (1 - rise) * 46, z);
    const hx = lerp(25.5, 13, p);
    const hy = lerp(26, 35, p);
    const lx = this.look.x * 2.2;
    const ly = this.look.y * 1.6;
    set(0, hx + sway * 1.1 + lx, hy + sway2 * 0.9 + ly, 9 + snarl * 2.5);
    set(1, hx + 4.6 + sway * 0.8 + lx * 0.7, hy + 1.8 + sway2 * 0.7 + ly * 0.6, 2);
    set(2, hx + 9.4 + sway * 0.3, hy - 4.5, -5);
    set(3, hx + 9 - sway * 0.5, hy - 14, -9);
    set(4, hx + 1.5 - sway, 3.5, -14);
    set(5, hx - 8, -9 + sway2, -19);
    set(6, 7, lerp(20, 30, p) + sway2 * 1.5, -25);
    set(7, -13, -9, -24);
    set(8, lerp(-31, -19, p) + sway, lerp(21, 30, p) + sway * 1.6, -15);
    set(9, lerp(-41, -28, p), -4, -9);
    set(10, lerp(-46, -33, p), -18, -4);
    this.spineCurve.updateArcLengths();
    const n = this.segmentCount;
    const d = this.dummy;
    const pos = v3();
    const tan = v3();
    for (let i = 0; i < n; i++) {
      const u = (i + 0.35) / n;
      this.spineCurve.getPointAt(u, pos);
      this.spineCurve.getTangentAt(u, tan);
      const girth = (1.5 + 1.25 * smooth(0, 0.2, u)) * (1 - 0.72 * smooth(0.55, 1, u));
      const breathe = 1 + 0.03 * Math.sin(time * 2.2 - i * 0.35);
      d.position.copy(pos);
      d.up.set(0, 1, 0.35);
      d.lookAt(pos.x - tan.x, pos.y - tan.y, pos.z - tan.z);
      const length = this.spineCurve.getLength() / n;
      d.scale.set(girth * breathe, girth * breathe, length * 0.98);
      d.updateMatrix();
      for (const m of this.segments) m.setMatrixAt(i, d.matrix);
    }
    for (const m of this.segments) m.instanceMatrix.needsUpdate = true;

    const h = this.head;
    h.visible = rise > 0;
    this.spineCurve.getPointAt(0, pos);
    h.position.copy(pos);
    const aim = v3(lerp(5, 0, p) + this.look.x * 24, 9 + this.look.y * 12, 46);
    h.up.set(0.12 * sway, 1, 0);
    h.lookAt(aim);
    h.rotateX(-snarl * 0.3);
    h.scale.setScalar(2.35);
    this.jaw.rotation.x = 0.16 + 0.05 * Math.sin(time * 1.9) + snarl * 0.62;
    this.snarl = snarl;
  }
  private snarl = 0;

  // ------------------------------------------------------------ continuous effects
  private emitters(dt: number) {
    const r = this.rnd;
    const t = this.clock;
    this.carryEmit += dt * (this.low ? 45 : 110);
    const fast = this.introTime < 1.5;
    while (this.carryEmit > 1) {
      this.carryEmit--;
      const back = this.carDir;
      const side = r() > 0.5 ? 1 : -1;
      const c = this.car.position;
      const sp = fast ? 2.1 : 1;
      const bx = c.x - back.x * 3.4 + back.z * side * 2.3;
      const bz = c.z - back.z * 3.4 - back.x * side * 2.3;
      this.fx.emit(DROP, t, 0.5 + r() * 0.5, 0.1 + r() * 0.24, bx, 0.3, bz, (-back.x * 7 + back.z * side * 5) * sp + (r() - 0.5) * 5, (4 + r() * 9) * Math.sqrt(sp), (-back.z * 7 - back.x * side * 5) * sp + (r() - 0.5) * 5, r());
      if (r() < 0.22) this.fx.emit(MIST, t, 0.7 + r() * 0.8, (1.1 + r() * 1.9) * sp, bx, 0.5, bz, -back.x * 5 + back.z * side * 4, 2.5 + r() * 4, -back.z * 5 - back.x * side * 4, r());
      if (r() < 0.10) {
        // Embers carried by the wind across the whole scene.
        this.fx.emit(EMBER, t, 2.5 + r() * 3, 0.1 + r() * 0.16, (r() - 0.5) * 90, r() * 24, -14 + r() * 52, 3 + r() * 5, 3 + r() * 3, r() * 3, r());
      }
      // Smoke and fire behind falling letters.
      for (const l of this.letters)
        if (l.row === 0 && !l.landed && l.root.visible && this.introTime > 0.06) {
          const p = l.root.position;
          for (let k = 0; k < 2; k++) this.fx.emit(r() < 0.5 ? SMOKE : EMBER, t, 0.5 + r() * 0.6, 1.2 + r() * 2.4, p.x + (r() - 0.5) * 6, p.y + 4 + r() * 5, p.z + r() * 7, (r() - 0.5) * 9, 10 + r() * 12, 14 + r() * 12, r());
        }
      if (this.snarl > 0.35) {
        const f = v3(0, -0.4, 3.4).applyQuaternion(this.head.quaternion).multiplyScalar(2.35).add(this.head.position);
        const dir = v3((r() - 0.5) * 0.5, (r() - 0.5) * 0.4, 1).applyQuaternion(this.head.quaternion);
        const s = 15 + r() * 20;
        this.fx.emit(r() < 0.7 ? EMBER : SMOKE, t, 0.4 + r() * 0.7, r() < 0.7 ? 0.35 + r() * 0.6 : 1.5, f.x, f.y, f.z, dir.x * s, dir.y * s, dir.z * s, r());
      }
    }
    if (this.introTime > 1.35 && r() < dt * 9) {
      const i = [4, 6, 8][Math.floor(r() * 3)];
      const p = this.spine[i];
      this.fx.emit(MIST, t, 1.6, 4 + r() * 3, p.x + (r() - 0.5) * 8, 0.6, p.z + 2, (r() - 0.5) * 6, 2 + r() * 3, 2, r());
    }
    if (this.introTime > 1.35 && r() < dt * 1.4) {
      const i = [4, 5, 7, 9][Math.floor(r() * 4)];
      this.water.ring(this.spine[i].x, this.spine[i].z, t, 0.35);
    }
  }

  // ------------------------------------------------------------ camera
  // time, position xyz, target xyz, roll, field of view
  private readonly shot: Key[] = [
    [0, 2, 2.0, 112, 0, 7, 0, 0.1, 66],
    [0.3, 1, 1.5, 78, -5, 7, 0, 0.05, 66],
    [0.62, -7, 1.5, 47, -4, 7, 0, -0.09, 64],
    [1.0, 3, 1.9, 31, 1, 6.6, 0, -0.04, 64],
    [1.16, 4, 2.1, 30, 1.5, 7, 0, 0.02, 64],
    [1.42, 2, 3.2, 35, 0, 10.5, 0, 0.03, 60],
    [2.0, -4, 4.4, 46, 1, 11.4, 0, -0.012, 51],
    [INTRO_END, 0, 0, 0, 0, 0, 0, 0, 0],
  ];

  private poseCamera(t: number, time: number, dt: number) {
    const a = this.camera.aspect;
    const p = this.portrait;
    const fov = lerp(43, 50, p);
    const half = Math.tan((fov * Math.PI) / 360);
    const dist = Math.max(lerp(50, 50, p), lerp(77, 52, p) / (2 * half * a));
    const hero = this.shot[this.shot.length - 1];
    hero[1] = lerp(-15, 2, p);
    hero[2] = lerp(4.6, 9, p);
    hero[3] = dist;
    hero[4] = lerp(0.9, 0, p);
    hero[5] = lerp(11.6, 12, p);
    hero[6] = 0;
    hero[7] = 0;
    hero[8] = fov;
    const c = track(this.shot, t, this.cam);
    // Portrait screens need more distance for the same framing.
    const far = t < INTRO_END ? lerp(1, Math.max(1, 1.5 / a), smooth(0.35, 1, t) * (1 - smooth(2, INTRO_END, t))) : 1;
    let [x, y, z, tx, ty, tz] = c;
    let roll = c[6];
    let f = c[7];
    z *= far;

    const calm = smooth(HANDOFF, INTRO_END, t);
    x += (this.look.x * 6.5 + Math.sin(time * 0.23) * 1.6) * calm;
    y += (this.look.y * 2.6 + Math.sin(time * 0.31) * 0.45) * calm;
    tx += this.look.x * 1.2 * calm;

    const s = this.scroll;
    if (s > 0) {
      const e = smooth(0, 1, s);
      z = lerp(z, -7, e);
      y = lerp(y, 7, smooth(0, 0.8, s));
      x = lerp(x, 0, e);
      tx = lerp(tx, -12, e);
      ty = lerp(ty, 12, e);
      tz = lerp(tz, -70, e);
      f = lerp(f, 62, e);
      roll += Math.sin(e * Math.PI) * 0.06;
    }

    this.shake *= Math.exp(-5.5 * dt);
    const k = this.shake;
    x += Math.sin(time * 71) * k * 0.55;
    y += Math.sin(time * 83 + 1) * k * 0.5;
    roll += Math.sin(time * 57 + 2) * k * 0.014;
    this.camera.position.set(x, Math.max(0.7, y), z);
    this.camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    this.camera.lookAt(tx, ty, tz);
    if (this.camera.fov !== f) this.camera.fov = f;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();

    const fx = this.post.fx;
    this.flash *= Math.exp(-9 * dt);
    fx.flash = this.flash;
    const rush = (1 - smooth(0.45, 0.95, t)) * 0.1 + Math.max(0, smooth(2.0, 2.3, t) - smooth(2.5, 3.0, t)) * 0.05;
    fx.blur = rush + k * 0.028 + smooth(0.35, 0.9, s) * 0.05;
    fx.aberration = 0.0009 + k * 0.006;
    fx.exposure = lerp(0.7, 1, smooth(0, 0.35, t)) + smooth(0.72, 1, s) * 1.1;
  }
}

function dtCross(before: number, now: number, at: number): boolean {
  return before < at && now >= at && now - before < 0.5;
}
