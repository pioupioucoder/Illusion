// world-escape-game/places/escape-game-day1.js : ESCAPE GAME, DAY 1
// Réunit les anciens theatre.js, escape-game.js et escape-intro.js.
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import * as SU from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createLuna, lunaDialog, POSE } from '../engine/luna-core.js';


// ═══════════════ LE THÉÂTRE ═══════════════
// world-escape-game/places/theatre.js : la table de Home (boîte à musique + danseuse, cadres, livre).
// Code repris de world-looser-girl/home/places/home.js ; les images et le PDF restent lus dans le dossier de Home.

const HOME_DIR = new URL('../../world-looser-girl/home/', import.meta.url).href;
function setSRGB(t) {
    if (THREE.SRGBColorSpace !== undefined && 'colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace;
    else if (THREE.sRGBEncoding !== undefined) t.encoding = THREE.sRGBEncoding;
}

const MEMORY_PHOTOS = [HOME_DIR + 'images/giftzephyr/giftzephyr1.jpg', HOME_DIR + 'images/giftzephyr/giftzephyr2.jpg'];
const MEMORY_PDF = HOME_DIR + 'realitem/In Search of Lost Time (Complete Volumes).pdf';
const MEMORY_QUOTE = ["It's okay to want to dim. When that dim soul is ready to shine,", "it's brighter than anything else."];

const CURTAIN_KEY = 'memory-curtain-v1';   // Illusion.store : le rideau du petit theatre s'est deja ouvert (1re musique)
const CURTAIN_OPEN_DUR = 4.6;             // duree de l'ouverture du rideau (secondes)

function buildMemoryCorner(scene, o) {
    const camera = o.camera, canvas = o.canvas;
    const X = o.x, Z = o.z, TOP = 0.88;
    const root = new THREE.Group();
    root.position.set(X, 0, Z);
    root.rotation.y = Math.PI;                 // face à la pièce
    scene.add(root);

    function mat(color, shin, extra) {
        const m = new THREE.MeshPhongMaterial(Object.assign({ color: color, shininess: shin || 10, specular: 0x221a10 }, extra || {}));
        m.emissive.copy(m.color).multiplyScalar(0.17);
        if (m.map) m.emissiveMap = m.map;
        m.onBeforeCompile = function(sh) {
            sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
                '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 0.45 + 1.3 * pow(max(dot(normal, normalize(vec3(0.35, 0.75, 0.55))), 0.0), 2.0);');
        };
        m.customProgramCacheKey = function() { return 'memory-v1'; };
        return m;
    }
    function glow(color, extra) { return new THREE.MeshBasicMaterial(Object.assign({ color: color }, extra || {})); }
    function tex(w, h, fn) {
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        fn(c.getContext('2d'), w, h);
        const t = new THREE.CanvasTexture(c); setSRGB(t); t.anisotropy = 4;
        return t;
    }
    function add(geo, m, x, y, z, parent) {
        const me = new THREE.Mesh(geo, m);
        me.position.set(x || 0, y || 0, z || 0);
        (parent || root).add(me);
        return me;
    }
    function bx(w, h, d, m, x, y, z, p) { return add(new THREE.BoxGeometry(w, h, d), m, x, y, z, p); }
    function cy(r0, r1, h, m, x, y, z, p) { return add(new THREE.CylinderGeometry(r0, r1, h, 14), m, x, y, z, p); }
    function sp(r, m, x, y, z, p) { return add(new THREE.SphereGeometry(r, 12, 9), m, x, y, z, p); }
    function shape(pts, depth, m, x, y, z, p) {
        const s = new THREE.Shape(pts.map(function(q) { return new THREE.Vector2(q[0], q[1]); }));
        return add(new THREE.ExtrudeGeometry(s, { depth: depth, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2 }), m, x, y, z, p);
    }

    // Tout ce qui est CACHE derriere le rideau (cadres, phrase, livre, bougies, fleurs) est range dans un groupe qui « pop » a l'ouverture.
    // reveal(debut, fin, px, py, pz, t0) : les enfants de root entre debut et fin (indices) gonflent depuis le point (px,py,pz) a t0 secondes.
    const pops = [];
    function reveal(from, to, px, py, pz, t0) {
        const items = root.children.slice(from, to);
        const pivot = new THREE.Group(), holder = new THREE.Group();
        pivot.position.set(px, py, pz); holder.position.set(-px, -py, -pz);   // pivot + holder = position d'origine inchangee a l'echelle 1
        root.add(pivot); pivot.add(holder);
        items.forEach(function(m) { holder.add(m); });
        pops.push({ g: pivot, x: px, y: py, z: pz, t0: t0 });
        return pivot;
    }

    const mWood = mat(0x6e4128, 35), mDark = mat(0x45271a, 30), mBrass = mat(0xc9a24e, 80);
    const mCream = mat(0xe8dcc0, 8), mVelvet = mat(0x7a1730, 4), mRoof = mat(0x3d4a5e, 15);

    // ── LA TABLE : plateau, ceinture à deux tiroirs, pieds tournés
    bx(1.9, 0.04, 0.46, mWood, -0.34, TOP - 0.02, 0);
    bx(1.8, 0.12, 0.40, mDark, -0.34, TOP - 0.1, -0.005);
    [-0.95, -0.28, 0.28].forEach(function(x) { bx(0.46, 0.075, 0.012, mWood, x, TOP - 0.1, 0.198); sp(0.017, mBrass, x, TOP - 0.1, 0.215); });
    const leg = new THREE.LatheGeometry([[0.016, 0], [0.03, 0.04], [0.018, 0.08], [0.022, 0.3], [0.038, 0.4], [0.02, 0.44], [0.03, 0.55], [0.036, 0.68], [0.03, 0.73]]
        .map(function(q) { return new THREE.Vector2(q[0], q[1]); }), 16);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function(c) { add(leg, mWood, c[0] < 0 ? -1.2 : 0.53, 0, c[1] * 0.16); });

    // ── LE THÉÂTRE : fond peint en ciel de rêve
    const sky = tex(512, 512, function(g, w, h) {
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#141a3c'); gr.addColorStop(0.55, '#4a3a68'); gr.addColorStop(0.82, '#a8677c'); gr.addColorStop(1, '#e0a878');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 220; i++) {
            g.fillStyle = 'rgba(255,246,220,' + (0.2 + Math.random() * 0.7) + ')';
            g.beginPath(); g.arc(Math.random() * w, Math.random() * h * 0.7, Math.random() * 1.7, 0, Math.PI * 2); g.fill();
        }
        for (let i = 0; i < 34; i++) {                      // nuages
            const x = Math.random() * w, y = h * 0.74 + Math.random() * h * 0.24, r = 26 + Math.random() * 50;
            const c = g.createRadialGradient(x, y, 0, x, y, r);
            c.addColorStop(0, 'rgba(255,222,214,0.35)'); c.addColorStop(1, 'rgba(255,222,214,0)');
            g.fillStyle = c; g.fillRect(x - r, y - r, r * 2, r * 2);
        }
    });
    add(new THREE.PlaneGeometry(1.08, 1.02), mat(0xcccccc, 2, { map: sky }), 0, TOP + 0.51, -0.215);
    bx(1.14, 1.04, 0.012, mDark, 0, TOP + 0.52, -0.228);
    // colonnes
    [-0.55, 0.55].forEach(function(x) {
        cy(0.026, 0.03, 1.0, mCream, x, TOP + 0.5, -0.06);
        [0.015, 0.99].forEach(function(y) { bx(0.085, 0.03, 0.085, mBrass, x, TOP + y, -0.06); });
        sp(0.032, mBrass, x, TOP + 1.12, -0.06);
    });
    // corniche, fronton en pointe et toit de maisonnette
    bx(1.24, 0.045, 0.24, mWood, 0, TOP + 1.03, -0.11);
    shape([[-0.6, 0], [0.6, 0], [0, 0.34]], 0.012, mat(0x243056, 6), 0, TOP + 1.05, -0.17);
    const slope = Math.atan2(0.36, 0.64), len = Math.hypot(0.64, 0.36);
    [-1, 1].forEach(function(s) {
        const r = bx(len, 0.045, 0.25, mRoof, s * 0.32, TOP + 1.24, -0.1);
        r.rotation.z = -s * slope;
    });
    sp(0.035, mBrass, 0, TOP + 1.45, -0.04);
    // feston de velours sous la corniche
    for (let i = 0; i < 9; i++) {
        const d = add(new THREE.CircleGeometry(0.064, 20, Math.PI, Math.PI), mat(0x7a1730, 4, { side: THREE.DoubleSide }), -0.5 + i * 0.125, TOP + 1.008, 0.012);
        d.scale.y = 0.85;
        sp(0.008, mBrass, -0.5 + i * 0.125, TOP + 0.95, 0.015);
    }
    // rideaux plissés : FERMÉS au départ, ils s'ouvrent à la 1re musique (voir « LE RIDEAU » plus bas) et restent retenus par une embrasse
    const curtains = [];
    [-1, 1].forEach(function(s) {
        const g = new THREE.PlaneGeometry(1, 0.98, 28, 30);
        const base = g.attributes.position.array.slice();                       // grille de départ (u, y) : la forme est recalculée à chaque image de l'ouverture
        const mesh = add(g, mat(0x8a1c36, 6, { side: THREE.DoubleSide }), 0, TOP + 0.5, -0.025 + (s > 0 ? 0.006 : 0));   // le panneau droit est un poil devant : pas de scintillement au milieu
        const ring = add(new THREE.TorusGeometry(0.036, 0.007, 8, 20), mBrass, s * 0.5, TOP + 0.4, -0.025);
        ring.rotation.x = Math.PI / 2;
        curtains.push({ s: s, g: g, base: base, mesh: mesh, ring: ring });
    });

    // ── LA PHRASE, sur un parchemin
    const note = tex(1400, 220, function(g, w, h) {
        g.fillStyle = '#eadcb8'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 500; i++) { g.fillStyle = 'rgba(120,85,45,0.07)'; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
        g.strokeStyle = '#8a6a35'; g.lineWidth = 4; g.strokeRect(12, 12, w - 24, h - 24);
        g.lineWidth = 1.5; g.strokeRect(22, 22, w - 44, h - 44);
        g.fillStyle = '#3a2214'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = 'italic 56px Georgia, "Times New Roman", serif';
        MEMORY_QUOTE.forEach(function(t, i) { g.fillText(t, w / 2, 76 + i * 72, w - 80); });
    });
    const aNote = root.children.length;
    add(new THREE.PlaneGeometry(0.96, 0.151), glow(0xb8ad98, { map: note }), 0, TOP + 0.855, 0.02);
    reveal(aNote, root.children.length, 0, TOP + 0.855, 0.02, 2.5);

    // ── LUNE ET ÉTOILES EN PAPIER (suspendues, elles se balancent)
    const hung = [];
    const mGold = glow(0xe8c878, { side: THREE.DoubleSide }), mThread = glow(0x8a7a60);
    function star(r) {
        const pts = [];
        for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, q = i % 2 ? r * 0.45 : r; pts.push([Math.cos(a) * q, Math.sin(a) * q]); }
        return new THREE.ShapeGeometry(new THREE.Shape(pts.map(function(q) { return new THREE.Vector2(q[0], q[1]); })));
    }
    function hang(x, y, z, drop, geo) {
        const g = new THREE.Group(); g.position.set(x, y, z); root.add(g);
        cy(0.0012, 0.0012, drop, mThread, 0, -drop / 2, 0, g);
        add(geo, mGold, 0, -drop - 0.012, 0, g);
        hung.push({ g: g, phase: x * 9 + drop * 20 });
    }
    hang(-0.37, TOP + 0.78, -0.12, 0.09, star(0.03));
    hang(0.0, TOP + 0.78, -0.13, 0.2, star(0.022));
    hang(0.37, TOP + 0.78, -0.12, 0.13, star(0.027));
    hang(-0.03, TOP + 0.78, -0.17, 0.4, star(0.016));
    const moon = new THREE.Shape();
    moon.absarc(0, 0, 0.075, Math.PI * 0.42, Math.PI * 1.58, false);
    moon.quadraticCurveTo(-0.075, 0, Math.cos(Math.PI * 0.42) * 0.075, Math.sin(Math.PI * 0.42) * 0.075);
    add(new THREE.ShapeGeometry(moon, 24), mGold, 0.02, TOP + 1.18, -0.14);
    [[-0.2, 1.13, 0.018], [0.2, 1.14, 0.022], [-0.34, 1.09, 0.012], [0.35, 1.09, 0.013]].forEach(function(q) { add(star(q[2]), mGold, q[0], TOP + q[1], -0.14); });

    // ── LES DEUX CADRES : moulure dorée à deux niveaux, passe-partout crème, rosettes aux coins, couronne, plaque, verre brillant
    const hits = [], loader = new THREE.TextureLoader();
    function hitZone(w, h, d, x, y, z, kind, index) {
        const m = bx(w, h, d, new THREE.MeshBasicMaterial({ visible: false }), x, y, z);
        m.userData.kind = kind; m.userData.index = index; hits.push(m);
        return m;
    }
    const giltTex = tex(256, 256, function(g, w, h) {
        const gr = g.createLinearGradient(0, 0, w, h);
        gr.addColorStop(0, '#f2d680'); gr.addColorStop(0.28, '#b88a30'); gr.addColorStop(0.5, '#efcf72'); gr.addColorStop(0.76, '#9a6e22'); gr.addColorStop(1, '#dcb558');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(80,48,8,0.22)'; g.lineWidth = 2;
        for (let k = -h; k < w; k += 12) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + h, h); g.stroke(); }
        for (let k = 0; k < 900; k++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,240,170,0.18)' : 'rgba(70,40,5,0.16)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    });
    const mGilt = mat(0xffffff, 100, { map: giltTex }), mCard = mat(0xf0e6cc, 4);
    const mGlass = new THREE.MeshPhongMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, shininess: 220, specular: 0xffffff, depthWrite: false });
    MEMORY_PHOTOS.forEach(function(url, i) {
        const side = i ? 1 : -1;
        const aFrame = root.children.length;
        const f = new THREE.Group();
        f.rotation.set(-0.08, -side * 0.1, 0);
        root.add(f);
        const M = 0.026, IN = 0.012, OUT = 0.034, FRONT = 0.016;
        const back = bx(1, 1, 0.012, mDark, 0, 0, -0.012, f);
        const board = add(new THREE.PlaneGeometry(1, 1), mCard, 0, 0, 0.0005, f);
        const photoMat = glow(0x6a5a50);
        const photo = add(new THREE.PlaneGeometry(1, 1), photoMat, 0, 0, 0.002, f);
        add(new THREE.PlaneGeometry(1, 1), mGlass, 0, 0, FRONT + 0.004, f).userData.glass = true;
        const glassMesh = f.children[f.children.length - 1];
        const outer = [0, 1, 2, 3].map(function() { return bx(1, 1, 0.034, mGilt, 0, 0, 0.008, f); });
        const inner = [0, 1, 2, 3].map(function() { return bx(1, 1, 0.022, mGilt, 0, 0, 0.006, f); });
        const rosettes = [0, 1, 2, 3].map(function() { const r = sp(0.027, mGilt, 0, 0, 0.022, f); r.scale.z = 0.55; sp(0.009, mBrass, 0, 0, 0.034, f); return r; });
        const rosCore = f.children.slice(-8).filter(function(c, k) { return k % 2 === 1; });
        const crest = new THREE.Group(); f.add(crest);
        sp(0.026, mGilt, 0, 0.016, 0.01, crest).scale.set(1.5, 0.8, 0.5);
        sp(0.012, mBrass, 0, 0.036, 0.016, crest);
        [-1, 1].forEach(function(q) { const lf = sp(0.014, mGilt, q * 0.04, 0.008, 0.008, crest); lf.scale.set(1.9, 0.6, 0.5); lf.rotation.z = q * 0.5; });
        const plaque = bx(0.08, 0.018, 0.006, mBrass, 0, 0, 0.026, f);
        function fit(w, h) {                      // le cadre épouse les proportions de l'image : jamais déformée
            const hx = w / 2 + M, hy = h / 2 + M;
            photo.scale.set(w, h, 1); board.scale.set(2 * hx, 2 * hy, 1); glassMesh.scale.set(w, h, 1);
            const ox = hx + IN + OUT, oy = hy + IN + OUT;
            back.scale.set(2 * ox, 2 * oy, 1);
            [[outer, OUT / 2 + IN, 0.034], [inner, IN / 2, 0.022]].forEach(function(set) {
                const off = set[1], bars = set[0], thick = set[0] === outer ? OUT : IN;
                bars[0].scale.set(2 * (hx + off + thick / 2), thick, 1); bars[0].position.y = hy + off;
                bars[1].scale.set(2 * (hx + off + thick / 2), thick, 1); bars[1].position.y = -hy - off;
                bars[2].scale.set(thick, 2 * (hy + off + thick / 2), 1); bars[2].position.x = -hx - off;
                bars[3].scale.set(thick, 2 * (hy + off + thick / 2), 1); bars[3].position.x = hx + off;
            });
            rosettes.forEach(function(r, k) {
                const x = (k % 2 ? 1 : -1) * (hx + IN + OUT / 2), y = (k < 2 ? 1 : -1) * (hy + IN + OUT / 2);
                r.position.x = x; r.position.y = y; rosCore[k].position.x = x; rosCore[k].position.y = y;
            });
            crest.position.y = oy; plaque.position.y = -(hy + IN + OUT / 2);
            f.position.set(side * 0.23, TOP + 0.085 + oy, -0.07);
        }
        fit(0.22, 0.3);
        loader.load(url, function(t) {
            setSRGB(t);
            const r = t.image.width / t.image.height;
            const w = Math.min(0.26, 0.34 * r);
            fit(w, w / r);
            photoMat.map = t; photoMat.color.setHex(0xbbbbbb); photoMat.needsUpdate = true;
        }, undefined, function() { console.warn('[souvenirs] image introuvable : ' + url); });
        bx(0.12, 0.03, 0.06, mDark, side * 0.23, TOP + 0.045, -0.07);         // petit support
        cy(0.012, 0.016, 0.07, mBrass, side * 0.23, TOP + 0.065, -0.085);
        hitZone(0.42, 0.52, 0.05, side * 0.23, TOP + 0.3, -0.05, 'photo', i);
        reveal(aFrame, root.children.length, side * 0.23, TOP + 0.3, -0.07, 1.7 + i * 0.3);
    });

    // ── LE LIVRE sur son coussin de velours
    const aBook = root.children.length;
    const cushion = sp(0.16, mVelvet, 0, TOP + 0.022, 0.1);
    cushion.scale.set(1.15, 0.17, 0.82);
    [-1, 1].forEach(function(s) { [-1, 1].forEach(function(t) { sp(0.012, mBrass, s * 0.15, TOP + 0.018, 0.1 + t * 0.09); }); });
    const book = new THREE.Group();
    book.position.set(0, TOP + 0.052, 0.1);
    book.rotation.set(0.16, -0.14, 0);
    root.add(book);
    const cover = tex(512, 360, function(g, w, h) {
        g.fillStyle = '#1f3d34'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 1400; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.1)'; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
        g.strokeStyle = '#d4af5a'; g.lineWidth = 6; g.strokeRect(22, 22, w - 44, h - 44); g.lineWidth = 2; g.strokeRect(36, 36, w - 72, h - 72);
        g.fillStyle = '#e6c46e'; g.textAlign = 'center';
        g.font = 'bold 46px Georgia, serif'; g.fillText('In Search of', w / 2, 128); g.fillText('Lost Time', w / 2, 188);
        g.font = 'italic 30px Georgia, serif'; g.fillText('Marcel Proust', w / 2, 276);
    });
    const mLeather = mat(0x1f3d34, 20);
    bx(0.25, 0.008, 0.18, mLeather, 0, -0.022, 0, book);
    bx(0.238, 0.034, 0.168, mCream, 0.004, -0.001, 0, book);
    bx(0.25, 0.008, 0.18, mLeather, 0, 0.02, 0, book);
    bx(0.012, 0.05, 0.18, mLeather, -0.123, -0.001, 0, book);
    add(new THREE.PlaneGeometry(0.248, 0.178), mat(0xffffff, 25, { map: cover }), 0, 0.0245, 0, book).rotation.x = -Math.PI / 2;
    bx(0.014, 0.002, 0.07, mat(0xb0304a, 20), 0.05, -0.012, 0.11, book);        // marque-page
    hitZone(0.52, 0.34, 0.44, 0, TOP + 0.13, 0.12, 'book', 0);
    reveal(aBook, root.children.length, 0, TOP + 0.03, 0.1, 2.9);

    // ── BOUGIES, FLEURS SÉCHÉES, GUIRLANDE
    const flames = [];
    [[-0.5, 0.15, 0.13], [-0.42, 0.17, 0.08], [0.5, 0.15, 0.11]].forEach(function(c, i) {
        const aCandle = root.children.length;
        cy(0.034, 0.04, 0.012, mBrass, c[0], TOP + 0.006, c[1]);
        cy(0.019, 0.021, c[2], mCream, c[0], TOP + 0.012 + c[2] / 2, c[1]);
        const fl = sp(0.012, glow(0xffc255), c[0], TOP + c[2] + 0.03, c[1]);
        const halo = sp(0.032, glow(0xff9a30, { transparent: true, opacity: 0.16, depthWrite: false }), c[0], TOP + c[2] + 0.03, c[1]);
        flames.push({ f: fl, h: halo, phase: i * 2.1 });
        reveal(aCandle, root.children.length, c[0], TOP, c[1], 3.3 + i * 0.2);
    });
    const mStem = mat(0x6a6a44, 4), petals = [mat(0xc9808e, 6), mat(0xe8c9b8, 6), mat(0x9a7aa8, 6)];
    const aFlowers = root.children.length;
    cy(0.032, 0.024, 0.09, mat(0x9fb4b8, 80), 0.34, TOP + 0.045, 0.14);
    for (let i = 0; i < 11; i++) {
        const a = i * 2.4, r = 0.015 + (i % 4) * 0.016, h = 0.17 + (i % 3) * 0.03;
        const st = cy(0.0018, 0.0018, h, mStem, 0.34 + Math.cos(a) * r / 2, TOP + 0.05 + h / 2, 0.14 + Math.sin(a) * r / 2);
        st.rotation.set(Math.sin(a) * r * 3, 0, -Math.cos(a) * r * 3);
        sp(0.016, petals[i % 3], 0.34 + Math.cos(a) * r * 1.4, TOP + 0.05 + h, 0.14 + Math.sin(a) * r * 1.4).scale.y = 0.75;
    }
    reveal(aFlowers, root.children.length, 0.34, TOP, 0.14, 3.5);
    const bulbs = [];
    for (let i = 0; i <= 22; i++) {
        const u = i / 22 * 2 - 1;
        const b = sp(0.011, glow(0xffd98a), u * 0.6, TOP + 1.42 - Math.abs(u) * 0.36 - 0.015 * Math.abs(Math.sin(i * 1.6)), 0.035);
        bulbs.push(b);
    }

    // ══ LE RIDEAU ═══════════════════════════════════════════════════════════
    // Fermé tant que la boîte à musique n'a JAMAIS joué : on ne voit que le petit théâtre et ses rideaux rouges.
    // À la 1re musique (événement 'illusion-musicbox-play'), il s'ouvre doucement (le bas de l'étoffe traîne, des vagues la parcourent),
    // une lueur chaude sort de la scène, des étincelles montent, puis cadres, phrase, livre, bougies, fleurs et guirlande apparaissent un à un.
    // État gardé dans Illusion.store ('memory-curtain-v1'). Pour le revoir : IllusionCurtain.replay() dans la console du navigateur.
    function storeOpened() {
        try { return !!(window.Illusion && window.Illusion.store && window.Illusion.store.get(CURTAIN_KEY, false)); } catch (e) { return false; }
    }
    function smooth01(x) { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
    function easeOutBack(x) { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }

    // c = 0 fermé … 1 ouvert. À c = 1 la forme est EXACTEMENT celle du rideau d'origine (retenu par l'embrasse).
    function shapeCurtain(cu, c, time) {
        const p = cu.g.attributes.position, b = cu.base, s = cu.s;
        for (let i = 0; i < p.count; i++) {
            const u = b[i * 3] + 0.5, y = b[i * 3 + 1];
            let k = (c - (0.49 - y) / 0.98 * 0.24) / 0.76;                    // le bas de l'étoffe est en retard sur le haut
            k = k < 0 ? 0 : k > 1 ? 1 : k; k = k * k * (3 - 2 * k);
            const tie = Math.exp(-Math.pow((y + 0.1) / 0.17, 2));
            const wOpen = 0.17 * (1 - 0.62 * tie) + (y > 0 ? y * 0.05 : 0);    // largeur ouvert (identique à l'ancien rideau)
            const w = 0.56 + (wOpen - 0.56) * k;                                // fermé : 0,56 par panneau, ils se rejoignent au milieu
            const swing = Math.sin(Math.PI * k);                                // 0 fermé, 0 ouvert, max pendant le mouvement
            const z = Math.sin(u * Math.PI * 7) * (0.016 + 0.014 * (1 - k))      // plis plus marqués quand l'étoffe est tendue
                + swing * (0.03 * Math.sin(Math.PI * u) + 0.012 * Math.sin(u * 11 - k * 9 + y * 3))   // le rideau se gonfle et ondule en glissant
                + (1 - k) * 0.0035 * Math.sin(time * 1.3 + u * 6 + y * 2);      // petit souffle quand il est fermé
            p.setXYZ(i, s * (0.53 - u * w), y, z);
        }
        p.needsUpdate = true;
        cu.g.computeVertexNormals();
        const r = smooth01((c - 0.72) / 0.28);                                  // l'embrasse se met en place à la fin
        cu.ring.visible = r > 0.001; cu.ring.scale.setScalar(Math.max(0.001, r));
    }
    function applyPops(time) {
        pops.forEach(function(p) {
            const x = Math.max(0, Math.min(1, (time - p.t0) / 0.95));
            p.g.visible = x > 0;
            p.g.scale.setScalar(Math.max(0.0001, x >= 1 ? 1 : easeOutBack(x)));
            p.g.position.set(p.x, p.y - (1 - x) * 0.05, p.z);                 // ils montent un peu en gonflant
        });
    }
    // guirlande : s'allume ampoule par ampoule
    const bulbK = bulbs.map(function() { return 0; });
    function applyBulbs(time) { bulbs.forEach(function(b, i) { bulbK[i] = smooth01((time - (3.8 + i * 0.07)) / 0.35); }); }

    // étincelles dorées + lueur chaude
    const dotTex = tex(64, 64, function(g, w, h) {
        const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
        r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = r; g.fillRect(0, 0, w, h);
    });
    const NS = 90, sPos = new Float32Array(NS * 3), sCol = new Float32Array(NS * 3), seeds = [];
    for (let i = 0; i < NS; i++) seeds.push({ x: (Math.random() - 0.5) * 0.95, y: TOP + 0.08 + Math.random() * 0.85, z: -0.06 + Math.random() * 0.3,
        vx: (Math.random() - 0.5) * 0.05, vy: 0.035 + Math.random() * 0.08, ph: Math.random() * 6.28, b: 1.6 + Math.random() * 2.6, life: 2.4 + Math.random() * 3 });
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    sGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
    const sparks = new THREE.Points(sGeo, new THREE.PointsMaterial({ size: 0.03, map: dotTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    sparks.frustumCulled = false; sparks.visible = false; root.add(sparks);
    const stageGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: 0xffc878, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    stageGlow.position.set(0, TOP + 0.5, -0.17); stageGlow.scale.set(1.5, 1.5, 1); stageGlow.visible = false; root.add(stageGlow);
    function applyFx(time) {
        let any = false;
        for (let i = 0; i < NS; i++) {
            const d = seeds[i], age = time - (1.5 + d.b * 0.6), k = age / d.life;
            if (k <= 0 || k >= 1) { sCol[i * 3] = sCol[i * 3 + 1] = sCol[i * 3 + 2] = 0; continue; }
            any = true;
            const f = Math.sin(Math.PI * k) * (0.65 + 0.35 * Math.sin(age * 9 + d.ph));
            sPos[i * 3] = d.x + d.vx * age + Math.sin(age * 1.3 + d.ph) * 0.02; sPos[i * 3 + 1] = d.y + d.vy * age; sPos[i * 3 + 2] = d.z;
            sCol[i * 3] = f; sCol[i * 3 + 1] = f * 0.82; sCol[i * 3 + 2] = f * 0.45;
        }
        sparks.visible = any;
        sGeo.attributes.position.needsUpdate = true; sGeo.attributes.color.needsUpdate = true;
        const gl = smooth01((time - 1.2) / 1.6) * (1 - smooth01((time - 3.8) / 4.5)) * 0.55;
        stageGlow.visible = gl > 0.002; stageGlow.material.opacity = gl;
    }

    // son : étoffe qui glisse, puis petit scintillement
    function curtainSound() {
        try {
            const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
            if (!actx) actx = new AC();
            if (actx.state === 'suspended') actx.resume();
            const T = actx.currentTime, dur = CURTAIN_OPEN_DUR + 0.4;
            const n = Math.floor(actx.sampleRate * dur), buf = actx.createBuffer(1, n, actx.sampleRate), dd = buf.getChannelData(0);
            let lp = 0;
            for (let k = 0; k < n; k++) { lp += ((Math.random() * 2 - 1) - lp) * 0.18; dd[k] = lp * 1.6; }   // bruit adouci = froissement de velours
            const src = actx.createBufferSource(), fl = actx.createBiquadFilter(), g = actx.createGain();
            src.buffer = buf; fl.type = 'bandpass'; fl.Q.value = 0.7;
            fl.frequency.setValueAtTime(380, T); fl.frequency.exponentialRampToValueAtTime(1500, T + dur * 0.55); fl.frequency.exponentialRampToValueAtTime(520, T + dur);
            g.gain.setValueAtTime(0.0001, T); g.gain.exponentialRampToValueAtTime(0.3, T + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, T + dur);
            src.connect(fl); fl.connect(g); g.connect(actx.destination); src.start(T);
            [88, 91, 95, 100, 103].forEach(function(m, k) {
                const osc = actx.createOscillator(), og = actx.createGain(), t0 = T + 1.7 + k * 0.15;
                osc.type = 'sine'; osc.frequency.value = 440 * Math.pow(2, (m - 69) / 12);
                og.gain.setValueAtTime(0.0001, t0); og.gain.exponentialRampToValueAtTime(0.03, t0 + 0.01); og.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.3);
                osc.connect(og); og.connect(actx.destination); osc.start(t0); osc.stop(t0 + 1.4);
            });
        } catch (e) {}
    }

    let cState = 'open', cT = 0, cWait = -1, cSway = 0, cLate = false;   // toujours ouvert au départ
    function setBulbsVisible() { bulbs.forEach(function(b, i) { b.visible = bulbK[i] > 0.001; }); }
    function openInstant() {
        cState = 'open'; cWait = -1; cT = 99;
        curtains.forEach(function(cu) { shapeCurtain(cu, 1, 0); });
        applyPops(99); applyBulbs(99); setBulbsVisible(); applyFx(99);
    }
    function closeInstant(silent) {
        cState = 'closed'; cWait = -1; cT = 0;
        curtains.forEach(function(cu) { shapeCurtain(cu, 0, 0); });
        applyPops(-1); applyBulbs(-1); setBulbsVisible(); applyFx(-1);
        if (silent !== true) { try { window.Illusion.store.set(CURTAIN_KEY, false); } catch (e) {} }
    }
    function startOpening() {
        cState = 'opening'; cT = 0;
        try { window.Illusion.store.set(CURTAIN_KEY, true); } catch (e) {}      // gardé tout de suite : si on recharge en plein milieu, il est ouvert
        curtainSound();
    }
    if (cState === 'open') openInstant(); else closeInstant(true);      // à la construction on n'écrit rien dans l'état sauvegardé
    window.addEventListener('illusion-musicbox-play', function() { if (cState === 'closed' && cWait < 0) cWait = 1.4; });   // la musique commence, puis le rideau s'ouvre
    window.IllusionCurtain = {
        replay: function() { closeInstant(); cWait = 0.3; },
        open: function() { if (cState === 'closed') cWait = 0.01; },
        reset: function() { closeInstant(); },
        state: function() { return cState; }
    };
    function curtainTick(dt, time) {
        if (!cLate) { cLate = true; if (cState === 'closed' && cWait < 0 && storeOpened()) openInstant(); }   // le magasin d'état peut arriver un peu après la construction
        if (cState === 'closed') {
            if (cWait >= 0) { cWait -= dt; if (cWait < 0) startOpening(); return; }
            if (camera.position.distanceTo(root.position) < 6) {                 // petit souffle dans le rideau fermé, seulement si on est près
                cSway += dt;
                if (cSway > 0.05) { cSway = 0; curtains.forEach(function(cu) { shapeCurtain(cu, 0, time); }); }
            }
            return;
        }
        if (cState !== 'opening') return;
        cT += dt;
        const x = Math.min(1, cT / CURTAIN_OPEN_DUR), c = x * x * x * (x * (x * 6 - 15) + 10);
        if (x < 1 || cT < CURTAIN_OPEN_DUR + dt * 2) curtains.forEach(function(cu) { shapeCurtain(cu, c, time); });
        applyPops(cT); applyBulbs(cT); setBulbsVisible(); applyFx(cT);
        if (cT > 10) openInstant();
    }

    
    // ── AFFICHAGE À L'ÉCRAN (photo en grand / lecture du livre)
    let overlay = null;
    function el(tag, css, text, parent) {
        const e = document.createElement(tag);
        e.style.cssText = css || '';
        if (text) e.textContent = text;
        if (parent) parent.appendChild(e);
        return e;
    }
    // Gros boutons faciles à toucher (téléphone compris)
    const BTN = 'font:clamp(16px,4.4vw,20px) Georgia,serif;color:#f3e6c8;background:#4a2c1c;border:1px solid #c9a24e;border-radius:24px;padding:10px 24px;min-height:46px;box-sizing:border-box;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;';
    function close() {
        if (!overlay) return;
        document.body.removeChild(overlay); overlay = null;
        window.removeEventListener('keydown', onKey, true);
        if (window.BTLocks) window.BTLocks.delete('memory-overlay');      // le joueur peut de nouveau bouger
    }
    function onKey(e) {
        e.stopPropagation();
        if (e.key === 'Escape') close();
        else if (overlay && overlay.turn) { if (e.key === 'ArrowRight') overlay.turn(1); if (e.key === 'ArrowLeft') overlay.turn(-1); }
    }
    function openOverlay() {
        close();
        if (document.exitPointerLock) { try { document.exitPointerLock(); } catch (e) {} }
        // IMPORTANT : cet écran NE COUVRE PAS les boutons de world_base.html (Home / Position / Items / Map / argent / cœur en haut, joysticks en bas).
        // Il s'arrête 70 px au-dessus du bas de la page (la barre des joysticks) et passe SOUS les boutons du haut (z-index 10 < 30), avec une marge en haut.
        overlay = el('div', 'position:fixed;left:0;right:0;top:0;bottom:70px;z-index:10;background:rgba(12,8,18,0.92);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:62px 12px 12px;box-sizing:border-box;overflow:auto;', '', document.body);
        if (window.BTLocks) window.BTLocks.add('memory-overlay');           // pendant la lecture, les joysticks ne déplacent plus le joueur
        ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'wheel', 'click'].forEach(function(n) {
            overlay.addEventListener(n, function(e) { e.stopPropagation(); });
        });
        window.addEventListener('keydown', onKey, true);
        return overlay;
    }
    function showPhoto(i) {
        const box = openOverlay(), url = MEMORY_PHOTOS[i];
        const img = el('img', 'max-width:92vw;max-height:calc(100vh - 70px - 62px - 120px);object-fit:contain;border:10px solid #b8923e;border-radius:4px;box-shadow:0 0 60px rgba(255,200,120,0.35);', '', box);
        img.src = url; img.alt = 'memory ' + (i + 1);
        const bar = el('div', 'display:flex;gap:12px;', '', box);
        const dl = el('a', BTN, '⬇ Download', bar);
        dl.href = url; dl.download = url.split('/').pop();
        el('button', BTN, '✕ Close', bar).onclick = close;
        box.addEventListener('click', function(e) { if (e.target === box) close(); });
    }
    // ── LE LIVRE : le PDF s'ouvre comme un vrai livre (deux pages, feuille qui se tourne), lu par pdf.js
    const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
    let pdfLib = null, pdfDoc = null, actx = null;
    function loadPdf() {
        if (pdfDoc) return pdfDoc;
        pdfDoc = new Promise(function(res, rej) {
            function go() {
                fetch(PDFJS + 'pdf.worker.min.js').then(function(r) { return r.text(); }).then(function(t) {      // worker via blob : marche aussi hors du site du CDN
                    window.pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([t], { type: 'text/javascript' }));
                    return window.pdfjsLib.getDocument({ url: encodeURI(MEMORY_PDF) }).promise;
                }).then(res, rej);
            }
            if (window.pdfjsLib) return go();
            const sc = document.createElement('script');
            sc.src = PDFJS + 'pdf.min.js'; sc.onload = go; sc.onerror = rej;
            document.head.appendChild(sc);
        });
        pdfDoc.catch(function() { pdfDoc = null; });
        return pdfDoc;
    }
    function pageSound() {                      // froissement de papier
        try {
            const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
            if (!actx) actx = new AC();
            if (actx.state === 'suspended') actx.resume();
            const n = Math.floor(actx.sampleRate * 0.4), b = actx.createBuffer(1, n, actx.sampleRate), d = b.getChannelData(0);
            for (let k = 0; k < n; k++) { const u = k / n; d[k] = (Math.random() * 2 - 1) * Math.sin(Math.PI * u) * (0.5 + 0.5 * Math.sin(k * 0.002)); }
            const src = actx.createBufferSource(), fl = actx.createBiquadFilter(), g = actx.createGain();
            src.buffer = b; fl.type = 'bandpass'; fl.frequency.value = 2600; fl.Q.value = 0.5; g.gain.value = 0.16;
            src.connect(fl); fl.connect(g); g.connect(actx.destination); src.start();
        } catch (e) {}
    }
    // ── LE LIVRE : même apparence que les autres livres. Le texte est lu dans le PDF puis coulé page après page.
    const BOOK_CSS = '.mbk{position:fixed;left:0;top:0;width:100%;height:100%;z-index:200;display:flex;align-items:center;justify-content:center;background:rgba(6,4,4,.84);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);font-family:Georgia,serif}' +
        '.mbk-book{position:relative;display:flex;width:min(94vw,124.7vh,1000px);aspect-ratio:1.45/1}' +
        '.mbk-page{position:relative;width:50%;height:100%;padding:6% 6.5% 8%;box-sizing:border-box;background:linear-gradient(100deg,#e6d7b6,#efe3c6 40%,#e4d4af);cursor:pointer}' +
        '.mbk-left{border-radius:6px 0 0 6px;box-shadow:0 22px 50px rgba(0,0,0,.6),inset -22px 0 26px -16px rgba(60,35,10,.45)}' +
        '.mbk-right{border-radius:0 6px 6px 0;box-shadow:0 22px 50px rgba(0,0,0,.6),inset 22px 0 26px -16px rgba(60,35,10,.45)}' +
        '.mbk-text{width:100%;height:100%;overflow:hidden;color:#2a1d12;line-height:1.65;text-align:left;overflow-wrap:break-word;transition:opacity .12s}' +
        '.mbk-text p{margin:0 0 1.65em}.mbk-turning .mbk-text{opacity:0}' +
        '.mbk-num{position:absolute;left:0;right:0;bottom:3.2%;text-align:center;font-size:12px;color:rgba(60,40,20,.55)}' +
        '.mbk-nav{position:absolute;bottom:2.5%;width:40px;height:40px;border-radius:50%;border:1px solid rgba(60,40,20,.35);background:rgba(240,228,200,.75);color:#3a2616;font:24px/1 Georgia,serif;cursor:pointer;padding:0;z-index:2}' +
        '.mbk-nav:disabled{opacity:.25;cursor:default}' +
        '.mbk-close{position:absolute;top:14px;right:16px;width:44px;height:44px;border-radius:50%;border:1px solid rgba(214,174,92,.5);background:rgba(20,10,10,.7);color:#e8d6a8;font:20px/1 Arial,sans-serif;cursor:pointer;padding:0}' +
        // couverture : le livre arrive FERMÉ, on clique dessus pour l'ouvrir
        '.mbk-book{perspective:1800px;transition:transform 1s cubic-bezier(.45,0,.2,1)}' +
        '.mbk-closed{transform:translateX(-25%)}.mbk-closed .mbk-left,.mbk-closed .mbk-nav{visibility:hidden}' +
        '.mbk-cover{position:absolute;left:50%;top:0;width:50%;height:100%;transform-origin:left center;transform-style:preserve-3d;transition:transform 1s cubic-bezier(.45,0,.2,1);cursor:pointer;z-index:3}' +
        '.mbk-cover>div{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;box-sizing:border-box}' +
        '.mbk-front{border-radius:0 6px 6px 0;background:radial-gradient(120% 90% at 30% 20%,#2f5a4c,#1f3d34 55%,#10241e);box-shadow:inset 0 0 40px rgba(0,0,0,.55),0 22px 50px rgba(0,0,0,.6);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9%;text-align:center;color:#e6c46e;padding:12%}' +
        '.mbk-front::before{content:"";position:absolute;inset:6% 8%;border:2px solid rgba(214,174,92,.8);border-radius:3px}' +
        '.mbk-front b{font-size:clamp(24px,5.5vh,44px);line-height:1.3}.mbk-front i{font-size:clamp(16px,3vh,24px)}' +
        '.mbk-back{transform:rotateY(180deg);border-radius:6px 0 0 6px;background:linear-gradient(100deg,#e6d7b6,#efe3c6 40%,#e4d4af)}' +
        '.mbk-open .mbk-cover{transform:rotateY(-180deg);pointer-events:none}.mbk-done .mbk-cover{visibility:hidden}' +
        '.mbk-one.mbk-closed{transform:none}.mbk-one .mbk-cover{left:0;width:100%}.mbk-one.mbk-closed .mbk-page{visibility:hidden}.mbk-one.mbk-open .mbk-cover{opacity:0;transition:transform 1s,opacity .8s}' +
        '.mbk-one{width:min(94vw,65vh,520px);aspect-ratio:.74/1}.mbk-one .mbk-left{width:100%;border-radius:6px}.mbk-one .mbk-right{display:none}';

    const textCache = {};
    function pageWords(pdf, n) {            // mots de la page n du PDF ; p = le mot commence un paragraphe
        if (textCache[n]) return textCache[n];
        textCache[n] = pdf.getPage(n).then(function(pg) { return pg.getTextContent(); }).then(function(tc) {
            const lines = [];
            let cur = null;
            tc.items.forEach(function(it) {
                if (!it.str) return;
                const x = it.transform[4], y = it.transform[5];
                if (!cur || Math.abs(cur.y - y) > 2) { cur = { x: x, y: y, s: '' }; lines.push(cur); }
                cur.s += it.str;
            });
            const full = lines.filter(function(l) { return l.s.trim() && !/^\s*\d+\s*$/.test(l.s); });
            const left = Math.min.apply(null, full.map(function(l) { return l.x; }));
            const gaps = full.slice(1).map(function(l, i) { return full[i].y - l.y; }).filter(function(g) { return g > 0; }).sort(function(a, b) { return a - b; });
            const gap = gaps[Math.floor(gaps.length / 2)] || 14;
            const words = [];
            full.forEach(function(l, i) {
                const para = l.x > left + 6 || (i > 0 && full[i - 1].y - l.y > gap * 1.5);
                const w = l.s.trim().split(/\s+/);
                // mot coupé par un trait d'union en fin de ligne (chestnut-/tree) : on le recolle
                if (!para && words.length && /-$/.test(words[words.length - 1].w)) words[words.length - 1].w += w.shift();
                w.forEach(function(t, k) { words.push({ w: t, p: para && !k }); });
            });
            return words;
        });
        textCache[n].catch(function() { delete textCache[n]; });
        return textCache[n];
    }
    function showBook() {
        const box = openOverlay();
        box.style.cssText = '';
        box.className = 'mbk';
        if (!document.getElementById('memory-css')) {
            const st = document.createElement('style'); st.id = 'memory-css';
            st.textContent = BOOK_CSS;
            document.head.appendChild(st);
        }
        const x = el('button', '', '✕', box); x.className = 'mbk-close'; x.onclick = close;
        const status = el('div', 'color:#e9dcb8;font-size:22px;text-align:center;padding:20px;', 'Opening the book…', box);
        box.addEventListener('click', function(e) { if (e.target === box) close(); });
        loadPdf().then(function(pdf) {
            if (overlay !== box) return;
            status.remove();
            const N = pdf.numPages, single = window.innerWidth < 720;
            const book = el('div', '', '', box); book.className = 'mbk-book mbk-closed' + (single ? ' mbk-one' : '');
            const faces = ['left', 'right'].map(function(side) {
                const s = el('section', '', '', book); s.className = 'mbk-page mbk-' + side;
                const t = el('div', '', '', s); t.className = 'mbk-text';
                const num = el('span', '', '', s); num.className = 'mbk-num';
                return { page: s, text: t, num: num };
            });
            const prev = el('button', 'left:1.5%;', '‹', book), next = el('button', (single ? 'right' : 'right') + ':1.5%;', '›', book);
            prev.className = next.className = 'mbk-nav';
            function sizeText() {
                const px = Math.max(14, Math.min(19, Math.round(faces[0].page.offsetWidth * 0.041)));
                faces.forEach(function(f) { f.text.style.fontSize = px + 'px'; });
            }
            sizeText();

            const cover = el('div', '', '', book); cover.className = 'mbk-cover';
            const front = el('div', '', '', cover); front.className = 'mbk-front';
            el('b', '', 'In Search of Lost Time', front); el('i', '', 'Marcel Proust', front);
            el('div', '', '', cover).className = 'mbk-back';
            function openCover() {
                if (!book.classList.contains('mbk-closed')) return;
                book.classList.remove('mbk-closed'); book.classList.add('mbk-open'); pageSound();
                setTimeout(function() { book.classList.add('mbk-done'); }, 1000);
            }
            cover.onclick = openCover;

            // position dans le texte : page n du PDF, mot i
            function same(a, b) { return a.n === b.n && a.i === b.i; }
            function ahead(c) {                 // le mot à la position c, puis la position d'après
                return pageWords(pdf, c.n).then(function(ws) {
                    if (c.i < ws.length) return { word: ws[c.i], at: c, next: { n: c.n, i: c.i + 1 } };
                    return c.n < N ? ahead({ n: c.n + 1, i: 0 }) : null;
                });
            }
            function behind(c) {                // le mot juste avant la position c
                return pageWords(pdf, c.n).then(function(ws) {
                    const i = Math.min(c.i, ws.length) - 1;
                    if (i >= 0) return { word: ws[i], at: { n: c.n, i: i } };
                    return c.n > 1 ? behind({ n: c.n - 1, i: 1e9 }) : null;
                });
            }
            function html(target, words) {
                target.textContent = '';
                let p = null;
                words.forEach(function(w) {
                    if (!p || w.p) p = el('p', '', w.w, target); else p.textContent += ' ' + w.w;
                });
            }
            // remplit une page (invisible) depuis le curseur, en avant (dir=1) ou en arrière (dir=-1)
            function fill(cursor, dir) {
                const probe = el('div', 'position:absolute;left:0;top:0;visibility:hidden;', '', faces[0].page);
                probe.className = 'mbk-text';
                probe.style.fontSize = faces[0].text.style.fontSize;
                probe.style.width = faces[0].text.offsetWidth + 'px';
                probe.style.height = faces[0].text.offsetHeight + 'px';
                const words = [];
                let c = cursor;
                function more() {
                    return (dir > 0 ? ahead(c) : behind(c)).then(function(r) {
                        if (!r) return;
                        if (dir > 0) words.push(r.word); else words.unshift(r.word);
                        html(probe, words);
                        const last = probe.lastChild;
                        if (last.offsetTop + last.offsetHeight - probe.firstChild.offsetTop > probe.clientHeight && words.length > 1) {
                            if (dir > 0) words.pop(); else words.shift();
                            return;
                        }
                        c = dir > 0 ? r.next : r.at;
                        return more();
                    });
                }
                return more().then(function() { probe.remove(); return { words: words, start: dir > 0 ? cursor : c, end: dir > 0 ? c : cursor }; });
            }

            let start = { n: 1, i: 0 }, shown = [], busy = true;
            try {
                start.n = Math.max(1, Math.min(N, parseInt(localStorage.getItem('escape-game.book-page'), 10) || 1));
                start.i = parseInt(localStorage.getItem('escape-game.book-word'), 10) || 0;
            } catch (e) {}
            function show(cursor) {
                start = cursor;
                try { localStorage.setItem('escape-game.book-page', cursor.n); localStorage.setItem('escape-game.book-word', cursor.i); } catch (e) {}
                return fill(cursor, 1).then(function(a) {
                    return (single ? Promise.resolve(null) : fill(a.end, 1)).then(function(b) {
                        shown = b ? [a, b] : [a];
                        shown.forEach(function(s, k) {
                            html(faces[k].text, s.words);
                            faces[k].num.textContent = s.words.length ? s.start.n : '';
                        });
                        prev.disabled = cursor.n === 1 && cursor.i === 0;
                        return ahead(shown[shown.length - 1].end).then(function(r) { next.disabled = !r; });
                    });
                });
            }
            function flip(dir) {
                if (book.classList.contains('mbk-closed')) { if (dir > 0) openCover(); return; }
                if (busy || (dir > 0 ? next.disabled : prev.disabled)) return;
                busy = true; pageSound();
                book.classList.add('mbk-turning');
                const target = dir > 0 ? Promise.resolve(shown[shown.length - 1].end)
                    : fill(start, -1).then(function(a) { return single ? a.start : fill(a.start, -1).then(function(b) { return b.start; }); });
                target.then(show).catch(function() {}).then(function() { book.classList.remove('mbk-turning'); busy = false; });
            }
            box.turn = flip;
            prev.onclick = function() { flip(-1); }; next.onclick = function() { flip(1); };
            faces[0].page.onclick = function(ev) {
                const r = faces[0].page.getBoundingClientRect();
                flip(single && ev.clientX > r.left + r.width / 2 ? 1 : -1);
            };
            faces[1].page.onclick = function() { flip(1); };
            return show(start).then(function() { busy = false; });
        }).catch(function(err) {
            console.warn('[memory book]', err);
            if (overlay !== box) return;
            box.appendChild(status);
            status.textContent = 'The book could not be found (' + MEMORY_PDF + ') or cannot be opened here.';
        });
    }

    // ── CLIC / SURVOL
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    function pick(ev) {
        if (!(cState === 'open' || (cState === 'opening' && cT > 6.4))) return null;      // rideau fermé : rien à toucher derrière
        if (o.canUse && !o.canUse()) return null;
        const r = canvas.getBoundingClientRect(), locked = !!document.pointerLockElement;
        if (locked) ndc.set(0, 0);
        else ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        const h = ray.intersectObjects(hits, false);
        return h.length && h[0].distance <= 3.2 ? h[0].object.userData : null;
    }
    let downX = 0, downY = 0, hovering = false;
    canvas.addEventListener('pointerdown', function(ev) { downX = ev.clientX; downY = ev.clientY; });
    canvas.addEventListener('click', function(ev) {
        if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > (ev.pointerType === 'mouse' ? 8 : 24)) return;
        const k = pick(ev);
        if (!k) return;
        if (k.kind === 'photo') showPhoto(k.index); else showBook();
    });
    canvas.addEventListener('mousemove', function(ev) {
        const h = !!pick(ev);
        if (h) canvas.style.cursor = 'pointer'; else if (hovering) canvas.style.cursor = 'default';
        hovering = h;
    });

    let t = 0;
    return {
        root: root,
        isOpen: function() { return !!overlay; },
        update: function(dt) {
            t += dt;
            hung.forEach(function(h) { h.g.rotation.z = Math.sin(t * 1.1 + h.phase) * 0.07; h.g.rotation.y = Math.sin(t * 0.5 + h.phase) * 0.6; });
            flames.forEach(function(c) {
                const k = 1 + 0.18 * Math.sin(t * 11 + c.phase) + 0.12 * Math.sin(t * 17 + c.phase * 3);
                c.f.scale.set(0.8, 1.5 * k, 0.8); c.h.scale.setScalar(k);
            });
            bulbs.forEach(function(b, i) { b.scale.setScalar(Math.max(0.0001, bulbK[i] * (0.85 + 0.25 * Math.sin(t * 1.8 + i * 1.7)))); });
            curtainTick(dt, t);
        }
    };
}

