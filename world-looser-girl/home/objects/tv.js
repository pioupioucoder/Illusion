import * as THREE from 'three';
import { createBookReader } from '../../../objects/bookreader.js';   // le lecteur de livre reste a la racine

// Dossier de Home (world-looser-girl/home/) : videos, livres (json/books/player) et album (images/album) sont lus d'ici.
// ROOT_DIR = la racine du jeu (assets-manifest.json) ; HOME_REL = le chemin de Home vu depuis la racine, comme dans assets-manifest.json.
const HOME_DIR = new URL('../', import.meta.url).href;
const ROOT_DIR = new URL('../../../', import.meta.url).href;
const HOME_REL = 'world-looser-girl/home/';
const underHome = p => (String(p).toLowerCase().indexOf(HOME_REL) === 0 ? String(p).slice(HOME_REL.length) : String(p));   // chemin du manifest -> chemin dans Home

// ==========================================
// ILLUSION — LA TÉLÉ (objects/tv.js)
// ==========================================
// Télé vintage + lecteur de cassettes mixtape sous la télé + étagère à cassettes.
// Chaque dossier de /videos = une cassette mixtape (liste dynamique via videos.php) ; son look dépend du TITRE du dossier.
// Clic sur une cassette = gros plan avec le titre, puis « Jouer » ou « Remettre » (plus de lecture directe).
// Utilisation : buildTV(scene, { camera, canvas });

// ══════════════════════════════════════════════════════════════════════
//  CASSETTES MIXTAPE — dessin en canvas 2D (aucune image à charger)
//  Chaque dossier de /videos = une cassette. Couleurs + motif + autocollant sont choisis d'après
//  le TITRE du dossier (mots-clés). Titre inconnu → un look « rétro » tiré du nom : le même nom
//  donne toujours la même cassette. Pour ajouter un thème : une entrée dans CAS_THEMES + CAS_ORDER.
// ══════════════════════════════════════════════════════════════════════
const CAS_W = 1024, CAS_H = 648;

