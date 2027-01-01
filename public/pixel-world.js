/*
 * NeiverGames pixel world.
 * One low-resolution canvas plays the loading run and then moves into the home hero, where it stays alive.
 * Everything is drawn at 1 canvas pixel = 1 art pixel and scaled up by CSS.
 */
(function () {
  'use strict';

  var ATLAS = /*ATLAS*/ {"mid":{"jungle":[[0,94],[94,58],[152,104],[256,90]],"dungeon":[[0,52],[52,55],[107,66],[173,49],[222,73],[295,51]],"space":[[0,58],[58,76],[134,84],[218,86],[304,54]],"city":[[0,69],[69,97],[166,93],[259,54],[313,45]]},"ground":{"jungle":[352,148,14],"dungeon":[352,126,14],"space":[352,146,14],"city":[352,136,14]},"logo":{"s":{"w":168,"h":95,"l":[[1,0,37,47,0,0],[35,2,29,44,38,0],[62,0,16,45,68,0],[75,2,34,42,85,0],[107,2,26,42,120,0],[131,2,36,44,147,0],[0,43,38,50,0,48],[34,42,37,51,39,48],[68,42,39,51,77,48],[104,42,31,50,117,48],[133,43,35,52,149,48]]},"m":{"w":232,"h":131,"l":[[2,0,51,65,0,0],[48,2,40,61,52,0],[84,1,24,61,93,0],[104,3,46,58,118,0],[148,3,36,57,165,0],[182,2,48,61,202,0],[0,59,52,69,0,66],[47,59,51,68,53,66],[93,58,55,69,105,66],[144,58,43,68,161,66],[183,59,49,72,205,66]]},"x":{"w":272,"h":153,"l":[[3,0,59,76,0,0],[57,3,46,70,60,0],[98,1,28,71,107,0],[122,1,54,71,136,0],[174,2,42,68,191,0],[213,3,57,70,234,0],[0,69,61,80,0,77],[55,68,60,81,62,77],[109,68,64,81,123,77],[169,68,50,79,188,77],[215,69,57,84,239,77]]},"l":{"w":316,"h":178,"l":[[4,0,68,88,0,0],[66,3,54,82,69,0],[114,2,33,82,124,0],[143,1,61,82,158,0],[201,2,50,80,220,0],[247,4,66,81,271,0],[0,81,71,93,0,89],[64,80,69,93,72,89],[127,79,74,94,142,89],[197,79,57,93,217,89],[250,81,66,97,275,89]]}},"sprites":{"crystal":[0,0,70,130],"f3":[71,0,64,73],"f6":[136,0,49,73],"jump":[186,0,38,72,13],"f7":[225,0,69,72],"f1":[295,0,63,71],"f4":[359,0,67,70],"fall":[427,0,54,68,25],"idle":[0,131,34,68,13],"tall":[35,131,31,67,12],"f5":[67,131,70,65],"run0":[138,131,42,61,24],"punch":[181,131,77,61,38],"run2":[259,131,38,59,21],"f0":[298,131,71,58],"run1":[370,131,57,53,29],"run3":[428,131,34,53,17],"kneel":[463,131,36,51,18],"f2":[0,200,80,48],"ball":[81,200,37,39],"dash":[119,200,83,36,42],"c12":[203,200,30,36],"c30":[234,200,25,36],"c33":[260,200,25,36],"c11":[286,200,27,35],"c31":[314,200,25,35],"c32":[340,200,25,35],"c03":[366,200,26,34],"c10":[393,200,27,34],"c13":[421,200,29,34],"c23":[451,200,28,31],"c01":[480,200,28,30],"c02":[0,249,27,30],"c22":[28,249,28,30],"c00":[57,249,27,29],"c20":[85,249,27,28],"c21":[113,249,28,28]}} /*END*/;
  var WORLDS = ['jungle', 'dungeon', 'space', 'city'];
  var BASE = 'pixel/';
  var DUST = [
    ['#e9ff9a', '#7ed321', '#4b8f1c'],
    ['#ffe08a', '#ff8a2a', '#c43a12'],
    ['#e6fbff', '#6ff2ff', '#b06cff'],
    ['#ffffff', '#ff5fb0', '#4fe3ff'],
  ];
  var FORE = [['f0', 'f1'], ['f2', 'f3'], ['f4', 'f5'], ['f6', 'f7']];
  // Where the sun, statues, planet and moon sit in each backdrop. A world opens with it on the right, so only one is ever in view.
  var LANDMARK = [102, 212, 214, 169];
  var GRAVITY = [760, 760, 430, 760];
  var JUMP = 318;
  var AUTO_SPEED = 92;
  var RUN_SPEED = 168;
  var WORLD_SECONDS = 9;

  var root = document.documentElement;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canvas = document.createElement('canvas');
  var ctx = canvas.getContext('2d', { alpha: false });
  canvas.className = 'pixel-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  // In flow, the canvas would stretch its host and trigger the resize observer forever.
  canvas.style.position = 'absolute';
  canvas.style.visibility = 'hidden';

  var W = 480, H = 270, GY = 214, scale = 3, tag = 'l', logoX = 0, logoY = 0;
  var images = {}, wanted = {};
  var mode = 'wait';
  var clock = 0, last = 0, raf = 0, paused = false, onScreen = true;
  var cam = 0, vx = 0, runDist = 0;
  var world = 0, shift = null, worldAge = 0;
  var hero = { sx: -40, y: 0, vy: 0, face: 1, air: false, spin: false, dash: 0, pose: null, poseFor: 0, jumps: 0 };
  var keys = {}, lastInput = -99;
  var trail = [], parts = [], mobs = [], gems = [], letters = [];
  var gemCount = 0, nextMob = 0, nextGem = 0;
  var shake = 0, flash = 0, pointer = null, roam = 0, enteredAt = [0, 0, 0, 0];
  var boot = null;
  var heroTint = null, gemFrames = null, minis = null;

  // ------------------------------------------------------------ helpers

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function mod(a, n) { return ((a % n) + n) % n; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function hash(i) { var s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function backOut(t) { var c = 1.9, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; }
  function px(c, x, y, w, h) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); }

  function load(name) {
    if (wanted[name]) return wanted[name];
    wanted[name] = new Promise(function (resolve) {
      var im = new Image();
      im.decoding = 'async';
      im.onload = function () { images[name] = im; resolve(true); };
      im.onerror = function () { resolve(false); };
      im.src = BASE + name + '.webp';
    });
    return wanted[name];
  }

  function worldFiles(i) {
    var w = WORLDS[i];
    return [w + '-far', w + '-mid', w + '-ground', 'logo-' + w + '-' + tag];
  }
  function loadWorld(i) { return Promise.all(worldFiles(i).map(load)); }
  function sceneReady(i) { return images.sprites && heroTint && worldFiles(i).slice(0, 3).every(function (n) { return images[n]; }); }
  function worldReady(i) { return worldFiles(i).every(function (n) { return images[n]; }); }

  function fromStrings(rows, pal) {
    var c = document.createElement('canvas');
    c.width = rows[0].length; c.height = rows.length;
    var g = c.getContext('2d');
    rows.forEach(function (row, y) {
      for (var x = 0; x < row.length; x++) {
        if (pal[row[x]]) { g.fillStyle = pal[row[x]]; g.fillRect(x, y, 1, 1); }
      }
    });
    return c;
  }

  function buildMinis() {
    var gp = { o: '#1b0f2e', w: '#ffffff', a: '#9ff7ff', b: '#3fc6f5', c: '#2a74d6', d: '#6b3fd0' };
    gemFrames = [
      ['...ooo...', '..owaao..', '.owaabbo.', 'owwaabbco', 'owaaabbco', 'owaabbbco', 'owaabbcco', '.oabbcdo.', '..obcdo..', '...odo...', '....o....'],
      ['...ooo...', '...owao..', '..owabo..', '.owaabco.', '.owaabco.', '.owabbco.', '.owabcco.', '..oabdo..', '..obcdo..', '...odo...', '....o....'],
      ['...ooo...', '...owo...', '..owao...', '..owabo..', '..owabo..', '..owabo..', '..oabco..', '..oabdo..', '...ocdo..', '...odo...', '....o....'],
    ].map(function (r) { return fromStrings(r, gp); });
    gemFrames.push(gemFrames[1]);
    var bird = { k: '#3a1f3a' }, bat = { k: '#190a22', r: '#ff5a2a' };
    var fly = { k: '#2a1030', p: '#ff8ad8', w: '#ffe3f6' };
    minis = {
      bird: [fromStrings(['k.....k', '.k...k.', '..kkk..', '...k...'], bird), fromStrings(['.......', '..kkk..', '.k.k.k.', 'k.....k'], bird)],
      bat: [fromStrings(['kk.......kk', 'kkkk.k.kkkk', '.kkkkkkkkk.', '..kkrkrkk..', '....kkk....'], bat), fromStrings(['....k.k....', '..kkkkkkk..', '.kkkrkrkkk.', 'kkk.kkk.kkk', 'k.........k'], bat)],
      fly: [fromStrings(['pp.k.pp', 'pwpkpwp', '.ppkpp.', '.pwkwp.', '.p.k.p.'], fly), fromStrings(['..pkp..', '..wkw..', '..pkp..', '..wkw..', '...k...'], fly)],
      car: [fromStrings(
        ['......kkkkkk......', '....kkbbkbbbkk....', '.kkkkbbbkbbbbkkkk.', 'rkmmmmmmmmmmmmmmky', 'rkkkkkkkkkkkkkkkky', '..ccc......ccc....'],
        { k: '#1b1230', b: '#7ff0ff', m: '#7a3fb8', r: '#ff3d6e', y: '#fff3a0', c: '#4fe3ff' })],
    };
    minis.car.push(minis.car[0]);
  }

  function buildTint() {
    var s = images.sprites;
    heroTint = ['#5ff3ff', '#ff5fd0', '#ffffff', '#fff3cf'].map(function (col) {
      var c = document.createElement('canvas');
      c.width = s.width; c.height = s.height;
      var g = c.getContext('2d');
      g.drawImage(s, 0, 0);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = col;
      g.fillRect(0, 0, c.width, c.height);
      return c;
    });
  }

  // ------------------------------------------------------------ layout

  function layout() {
    var box = canvas.parentElement ? canvas.parentElement.getBoundingClientRect() : null;
    var cw = (box && box.width) || window.innerWidth;
    var ch = (box && box.height) || window.innerHeight;
    var dpr = window.devicePixelRatio || 1;
    var wide = cw > ch;
    // Wider than 520 art pixels and the backdrop would show its sun twice.
    var ideal = Math.max(ch / 440, cw / 520, Math.min(ch / 268, cw / (wide ? 400 : 190 + clamp((cw - 390) * 0.2, 0, 90))));
    scale = Math.max(1, Math.round(ideal * dpr)) / dpr;
    W = Math.ceil(cw / scale);
    H = Math.ceil(ch / scale);
    GY = H - (wide ? clamp(Math.round(H * 0.215), 52, 66) : 112);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    canvas.style.width = W * scale + 'px';
    canvas.style.height = H * scale + 'px';
    ctx.imageSmoothingEnabled = false;

    var top = Math.round(70 / scale) + (wide ? 0 : 8);
    var pick = 's';
    ['s', 'm', 'x', 'l'].forEach(function (k) {
      var l = ATLAS.logo[k];
      if (l && l.w <= W - 16 && l.h <= GY - top - (wide ? 8 : 60)) pick = k;
    });
    tag = pick;
    var L = ATLAS.logo[tag];
    logoX = Math.round((W - L.w) / 2);
    logoY = Math.round(wide ? top + Math.max(0, (GY - top - 14 - L.h) * 0.4) : top + (GY - 70 - top - L.h) * 0.32);
    letters = L.l.map(function (b, i) {
      var old = letters[i];
      return { b: b, x: logoX + b[0], y: logoY + b[1], ox: 0, oy: 0, vy: 0, fly: old ? old.fly : null, on: old ? old.on : mode !== 'boot' && mode !== 'wait', hit: 0 };
    });
  }

  // ------------------------------------------------------------ scene drawing

  function tile(im, off, y) {
    var w = im.width, x = -Math.floor(mod(off, w));
    for (; x < W + 8; x += w) ctx.drawImage(im, x, y);
  }

  // The midground is cut into pieces and dealt in a different order each lap, so landmarks do not visibly repeat.
  var midRuns = WORLDS.map(function () { return null; });
  function midRun(wi) {
    if (midRuns[wi]) return midRuns[wi];
    var segs = ATLAS.mid[WORLDS[wi]], run = [], width = 0, prev = -1, seed = wi * 40 + 1;
    for (var lap = 0; lap < 6; lap++) {
      var bag = segs.map(function (s, i) { return i; });
      while (bag.length) {
        var k = lap ? Math.floor(hash(seed++) * bag.length) : 0;
        if (bag[k] === prev && bag.length > 1) k = (k + 1) % bag.length;
        prev = bag.splice(k, 1)[0];
        run.push({ x: width, s: segs[prev], flip: lap > 0 && hash(seed++) > 0.5 });
        width += segs[prev][1];
      }
    }
    midRuns[wi] = { run: run, width: width };
    return midRuns[wi];
  }

  function drawMid(im, wi, off, y) {
    var m = midRun(wi), o = Math.floor(mod(off, m.width));
    for (var i = 0; i < m.run.length; i++) {
      var p = m.run[i], w = p.s[1], x = p.x - o;
      if (x + w < -8) x += m.width;
      if (x > W + 8) continue;
      if (p.flip) {
        ctx.save(); ctx.translate(x + w, y); ctx.scale(-1, 1); ctx.drawImage(im, p.s[0], 0, w, im.height, 0, 0, w, im.height); ctx.restore();
      } else {
        ctx.drawImage(im, p.s[0], 0, w, im.height, x, y, w, im.height);
      }
    }
  }

  var ambientBack = [
    function jungle(t) {
      for (var i = 0; i < 5; i++) {
        var bx = mod(hash(i) * 600 + t * (16 + i * 3) - cam * 0.1, W + 60) - 30;
        ctx.drawImage(minis.bird[Math.floor(t * 6 + i) % 2], Math.round(bx), Math.round(GY * 0.2 + i * 9 + Math.sin(t + i) * 5));
      }
    },
    function dungeon(t) {
      for (var i = 0; i < 5; i++) {
        var bx = mod(hash(i + 9) * 700 - t * (34 + i * 7) - cam * 0.2, W + 60) - 30;
        ctx.drawImage(minis.bat[Math.floor(t * 9 + i) % 2], Math.round(bx), Math.round(GY * 0.14 + hash(i) * GY * 0.4 + Math.sin(t * 3 + i * 2) * 8));
      }
    },
    function space(t) {
      for (var i = 0; i < 34; i++) {
        var s = Math.sin(t * (1.5 + hash(i) * 3) + i * 4);
        if (s < 0) continue;
        var x = mod(hash(i + 3) * 900 - cam * 0.15, W), y = hash(i + 50) * GY * 0.7;
        px(i % 3 ? '#ffffff' : '#8ff6ff', x, y, 1, 1);
        if (s > 0.8) { px('#c9b6ff', x - 1, y, 3, 1); px('#c9b6ff', x, y - 1, 1, 3); px('#ffffff', x, y, 1, 1); }
      }
      for (var k = 0; k < 2; k++) {
        var p = mod(t * 0.45 + k * 0.5, 1), mx = W * (1.15 - p * 1.7) + k * 90, my = p * GY * 0.8 - 20 + k * 12;
        for (var j = 0; j < 16; j++) px(j < 3 ? '#ffffff' : j < 8 ? '#8ff6ff' : '#7a5cff', mx + j * 2, my - j, j < 3 ? 3 : 2, j < 3 ? 2 : 1);
      }
    },
    function city(t) {
      for (var i = 0; i < 4; i++) {
        var dir = i % 2 ? 1 : -1, sp = 40 + i * 16;
        var x = mod(hash(i + 21) * 800 + dir * t * sp - cam * 0.2, W + 80) - 40, y = GY * (0.1 + i * 0.13);
        ctx.save();
        ctx.translate(Math.round(x), Math.round(y + Math.sin(t * 2 + i) * 2));
        ctx.scale(dir, 1);
        for (var j = 0; j < 9; j++) px(j % 2 ? '#ff3d8e' : '#7a2a8e', -20 - j * 3, 3, 2, 1);
        ctx.drawImage(minis.car[0], -18, 0);
        ctx.restore();
      }
    },
  ];

  var ambientFront = [
    function jungle(t) {
      for (var i = 0; i < 18; i++) {
        var g = Math.sin(t * 2.4 + i * 1.7);
        var x = mod(hash(i) * 900 + Math.sin(t * 0.7 + i) * 16 - cam * 0.8, W), y = GY - 8 - hash(i + 40) * GY * 0.55 + Math.sin(t * 1.1 + i * 2) * 8;
        if (g > -0.2) px(g > 0.5 ? '#fbffb0' : '#b7e04a', x, y, 1, 1);
        if (g > 0.6) { px('#d8f56a', x - 1, y, 1, 1); px('#d8f56a', x + 1, y, 1, 1); px('#d8f56a', x, y - 1, 1, 1); px('#d8f56a', x, y + 1, 1, 1); }
      }
      for (var k = 0; k < 9; k++) {
        var ly = mod(hash(k + 70) * 400 + t * (18 + k * 2), GY + 10) - 8, lx = mod(hash(k + 90) * 900 + Math.sin(t * 1.6 + k) * 14 - cam, W);
        px(k % 3 ? '#8fd13a' : '#ffb03a', lx, ly, Math.sin(t * 5 + k) > 0 ? 3 : 2, Math.sin(t * 5 + k) > 0 ? 1 : 2);
      }
      for (var b = 0; b < 3; b++) {
        ctx.drawImage(minis.fly[Math.floor(t * 9 + b) % 2], Math.round(mod(hash(b + 5) * 700 + t * 12 - cam, W + 20) - 10), Math.round(GY - 30 - b * 13 + Math.sin(t * 2.2 + b * 2) * 10));
      }
    },
    function dungeon(t) {
      for (var i = 0; i < 46; i++) {
        var p = mod(hash(i) + t * (0.16 + hash(i + 7) * 0.24), 1);
        var x = mod(hash(i + 20) * 900 + Math.sin(t * 2 + i) * 7 - cam * (0.6 + hash(i) * 0.6), W), y = H - p * H * 1.05;
        px(p < 0.35 ? '#fff0a0' : p < 0.65 ? '#ff9a2a' : '#c8371a', x, y, i % 5 ? 1 : 2, i % 5 ? 1 : 2);
      }
    },
    function space(t) {
      for (var i = 0; i < 22; i++) {
        var x = mod(hash(i) * 900 + Math.sin(t * 0.6 + i) * 10 - cam, W), y = GY - mod(hash(i + 31) * 120 + t * (5 + hash(i) * 9), 120);
        px(i % 2 ? '#7dffe0' : '#d08aff', x, y, i % 4 ? 1 : 2, i % 4 ? 1 : 2);
      }
    },
    function city(t) {
      for (var i = 0; i < 90; i++) {
        var sp = 330 + hash(i) * 160, y = mod(hash(i + 11) * 500 + t * sp, GY + 30) - 10;
        var x = mod(hash(i + 60) * 900 - t * 70 - cam, W);
        ctx.globalAlpha = i % 3 ? 0.35 : 0.65;
        px('#a8d8ff', x, y, 1, 5); px('#a8d8ff', x - 1, y + 5, 1, 3);
      }
      ctx.globalAlpha = 0.8;
      for (var k = 0; k < 16; k++) {
        var s = mod(t * 5 + hash(k) * 9, 3), sx = mod(hash(k + Math.floor(t * 5 / 3 + hash(k) * 3) * 17) * 900 - cam, W);
        if (s < 1) px('#cfeaff', sx, GY - 1, 1, 1);
        else if (s < 2) { px('#cfeaff', sx - 2, GY - 2, 1, 1); px('#cfeaff', sx + 2, GY - 2, 1, 1); }
      }
      ctx.globalAlpha = 1;
    },
  ];

  function drawLetters(wi) {
    var im = images['logo-' + WORLDS[wi] + '-' + tag];
    if (!im) return;
    for (var i = 0; i < letters.length; i++) {
      var L = letters[i], b = L.b;
      if (!L.on) continue;
      if (L.fly) {
        var f = L.fly, t = clamp((clock - f.at) / f.len, 0, 1);
        if (clock < f.at) continue;
        var e = easeOut(t), s = Math.max(0.15, t < 0.6 ? 0.15 + (t / 0.6) * 1.35 : 1.5 - ((t - 0.6) / 0.4) * 0.5);
        var cx = f.x + (L.x + b[2] / 2 - f.x) * e, cy = f.y + (L.y + b[3] / 2 - f.y) * e - Math.sin(t * Math.PI) * 26;
        var w = Math.round(b[2] * s), h = Math.round(b[3] * s);
        ctx.drawImage(im, b[4], b[5], b[2], b[3], Math.round(cx - w / 2), Math.round(cy - h / 2), w, h);
      } else {
        ctx.drawImage(im, b[4], b[5], b[2], b[3], Math.round(L.x + L.ox), Math.round(L.y + L.oy), b[2], b[3]);
      }
    }
  }

  function drawWorld(wi) {
    var w = WORLDS[wi];
    var far = images[w + '-far'], mid = images[w + '-mid'], ground = images[w + '-ground'];
    if (!far || !mid || !ground) return;
    var lean = pointer ? (pointer.x / W - 0.5) * 10 : 0;
    tile(far, (cam - enteredAt[wi]) * 0.15 + LANDMARK[wi] - W * 0.74 + lean * 0.5, Math.min(-6, GY + 62 - far.height));
    ambientBack[wi](clock);
    drawMid(mid, wi, cam * 0.45 + 60 + lean, GY - mid.height + 3);
    drawLetters(wi);
    tile(ground, cam, GY - ATLAS.ground[w][2]);
    ambientFront[wi](clock);
  }

  function sprite(name, cx, bottom, flip, sheet) {
    var r = ATLAS.sprites[name];
    if (!r) return;
    var ax = r.length > 4 ? r[4] : r[2] / 2;
    var x = Math.round(cx - (flip ? r[2] - ax : ax)), y = Math.round(bottom - r[3]);
    var s = sheet || images.sprites;
    if (flip) {
      ctx.save(); ctx.translate(x + r[2], y); ctx.scale(-1, 1);
      ctx.drawImage(s, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]);
      ctx.restore();
    } else {
      ctx.drawImage(s, r[0], r[1], r[2], r[3], x, y, r[2], r[3]);
    }
  }

  function drawFore(wi) {
    var gap = boot ? 330 : 560, f = cam * 1.5, i0 = Math.floor((f - 90) / gap);
    for (var i = i0; i * gap - f < W + 90; i++) {
      var name = FORE[wi][mod(i, 2)], r = ATLAS.sprites[name];
      var x = i * gap - f + hash(i) * 120;
      if (name === 'f1') sprite(name, x, r[3] - 10, false);
      else sprite(name, x, H + 10, mod(i, 4) > 1);
    }
  }

  // Which world is on screen at x, so creatures change with the scenery.
  function worldAt(x, y) {
    if (!shift) return world;
    if (shift.kind === 'seam') return x > seamX(y) ? shift.to : world;
    var dx = x - shift.x, dy = y - shift.y;
    return dx * dx + dy * dy < shift.r * shift.r ? shift.to : world;
  }
  function seamX(y) { return shift.x + (H / 2 - y) * 0.35; }

  function clipShift() {
    var step = 6, y;
    ctx.beginPath();
    if (shift.kind === 'seam') {
      for (y = 0; y < H; y += step) { var sx = Math.round(seamX(y) / 3) * 3; if (sx < W) ctx.rect(sx, y, W - sx + 10, step); }
    } else {
      for (y = 0; y < H; y += step) {
        var d = shift.r * shift.r - Math.pow(y + step / 2 - shift.y, 2);
        if (d <= 0) continue;
        var half = Math.round(Math.sqrt(d) / 3) * 3;
        ctx.rect(Math.round(shift.x) - half, y, half * 2, step);
      }
    }
    ctx.clip();
  }

  function drawShiftEdge() {
    var cols = DUST[shift.to], step = 6, y, i;
    for (y = 0, i = 0; y < H; y += step, i++) {
      var n = hash(i + Math.floor(clock * 30) * 31);
      if (shift.kind === 'seam') {
        edge(Math.round(seamX(y) / 3) * 3, y, n);
      } else {
        var d = shift.r * shift.r - Math.pow(y + step / 2 - shift.y, 2);
        if (d <= 0) continue;
        var half = Math.round(Math.sqrt(d) / 3) * 3;
        edge(Math.round(shift.x) - half, y, n); edge(Math.round(shift.x) + half, y, 1 - n);
      }
    }
    function edge(x, yy, n) {
      px(cols[0], x - 2, yy, 4, step);
      px(cols[1], x - 5 - Math.round(n * 9), yy, 3 + Math.round(n * 9), step);
      px(cols[2], x - 14 - Math.round(n * 22), yy + 2, 6, 2);
      px(cols[1], x + 2, yy, 2 + Math.round(n * 5), 3);
    }
  }

  function heroPose() {
    if (hero.pose) return hero.pose;
    if (hero.dash > 0) return 'dash';
    if (hero.air) return hero.spin ? 'ball' : hero.vy > -40 ? 'jump' : 'fall';
    if (hero.land > 0 && Math.abs(vx) < 20) return 'kneel';
    if (Math.abs(vx) > 14) return 'run' + (Math.floor(runDist / 17) % 4);
    return 'idle';
  }

  // A cream outline keeps the heroine readable over any scenery.
  function outlined(name, cx, bottom, flip) {
    sprite(name, cx - 1, bottom, flip, heroTint[3]); sprite(name, cx + 1, bottom, flip, heroTint[3]);
    sprite(name, cx, bottom - 1, flip, heroTint[3]); sprite(name, cx, bottom + 1, flip, heroTint[3]);
    sprite(name, cx, bottom, flip);
  }

  function heroAnchor() {
    return W * (W > 300 ? 0.5 - 0.37 * Math.cos(roam * 0.32) : 0.5 - 0.3 * Math.cos(roam * 0.32));
  }

  function drawHero() {
    var i, tr;
    for (i = 0; i < trail.length; i++) {
      tr = trail[i];
      ctx.globalAlpha = 0.5 * (1 - (clock - tr.at) / 0.26);
      if (ctx.globalAlpha > 0) sprite(tr.pose, tr.x - (cam - tr.cam), tr.y, tr.flip, heroTint[i % 2]);
    }
    ctx.globalAlpha = 1;
    var pose = heroPose(), foot = GY + 3 - hero.y, flip = hero.face < 0;
    if (hero.y < 60) {
      var sw = Math.round(30 - hero.y * 0.25);
      ctx.globalAlpha = 0.35; px('#08040f', hero.sx - sw / 2, GY + 1, sw, 3); ctx.globalAlpha = 1;
    }
    if (pose === 'run1' || pose === 'run3') foot -= 2;
    if (pose === 'ball') {
      var r = ATLAS.sprites.ball;
      ctx.save();
      ctx.translate(Math.round(hero.sx), Math.round(foot - 32));
      ctx.rotate((Math.floor(clock * 22) % 4) * Math.PI / 2 * hero.face);
      var hx = -Math.round(r[2] / 2), hy = -Math.round(r[3] / 2);
      [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (o) { ctx.drawImage(heroTint[3], r[0], r[1], r[2], r[3], hx + o[0], hy + o[1], r[2], r[3]); });
      ctx.drawImage(images.sprites, r[0], r[1], r[2], r[3], hx, hy, r[2], r[3]);
      ctx.restore();
    } else {
      outlined(pose, hero.sx, foot - (pose === 'dash' ? 17 : 0), flip);
    }
  }

  function drawMobs() {
    for (var i = 0; i < mobs.length; i++) {
      var m = mobs[i], x = m.x - cam, wi = worldAt(x, GY - 10);
      var hover = wi === 2 ? 5 + Math.sin(clock * 4 + i) * 3 : 0;
      var name = 'c' + wi + (Math.floor(clock * 7 + i) % 4), r = ATLAS.sprites[name];
      if (!r) continue;
      var sq = m.squash > 0 ? Math.round(m.squash * 26) : 0;
      ctx.globalAlpha = 0.35; px('#08040f', x - 11, GY + 1, 22, 2); ctx.globalAlpha = 1;
      if (sq) ctx.drawImage(images.sprites, r[0], r[1], r[2], r[3], Math.round(x - r[2] / 2 - sq / 2), Math.round(GY + 3 - m.y - r[3] + sq), r[2] + sq, r[3] - sq);
      else sprite(name, x, GY + 3 - m.y - hover, m.dir < 0);
    }
  }

  function drawGems() {
    for (var i = 0; i < gems.length; i++) {
      var g = gems[i], f = gemFrames[Math.floor(clock * 9 + i) % 4];
      ctx.drawImage(f, Math.round(g.x - cam - 4), Math.round(GY - g.y - 5 + Math.sin(clock * 4 + i * 0.7) * 2));
    }
  }

  function drawParts() {
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      var s = p.life < 0.25 * p.max ? Math.max(1, p.s - 1) : p.s;
      if (p.img) {
        ctx.drawImage(images.sprites, p.img[0], p.img[1], p.img[2], p.img[3], Math.round(p.x), Math.round(p.y), p.img[2], p.img[3]);
      } else {
        px(p.c, p.x, p.y, s, s);
      }
    }
  }

  function burst(x, y, n, cols, power, size) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 6.283, v = power * (0.3 + Math.random() * 0.9);
      var life = rnd(0.25, 0.7);
      parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.3, life: life, max: life, c: cols[i % cols.length], s: 1 + Math.floor(Math.random() * (size || 2)), g: 320 });
    }
    if (parts.length > 420) parts.splice(0, parts.length - 420);
  }

  function dust(x, n) {
    var cols = DUST[worldAt(x, GY)];
    for (var i = 0; i < n; i++) {
      var life = rnd(0.2, 0.45);
      parts.push({ x: x + rnd(-8, 8), y: GY - 1, vx: rnd(-60, 30) - vx * 0.3, vy: rnd(-70, -10), life: life, max: life, c: cols[i % 3], s: 1 + (i % 3), g: 160 });
    }
  }

  function speedLines(k) {
    ctx.globalAlpha = k;
    for (var i = 0; i < 26; i++) {
      var y = hash(i) * (GY - 10), len = 30 + hash(i + 5) * 90;
      px(i % 3 ? '#ffffff' : DUST[world][1], mod(hash(i + 9) * 900 - clock * (900 + hash(i) * 500), W + 140) - 140, y, len, i % 4 ? 1 : 2);
    }
    ctx.globalAlpha = 1;
  }

  function drawImpact(t) {
    // Comic-style burst, stepped on a 3 px grid so it stays pixel art.
    var x0 = boot.hitX, y0 = boot.hitY, s = 3, x, y;
    var pal = ['#ffffff', '#ffe45e', '#ff3d8e'];
    for (y = 0; y < H; y += s) {
      for (x = 0; x < W; x += s) {
        var dx = x - x0, dy = y - y0, d = Math.sqrt(dx * dx + dy * dy);
        var a = (Math.atan2(dy, dx) / 6.283 + 1.02) * 22, k = a - Math.floor(a), wob = 0.5 + 0.22 * Math.sin(Math.floor(a) * 5.3);
        var spike = Math.abs(k - 0.5) * 2;
        var c = d < 30 + (1 - spike) * 34 ? pal[0] : k < wob ? pal[1] : pal[2];
        ctx.fillStyle = c; ctx.fillRect(x, y, s, s);
      }
    }
    var cr = ATLAS.sprites.crystal;
    ctx.drawImage(heroTint[2], cr[0], cr[1], cr[2], cr[3], Math.round(boot.cx - cr[2] / 2 + rnd(-2, 2)), Math.round(boot.cy - cr[3] / 2), cr[2], cr[3]);
    if (t > 0.035) ctx.drawImage(images.sprites, cr[0], cr[1], cr[2], cr[3], Math.round(boot.cx - cr[2] / 2 + rnd(-2, 2)), Math.round(boot.cy - cr[3] / 2), cr[2], cr[3]);
    outlined('punch', hero.sx, GY + 3 - hero.y, false);
  }

  function draw() {
    if (!sceneReady(world)) return;
    if (canvas.style.visibility) canvas.style.visibility = '';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    if (boot && boot.freeze > 0) { drawImpact(0.1 - boot.freeze); return; }
    var qx = shake > 0.4 ? Math.round(rnd(-shake, shake)) : 0, qy = shake > 0.4 ? Math.round(rnd(-shake, shake) * 0.7) : 0;
    ctx.translate(qx, qy);
    drawWorld(world);
    if (shift) {
      ctx.save(); clipShift(); drawWorld(shift.to); ctx.restore();
    }
    if (boot && boot.lines > 0) speedLines(boot.lines);
    drawGems();
    drawMobs();
    if (boot && boot.crystal) {
      var cr = ATLAS.sprites.crystal, bob = Math.sin(clock * 6) * 3;
      for (var i = 0; i < 12; i++) {
        var a = i / 12 * 6.283 + clock * 3, rr = 52 + Math.sin(clock * 9 + i) * 7;
        px(i % 2 ? '#8ff6ff' : '#ffffff', boot.cx + Math.cos(a) * rr, boot.cy + Math.sin(a) * rr * 1.2 + bob, 2, 2);
      }
      ctx.drawImage(images.sprites, cr[0], cr[1], cr[2], cr[3], Math.round(boot.cx - cr[2] / 2), Math.round(boot.cy - cr[3] / 2 + bob), cr[2], cr[3]);
    }
    drawHero();
    drawParts();
    if (shift) drawShiftEdge();
    if (shift) {
      drawFore(world);
      ctx.save(); clipShift(); drawFore(shift.to); ctx.restore();
    } else {
      drawFore(world);
    }
    if (flash > 0) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = Math.min(1, flash); px('#fffbe8', 0, 0, W, H); ctx.globalAlpha = 1; }
  }

  // ------------------------------------------------------------ simulation

  function setWorld(i) {
    world = i; worldAge = 0;
    window.dispatchEvent(new CustomEvent('neiver:world', { detail: i }));
  }

  function startShift(kind, to, len, x, y) {
    if (shift || to === undefined || !worldReady(to)) return false;
    enteredAt[to] = cam;
    shift = { kind: kind, to: to, t: 0, len: len, x: kind === 'seam' ? W + 60 : x, y: y || 0, r: 0 };
    return true;
  }

  function stepShift(dt) {
    if (!shift) return;
    shift.t += dt / shift.len;
    if (shift.kind === 'seam') shift.x = (W + 60) + (-120 - W) * Math.min(1, shift.t);
    else shift.r = Math.pow(Math.min(1, shift.t), 1.4) * (Math.sqrt(W * W + H * H) + 20);
    if (shift.t >= 1) { var to = shift.to; shift = null; setWorld(to); }
  }

  function jump(power) {
    if (hero.air && hero.jumps >= 2) { dash(); return; }
    hero.spin = hero.air;
    hero.air = true; hero.jumps++;
    hero.vy = power || JUMP;
    dust(hero.sx, 8);
  }

  function dash() {
    if (hero.dash > 0) return;
    hero.dash = 0.32; hero.vy = 0; hero.spin = false;
    hero.air = hero.air || hero.y > 0;
    burst(hero.sx, GY - hero.y - 24, 10, DUST[world], 90, 2);
  }

  function bump(i, power) {
    var L = letters[i];
    if (!L || clock - L.hit < 0.25) return;
    L.hit = clock; L.vy = -power;
    burst(L.x + L.b[2] / 2, L.y + L.b[3] * 0.8, 14, DUST[world], 110, 3);
  }

  function stepHero(dt, g) {
    if (hero.land > 0) hero.land -= dt;
    if (hero.dash > 0) {
      hero.dash -= dt;
      if (!hero.tr || clock - hero.tr > 0.028) {
        hero.tr = clock;
        trail.push({ x: hero.sx, y: GY + 3 - hero.y - 17, pose: 'dash', at: clock, cam: cam, flip: hero.face < 0 });
      }
    } else if (hero.air) {
      var before = hero.y;
      hero.vy -= g * dt;
      hero.y += hero.vy * dt;
      if (hero.spin && clock - (hero.tr || 0) > 0.04) { hero.tr = clock; }
      if (hero.y <= 0 && before > 0 || hero.y < 0) {
        hero.y = 0; hero.vy = 0; hero.air = false; hero.spin = false; hero.jumps = 0; hero.land = 0.16;
        dust(hero.sx, 12);
      }
    }
    while (trail.length && clock - trail[0].at > 0.26) trail.shift();
    runDist += Math.abs(vx) * dt;
  }

  function stepParts(dt) {
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      p.vy += p.g * dt; p.x += (p.vx - (p.fixed ? 0 : vx * 0.5)) * dt; p.y += p.vy * dt;
    }
    shake = Math.max(0, shake - dt * 22);
    flash = Math.max(0, flash - dt * 4.5);
  }

  function stepLetters(dt) {
    for (var i = 0; i < letters.length; i++) {
      var L = letters[i];
      if (L.fly) {
        if (clock >= L.fly.at + L.fly.len) {
          L.fly = null; L.vy = 60;
          shake = Math.max(shake, 3);
          burst(L.x + L.b[2] / 2, L.y + L.b[3] - 4, 12, DUST[0], 120, 3);
        }
        continue;
      }
      L.vy += (-L.oy * 260 - L.vy * 11) * dt;
      L.oy += L.vy * dt;
      var tx = 0;
      if (pointer && mode === 'play') {
        var dx = L.x + L.b[2] / 2 - pointer.x, dy = L.y + L.b[3] / 2 - pointer.y, d = Math.sqrt(dx * dx + dy * dy);
        if (d < 62) { tx = dx / (d + 1) * (62 - d) * 0.16; L.vy += dy / (d + 1) * (62 - d) * 16 * dt; }
      }
      L.ox += (tx - L.ox) * Math.min(1, dt * 12);
    }
  }

  function stepWorldLife(dt) {
    var i, m, x;
    for (i = mobs.length - 1; i >= 0; i--) {
      m = mobs[i];
      m.x += m.dir * 16 * dt;
      if (m.y > 0 || m.vy > 0) { m.vy -= 620 * dt; m.y = Math.max(0, m.y + m.vy * dt); if (!m.y) m.vy = 0; }
      if (m.squash > 0) m.squash -= dt;
      x = m.x - cam;
      if (x < -W || x > W * 2.4) { mobs.splice(i, 1); continue; }
      if (mode !== 'play' || clock - (m.hit || -9) < 0.5) continue;
      if (Math.abs(x - hero.sx) < 20 && hero.y < 30) {
        m.hit = clock;
        if (hero.air && hero.vy < 0) {
          m.squash = 0.3; hero.vy = 260; hero.jumps = 1; hero.spin = true;
          burst(x, GY - 22, 16, ['#ffffff', '#ffe45e', '#ff8ad8'], 130, 3);
        } else {
          m.vy = 230; m.y = 1; m.dir = -m.dir;
          burst(x, GY - 20, 8, ['#ffffff', '#ffe45e'], 90, 2);
        }
      }
    }
    for (i = gems.length - 1; i >= 0; i--) {
      var g = gems[i];
      x = g.x - cam;
      if (x < -W) { gems.splice(i, 1); continue; }
      if (Math.abs(x - hero.sx) < 17 && g.y > hero.y - 8 && g.y < hero.y + 68) {
        gems.splice(i, 1); gemCount++;
        burst(x, GY - g.y, 7, ['#ffffff', '#9ff7ff', '#3fc6f5'], 80, 2);
        if (mode === 'play') window.dispatchEvent(new CustomEvent('neiver:gems', { detail: gemCount }));
      }
    }
  }

  function gemArc(x, n, base, height, gap) {
    for (var i = 0; i < n; i++) gems.push({ x: x + i * gap, y: base + Math.sin(i / (n - 1) * Math.PI) * height });
  }

  function stepPlay(dt) {
    var auto = clock - lastInput > 5;
    var want = auto ? AUTO_SPEED : (keys.right ? RUN_SPEED : 0) - (keys.left ? RUN_SPEED : 0);
    if (hero.dash > 0) want = 380 * hero.face;
    vx += (want - vx) * Math.min(1, dt * (hero.dash > 0 ? 20 : 8));
    if (want) hero.face = want > 0 ? 1 : -1;
    cam += vx * dt;
    if (Math.abs(vx) > 14) roam += dt;
    hero.sx += (heroAnchor() - hero.sx) * Math.min(1, dt * 2.6);

    if (cam + W + 60 > nextMob) { mobs.push({ x: nextMob, y: 0, vy: 0, dir: Math.random() < 0.75 ? -1 : 1, squash: 0 }); nextMob += rnd(210, 380); }
    if (cam + W + 60 > nextGem) {
      if (Math.random() < 0.6) gemArc(nextGem, 7, 26, 52, 17); else gemArc(nextGem, 5, 20, 0, 18);
      nextGem += rnd(230, 360);
    }
    if (auto) {
      for (var i = 0; i < mobs.length; i++) {
        var d = mobs[i].x - cam - hero.sx;
        if (!hero.air && d > 18 && d < 50) jump(JUMP * 0.98);
      }
      if (hero.air && !hero.spin && hero.jumps === 1 && hero.vy < 20 && hash(Math.floor(cam / 300)) > 0.45) jump(250);
      if (hero.air && hero.jumps === 2 && hero.vy < -10 && !hero.dashed && hash(Math.floor(cam / 300) + 7) > 0.5) { hero.dashed = true; dash(); }
      if (!hero.air) hero.dashed = false;
    }
    stepHero(dt, GRAVITY[world]);
    if (hero.air && hero.vy > 0) {
      for (var k = 0; k < letters.length; k++) {
        var L = letters[k], head = GY - hero.y - 62;
        if (Math.abs(L.x + L.b[2] / 2 - hero.sx) < L.b[2] / 2 && head < L.y + L.b[3] - 8 && head > L.y + L.b[3] * 0.3) bump(k, 150);
      }
    }
    worldAge += dt;
    if (worldAge > WORLD_SECONDS && !shift) {
      for (var n = 1; n < 4; n++) if (startShift('seam', (world + n) % 4, 0.9)) break;
      worldAge = 0;
    }
  }

  // ------------------------------------------------------------ loading run

  function startBoot(offset) {
    mode = 'boot';
    var speed = clamp(W * 0.86, 240, 430);
    boot = { t: 0, speed: speed, freeze: 0, lines: 0, crystal: false, cx: 0, cy: 0, done: {}, anchor: W * 0.34 };
    cam = 0; hero.sx = -34; vx = speed;
    letters.forEach(function (L) { L.on = false; L.fly = null; });
    mobs = []; gems = []; parts = [];
    if (offset > 0) {
      ['j1', 'm1', 's1', 'j2', 's2', 'd1'].forEach(function (k) { boot.done[k] = offset > 0.4; });
      boot.t = offset; hero.sx = boot.anchor;
    }
  }

  function at(name, time, fn) {
    if (!boot.done[name] && boot.t >= time) { boot.done[name] = true; fn(); }
  }

  function meet(time) { return cam + boot.anchor + boot.speed * time; }

  function nextWorld() {
    for (var n = 1; n < 4; n++) {
      var to = world + n;
      if (to < 4 && worldReady(to)) return to;
    }
    return undefined;
  }

  function stepBoot(dt) {
    var b = boot;
    if (b.freeze > 0) {
      b.freeze -= dt;
      if (b.freeze <= 0) shatter();
      return;
    }
    b.t += dt;
    var t = b.t, g = 1280;

    at('m1', 0.02, function () {
      mobs.push({ x: meet(0.44), y: 0, vy: 0, dir: -1, squash: 0 });
      gemArc(meet(0.2), 9, 30, 46, b.speed * 0.058);
    });
    at('j1', 0.2, function () { hero.y = 1; jump(372); });
    at('s1', 0.5, function () { startShift('seam', nextWorld(), 0.27); });
    at('m2', 0.55, function () {
      mobs.push({ x: meet(0.56), y: 0, vy: 0, dir: -1, squash: 0 });
      gemArc(meet(0.34), 8, 34, 54, b.speed * 0.06);
    });
    at('j2', 0.86, function () { jump(390); hero.spin = true; hero.jumps = 1; });
    at('s2', 1.04, function () { startShift('seam', nextWorld(), 0.26); });
    at('d1', 1.2, function () {
      hero.spin = false; dash(); hero.dash = 0.46;
      gemArc(meet(0.06), 9, hero.y + 24, 0, b.speed * 0.05);
      mobs.push({ x: meet(0.3), y: 0, vy: 0, dir: -1, squash: 0 });
    });
    at('s3', 1.6, function () { startShift('seam', nextWorld(), 0.25); });
    at('m4', 1.5, function () { mobs.push({ x: meet(0.42), y: 0, vy: 0, dir: 1, squash: 0 }); });
    at('c', 1.72, function () { b.crystal = true; b.cAt = t; });
    at('j3', 2.02, function () {
      hero.jumps = 0; jump(1); hero.pose = 'jump';
      b.from = { x: hero.sx, y: hero.y }; b.leap = t;
    });

    b.lines = hero.dash > 0 ? 0.75 : b.leap ? 0.45 : 0;
    vx = b.speed * (hero.dash > 0 ? 1.3 : 1);

    if (b.crystal) {
      var k = clamp((t - b.cAt) / 0.56, 0, 1);
      b.cx = W + 50 + (W * 0.6 - W - 50) * easeOut(k);
      b.cy = Math.max(70, GY * 0.46);
    }
    if (b.leap) {
      vx = b.speed * (1 - 0.55 * clamp((t - b.leap) / 0.34, 0, 1));
      var q = clamp((t - b.leap) / 0.33, 0, 1), tx = W * 0.6 - 56, ty = GY - b.cy - 29;
      hero.sx = b.from.x + (tx - b.from.x) * q * q;
      hero.y = b.from.y + (ty - b.from.y) * Math.sin(q * Math.PI / 2);
      if (q > 0.5) hero.pose = 'punch';
      if (clock - (hero.tr || 0) > 0.022) { hero.tr = clock; trail.push({ x: hero.sx, y: GY + 3 - hero.y, pose: hero.pose, at: clock, cam: cam, flip: false }); }
      while (trail.length && clock - trail[0].at > 0.26) trail.shift();
      if (q >= 1) { b.freeze = 0.1; b.hitX = b.cx - 14; b.hitY = b.cy; hero.air = true; }
    } else {
      hero.sx += (b.anchor - hero.sx) * Math.min(1, dt * 9);
      if (hero.dash <= 0) hero.pose = null;
      stepHero(dt, g);
    }
    cam += vx * dt;
  }

  function shatter() {
    var b = boot, cr = ATLAS.sprites.crystal, x, y;
    for (y = 0; y < cr[3]; y += 9) {
      for (x = 0; x < cr[2]; x += 9) {
        var dx = x - cr[2] / 2, dy = y - cr[3] / 2, life = rnd(0.5, 1.1);
        parts.push({ x: b.cx + dx, y: b.cy + dy, vx: dx * rnd(4, 9) + 60, vy: dy * rnd(3, 7) - 90, life: life, max: life, s: 3, g: 420, fixed: true, img: [cr[0] + x, cr[1] + y, Math.min(9, cr[2] - x), Math.min(9, cr[3] - y)] });
      }
    }
    burst(b.cx, b.cy, 90, ['#ffffff', '#9ff7ff', '#ffe45e', '#ff5fd0'], 330, 4);
    shake = 9; flash = 0.55;
    b.crystal = false; b.leap = 0; b.lines = 0; b.after = clock;
    letters.forEach(function (L, i) {
      L.on = true;
      L.fly = { at: clock + i * 0.022, len: 0.34, x: b.cx, y: b.cy };
    });
    mobs = []; gems = [];
    hero.pose = 'ball'; hero.air = true; hero.vy = 190;
    if (world !== 0 && worldReady(0)) { shift = null; startShift('iris', 0, 0.42, b.cx, b.cy); }
    mode = 'after';
    boot = null;
    loader.impact();
  }

  function stepAfter(dt) {
    vx += (0 - vx) * Math.min(1, dt * 8);
    cam += vx * dt;
    hero.sx += (heroAnchor() - hero.sx) * Math.min(1, dt * 7);
    if (hero.air) {
      stepHero(dt, 1000);
      if (!hero.air) { hero.pose = 'kneel'; hero.poseFor = clock + 0.22; shake = Math.max(shake, 5); dust(hero.sx, 20); }
    } else if (hero.poseFor && clock > hero.poseFor) {
      hero.pose = null; hero.poseFor = 0;
      beginPlay();
    }
  }

  function beginPlay() {
    boot = null; mode = reduced ? 'still' : 'play';
    hero.pose = null; hero.air = hero.y > 0; hero.jumps = 0; hero.land = 0;
    letters.forEach(function (L) { L.on = true; });
    nextMob = cam + W * 0.8; nextGem = cam + W * 0.6; worldAge = 0;
    setWorld(world);
  }

  function settle() {
    shift = null; world = 0; enteredAt[0] = 0; boot = null; parts = []; trail = []; mobs = []; gems = [];
    roam = 0; hero.sx = heroAnchor(); hero.y = 0; hero.vy = 0; hero.air = false; hero.dash = 0; hero.face = 1;
    vx = 0; shake = 0; flash = 0; cam = 0;
    letters.forEach(function (L) { L.on = true; L.fly = null; L.oy = 0; L.vy = 0; });
    beginPlay();
    mobs.push({ x: W * 0.78, y: 0, vy: 0, dir: -1, squash: 0 });
    if (reduced) gemArc(W * 0.42, 7, 26, 40, 17);
  }

  function tick(dt) {
    clock += dt;
    if (mode === 'boot') stepBoot(dt);
    else if (mode === 'after') stepAfter(dt);
    else if (mode === 'play') stepPlay(dt);
    if (!(boot && boot.freeze > 0)) {
      stepShift(dt); stepWorldLife(dt); stepLetters(dt); stepParts(dt);
    }
  }

  function frame(now) {
    raf = 0;
    var dt = Math.min(0.1, (now - last) / 1000 || 0);
    last = now;
    while (dt > 0.0001) { var s = Math.min(dt, 1 / 60); tick(s); dt -= s; }
    draw();
    wake();
  }

  function wake() {
    if (raf || paused || !onScreen || mode === 'wait' || mode === 'still') return;
    raf = window.requestAnimationFrame(frame);
  }

  function resume() { last = performance.now(); wake(); if (mode === 'still' || paused) draw(); }

  // ------------------------------------------------------------ page API

  var observer = null, resizer = null;
  function mount(host) {
    if (!host) return;
    if (canvas.parentElement !== host) host.insertBefore(canvas, host.firstChild);
    layout();
    if (resizer) resizer.disconnect();
    if (window.ResizeObserver) {
      resizer = new ResizeObserver(function () {
        var before = tag;
        layout();
        if (tag !== before) { loadWorld(world).then(draw); [0, 1, 2, 3].forEach(loadWorld); }
        draw();
      });
      resizer.observe(host);
    }
    if (observer) observer.disconnect();
    if (window.IntersectionObserver) {
      observer = new IntersectionObserver(function (e) {
        onScreen = e[e.length - 1].isIntersecting;
        if (onScreen) resume();
      });
      observer.observe(host);
    }
    draw();
  }

  function toLocal(e) {
    var r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  }

  function tap(e) {
    if (mode !== 'play' || paused) return;
    var p = toLocal(e);
    for (var i = 0; i < letters.length; i++) {
      var L = letters[i];
      if (p.x > L.x && p.x < L.x + L.b[2] && p.y > L.y && p.y < L.y + L.b[3]) bump(i, 230);
    }
    if (clock - lastInput > 5) hero.face = 1;
    jump();
  }

  function hover(e) { if (e.pointerType !== 'touch') pointer = e.type === 'pointerleave' ? null : toLocal(e); }

  function go(i) {
    if (!worldReady(i)) { loadWorld(i).then(function () { if (worldReady(i)) go(i); }); return; }
    if (i === world && !shift) return;
    if (mode === 'still' || paused) { shift = null; enteredAt[i] = cam; setWorld(i); draw(); return; }
    if (mode === 'play' && !shift) startShift('iris', i, 0.7, hero.sx, GY - hero.y - 26);
  }

  function setPaused(v) {
    paused = v;
    if (!v) { if (mode === 'still') { reduced = false; mode = 'play'; nextMob = cam + W; nextGem = cam + W * 0.7; } resume(); }
  }

  var MAP = { ArrowLeft: 'left', ArrowRight: 'right', a: 'left', d: 'right' };
  function onKey(e) {
    if (mode !== 'play' || paused || !onScreen || e.metaKey || e.ctrlKey || e.altKey || window.scrollY > window.innerHeight * 0.5) return;
    var t = e.target;
    if (t && t.closest && t.closest('input, textarea, select, button, a') && (e.key === ' ' || e.key === 'Enter')) return;
    var k = e.key.length === 1 ? e.key.toLowerCase() : e.key, down = e.type === 'keydown';
    var playing = clock - lastInput < 5;
    if (MAP[k]) {
      keys[MAP[k]] = down; lastInput = clock;
    } else if (down && !e.repeat && (k === 'ArrowUp' || k === 'w' || (k === ' ' && playing))) {
      lastInput = clock; jump();
    } else if (down && !e.repeat && k === 'x') {
      lastInput = clock; dash();
    } else if (down && k >= '1' && k <= '4') {
      go(+k - 1); return;
    } else {
      return;
    }
    if (down && (k === 'ArrowUp' || k === ' ' || k === 'ArrowLeft' || k === 'ArrowRight')) e.preventDefault();
  }
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);
  window.addEventListener('blur', function () { keys = {}; });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) resume(); });
  canvas.addEventListener('click', tap);
  canvas.addEventListener('pointermove', hover);
  canvas.addEventListener('pointerleave', hover);

  window.NeiverWorld = {
    mount: function (host) { if (!loader.busy()) mount(host); },
    go: go,
    pause: setPaused,
    world: function () { return world; },
    state: function () { return { mode: mode, world: world, x: cam, y: hero.y, t: clock, W: W, H: H, scale: scale, logo: tag }; },
  };

  // ------------------------------------------------------------ loading screen

  var loader = (function () {
    var screen = document.getElementById('boot-screen');
    var active = !!screen && root.classList.contains('boot-on');
    var born = window.neiverBootAt || 0;
    var HARD_MAX = reduced ? 1600 : 4200;
    var left = false;
    var app = document.querySelector('app-root');
    var pips = active ? screen.querySelectorAll('[data-pip]') : [];
    function age() { return performance.now() - born; }

    function host() { return document.querySelector('[data-pixel-world]'); }

    function goToHash() {
      var id = decodeURIComponent(window.location.hash.slice(1));
      var target = id && document.getElementById(id);
      if (target) target.scrollIntoView();
    }

    function leave(skipped) {
      if (left) return;
      left = true;
      window.removeEventListener('keydown', skip, true);
      if (images.sprites && worldReady(0)) {
        if (skipped || mode === 'boot' || mode === 'wait') settle();
      }
      root.classList.remove('boot-on');
      root.classList.add('boot-done');
      if (app) app.removeAttribute('inert');
      if (screen) screen.hidden = true;
      mount(host());
      resume();
      goToHash();
      window.setTimeout(goToHash, 120);
      var main = document.getElementById('contenido');
      if (main) {
        if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
        main.focus({ preventScroll: true });
      }
    }

    function skip(e) {
      if (e.type === 'keydown' && (e.metaKey || e.ctrlKey || e.altKey || e.key === 'Shift')) return;
      if (e.type === 'keydown') { e.preventDefault(); e.stopPropagation(); }
      leave(true);
    }

    function start() {
      if (active) {
        if (app) app.setAttribute('inert', '');
        screen.addEventListener('click', skip);
        window.addEventListener('keydown', skip, true);
        window.setTimeout(function () { leave(false); }, Math.max(0, HARD_MAX - age()));
        screen.focus({ preventScroll: true });
      }
      mount(active ? screen.querySelector('.boot-world') : host());

      var first = Promise.all([load('sprites'), loadWorld(0)]);
      first.then(function () {
        if (pips[0]) pips[0].classList.add('is-on');
        [1, 2, 3].forEach(function (i) {
          loadWorld(i).then(function () { if (pips[i]) pips[i].classList.add('is-on'); });
        });
        if (!images.sprites || !worldReady(0)) return;
        buildMinis(); buildTint();
        root.classList.add('world-ready');
        if (left || !active) { settle(); resume(); return; }
        if (reduced) {
          settle(); draw();
          window.setTimeout(function () { leave(false); }, Math.max(120, 800 - age()));
          return;
        }
        // A slow start shortens the run instead of stretching the wait.
        var late = age() / 1000 - 1.1;
        startBoot(late > 0.3 ? Math.min(1.7, late) : 0);
        resume();
      });
    }

    return {
      start: start,
      leave: leave,
      busy: function () { return active && !left; },
      impact: function () { if (active) window.setTimeout(function () { leave(false); }, 560); },
    };
  })();

  window.NeiverBoot = { skip: function () { loader.leave(true); } };
  loader.start();
})();