const MUSIC_BOX_FILE = '';

function buildMusicBox(scene, o) {
    const camera = o.camera, canvas = o.canvas;
    const X = (o.x === undefined) ? 4.06 : o.x, Z = (o.z === undefined) ? 0.29 : o.z, TOP = (o.top === undefined) ? 1.10 : o.top;
    const BARE = !!o.bare;                       // true : pas de table à elle, elle est posée sur une autre table
    const root = new THREE.Group();
    root.position.set(X, 0, Z);
    root.rotation.y = Math.PI;
    scene.add(root);

    // La chambre est très sombre : une petite lueur propre à chaque matériau (sans ajouter de lumière dans la maison)
    function mat(color, shin, spec, extra) {
        const m = new THREE.MeshPhongMaterial(Object.assign({ color: color, shininess: shin || 10, specular: spec || 0x111111 }, extra || {}));
        m.emissive.copy(m.color).multiplyScalar(0.15);
        if (m.map && !m.transparent) m.emissiveMap = m.map;
        m.onBeforeCompile = function(sh) {      // ombrage doux dans la lueur : on voit les volumes même dans le noir
            sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
                '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 0.35 + 1.5 * pow(max(dot(normal, normalize(vec3(0.35, 0.75, 0.55))), 0.0), 2.0);');
        };
        m.customProgramCacheKey = function() { return 'music-box-v1'; };
        return m;
    }
    function tex(w, h, fn) {
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        fn(c.getContext('2d'), w, h);
        return new THREE.CanvasTexture(c);
    }
    const grain = tex(256, 256, function(g, w, h) {
        g.fillStyle = '#c9b49a'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 90; i++) {
            const y = Math.random() * h;
            g.strokeStyle = 'rgba(70,40,20,' + (0.08 + Math.random() * 0.25) + ')'; g.lineWidth = 0.5 + Math.random() * 2;
            g.beginPath(); g.moveTo(0, y);
            g.bezierCurveTo(w * 0.3, y + Math.random() * 10 - 5, w * 0.7, y + Math.random() * 10 - 5, w, y);
            g.stroke();
        }
    });
    grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
    grain.repeat.set(2.5, 2.5);

    const mTable = mat(0x8a5532, 40, 0x332010, { map: grain });
    const mBox = mat(0x7a3d28, 70, 0x55301c, { map: grain });
    const mBrass = mat(0xc9a24e, 80, 0xaa8844);
    const mSteel = mat(0xb8b8b0, 90, 0x999999);
    const mVelvet = mat(0x7c1830, 4, 0x1a0508);
    const mIvory = mat(0xefe3c8, 20, 0x222222);

    function add(parent, geo, m, x, y, z) {
        const me = new THREE.Mesh(geo, m);
        me.position.set(x || 0, y || 0, z || 0);
        parent.add(me);
        return me;
    }
    function ball(parent, r, m, x, y, z) { return add(parent, new THREE.SphereGeometry(r, 14, 10), m, x, y, z); }
    function cyl(parent, r0, r1, h, m, x, y, z) { return add(parent, new THREE.CylinderGeometry(r0, r1, h, 16), m, x, y, z); }
    // Plaque aux coins adoucis et aux bords biseautés (ni trop ronde, ni trop carrée). y = dessous de la plaque.
    function slab(parent, w, d, h, r, bv, m, x, y, z) {
        const sw = w - 2 * bv, sd = d - 2 * bv, a = -sw / 2, b = -sd / 2, s = new THREE.Shape();
        s.moveTo(a + r, b);
        s.lineTo(a + sw - r, b); s.quadraticCurveTo(a + sw, b, a + sw, b + r);
        s.lineTo(a + sw, b + sd - r); s.quadraticCurveTo(a + sw, b + sd, a + sw - r, b + sd);
        s.lineTo(a + r, b + sd); s.quadraticCurveTo(a, b + sd, a, b + sd - r);
        s.lineTo(a, b + r); s.quadraticCurveTo(a, b, a + r, b);
        const g = new THREE.ExtrudeGeometry(s, { depth: h - 2 * bv, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelSegments: 3, curveSegments: 8 });
        g.rotateX(-Math.PI / 2); g.translate(0, bv, 0);
        return add(parent, g, m, x, y, z);
    }

    if (!BARE) {
    // ── LA TABLE : plateau mouluré, ceinture, tiroir, pieds tournés, tablette basse
    slab(root, 0.64, 0.44, 0.032, 0.07, 0.01, mTable, 0, TOP - 0.032, 0);
    slab(root, 0.55, 0.35, 0.085, 0.02, 0.006, mTable, 0, TOP - 0.115, 0);
    slab(root, 0.30, 0.012, 0.055, 0.004, 0.003, mTable, 0, TOP - 0.102, 0.178);
    ball(root, 0.015, mBrass, 0, TOP - 0.074, 0.195);
    const legPts = [[0.011, 0], [0.019, 0.025], [0.012, 0.05], [0.015, 0.2], [0.024, 0.26], [0.014, 0.28], [0.02, 0.34], [0.027, 0.46], [0.018, 0.54], [0.025, 0.57], [0.025, 0.61]]
        .map(function(p) { return new THREE.Vector2(p[0], p[1]); });
    const legGeo = new THREE.LatheGeometry(legPts, 18);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function(c) { add(root, legGeo, mTable, c[0] * 0.245, 0, c[1] * 0.145).scale.y = (TOP - 0.11) / 0.61; });
    slab(root, 0.50, 0.30, 0.018, 0.05, 0.005, mTable, 0, 0.34, 0);

    }

    // Napperon en dentelle
    const lace = tex(256, 256, function(g) {
        g.translate(128, 128);
        g.fillStyle = 'rgba(240,232,214,0.95)';
        g.beginPath(); g.arc(0, 0, 108, 0, Math.PI * 2); g.fill();
        for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; g.beginPath(); g.arc(Math.cos(a) * 108, Math.sin(a) * 108, 15, 0, Math.PI * 2); g.fill(); }
        g.globalCompositeOperation = 'destination-out';
        [[110, 28, 4.5], [92, 30, 6], [72, 20, 7], [50, 16, 5]].forEach(function(r) {
            for (let i = 0; i < r[1]; i++) { const a = i / r[1] * Math.PI * 2; g.beginPath(); g.arc(Math.cos(a) * r[0], Math.sin(a) * r[0], r[2], 0, Math.PI * 2); g.fill(); }
        });
    });
    const doily = add(root, new THREE.PlaneGeometry(0.46, 0.38), mat(0xded4bd, 4, 0x111111, { map: lace, transparent: true, alphaTest: 0.4 }), 0, TOP + 0.001, 0.01);
    doily.rotation.x = -Math.PI / 2;

    // ── LA BOITE
    const music = new THREE.Group();
    music.position.set(-0.03, TOP + 0.003, 0.01);
    music.scale.setScalar(o.scale || 1.3);                  // boîte et danseuse plus grandes : on les voit bien
    root.add(music);
    const BW = 0.30, BD = 0.20;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function(c) { ball(music, 0.014, mBrass, c[0] * 0.125, 0.012, c[1] * 0.075); });
    slab(music, BW + 0.012, BD + 0.012, 0.018, 0.028, 0.005, mBox, 0, 0.02, 0);   // socle mouluré
    slab(music, BW - 0.008, BD - 0.008, 0.07, 0.022, 0.004, mBox, 0, 0.036, 0);   // coffre
    slab(music, BW + 0.004, BD + 0.004, 0.012, 0.026, 0.004, mBox, 0, 0.102, 0);  // rebord
    slab(music, BW - 0.03, BD - 0.03, 0.004, 0.018, 0.001, mVelvet, 0, 0.113, 0); // velours
    const DECK = 0.117;
    // filet de laiton et écusson de serrure en façade
    [0.048, 0.092].forEach(function(y) { add(music, new THREE.BoxGeometry(BW - 0.07, 0.0022, 0.002), mBrass, 0, y, BD / 2 - 0.003); });
    const plate = add(music, new THREE.CircleGeometry(0.016, 20), mBrass, 0, 0.07, BD / 2 - 0.002);
    plate.scale.set(0.85, 1.15, 1);
    add(music, new THREE.CircleGeometry(0.004, 10), mat(0x1a0f08), 0, 0.071, BD / 2 - 0.0015);

    // Couvercle ouvert : charnières à l'arrière, miroir ovale dans un cadre de laiton
    const lid = new THREE.Group();
    lid.position.set(0, 0.118, -BD / 2 + 0.006);
    lid.rotation.x = -0.18;                       // DÉJÀ OUVERT : le couvercle est relevé (plus besoin de cliquer pour l'ouvrir)
    music.add(lid);
    const panel = slab(lid, BW + 0.004, 0.19, 0.022, 0.028, 0.005, mBox, 0, 0, 0);
    panel.rotation.x = Math.PI / 2;                 // debout
    panel.position.set(0, 0.095, -0.011);
    const glass = tex(128, 128, function(g, w, h) {
        const gr = g.createLinearGradient(0, 0, w, h);
        gr.addColorStop(0, '#6d7f8c'); gr.addColorStop(0.42, '#c9d6dc'); gr.addColorStop(0.55, '#8d9ea8'); gr.addColorStop(1, '#4c5a66');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    const mirror = add(lid, new THREE.CircleGeometry(0.072, 36), mat(0xffffff, 120, 0xffffff, { map: glass }), 0, 0.098, 0.0125);
    mirror.scale.set(1.45, 1, 1);
    const ring = add(lid, new THREE.TorusGeometry(0.072, 0.005, 8, 48), mBrass, 0, 0.098, 0.0135);
    ring.scale.set(1.45, 1, 1);
    const load = function(k) { return !!(window.EscapeSave && window.EscapeSave.get(k, false)); };   // dans la partie : un reset l'efface
    const save = function(k) { if (window.EscapeSave) window.EscapeSave.set(k, true); };
    // « mystar » sur le miroir : apparaît quand la musique est finie
    const star = add(lid, new THREE.PlaneGeometry(0.19, 0.074), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: tex(360, 140, function(g, w, h) {
        g.font = 'italic 84px "Brush Script MT", "Segoe Script", cursive'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.shadowColor = '#8cb9ff'; g.shadowBlur = 18; g.fillStyle = '#10245c';
        g.fillText('mystar', w / 2, h / 2); g.fillText('mystar', w / 2, h / 2);
    }) }), 0, 0.142, 0.0195);
    star.visible = load('escape-mystar');
    [-0.09, 0.09].forEach(function(x) { const h = cyl(lid, 0.006, 0.006, 0.035, mBrass, x, 0, 0); h.rotation.z = Math.PI / 2; });

    // ── LA MANIVELLE (côté droit)
    cyl(music, 0.021, 0.021, 0.006, mBrass, BW / 2, 0.067, 0.025).rotation.z = Math.PI / 2;
    const crank = new THREE.Group();
    crank.position.set(BW / 2 + 0.006, 0.067, 0.025);
    music.add(crank);
    cyl(crank, 0.0055, 0.0055, 0.03, mSteel, 0.014, 0, 0).rotation.z = Math.PI / 2;
    add(crank, new THREE.BoxGeometry(0.006, 0.05, 0.01), mSteel, 0.03, 0.022, 0);
    cyl(crank, 0.003, 0.003, 0.02, mSteel, 0.042, 0.044, 0).rotation.z = Math.PI / 2;
    const grip = cyl(crank, 0.008, 0.008, 0.026, mIvory, 0.057, 0.044, 0);
    grip.rotation.z = Math.PI / 2;
    ball(crank, 0.008, mIvory, 0.07, 0.044, 0);
    // La manivelle est DÉJÀ posée sur l'axe de la boîte : plus aucun objet à trouver (avant : 'music_crank' cachée dans la peluche de l'armoire).
    const stub = cyl(music, 0.0045, 0.0045, 0.012, mSteel, BW / 2 + 0.009, 0.067, 0.025);
    stub.rotation.z = Math.PI / 2;
    let crankOn = load('escape-crank-on-box');
    crank.visible = crankOn; stub.visible = !crankOn;

    // ── LA BALLERINE (originale) : sur une pointe, l'autre pied au genou, bras en couronne
    cyl(music, 0.045, 0.048, 0.006, mBrass, 0, DECK + 0.003, 0.01);
    const dancer = new THREE.Group();
    dancer.position.set(0, DECK + 0.006, 0.01);
    music.add(dancer);
    const mSkin = mat(0xf0c8ae, 18, 0x332222);
    const mSatin = mat(0xf2a9bd, 60, 0x886070);
    const mHair = mat(0x4a2616, 40, 0x442a18);
    const V = function(x, y, z) { return new THREE.Vector3(x, y, z); };
    function limb(pts, r0, r1, m) {                       // membre effilé le long d'une courbe
        const curve = new THREE.CatmullRomCurve3(pts);
        const N = 22, R = 10, g = new THREE.TubeGeometry(curve, N, 1, R, false), p = g.attributes.position, v = new THREE.Vector3();
        for (let i = 0; i <= N; i++) {
            const c = curve.getPointAt(i / N), r = r0 + (r1 - r0) * i / N;
            for (let j = 0; j <= R; j++) {
                const k = i * (R + 1) + j;
                v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c);
                p.setXYZ(k, v.x, v.y, v.z);
            }
        }
        add(dancer, g, m);
        ball(dancer, r0, m, pts[0].x, pts[0].y, pts[0].z);
        const e = pts[pts.length - 1];
        ball(dancer, r1, m, e.x, e.y, e.z);
    }
    // jambes et chaussons
    limb([V(-0.006, 0.092, 0), V(-0.004, 0.052, 0.001), V(-0.002, 0.013, 0)], 0.0065, 0.0028, mSkin);
    limb([V(-0.002, 0.014, 0), V(-0.001, 0.001, 0.001)], 0.0038, 0.002, mSatin);
    limb([V(0.006, 0.092, 0), V(0.027, 0.063, 0.012), V(0.003, 0.049, 0.004)], 0.0065, 0.0028, mSkin);
    limb([V(0.004, 0.0495, 0.0045), V(-0.004, 0.039, 0.003)], 0.0035, 0.002, mSatin);
    // bustier et buste
    const bodice = add(dancer, new THREE.LatheGeometry([[0.002, 0.086], [0.012, 0.092], [0.0085, 0.106], [0.012, 0.122], [0.013, 0.128], [0.0115, 0.131]]
        .map(function(p) { return new THREE.Vector2(p[0], p[1]); }), 20), mSatin);
    bodice.scale.z = 0.8;
    const chest = ball(dancer, 0.0115, mSkin, 0, 0.131, 0);
    chest.scale.set(1.05, 0.75, 0.75);
    cyl(dancer, 0.0038, 0.0045, 0.016, mSkin, 0, 0.144, 0);
    // tête, chignon, diadème, visage
    const head = ball(dancer, 0.0128, mSkin, 0, 0.161, 0.001);
    head.scale.set(0.92, 1.08, 0.95);
    const cap = add(dancer, new THREE.SphereGeometry(0.0136, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), mHair, 0, 0.163, -0.0006);
    cap.rotation.x = -0.5;
    ball(dancer, 0.0085, mHair, 0, 0.173, -0.009);
    const tiara = add(dancer, new THREE.TorusGeometry(0.0085, 0.0012, 6, 20, Math.PI), mBrass, 0, 0.169, 0.007);
    tiara.rotation.x = -0.35;
    ball(dancer, 0.0022, mSteel, 0, 0.1772, 0.0045);
    [-0.0042, 0.0042].forEach(function(x) { ball(dancer, 0.0013, mat(0x23150f), x, 0.1625, 0.0128); });
    ball(dancer, 0.0017, mat(0xc4546a), 0, 0.1545, 0.0118).scale.set(1.5, 0.6, 0.6);
    // bras en couronne
    [-1, 1].forEach(function(s) {
        limb([V(s * 0.012, 0.132, 0), V(s * 0.033, 0.147, 0.004), V(s * 0.030, 0.176, 0.008), V(s * 0.007, 0.191, 0.006)], 0.0037, 0.002, mSkin);
    });
    // tutu : trois volants froncés en tulle
    function frill(r, y, drop, color, opacity, phase) {
        const SEG = 96, pos = [], idx = [];
        for (let i = 0; i <= SEG; i++) {
            const a = i / SEG * Math.PI * 2, wave = Math.sin(a * 16 + phase);
            pos.push(Math.cos(a) * 0.01, y, Math.sin(a) * 0.009);
            const rr = r * (1 + 0.05 * wave);
            pos.push(Math.cos(a) * rr, y - drop + 0.0045 * wave, Math.sin(a) * rr);
        }
        for (let i = 0; i < SEG; i++) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(idx); g.computeVertexNormals();
        add(dancer, g, mat(color, 8, 0x222222, { transparent: true, opacity: opacity, side: THREE.DoubleSide, depthWrite: false }));
    }
    frill(0.047, 0.098, 0.016, 0xf7c3d2, 0.8, 0);
    frill(0.052, 0.100, 0.010, 0xfbdbe4, 0.65, 2);
    frill(0.042, 0.102, 0.004, 0xffeef2, 0.65, 4);
    add(dancer, new THREE.TorusGeometry(0.0108, 0.0016, 6, 24), mSatin, 0, 0.101, 0).rotation.x = Math.PI / 2;

    // Zone de clic invisible (boîte + manivelle + danseuse)
    const hit = add(music, new THREE.BoxGeometry(0.44, 0.36, 0.26), new THREE.MeshBasicMaterial({ visible: false }), 0.03, 0.17, 0);

    if (o.physics && !BARE) o.physics.add({ x0: X - 0.32, x1: X + 0.32, z0: 0, z1: Z + 0.22, level: o.level });

    // ── SON : lames de peigne (partiels de métal) + petits crans du ressort
    let ac = null, master = null, file = null, muffle = null;
    function audio() {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        if (!ac) {
            ac = new AC();
            muffle = ac.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 20000; muffle.connect(ac.destination);   // étouffe le son quand on sort de la chambre
            master = ac.createGain(); master.connect(muffle);
            const echo = ac.createDelay(), fb = ac.createGain();
            echo.delayTime.value = 0.13; fb.gain.value = 0.22;
            master.connect(echo); echo.connect(fb); fb.connect(echo); fb.connect(muffle);
        }
        if (ac.state === 'suspended') ac.resume();
        return true;
    }
    function tine(midi, t, vol) {
        const f = 440 * Math.pow(2, (midi - 69) / 12);
        [[1, 1, 1.8], [2, 0.12, 0.8], [5.43, 0.16, 0.25]].forEach(function(h) {
            const osc = ac.createOscillator(), g = ac.createGain();
            osc.frequency.value = f * h[0];
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(vol * h[1], t + 0.004);
            g.gain.exponentialRampToValueAtTime(0.0001, t + h[2]);
            osc.connect(g); g.connect(master);
            osc.start(t); osc.stop(t + h[2] + 0.05);
        });
    }
    function ratchet(t) {
        const osc = ac.createOscillator(), g = ac.createGain();
        osc.type = 'square'; osc.frequency.setValueAtTime(1700, t); osc.frequency.exponentialRampToValueAtTime(300, t + 0.02);
        g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
        osc.connect(g); g.connect(master);
        osc.start(t); osc.stop(t + 0.03);
    }
    // « Le Lac des cygnes » : thème complet avec sa suite et sa fin (transcription Frank Nordberg, musicaviva.com)
    // [note, durée en croches] (note 0 = silence), 8 croches par mesure
    const THEME = [
        [78,4],[71,1],[73,1],[74,1],[76,1],[78,3],[74,1],[78,3],[74,1],[78,3],[71,1],[74,1],[71,1],[67,1],[74,1],[71,4],[0,1],[76,1],[74,1],[73,1],
        [78,4],[71,1],[73,1],[74,1],[76,1],[78,3],[74,1],[78,3],[74,1],[78,3],[71,1],[74,1],[71,1],[67,1],[74,1],[71,6],[71,2],
        [73,2],[74,2],[76,2],[78,1],[79,1],[81,3],[79,1],[78,2],[79,1],[81,1],[83,3],[81,1],[79,2],[81,1],[83,1],[85,3],[83,1],[78,4],
        [73,2],[74,2],[76,2],[78,1],[79,1],[81,3],[79,1],[78,2],[79,1],[81,1],[83,3],[81,1],[79,2],[81,1],[83,1],[84,3],[79,1],[76,2],[79,1],[84,1],
        [85,3],[80,1],[85,3],[78,1],[78,4],[71,1],[73,1],[74,1],[76,1],[78,3],[74,1],[78,3],[74,1],[78,3],[71,1],[74,1],[71,1],[67,1],[74,1],
        [71,4],[0,1],[76,1],[74,1],[73,1],[78,4],[71,1],[73,1],[74,1],[76,1],[78,3],[74,1],[78,3],[74,1],[78,3],[71,1],[74,1],[71,1],[67,1],[74,1],
        [71,4],[0,1],[76,1],[74,1],[73,1],[78,3],[71,1],[74,1],[71,1],[67,1],[74,1],[71,4],[0,1],[76,1],[74,1],[73,1],[71,4],[0,1],[76,1],[74,1],[73,1],
        [71,2],[0,2],[71,2],[71,2],[71,2],[0,2],[71,4]];
    const Bm = [47,54,59,62], G = [43,50,55,59], Em = [40,47,52,55], Fs = [42,49,54,58],
          A = [45,52,57,61], D = [50,57,62,66], Cn = [48,55,60,64], Cs = [49,56,61,65];
    const SONG = [], CHORDS = [Bm,Bm,G,Bm,Bm,Bm,G,Bm,A,D,Em,Fs,A,D,Em,Cn,Cs,Bm,Bm,G,Bm,Bm,Bm,G,Bm,G,Bm,Bm,Bm,Bm];
    THEME.forEach(function(n) {
        SONG.push({ note: n[0], octave: false });
        for (let k = 1; k < n[1]; k++) SONG.push(null);
    });

    // ── MECANIQUE : playing = la musique joue (true) ou est en pause (false)
    let playing = false, spinDecay = 4, winding = 0, step = 0, nextNote = 0, spin = 0, openT = 0, openV = 0, timer = null;   // la boîte démarre fermée
    dancer.visible = false;
    function openBox() {                                         // 1er clic : le couvercle s'ouvre, la danseuse se redresse, petit carillon
        if (openT) return;
        openT = 1;
        if (audio()) [0, 4, 7, 12].forEach(function(n, k) { tine(76 + n, ac.currentTime + 0.15 + k * 0.16, 0.08); });
    }
    // joue la mélodie jusqu'au bout : un clic ne la coupe plus, et elle ne dépend plus de l'affichage (minuteur à part)
    function playNotes() {
        if (step < SONG.length && nextNote < ac.currentTime) nextNote = ac.currentTime + 0.02;   // jamais après la dernière note
        while (step < SONG.length && nextNote < ac.currentTime + 1.5) {
            const i = step, bar = CHORDS[Math.floor(i / 8)], n = SONG[i];
            if (i < SONG.length - 8 || i % 8 === 0) tine(bar[[0,1,2,3,2,3,2,1][i % 8]] + 12, nextNote, i % 8 ? 0.035 : 0.07);
            if (n && n.note) {
                tine(n.note, nextNote, 0.14);
                if (n.octave) tine(n.note + 12, nextNote + 0.012, 0.05);
            }
            step++;
            nextNote += 0.29;
        }
        if (step >= SONG.length && ac.currentTime >= nextNote) finish();
    }
    function finish() {                                              // musique finie : « mystar »
        clearInterval(timer);
        step = 0; playing = false; spinDecay = 1.2;
        star.visible = true; save('escape-mystar');
    }
    function turnKey() {
        if (openV < 0.95 || playing) return;
        if (!crankOn) {                                          // il faut la manivelle EN MAIN
            const items = window.EscapeItems, held = items && items.heldInfo();
            if (!held || held.id !== 'music_crank') { if (o.say) o.say('The winding key is missing.'); return; }
            items.remove('music_crank', 1);
            crankOn = true; save('escape-crank-on-box');
            crank.visible = true; stub.visible = false;
        }
        if (!audio()) return;
        playing = true;
        winding = 0.5;
        for (let i = 0; i < 5; i++) ratchet(ac.currentTime + i * 0.09);
        nextNote = ac.currentTime + 0.5;
        try { window.dispatchEvent(new CustomEvent('illusion-musicbox-play')); } catch (e) {}
        const notes = function() { file = null; timer = setInterval(playNotes, 100); };
        if (!MUSIC_BOX_FILE) return notes();
        file = new Audio(MUSIC_BOX_FILE);
        file.onended = finish;
        file.play().catch(notes);                                    // pas de fichier : les notes
    }

    // ── MOTS DE ZEPHYR : tant que la musique joue, ses mots gentils montent de la boîte, un à un (texte flottant qui apparaît, monte et s'efface).
    //    Liste : json/zephyr-words.json ({ "words": [ ... ] }) : ajoutes-en autant que tu veux. Pioche au hasard dans un SAC MÉLANGÉ :
    //    on ne revoit un mot qu'après avoir vu tous les autres, donc chaque nouveau tour de manivelle sort d'autres mots. Le sac restant est retenu entre les parties.
    const WORDS_ENABLED = false;   // false = plus aucun mot qui monte quand la danseuse joue (remets true pour les retrouver)
    const WORDS_URL = HOME_DIR + 'json/zephyr-words.json';
    const WORDS_BAG_KEY = 'zephyr-memory-house.words-bag';
    const WORDS_FALLBACK = ["I believe in you!!!", "You're really strong.", "It's okay to make mistakes."];
    let wordsAll = null, wordsLoading = false, wordsBag = [], wordsLast = '', wordsNext = 0;
    const floating = [];
    function loadWords() {
        if (!WORDS_ENABLED || wordsAll || wordsLoading) return;
        wordsLoading = true;
        fetch(WORDS_URL + '?t=' + Date.now()).then(function(r) { return r.ok ? r.json() : null; }).catch(function() { return null; }).then(function(d) {
            const list = Array.isArray(d) ? d : (d && Array.isArray(d.words) ? d.words : []);
            const clean = list.filter(function(w) { return typeof w === 'string' && w.trim(); }).map(function(w) { return w.trim(); });
            wordsAll = clean.length ? clean : WORDS_FALLBACK.slice();
            try { const saved = JSON.parse(localStorage.getItem(WORDS_BAG_KEY) || '[]'); if (Array.isArray(saved)) wordsBag = saved.filter(function(w) { return wordsAll.indexOf(w) >= 0; }); } catch (e) {}
            wordsLoading = false;
        });
    }
    function nextWord() {
        if (!wordsAll || !wordsAll.length) return null;
        if (!wordsBag.length) {                                  // sac vide : on le remplit et on le mélange
            wordsBag = wordsAll.slice();
            for (let i = wordsBag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = wordsBag[i]; wordsBag[i] = wordsBag[j]; wordsBag[j] = t; }
            const last = wordsBag.length - 1;                    // pop() prend le dernier : pas le même mot deux fois de suite
            if (wordsBag.length > 1 && wordsBag[last] === wordsLast) { const t = wordsBag[0]; wordsBag[0] = wordsBag[last]; wordsBag[last] = t; }
        }
        const w = wordsBag.pop();
        wordsLast = w;
        try { localStorage.setItem(WORDS_BAG_KEY, JSON.stringify(wordsBag)); } catch (e) {}
        return w;
    }
    function makeWordSprite(text) {
        const W = 1024, PAD = 36, FS = 46, FONT = 'italic ' + FS + 'px Georgia, "Times New Roman", serif';
        const cv = document.createElement('canvas'); cv.width = W; cv.height = 64;
        let g = cv.getContext('2d'); g.font = FONT;
        const lines = []; let cur = '';
        text.split(' ').forEach(function(w) {
            const test = cur ? cur + ' ' + w : w;
            if (g.measureText(test).width > W - 2 * PAD && cur) { lines.push(cur); cur = w; } else cur = test;
        });
        if (cur) lines.push(cur);
        cv.height = Math.ceil(lines.length * FS * 1.35 + 2 * PAD);          // redimensionner remet le contexte à zéro
        g = cv.getContext('2d'); g.font = FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
        for (let pass = 0; pass < 2; pass++) {                                // 1re passe : halo bleuté ; 2e : texte net
            g.shadowColor = 'rgba(140,185,255,0.95)'; g.shadowBlur = pass ? 8 : 26; g.fillStyle = '#eef4ff';
            lines.forEach(function(l, i) { g.fillText(l, W / 2, PAD + FS * 0.68 + i * FS * 1.35); });
        }
        const tex = new THREE.CanvasTexture(cv);
        const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, fog: false });
        const sp = new THREE.Sprite(mat);
        sp.userData.aspect = cv.height / cv.width;
        return sp;
    }
    function spawnWord(text) {
        const sp = makeWordSprite(text);
        const x0 = X - 0.15 - Math.random() * 0.9, z0 = Z + 0.5 + Math.random() * 0.5;       // vers l'intérieur de la chambre, loin du mur
        sp.position.set(x0, TOP + 0.45, z0);
        scene.add(sp);
        floating.push({ sp: sp, t: 0, life: 7 + Math.min(5, text.length * 0.06), x0: x0, y0: TOP + 0.45, ph: Math.random() * 6.28 });
    }
    function wordsTick(dt, playing) {
        if (playing && WORDS_ENABLED) {
            if (!wordsAll) loadWords();
            wordsNext -= dt;
            if (wordsNext <= 0 && wordsAll) { const w = nextWord(); if (w) spawnWord(w); wordsNext = 5 + Math.random() * 3; }
        }
        for (let i = floating.length - 1; i >= 0; i--) {
            const f = floating[i]; f.t += dt;
            const k = f.t / f.life;
            if (k >= 1) { scene.remove(f.sp); f.sp.material.map.dispose(); f.sp.material.dispose(); floating.splice(i, 1); continue; }
            f.sp.position.set(f.x0 + Math.sin(f.t * 0.7 + f.ph) * 0.12, f.y0 + k * 1.25, f.sp.position.z);      // monte doucement, léger balancement
            f.sp.material.opacity = Math.min(1, f.t / 1.2) * Math.min(1, (1 - k) / 0.3) * 0.95;                  // apparaît puis s'efface
            const d = camera.position.distanceTo(f.sp.position);
            const w = 1.5 * Math.min(2.4, Math.max(1, d / 2.5));                                                 // plus grand quand on est loin : reste lisible dans toute la chambre
            f.sp.scale.set(w, w * f.sp.userData.aspect, 1);
        }
    }

    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    function over(ev) {
        if (o.canUse && !o.canUse()) return false;
        const r = canvas.getBoundingClientRect();
        if (document.pointerLockElement) ndc.set(0, 0);
        else ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        const h = ray.intersectObject(hit, false);
        return h.length > 0 && h[0].distance <= 3;
    }
    let downX = 0, downY = 0, hovering = false;
    canvas.addEventListener('pointerdown', function(ev) { downX = ev.clientX; downY = ev.clientY; });
    canvas.addEventListener('click', function(ev) {
        if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > 8) return;   // on tournait la tête
        if (over(ev)) { if (openV < 0.95) openBox(); else turnKey(); }
    });
    canvas.addEventListener('mousemove', function(ev) {
        const h = over(ev);
        if (h) canvas.style.cursor = 'pointer'; else if (hovering) canvas.style.cursor = 'default';
        hovering = h;
    });

    return {
        root: root,
        update: function(dt) {
            openV += Math.sign(openT - openV) * Math.min(Math.abs(openT - openV), dt / 1.5);
            const e = openV * openV * (3 - 2 * openV);
            lid.rotation.x = 1.5708 + (-0.18 - 1.5708) * e;
            lid.position.y = 0.118 + 0.018 * (1 - e);
            dancer.visible = openV > 0.5;
            dancer.scale.y = Math.max(0.02, Math.min(1, (openV - 0.5) / 0.5));
            const dreaming = !!(window.IllusionDream && window.IllusionDream.active);
            const d = Math.hypot(camera.position.x - X, camera.position.z - Z);
            const room = { gain: 1, cut: 20000 };                         // dehors de la chambre : plus faible et étouffé
            const vol = dreaming ? 0 : room.gain / (1 + Math.max(0, d - 2) * 0.35);
            if (muffle) muffle.frequency.value += (room.cut - muffle.frequency.value) * Math.min(1, dt * 5);
            if (master) master.gain.value = vol * 0.9;
            if (file) {
                file.volume = Math.min(1, vol);
                if (!playing && !file.paused) file.pause();
            }
            wordsTick(dt, playing && !dreaming);
            spin = playing ? Math.min(1, spin + dt * 1.5) : Math.max(0, spin - dt * spinDecay);     // la danseuse prend de la vitesse / s'arrête vite
            if (winding > 0) {
                winding = Math.max(0, winding - dt);
                crank.rotation.x += dt / 0.9 * Math.PI * 2;
            } else if (spin > 0) {
                crank.rotation.x -= dt * 0.8 * spin;
            }
            dancer.rotation.y += dt * 1.9 * spin;
        }
    };
}