function casHash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
function casRng(seed) {
    let a = seed | 0;
    return function () {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// ─ Petites formes ─
function casRR(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function casCirc(c, x, y, r) { c.moveTo(x + r, y); c.arc(x, y, r, 0, Math.PI * 2); }
function casHeart(c, x, y, s) {
    c.beginPath(); c.moveTo(x, y + s * 0.38);
    c.bezierCurveTo(x - s * 0.62, y - s * 0.02, x - s * 0.40, y - s * 0.55, x, y - s * 0.22);
    c.bezierCurveTo(x + s * 0.40, y - s * 0.55, x + s * 0.62, y - s * 0.02, x, y + s * 0.38);
    c.closePath();
}
function casStar(c, x, y, R, r, n, rot) {
    c.beginPath();
    for (let i = 0; i < n * 2; i++) {
        const a = (rot === undefined ? -Math.PI / 2 : rot) + i * Math.PI / n, d = i % 2 ? r : R;
        c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    c.closePath();
}
function casSparkle(c, x, y, s) {
    c.beginPath(); c.moveTo(x, y - s);
    c.quadraticCurveTo(x, y, x + s, y); c.quadraticCurveTo(x, y, x, y + s);
    c.quadraticCurveTo(x, y, x - s, y); c.quadraticCurveTo(x, y, x, y - s);
    c.closePath();
}
function casNote(c, x, y, s, flag) {            // croche pleine (remplit avec fillStyle)
    c.beginPath(); c.ellipse(x, y, s * 0.34, s * 0.24, -0.4, 0, Math.PI * 2); c.fill();
    c.fillRect(x + s * 0.28, y - s * 1.0, s * 0.07, s * 1.0);
    if (flag) {
        c.beginPath(); c.moveTo(x + s * 0.35, y - s * 1.0);
        c.bezierCurveTo(x + s * 0.85, y - s * 0.80, x + s * 0.72, y - s * 0.38, x + s * 0.55, y - s * 0.32);
        c.bezierCurveTo(x + s * 0.70, y - s * 0.55, x + s * 0.55, y - s * 0.70, x + s * 0.35, y - s * 0.68);
        c.closePath(); c.fill();
    }
}
function casDrop(c, x, y, s) {
    c.beginPath(); c.moveTo(x, y - s);
    c.bezierCurveTo(x + s * 0.2, y - s * 0.4, x + s * 0.6, y + s * 0.05, x + s * 0.6, y + s * 0.35);
    c.arc(x, y + s * 0.35, s * 0.6, 0, Math.PI);
    c.bezierCurveTo(x - s * 0.6, y + s * 0.05, x - s * 0.2, y - s * 0.4, x, y - s);
    c.closePath();
}
function casCloud(c, x, y, s) {
    c.beginPath();
    casCirc(c, x - s * 0.30, y, s * 0.26); casCirc(c, x, y - s * 0.16, s * 0.32); casCirc(c, x + s * 0.32, y, s * 0.24);
    c.rect(x - s * 0.30, y - s * 0.02, s * 0.62, s * 0.28);
}
function casMoon(c, x, y, r) {                  // croissant : disque moins un disque décalé
    c.save(); c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.clip();
    const bx = x + r * 0.45, by = y - r * 0.2, br = r * 0.82;
    c.beginPath(); c.rect(x - r - 2, y - r - 2, r * 2 + 4, r * 2 + 4);
    c.moveTo(bx + br, by); c.arc(bx, by, br, 0, Math.PI * 2, true);
    c.fill(); c.restore();
}
function casBrokenHeart(c, x, y, s, fill) {
    const zx = [0, -0.10, 0.08, -0.08, 0.05], zy = [-0.30, -0.12, 0.03, 0.18, 0.42];
    for (const side of [-1, 1]) {
        c.save(); c.beginPath(); c.moveTo(x + side * s, y - s);
        for (let i = 0; i < zx.length; i++) c.lineTo(x + zx[i] * s, y + zy[i] * s);
        c.lineTo(x + side * s, y + s); c.closePath(); c.clip();
        c.translate(side * s * 0.04, side > 0 ? s * 0.025 : 0);
        c.fillStyle = fill; casHeart(c, x, y, s); c.fill();
        c.restore();
    }
}
function casDaisy(c, x, y, s, petal, center) {
    c.save(); c.translate(x, y); c.fillStyle = petal;
    for (let i = 0; i < 8; i++) { c.rotate(Math.PI / 4); c.beginPath(); c.ellipse(0, -s * 0.55, s * 0.2, s * 0.42, 0, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = center; c.beginPath(); c.arc(0, 0, s * 0.28, 0, Math.PI * 2); c.fill(); c.restore();
}
function casPencil(c, x, y, len, ang) {
    c.save(); c.translate(x, y); c.rotate(ang);
    const w = len * 0.15, X = t => -len / 2 + t * len;
    c.fillStyle = '#ff8fb3'; c.fillRect(X(0), -w / 2, len * 0.09, w);                 // gomme
    c.fillStyle = '#c9ccd3'; c.fillRect(X(0.09), -w / 2, len * 0.08, w);              // virole
    c.fillStyle = '#ffd23f'; c.fillRect(X(0.17), -w / 2, len * 0.63, w);              // corps
    c.fillStyle = '#e8a900'; c.fillRect(X(0.17), -w / 2, len * 0.63, w * 0.26);
    c.fillStyle = '#f2d2a2'; c.beginPath(); c.moveTo(X(0.8), -w / 2); c.lineTo(X(1), 0); c.lineTo(X(0.8), w / 2); c.closePath(); c.fill();
    c.fillStyle = '#2b2b2b'; c.beginPath(); c.moveTo(X(0.93), -w * 0.16); c.lineTo(X(1), 0); c.lineTo(X(0.93), w * 0.16); c.closePath(); c.fill();
    c.restore();
}
function casReel(c, x, y, rTape) {
    c.fillStyle = '#2b1e17'; c.beginPath(); c.arc(x, y, rTape, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.10)'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, rTape - 6, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#f4f4f1'; c.beginPath(); c.arc(x, y, 31, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#16161a'; c.beginPath(); c.arc(x, y, 19, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#f4f4f1';
    for (let i = 0; i < 6; i++) { c.save(); c.translate(x, y); c.rotate(i * Math.PI / 3); c.fillRect(-3.5, -19, 7, 9); c.restore(); }
}

// ─ Motifs du corps de la cassette (dessinés sous l'étiquette, donc surtout visibles sur les bords et en bas) ─
function patHearts(c, W, H, R, t) {
    const cols = 9, rows = 6;
    for (let row = -1; row <= rows; row++) for (let col = -1; col <= cols; col++) {
        const x = (col + (row % 2 ? 0.5 : 0)) * (W / cols) + (R() - 0.5) * 10, y = row * (H / rows) + (R() - 0.5) * 10;
        c.save(); c.translate(x, y); c.rotate((R() - 0.5) * 0.8);
        c.globalAlpha = 0.30 + R() * 0.2; c.fillStyle = R() < 0.3 ? t.deep : t.motif;
        casHeart(c, 0, 0, 36 + R() * 16); c.fill(); c.restore();
    }
}
function patRain(c, W, H, R, t) {
    c.lineCap = 'round'; c.strokeStyle = t.motif;
    for (let i = 0; i < 90; i++) {
        const x = R() * (W + 120), y = R() * H, l = 28 + R() * 40;
        c.globalAlpha = 0.14 + R() * 0.26; c.lineWidth = 3 + R() * 3;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x - l * 0.3, y + l); c.stroke();
    }
    c.fillStyle = t.motif;
    for (let i = 0; i < 16; i++) { c.globalAlpha = 0.28 + R() * 0.2; casDrop(c, R() * W, R() * H, 13 + R() * 10); c.fill(); }
    c.globalAlpha = 0.20; c.fillStyle = '#ffffff';
    casCloud(c, 880, 560, 190); c.fill(); casCloud(c, 120, 600, 150); c.fill();
}
function patNotes(c, W, H, R, t) {
    c.strokeStyle = t.deep; c.lineWidth = 3;
    for (let g = 0; g < 3; g++) for (let i = 0; i < 5; i++) {
        const y = 34 + g * 236 + i * 15; c.globalAlpha = 0.16;
        c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke();
    }
    c.fillStyle = t.deep;
    for (let i = 0; i < 26; i++) {
        c.save(); c.translate(R() * W, 70 + R() * (H - 90)); c.rotate((R() - 0.5) * 0.7);
        c.globalAlpha = 0.20 + R() * 0.16; casNote(c, 0, 0, 36 + R() * 26, R() < 0.6); c.restore();
    }
    c.fillStyle = '#ffffff';
    for (let i = 0; i < 14; i++) { c.globalAlpha = 0.45; casSparkle(c, R() * W, R() * H, 9 + R() * 8); c.fill(); }
}
function patNight(c, W, H, R, t) {
    const hz = c.createRadialGradient(W - 125, H - 150, 10, W - 125, H - 150, 230);
    hz.addColorStop(0, 'rgba(190,170,255,.38)'); hz.addColorStop(1, 'rgba(190,170,255,0)');
    c.fillStyle = hz; c.fillRect(0, 0, W, H);
    c.fillStyle = t.motif;
    for (let i = 0; i < 130; i++) {
        c.globalAlpha = 0.25 + R() * 0.6;
        if (R() < 0.9) { c.beginPath(); c.arc(R() * W, R() * H, 1 + R() * 2.4, 0, Math.PI * 2); c.fill(); }
        else { casSparkle(c, R() * W, R() * H, 8 + R() * 9); c.fill(); }
    }
    c.strokeStyle = t.motif; c.lineWidth = 2; c.lineJoin = 'round';          // fines fissures
    for (let k = 0; k < 6; k++) {
        let x = R() < 0.5 ? 0 : W, y = R() * H; c.globalAlpha = 0.20; c.beginPath(); c.moveTo(x, y);
        for (let i = 0; i < 7; i++) { x += (x < W / 2 ? 1 : -1) * (14 + R() * 26); y += (R() - 0.5) * 60; c.lineTo(x, y); }
        c.stroke();
    }
    c.globalAlpha = 0.95; c.fillStyle = '#f0ecff'; casMoon(c, W - 118, H - 150, 66);
}
function patWind(c, W, H, R, t) {
    c.lineCap = 'round'; c.strokeStyle = t.motif;
    for (let i = 0; i < 18; i++) {
        const x = R() * W * 0.9, y = R() * H, l = 110 + R() * 170;
        c.globalAlpha = 0.22 + R() * 0.28; c.lineWidth = 4 + R() * 3;
        c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + l * 0.4, y - 26, x + l * 0.7, y + 26, x + l, y);
        c.arc(x + l, y - 15, 15, Math.PI / 2, -Math.PI * 1.1, true); c.stroke();
    }
    c.fillStyle = '#ffffff';
    for (let i = 0; i < 4; i++) { c.globalAlpha = 0.28; casCloud(c, R() * W, 520 + R() * 100, 120 + R() * 60); c.fill(); }
}
function patFilm(c, W, H, R, t) {
    patWind(c, W, H, R, t);
    c.globalAlpha = 1;
    [[10, 84], [W - 84, W - 10]].forEach(([a, b]) => {                          // pellicule sur les côtés
        c.fillStyle = 'rgba(2,38,44,.58)'; c.fillRect(a, 0, b - a, H);
        c.fillStyle = 'rgba(235,255,252,.80)';
        for (let y = 18; y < H; y += 46) {
            if (Math.abs(y + 14 - 36) < 34 || Math.abs(y + 14 - (H - 36)) < 34) continue;      // pas sous les vis
            casRR(c, (a + b) / 2 - 11, y, 22, 28, 5); c.fill();
        }
    });
}
function patStars(c, W, H, R, t) {
    c.fillStyle = '#ffffff';
    for (let i = 0; i < 12; i++) { c.globalAlpha = 0.13; c.beginPath(); c.arc(R() * W, R() * H, 22 + R() * 44, 0, Math.PI * 2); c.fill(); }
    for (let i = 0; i < 52; i++) {
        const x = R() * W, y = R() * H, s = 10 + R() * 24;
        c.globalAlpha = 0.40 + R() * 0.45; c.fillStyle = R() < 0.55 ? '#ffffff' : t.deep;
        if (R() < 0.7) casSparkle(c, x, y, s); else casStar(c, x, y, s * 0.75, s * 0.32, 5);
        c.fill();
    }
}
function patRetro(c, W, H, R, t) {
    const cols = t.bands;
    for (let i = 0; i < 46; i++) {
        c.save(); c.translate(R() * W, R() * H); c.rotate(R() * 6.28); c.globalAlpha = 0.9;
        const k = i % 3; c.fillStyle = cols[k]; c.strokeStyle = cols[k]; c.lineWidth = 7; c.lineJoin = 'round'; c.lineCap = 'round';
        if (k === 0) { c.beginPath(); c.moveTo(0, -17); c.lineTo(16, 13); c.lineTo(-16, 13); c.closePath(); c.fill(); }
        else if (k === 1) { c.beginPath(); c.arc(0, 0, 11, 0, Math.PI * 2); c.fill(); }
        else { c.beginPath(); c.moveTo(-22, 0); c.lineTo(-11, -10); c.lineTo(0, 0); c.lineTo(11, -10); c.lineTo(22, 0); c.stroke(); }
        c.restore();
    }
}
function patWaves(c, W, H, R, t) {
    c.strokeStyle = t.motif; c.lineWidth = 6;
    for (let row = 0; row < 15; row++) {
        c.globalAlpha = 0.16 + (row % 3) * 0.07; const y0 = row * 50 + 8; c.beginPath();
        for (let x = 0; x <= W; x += 8) { const y = y0 + Math.sin(x / 36 + row * 1.3) * 11; if (x) c.lineTo(x, y); else c.moveTo(x, y); }
        c.stroke();
    }
}
function patSunset(c, W, H, R, t) {
    const sun = c.createLinearGradient(0, H - 260, 0, H - 20);
    sun.addColorStop(0, '#fff3b0'); sun.addColorStop(1, '#ff7aa8');
    c.fillStyle = sun; c.beginPath(); c.arc(140, H - 130, 112, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff';
    for (let i = 0; i < 6; i++) { c.globalAlpha = 0.22; c.fillRect(R() * W * 0.6 + 380, 20 + R() * H * 0.9, 120 + R() * 160, 7); }
    c.globalAlpha = 0.8;
    for (let i = 0; i < 26; i++) { c.globalAlpha = 0.3 + R() * 0.5; c.beginPath(); c.arc(R() * W, R() * H * 0.45, 1 + R() * 2, 0, Math.PI * 2); c.fill(); }
}
function patChecker(c, W, H) {
    const s = 64;
    for (let y = 0; y < H / s + 1; y++) for (let x = 0; x < W / s + 1; x++) { c.fillStyle = (x + y) % 2 ? '#f2f2f2' : '#1c1c1c'; c.fillRect(x * s, y * s, s, s); }
}
function patFlowers(c, W, H, R) {
    c.fillStyle = '#2f9a5e';
    for (let i = 0; i < 30; i++) { c.save(); c.translate(R() * W, R() * H); c.rotate(R() * 6.28); c.globalAlpha = 0.5; c.beginPath(); c.ellipse(0, 0, 22, 9, 0, 0, Math.PI * 2); c.fill(); c.restore(); }
    c.globalAlpha = 1;
    for (let i = 0; i < 24; i++) casDaisy(c, R() * W, R() * H, 26 + R() * 26, R() < 0.5 ? '#ffffff' : '#ffd1dc', '#ffcf3f');
}
function patGalaxy(c, W, H, R, t) {
    [['rgba(255,110,208,.35)', 220, 130], ['rgba(55,200,255,.30)', 820, 520], ['rgba(140,120,255,.35)', 880, 120]].forEach(([col, x, y]) => {
        const g = c.createRadialGradient(x, y, 5, x, y, 300); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; c.fillRect(0, 0, W, H);
    });
    c.fillStyle = '#ffffff';
    for (let i = 0; i < 150; i++) { c.globalAlpha = 0.25 + R() * 0.7; c.beginPath(); c.arc(R() * W, R() * H, 0.8 + R() * 2.2, 0, Math.PI * 2); c.fill(); }
    for (let i = 0; i < 8; i++) { c.globalAlpha = 0.9; casSparkle(c, R() * W, R() * H, 9 + R() * 9); c.fill(); }
}

// ─ Autocollants (posés à droite de la fenêtre de la cassette ; (x,y) = centre, s ≈ taille) ─
function stkHeart(c, x, y, s, t) {
    c.save(); c.translate(x, y); c.rotate(-0.12);
    c.fillStyle = t.bands[0]; casHeart(c, 0, 0, s * 1.15); c.fill(); c.lineWidth = 5; c.strokeStyle = t.deep; c.stroke();
    c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.ellipse(-s * 0.24, -s * 0.2, s * 0.10, s * 0.055, -0.7, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff'; casSparkle(c, s * 0.42, -s * 0.38, s * 0.16); c.fill();
    c.restore();
}
function stkCloud(c, x, y, s, t) {
    c.save(); c.shadowColor = 'rgba(0,0,0,.25)'; c.shadowBlur = 6; c.shadowOffsetY = 3;
    c.fillStyle = '#ffffff'; casCloud(c, x, y - s * 0.12, s * 1.05); c.fill(); c.restore();
    c.fillStyle = t.bands[0];
    [[-0.28, 0.40], [0.02, 0.48], [0.30, 0.38]].forEach(([dx, dy]) => { casDrop(c, x + dx * s, y + dy * s, s * 0.12); c.fill(); });
}
function stkPencil(c, x, y, s, t) {
    c.save(); c.shadowColor = 'rgba(0,0,0,.22)'; c.shadowBlur = 5; c.shadowOffsetY = 3;
    casPencil(c, x, y + s * 0.1, s * 1.25, -0.62); c.restore();
    c.fillStyle = t.bands[0]; c.save(); c.translate(x - s * 0.34, y - s * 0.12); c.rotate(-0.2); casNote(c, 0, 0, s * 0.5, true); c.restore();
}
function stkBroken(c, x, y, s, t) {
    c.save(); c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 8; c.shadowOffsetY = 3;
    casBrokenHeart(c, x, y, s * 1.15, '#e9e4ff'); c.restore();
    c.fillStyle = '#ffffff'; casSparkle(c, x + s * 0.5, y - s * 0.42, s * 0.14); c.fill(); casSparkle(c, x - s * 0.55, y + s * 0.28, s * 0.09); c.fill();
}
function stkPlay(c, x, y, s, t) {
    c.save(); c.translate(x, y); c.rotate(-0.06);
    c.fillStyle = '#10343a'; casRR(c, -s * 0.5, -s * 0.36, s, s * 0.72, 10); c.fill();
    c.fillStyle = '#e6fffb';
    for (let i = 0; i < 5; i++) { casRR(c, -s * 0.44 + i * s * 0.2, -s * 0.33, s * 0.1, s * 0.07, 2); c.fill(); casRR(c, -s * 0.44 + i * s * 0.2, s * 0.26, s * 0.1, s * 0.07, 2); c.fill(); }
    c.fillStyle = t.bands[2]; c.beginPath(); c.moveTo(-s * 0.13, -s * 0.2); c.lineTo(s * 0.2, 0); c.lineTo(-s * 0.13, s * 0.2); c.closePath(); c.fill();
    c.restore();
}
function stkStar(c, x, y, s, t) {
    c.save(); c.translate(x, y); c.rotate(0.15); c.shadowColor = 'rgba(0,0,0,.2)'; c.shadowBlur = 6; c.shadowOffsetY = 3;
    c.fillStyle = '#ffd54a'; casStar(c, 0, 0, s * 0.62, s * 0.27, 5); c.fill(); c.lineWidth = 5; c.strokeStyle = '#ffffff'; c.lineJoin = 'round'; c.stroke(); c.restore();
    c.fillStyle = t.bands[1]; casSparkle(c, x + s * 0.55, y - s * 0.4, s * 0.17); c.fill(); casSparkle(c, x - s * 0.58, y + s * 0.3, s * 0.12); c.fill();
}
function stkSmile(c, x, y, s) {
    c.save(); c.translate(x, y); c.fillStyle = '#ffe066'; c.strokeStyle = '#3a2a00'; c.lineWidth = 5;
    c.beginPath(); c.arc(0, 0, s * 0.46, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#3a2a00';
    c.beginPath(); c.ellipse(-s * 0.16, -s * 0.09, s * 0.05, s * 0.085, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(s * 0.16, -s * 0.09, s * 0.05, s * 0.085, 0, 0, Math.PI * 2); c.fill();
    c.lineCap = 'round'; c.beginPath(); c.arc(0, s * 0.03, s * 0.25, 0.2, Math.PI - 0.2); c.stroke();
    c.fillStyle = 'rgba(255,100,160,.55)';
    c.beginPath(); c.arc(-s * 0.29, s * 0.10, s * 0.07, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(s * 0.29, s * 0.10, s * 0.07, 0, Math.PI * 2); c.fill();
    c.restore();
}
function stkSun(c, x, y, s, t) {
    c.save(); c.translate(x, y); c.lineCap = 'round'; c.strokeStyle = '#ffb703'; c.lineWidth = 7;
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5; c.beginPath(); c.moveTo(Math.cos(a) * s * 0.40, Math.sin(a) * s * 0.40); c.lineTo(Math.cos(a) * s * 0.56, Math.sin(a) * s * 0.56); c.stroke(); }
    c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(0, 0, s * 0.33, 0, Math.PI * 2); c.fill(); c.lineWidth = 5; c.strokeStyle = '#ff8a00'; c.stroke();
    c.restore();
}
function stkWaveSun(c, x, y, s, t) {
    c.save(); c.translate(x, y);
    c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(0, -s * 0.05, s * 0.34, 0, Math.PI * 2); c.fill();
    c.fillStyle = t.bands[0];
    c.beginPath(); c.moveTo(-s * 0.55, s * 0.12);
    for (let i = 0; i < 4; i++) c.quadraticCurveTo(-s * 0.55 + i * s * 0.275 + s * 0.1375, s * (i % 2 ? 0.26 : -0.02), -s * 0.55 + (i + 1) * s * 0.275, s * 0.12);
    c.lineTo(s * 0.55, s * 0.5); c.lineTo(-s * 0.55, s * 0.5); c.closePath(); c.fill();
    c.fillStyle = t.bands[1]; c.globalAlpha = 0.8; c.fillRect(-s * 0.55, s * 0.34, s * 1.1, s * 0.16);
    c.restore();
}
function stkBolt(c, x, y, s) {
    c.save(); c.translate(x, y); c.rotate(0.1); c.lineJoin = 'round';
    c.fillStyle = '#ffd400'; c.strokeStyle = '#1a1a1a'; c.lineWidth = 7;
    c.beginPath();
    [[0.14, -0.55], [-0.30, 0.06], [-0.03, 0.06], [-0.16, 0.55], [0.32, -0.12], [0.04, -0.12], [0.24, -0.55]].forEach(([a, b], i) => i ? c.lineTo(a * s, b * s) : c.moveTo(a * s, b * s));
    c.closePath(); c.fill(); c.stroke(); c.restore();
}
function stkDaisy(c, x, y, s) { casDaisy(c, x, y, s * 0.66, '#ff9fb8', '#ffcf3f'); }
function stkPlanet(c, x, y, s, t) {
    c.save(); c.translate(x, y); c.rotate(-0.4);
    const g = c.createRadialGradient(-s * 0.1, -s * 0.12, 4, 0, 0, s * 0.34); g.addColorStop(0, '#ffd1f4'); g.addColorStop(1, '#7a5cff');
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 7; c.beginPath(); c.ellipse(0, 0, s * 0.62, s * 0.17, 0, Math.PI, Math.PI * 2); c.stroke();
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, s * 0.33, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(0, 0, s * 0.62, s * 0.17, 0, 0, Math.PI); c.stroke();
    c.restore();
    c.fillStyle = '#ffffff'; casSparkle(c, x + s * 0.5, y - s * 0.42, s * 0.12); c.fill();
}
function stkWindCloud(c, x, y, s, t) {
    c.save(); c.shadowColor = 'rgba(0,0,0,.2)'; c.shadowBlur = 6; c.shadowOffsetY = 3;
    c.fillStyle = '#ffffff'; casCloud(c, x, y - s * 0.14, s * 1.0); c.fill(); c.restore();
    c.strokeStyle = t.bands[0]; c.lineWidth = 6; c.lineCap = 'round';
    [[0.32, -0.55], [0.46, -0.30]].forEach(([dy, k]) => {
        c.beginPath(); c.moveTo(x - s * 0.5, y + s * dy); c.bezierCurveTo(x - s * 0.2, y + s * (dy - 0.1), x + s * 0.1, y + s * (dy + 0.1), x + s * 0.4, y + s * dy);
        c.arc(x + s * 0.4, y + s * dy - s * 0.07, s * 0.07, Math.PI / 2, -Math.PI * 1.1, true); c.stroke();
    });
}

// ─ Thèmes : mots-clés du TITRE → couleurs / motif / autocollant ─
const CAS_THEMES = {
    notes: {   // « Song I made about u »
        re: /song|music|melody|lyric|sing|track|album|\bmade\b/i,
        grad: ['#ffd84f', '#f7a41d', '#ee7f12'], deep: '#a34a00', motif: '#fff2b0',
        paper: '#fff8e1', ink: '#4a2600', bands: ['#e8590c', '#20b2aa', '#ff6fa8'], pat: patNotes, sticker: stkPencil
    },
    rain: {    // « Sad cause of her »
        re: /\bsad\b|cry|tear|rain|lonely|alone|miss(ing)?\b|blue|sorrow|grief|heartbreak/i,
        grad: ['#aab6f7', '#7384d9', '#4a5bb5'], deep: '#2c3a86', motif: '#e4e9ff',
        paper: '#eef1ff', ink: '#232d6b', bands: ['#3b4bb0', '#8da0f0', '#cdd6ff'], pat: patRain, sticker: stkCloud
    },
    night: {   // « Suicidal » : nuit, lune, cœur brisé
        re: /suicid|dead|death|\bdie\b|dark|night|moon|void|empty|hurt|pain|broken|goodbye|ghost/i,
        grad: ['#2c2468', '#16113d', '#0a0820'], deep: '#05040f', motif: '#d9d2ff',
        paper: '#dcd7ee', ink: '#1b1534', bands: ['#4b3b9a', '#8a7bd0', '#0e0b26'], pat: patNight, sticker: stkBroken
    },
    hearts: {  // « Obsessed wIth you »
        re: /obsess|love|heart|crush|yandere|adore|\bmine\b|\byou\b/i,
        grad: ['#ef3a73', '#b3124a', '#7d0a35'], deep: '#5d0724', motif: '#ffc4d6',
        paper: '#fff1f5', ink: '#5a0a26', bands: ['#ff4f81', '#ffb3c8', '#7d0a35'], pat: patHearts, sticker: stkHeart
    },
    film: {    // « Zephyr Edit » : vent + pellicule
        re: /edit|\bcut\b|clip|video|film|movie|amv|montage|trailer/i,
        grad: ['#3ad6c5', '#18a3a6', '#0d6f7c'], deep: '#064a53', motif: '#e2fffa',
        paper: '#effffb', ink: '#06424a', bands: ['#0b6e78', '#35d0c0', '#ffd166'], pat: patFilm, sticker: stkPlay
    },
    stars: {   // « Zephyr fan » : paillettes holographiques
        re: /\bfans?\b|star|idol|k-?pop|dance|cover|concert/i,
        grad: ['#c3a2ff', '#ff9ad8', '#ffb6a8'], deep: '#6a35c8', motif: '#ffffff',
        paper: '#fff5ff', ink: '#401c78', bands: ['#7a4dff', '#ff6ec7', '#7fe3ff'], pat: patStars, sticker: stkStar
    },
    wind: {    // autres « Zephyr » / ciel
        re: /zephyr|wind|breeze|\bair\b|sky|cloud/i,
        grad: ['#c4ecff', '#7cc6f2', '#4aa3dc'], deep: '#2a6fa3', motif: '#ffffff',
        paper: '#f2fbff', ink: '#0f3f63', bands: ['#2a8bd0', '#8fd6ff', '#ffffff'], pat: patWind, sticker: stkWindCloud
    },
    // ─ looks de secours (dossiers sans mot-clé connu) : choisis d'après le nom ─
    retro: {
        grad: ['#ffd23f', '#ffb703'], deep: '#c77700', motif: '#ffffff',
        paper: '#fffbe8', ink: '#3a2a00', bands: ['#1fb5a8', '#ff6fae', '#3a2a00'], pat: patRetro, sticker: stkSmile
    },
    waves: {
        grad: ['#5fcbf5', '#2a8fd6', '#1a5fae'], deep: '#124a8a', motif: '#d8f4ff',
        paper: '#effaff', ink: '#0c3b6b', bands: ['#0e5aa3', '#4cc9f0', '#ffe27a'], pat: patWaves, sticker: stkWaveSun
    },
    sunset: {
        grad: ['#5f3b9e', '#e0467c', '#ff9a5a', '#ffd27a'], deep: '#7a1f5c', motif: '#ffe0b0',
        paper: '#fff1e4', ink: '#5a1a46', bands: ['#d63a7a', '#ff9a3d', '#5f3b9e'], pat: patSunset, sticker: stkSun
    },
    checker: {
        grad: ['#222222', '#222222'], deep: '#000000', motif: '#ffffff',
        paper: '#fffbe6', ink: '#1a1a1a', bands: ['#e53935', '#1a1a1a', '#e53935'], pat: patChecker, sticker: stkBolt
    },
    flowers: {
        grad: ['#b7ecb2', '#6fcf8f', '#3fae73'], deep: '#23784a', motif: '#ffffff',
        paper: '#f6fff3', ink: '#1d5233', bands: ['#2f9a5e', '#ff9fb8', '#ffe27a'], pat: patFlowers, sticker: stkDaisy
    },
    galaxy: {
        grad: ['#3b2a8f', '#1a1160', '#080a2e'], deep: '#04051a', motif: '#ffffff',
        paper: '#e8eaff', ink: '#1a1650', bands: ['#6d5bff', '#37c8ff', '#ff6ed0'], pat: patGalaxy, sticker: stkPlanet
    }
};
const CAS_ORDER = ['notes', 'rain', 'night', 'hearts', 'film', 'stars', 'wind'];
const CAS_GENERIC = ['retro', 'waves', 'sunset', 'checker', 'flowers', 'galaxy'];
function casTheme(title) {
    const s = String(title || '');
    for (const id of CAS_ORDER) if (CAS_THEMES[id].re.test(s)) return Object.assign({ id }, CAS_THEMES[id]);
    const id = CAS_GENERIC[casHash(s) % CAS_GENERIC.length];
    return Object.assign({ id }, CAS_THEMES[id]);
}

// Ajuste le titre : 1 ligne si possible, sinon 2 lignes plus petites
function casFitTitle(c, title, fam, maxW) {
    const w1 = s => { c.font = '700 ' + s + 'px ' + fam; return c.measureText(title).width; };
    let s = 76; while (s > 46 && w1(s) > maxW) s -= 3;
    if (w1(s) <= maxW) return { lines: [title], size: s };
    const words = title.split(/\s+/);
    if (words.length > 1) {
        let best = null;
        for (let i = 1; i < words.length; i++) {
            const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
            const w2 = z => { c.font = '700 ' + z + 'px ' + fam; return Math.max(c.measureText(a).width, c.measureText(b).width); };
            let z = 42; while (z > 24 && w2(z) > maxW) z -= 2;
            if (!best || z > best.size) best = { lines: [a, b], size: z };
        }
        return best;
    }
    let z = 46; while (z > 16 && w1(z) > maxW) z -= 2;
    return { lines: [title], size: z };
}

// ─ Dessine UNE cassette dans le canvas cv (1024×648, coins transparents) ─
function drawCassetteArt(cv, title, info) {
    title = String(title || '');
    const t = casTheme(title), W = CAS_W, H = CAS_H;
    cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    const R = casRng(casHash(title) + 1);
    c.clearRect(0, 0, W, H);

    // Coque en plastique + motif du thème
    c.save();
    casRR(c, 5, 5, W - 10, H - 10, 44); c.clip();
    const g = c.createLinearGradient(0, 0, W * 0.45, H);
    t.grad.forEach((col, i) => g.addColorStop(t.grad.length > 1 ? i / (t.grad.length - 1) : 0, col));
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.save(); t.pat(c, W, H, R, t); c.restore();
    const gl = c.createLinearGradient(0, 0, W * 0.7, H * 0.7);
    gl.addColorStop(0, 'rgba(255,255,255,.24)'); gl.addColorStop(0.5, 'rgba(255,255,255,.04)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gl; c.fillRect(0, 0, W, H);
    c.restore();

    // Bas de la cassette (trapèze percé de trous)
    c.save();
    c.beginPath(); c.moveTo(222, 424); c.lineTo(802, 424); c.lineTo(754, H - 30); c.lineTo(270, H - 30); c.closePath();
    c.fillStyle = 'rgba(8,8,14,.58)'; c.fill();
    c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,.30)'; c.stroke();
    [[352, 548, 25], [672, 548, 25], [452, 596, 9], [572, 596, 9]].forEach(([x, y, r]) => {
        c.fillStyle = '#0b0b10'; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 3; c.stroke();
    });
    c.fillStyle = '#0b0b10'; casRR(c, 478, 520, 68, 28, 9); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = 2; c.stroke();
    c.restore();

    // Étiquette de papier
    const LX = 96, LY = 64, LW = W - 192, LH = 328;
    c.save(); c.shadowColor = 'rgba(0,0,0,.38)'; c.shadowBlur = 18; c.shadowOffsetY = 6;
    c.fillStyle = t.paper; casRR(c, LX, LY, LW, LH, 26); c.fill(); c.restore();
    c.save(); casRR(c, LX, LY, LW, LH, 26); c.clip();
    c.globalAlpha = 0.05; c.fillStyle = t.ink;                                      // fibres du papier
    for (let i = 0; i < 70; i++) c.fillRect(LX + R() * LW, LY + R() * LH, 20 + R() * 60, 1 + R() * 1.5);
    c.globalAlpha = 1;
    c.fillStyle = t.bands[0]; c.fillRect(LX, LY, LW, 48);                           // bandes rétro
    c.fillStyle = t.bands[1]; c.fillRect(LX, LY + 56, LW, 14);
    c.fillStyle = t.bands[2]; c.fillRect(LX, LY + 76, LW, 8);
    c.fillStyle = 'rgba(255,255,255,.96)'; c.textBaseline = 'middle';
    c.font = '700 24px "Arial Black","Segoe UI",Arial,sans-serif';
    c.textAlign = 'left'; c.fillText('SIDE A', LX + 28, LY + 25);
    c.textAlign = 'center'; c.fillText('M I X T A P E', W / 2, LY + 25);
    c.textAlign = 'right'; c.fillText('C-60', LX + LW - 28, LY + 25);

    // Titre écrit « au stylo »
    const fam = '"Segoe Print","Bradley Hand","Comic Sans MS","Marker Felt",cursive';
    const fit = casFitTitle(c, title, fam, 740);
    c.save(); c.translate(W / 2, fit.lines.length > 1 ? 193 : 184); c.rotate(-0.010);
    c.fillStyle = t.ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 ' + fit.size + 'px ' + fam;
    const lh = fit.size * 1.08, y0 = -(fit.lines.length - 1) * lh / 2;
    fit.lines.forEach((ln, i) => c.fillText(ln, 0, y0 + i * lh));
    c.restore();
    if (fit.lines.length === 1) {                                                   // soulignement ondulé
        const uy = 227;
        c.strokeStyle = t.bands[1]; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath();
        let ux = W / 2 - 200; c.moveTo(ux, uy);
        for (let i = 0; i < 10; i++) { c.quadraticCurveTo(ux + 20, uy + (i % 2 ? 9 : -9), ux + 40, uy); ux += 40; }
        c.stroke();
    }
    c.globalAlpha = 0.7; c.fillStyle = t.ink; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '600 24px "Courier New",Courier,monospace';
    c.fillText(info ? ('side A  •  ' + info + ' video' + (info > 1 ? 's' : '')) : 'side A', W / 2, 251);
    c.globalAlpha = 1;
    c.restore();

    // Fenêtre + bobines
    const WX = 262, WY = 268, WW = 500, WH = 116;
    c.fillStyle = '#17171c'; casRR(c, WX, WY, WW, WH, 58); c.fill();
    c.save(); casRR(c, WX, WY, WW, WH, 58); c.clip();
    c.strokeStyle = '#2b1e17'; c.lineWidth = 6; c.beginPath(); c.moveTo(340, 324 + 49); c.lineTo(684, 324 + 38); c.stroke();
    casReel(c, 340, 324, 50); casReel(c, 684, 324, 40);
    const wg = c.createLinearGradient(0, WY, 0, WY + WH);
    wg.addColorStop(0, 'rgba(255,255,255,.20)'); wg.addColorStop(0.5, 'rgba(255,255,255,.03)'); wg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = wg; c.fillRect(WX, WY, WW, WH);
    c.restore();
    c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 4; casRR(c, WX, WY, WW, WH, 58); c.stroke();

    // Pastille « A » + autocollant du thème
    c.fillStyle = t.bands[0]; c.beginPath(); c.arc(179, 326, 40, 0, Math.PI * 2); c.fill();
    c.lineWidth = 4; c.strokeStyle = '#ffffff'; c.stroke();
    c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 48px "Arial Black",Arial,sans-serif'; c.fillText('A', 179, 329);
    c.save(); c.beginPath(); casRR(c, 770, 270, 150, 116, 18); c.clip();
    t.sticker(c, 845, 328, 98, t); c.restore();
    c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 2; casRR(c, LX, LY, LW, LH, 26); c.stroke();

    // Vis
    [[52, 38], [W - 52, 38], [52, H - 38], [W - 52, H - 38]].forEach(([x, y]) => {
        c.fillStyle = '#d9dae0'; c.beginPath(); c.arc(x, y, 15, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#6d6e7a'; c.lineWidth = 3; c.stroke();
        c.beginPath(); c.moveTo(x - 8, y - 5); c.lineTo(x + 8, y + 5); c.moveTo(x - 5, y + 8); c.lineTo(x + 5, y - 8); c.stroke();
    });

    // Liseré + éclat du plastique
    c.lineWidth = 5; c.strokeStyle = 'rgba(0,0,0,.45)'; casRR(c, 5, 5, W - 10, H - 10, 44); c.stroke();
    c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,.38)'; casRR(c, 12, 12, W - 24, H - 24, 38); c.stroke();
}

export function buildTV(scene, o) {
    const camera = o.camera;
    const canvas = o.canvas;

    // Mémoire de la télé : UNE clé « zephyr-memory-house.tv » déclarée dans save-data.js (KEYS.houseTv).
    // save-data.js la redirige tout seul vers le bon profil (joueur / admin) et, pour l'admin, l'envoie au cloud.
    const TV_MEM_KEY = 'zephyr-memory-house.tv';
    let lastTVMem = null;
    function readTVMem() {
        try {
            const raw = localStorage.getItem(TV_MEM_KEY);
            const o = raw ? JSON.parse(raw) : null;
            if (o && typeof o === 'object') { lastTVMem = JSON.stringify(o); return o; }
        } catch (e) {}
        return null;
    }
    function writeTVMem(obj) {
        const str = JSON.stringify(obj);
        if (str === lastTVMem) return;          // rien n'a changé : on n'écrit pas (pas d'envoi cloud pour rien)
        lastTVMem = str;
        try { localStorage.setItem(TV_MEM_KEY, str); } catch (e) {}
    }
    const tvInitial = readTVMem();              // état de la dernière partie (null = première partie)

    // ─── TÉLÉVISION ──────────────────────────────────────────────
    function createIconTexture(kind) {
        const c = document.createElement('canvas');
        c.width = 64; c.height = 64;
        const x = c.getContext('2d');
        x.clearRect(0, 0, 64, 64);
        x.strokeStyle = '#ffffff';
        x.lineWidth = 8;
        x.lineCap = 'round';
        x.beginPath();
        if (kind === 'power') {                 // ⏻ : cercle ouvert en haut + trait vertical
            x.arc(32, 35, 17, -Math.PI / 2 + 0.7, -Math.PI / 2 - 0.7 + Math.PI * 2);
            x.moveTo(32, 9); x.lineTo(32, 30);
        } else {                                // + (vidéo suivante) / − (vidéo précédente)
            x.moveTo(14, 32); x.lineTo(50, 32);
            if (kind === 'plus') { x.moveTo(32, 14); x.lineTo(32, 50); }
        }
        x.stroke();
        return new THREE.CanvasTexture(c);
    }

    // Vidéos de la télé : chaque sous-dossier de /videos = une disquette.
    // Liste lue dynamiquement via videos.php (rien à écrire à la main). Disquette par défaut : Zeph.
    // Lecture ALÉATOIRE sans répétition : on tire dans un « sac » mélangé, et on ne rejoue une vidéo
    // que quand toutes celles de la disquette ont été vues.
    const TVTapes = {
        cassettes: [],
        current: null,
        bags: {},      // nom de disquette → { queue: [fichiers], last: dernier fichier joué }
        refresh() {
            const getJson = url => fetch(url + '?t=' + Date.now())
                .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
            // En ligne il n'y a pas de PHP (le serveur renvoie le texte de videos.php) : on lit alors assets-manifest.json,
            // déjà tenu à jour avec le reste du jeu, et on en déduit les disquettes (dossiers de videos/) et leurs vidéos.
            const fromManifest = () => getJson(ROOT_DIR + 'assets-manifest.json').then(m => {
                const isVid = /\.(mp4|webm|ogv|mov|m4v)$/i, by = {}, loose = [];
                ((m && m.files) || []).forEach(f => {
                    const p = underHome((f && f.path) || '');
                    if (!/^videos\//i.test(p) || !isVid.test(p)) return;
                    const parts = p.split('/');
                    if (parts.length === 2) loose.push(parts[1]);
                    else if (parts.length === 3) (by[parts[1]] = by[parts[1]] || []).push(parts[2]);
                });
                const cmp = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });
                const out = Object.keys(by).sort(cmp).map(n => ({ name: n, videos: by[n].sort(cmp) }));
                if (loose.length) out.push({ name: '(vrac)', videos: loose.sort(cmp), root: true });
                return { cassettes: out };
            });
            return getJson(HOME_DIR + 'videos.php')
                .catch(fromManifest)
                .then(data => {
                    this.cassettes = (data && data.cassettes) || [];
                    if (!this.cassettes.length) console.warn('[TV] aucune disquette trouvée dans /videos');
                    if (!this.current) {
                        const saved = (tvInitial && typeof tvInitial.disk === 'string') ? tvInitial.disk : null;
                        const pick = [saved, 'Zeph'].find(n => n && this.find(n));
                        this.current = pick || (this.cassettes[0] && this.cassettes[0].name) || null;
                    }
                })
                .catch(err => console.error('[TV] liste des vidéos illisible (ni videos.php ni assets-manifest.json)', err));
        },
        find(name) { return this.cassettes.find(c => c.name === name); },
        names() { return this.cassettes.map(c => c.name); },
        select(name) {
            this.current = name;
        },
        fillBag(c) {
            const bag = this.bags[c.name] || (this.bags[c.name] = { queue: [], last: null });
            // on enlève ce qui n'existe plus ; les nouvelles vidéos s'ajoutent au sac
            bag.queue = bag.queue.filter(f => c.videos.includes(f));
            if (!bag.queue.length) {
                const q = c.videos.slice();
                for (let i = q.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    const tmp = q[i]; q[i] = q[j]; q[j] = tmp;
                }
                // pas deux fois la même d'affilée quand le sac se vide
                if (q.length > 1 && q[0] === bag.last) { const tmp = q[0]; q[0] = q[q.length - 1]; q[q.length - 1] = tmp; }
                bag.queue = q;
            }
            return bag;
        },
        pathOf(c, file) {
            const base = HOME_DIR + (c.root ? 'videos/' : 'videos/' + encodeURIComponent(c.name) + '/');
            return base + encodeURIComponent(file);
        },
        // la prochaine vidéo, SANS la consommer (pour la précharger)
        peekPath() {
            const c = this.find(this.current);
            if (!c || !c.videos.length) return null;
            return this.pathOf(c, this.fillBag(c).queue[0]);
        },
        nextPath() {
            const c = this.find(this.current);
            if (!c || !c.videos.length) return null;
            const bag = this.fillBag(c);
            const file = bag.queue.shift();
            bag.last = file;
            return this.pathOf(c, file);
        }
    };
    window.TVTapes = TVTapes;
    let tapesReady = null;
    function ensureTVTapes() {
        if (!tapesReady) tapesReady = TVTapes.refresh();
        return tapesReady.then(() => TVTapes);
    }

    function getNextVideoPath() {
        return ensureTVTapes().then(t => {
            const path = t.nextPath();
            if (!path) throw new Error('aucune vidéo sur la disquette');
            return path;
        });
    }

    function createVintageTV() {
        const group = new THREE.Group();
        // Le poste est surélevé : le lecteur de disquettes prend la place sous la télé (sans toucher l'étagère du bas)
        const top = new THREE.Group();
        top.position.y = 0.11;
        group.add(top);
        const shelfMat = new THREE.MeshLambertMaterial({ color: 0x2a1a0a });
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 1.0), shelfMat);
        shelf.position.set(0, 0.30, 0);
        shelf.castShadow = true;
        shelf.receiveShadow = true;
        group.add(shelf);

        const legMat = new THREE.MeshLambertMaterial({ color: 0x666666 });
        const legPositions = [
            [-0.75, 0.15, -0.40],
            [0.75, 0.15, -0.40],
            [-0.75, 0.15, 0.40],
            [0.75, 0.15, 0.40]
        ];
        legPositions.forEach(pos => {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.30, 6), legMat);
            leg.position.set(pos[0], pos[1], pos[2]);
            leg.castShadow = true;
            group.add(leg);
        });



        const bodyMat = new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.7, roughness: 0.3 });
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 0.7), bodyMat);
        body.position.set(0, 0.90, 0);
        body.castShadow = true;
        body.receiveShadow = true;
        top.add(body);

        const screenWidth = 1.05,
            screenHeight = 0.68;
        const blackMat = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide });
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(screenWidth, screenHeight), blackMat);
        screen.position.set(0, 0.90, 0.39);
        top.add(screen);

        // ════════════════════════════════════════════════════════════════════════════════════════
        //  VIDÉO DE LA TÉLÉ : POURQUOI ELLE SE COUPAIT, ET CE QUI LA PROTÈGE  (NE PAS « SIMPLIFIER »)
        //  Symptôme : la vidéo se figeait, sautait à une autre ou repartait du début (surtout au démarrage, et en ligne).
        //  Causes probables, trouvées en lisant le code (pas reproduites à la main). CHACUNE est traitée plus bas :
        //  si tu en retires une, le bug peut revenir.
        //   1. SON. Un AudioContext créé SANS geste du joueur démarre « suspended ». Y brancher la vidéo
        //      (createMediaElementSource) avant qu'il tourne peut figer la vidéo (le son pilote l'horloge de lecture).
        //      -> attachAudioGraph() ne branche le graphe WebAudio QUE quand le contexte est « running ».
        //         Avant, la télé utilise le volume simple de la vidéo (même rendu, sans le filtre « étouffé »).
        //   2. GARDIEN (setInterval « lecture figée »). Il confondait « page occupée » et « vidéo cassée » (écran de chargement,
        //      onglet masqué, son suspendu) et rechargeait ou remplaçait une vidéo saine.
        //      -> il ne contrôle plus dans ces cas ; ensuite il essaie un coup de pouce (nudge), puis un rechargement au même
        //         endroit (retryHere), et seulement après la vidéo suivante (skipBroken). stallInfo() écrit l'état exact dans la console.
        //   3. FICHIERS. Les mp4 YouTube sont souvent en VP9/AV1 (lourds à décoder) ou avec l'index en fin de fichier (démarrage lent).
        //      -> convertir en H.264 + AAC, 720p max, « faststart » : script convertir-videos.ps1. Plus léger sur XAMPP ET en ligne.
        //  Ne remplace pas ce système par un simple video.src = ... ; video.play() : c'est ce qui coupait avant.
        // ════════════════════════════════════════════════════════════════════════════════════════
        const video = document.createElement('video');
        video.loop = false;
        video.muted = false;
        video.playsInline = true;
        video.crossOrigin = "anonymous";
        video.preload = "metadata";   // la télé est éteinte au départ : on ne télécharge rien avant de l'allumer

        let history = [];
        let historyIndex = -1;

        // ── Lecture simple et robuste ──
        //    Avant : la vidéo suivante était téléchargée ENTIÈRE en mémoire (blob) pendant que l'actuelle jouait.
        //    Ça pouvait saccader la lecture, saturer la mémoire et mélanger les vidéos. Le navigateur a déjà son
        //    propre cache (et les mp4 sont en "faststart"), donc on lit directement le fichier. ──
        let loadToken = 0;      // un chargement plus récent annule les précédents (évite les mélanges de vidéos)
        let failStreak = 0;     // vidéos illisibles d'affilée (sécurité anti-boucle)
        let stuck = 0;          // contrôles consécutifs où la vidéo n'avance pas
        let reloads = 0;        // relances déjà tentées pour la vidéo en cours
        let lastT = -1;

        function cancelLoads() { loadToken++; }

        function setSource(path) {
            stuck = 0; reloads = 0; lastT = -1;
            video.src = path;
            video.load();
            if (window._isOn && window._tvHasDisk) {        // pas de son sans disquette dans le lecteur
                video.preload = 'auto';
                video.play().catch(() => {});
            }
        }

        function loadVideoAndAddToHistory(videoPath) {
            if (historyIndex < history.length - 1) {
                history = history.slice(0, historyIndex + 1);
            }
            history.push(videoPath);
            historyIndex = history.length - 1;
            setSource(videoPath);
        }

        function loadRandomVideo() {
            const my = ++loadToken;
            getNextVideoPath()
                .then(videoPath => {
                    if (my !== loadToken) return;           // un chargement plus récent a pris le relais
                    loadVideoAndAddToHistory(videoPath);
                })
                .catch(err => {
                    console.error('❌ Aucune vidéo disponible pour la télé', err);
                });
        }

        function nextVideo() {
            if (!window._tvHasDisk) return;
            failStreak = 0;
            loadRandomVideo();
        }

        function prevVideo() {
            if (!window._tvHasDisk) return;
            cancelLoads();
            if (historyIndex <= 0) {                // pas de vidéo précédente : on relance celle en cours
                try { video.currentTime = 0; if (window._isOn) video.play().catch(() => {}); } catch (e) {}
                return;
            }
            historyIndex--;
            setSource(history[historyIndex]);
        }

        // ── Anti-bug : une vidéo cassée ou figée ne bloque plus jamais la télé ──
        function skipBroken(why) {
            if (!window._isOn || !window._tvHasDisk) return;
            failStreak++;
            console.warn('[TV] vidéo ignorée (' + why + ') :', video.currentSrc || video.src);
            if (failStreak > 5) {                   // évite une boucle infinie (serveur coupé, dossier vide...)
                console.error('[TV] trop d\'erreurs d\'affilée : lecture automatique arrêtée (bouton suivant pour réessayer)');
                return;
            }
            loadRandomVideo();
        }

        video.addEventListener('error', function () {
            if (video.getAttribute('src')) skipBroken('erreur de lecture');
        });
        video.addEventListener('playing', function () { failStreak = 0; stuck = 0; });

        function retryHere() {
            const t = video.currentTime;
            console.warn('[TV] lecture figée, nouvelle tentative à', t.toFixed(1), 's');
            const src = video.src;
            video.addEventListener('loadedmetadata', function once() {
                video.removeEventListener('loadedmetadata', once);
                if (video.src !== src) return;          // on a changé de vidéo entre-temps
                try { video.currentTime = t; } catch (e) {}
                video.play().catch(() => {});
            });
            video.load();
        }

        // Petit coup de pouce avant de recharger : un décodeur qui s'endort repart souvent avec un tout petit saut en avant
        function nudge() {
            console.warn('[TV] coup de pouce à', video.currentTime.toFixed(1), 's');
            try { video.currentTime = video.currentTime + 0.1; } catch (e) {}
            video.play().catch(() => {});
        }

        // Écrit dans la console POURQUOI la vidéo est figée (état du lecteur, tampon, son, fichier)
        function stallInfo() {
            let buf = '0';
            try { const b = video.buffered; if (b.length) buf = b.end(b.length - 1).toFixed(1); } catch (e) {}
            return 'etat=' + video.readyState + ' reseau=' + video.networkState + ' temps=' + video.currentTime.toFixed(1) +
                ' tampon=' + buf + ' son=' + (actx ? actx.state : 'simple') + ' fichier=' + (video.currentSrc || video.src);
        }

        // GARDIEN : toutes les 2 s, si la vidéo "joue" mais n'avance plus -> coup de pouce, puis rechargement au même endroit,
        // puis vidéo suivante. NE CONTRÔLE PAS quand la page est occupée (écran de chargement, onglet masqué, son suspendu) :
        // la vidéo y est figée sans être cassée, et la recharger la COUPERAIT. (Voir le bloc « VIDÉO DE LA TÉLÉ » plus haut.)
        setInterval(function () {
            const pageBusy = document.hidden ||
                (window.BTLoad && window.BTLoad.active && window.BTLoad.active()) ||
                (actx && graphReady && actx.state !== 'running');
            if (pageBusy || !window._isOn || !window._tvHasDisk || !video.getAttribute('src') ||
                video.ended) {
                stuck = 0; lastT = video.currentTime; return;
            }
            if (Math.abs(video.currentTime - lastT) > 0.05) {   // ça avance : tout va bien
                stuck = 0; lastT = video.currentTime; return;
            }
            // En pause alors que les données sont là (lecture refusée ou interrompue) : on relance, sans changer de vidéo.
            if (video.paused && !video.seeking && video.readyState >= 3) {
                stuck = 0;
                video.play().catch(() => {});
                return;
            }
            // Un chargement ou un saut bloqué par le réseau compte aussi comme « figé ».
            const limit = video.readyState < 3 ? 6 : 3;          // ~12 s si ça charge, ~6 s sinon
            if (++stuck >= limit) {
                stuck = 0;
                console.warn('[TV] lecture figée : ' + stallInfo());
                if (reloads === 0) { reloads++; nudge(); }
                else if (reloads === 1) { reloads++; retryHere(); }
                else skipBroken('lecture figée');
            }
        }, 2000);

        loadRandomVideo();

        video.addEventListener('ended', function() {
            loadRandomVideo();
        });

        // ── La télé est ÉTEINTE au départ : rien ne joue tant qu'on ne l'allume pas ──
        window._isOn = false;
        window._tvHasDisk = false;
        video.pause();

        // ── Mémoire : la télé retrouve l'état de la dernière partie (allumée/éteinte, volume, disquette dans le lecteur).
        //    Première partie (rien de sauvegardé) : télé ÉTEINTE, disquette Zeph dans le lecteur. ──
        const initialState = tvInitial;
        let volumeSetting = (initialState && initialState.volume > 0) ? initialState.volume : 0.6;
        let savedDiskName;        // undefined = jamais choisi (1re partie) ; null = éjectée ; sinon nom de la disquette insérée
        let stateReady = false;   // on ne sauvegarde qu'une fois l'état restauré (sinon on écraserait la mémoire)

        const videoTexture = new THREE.VideoTexture(video);
        videoTexture.minFilter = THREE.LinearFilter;
        videoTexture.magFilter = THREE.LinearFilter;
        window._videoTexture = videoTexture;
        const videoMaterial = new THREE.MeshBasicMaterial({ map: videoTexture, side: THREE.DoubleSide });

        function saveTVState() {
            if (!stateReady) return;
            writeTVMem({
                isOn: !!window._isOn,
                volume: volumeSetting,
                disk: savedDiskName
            });
        }

        // ── Son réaliste : WebAudio (volume + filtre "étouffé" selon l'endroit où on se trouve) ──
        // SON — NE PAS brancher la vidéo sur un AudioContext « suspended » : la vidéo se fige (voir le bloc « VIDÉO DE LA TÉLÉ »).
        // Tant que le contexte ne tourne pas (pas encore de clic / touche), gainNode reste null et audioUpdate() règle video.volume.
        let actx = null, lpNode = null, gainNode = null, graphReady = false;
        function attachAudioGraph() {
            if (graphReady || !actx || actx.state !== 'running') return;
            try {
                const src = actx.createMediaElementSource(video);   // ne peut être fait qu'UNE fois par élément vidéo
                lpNode = actx.createBiquadFilter();
                lpNode.type = 'lowpass';
                lpNode.frequency.value = 20000;
                gainNode = actx.createGain();
                gainNode.gain.value = 0;
                src.connect(lpNode);
                lpNode.connect(gainNode);
                gainNode.connect(actx.destination);
                video.volume = 1;
                graphReady = true;
            } catch (e) {
                console.warn('[TV] WebAudio indisponible, volume simple utilisé.', e);
                lpNode = null; gainNode = null;
            }
        }
        function initAudioGraph() {
            try {
                if (!actx) {
                    const AC = window.AudioContext || window.webkitAudioContext;
                    actx = new AC();
                    actx.onstatechange = attachAudioGraph;           // dès qu'il passe à « running » (après un geste), on branche
                }
                if (actx.state === 'suspended') actx.resume().catch(() => {});
                attachAudioGraph();
            } catch (e) {
                console.warn('[TV] WebAudio indisponible, volume simple utilisé.', e);
                actx = null; lpNode = null; gainNode = null;
            }
        }

        let curGain = 0, curCut = 20000;
        video.volume = 0;
        function audioUpdate(dt, targetGain, targetCut) {
            if (!window._isOn) targetGain = 0;
            const k = Math.min(1, dt * 5);
            curGain += (targetGain - curGain) * k;
            curCut += (targetCut - curCut) * k;
            if (gainNode) {
                gainNode.gain.value = curGain * volumeSetting;
                lpNode.frequency.value = curCut;
            } else {
                video.volume = Math.max(0, Math.min(1, curGain * volumeSetting));
            }
        }

        // Écran : la vidéo ne s'affiche que si la télé est allumée ET qu'une disquette est dans le lecteur
        function applyScreen() {
            if (window._isOn && window._tvHasDisk) {
                screen.material = videoMaterial;
                video.preload = 'auto';
                if (video.src) video.play().catch(err => {
                    if (!err || err.name !== 'AbortError') console.warn('[TV] lecture impossible :', err);
                });
            } else {
                video.pause();
                screen.material = blackMat;
            }
            screen.material.needsUpdate = true;
        }

        function setPower(on) {
            window._isOn = !!on;
            if (on) {
                initAudioGraph();
                if (actx && actx.state === 'suspended') actx.resume();
                if (window._tvRefreshDisks) window._tvRefreshDisks();
            }
            applyScreen();
            saveTVState();
        }

        video.addEventListener('error', function(e) {
            console.error('❌ Erreur vidéo :', video.src, e);
        });

        const frameMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.75, 0.04), frameMat);
        frame.position.set(0, 0.90, 0.35);
        top.add(frame);

        const knobMat = new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 0.5, roughness: 0.4 });
        const knobConfigs = [
            { x: -0.4, symbol: 'power', action: 'power' },
            { x: 0, symbol: 'plus', action: 'next' },
            { x: 0.4, symbol: 'minus', action: 'prev' }
        ];
        const knobMeshes = [];
        knobConfigs.forEach((cfg) => {
            const mat = knobMat.clone();
            const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.10, 8), mat);
            knob.rotation.x = Math.PI / 2;
            knob.position.set(cfg.x, 0.47, 0.42);
            knob.castShadow = true;
            top.add(knob);
            knobMeshes.push(knob);
            knob.userData.action = cfg.action;
            const iconTex = createIconTexture(cfg.symbol);
            const iconMat = new THREE.MeshBasicMaterial({
                map: iconTex,
                transparent: true,
                side: THREE.DoubleSide,
                depthTest: true,
                depthWrite: false
            });
            const icon = new THREE.Mesh(new THREE.PlaneGeometry(0.10, 0.10), iconMat);
            // enfant du bouton : suit son enfoncement ; le cylindre est couché, sa face avant = +y local
            icon.rotation.x = -Math.PI / 2;
            icon.position.set(0, 0.052, 0);
            knob.add(icon);
        });
        const antMat = new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.8, roughness: 0.2 });
        const start1 = new THREE.Vector3(-0.30, 1.35, 0.1);
        const end1 = new THREE.Vector3(-0.40, 2.05, 0.15);
        const mid1 = new THREE.Vector3().addVectors(start1, end1).multiplyScalar(0.5);
        const dir1 = new THREE.Vector3().subVectors(end1, start1);
        const len1 = dir1.length();
        dir1.normalize();
        const ant1 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len1, 4), antMat);
        ant1.position.copy(mid1);
        ant1.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir1);
        top.add(ant1);
        const ballMat = new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.8, roughness: 0.2 });
        const ball1 = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), ballMat);
        ball1.position.copy(end1);
        top.add(ball1);
        const start2 = new THREE.Vector3(0.30, 1.35, 0.1);
        const end2 = new THREE.Vector3(0.40, 2.05, 0.15);
        const mid2 = new THREE.Vector3().addVectors(start2, end2).multiplyScalar(0.5);
        const dir2 = new THREE.Vector3().subVectors(end2, start2);
        const len2 = dir2.length();
        dir2.normalize();
        const ant2 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len2, 4), antMat);
        ant2.position.copy(mid2);
        ant2.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir2);
        top.add(ant2);
        const ball2 = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), ballMat);
        ball2.position.copy(end2);
        top.add(ball2);

        group.position.set(-7, 0.0, 7.2);
        group.rotation.y = +Math.PI / 1.2;
        scene.add(group);

        window._knobMeshes = knobMeshes;
        window._screen = screen;
        window._video = video;
        window._blackMat = blackMat;
        window._tvSetPower = setPower;
        window._tvSave = saveTVState;
        window._tvAudioUpdate = audioUpdate;
        window._tvPosition = group.position.clone();

        function highlightKnob(knob) {
            if (knob) {
                knob.material.color.setHex(0xcccccc);
                knob.material.emissive = new THREE.Color(0xffffaa);
                knob.material.emissiveIntensity = 0.2;
            }
        }

        function unhighlightKnob(knob) {
            if (knob) {
                knob.material.color.setHex(0x888888);
                knob.material.emissive = new THREE.Color(0x000000);
                knob.material.emissiveIntensity = 0;
            }
        }

        function animateKnobPress(knob, callback) {
            const originalY = knob.position.y;
            const targetY = originalY - 0.02;
            const duration = 150;
            const startTime = performance.now();

            function press(time) {
                const elapsed = time - startTime;
                const progress = Math.min(elapsed / duration, 1);
                const eased = 1 - Math.pow(1 - progress, 3);
                const currentY = originalY + (targetY - originalY) * eased;
                knob.position.y = currentY;
                if (progress < 1) {
                    requestAnimationFrame(press);
                } else {
                    const upStart = performance.now();
                    function up(time2) {
                        const elapsed2 = time2 - upStart;
                        const progress2 = Math.min(elapsed2 / duration, 1);
                        const eased2 = 1 - Math.pow(1 - progress2, 3);
                        const currentY2 = targetY + (originalY - targetY) * eased2;
                        knob.position.y = currentY2;
                        if (progress2 < 1) {
                            requestAnimationFrame(up);
                        } else {
                            knob.position.y = originalY;
                            if (callback) callback();
                        }
                    }
                    requestAnimationFrame(up);
                }
            }
            requestAnimationFrame(press);
        }

        window._highlightKnob = highlightKnob;
        window._unhighlightKnob = unhighlightKnob;
        window._animateKnobPress = animateKnobPress;
        window._nextVideo = nextVideo;
        window._prevVideo = prevVideo;

        // ── LECTEUR DE DISQUETTES (sous la télé) + ÉTAGÈRE À DISQUETTES ──
        // Chaque dossier de /videos = une disquette 3,5" rangée dans l'étagère. Survol = on lit le nom du dossier.
        // Clic sur une disquette = elle glisse dans le lecteur et la télé joue ses vidéos (au hasard).
        // Clic sur la disquette insérée ou sur le bouton du lecteur = éjection.
        (function buildFloppySystem() {
            const DRIVE = { x: 0, y: 0.45, zFront: 0.32, fx: -0.10 };   // lecteur 0,9 × 0,22 × 0,5 posé sur l'étagère (dessus à 0,56)
            // Étagère murale : accrochée au mur du fond (z = 8), à gauche de la télé.
            const shelfFrame = new THREE.Object3D();
            group.add(shelfFrame);
            group.updateMatrixWorld(true);
            shelfFrame.position.copy(group.worldToLocal(new THREE.Vector3(-5.0, 1.25, 7.985)));
            shelfFrame.rotation.y = Math.PI - group.rotation.y;     // fait face à la pièce (-z monde)
            shelfFrame.updateMatrix();
            const CW = 0.25, CH = 0.158, CT = 0.026;     // cassette : largeur, hauteur, épaisseur (m)
            const flatQuat = new THREE.Quaternion();
            const boxQuat = shelfFrame.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, Math.PI, 0, 'YXZ')));
            const insertedPos = new THREE.Vector3(DRIVE.fx, DRIVE.y, DRIVE.zFront - CH / 2 + 0.05);
            const frontPos = new THREE.Vector3(DRIVE.fx, DRIVE.y, DRIVE.zFront + 0.28);
            const readyPos = new THREE.Vector3(DRIVE.fx, DRIVE.y + 0.16, DRIVE.zFront + 0.32);

            function textTex(w, h, bg, fg, font, text, y) {
                const c = document.createElement('canvas');
                c.width = w; c.height = h;
                const x = c.getContext('2d');
                x.fillStyle = bg; x.fillRect(0, 0, w, h);
                x.fillStyle = fg; x.font = font;
                x.textAlign = 'center'; x.textBaseline = 'middle';
                x.fillText(text, w / 2, y);
                return new THREE.CanvasTexture(c);
            }

            // ─ Lecteur ─
            const drive = new THREE.Group();
            const dBody = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.22, 0.50), new THREE.MeshLambertMaterial({ color: 0xd2c6ac }));
            dBody.position.set(DRIVE.x, DRIVE.y, DRIVE.zFront - 0.25);
            dBody.castShadow = true; dBody.receiveShadow = true;
            drive.add(dBody);
            const dPanel = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.17, 0.01), new THREE.MeshLambertMaterial({ color: 0xbfb398 }));
            dPanel.position.set(DRIVE.x, DRIVE.y, DRIVE.zFront + 0.002);
            drive.add(dPanel);
            const dSlot = new THREE.Mesh(new THREE.BoxGeometry(0.285, 0.044, 0.012), new THREE.MeshBasicMaterial({ color: 0x050505 }));
            dSlot.position.set(DRIVE.fx, DRIVE.y, DRIVE.zFront + 0.009);
            drive.add(dSlot);
            const ledMat = new THREE.MeshBasicMaterial({ color: 0x550000 });
            const led = new THREE.Mesh(new THREE.CircleGeometry(0.012, 12), ledMat);
            led.position.set(DRIVE.x + 0.30, DRIVE.y + 0.055, DRIVE.zFront + 0.0085);
            drive.add(led);
            const ejectBtn = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.035, 0.02), new THREE.MeshLambertMaterial({ color: 0x6d6d6d }));
            ejectBtn.position.set(DRIVE.x + 0.30, DRIVE.y - 0.01, DRIVE.zFront + 0.015);
            ejectBtn.userData.eject = true;
            drive.add(ejectBtn);
            // Étiquette du lecteur : affiche le nom de la disquette insérée (lisible aussi sur téléphone)
            const dlCanvas = document.createElement('canvas');
            dlCanvas.width = 460; dlCanvas.height = 50;
            const dlTex = new THREE.CanvasTexture(dlCanvas);
            function drawDriveLabel(name) {
                const x = dlCanvas.getContext('2d');
                x.fillStyle = '#bfb398'; x.fillRect(0, 0, 460, 50);
                x.fillStyle = '#4a3f2e';
                x.textAlign = 'left'; x.textBaseline = 'middle';
                let txt = name ? '▶ ' + name : 'CASSETTE  — empty —';
                let size = 30;
                do { x.font = 'bold ' + size + 'px "Courier New", monospace'; size -= 2; } while (x.measureText(txt).width > 440 && size > 12);
                x.fillText(txt, 10, 27);
                dlTex.needsUpdate = true;
            }
            drawDriveLabel(null);
            const dLabel = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.05), new THREE.MeshBasicMaterial({ map: dlTex }));
            dLabel.position.set(DRIVE.x - 0.17, DRIVE.y - 0.065, DRIVE.zFront + 0.0085);
            drive.add(dLabel);
            for (let i = 0; i < 3; i++) {
                const v = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.006, 0.004), new THREE.MeshBasicMaterial({ color: 0x6b6050 }));
                v.position.set(DRIVE.x + 0.30, DRIVE.y - 0.07 - i * 0.0, DRIVE.zFront + 0.008);
                v.position.y = DRIVE.y + 0.0 - 0.07 + i * 0.0;
                if (i === 0) { v.position.set(DRIVE.x + 0.13, DRIVE.y + 0.05, DRIVE.zFront + 0.008); }
                if (i === 1) { v.position.set(DRIVE.x + 0.13, DRIVE.y + 0.035, DRIVE.zFront + 0.008); }
                if (i === 2) { v.position.set(DRIVE.x + 0.13, DRIVE.y + 0.02, DRIVE.zFront + 0.008); }
                drive.add(v);
            }
            group.add(drive);

            // ─ Grande étagère murale (bibliothèque accrochée au mur du fond) ─
            // Caisson en bois : 2 montants, fond, 3 planches, corniche moulurée avec le ruban orange
            // (sensibilisation à l'automutilation). Rayon du haut = les disquettes debout, étiquettes de face ;
            // rayon du bas = des livres. Repère local (shelfFrame) : origine = dessus de la planche à disquettes,
            // contre le mur ; +z = vers la pièce.
            const tableGroup = new THREE.Group();
            window.__grimShelf = shelfFrame;
            tableGroup.userData.box = true;
            shelfFrame.add(tableGroup);

            const grainTex = (function () {
                const c = document.createElement('canvas');
                c.width = 256; c.height = 256;
                const x = c.getContext('2d');
                x.fillStyle = '#6f4526'; x.fillRect(0, 0, 256, 256);
                for (let i = 0; i < 170; i++) {
                    const dark = Math.random() < 0.55;
                    x.fillStyle = (dark ? 'rgba(38,18,6,' : 'rgba(170,115,65,') + (0.05 + Math.random() * 0.14) + ')';
                    x.fillRect(0, Math.random() * 256, 256, 1 + Math.random() * 3);
                }
                const t = new THREE.CanvasTexture(c);
                t.wrapS = t.wrapT = THREE.RepeatWrapping;
                return t;
            })();
            const woodMat = new THREE.MeshLambertMaterial({ map: grainTex, color: 0xd6b08a });
            const woodDarkMat = new THREE.MeshLambertMaterial({ map: grainTex, color: 0xa9825d });
            const backMat = new THREE.MeshLambertMaterial({ color: 0x4a301c });

            // Ruban orange : ton image (fond blanc retiré), légèrement auto-éclairé pour rester visible dans le noir
            const RIBBON_PNG = 'data:image/png;base64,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';
            const ribbonTex = new THREE.TextureLoader().load(RIBBON_PNG);
            const ribbonMat = new THREE.MeshLambertMaterial({
                map: ribbonTex, transparent: true, alphaTest: 0.05,
                emissive: 0xffffff, emissiveMap: ribbonTex, emissiveIntensity: 0.35
            });

            const SHELF_W = 1.9, SHELF_D = 0.32;
            const DISK_Z0 = 0.11;
            function stepX(n) { return Math.min(CW + 0.012, (SHELF_W - 0.3) / Math.max(1, n)); }
            function stepZ(n) { return Math.min(0.016, 0.16 / Math.max(1, n)); }

            // ── Vrais livres : json/books/player/book01.json, book02.json… (même format que le lecteur de livre) ──
            // On charge book01, book02… jusqu'au premier fichier absent. Clic sur un dos de livre → lecteur.
            const BOOKS_DIR = HOME_DIR + 'json/books/player/';
            const BOOKS_MAX = 40;
            let bookDefs = [];
            let spineCache = {};
            let bookReader = null;
            let bookHover = null;
            function makeBookMesh(bk, i) {
                const c = bk.cover || {};
                const color = c.color || '#7c2431', accent = c.accent || '#d6ae5c', tcol = c.textColor || '#e8d6a8';
                const title = typeof bk.title === 'string' ? bk.title : '';
                const pages = bk.type === 'album' ? 14 : (Array.isArray(bk.pages) ? bk.pages.length : 1);   // album : épaisseur fixe (le nombre d'images est lu à l'ouverture)
                const bw = Math.min(0.075, Math.max(0.035, 0.03 + pages * 0.0025));
                const bh = 0.22 + ((i * 3 + title.length) % 5) * 0.02;
                const key = i + '|' + color + '|' + accent + '|' + title;
                let spineTex = spineCache[key];
                if (!spineTex) {
                    const cv = document.createElement('canvas');
                    cv.width = 64; cv.height = 256;
                    const x = cv.getContext('2d');
                    x.fillStyle = color; x.fillRect(0, 0, 64, 256);
                    x.fillStyle = accent;
                    x.fillRect(0, 12, 64, 5); x.fillRect(0, 21, 64, 2);
                    x.fillRect(0, 233, 64, 2); x.fillRect(0, 239, 64, 5);
                    x.save();
                    x.translate(32, 128); x.rotate(-Math.PI / 2);
                    x.fillStyle = tcol; x.textAlign = 'center'; x.textBaseline = 'middle';
                    let size = 30;
                    do { x.font = size + 'px Georgia, serif'; size -= 2; } while (x.measureText(title).width > 190 && size > 10);
                    x.fillText(title, 0, 1);
                    x.restore();
                    spineTex = spineCache[key] = new THREE.CanvasTexture(cv);
                }
                const plain = new THREE.MeshLambertMaterial({ color: new THREE.Color(color).multiplyScalar(0.8) });
                const spineMat = new THREE.MeshLambertMaterial({ map: spineTex, emissive: 0xffffff, emissiveMap: spineTex, emissiveIntensity: 0.18 });
                const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.2), [plain, plain, plain, plain, spineMat, plain]);
                m.castShadow = true; m.receiveShadow = true;
                m.userData.book = i;
                m.userData.bw = bw; m.userData.bh = bh;
                m.userData.spineMat = spineMat;
                m.userData.title = title;
                return m;
            }
            function setBookHover(m) {
                if (bookHover === m) return;
                if (bookHover) bookHover.userData.spineMat.emissiveIntensity = 0.18;
                bookHover = m;
                if (bookHover) bookHover.userData.spineMat.emissiveIntensity = 0.55;
            }
            // ── Album : les images du dossier (json : "folder") sont relues À CHAQUE OUVERTURE du livre → toute nouvelle image apparaît toute seule.
            //    En local (XAMPP) : album.php liste le dossier. En ligne (pas de PHP) : on lit assets-manifest.json (régénéré avec le reste du jeu).
            function listAlbumImages(folder) {
                const isImg = /\.(png|jpe?g|gif|webp|avif|bmp)$/i;
                const cmp = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });
                const base = String(folder || 'images/album/').replace(/\/?$/, '/');
                const getJson = url => fetch(url + '?t=' + Date.now()).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
                const fromManifest = () => getJson(ROOT_DIR + 'assets-manifest.json').then(m => ((m && m.files) || [])
                    .map(f => underHome((f && f.path) || ''))
                    .filter(pth => pth.toLowerCase().indexOf(base.toLowerCase()) === 0 && isImg.test(pth) && pth.slice(base.length).indexOf('/') < 0));
                return getJson(HOME_DIR + 'world-looser-girl/home/album.php')
                    .then(d => (d && Array.isArray(d.images)) ? d.images : [])
                    .catch(fromManifest)
                    .catch(() => [])
                    .then(list => list.filter(x => typeof x === 'string').sort(cmp).map(x => (/^(https?:|\/)/i.test(x) ? x : HOME_DIR + x)));   // chemins complets vers Home
            }
            // ── Livre verrouillé : le texte est chiffré dans un .bin (voir CHIFFRER-LIVRE.bat). Le code n'est écrit nulle part. ──
            async function unlockBook(def, code) {
                const r = await fetch(BOOKS_DIR + def.locked + '?t=' + Date.now());
                if (!r.ok) throw new Error('FICHIER');
                const d = new Uint8Array(await r.arrayBuffer());   // sel (16) + iv (16) + texte chiffré
                const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']);
                const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: d.slice(0, 16), iterations: 100000, hash: 'SHA-256' },
                    base, { name: 'AES-CBC', length: 256 }, false, ['decrypt']);
                const plain = await crypto.subtle.decrypt({ name: 'AES-CBC', iv: d.slice(16, 32) }, key, d.slice(32));
                return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plain));
            }
            let lockOpen = false;
            function askBookCode(onOk) {
                if (lockOpen) return;
                lockOpen = true;
                const back = document.createElement('div');
                back.style.cssText = 'position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.7);font-family:Georgia,serif';
                const box = document.createElement('div');
                box.style.cssText = 'background:#2a1c22;color:#e8d6a8;border:2px solid #d6ae5c;border-radius:10px;padding:22px;text-align:center';
                const label = document.createElement('div');
                label.textContent = '🔒 This book is locked';
                const input = document.createElement('input');
                input.type = 'password'; input.inputMode = 'numeric'; input.autocomplete = 'off';
                input.style.cssText = 'display:block;margin:14px auto;width:160px;text-align:center;font-size:18px';
                const ok = document.createElement('button'); ok.textContent = 'Open';
                const cancel = document.createElement('button'); cancel.textContent = 'Cancel';
                cancel.style.marginLeft = '8px';
                function close() { lockOpen = false; window.removeEventListener('keydown', onKey, true); back.remove(); }
                let testing = false;
                function check() {
                    if (testing) return;
                    testing = true; label.textContent = '⏳ Opening…';
                    onOk(input.value.trim()).then(
                        book => { if (!lockOpen) return; close(); showBook(Object.assign({}, book, { skipCover: true })); },
                        err => {
                            testing = false; input.value = ''; input.focus();
                            label.textContent = err && err.message === 'FICHIER' ? '⚠️ .bin file not found' : '❌ Wrong code';
                        });
                }
                function onKey(e) {
                    e.stopPropagation();   // le jeu ne réagit pas pendant qu'on tape
                    if (e.key === 'Enter') { e.preventDefault(); if (document.activeElement === cancel) close(); else check(); }
                    else if (e.key === 'Escape') close();
                }
                ok.onclick = check; cancel.onclick = close;
                box.append(label, input, ok, cancel); back.appendChild(box); document.body.appendChild(back);
                window.addEventListener('keydown', onKey, true);
                if (document.exitPointerLock) document.exitPointerLock();
                input.focus();
            }
            function openBook(i) {
                const def = bookDefs[i];
                if (!def) return;
                if (def.locked) { if (!bookReader) bookReader = createBookReader();
                    bookReader.open(Object.assign({}, def, { onCover: () => askBookCode(code => unlockBook(def, code)) }));
                    return; }
                showBook(def);
            }
            function showBook(def) {
                if (!bookReader) bookReader = createBookReader();
                if (def.type === 'album') {
                    listAlbumImages(def.folder).then(imgs => bookReader.open(Object.assign({}, def, { images: imgs })));
                    return;
                }
                bookReader.open(def);
            }
            function loadBooks() {
                const out = [];
                function done() { bookDefs = out; spineCache = {}; rebuildTable(order.length); }
                // Ancienne méthode : essayer book01, book02… jusqu'au premier absent (génère un 404 dans la console à la fin)
                function probe() {
                    (function next(n) {
                        if (n > BOOKS_MAX) { done(); return; }
                        const url = BOOKS_DIR + 'book' + (n < 10 ? '0' + n : n) + '.json?t=' + Date.now();
                        fetch(url).then(r => {
                            if (!r.ok) { done(); return; }
                            return r.json().then(d => { out.push(d); next(n + 1); },
                                e => { console.warn('[Livres] JSON invalide :', url, e); next(n + 1); });
                        }).catch(done);
                    })(1);
                }
                // Méthode propre : assets-manifest.json liste les livres qui existent, on ne demande que ceux-là (aucun 404)
                fetch(ROOT_DIR + 'assets-manifest.json?t=' + Date.now())
                    .then(r => (r.ok ? r.json() : null)).catch(() => null)
                    .then(m => {
                        const re = /^json\/books\/player\/(book\d+\.json)$/i;
                        const names = (m && Array.isArray(m.files))
                            ? m.files.map(f => { const x = re.exec(underHome((f && f.path) || '')); return x ? x[1] : null; }).filter(Boolean).sort()
                            : [];
                        if (!names.length) { probe(); return; }
                        (function nextName(i) {
                            if (i >= names.length || i >= BOOKS_MAX) { done(); return; }
                            const url = BOOKS_DIR + names[i] + '?t=' + Date.now();
                            fetch(url).then(r => (r.ok ? r.json() : null))
                                .then(d => { if (d) out.push(d); nextName(i + 1); })
                                .catch(() => nextName(i + 1));
                        })(0);
                    });
            }

            let grimBook = null;
            function showGrimoire() {
                if (grimBook) grimBook.visible = !(window.IllusionItems && window.IllusionItems.has('grimoire'));
            }
            window.addEventListener('bt-items', showGrimoire);
            window.addEventListener('bt-state-loaded', () => setTimeout(showGrimoire, 0));

            function rebuildTable(n) {
                while (tableGroup.children.length) tableGroup.remove(tableGroup.children[0]);
                const W = SHELF_W, D = SHELF_D, T = 0.028;
                const yTop = 0.37, yBot = -0.43;                  // dessus de la planche du haut / dessous de celle du bas
                const hSide = yTop - yBot;
                const add = (mat, w, h, d, x, y, z) => {
                    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
                    m.position.set(x, y, z);
                    m.castShadow = true; m.receiveShadow = true;
                    tableGroup.add(m);
                    return m;
                };
                // Montants + fond
                [-1, 1].forEach(s => add(woodMat, T, hSide, D, s * (W / 2 - T / 2), (yTop + yBot) / 2, D / 2 + 0.002));
                add(backMat, W - 2 * T, hSide, 0.012, 0, (yTop + yBot) / 2, 0.008);
                // 3 planches
                const inner = W - 2 * T;
                add(woodMat, inner, T, D, 0, yTop - T / 2, D / 2 + 0.002);        // haut
                add(woodMat, inner, T, D, 0, -T / 2, D / 2 + 0.002);              // milieu (porte les disquettes)
                add(woodMat, inner, T, D, 0, yBot + T / 2, D / 2 + 0.002);         // bas
                // Rebord avant bas (retient les livres) + plinthe décorative sous le caisson
                add(woodDarkMat, W, 0.05, 0.03, 0, yBot - 0.025, D - 0.006);
                add(woodDarkMat, W + 0.03, 0.02, 0.05, 0, yBot - 0.06, D - 0.014);

                // Corniche au-dessus : 3 moulures + bandeau qui porte le ruban
                add(woodDarkMat, W + 0.10, 0.025, D + 0.06, 0, yTop + 0.0125, D / 2 + 0.03);
                add(woodMat, W + 0.04, 0.24, 0.03, 0, yTop + 0.025 + 0.12, D - 0.01);
                add(woodDarkMat, W + 0.10, 0.03, D + 0.06, 0, yTop + 0.025 + 0.255, D / 2 + 0.03);
                add(woodDarkMat, W + 0.14, 0.02, D + 0.09, 0, yTop + 0.025 + 0.28, D / 2 + 0.045);
                const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(0.125, 0.207), ribbonMat);
                ribbon.position.set(0, yTop + 0.025 + 0.12, D - 0.01 + 0.0155);
                tableGroup.add(ribbon);

                // Vrais livres sur la planche du bas, de gauche à droite
                setBookHover(null);
                let bx = -inner / 2 + 0.06;
                bookDefs.forEach((bk, i) => {
                    const m = makeBookMesh(bk, i);
                    m.position.set(bx + m.userData.bw / 2, yBot + T + m.userData.bh / 2, 0.16);
                    tableGroup.add(m);
                    bx += m.userData.bw + 0.006;
                });
            }

            // ─ Cassette mixtape (remplace la disquette) ─
            // Coque de plastique arrondie + dessus peint en canvas par drawCassetteArt() (couleurs, motif et autocollant selon le TITRE du dossier).
            // Debout sur l'étagère (dessin face à la pièce), à plat dans le lecteur. Mêmes mouvements qu'avant (insertion / éjection).
            const cassetteGeo = (function () {
                const w = CW / 2, h = CH / 2, r = 0.0105, sh = new THREE.Shape();
                sh.moveTo(-w + r, -h); sh.lineTo(w - r, -h); sh.quadraticCurveTo(w, -h, w, -h + r);
                sh.lineTo(w, h - r); sh.quadraticCurveTo(w, h, w - r, h);
                sh.lineTo(-w + r, h); sh.quadraticCurveTo(-w, h, -w, h - r);
                sh.lineTo(-w, -h + r); sh.quadraticCurveTo(-w, -h, -w + r, -h);
                const g = new THREE.ExtrudeGeometry(sh, { depth: CT, bevelEnabled: false, curveSegments: 5 });
                g.rotateX(-Math.PI / 2);
                g.translate(0, -CT / 2, 0);
                return g;
            })();
            const artCache = {};
            function countOf(name) { const c = TVTapes.find(name); return c ? c.videos.length : 0; }
            function getCassetteArt(name) {                 // dessin mis en cache (texture 3D + gros plan)
                const n = countOf(name), hit = artCache[name];
                if (hit && hit.n === n) return hit.cv;
                const cv = document.createElement('canvas');
                drawCassetteArt(cv, name, n);
                artCache[name] = { cv, n };
                return cv;
            }
            function makeCassette(name) {
                const g = new THREE.Group();
                const th = casTheme(name);
                const bodyMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(th.grad[th.grad.length - 1]).multiplyScalar(0.85) });
                g.add(new THREE.Mesh(cassetteGeo, bodyMat));
                const tex = new THREE.CanvasTexture(getCassetteArt(name));
                if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
                tex.anisotropy = 4;
                const artMat = new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.5, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.32 });
                const art = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH), artMat);
                art.rotation.set(-Math.PI / 2, 0, Math.PI);
                art.position.set(0, CT / 2 + 0.0006, 0);
                g.add(art);
                g.userData.disk = name;
                g.userData.count = countOf(name);
                g.userData.bodyMat = bodyMat;
                g.userData.setGlow = on => { artMat.emissiveIntensity = on ? 0.85 : 0.32; };
                return g;
            }
            function disposeCassette(g) {
                g.traverse(o => { if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
            }

            const disks = {};
            let order = [];
            let inserted = null;
            let busy = false;

            function slot(k) {
                const n = Math.max(1, order.length);
                const v = new THREE.Vector3((k - (n - 1) / 2) * stepX(n), CH / 2 + 0.002, DISK_Z0 + (n - 1 - k) * stepZ(n));
                return v.applyMatrix4(shelfFrame.matrix);
            }
            function outFront(p) {      // sortir/rentrer une disquette par l'avant du rayon
                return p.clone().add(new THREE.Vector3(0, 0, 0.32).applyQuaternion(shelfFrame.quaternion));
            }
            function tween(obj, toPos, toQuat, ms) {
                return new Promise(resolve => {
                    const p0 = obj.position.clone(), q0 = obj.quaternion.clone(), t0 = performance.now();
                    (function step(t) {
                        const k = Math.min(1, (t - t0) / ms);
                        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
                        obj.position.lerpVectors(p0, toPos, e);
                        obj.quaternion.copy(q0).slerp(toQuat, e);
                        if (k < 1) requestAnimationFrame(step); else resolve();
                    })(t0);
                });
            }

            function sync(names) {
                order = names.slice();
                Object.keys(disks).forEach(n => {
                    const stale = disks[n].userData.count !== countOf(n);      // le nombre de vidéos a changé : on redessine l'étiquette
                    if ((!order.includes(n) || stale) && n !== inserted) { group.remove(disks[n]); disposeCassette(disks[n]); delete disks[n]; }
                });
                order.forEach(n => {
                    if (!disks[n]) { disks[n] = makeCassette(n); group.add(disks[n]); }
                });
                rebuildTable(order.length);
                order.forEach((n, k) => {
                    if (n === inserted) return;
                    disks[n].position.copy(slot(k));
                    disks[n].quaternion.copy(boxQuat);
                });
            }

            async function insertDisk(name) {
                const g = disks[name];
                if (!g) return;
                await tween(g, outFront(g.position), boxQuat, 260);
                await tween(g, readyPos, flatQuat, 520);
                await tween(g, frontPos, flatQuat, 160);
                await tween(g, insertedPos, flatQuat, 300);
                inserted = name;
                ledMat.color.setHex(0x00ff00);
                drawDriveLabel(name);
                toast('📼 ' + name);
                TVTapes.select(name);
                window._tvHasDisk = true;
                savedDiskName = name;
                history = []; historyIndex = -1;
                loadRandomVideo();
                applyScreen();
                if (!window._isOn) setPower(true);      // la télé s'allume toute seule dès qu'on insère une disquette
                saveTVState();
            }

            async function ejectDisk() {
                const name = inserted;
                if (!name) return;
                const g = disks[name];
                inserted = null;
                ledMat.color.setHex(0x550000);
                drawDriveLabel(null);
                window._tvHasDisk = false;
                savedDiskName = null;
                video.pause();
                video.removeAttribute('src');
                video.load();
                cancelLoads();
                applyScreen();
                saveTVState();
                await tween(g, frontPos, flatQuat, 300);
                const k = order.indexOf(name);
                if (k < 0) { group.remove(g); delete disks[name]; return; }
                const s = slot(k);
                const above = outFront(s);
                await tween(g, readyPos, flatQuat, 200);
                await tween(g, above, boxQuat, 520);
                await tween(g, s, boxQuat, 240);
            }

            async function onDiskClick(name) {
                if (busy) return;
                busy = true;
                try {
                    if (inserted === name) await ejectDisk();
                    else { if (inserted) await ejectDisk(); await insertDisk(name); }
                } finally { busy = false; }
            }

            window._tvRefreshDisks = function () {
                if (busy) return Promise.resolve();
                return TVTapes.refresh().then(() => sync(TVTapes.names()));
            };

            // Départ : on restaure l'état de la dernière partie (voir plus haut)
            ensureTVTapes().then(() => {
                sync(TVTapes.names());
                const cur = TVTapes.current;
                let wanted = cur;                                          // 1re partie : disquette par défaut
                if (initialState && initialState.disk === null) wanted = null;   // éjectée la dernière fois
                else if (initialState && typeof initialState.disk === 'string' && disks[initialState.disk]) wanted = initialState.disk;
                if (wanted && wanted !== cur) {                            // autre disquette que celle chargée au départ
                    TVTapes.current = wanted;
                    history = []; historyIndex = -1;
                    loadRandomVideo();
                }
                if (wanted && disks[wanted]) {
                    disks[wanted].position.copy(insertedPos);
                    disks[wanted].quaternion.copy(flatQuat);
                    inserted = wanted;
                    savedDiskName = wanted;
                    ledMat.color.setHex(0x00ff00);
                    drawDriveLabel(wanted);
                    window._tvHasDisk = true;
                } else if (wanted === null) {
                    savedDiskName = null;
                }
                if (initialState && initialState.isOn) {                   // télé allumée la dernière fois
                    window._isOn = true;
                    initAudioGraph();
                    // le navigateur peut exiger un geste avant de lancer le son/la vidéo : au 1er clic/touche on relance
                    const kick = () => {
                        document.removeEventListener('pointerdown', kick, true);
                        document.removeEventListener('keydown', kick, true);
                        if (window._isOn) {
                            if (actx && actx.state === 'suspended') actx.resume();
                            applyScreen();
                        }
                    };
                    document.addEventListener('pointerdown', kick, true);
                    document.addEventListener('keydown', kick, true);
                }
                applyScreen();
                stateReady = true;      // on n'écrit rien au chargement : seulement quand tu fais une action
            });

            // ─ GROS PLAN d'une cassette (même idée que le lecteur de livres) ─
            // Clic / toucher sur une cassette (étagère ou lecteur) : elle s'affiche en grand avec son titre bien lisible (utile sur téléphone,
            // où il n'y a pas de survol). Rien ne se lance tout seul : « Jouer » = elle glisse dans le lecteur, « Remettre » = elle reste sur l'étagère.
            // Cassette déjà dans le lecteur : « Éjecter » / « Fermer ». Les textes des boutons se changent ici :
            const CAS_TXT = { play: '▶  Play', back: '↩  Bring back', eject: '⏏  Eject', close: '✕  Close' };
            let cu = null;
            function ensureCloseup() {
                if (cu) return cu;
                const st = document.createElement('style');
                st.textContent = '@keyframes casPop{0%{transform:scale(.5) rotate(-9deg);opacity:0}100%{transform:scale(1) rotate(0);opacity:1}}' +
                    '@keyframes casFloat{0%,100%{transform:translateY(0) rotate(-1.3deg)}50%{transform:translateY(-9px) rotate(1.3deg)}}' +
                    '.cas-btn{min-width:150px;min-height:54px;padding:0 24px;border-radius:14px;font:700 18px "Courier New",monospace;cursor:pointer;touch-action:manipulation;transition:transform .12s,filter .12s}' +
                    '.cas-btn:hover{filter:brightness(1.12)}.cas-btn:active{transform:scale(.96)}';
                document.head.appendChild(st);
                const root = document.createElement('div');
                root.style.cssText = 'position:fixed;inset:0;z-index:10050;display:none;flex-direction:column;align-items:center;justify-content:center;gap:16px;' +
                    'padding:max(14px,env(safe-area-inset-top)) 14px max(14px,env(safe-area-inset-bottom));box-sizing:border-box;opacity:0;transition:opacity .2s;' +
                    'background:radial-gradient(ellipse at center,rgba(34,24,40,.86),rgba(4,3,7,.95));-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;';
                const stage = document.createElement('div');
                const cv = document.createElement('canvas');
                cv.width = CAS_W; cv.height = CAS_H;
                cv.style.cssText = 'display:block;width:auto;height:auto;max-width:min(92vw,720px);max-height:42vh;filter:drop-shadow(0 18px 26px rgba(0,0,0,.65));';
                stage.appendChild(cv);
                const ttl = document.createElement('div');
                ttl.style.cssText = 'max-width:92vw;text-align:center;color:#fff;font:700 clamp(22px,5.4vw,36px) "Segoe Print","Comic Sans MS",cursive;text-shadow:0 2px 10px rgba(0,0,0,.7);word-break:break-word;';
                const sub = document.createElement('div');
                sub.style.cssText = 'color:rgba(255,255,255,.72);font:15px "Courier New",monospace;margin-top:-8px;';
                const row = document.createElement('div');
                row.style.cssText = 'display:flex;flex-wrap:wrap;gap:12px;justify-content:center;margin-top:6px;';
                const bMain = document.createElement('button'), bSide = document.createElement('button');
                [bMain, bSide].forEach(b => { b.type = 'button'; b.className = 'cas-btn'; row.appendChild(b); });
                root.appendChild(stage); root.appendChild(ttl); root.appendChild(sub); root.appendChild(row);
                document.body.appendChild(root);
                cu = { root, stage, cv, ttl, sub, bMain, bSide, name: null, open: false, timer: null };
                // le gros plan ne laisse rien passer aux commandes du jeu
                ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'touchmove', 'wheel', 'click', 'contextmenu']
                    .forEach(ev => root.addEventListener(ev, e => e.stopPropagation()));
                root.addEventListener('click', e => { if (e.target === root) closeCassetteCloseup(); });       // toucher à côté = Remettre / Fermer
                bMain.addEventListener('click', () => { const n = cu.name; closeCassetteCloseup(); if (n) onDiskClick(n); });
                bSide.addEventListener('click', () => closeCassetteCloseup());
                const onKey = e => {
                    if (!cu.open) return;
                    const onBtn = e.target && e.target.tagName === 'BUTTON' && (e.key === 'Enter' || e.key === ' ');
                    if (e.type === 'keydown') {
                        if (e.key === 'Escape') e.preventDefault(), closeCassetteCloseup();
                        else if (e.key === 'Enter' && !onBtn) e.preventDefault(), bMain.click();
                    }
                    if (!onBtn) e.stopPropagation();           // le joueur ne bouge pas pendant le gros plan
                };
                window.addEventListener('keydown', onKey, true);
                window.addEventListener('keyup', onKey, true);
                return cu;
            }
            function openCassetteCloseup(name) {
                const u = ensureCloseup(), th = casTheme(name), n = countOf(name), isIn = inserted === name;
                u.name = name; u.open = true; clearTimeout(u.timer);
                const x = u.cv.getContext('2d');
                x.clearRect(0, 0, CAS_W, CAS_H); x.drawImage(getCassetteArt(name), 0, 0);
                u.ttl.textContent = name;
                u.sub.textContent = n + ' video' + (n > 1 ? 's' : '') + (isIn ? '   •   in the player' : '');
                u.bMain.textContent = isIn ? CAS_TXT.eject : CAS_TXT.play;
                u.bSide.textContent = isIn ? CAS_TXT.close : CAS_TXT.back;
                u.bMain.style.cssText = 'background:' + th.bands[0] + ';color:#fff;border:2px solid rgba(255,255,255,.85);box-shadow:0 6px 18px rgba(0,0,0,.5);';
                u.bSide.style.cssText = 'background:rgba(255,255,255,.10);color:#fff;border:2px solid rgba(255,255,255,.45);';
                u.stage.style.animation = 'none'; void u.stage.offsetWidth;
                u.stage.style.animation = 'casPop .38s cubic-bezier(.2,.9,.3,1.25) both, casFloat 4.6s ease-in-out .4s infinite';
                u.root.style.display = 'flex';
                requestAnimationFrame(() => { u.root.style.opacity = '1'; });
                try { u.bMain.focus({ preventScroll: true }); } catch (e) {}
            }
            function closeCassetteCloseup() {
                if (!cu || !cu.open) return;
                cu.open = false;
                cu.root.style.opacity = '0';
                cu.timer = setTimeout(() => { cu.root.style.display = 'none'; cu.stage.style.animation = 'none'; }, 220);
            }

            // ─ Souris / toucher : nom du dossier + clic ─
            const isTouch = !!(window.matchMedia && window.matchMedia('(hover: none)').matches);
            const tip = document.createElement('div');
            tip.style.cssText = 'position:fixed;display:none;padding:6px 12px;background:rgba(15,12,8,.88);color:#f3ecd6;' +
                'font:14px "Courier New",monospace;border:1px solid #8a6a3a;border-radius:4px;z-index:9999;pointer-events:none;';
            document.body.appendChild(tip);
            let tipTimer = null;
            function showTip(text, x, y, ms) {
                tip.textContent = text;
                tip.style.left = Math.min(x + 16, window.innerWidth - 220) + 'px';
                tip.style.top = (y + 16) + 'px';
                tip.style.display = 'block';
                clearTimeout(tipTimer);
                if (ms) tipTimer = setTimeout(() => { tip.style.display = 'none'; }, ms);
            }
            const toastEl = document.createElement('div');
            toastEl.style.cssText = 'position:fixed;left:50%;bottom:14%;transform:translateX(-50%);padding:8px 18px;' +
                'background:rgba(15,12,8,.88);color:#f3ecd6;font:16px "Courier New",monospace;border:1px solid #8a6a3a;' +
                'border-radius:6px;z-index:9999;pointer-events:none;opacity:0;transition:opacity .3s;';
            document.body.appendChild(toastEl);
            let toastTimer = null;
            function toast(text) {
                toastEl.textContent = text;
                toastEl.style.opacity = '1';
                clearTimeout(toastTimer);
                toastTimer = setTimeout(() => { toastEl.style.opacity = '0'; }, 3000);
            }
            function tipText(name) {
                const c = TVTapes.find(name);
                return '📼 ' + name + (c ? '  (' + c.videos.length + ' video' + (c.videos.length > 1 ? 's' : '') + ')' : '') +
                    (inserted === name ? '  — in the player' : '') + '  — click to view';
            }
            const rc = new THREE.Raycaster();
            const mv = new THREE.Vector2();
            let hovered = null;
            function clearGlow() { if (hovered && hovered.userData.setGlow) hovered.userData.setGlow(false); }
            function pick(ev) {
                const r = canvas.getBoundingClientRect();
                mv.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
                rc.setFromCamera(mv, camera);
                const list = Object.keys(disks).map(n => disks[n]).concat([ejectBtn, tableGroup], window._knobMeshes || []);
                const hits = rc.intersectObjects(list, true).filter(h => h.object.visible);   // les boutons de la télé bouchent la vue : s'ils sont touchés en 1er, on ignore
                if (!hits.length || hits[0].distance > 7) return null;
                let o = hits[0].object;
                while (o && !o.userData.disk && !o.userData.eject && !o.userData.box && !o.userData.grimoire && typeof o.userData.book !== 'number') o = o.parent;
                return o || null;
            }
            canvas.addEventListener('mousemove', function (ev) {
                if (isTouch) return;
                const o = pick(ev);
                clearGlow();
                hovered = (o && o.userData.disk) ? o : null;
                const bookObj = (o && (typeof o.userData.book === 'number' || o.userData.grimoire)) ? o : null;
                setBookHover(bookObj);
                if (o) canvas.style.cursor = 'pointer';
                if (hovered) {
                    hovered.userData.setGlow(true);
                    showTip(tipText(hovered.userData.disk), ev.clientX, ev.clientY, 0);
                } else if (o && o.userData.eject) {
                    showTip('⏏ Eject', ev.clientX, ev.clientY, 0);
                } else if (o && o.userData.grimoire) {
                    showTip('Grimoire', ev.clientX, ev.clientY, 0);
                } else if (bookObj) {
                    showTip('📖 ' + (bookObj.userData.title || 'Livre'), ev.clientX, ev.clientY, 0);
                } else {
                    tip.style.display = 'none';
                }
            });
            // Au doigt, les dos sont très fins : on prend le livre le plus proche du toucher
            function nearestBook(ev) {
                const r = canvas.getBoundingClientRect(), p = new THREE.Vector3();
                let best = null, bestD = 36;                       // rayon en pixels
                tableGroup.children.forEach(function (m) {
                    if (typeof m.userData.book !== 'number') return;
                    m.getWorldPosition(p);
                    if (p.distanceTo(camera.position) > 7) return;
                    p.project(camera);
                    if (p.z > 1) return;
                    const dx = r.left + (p.x + 1) / 2 * r.width - ev.clientX;
                    const dy = r.top + (1 - p.y) / 2 * r.height - ev.clientY;
                    const d = Math.hypot(dx, dy * 0.4);            // un livre est haut : plus de marge en hauteur
                    if (d < bestD) { bestD = d; best = m; }
                });
                return best;
            }
            canvas.addEventListener('click', function (ev) {
                const o = pick(ev) || (isTouch ? nearestBook(ev) : null);
                if (!o) return;
                if (o.userData.disk) {
                    // Plus de lecture directe : gros plan de la cassette (titre lisible aussi sur téléphone), puis Jouer / Remettre
                    tip.style.display = 'none';
                    clearGlow(); hovered = null;
                    if (!busy) openCassetteCloseup(o.userData.disk);
                } else if (o.userData.eject) {
                    if (!busy && inserted) { busy = true; ejectDisk().finally(() => { busy = false; }); }
                } else if (o.userData.grimoire) {
                    tip.style.display = 'none';
                    if (window.IllusionItems) { if (window.IllusionItems.add('grimoire', 1)) window.IllusionItems.openGrimoire(); else toast('Inventory full.'); }
                } else if (typeof o.userData.book === 'number') {
                    tip.style.display = 'none';
                    openBook(o.userData.book);
                } else if (o.userData.box) {
                    window._tvRefreshDisks();
                }
            });
            loadBooks();
        })();

        console.log('📺 Télévision ajoutée.');
    }

    createVintageTV();




    // ─── INTERACTIONS ──────────────────────────────────────────────
    function setupTVInteractions() {
        const raycaster = new THREE.Raycaster();
        const mouse = new THREE.Vector2();
        let hoveredKnob = null;

        canvas.addEventListener('mousemove', function(event) {
            const rect = canvas.getBoundingClientRect();
            mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
            mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
            raycaster.setFromCamera(mouse, camera);

            const knobMeshes = window._knobMeshes || [];
            const intersects = raycaster.intersectObjects(knobMeshes, false);
            let newHover = null;
            if (intersects.length > 0) {
                newHover = intersects[0].object;
                canvas.style.cursor = 'pointer';
            } else {
                canvas.style.cursor = 'default';
            }

            if (newHover !== hoveredKnob) {
                if (hoveredKnob) {
                    window._unhighlightKnob(hoveredKnob);
                }
                hoveredKnob = newHover;
                if (hoveredKnob) {
                    window._highlightKnob(hoveredKnob);
                }
            }
        });

        canvas.addEventListener('click', function(event) {
            const rect = canvas.getBoundingClientRect();
            mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
            mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
            raycaster.setFromCamera(mouse, camera);

            const knobMeshes = window._knobMeshes || [];
            const intersects = raycaster.intersectObjects(knobMeshes, false);
            if (intersects.length > 0) {
                const obj = intersects[0].object;
                const action = obj.userData.action;
                if (action) {
                    window._animateKnobPress(obj, function() {
                        handleKnobAction(action);
                    });
                }
            }
        });

        function handleKnobAction(action) {
            const video = window._video;
            const screen = window._screen;
            const blackMat = window._blackMat;
            const videoMaterial = window._videoMaterial;
            let isOn = window._isOn;

            switch (action) {
                case 'power':
                    window._tvSetPower(!window._isOn);
                    break;
                case 'next':
                    window._nextVideo();
                    break;
                case 'prev':
                    window._prevVideo();
                    break;
            }
            if (window._tvSave) window._tvSave();
        }
    }
    setupTVInteractions();
}
