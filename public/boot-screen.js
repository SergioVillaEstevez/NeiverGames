(function () {
  var root = document.documentElement;
  var screen = document.getElementById('boot-screen');
  if (!screen || !root.classList.contains('boot-on')) {
    return;
  }

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var minMs = reduced ? 640 : 2000;
  var maxMs = reduced ? 1500 : 4200;
  var exitMs = reduced ? 80 : 400;
  var tasks = { fonts: false, hero: false, page: false };
  var finished = false;
  var left = false;

  var bar = document.getElementById('boot-bar');
  var meter = document.getElementById('boot-meter');
  var status = document.getElementById('boot-status');
  var app = document.querySelector('app-root');

  if (app) {
    app.setAttribute('aria-hidden', 'true');
  }

  screen.hidden = false;
  screen.focus({ preventScroll: true });

  function completedCount() {
    return Object.keys(tasks).filter(function (key) {
      return tasks[key];
    }).length;
  }

  function renderProgress() {
    var total = Object.keys(tasks).length;
    var done = completedCount();
    var pct = Math.round((done / total) * 100);
    if (bar) {
      bar.style.width = pct + '%';
    }
    if (meter) {
      meter.setAttribute('aria-valuenow', String(pct));
    }
    if (!status) {
      return;
    }
    if (!tasks.fonts) {
      status.textContent = 'Cargando tipografías';
    } else if (!tasks.hero) {
      status.textContent = 'Cargando portada';
    } else if (!tasks.page) {
      status.textContent = 'Preparando el estudio';
    } else {
      status.textContent = 'Estudio listo';
    }
  }

  function assetsReady() {
    return tasks.fonts && tasks.hero && tasks.page;
  }

  function scrollToHash() {
    var hash = window.location.hash;
    if (!hash) {
      return;
    }
    var target = document.querySelector(hash);
    if (target) {
      target.scrollIntoView();
    }
  }

  function unlock() {
    root.classList.remove('boot-on');
    root.classList.add('boot-done');
    if (app) {
      app.removeAttribute('aria-hidden');
    }
    screen.hidden = true;
    screen.setAttribute('aria-hidden', 'true');
    scrollToHash();
    window.setTimeout(scrollToHash, 120);
    var main = document.getElementById('contenido');
    if (main) {
      if (!main.hasAttribute('tabindex')) {
        main.setAttribute('tabindex', '-1');
      }
      main.focus({ preventScroll: true });
    }
  }

  function leave() {
    if (left) {
      return;
    }
    left = true;
    finished = true;
    screen.classList.add('is-leaving');
    window.setTimeout(unlock, exitMs);
  }

  function maybeLeave() {
    if (finished) {
      return;
    }
    var elapsed = performance.now();
    if (elapsed + 32 >= maxMs || (assetsReady() && elapsed + 32 >= minMs)) {
      leave();
      return;
    }
    if (assetsReady()) {
      window.setTimeout(maybeLeave, Math.max(16, minMs - elapsed));
    }
  }

  function mark(task) {
    if (tasks[task]) {
      return;
    }
    tasks[task] = true;
    renderProgress();
    maybeLeave();
  }

  function skip(event) {
    if (event.type === 'keydown' && (event.metaKey || event.ctrlKey || event.altKey)) {
      return;
    }
    leave();
  }

  screen.addEventListener('click', skip);
  window.addEventListener('keydown', skip);

  renderProgress();

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      mark('fonts');
    }).catch(function () {
      mark('fonts');
    });
  } else {
    mark('fonts');
  }

  var hero = new Image();
  hero.onload = function () {
    mark('hero');
  };
  hero.onerror = function () {
    mark('hero');
  };
  hero.src = 'nuck/home.webp';

  if (document.readyState === 'complete') {
    mark('page');
  } else {
    window.addEventListener('load', function () {
      mark('page');
    });
  }

  window.setTimeout(maybeLeave, Math.max(0, minMs - performance.now()));
  window.setTimeout(function () {
    leave();
  }, Math.max(0, maxMs - performance.now()));

  window.NeiverBoot = {
    tasks: tasks,
    skip: leave,
  };
})();