// x, z = centre de la table ; renvoie aussi les deux groupes pour le reflet
export function buildTheatre(scene, o) {
    const x = o.x - 0.34;                      // la table de Home n'est pas centrée sur le théâtre
    const memory = buildMemoryCorner(scene, { x: x, z: o.z, camera: o.camera, canvas: o.canvas, canUse: o.canUse });
    const music = buildMusicBox(scene, { x: x + 0.95, z: o.z, top: 0.88, bare: true, scale: 1.15, say: o.say, camera: o.camera, canvas: o.canvas, canUse: o.canUse });
    return {
        roots: [memory.root, music.root],
        update: function(dt) { music.update(dt); memory.update(dt); }
    };
}


// ═══════════════ LA CHAMBRE ═══════════════
// world-escape-game/places/escape-game.js : la chambre de départ (chambre vintage : grand miroir + porte)

const W = 5, D = 5, H = 3;                    // taille de la pièce
const MW = 1.4, MH = 2.3;                     // miroir en pied
const DW = 1.0, DH = 2.15;                    // porte
export const MIRROR_Z = -D / 2;

function texture(rx, ry, paint) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  paint(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 });
}
// papier peint rayé à petites fleurs
const wallpaper = (rx, ry) => texture(rx, ry, g => {
  g.fillStyle = '#b9a47e'; g.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 64) {
    g.fillStyle = '#a88f6a'; g.fillRect(x, 0, 26, 256);
    g.fillStyle = '#8c6f52'; g.fillRect(x + 29, 0, 3, 256);
    for (let y = 24; y < 256; y += 64) {
      g.fillStyle = '#7d4a44';
      for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + 48 + Math.cos(k * 1.26) * 6, y + Math.sin(k * 1.26) * 6, 4, 0, 7); g.fill(); }
      g.fillStyle = '#d9c48f'; g.beginPath(); g.arc(x + 48, y, 3, 0, 7); g.fill();
    }
  }
});
// parquet
const planks = (rx, ry) => texture(rx, ry, g => {
  for (let x = 0; x < 256; x += 32) {
    g.fillStyle = 'hsl(22,42%,' + (19 + Math.random() * 9) + '%)'; g.fillRect(x, 0, 32, 256);
    g.fillStyle = '#1c0f08'; g.fillRect(x, 0, 2, 256); g.fillRect(x, Math.random() * 250, 32, 2);
  }
});

