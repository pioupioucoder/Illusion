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
  var MAX_MS = 7000;     // au plus ça : après, on lâche l'écran et le jeu finit de charger derrière
  var t0 = Date.now(), active = true, closing = false, root, bar, msg, queue = [];

  function build() {
    if (root) return;
    root = document.createElement('div');
    root.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;background:radial-gradient(ellipse at center,#1a0309 0%,#050001 75%);color:#ffe3e8;font-family:Georgia,"Times New Roman",serif;transition:opacity .9s ease';
    root.innerHTML = '<div style="font-size:13px;letter-spacing:.34em;text-transform:uppercase;color:#c9788a">Looser Girl</div>' +
      '<div style="font:italic 600 clamp(34px,7vw,72px)/1 Georgia,serif;letter-spacing:.06em;color:#ffd6de;text-shadow:0 0 24px #ff2a55,0 0 4px #000">Finally mine</div>' +
      '<div style="width:min(420px,70vw);height:3px;background:#2a0710;border-radius:2px;overflow:hidden"><i id="fmBar" style="display:block;height:100%;width:6%;background:linear-gradient(90deg,#8c0510,#ff4a6a);transition:width .3s ease"></i></div>' +
      '<div id="fmMsg" style="font-size:13px;color:#a7606d;min-height:18px;text-align:center;max-width:80vw">Loading…</div>';
    document.documentElement.appendChild(root);
    bar = root.querySelector('#fmBar'); msg = root.querySelector('#fmMsg');
  }
  function tick() {   // barre qui avance doucement (rien n'est téléchargé ici : c'est juste le temps qui passe)
    if (!active) return;
    var k = (Date.now() - t0) / MAX_MS;
    if (bar) bar.style.width = (6 + 88 * (1 - Math.exp(-k * 3))) + '%';
    if (msg && k > 0.6) msg.textContent = 'Waking up…';
  }
  function close() {
    if (!active) return; active = false;
    if (bar) bar.style.width = '100%';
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

  if (document.body) build(); else document.addEventListener('DOMContentLoaded', build);
  build();
  var iv = setInterval(function () {
    tick();
    var p = document.getElementById('errorPanel');
    if (!active) clearInterval(iv);
    else if (p && p.style.display === 'flex') { closing = true; close(); }   // erreur de construction : on montre le panneau d'erreur
    else if (Date.now() - t0 >= MAX_MS) finish();
  }, 250);
})();
