// world-looser-girl/home/loader-home.js : écran de chargement de HOME, nom affiché « Memory » (?world=home.js).
// Ambiance vieille pellicule / photo qui se développe : grain, rayures, vignette, lumière de projecteur qui vacille, titre flou qui devient net.
// NE PRÉCHARGE RIEN et ne charge QUE ce fichier : images, livre, Es, vidéos de la télé... arrivent à la demande, pendant le jeu.
// L'écran part quand le monde appelle BTLoad.finish(), ou de force après MAX_MS.
// Contrat : window.BTLoad.active() = vrai tant que l'écran est affiché ; finish() le ferme ; whenReady(fn) = lancer fn à la fin
// (hold / release / begin / avatarOff / skipAvatars / knownFiles existent pour que le code du jeu ne plante pas, ils ne chargent rien).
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

  // Filet de sécurité album : une adresse déjà complète (http://...) qui a été encodée une 2e fois (http%3A//...) est remise d'aplomb.
  try {
    var dsc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    if (dsc && dsc.set) Object.defineProperty(HTMLImageElement.prototype, 'src', {
      configurable: true, enumerable: dsc.enumerable, get: function () { return dsc.get.call(this); },
      set: function (v) { if (typeof v === 'string' && /https?%3A\/\//i.test(v)) v = v.replace(/^.*?(https?)%3A\/\//i, '$1://'); dsc.set.call(this, v); }
    });
  } catch (e) { /* tant pis */ }
  var MIN_MS = 1600;     // jamais moins : pas de flash
  var MAX_MS = 30000;    // secours seulement : si ça traîne vraiment, on lâche l'écran et la maison finit de charger derrière
  var holds = {};        // la maison dit « attends » (BTLoad.hold) pendant que Robin / Burned Toast arrivent : l'écran reste jusque-là
  var CELLS = 12;
  var t0 = Date.now(), active = true, closing = false, root, ui = {}, queue = [], smooth = 0, last = performance.now(), raf = 0, grainTimer = 0, scratchTimer = 0, p = 0;

  var CSS = '' +
  '#mm-load{position:fixed;inset:0;z-index:2147483000;overflow:hidden;color:#e9dcc0;font-family:"IM Fell English",Georgia,"Times New Roman",serif;background:radial-gradient(ellipse at 50% 42%,#33200f 0%,#170d06 52%,#050302 100%);transition:opacity 1s ease}' +
  '#mm-load.off{opacity:0;pointer-events:none}' +
  '#mm-load .grain{position:absolute;inset:0;opacity:.2;mix-blend-mode:screen;background-size:200px 200px;pointer-events:none}' +
  '#mm-load .vig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,transparent 38%,rgba(0,0,0,.82) 100%)}' +
  '#mm-load .flick{position:absolute;inset:0;pointer-events:none;background:#ffd9a0;opacity:0;mix-blend-mode:soft-light;animation:mmflick .9s steps(1) infinite}' +
  '@keyframes mmflick{0%{opacity:.05}7%{opacity:.18}11%{opacity:.02}30%{opacity:.1}34%{opacity:.03}58%{opacity:.16}62%{opacity:.04}83%{opacity:.12}100%{opacity:.05}}' +
  '#mm-load .sc{position:absolute;top:0;bottom:0;width:1px;background:rgba(255,238,205,.35);opacity:0;pointer-events:none}' +
  '#mm-load .hud{position:absolute;left:22px;right:22px;top:18px;display:flex;justify-content:space-between;font-family:"Special Elite","Courier New",monospace;font-size:13px;letter-spacing:.2em;color:#b99d70;text-transform:uppercase}' +
  '#mm-load .rec i{display:inline-block;width:9px;height:9px;border-radius:50%;background:#c0392b;margin-right:8px;animation:mmblink 1.1s steps(2) infinite}' +
  '@keyframes mmblink{50%{opacity:.1}}' +
  '#mm-load .center{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(380px,80vw);text-align:center}' +
  '#mm-load .frame{background:#e6dac0;padding:16px 16px 50px;transform:rotate(-1.6deg);box-shadow:0 18px 50px rgba(0,0,0,.7),inset 0 0 22px rgba(110,80,40,.35);position:relative}' +
  '#mm-load .photo{position:relative;aspect-ratio:4/3;overflow:hidden;background:radial-gradient(ellipse at 50% 60%,#5a3b1e 0%,#25160b 70%,#120a05 100%);filter:blur(14px) sepia(.9) brightness(.55)}' +
  '#mm-load .photo svg{position:absolute;left:50%;bottom:-2%;width:78%;transform:translateX(-50%);opacity:.55}' +
  '#mm-load .photo b{position:absolute;left:0;right:0;top:50%;transform:translateY(-62%);font:italic 400 clamp(46px,13vw,68px)/1 "IM Fell English",Georgia,serif;letter-spacing:.05em;color:#f1e4c4;text-shadow:0 0 18px rgba(255,190,110,.55),0 2px 0 #000}' +
  '#mm-load .cap{position:absolute;left:0;right:0;bottom:15px;font-family:"Special Elite","Courier New",monospace;font-size:13px;letter-spacing:.28em;color:#6b5435;text-transform:uppercase}' +
  '#mm-load .strip{margin:34px auto 0;display:flex;gap:4px;padding:7px 6px;background:#0b0603;border-top:2px dotted #3a2a18;border-bottom:2px dotted #3a2a18}' +
  '#mm-load .strip i{flex:1;height:14px;background:#24170c}' +
  '#mm-load .strip i.on{background:#d8c08c;box-shadow:0 0 8px rgba(255,200,120,.5)}' +
  '#mm-load .strip i.cur{background:#8a6a3a;animation:mmblink .6s steps(2) infinite}' +
  '#mm-load .msg{margin-top:16px;font-family:"Special Elite","Courier New",monospace;font-size:13px;letter-spacing:.2em;color:#9a8157;min-height:18px}';

  function noiseFrames() {   // 4 images de grain, rejouées en boucle (pas de calcul pendant le chargement)
    var out = [];
    try {
      var c = document.createElement('canvas'); c.width = c.height = 120;
      var x = c.getContext('2d'), im = x.createImageData(120, 120);
      for (var f = 0; f < 4; f++) {
        for (var i = 0; i < im.data.length; i += 4) { var v = Math.random() * 255; im.data[i] = v; im.data[i + 1] = v * 0.92; im.data[i + 2] = v * 0.78; im.data[i + 3] = Math.random() < 0.5 ? 0 : 160; }
        x.putImageData(im, 0, 0); out.push('url(' + c.toDataURL('image/png') + ')');
      }
    } catch (e) { /* pas de grain, tant pis */ }
    return out;
  }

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
    if (!document.querySelector('link[href*="IM+Fell"]')) {
      var f = document.createElement('link'); f.rel = 'stylesheet';
      f.href = 'https://fonts.googleapis.com/css2?family=IM+Fell+English:ital@0;1&family=Special+Elite&display=swap';
      (document.head || document.documentElement).appendChild(f);
    }
    var st = document.createElement('style'); st.textContent = CSS; (document.head || document.documentElement).appendChild(st);
    root = document.createElement('div'); root.id = 'mm-load';
    root.innerHTML = '<div class="grain"></div><div class="flick"></div><i class="sc"></i><i class="sc"></i><i class="sc"></i><div class="vig"></div>' +
      '<div class="hud"><span class="rec"><i></i>Rec</span><span class="tc">00:00:00</span></div>' +
      '<div class="center"><div class="frame"><div class="photo">' +
      '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><path d="M10 118 L10 62 L100 12 L190 62 L190 118 Z" fill="#0d0703"/><rect x="38" y="70" width="22" height="26" fill="#f0b968"/><rect x="140" y="70" width="22" height="26" fill="#f0b968" opacity=".55"/><rect x="88" y="84" width="24" height="34" fill="#1d1109"/></svg>' +
      '<b>Memory</b></div><div class="cap">Abnormal Es</div></div>' +
      '<div class="strip">' + new Array(CELLS + 1).join('<i></i>') + '</div><div class="msg">developing…</div></div>';
    document.documentElement.appendChild(root);
    ui.photo = root.querySelector('.photo'); ui.cells = [].slice.call(root.querySelectorAll('.strip i'));
    ui.msg = root.querySelector('.msg'); ui.tc = root.querySelector('.tc'); ui.grain = root.querySelector('.grain'); ui.sc = [].slice.call(root.querySelectorAll('.sc'));
    var frames = noiseFrames(), k = 0;
    if (frames.length) { ui.grain.style.backgroundImage = frames[0]; grainTimer = setInterval(function () { ui.grain.style.backgroundImage = frames[++k % frames.length]; ui.grain.style.backgroundPosition = Math.floor(Math.random() * 120) + 'px ' + Math.floor(Math.random() * 120) + 'px'; }, 90); }
    scratchTimer = setInterval(function () { ui.sc.forEach(function (s) { var on = Math.random() < 0.4; s.style.opacity = on ? (0.15 + Math.random() * 0.3) : 0; s.style.left = (Math.random() * 100) + '%'; }); }, 140);
    raf = requestAnimationFrame(frame);
  }

  var lastCells = -1;
  function frame(now) {
    if (!active) return;
    raf = requestAnimationFrame(frame);
    var dt = now - last; last = now; smooth = dt < 50 ? smooth + 1 : 0;
    var el = Date.now() - t0;
    var target = closing ? 1 : 0.92 * (1 - Math.exp(-el / 4500));   // avance doucement, jamais 100 % avant la vraie fin
    p = Math.max(p, Math.min(target, p + 0.02));
    var b = 14 * (1 - p) * (1 - p);   // la photo « se développe » : flou -> net, sombre -> clair
    ui.photo.style.filter = 'blur(' + b.toFixed(1) + 'px) sepia(' + (0.9 - 0.25 * p).toFixed(2) + ') brightness(' + (0.55 + 0.45 * p).toFixed(2) + ')';
    var c = Math.floor(p * CELLS);
    if (c !== lastCells) { ui.cells.forEach(function (n, i) { n.className = i < c ? 'on' : (i === c && p < 0.999 ? 'cur' : ''); }); lastCells = c; }
    var s = Math.floor(el / 1000);
    ui.tc.textContent = '00:' + ('0' + Math.floor(s / 60)).slice(-2) + ':' + ('0' + (s % 60)).slice(-2);
    if (el > 6000 && ui.msg.textContent !== 'still developing…') ui.msg.textContent = 'still developing…';
    // l'écran part quand la maison appelle BTLoad.finish() (après ses premières images)
    if (!closing && el >= MAX_MS) finish();
  }

  function close() {
    if (!active) return; active = false; loadMusic.stop();
    cancelAnimationFrame(raf); clearInterval(grainTimer); clearInterval(scratchTimer);
    if (root) { root.className = 'off'; setTimeout(function () { if (root && root.parentNode) root.parentNode.removeChild(root); }, 1100); }
    try { window.dispatchEvent(new Event('bt-ready')); } catch (e) { /* tant pis */ }
    try { if (window.parent !== window && /[?&]launch\b/.test(location.search)) window.parent.postMessage('bt-ready', location.origin); } catch (e) { /* tant pis */ }
    queue.splice(0).forEach(function (fn) { try { fn(); } catch (e) { console.warn(e); } });
  }
  function finish() {
    if (!active || closing) return; closing = true; p = Math.max(p, 0.97);
    setTimeout(close, Math.max(700, MIN_MS - (Date.now() - t0)));   // le temps de voir la photo devenir nette
  }

  window.BTLoad = {
    active: function () { return active; }, finish: finish,
    whenReady: function (fn) { if (!active) fn(); else queue.push(fn); },
    hold: function (n) { if (active) holds[n] = (holds[n] || 0) + 1; }, release: function (n) { if (holds[n] > 1) holds[n]--; else delete holds[n]; }, begin: function () { return function () { }; },
    avatarOff: function () { return false; }, skipAvatars: false, light: true, knownFiles: null,
    buildProgress: function () { return Math.min(1, (Date.now() - t0) / MAX_MS); }, mute: function () { }, unmute: function () { }
  };

  build();
  // erreur de construction du décor (panneau d'erreur de world_base) : on lâche l'écran pour qu'on le voie
  var guard = setInterval(function () {
    if (!active) { clearInterval(guard); return; }
    var e = document.getElementById('errorPanel');
    if (e && e.style.display === 'flex') { clearInterval(guard); closing = true; close(); }
  }, 1000);
})();