function mesh(parent, geo, mat, x, y, z) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m;
}

// tableau : l'image peinte à l'envers, pour apparaître à l'endroit dans le miroir
const PAINTING = 'world-escape-game/images/roommirror.png';
function hangPainting(room, frameMat, x, y, z) {
  const c = document.createElement('canvas');
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  const art = new THREE.PlaneGeometry(1, 1), frame = new THREE.BoxGeometry(1, 1, 0.03);
  const paint = (img, w, h) => {
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.translate(w, 0); g.scale(-1, 1);
    if (img) g.drawImage(img, 0, 0, w, h); else { g.fillStyle = '#4a4636'; g.fillRect(0, 0, w, h); }
    t.dispose(); t.needsUpdate = true;
  };
  let pw = 1.2, ph = 0.85;
  paint(null, 600, 425);
  mesh(room, frame, frameMat, x, y, z).scale.set(pw + 0.12, ph + 0.12, 1);
  const pic = mesh(room, art, new THREE.MeshBasicMaterial({ map: t, color: 0xcccccc }), x, y, z - 0.017);
  pic.rotation.y = Math.PI; pic.scale.set(pw, ph, 1);
  const img = new Image();
  img.onload = () => {
    // le tableau prend les proportions de l'image (géométries partagées avec le reflet)
    const k = Math.min(1.4 / img.width, 0.9 / img.height), w = img.width * k, h = img.height * k;
    art.scale(w / pw, h / ph, 1);
    frame.scale((w + 0.12) / (pw + 0.12), (h + 0.12) / (ph + 0.12), 1);
    paint(img, Math.round(w * 700), Math.round(h * 700));
  };
  img.onerror = () => console.warn('[Escape] image introuvable : ' + PAINTING);
  img.src = PAINTING;
}
// horloge qui marche vraiment : « miss you » à la place des chiffres, plus foncé aux quarts d'heure
function hangClock(room, frameMat, x, y, z) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
  const hand = (turn, len, width, color) => {
    const a = turn * Math.PI * 2;
    g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round';
    g.beginPath(); g.moveTo(256 - Math.sin(a) * 28, 256 + Math.cos(a) * 28);
    g.lineTo(256 + Math.sin(a) * len, 256 - Math.cos(a) * len); g.stroke();
  };
  let last = -1;
  const tick = () => {
    const now = new Date(), s = now.getSeconds();
    if (s === last) return;
    last = s;
    const m = now.getMinutes() + s / 60, h = now.getHours() % 12 + m / 60;
    g.fillStyle = '#f1e7cc'; g.beginPath(); g.arc(256, 256, 256, 0, 7); g.fill();
    for (let i = 0; i < 60; i++) {
      const a = i * Math.PI / 30, r = i % 5 ? 240 : 232;
      g.strokeStyle = '#6b5844'; g.lineWidth = i % 5 ? 2 : 5;
      g.beginPath(); g.moveTo(256 + Math.sin(a) * r, 256 - Math.cos(a) * r); g.lineTo(256 + Math.sin(a) * 248, 256 - Math.cos(a) * 248); g.stroke();
    }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < 12; i++) {
      const quarter = i % 3 === 0, low = i > 3 && i < 9;
      g.save(); g.translate(256, 256); g.rotate(i * Math.PI / 6); g.translate(0, -200);
      if (low) g.rotate(Math.PI);                  // en bas, on retourne le texte pour qu'il reste lisible
      g.font = quarter ? 'italic bold 27px Georgia, serif' : 'italic 22px Georgia, serif';
      g.fillStyle = quarter ? '#1d0d08' : '#8d7660';
      g.fillText('miss you', 0, 0); g.restore();
    }
    hand(h / 12, 105, 14, '#22130c');
    hand(m / 60, 160, 9, '#22130c');
    hand(s / 60, 180, 3, '#a8232a');
    g.fillStyle = '#b08a3e'; g.beginPath(); g.arc(256, 256, 13, 0, 7); g.fill();
    t.needsUpdate = true;
  };
  tick();
  const clock = new THREE.Group(); clock.position.set(x, y, z); clock.rotation.y = Math.PI / 2;
  mesh(clock, new THREE.CircleGeometry(0.27, 48), new THREE.MeshBasicMaterial({ map: t, color: 0xd8d8d8 }), 0, 0, 0.022);
  mesh(clock, new THREE.TorusGeometry(0.28, 0.025, 12, 48), frameMat, 0, 0, 0.022);
  mesh(clock, new THREE.CylinderGeometry(0.28, 0.28, 0.035, 48), frameMat, 0, 0, 0).rotation.x = Math.PI / 2;
  room.add(clock);
  return tick;
}
// texte en bas de l'écran
function say(text) {
  let e = document.getElementById('esc-say');
  if (!e) {
    e = document.createElement('div'); e.id = 'esc-say';
    e.style.cssText = 'position:fixed;left:50%;bottom:12%;transform:translateX(-50%);z-index:40;max-width:90vw;padding:10px 18px;border-radius:8px;background:rgba(0,0,0,.75);color:#f4ead0;font:18px Georgia,serif;text-align:center;pointer-events:none';
    document.body.appendChild(e);
  }
  e.textContent = text; e.style.display = 'block';
  clearTimeout(e.timer); e.timer = setTimeout(() => { e.style.display = 'none'; }, 3500);
}
// ce que l'avatar tient dans sa main droite (visible dans le miroir)
// taille réelle et décalage (en mètres) pour que la main tombe sur la poignée
const GRIP = { escape_key: [1.4, 0.09], music_crank: [1, 0.05] };
function makeHeldModel(id, held) {
  const make = window.EscapeModels && window.EscapeModels[id];
  if (make) return make();
  const m = held.clone();                      // objet du moteur (manivelle) : copie de celui tenu en main
  m.visible = true;
  m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1);
  return m;
}
// zone invisible autour de TON cou (mètres) : bas = jusqu'où elle descend sous le cou, rayon = largeur. Si on voit encore dedans, augmente.
const COU = { bas: 0.22, rayon: 0.24 };
function handHolder(model, curl) {
  let hand = null, shown = null, prop = null;
  const fingers = [];
  model.traverse(o => {
    if (/RightHand$/.test(o.name)) hand = o;
    if (/RightHand(Index|Middle|Ring|Pinky)[123]$/.test(o.name)) fingers.push(o);
  });
  return () => {
    if (!hand) return;
    const info = window.EscapeItems && window.EscapeItems.heldInfo();
    const id = info && GRIP[info.id] ? info.id : null;
    if (id !== shown) {
      if (prop) hand.remove(prop);
      prop = null; shown = id;
      if (id) {
        hand.updateWorldMatrix(true, false);
        const unit = 1 / Math.abs(hand.getWorldScale(new THREE.Vector3()).y);   // 1 mètre, en unités de l'os
        const item = makeHeldModel(id, info.model);
        item.scale.multiplyScalar(GRIP[id][0]); item.position.x = GRIP[id][1];
        prop = new THREE.Group(); prop.add(item);
        prop.scale.setScalar(unit); prop.position.set(0, 0.08 * unit, 0.025 * unit);
        hand.add(prop);
      }
    }
    if (curl) fingers.forEach(f => {                     // les doigts se referment sur l'objet
      const u = f.userData;
      if (u.set && f.quaternion.equals(u.set)) f.quaternion.copy(u.base);
      u.base = f.quaternion.clone();
      if (id) f.rotateX(1.0);
      u.set = f.quaternion.clone();
    });
  };
}

// nouvel objet : grande image au milieu de l'écran, qui descend vers l'inventaire
const PICKUPS = ['escape_key', 'music_crank'];
function showPickup(def) {
  const e = document.createElement('div');
  e.style.cssText = 'position:fixed;left:50%;top:45%;transform:translate(-50%,-50%);z-index:45;width:130px;height:130px;padding:14px;box-sizing:border-box;border-radius:18px;background:rgba(0,0,0,.75);border:2px solid #b08a3e;pointer-events:none';
  e.innerHTML = def.icon;
  e.firstElementChild.style.cssText = 'width:100%;height:100%';
  document.body.appendChild(e);
  say('I got the ' + def.name.toLowerCase() + '.');
  setTimeout(() => flyToItems(e), 1100);
}
// l'icône des objets, dans la barre du haut
function itemsIcon() {
  const direct = document.querySelector('#itemButton, #itemsButton, #itemBtn, #itemsBtn, #inventoryButton, #inventoryBtn, [data-panel="itemPanel"], [aria-controls="itemPanel"]');
  if (direct && direct.getBoundingClientRect().width) return direct;
  return [...document.querySelectorAll('#topHud *, button')].find(b => b.getBoundingClientRect().width &&
    /item|inventory|backpack|bag/i.test([b.id, b.getAttribute('aria-label'), b.title, b.getAttribute('data-panel'), b.tagName === 'BUTTON' ? b.textContent : ''].join(' ')));
}
function flyToItems(e) {
  const icon = itemsIcon(), r = icon && icon.getBoundingClientRect();
  const x = r ? r.left + r.width / 2 : window.innerWidth - 40, y = r ? r.top + r.height / 2 : 36;
  const from = e.getBoundingClientRect();
  const dx = x - (from.left + from.width / 2), dy = y - (from.top + from.height / 2);
  const at = (px, py, k) => 'translate(-50%,-50%) translate(' + px + 'px,' + py + 'px) scale(' + k + ')';
  e.style.zIndex = '2000';                       // passe au-dessus de la barre du haut
  e.animate([
    { transform: at(0, 0, 1), opacity: 1 },
    { transform: at(dx * 0.35, dy * 0.55, 0.7), opacity: 1, offset: 0.5 },
    { transform: at(dx, dy, 0.2), opacity: 0.8 }
  ], { duration: 850, easing: 'cubic-bezier(.5,0,.75,.5)', fill: 'forwards' }).onfinish = () => {
    e.remove();
    if (icon) icon.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 350, composite: 'add' });
  };
}
let owned = null, lastHeld = null;             // ce qu'on avait à l'image précédente
function watchItems() {
  const items = window.EscapeItems;
  if (!items) return;
  const first = !owned;                        // au chargement, on ne ré-annonce rien
  owned = owned || {};
  PICKUPS.forEach(id => {
    const has = items.has(id);
    if (has && !owned[id] && !first) {
      // le moteur l'a mis directement dans la main : on le range (hold = prendre / ranger)
      const held = items.heldInfo();
      if (held && held.id === id) {
        items.hold(id);
        if (lastHeld && lastHeld !== id && items.has(lastHeld)) items.hold(lastHeld);
      }
      showPickup(items.defs[id]);
    }
    owned[id] = has;
  });
  const held = items.heldInfo();
  lastHeld = held ? held.id : null;
}

// ---------- la main se lève quand on clique (même dans le vide) ----------
const REACH_TIME = 0.9;
const reach = { side: 1, t: REACH_TIME, x: 0, y: 0, point: new THREE.Vector3(), hold: new THREE.Vector3() };   // side : 1 = droite, -1 = gauche
const reachAmount = () => reach.t < REACH_TIME ? Math.sin(Math.PI * reach.t / REACH_TIME) : 0;

// ---------- TON bras à l'écran : le vrai bras et la vraie main d'Étoile (découpés dans Etoile.fbx) ----------
// Seul le bras est dessiné : il peut partir du bas de l'écran et aller jusqu'à l'endroit touché sans étirer le corps.
const BRAS_PROF = 0.42;                    // distance devant les yeux : plus petit = main plus grande
export function makeViewArm(model, material, scene) {
  const clone = SU.clone || SU.SkeletonUtils.clone;
  const mat = material.clone(); mat.transparent = true;
  const holder = new THREE.Group(); scene.add(holder);
  const sides = {};
  [['Right', 1], ['Left', -1]].forEach(([name, side]) => {
    const root = clone(model), bones = {}, meshes = [];
    root.traverse(o => {
      if (o.isBone) { const m = new RegExp(name + '(Arm|ForeArm|Hand|HandIndex1|HandPinky1|HandMiddle1|HandMiddle2|HandMiddle3)$').exec(o.name); if (m) bones[m[1]] = o; }
      if (o.isSkinnedMesh) meshes.push(o);
    });
    if (!bones.Arm || !bones.ForeArm || !bones.Hand || !bones.HandMiddle3) return;
    const arm = new RegExp(name + '(Arm|ForeArm|Hand)');
    meshes.forEach(mesh => {                            // on ne garde que les triangles du bras
      const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
      const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
      const isArm = mesh.skeleton.bones.map(b => arm.test(b.name));
      const weight = v => { let w = 0; for (let j = 0; j < 4; j++) if (isArm[si.array[v * 4 + j]]) w += sw.array[v * 4 + j]; return w; };
      const keep = [];
      for (let v = 0; v < si.count; v += 3) if (weight(v) > 0.5 && weight(v + 1) > 0.5 && weight(v + 2) > 0.5) keep.push(v, v + 1, v + 2);
      const cut = new THREE.BufferGeometry();
      Object.keys(geo.attributes).forEach(key => {
        const a = geo.attributes[key], n = a.itemSize, out = new a.array.constructor(keep.length * n);
        keep.forEach((v, i) => { for (let j = 0; j < n; j++) out[i * n + j] = a.array[v * n + j]; });
        cut.setAttribute(key, new THREE.BufferAttribute(out, n, a.normalized));
      });
      mesh.geometry = cut; mesh.material = mat; mesh.frustumCulled = false; mesh.renderOrder = 998;
    });
    const rest = Object.values(bones).map(b => [b, b.position.clone(), b.quaternion.clone()]);
    root.visible = false; holder.add(root);
    sides[side] = { root: root, bones: bones, rest: rest };
  });
  // dessiné par-dessus le décor : le bras ne disparaît pas dans un mur ou un meuble
  const clear = new THREE.Mesh(new THREE.PlaneGeometry(0.001, 0.001), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true }));
  clear.renderOrder = 997; clear.frustumCulled = false; clear.visible = false; holder.add(clear);
  clear.onBeforeRender = renderer => renderer.clearDepth();

  const pos = o => o.getWorldPosition(new THREE.Vector3());
  function turn(bone, q) {                              // applique à un os une rotation exprimée dans le monde
    const world = q.clone().multiply(bone.getWorldQuaternion(new THREE.Quaternion()));
    bone.quaternion.copy(bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
    bone.updateWorldMatrix(false, true);
  }
  const point = (bone, child, dir) => turn(bone, new THREE.Quaternion().setFromUnitVectors(pos(child).sub(pos(bone)).normalize(), dir));
  const smooth = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
  const hide = () => { clear.visible = false; Object.values(sides).forEach(s => { s.root.visible = false; }); };
  return {
    has: side => !!sides[side],
    hide: hide,
    // x, y : point touché (-1 à 1) ; side : 1 = droite, -1 = gauche ; t : temps écoulé ; total : durée du geste
    update(camera, x, y, side, t, total) {
      hide();
      const s = sides[side], u = t / total;
      if (!s || u >= 1) return;
      const k = u < 0.3 ? smooth(u / 0.3) : u < 0.55 ? 1 : 1 - smooth((u - 0.55) / 0.45);   // aller, pause, retour
      const h = Math.tan(camera.fov * Math.PI / 360) / (camera.zoom || 1) * BRAS_PROF, w = h * camera.aspect;
      const goal = new THREE.Vector3(x * w, y * h, -BRAS_PROF);
      const anchor = new THREE.Vector3(side * w * 0.9, -h * 2.1, -BRAS_PROF * 0.8);
      const dir = goal.clone().sub(anchor).normalize();
      const tip = new THREE.Vector3(side * w * 0.8, -h * 1.7, -BRAS_PROF).lerp(goal, k);
      camera.updateMatrixWorld();
      const camQ = camera.getWorldQuaternion(new THREE.Quaternion());
      const wdir = dir.clone().applyQuaternion(camQ);
      const b = s.bones;
      s.rest.forEach(r => { r[0].position.copy(r[1]); r[0].quaternion.copy(r[2]); });
      s.root.visible = true; clear.visible = true;
      s.root.updateMatrixWorld(true);
      // bras tendu dans la direction voulue
      point(b.Arm, b.ForeArm, wdir); point(b.ForeArm, b.Hand, wdir); point(b.Hand, b.HandMiddle1, wdir);
      // on voit le dos de la main
      if (b.HandIndex1 && b.HandPinky1) {
        const across = pos(b.HandPinky1).sub(pos(b.HandIndex1)).projectOnPlane(wdir).normalize();
        const want = new THREE.Vector3(side, 0, 0).applyQuaternion(camQ).projectOnPlane(wdir).normalize();
        turn(b.Arm, new THREE.Quaternion().setFromUnitVectors(across, want));
      }
      const tipNow = () => { const c = pos(b.HandMiddle3); return c.add(c.clone().sub(pos(b.HandMiddle2))); };
      // l'épaule reste toujours sous le bord de l'écran : on allonge un peu le bras si le point est très haut
      const len = pos(b.Arm).distanceTo(tipNow()), need = (tip.y + h * 1.15) / Math.max(dir.y, 0.2);
      if (need > len) {
        const part = pos(b.Arm).distanceTo(pos(b.Hand)), f = 1 + (need - len) / part;
        b.ForeArm.position.multiplyScalar(f); b.Hand.position.multiplyScalar(f);
        s.root.updateMatrixWorld(true);
      }
      // le bout du majeur se pose exactement sur le point
      s.root.position.add(tip.applyMatrix4(camera.matrixWorld).sub(tipNow()));
      s.root.updateMatrixWorld(true);
    }
  };
}

// le VRAI bras d'Etoile se tend vers le point visé (et reste levé quand elle tient un objet)
function aim(bone, tip, point, k) {
  bone.updateWorldMatrix(true, true);
  const from = bone.getWorldPosition(new THREE.Vector3());
  const now = tip.getWorldPosition(new THREE.Vector3()).sub(from).normalize();
  const want = point.clone().sub(from).normalize();
  const turn = new THREE.Quaternion().setFromUnitVectors(now, want);
  const parent = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  const local = parent.clone().invert().multiply(turn).multiply(parent);
  bone.quaternion.premultiply(new THREE.Quaternion().slerp(local, k));
}
function armRaiser(model) {
  const arms = [];
  model.traverse(o => {
    const m = /(Right|Left)Arm$/.exec(o.name);
    if (!m) return;
    const fore = o.children.find(c => /ForeArm$/.test(c.name));
    const hand = fore && fore.children.find(c => /Hand$/.test(c.name));
    if (hand) arms.push({ side: m[1] === 'Right' ? 1 : -1, arm: o, fore: fore, hand: hand });
  });
  return () => {
    const items = window.EscapeItems, info = items && items.heldInfo();
    const holding = !!(info && GRIP[info.id]);
    arms.forEach(a => {
      [a.arm, a.fore].forEach(b => {             // on repart de la pose de l'animation
        const u = b.userData;
        if (u.set && b.quaternion.equals(u.set)) b.quaternion.copy(u.base);
        u.base = b.quaternion.clone();
      });
      const click = a.side === reach.side ? reachAmount() : 0;
      let k = click, point = reach.point;
      if (holding && a.side === 1 && !click) { k = 1; point = reach.hold; }
      if (k > 0) { aim(a.arm, a.fore, point, k); aim(a.fore, a.hand, point, k); }
      a.arm.userData.set = a.arm.quaternion.clone();
      a.fore.userData.set = a.fore.quaternion.clone();
    });
  };
}

// Vraie Etoile : la silhouette reste affichée tant que le FBX n'est pas chargé
const DIR = 'world-escape-game/avatars/Etoile/';
function loadEtoile(holder, scene) {
  const state = { mixer: null, idle: null, walk: null, moving: false };
  const loader = new FBXLoader();
  const load = f => new Promise((ok, ko) => loader.load(DIR + f, ok, undefined, ko));
  const tex = (f, color) => {
    const t = new THREE.TextureLoader().load(DIR + f);
    if (color) t.encoding = THREE.sRGBEncoding;
    return t;
  };
  const go = () => (async () => {
    const model = await load('Etoile.fbx');     // le corps que TOI tu vois (tes vraies mains)
    const twin = await load('Etoile.fbx');      // le même, dans le miroir
    const mat = new THREE.MeshStandardMaterial({
      map: tex('texture_diffuse.png', true), normalMap: tex('texture_normal.png'),
      roughnessMap: tex('texture_roughness.png'), metalnessMap: tex('texture_metallic.png'),
      metalness: 0.3, skinning: true
    });
    [model, twin].forEach(m => m.traverse(o => { if (o.isMesh) { o.material = mat; o.frustumCulled = false; } }));
    // taille : 1,70 m, mesurée entre la tête et les orteils du squelette
    model.updateMatrixWorld(true);
    let head = null, toe = null;
    model.traverse(o => {
      if (/Head$/.test(o.name)) head = o;
      if (/LeftToeBase$/.test(o.name)) toe = o;
    });
    if (head && toe) {
      const h = head.getWorldPosition(new THREE.Vector3()).y, f = toe.getWorldPosition(new THREE.Vector3()).y;
      const k = 1.7 * 0.87 / (h - f);
      model.scale.multiplyScalar(k);
      model.position.y = -f * k + 0.03;
    }
    model.rotation.y = Math.PI;               // Mixamo regarde vers +z, le joueur vers -z
    twin.scale.copy(model.scale); twin.position.copy(model.position); twin.rotation.copy(model.rotation);
    holder.clear(); holder.add(twin);
    const self = new THREE.Group(); self.add(model); scene.add(self);
    const bones = m => { const list = []; m.traverse(o => { if (o.isBone) list.push(o); }); return list; };
    state.self = self;
    // vue subjective : on ne dessine pas le col ni le haut des épaules de TON corps (sinon on voit dedans)
    const cou = { value: new THREE.Vector3(0, 99, 0) };
    const matMoi = mat.clone();
    matMoi.onBeforeCompile = sh => {
      sh.uniforms.uCou = cou;
      sh.vertexShader = 'varying vec3 vCou;\n' + sh.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nvCou = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'uniform vec3 uCou;\nvarying vec3 vCou;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\nif (vCou.y > uCou.y - ' + COU.bas.toFixed(3) + ' && distance(vCou.xz, uCou.xz) < ' + COU.rayon.toFixed(3) + ') discard;');
    };
    model.traverse(o => { if (o.isMesh) o.material = matMoi; });
    state.cou = cou;
    state.from = bones(model); state.to = bones(twin);
    state.head = state.from.find(o => /Head$/.test(o.name));
    state.neck = state.from.find(o => /Neck$/.test(o.name));
    state.grip = handHolder(model, true);
    state.gripTwin = handHolder(twin, false);
    state.raise = armRaiser(model);
    state.view = makeViewArm(model, mat, scene);          // à faire avant les animations (pose de repos)
    state.arms = [];
    model.traverse(o => { const m = /(Right|Left)Arm$/.exec(o.name); if (m) state.arms.push({ bone: o, side: m[1] === 'Right' ? 1 : -1 }); });
    state.mixer = new THREE.AnimationMixer(model);
    const clip = async f => {
      const c = (await load(f)).animations[0];
      c.tracks.forEach(t => {                  // marche sur place : les hanches n'avancent pas
        if (/Hips\.position$/.test(t.name)) for (let i = 0; i < t.values.length; i += 3) { t.values[i] = t.values[0]; t.values[i + 2] = t.values[2]; }
      });
      return state.mixer.clipAction(c);
    };
    state.idle = await clip('Idle.fbx'); state.idle.play();
    state.walk = await clip('Walking.fbx');
  })().catch(e => console.warn('[Escape] Etoile non chargée :', e));
  // on attend le « tap to start » : lire le FBX bloque la page, le bouton ne répondait plus
  if (window.BTLoad && window.BTLoad.whenStarted) window.BTLoad.whenStarted(go); else go();
  const step = (dt, moving) => {
    if (!state.mixer) return;
    if (state.walk && moving !== state.moving) {
      const from = moving ? state.idle : state.walk, to = moving ? state.walk : state.idle;
      from.fadeOut(0.2); to.reset().fadeIn(0.2).play();
      state.moving = moving;
    }
    const yaw = holder.rotation.y;             // ton corps, un peu en retrait de tes yeux
    state.self.position.set(holder.position.x + Math.sin(yaw) * 0.14, holder.position.y, holder.position.z + Math.cos(yaw) * 0.14);
    state.self.rotation.y = yaw;
    state.mixer.update(dt);
    state.raise();
    state.grip();
    // pendant le geste, le bras à l'écran remplace celui du corps (le miroir n'est pas touché : la taille des os n'y est pas copiée)
    state.arms.forEach(a => a.bone.scale.setScalar(a.side === reach.side && reach.t < REACH_TIME && state.view.has(a.side) ? 0.001 : 1));
    state.from.forEach((b, i) => {             // le miroir copie exactement la même pose
      const t = state.to[i];
      if (t) { t.position.copy(b.position); t.quaternion.copy(b.quaternion); }
    });
    state.gripTwin();
    if (state.neck) state.neck.getWorldPosition(state.cou.value);
    if (state.head) state.head.scale.setScalar(0.001);   // ta tête ne bouche pas la vue
  };
  step.show = v => { if (state.self) state.self.visible = v; };
  step.ready = () => !!state.idle;
  step.arm = () => state.view;
  return step;
}

// Silhouette provisoire
function makeAvatar() {
  const g = new THREE.Group();
  const mat = c => new THREE.MeshStandardMaterial({ color: c });
  const skin = mat(0xe0b394), dress = mat(0x6b5a8e), dark = mat(0x241c1c);
  mesh(g, new THREE.SphereGeometry(0.14, 20, 16), skin, 0, 1.66, 0);
  mesh(g, new THREE.SphereGeometry(0.16, 20, 16), dark, 0, 1.7, 0.05);
  mesh(g, new THREE.CylinderGeometry(0.14, 0.3, 0.75, 18), dress, 0, 1.12, 0);
  [-1, 1].forEach(s => {
    mesh(g, new THREE.CylinderGeometry(0.065, 0.055, 0.75, 12), skin, s * 0.11, 0.38, 0);
    mesh(g, new THREE.CylinderGeometry(0.045, 0.04, 0.65, 10), skin, s * 0.23, 1.15, 0).rotation.z = s * 0.14;
    mesh(g, new THREE.SphereGeometry(0.022, 8, 8), dark, s * 0.05, 1.68, -0.135);
  });
  return g;
}

// ---------- menu : le bouton home mène ici ----------
// en local : l'index.html du dossier qui contient world-escape-game
const LOCAL = location.protocol === 'file:' || /^(localhost|127\.|0\.0\.0\.0|192\.168\.|10\.|\[::1\])/.test(location.hostname);
const MENU_URL = LOCAL ? new URL('../../index.html', import.meta.url).href : 'https://pioupioucoder.github.io/Illusion/';
['pointerup', 'click'].forEach(type => window.addEventListener(type, e => {
  if (!e.target.closest || !e.target.closest('#homeButton')) return;
  e.preventDefault(); e.stopImmediatePropagation();
  window.location.href = MENU_URL;
}, true));

