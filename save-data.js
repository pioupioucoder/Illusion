// save-data.js – toute la sauvegarde du jeu, définie à UN seul endroit.
// À charger dans index.html, settings.html ET world_base.html (avant les autres scripts).
//
// UNE SEULE sauvegarde par navigateur (lmtd_save_v3, bt_journal, ...). Sans connexion, elle reste dans le navigateur.
// Tout le monde voit la connexion Google (SETTINGS), mais SEUL le compte admin peut synchroniser :
// ce sont les règles Firestore qui refusent les autres comptes.
//
// Une nouvelle donnée à sauvegarder ? Ajoute-la dans KEYS : export, import, reset et synchro la prennent en compte.
//
// NEIGE (Snow house) : pareil avec le préfixe « neige. » (neige.save, neige.accueil, neige.evelyn, neige.choices, neige.evelynpos, neige.lights, neige.doors...).
// LOOSER GIRL / FINALLY MINE : préfixe « looser-girl.finally-mine. » (.save = dernier état du jeu, .endings = fins vues).
// ETERNAL : préfixe « eternal. » (eternal.save = position, regard et temps du ciel).
// HOME (la maison de Zephyr) : préfixe « zephyr-memory-house. » (livre, mots de la boîte à musique).
// RÈGLE : chaque monde a SES clés, avec le nom du monde devant. Pour le Dreamcore, TOUTES les clés commencent par « dreamcore. »
// (dreamcore.save, dreamcore.last, dreamcore.cat, dreamcore.choices). Les réglages (volume, muet) sont communs à tous les mondes.

