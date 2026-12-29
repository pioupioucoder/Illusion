// world-escape-game/places/theatre.js : la table de Home (boîte à musique + danseuse, cadres, livre).
// Code repris de world-looser-girl/home/places/home.js ; les images et le PDF restent lus dans le dossier de Home.
import * as THREE from 'three';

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
                start.n = Math.max(1, Math.min(N, parseInt(localStorage.getItem('zephyr-memory-house.pdf-page'), 10) || 1));
                start.i = parseInt(localStorage.getItem('zephyr-memory-house.pdf-word'), 10) || 0;
            } catch (e) {}
            function show(cursor) {
                start = cursor;
                try { localStorage.setItem('zephyr-memory-house.pdf-page', cursor.n); localStorage.setItem('zephyr-memory-house.pdf-word', cursor.i); } catch (e) {}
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