// ---------- cadenas à 6 molettes ----------
const DOOR_CODE = '120300';
const LOCK_CSS = `
#esc-lock{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;font-family:Georgia,serif;user-select:none;-webkit-user-select:none}
#esc-lock{z-index:60;background:radial-gradient(circle,rgba(40,24,14,.88),rgba(0,0,0,.95));touch-action:none}
#esc-lock .x{position:absolute;top:calc(14px + env(safe-area-inset-top,0px));right:16px;width:44px;height:44px;border-radius:50%;border:1px solid #b08a3e;background:#160d08;color:#f4ead0;font-size:20px;cursor:pointer}
#esc-lock .pad{position:relative;width:min(380px,94vw);padding-top:150px}
#esc-lock .shackle{position:absolute;left:19%;right:19%;top:14px;height:170px;box-sizing:border-box;border:30px solid transparent;border-bottom:0;border-radius:130px 130px 0 0;
 background:linear-gradient(#0000,#0000) padding-box,linear-gradient(100deg,#4b5057,#f4f6f8 22%,#878d95 45%,#e4e7ea 68%,#3d4248) border-box;
 -webkit-mask:linear-gradient(#000 0 0) padding-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;transition:transform .45s cubic-bezier(.3,1.8,.5,1)}
#esc-lock.open .shackle{transform:translateY(-38px)}
#esc-lock .body{position:relative;padding:34px 16px 40px;border-radius:26px 26px 48px 48px;
 background:repeating-linear-gradient(0deg,#fff1 0 1px,#0000 1px 3px),linear-gradient(105deg,#6e4f18,#e9c977 20%,#a87f30 45%,#f3dc97 62%,#8b6522 85%,#5a3f12);
 box-shadow:inset 0 3px 2px #fff8,inset 0 -8px 12px #0007,0 24px 40px #000c}
#esc-lock .wheels{display:flex;gap:5px;padding:9px;border-radius:12px;background:#140d05;box-shadow:inset 0 4px 10px #000,0 2px 0 #fff6}
#esc-lock .w{position:relative;flex:1;height:132px;overflow:hidden;border-radius:6px;cursor:ns-resize;touch-action:none;outline:none;
 background:repeating-linear-gradient(0deg,#0003 0 2px,#0000 2px 8px),linear-gradient(#17191c,#9aa0a8 30%,#f2f3f5 50%,#9aa0a8 70%,#17191c)}
#esc-lock .w:focus-visible{box-shadow:0 0 0 3px #fff}
#esc-lock .w b{display:block;height:44px;line-height:44px;text-align:center;font-size:30px;color:#17120c;text-shadow:0 1px 0 #fff9;transform:scaleY(.65);opacity:.7}
#esc-lock .w b:nth-child(2){transform:none;opacity:1;font-size:36px}
#esc-lock .screw{position:absolute;bottom:14px;width:13px;height:13px;border-radius:50%;background:linear-gradient(45deg,#0000 42%,#3a2808 43% 57%,#0000 58%),radial-gradient(#f3dc97,#7a5a1e)}
`;
let lockSound = null;
function clickSound(freq, dur) {
  try {
    lockSound = lockSound || new (window.AudioContext || window.webkitAudioContext)();
    const o = lockSound.createOscillator(), v = lockSound.createGain(), t = lockSound.currentTime;
    o.type = 'square'; o.frequency.value = freq;
    v.gain.setValueAtTime(0.07, t); v.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(v); v.connect(lockSound.destination); o.start(t); o.stop(t + dur);
  } catch (e) {}
}
// si le jeu est affiché dans un cadre, on change toute la page
function goMenu() {
  try { window.top.location.href = MENU_URL; } catch (e) { window.location.href = MENU_URL; }
}
function endOfDay(recommencer) {
  if (window.EscapeSave) window.EscapeSave.set('escape-day1-done', true);
  const end = document.createElement('div'); end.id = 'esc-end'; end.textContent = 'end of Day 1';
  end.style.cssText = 'position:fixed;inset:0;z-index:100;display:flex;align-items:center;justify-content:center;background:#000;color:#f4ead0;font:clamp(34px,9vw,72px) Georgia,serif;user-select:none;opacity:0;transition:opacity 1.4s';
  document.body.appendChild(end);
  setTimeout(() => { end.style.opacity = '1'; }, 30);
  const barre = document.createElement('div');
  barre.style.cssText = 'position:absolute;left:0;right:0;bottom:calc(8% + env(safe-area-inset-bottom,0px));display:flex;justify-content:center;gap:18px';
  end.appendChild(barre);
  const bouton = (nom, action) => {
    const b = document.createElement('button');
    b.textContent = nom;
    b.style.cssText = 'font:20px Georgia,serif;letter-spacing:.2em;color:#f4ead0;background:none;border:1px solid #b08a3e;border-radius:6px;padding:14px 34px;cursor:pointer';
    b.onclick = action;
    barre.appendChild(b);
  };
  bouton('Retry', () => {
    if (window.EscapeSave && window.EscapeSave.retry) window.EscapeSave.retry();
    else { end.remove(); recommencer(); }
  });
  bouton('Home', goMenu);
  if (document.pointerLockElement) document.exitPointerLock();
  ['pointerdown', 'pointerup', 'click', 'touchstart', 'touchend'].forEach(t => end.addEventListener(t, e => e.stopPropagation()));
}
let lockBox = null, lockKey = null;
window.addEventListener('keydown', e => { if (lockKey) { e.stopImmediatePropagation(); lockKey(e); } }, true);
function showPadlock(onOpen) {
  if (lockBox) return;
  if (document.pointerLockElement) document.exitPointerLock();
  if (!document.getElementById('esc-lock-css')) {
    const s = document.createElement('style'); s.id = 'esc-lock-css'; s.textContent = LOCK_CSS; document.head.appendChild(s);
  }
  const box = lockBox = document.createElement('div'); box.id = 'esc-lock';
  box.innerHTML = '<button class="x" aria-label="Close">✕</button><div class="pad"><div class="shackle"></div><div class="body"><div class="wheels"></div><i class="screw" style="left:20px"></i><i class="screw" style="right:20px"></i></div></div>';
  ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchend', 'wheel'].forEach(t => box.addEventListener(t, e => e.stopPropagation()));
  const digits = [0, 0, 0, 0, 0, 0], wheels = [];
  let solved = false;
  const close = () => { box.remove(); lockBox = null; lockKey = null; window._doorAnimating = false; };
  const turn = (i, step) => {
    if (solved) return;
    digits[i] = (digits[i] + step + 10) % 10;
    [...wheels[i].children].forEach((n, k) => { n.textContent = (digits[i] + k + 9) % 10; });
    wheels[i].setAttribute('aria-valuenow', digits[i]);
    clickSound(1400, 0.03);
    if (digits.join('') !== DOOR_CODE) return;
    solved = true;
    setTimeout(() => { box.classList.add('open'); clickSound(220, 0.25); }, 350);
    setTimeout(() => { close(); onOpen(); }, 1500);
  };
  digits.forEach((d, i) => {
    const w = document.createElement('div'); w.className = 'w'; w.tabIndex = 0;
    w.setAttribute('role', 'spinbutton'); w.setAttribute('aria-label', 'Digit ' + (i + 1));
    w.innerHTML = '<b>9</b><b>0</b><b>1</b>';
    let y = null, moved = false;
    w.addEventListener('pointerdown', e => { y = e.clientY; moved = false; w.focus(); w.setPointerCapture(e.pointerId); });
    w.addEventListener('pointermove', e => {
      if (y === null || Math.abs(e.clientY - y) < 26) return;
      turn(i, e.clientY < y ? 1 : -1); y = e.clientY; moved = true;
    });
    w.addEventListener('pointerup', e => {
      const r = w.getBoundingClientRect();
      if (y !== null && !moved) turn(i, e.clientY < r.top + r.height / 2 ? -1 : 1);
      y = null;
    });
    w.addEventListener('pointercancel', () => { y = null; });
    w.addEventListener('wheel', e => { e.preventDefault(); turn(i, e.deltaY > 0 ? 1 : -1); }, { passive: false });
    wheels.push(w); box.querySelector('.wheels').appendChild(w);
  });
  lockKey = e => {
    const i = Math.max(0, wheels.indexOf(document.activeElement));
    const go = n => wheels[(n + 6) % 6].focus();
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowUp') turn(i, -1);
    else if (e.key === 'ArrowDown') turn(i, 1);
    else if (e.key === 'ArrowLeft') go(i - 1);
    else if (e.key === 'ArrowRight') go(i + 1);
    else if (/^[0-9]$/.test(e.key)) { turn(i, +e.key - digits[i]); go(i + 1); }
    else return;
    e.preventDefault();
  };
  box.querySelector('.x').onclick = close;
  window._doorAnimating = true;          // le PC ignore les clics pendant ce temps
  document.body.appendChild(box);
  wheels[0].focus();
}

