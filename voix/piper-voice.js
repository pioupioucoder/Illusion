// piper-voice.js : voix naturelle d'Evelyn (Piper), 100 % dans le navigateur, SANS serveur, hors ligne une fois les fichiers du dossier voix/.
// Fournit window.PiperVoice.speak(texte, 'en'|'fr', siEchec). evelyn-core.js l'appelle ; si Piper n'est pas prêt, la voix du navigateur prend le relais.
(function () {
    'use strict';
    var SRC = (document.currentScript && document.currentScript.src) || '';
    var BASE = SRC ? SRC.replace(/[^\/]*$/, '') : 'voix/';
    var VOICES = {
        en: { model: 'piper-en.onnx', cfg: 'piper-en.onnx.json', reglage: { length_scale: 0.96, noise_scale: 0.5, noise_w: 0.49 } },
        fr: { model: 'piper-fr-upmc.onnx', cfg: 'piper-fr-upmc.onnx.json', sid: 0, reglage: { length_scale: 1.18, noise_scale: 0.45, noise_w: 0.4 } }   // upmc-medium : locuteur 0 = Jessica (femme), 1 = Pierre (homme)
    };
    // UNE fois : l'ancien réglage français gardé avec test-piper.html (trop rapide) passait avant celui du fichier
    try {
        if (!localStorage.getItem('bt_voix_lente')) {
            var g = JSON.parse(localStorage.getItem('bt_voix') || '{}') || {};
            delete g.fr; localStorage.setItem('bt_voix', JSON.stringify(g)); localStorage.setItem('bt_voix_lente', '1');
        }
    } catch (e) { /* rien */ }
    var CACHE = 'bt-piper-v1';
    var ort = null, phBlobs = null, scripts = {}, sessions = {}, loading = {};
    var ctx = null, current = null, token = 0, queue = Promise.resolve();
    var PV = { ready: {}, failed: false, error: '' };

    function loadScript(url) {
        if (scripts[url]) return scripts[url];
        return (scripts[url] = new Promise(function (ok, ko) {
            var s = document.createElement('script'); s.src = url; s.onload = ok; s.onerror = function () { ko(new Error('introuvable : ' + url)); };
            document.head.appendChild(s);
        }));
    }
    // télécharge un gros fichier UNE fois, puis le garde dans le cache du navigateur (Cache Storage) : hors ligne ensuite
    async function bytes(url) {
        var c = null;
        try { c = await caches.open(CACHE); var hit = await c.match(url); if (hit) return await hit.arrayBuffer(); } catch (e) { c = null; }
        var r = await fetch(url);
        if (!r.ok) throw new Error('HTTP ' + r.status + ' : ' + url);
        var buf = await r.arrayBuffer();
        try { if (c) await c.put(url, new Response(buf.slice(0))); } catch (e) { /* cache plein : tant pis */ }
        return buf;
    }
    async function initRuntime() {
        if (ort) return;
        await loadScript(BASE + 'ort/ort.wasm.min.js');
        ort = window.ort;
        // le chargeur .mjs d'onnxruntime est relu et redonné au navigateur comme « text/javascript » : XAMPP/Apache le sert souvent avec un mauvais type et il est alors refusé
        var mjs = await (await fetch(BASE + 'ort/ort-wasm-simd-threaded.mjs')).text();
        ort.env.wasm.wasmPaths = { mjs: URL.createObjectURL(new Blob([mjs], { type: 'text/javascript' })), wasm: BASE + 'ort/ort-wasm-simd-threaded.wasm' };
        ort.env.wasm.numThreads = 1;                 // 1 seul fil : pas besoin d'en-têtes COOP/COEP (GitHub Pages n'en envoie pas)
        ort.env.wasm.proxy = false;
        await loadScript(BASE + 'phonemize/piper_phonemize.js');
        var w = await bytes(BASE + 'phonemize/piper_phonemize.wasm'), d = await bytes(BASE + 'phonemize/piper_phonemize.data');
        phBlobs = {
            wasm: URL.createObjectURL(new Blob([w], { type: 'application/wasm' })),
            data: URL.createObjectURL(new Blob([d], { type: 'application/octet-stream' }))
        };
    }
    function load(lang) {
        if (sessions[lang]) return Promise.resolve(sessions[lang]);
        if (loading[lang]) return loading[lang];
        var v = VOICES[lang]; if (!v) return Promise.reject(new Error('langue sans voix : ' + lang));
        return (loading[lang] = (async function () {
            await initRuntime();
            var cfg = JSON.parse(new TextDecoder().decode(await bytes(BASE + v.cfg)));
            var model = await bytes(BASE + v.model);
            var session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
            sessions[lang] = { cfg: cfg, session: session }; PV.ready[lang] = true; console.info('[voix] Piper prêt : ' + lang);
            return sessions[lang];
        })().catch(function (e) { loading[lang] = null; throw e; }));
    }
    function phonemize(text, voice) {
        return new Promise(async function (resolve, reject) {
            try {
                var m = await window.createPiperPhonemize({
                    print: function (line) { try { resolve(JSON.parse(line).phoneme_ids); } catch (e) { reject(e); } },
                    printErr: function () { /* messages espeak : on les ignore */ },
                    locateFile: function (u) { return u.endsWith('.wasm') ? phBlobs.wasm : u.endsWith('.data') ? phBlobs.data : u; }
                });
                m.callMain(['-l', voice, '--input', JSON.stringify([{ text: text }]), '--espeak_data', '/espeak-ng-data']);
            } catch (e) { reject(e); }
        });
    }
    function chunks(t) {   // phrases courtes = voix plus naturelle et réponse plus rapide
        var parts = String(t).replace(/\s+/g, ' ').trim().match(/[^.!?…]+[.!?…]*/g) || [], out = [], cur = '';
        parts.forEach(function (p) { if (cur && (!out.length || (cur + p).length > 220)) { out.push(cur.trim()); cur = ''; } cur += p; });
        if (cur.trim()) out.push(cur.trim());
        return out.filter(function (x) { return /[a-zA-Z\u00c0-\u017f0-9]/.test(x); });
    }
    async function synth(lang, text) {
        var L = await load(lang), cfg = L.cfg, sid = VOICES[lang].sid || 0;
        var t0 = Date.now();
        var ids = await phonemize(text, cfg.espeak.voice);
        var inf = Object.assign({}, cfg.inference, VOICES[lang].reglage);   // réglages choisis avec test-piper.html
        // les anciens réglages gardés dans le navigateur (bt_voix) sont ignorés : seuls ceux de ce fichier comptent
        Object.assign(inf, PV.essai);   // réglage en cours d'essai (page de test seulement)
        var feeds = {
            input: new ort.Tensor('int64', BigInt64Array.from(ids.map(function (n) { return BigInt(n); })), [1, ids.length]),
            input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]),
            scales: new ort.Tensor('float32', Float32Array.from([inf.noise_scale, inf.length_scale, inf.noise_w]), [3])
        };
        if (cfg.speaker_id_map && Object.keys(cfg.speaker_id_map).length) feeds.sid = new ort.Tensor('int64', BigInt64Array.from([BigInt(sid)]), [1]);
        var out = await L.session.run(feeds);
        console.info('[temps] voix ' + lang + ' : calcul ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s pour ' + (out.output.data.length / cfg.audio.sample_rate).toFixed(1) + ' s de son, lenteur ' + inf.length_scale);
        return { pcm: out.output.data, rate: cfg.audio.sample_rate };
    }
    var calcul = Promise.resolve();
    function prepare(lang, text, my) {
        var p = calcul.then(function () { return my === token ? synth(lang, text) : null; });
        calcul = p.catch(function () { });
        return p;
    }
    function play(pcm, rate, my) {
        return new Promise(function (done) {
            if (my !== token) return done();
            ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
            if (ctx.state === 'suspended') ctx.resume();
            var buf = ctx.createBuffer(1, pcm.length, rate); buf.getChannelData(0).set(pcm);
            var src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination);
            current = src; src.fin = done; src.onended = function () { if (current === src) current = null; done(); };
            src.start();
        });
    }
    function stop() { token++; try { if (current) { current.onended = null; current.fin(); current.stop(); } } catch (e) { /* déjà fini */ } current = null; }

    // speak : coupe ce qui se disait avant, dit le texte phrase par phrase. onFail() est appelée si Piper ne peut pas parler (voix du navigateur à la place).
    PV.speak = function (text, lang, onFail) {
        lang = VOICES[lang] ? lang : 'en';
        var my = ++token; stop(); token = my;
        var list = chunks(text); if (!list.length) return;
        var failed = false;
        queue = queue.then(async function () {
            try {
                var suivant = null;
                for (var i = 0; i < list.length; i++) {
                    if (my !== token || failed) return;
                    var cur = await (suivant || prepare(lang, list[i], my));
                    suivant = i + 1 < list.length && my === token ? prepare(lang, list[i + 1], my) : null;
                    if (suivant) suivant.catch(function () { });
                    if (!cur) return;
                    if (my !== token || failed) return;
                    await play(cur.pcm, cur.rate, my);
                    await new Promise(function (ok) { setTimeout(ok, 350); });   // respiration entre les phrases
                }
            } catch (e) {
                PV.error = String(e && e.message || e); console.warn('[voix] Piper ne marche pas :', PV.error);
                if (!failed && my === token && onFail) onFail();
            }
        });
        return queue;
    };
    PV.stop = stop;
    PV.preload = function (lang) { return load(lang).then(function () { var p = calcul.then(function () { return synth(lang, 'ok.'); }); calcul = p.catch(function () { }); return p.then(function () { return true; }); }, function (e) { PV.error = String(e && e.message || e); console.warn('[voix] préchargement impossible :', PV.error); return false; }); };
    window.PiperVoice = PV;
    // préchargement en arrière-plan : l'anglais pour tout le monde, le français seulement si ce navigateur est autorisé (localStorage bt_fr = 1)
    var idle = window.requestIdleCallback || function (f) { setTimeout(f, 1500); };
    idle(function () {
        PV.preload('en');
        try { if (localStorage.getItem('bt_sync_on') === '1' || localStorage.getItem('bt_fr') === '1' || window.BT_FRENCH === true) PV.preload('fr'); } catch (e) { /* rien */ }
    });
})();
