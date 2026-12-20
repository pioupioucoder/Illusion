// world-neige/loader-neige.js – SNOW HOUSE : le loader de la NEIGE, à lui tout seul (titre « SNOW HOUSE », couleurs glacées, neige qui tombe).
// Volume et muet : lmtd_volume / lmtd_muted (réglages communs, audio-manager.js du dossier parent), appliqués aussi aux sons de la neige.
//
// Même écran de chargement que loader.js (gris, pixel, disquette), mais il ne charge QUE ce dont world-neige/places/neige.js a besoin :
//   - world-neige/places/neige.js + world-neige/places/neige-world.js
//   - world-neige/engine/evelyn-core.js           (la séance d'Evelyn, importé par neige.js)
//   - avatar-loader.js, objects/bookreader.js, objects/journal.js
//   - world-neige/avatars/evelyn/                  (SEUL avatar : son corps, ses textures, ses animations ; pas Driving / Running / Talking On Phone)
//   - la voix d'Evelyn : world-neige/voix/piper-voice.js, world-neige/voix/piper-fr-upmc.onnx(.json), world-neige/voix/ort/, world-neige/voix/phonemize/ (FRANÇAIS seulement ; en anglais : aucune voix, juste le bip rétro)
//   - world-neige/json/books/evelyn/               (les livres de son étagère)
// AUCUN autre avatar (Es, Robin, BurnedToast), aucune vidéo, aucune image du grimoire, aucun fichier de home / dreamcore / asile.
// Pas besoin de ?realm=... dans l'adresse : ce loader est TOUJOURS en mode Neige.
// Dans la page, mets  <script src="world-neige/loader-neige.js"></script>  À LA PLACE de loader.js (jamais les deux) : world_base.html le fait tout seul.
//
// ---- (reste du texte d'origine de loader.js) ----
//
// loader.js – ILLUSION : écran de chargement vintage (gris, pixel, disquette) + préchargement automatique.
//
// À charger dans index.html ET en tout premier dans le <head> de la page du jeu :
//     <script src="loader.js"></script>
//
// 1) Menu : window.BTGo(url) affiche l'écran, télécharge les fichiers du site dans le cache du navigateur,
//    puis ouvre `url`.
// 2) Jeu : l'écran reste affiché (sans coupure) tant que le jeu prépare ses éléments, puis disparaît seul.
//    Les modules peuvent y participer : window.BTLoad.hold('nom') / window.BTLoad.release('nom').
//
// Liste des fichiers (dans l'ordre) :
//   a) assets.php          : tous les fichiers de tous les dossiers et sous-dossiers (XAMPP / PHP) ;
//   b) assets-manifest.json: copie de la liste écrite par assets.php (à commiter : marche sur GitHub Pages, sans PHP) ;
//   c) analyse des imports / chemins écrits dans les .js/.html, en dernier recours.
//
// Réglages rapides :
const SKIP_AVATARS = false;   // la Neige n'a qu'UN avatar (Evelyn) : les requêtes vers avatars/ des autres sont refusées, rien n'est téléchargé
const AVATARS_ON = ['evelyn'];    // seul le dossier world-neige/avatars/evelyn/ est chargé
const SKIP_VIDEOS  = true;   // true = les vidéos ne sont PAS préchargées : elles se lisent en direct quand on les regarde
const PRELOAD = false;        // false = le loader ne télécharge RIEN : il affiche l'écran, c'est le jeu qui charge ce dont il a besoin. true = ancien comportement (tout télécharger depuis le menu)
const LOADER_MUSIC = 'audio/loader.mp3';   // musique jouée PENDANT l'écran de chargement du jeu ('' = aucune). Même volume / sourdine que le reste du jeu
const PRELOAD_GAME = false;    // true = PENDANT l'écran de chargement du jeu, on télécharge TOUS les fichiers du site (images, sons, modèles 3D, avatars) : plus rien n'arrive en retard ni ne fait « bugger » le jeu. Écran retenu jusqu'à la fin
const PRELOAD_MAX_MB = 200;    // un fichier plus gros que ça n'est pas préchargé
const PRELOAD_TIMEOUT = 60000; // 60 s SANS RECEVOIR un octet = on coupe et on réessaie (un gros fichier lent mais qui avance n'est pas coupé)
const PRELOAD_CONCURRENCY = 6;
const LAZY_OVERLAY = false;   // true = l'écran revient pour un lieu lourd ou des fichiers pas encore arrivés ; false = seulement au début
const LAZY_MIN_MS = 450;      // un fichier qui met plus de 450 ms à arriver fait revenir l'écran
const SILENCE_WORLD = true;   // true = aucun autre son (télé, PNJ, ambiance...) ne démarre tant que l'écran de chargement est là ; ils démarrent à sa disparition
//
// Diagnostic : ?perf à la fin de l'adresse (ou touche F3) = FPS. La console n'écrit que ce qui va mal : fichier manquant,
// ou la RAISON pour laquelle l'écran de chargement reste affiché.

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

    // ─── LE MONDE DE LA NEIGE (fixe) ───
    // files   : motifs sur le chemin des fichiers à charger (la liste vient de assets.php / assets-manifest.json)
    // avatars : dossiers de avatars/ autorisés ([] = aucun)
    // blocked : requêtes refusées (404 local) dans ce monde
    const REALM = 'neige';
    try { document.title = 'Snow house'; } catch (e) { /* tant pis */ }
    const REALM_CFG = {
        files: [
            /(^|\/)places\/neige(-world)?\.js$/i,
            /(^|\/)engine\/evelyn-core\.js$/i,
            /(^|\/)avatar-loader\.js$/i,
            /(^|\/)objects\/(bookreader|journal)\.js$/i,
            /(^|\/)world-neige\/avatars\/evelyn\/(?!Driving|Running|Talking On Phone)/i,
            /(^|\/)world-neige\/json\/books\/evelyn\//i,
            /(^|\/)world-neige\/audio\//i,
            /(^|\/)world-neige\/voix\/(piper-voice\.js|piper-fr-upmc\.onnx(\.json)?|ort\/|phonemize\/)/i
        ],
        avatars: ['evelyn'],
        blocked: /(^|\/)videos\//i      // la voix (world-neige/voix/, piper) et Evelyn ne sont PAS bloquées ici
    };

    const LIST_PHP = 'assets.php';
    const MANIFEST = 'assets-manifest.json';
    const CONCURRENCY = 6;
    const MIN_SECONDS = 1.6;          // durée minimale de l'animation du menu
    const HANDOFF_KEY = 'bt-handoff';
    const HANDOFF_MAX_AGE = 120000;
    const HANDOFF_MIN = 0.8;
    const HANDOFF_SETTLE = 700;         // calme (aucun fichier, aucun hold) avant de retirer l'écran
    const FLUID_GIVEUP = 2500;        // si le jeu reste lent, on retire l'écran quand même après ce calme (ms)
    const MAX_SCREEN_MS = 7000;      // l'écran part de force après ce délai (compté après le choix de la langue) : la neige, Evelyn et sa voix finissent de charger derrière, petit à petit
    const HANDOFF_TIMEOUT = 150000;   // sécurité : l'écran part de force après 150 s (connexion très lente)
    const SMOOTH_FRAMES = 20, SMOOTH_MS = 50;   // 20 images d'affilée à plus de 20 images/s
    const FALLBACK = ['index.html', 'world_base.html', 'bedroom.js'];
    const SKIP = /(^|\/)(\.git|node_modules|\.vscode|\.idea|backups?|saves?)(\/|$)|\.(php|ps1|bat|md|psd|gitattributes|gitignore|blend1?|zip|rar|7z|bak|log|tmp|map|sh|sql|ini)$/i;
    const AVATARS = /(^|\/)avatars?\//i;
    const VIDEOS = /(^|\/)videos\/|\.(mp4|webm)$/i;
    const BIG = /\.(fbx|glb|gltf|png|jpe?g|webp|mp3|ogg|wav|m4a|mp4|webm|hdr|exr)$/i;
    const TEXT = /\.(js|mjs|html?|css)$/i;
    const EXT = 'js|mjs|json|png|jpe?g|webp|gif|fbx|glb|gltf|mp3|ogg|wav|m4a|woff2?|ttf|css|html?|svg|txt|mp4|webm';

    // un fichier de avatars/ est refusé si les avatars sont coupés, ou si son dossier n'est pas dans AVATARS_ON (avatars/_shared reste toujours chargé)
    const avatarOff = function (p) {
        if (!AVATARS.test(p)) return false;
        if (SKIP_AVATARS) return true;
        const m = /(?:^|\/)avatars?\/([^\/]+)/i.exec(p);
        if (!m) return false;                       // le dossier avatars/ lui-même : on le parcourt
        const name = m[1].toLowerCase();
        return name !== '_shared' && (REALM_CFG ? REALM_CFG.avatars : AVATARS_ON).indexOf(name) < 0;
    };
    const skipped = function (p) {
        p = String(p);
        return SKIP.test(p) || avatarOff(p) || (SKIP_VIDEOS && VIDEOS.test(p));
    };

    const ROOT = new URL((document.currentScript && document.currentScript.src) ? '../' : './', (document.currentScript && document.currentScript.src) || location.href).href;   // le loader est dans world-neige/ : ROOT = racine du site (dossier parent)
    const ROOT_PATH = new URL(ROOT).pathname;

    // ─── API pour le jeu : window.BTLoad ────────────────────────────
    const BT = window.BTLoad = {
        skipAvatars: SKIP_AVATARS,     // le code qui charge les avatars peut tester ce drapeau
        active: function () { return false; },
        hold: function () { },
        release: function () { },
        whenReady: function (fn) { fn(); }     // window.BTLoad.whenReady(function(){ ...lancer un son... }) : exécuté à la fin du chargement
    };

    // ─── Avatars désactivés : toute requête vers avatars/ est refusée tout de suite (404 local, rien n'est téléchargé
    //     ni analysé). Pour les réactiver : SKIP_AVATARS = false en haut du fichier, ou ouvrir le jeu avec ?avatars ───
    // Seuls les avatars de AVATARS_ON sont chargés (le jeu entier : avatar-body.js demande tous les corps, mais ceux qui ne sont pas
    // dans la liste reçoivent un avatar vide, sans aucune requête réseau). ?avatars dans l'adresse = tous les avatars.
    const BLOCK_AVATARS = !/[?&]avatars\b/.test(location.search);
    BT.skipAvatars = SKIP_AVATARS && BLOCK_AVATARS;                                   // true = aucun avatar
    BT.avatarOff = function (p) { return BLOCK_AVATARS && avatarOff(String(p || '')); };   // true = cet avatar-là n'est pas chargé pour l'instant
    if (BLOCK_AVATARS) {
        const isAvatar = function (u) {
            try {
                const s = decodeURIComponent(String(u));
                return /(^|\/)avatars\/[^?#]+\.(fbx|glb|gltf|png|jpe?g|webp)/i.test(s) && avatarOff(s.split('?')[0]);
            } catch (e) { return false; }
        };
        const realFetch = window.fetch;
        window.fetch = function (input) {
            const u = typeof input === 'string' ? input : (input && input.url) || '';
            if (isAvatar(u)) return Promise.resolve(new Response('', { status: 404, statusText: 'avatars disabled' }));
            return realFetch.apply(this, arguments);
        };
        const realOpen = XMLHttpRequest.prototype.open;
        XMLHttpRequest.prototype.open = function (method, url) {
            if (isAvatar(url)) { arguments[1] = 'data:text/plain,'; }
            return realOpen.apply(this, arguments);
        };
    }

    if (REALM_CFG && REALM_CFG.blocked) {
        const isBlocked = function (u) { try { return REALM_CFG.blocked.test(decodeURIComponent(String(u)).split('?')[0]); } catch (e) { return false; } };
        const realFetch2 = window.fetch;
        window.fetch = function (input) {
            const u = typeof input === 'string' ? input : (input && input.url) || '';
            if (isBlocked(u)) return Promise.resolve(new Response('', { status: 404, statusText: 'blocked in this world' }));
            return realFetch2.apply(this, arguments);
        };
        const realOpen2 = XMLHttpRequest.prototype.open;
        XMLHttpRequest.prototype.open = function (method, url) {
            if (isBlocked(url)) { arguments[1] = 'data:text/plain,'; }
            return realOpen2.apply(this, arguments);
        };
    }

    // ─── Diagnostic ─────────────────────────────────────────────────
    function perfHud() {
        if (document.getElementById('bt-perf')) return;
        const d = document.createElement('div');
        d.id = 'bt-perf';
        d.style.cssText = 'position:fixed;left:6px;top:6px;z-index:100000;font:12px monospace;color:#9f9;background:rgba(0,0,0,.6);padding:3px 6px;pointer-events:none';
        (document.body || document.documentElement).appendChild(d);
        let n = 0, worst = 0, last = performance.now(), t0 = last;
        (function f(now) {
            n++; worst = Math.max(worst, now - last); last = now;
            if (now - t0 >= 1000) {
                let extra = '';
                const R = window.BTRenderer, S = window.BTScene;
                if (R && R.info) {
                    let lights = 0;
                    if (S) S.traverseVisible(function (o) { if (o.isLight) lights++; });
                    extra = ' · ' + R.info.render.calls + ' dessins · ' + Math.round(R.info.render.triangles / 1000) + 'k tris · ' + lights + ' lumières';
                }
                d.textContent = n + ' fps · pire image ' + Math.round(worst) + ' ms' + extra;
                d.style.color = worst > 100 ? '#f88' : '#9f9'; n = 0; worst = 0; t0 = now;
            }
            requestAnimationFrame(f);
        })(last);
    }
    if (/[?&]perf\b/.test(location.search)) addEventListener('DOMContentLoaded', perfHud);
    addEventListener('keydown', function (e) { if (e.key === 'F3') { e.preventDefault(); perfHud(); } });

    // Nom du jeu dans l'onglet du navigateur, sur toutes les pages qui chargent loader.js
    (function () {
        const NAME = 'Illusion';
        function fix() { if (document.title !== NAME) document.title = NAME; }
        fix();
        document.addEventListener('DOMContentLoaded', function () {
            fix();
            const el = document.querySelector('title');
            if (el) new MutationObserver(fix).observe(el, { childList: true, characterData: true, subtree: true });
        });
    })();

    let running = false;
    BT.light = true;   // true (téléphone ET ordinateur) = pas de préchargement de tout le site ; false = tout précharger (très long)
    const EMBED = window.parent !== window && /[?&]launch\b/.test(location.search);   // jeu préparé derrière le menu
    let ui = null;

    function prng(a) {
        return function () {
            a |= 0; a = a + 0x6D2B79F5 | 0;
            let t = Math.imul(a ^ a >>> 15, 1 | a);
            t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
            return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
    }

    // ─── LANGUE : demandée AVANT de charger quoi que ce soit ───
    // Le choix est gardé dans « neige.lang » ('fr' ou 'en', déclaré dans save-data.js : export, import, synchro) : on ne redemande plus.
    // Pour le changer : ajoute ?asklang à l'adresse. Evelyn (evelyn-core.js) et la Neige (neige.js) lisent neige.lang ;
    // en anglais rien de Piper n'est téléchargé (bip rétro) ; en français, seule la voix française est téléchargée.
    const getLang = function () { try { const l = localStorage.getItem('neige.lang'); return l === 'fr' || l === 'en' ? l : ''; } catch (e) { return ''; } };
    function chooseLang(go) {
        if (getLang() && !/[?&]asklang\b/.test(location.search)) { go(); return; }
        const box = document.createElement('div');
        box.id = 'bt-lang';
        box.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;background:#0b1522;color:#e3f2ff;font-family:"VT323",monospace;text-align:center;padding:16px';
        box.innerHTML = '<div style="font-size:clamp(22px,4vw,32px);letter-spacing:.18em">In which language should Evelyn speak?</div>' +
            '<div style="font-size:clamp(16px,3vw,22px);letter-spacing:.18em;color:#8fb4d4">Dans quelle langue Evelyn doit-elle parler ?</div>' +
            '<div style="display:flex;gap:18px;flex-wrap:wrap;justify-content:center;margin-top:8px"></div>';
        const row = box.lastChild;
        let chosen = false;
        const pick = function (l) {
            if (chosen) return; chosen = true;
            try { localStorage.setItem('neige.lang', l); } catch (e) { /* tant pis : valable pour cette page seulement */ }
            document.removeEventListener('keydown', onKey, true);
            box.remove();
            // neige.js lit la langue UNE fois, quand il se charge (peut-être déjà fait) : on recharge la page une fois pour que tout parte dans la bonne langue
            if (getLang() === l) { location.replace(location.href.replace(/([?&])asklang\b&?/, '$1').replace(/[?&]$/, '')); return; }
            go();
        };
        const onKey = function (e) {
            const k = String(e.key).toLowerCase();
            if (k === 'e' || k === 'a' || k === '1') pick('en'); else if (k === 'f' || k === '2') pick('fr');
        };
        [['en', 'ENGLISH'], ['fr', 'FRANÇAIS']].forEach(function (b) {
            const el = document.createElement('button');
            el.textContent = b[1];
            el.style.cssText = 'font:inherit;font-size:clamp(22px,4vw,30px);letter-spacing:.2em;padding:12px 34px;background:#16293c;color:#eaf6ff;border:2px solid #4f7aa3;cursor:pointer';
            el.onmouseenter = function () { el.style.borderColor = '#eaf6ff'; };
            el.onmouseleave = function () { el.style.borderColor = '#4f7aa3'; };
            el.onclick = function () { pick(b[0]); };
            row.appendChild(el);
        });
        document.addEventListener('keydown', onKey, true);
        document.documentElement.appendChild(box);
    }

    // ─── Interface : même ambiance grise / pixel / vieil écran, mais le titre « se met au point » avec le chargement ───
    // ILLUSION commence en gros blocs flous et parasités, et devient net en même temps que le chargement avance.
    // Dessous : une rangée de cases (comme les têtes d'un lecteur de disquette) et un petit message sur ce qui se passe.
    const TW = 420, TH = 96, CELLS = 24;

    function makeTitle(canvas) {
        const src = document.createElement('canvas'), small = document.createElement('canvas');
        src.width = TW; src.height = TH; canvas.width = TW; canvas.height = TH;
        const sx = src.getContext('2d'), smx = small.getContext('2d'), cx = canvas.getContext('2d');
        function paint() {
            sx.clearRect(0, 0, TW, TH);
            sx.font = "34px 'Press Start 2P', monospace"; sx.textAlign = 'center'; sx.textBaseline = 'middle';
            const t = 'SNOW HOUSE', x = TW / 2 - 4, y = TH / 2 - 4;
            sx.fillStyle = 'rgba(4,12,26,.85)'; sx.fillText(t, x + 6, y + 6);
            sx.fillStyle = '#3f6a94'; sx.fillText(t, x + 3, y + 3);
            sx.fillStyle = '#eaf6ff'; sx.fillText(t, x, y);
        }
        paint();
        try { if (document.fonts && document.fonts.load) document.fonts.load("34px 'Press Start 2P'").then(paint, function () { }); } catch (e) { /* tant pis */ }
        return function draw(p) {
            const q = Math.max(0, Math.min(1, p));
            const bl = q >= 0.995 ? 1 : Math.max(1, Math.round(40 * Math.pow(1 - q, 1.7)));     // taille des blocs : 40 px -> 1 px
            const w = Math.ceil(TW / bl), h = Math.ceil(TH / bl);
            small.width = w; small.height = h;
            smx.imageSmoothingEnabled = true; smx.drawImage(src, 0, 0, w, h);
            cx.clearRect(0, 0, TW, TH);
            cx.imageSmoothingEnabled = false;
            cx.drawImage(small, 0, 0, w, h, 0, 0, w * bl, h * bl);
            const bad = 1 - q;
            // bandes décalées (le signal saute), plus fréquentes quand l'image est floue
            if (bad > 0.01 && Math.random() < 0.05 + bad * 0.3) {
                const hb = 3 + Math.floor(Math.random() * 12), y = Math.floor(Math.random() * (TH - hb)), dx = Math.round((Math.random() - 0.5) * (8 + bad * 40));
                cx.drawImage(canvas, 0, y, TW, hb, dx, y, TW, hb);
            }
            // neige
            const n = Math.floor(bad * bad * 320);
            for (let i = 0; i < n; i++) {
                const g = 90 + Math.floor(Math.random() * 150);
                cx.fillStyle = 'rgba(' + Math.max(0, g - 35) + ',' + g + ',' + Math.min(255, g + 30) + ',' + (0.25 + Math.random() * 0.5).toFixed(2) + ')';
                cx.fillRect(Math.floor(Math.random() * TW), Math.floor(Math.random() * TH), 2 + Math.floor(Math.random() * 3), 2);
            }
        };
    }

    function buildUi(instant) {
        if (!document.querySelector('link[href*="Press+Start+2P"]')) {
            const f = document.createElement('link');
            f.rel = 'stylesheet';
            f.href = 'https://fonts.googleapis.com/css2?family=Press+Start+2P&family=VT323&display=swap';
            (document.head || document.documentElement).appendChild(f);
        }
        let css = document.getElementById('bt-load-css'); const freshCss = !css;
        if (freshCss) { css = document.createElement('style'); css.id = 'bt-load-css'; }
        css.textContent = `
#bt-load{position:fixed;inset:0;z-index:99999;overflow:hidden;color:#eaf6ff;font-family:'Press Start 2P',monospace;
  background:radial-gradient(ellipse at center,#21384f 0%,#122336 48%,#050c15 100%);opacity:0;transition:opacity .5s}
#bt-load.on{opacity:1}
#bt-load .grid{position:absolute;inset:0;opacity:.18;
  background-image:linear-gradient(rgba(190,225,255,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(190,225,255,.05) 1px,transparent 1px);
  background-size:32px 32px}
#bt-load .scan{position:absolute;inset:0;pointer-events:none;opacity:.12;
  background:repeating-linear-gradient(to bottom,transparent 0,transparent 2px,rgba(0,0,0,.65) 3px,rgba(0,0,0,.65) 4px)}
#bt-load .roll{position:absolute;left:0;right:0;height:16%;top:-20%;pointer-events:none;
  background:linear-gradient(to bottom,transparent,rgba(210,235,255,.07),transparent);animation:btroll 7s linear infinite}
@keyframes btroll{to{top:110%}}
#bt-load .frame{position:absolute;inset:15px;border:1px solid rgba(190,225,255,.25);pointer-events:none}
#bt-load .frame::before,#bt-load .frame::after{content:"";position:absolute;width:13px;height:13px;border:0 solid #9fd0f5}
#bt-load .frame::before{top:-1px;left:-1px;border-width:2px 0 0 2px}
#bt-load .frame::after{bottom:-1px;right:-1px;border-width:0 2px 2px 0}
#bt-load .center{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(420px,80vw);text-align:center}
#bt-load canvas.title{display:block;width:100%;height:auto;image-rendering:pixelated;margin-bottom:30px}
#bt-load .cells{display:flex;gap:3px}
#bt-load .cells i{flex:1;height:10px;background:#16293c;box-shadow:0 0 0 1px #0b1724}
#bt-load .cells i.on{background:#d6efff;box-shadow:0 0 9px rgba(150,210,255,.6)}
#bt-load .cells i.cur{background:#6fa6d4;animation:btblink .5s steps(2) infinite}
@keyframes btblink{50%{background:#16293c}}
#bt-load .pct{margin-top:24px;font-family:'VT323',monospace;font-size:clamp(20px,3.6vw,26px);letter-spacing:.3em;color:#8fb4d4}
#bt-load .msg{margin-top:6px;font-family:'VT323',monospace;font-size:clamp(15px,2.6vw,19px);letter-spacing:.25em;color:#5f84a6;min-height:1.3em}
#bt-load .flash{position:absolute;inset:0;background:#eaf6ff;opacity:0;pointer-events:none}
#bt-load .beat{display:flex;gap:7px;justify-content:center;margin-top:16px}
#bt-load .beat i{width:9px;height:9px;background:#d6efff;opacity:.15;animation:btbeat 1.25s linear infinite}
#bt-load .beat i:nth-child(2){animation-delay:.25s}#bt-load .beat i:nth-child(3){animation-delay:.5s}#bt-load .beat i:nth-child(4){animation-delay:.75s}#bt-load .beat i:nth-child(5){animation-delay:1s}
#bt-load .spin{width:30px;height:30px;margin:26px auto 0;border:4px solid #244058;border-top-color:#eaf6ff;border-radius:50%;animation:btspin .9s linear infinite;will-change:transform}
@keyframes btspin{to{transform:rotate(360deg)}}
#bt-load .flakes{position:absolute;inset:0;pointer-events:none;opacity:.6;background-image:radial-gradient(2px 2px at 20px 30px,#fff,transparent),radial-gradient(2px 2px at 90px 120px,#dff1ff,transparent),radial-gradient(3px 3px at 160px 60px,#fff,transparent),radial-gradient(2px 2px at 220px 170px,#cfe9ff,transparent),radial-gradient(3px 3px at 60px 180px,#fff,transparent);background-size:240px 200px;animation:btsnow 9s linear infinite}
@keyframes btsnow{to{background-position:-40px 200px}}
@keyframes btbeat{0%,100%{opacity:.15}20%{opacity:1}}`;
        if (freshCss) (document.head || document.documentElement).appendChild(css);

        const root = document.createElement('div');
        root.id = 'bt-load';
        root.innerHTML = '<div class="grid"></div><div class="flakes"></div><div class="scan"></div><div class="roll"></div><div class="frame"></div>' +
            '<div class="center"><canvas class="title"></canvas>' +
            '<div class="cells">' + new Array(CELLS + 1).join('<i></i>') + '</div><div class="spin"></div><div class="msg"></div></div>' +
            '<div class="flash"></div>';
        document.documentElement.appendChild(root);

        ui = {
            root: root, title: root.querySelector('.title'), cells: Array.prototype.slice.call(root.querySelectorAll('.cells i')),
            msg: root.querySelector('.msg'), flash: root.querySelector('.flash')
        };
        ui.draw = makeTitle(ui.title);
        ui.draw(0);
        if (instant) {
            root.style.transition = 'none';
            root.classList.add('on');
            ui.flash.style.opacity = '1';
            requestAnimationFrame(function () { ui.flash.style.transition = 'opacity .6s'; ui.flash.style.opacity = '0'; });
        } else {
            requestAnimationFrame(function () { root.classList.add('on'); });
        }
    }

    // ─── Progression : jamais en arrière, jamais 100 % avant la fin réelle ───
    function startScene(getProgress, onArrived, handoff, getMsg) {
        let t0 = performance.now(), last = t0, raf = 0, arrived = false;
        let shown = 0, peak = 0, lastPct = -1, lastCells = -1, lastDraw = 0, lastMsg = '';

        function frame(now) {
            raf = requestAnimationFrame(frame);
            const dt = Math.min(0.1, (now - last) / 1000); last = now;
            const el = (now - t0) / 1000;
            peak = Math.max(peak, getProgress());
            shown = Math.min(peak, shown + (1 / MIN_SECONDS) * dt * (0.6 + 0.8 * Math.sin(el * 1.3 + 1) * Math.sin(el * 1.3 + 1)));
            const p = shown;

            const c = Math.floor(p * CELLS);
            if (c !== lastCells) {
                ui.cells.forEach(function (n, i) { n.className = i < c ? 'on' : (i === c && p < 0.999 ? 'cur' : ''); });
                lastCells = c;
            }
            if (now - lastDraw > 45) { ui.draw(p); lastDraw = now; }
            if (getMsg) { const m = getMsg(); if (m !== lastMsg) { ui.msg.textContent = m; lastMsg = m; } }

            if (!handoff && !arrived && p >= 0.999) {
                arrived = true;
                setTimeout(function () {
                    ui.flash.style.transition = 'opacity .6s';
                    ui.flash.style.opacity = '1';
                    setTimeout(onArrived, 650);
                }, 500);
            }
        }
        raf = requestAnimationFrame(frame);
        return function stop() { cancelAnimationFrame(raf); };
    }

    // ─── Liste automatique des fichiers ─────────────────────────────
    const urlOf = function (rel) { return new URL(rel.split('/').map(encodeURIComponent).join('/'), ROOT).href; };
    const relOf = function (u) { return decodeURIComponent(u.pathname.slice(ROOT_PATH.length)); };
    const cleanRel = function (r) { return String(r).replace(/^\.?\//, '').replace(/\\/g, '/').split('?')[0].split('#')[0]; };

    // assets.php et assets-manifest.json ont le même format : { files: [ { path, size } ] }
    async function fromList(name) {
        try {
            const r = await fetch(urlOf(name) + '?v=' + Date.now(), { cache: 'no-store' });
            if (!r.ok) return null;
            const j = JSON.parse(await r.text());
            const arr = Array.isArray(j) ? j : (j.files || []);
            const out = arr.map(function (f) { return typeof f === 'string' ? { p: f, s: 0 } : { p: f.path, s: Number(f.size) || 0 }; })
                .filter(function (f) { return f.p && !skipped(f.p); });
            return out.length ? out : null;
        } catch (e) { return null; }
    }

    async function readDir(relDir, add, addDir) {
        const url = relDir ? urlOf(relDir.replace(/\/?$/, '/')) : ROOT;
        let txt;
        try { const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) return false; txt = await r.text(); } catch (e) { return false; }
        if (!/Index of|Directory listing|Parent Directory/i.test(txt)) return false;
        const re = /href="([^"#?]+)"/gi; let m;
        const self = new URL(url).pathname;
        while ((m = re.exec(txt))) {
            let u; try { u = new URL(m[1], url); } catch (e) { continue; }
            if (u.origin !== location.origin || !u.pathname.startsWith(ROOT_PATH)) continue;
            if (u.pathname === self || self.startsWith(u.pathname)) continue;
            const rel = relOf(u);
            if (rel.endsWith('/')) addDir(rel); else add(rel);
        }
        return true;
    }

    async function scan(onFound) {
        const files = new Map(), dirs = new Set(), fetched = new Set();
        const qText = [], qDir = [];
        function add(rel) {
            rel = cleanRel(rel);
            if (!rel || rel.indexOf('..') >= 0 || /^[a-z]+:/i.test(rel) || skipped(rel) || files.has(rel)) return;
            files.set(rel, 0);
            const k = rel.lastIndexOf('/');
            if (k > 0) addDir(rel.slice(0, k + 1));
            if (TEXT.test(rel)) qText.push(rel);
            onFound(files.size);
        }
        function addDir(rel) {
            rel = cleanRel(rel);
            if (!rel || rel.indexOf('..') >= 0 || /^[a-z]+:/i.test(rel) || skipped(rel) || dirs.has(rel)) return;
            dirs.add(rel); qDir.push(rel);
        }
        FALLBACK.forEach(add);
        const here = relOf(new URL(location.href));
        if (here && !here.endsWith('/')) add(here);
        addDir('');

        const litFile = new RegExp('[\'"`]([\\w\\-./ %]+\\.(?:' + EXT + '))[\'"`]', 'gi');
        const litDir = /['"`]([A-Za-z0-9_\-][A-Za-z0-9_\-./]*\/)['"`]/g;
        const imp = /(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.{1,2}\/[^'"]+)['"]/g;

        async function doText(rel) {
            let txt;
            try {
                const r = await fetch(urlOf(rel), { cache: 'no-cache' });
                if (!r.ok) return;
                txt = await r.text();
                fetched.add(rel);
            } catch (e) { return; }
            const dir = rel.indexOf('/') >= 0 ? rel.slice(0, rel.lastIndexOf('/') + 1) : '';
            let m;
            imp.lastIndex = 0; while ((m = imp.exec(txt))) { const u = new URL(m[1], ROOT + dir); add(relOf(u)); }
            litFile.lastIndex = 0; while ((m = litFile.exec(txt))) add(m[1]);
            litDir.lastIndex = 0; while ((m = litDir.exec(txt))) addDir(m[1]);
        }

        while (qText.length || qDir.length) {
            const batch = [];
            while (batch.length < CONCURRENCY && (qText.length || qDir.length)) {
                if (qText.length) { const r = qText.shift(); batch.push(doText(r)); }
                else { const d = qDir.shift(); batch.push(readDir(d, add, addDir)); }
            }
            await Promise.all(batch);
        }
        return Array.from(files.keys()).map(function (p) { return { p: p, s: 0, done: fetched.has(p) }; });
    }

    // ─── Téléchargement de tout (dans le cache du navigateur) ───────
    function preload(files, onFrac) {
        let next = 0;
        const weight = function (f) { return f.s > 0 ? f.s : (BIG.test(f.p) ? 400000 : 20000); };
        const totalW = files.reduce(function (a, f) { return a + weight(f); }, 0) || 1;
        let doneW = 0;

        async function one(f) {
            let seen = 0;
            const w = weight(f);
            if (!f.done) {
                try {
                    const r = await fetch(urlOf(f.p), { cache: 'no-cache' });
                    if (!r.ok) console.warn('[ILLUSION] fichier introuvable : ' + f.p + ' (' + r.status + ')');
                    if (r.ok && r.body && r.body.getReader) {
                        const rd = r.body.getReader();
                        const total = Number(r.headers.get('content-length')) || 0;
                        for (;;) {
                            const c = await rd.read();
                            if (c.done) break;
                            seen += c.value.length;
                            if (total > 0) onFrac((doneW + w * Math.min(1, seen / total)) / totalW);
                        }
                    } else if (r.ok) {
                        await r.arrayBuffer();
                    }
                } catch (e) { console.warn('[ILLUSION] fichier non chargé : ' + f.p); }   // ne bloque jamais le chargement
            }
            doneW += w;
            onFrac(doneW / totalW);
        }
        async function worker() { while (next < files.length) { await one(files[next++]); } }
        const ws = [];
        for (let i = 0; i < Math.min(CONCURRENCY, files.length); i++) ws.push(worker());
        return Promise.all(ws);
    }

    // ─── Sons : musique du chargement + silence du reste jusqu'à la fin ───
    const readyFns = [];
    const media = new Set(), contexts = [];   // sons du jeu, pour les couper quand on revient au menu
    let silencing = false;                    // true = premier écran de chargement (les écrans qui reviennent plus tard ne coupent pas le son)
    const AUDIO_LOG = /[?&]audio\b/.test(location.search);     // ouvrir le jeu avec ?audio dans l'adresse = la console explique ce qui se passe avec les sons
    const alog = function () { if (AUDIO_LOG) console.log.apply(console, ['[ILLUSION son]'].concat([].slice.call(arguments))); };

    // même réglage de volume / sourdine que audio-manager.js (mêmes clés localStorage)
    function volumeSetting() {
        try {
            if (localStorage.getItem('lmtd_muted') === '1') return 0;
            const raw = localStorage.getItem('lmtd_volume');
            const v = raw === null || raw === '' ? 0.7 : Number(raw);
            return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.7;
        } catch (e) { return 0.7; }
    }

    // Tant que l'écran est là : play() des <audio>/<video> est retardé, et les AudioContext (Web Audio : télé, PNJ, ambiance) restent suspendus.
    // Tout repart tout seul à la fin du chargement. Rien à changer dans tv.js ni dans les PNJ.
    function silenceWorld() {
        try {
            const realPlay = HTMLMediaElement.prototype.play, realPause = HTMLMediaElement.prototype.pause;
            HTMLMediaElement.prototype.play = function () {
                if (!this.__btMusic) { media.add(this); try { const v = volumeSetting(); this.muted = v === 0; if (v > 0) this.volume = v; } catch (e) { /* tant pis */ } }
                if (this.__btMusic || !silencing) return realPlay.apply(this, arguments);
                const el = this; el.__btWant = true;
                alog('retardé jusqu\'à la fin du chargement :', el.id || el.currentSrc || el.src || el.tagName);
                return new Promise(function (res, rej) {
                    readyFns.push(function () { if (el.__btWant) realPlay.call(el).then(res, rej); else res(); });
                });
            };
            HTMLMediaElement.prototype.pause = function () { this.__btWant = false; return realPause.apply(this, arguments); };

            const AC = window.AudioContext || window.webkitAudioContext;
            if (AC) {
                const held = [];
                const realResume = AC.prototype.resume;
                AC.prototype.resume = function () {
                    if (!silencing) return realResume.apply(this, arguments);
                    if (held.indexOf(this) < 0) held.push(this);
                    return Promise.resolve();
                };
                const Wrapped = function (opts) {
                    const c = opts === undefined ? new AC() : new AC(opts);
                    contexts.push(c);
                    if (silencing) { held.push(c); try { c.suspend().catch(function () { }); } catch (e) { /* tant pis */ } }
                    return c;
                };
                Wrapped.prototype = AC.prototype;
                window.AudioContext = Wrapped;
                if (window.webkitAudioContext) window.webkitAudioContext = Wrapped;
                readyFns.push(function () { held.forEach(function (c) { try { realResume.call(c).catch(function () { }); } catch (e) { /* tant pis */ } }); });
            }
        } catch (e) { console.warn('[ILLUSION] silence du monde non installé :', e); }
    }

    // Musique de l'écran de chargement. Renvoie une fonction « arrêter » (fondu de 0,8 s).
    let musicBlocked = false;
    function startLoaderMusic() {
        const none = function () { };
        if (!LOADER_MUSIC) return none;
        let a;
        try {
            a = new Audio(urlOf(LOADER_MUSIC));
            a.__btMusic = true; a.loop = true; a.preload = 'auto'; a.volume = volumeSetting();
        } catch (e) { return none; }
        const events = ['pointerdown', 'keydown', 'touchstart', 'click'];
        let stopped = false;
        function off() { events.forEach(function (n) { removeEventListener(n, unlock, true); }); }
        function unlock() { if (!stopped) tryPlay(); }
        function tryPlay() {
            const p = a.play();
            if (p && p.then) p.then(function () { alog('musique de chargement : lecture en cours, volume ' + a.volume); musicBlocked = false; off(); },
                function (err) { musicBlocked = !!err && err.name === 'NotAllowedError'; alog('musique de chargement BLOQUÉE par le navigateur (' + (err && err.name) + ') : elle partira au premier clic ou à la première touche'); });
        }
        events.forEach(function (n) { addEventListener(n, unlock, true); });
        a.addEventListener('error', function () { console.warn('[ILLUSION] musique de chargement introuvable : ' + LOADER_MUSIC); });
        alog('musique de chargement : ' + a.src + ', volume ' + a.volume + (a.volume === 0 ? ' (sourdine ou volume à 0 dans les réglages !)' : ''));
        tryPlay();
        return function stopMusic() {
            stopped = true; musicBlocked = false; off();
            const t0 = performance.now(), v0 = a.volume;
            const iv = setInterval(function () {
                const k = Math.min(1, (performance.now() - t0) / 800);
                a.volume = v0 * (1 - k);
                if (k >= 1) { clearInterval(iv); a.pause(); }
            }, 40);
        };
    }

    // ─── Préchargement de TOUT le site pendant l'écran de chargement du jeu ───
    // Les fichiers vont dans le cache du navigateur : quand le jeu les demande ensuite (image du grimoire, avatar, scène Yandere, son...),
    // ils arrivent tout de suite. L'écran reste affiché jusqu'à la fin ; la progression est la vraie (octets reçus / octets à recevoir).
    const PRE_SKIP = /(^|\/)(image d'origine|reference)(\/|$)|(^|\/)notes\/illusion-save\.json$|\.(pdf|bin|psd|zip|rar|7z)$/i;
    const pre = { frac: 0, files: 0, n: 0, finished: false };
    const wait = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
    async function runPreload(onDone) {
        try {
            if (REALM_CFG) {   // monde Neige : on NE télécharge PLUS les fichiers d'avance (le jeu les charge à la demande). On lit seulement la liste des noms (3 s max).
                try {
                    const l = await Promise.race([fromList(LIST_PHP).then(function (a) { return a || fromList(MANIFEST); }), wait(3000).then(function () { return null; })]);
                    if (l) BT.knownFiles = new Map(l.map(function (f) { return [f.p.toLowerCase(), f.p]; }));
                } catch (e) { /* tant pis */ }
                pre.frac = 1; pre.finished = true; onDone(); return;
            }
            if (!(PRELOAD_GAME || REALM_CFG) || /[?&]nopreload\b/.test(location.search)) { pre.finished = true; onDone(); return; }
            let files = await fromList(LIST_PHP);
            for (let k = 0; !files && k < 5; k++) { files = await fromList(MANIFEST); if (!files) await wait(2000); }
            if (!files) files = (await scan(function () { })).map(function (f) { return { p: f.p, s: 0 }; });   // dernier recours : lire le code
            BT.knownFiles = new Map(files.map(function (f) { return [f.p.toLowerCase(), f.p]; }));    // BTLoad.knownFiles : nom EXACT de chaque fichier du site (minuscule -> vrai nom)
            // Déjà tout téléchargé par le menu dans cet onglet : le jeu ne recommence pas, il construit seulement le monde
            let ready = false;
            try { ready = sessionStorage.getItem('bt-preloaded') === '1'; } catch (e) { /* tant pis */ }
            // Sur téléphone : PAS de préchargement de tout le site (des heures). Le jeu charge seulement ce qu'il lui faut, comme avant.
            if (ready && !REALM_CFG) { pre.frac = 1; pre.finished = true; onDone(); return; }
            if (REALM_CFG) {                                   // mode monde : seulement les fichiers de ce monde
                files = files.filter(function (f) { return REALM_CFG.files.some(function (re) { return re.test(f.p); }); });
                if (REALM === 'neige' && getLang() !== 'fr') files = files.filter(function (f) { return !/(^|\/)world-neige\/voix\//i.test(f.p); });   // anglais : aucun fichier de voix (bip rétro seulement)
                console.log('[ILLUSION] monde « ' + REALM + ' » : ' + files.length + ' fichier(s) à charger');
            } else
            if (BT.light) files = files.filter(function (f) { return /\.fbx$/i.test(f.p); });   // mode léger : seulement les FBX, mais toujours eux

            files = files.filter(function (f) {
                if (PRE_SKIP.test(f.p)) return false;
                if (f.s && f.s > PRELOAD_MAX_MB * 1048576) return false;
                return !/(^|\/)\.|^notes\//.test(f.p);
            });
            const weight = function (f) { return f.s > 0 ? f.s : (BIG.test(f.p) ? 400000 : 20000); };
            files.sort(function (a, b) { return weight(a) - weight(b); });                   // les petits d'abord : la barre avance tout de suite
            pre.files = files.length;
            const totalW = files.reduce(function (a, f) { return a + weight(f); }, 0) || 1;
            let doneW = 0, next = 0;
            // Une tentative : true = fini (reçu, ou fichier qui n'existe pas), false = à refaire (réseau coupé...)
            async function attempt(f, w, video) {
                const parts = [];
                const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
                let to = 0, seen = 0;
                const alive = function () { clearTimeout(to); to = setTimeout(function () { if (ctl) ctl.abort(); }, PRELOAD_TIMEOUT); };
                alive();
                try {
                    const r = await fetch(urlOf(f.p), ctl ? { signal: ctl.signal } : undefined);
                    if (r.status === 404 || r.status === 410) { console.warn('[ILLUSION] fichier introuvable : ' + f.p); return true; }
                    if (!r.ok) return false;
                    if (r.body && r.body.getReader) {
                        const rd = r.body.getReader(), total = Number(r.headers.get('content-length')) || w;
                        for (;;) {
                            const c = await rd.read();
                            if (c.done) break;
                            alive();
                            seen += c.value.length;
                            if (video) parts.push(c.value);
                            pre.frac = Math.max(pre.frac, Math.min(0.999, (doneW + Math.min(w, w * seen / total)) / totalW));
                        }
                    } else { await r.arrayBuffer(); }
                    if (video && parts.length) {
                        const b = new Blob(parts, { type: r.headers.get('content-type') || 'video/mp4' });
                        try { await store.put(video, new Response(b, { headers: { 'content-type': b.type, 'content-length': String(b.size) } })); }
                        catch (e) { console.warn('[ILLUSION] plus de place pour garder la vidéo : ' + f.p); }
                    }
                    return true;
                } catch (e) { return false; }
                finally { clearTimeout(to); }
            }
            // Vidéos : gardées dans le cache 'bt-videos' (sw.js les redonne à la télé, sans re-télécharger)
            const store = window.caches ? await caches.open('bt-videos').catch(function () { return null; }) : null;
            if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () { });
            const videoKey = function (p) { return new URL('__v/' + encodeURIComponent(decodeURIComponent(new URL(urlOf(p)).pathname)), ROOT).href; };
            async function one(f) {
                const w = weight(f);
                const video = store && /\.(mp4|webm|mp3|ogg|wav|m4a)$/i.test(f.p) ? videoKey(f.p) : null;
                if (video) {
                    const old = await store.match(video);
                    if (old && (!f.s || Number(old.headers.get('content-length')) === f.s)) { doneW += w; pre.n++; pre.frac = Math.max(pre.frac, Math.min(0.999, doneW / totalW)); return; }
                }
                for (let k = 1; !(await attempt(f, w, video)); k++) {           // on n'abandonne jamais un fichier qui existe
                    if (k === 3) console.warn('[ILLUSION] réseau instable, je réessaie : ' + f.p);
                    await wait(Math.min(15000, 1000 * k));
                }
                doneW += w; pre.n++;
                pre.frac = Math.max(pre.frac, Math.min(0.999, doneW / totalW));
            }
            async function worker() { while (next < files.length) { await one(files[next++]); } }
            const ws = [];
            for (let k = 0; k < Math.min(PRELOAD_CONCURRENCY, files.length); k++) ws.push(worker());
            // Mode léger : les FBX continuent de se télécharger EN ARRIÈRE-PLAN, l'écran de chargement ne les attend pas
            if (BT.light && !REALM_CFG) { pre.frac = 1; pre.finished = true; onDone(); onDone = function () { }; }
            await Promise.all(ws);
        } catch (e) { console.warn('[ILLUSION] préchargement interrompu :', e); }
        pre.frac = 1; pre.finished = true;
        onDone();
    }

    // ─── Chargements qui arrivent APRÈS le démarrage (grimoire, nouvelle scène, image tardive) : l'écran revient ───
    const lazy = { on: false, installed: false, seq: 0, pending: new Map(), lastShow: 0 };
    const lazyCount = function () { return lazy.pending.size; };
    function lazyInstall() {
        if (lazy.installed) return;
        lazy.installed = true;
        const STATIC = /\.(fbx|glb|gltf|png|jpe?g|webp|gif|svg|mp3|ogg|wav|m4a|json|hdr|exr)$/i;
        const watchable = function (u) {
            try { const x = new URL(u, location.href); return x.origin === location.origin && STATIC.test(x.pathname) && !VIDEOS.test(x.pathname); } catch (e) { return false; }
        };
        const track = function (u) { if (!watchable(u)) return 0; const id = ++lazy.seq; lazy.pending.set(id, { u: u, t: performance.now() }); return id; };
        const untrack = function (id) { if (id) lazy.pending.delete(id); };
        try {
            const f0 = window.fetch;
            window.fetch = function (input) {
                const u = typeof input === 'string' ? input : (input && input.url) || '';
                const id = track(u);
                const p = f0.apply(this, arguments);
                if (id) p.then(function () { untrack(id); }, function () { untrack(id); });
                return p;
            };
        } catch (e) { /* tant pis */ }
        try {
            const o0 = XMLHttpRequest.prototype.open;
            XMLHttpRequest.prototype.open = function (m, u) {
                const id = track(String(u));
                if (id) this.addEventListener('loadend', function () { untrack(id); });
                return o0.apply(this, arguments);
            };
        } catch (e) { /* tant pis */ }
        try {
            const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
            if (d && d.set) Object.defineProperty(HTMLImageElement.prototype, 'src', {
                configurable: true, enumerable: d.enumerable,
                get: function () { return d.get.call(this); },
                set: function (v) {
                    const id = track(String(v));
                    if (id) { const end = function () { untrack(id); }; this.addEventListener('load', end, { once: true }); this.addEventListener('error', end, { once: true }); }
                    d.set.call(this, v);
                }
            });
        } catch (e) { /* tant pis */ }
        setInterval(function () {
            if (!LAZY_OVERLAY || !lazy.on || ui) return;
            const now = performance.now();
            if (now - lazy.lastShow < 2500) return;
            let slow = 0;
            lazy.pending.forEach(function (v) { if (now - v.t > LAZY_MIN_MS) slow++; });
            if (slow) { lazy.lastShow = now; startHandoff(true); }
        }, 150);
    }

    // ─── Dans le jeu : l'écran reste jusqu'à ce que tout soit prêt ──
    //     startHandoff()      = premier écran (démarrage du jeu) : musique, silence du monde, préchargement de tout le site
    //     startHandoff(true)  = l'écran REVIENT (nouvelle scène, grimoire, fichier en retard) : plus court, sans musique
    function startHandoff(again) {
        if (again && ui) return;                                           // un écran est déjà affiché
        buildUi(true);
        const t0 = performance.now();
        const holds = { page: 1 };
        const settle = again ? 600 : HANDOFF_SETTLE;
        let released = false, lastEvent = t0, loaded = again ? true : document.readyState === 'complete';
        let smooth = 0, lastFrame = t0, avgDt = 16, lastReason = '', done = false, relCount = 0, maxPend = 0;
        // Vraie progression : page chargée + octets reçus du préchargement + éléments du jeu prêts + plus de fichiers qui arrivent + jeu fluide. 100 % seulement à la fin.
        const progress = function () {
            if (done) return 1;
            const now = performance.now();
            if (again) {
                const pn = lazyCount(); maxPend = Math.max(maxPend, pn);
                const fin = maxPend ? 1 - pn / maxPend : 0;
                return Math.min(0.99, 0.15 + 0.6 * fin + 0.15 * Math.min(1, (now - lastEvent) / settle) + 0.1 * Math.min(1, smooth / SMOOTH_FRAMES));
            }
            const rs = document.readyState;
            const page = loaded ? 1 : rs === 'interactive' ? 0.5 : 0.1;
            const cur = Object.keys(holds).filter(function (k) { return k !== 'page' && k !== 'preload'; }).length;
            const hf = relCount + cur === 0 ? (loaded ? 1 : 0) : relCount / (relCount + cur);
            const calm = Math.min(1, (now - lastEvent) / settle);
            const fluid = Math.min(1, smooth / SMOOTH_FRAMES);
            const pf = (PRELOAD_GAME || REALM_CFG) ? pre.frac : 1;
            return Math.min(0.99, 0.08 * page + 0.62 * pf + 0.15 * hf + 0.075 * calm + 0.075 * fluid);
        };
        // Texte seulement si c'est utile : son bloqué par le navigateur, ou attente longue
        const message = function () {
            if (done) return '';
            if (musicBlocked) return 'CLICK FOR SOUND';
            return performance.now() - t0 > 30000 ? 'TAKING A WHILE, PLEASE WAIT' : '';
        };
        const stop = startScene(progress, null, true, message);

        BT.active = function () { return !released; };
        let evelynSeen = true /* Neige : le corps d'Evelyn est retenu par les holds 'house' / 'evelyn' (neige.js), pas besoin d'attendre en plus */, waitSince = 0, warmFrac = 0;
        const seen = new Set();
        BT.buildProgress = function () {          // avancement de la construction du monde (lu par le menu)
            const left = Object.keys(holds).length, total = Math.max(seen.size, left);
            return (document.readyState === 'complete' ? 0.1 : 0) + 0.6 * (total ? 1 - left / total : 0) + 0.3 * warmFrac;
        };
        BT.hold = function (n) { seen.add(n); if (/^avatar:.*evelyn/i.test(n)) evelynSeen = true; if (!released) { holds[n] = (holds[n] || 0) + 1; lastEvent = performance.now(); } };
        BT.release = function (n) { if (holds[n]) relCount++; if (holds[n] > 1) holds[n]--; else delete holds[n]; lastEvent = performance.now(); };
        BT.whenReady = function (fn) { if (released) fn(); else readyFns.push(fn); };
        let stopMusic = function () { };
        if (!again) {
            silencing = SILENCE_WORLD;
            if (SILENCE_WORLD) silenceWorld();
            stopMusic = EMBED ? function () { } : startLoaderMusic();
            addEventListener('load', function () { loaded = true; lastEvent = performance.now(); });
            if (LAZY_OVERLAY) lazyInstall();
            if (PRELOAD_GAME || REALM_CFG) {

                holds.preload = 1;
                chooseLang(function () {
                    runPreload(function () { delete holds.preload; relCount++; lastEvent = performance.now(); });
                    setTimeout(function () { finish(true, 'écran trop long : le jeu continue de charger derrière'); }, MAX_SCREEN_MS);
                });
            }
        }
        let po = null;
        try {
            po = new PerformanceObserver(function () { if (!released) lastEvent = performance.now(); });
            po.observe({ entryTypes: ['resource'] });
        } catch (e) { /* navigateur sans resource timing */ }

        // Pourquoi l'écran est encore là ? (null = rien ne le retient, il part)
        function why(now) {
            if (!loaded) return 'la page se charge encore';
            const h = Object.keys(holds).filter(function (k) { return k !== 'page'; });
            if (h.length) return 'en attente de : ' + h.join(', ');
            if (again && lazyCount() > 0) return 'des fichiers se chargent (' + lazyCount() + ')';
            if (now - lastEvent < settle) return 'des fichiers viennent d\'arriver';
            if (smooth < SMOOTH_FRAMES && now - lastEvent < FLUID_GIVEUP) return 'le jeu tourne trop lentement derrière l\'écran (' + Math.round(1000 / avgDt) + ' images/s)';
            return null;
        }
        function finish(forced, reason) {
            if (released) return;
            released = true; done = true;
            if (po) { try { po.disconnect(); } catch (e) { /* rien */ } }
            stopMusic();
            const unmute = function () {          // les sons retenus démarrent
                silencing = false;
                readyFns.splice(0).forEach(function (f) { try { f(); } catch (e) { console.warn('[ILLUSION] erreur au démarrage d\'un son :', e); } });
            };
            if (EMBED && !again) {
                BT.unmute = unmute;
                BT.mute = function () {           // retour au menu : le jeu reste en vie, mais sans son
                    silencing = true;
                    const paused = [];
                    media.forEach(function (el) { if (!el.paused) { el.pause(); paused.push(el); } });
                    contexts.forEach(function (c) { try { c.suspend().catch(function () { }); } catch (e) { /* tant pis */ } });
                    readyFns.push(function () {
                        paused.forEach(function (el) { el.play().catch(function () { }); });
                        contexts.forEach(function (c) { try { c.resume().catch(function () { }); } catch (e) { /* tant pis */ } });
                    });
                };
                window.parent.postMessage('bt-ready', location.origin); }   // caché derrière le menu : silence jusqu'à PLAY
            else unmute();
            try { window.dispatchEvent(new Event(again ? 'bt-load-done' : 'bt-ready')); } catch (e) { /* tant pis */ }
            lazy.on = true; lazy.lastShow = performance.now();
            if (forced) console.warn('[ILLUSION] écran retiré de force après ' + ((performance.now() - t0) / 1000).toFixed(0) + ' s : ' + reason);
            const root = ui.root;
            root.style.transition = 'opacity .6s';
            root.style.opacity = '0';
            setTimeout(function () { stop(); root.remove(); if (ui && ui.root === root) ui = null; }, 700);
        }
        // Préchauffage : envoie textures, formes et shaders à la carte graphique AVANT d'afficher le jeu (sinon il saccade les premières secondes)
        let camera = null, render = null, warmed = false, warming = false;
        const pause = function () { return new Promise(function (ok) { setTimeout(ok, 30); }); };   // laisse l'écran se redessiner
        async function warmUp() {
            const R = window.BTRenderer, S = window.BTScene;
            warming = true;
            if (!R || !S || !camera) { warmed = true; return; }
            const culled = [], textures = new Set();
            try {
                S.traverse(function (o) {
                    [].concat(o.material || []).forEach(function (m) {
                        for (const k in m) { const t = m[k]; if (t && t.isTexture && t.image && t.image.complete !== false) textures.add(t); }
                    });
                });
                let n = 0;
                for (const t of textures) { if (R.initTexture) R.initTexture(t); warmFrac = 0.8 * ++n / textures.size; if (n % 2 === 0) await pause(); }   // par petits paquets
                await pause();
                R.compile(S, camera);
                await pause();
                S.traverse(function (o) { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
                render.call(R, S, camera);
            } catch (e) { console.warn('[ILLUSION] préchauffage incomplet :', e); }
            culled.forEach(function (o) { o.frustumCulled = true; });
            warmed = true; warmFrac = 1;
        }
        (function watch(now) {
            if (released) return;
            if (!again && !render && window.BTRenderer) {       // on note quelle caméra le jeu utilise
                render = window.BTRenderer.render;
                window.BTRenderer.render = function (s, c) { if (s === window.BTScene) camera = c; return render.apply(this, arguments); };
            }
            const dt = now - lastFrame;
            if (dt > 0) avgDt = avgDt * 0.9 + Math.min(dt, 500) * 0.1;
            smooth = dt < SMOOTH_MS ? smooth + 1 : 0;
            lastFrame = now;
            let reason = why(now);
            // le corps d'Evelyn est demandé tard : on l'attend (10 s au plus, au cas où il ne serait jamais demandé)
            if (!reason && !again && !evelynSeen) { waitSince = waitSince || now; if (now - waitSince < 10000) reason = 'en attente du corps d\'Evelyn'; }
            if (!reason && now - t0 >= (again ? 600 : HANDOFF_MIN * 1000)) {
                delete holds.page;
                if (again || warmed) { finish(false); return; }
                if (!warming) warmUp();
            }
            // on n'écrit la raison que si l'attente dure (plus de 6 s) et seulement quand elle change
            if (reason && now - t0 > 6000 && reason.replace(/\(.*\)/, '') !== lastReason) { lastReason = reason.replace(/\(.*\)/, ''); console.log('[ILLUSION] écran de chargement retenu : ' + reason); }
            requestAnimationFrame(watch);
        })(t0);
        if (again) setTimeout(function () { finish(true, why(performance.now()) || 'délai maximum'); }, 60000);   // le PREMIER écran, lui, n'est jamais retiré de force
    }

    // window.BTLoad.begin('nom') : à appeler AVANT de construire une scène ou d'ouvrir un lieu. Montre l'écran de chargement (s'il n'y est pas déjà)
    // et le retient jusqu'à ce que la fonction renvoyée soit appelée ET que tout le reste soit arrivé.  const fin = BTLoad.begin('neige'); ... fin();
    let beginSeq = 0;
    BT.begin = function (label) {
        const key = 'scene:' + label + '#' + (++beginSeq);
        try { if (LAZY_OVERLAY && !BT.active() && document.getElementById('bt-load') === null && /[?&]launch\b/.test(location.search)) startHandoff(true); } catch (e) { /* rien */ }
        BT.hold(key);
        return function () { BT.release(key); };
    };


    // Menu (index.html) : après le mot de passe, à appeler DIRECTEMENT dans le clic (sinon le son est bloqué)
    BT.preloadSite = function (done) {
        let buildSince = 0;
        buildUi(false);
        const stopMusic = startLoaderMusic();
        const stop = startScene(function () {
            // 0 à 60 % : téléchargement ; 60 à 99 % : construction du monde
            if (!BT.building) return pre.frac * 0.6;
            buildSince = buildSince || Date.now();
            const creep = 0.8 * (1 - Math.exp(-(Date.now() - buildSince) / 45000));   // avance doucement pendant les gros calculs
            let real = 0;
            try { real = BT.building(); } catch (e) { /* le jeu n'est pas encore là */ }
            return 0.6 + 0.39 * Math.max(real, creep);
        }, null, true, function () {
            return Date.now() - t0 > 30000 ? 'TAKING A WHILE, PLEASE WAIT' : '';
        });
        const t0 = Date.now();
        runPreload(function () {
            try { sessionStorage.setItem('bt-preloaded', '1'); } catch (e) { /* tant pis */ }
            done(function () {                    // le menu appelle ceci quand le monde est construit
                stop(); stopMusic();
                if (ui) { ui.root.remove(); ui = null; }
            });
        });
    };

    // ─── Point d'entrée (menu) ──────────────────────────────────────
    window.BTGo = function (url) {
        if (running) return;
        running = true;
        // L'écran de chargement n'existe que pour le JEU (bouton PLAY). Menu, réglages, retour au menu : simple changement de page.
        const toGame = /[?&]launch\b|world_base/i.test(String(url));
        if (!toGame || !PRELOAD) {
            if (toGame) { try { sessionStorage.setItem(HANDOFF_KEY, String(Date.now())); } catch (e) { /* tant pis */ } }
            window.location.href = url;     // le VRAI écran de chargement s'affiche dans la page du jeu (un seul, pas de faux écran avant)
            return;
        }
        buildUi(false);
        let real = 0, finished = false;
        const stop = startScene(function () { return finished ? 1 : real * 0.985; }, function () {
            stop();
            try { sessionStorage.setItem(HANDOFF_KEY, String(Date.now())); } catch (e) { /* tant pis */ }
            window.location.href = url;
        });
        (async function () {
            if (!PRELOAD) return;                       // le loader ne charge rien : c'est le jeu qui charge, écran retenu par ses holds
            // 1) assets.php (XAMPP)  2) assets-manifest.json (GitHub, sans PHP)  3) analyse du code
            let files = await fromList(LIST_PHP);
            if (!files) files = await fromList(MANIFEST);
            if (!files) files = await scan(function (n) { real = Math.max(real, Math.min(0.1, n / 1500)); });
            const base = real;
            await preload(files, function (v) { real = Math.max(real, base + (1 - base) * v); });
        })().catch(function () { /* on continue quand même */ }).then(function () {
            real = 1; finished = true;
        });
    };

    // Arrivée dans le jeu juste après BTGo : on garde l'écran de chargement
    try {
        const t = Number(sessionStorage.getItem(HANDOFF_KEY));
        sessionStorage.removeItem(HANDOFF_KEY);      // à usage unique : la page suivante (menu, réglages...) n'affichera pas d'écran de chargement
        const fresh = t && Date.now() - t < HANDOFF_MAX_AGE;
        const isGame = /[?&]launch\b/.test(location.search);
        if ((fresh || isGame) && !document.getElementById('bt-load') && !/[?&]noload\b/.test(location.search)) startHandoff();
    } catch (e) { /* sessionStorage indisponible */ }

    addEventListener('pageshow', function (e) {
        if (e.persisted) {
            const el = document.getElementById('bt-load');
            if (el) el.remove();
            running = false;
            ui = null;
        }
    });
})();