// ---------- la chambre sombre derrière la porte (inscriptions reprises de floor6.js) ----------
function buildDarkRoom(scene, o) {
    const W = o.W, H = o.H, DW = o.DW, DH = o.DH;
    const L = 12, D = 9;
    const Z0 = -2.5, Z1 = Z0 + D, CZ = (Z0 + Z1) / 2;   // agrandie vers +z : le reflet du miroir ne la traverse pas                          // profondeur et largeur
    const X0 = -W / 2 - 0.1, X1 = X0 - L, CX = (X0 + X1) / 2;
    const WALL_H = H;
    const group = new THREE.Group();
    scene.add(group);
    const surfMats = [];
        // ── Générateur pseudo-aléatoire (mêmes inscriptions à chaque partie)
        function rng(seed) {
            let a = seed >>> 0;
            return function() {
                a = (a + 0x6D2B79F5) >>> 0;
                let t = a;
                t = Math.imul(t ^ (t >>> 15), t | 1);
                t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
                return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
            };
        }
        const COLS = ['#b3001b', '#cf0f22', '#e8202f', '#8f0012', '#5a0009', '#ff3040', '#d4152a'];
        const FONT = '"Segoe Script","Bradley Hand","Brush Script MT","Comic Sans MS",cursive';
        const pick = function(r, arr) { return arr[(r() * arr.length) | 0]; };

        // ── Briques de dessin
        let CUR = null;   // { list, ctx } : coulures de la surface en cours, dessinées sur un calque à part (animé par un shader)
        function addDrip(x, y, dx, len, lw, col) {
            CUR.list.push({ x: x, y: y, dx: dx, len: len, lw: lw });
            const c = CUR.ctx;                    // même dessin que les anciennes coulures : trait de la couleur de la lettre + goutte ronde au bout
            c.save();
            c.strokeStyle = col; c.fillStyle = col; c.lineWidth = lw; c.lineCap = 'butt';
            c.beginPath(); c.moveTo(x, y); c.lineTo(x + dx, y + len); c.stroke();
            c.beginPath(); c.arc(x + dx, y + len, lw * 0.85, 0, Math.PI * 2); c.fill();
            c.restore();
        }
        function drip(ctx, x, y, size, col, r) {
            const len = size * (0.4 + r() * 2.6);
            const lw = Math.max(2, size * (0.03 + r() * 0.04));
            const dx = (r() - 0.5) * lw * 0.6;
            if (CUR) { addDrip(x, y, dx, len, lw, col); return; }
            ctx.save();
            ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx, y + len); ctx.stroke();
            ctx.beginPath(); ctx.arc(x + dx, y + len, lw * 0.85, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
        }
        function splat(ctx, x, y, rad, col, r) {
            ctx.save();
            ctx.fillStyle = col;
            ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
            const n = 6 + ((r() * 8) | 0);
            for (let i = 0; i < n; i++) {
                const a = r() * Math.PI * 2, d = rad * (1.2 + r() * 3.2);
                ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, rad * (0.12 + r() * 0.35), 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
        }
        function zigzag(ctx, x, y, len, size, ang, col, r) {
            ctx.save();
            ctx.translate(x, y); ctx.rotate(ang);
            ctx.strokeStyle = col; ctx.lineWidth = size * 0.05; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
            ctx.beginPath(); ctx.moveTo(0, 0);
            const n = 8 + ((r() * 8) | 0);
            for (let i = 1; i <= n; i++) ctx.lineTo(len * i / n, (i % 2 ? -1 : 1) * size * (0.1 + r() * 0.25));
            ctx.stroke();
            ctx.restore();
        }

        // Une lettre tremblante (légèrement tournée, étirée, décalée)
        function glyph(ctx, ch, w, size, r, mode) {
            ctx.save();
            ctx.translate(0, (r() - 0.5) * size * 0.14);
            ctx.rotate((r() - 0.5) * 0.35);
            ctx.scale(1, 0.9 + r() * 0.3);
            if (mode === 'thin') {
                ctx.lineWidth = Math.max(1, size * 0.022); ctx.strokeText(ch, -w / 2, 0);
            } else {
                ctx.lineWidth = size * 0.045;
                ctx.fillText(ch, -w / 2, 0);
                ctx.strokeText(ch, -w / 2, 0);
                if (mode === 'double') { ctx.translate(size * 0.025, size * 0.02); ctx.fillText(ch, -w / 2, 0); }
            }
            ctx.restore();
        }

        // Écrit un texte centré en (cx, cy). o.mode : 'fill' | 'thin' | 'double'
        function scrawl(S, text, cx, cy, size, ang, col, o) {
            const ctx = S.ctx, r = S.r;
            ctx.save();
            ctx.font = 'bold ' + size + 'px ' + FONT;
            ctx.textBaseline = 'alphabetic';
            const total = ctx.measureText(text).width * 0.92;
            const ca = Math.cos(ang), sa = Math.sin(ang);
            const ox = cx - (ca * total / 2 + sa * 0.3 * size), oy = cy - (sa * total / 2 - ca * 0.3 * size);
            ctx.translate(ox, oy);
            ctx.rotate(ang);
            ctx.globalAlpha = o.alpha || 1;
            ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineJoin = 'round';
            ctx.shadowColor = col; ctx.shadowBlur = o.mode === 'thin' ? 0 : size * 0.05;
            let x = 0;
            const drips = [];
            for (const ch of text) {
                const w = ctx.measureText(ch).width;
                ctx.save();
                ctx.translate(x + w / 2, 0);
                glyph(ctx, ch, w, size, r, o.mode);
                ctx.restore();
                if (ch !== ' ' && o.drips && r() < 0.38) drips.push([x + w * (0.2 + r() * 0.6), size * 0.08]);
                x += w * (0.85 + r() * 0.2);
            }
            if (o.strike && r() < o.strike) {             // trait rageur à travers le texte
                ctx.shadowBlur = 0; ctx.lineWidth = size * 0.05; ctx.lineCap = 'round';
                ctx.beginPath();
                const yy = -size * 0.25 + r() * size * 0.4;
                ctx.moveTo(-size * 0.1, yy);
                for (let i = 1; i <= 7; i++) ctx.lineTo(x * i / 7, yy + (r() - 0.5) * size * 0.2);
                ctx.stroke();
            }
            ctx.restore();
            drips.forEach(function(d) {   // les coulures tombent toujours vers le bas du mur
                drip(ctx, ox + ca * d[0] - sa * d[1], oy + sa * d[0] + ca * d[1], size * 0.8, col, r);
            });
            return total;
        }

        // Place un texte sans trop chevaucher les autres (un léger chevauchement reste possible)
        function putText(S, text, sizeM, o) {
            o = o || {};
            const r = S.r, size = sizeM * S.ppm;
            S.ctx.save(); S.ctx.font = 'bold ' + size + 'px ' + FONT;
            const w = S.ctx.measureText(text).width * 0.92;
            S.ctx.restore();
            const rad = Math.hypot(w, size * 1.15) / 2 * 0.8;
            const ang = o.ang !== undefined ? o.ang : (S.free ? r() * Math.PI * 2 : (r() - 0.5) * 0.5);
            let cx = o.x, cy = o.y;
            if (cx === undefined) {
                let ok = false;
                for (let t = 0; t < 70 && !ok; t++) {
                    cx = r() * S.W; cy = r() * S.H;
                    ok = S.fits(cx, cy, rad);
                }
                if (!ok) return false;
            }
            scrawl(S, text, cx, cy, size, ang, o.col || pick(r, COLS), {
                mode: o.mode || 'fill', alpha: o.alpha, drips: o.drips !== undefined ? o.drips : S.gravity, strike: o.strike !== undefined ? o.strike : 0.25
            });
            S.placed.push({ x: cx, y: cy, r: rad });
            return true;
        }

        const PHRASES = ['I love you', 'I love you', 'Zephyr', 'Zephyr', 'I love Zephyr', 'I love you Zephyr'];
        // Remplit les espaces libres : surtout du petit/moyen texte lisible, quelques gros
        function fillTexts(S, n, minM, maxM) {
            const r = S.r;
            for (let i = 0; i < n; i++) {
                const sz = minM + (maxM - minM) * Math.pow(r(), 2.2);
                const q = r();
                putText(S, pick(r, PHRASES), sz, { mode: q < 0.65 ? 'fill' : q < 0.85 ? 'thin' : 'double', alpha: 0.72 + r() * 0.28 });
            }
        }

        function heart(S, x, y, s, col) {
            const ctx = S.ctx, r = S.r;
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate((r() - 0.5) * 0.25);
            ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
            ctx.shadowColor = col; ctx.shadowBlur = s * 0.04;
            for (let p = 0; p < 4; p++) {                 // repassé plusieurs fois, comme au feutre
                ctx.lineWidth = s * (0.035 + r() * 0.03);
                ctx.beginPath();
                for (let i = 0; i <= 48; i++) {
                    const t = i / 48 * Math.PI * 2;
                    const hx = 16 * Math.pow(Math.sin(t), 3);
                    const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
                    const px = hx / 17 * s * 0.5 + (r() - 0.5) * s * 0.03, py = hy / 17 * s * 0.5 + (r() - 0.5) * s * 0.03;
                    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
                }
                ctx.stroke();
            }
            ctx.lineWidth = s * 0.04;                     // une estafilade en travers
            ctx.beginPath();
            ctx.moveTo(-s * 0.55, -s * 0.3);
            for (let i = 1; i <= 6; i++) ctx.lineTo(-s * 0.55 + s * 1.1 * i / 6, -s * 0.3 + s * 0.7 * i / 6 + (r() - 0.5) * s * 0.1);
            ctx.stroke();
            ctx.restore();
            S.placed.push({ x: x, y: y, r: s * 0.55 });
            if (S.gravity) for (let i = 0; i < 3; i++) drip(ctx, x + (r() - 0.5) * s * 0.3, y + s * 0.4, s * 0.5, col, r);
        }

        // Main : paume étroite, quatre doigts effilés avec leurs plis, pouce, traînée du bras
        // et du sang qui coule des bouts de doigts. mirror = main inversée.
        function hand(S, x, y, s, ang, col, mirror) {
            const ctx = S.ctx, r = S.r;
            const ca = Math.cos(ang), sa = Math.sin(ang), mx = mirror ? -1 : 1;
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(ang);
            if (mirror) ctx.scale(-1, 1);
            ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
            ctx.shadowColor = col; ctx.shadowBlur = s * 0.025;

            // traînée du poignet / de l'avant-bras vers le bas
            const g = ctx.createLinearGradient(0, s * 0.45, 0, s * 1.8);
            g.addColorStop(0, col); g.addColorStop(1, 'rgba(120,0,16,0)');
            ctx.save();
            ctx.globalAlpha = 0.6; ctx.fillStyle = g; ctx.shadowBlur = 0;
            ctx.beginPath(); ctx.moveTo(-0.15 * s, 0.45 * s); ctx.lineTo(0.15 * s, 0.45 * s);
            ctx.lineTo(0.2 * s, 1.8 * s); ctx.lineTo(-0.2 * s, 1.8 * s); ctx.fill();
            ctx.restore();

            // paume
            ctx.beginPath();
            ctx.moveTo(-0.14 * s, 0.62 * s);
            ctx.bezierCurveTo(-0.27 * s, 0.4 * s, -0.27 * s, 0.1 * s, -0.24 * s, -0.08 * s);
            ctx.lineTo(0.24 * s, -0.08 * s);
            ctx.bezierCurveTo(0.29 * s, 0.1 * s, 0.24 * s, 0.4 * s, 0.14 * s, 0.62 * s);
            ctx.closePath(); ctx.fill();

            // doigt effilé : base (x0,y0), longueur, largeur base → bout, inclinaison
            function finger(x0, y0, len, w0, w1, bend) {
                const tx = x0 + bend * len, ty = y0 - len;
                ctx.beginPath();
                ctx.moveTo(x0 - w0 / 2, y0);
                ctx.quadraticCurveTo((x0 + tx) / 2 - w0 / 2 * 0.9, (y0 + ty) / 2, tx - w1 / 2, ty);
                ctx.arc(tx, ty, w1 / 2, Math.PI, 0, false);
                ctx.quadraticCurveTo((x0 + tx) / 2 + w0 / 2 * 0.9, (y0 + ty) / 2, x0 + w0 / 2, y0);
                ctx.closePath(); ctx.fill();
                return [tx, ty];
            }
            // index, majeur, annulaire, auriculaire
            const spec = [[0.175, 0.52, 0.1, 0.07, 0.05], [0.065, 0.6, 0.1, 0.07, 0.02], [-0.05, 0.55, 0.095, 0.068, -0.03], [-0.165, 0.42, 0.085, 0.06, -0.08]];
            const tips = [];
            spec.forEach(function(f) {
                const len = f[1] * s * (0.96 + r() * 0.08), bend = f[4] + (r() - 0.5) * 0.06;
                const t = finger(f[0] * s, -0.06 * s, len, f[2] * s, f[3] * s, bend);
                tips.push(t);
            });
            // pouce, plus court et plus large, écarté
            const th = finger(0.2 * s, 0.34 * s, 0.4 * s, 0.12 * s, 0.09 * s, 0.62);
            tips.push(th);

            // plis des doigts et lignes de la paume : traits sombres (sang qui a séché dans les creux)
            ctx.shadowBlur = 0;
            ctx.strokeStyle = 'rgba(55,0,8,0.55)'; ctx.lineWidth = s * 0.011;
            spec.forEach(function(f, i) {
                [0.33, 0.66].forEach(function(q) {
                    const cx = f[0] * s + f[4] * f[1] * s * q, cy = -0.06 * s - f[1] * s * q, w = f[2] * s * 0.36;
                    ctx.beginPath(); ctx.moveTo(cx - w, cy); ctx.quadraticCurveTo(cx, cy + s * 0.012, cx + w, cy); ctx.stroke();
                });
            });
            ctx.beginPath(); ctx.moveTo(-0.2 * s, 0.1 * s); ctx.quadraticCurveTo(0, 0.2 * s, 0.22 * s, 0.05 * s); ctx.stroke();   // ligne de cœur
            ctx.beginPath(); ctx.moveTo(0.08 * s, 0.04 * s); ctx.quadraticCurveTo(0.0 * s, 0.28 * s, 0.1 * s, 0.5 * s); ctx.stroke(); // ligne de vie
            ctx.restore();

            // du sang coule des bouts de doigts (en repère mur : toujours vers le bas)
            if (S.gravity) {
                tips.forEach(function(t, i) {
                    if (r() < 0.75) {
                        const lx = t[0] * mx;
                        drip(ctx, x + ca * lx - sa * t[1], y + sa * lx + ca * t[1], s * (0.45 + r() * 0.5), col, r);
                    }
                });
                drip(ctx, x + ca * 0.05 * s * mx - sa * 0.6 * s, y + sa * 0.05 * s * mx + ca * 0.6 * s, s * 0.9, col, r);   // poignet
            }
            S.placed.push({ x: x, y: y - 0.05 * s, r: 0.8 * s });
        }

        function eye(S, x, y, s, col) {
            const ctx = S.ctx, r = S.r;
            ctx.save();
            ctx.translate(x, y);
            ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
            ctx.shadowColor = col; ctx.shadowBlur = s * 0.04;
            for (let p = 0; p < 3; p++) {
                const j = (r() - 0.5) * s * 0.08;
                ctx.lineWidth = s * (0.035 + r() * 0.03);
                ctx.beginPath(); ctx.moveTo(-s, j);
                ctx.quadraticCurveTo(0, -s * 0.8 + j, s, j);
                ctx.quadraticCurveTo(0, s * 0.8 + j, -s, j);
                ctx.stroke();
            }
            ctx.lineWidth = s * 0.05;
            ctx.beginPath(); ctx.arc(0, 0, s * 0.34, 0, Math.PI * 2); ctx.stroke();
            ctx.beginPath(); ctx.arc(0, 0, s * 0.17, 0, Math.PI * 2); ctx.fill();
            ctx.lineWidth = s * 0.035;
            for (let i = 0; i < 9; i++) {                 // cils
                const a = -Math.PI * (0.15 + 0.7 * i / 8);
                ctx.beginPath(); ctx.moveTo(Math.cos(a) * s * 0.85, Math.sin(a) * s * 0.55);
                ctx.lineTo(Math.cos(a) * s * 1.1, Math.sin(a) * s * 0.85); ctx.stroke();
            }
            ctx.restore();
            S.placed.push({ x: x, y: y, r: s * 1.1 });
            if (S.gravity) { drip(ctx, x - s * 0.1, y + s * 0.5, s * 0.9, col, r); drip(ctx, x + s * 0.3, y + s * 0.45, s * 0.6, col, r); }
        }

        function tally(S, x, y, s, groups, col) {         // traits de comptage : combien de jours ?
            const ctx = S.ctx, r = S.r;
            ctx.save();
            ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineWidth = s * 0.07;
            ctx.shadowColor = col; ctx.shadowBlur = s * 0.04;
            for (let g = 0; g < groups; g++) {
                const gx = x + (g % 4) * s * 1.35, gy = y + Math.floor(g / 4) * s * 1.5;
                for (let i = 0; i < 4; i++) {
                    ctx.beginPath(); ctx.moveTo(gx + i * s * 0.28, gy + (r() - 0.5) * s * 0.06);
                    ctx.lineTo(gx + i * s * 0.28 + (r() - 0.5) * s * 0.06, gy + s); ctx.stroke();
                }
                ctx.beginPath(); ctx.moveTo(gx - s * 0.12, gy + s * 0.85); ctx.lineTo(gx + s * 0.95, gy + s * 0.12); ctx.stroke();
            }
            ctx.restore();
            S.placed.push({ x: x + s * 2, y: y + s * 0.8, r: s * (1.5 + Math.min(groups, 4) * 0.2) });
        }

        // Le même texte recopié ligne après ligne, de plus en plus déglingué (« punition »)
        function lines(S, text, cx, y0, rows, sizeM, col) {
            const r = S.r, size = sizeM * S.ppm;
            for (let i = 0; i < rows; i++) {
                const m = i / (rows - 1 || 1);
                const w = scrawl(S, text, cx + (r() - 0.5) * m * size * 1.2, y0 + i * size * 1.25, size * (1 + m * 0.35), (r() - 0.5) * m * 0.22, col,
                    { mode: 'fill', alpha: 0.95 - m * 0.2, drips: i === rows - 1 || r() < 0.2, strike: 0.1 + m * 0.4 });
                S.placed.push({ x: cx, y: y0 + i * size * 1.25, r: w / 2 * 0.8 });
            }
        }

        // Texte en cercle / en spirale. r1 === r0 : cercle ; sinon spirale qui s'ouvre vers l'extérieur
        function ringText(S, text, cx, cy, r0, r1, sizeM, col, turns) {
            const ctx = S.ctx, r = S.r, size = sizeM * S.ppm;
            ctx.save();
            ctx.font = 'bold ' + size + 'px ' + FONT;
            ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineJoin = 'round';
            ctx.shadowColor = col; ctx.shadowBlur = size * 0.04;
            let th = r() * 6.28, rad = r0 * S.ppm, i = 0;
            const R0 = r0 * S.ppm, R1 = r1 * S.ppm, end = th + Math.PI * 2 * (turns || 1);
            while (th < end && i < 2500) {
                const ch = text[i % text.length]; i++;
                const w = ctx.measureText(ch).width;
                if (ch !== ' ') {
                    ctx.save();
                    ctx.translate(cx + Math.cos(th) * rad, cy + Math.sin(th) * rad);
                    ctx.rotate(th + Math.PI / 2);
                    glyph(ctx, ch, w, size, r, 'fill');
                    ctx.restore();
                }
                const dth = (w * 0.9) / Math.max(rad, 1);
                th += dth;
                rad = R0 + (R1 - R0) * ((th - (end - Math.PI * 2 * (turns || 1))) / (Math.PI * 2 * (turns || 1)));
            }
            ctx.restore();
            S.placed.push({ x: cx, y: cy, r: Math.max(R0, R1) });
        }

        // Pas nus de (x0,y0) à (x1,y1) (pixels), pied gauche / pied droit
        function footprints(S, x0, y0, x1, y1, step, col, wob) {
            const ctx = S.ctx, r = S.r, ppm = S.ppm;
            const L = Math.hypot(x1 - x0, y1 - y0), n = Math.floor(L / step);
            const hd = Math.atan2(y1 - y0, x1 - x0), nx = -Math.sin(hd), ny = Math.cos(hd);
            for (let i = 0; i <= n; i++) {
                const t = i * step, side = i % 2 ? 1 : -1;
                const off = side * 0.11 * ppm + Math.sin(i * 0.7) * wob * ppm;
                const px = x0 + Math.cos(hd) * t + nx * off, py = y0 + Math.sin(hd) * t + ny * off;
                ctx.save();
                ctx.translate(px, py);
                ctx.rotate(hd + Math.PI / 2 + (r() - 0.5) * 0.25);
                ctx.globalAlpha = 0.9 - (i / (n + 1)) * 0.45;   // l'empreinte s'estompe en s'éloignant
                ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = ppm * 0.01;
                ctx.beginPath(); ctx.ellipse(0, 0, 0.05 * ppm, 0.115 * ppm, 0, 0, Math.PI * 2); ctx.fill();     // plante
                ctx.beginPath(); ctx.arc(0, 0.1 * ppm, 0.04 * ppm, 0, Math.PI * 2); ctx.fill();                  // talon
                for (let f = 0; f < 5; f++) {
                    ctx.beginPath();
                    ctx.arc((f - 2) * 0.022 * ppm * side, -0.125 * ppm + Math.abs(f - 1) * 0.006 * ppm, (0.021 - f * 0.0016) * ppm, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
                S.placed.push({ x: px, y: py, r: 0.12 * ppm });
            }
        }

        // Longues coulures qui partent du haut du mur (comme si ça avait coulé du plafond)
        function streaks(S, n) {
            const ctx = S.ctx, r = S.r;
            for (let i = 0; i < n; i++) {
                const x = r() * S.W, len = (0.3 + r() * 2.2) * S.ppm, lw = (0.012 + r() * 0.03) * S.ppm;
                const col = pick(r, COLS);
                addDrip(x, 0, (r() - 0.5) * lw, len, lw, col);
            }
        }

        // ── Carte des coulures : chaque coulure est un trait vertical dont les canaux codent
        //    R = avancement le long de la coulure (0 en haut → 1 au bout), G = retard de départ, B = vitesse.
        //    Le shader la fait couler : elle s'allonge peu à peu, puis une goutte glisse sans fin le long du trait.
        function renderDrips(S, holes) {
            const c = document.createElement('canvas');
            c.width = S.cw; c.height = S.ch;
            const ctx = c.getContext('2d');
            ctx.scale(1, S.ch / S.H);
            S.drips.forEach(function(d) {
                const vel = 0.04 + Math.random() * 0.1;                      // mètres par seconde
                const rate = Math.min(0.3, Math.max(0.015, vel / Math.max(d.len / S.ppm, 0.05)));
                const dB = Math.round(Math.random() * 255), rB = Math.round(rate / 0.3 * 255);
                const g = ctx.createLinearGradient(0, d.y, 0, d.y + d.len);
                g.addColorStop(0, 'rgb(0,' + dB + ',' + rB + ')');
                g.addColorStop(1, 'rgb(255,' + dB + ',' + rB + ')');
                ctx.strokeStyle = g; ctx.lineWidth = d.lw; ctx.lineCap = 'butt';
                ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.dx, d.y + d.len); ctx.stroke();
                ctx.fillStyle = 'rgb(255,' + dB + ',' + rB + ')';             // la goutte au bout
                ctx.beginPath(); ctx.arc(d.x + d.dx, d.y + d.len, d.lw * 0.85, 0, Math.PI * 2); ctx.fill();
            });
            holes.forEach(function(h) { ctx.clearRect(h[0], h[1], h[2] - h[0], h[3] - h[1]); });
            return flatTex(c);
        }
        function flatTex(c) {      // pas de mipmaps : les canaux codés ne doivent pas se mélanger
            const tex = new THREE.CanvasTexture(c);
            tex.generateMipmaps = false;
            tex.minFilter = THREE.LinearFilter;
            tex.magFilter = THREE.LinearFilter;
            return tex;
        }
        const DRIP_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
        // dripColor = les coulures telles qu'elles étaient dessinées (couleur de la lettre, bout rond) ;
        // dripInfo = avancement / retard / vitesse. On garde les couleurs d'origine telles quelles (pas de conversion).
        const DRIP_FS = [
            'uniform sampler2D dripColor; uniform sampler2D dripInfo; uniform float uTime; uniform float uOpacity; varying vec2 vUv;',
            'void main(){',
            '  vec4 c = texture2D(dripColor, vUv);',
            '  vec4 d = texture2D(dripInfo, vUv);',
            '  if (c.a < 0.02 || d.a < 0.02) discard;',
            '  float p = d.r;',
            '  float t0 = uTime - d.g * 8.0;',
            '  float rate = max(d.b * 0.3, 0.012);',
            '  float g = clamp(t0 * rate, 0.0, 1.0);',
            '  if (t0 <= 0.0 || p > g) discard;',
            '  float done = step(0.999, g);',
            '  float cyc = fract(t0 * rate * 0.5 + fract(d.g * 37.1));',
            '  float bead = done * smoothstep(0.06, 0.0, abs(p - cyc));',
            '  float tip = (1.0 - done) * smoothstep(0.05, 0.0, g - p);',
            '  vec3 col = mix(c.rgb, min(c.rgb * 1.3 + vec3(0.05, 0.02, 0.03), vec3(1.0)), 0.8 * (bead + tip));',
            '  gl_FragColor = vec4(col, c.a * uOpacity);',
            '}'
        ].join('\n');
        const dripMats = [];

        // ── Une surface = un canvas. wm × hm en mètres ; spec.holes = [u0, v0, u1, v1] laissés vides ; spec.compose(S)
        function makeSurface(wm, hm, cw, ch, seed, spec) {
            const c = document.createElement('canvas');
            c.width = cw; c.height = ch;
            const ctx = c.getContext('2d');
            const ppm = cw / wm;
            ctx.scale(1, ch / (hm * ppm));             // on dessine en pixels « carrés »
            const holes = (spec.holes || []).map(function(h) { return [h[0] * ppm, h[1] * ppm, h[2] * ppm, h[3] * ppm]; });
            const S = {
                ctx: ctx, r: rng(seed), W: cw, H: hm * ppm, ppm: ppm, free: !!spec.free, gravity: !spec.free,
                cw: cw, ch: ch, placed: [], tol: 0.62,
                fits: function(x, y, rad) {
                    for (let i = 0; i < holes.length; i++) {
                        const h = holes[i], pad = rad * 0.5;
                        if (x > h[0] - pad && x < h[2] + pad && y > h[1] - pad && y < h[3] + pad) return false;
                    }
                    for (let i = 0; i < S.placed.length; i++) {
                        const p = S.placed[i], dx = p.x - x, dy = p.y - y, m = (p.r + rad) * S.tol;
                        if (dx * dx + dy * dy < m * m) return false;
                    }
                    return true;
                }
            };
            const dcv = document.createElement('canvas');       // calque des coulures (mêmes dimensions)
            dcv.width = cw; dcv.height = ch;
            const dctx = dcv.getContext('2d');
            dctx.scale(1, ch / (hm * ppm));
            CUR = { list: [], ctx: dctx };
            S.drips = CUR.list;
            spec.compose(S);
            CUR = null;
            holes.forEach(function(h) { ctx.clearRect(h[0], h[1], h[2] - h[0], h[3] - h[1]); });
            const tex = new THREE.CanvasTexture(c);
            tex.encoding = THREE.sRGBEncoding;
            tex.anisotropy = 8;
            let dripColor = null, dripInfo = null;
            if (S.drips.length) {
                holes.forEach(function(h) { dctx.clearRect(h[0], h[1], h[2] - h[0], h[3] - h[1]); });
                dripColor = flatTex(dcv);
                dripInfo = renderDrips(S, holes);
            }
            return { tex: tex, dripColor: dripColor, dripInfo: dripInfo };
        }

        function addSurface(w, h, cw, ch, seed, spec, px, py, pz, rx, ry) {
            const res = makeSurface(w, h, cw, ch, seed, spec);
            const mat = new THREE.MeshBasicMaterial({
                map: res.tex, transparent: true, opacity: 0, depthWrite: false,
                polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
            });
            surfMats.push(mat);
            const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
            m.position.set(px, py, pz);
            m.rotation.x = rx || 0;
            m.rotation.y = ry || 0;
            m.renderOrder = 5;
            group.add(m);
            if (res.dripInfo) {                      // calque des coulures animées, posé sur la même surface
                const dm = new THREE.ShaderMaterial({
                    uniforms: { dripColor: { value: res.dripColor }, dripInfo: { value: res.dripInfo }, uTime: { value: 0 }, uOpacity: { value: 0 } },
                    vertexShader: DRIP_VS, fragmentShader: DRIP_FS, transparent: true, depthWrite: false,
                    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
                });
                dripMats.push(dm);
                const dmesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), dm);
                dmesh.renderOrder = 6;
                m.add(dmesh);
            }
        }

        function scribbles(S, n) {
            const r = S.r;
            for (let i = 0; i < n; i++) zigzag(S.ctx, r() * S.W, r() * S.H, (0.4 + r() * 1.2) * S.ppm, 0.2 * S.ppm, S.free ? r() * 6.283 : (r() - 0.5) * 1.2, pick(r, COLS), r);
        }
        function splats(S, n, maxM) {
            const r = S.r;
            for (let i = 0; i < n; i++) splat(S.ctx, r() * S.W, r() * S.H, (0.01 + r() * maxM) * S.ppm, pick(r, COLS), r);
        }


        // ── La lumière de l'autre chambre : elle n'entre QUE par l'ouverture, et le battant fait de l'ombre.
        const uAngle = { value: 0 };
        const num = v => v.toFixed(4);
        const FS = `
uniform vec3 base; uniform float uAngle; varying vec3 vP;
const float WX = ${num(-W / 2)}, HW = ${num(DW / 2)}, DOORH = ${num(DH)}, DOORW = ${num(DW)};
// 1 si le rayon entre ce point et la lampe passe par la porte sans toucher le battant
float ray(vec3 lamp) {
  vec3 d = lamp - vP;
  if (d.x <= 0.001) return 0.0;
  vec3 q = vP + d * ((WX - vP.x) / d.x);
  float open = smoothstep(-0.02, 0.02, HW - abs(q.z)) * smoothstep(-0.02, 0.02, DOORH - q.y) * step(0.0, q.y);
  vec2 h = vec2(WX + 0.06, -HW), e = vec2(sin(uAngle), cos(uAngle)) * DOORW, s = d.xz;
  float den = s.x * e.y - s.y * e.x;
  if (abs(den) > 0.00001) {
    vec2 w = h - vP.xz;
    float t = (w.x * e.y - w.y * e.x) / den, u = (w.x * s.y - w.y * s.x) / den;
    if (t > 0.0 && t < 1.0 && u > -0.03 && u < 1.03 && vP.y + d.y * t < DOORH + 0.02) return 0.0;
  }
  return open;
}
void main() {
  float lit = 0.0;                       // plusieurs points de lampe = bords d'ombre doux
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++)
    lit += ray(vec3(0.0, 2.45 + float(i) * 0.14, float(j) * 0.16));
  lit /= 9.0;
  float openness = smoothstep(0.0, 0.5, uAngle);      // porte fermée : exactement 0
  float fall = 1.0 / (1.0 + 0.09 * dot(vP - vec3(WX, 1.4, 0.0), vP - vec3(WX, 1.4, 0.0)));
  vec3 warm = vec3(1.0, 0.78, 0.5);
  vec3 col = base * (vec3(0.025) + warm * (lit * fall * 0.9 + openness * fall * 0.12));
  gl_FragColor = vec4(col, 1.0);
}`;
        const lightMat = hex => new THREE.ShaderMaterial({
            uniforms: { base: { value: new THREE.Color(hex) }, uAngle: uAngle },
            vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
            fragmentShader: FS
        });
        const wallMat = lightMat(0x6a5a4c), floorMat = lightMat(0x543423), ceilMat = lightMat(0x58504a);
        const woodMat = lightMat(0x5a3220), trimMat = lightMat(0x341c10), brassMat = lightMat(0xc8a050);
        // géométrie placée directement en coordonnées du monde (le shader en a besoin, même dans le miroir)
        function solid(geo, mat, x, y, z, rx, ry) {
            if (rx) geo.rotateX(rx);
            if (ry) geo.rotateY(ry);
            geo.translate(x, y, z);
            const m = new THREE.Mesh(geo, mat);
            group.add(m);
            return m;
        }
        const plane = (w, h, mat, x, y, z, rx, ry) => solid(new THREE.PlaneGeometry(w, h), mat, x, y, z, rx, ry);
        const box = (w, h, d, mat, x, y, z) => solid(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
        const P = Math.PI / 2;
        plane(L, D, floorMat, CX, 0, CZ, -P, 0);
        plane(L, D, ceilMat, CX, H, CZ, P, 0);
        plane(L, H, wallMat, CX, H / 2, Z0, 0, 0);
        plane(L, H, wallMat, CX, H / 2, Z1, 0, Math.PI);
        plane(D, H, wallMat, X1, H / 2, CZ, 0, P);
        // mur côté porte, avec l'ouverture
        [[Z0, -DW / 2], [DW / 2, Z1]].forEach(s => plane(s[1] - s[0], H, wallMat, X0, H / 2, (s[0] + s[1]) / 2, 0, -P));
        plane(DW, H - DH, wallMat, X0, DH + (H - DH) / 2, 0, 0, -P);
        // épaisseur du mur + feuillure : aucune fente de lumière quand la porte est fermée
        const MID = -W / 2 - 0.05;
        [-1, 1].forEach(s => box(0.1, DH, 0.04, trimMat, MID, DH / 2, s * (DW / 2 + 0.02)));
        box(0.1, 0.04, DW + 0.08, trimMat, MID, DH + 0.02, 0);
        [-1, 1].forEach(s => box(0.02, DH, 0.05, trimMat, -W / 2 + 0.02, DH / 2, s * (DW / 2 - 0.01)));
        box(0.02, 0.05, DW, trimMat, -W / 2 + 0.02, DH - 0.01, 0);
        box(0.12, 0.012, DW, trimMat, MID + 0.02, 0.006, 0);
        box(0.02, 0.03, DW, trimMat, -W / 2 + 0.02, 0.015, 0);
        // la porte du fond (fermée)
        box(0.05, DH, DW, woodMat, X1 + 0.035, DH / 2, 0);
        [0.55, 1.5].forEach(y => box(0.012, 0.7, DW - 0.3, trimMat, X1 + 0.064, y, 0));
        [-1, 1].forEach(s => box(0.07, DH + 0.09, 0.09, trimMat, X1 + 0.035, (DH + 0.09) / 2, s * (DW / 2 + 0.045)));
        box(0.07, 0.09, DW, trimMat, X1 + 0.035, DH + 0.045, 0);
        solid(new THREE.SphereGeometry(0.04, 12, 10), brassMat, X1 + 0.1, 1.02, DW / 2 - 0.12);

        // ── Les inscriptions rouges, les coulures, les mains, les yeux, les pas
        const doorHole = u => [[u - 0.62, H - DH - 0.12, u + 0.62, H]];
        addSurface(D, H, 1536, 512, 11, { holes: doorHole(Z1), compose: function(S) {   // mur du fond
            const p = S.ppm;
            putText(S, 'I love you Zephyr', 0.34, { x: Z1 * p, y: 0.42 * p, ang: -0.015, col: '#d3101f', drips: true });
            hand(S, (Z1 - 1) * p, 1.7 * p, 0.5 * p, -0.2, '#b3001b');
            hand(S, (Z1 + 1) * p, 1.5 * p, 0.5 * p, 0.25, '#cf0f22', true);
            eye(S, 1.0 * p, 1.0 * p, 0.4 * p, '#b3001b');
            eye(S, 4.0 * p, 1.6 * p, 0.45 * p, '#cf0f22');
            heart(S, 2.5 * p, 1.7 * p, 1.0 * p, '#d4152a');
            fillTexts(S, 46, 0.1, 0.36); streaks(S, 14); scribbles(S, 7); splats(S, 28, 0.05);
        } }, X1 + 0.006, H / 2, CZ, 0, P);
        [[37, Z0 + 0.006, 0], [41, Z1 - 0.006, Math.PI]].forEach(function(w, n) {       // les deux longs murs
            addSurface(L, H, 2048, 512, w[0], { compose: function(S) {
                const p = S.ppm;
                if (n) putText(S, 'Zephyr', 0.8, { x: 4.0 * p, y: 1.2 * p, ang: -0.06, col: '#cf0f22', drips: true });
                else heart(S, 7.5 * p, 1.25 * p, 1.4 * p, '#d4152a');
                lines(S, 'I love you Zephyr', (n ? 9.2 : 2.0) * p, 0.55 * p, 7, 0.17, '#e8202f');
                hand(S, (n ? 6.8 : 10.4) * p, 1.6 * p, 0.55 * p, 0.1, '#b3001b');
                eye(S, (n ? 1.2 : 4.6) * p, 2.1 * p, 0.42 * p, '#b3001b');
                tally(S, (n ? 10.2 : 0.6) * p, 2.2 * p, 0.3 * p, 5, '#8f0012');
                fillTexts(S, 66, 0.12, 0.44); streaks(S, 22); scribbles(S, 11); splats(S, 44, 0.05);
            } }, CX, H / 2, w[1], 0, w[2]);
        });
        addSurface(D, H, 1536, 512, 23, { holes: doorHole(-Z0), compose: function(S) {  // autour de la porte d'entrée
            const p = S.ppm;
            putText(S, 'I love you', 0.3, { x: -Z0 * p, y: 0.4 * p, ang: 0.02, col: '#d3101f', drips: true });
            heart(S, 0.9 * p, 1.6 * p, 0.8 * p, '#b3001b');
            tally(S, 4.0 * p, 1.9 * p, 0.3 * p, 6, '#cf0f22');
            eye(S, 7.6 * p, 1.2 * p, 0.45 * p, '#cf0f22');
            fillTexts(S, 44, 0.1, 0.36); streaks(S, 14); splats(S, 26, 0.05);
        } }, X0 - 0.006, H / 2, CZ, 0, -P);
        addSurface(L, D, 2048, 1536, 53, { free: true, compose: function(S) {          // plafond
            const p = S.ppm;
            ringText(S, 'I love you Zephyr  ', 6.0 * p, 4.5 * p, 2.0, 2.0, 0.24, '#cf0f22', 1);
            heart(S, 6.0 * p, 4.5 * p, 1.4 * p, '#d4152a');
            ringText(S, 'I love you Zephyr  ', 2.4 * p, 4.5 * p, 0.12, 1.4, 0.13, '#e8202f', 5);     // la spirale en boule de floor6
            ringText(S, 'I love you Zephyr  ', 9.6 * p, 4.5 * p, 0.12, 1.4, 0.13, '#e8202f', 5);
            fillTexts(S, 80, 0.14, 0.46); scribbles(S, 16); splats(S, 70, 0.05);
        } }, CX, H - 0.006, CZ, P, 0);
        addSurface(L, D, 2048, 1536, 67, { free: true, compose: function(S) {          // sol : des pas vers la porte du fond
            const p = S.ppm;
            footprints(S, 11.7 * p, -Z0 * p, 0.5 * p, -Z0 * p, 0.55 * p, '#8f0012', 0.08);
            fillTexts(S, 66, 0.14, 0.46); scribbles(S, 14); splats(S, 90, 0.06);
        } }, CX, 0.006, CZ, 0 - P, 0);
        // rouge vif, comme dans floor6 : ça doit choquer
        surfMats.forEach(m => { m.opacity = 1; });

        // dos de la porte vu depuis le noir : sinon il est éclairé par la lampe de l'autre chambre et il « brille »
        const flat = hex => new THREE.ShaderMaterial({
            uniforms: { c: { value: new THREE.Color(hex) } },
            vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
            fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor = vec4(c, 1.0); }'
        });
        const back = new THREE.Group();
        back.visible = false;
        const panel = (w, h, mat, x, y, z) => {
            const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
            m.rotation.y = -P; m.position.set(x, y, z); back.add(m);
        };
        panel(DW, DH, flat(0x080503), -0.027, DH / 2, DW / 2);
        [0.55, 1.5].forEach(y => panel(DW - 0.3, 0.7, flat(0x040201), -0.028, y, DW / 2));
        panel(0.06, 0.06, flat(0x1c1207), -0.029, 1.02, DW - 0.12);
        o.door.add(back);

        // ── Luna : debout devant la porte du fond dès le début, les yeux brillants ; elle parle quand on entre
        const PAROLES = [
            'Why are you trying so hard to get away from me??',
            "Oh, I see… Can't wait to see our new home, can you?",
            "I've been giving your little legs some thought.",
            'As tempting as it might be to keep you from running off again…',
            "I realized we'd be missing out on so much.",
            'Our walks together, dancing, all those lovely little things.',
            'And then I thought… perhaps, with a little time and enough moments together,',
            'you might just forget about wanting to leave.',
            "Wouldn't that be lovely?"
        ];
        const LUNA_X = X1 + 0.45;                        // juste devant la porte de sortie
        const holder = new THREE.Group();
        group.parent.add(holder);                        // hors de « group » : pas de copie dans le miroir
        let luna = { ready: false, release() {} };      // son vrai modèle (lourd) arrive après « tap to start »
        const GRANDE = 1.15;                             // 1 = taille d'origine (1,66 m) ; 1.15 = environ 1,90 m
        const chargerLuna = () => {
            luna = createLuna(holder);
            if (holder.children[0]) holder.children[0].scale.setScalar(GRANDE);
        };
        if (window.BTLoad && window.BTLoad.whenStarted) window.BTLoad.whenStarted(chargerLuna); else chargerLuna();
        window.EscapeLunaReady = () => !!(luna.ready || luna.failed);   // le loader attend qu'elle soit là
        // ses VRAIS yeux : dans la zone des yeux, les pixels rouges de sa texture brillent ; le reste reste presque noir
        const uTete = { value: new THREE.Vector3(0, -99, 0) };
        const uOeil = { value: 1 };                           // 1 = yeux brillants, 0 = visage normal
        const uDroite = { value: new THREE.Vector3(1, 0, 0) };   // axe gauche/droite de son visage
        const uHaut = { value: new THREE.Vector3(0, 1, 0) };     // axe bas/haut de sa tête
        function yeuxSeuls(mat) {
            if (!mat.map) { mat.color.set(0xff2a1a); return; }      // yeux sur un maillage séparé
            mat.color.multiplyScalar(0.04);
            mat.onBeforeCompile = shader => {
                shader.uniforms.uTete = uTete;
                shader.uniforms.uDroite = uDroite;
                shader.uniforms.uHaut = uHaut;
                shader.uniforms.uOeil = uOeil;
                shader.vertexShader = 'varying vec3 vMonde;\n' + shader.vertexShader.replace('#include <skinning_vertex>',
                    '#include <skinning_vertex>\n vMonde = (modelMatrix * vec4(transformed, 1.0)).xyz;');
                shader.fragmentShader = 'uniform vec3 uTete; uniform vec3 uDroite; uniform vec3 uHaut; uniform float uOeil; varying vec3 vMonde;\n' + shader.fragmentShader.replace('#include <dithering_fragment>',
                    `#include <dithering_fragment>
                    vec3 t = texture2D(map, vUv).rgb;
                    float rouge = (t.r - max(t.g, t.b)) / max(t.r, 0.001);
                    float haut = dot(vMonde - uTete, uHaut) / ${GRANDE.toFixed(3)};
                    float cote = abs(dot(vMonde - uTete, uDroite)) / ${GRANDE.toFixed(3)};   // la bouche est au milieu, les yeux sur les côtés
                    float oeil = smoothstep(0.42, 0.6, rouge) * step(0.12, t.r)
                        * step(0.072, haut) * step(haut, 0.17) * step(0.017, cote) * step(cote, 0.085)
                        * step(distance(vMonde, uTete), 0.26);
                    gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0, 0.16, 0.1) + vec3(0.0, 0.5, 0.4) * smoothstep(0.55, 0.9, t.r), oeil * uOeil);`);
            };
            mat.needsUpdate = true;
        }
        const camPos = new THREE.Vector3();
        let tete = null, sombre = false, aParle = false, attente = 0, playerX = 0, apparue = false;
        const APPROCHE = 3.5;                            // distance (m) à la porte de sortie où elle apparaît
        holder.visible = false;
        // la musique de la chambre rouge (en boucle tant qu'on y est)
        const FICHIER = 'world-looser-girl/finally-mine/audio/' + encodeURIComponent('Jazmin Bean - Yandere (Almost Official Instrumental) REQUEST.mp3');
        const CHEMINS = [
            '/projet/Illusion/' + FICHIER,               // XAMPP : C:\\xampp\\htdocs\\projet\\Illusion
            '/Illusion/' + FICHIER,                      // GitHub Pages
            new URL('../../' + FICHIER, import.meta.url).href
        ];
        const musique = typeof Audio === 'undefined' ? null : new Audio();
        if (musique) {
            let essai = 0;
            musique.loop = true; musique.volume = 0.07; musique.preload = 'none';
            musique.addEventListener('error', () => {    // mauvais chemin : on essaie le suivant
                if (++essai < CHEMINS.length) musique.src = CHEMINS[essai];
                else console.warn('[chambre rouge] musique introuvable', CHEMINS);
            });
            musique.src = CHEMINS[0];
        }
        // vrai tant qu'un écran plein (le loader) cache le jeu
        function cache() {
            if (typeof window === 'undefined' || !document.elementFromPoint) return false;
            for (let e = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2); e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
                if (e.tagName === 'CANVAS' || e.querySelector('canvas')) continue;
                const r = e.getBoundingClientRect();
                if (r.width > window.innerWidth * 0.8 && r.height > window.innerHeight * 0.8) return true;
            }
            return false;
        }
        function updateMusique(dt) {
            if (!musique) return;
            attente -= dt;
            if ((!inDark && !apparue && attaque < 0) || cache()) { if (!musique.paused) musique.pause(); return; }
            if (musique.paused && attente <= 0) {        // si le navigateur refuse, on réessaie une seconde plus tard
                attente = 1;
                const p = musique.play();
                if (p && p.catch) p.catch(() => {});
            }
        }
        // ── l'attaque : elle se jette sur nous, on tombe, les yeux se ferment, puis « end of Day 1 »
        let tp = -1, flacon = null, attaque = -1, regard = 0, lunaX = LUNA_X, lunaZ = 0, dialogue = null, chute = 0, paupieres = null, fini = false, gele = null;
        function choc() {
            try {
                const ac = new (window.AudioContext || window.webkitAudioContext)();
                const o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime;
                o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(35, t + 0.4);
                v.gain.setValueAtTime(0.5, t); v.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
                o.connect(v); v.connect(ac.destination); o.start(t); o.stop(t + 0.5);
            } catch (e) { /* pas de son */ }
        }
        const porteX = () => -W / 2;
        let vitesse = 0, pose = 'idle', arrivee = -1, yeux = null;
        // un pas vers le joueur, en passant par la porte s'il est dans l'autre chambre ; renvoie la distance restante
        function marcher(dt, v, arret) {
            const dehors = camPos.x > porteX(), A = X0 - 0.5, B = porteX() + 0.5;
            const axe = Math.abs(lunaZ) < 0.08, dansPorte = axe && lunaX > A - 0.02 && lunaX < B + 0.02;
            let but = null;
            if (dehors && lunaX < B - 0.02) but = dansPorte ? [B, 0] : [A, 0];
            else if (!dehors && lunaX > A + 0.02) but = dansPorte ? [A, 0] : [B, 0];
            if (but && o.porteFermee()) { o.ouvrirPorte(); choc(); }     // porte fermée ? elle l'ouvre
            const vise = but || [camPos.x, camPos.z];
            const dx = vise[0] - lunaX, dz = vise[1] - lunaZ, d = Math.hypot(dx, dz);
            const reste = but ? d + 1 : d - arret;
            if (reste > 0.02 && d > 1e-4) {
                const pasM = Math.min(v * dt, but ? d : d - arret);
                lunaX += dx / d * pasM; lunaZ += dz / d * pasM;
            }
            return reste;
        }
        function suivre(dt) {                                // pendant qu'elle parle : elle nous suit
            const d = Math.hypot(camPos.x - lunaX, camPos.z - lunaZ);
            const loin = vitesse > 0 ? d > 1.3 : d > 2.4 || (camPos.x > porteX()) !== (lunaX > porteX());
            vitesse = loin ? (d > 3.5 ? 2 : 1.5) : 0;      // allure de marche : l'animation reste naturelle
            if (loin && marcher(dt, vitesse, 1.25) <= 0.02) vitesse = 0;
            pose = vitesse > 0 ? 'walk' : 'idle';
        }
        function commencerAttaque(camera, renderer) {
            if (attaque >= 0) return;
            attaque = 0;
            camera.getWorldPosition(camPos);
            // on s'affaisse : la caméra descend et penche seulement pendant le dessin (le jeu garde la sienne)
            if (renderer && !enveloppe) {                    // une seule fois, même après Retry
                enveloppe = true;
                const dessiner = renderer.render.bind(renderer);
                renderer.render = (s, c) => {
                    if (c !== camera || (regard <= 0 && chute <= 0)) return dessiner(s, c);
                    const y = c.position.y, q = c.quaternion.clone();
                    // on se retourne vers elle, même si on courait en lui tournant le dos
                    const vers = new THREE.Vector3(lunaX, 1.55, lunaZ);
                    const face = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(c.position, vers, c.up));
                    c.quaternion.slerp(face, regard);
                    c.position.y = y - 0.45 * chute;
                    c.rotateX(0.08 * chute); c.rotateZ(0.2 * chute);
                    c.updateMatrixWorld(true);
                    dessiner(s, c);
                    c.position.y = y; c.quaternion.copy(q); c.updateMatrixWorld(true);
                };
            }
            paupieres = [['top', 'bottom'], ['bottom', 'top']].map(b => {
                const e = document.createElement('div');
                e.style.cssText = 'position:fixed;left:-10%;right:-10%;height:0;z-index:90;background:#000;box-shadow:0 0 60px 40px #000;' + b[0] + ':-100px';
                document.body.appendChild(e);
                return e;
            });
            voile = document.createElement('div');           // la brume qui monte dans ta tête
            voile.style.cssText = 'position:fixed;inset:0;z-index:65;pointer-events:none;opacity:0;background:radial-gradient(ellipse at 50% 45%,rgba(190,170,230,.25),rgba(120,95,170,.75))';
            document.body.appendChild(voile);
        }
        // fermeture des yeux : lourds, se rouvrent un peu, puis se ferment pour de bon
        const YEUX_TEMPS = [[2.8, 0], [3.9, 0.6], [4.5, 0.3], [6.0, 1]];
        function fermer(t) {
            let v = 0;
            for (let i = 1; i < YEUX_TEMPS.length; i++) {
                const a = YEUX_TEMPS[i - 1], b = YEUX_TEMPS[i];
                if (t >= a[0]) v = a[1] + (b[1] - a[1]) * Math.min(1, (t - a[0]) / (b[0] - a[0]));
            }
            paupieres.forEach(e => { e.style.height = v > 0 ? 'calc(' + (v * 52) + '% + ' + (v * 100) + 'px)' : '0'; });
        }
        // ── la fumée : elle sort de sa main et vient vers ton visage
        let voile = null, mot = null, texFumee = null, prochaine = 0;
        const fumees = [];
        function souffler(depart, visage) {
            if (!texFumee) {
                const c = document.createElement('canvas'); c.width = c.height = 128;
                const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 4, 64, 64, 62);
                r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(0.5, 'rgba(255,255,255,.4)'); r.addColorStop(1, 'rgba(255,255,255,0)');
                g.fillStyle = r; g.fillRect(0, 0, 128, 128);
                texFumee = new THREE.CanvasTexture(c);
            }
            const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texFumee, color: Math.random() < 0.5 ? 0xc9b4ee : 0xe6dcf5, transparent: true, opacity: 0, depthWrite: false, fog: false }));
            sp.position.copy(depart); sp.renderOrder = 8; scene.add(sp);
            const v = visage.clone().sub(depart).multiplyScalar(0.55);
            v.x += (Math.random() - 0.5) * 0.25; v.y += Math.random() * 0.18; v.z += (Math.random() - 0.5) * 0.25;
            fumees.push({ sp: sp, v: v, age: 0 });
        }
        function bougerFumee(dt) {
            for (let i = fumees.length - 1; i >= 0; i--) {
                const f = fumees[i]; f.age += dt;
                if (f.age > 2.4) { scene.remove(f.sp); f.sp.material.dispose(); fumees.splice(i, 1); continue; }
                f.sp.position.addScaledVector(f.v, dt); f.v.multiplyScalar(1 - dt * 0.6);
                f.sp.scale.setScalar(0.05 + f.age * 0.22);
                f.sp.material.opacity = Math.min(1, f.age * 3) * (1 - f.age / 2.4) * 0.6;
            }
        }
        function nettoyer() {
            while (fumees.length) { const f = fumees.pop(); scene.remove(f.sp); f.sp.material.dispose(); }
            if (voile) voile.remove(); if (mot) mot.remove();
            voile = mot = null; prochaine = 0;
        }
        function bonneNuit() {
            mot = document.createElement('div'); mot.textContent = 'Good night, Étoile.';
            mot.style.cssText = 'position:fixed;left:50%;bottom:18%;transform:translateX(-50%);z-index:95;width:max-content;max-width:90vw;box-sizing:border-box;padding:14px 20px;background:#000;border:4px solid #fff;color:#fff;font:bold 18px "Courier New",monospace;text-align:center;pointer-events:none';
            document.body.appendChild(mot);
        }
        // un bruit de souffle doux
        function souffleSon() {
            try {
                const ac = new (window.AudioContext || window.webkitAudioContext)();
                const n = Math.floor(ac.sampleRate * 2.2), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
                for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / n);
                const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
                src.buffer = b; f.type = 'lowpass'; f.frequency.value = 900; g.gain.value = 0.12;
                src.connect(f); f.connect(g); g.connect(ac.destination); src.start();
            } catch (e) { /* pas de son */ }
        }
        const doux = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
        function updateAttaque(dt) {
            attaque += dt;
            regard = Math.min(1, attaque / 0.8);
            if (arrivee < 0) {                               // elle s'approche, sans se presser
                pose = 'walk'; vitesse = 1.3;
                if (marcher(dt, vitesse, 0.68) <= 0.02 || attaque > 9) arrivee = 0;
                return;
            }
            const avant = arrivee;
            arrivee += dt;
            pose = 'idle'; vitesse = 0;
            if (avant < 0.9 && arrivee >= 0.9) souffleSon();
            if (avant < 2.0 && arrivee >= 2.0) bonneNuit();
            chute = doux((arrivee - 3) / 3);                 // on s'affaisse doucement
            if (voile) {
                voile.style.opacity = (doux((arrivee - 1.2) / 3) * 0.85).toFixed(3);
                const f = 'blur(' + (doux((arrivee - 1.5) / 3.5) * 9).toFixed(1) + 'px)';
                voile.style.backdropFilter = f; voile.style.webkitBackdropFilter = f;
            }
            fermer(arrivee);
            if (!fini && arrivee > 6.6) {
                fini = true;
                if (musique) { adresse = musique.src; musique.pause(); musique.removeAttribute('src'); }
                if (mot) { mot.remove(); mot = null; }
                endOfDay(recommencer);
                const voiles = paupieres;
                setTimeout(() => { voiles.forEach(e => e.remove()); nettoyer(); }, 1600);
            }
        }
        // Retry : la scène repart du début, à l'entrée de la chambre rouge
        let enveloppe = false, replacer = false, adresse = '';
        function recommencer() {
            paupieres.forEach(e => e.remove()); paupieres = null;
            nettoyer(); tp = -1;
            attaque = -1; arrivee = -1; regard = 0; chute = 0; fini = false; gele = null;
            lunaX = LUNA_X; lunaZ = 0; vitesse = 0; pose = 'idle';
            dialogue = null; zone = null; vu = ''; pause = 0;
            apparue = false; aParle = false; holder.visible = false;
            luna.release();                                  // elle se relève
            if (musique) { musique.src = adresse; attente = 0; }
            replacer = true;
        }
        // son reflet : une copie qui reprend exactement sa pose, placée dans le miroir
        const reflet = new THREE.Group();
        const peaux = [], os = {};
        let copie = null, paires = [], clair = 0;
        function refleter() {
            if (!copie) {
                const cloner = SU.clone || SU.SkeletonUtils.clone;
                copie = cloner(luna.group);
                const a = [], b = [];
                luna.group.traverse(n => a.push(n)); copie.traverse(n => b.push(n));
                paires = a.map((n, i) => [n, b[i]]);
                reflet.add(copie);
            }
            paires.forEach(c => { c[1].position.copy(c[0].position); c[1].quaternion.copy(c[0].quaternion); c[1].scale.copy(c[0].scale); });
            reflet.visible = holder.visible && lunaX > -W / 2;      // seulement quand elle est dans la chambre claire
        }
        function eclairer(dt) {
            clair += ((lunaX > -W / 2 - 0.25 ? 1 : 0) - clair) * Math.min(1, dt * 6);
            peaux.forEach(m => m.color.setScalar(0.04 + 0.96 * clair));
            uOeil.value = 1 - clair;
            teintes.forEach(t => t.m.color.copy(t.c).multiplyScalar(0.3 + 0.55 * clair));   // pas de flacon qui brille
        }
        // ── son vaporisateur : dans sa main droite dès qu'elle apparaît
        const DOIGTS_DROITS = ['index', 'middle', 'ring', 'pinky'];
        const monde = o => { o.updateWorldMatrix(true, false); return o.getWorldPosition(new THREE.Vector3()); };
        const travers = c => monde(os[c + 'handpinky1']).sub(monde(os[c + 'handindex1'])).normalize();   // de l'index au petit doigt
        const teintes = [];                                  // couleurs du flacon, assombries selon la lumière de la pièce
        let prise = 0.03;                                    // longueur d'une phalange : règle la taille du flacon
        function creux() {                                   // repères de la main : poignet, axe des doigts, travers, paume
            const main = os.righthand, ici = monde(main), jointure = monde(os.righthandmiddle1);
            const axe = jointure.clone().sub(ici).normalize();
            const large = travers('right').projectOnPlane(axe).normalize();
            const paume = new THREE.Vector3().crossVectors(axe, large).normalize();
            return { main: main, axe: axe, large: large, paume: paume, jointure: jointure };
        }
        function donnerFlacon() {
            if (!os.righthand || !os.righthandmiddle1 || !os.righthandmiddle2 || !os.righthandindex1 || !os.righthandpinky1) return;
            const g = new THREE.Group();
            holder.updateMatrixWorld(true);
            const c = creux();
            prise = monde(os.righthandmiddle2).distanceTo(c.jointure);
            const r = prise * 0.62, h = prise * 2.5;         // une fiole fine : les doigts en font le tour
            const piece = (geo, color, x, y, z, extra) => {
                const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial(Object.assign({ color: color }, extra || {})));
                m.position.set(x, y, z); m.frustumCulled = false; g.add(m);
                teintes.push({ m: m.material, c: m.material.color.clone() }); return m;
            };
            piece(new THREE.CylinderGeometry(r, r, h, 18), 0x6b4a9c, 0, 0, 0);                               // le verre
            piece(new THREE.CylinderGeometry(r * 0.55, r * 0.75, r * 0.9, 14), 0x8f7038, 0, h / 2 + r * 0.45, 0);   // le col en laiton
            piece(new THREE.CylinderGeometry(r * 0.2, r * 0.2, r * 1.6, 8), 0x8f7038, 0, h / 2 + r, r * 0.7).rotation.x = Math.PI / 2;   // le bec
            const poire = piece(new THREE.SphereGeometry(r * 0.75, 12, 10), 0x5c1426, 0, h / 2 + r, -r * 1.2);
            g.userData.poire = poire;
            const bec = new THREE.Object3D(); bec.position.set(0, h / 2 + r, r * 1.6); g.add(bec); g.userData.bec = bec;
            const haut = c.large.clone().negate(), cote = new THREE.Vector3().crossVectors(haut, c.axe);
            const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(cote, haut, c.axe));
            g.quaternion.copy(c.main.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
            // au milieu de la prise : juste devant les jointures, contre la paume
            g.position.copy(c.main.worldToLocal(c.jointure.clone().addScaledVector(c.axe, prise * 0.2).addScaledVector(c.paume, prise * 0.85)));
            const ws = c.main.getWorldScale(new THREE.Vector3()); g.scale.setScalar(1 / ws.x);
            c.main.add(g); flacon = g;
        }
        function tenirFlacon() {                             // chaque image : les doigts s'enroulent autour de la fiole
            if (!flacon) return;
            holder.updateMatrixWorld(true);
            const c = creux();
            const vers = angle => c.axe.clone().multiplyScalar(Math.cos(angle)).addScaledVector(c.paume, Math.sin(angle));
            DOIGTS_DROITS.forEach(n => {
                const a = os['righthand' + n + '1'], b = os['righthand' + n + '2'], d = os['righthand' + n + '3'];
                if (!a || !b || !d) return;
                viser(a, b, monde(a).addScaledVector(vers(0.55), 0.1), 1);
                viser(b, d, monde(b).addScaledVector(vers(1.6), 0.1), 1);
                const u = d.userData;                        // le bout du doigt se replie aussi
                if (u.set && d.quaternion.equals(u.set)) d.quaternion.copy(u.base);
                u.base = d.quaternion.clone();
                tourner(d, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3().crossVectors(c.axe, c.paume).normalize(), 0.7));
                u.set = d.quaternion.clone();
            });
            const p1 = os.righthandthumb1, p2 = os.righthandthumb2, p3 = os.righthandthumb3;
            if (p1 && p2 && p3) {                            // le pouce passe de l'autre côté
                const centre = monde(flacon);
                viser(p1, p2, centre.clone().addScaledVector(c.large, -prise * 0.5).addScaledVector(c.paume, prise * 0.7), 1);
                viser(p2, p3, centre.clone().addScaledVector(c.axe, prise * 0.9).addScaledVector(c.paume, prise * 0.5), 1);
            }
        }
        // ── à la fin : la main droite présente le vaporisateur et presse ; la gauche couvre tes yeux, paume vers toi
        function plier(a, b, c, but, coude) {                // épaule, coude, poignet : le poignet atteint « but »
            const A = monde(a), L1 = A.distanceTo(monde(b)), L2 = monde(b).distanceTo(monde(c));
            const axe = but.clone().sub(A);
            const d = Math.max(Math.abs(L1 - L2) + 0.001, Math.min(L1 + L2 - 0.001, axe.length()));
            axe.normalize();
            const x = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
            const cote = coude.clone().addScaledVector(axe, -coude.dot(axe)).normalize();
            const E = A.clone().addScaledVector(axe, x).addScaledVector(cote, Math.sqrt(Math.max(0, L1 * L1 - x * x)));
            viser(a, b, E, 1);
            viser(b, c, A.clone().addScaledVector(axe, d), 1);
        }
        function viser(a, b, but, w) {
            const ici = monde(a);
            const v = monde(b).sub(ici).normalize();
            const tour = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(v, but.clone().sub(ici).normalize()), w);
            tourner(a, tour);
        }
        function tourner(os_, q) {
            const m = q.clone().multiply(os_.getWorldQuaternion(new THREE.Quaternion()));
            os_.quaternion.copy(os_.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(m));
            os_.updateMatrixWorld(true);
        }
        function rouler(c, voulu, w) {                       // tourne le poignet (moitié avant-bras, moitié main)
            [[os[c + 'forearm'], 0.5], [os[c + 'hand'], 1]].forEach(p => {
                const axe = monde(os[c + 'handmiddle1']).sub(monde(os[c + 'hand'])).normalize();
                const a = travers(c).projectOnPlane(axe).normalize(), b = voulu.clone().projectOnPlane(axe).normalize();
                const angle = Math.atan2(new THREE.Vector3().crossVectors(a, b).dot(axe), a.dot(b));
                tourner(p[0], new THREE.Quaternion().setFromAxisAngle(axe, angle * p[1] * w));
            });
        }
        function bras(c, poignet, doigts, large, coude, w) {
            const a = os[c + 'arm'], b = os[c + 'forearm'], m = os[c + 'hand'], d = os[c + 'handmiddle1'];
            if (!a || !b || !m || !d || w <= 0) return;
            plier(a, b, m, monde(m).lerp(poignet, w), coude);
            viser(m, d, monde(m).addScaledVector(doigts, 0.1), w);
            if (os[c + 'handindex1'] && os[c + 'handpinky1']) rouler(c, large, w);
        }
        function endormir(dt) {
            if (attaque < 0 || arrivee < 0) return;
            const oeil = new THREE.Vector3(camPos.x, camPos.y - 0.45 * chute, camPos.z);
            const devant = new THREE.Vector3(lunaX - camPos.x, 0, lunaZ - camPos.z).normalize();
            const droite = new THREE.Vector3(-devant.z, 0, devant.x);     // ta droite, c'est sa gauche
            const bas = new THREE.Vector3(0, -1, 0), vers = devant.clone().negate();
            const spray = oeil.clone().addScaledVector(devant, 0.4).addScaledVector(droite, -0.02); spray.y -= 0.12;
            bras('right', spray, vers, bas, droite.clone().negate().add(bas), doux(arrivee / 0.9));
            const yeux = oeil.clone().addScaledVector(devant, 0.27).addScaledVector(droite, 0.08); yeux.y -= 0.06;
            const doigts = droite.clone().negate();
            // paume vers toi (main gauche : de l'index au petit doigt = devant x doigts)
            bras('left', yeux, doigts, new THREE.Vector3().crossVectors(devant, doigts), droite.clone().add(bas), doux((arrivee - 2.6) / 1.2));
            if (flacon) {
                const presse = arrivee > 1 && arrivee < 3 ? Math.abs(Math.sin((arrivee - 1) * Math.PI * 1.5)) : 0;
                flacon.userData.poire.scale.setScalar(1 - 0.35 * presse);       // elle presse la poire
                prochaine -= dt;
                if (arrivee > 1 && arrivee < 3.4 && prochaine <= 0) {
                    prochaine = 0.06;
                    souffler(monde(flacon.userData.bec), oeil.clone().addScaledVector(devant, 0.1));
                }
            }
        }
        // ── si on la tape : elle s'évapore et réapparaît ailleurs
        const TP_DUREE = 0.45;
        function bouffee(x, z) {
            for (let i = 0; i < 14; i++) {
                const ici = new THREE.Vector3(x + (Math.random() - 0.5) * 0.4, 0.2 + i * 0.12, z + (Math.random() - 0.5) * 0.4);
                souffler(ici, ici.clone());
            }
        }
        // une place est libre si on y voit le sol (ni bureau, ni table, ni porte) et si rien ne la sépare de toi
        function placeLibre(px, pz) {
            const scene = group.parent, solides = [];
            scene.updateMatrixWorld(true);
            scene.traverseVisible(o => {
                if (!o.isMesh || o.isSkinnedMesh) return;
                for (let p = o; p; p = p.parent) if (p === holder) return;
                solides.push(o);
            });
            const ray = new THREE.Raycaster(), bas = new THREE.Vector3(0, -1, 0);
            const points = [[0, 0]];
            for (let i = 0; i < 8; i++) points.push([Math.cos(i * Math.PI / 4) * 0.33, Math.sin(i * Math.PI / 4) * 0.33]);
            for (const d of points) {                        // tout autour d'elle, la première chose dessous doit être le sol
                ray.set(new THREE.Vector3(px + d[0], 2.35, pz + d[1]), bas); ray.far = 2.5;
                const h = ray.intersectObjects(solides, false)[0];
                if (h && h.point.y > 0.1) return false;
            }
            for (const y of [0.4, 0.9, 1.4]) {               // rien de fin (porte, cadre) à portée de sa robe
                for (let i = 0; i < 24; i++) {
                    const dir = new THREE.Vector3(Math.cos(i * Math.PI / 12), 0, Math.sin(i * Math.PI / 12));
                    ray.set(new THREE.Vector3(px, y, pz), dir); ray.far = 0.4;
                    if (ray.intersectObjects(solides, false).length) return false;
                    ray.set(new THREE.Vector3(px, y, pz).addScaledVector(dir, 0.4), dir.clone().negate());
                    if (ray.intersectObjects(solides, false).length) return false;
                }
            }
            for (const y of [0.5, 1.1, 1.5]) {               // aucun mur ni meuble entre elle et toi
                const but = new THREE.Vector3(px, y, pz), de = new THREE.Vector3(camPos.x, y, camPos.z);
                const v = but.clone().sub(de), l = v.length();
                ray.set(de, v.normalize()); ray.far = l + 0.3;
                if (ray.intersectObjects(solides, false).length) return false;
            }
            return true;
        }
        function nouvellePlace() {
            const clair = camPos.x > porteX();
            const x0 = clair ? -1.7 : X1 + 0.6, x1 = clair ? 2 : X0 - 0.6, z0 = clair ? -1.9 : Z0 + 0.6, z1 = clair ? 1.6 : Z1 - 0.6;
            for (let i = 0; i < 80; i++) {
                const a = Math.random() * Math.PI * 2, d = 1.1 + Math.random() * 1.3;
                const px = camPos.x + Math.cos(a) * d, pz = camPos.z + Math.sin(a) * d;
                if (px > x0 && px < x1 && pz > z0 && pz < z1 && Math.hypot(px - lunaX, pz - lunaZ) > 0.8 && placeLibre(px, pz)) return [px, pz];
            }
            return [lunaX, lunaZ];                           // aucune place libre : elle revient où elle était
        }
        function teleporter(dt) {
            if (tp < 0) return;
            tp += dt;
            if (tp < TP_DUREE) return;
            tp = -1;
            const p = nouvellePlace();
            lunaX = p[0]; lunaZ = p[1];
            if (luna.tourneNet) luna.tourneNet(Math.atan2(camPos.x - lunaX, camPos.z - lunaZ));
            holder.visible = true;
            bouffee(lunaX, lunaZ);
        }
        // le geste du joueur la vise-t-il ? (un cylindre autour d'elle, à portée de main)
        function toucher(ray) {
            if (!holder.visible || !luna.ready || arrivee >= 0 || tp >= 0) return false;
            const o = ray.origin, d = ray.direction, l = d.x * d.x + d.z * d.z;
            if (l < 1e-6) return false;
            const t = ((lunaX - o.x) * d.x + (lunaZ - o.z) * d.z) / l;
            const y = o.y + d.y * t;
            if (t <= 0 || t > 2.2 || y < 0 || y > 2.05 || Math.hypot(o.x + d.x * t - lunaX, o.z + d.z * t - lunaZ) > 0.38) return false;
            tp = 0; bouffee(lunaX, lunaZ); holder.visible = false;
            return true;
        }
        function placerLuna() {
            luna.pose(lunaX, lunaZ, camPos, pose, 1, vitesse / GRANDE);   // grandes jambes, pas plus lents
        }
        // son texte défile tout seul (Next permet d'aller plus vite) ; elle n'attaque qu'à la fin
        let zone = null, vu = '', pause = 0;
        function avancerTexte(dt) {
            if (!zone || attaque >= 0) return;
            const t = zone.textContent;
            if (t !== vu) { vu = t; pause = 0; return; }     // le texte s'écrit encore, ou on a cliqué
            pause += dt;
            if (t && pause > 2 + t.length * 0.02) { pause = 0; dialogue.advance(); }
        }
        function updateLuna(dt, camera, renderer) {
            if (!fini) updateMusique(dt);
            if (!luna.ready || !camera) return;
            camera.getWorldPosition(camPos);
            if (!sombre) {
                sombre = true;
                holder.traverse(o => {
                    if (o.isBone) os[o.name.replace(/^.*[:|]/, '').replace(/^mixamorig\d*/i, '').toLowerCase()] = o;
                    if (o.isBone && !tete && /head$/i.test(o.name)) tete = o;
                    if (!o.isMesh) return;
                    if (o.isSkinnedMesh) { yeuxSeuls(o.material); peaux.push(o.material); }
                    else o.visible = false;              // le couteau : pas dans cette scène
                });
                donnerFlacon();
                if (tete) {                                  // sa pose de départ : on repère « haut » et « droite » de sa tête
                    holder.updateMatrixWorld(true);
                    const inv = tete.getWorldQuaternion(new THREE.Quaternion()).invert();
                    const corps = luna.group.getWorldQuaternion(new THREE.Quaternion());
                    yeux = { haut: new THREE.Vector3(0, 1, 0).applyQuaternion(inv), droite: new THREE.Vector3(1, 0, 0).applyQuaternion(corps).applyQuaternion(inv) };
                }
            }
            avancerTexte(dt);                                // son texte continue, même si on fuit
            if (attaque >= 0) updateAttaque(dt);
            else if (dialogue) suivre(dt);
            placerLuna();
            luna.update(dt);                                 // fait vivre ses animations
            teleporter(dt);
            tenirFlacon();
            endormir(dt);
            bougerFumee(dt);
            if (tete && yeux) {
                holder.updateMatrixWorld(true);
                tete.getWorldPosition(uTete.value);
                const qt = tete.getWorldQuaternion(new THREE.Quaternion());
                uHaut.value.copy(yeux.haut).applyQuaternion(qt);
                uDroite.value.copy(yeux.droite).applyQuaternion(qt);
            }
            if (sombre) { eclairer(dt); refleter(); }
            if (!apparue && inDark && playerX < X1 + APPROCHE && !cache()) { apparue = true; holder.visible = true; }
            if (apparue && !aParle) {
                aParle = true;
                if (document.pointerLockElement) document.exitPointerLock();
                dialogue = lunaDialog(PAROLES, { onEnd: () => commencerAttaque(camera, renderer) });
                zone = document.body.lastElementChild.firstElementChild;   // la zone de texte de sa boîte
            }
        }

        let clock = 0, inDark = false;
        return {
            group: group,
            reflet: reflet,
            toucher: toucher,
            dort: () => arrivee >= 0,
            update: function(dt, angle, camera, renderer) {
                updateLuna(dt, camera, renderer);
                uAngle.value = angle;
                if (angle > 0.01 || inDark) clock += dt;       // les coulures avancent dès qu'on ouvre
                dripMats.forEach(m => { m.uniforms.uTime.value = clock; m.uniforms.uOpacity.value = 1; });
            },
            // limites de marche ; renvoie true si le joueur est côté chambre sombre
            collide: function(p, angle) {
                if (replacer) { replacer = false; inDark = true; p.x = X0 - 0.6; p.z = 0; }
                if (attaque >= 0) {                           // on ne peut plus bouger
                    if (!gele) gele = { x: p.x, z: p.z };
                    p.x = gele.x; p.z = gele.z;
                    return true;
                }
                const open = angle > 1.2, edge = -W / 2 + 0.3, far = X0 - 0.3;
                if (p.x < edge && p.x > far) {                 // dans l'encadrement
                    if (open && Math.abs(p.z) < 0.45) p.z = Math.max(-0.22, Math.min(0.22, p.z));
                    else p.x = inDark ? far : edge;
                }
                inDark = p.x < -W / 2;
                back.visible = inDark;
                if (p.x <= far) {
                    if (apparue) {                            // on ne la traverse pas
                        const dx = p.x - lunaX, dz = p.z - lunaZ, d = Math.hypot(dx, dz);
                        if (d > 1e-4 && d < 0.7) { p.x = lunaX + dx / d * 0.7; p.z = lunaZ + dz / d * 0.7; }
                    }
                    p.x = Math.max(X1 + 0.35, p.x);
                    p.z = Math.max(Z0 + 0.3, Math.min(Z1 - 0.3, p.z));
                }
                playerX = p.x;
                return inDark;
            }
        };
}

