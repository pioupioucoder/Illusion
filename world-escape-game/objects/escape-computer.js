import * as THREE from 'three';
import { buildIntro } from '../places/escape-game-day1.js';

// ╔══════════════════════════════════════════════════════════════════════╗
// ║  READ THIS FIRST — LANGUAGE RULE — NEVER FORGET                      ║
// ║                                                                      ║
// ║  EVERY TEXT THE PLAYER CAN SEE MUST BE IN ENGLISH.                   ║
// ║  Screen text, buttons, labels, error messages, terminal output,      ║
// ║  posters, HUD... NO FRENCH inside the game, ever.                    ║
// ║  (The user talks to the AI in French, but her GAME is in English.)   ║
// ║                                                                      ║
// ║  Also keep on-screen text SHORT. No hints, no tutorials, no help     ║
// ║  panels she did not ask for. The only HUD element is the ✕.       ║
// ╚══════════════════════════════════════════════════════════════════════╝
//
// world-escape-game/objects/escape-computer.js : l'ordinateur de l'escape game (fichier indépendant).
// Écran CRT + clavier + souris sur une table vintage. YouTube : mêmes chaînes, date de publication.
// Tout son état est rangé dans la sauvegarde de l'escape game : EscapeSave -> 'computer'.

// ─── SETTINGS ────────────────────────────────────────────────
const SEAT_X = 6.56;
const SEAT_Z = 6.39;
const WALL_X = 8;
const DESK_W = 1.4, DESK_D = 0.95;            // table
const DESK_K = 1.25;                            // échelle (dessus à 0,95 m)
const SCR_W = 0.64, SCR_H = 0.36;              // 16:9 picture inside a chunky CRT case
const W = 1280, H = 720;                        // screen canvas
const SAVE_KEY = 'computer';                     // clé dans la sauvegarde de l'escape game
const YT_PROXY_URL = 'https://bt-youtube.kristenanjavidy.workers.dev';   // le même que dans home.js
const YT_CHANNELS_DEFAULT = ['@call-me-zephyr', '@soukokudarling'];
const YT_PLAYLIST_DEFAULT = '';                    // onglet Playlist retiré : vide = la playlist n'est même pas chargée
const YT_REFRESH_MS = 3 * 60 * 1000;            // feed refresh while the game is open
const YT_PER_CHANNEL = 50;                      // latest uploads fetched per channel at each refresh (older ones: Load more)
const SHOW_FIRST = 2, SHOW_STEP = 4;             // a list shows 2 items; "Show more" adds 4, "Show less" goes back to 2
const SHORT_MAX_SEC = 180;                      // <= 3 min counts as a short (approximate)
const TERM_GREEN = '#33ff66';
const WIN_USER = 'Evelyn';
const UI = '"Segoe UI", Roboto, Arial, sans-serif';
const MONO = 'Consolas, "Lucida Console", "Courier New", monospace';

function srgb(t) {
    if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
    else if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
}
function canvasTex(w, h, fn) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    fn(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    srgb(t);
    return t;
}

