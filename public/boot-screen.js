(function () {
  var root = document.documentElement;
  var screen = document.getElementById('boot-screen');
  if (!screen || !root.classList.contains('boot-on')) {
    return;
  }

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var minMs = reduced ? 900 : 2380;
  var maxMs = reduced ? 1600 : 4000;
  var exitMs = reduced ? 200 : 560;
  var tasks = { page: false, fonts: false, art: false };
  var left = false;
  var timers = [];

  var bar = document.getElementById('boot-bar');
  var meter = document.getElementById('boot-meter');
  var status = document.getElementById('boot-status');
  var app = document.querySelector('app-root');

  if (app) {
    app.setAttribute('aria-hidden', 'true');
  }
  if (reduced) {
    screen.classList.add('settled');
  }
  screen.hidden = false;
  screen.focus({ preventScroll: true });

  function later(fn, atMs) {
    timers.push(window.setTimeout(fn, Math.max(0, atMs - performance.now())));
  }

  function renderProgress() {
    var keys = Object.keys(tasks);
    var done = keys.filter(function (key) { return tasks[key]; }).length;
    if (bar) {
      bar.style.transform = 'scaleX(' + Math.max(0.04, done / keys.length) + ')';
    }
    if (meter) {
      meter.setAttribute('aria-valuenow', String(Math.round((done / keys.length) * 100)));
    }
    if (status) {
      status.textContent = done === keys.length ? 'Listo' : 'Cargando';
    }
  }

  function unlock() {
    root.classList.remove('boot-on');
    root.classList.add('boot-done');
    screen.hidden = true;
    screen.setAttribute('aria-hidden', 'true');
    if (app) {
      app.removeAttribute('aria-hidden');
    }
    var hash = window.location.hash;
    var target = hash.length > 1 && document.getElementById(decodeURIComponent(hash.slice(1)));
    if (target) {
      target.scrollIntoView({ behavior: 'instant' });
    }
    var main = document.getElementById('contenido');
    if (main) {
      main.setAttribute('tabindex', '-1');
      main.focus({ preventScroll: true });
    }
  }

  // The lower half is a copy of the finished cover, made while the cover holds still.
  function prepareTear() {
    var half = screen.querySelector('.ha');
    if (reduced || !half || screen.querySelector('.hb')) {
      return;
    }
    var copy = half.cloneNode(true);
    copy.className = 'bx-half hb';
    copy.setAttribute('aria-hidden', 'true');
    copy.querySelectorAll('.bx-p, .bx-fly').forEach(function (node) { node.remove(); });
    screen.insertBefore(copy, half);
  }

  function leave() {
    if (left) {
      return;
    }
    left = true;
    timers.forEach(window.clearTimeout);
    window.removeEventListener('keydown', skip);
    prepareTear();
    screen.classList.add('settled', reduced ? 'is-fading' : 'is-torn');
    root.classList.add('boot-leaving');
    window.dispatchEvent(new CustomEvent('neiver:reveal'));
    window.setTimeout(unlock, exitMs);
  }

  function mark(task) {
    if (tasks[task]) {
      return;
    }
    tasks[task] = true;
    renderProgress();
    if (tasks.page && tasks.fonts && tasks.art && !left) {
      later(leave, minMs);
    }
  }

  function skip(event) {
    if (event.type === 'keydown' && (event.metaKey || event.ctrlKey || event.altKey)) {
      return;
    }
    if (event.type === 'keydown' && event.key === ' ') {
      event.preventDefault();
    }
    leave();
  }

  screen.addEventListener('click', skip);
  window.addEventListener('keydown', skip);
  renderProgress();

  if (document.fonts && document.fonts.load) {
    Promise.all([
      document.fonts.load('16px "Dela Gothic One"'),
      document.fonts.load('600 16px "IBM Plex Sans"'),
    ]).then(function () { mark('fonts'); }, function () { mark('fonts'); });
  } else {
    mark('fonts');
  }

  // The hero reports once its sprites are painted.
  if (window.NeiverHeroReady) {
    mark('art');
  } else {
    window.addEventListener('neiver:art', function () { mark('art'); }, { once: true });
  }

  if (document.readyState === 'complete') {
    mark('page');
  } else {
    window.addEventListener('load', function () { mark('page'); }, { once: true });
  }

  later(prepareTear, 2080);
  later(leave, maxMs);

  window.NeiverBoot = { tasks: tasks, skip: leave };
})();