export function buildRoom(scene) {
  const room = new THREE.Group();
  const wall = wallpaper(3, 2);
  const std = (c, m) => new THREE.MeshStandardMaterial({ color: c, roughness: m ? 0.35 : 0.8, metalness: m || 0 });
  const wood = std(0x4a2a1a), woodL = std(0x6a3f26), brass = std(0xb08a3e, 0.6);
  const plane = (w, h, mat, x, y, z, rx, ry) => {
    const m = mesh(room, new THREE.PlaneGeometry(w, h), mat, x, y, z);
    m.rotation.set(rx || 0, ry || 0, 0); return m;
  };
  const box = (parent, w, h, d, mat, x, y, z) => mesh(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
  plane(W, D, planks(3, 3), 0, 0, 0, -Math.PI / 2);
  plane(W, D, std(0xcbbd9f), 0, H, 0, Math.PI / 2);
  plane(W, H, wall, 0, H / 2, D / 2, 0, Math.PI);
  plane(D, H, wall, W / 2, H / 2, 0, 0, -Math.PI / 2);
  // mur de la porte (à gauche), avec une vraie ouverture
  const part = (D - DW) / 2;
  plane(part, H, wallpaper(1.2, 2), -W / 2, H / 2, -(DW + part) / 2, 0, Math.PI / 2);
  plane(part, H, wallpaper(1.2, 2), -W / 2, H / 2, (DW + part) / 2, 0, Math.PI / 2);
  plane(DW, H - DH, wallpaper(0.6, 0.5), -W / 2, DH + (H - DH) / 2, 0, 0, Math.PI / 2);
  [-1, 1].forEach(s => box(room, 0.06, DH, 0.09, wood, -W / 2 + 0.03, DH / 2, s * (DW / 2 + 0.045)));
  box(room, 0.06, 0.09, DW + 0.18, wood, -W / 2 + 0.03, DH + 0.045, 0);
  // la porte : pivote sur sa charnière, vers l'intérieur
  const door = new THREE.Group(); door.name = 'door';
  door.position.set(-W / 2 + 0.06, 0, -DW / 2);
  box(door, 0.05, DH - 0.02, DW, woodL, 0, DH / 2, DW / 2);
  [0.55, 1.5].forEach(y => box(door, 0.012, 0.7, DW - 0.3, wood, 0.03, y, DW / 2));
  mesh(door, new THREE.SphereGeometry(0.04, 12, 10), brass, 0.07, 1.02, DW - 0.12);
  // le cadenas accroché à la porte : moraillon, anse en acier, corps en laiton et 6 molettes
  const padlock = new THREE.Group(); padlock.name = 'padlock';
  const metal = (color, m, r) => new THREE.MeshStandardMaterial({ color: color, metalness: m, roughness: r, emissive: color, emissiveIntensity: 0.08 });
  const gold = metal(0xd6ac52, 0.55, 0.3), steel = metal(0xd5d9de, 0.6, 0.22), iron = metal(0x55585e, 0.5, 0.45);
  const lock = new THREE.Group(); lock.position.set(0.085, 1.2, DW - 0.1); lock.scale.setScalar(1.25); padlock.add(lock);
  const shape = new THREE.Shape();                  // corps aux coins arrondis
  shape.moveTo(-0.065, 0.05); shape.lineTo(0.065, 0.05); shape.lineTo(0.065, -0.025);
  shape.quadraticCurveTo(0.065, -0.06, 0.03, -0.06); shape.lineTo(-0.03, -0.06);
  shape.quadraticCurveTo(-0.065, -0.06, -0.065, -0.025);
  const body3d = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.006, bevelSegments: 4 });
  body3d.translate(0, 0, -0.015);
  mesh(lock, body3d, gold, 0, 0, 0).rotation.y = Math.PI / 2;
  mesh(lock, new THREE.TorusGeometry(0.04, 0.0115, 12, 28, Math.PI), steel, 0, 0.085, 0).rotation.y = Math.PI / 2;
  [-0.04, 0.04].forEach(dz => mesh(lock, new THREE.CylinderGeometry(0.0115, 0.0115, 0.04, 12), steel, 0, 0.068, dz));
  const face = document.createElement('canvas'); face.width = 336; face.height = 120;
  const fg = face.getContext('2d');
  fg.fillStyle = '#1a1208'; fg.fillRect(0, 0, 336, 120);
  for (let i = 0; i < 6; i++) {
    const x = 9 + i * 54, shade = fg.createLinearGradient(0, 8, 0, 112);
    shade.addColorStop(0, '#22242a'); shade.addColorStop(0.5, '#f2f3f5'); shade.addColorStop(1, '#22242a');
    fg.fillStyle = shade; fg.fillRect(x, 8, 48, 104);
    fg.fillStyle = '#17120c'; fg.font = 'bold 48px Georgia, serif'; fg.textAlign = 'center'; fg.textBaseline = 'middle'; fg.fillText('0', x + 24, 60);
  }
  const faceTex = new THREE.CanvasTexture(face); faceTex.encoding = THREE.sRGBEncoding; faceTex.anisotropy = 8;
  mesh(lock, new THREE.PlaneGeometry(0.114, 0.041), new THREE.MeshBasicMaterial({ map: faceTex, color: 0xdddddd }), 0.0235, -0.004, 0).rotation.y = Math.PI / 2;
  box(padlock, 0.008, 0.055, 0.21, iron, 0.043, 1.35, DW - 0.06);          // moraillon entre porte et cadre
  box(padlock, 0.05, 0.018, 0.018, iron, 0.065, 1.35, DW - 0.1);           // anneau qui tient l'anse
  [DW - 0.14, DW + 0.025].forEach(z => mesh(padlock, new THREE.SphereGeometry(0.009, 10, 8), steel, 0.049, 1.35, z));
  door.add(padlock);
  room.add(door);
  // mur du miroir : en 3 morceaux, avec une vraie ouverture
  const side = (W - MW) / 2;
  plane(side, H, wallpaper(1, 2), -(MW + side) / 2, H / 2, MIRROR_Z);
  plane(side, H, wallpaper(1, 2), (MW + side) / 2, H / 2, MIRROR_Z);
  plane(MW, H - MH, wallpaper(1, 0.5), 0, MH + (H - MH) / 2, MIRROR_Z);
  // cadre vintage simple en bois, quatre côtés
  const mz = MIRROR_Z + 0.025;
  [-1, 1].forEach(s => box(room, 0.07, MH + 0.07, 0.05, wood, s * (MW / 2 + 0.035), (MH + 0.07) / 2, mz));
  [0.035, MH + 0.035].forEach(y => box(room, MW, 0.07, 0.05, wood, 0, y, mz));
  // plinthes
  box(room, W, 0.12, 0.03, wood, 0, 0.06, D / 2 - 0.015);
  box(room, 0.03, 0.12, D, wood, W / 2 - 0.015, 0.06, 0);
  // un seul tableau (lisible dans le miroir) et lampe suspendue
  hangPainting(room, wood, 1.35, 2.0, D / 2 - 0.02);   // décalé : le théâtre prend le milieu
  const tickClock = hangClock(room, wood, -W / 2 + 0.02, 1.9, 1.87);   // mur de la porte
  mesh(room, new THREE.CylinderGeometry(0.006, 0.006, 0.4, 6), wood, 0, H - 0.2, 0);
  mesh(room, new THREE.CylinderGeometry(0.08, 0.24, 0.18, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xd9a35f, side: THREE.DoubleSide }), 0, H - 0.46, 0);
  scene.add(room);

  // le reflet : la même pièce retournée derrière le mur, avec l'avatar dedans
  const mirror = new THREE.Group();
  mirror.scale.z = -1;
  mirror.position.z = 2 * MIRROR_Z;
  const reflection = room.clone();
  mirror.add(reflection);
  const reflectedDoor = reflection.getObjectByName('door');
  // la chambre sombre derrière la porte (et son reflet, visible dans le miroir par la porte ouverte)
  const dark = buildDarkRoom(scene, { W: W, H: H, DW: DW, DH: DH, door: door,
    porteFermee: () => angle < 1.2,
    ouvrirPorte: () => { target = 1.6; } });
  mirror.add(dark.group.clone());
  mirror.add(dark.reflet);                         // Luna apparaît dans le miroir
  const avatar = makeAvatar(); mirror.add(avatar);
  const animate = loadEtoile(avatar, scene);
  // la scène du début prend la main sur l'avatar avec « locked »
  const body = window.EscapeAvatar = { holder: avatar, animate: animate, ready: animate.ready, locked: false };
  scene.add(mirror);
  const glass = new THREE.MeshBasicMaterial({ color: 0x9fb8b4, transparent: true, opacity: 0.08, depthWrite: false });
  mesh(scene, new THREE.PlaneGeometry(MW, MH), glass, 0, MH / 2, MIRROR_Z + 0.002);

  scene.add(new THREE.HemisphereLight(0xfff0d8, 0x2a1a10, 0.6));
  const lamp = new THREE.PointLight(0xffd9a0, 0.8, 9); lamp.position.set(0, 2.6, 0); scene.add(lamp);

  let angle = 0, target = 0;
  const setAngle = a => { angle = a; door.rotation.y = a; reflectedDoor.rotation.y = a; };
  let unlocked = false, lastTap = 0;
  const unlock = () => {
    unlocked = true;
    padlock.visible = false;
    reflectedDoor.getObjectByName('padlock').visible = false;
    setDoor(true);
    if (window.EscapeSave) {
      window.EscapeSave.set('escape-door-unlocked', true);
    }
  };
  // le cadenas ouvert le reste, même après un rechargement
  let restored = false;
  const restoreLock = () => {
    const save = window.EscapeSave;
    if (restored || !save) return;
    restored = true;
    if (!save.get('escape-door-unlocked', false) && !save.get('escape-day1-done', false)) return;
    unlocked = true;
    padlock.visible = false;
    reflectedDoor.getObjectByName('padlock').visible = false;
    if (save.get('escape-door-open', false)) { target = 1.6; setAngle(target); }
  };
  const setDoor = (open, instant) => {
    restoreLock();
    if (open && !unlocked) {                     // verrouillée : on montre le cadenas
      if (!instant && Date.now() - lastTap < 1000) setTimeout(() => showPadlock(unlock), 0);
      return;
    }
    target = open ? 1.6 : 0; if (instant) setAngle(target);
    else if (window.EscapeSave) window.EscapeSave.set('escape-door-open', !!open);
  };

  // la table de Home (boîte à musique, cadres, livre) : construite dès qu'on connaît la caméra
  let view = null, down = null, theatre = null, twins = [], cleaned = false;
  window.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; }, true);
  const updateTheatre = dt => {
    if (!theatre) {
      if (!view) return;
      theatre = buildTheatre(scene, { x: 0, z: D / 2 - 0.27, camera: view.camera, canvas: view.canvas, say: say, canUse: () => !body.locked });
      twins = theatre.roots.map(root => {
        const copy = root.clone(), from = [], to = [];
        root.traverse(o => from.push(o)); copy.traverse(o => to.push(o));
        mirror.add(copy);
        return { from: from, to: to };
      });
    }
    theatre.update(dt);
    twins.forEach(t => t.to.forEach((o, i) => {          // le reflet suit (danseuse, couvercle, cadres)
      const a = t.from[i];
      o.position.copy(a.position); o.quaternion.copy(a.quaternion); o.scale.copy(a.scale); o.visible = a.visible;
    }));
  };
  // on retient la caméra et l'écran dès que la pièce est dessinée
  room.children.forEach(o => { if (o.isMesh) o.onBeforeRender = (renderer, s, camera) => { view = { camera: camera, canvas: renderer.domElement, renderer: renderer }; }; });
  window.addEventListener('pointerup', e => {
    if (!view || !down || body.locked) return;
    const locked = document.pointerLockElement;
    if (!locked && (e.target !== view.canvas || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8)) return;
    const r = view.canvas.getBoundingClientRect();
    reach.x = locked ? 0 : (e.clientX - r.left) / r.width * 2 - 1;
    reach.y = locked ? 0 : 1 - (e.clientY - r.top) / r.height * 2;
    // main droite occupée : c'est la gauche ; sinon le côté cliqué
    const busy = window.EscapeItems && window.EscapeItems.heldInfo();
    reach.side = busy || reach.x < -0.05 ? -1 : 1;
    reach.t = 0;
    lastTap = Date.now();
    const vise = new THREE.Raycaster();
    vise.setFromCamera({ x: reach.x, y: reach.y }, view.camera);
    dark.toucher(vise.ray);
    // clic sur la porte (à moins de 3 m) : le cadenas s'ouvre en grand
    restoreLock();
    if (!unlocked && !window._doorAnimating) {
      const ray = new THREE.Raycaster();
      ray.setFromCamera({ x: reach.x, y: reach.y }, view.camera);
      const hit = ray.intersectObjects(room.children, true)[0];
      let o = hit && hit.distance < 3 ? hit.object : null;
      while (o && o !== door) o = o.parent;
      if (o) setTimeout(() => showPadlock(unlock), 0);
    }
  }, true);
  const updateHand = dt => {
    reach.t = Math.min(REACH_TIME, reach.t + dt);
    animate.show(!body.locked);
    if (!view) return;
    const cam = view.camera, half = Math.tan(cam.fov * Math.PI / 360);
    cam.updateMatrixWorld();
    const viewArm = animate.arm();
    if (viewArm) {
      if (body.locked || dark.dort()) viewArm.hide();
      else viewArm.update(cam, reach.x, reach.y, reach.side, reach.t, REACH_TIME);
    }
    reach.point.set(reach.x * half * cam.aspect * 0.55, reach.y * half * 0.55 + 0.02, -0.55).applyMatrix4(cam.matrixWorld);
    reach.hold.set(0.18, -0.13, -0.48).applyMatrix4(cam.matrixWorld);
    const info = window.EscapeItems && window.EscapeItems.heldInfo();
    if (info && info.model && GRIP[info.id]) info.model.visible = false;   // plus d'objet flottant : il est dans sa vraie main
  };
  // anciennes parties sauvegardées : on retire de l'inventaire les objets qui ne servent plus
  const cleanItems = () => {
    const items = window.EscapeItems;
    if (cleaned || !items) return;
    cleaned = true;
    // la manivelle : par terre, tant qu'elle n'est ni dans l'inventaire ni sur la boîte
    const onBox = !!(window.EscapeSave && window.EscapeSave.get('escape-crank-on-box', false));
    if (!onBox && !items.has('music_crank')) items.placeOnce('escape-crank-floor-2', 'music_crank', [[-1.78, -2.10]], { floorY: 0, clean: true });
    ['crowbar', 'crowbar_broken'].forEach(id => { if (items.has(id)) items.remove(id, 1); });
  };
  return {
    door: door,
    setDoor: setDoor,
    updateDoor: dt => {
      updateTheatre(dt);
      cleanItems();
      watchItems();
      updateHand(dt);
      tickClock();
      if (angle !== target) setAngle(angle + Math.sign(target - angle) * Math.min(Math.abs(target - angle), dt * 2.2));
      dark.update(dt, angle, view && view.camera, view && view.renderer);
      restoreLock();
    },
    // l'ordinateur apparaît aussi dans le miroir (sans dupliquer ses lumières)
    reflect: obj => {
      const copy = obj.clone(), lights = [];
      copy.traverse(o => { if (o.isLight) lights.push(o); });
      lights.forEach(l => l.parent.remove(l));
      mirror.add(copy);
    },
    lamp: lamp,
    animate: (dt, moving) => { if (!body.locked) animate(dt, moving); },
    collide: p => {
      if (dark.collide(p, angle)) return;
      p.x = Math.max(angle > 1.2 && Math.abs(p.z) < 0.45 ? -Infinity : -W / 2 + 0.3, Math.min(W / 2 - 0.3, p.x));
      p.z = Math.max(-D / 2 + 0.4, Math.min(Math.abs(p.x) < 1.2 ? D / 2 - 0.65 : D / 2 - 0.3, p.z));
    },
    moveAvatar: (x, z, yaw) => { if (body.locked) return; avatar.position.set(x, 0, z); avatar.rotation.y = yaw; }
  };
}