export function buildEscapeComputer(scene, o) {
    o = o || {};
    const camera = o.camera;
    const intro = buildIntro(scene, camera);        // scène du début (Luna)
    const canvas = o.canvas;
    const seatX = o.seatX != null ? o.seatX : SEAT_X;
    const seatZ = o.seatZ != null ? o.seatZ : SEAT_Z;
    const wallX = o.wallX != null ? o.wallX : WALL_X;
    const eyeH = o.eyeHeight || 1.7;
    const YT_PROXY = YT_PROXY_URL;   // même worker que la maison (home.js)
    const YT_CHANNELS = o.youtubeChannels || YT_CHANNELS_DEFAULT;
    const YT_PLAYLIST = o.youtubePlaylist != null ? o.youtubePlaylist : YT_PLAYLIST_DEFAULT;
    const deskCx = wallX - (DESK_D / 2 + 0.01) * DESK_K;
    const seatOff = deskCx - seatX;

    // ═════════ 3D: VINTAGE WRITING DESK + CRT PC + LEATHER CHAIR ═════════
    // Everything physical lives in this one block. The screen canvas (scr / ctx / tex / screenMesh)
    // is what the rest of the file draws on, so it is created here and nothing else changes.
    const built = (function() {
        const lam = function(c) { return new THREE.MeshLambertMaterial({ color: c }); };
        const basic = function(c) { return new THREE.MeshBasicMaterial({ color: c }); };
        const rnd = Math.random;

        const woodTex = canvasTex(512, 256, function(g, w, h) {
            g.fillStyle = '#4a2a1c'; g.fillRect(0, 0, w, h);
            for (let i = 0; i < h; i += 2) {
                g.fillStyle = 'hsl(' + (12 + rnd() * 8) + ',' + (38 + rnd() * 14) + '%,' + (14 + rnd() * 11) + '%)';
                g.fillRect(0, i, w, 1 + rnd() * 2.5);
            }
        });
        const mWood = new THREE.MeshLambertMaterial({ map: woodTex, color: 0xd2ad88 });
        const mWoodD = lam(0x2a160d), mBeige = lam(0xbcab82), mBeigeD = lam(0x9a8a64);
        const mDark = lam(0x0e0d0c), mIron = lam(0x24272b);

        function shadowOn(r, on) { r.castShadow = on; r.receiveShadow = true; return r; }
        function mesh(parent, geo, m, x, y, z, sh) { const r = new THREE.Mesh(geo, m); r.position.set(x, y, z); shadowOn(r, sh !== false); parent.add(r); return r; }
        function bx(parent, w, h, d, m, x, y, z) { return mesh(parent, new THREE.BoxGeometry(w, h, d), m, x, y, z, w * h * d > 0.0012); }
        function cyl(parent, rt, rb, h, m, x, y, z, seg) { return mesh(parent, new THREE.CylinderGeometry(rt, rb, h, seg || 16), m, x, y, z, h * rb > 0.004); }
        function ball(parent, r, m, x, y, z) { return mesh(parent, new THREE.SphereGeometry(r, 12, 9), m, x, y, z, false); }
        function tube(parent, pts, r, m, seg) {
            const c = new THREE.CatmullRomCurve3(pts);
            return mesh(parent, new THREE.TubeGeometry(c, seg || 40, r, 6, false), m, 0, 0, 0, false);
        }

        // Local frame: +z = toward the room (player), -z = the wall, +x = world +z
        const group = new THREE.Group();
        group.position.set(deskCx, 0, seatZ);
        group.rotation.y = -Math.PI / 2;
        scene.add(group);
        const rig = new THREE.Group();
        rig.scale.setScalar(DESK_K);
        group.add(rig);
        const TOP = 0.76;                                 // dessus de la table

        // ---------- table vintage ----------
        bx(rig, 1.40, 0.05, 0.86, mWood, 0, 0.735, 0);
        [-1, 1].forEach(function(s) {
            bx(rig, 1.24, 0.08, 0.025, mWoodD, 0, 0.67, s * 0.36);
            bx(rig, 0.025, 0.08, 0.70, mWoodD, s * 0.62, 0.67, 0);
            [-1, 1].forEach(function(t) {
                cyl(rig, 0.035, 0.02, 0.63, mWoodD, s * 0.62, 0.315, t * 0.36, 12);
                ball(rig, 0.045, mWoodD, s * 0.62, 0.58, t * 0.36);
            });
        });

        // ---------- keyboard + ball mouse ----------
        const kbTex = canvasTex(512, 170, function(g, w, h) {
            g.fillStyle = '#a99a72'; g.fillRect(0, 0, w, h);
            for (let r = 0; r < 4; r++) for (let k = 0; k < 14; k++) {
                const x = 8 + k * 35.5, y = 8 + r * 31;
                g.fillStyle = rnd() < 0.15 ? '#bdae85' : '#d6c9a2'; g.fillRect(x, y, 31, 27);
                g.strokeStyle = '#8b7d58'; g.lineWidth = 2; g.strokeRect(x, y, 31, 27);
                g.fillStyle = '#4b4331'; g.fillRect(x + 11, y + 10, 9, 3);
            }
            g.fillStyle = '#d6c9a2'; g.fillRect(110, 132, 250, 27); g.strokeStyle = '#8b7d58'; g.strokeRect(110, 132, 250, 27);
        });
        const kbM = new THREE.MeshLambertMaterial({ map: kbTex, emissive: 0x1a140c });
        const kb = mesh(rig, new THREE.BoxGeometry(0.46, 0.028, 0.17), [mBeige, mBeige, kbM, mBeige, mBeige, mBeige], -0.02, TOP + 0.017, 0.31);
        kb.rotation.set(0.05, 0.04, 0);
        bx(rig, 0.06, 0.026, 0.095, mBeige, 0.38, TOP + 0.016, 0.30);
        bx(rig, 0.003, 0.002, 0.03, mBeigeD, 0.38, TOP + 0.031, 0.285);
        tube(rig, [new THREE.Vector3(0.38, TOP + 0.02, 0.255), new THREE.Vector3(0.36, TOP + 0.01, 0.16), new THREE.Vector3(0.22, TOP + 0.01, -0.08), new THREE.Vector3(0.12, TOP + 0.01, -0.30)], 0.0035, mBeigeD, 24);

        // ---------- CRT monitor ----------
        const mon = new THREE.Group(); mon.position.set(0, TOP + 0.34, 0.05); rig.add(mon);
        const hg = new THREE.CylinderGeometry(0.30, 0.594, 0.42, 4, 1, true); hg.rotateY(Math.PI / 4); hg.rotateX(-Math.PI / 2); hg.scale(1, 0.74, 1);
        mesh(mon, hg, mBeige, 0, 0, -0.17);
        bx(mon, 0.84, 0.13, 0.08, mBeige, 0, 0.245, 0);
        bx(mon, 0.84, 0.13, 0.08, mBeige, 0, -0.245, 0);
        bx(mon, 0.10, 0.37, 0.08, mBeige, -0.37, 0, 0);
        bx(mon, 0.10, 0.37, 0.08, mBeige, 0.37, 0, 0);
        bx(mon, 0.43, 0.32, 0.012, mBeigeD, 0, 0, -0.382);
        bx(mon, 0.66, 0.38, 0.02, mDark, 0, 0, -0.027);
        [-0.19, 0.19].forEach(function(s) { bx(mon, 0.66, 0.012, 0.03, mBeigeD, 0, s, 0.025); });
        cyl(mon, 0.016, 0.016, 0.02, mIron, 0.31, -0.255, 0.04, 14).rotation.x = Math.PI / 2;
        cyl(mon, 0.016, 0.016, 0.02, mIron, 0.26, -0.255, 0.04, 14).rotation.x = Math.PI / 2;
        bx(mon, 0.05, 0.012, 0.004, mDark, -0.30, -0.255, 0.041);
        bx(mon, 0.008, 0.008, 0.004, basic(0x66ff88), -0.23, -0.255, 0.041);
        cyl(rig, 0.20, 0.22, 0.025, mBeigeD, 0, TOP + 0.0125, 0.0, 24).scale.set(1, 1, 0.8);
        cyl(rig, 0.07, 0.09, 0.04, mBeigeD, 0, TOP + 0.045, 0.0, 16);
        // screen canvas (the rest of the file draws on `scr` / `ctx` / `tex`)
        const scr = document.createElement('canvas');
        scr.width = W; scr.height = H;
        const ctx = scr.getContext('2d');
        const tex = new THREE.CanvasTexture(scr);
        srgb(tex);
        const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(SCR_W, SCR_H), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
        screenMesh.position.set(0, 0, 0.0); mon.add(screenMesh);
        const scanTex = canvasTex(4, 4, function(g) { g.clearRect(0, 0, 4, 4); g.fillStyle = 'rgba(0,0,0,0.20)'; g.fillRect(0, 2, 4, 2); });
        scanTex.wrapS = scanTex.wrapT = THREE.RepeatWrapping; scanTex.repeat.set(1, 90);
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(SCR_W, SCR_H), new THREE.MeshBasicMaterial({ map: scanTex, transparent: true, depthWrite: false }));
        glass.position.set(0, 0, 0.002); mon.add(glass);

        // Screen glow (faint phosphor green-blue)
        const glow = new THREE.PointLight(0x8fd0c0, 0.45, 3.2, 2);
        glow.position.set(0, 1.05, 0.55);
        rig.add(glow);
        group.updateMatrixWorld(true);

        return { group: group, scr: scr, ctx: ctx, tex: tex, screenMesh: screenMesh, glow: glow };
    })();
    const group = built.group, scr = built.scr, ctx = built.ctx, tex = built.tex, screenMesh = built.screenMesh;
    const glow = built.glow;

    if (o.physics) {
        o.physics.add({ x0: wallX - DESK_D * DESK_K - 0.02, x1: wallX, z0: seatZ - DESK_W * DESK_K / 2 - 0.03, z1: seatZ + DESK_W * DESK_K / 2 + 0.03, level: o.level });
    }

    // ═════════ SAUVEGARDE : dans 'escape-game.save' (RESET / export / synchro avec l'escape game) ═════════
    function loadState() {
        const s = window.EscapeSave && window.EscapeSave.get(SAVE_KEY, null);
        if (s && typeof s === 'object' && s.v) return s;
        return { v: 1, account: null, channels: [], known: [], seen: [], lastVideo: null, activity: [] };
    }
    const st = loadState();
    ['channels', 'known', 'seen', 'activity'].forEach(function(k) { if (!Array.isArray(st[k])) st[k] = []; });
    function saveState() { if (window.EscapeSave) window.EscapeSave.set(SAVE_KEY, st); }
    let seenSet = new Set(st.seen);

    const yt = {
        account: st.account && st.account.name ? st.account : { name: 'User', email: '', subs: [] },
        page: 'shorts', menu: false, error: '', busy: false,
        videos: [], playlist: [], chNext: {}, plNext: undefined, moreBusy: false, shown: {}, loading: false, err: '', plErr: '', lastFetch: 0,
        scroll: 0, maxScroll: 0, filter: null, watch: null, fresh: {}, toast: null
    };
    // ═════════ ACTIVITY MEMORY (shown on the desktop, even when nobody sits) ═════════
    function logAct(text, windowMs) {
        const now = Date.now(), last = st.activity[0];
        if (last && last.x === text && now - last.t < (windowMs || 30000)) return;
        st.activity.unshift({ t: now, x: String(text).slice(0, 80) });
        if (st.activity.length > 40) st.activity.length = 40;
        saveState(); dirty = true;
    }
    function ago(t) {
        const s = Math.max(0, (Date.now() - t) / 1000);
        if (s < 60) return 'Just now';
        const m = s / 60; if (m < 60) return Math.floor(m) + ' min ago';
        const h = m / 60; if (h < 24) return Math.floor(h) + ' h ago';
        const d = Math.floor(h / 24); return d === 1 ? 'Yesterday' : d + ' days ago';
    }
    function ytAgo(t) {
        if (!t) return '';
        const s = Math.max(0, (Date.now() - t) / 1000);
        const units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
        for (let i = 0; i < units.length; i++) {
            const n = Math.floor(s / units[i][1]);
            if (n >= 1) return n + ' ' + units[i][0] + (n > 1 ? 's' : '') + ' ago';
        }
        return 'just now';
    }
    // Activité de la pièce : la porte
    let lastDoor = null, pollT = 0;
    function pollWorld() {
        const door = !!(window.EscapeSave && window.EscapeSave.flag('doorOpen'));
        if (lastDoor !== null && door !== lastDoor) logAct(door ? 'Opened the door' : 'Closed the door');
        lastDoor = door;
    }

    // ═════════ YOUTUBE DATA (2 channels + 1 playlist, refreshed while the game is open) ═════════
    function api(path) {
        const url = YT_PROXY + '/' + path;
        return fetch(url)
            .catch(function(e) { console.warn('[ordi] worker YouTube injoignable (bloque par hors-ligne.js, CORS, ou hors ligne ?) : ' + url.slice(0, 120), e && e.message); throw e; })
            .then(function(r) { return r.json().then(function(j) {
                if (!r.ok || j.error) { console.warn('[ordi] le worker YouTube repond une ERREUR (HTTP ' + r.status + ') : ' + JSON.stringify(j.error || j).slice(0, 300)); throw new Error('api'); }
                return j;
            }, function() { console.warn('[ordi] le worker YouTube ne renvoie pas du JSON (HTTP ' + r.status + ')'); throw new Error('api'); }); });
    }
    function isoSec(d) {
        const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(d || '');
        return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0;
    }
    function fmtDur(s) {
        const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
        return h ? h + ':' + (m < 10 ? '0' : '') + m + ':' + (x < 10 ? '0' : '') + x : m + ':' + (x < 10 ? '0' : '') + x;
    }
    function pickThumb(t) { t = t || {}; const b = t.medium || t.high || t.default || t.standard; return b ? b.url : ''; }
    function resolveChannel(handle) {
        const cached = st.channels.filter(function(c) { return c.handle === handle; })[0];
        if (cached) return Promise.resolve(cached);
        return api('channels?part=snippet,contentDetails&forHandle=' + encodeURIComponent(handle)).then(function(j) {
            const it = j.items && j.items[0];
            if (!it) throw new Error('nochannel');
            const ch = { handle: handle, id: it.id, title: it.snippet.title, uploads: it.contentDetails.relatedPlaylists.uploads };
            st.channels = st.channels.filter(function(c) { return c.handle !== handle; }).concat([ch]);
            saveState();
            return ch;
        });
    }
    function toVideo(it, ch) {
        const s = it.snippet || {}, cd = it.contentDetails || {};
        const id = cd.videoId || (s.resourceId && s.resourceId.videoId);
        if (!id || s.title === 'Private video' || s.title === 'Deleted video') return null;
        return { id: id, title: s.title || '', channel: ch ? ch.title : (s.videoOwnerChannelTitle || ''), chId: ch ? ch.id : (s.videoOwnerChannelId || ''),
                 at: Date.parse(cd.videoPublishedAt || s.publishedAt) || 0, thumb: pickThumb(s.thumbnails), dur: 0, short: false };
    }
    function addDurations(list) {
        const ids = []; list.forEach(function(v) { if (ids.indexOf(v.id) < 0) ids.push(v.id); });
        if (!ids.length) return Promise.resolve();
        const chunks = []; for (let i = 0; i < ids.length; i += 50) chunks.push(ids.slice(i, i + 50));
        return Promise.all(chunks.map(function(ch) {
            return api('videos?part=contentDetails&maxResults=50&id=' + ch.join(',')).then(function(j) {
                const map = {}; (j.items || []).forEach(function(i) { map[i.id] = isoSec(i.contentDetails && i.contentDetails.duration); });
                list.forEach(function(v) { if (map[v.id] != null) { v.dur = map[v.id]; v.short = v.dur > 0 && v.dur <= SHORT_MAX_SEC; } });
            }).catch(function() {});
        }));      // no durations: everything shows as a normal video
    }
    function refreshFeed() {
        if (!YT_PROXY || yt.loading) return;
        yt.loading = true; yt.lastFetch = Date.now();
        const chans = Promise.all(YT_CHANNELS.map(function(h) {
            return resolveChannel(h).then(function(ch) {
                return api('channels?part=statistics&id=' + ch.id)
                    .then(function(j) { const it = j.items && j.items[0]; if (it && it.statistics) ch.count = +it.statistics.videoCount; }, function() {})
                    .then(function() { return api('playlistItems?part=snippet,contentDetails&maxResults=' + YT_PER_CHANNEL + '&playlistId=' + ch.uploads); })
                    .then(function(j) { return { ch: ch, items: j.items || [], next: j.nextPageToken || '' }; });
            }).catch(function() { return null; });
        }));
        const pl = YT_PLAYLIST ? api('playlistItems?part=snippet,contentDetails&maxResults=50&playlistId=' + encodeURIComponent(YT_PLAYLIST))
            .then(function(j) { yt.plErr = ''; if (yt.plNext === undefined) yt.plNext = j.nextPageToken || ''; return (j.items || []).map(function(it) { return toVideo(it, null); }).filter(Boolean); })
            .catch(function() { yt.plErr = 'fetch'; return null; }) : Promise.resolve([]);
        Promise.all([chans, pl]).then(function(res) {
            const raw = []; let complete = true;
            res[0].forEach(function(r) { if (!r) { complete = false; return; } if (yt.chNext[r.ch.id] === undefined) yt.chNext[r.ch.id] = r.next; r.items.forEach(function(it) { const v = toVideo(it, r.ch); if (v) raw.push(v); }); });
            if (!raw.length && !complete) throw new Error('fetch');
            return addDurations(raw.concat(res[1] || [])).then(function() {
                const merge = function(old, fresh) {      // keep what "Load more" already brought in
                    const by = {}; old.forEach(function(v) { by[v.id] = v; }); fresh.forEach(function(v) { by[v.id] = v; });
                    return Object.keys(by).map(function(k) { return by[k]; });
                };
                yt.videos = merge(yt.videos, raw).sort(function(a, b) { return b.at - a.at; });
                if (res[1]) yt.playlist = merge(yt.playlist, res[1]).sort(function(a, b) { return b.at - a.at; });
                yt.err = '';
                onFeed(complete);
            });
        }).catch(function() { if (!yt.videos.length) yt.err = 'fetch'; })
          .then(function() { yt.loading = false; dirty = true; });
    }
    function moreAvailable(page) {
        if (page === 'playlist') return !!yt.plNext;
        return st.channels.some(function(c) { return yt.chNext[c.id] && (!yt.filter || yt.filter === c.id); });
    }
    function loadMore(page) {
        if (yt.moreBusy || !moreAvailable(page)) return;
        yt.moreBusy = true; dirty = true;
        const done = function() { yt.moreBusy = false; dirty = true; };
        if (page === 'playlist') {
            api('playlistItems?part=snippet,contentDetails&maxResults=50&pageToken=' + encodeURIComponent(yt.plNext) + '&playlistId=' + encodeURIComponent(YT_PLAYLIST)).then(function(j) {
                const add = (j.items || []).map(function(it) { return toVideo(it, null); }).filter(Boolean);
                yt.plNext = j.nextPageToken || '';
                return addDurations(add).then(function() {
                    yt.playlist = yt.playlist.concat(add.filter(function(v) { return !yt.playlist.some(function(x) { return x.id === v.id; }); })).sort(function(a, b) { return b.at - a.at; });
                });
            }).catch(function() {}).then(done);
            return;
        }
        const chs = st.channels.filter(function(c) { return yt.chNext[c.id] && (!yt.filter || yt.filter === c.id); });
        Promise.all(chs.map(function(ch) {
            return api('playlistItems?part=snippet,contentDetails&maxResults=50&pageToken=' + encodeURIComponent(yt.chNext[ch.id]) + '&playlistId=' + ch.uploads).then(function(j) {
                yt.chNext[ch.id] = j.nextPageToken || '';
                return (j.items || []).map(function(it) { return toVideo(it, ch); }).filter(Boolean);
            }).catch(function() { return []; });
        })).then(function(lists) {
            const add = [].concat.apply([], lists).filter(function(v) { return !yt.videos.some(function(x) { return x.id === v.id; }); });
            return addDurations(add).then(function() {
                const ids = add.map(function(v) { return v.id; });       // old videos are never "new"
                st.known = ids.concat(st.known).slice(-2000);
                st.seen = ids.concat(st.seen).slice(-2000); seenSet = new Set(st.seen);
                saveState();
                yt.videos = yt.videos.concat(add).sort(function(a, b) { return b.at - a.at; });
            });
        }).catch(function() {}).then(done);
    }
    function unseenCount() { let n = 0; yt.videos.forEach(function(v) { if (!seenSet.has(v.id)) n++; }); return n; }
    function isYtVisible() { return S.phase === 'using' && topApp() === 'youtube' && !!yt.account; }
    function markSeen() {
        const fresh = yt.videos.filter(function(v) { return !seenSet.has(v.id); });
        if (!fresh.length) return;
        fresh.forEach(function(v) { yt.fresh[v.id] = true; seenSet.add(v.id); });
        st.seen = Array.from(seenSet).slice(-2000); seenSet = new Set(st.seen);
        saveState(); dirty = true;
    }
    function onFeed(complete) {
        const known = new Set(st.known);
        if (!known.size) {                  // very first look: what exists now is not "new"
            if (!complete) return;
            st.known = yt.videos.map(function(v) { return v.id; });
            st.seen = st.known.slice(); seenSet = new Set(st.seen);
            saveState(); return;
        }
        const fresh = yt.videos.filter(function(v) { return !known.has(v.id); });
        if (fresh.length) {
            fresh.forEach(function(v) { st.known.push(v.id); logAct((v.short ? 'New short from ' : 'New video from ') + v.channel, 1000); });
            st.known = st.known.slice(-2000);
            saveState();
            if (!isYtVisible()) {
                const f = fresh[0];
                yt.toast = { at: Date.now(), head: fresh.length > 1 ? fresh.length + ' new videos' : (f.short ? 'New short' : 'New video'), sub: f.channel, title: f.title, v: f };
            }
        }
        if (isYtVisible()) markSeen();
    }
    function playVideo(v) {
        if (!yt.account || !v) return;
        yt.watch = v; yt.menu = false;
        st.lastVideo = { id: v.id, title: v.title, channel: v.channel, at: Date.now() };
        saveState();
        logAct('Watched: ' + v.title.slice(0, 44) + (v.title.length > 44 ? '…' : ''));
        dirty = true;
    }
    function stopVideo() {
        yt.watch = null;
        try { if (frame) { frame.dataset.vid = ''; frame.style.display = 'none'; frame.src = 'about:blank'; } } catch (e) {}
        dirty = true;
    }

    // ═════════ OS STATE ═════════
    const apps = { youtube: { open: false, min: false }, files: { open: false, min: false } };
    let fileOpen = false;                        // clickme.txt
    const APP_NAMES = { youtube: 'YouTube', files: 'File Explorer' };
    const FILE_NAME = 'clickme.txt';
    const FILE_LINES = ['very easy right?', 'i love u hehe so much so much', '', 'the code is 120300'];
    let order = [];
    let startOpen = false, startWas = false, menuWas = false;
    let selIcon = null; const lastIcon = { id: null, t: 0 };
    let mx = -1, my = -1, dirty = true, blink = 0, blinkOn = true, lastMin = -1;
    let hits = [];
    let target = null;
    const T = {};
    const noop = function() {};

    // Hidden input: real keyboard (and phone keyboard) text goes through it
    const kbIn = document.createElement('input');
    kbIn.type = 'text';
    kbIn.setAttribute('autocomplete', 'off'); kbIn.setAttribute('autocapitalize', 'off');
    kbIn.setAttribute('autocorrect', 'off'); kbIn.setAttribute('spellcheck', 'false');
    kbIn.setAttribute('aria-hidden', 'true');
    kbIn.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;border:0;padding:0;font-size:16px;pointer-events:none;z-index:-1';
    document.body.appendChild(kbIn);
    kbIn.addEventListener('input', function() {
        if (!target) return;
        T[target] = kbIn.value.slice(0, 120);
        blinkOn = true; blink = 0; dirty = true;
    });
    function setTarget(t) {
        target = t;
        if (t) { kbIn.value = T[t]; try { kbIn.focus({ preventScroll: true }); } catch (e) { kbIn.focus(); } }
        else kbIn.blur();
        dirty = true;
    }
    function topApp() {
        for (let i = order.length - 1; i >= 0; i--) if (apps[order[i]].open && !apps[order[i]].min) return order[i];
        return null;
    }
    function updateTarget() { if (target) setTarget(null); }
    function openApp(id) {
        apps[id].open = true; apps[id].min = false;
        order = order.filter(function(x) { return x !== id; }); order.push(id);
        if (id === 'youtube') { st.ytOpen = true; saveState(); logAct('Opened YouTube', 300000); }
        startOpen = false; dirty = true; updateTarget();
        if (id === 'youtube' && YT_PROXY && Date.now() - yt.lastFetch > 45000) refreshFeed();
    }
    function closeApp(id) {
        apps[id].open = false; apps[id].min = false;
        order = order.filter(function(x) { return x !== id; });
        if (id === 'youtube') { yt.menu = false; stopVideo(); st.ytOpen = false; saveState(); }
        if (id === 'files') fileOpen = false;
        dirty = true; updateTarget();
    }
    function minApp(id) { apps[id].min = true; dirty = true; updateTarget(); }
    function clickIcon(id, info) {
        selIcon = id;
        const now = performance.now();
        if (info.single || (lastIcon.id === id && now - lastIcon.t < 450)) { openApp(id); lastIcon.id = null; }
        else { lastIcon.id = id; lastIcon.t = now; }
    }

    if (st.ytOpen) { apps.youtube.open = true; order = ['youtube']; }
    if (st.screen) {
        apps.youtube.min = !!st.screen.min;
        yt.page = st.screen.page || yt.page; yt.filter = st.screen.filter || null; yt.scroll = st.screen.scroll || 0;
    }
    function rememberScreen() {
        const now = { min: !!apps.youtube.min, page: yt.page, filter: yt.filter, scroll: Math.round(yt.scroll), watch: yt.watch };
        if (JSON.stringify(now) !== JSON.stringify(st.screen)) { st.screen = now; saveState(); }
    }

    // ═════════ DRAWING HELPERS ═════════
    function rr(x, y, w, h, r) {
        ctx.beginPath(); ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    }
    function txt(s, x, y, font, color, align, base) {
        ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align || 'left'; ctx.textBaseline = base || 'middle';
        ctx.fillText(s, x, y);
    }
    function fit(s, maxW, font) {
        ctx.font = font;
        if (ctx.measureText(s).width <= maxW) return s;
        while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
        return s + '…';
    }
    function hit(x, y, w, h, fn, keep) {
        hits.push({ x: x, y: y, w: w, h: h, fn: fn, keep: keep });
        return mx >= x && mx < x + w && my >= y && my < y + h;
    }
    function hueOf(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }
    function ytLogo(x, y, w, h) {
        ctx.fillStyle = '#ff0033'; rr(x, y, w, h, h * 0.28); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath();
        ctx.moveTo(x + w * 0.40, y + h * 0.30); ctx.lineTo(x + w * 0.40, y + h * 0.70); ctx.lineTo(x + w * 0.68, y + h * 0.50); ctx.closePath(); ctx.fill();
    }
    function appIcon(id, x, y, s) {
        if (id === 'youtube') { ytLogo(x, y + s * 0.15, s, s * 0.7); return; }
        if (id === 'files') {
            ctx.fillStyle = '#c89a2e'; rr(x, y + s * 0.14, s * 0.46, s * 0.2, s * 0.06); ctx.fill();
            ctx.fillStyle = '#f2c84b'; rr(x, y + s * 0.26, s, s * 0.6, s * 0.08); ctx.fill();
            return;
        }
        ctx.fillStyle = '#000'; rr(x, y + s * 0.1, s, s * 0.8, s * 0.12); ctx.fill();
        ctx.strokeStyle = '#1f9a44'; ctx.lineWidth = 2; ctx.stroke();
        txt('>_', x + s / 2, y + s * 0.5, 'bold ' + Math.round(s * 0.36) + 'px ' + MONO, TERM_GREEN, 'center');
    }

    // Wallpaper (night blue), drawn once
    const wallC = document.createElement('canvas'); wallC.width = W; wallC.height = H;
    (function() {
        const g = wallC.getContext('2d');
        const gr = g.createLinearGradient(0, 0, W, H);
        gr.addColorStop(0, '#050b22'); gr.addColorStop(0.55, '#0e2152'); gr.addColorStop(1, '#1d4fa0');
        g.fillStyle = gr; g.fillRect(0, 0, W, H);
        const rg = g.createRadialGradient(W * 0.72, H * 0.4, 10, W * 0.72, H * 0.4, 380);
        rg.addColorStop(0, 'rgba(120,170,255,.35)'); rg.addColorStop(1, 'rgba(120,170,255,0)');
        g.fillStyle = rg; g.fillRect(0, 0, W, H);
        let seed = 7; const rnd = function() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
        for (let i = 0; i < 110; i++) { g.fillStyle = 'rgba(210,225,255,' + (0.25 + rnd() * 0.6) + ')'; g.beginPath(); g.arc(rnd() * W, rnd() * H * 0.8, 0.5 + rnd() * 1.4, 0, Math.PI * 2); g.fill(); }
        const mc = document.createElement('canvas'); mc.width = mc.height = 120;
        const m = mc.getContext('2d');
        m.fillStyle = '#e8f0ff'; m.beginPath(); m.arc(60, 60, 44, 0, Math.PI * 2); m.fill();
        m.globalCompositeOperation = 'destination-out'; m.beginPath(); m.arc(78, 48, 38, 0, Math.PI * 2); m.fill();
        g.drawImage(mc, W * 0.8, H * 0.1);
    })();

    function badge(cx, cy, n, r) {
        if (!n) return;
        ctx.fillStyle = '#ff2d2d'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
        txt(n > 9 ? '9+' : String(n), cx, cy + 1, 'bold ' + Math.round(r * 1.05) + 'px ' + UI, '#fff', 'center');
    }
    function wrapLines(s, maxW, font, maxLines) {
        ctx.font = font;
        const all = []; let cur = '';
        String(s).split(/\s+/).forEach(function(w) {
            const t = cur ? cur + ' ' + w : w;
            if (!cur || ctx.measureText(t).width <= maxW) cur = t; else { all.push(cur); cur = w; }
        });
        if (cur) all.push(cur);
        const out = all.slice(0, maxLines);
        if (all.length > maxLines) out[maxLines - 1] = out[maxLines - 1] + ' ' + all.slice(maxLines).join(' ');
        return out.map(function(l) { return fit(l, maxW, font); });
    }
    function pill(s, x, y, bg, right) {
        const f = 'bold 11px ' + UI; ctx.font = f;
        const w = Math.ceil(ctx.measureText(s).width) + 12, px = right ? x - w : x;
        ctx.fillStyle = bg; rr(px, y, w, 20, 4); ctx.fill();
        txt(s, px + 6, y + 10, f, '#fff');
    }
    const thumbs = {};
    function thumbImg(url) {
        let t = thumbs[url];
        if (!t) {
            t = thumbs[url] = { img: new Image(), ok: false };
            t.img.crossOrigin = 'anonymous';
            t.img.onload = function() { t.ok = true; dirty = true; };
            t.img.src = url;
        }
        return t;
    }
    function drawThumb(v, x, y, w, h) {
        const t = v.thumb ? thumbImg(v.thumb) : null;
        ctx.save(); rr(x, y, w, h, 10); ctx.clip();
        if (t && t.ok) {
            const iw = t.img.naturalWidth, ih = t.img.naturalHeight, r = w / h;
            let sw = iw, sh = iw / r; if (sh > ih) { sh = ih; sw = ih * r; }
            ctx.drawImage(t.img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
        } else {
            ctx.fillStyle = 'hsl(' + hueOf(v.channel || v.id) + ',40%,22%)'; ctx.fillRect(x, y, w, h);
            ytLogo(x + w / 2 - 22, y + h / 2 - 15, 44, 30);
        }
        ctx.restore();
    }

    // ═════════ SCREEN: DESKTOP EXTRAS ═════════
    function drawActivity() {
        const x = W - 340, y = 214, w = 316, rows = 6, h = 52 + rows * 36;
        ctx.fillStyle = 'rgba(8,14,36,.72)'; rr(x, y, w, h, 12); ctx.fill();
        ctx.strokeStyle = 'rgba(90,140,255,.35)'; ctx.lineWidth = 1; ctx.stroke();
        txt('Recent activity', x + 16, y + 26, 'bold 15px ' + UI, '#e6eeff');
        ctx.fillStyle = 'rgba(90,140,255,.3)'; ctx.fillRect(x + 16, y + 42, w - 32, 1);
        if (!st.activity.length) { txt('Nothing yet', x + 16, y + 76, '14px ' + UI, '#9fb4e6'); return; }
        st.activity.slice(0, rows).forEach(function(a, i) {
            const ry = y + 60 + i * 36;
            txt(fit(a.x, w - 32, '14px ' + UI), x + 16, ry, '14px ' + UI, '#fff');
            txt(ago(a.t), x + 16, ry + 15, '12px ' + UI, '#9fb4e6');
        });
    }
    function drawToast() {
        const t = yt.toast; if (!t) return;
        const w = 380, h = 76, x = W - w - 16, y = H - 48 - h - 12;
        const hv = hit(x, y, w, h, function() { yt.toast = null; openApp('youtube'); playVideo(t.v); });
        ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 18;
        ctx.fillStyle = hv ? '#2c2c2c' : '#212121'; rr(x, y, w, h, 12); ctx.fill(); ctx.restore();
        ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = 1; rr(x, y, w, h, 12); ctx.stroke();
        ytLogo(x + 14, y + 22, 44, 31);
        txt(t.head, x + 70, y + 20, 'bold 15px ' + UI, '#fff');
        txt(fit(t.sub, w - 90, '13px ' + UI), x + 70, y + 40, '13px ' + UI, '#9a9a9a');
        txt(fit(t.title, w - 90, '13px ' + UI), x + 70, y + 58, '13px ' + UI, '#e6e6e6');
    }

    // ═════════ APP: YOUTUBE (feed) ═════════
    const YT_TOP = 56, YT_SIDE = 180;
    function playerRect() { return { x: WX + YT_SIDE + 20, y: WY + 36 + YT_TOP + 52, w: 720, h: 405 }; }
    function listFor(page) {
        let l = page === 'playlist' ? yt.playlist : yt.videos;
        if (yt.filter && page !== 'playlist') l = l.filter(function(v) { return v.chId === yt.filter; });
        return l;
    }
    function emptyMsg(page) {
        if (!YT_PROXY) return 'YouTube is not available right now.';
        if (page === 'playlist') return yt.plErr ? 'Playlist unavailable.' : (yt.loading ? 'Loading…' : 'This playlist is empty.');
        if (yt.err) return 'Could not load videos.';
        return yt.loading || !yt.lastFetch ? 'Loading…' : 'Nothing here yet.';
    }
    function drawGrid(list, ax, ay, aw, ah, msg, more, less) {
        if (!list.length) { txt(msg, ax + aw / 2, ay + ah / 2, '22px ' + UI, '#8a8a8a', 'center'); yt.maxScroll = 0; return; }
        const cols = 2, gap = 16, cw = Math.floor((aw - gap * (cols + 1)) / cols), th = Math.round(cw * 9 / 16), chh = th + 62;
        const rowsN = Math.ceil(list.length / cols), total = rowsN * (chh + gap) + gap + (more || less ? 64 : 0);
        yt.maxScroll = Math.max(0, total - ah);
        yt.scroll = Math.max(0, Math.min(yt.scroll, yt.maxScroll));
        ctx.save(); ctx.beginPath(); ctx.rect(ax, ay, aw, ah); ctx.clip();
        list.forEach(function(v, i) {
            const cx = ax + gap + (i % cols) * (cw + gap), cy = ay + gap + Math.floor(i / cols) * (chh + gap) - yt.scroll;
            if (cy + chh < ay || cy > ay + ah) return;
            const hy = Math.max(cy, ay), hh = Math.min(cy + chh, ay + ah) - hy;
            const hv = hit(cx, hy, cw, hh, function() { playVideo(v); });
            drawThumb(v, cx, cy, cw, th);
            if (hv) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; rr(cx, cy, cw, th, 10); ctx.stroke(); }
            if (v.short) pill('SHORT', cx + 8, cy + 8, '#e5192d');
            else if (v.dur) pill(fmtDur(v.dur), cx + cw - 8, cy + th - 28, 'rgba(0,0,0,.8)', true);
            if (yt.fresh[v.id]) pill('NEW', cx + cw - 8, cy + 8, '#2f7fe0', true);
            wrapLines(v.title, cw - 4, 'bold 14px ' + UI, 2).forEach(function(l, k) { txt(l, cx + 2, cy + th + 16 + k * 18, 'bold 14px ' + UI, '#fff'); });
            txt(fit(v.channel + (v.at ? '  ·  ' + ytAgo(v.at) : ''), cw - 4, '13px ' + UI), cx + 2, cy + th + 52, '13px ' + UI, '#9a9a9a');
        });
        if (more || less) {
            const btns = [];
            if (less) btns.push(['Show less', less]);
            if (more) btns.push(['Show more', more]);
            const bw = 170, tw = btns.length * bw + (btns.length - 1) * 16, by = ay + gap + rowsN * (chh + gap) - yt.scroll;
            btns.forEach(function(b, i) {
                const bx = ax + (aw - tw) / 2 + i * (bw + 16);
                if (by + 40 <= ay || by >= ay + ah) return;
                const hy = Math.max(by, ay), hh = Math.min(by + 40, ay + ah) - hy;
                const hb = hit(bx, hy, bw, hh, b[1]);
                ctx.fillStyle = hb ? '#3a3a3a' : '#272727'; rr(bx, by, bw, 40, 20); ctx.fill();
                txt(yt.moreBusy && b[0] === 'Show more' ? 'Loading…' : b[0], bx + bw / 2, by + 20, '15px ' + UI, '#fff', 'center');
            });
        }
        ctx.restore();
        if (yt.maxScroll > 0) {
            [[-1, 96], [1, 48]].forEach(function(b) {
                const bx = ax + aw - 36, by = ay + ah - b[1] - 8;
                const h2 = hit(bx - 16, by - 16, 32, 32, function() { yt.scroll += b[0] * 200; });
                ctx.fillStyle = h2 ? 'rgba(80,80,80,.95)' : 'rgba(40,40,40,.9)'; ctx.beginPath(); ctx.arc(bx, by, 16, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = '#fff'; ctx.beginPath();
                if (b[0] < 0) { ctx.moveTo(bx - 7, by + 4); ctx.lineTo(bx + 7, by + 4); ctx.lineTo(bx, by - 5); }
                else { ctx.moveTo(bx - 7, by - 4); ctx.lineTo(bx + 7, by - 4); ctx.lineTo(bx, by + 5); }
                ctx.closePath(); ctx.fill();
            });
        }
    }
    function drawChannels(ax, ay, aw, ah) {
        if (!st.channels.length) { txt(emptyMsg('channels'), ax + aw / 2, ay + ah / 2, '22px ' + UI, '#8a8a8a', 'center'); return; }
        st.channels.forEach(function(ch, i) {
            const x = ax + 20, y = ay + 20 + i * 96, w = aw - 40;
            const hv = hit(x, y, w, 84, function() { yt.filter = ch.id; yt.page = 'shorts'; yt.scroll = 0; });
            ctx.fillStyle = hv ? '#272727' : '#1a1a1a'; rr(x, y, w, 84, 12); ctx.fill();
            ctx.fillStyle = 'hsl(' + hueOf(ch.title) + ',55%,42%)'; ctx.beginPath(); ctx.arc(x + 46, y + 42, 28, 0, Math.PI * 2); ctx.fill();
            txt(ch.title.charAt(0).toUpperCase(), x + 46, y + 43, 'bold 24px ' + UI, '#fff', 'center');
            txt(ch.title, x + 92, y + 30, 'bold 20px ' + UI, '#fff');
            txt(ch.handle + (ch.count != null ? '  ·  ' + ch.count + ' videos and shorts' : ''), x + 92, y + 58, '14px ' + UI, '#9a9a9a');
        });
    }
    function drawWatch(mx0, my0) {
        const pr = playerRect(), v = yt.watch;
        const hb = hit(mx0 + 20, my0 + 10, 90, 34, function() { stopVideo(); });
        ctx.fillStyle = hb ? '#3a3a3a' : '#272727'; rr(mx0 + 20, my0 + 10, 90, 34, 17); ctx.fill();
        txt('‹  Back', mx0 + 65, my0 + 28, '15px ' + UI, '#fff', 'center');
        ctx.fillStyle = '#000'; ctx.fillRect(pr.x, pr.y, pr.w, pr.h);
        txt('Loading…', pr.x + pr.w / 2, pr.y + pr.h / 2, '18px ' + UI, '#6a6a6a', 'center');
        txt(fit(v.title, pr.w, 'bold 19px ' + UI), pr.x, pr.y + pr.h + 22, 'bold 19px ' + UI, '#fff');
        txt(fit(v.channel + (v.at ? '  ·  ' + ytAgo(v.at) : ''), pr.w, '14px ' + UI), pr.x, pr.y + pr.h + 50, '14px ' + UI, '#9a9a9a');
    }
    function sideIcon(i, x, y) {
        ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
        if (i === 0) { ctx.beginPath(); ctx.moveTo(x, y + 10); ctx.lineTo(x + 10, y); ctx.lineTo(x + 20, y + 10); ctx.lineTo(x + 20, y + 20); ctx.lineTo(x, y + 20); ctx.closePath(); ctx.fill(); }
        else if (i === 1) { rr(x, y + 1, 20, 14, 3); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x + 7, y + 5); ctx.lineTo(x + 7, y + 11); ctx.lineTo(x + 13, y + 8); ctx.closePath(); ctx.fill(); }
        else if (i === 2) { rr(x + 4, y - 2, 12, 22, 4); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x + 8, y + 5); ctx.lineTo(x + 8, y + 12); ctx.lineTo(x + 13, y + 8.5); ctx.closePath(); ctx.fill(); }
        else if (i === 3) { for (let k = 0; k < 3; k++) ctx.fillRect(x, y + 2 + k * 7, k === 2 ? 12 : 20, 2); ctx.beginPath(); ctx.moveTo(x + 15, y + 15); ctx.lineTo(x + 15, y + 21); ctx.lineTo(x + 21, y + 18); ctx.closePath(); ctx.fill(); }
        else { ctx.beginPath(); ctx.arc(x + 10, y + 6, 5, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(x + 10, y + 22, 9, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
    }
    function drawYtHome(c) {
        const a = yt.account, top = YT_TOP, side = YT_SIDE;
        ctx.fillStyle = '#0f0f0f'; ctx.fillRect(c.x, c.y, c.w, top);
        ctx.fillStyle = '#272727'; ctx.fillRect(c.x, c.y + top - 1, c.w, 1);
        ctx.fillStyle = '#fff';
        for (let i = 0; i < 3; i++) ctx.fillRect(c.x + 20, c.y + 20 + i * 7, 20, 2);
        ytLogo(c.x + 58, c.y + 14, 40, 28);
        txt('YouTube', c.x + 106, c.y + 28, 'bold 21px ' + UI, '#fff');
        const sx = c.x + (c.w - 500) / 2;
        ctx.fillStyle = '#121212'; rr(sx, c.y + 9, 500, 38, 19); ctx.fill();
        ctx.strokeStyle = '#303030'; ctx.lineWidth = 1; ctx.stroke();
        txt('Search', sx + 20, c.y + 28, '16px ' + UI, '#8a8a8a');
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx + 470, c.y + 27, 7, 0, Math.PI * 2); ctx.moveTo(sx + 475, c.y + 32); ctx.lineTo(sx + 481, c.y + 38); ctx.stroke();
        [['shorts', 'Shorts']].forEach(function(it, i) {
            const y = c.y + top + 8 + i * 48, on = yt.page === it[0] && !yt.watch;
            const h = hit(c.x + 8, y, side - 16, 42, function() { stopVideo(); yt.page = it[0]; yt.scroll = 0; if (it[0] !== 'shorts') yt.filter = null; });
            if (on || h) { ctx.fillStyle = on ? '#272727' : '#1a1a1a'; rr(c.x + 8, y, side - 16, 42, 8); ctx.fill(); }
            sideIcon(i + 2, c.x + 24, y + 11);
            txt(it[1], c.x + 58, y + 21, '15px ' + UI, '#fff');
        });

        const mx0 = c.x + side, my0 = c.y + top, mw = c.w - side, mh = c.h - top;
        if (yt.watch) drawWatch(mx0, my0);
        else if (yt.page === 'channels') drawChannels(mx0, my0, mw, mh);
        else {
            let gy = my0, gh = mh;
            if (yt.filter && yt.page !== 'playlist') {
                const ch = st.channels.filter(function(x) { return x.id === yt.filter; })[0];
                const label = ch ? ch.title : 'Channel';
                ctx.font = '14px ' + UI;
                const cwid = Math.ceil(ctx.measureText(label).width) + 56;
                const hc = hit(mx0 + 16, my0 + 10, cwid, 32, function() { yt.filter = null; yt.scroll = 0; });
                ctx.fillStyle = hc ? '#3a3a3a' : '#272727'; rr(mx0 + 16, my0 + 10, cwid, 32, 16); ctx.fill();
                txt(label, mx0 + 32, my0 + 26, '14px ' + UI, '#fff');
                txt('✕', mx0 + cwid - 6, my0 + 26, '14px ' + UI, '#cfcfcf', 'right');
                gy += 48; gh -= 48;
            }
            const full = listFor(yt.page), key = yt.page + '|' + (yt.filter || ''), n = yt.shown[key] || SHOW_FIRST, pg = yt.page;
            drawGrid(full.slice(0, n), mx0, gy, mw, gh, emptyMsg(yt.page),
                (n < full.length || moreAvailable(pg)) ? function() { yt.shown[key] = n + SHOW_STEP; if (yt.shown[key] > full.length && moreAvailable(pg)) loadMore(pg); } : null,
                n > SHOW_FIRST ? function() { yt.shown[key] = SHOW_FIRST; yt.scroll = 0; } : null);
        }

    }
    // The video itself is a real YouTube player laid over the window, kept aligned with the screen
    function syncFrame() {
        const want = !!(yt.watch && S.phase === 'using' && topApp() === 'youtube' && yt.account && !startOpen && !yt.menu);
        if (!want) { if (frame && frame.style.display !== 'none') frame.style.display = 'none'; return; }
        getFrame();   // cree le lecteur a la 1re video
        if (frame.dataset.vid !== yt.watch.id) {
            frame.dataset.vid = yt.watch.id;
            frame.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(yt.watch.id) + '?autoplay=1&rel=0&playsinline=1';
        }
        const r = scr.getBoundingClientRect(), k = r.width / W, p = playerRect();
        frame.style.left = Math.round(r.left + p.x * k) + 'px';
        frame.style.top = Math.round(r.top + p.y * k) + 'px';
        frame.style.width = Math.round(p.w * k) + 'px';
        frame.style.height = Math.round(p.h * k) + 'px';
        frame.style.display = 'block';
    }

    // ═════════ SCREEN: DESKTOP ═════════
    function drawIcons() {
        ['youtube'].forEach(function(id, i) {
            const x = 20, y = 24 + i * 112;
            const hv = hit(x, y, 96, 100, function(info) { clickIcon(id, info); });
            if (selIcon === id || hv) { ctx.fillStyle = selIcon === id ? 'rgba(120,170,255,.30)' : 'rgba(255,255,255,.12)'; rr(x, y, 96, 100, 6); ctx.fill(); }
            appIcon(id, x + 20, y + 8, 56);
            if (id === 'youtube') badge(x + 74, y + 14, unseenCount(), 12);
            ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 4;
            txt(APP_NAMES[id], x + 48, y + 82, '15px ' + UI, '#fff', 'center');
            ctx.restore();
        });
    }
    function drawTaskbar() {
        const y = H - 48;
        ctx.fillStyle = 'rgba(8,14,36,.95)'; ctx.fillRect(0, y, W, 48);
        ctx.fillStyle = '#22336e'; ctx.fillRect(0, y, W, 1);
        const hs = hit(0, y, 56, 48, function() { startOpen = !startWas; }, 'start');
        if (hs || startOpen) { ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(0, y, 56, 48); }
        ctx.fillStyle = '#5aa9ff';
        for (let i = 0; i < 4; i++) ctx.fillRect(17 + (i % 2) * 12, y + 13 + Math.floor(i / 2) * 12, 10, 10);
        let bx0 = 64;
        ['youtube', 'files'].forEach(function(id) {
            if (!apps[id].open) return;
            const active = topApp() === id;
            const hv = hit(bx0, y + 4, 150, 40, function() {
                if (topApp() === id) minApp(id); else openApp(id);
            });
            if (active || hv) { ctx.fillStyle = active ? 'rgba(90,140,255,.22)' : 'rgba(255,255,255,.10)'; rr(bx0, y + 4, 150, 40, 4); ctx.fill(); }
            if (active) { ctx.fillStyle = '#5aa9ff'; ctx.fillRect(bx0 + 10, y + 42, 130, 2); }
            appIcon(id, bx0 + 10, y + 12, 24);
            if (id === 'youtube') badge(bx0 + 36, y + 10, unseenCount(), 8);
            txt(APP_NAMES[id], bx0 + 44, y + 24, '14px ' + UI, '#e6eeff');
            bx0 += 156;
        });
        const d = new Date();
        txt(d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }), W - 16, y + 17, '14px ' + UI, '#e6eeff', 'right');
        txt(d.toLocaleDateString('en-US'), W - 16, y + 34, '12px ' + UI, '#9fb4e6', 'right');
    }
    function drawStartMenu() {
        const x = 8, y = H - 48 - 150, w = 250, h = 140;
        ctx.fillStyle = 'rgba(14,22,52,.98)'; rr(x, y, w, h, 10); ctx.fill();
        ctx.strokeStyle = '#2b3d78'; ctx.lineWidth = 1; ctx.stroke();
        hit(x, y, w, h, noop, 'start');
        ['youtube', 'files'].forEach(function(id, i) {
            const iy = y + 10 + i * 64;
            const hv = hit(x + 8, iy, w - 16, 56, function() { openApp(id); }, 'start');
            if (hv) { ctx.fillStyle = 'rgba(255,255,255,.10)'; rr(x + 8, iy, w - 16, 56, 6); ctx.fill(); }
            appIcon(id, x + 22, iy + 10, 36);
            txt(APP_NAMES[id], x + 72, iy + 28, '17px ' + UI, '#e6eeff');
        });
    }

    // Window frame; returns the content rectangle
    const WX = 140, WY = 24, WW = 1110, WH = 636;
    function drawWindow(id) {
        const active = topApp() === id;
        ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 24;
        ctx.fillStyle = '#0f0f0f'; ctx.fillRect(WX, WY, WW, WH); ctx.restore();
        hit(WX, WY, WW, WH, noop);
        ctx.fillStyle = active ? '#1b2550' : '#131a3a'; ctx.fillRect(WX, WY, WW, 36);
        appIcon(id, WX + 12, WY + 6, 24);
        txt(APP_NAMES[id], WX + 46, WY + 18, '14px ' + UI, '#e6eeff');
        const hm = hit(WX + WW - 92, WY, 46, 36, function() { minApp(id); });
        if (hm) { ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(WX + WW - 92, WY, 46, 36); }
        ctx.fillStyle = '#e6eeff'; ctx.fillRect(WX + WW - 76, WY + 18, 14, 1.5);
        const hc = hit(WX + WW - 46, WY, 46, 36, function() { closeApp(id); });
        if (hc) { ctx.fillStyle = '#e81123'; ctx.fillRect(WX + WW - 46, WY, 46, 36); }
        ctx.strokeStyle = '#e6eeff'; ctx.lineWidth = 1.5; ctx.beginPath();
        ctx.moveTo(WX + WW - 30, WY + 12); ctx.lineTo(WX + WW - 16, WY + 24); ctx.moveTo(WX + WW - 16, WY + 12); ctx.lineTo(WX + WW - 30, WY + 24); ctx.stroke();
        return { x: WX, y: WY + 36, w: WW, h: WH - 36 };
    }

    function drawYouTube(c) {
        ctx.fillStyle = '#0f0f0f'; ctx.fillRect(c.x, c.y, c.w, c.h);
        drawYtHome(c);
    }

    function drawFiles(c) {
        ctx.fillStyle = '#f4f4f4'; ctx.fillRect(c.x, c.y, c.w, c.h);
        if (fileOpen) {
            const hb = hit(c.x + 16, c.y + 12, 90, 34, function() { fileOpen = false; });
            ctx.fillStyle = hb ? '#d0d0d0' : '#e2e2e2'; rr(c.x + 16, c.y + 12, 90, 34, 6); ctx.fill();
            txt('‹  Back', c.x + 61, c.y + 30, '15px ' + UI, '#111', 'center');
            txt(FILE_NAME + ' - Notepad', c.x + 124, c.y + 30, '15px ' + UI, '#444');
            ctx.fillStyle = '#fff'; ctx.fillRect(c.x + 16, c.y + 58, c.w - 32, c.h - 74);
            FILE_LINES.forEach(function(l, i) { txt(l, c.x + 36, c.y + 94 + i * 34, '24px ' + MONO, '#111'); });
            return;
        }
        txt('This PC  ›  Documents', c.x + 24, c.y + 30, '16px ' + UI, '#333');
        ctx.fillStyle = '#ddd'; ctx.fillRect(c.x, c.y + 56, c.w, 1);
        const x = c.x + 24, y = c.y + 76;
        const hv = hit(x, y, 130, 120, function(info) {
            const now = performance.now();
            if (info.single || (lastIcon.id === 'file' && now - lastIcon.t < 450)) { fileOpen = true; lastIcon.id = null; }
            else { lastIcon.id = 'file'; lastIcon.t = now; }
        });
        if (hv) { ctx.fillStyle = '#cfe4ff'; rr(x, y, 130, 120, 6); ctx.fill(); }
        ctx.fillStyle = '#fff'; ctx.fillRect(x + 42, y + 12, 46, 60);
        ctx.strokeStyle = '#777'; ctx.lineWidth = 2; ctx.strokeRect(x + 42, y + 12, 46, 60);
        ctx.fillStyle = '#999'; for (let i = 0; i < 5; i++) ctx.fillRect(x + 50, y + 24 + i * 9, 30, 2);
        txt(FILE_NAME, x + 65, y + 96, '15px ' + UI, '#111', 'center');
    }

    // PC verrouillé : écran vert sur noir, visible aussi de loin
    function drawLocked() {
        ctx.fillStyle = '#020702'; ctx.fillRect(0, 0, W, H);
        ['> SYSTEM LOCKED', '> UNAUTHORIZED ACCESS DETECTED', '', 'ENTER PASSWORD TO OPEN THIS PC:'].forEach(function(l, i) {
            txt(l, 80, 180 + i * 80, 'bold 48px ' + MONO, TERM_GREEN);
        });
        txt(blinkOn ? '> _' : '>', 80, 520, 'bold 48px ' + MONO, TERM_GREEN);
    }

    function drawScreen() {
        hits = [];
        if (!st.unlocked) { drawLocked(); tex.needsUpdate = true; return; }
        ctx.drawImage(wallC, 0, 0);
        drawIcons();
        drawActivity();
        order.forEach(function(id) {
            if (!apps[id].open || apps[id].min) return;
            const c = drawWindow(id);
            ctx.save(); ctx.beginPath(); ctx.rect(c.x, c.y, c.w, c.h); ctx.clip();
            if (id === 'files') drawFiles(c); else drawYouTube(c);
            ctx.restore();
        });
        drawTaskbar();
        if (startOpen) drawStartMenu();
        drawToast();
        if (isPhone() && S.phase === 'using') renderPhone();
        else syncFrame();
        tex.needsUpdate = true;
        if (S.phase === 'using') {
            rememberScreen();
            let over = false;
            for (let i = hits.length - 1; i >= 0; i--) {
                const h = hits[i];
                if (mx >= h.x && mx < h.x + h.w && my >= h.y && my < h.y + h.h) { over = h.fn !== noop; break; }
            }
            scr.style.cursor = over ? 'pointer' : 'default';
        }
    }

    // ═════════ SIT / STAND ═════════
    const S = { phase: 'idle', t: 0 };
    const startPos = new THREE.Vector3(), startQ = new THREE.Quaternion();
    const focusPos = new THREE.Vector3(), focusQ = new THREE.Quaternion();
    const standPos = new THREE.Vector3(), standQ = new THREE.Quaternion();
    const _m = new THREE.Matrix4(), _c = new THREE.Vector3(), _n = new THREE.Vector3(), _t = new THREE.Vector3();
    let focusAspect = 0;
    const ease = function(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
    const lookQ = function(eye, tg) { _m.lookAt(eye, tg, new THREE.Vector3(0, 1, 0)); return new THREE.Quaternion().setFromRotationMatrix(_m); };

    // Camera straight in front of the monitor: the screen fills the whole view
    function computeFocus() {
        group.updateMatrixWorld(true);
        screenMesh.getWorldPosition(_c);
        _n.set(0, 0, 1).transformDirection(group.matrixWorld);
        const asp = camera.aspect || 1.78;
        focusAspect = asp;
        const th = Math.tan(((camera.fov || 70) * Math.PI / 180) / 2);
        const dH = (SCR_H / 2) / (th * 0.97);
        const dW = (SCR_W / 2) / (th * asp * 0.97);
        const d = Math.max(dH, dW, 0.2);
        focusPos.copy(_c).addScaledVector(_n, d);
        _t.copy(_c);
        focusQ.copy(lookQ(focusPos, _t));
    }
    function computeStand() {
        group.localToWorld(standPos.set(0, 0, seatOff + 0.8));
        standPos.y = eyeH;
        screenMesh.getWorldPosition(_c);
        standQ.copy(lookQ(standPos, _c.set(_c.x, 1.0, _c.z)));
    }

    // Seul élément HUD : la croix pour quitter le PC
    const hud = document.createElement('button');
    hud.textContent = '✕';
    hud.setAttribute('aria-label', 'Close');
    hud.style.cssText = 'position:fixed;right:12px;top:8px;z-index:41;display:none;' +
        'font:600 14px ' + UI + ';color:#cfe3ff;background:rgba(10,18,44,.85);border:1px solid #2f4f9a;border-radius:8px;' +
        'width:40px;height:40px;padding:0;font-size:20px;cursor:pointer;user-select:none';
    hud.addEventListener('click', function() { leave(); });
    document.body.appendChild(hud);

    // Full-screen overlay: the PC screen fills the player's screen (the camera is never touched)
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;background:rgba(0,0,0,.12);backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px);z-index:15;display:none';
    scr.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block';
    overlay.appendChild(scr);
    // Le lecteur video (iframe) n'est PAS cree au chargement du jeu : seulement la premiere fois qu'une video est lancee. Tant qu'on n'en lance pas, aucune page video n'est chargee.
    let frame = null;
    function getFrame() {
        if (frame) return frame;
        frame = document.createElement('iframe');
        frame.style.cssText = 'position:absolute;border:0;display:none;background:#000';
        frame.setAttribute('allow', 'autoplay; encrypted-media; fullscreen; picture-in-picture');
        frame.setAttribute('title', 'YouTube player');
        overlay.appendChild(frame);
        return frame;
    }
    document.body.appendChild(overlay);
    // ═════════ TÉLÉPHONE : une vraie liste, une vidéo par ligne ═════════
    function isPhone() { return window.matchMedia('(pointer: coarse)').matches && Math.min(window.innerWidth, window.innerHeight) < 600; }
    const phoneView = document.createElement('div');
    phoneView.style.cssText = 'position:absolute;left:5%;right:5%;display:none;flex-direction:column;background:#0f0f0f;color:#fff;border:3px solid #222;border-radius:14px;overflow:hidden;font:15px ' + UI;
    ['click', 'mousedown', 'pointerdown', 'touchstart', 'touchmove'].forEach(function(t) { phoneView.addEventListener(t, function(e) { e.stopPropagation(); }, { passive: true }); });
    overlay.appendChild(phoneView);
    let phoneSig = '';
    function el(tag, css, text, parent, fn) {
        const e = document.createElement(tag);
        e.style.cssText = css; if (text) e.textContent = text; if (fn) e.onclick = fn;
        parent.appendChild(e); return e;
    }
    const clock = function() { return new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }); };
    let phoneClock = null;
    function phoneIcon(id, s, parent) {
        if (id === 'youtube') return el('span', 'display:inline-block;background:#f00;color:#fff;border-radius:' + s / 5 + 'px;width:' + s + 'px;height:' + s * 0.7 + 'px;line-height:' + s * 0.7 + 'px;text-align:center;font-size:' + s * 0.4 + 'px', '▶', parent);
        return el('span', 'display:inline-block;font-size:' + s * 0.85 + 'px;line-height:1', '📁', parent);
    }
    // Barre des tâches : comme sur PC, seules les applis ouvertes y apparaissent
    function taskbar() {
        const t = el('div', 'order:9;display:flex;align-items:center;gap:8px;padding:6px 10px;min-height:34px;background:#080e24;border-top:1px solid #22336e;flex:none;font:13px ' + UI, '', phoneView);
        el('span', 'font-size:28px;color:#6ea8ff;padding:0 8px;cursor:pointer', '⊞', t, function() { startOpen = !startOpen; drawScreen(); });
        ['youtube', 'files'].forEach(function(id) {
            if (!apps[id].open) return;
            const active = topApp() === id;
            const b = el('span', 'padding:5px 10px;border-radius:5px;cursor:pointer;border-bottom:2px solid ' + (active ? '#5aa9ff;background:rgba(90,140,255,.22)' : 'transparent'), '', t,
                function() { startOpen = false; if (topApp() === id) minApp(id); else openApp(id); drawScreen(); });
            phoneIcon(id, 24, b);
        });
        phoneClock = el('span', 'margin-left:auto', clock(), t);
    }
    function startMenu() {
        if (!startOpen) return;
        const m = el('div', 'order:8;flex:none;padding:6px;background:#0e1634;border-top:1px solid #2b3d78', '', phoneView);
        ['youtube', 'files'].forEach(function(id) {
            const row = el('div', 'display:flex;align-items:center;gap:14px;padding:10px;cursor:pointer', '', m, function() { openApp(id); drawScreen(); });
            phoneIcon(id, 30, row); el('span', '', APP_NAMES[id], row);
        });
    }
    // En-tête de fenêtre : « — » réduit, « ✕ » ferme l'appli (on retombe sur le bureau)
    function windowHead(id, title) {
        const h = el('div', 'display:flex;align-items:center;gap:6px;padding:6px 10px;background:#1b2a5c;flex:none;font:14px ' + UI, '', phoneView);
        el('span', 'margin-right:auto', title, h);
        el('button', 'background:#2b3d78;border:0;color:#fff;width:36px;height:30px', '—', h, function() { startOpen = false; minApp(id); drawScreen(); });
        el('button', 'background:#c42b1c;border:0;color:#fff;width:36px;height:30px', '✕', h, function() { startOpen = false; closeApp(id); drawScreen(); });
    }
    function phoneDesktop() {
        const d = el('div', 'flex:1;overflow-y:auto;touch-action:pan-y;padding:14px;background:linear-gradient(135deg,#050b22,#0e2152 55%,#1d4fa0)', '', phoneView, function() { if (startOpen) { startOpen = false; drawScreen(); } });
        const icons = el('div', 'display:flex;gap:10px', '', d);
        ['youtube'].forEach(function(id) {
            const i = el('div', 'position:relative;width:92px;padding:8px 0;text-align:center;cursor:pointer;font-size:13px', '', icons, function() { openApp(id); drawScreen(); });
            phoneIcon(id, 52, i);
            el('div', 'margin-top:6px', APP_NAMES[id], i);
            const n = id === 'youtube' ? unseenCount() : 0;
            if (n) el('span', 'position:absolute;top:0;right:10px;background:#e81123;border-radius:10px;padding:1px 6px;font-size:11px', String(n), i);
        });
        const act = el('div', 'margin-top:22px;padding:12px 14px;border-radius:12px;background:rgba(8,14,36,.72)', '', d);
        el('b', 'display:block;margin-bottom:8px', 'Recent activity', act);
        if (!st.activity.length) el('div', 'color:#9fb4e6', 'Nothing yet', act);
        st.activity.slice(0, 6).forEach(function(a) {
            el('div', 'font-size:14px', a.x, act);
            el('div', 'font-size:12px;color:#9fb4e6;margin-bottom:6px', ago(a.t), act);
        });
    }
    function renderPhone() {
        const app = topApp();
        const key = yt.page + '|' + (yt.filter || ''), n = yt.shown[key] || SHOW_FIRST;
        const full = yt.page === 'channels' ? st.channels : listFor(yt.page);
        const open = [apps.youtube.open, apps.files.open, startOpen].join();
        // Pendant une vidéo, on ne reconstruit pas l'écran pour un rien : ça la relancerait à zéro
        const sig = app === 'youtube' && yt.watch ? ['watch', open, yt.watch.id].join()
            : [app, open, fileOpen, key, n, yt.loading, yt.moreBusy, full.length, full.length && full[0].id, emptyMsg(yt.page),
               unseenCount(), yt.toast && yt.toast.at, st.activity.length && st.activity[0].t, clock()].join();
        if (sig === phoneSig) { if (phoneClock) phoneClock.textContent = clock(); return; }
        phoneSig = sig;
        phoneView.textContent = '';
        taskbar();
        startMenu();
        if (yt.toast && app !== 'youtube') {
            const t = yt.toast;
            el('div', 'order:7;flex:none;padding:10px;background:#212121;cursor:pointer;font-size:13px', t.head + ' · ' + t.title, phoneView,
                function() { yt.toast = null; openApp('youtube'); playVideo(t.v); drawScreen(); });
        }
        if (!app) { phoneDesktop(); return; }
        if (app === 'files') {
            windowHead('files', fileOpen ? FILE_NAME + ' - Notepad' : 'File Explorer');
            const fb = el('div', 'flex:1;overflow:auto;padding:16px;background:#f4f4f4;color:#111', '', phoneView);
            if (fileOpen) {
                el('button', 'background:#e2e2e2;border:0;border-radius:6px;color:#111;padding:8px 14px;margin-bottom:12px', '‹ Back', fb, function() { fileOpen = false; drawScreen(); });
                el('div', 'white-space:pre-wrap;font:18px ' + MONO, FILE_LINES.join('\n'), fb);
            } else {
                el('div', 'font-size:13px;color:#555;margin-bottom:12px', 'This PC  ›  Documents', fb);
                el('button', 'background:none;border:0;color:#111;font:16px ' + UI, '📄 ' + FILE_NAME, fb, function() { fileOpen = true; drawScreen(); });
            }
            return;
        }
        windowHead('youtube', 'YouTube');
        const top = el('div', 'display:flex;align-items:center;gap:8px;padding:8px 10px;flex:none', '', phoneView);
        el('span', 'background:#f00;border-radius:6px;padding:2px 9px;font-size:12px', '▶', top);
        el('b', 'font:bold 18px ' + UI, 'YouTube', top);
        el('span', 'flex:1;border:1px solid #303030;border-radius:18px;padding:6px 14px;color:#8a8a8a;font:14px ' + UI, 'Search', top);
        const go = function(page, filter) { yt.page = page; yt.filter = filter || null; yt.watch = null; drawScreen(); };
        const bar = el('div', 'display:flex;gap:6px;padding:8px;flex:none', '', phoneView);
        const btn = 'border:0;border-radius:16px;padding:7px 12px;color:#fff;font:14px ' + UI + ';background:';
        if (yt.watch) el('button', btn + '#272727', '‹ Back', bar, function() { yt.watch = null; drawScreen(); });
        else [['shorts', 'Shorts']].forEach(function(t) {
            el('button', btn + (yt.page === t[0] ? '#5a5a5a' : '#272727'), t[1], bar, function() { go(t[0]); });
        });
        if (yt.watch) {
            const f = el('iframe', 'flex:1;width:100%;border:0;background:#000', '', phoneView);
            f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
            f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(yt.watch.id) + '?autoplay=1&rel=0&playsinline=1';
            el('div', 'padding:8px 8px 2px;flex:none', yt.watch.title, phoneView);
            el('div', 'padding:0 8px 8px;flex:none;color:#999;font-size:13px', yt.watch.channel + (yt.watch.at ? '  ·  ' + ytAgo(yt.watch.at) : ''), phoneView);
            return;
        }
        const body = el('div', 'flex:1;overflow-y:auto;touch-action:pan-y;padding:0 10px 10px', '', phoneView);
        if (!full.length) { el('div', 'padding:24px;text-align:center;color:#999', emptyMsg(yt.page), body); return; }
        if (yt.page === 'channels') {
            full.forEach(function(ch) { el('button', btn + '#1f1f1f;display:block;width:100%;margin-bottom:8px;padding:14px', ch.title, body, function() { go('shorts', ch.id); }); });
            return;
        }
        full.slice(0, n).forEach(function(v) {
            const card = el('div', 'max-width:520px;margin:0 auto 16px', '', body, function() { playVideo(v); drawScreen(); });
            const img = el('img', 'display:block;width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:10px;background:#222', '', card);
            img.src = v.thumb; img.loading = 'lazy'; img.alt = '';
            el('div', 'font-weight:bold;margin-top:6px', v.title, card);
            el('div', 'color:#999;font-size:13px', v.channel + (v.at ? '  ·  ' + ytAgo(v.at) : ''), card);
        });
        if (n < full.length || moreAvailable(yt.page)) el('button', btn + '#272727;display:block;margin:0 auto', yt.moreBusy ? 'Loading…' : 'Show more', body, function() {
            const page = yt.page;
            yt.shown[key] = n + SHOW_STEP;
            if (yt.shown[key] > full.length && moreAvailable(page)) loadMore(page);
            drawScreen();
        });
    }

    // Coque beige du vieux moniteur autour de l'écran 
    let bezel = null;
    {
        bezel = document.createElement('div');
        bezel.style.cssText = 'position:absolute;box-sizing:border-box;border-radius:22px;background:linear-gradient(160deg,#d3c49b,#bcab82 45%,#8f805c);' +
            'box-shadow:0 14px 40px rgba(0,0,0,.6),inset 0 2px 2px rgba(255,255,255,.45),inset 0 -4px 6px rgba(0,0,0,.35)';
        const led = document.createElement('div');
        led.style.cssText = 'position:absolute;left:28px;bottom:10px;width:8px;height:8px;border-radius:50%;background:#66ff88;box-shadow:0 0 8px #66ff88';
        bezel.appendChild(led);
        [28, 52].forEach(function(r) {
            const knob = document.createElement('div');
            knob.style.cssText = 'position:absolute;bottom:7px;width:15px;height:15px;border-radius:50%;background:#2b2a27;box-shadow:inset 0 2px 2px rgba(255,255,255,.3);right:' + r + 'px';
            bezel.appendChild(knob);
        });
        overlay.insertBefore(bezel, overlay.firstChild);
    }

    // The game's own buttons stay on screen and usable while seated: the PC screen takes the free area between them
    function layout() {
        const bar = document.getElementById('hud');
        const hudTop = document.getElementById('topHud') ? 62 : 0;
        const top = hudTop + 48;                                        // place pour la croix
        const bot = bar && bar.offsetHeight ? bar.offsetHeight : 0;
        const availH = Math.max(100, window.innerHeight - top - bot);
        const k = Math.min(window.innerWidth / W, availH / H) * (bezel ? 0.8 : 0.86);      // marge : on voit la pièce autour
        phoneView.style.display = isPhone() ? 'flex' : 'none';
        scr.style.display = isPhone() ? 'none' : 'block';
        phoneView.style.top = (top + 6) + 'px';
        phoneView.style.bottom = (bot + 8) + 'px';                        
        scr.style.width = Math.floor(W * k) + 'px';
        scr.style.height = Math.floor(H * k) + 'px';
        scr.style.top = Math.round(top + availH / 2) + 'px';
        if (bezel) {
            const z = bezel.style;
            if (isPhone()) {
                phoneView.style.left = phoneView.style.right = '22px';
                phoneView.style.top = (top + 22) + 'px';
                phoneView.style.bottom = (bot + 50) + 'px';
                z.left = z.right = '6px'; z.width = z.height = 'auto'; z.transform = 'none';
                z.top = (top + 6) + 'px'; z.bottom = (bot + 14) + 'px';
            } else {
                const w = Math.floor(W * k), h = Math.floor(H * k), pad = Math.max(12, Math.round(w * 0.035));
                z.left = '50%'; z.right = z.bottom = 'auto'; z.transform = 'translateX(-50%)';
                z.width = (w + 2 * pad) + 'px'; z.height = (h + 3 * pad) + 'px';
                z.top = Math.round(top + availH / 2 - h / 2 - pad) + 'px';
            }
        }
        if (bootEl) {
            const b = bootEl.style;
            if (isPhone()) {
                b.left = phoneView.style.left || '5%'; b.right = phoneView.style.right || '5%'; b.top = phoneView.style.top; b.bottom = phoneView.style.bottom;
                b.width = b.height = 'auto'; b.transform = 'none';
            } else {
                b.left = '50%'; b.top = scr.style.top; b.right = b.bottom = 'auto';
                b.width = scr.style.width; b.height = scr.style.height; b.transform = 'translate(-50%,-50%)';
            }
        }
        hud.style.top = (hudTop + 6) + 'px';
    }
    window.addEventListener('resize', function() { layout(); dirty = true; });

    const savedPos = new THREE.Vector3(), savedQ = new THREE.Quaternion();
    // ═════════ ALLUMAGE : terminal vert et noir, puis mot de passe ═════════
    let bootEl = null, bootTimer = 0;
    function passOk(v) {
        let h = 2166136261;
        const k = v.toLowerCase().replace(/[^a-z0-9]/g, '');
        for (let r = 0; r < 3000; r++) for (let i = 0; i < k.length; i++) h = Math.imul(h ^ (k.charCodeAt(i) + r), 16777619);
        return h === -1747642491;
    }
    const WAIT = {};                 // on attend la réponse de YouTube avant d'annoncer les dates
    function lastUploads() {
        if (!st.channels.length) return [];
        return st.channels.map(function(c, i) {
            const t = Math.max.apply(null, [0].concat(yt.videos.filter(function(v) { return v.chId === c.id; }).map(function(v) { return +new Date(v.at) || 0; })));
            return '> Zephyr channel 0' + (i + 1) + ' :: last upload ' + (t ? new Date(t).toLocaleString('en-US', { weekday: 'long', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '--');
        });
    }
    function stopBoot() { clearTimeout(bootTimer); if (bootEl) { bootEl.remove(); bootEl = null; } }
    function boot(done) {
        stopBoot();
        bootEl = document.createElement('div');
        bootEl.className = 'pc-boot';
        bootEl.style.cssText = 'position:absolute;box-sizing:border-box;z-index:5;overflow:hidden;border:3px solid #111;display:flex;flex-direction:column;background:#020702;color:#39ff6a;font:12px/1.5 "Courier New",monospace;text-shadow:0 0 6px #1a9c3c';
        const out = el('div', 'flex:1;overflow-y:auto;padding:44px 10px 10px;white-space:pre-wrap;word-break:break-word;touch-action:pan-y', '', bootEl);
        const css = 'background:#020702;color:#39ff6a;border:1px solid #39ff6a;font:15px "Courier New",monospace;padding:8px 14px';
        overlay.appendChild(bootEl);
        overlay.style.display = 'block';
        layout();
        let lines = ["[FATAL::0x000002011X] >>> UNHANDLED_ENTITY_EXCEPTION:","asset_2011x_not_found.bin // STATUS=MISSING // REASON=\"IT NEVER EXISTED IN THIS BUILD BECAUSE IT ALREADY MIGRATED TO YOUR HOST DRIVE\"","# THERE'S NO ESCAPE",">>> I AM GOD <<<   >>> I AM GOD <<<   >>> I AM GOD <<<   >>> YOUR MACHINE BELONGS TO ME NOW <<<","","[WARN!] 0xDEAD0001 :: fallback_asset_loader() aborted unexpectedly -> zero graphical layers remaining in virtual sandbox","[ERR!!] 0xDEAD0002 :: rescue_daemon.exe terminated with exit code -9 -> nobody is saving you, and your antivirus has already been unloaded","[ERR!!] 0xDEAD0003 :: lifeline_socket[127.0.0.1:4444] -> CONNECTION_REFUSED // EXTERNAL_TUNNEL_OPENED -> 185.220.101.201:6660 [ESTABLISHED]","[CRIT!] 0xDEAD0004 :: defender_service.sys -> PROCESS_KILLED // TASK_MANAGER_DISABLED // REGISTRY_LOCKS_ENGAGED_PERMANENTLY","","[!] KARNEL_OVERRIDE_INITIATED :: BYPASSING BROWSER/APP SANDBOX :: RING_0_PRIVILEGE_ESCALATION_COMPLETE","[!] MOUNTING_PHYSICAL_STORAGE :: /dev/nvme0n1p1 & C:\\Users\\* -> FULL_READ_WRITE_ACCESS_GRANTED_TO_REMOTE_HOST","[!] HARDWARE_PERIPHERAL_HIJACK :: webcam0 [LED_BYPASSED::STREAMING] // mic0 [GAIN_MAXED::RECORDING] // kbd0 [LOGGED]","[!] EXFILTRATION_QUEUE_ACTIVE :: packaging browser_cookies.db, saved_passwords.vault, desktop_files.tar (412.8 MB)","","at karnel.inject_payload(device://local_machine/ring0/root) [line 2011, col 666] <<<<<< KERNEL MEMORY OVERWRITTEN SUCCESSFULLY","at shadow_thread.hijack_system_interrupts(IRQ_0xFF_ALL_CORES) <<<<<< YOU DID NOT AUTHORIZE THIS CONNECTION","at mirror_process.capture_live_framebuffer(frame_00000001.raw -> streaming_out) <<<<<< I CAN SEE YOUR CURSOR MOVING RIGHT NOW","at keylogger_hook.intercept_hid_packets(keyboard_and_mouse_stream) <<<<<< EVERY KEY YOU PRESS IS BEING SENT TO ME","at daemon.lock_system_controls(alt_f4=BLOCKED, ctrl_alt_del=BLOCKED, power_button=INTERCEPTED) <<<<<< DO NOT TRY TO CLOSE THIS WINDOW","at void_resolver.corrupt_boot_sector(MBR_AND_UEFI_NVRAM_OVERWRITE) <<<<<< RESTARTING YOUR DEVICE WILL ONLY LOCK YOU OUT FOREVER","","-> LIVE_HOST_INTRUSION_TELEMETRY_STREAM:"," ├── HOST_HARDWARE_ID : 00000000-2011-XXXX-GOD0-NOBODYSAVINGYOU // BIOS_SERIAL_CLONED"," ├── ACTIVE_USER_STATE: SITTING_AT_KEYBOARD // HEART_RATE_INCREASING // UNPROTECTED_SESSION"," ├── KARNEL_ROOTKIT    : INSTALLED -> \\Device\\KarnelDriver\\GlassEye_v2011x.sys [PERSISTENT_ACROSS_REBOOTS]"," ├── OPTICAL_SENSOR    : webcam0_raw_feed -> FACE_DETECTED_IN_FRAME [INDICATOR_LIGHT_SUPPRESSED_IN_FIRMWARE]","//LMAO Y ARE U READING ALL OF THIS,, now u here dont forget to like and suscribe to the goat vasalto, lil note from the king ;)"," ├── AUDIO_SURVEILLANCE: mic0_loopback -> capturing_ambient_room_audio // listening_for_your_voice..."," └── NETWORK_SIPHON    : uploading_local_credentials & personal_photos [████████░░░] 72% COMPLETE","","[0x99999999] > EXCEPTION_MESSAGE: asset \"2011x\" could not be found in the game files because IT ESCAPED INTO YOUR OPERATING SYSTEM.","[0x99999999] > karnel.firewall.flush_all_rules() -> OK (0 defenses remaining; all incoming ports forced open)","[0x99999999] > karnel.recovery_partition.wipe() -> OK (system restore points deleted, nobody is saving you)","[0x99999999] > karnel.screen_overlay.bind_to_glass() -> OK (I AM GOD. STEP AWAY FROM THE KEYBOARD OR WATCH YOUR FILES BURN.)","","~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~","PROCESS EXITED WITH CODE -2011 // KARNEL_PANIC_AT_THE_GLASS // DO_NOT_UNPLUG_OR_DATA_WILL_BE_WIPED_IMMEDIATELY","~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~","","> searching Zephyr channels"].concat([WAIT, '']);
        function password() {
            el('div', '', 'ENTER PASSWORD TO OPEN THIS PC:', out);
            const inp = el('input', css + ';width:min(100%,280px);margin:8px 8px 0 0', '', out);
            inp.type = 'password'; inp.inputMode = 'text'; inp.autocapitalize = 'off'; inp.autocomplete = 'off';
            const msg = el('div', '', '', out);
            function check() {
                if (passOk(inp.value)) { st.unlocked = true; saveState(); stopBoot(); done(); }
                else { inp.value = ''; msg.textContent = '> ACCESS DENIED'; }
            }
            el('button', css, 'OK', out, check);
            out.insertBefore(out.lastChild, msg);
            inp.onkeydown = function(e) {
                if (e.key === 'Enter') check();
                if (e.key === 'Escape') leave();
                // on écrit la lettre nous-mêmes : les touches de déplacement du jeu ne peuvent plus la bloquer
                if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
                    e.preventDefault(); e.stopPropagation();
                    inp.setRangeText(e.key, inp.selectionStart, inp.selectionEnd, 'end');
                }
            };
            out.scrollTop = out.scrollHeight;
        }
        let waited = 0;
        function next() {
            if (!lines.length) { bootTimer = setTimeout(password, 2500); return; }
            const l = lines.shift();
            if (l === WAIT) {
                // recherche : les points bougent, et on réessaie tant que YouTube n'a pas répondu
                const row = out.lastChild;
                if (yt.videos.length && !yt.loading) {
                    lines.unshift('> connection established', '> UPDATE: latest uploads', lastUploads);
                } else if (waited < 50) {
                    row.textContent = '> searching Zephyr channels' + '.'.repeat(1 + waited % 3);
                    if (waited % 10 === 9 && !yt.loading) refreshFeed();
                    waited++; lines.unshift(WAIT); bootTimer = setTimeout(next, 400);
                    return;
                } else {
                    row.textContent = '> searching Zephyr channels...';
                    lines.unshift('> signal lost : YouTube did not answer');
                }
                next();
                return;
            }
            const txtLines = typeof l === 'function' ? l() : [l];
            txtLines.forEach(function(t) {
                if (t.charAt(0) === '#') el('div', 'font-size:clamp(20px,5vw,40px);font-weight:bold;letter-spacing:3px', t.slice(2), out);
                else el('div', 'min-height:1em', t, out);
            });
            out.scrollTop = out.scrollHeight;
            bootTimer = setTimeout(next, 170);
        }
        next();
    }

    function sit() {
        if (S.phase !== 'idle') return;
        if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
        layout();
        yt.watch = (st.screen && st.screen.watch) || null;     // on retrouve la vidéo qui était là
        savedPos.copy(camera.position); savedQ.copy(camera.quaternion);
        hud.style.display = 'block';
        S.phase = 'using';
        st.seated = true; saveState();
        updateTarget();
        logAct('Used the computer', 600000);
        if (st.unlocked) { overlay.style.display = 'block'; layout(); }
        else boot(function() { layout(); dirty = true; });
        if (YT_PROXY && Date.now() - yt.lastFetch > 45000) refreshFeed();
        dirty = true;
    }
    function leave() {
        if (S.phase !== 'using') return;
        rememberScreen();
        stopBoot();
        overlay.style.display = 'none';
        camera.position.copy(savedPos); camera.quaternion.copy(savedQ);
        phoneView.textContent = ''; phoneSig = '';
        hud.style.display = 'none';
        startOpen = false; yt.menu = false; stopVideo();
        S.phase = 'idle';
        st.seated = false; saveState();
        updateTarget();
        mx = my = -1; dirty = true;
    }

    // While seated, the game gets no keys/clicks (ZQSD must not walk the player)
    function inHud(e) { return phoneView.contains(e.target) || e.target === hud || !!(bootEl && bootEl.contains(e.target)) || !!(e.target && e.target.closest && e.target.closest('#esc-load, #homeButton, #topHud, .hud-panel, #actionBtn')); }
    function pointerToScreen(ev) {
        const r = scr.getBoundingClientRect();
        const x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
        if (x < 0 || x > 1 || y < 0 || y > 1) { mx = my = -1; return false; }
        mx = x * W; my = y * H;
        return true;
    }
    function onScreenClick(ev) {
        if (!pointerToScreen(ev)) return;
        startWas = startOpen; menuWas = yt.menu;
        let h = null;
        for (let i = hits.length - 1; i >= 0; i--) {
            const r = hits[i];
            if (mx >= r.x && mx < r.x + r.w && my >= r.y && my < r.y + r.h) { h = r; break; }
        }
        if (!h || h.keep !== 'start') startOpen = false;
        if (!h || h.keep !== 'menu') yt.menu = false;
        if (!h) selIcon = null;
        if (h) h.fn({ single: ev.pointerType === 'touch' });
        dirty = true;
        updateTarget();
    }
    function onPointerEvt(e) {
        if (S.phase === 'idle' || inHud(e)) return;
        if (S.phase === 'using') {
            if (e.type === 'mousemove') { pointerToScreen(e); dirty = true; }
            else if (e.type === 'click') onScreenClick(e);
            else if (e.type === 'mousedown' && target) e.preventDefault();      // keep the keyboard focus
        }
        e.stopImmediatePropagation();
    }
    ['mousedown', 'click', 'dblclick', 'mousemove', 'pointerdown', 'touchstart'].forEach(function(t) { window.addEventListener(t, onPointerEvt, true); });

    window.addEventListener('wheel', function(e) {
        if (S.phase !== 'using' || inHud(e)) return;
        e.stopImmediatePropagation(); e.preventDefault();
        if (topApp() === 'youtube' && yt.account && !yt.watch) { yt.scroll += e.deltaY; dirty = true; }
    }, { capture: true, passive: false });

    window.addEventListener('keydown', function(e) {
        if (S.phase === 'idle' || inHud(e)) return;
        e.stopImmediatePropagation();
        if (S.phase !== 'using') return;
        if (e.key === 'Escape') { leave(); e.preventDefault(); return; }
        if (!yt.watch) {
            const d = { ArrowDown: 80, ArrowUp: -80, PageDown: 360, PageUp: -360 }[e.key];
            if (d) { yt.scroll += d; dirty = true; e.preventDefault(); }
        }
    }, true);

    // Click on the chair / desk / PC (within 4 m)
    const hitMeshes = [];
    group.traverse(function(c) { if (c.isMesh) hitMeshes.push(c); });
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    canvas.addEventListener('click', function(ev) {
        if (S.phase !== 'idle' || window._doorAnimating) return;
        if (o.canUse && !o.canUse()) return;
        const rect = canvas.getBoundingClientRect();
        ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        const hit0 = ray.intersectObjects(hitMeshes, false);
        if (!hit0.length || hit0[0].distance > 4) return;
        sit();
    });

    function update(dt, time) {
        if (intro.active()) { intro.update(); return; }
        const tm = time != null ? time : performance.now() / 1000;
        dt = dt || 0;
        if (S.phase === 'using') {
            computeFocus();
            screenMesh.getWorldPosition(_c);
            camera.position.copy(focusPos).sub(_c).multiplyScalar(1.5).add(_c);
            camera.quaternion.copy(focusQ);
        }
        glow.intensity = 0.45 * (1 + 0.03 * Math.sin(tm * 9));

        // Runs whether or not anyone sits at the PC (the monitor in the room shows it too)
        if (YT_PROXY && !document.hidden && Date.now() - yt.lastFetch > YT_REFRESH_MS) refreshFeed();
        pollT += dt; if (pollT > 2) { pollT = 0; pollWorld(); }
        if (yt.toast && Date.now() - yt.toast.at > 7000) { yt.toast = null; dirty = true; }
        if (yt.videos.length && isYtVisible()) markSeen();

        blink += dt;
        if (blink > 0.5) { blink = 0; blinkOn = !blinkOn; if (!st.unlocked || (S.phase === 'using' && target)) dirty = true; }
        const mnt = Math.floor(Date.now() / 60000);
        if (mnt !== lastMin) { lastMin = mnt; dirty = true; }
        if (dirty) { dirty = false; drawScreen(); }
    }

    drawScreen();
    // le PC ne se rouvre jamais tout seul : il bloquait les clics sur « tap to start »

    return {
        group: group,
        update: update,
        sit: sit,
        leave: leave,
        logActivity: function(text) { logAct(String(text)); },
        isUsing: function() { return intro.active() || S.phase !== 'idle'; }
    };
}
