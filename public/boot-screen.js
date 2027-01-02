// Runs the loading screen. The 3D world reports to it through window.NeiverBoot.
(function () {
  var root = document.documentElement;
  var screen = document.getElementById('boot-screen');
  if (!screen || !root.classList.contains('boot-on')) {
    return;
  }

  var WORLD_BY = 3400; // no 3D picture by then: go in with the still image
  var HARD_MAX = 5600; // nobody waits longer than this, whatever happens
  var STILL_MIN = 700;
  var STILL_MAX = 1800;

  var gl = root.classList.contains('gl');
  var bar = document.getElementById('boot-bar');
  var meter = document.getElementById('boot-meter');
  var app = document.querySelector('app-root');
  var live = false;
  var left = false;

  function after(ms, fn) {
    window.setTimeout(fn, Math.max(0, ms - performance.now()));
  }

  function progress(value) {
    if (bar) {
      bar.style.transform = 'scaleX(' + value + ')';
    }
    if (meter) {
      meter.setAttribute('aria-valuenow', String(Math.round(value * 100)));
    }
  }

  function scrollToHash() {
    var id = window.location.hash.slice(1);
    var target = id && id !== 'inicio' && document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'instant' });
    }
  }

  function leave() {
    if (left) {
      return;
    }
    left = true;
    boot.skipped = true;
    if (!live) {
      root.classList.add('still');
    }
    window.removeEventListener('keydown', skip);
    root.classList.remove('boot-on');
    root.classList.add('boot-done');
    screen.hidden = true;
    if (app) {
      app.removeAttribute('inert');
    }
    scrollToHash();
    window.setTimeout(scrollToHash, 120);
    var main = document.getElementById('contenido');
    if (main) {
      main.setAttribute('tabindex', '-1');
      main.focus({ preventScroll: true });
    }
  }

  function skip(event) {
    if (event.type === 'keydown' && (event.metaKey || event.ctrlKey || event.altKey || event.key === 'Shift')) {
      return;
    }
    boot.skipped = true;
    if (live) {
      // The world fast-forwards to its last frame and then calls leave().
      window.setTimeout(leave, 600);
    } else {
      leave();
    }
  }

  var boot = (window.NeiverBoot = {
    skipped: false,
    progress: progress,
    live: function () {
      live = true;
      progress(1);
      root.classList.add('world-live');
    },
    leave: leave,
    fail: function () {
      live = false;
      root.classList.remove('world-live');
      root.classList.add('still');
      leave();
    },
  });

  if (app) {
    app.setAttribute('inert', '');
  }
  screen.focus({ preventScroll: true });
  screen.addEventListener('click', skip);
  window.addEventListener('keydown', skip);

  if (gl) {
    progress(0.12);
    after(WORLD_BY, function () {
      if (!live) {
        leave();
      }
    });
    after(HARD_MAX, leave);
  } else {
    progress(0.4);
    var still = new Image();
    still.onload = still.onerror = function () {
      progress(1);
      after(STILL_MIN, leave);
    };
    still.src = window.matchMedia('(max-aspect-ratio: 4/5)').matches ? 'world/hero-portrait.webp' : 'world/hero.webp';
    after(STILL_MAX, leave);
  }
})();