// ═══════════════ L'INTRO (Luna) ═══════════════
// world-escape-game/places/escape-intro.js : la scène du début (Luna), avant de pouvoir bouger
// Pour la rejouer : RESET de la sauvegarde.

const LINES = [
  'Oi oi oi, look who got kidnapped… my adorable Étoile.',
  'Did you really think I’d let you marry her without doing anything about it?',
  'Everything is just like in my dream now: just you and me, with absolutely no one around to steal you away from me.',
  'There’s just one last obstacle standing between us and our happiness…',
  '…those legs of yours that keep carrying you far away from me.',
  'So be a good girl and wait patiently for me while I go get my tools.',
  'Soon, we’ll be very, very happy together!!',
  'I love you, Étoile.'
];
const T_SAY = 3.0;
const smooth = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };

export function buildIntro(scene, camera) {
  const none = { active: () => false, update: () => {} };
  const reglage = new URLSearchParams(location.search).has('pose');   // &pose=1 : régler les mains à l'écran
  if (!camera || (!reglage && window.EscapeSave && window.EscapeSave.get('introDone', false))) return none;

  // Luna se charge après le tap (sinon le bouton ne répond plus), pendant que la barre avance
  let luna = null;
  let since = 0;
  const load = () => { luna = createLuna(scene); since = performance.now(); };
  if (window.BTLoad && window.BTLoad.whenStarted) window.BTLoad.whenStarted(load); else load();
  // le loader attend ce « oui » : Luna, puis Étoile (15 s maximum pour elle)
  window.EscapeIntroReady = () => !!luna && (luna.failed || (luna.ready &&
    ((window.EscapeAvatar && window.EscapeAvatar.ready()) || performance.now() - since > 15000)));

  // ── écran : flou, teinte, noir, cadre de texte (sans nom) ──
  const mk = (css, parent) => { const e = document.createElement('div'); e.style.cssText = css; (parent || root).appendChild(e); return e; };
  const root = mk('position:fixed;inset:0;z-index:60;touch-action:none;user-select:none', document.body);
  const mask = 'radial-gradient(ellipse at 50% 42%,rgba(0,0,0,0) 14%,rgba(0,0,0,1) 64%)';
  const edge = mk('position:absolute;inset:0;-webkit-mask-image:' + mask + ';mask-image:' + mask);
  const full = mk('position:absolute;inset:0');
  const tint = mk('position:absolute;inset:0;background:radial-gradient(ellipse at 50% 45%,rgba(0,0,0,0) 35%,rgba(90,60,130,.55) 100%)');
  const black = mk('position:absolute;inset:0;background:#000');
  const blur = (el, px) => { const f = px < 0.3 ? 'none' : 'blur(' + px.toFixed(1) + 'px)'; el.style.backdropFilter = f; el.style.webkitBackdropFilter = f; };

  // ── le vrai avatar d'Étoile : assis dans le miroir, et une copie devant toi pour voir tes mains ──
  const cloneSkinned = SU.clone || SU.SkeletonUtils.clone;
  const NAMES = ['Hips', 'Head', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot',
    'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand'];
  const bones = root3 => {
    const b = {}, all = [];
    root3.traverse(o => {
      if (!o.isBone) return;
      all.push(o);
      NAMES.forEach(n => { if (!b[n] && o.name.endsWith(n)) b[n] = o; });
    });
    return { b: b, all: all };
  };
  let me = null;
  function setupBody() {
    const av = window.EscapeAvatar;
    if (me || !av || !av.ready()) return;
    av.animate(0.016, false);                          // pose debout normale, qui sert de base
    const copy = cloneSkinned(av.holder), real = bones(copy), mir = bones(av.holder);
    if (NAMES.some(n => !real.b[n])) return;
    const base = mir.all.map(o => ({ p: o.position.clone(), q: o.quaternion.clone() }));
    copy.visible = false; scene.add(copy);
    av.locked = true;
    me = { av: av, copy: copy, real: real, mir: mir, base: base };
  }
  // tourne un os pour que son enfant pointe vers « dir » (w : 0 = debout, 1 = pose complète)
  function aim(bone, child, x, y, z, w) {
    const from = bone.getWorldPosition(new THREE.Vector3());
    const cur = child.getWorldPosition(new THREE.Vector3()).sub(from).normalize();
    const turn = new THREE.Quaternion().setFromUnitVectors(cur, new THREE.Vector3(x, y, z).normalize());
    const world = new THREE.Quaternion().slerp(turn, w).multiply(bone.getWorldQuaternion(new THREE.Quaternion()));
    bone.quaternion.copy(bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
  }
  // w : assise (1) → debout (0) ; up : mains levées devant le visage ; wrist : poignets qui tournent
  function pose(w, up, wrist) {
    if (!me) return;
    const b = me.real.b;
    me.real.all.forEach((o, i) => { o.position.copy(me.base[i].p); o.quaternion.copy(me.base[i].q); });
    [me.copy, me.av.holder].forEach(h => { h.position.set(sx, 0, sz); h.rotation.set(0, 0, 0); });
    me.copy.updateMatrixWorld(true);
    const hips = b.Hips.getWorldPosition(new THREE.Vector3());
    hips.lerp(new THREE.Vector3(sx, 0.14, sz), w);
    b.Hips.position.copy(b.Hips.parent.worldToLocal(hips));
    [['Left', -1], ['Right', 1]].forEach(([n, s]) => {
      aim(b[n + 'UpLeg'], b[n + 'Leg'], s * 0.15, 0.12, -1, w);
      aim(b[n + 'Leg'], b[n + 'Foot'], s * 0.05, -0.2, -1, w);
      aim(b[n + 'Arm'], b[n + 'ForeArm'], s * (0.25 - 0.05 * up), -1, -0.1 - 0.3 * up, w);
      aim(b[n + 'ForeArm'], b[n + 'Hand'], s * (0.05 - 0.2 * up), -0.6 + 0.9 * up, -0.8 - 0.2 * up, w);
      b[n + 'Hand'].rotateY(s * wrist);
    });
    me.real.all.forEach((o, i) => { me.mir.all[i].position.copy(o.position); me.mir.all[i].quaternion.copy(o.quaternion); });
    b.Head.scale.setScalar(0.001);                     // la caméra est dans sa tête (le reflet la garde)
    me.copy.updateMatrixWorld(true);
  }
  function releaseBody() {
    if (!me) return;
    me.mir.all.forEach((o, i) => { o.position.copy(me.base[i].p); o.quaternion.copy(me.base[i].q); });
    scene.remove(me.copy);
    me.av.locked = false; me = null;
  }
  // tes yeux, et le point entre tes deux mains
  function eyes() {
    if (!me) return new THREE.Vector3(sx, 0.78, sz);
    return me.real.b.Head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.08, -0.07));
  }
  function handsPitch(from) {
    if (!me) return -0.75;
    const m = me.real.b.LeftHand.getWorldPosition(new THREE.Vector3())
      .add(me.real.b.RightHand.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5);
    return Math.atan2(m.y - from.y, Math.max(0.05, from.z - m.z));
  }

  function panneau() {
    const p = mk('position:fixed;left:0;right:0;top:0;z-index:80;max-height:34%;overflow:auto;background:rgba(0,0,0,.8);color:#fff;font:13px monospace;padding:8px', document.body);
    ['pointerdown', 'click', 'mousedown', 'touchstart'].forEach(n => p.addEventListener(n, ev => ev.stopPropagation()));
    const sortie = document.createElement('textarea');
    const noter = () => { sortie.value = JSON.stringify(POSE); try { localStorage.setItem('lunaPose', sortie.value); } catch (err) { /* à copier à la main */ } };
    [['cote', 'mains écartées', 0, 0.25], ['haut', 'mains hautes', -0.12, 0.2], ['avant', 'mains devant', 0, 0.25],
     ['ecart', 'doigts écartés', -0.6, 1], ['penche', 'doigts vers toi', -1, 1], ['paume', 'tourner les poignets', -3.14, 3.14],
     ['coudeCote', 'coudes écartés', -1, 1.5], ['coudeAvant', 'coudes devant', -0.5, 2]].forEach(a => {
      const l = mk('display:flex;gap:8px;align-items:center;min-height:30px', p);
      mk('width:150px', l).textContent = a[1];
      const r = document.createElement('input');
      r.type = 'range'; r.min = a[2]; r.max = a[3]; r.step = 0.005; r.value = POSE[a[0]]; r.style.flex = '1';
      r.addEventListener('input', () => { POSE[a[0]] = +r.value; noter(); });
      l.appendChild(r);
    });
    sortie.style.cssText = 'width:100%;height:44px'; sortie.readOnly = true; p.appendChild(sortie); noter();
  }
  if (reglage) panneau();

  const savedPos = new THREE.Vector3(), savedQ = new THREE.Quaternion();
  let phase = 'wait', t = 0, last = 0, dialog = null, sx = 0, sz = 0, yaw = 0, pitch = 1.2;
  // la scène ne commence qu'une fois le loader disparu (1,1 s de fondu)
  let started = !(window.BTLoad && window.BTLoad.whenReady);
  if (!started) window.BTLoad.whenReady(() => { setTimeout(() => { started = true; }, 1100); });

  root.addEventListener('pointerdown', e => { e.stopPropagation(); if (dialog) dialog.advance(); });
  ['click', 'mousedown', 'touchstart'].forEach(n => root.addEventListener(n, e => e.stopPropagation()));
  const keys = e => {                                  // on ne bouge pas pendant la scène
    if (dialog || (window.BTLoad && window.BTLoad.active())) return;   // pendant le texte, c'est lui qui gère les touches
    e.stopImmediatePropagation();
  };
  ['keydown', 'keyup'].forEach(n => window.addEventListener(n, keys, true));

  function finish() {
    phase = 'done';
    delete window.EscapeIntroReady;
    ['keydown', 'keyup'].forEach(n => window.removeEventListener(n, keys, true));
    root.remove(); releaseBody(); if (dialog) dialog.close();
    luna.hide(true);
    camera.position.copy(savedPos); camera.quaternion.copy(savedQ);
    if (window.EscapeSave) window.EscapeSave.set('introDone', true);
  }
  const look = (x, y, z, ya, pi) => { camera.position.set(x, y, z); camera.rotation.set(pi, ya, 0, 'YXZ'); };

  function update() {
    const now = performance.now(), dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    if (phase === 'done') return;
    if (phase === 'wait') {
      savedPos.copy(camera.position); savedQ.copy(camera.quaternion);
      if (!started || !luna) return;
      luna.update(dt);
      if (luna.failed) { console.warn('[Escape] Luna non chargée : scène du début sautée'); finish(); return; }
      if (!luna.ready) return;
      sx = Math.max(-1.5, Math.min(1.5, savedPos.x)); sz = Math.max(-0.8, Math.min(1.8, savedPos.z));
      phase = 'dream'; t = 0;
    }
    t += dt;
    luna.update(dt);
    setupBody();
    if (phase === 'dream' || phase === 'talk' || phase === 'leave') pose(1, 0, 0);
    let bl = 0, fl = 0, ti = 0, bk = 0;

    if (phase === 'dream' || phase === 'talk' || phase === 'leave') {
      const it = phase === 'leave' ? 100 + t : t;
      if (!reglage && phase === 'dream' && t > T_SAY) { phase = 'talk';
        dialog = lunaDialog(LINES, { bloque: true, onEnd: () => { dialog = null; phase = 'leave'; t = 0; } });
      }
      const clock = now / 1000;
      const eye = 0.22;
      luna.sit({
        hips: new THREE.Vector3(sx + Math.sin(clock * 0.7) * 0.015, 0.44, sz - 0.55),   // déjà sur toi
        yaw: 0, lean: 0.7, look: new THREE.Vector3(sx, eye, sz),
        hands: 1, floorY: 0.03, spread: 0.42, opacity: 1, t: clock, tilt: 0.18,
        cover: phase === 'leave' ? smooth(t / 1.4) : 0   // puis une main te cache les yeux
      });
      // allongée par terre : ton regard monte vers son visage
      let ty = 0, tp = 1.2;
      const h = luna.headPos;
      if (h.y - eye > 0.05) {
        const dx = h.x - sx, dz = h.z - sz;
        ty = Math.atan2(-dx, -dz); tp = Math.min(1.45, Math.atan2(h.y - eye, Math.hypot(dx, dz)));
      }
      const k = (phase === 'dream' && t <= dt) ? 1 : Math.min(1, dt * 2.5);
      yaw += Math.atan2(Math.sin(ty - yaw), Math.cos(ty - yaw)) * k; pitch += (tp - pitch) * k;
      look(sx, eye + Math.sin(clock * 1.3) * 0.006, sz, yaw, pitch);

      bl = 6 + 2 * Math.sin(it * 0.9); fl = 1; ti = 0.45; bk = 1 - smooth(it / 2.8);
      if (phase === 'leave') {                        // sa main sur tes yeux, puis noir
        const q = smooth((t - 1.1) / 1.0); bl += q * 6; fl += q * 4; bk = q;
        if (t > 2.6) { phase = 'hands'; t = 0; luna.release(); luna.hide(true); }
      }
    } else {
      // réveil : assise par terre, tu regardes tes mains, puis tu te relèves
      const open = smooth(t / 1.8);
      bl = 14 * (1 - open); fl = 10 * (1 - open); ti = 0.4 * (1 - open); bk = 1 - smooth(t / 1.2);
      if (me) me.copy.visible = true;
      if (phase === 'hands') {
        const down = smooth((t - 1.4) / 1.2), up = smooth((t - 1.8) / 1.0);
        pose(1, up, Math.sin(Math.max(0, t - 3.2) * 2.2) * 0.9);
        const e = eyes();
        look(e.x, e.y, e.z, 0, handsPitch(e) * down);
        if (t > 6) { phase = 'rise'; t = 0; }
      } else {
        const q = smooth(t / 2.4);
        bl = fl = ti = bk = 0;
        pose(1 - q, 1 - smooth(t / 0.8), 0);
        const e = eyes();
        look(e.x, e.y, e.z, 0, -0.75);
        const fromQ = camera.quaternion.clone(), end = smooth((q - 0.6) / 0.4);
        camera.position.lerp(savedPos, end);
        camera.quaternion.copy(fromQ).slerp(savedQ, q);
        if (me && q > 0.85) me.copy.visible = false;
        if (t >= 2.4) { finish(); return; }
      }
    }
    if (reglage) bl = fl = ti = bk = 0;              // image nette pour régler
    blur(edge, bl); blur(full, fl); tint.style.opacity = ti.toFixed(3); black.style.opacity = bk.toFixed(3);
  }

  return { active: () => phase !== 'done', update: update };
}
