// world-escape-game/loader-escape-game.js : « TAP TO START », puis écran de chargement de l'ESCAPE GAME.
// Ne précharge QUE l'avatar Etoile de world-escape-game/avatars/.
// Même contrat que les autres loaders : window.BTLoad (active / finish / whenReady ...).
(function () {
  'use strict';
    // ── RETRY : un fichier (image, modèle 3D, son, json) qui n'arrive pas est redemandé 3 fois au lieu d'être abandonné ──
    (function () {
        var TRIES = 3;
        function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
        function bust(u, n) { return /^(data|blob):/i.test(u) ? u : u + (u.indexOf('?') < 0 ? '?' : '&') + 'retry=' + n; }
        try { if (navigator.serviceWorker) navigator.serviceWorker.getRegistrations().then(function (rs) { rs.forEach(function (r) { r.unregister(); }); }); } catch (e) { /* tant pis */ }   // sw.js est mort : on retire l'ancien s'il traîne
        try {   // fetch : FBX, JSON, sons...
            var f0 = window.fetch;
            window.fetch = function (input, init) {
                var self = this, args = arguments, n = 0;
                var m = (init && init.method) || (input && input.method) || 'GET';
                var u = typeof input === 'string' ? input : (input && input.url) || '';
                if (String(m).toUpperCase() !== 'GET' || /^(data|blob):/i.test(u)) return f0.apply(self, args);
                return (function go() {
                    return f0.apply(self, args).then(function (r) {
                        if (r.status >= 500 && n < TRIES) { n++; return wait(500 * n).then(go); }
                        return r;
                    }, function (e) {
                        if (n < TRIES && !(e && e.name === 'AbortError')) { n++; return wait(500 * n).then(go); }
                        throw e;
                    });
                })();
            };
        } catch (e) { /* tant pis */ }
        var tries = 0, iv = setInterval(function () {   // textures de three.js
            var T = window.THREE;
            if (T && T.ImageLoader && T.ImageLoader.prototype) {
                clearInterval(iv);
                var P = T.ImageLoader.prototype;
                if (P.__retry) return; P.__retry = true;
                var l0 = P.load;
                P.load = function (url, onLoad, onProgress, onError) {
                    var self = this, n = 0;
                    return (function go() {
                        return l0.call(self, n ? bust(url, n) : url, onLoad, onProgress, function (err) {
                            if (n < TRIES) { n++; setTimeout(go, 500 * n); } else if (onError) onError(err);
                        });
                    })();
                };
            } else if (++tries > 300) clearInterval(iv);
        }, 100);
        document.addEventListener('error', function (e) {   // <img> de la page
            var im = e.target;
            if (!im || im.tagName !== 'IMG' || !im.src || /^(data|blob):/i.test(im.src)) return;
            var n = (im.__retry || 0) + 1; if (n > TRIES) return; im.__retry = n;
            var base = im.src.replace(/([?&])retry=\d+/, '').replace(/[?&]$/, '');
            setTimeout(function () { im.src = bust(base, n); }, 600 * n);
        }, true);
    })();

  var DIR = 'world-escape-game/avatars/Etoile/';
  var FILES = ['Etoile.fbx', 'Idle.fbx', 'Walking.fbx', 'texture_diffuse.png', 'texture_normal.png', 'texture_roughness.png', 'texture_metallic.png'];
  var MIN_MS = 1600, MAX_MS = 90000, CELLS = 24;
  var SAY = ['building avatars…', 'writing song notes…', 'thinking about you…', 'dreaming about you…', 'feeling like a monster…', 'missing you…', 'wanna hide…'];
  var active = true, started = false, released = false, maj = null, worldReady = false, closing = false, loaded = 0, t0 = 0, timer = 0, queue = [], tapQueue = [];

  // Musique : la même que HOME, mêmes réglages volume / muet. Elle part au toucher de « tap to start ».
  var music = new Audio('audio/Abnormal.mp3'), vol = 0.7;
  music.loop = true; music.preload = 'none';
  try { var v = parseFloat(localStorage.getItem('lmtd_volume')); if (isFinite(v)) vol = Math.min(1, Math.max(0, v)); music.muted = localStorage.getItem('lmtd_muted') === '1'; } catch (e) { }
  music.volume = vol;
  function stopMusic() {
    var k = 0, iv = setInterval(function () { music.volume = Math.max(0, music.volume - vol / 10); if (++k >= 10) { clearInterval(iv); music.pause(); } }, 80);
  }

  var st = document.createElement('style');
  st.textContent =
    '#esc-load{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px;background:radial-gradient(ellipse at 50% 40%,#23261c,#0b0c08 60%,#020202);color:#d9cfae;font-family:"Special Elite","Courier New",monospace;text-align:center;transition:opacity 1s;-webkit-tap-highlight-color:transparent;user-select:none}' +
    '#esc-load.off{opacity:0;pointer-events:none}' +
    '#esc-load h1{margin:0;font-size:clamp(34px,10vw,72px);letter-spacing:.18em;color:#e8dcb4;text-shadow:0 0 22px rgba(214,174,92,.45),0 3px 0 #000}' +
    '#esc-load button{font:inherit;font-size:18px;letter-spacing:.3em;text-transform:uppercase;color:#e8dcb4;background:none;border:1px solid #8a7748;border-radius:4px;padding:16px 30px;cursor:pointer;animation:escp 1.6s ease-in-out infinite}' +
    '@keyframes escp{50%{opacity:.4;box-shadow:0 0 18px rgba(214,174,92,.5)}}' +
    '#esc-load .bar{display:flex;gap:3px;width:min(320px,76vw)}#esc-load .bar i{flex:1;height:14px;background:#24261a;border:1px solid #454832}' +
    '#esc-load .bar i.on{background:#c9a24e;box-shadow:0 0 8px rgba(214,174,92,.6)}' +
    '#esc-load small{letter-spacing:.12em;color:#8d8766;max-width:86vw;min-height:1.3em}' +
    '#esc-load .spin{width:46px;height:46px;border-radius:50%;border:3px solid #454832;border-top-color:#c9a24e;animation:escs .9s linear infinite;will-change:transform}' +
    '@keyframes escs{to{transform:rotate(360deg)}}' +
    '#esc-load .bar{position:relative;overflow:hidden}' +
    '#esc-load .bar:after{content:"";position:absolute;inset:0;width:35%;background:linear-gradient(90deg,transparent,rgba(255,236,180,.35),transparent);animation:escl 1.4s linear infinite;will-change:transform}' +
    '@keyframes escl{from{transform:translateX(-100%)}to{transform:translateX(290%)}}' +
    '#esc-load .say{position:relative;width:86vw;height:1.4em;letter-spacing:.12em;font-size:14px;color:#c9bd90}' +
    '#esc-load .say span{position:absolute;left:0;right:0;opacity:0;animation:escm 12.6s linear infinite;will-change:opacity}' +
    '#esc-load .day{font-size:clamp(40px,12vw,84px);letter-spacing:.18em;color:#e8dcb4}' +
    '#esc-load .day:after{content:"";display:inline-block;width:.08em;height:.9em;margin-left:.1em;vertical-align:-.1em;background:#e8dcb4;animation:escp .8s steps(1) infinite}' +
    '@keyframes escm{0%{opacity:0}2%,12.3%{opacity:1}14.28%,100%{opacity:0}}';
  (document.head || document.documentElement).appendChild(st);
  var root = document.createElement('div'); root.id = 'esc-load';
  root.innerHTML = '<h1>SWEET DREAMS</h1><button type="button">Tap to start</button><small>disclaimer: i\'m not a kidnapper or anything, this is just fiction!</small>';
  document.documentElement.appendChild(root);
  var cells = [];

  // Suivi réel : octets reçus / taille annoncée, fichier par fichier
  var info = {}, lastData = 0, shown = 0;
  function preload() {
    FILES.forEach(function (name) {
      var f = info[name] = { got: 0, size: 0, done: false, failed: false };
      fetch(DIR + name).then(function (r) {
        if (!r.ok) throw new Error(r.status);
        f.size = +r.headers.get('content-length') || 0; lastData = Date.now();
        if (!r.body || !r.body.getReader) return r.blob().then(function (x) { f.got = x.size; });
        var rd = r.body.getReader();
        return (function read() {
          return rd.read().then(function (c) {
            if (c.done) return;
            f.got += c.value.length; lastData = Date.now();
            return read();
          });
        })();
      }).catch(function (e) { f.failed = true; console.warn('[loader escape] introuvable : ' + DIR + name, e); })
        .then(function () { f.done = true; loaded++; lastData = Date.now(); });
    });
  }
  // poids d'un fichier : sa taille annoncée, sinon une estimation
  function weight(n) { var f = info[n]; return f.done ? Math.max(f.got, 1) : (f.size || (/(Etoile|Luna)\.fbx$/.test(n) ? 28e6 : 2e6)); }
  function ratio() {
    var got = 0, all = 0;
    FILES.forEach(function (n) {
      var f = info[n], w = weight(n);
      got += f.done ? w : Math.min(f.got, w * 0.99); all += w;
    });
    return got / all;
  }
  // ── MISE À JOUR (comme UPDATE VERSION dans Settings) ──
  // Redemande au serveur les HTML / JS / CSS / JSON / TXT du site. Répond « true » si un fichier a changé.
  // La sauvegarde (localStorage) n'est jamais touchée.
  var REPRISE = 'escape-maj-reprise', MAJ_MAX_MS = 20000;
  function majSite() {
    var base = document.baseURI, seen = new Set(), queue = [], changed = false, newest = 0;
    function add(raw, from) {
      if (!raw) return;
      var u; try { u = new URL(raw, from); } catch (e) { return; }
      if (u.origin !== location.origin || !/\.(html|js|mjs|css|json|txt)$/i.test(u.pathname)) return;
      u.hash = ''; u.search = '';
      if (seen.has(u.href) || seen.size >= 600) return;
      seen.add(u.href); queue.push(u.href);
    }
    // on ne suit que de VRAIS appels de fichiers (import relatif, <script src>), jamais un simple nom écrit dans le code
    function scan(text, file) {
      var code = text.replace(/^\s*\/\/.*$/gm, ''), m;       // sans les lignes de commentaire
      var imports = /(?:\bfrom|\bimport)\s*\(?\s*['"](\.{1,2}\/[\w\-./]+\.m?js)['"]/g;
      while ((m = imports.exec(code))) add(m[1], file);
      if (!/\.html$/i.test(new URL(file).pathname)) return;
      var scripts = /<script\b[^>]*?\ssrc=\\?["']([\w\-./]+\.js)\\?["']/g;
      while ((m = scripts.exec(code))) add(m[1], file);
    }
    async function visit(href) {
      try {
        var avant = null;                                   // la copie que le navigateur avait
        try { var o = await fetch(href, { cache: 'force-cache' }); if (o.ok) avant = await o.text(); } catch (e) { }
        var r = await fetch(href, { cache: 'no-cache' });   // la version du serveur
        if (!r.ok) return;
        var lm = Date.parse(r.headers.get('Last-Modified') || ''); if (lm > newest) newest = lm;
        var text = await r.text();
        if (avant !== null && avant !== text) changed = true;
        if (/\.(html|js|mjs|css)$/i.test(new URL(href).pathname)) scan(text, href);
      } catch (e) { /* hors ligne : on joue avec ce qu'on a */ }
    }
    async function run() {
      try { if (window.caches) { var keys = await caches.keys(); await Promise.all(keys.map(function (k) { return caches.delete(k); })); } } catch (e) { }
      ['index.html', 'settings.html', 'credit.html', location.pathname].forEach(function (p) { add(p, base); });
      // + tout ce que cette page a réellement chargé
      performance.getEntriesByType('resource').forEach(function (e) { if (!(e.responseStatus >= 400)) add(e.name, base); });
      document.querySelectorAll('script[src], link[rel="stylesheet"]').forEach(function (el) { add(el.getAttribute('src') || el.getAttribute('href'), base); });
      async function worker() { while (queue.length) await visit(queue.shift()); }
      await Promise.all([1, 2, 3, 4, 5, 6].map(worker));
      try {   // la ligne « Last push » de Settings reste juste
        var prev = JSON.parse(localStorage.getItem('bt_push_info') || 'null');
        if (newest) localStorage.setItem('bt_push_info', JSON.stringify({ newest: newest, isNew: prev && prev.newest ? newest > prev.newest : null }));
      } catch (e) { }
      return changed;
    }
    var secours = new Promise(function (ok) { setTimeout(function () { ok(false); }, MAJ_MAX_MS); });
    return Promise.race([run(), secours]).catch(function () { return false; });
  }
  function recharger() {
    try { sessionStorage.setItem(REPRISE, '1'); } catch (e) { }
    var q = new URLSearchParams(location.search); q.set('u', Date.now());
    location.replace(location.pathname + '?' + q + location.hash);
  }
  // le travail lourd (construction du jeu) : seulement après le tap ET la mise à jour
  function release() {
    released = true;
    tapQueue.splice(0).forEach(function (fn) { try { fn(); } catch (e) { console.warn(e); } });
  }

  function start(reprise) {
    if (started) return; started = true;
    if (window.EscapeIntroReady || (window.EscapeSave && !window.EscapeSave.get('introDone', false))) FILES.push('../Luna/Luna.fbx', '../Luna/Walking.fbx', '../Luna/texture_diffuse.png');   // scène du début
    var p = music.play(); if (p && p.catch) p.catch(function () { });
    lastData = Date.now();
    preload();                       // les fichiers se chargent déjà pendant « Day 1 »
    if (reprise) { maj = Promise.resolve(false); showBar(); return; }   // page rechargée après mise à jour
    maj = majSite();                 // en même temps que « Day 1 »
    root.innerHTML = '<div class="day"><span></span></div>';
    var day = root.querySelector('.day'), line = day.firstChild, text = 'Day 1', i = 0;
    day.style.transition = 'opacity 1s';
    setTimeout(function type() {
      line.textContent = text.slice(0, ++i);
      if (i < text.length) return setTimeout(type, 220);
      setTimeout(function () { day.style.opacity = '0'; setTimeout(showBar, 1000); }, 1400);
    }, 400);
  }
  function showBar() {
    if (closing) return; t0 = Date.now();
    root.innerHTML = '<h1>SWEET DREAMS</h1><div class="spin"></div><div class="bar">' + new Array(CELLS + 1).join('<i></i>') + '</div>' +
      '<div class="say">' + SAY.map(function (t, i) { return '<span style="animation-delay:' + (i * 1.8).toFixed(1) + 's">' + t + '</span>'; }).join('') + '</div>';
    cells = [].slice.call(root.querySelectorAll('.bar i')); 
    // le travail lourd démarre après le tap, une fois la barre affichée
    maj.then(function (changed) {
      if (changed) recharger(); else setTimeout(release, 100);
    });
    timer = setInterval(tick, 100);
  }
  function tick() {
    var el = Date.now() - t0;
    var done = released && loaded === FILES.length && worldReady && el >= MIN_MS && (!window.EscapeIntroReady || window.EscapeIntroReady());
    // 90 % = les téléchargements, les 10 derniers = la construction de la chambre
    shown = done ? 1 : Math.max(shown, ratio() * 0.9);
    cells.forEach(function (c, i) { c.className = i < Math.floor(shown * CELLS) ? 'on' : ''; });
    // secours : on ne lâche l'écran que si plus rien n'avance depuis MAX_MS
    if (done || Date.now() - lastData >= MAX_MS) close();
  }
  function close() {
    if (!active || closing) return; closing = true; clearInterval(timer);
    function play() {
      active = false;
      window.dispatchEvent(new Event('bt-ready'));
      try { if (window.parent !== window && /[?&]launch\b/.test(location.search)) window.parent.postMessage('bt-ready', location.origin); } catch (e) { }
      queue.splice(0).forEach(function (fn) { try { fn(); } catch (e) { console.warn(e); } });
    }
    function fade() {
      stopMusic(); root.className = 'off';
      setTimeout(function () { root.remove(); play(); }, 1100);
    }
    setTimeout(fade, 300);
  }

  var reprise = false;
  try { reprise = sessionStorage.getItem(REPRISE) === '1'; sessionStorage.removeItem(REPRISE); } catch (e) { }
  if (reprise) {                     // déjà touché avant le rechargement : on continue tout seul
    root.innerHTML = '<div class="spin"></div>';
    var go = function () { setTimeout(function () { start(true); }, 0); };
    if (document.readyState === 'complete') go(); else window.addEventListener('load', go);
    // sans nouveau toucher le navigateur peut refuser la musique : elle repart au premier contact
    root.addEventListener('pointerdown', function () { if (music.paused && !closing) { var p = music.play(); if (p && p.catch) p.catch(function () { }); } });
  } else {
    root.addEventListener('click', function () { start(false); });
    root.querySelector('button').focus();
  }

  window.BTLoad = {
    active: function () { return active; }, finish: function () { worldReady = true; },
    whenReady: function (fn) { if (!active) fn(); else queue.push(fn); },
    whenStarted: function (fn) { if (released) fn(); else tapQueue.push(fn); },
    hold: function () { }, release: function () { }, begin: function () { return function () { }; },
    avatarOff: function () { return false; }, skipAvatars: false, light: true, knownFiles: null,
    buildProgress: function () { return loaded / FILES.length; }, mute: function () { music.muted = true; }, unmute: function () { music.muted = false; }
  };
  // erreur de construction du décor : on lâche l'écran pour la voir
  var guard = setInterval(function () {
    if (!active) { clearInterval(guard); return; }
    var e = document.getElementById('errorPanel');
    if (e && e.style.display === 'flex') { clearInterval(guard); started = true; close(); }
  }, 1000);
})();
