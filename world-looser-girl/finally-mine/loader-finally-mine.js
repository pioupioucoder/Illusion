// world-looser-girl/finally-mine/loader-finally-mine.js : écran de chargement de FINALLY MINE (?world=finally-mine.js).
// Chargé par world_base.html à la place de loader.js. NE PRÉCHARGE RIEN : il affiche l'écran tout de suite, puis le jeu charge
// Es, ses animations, les voix et la musique petit à petit. L'écran part quand le monde appelle BTLoad.finish() (Es prête),
// ou de force au bout de MAX_MS si ça traîne : le reste arrive ensuite en arrière-plan.
// Contrat avec world_base.html : window.BTLoad.active() = vrai tant que l'écran est affiché ; finish() le ferme.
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

  var MIN_MS = 1200;     // l'écran reste au moins ça (pas de flash)
  var MAX_MS = 30000;    // secours seulement : normalement l'écran part quand le monde appelle finish()
  var CELLS = 20;        // nombre de carrés de la barre (comme le loader des autres mondes)
  var t0 = Date.now(), active = true, closing = false, root, cells = [], msg, lastCells = -1, queue = [];

  // Même écran que loader.js (grille, lignes de scan, bande qui descend, cadre à coins, barre en carrés, rond qui tourne),
  // mais aux couleurs de l'asile d'Es : noir, rouge sombre et rose. Le titre est celui du monde, pas « Looser Girl ».
  // ── Musique du loader : joue pendant le chargement, s'arrête en fondu quand l'écran part ──
  var loadMusic = (function () {
    var a = new Audio('audio/Abnormal.mp3'), done = false, EV = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'], vol = 0.7;
    a.loop = true;
    try { var v = parseFloat(localStorage.getItem('lmtd_volume')); if (isFinite(v)) vol = Math.min(1, Math.max(0, v)); a.muted = localStorage.getItem('lmtd_muted') === '1'; } catch (e) { /* tant pis */ }
    a.volume = vol;
    function off() { EV.forEach(function (n) { removeEventListener(n, play, true); }); }
    function play() {   // si le navigateur bloque le son automatique, il démarre au premier toucher
      if (done) return;
      var p = a.play();
      if (p && p.then) p.then(function () { if (done) a.pause(); else off(); }, function () { });
    }
    EV.forEach(function (n) { addEventListener(n, play, true); });
    play();
    return { stop: function () {
      if (done) return; done = true; off();
      var k = 0, iv = setInterval(function () { a.volume = Math.max(0, a.volume - vol / 10); if (++k >= 10) { clearInterval(iv); a.pause(); } }, 80);
    } };
  })();
  function build() {
    if (root) return;
    if (!document.querySelector('link[href*="Press+Start+2P"]')) {
      var f = document.createElement('link'); f.rel = 'stylesheet';
      f.href = 'https://fonts.googleapis.com/css2?family=Press+Start+2P&family=VT323&display=swap';
      (document.head || document.documentElement).appendChild(f);
    }
    var css = document.createElement('style');
    css.textContent =
      '#fm-load{position:fixed;inset:0;z-index:2147483000;overflow:hidden;color:#ffd6de;font-family:"Press Start 2P",monospace;background:radial-gradient(ellipse at center,#2b0a12 0%,#15040a 48%,#070103 100%);transition:opacity .9s ease}' +
      '#fm-load .grid{position:absolute;inset:0;opacity:.18;background-image:linear-gradient(rgba(255,120,140,.04) 1px,transparent 1px),linear-gradient(90deg,rgba(255,120,140,.04) 1px,transparent 1px);background-size:32px 32px}' +
      '#fm-load .scan{position:absolute;inset:0;pointer-events:none;opacity:.12;background:repeating-linear-gradient(to bottom,transparent 0,transparent 2px,rgba(0,0,0,.65) 3px,rgba(0,0,0,.65) 4px)}' +
      '#fm-load .roll{position:absolute;left:0;right:0;height:16%;top:-20%;pointer-events:none;background:linear-gradient(to bottom,transparent,rgba(255,90,120,.05),transparent);animation:fmroll 7s linear infinite}' +
      '@keyframes fmroll{to{top:110%}}' +
      '#fm-load .frame{position:absolute;inset:15px;border:1px solid rgba(255,100,130,.16);pointer-events:none}' +
      '#fm-load .frame::before,#fm-load .frame::after{content:"";position:absolute;width:13px;height:13px;border:0 solid #c9788a}' +
      '#fm-load .frame::before{top:-1px;left:-1px;border-width:2px 0 0 2px}' +
      '#fm-load .frame::after{bottom:-1px;right:-1px;border-width:0 2px 2px 0}' +
      '#fm-load .center{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(420px,80vw);text-align:center}' +
      '#fm-load .title{font-size:clamp(20px,5.2vw,34px);line-height:1.3;letter-spacing:.08em;color:#ffd6de;text-shadow:0 0 18px #ff2a55,0 0 3px #000,3px 3px 0 #5a0010;margin-bottom:34px;text-transform:uppercase}' +
      '#fm-load .cells{display:flex;gap:3px}' +
      '#fm-load .cells i{flex:1;height:10px;background:#2a0710;box-shadow:0 0 0 1px #150408}' +
      '#fm-load .cells i.on{background:#ff4a6a;box-shadow:0 0 8px rgba(255,60,90,.45)}' +
      '#fm-load .cells i.cur{background:#8c0510;animation:fmblink .5s steps(2) infinite}' +
      '@keyframes fmblink{50%{background:#2a0710}}' +
      '#fm-load .spin{width:30px;height:30px;margin:26px auto 0;border:4px solid #3a0c16;border-top-color:#ff4a6a;border-radius:50%;animation:fmspin .9s linear infinite;will-change:transform}' +
      '@keyframes fmspin{to{transform:rotate(360deg)}}' +
      '#fm-load .msg{margin-top:6px;font-family:"VT323",monospace;font-size:clamp(15px,2.6vw,19px);letter-spacing:.25em;color:#8a4a56;min-height:1.3em}';
    (document.head || document.documentElement).appendChild(css);
    root = document.createElement('div'); root.id = 'fm-load';
    root.innerHTML = '<div class="grid"></div><div class="scan"></div><div class="roll"></div><div class="frame"></div>' +
      '<div class="center"><div class="title">Loveit</div>' +
      '<div class="cells">' + new Array(CELLS + 1).join('<i></i>') + '</div><div class="spin"></div><div class="msg">Loading…</div></div>';
    document.documentElement.appendChild(root);
    cells = Array.prototype.slice.call(root.querySelectorAll('.cells i')); msg = root.querySelector('.msg');
  }
  function setCells(p) {                                                              // p : 0..1 ; le carré en cours clignote
    var c = Math.floor(p * CELLS); if (c === lastCells) return; lastCells = c;
    cells.forEach(function (n, i) { n.className = i < c ? 'on' : (i === c && p < 0.999 ? 'cur' : ''); });
  }
  function tick() {   // barre qui avance doucement (rien n'est téléchargé ici : c'est juste le temps qui passe)
    if (!active) return;
    var k = (Date.now() - t0) / 7000;   // vitesse de la barre, indépendante de la limite de secours
    setCells(0.06 + 0.88 * (1 - Math.exp(-k * 3)));
    if (msg && k > 0.6) msg.textContent = 'Waking up…';
  }
  function close() {
    if (!active) return; active = false; loadMusic.stop();
    setCells(1);
    if (root) { root.style.opacity = '0'; root.style.pointerEvents = 'none'; setTimeout(function () { if (root && root.parentNode) root.parentNode.removeChild(root); }, 1000); }
    queue.splice(0).forEach(function (f) { try { f(); } catch (e) { console.warn(e); } });
  }
  function finish() {
    if (!active || closing) return; closing = true;
    setTimeout(close, Math.max(0, MIN_MS - (Date.now() - t0)));
  }
  window.BTLoad = {
    active: function () { return active; }, finish: finish,
    hold: function () { }, release: function () { }, begin: function () { return function () { }; },
    whenReady: function (fn) { if (!active) fn(); else queue.push(fn); }
  };

  build(); tick();
  var iv = setInterval(function () {
    tick();
    var p = document.getElementById('errorPanel');
    if (!active) clearInterval(iv);
    else if (p && p.style.display === 'flex') { closing = true; close(); }   // erreur de construction : on montre le panneau d'erreur
    else if (Date.now() - t0 >= MAX_MS) finish();
  }, 250);
})();
