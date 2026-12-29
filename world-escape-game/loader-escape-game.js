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
  var active = true, started = false, worldReady = false, closing = false, loaded = 0, t0 = 0, timer = 0, queue = [], tapQueue = [];

  // Musique : la même que HOME, mêmes réglages volume / muet. Elle part au toucher de « tap to start ».
  var music = new Audio('audio/Abnormal.mp3'), vol = 0.7;
  music.loop = true; music.preload = 'auto';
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
    '#esc-load small{letter-spacing:.12em;color:#8d8766;max-width:86vw;min-height:1.3em}';
  (document.head || document.documentElement).appendChild(st);
  var root = document.createElement('div'); root.id = 'esc-load';
  root.innerHTML = '<h1>ESCAPE GAME</h1><button type="button">Tap to start</button>';
  document.documentElement.appendChild(root);
  var cells = [], msg = null, detail = null;

  // Suivi réel : octets reçus / taille annoncée, fichier par fichier
  var info = {}, lastData = 0, samples = [], shown = 0;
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
  function mb(x) { return (x / 1048576).toFixed(1) + ' MB'; }
  function status(el) {
    var now = Date.now(), got = 0, all = 0, big = null, left = 0, failed = 0;
    FILES.forEach(function (n) {
      var f = info[n], w = weight(n);
      got += f.done ? w : Math.min(f.got, w * 0.99); all += w;
      if (f.failed) failed++;
      if (!f.done && w - f.got > left) { left = w - f.got; big = n; }
    });
    var raw = FILES.reduce(function (t, n) { return t + info[n].got; }, 0);
    samples.push([now, raw]); while (samples.length > 1 && now - samples[0][0] > 3000) samples.shift();
    var span = (now - samples[0][0]) / 1000, speed = span > 0.5 ? (raw - samples[0][1]) / span : -1;
    var what = !big ? '' : /\.png$/.test(big) ? 'textures' : /(Etoile|Luna)\.fbx$/.test(big) ? 'the avatar' : 'animations';
    var text;
    if (loaded === FILES.length) text = worldReady ? 'ready' : 'files received. building the room, the 3D model is being read…';
    else if (!raw) text = el > 6000 ? 'still waiting for the server to answer…' : 'connecting…';
    else if (now - lastData > 5000) text = 'nothing received for a few seconds. check your connection…';
    else if (speed >= 0 && speed < 250000) text = 'slow connection, loading ' + what + '…';
    else if (el > 6000) text = 'your connection is fine, ' + what + ' is just a heavy file';
    else text = 'loading ' + what + '…';
    if (failed) text += ' (' + failed + ' file(s) missing)';
    return { ratio: got / all, text: text, detail: mb(raw) + (speed > 0 && loaded < FILES.length ? ' · ' + mb(speed) + '/s' : '') };
  }
  function start() {
    if (started) return; started = true; t0 = Date.now();
    if (window.EscapeIntroReady) FILES.push('../Luna/Luna.fbx', '../Luna/Walking.fbx', '../Luna/texture_diffuse.png');   // scène du début
    var p = music.play(); if (p && p.catch) p.catch(function () { });
    root.innerHTML = '<h1>ESCAPE GAME</h1><div class="bar">' + new Array(CELLS + 1).join('<i></i>') + '</div><small></small><small class="detail"></small>';
    cells = [].slice.call(root.querySelectorAll('.bar i')); msg = root.querySelector('small'); detail = root.querySelector('.detail');
    lastData = Date.now();
    preload();
    // le travail lourd démarre après le tap, une fois la barre affichée
    setTimeout(function () { tapQueue.splice(0).forEach(function (fn) { try { fn(); } catch (e) { console.warn(e); } }); }, 100);
    timer = setInterval(tick, 100);
  }
  function tick() {
    var el = Date.now() - t0, st = status(el);
    var done = loaded === FILES.length && worldReady && el >= MIN_MS && (!window.EscapeIntroReady || window.EscapeIntroReady());
    // 90 % = les téléchargements, les 10 derniers = la construction de la chambre
    shown = done ? 1 : Math.max(shown, st.ratio * 0.9);
    cells.forEach(function (c, i) { c.className = i < Math.floor(shown * CELLS) ? 'on' : ''; });
    msg.textContent = st.text;
    detail.textContent = Math.floor(shown * 100) + '% · ' + st.detail;
    // secours : on ne lâche l'écran que si plus rien n'avance depuis MAX_MS
    if (done || Date.now() - lastData >= MAX_MS) close();
  }
  function close() {
    if (!active || closing) return; closing = true; clearInterval(timer);
    setTimeout(function () {
      active = false; stopMusic(); root.className = 'off';
      setTimeout(function () { root.remove(); }, 1100);
      window.dispatchEvent(new Event('bt-ready'));
      try { if (window.parent !== window && /[?&]launch\b/.test(location.search)) window.parent.postMessage('bt-ready', location.origin); } catch (e) { }
      queue.splice(0).forEach(function (fn) { try { fn(); } catch (e) { console.warn(e); } });
    }, 300);
  }

  root.addEventListener('click', start);
  root.querySelector('button').focus();

  window.BTLoad = {
    active: function () { return active; }, finish: function () { worldReady = true; },
    whenReady: function (fn) { if (!active) fn(); else queue.push(fn); },
    whenStarted: function (fn) { if (started) fn(); else tapQueue.push(fn); },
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