(function () {
    'use strict';

    // champ du fichier JSON  →  clé dans le navigateur (localStorage)
    const KEYS = {
        save:      'lmtd_save_v3',
        catMind:   'bt_cat_memory',      // mémoire et personnalité du chat (engine/cat-mind.js)
        lang:      'neige.lang',         // langue choisie au tout début (fr / en) : RESET DATA l'efface, le loader redemande alors EN ou FR (voix Piper seulement en français)
        volume:    'lmtd_volume',
        muted:     'lmtd_muted',
        chapters:  'lmtd_chapters_v1',
        endings:   'lmtd_endings_seen_v1',
        gameFlags: 'lmtd_gameFlags',
        player:    'bt_player_state',     // position du joueur dans le jeu 3D
        book:      'bt_journal',          // le livre du tiroir
        evelynBook: 'bt_evelyn_journal',  // le carnet intime d'Evelyn (journal.js, mêmes règles que le livre du tiroir)
        houseLights: 'bt_house_lights',   // interrupteurs de la maison d'Evelyn (therapist-house.js) : { pièce: allumée ? }
        housePos:  'bt_house_pos',        // où tu étais dans la maison d'Evelyn quand tu as quitté le jeu (therapist-house.js)
        houseDoors: 'bt_house_doors',     // portes, placard et tiroir de la maison d'Evelyn : { id: 1 = ouvert, 0 = fermé } (evelyn-house.js)
        evelynPos:  'bt_evelyn_pos',      // où Evelyn s'est arrêtée dans sa maison (elle reprend là, aucun point de départ imposé) (evelyn-house.js)
        // ── SNOW HOUSE (la neige) : TOUTES les clés commencent par « neige. » (code : world-neige/) ──
        neigeSave:    'neige.save',       // NEIGE : où tu es (lieu + position + regard) quand tu quittes le jeu
        neigeAccueil: 'neige.accueil',    // NEIGE : où en est l'accueil d'Evelyn : swing (balançoire) / accepted / done (remplace bt_evelyn_neige)
        neigeEvelyn:  'neige.evelyn',     // NEIGE : Evelyn (ce qu'elle sait de toi, ses humeurs, ses phrases déjà dites)
        neigeChoices: 'neige.choices',    // NEIGE : tes choix (portes ouvertes, réponses données, ce que tu as fait)
        neigeEvelynPos: 'neige.evelynpos', // NEIGE : où Evelyn s'est arrêtée dans sa maison (neige.js)
        neigeFree:    'neige.free',       // NEIGE : tu as déjà pris la balançoire (plus de quête ni de limite)
        neigeGun:     'neige.gun',        // NEIGE : le pistolet a été pris
        neigeLights:  'neige.lights',     // NEIGE : interrupteurs de la maison { pièce: allumée ? }
        neigeDoors:   'neige.doors',      // NEIGE : portes, placard et tiroir { id: 1 = ouvert, 0 = fermé }
        neigeDaylog:  'neige.daylog',     // NEIGE : le journal de la journée d'Evelyn
        neigePageDue: 'neige.pagedue',    // NEIGE : page du carnet à écrire
        neigeLastPage:'neige.lastpage',   // NEIGE : dernière page écrite
        neigePageRepair: 'neige.pagerepair', // NEIGE : réparation du carnet déjà faite
        neigeLastLines: 'neige.lastlines',// NEIGE : dernières répliques d'Evelyn (pour ne pas les répéter)
        // ── LOOSER GIRL > FINALLY MINE (world-looser-girl/finally-mine/) : TOUTES les clés commencent par « looser-girl.finally-mine. » ──
        looserFinallySave: 'looser-girl.finally-mine.save',  // FINALLY MINE : dernier état du jeu (position du joueur, d'Es, répliques/voix off déjà dites, porte, couteau, coups reçus, position de la musique)
        looserFinallyEnd:  'looser-girl.finally-mine.endings', // FINALLY MINE : nombre de fois où tu as fini la partie (victoire ou mort)
        // ── ETERNAL (world-eternal/) : TOUTES les clés commencent par « eternal. » ──
        eternalSave: 'eternal.save',     // ETERNAL : où tu es (position + regard) et le temps du ciel (jour, crépuscule, nuit)
        // ── LOOSER GIRL > HOME (la maison de Zephyr) : TOUTES les clés commencent par « zephyr-memory-house. » ──
        housePdfPage: 'zephyr-memory-house.pdf-page',   // HOME : page du livre du petit théâtre (lecteur de PDF)
        housePdfWord: 'zephyr-memory-house.pdf-word',   // HOME : mot où la lecture s'est arrêtée dans cette page
        houseWordsBag: 'zephyr-memory-house.words-bag', // HOME : mots de Zephyr pas encore sortis de la boîte à musique
        houseTv:       'zephyr-memory-house.tv',        // HOME : la télé de la chambre (world-looser-girl/home/objects/tv.js) : { isOn, volume, disk }
        houseComputer: 'zephyr-memory-house.computer',  // HOME : l'ordinateur (world-looser-girl/home/objects/computer.js) : compte YouTube, dernière vidéo, activités
        evelyn:    'bt_evelyn_memory',    // mémoire d'Evelyn (séances : therapist-memory.js + « mind » : avatar-mind.js)
        tv:        'bt_tv_state',         // la télé de la chambre (tv.js) : { isOn, volume, disk } = allumée ? + dernière disquette
        computer:  'bt_computer_state',   // l'ordinateur (computer.js) : compte YouTube, chaînes, dernière vidéo vue, activités récentes
        phones:    'bt_phones_v1',        // les téléphones (engine/phones.js) : contacts de chaque téléphone + journal d'appels
        messages:  'bt_society_msgs_v1',  // les SMS entre tous les personnages (engine/phones.js)
        blocks:    'bt_blocks_v1',        // qui a bloqué qui (engine/society.js)
        // ── ESCAPE GAME : UNE SEULE clé ; son contenu est géré par world-escape-game/save-data.js ──
        escapeGame: 'escape-game.save',
        dreamcore: 'dreamcore.save',       // DREAMCORE : où tu es exactement (dernier lieu + position + regard) : world-dreamcore/places/dreamcore.js
        dreamLast: 'dreamcore.last',       // DREAMCORE : le dernier rêve visité (world-dreamcore/places/dreamcore.js)
        dreamcoreCat: 'dreamcore.cat',     // DREAMCORE : le chat gardien (visites, phrases déjà dites) : world-dreamcore/engine/guardian-cat.js
        dreamcoreChoices: 'dreamcore.choices', // DREAMCORE : tes choix (lieux découverts, portes ouvertes, ce que tu as fait) : world-dreamcore/places/dreamcore.js
        society:   'bt_society_v1'        // où SONT les personnages (Evelyn, Oliver...), ce qu'ils connaissent, leurs contacts : engine/world-registry.js. Evelyn reprend là où elle était.
    };

    // valeurs écrites dans l'export quand il n'y a encore rien
    const EXPORT_DEFAULTS = { volume: '0.7', muted: '0', chapters: '[]', endings: '[]', gameFlags: '{}' };

    // Le volume et le mode muet ne sont pas de la progression : jamais envoyés dans le cloud
    const PREFS = { volume: true, muted: true };
    const PROGRESS = Object.keys(KEYS).filter(function (f) { return !PREFS[f]; });

    // ─── Accès direct au stockage  ────────────────
    const proto = Storage.prototype;
    const origGet = proto.getItem;
    const origSet = proto.setItem;
    const origRemove = proto.removeItem;

    const rawGet = function (k) { return origGet.call(localStorage, k); };
    const rawSet = function (k, v) { origSet.call(localStorage, k, v); };
    const rawRemove = function (k) { origRemove.call(localStorage, k); };

    function parse(str) {
        try { return JSON.parse(str); } catch (e) { return undefined; }
    }

    // Vérifications minimales pour ne jamais écrire un contenu cassé
    const VALID = {
        player: function (o) { return !!(o && typeof o === 'object' && o.worlds); },
        neigeSave:    function (o) { return !!(o && typeof o === 'object' && !Array.isArray(o)); },
        neigeEvelyn:  function (o) { return !!(o && typeof o === 'object' && !Array.isArray(o)); },
        neigeChoices: function (o) { return !!(o && typeof o === 'object' && !Array.isArray(o)); },
        neigeEvelynPos: function (o) { return !!(o && typeof o === 'object' && !Array.isArray(o)); },
        neigeLights:  function (o) { return !!(o && typeof o === 'object' && !Array.isArray(o)); },
        neigeDoors:   function (o) { return !!(o && typeof o === 'object' && !Array.isArray(o)); },
        houseTv:       function (o) { return !!(o && typeof o === 'object' && !Array.isArray(o)); },
        houseComputer: function (o) { return !!(o && typeof o === 'object' && !Array.isArray(o) && o.v); },
        escapeGame:       function (o) { return !!(o && typeof o === 'object' && !Array.isArray(o)); },
        eternalSave:      function (o) { return !!(o && typeof o === 'object' && !Array.isArray(o)); },
        dreamcore:        function (o) { return !!(o && typeof o === 'object' && !Array.isArray(o)); },
        dreamcoreCat:     function (o) { return !!(o && typeof o === 'object' && !Array.isArray(o)); },
        dreamcoreChoices: function (o) { return !!(o && typeof o === 'object' && !Array.isArray(o)); },
        book:   function (o) { return !!(o && Array.isArray(o.pages)); },
        evelynBook:  function (o) { return !!(o && Array.isArray(o.pages)); },
        houseLights: function (o) { return !!(o && typeof o === 'object' && !Array.isArray(o)); },
        housePos:    function (o) { return !!(o && typeof o === 'object' && !Array.isArray(o)); },
        houseDoors:  function (o) { return !!(o && typeof o === 'object' && !Array.isArray(o)); },
        evelynPos:   function (o) { return !!(o && typeof o === 'object' && !Array.isArray(o)); },
        society:     function (o) { return !!(o && typeof o === 'object' && o.actors && typeof o.actors === 'object'); },
        evelyn: function (o) { return !!(o && typeof o === 'object' && !Array.isArray(o) && o.v); },
        tv:     function (o) { return !!(o && typeof o === 'object' && !Array.isArray(o)); },
        computer: function (o) { return !!(o && typeof o === 'object' && !Array.isArray(o) && o.v); }
    };

    // Connecté : toute écriture de progression (sauf la simple position) planifie un envoi dans le cloud
    const FIELD_OF = {};
    Object.keys(KEYS).forEach(function (f) { if (!PREFS[f]) FIELD_OF[KEYS[f]] = f; });

    proto.setItem = function (k, v) {
        const result = origSet.call(this, k, v);
        const field = this === localStorage ? FIELD_OF[k] : undefined;
        if (field && field !== 'player' && field !== 'dreamcore' && field !== 'dreamLast' && field !== 'neigeSave' && field !== 'neigeEvelynPos' && field !== 'looserFinallySave' && field !== 'eternalSave' && field !== 'housePdfPage' && field !== 'housePdfWord') scheduleSync();
        return result;
    };

    // ─── Lire / écrire la progression ───────────────────────────────
    function snapshot() {
        const snap = {};
        PROGRESS.forEach(function (f) { snap[f] = rawGet(KEYS[f]) || ''; });
        return snap;
    }

    function writeProgress(data) {
        PROGRESS.forEach(function (f) {
            const v = data ? data[f] : undefined;
            const ok = typeof v === 'string' && v !== '' && (!VALID[f] || VALID[f](parse(v)));
            if (ok) rawSet(KEYS[f], v);
            else rawRemove(KEYS[f]);          // rien (ou invalide) : on repart de zéro
        });
    }

    function hasProgressIn(d) {
        d = d || {};
        const filled = function (str) {
            const v = parse(str);
            if (Array.isArray(v)) return v.length > 0;
            return !!(v && typeof v === 'object' && Object.keys(v).length);
        };
        if (d.save || d.player) return true;
        if (d.neigeSave || d.neigeChoices || d.neigeAccueil || d.neigeEvelyn) return true;      // une partie de la neige compte aussi comme une progression
        if (d.escapeGame) return true;
        if (d.eternalSave || d.housePdfPage || d.houseTv || d.houseComputer) return true;   // une partie d'Eternal compte aussi comme une progression (export, reset)
        if (d.looserFinallySave || d.looserFinallyEnd) return true;   // une partie de Looser Girl > Finally mine compte aussi (cloud, export, reset)
        if (d.dreamcore || d.dreamcoreChoices) return true;     // une partie de Dreamcore compte comme une progression (cloud, export, reset)
        const ev = parse(d.evelyn);
        if (ev && ev.sessions > 0) return true;          // Evelyn a déjà reçu le joueur
        // Evelyn a déjà noté ou échangé quelque chose (avatar-mind.js)
        if (['evelyn'].some(function (f) {
            const o = parse(d[f]), mi = o && o.mind;
            return !!(mi && ((mi.notes && mi.notes.length) || (mi.people && Object.keys(mi.people).length)));
        })) return true;
        if (filled(d.chapters) || filled(d.endings) || filled(d.gameFlags)) return true;
        const eb = parse(d.evelynBook);
        if (eb && Array.isArray(eb.pages) && eb.pages.some(function (t) { return String(t).trim() !== ''; })) return true;
        const book = parse(d.book);
        return !!(book && Array.isArray(book.pages) && book.pages.some(function (t) { return String(t).trim() !== ''; }));
    }

    function hasProgress() {
        return hasProgressIn(snapshot());
    }

    // ─── Ancienne sauvegarde « admin » (l'œil) : elle devient LA sauvegarde, une seule fois ───
    // Rien n'est perdu : la partie joueur remplacée est gardée sous « ..._backup_player », les clés « _admin » restent.
    (function mergeOldAdmin() {
        if (rawGet('bt_single_save') === '1') return;
        try {
            const admin = {};
            PROGRESS.forEach(function (f) { admin[f] = rawGet(KEYS[f] + '_admin') || ''; });
            if (hasProgressIn(admin)) {
                const player = snapshot();
                PROGRESS.forEach(function (f) { if (player[f]) rawSet(KEYS[f] + '_backup_player', player[f]); });
                writeProgress(admin);
            }
            rawRemove('bt_active_profile');
            rawSet('bt_single_save', '1');
        } catch (e) { console.warn('save-data: reprise de l\'ancienne sauvegarde impossible', e); }
    })();

    // ─── Neige : les anciennes clés bt_* deviennent neige.* (une seule fois ; les anciennes restent, rien n'est perdu) ───
    (function migrateNeige() {
        const OLD = { neigeSave: 'bt_house_pos', neigeAccueil: 'bt_evelyn_neige', neigeEvelynPos: 'bt_evelyn_pos', neigeFree: 'bt_evelyn_free', neigeGun: 'bt_evelyn_gun',
            neigeLights: 'bt_house_lights', neigeDoors: 'bt_house_doors', neigeDaylog: 'bt_evelyn_daylog', neigePageDue: 'bt_evelyn_page_due',
            neigeLastPage: 'bt_evelyn_lastpage', neigePageRepair: 'bt_evelyn_page_repair', neigeLastLines: 'bt_evelyn_lastlines' };
        try {
            Object.keys(OLD).forEach(function (f) {
                const old = rawGet(OLD[f]);
                if (old && !rawGet(KEYS[f])) rawSet(KEYS[f], old);
            });
        } catch (e) { console.warn('save-data: reprise des anciennes clés de la neige impossible', e); }
    })();

    // ─── Home : les anciennes clés deviennent zephyr-memory-house.* (une seule fois ; les anciennes restent, rien n'est perdu) ───
    (function migrateHome() {
        const OLD = { housePdfPage: 'memory-pdf-page', housePdfWord: 'memory-pdf-word', houseWordsBag: 'illusion-zephyr-words-bag-v1', houseTv: 'bt_tv_state', houseComputer: 'bt_computer_state' };
        try {
            Object.keys(OLD).forEach(function (f) {
                const old = rawGet(OLD[f]);
                if (old && !rawGet(KEYS[f])) rawSet(KEYS[f], old);
            });
        } catch (e) { console.warn('save-data: reprise des anciennes clés de Home impossible', e); }
    })();

    // ─── Export / import ────────────────────────────────────────────
    function collect() {
        const data = { exportedAt: Date.now() };
        Object.keys(KEYS).forEach(function (field) {
            const v = rawGet(KEYS[field]);
            data[field] = v ? v : (EXPORT_DEFAULTS[field] !== undefined ? EXPORT_DEFAULTS[field] : '');
        });
        return data;
    }

    function apply(data) {
        Object.keys(KEYS).forEach(function (field) {
            if (!PREFS[field]) return;
            const v = data[field];
            if (v !== undefined && v !== null) rawSet(KEYS[field], String(v));
        });
        writeProgress(data);
        if (rawGet(SYNC_ON_KEY) === '1') rawSet(SYNC_DIRTY_KEY, '1');   // envoyé au prochain chargement
    }

    // RESET DATA : efface la partie de CE navigateur et le déconnecte. La sauvegarde cloud n'est pas touchée.
    async function reset() {
        await syncSignOut();
        writeProgress(null);
    }

    // ─── Synchronisation automatique (compte Google via Firebase, gratuit) ───
    // Colle ici la config de ton projet Firebase (ces valeurs ne sont PAS secrètes : la sécurité vient
    // des règles Firestore : seul le compte Google admin peut lire et écrire adminSave).
 const FIREBASE_CONFIG = {
    apiKey: 'AIzaSyCDF19H621_R0mJcYWAbHfGVADqUPQTb68',
    authDomain: 'badtherapist-7bc8a.firebaseapp.com',
    projectId: 'badtherapist-7bc8a',
    appId: '1:986871133548:web:8584ac9d59411d00d72f49'
};
    const FB_VERSION = '10.14.1';
    const FB_COLLECTION = 'adminSave';          // meta + un document par morceau de champ
    const SYNC_UID_KEY = 'bt_sync_uid';         // compte auquel correspond SYNC_REV_KEY
    const CHUNK_SIZE = 700000;                  // un document Firestore est limité à ~1 Mo : on découpe
    const SYNC_ON_KEY = 'bt_sync_on';           // '1' = ce navigateur est connecté à la synchro
    const SYNC_REV_KEY = 'bt_sync_rev';         // dernière version du cloud vue par CE navigateur
    const SYNC_DIRTY_KEY = 'bt_sync_dirty';     // '1' = changements locaux pas encore envoyés
    const SYNC_DELAY = 5000;                    // délai avant envoi automatique (ms)
    const lastPushed = {};                      // champ -> dernière valeur connue du cloud
    let fbPromise = null;
    let syncTimer = null;
    let syncBusy = false;

    function syncAvailable() {
        return !!(FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId && FIREBASE_CONFIG.appId);
    }

    function syncIsDirty() { return rawGet(SYNC_DIRTY_KEY) === '1'; }

    // Firebase est chargé à la demande (rien n'est téléchargé pour un joueur normal)
    function loadFirebase() {
        if (!fbPromise) {
            const base = 'https://www.gstatic.com/firebasejs/' + FB_VERSION + '/';
            fbPromise = Promise.all([
                import(base + 'firebase-app.js'),
                import(base + 'firebase-auth.js'),
                import(base + 'firebase-firestore.js')
            ]).then(function (m) {
                const app = m[0].initializeApp(FIREBASE_CONFIG);
                return { auth: m[1].getAuth(app), a: m[1], db: m[2].getFirestore(app), f: m[2] };
            });
            fbPromise.catch(function () { fbPromise = null; });
        }
        return fbPromise;
    }

    async function currentUser() {
        const fb = await loadFirebase();
        await fb.auth.authStateReady();
        if (fb.auth.currentUser) rawSet(SYNC_ON_KEY, '1');
        return fb.auth.currentUser;
    }

    function errCode(e) { return (e && (e.code || e.message)) || 'error'; }

    // { available, user: email | null, denied: true si ce n'est pas le compte admin }
    async function syncStatus() {
        if (!syncAvailable()) return { available: false, user: null };
        try {
            const user = await currentUser();
            if (!user) return { available: true, user: null };
            const email = user.email || 'Google account';
            try {
                await readMeta(await loadFirebase());
            } catch (e) {
                if (errCode(e) !== 'permission-denied') throw e;
                rawRemove(SYNC_ON_KEY);             // pas le compte admin : aucune synchro
                rawRemove(SYNC_DIRTY_KEY);
                return { available: true, user: email, denied: true };
            }
            return { available: true, user: email };
        } catch (e) {
            return { available: true, user: null, error: errCode(e) };
        }
    }

    async function syncSignIn() {
        if (!syncAvailable()) return { ok: false, error: 'not-configured' };
        try {
            const fb = await loadFirebase();
            const provider = new fb.a.GoogleAuthProvider();
            try {
                await fb.a.signInWithPopup(fb.auth, provider);
            } catch (e) {
                const c = errCode(e);
                if (c === 'auth/popup-blocked' || c === 'auth/operation-not-supported-in-this-environment') {
                    await fb.a.signInWithRedirect(fb.auth, provider);   // téléphone : la page est quittée puis revient
                    return { ok: true, redirect: true };
                }
                throw e;
            }
            rawSet(SYNC_ON_KEY, '1');
            return { ok: true };
        } catch (e) {
            return { ok: false, error: errCode(e) };
        }
    }

    async function syncSignOut() {
        try {
            const fb = await loadFirebase();
            await fb.a.signOut(fb.auth);
        } catch (e) { /* on déconnecte quand même localement */ }
        [SYNC_ON_KEY, SYNC_REV_KEY, SYNC_DIRTY_KEY, SYNC_UID_KEY].forEach(rawRemove);
    }

    function blobToBase64(blob) {
        return new Promise(function (resolve, reject) {
            const reader = new FileReader();
            reader.onload = function () { resolve(String(reader.result).split(',')[1] || ''); };
            reader.onerror = reject;
            reader.readAsDataURL(blob);
        });
    }

    function pack(str) {
        const stream = new Blob([str]).stream().pipeThrough(new CompressionStream('gzip'));
        return new Response(stream).blob().then(blobToBase64);
    }

    function unpack(b64) {
        const bin = atob(String(b64).trim());
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
        return new Response(stream).text();
    }

    function scheduleSync() {
        if (!syncAvailable() || rawGet(SYNC_ON_KEY) !== '1') return;
        rawSet(SYNC_DIRTY_KEY, '1');
        clearTimeout(syncTimer);
        syncTimer = setTimeout(function () { syncPush().catch(function () {}); }, SYNC_DELAY);
    }

    function saveDoc(fb, name) {
        return fb.f.doc(fb.db, FB_COLLECTION, name);
    }

    async function readMeta(fb) {
        const snap = await fb.f.getDoc(saveDoc(fb, 'meta'));
        return snap.exists() ? snap.data() : null;
    }

    // La version vue par ce navigateur n'a de sens que pour le même compte
    function seenRev(user) {
        const uid = rawGet(SYNC_UID_KEY);
        return uid && uid !== user.uid ? null : rawGet(SYNC_REV_KEY);
    }

    // Envoie la sauvegarde vers le cloud.
    // Résultat : { ok:true } | { ok:false, conflict:true } | { ok:false, error:'...' }
    // force = true : écrase le cloud sans vérifier (après confirmation)
    async function syncPush(force) {
        if (!syncAvailable()) return { ok: false, error: 'not-configured' };
        if (syncBusy) return { ok: false, error: 'busy' };
        syncBusy = true;
        try {
            const user = await currentUser();
            if (!user) return { ok: false, error: 'signed-out' };

            const snap = snapshot();
            if (!hasProgressIn(snap)) return { ok: true, nothing: true };   // jamais écraser le cloud avec du vide

            const fb = await loadFirebase();
            const f = fb.f;
            const meta = await readMeta(fb);
            const rev = seenRev(user);
            if (!force && meta && String(meta.rev) !== rev) return { ok: false, conflict: true };

            const inSync = !!meta && String(meta.rev) === rev;
            const chunks = Object.assign({}, meta && meta.chunks);

            for (const field of PROGRESS) {
                const v = snap[field];
                if (inSync && lastPushed[field] === v) continue;            // inchangé depuis le dernier envoi
                const oldCount = chunks[field] || 0;
                const packed = v === '' ? '' : await pack(v);
                const count = packed === '' ? 0 : Math.ceil(packed.length / CHUNK_SIZE);
                for (let i = 0; i < count; i++) {
                    await f.setDoc(saveDoc(fb, field + '__' + i),
                        { d: packed.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE) });
                }
                for (let i = count; i < oldCount; i++) {
                    await f.deleteDoc(saveDoc(fb, field + '__' + i));
                }
                chunks[field] = count;
            }

            const newRev = String(Date.now());
            await f.setDoc(saveDoc(fb, 'meta'), { rev: newRev, chunks: chunks });    // en dernier : les autres appareils ne voient la nouvelle version qu'une fois tout écrit

            PROGRESS.forEach(function (field) { lastPushed[field] = snap[field]; });
            rawSet(SYNC_REV_KEY, newRev);
            rawSet(SYNC_UID_KEY, user.uid);
            rawRemove(SYNC_DIRTY_KEY);
            return { ok: true };
        } catch (e) {
            return { ok: false, error: errCode(e) };
        } finally {
            syncBusy = false;
        }
    }

    // Télécharge le cloud dans ce navigateur (écrase la progression locale).
    // onlyIfClean = true : abandonne si le jeu a écrit quelque chose entre-temps.
    // Résultat : { ok:true, empty? } | { ok:false, error:'...' }
    async function syncPull(onlyIfClean) {
        if (!syncAvailable()) return { ok: false, error: 'not-configured' };
        try {
            const user = await currentUser();
            if (!user) return { ok: false, error: 'signed-out' };

            const fb = await loadFirebase();
            const f = fb.f;
            const meta = await readMeta(fb);
            if (!meta) return { ok: true, empty: true };

            const data = {};
            let found = 0;
            for (const field of PROGRESS) {
                const count = (meta.chunks && meta.chunks[field]) || 0;
                if (!count) continue;
                let packed = '';
                for (let i = 0; i < count; i++) {
                    const part = await f.getDoc(saveDoc(fb, field + '__' + i));
                    if (!part.exists()) throw new Error('missing-chunk');
                    packed += part.data().d;
                }
                data[field] = await unpack(packed);
                found++;
            }
            if (!found) return { ok: true, empty: true };    // cloud vide : on ne touche à rien en local
            if (onlyIfClean && syncIsDirty()) return { ok: false, error: 'dirty' };

            writeProgress(data);
            PROGRESS.forEach(function (field) { lastPushed[field] = data[field] || ''; });
            rawSet(SYNC_REV_KEY, String(meta.rev));
            rawSet(SYNC_UID_KEY, user.uid);
            rawRemove(SYNC_DIRTY_KEY);
            return { ok: true };
        } catch (e) {
            return { ok: false, error: errCode(e) };
        }
    }

    // À l'ouverture d'une page connectée : si un autre appareil a synchronisé du neuf, on le récupère
    // tout seul (puis la page se recharge une fois). Jamais si ce navigateur a des changements non envoyés,
    // ni s'il n'a encore jamais été synchronisé (la 1re synchro se fait à la main dans SETTINGS).
    async function autoPull() {
        if (!syncAvailable() || rawGet(SYNC_ON_KEY) !== '1') return;
        if (syncIsDirty() || rawGet(SYNC_REV_KEY) === null) return;
        if (sessionStorage.getItem('bt_sync_reloaded') === '1') { sessionStorage.removeItem('bt_sync_reloaded'); return; }

        const user = await currentUser();
        if (!user) return;
        const fb = await loadFirebase();
        const meta = await readMeta(fb);
        if (!meta || String(meta.rev) === seenRev(user)) return;

        const res = await syncPull(true);
        if (res.ok && !res.empty) {
            sessionStorage.setItem('bt_sync_reloaded', '1');
            location.reload();
        }
    }
    autoPull().catch(function () {});

    // Envoi de dernière minute quand on quitte la page (au mieux : les envois sont déjà faits après 5 s)
    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden' && syncIsDirty() && rawGet(SYNC_ON_KEY) === '1') {
            clearTimeout(syncTimer);
            syncPush().catch(function () {});
        }
    });

    if (syncIsDirty()) scheduleSync();     // changements restés en attente (import, page fermée trop vite)

    window.IllusionSave = {
        firebase: async function () { return { fb: await loadFirebase(), user: await currentUser() }; },   // boîte aux lettres d'Evelyn
        syncAvailable: syncAvailable,
        syncStatus: syncStatus,
        syncSignIn: syncSignIn,
        syncSignOut: syncSignOut,
        syncIsDirty: syncIsDirty,
        syncPush: syncPush,
        syncPull: syncPull,
        KEYS: KEYS,
        collect: collect,
        apply: apply,
        hasProgress: hasProgress,
        reset: reset
    };
})();
