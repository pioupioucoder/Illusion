import { makeWalker } from '../engine/guardian-cat.js';
// world-dreamcore/places/dreamcore.js : trappe -> courte chute -> la pièce aux yeux et aux nuages -> fenêtre de ciel -> la colline -> porte noire -> parc -> galerie -> couloir vert -> métro envahi de feuilles -> chambre du rêve (dreambedroom.js, un dreamcore de plus : plus de « Wake up »).
// Le chat gardien tombe avec le joueur, puis le GUIDE dans chaque lieu (phrases variées dans GUIDE, plus de script fixe).
// Aucun écran noir, aucun retour au lit.
// Fin du rêve : la porte du métro s'ouvre VRAIMENT sur du blanc -> le tunnel (le restaurant englouti : salle sans fin devant et derrière ; cliquer la porte de droite, elle s'ouvre sur du blanc)
//   -> la chambre vide (une table, des chaises, des tableaux féeriques ; la porte du fond ferme le rêve : retour à la maison). La neige et l'asile restent à part (warp, grimoire).
import * as THREE from 'three';
const NEIGE = { NEIGE_VIGNETTE: '' };   // la neige a son propre monde, plus dans le dreamcore
const ASILE = null;   // l'asile a son propre monde, plus dans le dreamcore


const ROOM = { x: 50, z: 50, w: 6.8, d: 8.4, h: 3.6 };
const HILLFOV = 52;
const VIEW = { fov: 65, pitch: -0.28, roll: -0.085 };   // cadrage d'arrivée (image « O céu observa »)
// Le jeu limite le joueur à ±60 m (filet de sécurité de home.js) : la colline doit tenir dedans, à côté de la maison,
// qui est masquée le temps du dessin.
const HILL = { x: -36, z: 20 };
const EYE = 1.7, RAD = 0.35;
// Le parc (3e lieu) : la photo est projetée depuis le point d'arrivée (fov vertical 60°, horizon au milieu de l'image).
// x / z = zone où l'on peut marcher, en mètres autour du point d'arrivée (z négatif = vers le fond du parc).
const PARKCAM = { fov: 62, lift: 1.0, x: [-16, 16], z: [-46, 6] };
const T_TRAP = 0.9, T_FALL = 1.3, T_LAND = 0.9;
const PF = 250 / Math.tan(PARKCAM.fov * Math.PI / 360);   // focale utilisée par le guide du parc

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

// ═══ LA MUSIQUE : un morceau par lieu du dreamcore (null = silence). Chemins relatifs à index.html. ═══
// Clés : room (pièce aux yeux) | hill (prairie) | park (escalier dans la brume) | arc (le magasin japonais / la galerie) | hall (couloir vert) | metro.
// La chambre vide a son propre instrument : l'omnichord (il compose lui-même), synthétisé, sans fichier audio. chambreVide : musique en plus (null = aucune).
const MUSIC = {
  room: null,
  hill: "world-dreamcore/audio/violetdiamond.mp3",   // la pelouse avec la porte noire
  park: "world-dreamcore/audio/Kate Bush - Army Dreamers (Karaoke Version).mp3",   // le pont
  arc: "world-dreamcore/audio/Level ! But it's a Metal Remix [VIDEO].mp3",
  hall: "world-dreamcore/audio/Belanova - Rosa Pastel (Instrumental Karaoke Original) NUEVO.mp3",
  metro: "world-dreamcore/audio/Belanova - Rosa Pastel (Instrumental Karaoke Original) NUEVO.mp3",
  rest: "world-dreamcore/audio/Princess Chelsea - The Cigarette Duet Instrumental.mp3",   // le restaurant englouti (le tunnel)
  chambreVide: null,   // la chambre vide (fin du dreamcore) : mets ici le chemin d'un morceau, ou laisse null pour le silence
};
// ── Tes choix, rangés sous « dreamcore.choices » (déclaré dans save-data.js) : les lieux découverts + le dernier lieu ──
const CHOICES_KEY = 'dreamcore.choices';
let lastPlaceNoted = null;
function notePlace(name) {
  if (!name || name === lastPlaceNoted) return; lastPlaceNoted = name;
  try {
    const c = JSON.parse(localStorage.getItem(CHOICES_KEY)) || {};
    c.visited = c.visited || {}; c.visited[name] = (c.visited[name] || 0) + 1; c.last = name; c.at = Date.now();
    localStorage.setItem(CHOICES_KEY, JSON.stringify(c));
  } catch (e) { /* stockage refusé */ }
}
function createMusic() {
  const el = document.createElement('audio'); el.id = 'dreamcore-music'; el.loop = true; el.preload = 'auto'; document.body.appendChild(el);
  let want = null, playing = null, timer = 0;
  const vol = () => { try { const A = window.IllusionAudio; return A && A.getVolume ? A.getVolume() : 0.7; } catch (e) { return 0.7; } };
  const ramp = (to, ms, done) => {
    clearInterval(timer); const v0 = el.volume, t0 = performance.now();
    timer = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / ms); el.volume = Math.max(0, Math.min(1, v0 + (to - v0) * k)); if (k >= 1) { clearInterval(timer); if (done) done(); } }, 50);
  };
  function begin(file) {
    playing = file; el.src = encodeURI(file); el.currentTime = 0; el.volume = 0;
    const pr = el.play();
    if (pr && pr.catch) pr.catch(() => {   // le navigateur peut bloquer le son : on relance au premier geste
      const again = () => { ['pointerdown', 'keydown', 'touchstart'].forEach(n => removeEventListener(n, again, true)); if (want === file) el.play().catch(() => {}); };
      ['pointerdown', 'keydown', 'touchstart'].forEach(n => addEventListener(n, again, true));
    });
    try { if (window.IllusionAudio && window.IllusionAudio.applySettings) window.IllusionAudio.applySettings(); } catch (e) { /* tant pis */ }
    ramp(vol(), 2500);
  }
  return {
    play(file) {
      file = file || null; if (file === want) return; want = file;
      if (playing === null) { if (file) begin(file); return; }
      ramp(0, 900, () => { el.pause(); playing = null; if (want) begin(want); });   // le morceau d'avant s'éteint, puis le nouveau monte
    },
    stop() { want = null; playing = null; clearInterval(timer); el.pause(); }
  };
}

function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  t.anisotropy = 4; return t;
}
function puff(g, x, y, r, a, rgb) {
  const c = rgb || '255,255,255', gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, 'rgba(' + c + ',' + a + ')'); gr.addColorStop(1, 'rgba(' + c + ',0)');
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
}
function speckle(g, w, h, n, light, dark) {
  for (let k = 0; k < n; k++) { g.fillStyle = Math.random() < 0.5 ? light : dark; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3); }
}


// ═══ LES TABLEAUX FÉERIQUES de la chambre vide : peints ici, en code (canvas), aucun fichier image. ═══
// PAINT.make(scène, palette, largeur, hauteur, graine) -> un canvas (cadre doré compris). Même graine = même tableau.
// Scènes : foret (forêt lumineuse + fée) | lac (lac de lune, fée sur un lotus) | lanternes (château et lanternes volantes)
//          fleur (fleur géante, fée dans son cœur) | nuages (aurore, escalier de nuages vers la lune) | ronde (ronde de fées dans un cercle de champignons) | papillons.
const PAINT = (() => {
  const TAU = Math.PI * 2;
  const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
  const skyG = (g, w, h, c) => { const gr = g.createLinearGradient(0, 0, 0, h); [0, .45, .75, 1].forEach((k, i) => gr.addColorStop(k, c[i % c.length])); g.fillStyle = gr; g.fillRect(0, 0, w, h); };
  const vgrad = (g, y0, y1, c0, c1) => { const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, c0); gr.addColorStop(1, c1); return gr; };

  // une étincelle à quatre branches
  function sparkle(g, x, y, r, a) {
    puff(g, x, y, r * 1.9, a * .38, '255,240,255');
    g.save(); g.globalAlpha = a; g.fillStyle = '#fff'; g.beginPath();
    g.moveTo(x, y - r); g.quadraticCurveTo(x, y, x + r, y); g.quadraticCurveTo(x, y, x, y + r); g.quadraticCurveTo(x, y, x - r, y); g.quadraticCurveTo(x, y, x, y - r); g.fill(); g.restore();
  }
  function stars(g, w, h, n, rn, maxY) {
    for (let i = 0; i < n; i++) {
      const x = rn() * w, y = rn() * h * maxY, r = 1 + rn() * 3;
      if (rn() < .22) sparkle(g, x, y, r * 2.4, .5 + rn() * .5);
      else { g.fillStyle = 'rgba(255,255,255,' + (.35 + rn() * .65) + ')'; g.beginPath(); g.arc(x, y, r * .45, 0, TAU); g.fill(); }
    }
  }
  function hill(g, w, h, y0, amp, col, ph) {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w + 8; x += 8) g.lineTo(x, y0 + Math.sin(x / w * TAU * 1.3 + ph) * amp + Math.sin(x / w * 17 + ph * 2) * amp * .25);
    g.lineTo(w, h); g.closePath(); g.fill();
  }
  function pine(g, x, y, s, col) {
    g.fillStyle = col;
    for (let i = 0; i < 4; i++) { const yy = y - i * s * .42, ww = s * (.62 - i * .12); g.beginPath(); g.moveTo(x - ww, yy); g.lineTo(x, yy - s * .6); g.lineTo(x + ww, yy); g.closePath(); g.fill(); }
    g.fillRect(x - s * .05, y, s * .1, s * .2);
  }
  // un arbre au feuillage de lumière
  function bloomTree(g, x, y, s, trunk, glow, rn) {
    g.fillStyle = trunk; g.beginPath(); g.moveTo(x - s * .07, y); g.quadraticCurveTo(x - s * .03, y - s * .5, x - s * .11, y - s * .95); g.lineTo(x + s * .11, y - s * .95); g.quadraticCurveTo(x + s * .03, y - s * .5, x + s * .07, y); g.closePath(); g.fill();
    for (let i = 0; i < 10; i++) puff(g, x + (rn() - .5) * s, y - s * (1 + rn() * .55), s * (.3 + rn() * .25), .6, glow);
  }
  function mushroom(g, x, y, s, cap, glow) {
    puff(g, x, y - s * .3, s * 1.7, .5, glow);
    g.fillStyle = '#f3e8f2'; g.fillRect(x - s * .12, y - s * .5, s * .24, s * .5);
    g.fillStyle = cap; g.beginPath(); g.ellipse(x, y - s * .5, s * .56, s * .4, 0, Math.PI, 0); g.closePath(); g.fill();
    const gr = g.createRadialGradient(x - s * .2, y - s * .75, 0, x, y - s * .5, s * .62); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(.4, 'rgba(255,255,255,.1)'); gr.addColorStop(1, 'rgba(0,0,0,.35)');
    g.fillStyle = gr; g.fill();
    g.fillStyle = 'rgba(255,255,255,.85)'; [[-.28, -.64], [.1, -.76], [.32, -.58]].forEach(d => { g.beginPath(); g.arc(x + d[0] * s, y + d[1] * s * .85, s * .06, 0, TAU); g.fill(); });
  }
  function fairy(g, x, y, s, wing, dress) {
    puff(g, x, y, s * 2.6, .5, wing);
    for (const k of [-1, 1]) {
      g.save(); g.translate(x, y - s * .1); g.scale(k, 1);
      const wg = g.createRadialGradient(s * .5, -s * .5, 0, s * .5, -s * .5, s * 1.1); wg.addColorStop(0, 'rgba(255,255,255,.9)'); wg.addColorStop(1, 'rgba(' + wing + ',.18)');
      g.fillStyle = wg; g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = Math.max(1, s * .04);
      g.beginPath(); g.ellipse(s * .55, -s * .6, s * .5, s * 1, .6, 0, TAU); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(s * .45, s * .2, s * .32, s * .6, -.5, 0, TAU); g.fill(); g.stroke();
      g.restore();
    }
    g.fillStyle = 'rgba(' + dress + ',.96)'; g.beginPath(); g.moveTo(x - s * .12, y); g.lineTo(x + s * .12, y); g.lineTo(x + s * .34, y + s * .7); g.quadraticCurveTo(x, y + s * .84, x - s * .34, y + s * .7); g.closePath(); g.fill();
    g.fillStyle = '#ffe5d4'; g.beginPath(); g.arc(x, y - s * .22, s * .17, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,214,140,.96)'; g.beginPath(); g.arc(x, y - s * .27, s * .19, Math.PI * 1.02, Math.PI * 1.98); g.fill();
    g.strokeStyle = '#fff3c4'; g.lineWidth = Math.max(1, s * .05); g.beginPath(); g.moveTo(x + s * .15, y + s * .1); g.lineTo(x + s * .55, y - s * .25); g.stroke();
    sparkle(g, x + s * .58, y - s * .28, s * .22, 1);
  }
  function lantern(g, x, y, s, rgb, a) {
    puff(g, x, y, s * 2.7, a * .6, rgb);
    const gr = g.createLinearGradient(x, y - s, x, y + s); gr.addColorStop(0, 'rgba(255,250,222,' + a + ')'); gr.addColorStop(1, 'rgba(' + rgb + ',' + a + ')');
    g.fillStyle = gr; g.beginPath(); g.moveTo(x - s * .55, y - s * .8); g.lineTo(x + s * .55, y - s * .8); g.lineTo(x + s * .7, y + s * .8); g.lineTo(x - s * .7, y + s * .8); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(130,60,30,' + a * .55 + ')'; g.lineWidth = Math.max(1, s * .06); g.stroke(); puff(g, x, y, s * .9, a, '255,255,236');
  }
  function castle(g, x, y, s, col, glow) {
    [[-.5, .5, .9], [-.2, .45, 1.3], [.2, .45, 1.1], [.55, .4, .7]].forEach(t => {
      const cx = x + t[0] * s, ww = t[1] * s * .5, hh = t[2] * s * .6;
      g.fillStyle = col; g.fillRect(cx - ww / 2, y - hh, ww, hh); g.beginPath(); g.moveTo(cx - ww * .7, y - hh); g.lineTo(cx, y - hh - ww * 1.8); g.lineTo(cx + ww * .7, y - hh); g.closePath(); g.fill(); puff(g, cx, y - hh * .6, ww * .9, .85, glow);
    });
    g.fillStyle = col; g.fillRect(x - s * .7, y - s * .22, s * 1.5, s * .22);
  }
  function butterfly(g, x, y, s, c1, c2, rot) {
    g.save(); g.translate(x, y); g.rotate(rot); puff(g, 0, 0, s * 1.8, .35, c1);
    for (const k of [-1, 1]) {
      g.save(); g.scale(k, 1);
      const gr = g.createRadialGradient(s * .5, -s * .3, 0, s * .5, -s * .3, s); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(.5, 'rgba(' + c1 + ',.92)'); gr.addColorStop(1, 'rgba(' + c2 + ',.92)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(s * .55, -s * .35, s * .62, s * .42, -.5, 0, TAU); g.fill(); g.beginPath(); g.ellipse(s * .38, s * .3, s * .42, s * .3, .5, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(s * .62, -s * .42, s * .08, 0, TAU); g.fill(); g.beginPath(); g.arc(s * .4, s * .32, s * .06, 0, TAU); g.fill();
      g.restore();
    }
    g.fillStyle = 'rgba(55,30,75,.9)'; g.fillRect(-s * .04, -s * .35, s * .08, s * .7); g.restore();
  }
  function bigFlower(g, x, y, R, c0, c1) {
    for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) {
      g.save(); g.translate(x, y); g.rotate(i / 9 * TAU + r * .35);
      const gr = g.createLinearGradient(0, 0, R * (1 - r * .25), 0); gr.addColorStop(0, c1); gr.addColorStop(1, c0);
      g.fillStyle = gr; g.globalAlpha = r ? .9 : .96; g.beginPath(); g.ellipse(R * (.55 - r * .12), 0, R * (.5 - r * .1), R * .2, 0, 0, TAU); g.fill();
      g.globalAlpha = 1; g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 2; g.stroke(); g.restore();
    }
    puff(g, x, y, R * .36, 1, '255,226,140'); puff(g, x, y, R * .2, 1, '255,250,222');
  }
  const cloud = (g, x, y, s, rgb) => { for (let i = 0; i < 4; i++) puff(g, x + (i - 1.5) * s * .42, y - Math.sin(i * 1.4 + 1) * s * .18, s * .55, .95, rgb); puff(g, x, y - s * .15, s * .9, .5, '255,255,255'); };
  const fireflies = (g, w, h, n, rn, y0, y1) => { for (let i = 0; i < n; i++) puff(g, rn() * w, h * (y0 + rn() * (y1 - y0)), 3 + rn() * 5, .9, '255,240,150'); };
  const bokeh = (g, w, h, n, rn, a, b) => { for (let i = 0; i < n; i++) puff(g, rn() * w, rn() * h, 15 + rn() * 55, .17, rn() < .5 ? a : b); };

  const SCENES = {
    foret(g, w, h, rn, p) {
      skyG(g, w, h, [p.s0, p.s1, p.s2, p.s3]); stars(g, w, h, 70, rn, .55);
      puff(g, w * .68, h * .2, w * .22, .5, p.moon); g.fillStyle = '#fdf6ff'; g.beginPath(); g.arc(w * .68, h * .2, w * .075, 0, TAU); g.fill();
      hill(g, w, h, h * .62, h * .03, p.h0, 1);
      for (let i = 0; i < 7; i++) pine(g, w * (.05 + i * .15 + rn() * .05), h * .67, w * (.16 + rn() * .08), p.h1);
      hill(g, w, h, h * .73, h * .025, p.h2, 3);
      g.fillStyle = vgrad(g, h * .8, h, p.g0, p.g1); g.fillRect(0, h * .8, w, h * .2);
      bloomTree(g, w * .18, h * .9, w * .36, '#0a0720', p.bloom, rn); bloomTree(g, w * .84, h * .93, w * .4, '#0a0720', p.bloom, rn); bloomTree(g, w * .56, h * .8, w * .2, '#0a0720', p.bloom, rn);
      for (let i = 0; i < 6; i++) mushroom(g, w * (.1 + rn() * .8), h * (.88 + rn() * .1), w * (.06 + rn() * .05), p.caps[i % p.caps.length], p.glow);
      fireflies(g, w, h, 40, rn, .3, .9); fairy(g, w * .42, h * .5, w * .07, p.wing, p.dress);
      for (let i = 0; i < 9; i++) sparkle(g, w * (.3 + rn() * .25), h * (.38 + rn() * .25), 3 + rn() * 6, .8);
    },
    lac(g, w, h, rn, p) {
      skyG(g, w, h, [p.s0, p.s1, p.s2, p.s3]); stars(g, w, h, 60, rn, .5);
      const mx = w * .5, my = h * .3, mr = w * .15; puff(g, mx, my, mr * 3.2, .55, p.moon);
      const gr = g.createRadialGradient(mx - mr * .3, my - mr * .3, 2, mx, my, mr); gr.addColorStop(0, '#fffdf2'); gr.addColorStop(1, '#e9e0c4'); g.fillStyle = gr; g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.fill();
      for (let i = 0; i < 6; i++) puff(g, mx + (rn() - .5) * mr, my + (rn() - .5) * mr, mr * (.15 + rn() * .2), .2, '120,110,140');
      const y0 = h * .55; for (let i = 0; i < 26; i++) pine(g, w * (i / 25) + (rn() - .5) * 12, y0 + 4, w * (.06 + rn() * .06), p.tree);
      g.fillStyle = vgrad(g, y0, h, p.w0, p.w1); g.fillRect(0, y0, w, h - y0);
      for (let i = 0; i < 16; i++) { const yy = y0 + 6 + i * (h - y0) / 17, rw = mr * (1.3 - i * .06) * (.6 + rn() * .6); g.fillStyle = 'rgba(255,248,215,' + (.5 - i * .025) + ')'; g.beginPath(); g.ellipse(mx + (rn() - .5) * 14, yy, Math.max(4, rw), 3 + i * .4, 0, 0, TAU); g.fill(); }
      g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 1.5; for (let i = 0; i < 34; i++) { g.beginPath(); g.ellipse(rn() * w, y0 + 10 + rn() * (h - y0 - 10), 10 + rn() * 38, 2 + rn() * 5, 0, 0, TAU); g.stroke(); }
      const pads = [[.2, .72], [.45, .86], [.72, .7], [.85, .9], [.3, .93], [.6, .62]];
      pads.forEach(q => { const x = w * q[0], y = h * q[1], rw = w * (.07 + q[1] * .05); g.fillStyle = p.pad; g.beginPath(); g.ellipse(x, y, rw, rw * .3, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(190,255,230,.5)'; g.lineWidth = 2; g.stroke(); });
      [[.2, .72], [.72, .7], [.3, .93]].forEach(q => { g.save(); g.translate(w * q[0], h * q[1] - w * .02); g.scale(1, .55); bigFlower(g, 0, 0, w * .06, p.lotus[0], p.lotus[1]); g.restore(); });
      fairy(g, w * .72, h * .6, w * .055, p.wing, p.dress);
      fireflies(g, w, h, 30, rn, .3, .95);
    },
    lanternes(g, w, h, rn, p) {
      skyG(g, w, h, [p.s0, p.s1, p.s2, p.s3]); stars(g, w, h, 80, rn, .4);
      hill(g, w, h, h * .74, h * .03, p.hill, 2); castle(g, w * .3, h * .74, w * .42, p.castle, p.glow); hill(g, w, h, h * .86, h * .025, p.hill2, 5);
      for (let i = 0; i < 34; i++) { const y = rn() * h * .88, s = w * (.012 + rn() * .028) * (.7 + y / h * .9); lantern(g, rn() * w, y, s, p.lant[i % p.lant.length], .75 + rn() * .25); }
      for (let i = 0; i < 12; i++) sparkle(g, rn() * w, rn() * h * .8, 3 + rn() * 5, .8);
    },
    fleur(g, w, h, rn, p) {
      skyG(g, w, h, p.sky); bokeh(g, w, h, 42, rn, p.b0, p.b1);
      g.strokeStyle = p.stem; g.lineWidth = w * .04; g.lineCap = 'round'; g.beginPath(); g.moveTo(w * .46, h); g.quadraticCurveTo(w * .62, h * .72, w * .5, h * .46); g.stroke();
      g.fillStyle = p.stem; [[.6, .86, .2, -.5], [.4, .78, -.2, .5]].forEach(l => { g.save(); g.translate(w * l[0], h * l[1]); g.rotate(l[3]); g.beginPath(); g.ellipse(w * l[2], 0, w * .18, w * .06, 0, 0, TAU); g.fill(); g.restore(); });
      bigFlower(g, w * .5, h * .42, w * .34, p.f0, p.f1); fairy(g, w * .5, h * .38, w * .06, p.wing, p.dress);
      for (let i = 0; i < 18; i++) { const a = rn() * TAU, d = w * (.12 + rn() * .2); g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(w * .5 + Math.cos(a) * d, h * .42 + Math.sin(a) * d * .9, 2 + rn() * 3, 0, TAU); g.fill(); }
      for (let i = 0; i < 14; i++) sparkle(g, rn() * w, rn() * h * .85, 3 + rn() * 6, .85);
    },
    nuages(g, w, h, rn, p) {
      skyG(g, w, h, [p.s0, p.s1, p.s2, p.s3]);
      g.lineCap = 'round'; for (let b = 0; b < 5; b++) for (let k = 0; k < 14; k++) { g.strokeStyle = 'rgba(' + p.au[b % p.au.length] + ',' + (.04 + k * .01) + ')'; g.lineWidth = w * .035; g.beginPath(); for (let x = -10; x <= w + 10; x += 16) { const y = h * (.16 + b * .05) + Math.sin(x * .012 + b * 1.7) * h * .05 + k * 3; x === -10 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); }
      stars(g, w, h, 80, rn, .6);
      puff(g, w * .72, h * .2, w * .26, .5, p.moon); g.fillStyle = '#fff8e8'; g.beginPath(); g.arc(w * .72, h * .2, w * .1, 0, TAU); g.fill();
      for (let i = 0; i < 9; i++) cloud(g, w * (.12 + i * .085), h * (.9 - i * .078), w * (.1 + (i % 2) * .02), p.cloud);
      for (let i = 0; i < 6; i++) cloud(g, rn() * w, h * (.3 + rn() * .5), w * (.05 + rn() * .05), p.cloud);
      fairy(g, w * .5, h * .5, w * .055, '200,240,255', '255,190,225');
      for (let i = 0; i < 16; i++) sparkle(g, w * (.1 + rn() * .6), h * (.4 + rn() * .5), 3 + rn() * 5, .8);
    },
    ronde(g, w, h, rn, p) {
      skyG(g, w, h, [p.s0, p.s1, p.s2, p.s3]); stars(g, w, h, 50, rn, .4);
      hill(g, w, h, h * .55, h * .03, p.h0, 1); g.fillStyle = vgrad(g, h * .6, h, p.g0, p.g1); g.fillRect(0, h * .6, w, h * .4);
      const cx = w * .5, cy = h * .8, rx = w * .36, ry = h * .085;
      g.save(); g.translate(cx, cy); g.scale(1, ry / rx); puff(g, 0, 0, rx * 1.15, .6, p.glow); g.restore();
      g.save(); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 14; i++) puff(g, cx + Math.sin(i) * rx * .05, cy - i * (cy - h * .08) / 14, rx * (.3 + i * .018), .16, p.glow); g.restore();
      const ms = []; for (let i = 0; i < 11; i++) { const a = i / 11 * TAU; ms.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, a]); }
      ms.sort((a, b) => a[1] - b[1]).forEach((m, i) => mushroom(g, m[0], m[1], w * (.04 + .02 * (Math.sin(m[2]) + 1) / 2), p.caps[i % p.caps.length], p.glow));
      const FC = [['255,180,230', '255,230,160'], ['170,240,255', '255,200,230'], ['255,255,190', '190,255,220'], ['230,200,255', '255,190,200'], ['190,255,230', '255,220,190']];
      for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + .4; fairy(g, cx + Math.cos(a) * rx * .55, cy - h * (.1 + .06 * rn()) + Math.sin(a) * ry * .5, w * (.032 + .012 * rn()), FC[k][0], FC[k][1]); }
      fireflies(g, w, h, 34, rn, .3, .95);
      for (let i = 0; i < 12; i++) { const x = rn() * w, y = h * (.9 + rn() * .09); puff(g, x, y, 10, .8, '255,210,240'); g.fillStyle = '#fff6d0'; g.beginPath(); g.arc(x, y, 2.5, 0, TAU); g.fill(); }
    },
    papillons(g, w, h, rn, p) {
      skyG(g, w, h, p.sky); bokeh(g, w, h, 40, rn, p.b0, p.b1);
      g.strokeStyle = p.branch; g.lineWidth = w * .03; g.lineCap = 'round'; g.beginPath(); g.moveTo(w, h * .12); g.quadraticCurveTo(w * .7, h * .16, w * .5, h * .06); g.stroke();
      g.lineWidth = w * .015; g.beginPath(); g.moveTo(w * .78, h * .14); g.quadraticCurveTo(w * .8, h * .3, w * .68, h * .36); g.stroke();
      for (let i = 0; i < 26; i++) { const x = w * (.5 + rn() * .5), y = h * (.04 + rn() * .3); puff(g, x, y, 10 + rn() * 12, .85, p.blossom); puff(g, x, y, 5, 1, '255,255,255'); }
      for (let i = 0; i < 13; i++) { const c = p.wings[i % p.wings.length]; butterfly(g, w * (.08 + rn() * .84), h * (.12 + rn() * .8), w * (.05 + rn() * .09), c[0], c[1], (rn() - .5) * 1.3); }
      for (let i = 0; i < 16; i++) sparkle(g, rn() * w, rn() * h, 3 + rn() * 5, .8);
    }
  };

  const PAL = {
    foretBleue: { s0: '#070b2a', s1: '#1d2a6b', s2: '#5a6fc0', s3: '#c7a6e6', moon: '220,240,255', h0: '#2b2f73', h1: '#13183f', h2: '#0b0e2c', g0: '#10243a', g1: '#050a14', caps: ['#ff8fd1', '#7ff0e6', '#c9a2ff'], glow: '140,255,230', bloom: '120,230,255', wing: '170,255,240', dress: '255,170,220' },
    foretRose: { s0: '#1b0830', s1: '#4a1470', s2: '#c34f9b', s3: '#ffc2a6', moon: '255,230,240', h0: '#4a1a6e', h1: '#2a0d45', h2: '#190830', g0: '#2b0f35', g1: '#0d0414', caps: ['#ffd36e', '#ff7ab8', '#9fe8ff'], glow: '255,190,230', bloom: '255,170,225', wing: '255,200,240', dress: '170,220,255' },
    lac: { s0: '#080c2c', s1: '#1f2c7a', s2: '#6b6fc9', s3: '#d8b8f0', moon: '255,248,225', w0: '#27357f', w1: '#0a0f32', tree: '#0b1030', pad: '#2b7a73', lotus: ['#ff9fd0', '#fff0fa'], wing: '190,230,255', dress: '255,190,220' },
    lanterneChaude: { s0: '#241657', s1: '#6a3a9a', s2: '#f08cb4', s3: '#ffd7a6', hill: '#2a1a4d', hill2: '#180d33', castle: '#1b1040', glow: '255,220,150', lant: ['255,190,110', '255,150,150', '255,225,150', '255,170,200'] },
    lanterneBleue: { s0: '#06143a', s1: '#14408a', s2: '#4aa0d8', s3: '#b8f0ff', hill: '#12306a', hill2: '#0a1c44', castle: '#091a45', glow: '200,245,255', lant: ['180,235,255', '255,255,200', '190,200,255', '255,200,230'] },
    fleurRose: { sky: ['#fde7f4', '#d9c8f6', '#a9e3ee'], b0: '255,190,230', b1: '170,235,255', stem: '#4c9b78', f0: '#ff8fcb', f1: '#fff1fa', wing: '255,255,255', dress: '170,230,255' },
    fleurBleue: { sky: ['#e6f6ff', '#bfd8ff', '#e4c8ff'], b0: '170,220,255', b1: '255,200,240', stem: '#3f9a8c', f0: '#7fb6ff', f1: '#f0f7ff', wing: '230,240,255', dress: '255,190,225' },
    nuages: { s0: '#07123a', s1: '#1b3b7a', s2: '#7a6bc8', s3: '#f6b6d8', au: ['80,255,200', '130,160,255', '255,140,220'], moon: '255,245,225', cloud: '255,235,248' },
    ronde: { s0: '#1a1048', s1: '#4a2a86', s2: '#e58fb8', s3: '#ffd9b0', h0: '#35205f', g0: '#1f4a3a', g1: '#0a1a1a', caps: ['#ff9fd0', '#ffe28a', '#a7f0ff'], glow: '255,230,170' },
    papillons: { sky: ['#e4fff3', '#d8d0ff', '#ffd2ea'], b0: '255,210,235', b1: '190,230,255', branch: '#6a4a58', blossom: '255,190,215', wings: [['255,150,210', '170,120,255'], ['120,220,255', '160,255,220'], ['255,215,120', '255,150,150'], ['190,150,255', '255,190,230']] }
  };

  // le cadre doré, peint dans le canvas
  function frame(g, w, h, b) {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#f6e0a2'); gr.addColorStop(.3, '#b98f45'); gr.addColorStop(.55, '#f2d98f'); gr.addColorStop(.8, '#a9803c'); gr.addColorStop(1, '#8a6430');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(60,35,10,.6)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
    g.strokeStyle = 'rgba(255,247,214,.65)'; g.lineWidth = 2; g.strokeRect(b * .35, b * .35, w - b * .7, h - b * .7);
    g.strokeStyle = 'rgba(60,35,10,.7)'; g.lineWidth = 3; g.strokeRect(b - 3, b - 3, w - 2 * b + 6, h - 2 * b + 6);
    g.fillStyle = 'rgba(255,247,214,.7)'; const n = Math.round(w / 22); for (let i = 1; i < n; i++) { const x = i * w / n; g.beginPath(); g.arc(x, b * .66, 1.6, 0, TAU); g.arc(x, h - b * .66, 1.6, 0, TAU); g.fill(); }
  }

  function make(scene, pal, w, h, seed) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    const b = Math.round(Math.min(w, h) * .065);
    frame(g, w, h, b);
    g.save(); g.beginPath(); g.rect(b, b, w - 2 * b, h - 2 * b); g.clip(); g.translate(b, b);
    SCENES[scene](g, w - 2 * b, h - 2 * b, rng(seed), PAL[pal]);
    const vg = g.createRadialGradient((w - 2 * b) / 2, (h - 2 * b) / 2, Math.min(w, h) * .3, (w - 2 * b) / 2, (h - 2 * b) / 2, Math.max(w, h) * .75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,0,30,.32)');
    g.fillStyle = vg; g.fillRect(0, 0, w, h);   // un léger voile sombre sur les bords, comme une huile
    g.restore();
    return c;
  }
  return { make, SCENES, PAL };
})();

// ═══ L'OMNICHORD de la chambre vide : un instrument féerique qui COMPOSE ET JOUE TOUT SEUL, hors ligne. ═══
// Tout est synthétisé dans le navigateur (Web Audio) : aucun fichier audio, aucune connexion.
// Rien n'est écrit d'avance : à chaque fois il invente un NOUVEAU morceau, au hasard, mais avec du sens musical (compose(), plus bas) :
//   une tonalité et un mode tirés au sort, une suite d'accords qui s'enchaînent bien, une mélodie qui marche par petits pas,
//   tombe sur les notes des accords aux temps forts, répète son motif, et finit toujours en se posant sur la note de base.
//   - la « bande » (la mélodie) : notes cristallines, comme les doigts qui glissent sur la plaque d'un omnichord
//   - les boutons d'accords : nappe douce qui se gonfle et s'éteint
//   - une petite boîte à rythme très discrète (un souffle à chaque temps)
function createOmnichord() {
  const NOTE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
  const midi = n => { const m = /^([A-G]#?)(\d)$/.exec(n); return NOTE[m[1]] + 12 * (+m[2] + 1); };
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  let ac = null, master = null, chordBus = null, stripBus = null, noiseBuf = null, lfoG = null;
  let timer = 0, cur = null, events = [], ei = 0, t0 = 0, spb = .8, total = 0, running = false, nearK = 1;
  let vis = [];
  const strip = new Array(14).fill(0), btn = new Array(12).fill(0);
  let gestureSet = false;

  function ensure() {
    if (ac) return true;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    try { ac = new AC(); } catch (e) { ac = null; return false; }
    master = ac.createGain(); master.gain.value = 0;
    const dry = ac.createGain(); dry.gain.value = .8;
    const dly = ac.createDelay(1); dly.delayTime.value = .34; const fb = ac.createGain(); fb.gain.value = .36; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    const wet = ac.createGain(); wet.gain.value = .32; dly.connect(lp); lp.connect(fb); fb.connect(dly); lp.connect(wet);
    const rv = ac.createConvolver(), n = Math.floor(ac.sampleRate * 2.6), ir = ac.createBuffer(2, n, ac.sampleRate);   // une réverbération douce, faite de bruit qui s'éteint
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.6); }
    rv.buffer = ir; const rg = ac.createGain(); rg.gain.value = .34;
    stripBus = ac.createGain(); stripBus.gain.value = 1; chordBus = ac.createGain(); chordBus.gain.value = .13;
    const cf = ac.createBiquadFilter(); cf.type = 'lowpass'; cf.frequency.value = 1100; chordBus.connect(cf);
    cf.connect(dry); stripBus.connect(dry); stripBus.connect(dly); cf.connect(rv); stripBus.connect(rv); rv.connect(rg); rg.connect(master); dry.connect(master); wet.connect(master); master.connect(ac.destination);
    const lfo = ac.createOscillator(); lfo.frequency.value = 5.4; lfoG = ac.createGain(); lfoG.gain.value = 7; lfo.connect(lfoG); lfo.start();   // un vibrato léger (en centièmes de ton)
    noiseBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * .15), ac.sampleRate); const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    if (!gestureSet) { gestureSet = true; const wake = () => { if (ac && ac.state === 'suspended') ac.resume().catch(() => {}); }; ['pointerdown', 'keydown', 'touchstart'].forEach(n => addEventListener(n, wake, true)); }
    return true;
  }

  // la bande : une note cristalline qui s'éteint
  function pluck(f, t, dur, vel) {
    const o1 = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), g2 = ac.createGain();
    o1.type = 'triangle'; o1.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 2.004; g2.gain.value = .3;
    lfoG.connect(o1.detune); lfoG.connect(o2.detune);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * .42, t + .014); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
    o1.connect(g); o2.connect(g2); g2.connect(g); g.connect(stripBus);
    o1.start(t); o2.start(t); o1.stop(t + dur + .05); o2.stop(t + dur + .05);
  }
  // les accords : une nappe qui se gonfle et s'éteint, jouée en arpège très lent
  function pad(notes, t, dur) {
    notes.forEach((m, k) => [0, 7].forEach(dt => {
      const o = ac.createOscillator(), g = ac.createGain(), s = t + k * .045; o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = dt;
      g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(.5, s + .12); g.gain.setValueAtTime(.5, Math.max(s + .13, t + dur * .85)); g.gain.linearRampToValueAtTime(0, t + dur + .4);
      o.connect(g); g.connect(chordBus); o.start(s); o.stop(t + dur + .45);
    }));
  }
  function shaker(t, v) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = 7000; f.Q.value = .8;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0005, t + .09); s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + .15);
  }

  // ── le compositeur : un morceau neuf à chaque fois ──
  const MODES = [['majeur', [0, 2, 4, 5, 7, 9, 11]], ['mineur', [0, 2, 3, 5, 7, 8, 10]], ['dorien', [0, 2, 3, 5, 7, 9, 10]], ['lydien', [0, 2, 4, 6, 7, 9, 11]], ['mixolydien', [0, 2, 4, 5, 7, 9, 10]]];
  const PC = ['Do', 'Do#', 'Ré', 'Ré#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
  const NEXT = { 0: [3, 4, 5, 1, 2], 1: [4, 0, 3], 2: [5, 3, 0], 3: [4, 0, 1, 5], 4: [0, 5, 3], 5: [3, 1, 4, 0], 6: [0, 2] };   // quels accords peuvent suivre quel accord
  const R4 = [[2, 1, 1], [1, 1, 2], [1.5, .5, 1, 1], [1, 1, 1, 1], [.5, .5, 1, 2], [1, .5, .5, 2], [2, 2], [1, 1, .5, .5, 1]];
  const R3 = [[1, 1, 1], [2, 1], [1.5, .5, 1], [1, 2], [1, .5, .5, 1]];
  const rnd = Math.random, pick = a => a[Math.floor(rnd() * a.length)], mod = (n, m) => ((n % m) + m) % m;
  function compose() {
    const mode = pick(MODES), sc = mode[1], key = Math.floor(rnd() * 12), beats = rnd() < .65 ? 4 : 3, bpm = 58 + Math.floor(rnd() * 26), BARS = 8;
    const ms = rnd() < .5 ? sc.filter((_, i) => i !== 3 && i !== 6) : sc;       // une fois sur deux : gamme pentatonique (rêveuse, sans fausse note)
    const L = ms.length, mid = p => 52 + key + 12 * Math.floor(p / L) + ms[mod(p, L)], pMin = L - 1, pMax = 2 * L + 2;
    const deg = (d, k) => { const i = d + k; return sc[i % 7] + 12 * Math.floor(i / 7); };
    // les accords : une mesure chacun, qui s'enchaînent selon NEXT, et qui retombent sur l'accord de base à la fin
    const degs = [0]; for (let b = 1; b < BARS - 1; b++) degs.push(pick(NEXT[degs[b - 1]])); degs[BARS - 2] = pick([4, 4, 3, 5]); degs.push(0);
    const chords = degs.map(d => ({ root: (key + sc[d]) % 12, notes: [deg(d, 0), deg(d, 2), deg(d, 4), deg(d, 0) + 12].map(x => 43 + key + x), pcs: [deg(d, 0), deg(d, 2), deg(d, 4)].map(x => x % 12) }));
    const nearTone = (pos, pcs) => { let best = pos, bd = 99; for (let p = Math.max(pMin, pos - 6); p <= Math.min(pMax, pos + 6); p++) if (pcs.indexOf(mod(mid(p) - 52 - key, 12)) >= 0) { const d = Math.abs(p - pos) + rnd() * .8; if (d < bd) { bd = d; best = p; } } return best; };
    const STEPS = [-2, -1, -1, 1, 1, 2, 3, -3, 0];
    let pos = L + 2 + Math.floor(rnd() * 3), motif = null; const mel = [];
    for (let b = 0; b < BARS; b++) {
      const ch = chords[b];
      if (b === BARS - 1) { pos = nearTone(pos, [0]); mel.push({ m: mid(pos), d: beats }); break; }     // la dernière mesure : on se pose sur la note de base
      let pat, steps;
      if (motif && (b === 2 || b === 4 || b === 6) && rnd() < .7) { pat = motif.pat; steps = motif.steps; }   // on reprend le motif du début : l'oreille le reconnaît
      else { pat = pick(beats === 4 ? R4 : R3); steps = pat.map((_, i) => i ? pick(STEPS) : 0); }
      pat.forEach((d, i) => {
        if (i === 0) pos = nearTone(Math.max(pMin, Math.min(pMax, pos + pick([-2, -1, 0, 1, 2]))), ch.pcs);     // temps fort : une note de l'accord
        else { pos += steps[i]; if (i === pat.length - 1 && (b === 3 || b === 6)) pos = nearTone(pos, ch.pcs); }   // fin de phrase : on se pose sur l'accord
        if (pos > pMax) pos -= 2 * (pos - pMax); if (pos < pMin) pos += 2 * (pMin - pos);
        pos = Math.max(pMin, Math.min(pMax, pos));
        mel.push((i > 0 && rnd() < .1) ? { r: true, d } : { m: mid(pos), d });
      });
      if (b === 0) motif = { pat, steps };
    }
    return { name: PC[key] + ' ' + mode[0], bpm, beats, bars: BARS, mel, chords };
  }
  function compile() {
    const P = cur = compose(); spb = 60 / P.bpm; const ev = []; let b = 0;
    P.mel.forEach(n => { if (!n.r) ev.push({ b, k: 'm', m: n.m, d: n.d }); b += n.d; });
    P.chords.forEach((c, i) => ev.push({ b: i * P.beats, k: 'c', ch: c, d: P.beats }));
    total = P.bars * P.beats;
    for (let h = 0; h < total; h += .5) ev.push({ b: h, k: 'h', v: (h % P.beats === 0) ? .05 : (h % 1 === 0 ? .028 : .014) });
    ev.sort((x, y) => x.b - y.b); events = ev; ei = 0;
  }
  function tick() {
    if (!ac || !running || ac.state !== 'running') return;
    const now = ac.currentTime;
    while (true) {
      if (ei >= events.length) { t0 = t0 + total * spb + 2.6 + rnd() * 2; compile(); continue; }   // fini : un nouveau morceau, jamais le même
      const e = events[ei], t = t0 + e.b * spb; if (t > now + .4) break;
      if (e.k === 'm') { pluck(hz(e.m), t, Math.min(2.6, 1 + e.d * spb * .9), .55 + .35 * Math.min(1, e.d / 2)); vis.push({ t, k: 's', i: Math.max(0, Math.min(13, Math.round((e.m - 57) / 30 * 13))) }); }
      else if (e.k === 'c') { pad(e.ch.notes, t, e.d * spb); vis.push({ t, k: 'c', i: e.ch.root }); }
      else shaker(t, e.v);
      ei++;
    }
  }
  function begin() { if (!ac) return; compile(); t0 = ac.currentTime + 1.2; vis = []; }

  return {
    start() {
      if (running) return; if (!ensure()) return;
      running = true; if (ac.state === 'suspended') ac.resume().catch(() => {});
      begin(); clearInterval(timer); timer = setInterval(tick, 80);
    },
    stop() {
      running = false; clearInterval(timer); vis = [];
      if (ac && master) { master.gain.cancelScheduledValues(ac.currentTime); master.gain.setTargetAtTime(0, ac.currentTime, .25); }
    },
    next() { if (!ac || !running) return; compile(); t0 = ac.currentTime + .5; vis = []; },   // un autre morceau, inventé sur le moment
    name() { return cur ? cur.name : ''; },
    // dt : secondes ; near : 0..1 (1 = tu es à côté de l'instrument, 0 = au fond de la salle)
    update(dt, near) {
      for (let i = 0; i < strip.length; i++) strip[i] = Math.max(0, strip[i] - dt * 1.7);
      for (let i = 0; i < btn.length; i++) btn[i] = Math.max(0, btn[i] - dt * .45);
      if (!ac || !running) return { strip, btn };
      const now = ac.currentTime;
      for (let i = vis.length - 1; i >= 0; i--) if (vis[i].t <= now) { if (vis[i].k === 's') strip[vis[i].i] = 1; else btn[vis[i].i] = 1; vis.splice(i, 1); }
      let vol = .7; try { const A = window.IllusionAudio; if (A && A.getVolume) vol = A.getVolume(); } catch (e) { /* tant pis */ }
      nearK += (near - nearK) * Math.min(1, dt * 2);
      master.gain.setTargetAtTime(vol * (.35 + .65 * nearK) * 1.1, now, .35);
      return { strip, btn };
    }
  };
}

// ═══ LE GUIDE : ce que dit le chat selon l'endroit (anglais, effets {shake:} {wave:} {gold:} {blue:} {pink:}, | = pause) ═══
// Chaque liste tourne sans répéter une phrase tant qu'il en reste d'autres (fresh() du chat, mémorisé d'une partie à l'autre).
const GUIDE = {
  arcOpen: ['Just open the door on the side| to get out.'],
  arcRun: ['Running in this tunnel| would be {gold:really} fun.'],
  arcExit: ['The exit is on the other side.'],
  hallArrive: ['So green.| So quiet.| {blue:School is over forever.}', 'A hallway.| The light is at the end.| Walk.', 'The floor remembers the window.| Look down.'],
  hallDoor: ['A glass door.| I can smell {gold:leaves.}', 'It opens by itself.| Polite door.', 'Something grows on the other side.'],
  hallIdle: ['The other doors are asleep.| Leave them.', 'The window is waiting.| So am I.'],
  metroArrive: ['A train.| It stopped a very long time ago.', 'The {gold:butterflies} took every seat.', 'Mind the gap.| Mind the ferns.| Mind everything.'],
  metroIdle: ['No next station.| Only leaves.', 'Listen.| Wings.| {wave:Thousands of them.}', 'I could nap here for a hundred years.'],
  bedArrive: ['A bedroom.| Whose,| I wonder.', 'The train let us off somewhere warm.| {gold:Look up.}', 'Another dream.| Same rules.| There is no way out,| only forward.'],
  // chute avec le joueur
  fallStart: ['{shake:I told you!}| Oh no,| I am coming too!', '{shake:Not the hole!}| Not the hole!', '{shake:Hold on!}| I am right behind you!', 'Of course.| Of course you opened it.| {shake:Aaaa!}', 'The floor is leaving us!', '{wave:Mrrrooow!}| This is the part I hate.', 'I knew it.| I {shake:knew} it.', 'Do not let go of me!| Or I of you!'],
  fallMid: ['Remember,| cats land on their feet!| Usually!', 'Tail tucked.| Eyes closed.| {shake:Breathe!}', 'Down,| down,| down...| {blue:Do not look at the walls.}', 'If we hit the bottom,| I was never scared.', '{wave:Falling is just flying with bad planning.}', 'Stay close!| The dream catches the rest!', 'This hole is longer than the house!'],
  land: ['Ow.| Everyone alright?| ...Good.', '{shake:Ow.}| That goes on my list.', 'Four paws.| I told you.| Mostly.', 'We are down.| {blue:Breathe.}| It is only a dream.', 'That was a long way down.| Let me fix my tie.', 'Still in one piece.| Do not move yet.', '...I am fine.| I meant to land like that.'],
  caughtUp: ['You came after me.| {gold:You caught up.}', 'There you are.| I was waiting at the bottom.'],
  netGot: ['{gold:You have the net!}| Now,| gently.'],
  netMiss: ['Almost!| Get closer| and try again.', 'It is quick.| Look right at it,| then swing.'],
  netDone: ['{gold:You caught it!}| {wave:Look at me go!}', '{wave:Blue butterfly,| blue butterfly!}| Thank you!'],
  winPush: ['{shake:Hey!}| You are pushing me!', '{shake:Whoa!}| I am standing on a ledge here!', 'Excuse me?| {shake:That is my whole body} you are pushing.', 'We were talking!| {shake:Stop shoving.}', '{shake:Careful!}| It is a long way down.| Probably.', 'Push me again| and I will remember it| {gold:forever.}'],
  winBack: ['Thank you.| My tie nearly went out the window.', 'Much better.| Now,| where was I?', 'There.| Personal space.'],
  winGo: ['All right.| {gold:Now} we can go.| Watch me.', 'Good talk.| The window is the way.| I go first.'],
  catFirst: ['There you are.| I kept the fog warm for you.', 'What took you so long?| I have already counted the stairs.', 'You made it.| Good.| This place likes company.'],
  youFirst: ['{shake:Hey!}| You got here before me.| Wait for me!', 'Wait up!| My legs are {gold:very} short.', 'You went through without me.| {blue:I did not like that.}'],
  calm: ['I am never flying again.| Ever.', 'Ground.| Lovely,| boring ground.', 'Do not tell anyone| that I screamed.'],
  walkOk: ['Good.| I want to feel the grass a bit.| Say when.', 'A little walk, then.| The door is not going anywhere.'],
  goOk: ['Then follow me.| It is right there,| it always was.', 'Straight to the black door.| Keep up.'],
  noAnswer: ['No rush.| We can just walk.'],
  comeBack: ['{wave:Hellooo?}| I went through and you did not.| The door is {gold:that} way.'],
  windowGo: ['Wait!| I am coming!', 'Through the window?| Fine.| After you.', '{wave:Here we go...}', 'Brave.| Or foolish.| I will follow.', 'The sky is not glass.| Probably.| Go on.'],
  // la pièce aux yeux
  roomIntro: ['You are asleep.| All of this is your dream.| Stay near me.', 'This room is not real.| You are dreaming it.| I will help you leave.', 'You are inside a dream.| Your imagination made me,| to show you the way out.', 'Do not be afraid.| You are only dreaming.| I know the way out.'],
  roomWindow: ['That window.| The sky inside it is the exit.', 'The window leads out.| Out is forward.| Dreams are like that.', 'Step through the glass.| It is not glass.| Probably.', 'Fresh air is through there.| I can smell grass.', 'The frame is crooked on purpose.| Walk straight in anyway.', 'The way out is right here.| Unless you want to stay with the eyes.'],
  roomTv: ['The TV is only snow.| Do not wait for a show.', 'Static.| The sound of nobody in particular.', 'It is on,| but nothing is playing.| Typical.', 'Old TVs keep something alive in the dark.| The glow.', 'Do not touch the cable.| I did once.| {shake:Never again.}', 'The static hums.| Hum with it.| It helps.', 'Snow on a screen is a sky,| seen from the inside.'],
  roomEyes: ['They blink when you blink.| Or just after.', 'Eyes in the wall.| Only paint.| Mostly.', '{shake:Do not stare back.}', 'They look kind,| in a tired way.', 'Keep walking.| They only follow what stops.', 'The room remembers being watched.', 'Blink first.| You win.'],
  roomBeam: ['A smiley painted on a beam.| It smiles at everyone equally.', 'The beam holds the room up.| The smile holds the beam up.', 'That smile is older than the room.', 'Do not lean on it.| It is not that strong.', 'Someone painted that in a hurry.| Or in a good mood.', 'A smile does not mean it is okay.| Remember that.'],
  roomRubble: ['Bricks and dust.| The room is slowly forgetting itself.', 'Mind your paws.| Rubble everywhere.', 'Broken pieces.| Every dream keeps a few.', 'Walk around the rubble.| I would rather not carry you.', 'Dust,| wires,| bricks.| A very tidy mess.', 'The mess gathers at the walls.| Like sleepers do.'],
  roomFrames: ['Crooked frames.| Nothing in them.| That is the picture.', 'The frames hang crooked so you tilt your head.| Smart room.', 'An empty frame is a memory somebody took.', 'Do not straighten them.| They like it like that.', 'Two frames,| zero photographs.| I counted.'],
  roomClouds: ['Clouds on the floor?| Mind where you step.', 'Clouds indoors.| That is how you know it is a dream.', 'Do not try to sit on them.', 'They drift when you are not looking.', 'Soft clouds,| hard floor.| Fair deal.'],
  roomCeiling: ['Beams on the ceiling.| Nothing hangs there.| Yet.', 'The ceiling is higher than it looks.', 'Stop looking up.| That is only where we fell from.', 'Somewhere up there is the hole.| Do not ask how we get back.'],
  roomIdle: ['The exit is the window.| The crooked one.', 'Take your time.| But the window is waiting.', 'Walk toward the sky window.| I will be there.', 'Dreamcore rooms never end.| This one does.| By the window.', 'You are standing still.| That is how the eyes find you.', 'Whenever you are ready.| The window is not going anywhere.', 'Look for the bright part.| That is the way out.'],
  // la prairie
  hillArrive: ['Oh.| {gold:Outside.}| Take a breath.', 'A meadow.| Nobody mowed it.| Nobody ever will.', 'Look at that sky.| It is a memory of a sky.', 'Dreamcore again.| Wider this time.', 'See the road?| Roads in dreams always go somewhere.', 'Grass,| wind,| nothing.| This is as quiet as dreams get.'],
  hillRoadHint: ['Follow the road.| I will walk ahead.', 'The dirt road leads to a door.| A black one.', 'Stay on the road.| The grass goes on forever.| The road does not.', 'This way.| Short legs,| but fast.', 'There is a door at the end of the road.| Do not ask what is behind it.', 'Keep walking.| I know the way.'],
  hillWalk: ['Nice walk.| The grass never gets tired of you.', 'You can walk as far as you like.| The world follows you.', '{wave:Hmm-hmm-hmm...}| Do not tell anyone I hum.', 'The ground moves under us.| Do not think about it.', 'The wind never changes.| The road does.', 'Two ruts and a strip of grass.| A good road.', 'No houses,| no people.| Just us and the clouds.', 'Dream meadows have no fences.| That is what makes them scary.', 'Listen.| That is the sound of nothing happening.'],
  hillOff: ['You wandered off the road.| Cats never do that.', 'The road is that way.| The grass leads nowhere.', 'There is nothing out here.| I checked.| For miles.', 'Come back to the road.| The door will not move.', 'Lost?| Follow me back to the dirt.'],
  hillDoor: ['There.| The black door.| Do you feel it looking at you?', 'That door stands alone.| Doors in dreams always do.', 'Black as a closed eye.| It leads to a park.', 'That door is the reason for the road.', 'Whatever is behind it,| you will remember.| Not always happily.', 'Walk through it.| I will be right behind you.| Honest.'],
  hillDoorNear: ['Do not knock.| Just walk in.', 'One step,| and the dream changes.| Ready?', 'I will go first.| No,| you go first.| No,| together.', 'The door is open,| in its own way.', 'Take a breath.| It is only a park.', 'Stand still a moment.| Then step through.'],
  hillIdle: ['The door is straight ahead,| along the road.', 'You can stand here forever.| The sky does not mind.', 'The black door is further than it looks.', 'We will not find the end by standing here.', 'Take your time,| but not all of it.', 'Look ahead.| Not at your feet.'],
  hillBack: ['That way is only grass.| The door is the other way.', 'You are walking away from the door.| I will wait.', 'Turn around.| The road goes the other way.', 'Back there is nothing.| And more nothing.'],
  hillLong: ['You have walked quite far.| This meadow never ends.| Be careful.', 'Dreams have no edges.| You can walk until your legs give up.', 'Still walking?| The door is where the road ends.', 'Distance means little here.| The door gets closer when you decide.'],
  hillSky: ['That cloud on the horizon is huge.| It watches over the door.', 'Clouds here are not weather.| They are memories of clouds.', 'Do not stare at the sun.| It is not even there.', 'The sky is the colour of a very old photo.', 'A cloud like that is rarer than a good nap.'],
  // le parc
  parkArrive: ['...You cannot leave.| That is what it says.', 'Stairs that go up,| and come back down here.', 'The sun has not moved.| It will not.', 'Fog,| stairs,| and a pink sky.| Stay close.'],
  parkSlide: ['The slide.| Walk to the ladder,| behind it.', 'Go on.| Climb it.| I will watch.', 'Slides go one way.| Like days.'],
  parkSign: ['The yellow sign.| Words wiped by weather.| Or by me.', 'Signs in dreams never say anything.| They just wait.', 'It looks like a warning.| I trust it.', 'Yellow means pay attention.| So.| Attention.'],
  parkRack: ['A bike rack.| Where did the bikes go?', 'That curved bar holds bikes.| Today it holds nothing.', 'Empty racks make me sad.| Do not tell anyone.', 'Even the bike rack is waiting for someone.'],
  parkPost: ['A stone post.| It marks something.| Maybe the end.', 'The stone is cold.| I would not lean on it.', 'Ancient or yesterday.| No one knows.', 'That post has seen everyone who ever left.'],
  parkWall: ['The low wall.| Sit on it,| if you can find the seat.', 'A wall at the edge of the park.| Past it:| nothing.', 'Concrete,| low,| patient.| Like me.', 'Walls like that are for sitting and thinking.'],
  parkHouses: ['Windows,| and not a single light.| Dreamcore.', 'Someone lives there,| I am sure.| In a different dream.'],
  parkSky: ['A pink sky.| It never gets darker.'],
  parkIdle: ['The sun is waiting.| So are we.', 'Climb it,| if you like.| I will watch.', 'The fog has no end.'],
  parkEdge: ['There is nothing past the fog.', 'You cannot leave.| Turn back.'],
  // partout
  dreamIdle: ['Dreamcore is just a feeling.| A place that is almost familiar.', 'A dream is a house your mind builds at night.', 'These places are real in one way.| They are remembered.', 'In dreamcore,| empty means someone just left.', 'Nothing here is old.| Nothing here is new.', 'If it feels like you have been here,| you have.| Once.'],
  pet: ['Hm.| Not now.| We are in a dream.', '{wave:Purrrr...}| Even dream cats purr.', 'You are warm here too.| Strange.', 'Careful.| Dream fur gets everywhere.', 'Behind the ear.| Not that one.| The other.', 'I am real.| Mostly.| Do not test it.', 'Pet me again and I will wake you up.']
};

const ARC_PHOTO = 'data:image/jpeg;base64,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';
// ═══ LA GALERIE MARCHANDE : un vrai lieu en 3D (murs, boutique d'angle, colonne, plafond, lampe, collisions).
// Ses textures viennent de TA photo : vue depuis le point d'arrivée, l'image est exactement la photo ; en marchant,
// les murs, la boutique et le sol sont de vraies surfaces (parallaxe, collisions). Là où la photo ne voit rien (derrière
// toi, côtés), une texture tirée de la photo prend le relais. Deux portes noires (devant et derrière) bouclent le lieu.
// Repère « photo-mètres » : arrivée en (0,0), on regarde vers -z, l'appareil est à 1,45 m ; le tout est agrandi de ARC.s (œil à 1,7 m).
const ARC = { s: 1.7 / 1.45 };
const HALL = { x0: -1.9, x1: 2.2, z0: 2.4, z1: -16, h: 8, door: [-0.75, 0.95] };
const A_CAM = 1.45, A_F = 480 / Math.tan(31 * Math.PI / 180), A_PITCH = 0.037;
// contour de la galerie (sens libre) : mur de gauche, colonne, mur de fond oblique + porte noire, flanc de la boutique, biseau, devanture, mur de droite, retour
const A_HALL = [[-1.46, 3.4], [-0.91, -2.04], [-0.72, -2.89], [-1.5, -7.45], [-1.35, -8.5], [-1.22, -9.0], [0.02, -9.0], [0.04, -5.82],
  [0.39, -5.18], [1.55, -4.77], [1.75, -3.88], [1.95, -2.9], [2.1, -1.5], [2.1, 3.4]];
const A_DOOR = [[-1.22, -9.0], [0.02, -9.0]];            // le bout de la ruelle : ouvert sur la galerie suivante
const A_BACK = { z: 3.4, x0: 0.28, x1: 1.52 };        // passage derrière toi (même largeur que celui du fond)
const A_SIDE = [[1.55, -4.77], [1.75, -3.88]], A_SIDE_H = 1.85;   // la porte à loquet, à droite du rideau : la SORTIE
// boucle sans coupure : le passage du fond d'une galerie EST le passage arrière de la suivante (rotation LOOP.a)
const LOOP = (() => { const s = ARC.s, [p, q] = A_DOOR, dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz), out = [dz / l, -dx / l];
  return { a: Math.atan2(-out[0], -out[1]), D: [(p[0] + q[0]) / 2 * s, (p[1] + q[1]) / 2 * s], B: [(A_BACK.x0 + A_BACK.x1) / 2 * s, A_BACK.z * s],
    out, along: [dx / l, dz / l], half: l / 2 * s }; })();
// le couloir vert, placé derrière la porte à loquet : arrivée du couloir = SIDE.O, tourné de SIDE.a
const SIDE = (() => { const s = ARC.s, [p, q] = A_SIDE, dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz), out = [dz / l, -dx / l];
  const M = [(p[0] + q[0]) / 2 * s, (p[1] + q[1]) / 2 * s];
  return { a: Math.atan2(-out[0], -out[1]), M, out, along: [dx / l, dz / l], half: l / 2 * s, O: [M[0] + out[0] * HALL.z0, M[1] + out[1] * HALL.z0] }; })();
const rotY = (x, z, a) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];
const A_LAMP = [-0.21, 2.6, -3.12], A_COL = [-0.70, -2.93, 0.17];
const aCeil = z => z > -3.2 ? 2.9 : z > -6.2 ? 2.9 + (-3.2 - z) / 3 * 1.2 : 4.1;
const A_SHOP_H = 1.85, A_BAND_H = 2.45;                 // rideau métallique puis bandeau (sous le plafond bas)

// collisions + portes (coordonnées du jeu, c.-à-d. photo-mètres × s)
function arcadeStep(x, z, open) {
  const s = ARC.s, R = 0.32, P = A_HALL.map(([a, b]) => [a * s, b * s]), n = P.length;
  let area = 0; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const sg = area > 0 ? 1 : -1;
  const dseg = (px, pz, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz, t = clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / l2, 0, 1);
    const cx = a[0] + dx * t, cz = a[1] + dz * t; return [Math.hypot(px - cx, pz - cz), cx, cz, t]; };
  // passages de la boucle : on marche à travers, puis on est replacé à l'identique dans la galerie voisine (invisible)
  { const u = (x - LOOP.D[0]) * LOOP.along[0] + (z - LOOP.D[1]) * LOOP.along[1], v = (x - LOOP.D[0]) * LOOP.out[0] + (z - LOOP.D[1]) * LOOP.out[1];
    if (Math.abs(u) < LOOP.half - 0.15 && v > -0.45 && v < 1) { const w = clamp(u, -LOOP.half + 0.3, LOOP.half - 0.3);
      return { x: x + LOOP.along[0] * (w - u), z: z + LOOP.along[1] * (w - u), exit: v > 0.4 ? 1 : 0 }; } }
  { const u = x - LOOP.B[0], v = z - LOOP.B[1];
    if (Math.abs(u) < LOOP.half - 0.15 && v > -0.45 && v < 1) return { x: LOOP.B[0] + clamp(u, -LOOP.half + 0.3, LOOP.half - 0.3), z, exit: v > 0.4 ? 2 : 0 }; }
  if (open > 0.7) { const u = (x - SIDE.M[0]) * SIDE.along[0] + (z - SIDE.M[1]) * SIDE.along[1], v = (x - SIDE.M[0]) * SIDE.out[0] + (z - SIDE.M[1]) * SIDE.out[1];
    if (Math.abs(u) < SIDE.half && v > -0.45 && v < 1) { const w = clamp(u, -SIDE.half + 0.28, SIDE.half - 0.28);
      return { x: x + SIDE.along[0] * (w - u), z: z + SIDE.along[1] * (w - u), exit: v > 0.4 ? 3 : 0 }; } }
  { let inside = false;                                      // hors du contour (téléportation, saut) : on ramène au bord le plus proche
    for (let i = 0, j = n - 1; i < n; j = i++) if (((P[i][1] > z) !== (P[j][1] > z)) && (x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0])) inside = !inside;
    if (!inside) { let best = 1e9, bx = x, bz = z; for (let i = 0; i < n; i++) { const r = dseg(x, z, P[i], P[(i + 1) % n]); if (r[0] < best) { best = r[0]; bx = r[1]; bz = r[2]; } } x = bx; z = bz; } }
  for (let it = 0; it < 4; it++) {
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      const nx = -sg * dz / l, nz = sg * dx / l;            // normale vers l'intérieur
      const [d, cx, cz] = dseg(x, z, a, b), side = (x - a[0]) * nx + (z - a[1]) * nz;
      if (d < R) { if (side >= 0 && d > 1e-5) { x = cx + (x - cx) / d * R; z = cz + (z - cz) / d * R; } else { x = cx + nx * R; z = cz + nz * R; } }
    }
    const cx = A_COL[0] * s, cz = A_COL[1] * s, r = A_COL[2] * s + R, dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);   // la colonne
    if (d < r && d > 1e-5) { x = cx + dx / d * r; z = cz + dz / d * r; }
  }
  return { x, z, exit: 0 };
}

function createArcade() {
  const s = ARC.s, g = new THREE.Group(); g.visible = false;
  const root = new THREE.Group(); root.scale.setScalar(s); g.add(root);
  let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;

  // ── la photo (sans la lampe, qui devient un vrai objet) + des textures de secours découpées dans la photo ──
  const mkCv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const mkTex = (c, rx, ry) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = rx ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.wrapT = ry ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = 8; return t; };
  const pc = mkCv(720, 960), ptex = mkTex(pc, 0, 0);
  const cFloor = mkCv(256, 128), cWall = mkCv(256, 256), cCarpet = mkCv(128, 64), cCeil = mkCv(128, 128);
  const tFloor = mkTex(cFloor, 1, 1), tWall = mkTex(cWall, 1, 0), tCarpet = mkTex(cCarpet, 1, 1), tCeil = mkTex(cCeil, 1, 1);
  const grain = (c, w, h, n, a) => { for (let i = 0; i < n; i++) { c.fillStyle = rnd() < 0.5 ? 'rgba(220,230,150,' + a * rnd() + ')' : 'rgba(0,0,0,' + a * 1.3 * rnd() + ')'; c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); } };
  { const c = cCeil.getContext('2d'); c.fillStyle = '#7d8546'; c.fillRect(0, 0, 128, 128); grain(c, 128, 128, 900, 0.3); tCeil.needsUpdate = true; }
  const img = new Image();
  img.onload = () => {
    pc.getContext('2d').drawImage(img, 0, 0, 720, 960); ptex.needsUpdate = true;
    cFloor.getContext('2d').drawImage(img, 430, 835, 270, 120, 0, 0, 256, 128); tFloor.needsUpdate = true;
    const w = cWall.getContext('2d'); w.fillStyle = '#2a2e14'; w.fillRect(0, 0, 256, 256);
    w.drawImage(img, 446, 400, 150, 250, 0, 90, 256, 166);                 // rideau de la boutique : lames horizontales
    w.fillStyle = 'rgba(0,0,0,.35)'; w.fillRect(0, 90, 256, 166);
    w.drawImage(img, 640, 420, 60, 40, 0, 0, 256, 90); w.fillStyle = 'rgba(0,0,0,.55)'; w.fillRect(0, 0, 256, 90);   // haut du mur
    tWall.needsUpdate = true;
    cCarpet.getContext('2d').drawImage(img, 470, 300, 140, 38, 0, 0, 128, 64); tCarpet.needsUpdate = true;
  };
  img.src = ARC_PHOTO;

  const ps = Math.sin(A_PITCH), pco = Math.cos(A_PITCH), f1 = v => v.toFixed(5);
  const LAMPV = `vec3(${A_LAMP.map(f1).join(',')})`;
  const mk = (fb, fbRep, proj, tint) => {
    const m = new THREE.MeshBasicMaterial({ map: ptex, fog: false, toneMapped: false, side: THREE.DoubleSide });
    m.onBeforeCompile = sh => {
      sh.uniforms.fbMap = { value: fb };
      sh.vertexShader = 'varying vec3 vL; varying vec3 vNl; varying vec2 vFb;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vL = position; vNl = normal; vFb = uv;');
      sh.fragmentShader = 'varying vec3 vL; varying vec3 vNl; varying vec2 vFb; uniform sampler2D fbMap;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
        vec3 dd = vL - vec3(0.0, ${f1(A_CAM)}, 0.0);
        float dep = max(-dd.y * ${f1(ps)} - dd.z * ${f1(pco)}, 0.05);
        float yc = dd.y * ${f1(pco)} - dd.z * ${f1(ps)};
        vec2 q = vec2((360.0 + ${f1(A_F)} * dd.x / dep) / 720.0, 1.0 - (480.0 - ${f1(A_F)} * yc / dep) / 960.0);
        float vis = step(0.03, dot(normalize(vNl), normalize(vec3(0.0, ${f1(A_CAM)}, 0.0) - vL)));
        vec2 ed = min(q, 1.0 - q);
        float inside = ${proj ? '1.0' : '0.0'} * vis * smoothstep(0.0, 0.02, min(ed.x, ed.y)) * step(0.0, dep - 0.06);
        vec3 ph = texture2D(map, clamp(q, 0.002, 0.998)).rgb;
        float dl = distance(vL, ${LAMPV});
        float lf = 0.34 + 1.0 / (1.0 + dl * dl * 0.5);
        vec3 fb = texture2D(fbMap, vFb * vec2(${f1(fbRep[0])}, ${f1(fbRep[1])})).rgb * lf * vec3(${tint});
        diffuseColor.rgb *= mix(fb, ph, inside);`);
    };
    m.customProgramCacheKey = () => 'galerie3d-' + fbRep.join('x') + '-' + proj + '-' + tint; return m;
  };
  const MAT = {
    wall: mk(tWall, [1, 1], true, '1.0,1.0,1.0'), floor: mk(tFloor, [1, 1], true, '0.95,0.95,0.9'), ceil: mk(tCeil, [1, 1], true, '0.55,0.55,0.55'),
    carpet: mk(tCarpet, [1, 1], true, '1.0,1.0,1.0'), back: mk(tWall, [1, 1], false, '0.8,0.8,0.8')
  };
  const flat = (color, extra) => new THREE.MeshBasicMaterial(Object.assign({ color, fog: false, toneMapped: false, side: THREE.DoubleSide }, extra || {}));

  // ── constructeur de maillages : une liste de quads (a,b,c,d en [x,y,z]) + normale vers l'intérieur ──
  const meshes = new Map();
  const quad = (mat, a, b, c, d, n, uvs) => {
    let m = meshes.get(mat); if (!m) { m = { p: [], u: [], n: [] }; meshes.set(mat, m); }
    const U = uvs || [[0, 0], [1, 0], [1, 1], [0, 1]];
    [0, 1, 2, 0, 2, 3].forEach(i => { const v = [a, b, c, d][i]; m.p.push(v[0], v[1], v[2]); m.u.push(U[i][0], U[i][1]); m.n.push(n[0], n[1], n[2]); });
  };
  const area = A_HALL.reduce((t, a, i) => { const b = A_HALL[(i + 1) % A_HALL.length]; return t + a[0] * b[1] - b[0] * a[1]; }, 0), sg = area > 0 ? 1 : -1;
  const inN = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return [-sg * dz / l, 0, sg * dx / l]; };
  const zbreaks = [-3.2, -6.2];
  // bande de mur de a à b, de y0 à y1 (fonction de z), découpée aux cassures du plafond
  const strip = (mat, a, b, y0, y1, off, along0) => {
    const n = inN(a, b), len = Math.hypot(b[0] - a[0], b[1] - a[1]); let ts = [0, 1];
    zbreaks.forEach(zb => { const t = (zb - a[1]) / (b[1] - a[1]); if (isFinite(t) && t > 0.001 && t < 0.999) ts.push(t); }); ts.sort((p, q) => p - q);
    const at = (t, y) => [a[0] + (b[0] - a[0]) * t + n[0] * (off || 0), y, a[1] + (b[1] - a[1]) * t + n[2] * (off || 0)];
    for (let i = 0; i < ts.length - 1; i++) { const t0 = ts[i], t1 = ts[i + 1], z0 = a[1] + (b[1] - a[1]) * t0, z1 = a[1] + (b[1] - a[1]) * t1;
      const ya = typeof y1 === 'function' ? y1(z0) : y1, yb = typeof y1 === 'function' ? y1(z1) : y1;
      const u0 = ((along0 || 0) + len * t0) / 1.4, u1 = ((along0 || 0) + len * t1) / 1.4;
      quad(mat, at(t0, y0), at(t1, y0), at(t1, yb), at(t0, ya), n, [[u0, y0 / 2.75], [u1, y0 / 2.75], [u1, yb / 2.75], [u0, ya / 2.75]]); }
  };
  const flatPoly = (mat, poly, yfn, n, uvk) => {   // sol / plafond : bandes entre les cassures, puis triangulation
    const cuts = [10, ...zbreaks, -12];
    for (let k = 0; k < cuts.length - 1; k++) {
      const hi = cuts[k], lo = cuts[k + 1];
      let out = poly; const clip = (pts, keep) => { const r = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], ia = keep(a), ib = keep(b);
        if (ia) r.push(a); if (ia !== ib) { const t = (keep.z - a[1]) / (b[1] - a[1]); r.push([a[0] + (b[0] - a[0]) * t, keep.z]); } } return r; };
      const kHi = p => p[1] <= hi; kHi.z = hi; const kLo = p => p[1] >= lo; kLo.z = lo;
      out = clip(out, kHi); if (out.length < 3) continue; out = clip(out, kLo); if (out.length < 3) continue;
      const tri = THREE.ShapeUtils.triangulateShape(out.map(p => new THREE.Vector2(p[0], p[1])), []);
      tri.forEach(t => { const [a, b, c] = t.map(i => out[i]); const mm = (() => { let m = meshes.get(mat); if (!m) { m = { p: [], u: [], n: [] }; meshes.set(mat, m); } return m; })();
        [a, b, c].forEach(v => { mm.p.push(v[0], yfn(v[1]), v[1]); mm.u.push(v[0] / uvk[0], v[1] / uvk[1]); mm.n.push(n[0], n[1], n[2]); }); });
    }
  };
  const ceilPoly = [[-1.46, 3.4], [-0.91, -2.04], [-0.72, -2.89], [-1.5, -7.45], [-1.35, -8.5], [-1.22, -9.0], [0.02, -9.0], [1.75, -9.0], [1.75, -3.88], [1.95, -2.9], [2.1, -1.5], [2.1, 3.4]];
  flatPoly(MAT.floor, A_HALL, () => 0, [0, 1, 0], [1.4, 0.8]);
  flatPoly(MAT.ceil, ceilPoly, aCeil, [0, -1, 0], [1.6, 1.6]);

  // ── murs : arête par arête ──
  const N = A_HALL.length;
  for (let i = 0; i < N; i++) {
    const a = A_HALL[i], b = A_HALL[(i + 1) % N];
    if (i === 6) {                                                  // D → F : flanc de la boutique, toute hauteur
      strip(MAT.wall, a, b, 0, aCeil); continue; }
    if (i === 7 || i === 8) {                                       // biseau et devanture : rideau, puis bandeau en saillie
      strip(MAT.wall, a, b, 0, A_SHOP_H);
      strip(MAT.carpet, a, b, A_SHOP_H, A_BAND_H, 0);
      continue; }
    if (i === 9) {                                                  // la porte à loquet : ouverture, bandeau, haut du mur
      strip(MAT.wall, a, b, A_SIDE_H, A_SHOP_H + 0.001); strip(MAT.carpet, a, b, A_SHOP_H, A_BAND_H, 0); strip(MAT.wall, a, b, A_BAND_H, aCeil);
      continue; }
    if (i === 5) { strip(MAT.wall, a, b, 2.9, aCeil); continue; }   // passage du fond : ouvert sur la galerie suivante
    if (i === 13) {                                                 // derrière toi : ouvert sur la galerie précédente
      const x0 = A_BACK.x0, x1 = A_BACK.x1, z = A_BACK.z;
      strip(MAT.back, a, [x1, z], 0, aCeil); strip(MAT.back, [x0, z], b, 0, aCeil);
      continue; }
    strip(i >= 10 && i <= 12 ? MAT.wall : MAT.wall, a, b, 0, aCeil);
  }
  // la face beige au-dessus de la boutique, et sa fermeture à droite
  quad(MAT.wall, [0.04, A_BAND_H, -6.0], [1.75, A_BAND_H, -6.0], [1.75, 4.06, -6.0], [0.04, 4.06, -6.0], [0, 0, 1], [[0, 0.9], [1.2, 0.9], [1.2, 1.4], [0, 1.4]]);
  quad(MAT.wall, [1.75, A_BAND_H, -6.0], [1.75, A_BAND_H, -4.2], [1.75, 4.0, -4.2], [1.75, 4.06, -6.0], [-1, 0, 0]);

  // la colonne (vrai volume) et son retour
  { const [cx, cz, r] = A_COL, h = aCeil(cz);
    [[-r, -r, r, -r], [r, -r, r, r], [r, r, -r, r], [-r, r, -r, -r]].forEach(([x0, z0, x1, z1]) => {
      const nx = (z1 - z0) , nz = -(x1 - x0), l = Math.hypot(nx, nz);
      quad(MAT.wall, [cx + x0, 0, cz + z0], [cx + x1, 0, cz + z1], [cx + x1, h, cz + z1], [cx + x0, h, cz + z0], [nx / l, 0, nz / l], [[0, 0], [0.25, 0], [0.25, 1], [0, 1]]); }); }

  meshes.forEach((m, mat) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(m.p, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(m.u, 2)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(m.n, 3));
    const me = new THREE.Mesh(geo, mat); me.frustumCulled = false; root.add(me);
  });

  // ── la lampe : un vrai objet suspendu (la photo n'en garde que le reflet) ──
  const halo = (() => { const c = mkCv(64, 64), x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  { const dg = new THREE.SphereGeometry(0.19, 28, 12, 0, Math.PI * 2, 0, Math.PI * 0.62); dg.scale(1, 0.42, 1);
    const sh = new THREE.Mesh(dg, flat(0xffffff)); sh.position.set(A_LAMP[0], A_LAMP[1], A_LAMP[2]); sh.rotation.x = Math.PI; root.add(sh);
    const dome = new THREE.Mesh(new THREE.CircleGeometry(0.185, 28), flat(0xffffff)); dome.rotation.x = Math.PI / 2; dome.position.set(A_LAMP[0], A_LAMP[1] - 0.001, A_LAMP[2]); root.add(dome);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, aCeil(A_LAMP[2]) - A_LAMP[1], 6), flat(0x1b1f09)); cord.position.set(A_LAMP[0], (aCeil(A_LAMP[2]) + A_LAMP[1]) / 2, A_LAMP[2]); root.add(cord);
    [[1.5, 1.1, 0.6], [4.2, 3.0, 0.16]].forEach(([w, h, a]) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: 0xe6ffb4, transparent: true, opacity: a, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      sp.scale.set(w, h, 1); sp.position.set(A_LAMP[0], A_LAMP[1] + 0.08, A_LAMP[2]); root.add(sp); }); }

  // ── l'enseigne : 出口 (sortie en japonais), EXIT dessous, à la place de celle du magasin ──
  { const c = mkCv(512, 320), x = c.getContext('2d'); x.fillStyle = '#0d1208'; x.fillRect(0, 0, 512, 320); x.strokeStyle = '#d8f07a'; x.lineWidth = 10; x.strokeRect(12, 12, 488, 296);
    x.fillStyle = '#f0ffb8'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = 'bold 150px "Noto Sans JP","Hiragino Kaku Gothic ProN","Yu Gothic",Meiryo,sans-serif'; 
    x.fillText('出口', 256, 168);
    const dir = new THREE.Vector3((474 - 360) / A_F, 0, 0), yc = (480 - 366) / A_F;          // rayon vers l'ancienne enseigne (pixel de la photo)
    dir.y = yc * pco - ps; dir.z = -yc * ps - pco;
    const a = A_HALL[8], b = A_HALL[9], n = inN(a, b), eye = new THREE.Vector3(0, A_CAM, 0);
    const k = ((a[0] + n[0] * 0.09 - eye.x) * n[0] + (a[1] + n[2] * 0.09 - eye.z) * n[2]) / (dir.x * n[0] + dir.z * n[2]);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.41), flat(0xffffff, { map: mkTex(c, 0, 0) }));
    sign.position.copy(eye).addScaledVector(dir, k); sign.rotation.y = Math.atan2(n[0], n[2]); root.add(sign); }

  // ── la porte à loquet : son battant garde l'image de la photo, même quand il tourne ──
  const project = (X, Y, Z) => { const dy = Y - A_CAM, dep = Math.max(-dy * ps - Z * pco, 0.05), yc = dy * pco - Z * ps;
    return [(360 + A_F * X / dep) / 720, 1 - (480 - A_F * yc / dep) / 960]; };
  const [pa, pb] = A_SIDE, ex = pb[0] - pa[0], ez = pb[1] - pa[1], W = Math.hypot(ex, ez), sn = inN(pa, pb);
  const geo = new THREE.PlaneGeometry(W, A_SIDE_H, 12, 20), at = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < at.count; i++) { const t = 0.5 - at.getX(i) / W, y = at.getY(i) + A_SIDE_H / 2;
    const q = project(pa[0] + ex * t, y, pa[1] + ez * t); uv.setXY(i, q[0], q[1]); at.setXYZ(i, -(W / 2 - at.getX(i)), y, 0); }
  // charnière côté pb (vers toi), loquet côté pa (contre le rideau)
  const hinge = new THREE.Group(); hinge.name = 'porte'; hinge.position.set(pb[0], 0, pb[1]); root.add(hinge);
  const base = Math.atan2(sn[0], sn[2]); hinge.rotation.y = base;
  hinge.add(new THREE.Mesh(geo, flat(0xffffff, { map: ptex })));
  const metal = flat(0x8f9a48), hx = -W + 0.09;
  const knob = (w, h, d, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), metal); m.position.set(hx, y, z); hinge.add(m); };
  knob(0.05, 0.14, 0.015, 1.02, 0.01); knob(0.11, 0.025, 0.035, 1.05, 0.035);
  const hit = new THREE.Mesh(new THREE.PlaneGeometry(W, A_SIDE_H), flat(0xffffff)); hit.name = 'hit'; hit.visible = false;
  hit.position.set(-W / 2, A_SIDE_H / 2, 0.02); hinge.add(hit);
  g.userData = { hinge, base, hit };
  return g;
}

// ═══ LA SUITE : porte noire de la galerie -> LE COULOIR VERT -> porte vitrée -> LE MÉTRO ENVAHI DE FEUILLES ═══
// Deux lieux en vraie 3D, mètres réels, arrivée en (0,0), on regarde vers -z.
const METRO = { x0: -2.3, x1: 2.3, z0: 2.6, z1: -19, h: 3.15, door: [-0.6, 0.6] };
// Le métro est posé juste derrière la porte vitrée du couloir : mêmes coordonnées pour les deux (repère du couloir).
const HDM = (HALL.door[0] + HALL.door[1]) / 2, HMZ = HALL.z1 - METRO.z0 - 0.06;

function suiteKit(root) {
  let sd = 23; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const mat = (color, extra) => new THREE.MeshBasicMaterial(Object.assign({ color, fog: false, toneMapped: false, side: THREE.DoubleSide }, extra || {}));
  const add = (geo, m, x, y, z, parent) => { const o = new THREE.Mesh(geo, m); o.position.set(x || 0, y || 0, z || 0); (parent || root).add(o); return o; };
  const box = (w, h, d, m, x, y, z, parent) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, parent);
  const plane = (w, h, m, x, y, z, ry, rx, parent) => { const o = add(new THREE.PlaneGeometry(w, h), m, x, y, z, parent); o.rotation.order = 'YXZ'; o.rotation.set(rx || 0, ry || 0, 0); return o; };
  const grain = (g, w, h, n, a) => { for (let i = 0; i < n; i++) { g.fillStyle = (rnd() < 0.5 ? 'rgba(220,230,120,' : 'rgba(0,0,0,') + a * rnd() + ')'; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); } };
  return { rnd, tex, mat, add, box, plane, grain };
}

// ─── LE COULOIR VERT ───
function createHall(full) {   // full = le vrai couloir (métro visible derrière la vitre, couloir sans fin derrière toi) ; sinon, la version vue depuis la galerie
  const g = new THREE.Group(); g.visible = false;
  const room = new THREE.Group(); g.add(room);
  const endG = new THREE.Group(); endG.userData.end = true; room.add(endG);   // le fond : vitres, porte et battants
  const { rnd, tex, mat, box, plane, grain } = suiteKit(room);
  const { x0, x1, z0, z1, h } = HALL, len = z0 - z1, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0;

  // mur de droite : la lumière de la verrière le balaie en biais (u = 0 côté verrière)
  const right = tex(1536, 672, (c, w, hh) => {
    const P = (d, y) => [d / len * w, (1 - y / h) * hh];
    const poly = pts => { c.beginPath(); pts.forEach((p, i) => { const q = P(p[0], p[1]); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); c.closePath(); };
    c.fillStyle = '#242b03'; c.fillRect(0, 0, w, hh);
    const gr = c.createLinearGradient(0, 0, w * 0.75, 0); gr.addColorStop(0, '#a3b414'); gr.addColorStop(0.45, '#6d7a09'); gr.addColorStop(1, '#2e3703');
    c.save(); c.filter = 'blur(5px)'; poly([[-1, 0], [-1, 7.6], [6, 4.6], [11.5, 2.1], [13.5, 0]]); c.fillStyle = gr; c.fill(); c.clip();
    c.strokeStyle = 'rgba(12,16,0,.5)'; c.lineWidth = 11;
    for (let d = -5; d < 15; d += 1.45) { c.beginPath(); c.moveTo(...P(d, 7.8)); c.lineTo(...P(d + 5.2, 0)); c.stroke(); }
    c.restore();
    c.save(); c.filter = 'blur(9px)'; c.strokeStyle = 'rgba(150,165,20,.22)';
    [[9.5, 4.6, 22], [10.2, 4.3, 9], [11.4, 4.9, 34]].forEach(([d, y, lw]) => { c.lineWidth = lw; c.beginPath(); c.moveTo(...P(d, y)); c.lineTo(...P(d + 5, 8)); c.stroke(); });
    c.restore();
    c.fillStyle = 'rgba(8,11,0,.5)'; c.fillRect(0, P(0, 1.35)[1], w, hh);                        // soubassement
    c.fillStyle = '#121700'; c.fillRect(0, P(0, 1.42)[1], w, 7); c.fillRect(0, P(0, 0.14)[1], w, 20);
    grain(c, w, hh, 14000, 0.09);
  });
  plane(len, h, mat(0xffffff, { map: right }), x1, h / 2, cz, -Math.PI / 2);

  const dim = tex(512, 512, (c, w, hh) => { const gr = c.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#0c1000'); gr.addColorStop(1, '#343d04'); c.fillStyle = gr; c.fillRect(0, 0, w, hh);
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(0, hh * (1 - 1.4 / h), w, hh); grain(c, w, hh, 7000, 0.12); });
  plane(len, h, mat(0xffffff, { map: dim }), x0, h / 2, cz, Math.PI / 2);
  for (let z = -1.2; z > z1 + 1; z -= 2.7) {                                                     // pilastres et hautes niches à gauche
    box(0.16, h, 0.42, mat(0x1d2402), x0 + 0.08, h / 2, z);
    plane(0.04, h, mat(0x59670a), x0 + 0.17, h / 2, z - 0.19, Math.PI / 2);                      // arête éclairée
    plane(1.15, 4.6, mat(0x090c00), x0 + 0.012, 3.9, z - 1.35, Math.PI / 2);
  }
  plane(W, h, mat(0x0d1100), cx, h / 2, z0, Math.PI).userData.back = true;                     // mur derrière toi

  const ceil = tex(256, 1024, (c, w, hh) => { c.fillStyle = '#1c2203'; c.fillRect(0, 0, w, hh);
    c.strokeStyle = '#333b08'; c.lineWidth = 5; for (let y = 20; y < hh; y += 160) c.strokeRect(34, y, w - 68, 134);
    for (let y = 70; y < hh; y += 160) { c.fillStyle = '#050700'; c.fillRect(w / 2 - 30, y, 60, 30); c.fillStyle = '#4b5510'; for (let k = 0; k < 6; k++) c.fillRect(w / 2 - 25 + k * 9, y + 4, 3, 22); }
    grain(c, w, hh, 4000, 0.1); });
  plane(W, len, mat(0xffffff, { map: ceil }), cx, h, cz, 0, Math.PI / 2);

  // portes de bois peint dans le mur de droite
  const doorT = tex(256, 512, (c, w, hh) => { c.fillStyle = '#1b2202'; c.fillRect(0, 0, w, hh);
    c.strokeStyle = '#333d06'; c.lineWidth = 6; [[34, 36, 188, 190], [34, 260, 82, 220], [140, 260, 82, 220]].forEach(r => c.strokeRect(...r));
    c.fillStyle = '#030400'; c.fillRect(70, 86, 116, 92); grain(c, w, hh, 1500, 0.12); });
  [-3.6, -7.3, -13.4].forEach(z => {
    plane(1.15, 2.75, mat(0xffffff, { map: doorT }), x1 - 0.015, 1.375, z, -Math.PI / 2);
    box(0.14, 3.0, 0.18, mat(0x0b0f00), x1 - 0.06, 1.5, z + 0.67); box(0.14, 3.0, 0.18, mat(0x222a03), x1 - 0.06, 1.5, z - 0.67);
    box(0.16, 0.2, 1.52, mat(0x2b3404), x1 - 0.07, 3.02, z);
  });
  [[-10, 0.8], [-11.8, 0.55]].forEach(([z, w]) => { box(0.07, 1.25, w + 0.12, mat(0x0d1100), x1 - 0.035, 2.15, z); plane(w, 1.12, mat(0x87981c), x1 - 0.078, 2.15, z, -Math.PI / 2); });
  box(0.1, 0.07, len, mat(0x141a01), x1 - 0.05, 1.38, cz);

  // la verrière : grands carreaux jaune-vert, et la porte vitrée au milieu
  const glass = tex(512, 1024, (c, w, hh) => {
    const cols = 4, rows = 9, cw = w / cols, rh = hh / rows;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const l = 50 - j * 2.2 + rnd() * 5; c.fillStyle = 'hsl(' + (66 + rnd() * 4) + ',92%,' + l + '%)'; c.fillRect(i * cw, j * rh, cw + 1, rh + 1);
      puff(c, i * cw + rnd() * cw, j * rh + rnd() * rh, 30 + rnd() * 50, 0.2, rnd() < 0.5 ? '255,255,190' : '90,110,0');
    }
    c.fillStyle = '#141a02';
    for (let i = 0; i <= cols; i++) c.fillRect(i * cw - 5, 0, 10, hh);
    for (let j = 0; j <= rows; j++) c.fillRect(0, j * rh - 5, w, 10);
  });
  const [da, db] = HALL.door, dw = db - da, dm = (da + db) / 2, DH = 2.5;
  const pane = (a, b, ya, yb) => { const m = plane(b - a, yb - ya, mat(0xffffff, { map: glass }), (a + b) / 2, (ya + yb) / 2, z1, 0, 0, endG), uv = m.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (a - x0 + uv.getX(i) * (b - a)) / W, (ya + uv.getY(i) * (yb - ya)) / h); };
  pane(x0, da, 0, h); pane(db, x1, 0, h); pane(da, db, DH, h);
  const iron = mat(0x0c1001);
  box(dw + 0.2, 0.14, 0.14, iron, dm, DH + 0.05, z1, endG); box(0.1, DH, 0.14, iron, da - 0.03, DH / 2, z1, endG); box(0.1, DH, 0.14, iron, db + 0.03, DH / 2, z1, endG);
  // (vue depuis la galerie seulement) derrière la porte : on devine des feuilles. Dans le vrai couloir, c'est le vrai métro qu'on voit.
  const beyond = !full && tex(256, 384, (c, w, hh) => { const gr = c.createLinearGradient(0, 0, 0, hh); gr.addColorStop(0, '#f4ffc0'); gr.addColorStop(1, '#6f8a12'); c.fillStyle = gr; c.fillRect(0, 0, w, hh);
    for (let i = 0; i < 260; i++) { const y = hh - Math.pow(rnd(), 2) * hh * 0.7; c.fillStyle = 'rgba(' + (20 + rnd() * 40) + ',' + (50 + rnd() * 60) + ',8,' + (0.35 + rnd() * 0.4) + ')'; c.beginPath(); c.ellipse(rnd() * w, y, 5 + rnd() * 16, 3 + rnd() * 6, rnd() * 6, 0, 7); c.fill(); } });
  if (!full) plane(dw * 2.6, DH * 1.5, mat(0xffffff, { map: beyond }), dm, DH * 0.6, z1 - 1.8);
  const leaves = [-1, 1].map(s => {
    const piv = new THREE.Group(); piv.position.set(dm + s * dw / 2, 0, z1 + 0.02); endG.add(piv);
    const w = dw / 2, mx = -s * w / 2;
    plane(w, DH, mat(0xeaffb0, { transparent: true, opacity: 0.22, depthWrite: false }), mx, DH / 2, 0, 0, 0, piv);
    [[w, 0.08, mx, DH - 0.04], [w, 0.95, mx, 0.475], [w, 0.07, mx, 1.95], [0.07, DH, -s * 0.035, DH / 2], [0.07, DH, -s * (w - 0.035), DH / 2]].forEach(([bw, bh, px, py]) => box(bw, bh, 0.06, iron, px, py, 0, piv));
    box(0.04, 0.3, 0.1, mat(0x8d9c2a), -s * (w - 0.14), 1.2, 0.04, piv);
    return { piv, s };
  });

  // le reflet : la salle copiée à l'envers sous un sol sombre et brillant
  // derrière toi : le couloir ne finit jamais (des copies à la suite, et tout au fond le noir)
  const NB = full ? 8 : 0;
  const copies = [];
  let tpl = null, farWall = null;
  if (full) {
    const dropBack = o => { const hit = []; o.traverse(c => { if (c.userData.back) hit.push(c); }); hit.forEach(c => c.parent.remove(c)); };
    tpl = room.clone(true); tpl.remove(tpl.children.find(c => c.userData.end)); dropBack(tpl); dropBack(room);
    for (let k = 1; k <= NB; k++) { const c = tpl.clone(true); c.position.z = k * len; room.add(c); copies.push({ c }); }
    farWall = plane(W, h, mat(0x050700), cx, h / 2, z0 + NB * len, Math.PI); farWall.userData.far = true;
  }
  const mirror = room.clone(true); mirror.scale.y = -1; g.add(mirror);
  const mirrorEnd = mirror.children.find(c => c.userData.end);
  const mirrorWall = mirror.children.find(c => c.userData.far);
  if (full) { const inMirror = mirror.children.slice(-NB - 1, -1); copies.forEach((o, i) => { o.m = inMirror[i]; }); }
  const floor = tex(512, 2048, (c, w, hh) => { c.fillStyle = 'rgba(6,9,0,.66)'; c.fillRect(0, 0, w, hh);
    c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 3; const tw = w / W * 0.6, th = hh / len * 0.6;
    for (let x = 0; x < w; x += tw) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, hh); c.stroke(); }
    for (let y = 0; y < hh; y += th) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    const s = c.createLinearGradient(0, 0, 0, hh); s.addColorStop(0, 'rgba(190,215,30,.3)'); s.addColorStop(0.5, 'rgba(90,110,0,0)'); c.fillStyle = s; c.fillRect(0, 0, w * 0.6, hh); });
  const f = new THREE.Mesh(new THREE.PlaneGeometry(W, len * (NB + 1)), mat(0xffffff, { map: floor, transparent: true, depthWrite: false }));
  floor.wrapT = THREE.RepeatWrapping; floor.repeat.set(1, NB + 1);
  f.rotation.x = -Math.PI / 2; f.position.set(cx, 0, cz + NB * len / 2); f.renderOrder = 2; g.add(f);

  // on construit la suite du couloir à mesure qu'on recule : la porte reste là où elle est, elle s'éloigne pour de vrai
  const extend = z => {
    let added = false;
    while (z0 + copies.length * len < z + 150) {
      const k = copies.length + 1, c = tpl.clone(true), m = tpl.clone(true);
      c.position.z = m.position.z = k * len; room.add(c); mirror.add(m); copies.push({ c, m }); added = true;
    }
    if (added) {
      const K = copies.length;
      farWall.position.z = mirrorWall.position.z = z0 + K * len;
      f.scale.y = (K + 1) / (NB + 1); f.position.z = cz + K * len / 2; floor.repeat.set(1, K + 1);
    }
    copies.forEach((o, i) => { const d = Math.abs(cz + (i + 1) * len - z); o.c.visible = d < 320; o.m.visible = d < 90; });
  };

  let open = 0;
  const anim = (dt, x, z) => {   // les battants s'ouvrent quand on approche (aussi quand on est déjà dans le wagon)
    const near = z < z1 + 4.5 && x > da - 1 && x < db + 1;
    open = clamp(open + (near ? dt : -dt) / 1.1, 0, 1);
    const a = smooth(open) * 1.45;
    leaves.forEach(l => { l.piv.rotation.y = -l.s * a; }); mirrorEnd.children.forEach(m => { if (m.isGroup) m.rotation.y = -(m.position.x < dm ? -1 : 1) * a; });
  };
  return { group: g, anim, step(dt, x, z, back) {
    anim(dt, x, z);
    x = clamp(x, x0 + 0.5, x1 - 0.4);
    if (full) extend(z);                                   // reculer sans fin, sans saut et sans fondu
    else z = Math.min(z, z0 - 0.35);
    const inDoor = x > da + 0.2 && x < db - 0.2 && open > 0.6;
    z = Math.max(z, inDoor ? z1 - 0.3 : z1 + 0.4);
    return { x, z, exit: z < z1 + 0.05 ? 1 : 0 };
  } };
}

// ─── LE MÉTRO ENVAHI DE FEUILLES ───
function createMetro() {
  const g = new THREE.Group(); g.visible = false;
  const { rnd, tex, mat, add, box, plane, grain } = suiteKit(g);
  const { x0, x1, z0, z1, h } = METRO, len = z0 - z1, cz = (z0 + z1) / 2, W = x1 - x0;
  const glowTex = tex(128, 128, c => puff(c, 64, 64, 64, 1));
  const glow = (color, opacity) => mat(color, { map: glowTex, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });

  // parois : tôle sale avec de vraies ouvertures de fenêtres (découpées dans la texture)
  const winZ = []; for (let z = -0.6; z > z1 + 1.5; z -= 2.5) winZ.push(z);
  const wallTex = side => tex(2048, 320, (c, w, hh) => {
    const gr = c.createLinearGradient(0, 0, 0, hh); gr.addColorStop(0, '#2b2d20'); gr.addColorStop(0.55, '#57573d'); gr.addColorStop(1, '#1d2112'); c.fillStyle = gr; c.fillRect(0, 0, w, hh);
    for (let i = 0; i < 260; i++) puff(c, rnd() * w, rnd() * hh, 8 + rnd() * 46, 0.28, rnd() < 0.55 ? '14,16,8' : '96,104,48');
    grain(c, w, hh, 9000, 0.14);
    winZ.forEach(z => { const d = side < 0 ? z0 - z : z - z1, px = d / len * w, pw = 1.35 / len * w, py = (1 - 2.3 / h) * hh, ph = 1.3 / h * hh;
      const round = (x, y, ww, hhh, r) => { c.beginPath(); c.roundRect(x, y, ww, hhh, r); };
      c.fillStyle = '#c9b56a'; round(px - pw / 2 - 7, py - 7, pw + 14, ph + 14, 26); c.fill();
      c.globalCompositeOperation = 'destination-out'; round(px - pw / 2, py, pw, ph, 20); c.fill(); c.globalCompositeOperation = 'source-over'; });
  });
  [[x0, Math.PI / 2, -1], [x1, -Math.PI / 2, 1]].forEach(([x, ry, side]) => {
    plane(len, h, mat(0xffffff, { map: wallTex(side), alphaTest: 0.5 }), x, h / 2, cz, ry);
    plane(len, h, mat(0xfff3bd), x + side * 0.35, h / 2, cz, ry);                                   // le jour, dehors
  });
  const ceil = tex(256, 1024, (c, w, hh) => { c.fillStyle = '#28291c'; c.fillRect(0, 0, w, hh);
    for (let i = 0; i < 200; i++) puff(c, rnd() * w, rnd() * hh, 6 + rnd() * 34, 0.35, rnd() < 0.6 ? '8,10,4' : '86,86,48'); grain(c, w, hh, 5000, 0.14); });
  plane(W, len, mat(0xffffff, { map: ceil }), 0, h, cz, 0, Math.PI / 2);
  plane(W, len, mat(0x0d1606), 0, 0, cz, 0, -Math.PI / 2);
  // bouts de wagon : porte au fond (sortie), deux petites fenêtres claires
  const endM = mat(0x3c3f2c);
  { const dl = HALL.door[0] - (HALL.door[0] + HALL.door[1]) / 2, dr = -dl, back = mat(0x20231a), DHm = 2.5;   // le bout du wagon est ouvert sur la porte vitrée du couloir
    plane(dl + W / 2, h, back, (dl - W / 2) / 2, h / 2, z0, Math.PI); plane(W / 2 - dr, h, back, (dr + W / 2) / 2, h / 2, z0, Math.PI); plane(dr - dl, h - DHm, back, 0, (h + DHm) / 2, z0, Math.PI); }
  // le bout du wagon : une VRAIE porte (battant sur charnière) ; derrière, rien que du blanc
  const DWd = 1.3, DHd = 2.35, hxd = DWd / 2;
  plane(W / 2 - hxd, h, endM, -(W / 2 + hxd) / 2, h / 2, z1); plane(W / 2 - hxd, h, endM, (W / 2 + hxd) / 2, h / 2, z1); plane(DWd, h - DHd, endM, 0, (h + DHd) / 2, z1);
  const frameM = mat(0x1b1d13);
  box(0.1, DHd + 0.1, 0.34, frameM, -hxd - 0.04, DHd / 2, z1 + 0.1); box(0.1, DHd + 0.1, 0.34, frameM, hxd + 0.04, DHd / 2, z1 + 0.1); box(DWd + 0.2, 0.1, 0.34, frameM, 0, DHd + 0.04, z1 + 0.1);
  add(new THREE.BoxGeometry(2.4, 3.0, 3.4), mat(0xffffff, { side: THREE.BackSide }), 0, 1.5, z1 - 1.7);          // la pièce blanche
  const spill = add(new THREE.PlaneGeometry(1.5, 3.4), mat(0xffffff, { map: tex(128, 256, (c, w, hh) => { for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const u = Math.abs(x / (w - 1) * 2 - 1), v = y / (hh - 1); c.fillStyle = 'rgba(255,255,255,' + (Math.pow(1 - v, 1.5) * Math.pow(1 - u, 1.3)).toFixed(3) + ')'; c.fillRect(x, y, 1, 1); } }), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 0.03, z1 + 1.75);
  spill.rotation.x = -Math.PI / 2;                                                                               // la lumière qui coule sur le sol
  const door = new THREE.Group(); door.position.set(-hxd, 0, z1 + 0.05); g.add(door);
  box(DWd, DHd, 0.08, mat(0x25281b), hxd, DHd / 2, 0, door);
  box(0.66, 0.86, 0.04, mat(0xc9b56a), hxd, 1.72, 0.06, door); plane(0.54, 0.74, mat(0xfff7cc), hxd, 1.72, 0.09, 0, 0, door);
  box(0.05, 0.3, 0.05, mat(0xb9ad6a), DWd - 0.12, 1.05, 0.07, door);
  [-1.35, 1.35].forEach(x => { box(0.66, 0.86, 0.04, mat(0xc9b56a), x, 1.72, z1 + 0.11); plane(0.54, 0.74, mat(0xfff7cc), x, 1.72, z1 + 0.14); });
  let openK = 0, asked = false;

  // barres, poignées, gaines
  const steel = mat(0x8d947a), dark = mat(0x14160e);
  const bar = (a, b, r, m) => { const va = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(va), o = add(new THREE.CylinderGeometry(r, r, d.length(), 8), m || steel);
    o.position.copy(va).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); };
  const poles = [];
  for (let z = -2.4, i = 0; z > z1 + 2; z -= 3.1, i++) { const x = i % 2 ? 0.75 : -0.8; bar([x, 0, z], [x, h, z], 0.032); bar([x + 0.012, 0, z], [x + 0.012, h, z], 0.01, mat(0xf2e7a8)); poles.push([x, z]); }
  [-1.25, 1.25].forEach(x => { bar([x, 2.55, z0 - 0.2], [x, 2.55, z1 + 0.2], 0.028); for (let z = 0; z > z1; z -= 2.5) bar([x, 2.55, z], [x, h, z], 0.02); });
  [-0.55, 0.7].forEach(x => bar([x, h - 0.14, z0], [x, h - 0.14, z1], 0.11, dark));
  for (let z = -3; z > z1; z -= 6) box(0.7, 0.04, 0.34, dark, 0.05, h - 0.03, z);

  // ── le feuillage (instancié : des milliers de feuilles) ──
  const leafGeo = (() => { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.42, 0.3, 0, 1); s.quadraticCurveTo(-0.42, 0.3, 0, 0);
    const geo = new THREE.ShapeGeometry(s, 7), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(p.getX(i)) * 0.5 - p.getY(i) * p.getY(i) * 0.3);
    const col = []; for (let i = 0; i < p.count; i++) { const l = Math.abs(p.getX(i)) < 0.02 ? 1 : 0.7 + 0.2 * p.getY(i); col.push(l, l, l); } geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return geo; })();
  const list = [], tmp = new THREE.Object3D(), col = new THREE.Color();
  const sunny = (x, y, z) => { let s = 0; winZ.forEach(wz => { const d = Math.abs(z - (wz - 0.6)); if (d < 1.1) s = Math.max(s, 1 - d / 1.1); }); return s * clamp(y * 1.6 + 0.15, 0, 1); };
  const leaf = (x, y, z, size, rx, ry, rz) => { tmp.position.set(x, y, z); tmp.rotation.set(rx, ry, rz); tmp.scale.setScalar(size); tmp.updateMatrix();
    const s = sunny(x, y, z) * (0.4 + rnd() * 0.6), deep = clamp(y / 1.1, 0, 1);
    col.setHSL(0.27 - s * 0.11 + rnd() * 0.04, 0.55 + s * 0.3, 0.045 + deep * 0.07 + s * 0.36 + rnd() * 0.04, THREE.SRGBColorSpace);
    list.push([tmp.matrix.clone(), col.clone()]); };
  // tapis de grandes feuilles ; plus bas au milieu pour laisser un sentier
  for (let i = 0; i < 1900; i++) { const x = x0 + rnd() * W, z = z1 + rnd() * len, side = clamp(Math.abs(x) / 2, 0, 1), top = 0.04 + side * side * 0.6;
    const bx = x, by = rnd() * top, yaw = rnd() * 6.28;
    for (let k = 0; k < 4; k++) leaf(bx, by, z, 0.09 + rnd() * (0.1 + side * 0.2), -0.9 - rnd() * 0.6, yaw + k * 1.6 + rnd(), 0); }
  // fougères et palmes le long des parois
  const e = new THREE.Euler(), q = new THREE.Quaternion(), up = new THREE.Vector3();
  for (let i = 0; i < 80; i++) { const side = i % 2 ? 1 : -1, x = side * (1.55 + rnd() * 0.65), z = z1 + 0.5 + rnd() * (len - 2), base = 0.35 + rnd() * 0.5;
    for (let f = 0; f < 7; f++) { const yaw = f / 7 * 6.28 + rnd(), L = 0.6 + rnd() * 0.7;
      for (let k = 1; k < 14; k++) { const t = k / 14, px = x + Math.sin(yaw) * L * t, pz = z + Math.cos(yaw) * L * t, py = base + Math.sin(t * 2.4) * L * 0.55;
        if (Math.abs(px) > 2.25) continue;
        [-1, 1].forEach(s => leaf(px, py, pz, 0.3 * (1 - t * 0.65), 1.45 + t * 0.4, yaw + s * 1.05, 0)); } } }
  // lierre : autour des fenêtres et au plafond
  winZ.forEach((wz, i) => [-1, 1].forEach(side => { if (rnd() < 0.3) return;
    for (let v = 0; v < 5; v++) { let z = wz + (rnd() - 0.5) * 1.8, y = 2.55 + rnd() * 0.5; const n = 14 + rnd() * 34;
      for (let k = 0; k < n; k++) { y -= 0.045; z += (rnd() - 0.5) * 0.11; if (y < 0.3) break;
        leaf(side * (2.27 - rnd() * 0.09), y, z, 0.08 + rnd() * 0.08, rnd() - 0.5, -side * Math.PI / 2 + (rnd() - 0.5), 3.14 + (rnd() - 0.5) * 2); } } }));
  for (let c = 0; c < 46; c++) { const x = (rnd() - 0.5) * W, z = z1 + rnd() * len;
    for (let k = 0; k < 45; k++) leaf(x + (rnd() - 0.5) * 0.9, h - 0.04 - rnd() * rnd() * 0.3, z + (rnd() - 0.5) * 0.9, 0.08 + rnd() * 0.09, Math.PI / 2 + (rnd() - 0.5), 0, rnd() * 6.28); }
  const wind = { value: 0 };
  const leafMat = mat(0xffffff, { vertexColors: true });
  leafMat.onBeforeCompile = sh => {
    sh.uniforms.uWind = wind;
    sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 at = instanceMatrix[3].xyz;                                   // la place de cette feuille
      float ph = dot(at, vec3(7.1, 13.7, 3.3));                          // chacune a son propre rythme
      float gust = 0.55 + 0.45 * sin(uWind * 0.9 + at.z * 0.7) * sin(uWind * 0.37 + at.x);   // les rafales traversent le wagon
      float tip = position.y;                                            // la tige ne bouge pas, la pointe oui
      transformed.x += gust * tip * (0.22 * sin(uWind * 2.1 + ph) + 0.06 * sin(uWind * 7.3 + ph * 1.7));
      transformed.z += gust * tip * tip * (0.30 * sin(uWind * 1.6 + ph * 0.6) + 0.08 * sin(uWind * 6.1 + ph));
      transformed.z += position.x * 0.25 * gust * sin(uWind * 3.4 + ph * 2.0);`);
  };
  const inst = new THREE.InstancedMesh(leafGeo, leafMat, list.length);
  list.forEach(([m, c], i) => { inst.setMatrixAt(i, m); inst.setColorAt(i, c); }); inst.frustumCulled = false; g.add(inst);

  // ── rayons de soleil, halos, poussière dorée ──
  const rayT = tex(64, 256, (c, w, hh) => { const a = c.createLinearGradient(0, 0, w, 0); a.addColorStop(0, 'rgba(255,255,255,0)'); a.addColorStop(0.5, 'rgba(255,255,255,1)'); a.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = a; c.fillRect(0, 0, w, hh);
    c.globalCompositeOperation = 'destination-in'; const b = c.createLinearGradient(0, 0, 0, hh); b.addColorStop(0, 'rgba(0,0,0,1)'); b.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = b; c.fillRect(0, 0, w, hh); });
  winZ.forEach(wz => {
    plane(2.3, 2.1, glow(0xffe9a0, 0.3), x0 + 0.08, 1.65, wz, Math.PI / 2);
    plane(2.3, 2.1, glow(0xffe9a0, 0.18), x1 - 0.08, 1.65, wz, -Math.PI / 2);
    for (let k = 0; k < 2; k++) { const r = add(new THREE.PlaneGeometry(0.34 + rnd() * 0.5, 3.4), mat(0xffdf85, { map: rayT, transparent: true, opacity: 0.24 + rnd() * 0.12, blending: THREE.AdditiveBlending, depthWrite: false }), x0 + 1.35, 1.1, wz - 0.35 + k * 0.6); r.rotation.z = 0.85 + rnd() * 0.12; }
  });
  // brume dorée : des voiles de lumière de plus en plus loin
  for (let z = -4; z > z1; z -= 3) plane(W, 2.6, glow(0xd8c878, 0.11), 0, 1.45, z, 0);
  const N = 900, dp = new Float32Array(N * 3); for (let i = 0; i < N; i++) { dp[i * 3] = x0 + rnd() * W; dp[i * 3 + 1] = rnd() * h; dp[i * 3 + 2] = z1 + rnd() * len; }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dg, new THREE.PointsMaterial({ map: glowTex, color: 0xffeaa0, size: 0.035, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false })); g.add(dust);

  // ── les papillons ──
  const wingT = tex(128, 128, c => { c.beginPath(); c.moveTo(4, 64); c.bezierCurveTo(30, -6, 128, 0, 118, 40); c.bezierCurveTo(112, 62, 70, 66, 50, 68); c.bezierCurveTo(100, 76, 104, 122, 70, 122); c.bezierCurveTo(36, 120, 14, 90, 4, 64);
    c.fillStyle = '#f29a12'; c.fill(); c.lineWidth = 9; c.strokeStyle = '#2a1602'; c.stroke(); c.lineWidth = 3; [[112, 24], [112, 46], [86, 110], [48, 108]].forEach(([x, y]) => { c.beginPath(); c.moveTo(6, 64); c.lineTo(x, y); c.stroke(); }); });
  const wm = mat(0xffffff, { map: wingT, alphaTest: 0.4 });
  const flies = Array.from({ length: 34 }, () => {
    const b = new THREE.Group(), s = 0.07 + rnd() * 0.06; g.add(b);
    const wings = [-1, 1].map(k => { const p = new THREE.Group(), geo = new THREE.PlaneGeometry(s, s); geo.rotateX(-Math.PI / 2); geo.translate(s / 2, 0, 0); const m = new THREE.Mesh(geo, wm); p.add(m); p.scale.x = k; b.add(p); return p; });
    return { b, wings, x: (rnd() - 0.5) * 3, y: 0.7 + rnd() * 1.7, z: -1.5 - rnd() * (len - 5), ph: rnd() * 9, sp: 0.25 + rnd() * 0.5 };
  });

  // le papillon bleu, plus grand et lumineux, et le filet
  const blueT = tex(128, 128, c => { c.beginPath(); c.moveTo(4, 64); c.bezierCurveTo(30, -6, 128, 0, 118, 40); c.bezierCurveTo(112, 62, 70, 66, 50, 68); c.bezierCurveTo(100, 76, 104, 122, 70, 122); c.bezierCurveTo(36, 120, 14, 90, 4, 64);
    c.fillStyle = '#2f8cff'; c.fill(); c.lineWidth = 9; c.strokeStyle = '#06164a'; c.stroke(); c.fillStyle = '#bff0ff'; [[90, 30], [72, 100]].forEach(([x, y]) => { c.beginPath(); c.arc(x, y, 9, 0, 6.29); c.fill(); }); });
  const blue = new THREE.Group(); g.add(blue);
  const blueM = mat(0xffffff, { map: blueT, alphaTest: 0.4 });
  const blueWings = [-1, 1].map(k => { const p = new THREE.Group(), geo = new THREE.PlaneGeometry(0.24, 0.24); geo.rotateX(-Math.PI / 2); geo.translate(0.12, 0, 0); p.add(new THREE.Mesh(geo, blueM)); p.scale.x = k; blue.add(p); return p; });
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x4aa8ff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); halo.scale.set(0.55, 0.55, 1); blue.add(halo);
  const net = new THREE.Group(); net.visible = false; g.add(net);
  { const wood = mat(0x9a6a36), rim = mat(0xf2f2e8);
    add(new THREE.CylinderGeometry(0.016, 0.02, 0.8, 8), wood, 0, 0, 0, net);
    add(new THREE.TorusGeometry(0.17, 0.012, 8, 28), rim, 0, 0.56, 0, net);
    add(new THREE.ConeGeometry(0.17, 0.3, 16, 4, true), mat(0xffffff, { wireframe: true, transparent: true, opacity: 0.6 }), 0, 0.56, -0.15, net).rotation.x = -Math.PI / 2; }
  function fly(time, hover) {
    if (hover) blue.position.set(hover.x, hover.y + Math.sin(time * 2) * 0.05, hover.z);
    else blue.position.set(Math.sin(time * 0.55) * 1.0, 1.5 + Math.sin(time * 1.7) * 0.28, -7 + Math.sin(time * 0.31) * 2.6);
    blue.rotation.y = time * 0.5; const f = Math.sin(time * 9) * 0.9; blueWings[0].rotation.z = -f; blueWings[1].rotation.z = f;
  }
  let t = 0, locked = false;
  return { group: g, blue, net, fly, lock: v => { locked = v; }, step(dt, x, z, doorway) {
    t += dt; wind.value = t;
    flies.forEach(f => { const a = t * f.sp + f.ph, px = f.x + Math.sin(a) * 0.7 + Math.sin(a * 2.3) * 0.2, pz = f.z + Math.cos(a * 0.8) * 0.9;
      f.b.rotation.y = Math.atan2(px - f.b.position.x, pz - f.b.position.z); f.b.position.set(px, f.y + Math.sin(a * 3.1) * 0.18, pz);
      const flap = Math.sin(t * 13 + f.ph * 3) * 0.95; f.wings[0].rotation.z = -flap; f.wings[1].rotation.z = flap; });
    dust.position.y = Math.sin(t * 0.25) * 0.12; dust.position.x = Math.sin(t * 0.17) * 0.1;
    // la porte du fond s'ouvre toute seule quand on approche (et reste ouverte) : du blanc derrière
    if (!asked && !locked && z < z1 + 5.8 && Math.abs(x) < 2.1) asked = true;
    if (asked && openK < 1) openK = Math.min(1, openK + dt / 1.15);
    const ok = smooth(openK); door.rotation.y = -ok * 1.75; spill.material.opacity = ok * 0.9;
    x = clamp(x, -1.65, 1.65);
    const through = openK > 0.9 && Math.abs(x) < 0.5;
    z = clamp(z, through ? z1 - 1.5 : z1 + 0.45, z0 + (doorway ? 0.7 : -0.4));
    if (z < z1 + 0.45) x = clamp(x, -0.5, 0.5);
    poles.forEach(([px, pz]) => { const dx = x - px, dz = z - pz, d = Math.hypot(dx, dz); if (d < 0.35 && d > 1e-4) { x = px + dx / d * 0.35; z = pz + dz / d * 0.35; } });
    return { x, z, exit: openK > 0.9 ? 1 : 0, white: 0 };
  },
  reset() { asked = false; openK = 0; door.rotation.y = 0; spill.material.opacity = 0; } };
}

// ═══ LE LIEU derrière la porte noire (« you can't leave ») : le grand escalier dans la brume
function createPark({ park, eye, lift, setView, getYaw, getPitch, onBed }) {
  const uLift = { value: lift }, uOff = { value: new THREE.Vector2(HILL.x, HILL.z) }, deco = [], T = 120, blocks = [], V = (...p) => new THREE.Vector3(...p);
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // même ciel pour le fond et pour la brume : tout se fond sans couture
  const SKY = `vec3 lin(float r,float g,float b){ return pow(vec3(r,g,b)/255.0, vec3(2.2)); }
    float hs(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float ns(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x), mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x), f.y); }
    float fbm(vec2 p){ return 0.5*ns(p)+0.25*ns(p*2.03)+0.15*ns(p*4.1)+0.1*ns(p*8.3); }
    vec3 sky(vec3 d){
      float y = max(d.y, 0.0);
      vec3 c = mix(lin(122.,129.,149.), lin(138.,149.,177.), smoothstep(0.0,0.16,y));
      c = mix(c, lin(147.,162.,194.), smoothstep(0.16,0.42,y));
      c = mix(c, lin(139.,157.,193.), smoothstep(0.42,1.0,y));
      vec2 q = vec2(d.x / 0.36, (y - 0.25) / (y > 0.25 ? 0.17 : 0.15));
      float m = exp(-pow(dot(q,q), 1.5)) * smoothstep(0.1,-0.6,d.z);
      c = mix(c, mix(lin(146.,134.,166.), lin(214.,166.,204.), smoothstep(0.05,0.24,y)), m);
      c *= 1.0 + (fbm(vec2(d.x*3.0 + d.z*1.7, y*8.0)) - 0.5) * 0.07;
      return c; }`;
  const mat = (color, map, isSky) => { const m = new THREE.MeshBasicMaterial({ color, map: map || null, fog: false, toneMapped: false, side: THREE.DoubleSide });
    m.onBeforeCompile = s => { s.uniforms.uLift = uLift; s.uniforms.uOff = uOff;
      s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vec4 w4 = vec4(transformed,1.0);\n #ifdef USE_INSTANCING\n w4 = instanceMatrix * w4;\n #endif\n vW = (modelMatrix * w4).xyz;');
      s.fragmentShader = 'uniform float uLift;\nuniform vec2 uOff;\nvarying vec3 vW;\n' + SKY + '\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n vec3 dir = normalize(vW - cameraPosition);\n' + (isSky === true
        ? ' diffuseColor.rgb = sky(dir);\n diffuseColor.rgb *= 1.0 + (hs(gl_FragCoord.xy) - 0.5) * 0.04;'
        : (isSky === 'sol' ? ' float g1 = fbm((vW.xz-uOff)*1.7), g2 = fbm((vW.xz-uOff)*14.0);\n diffuseColor.rgb *= 0.55 + 0.6*g1 + 0.35*g2;\n float wet = smoothstep(0.54,0.68,fbm((vW.xz-uOff)*0.28+7.0));\n diffuseColor.rgb = mix(diffuseColor.rgb, sky(vec3(dir.x,-dir.y,dir.z))*0.75, wet*(0.1+0.5*pow(1.0-abs(dir.y),3.0)));\n' : '') + ' diffuseColor.rgb = mix(diffuseColor.rgb, sky(vec3(dir.x, max(dir.y,0.0), dir.z)), smoothstep(30.0, 90.0, distance(vW, cameraPosition)) * 0.85);') + '\n diffuseColor.rgb = pow(diffuseColor.rgb, vec3(uLift));'); };
    m.customProgramCacheKey = () => isSky === 'sol' ? 'esc-sol' : (isSky ? 'esc-ciel' : 'esc'); return m; };
  const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const dirt = (g, w, h, n) => { for (let i = 0; i < n; i++) { g.fillStyle = 'rgba(' + (rnd() < 0.5 ? '255,255,255,' : '25,22,20,') + rnd() * 0.22 + ')'; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 3); }
    for (let i = 0; i < n / 150; i++) puff(g, rnd() * w, rnd() * h, 6 + rnd() * 30, 0.18, '45,42,40'); };
  const grain = tex(256, 256, (g, w, h) => { g.fillStyle = '#f0f0f0'; g.fillRect(0, 0, w, h); dirt(g, w, h, 5000); });
  const M = c => mat(c, grain);
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x || 0, y || 0, z || 0); park.add(o); return o; };
  const bar = (a, b, r, m) => { const d = b.clone().sub(a), o = add(new THREE.CylinderGeometry(r, r, d.length(), 7), m); o.position.copy(a).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); };

  const dome = add(new THREE.SphereGeometry(180, 48, 32), mat(0xffffff, null, true));
  // sol : terre humide et dalles roses cassées (x de -20 à 20, z de 8 à -52)
  const slabs = add(new THREE.PlaneGeometry(40, 60), mat(0xffffff, tex(1024, 1536, (g, w, h) => {
    const P = (x, z) => [(x + 20) * w / 40, (z + 52) * h / 60];
    
    for (let z = 7; z > -36; z -= 0.8) { const cx = Math.sin(z * 0.23) * 1.3 + (z < -10 ? (z + 10) * -0.03 : 0), half = 0.8 + rnd() * 0.8;
      for (let x = cx - half; x < cx + half; x += 0.85) { if (rnd() < 0.16) continue; const x0 = x + rnd() * 0.1, z0 = z + rnd() * 0.1;
        const pts = [[0, 0], [0.4, -0.04], [0.8, 0.02], [0.78, 0.74], [0.35, 0.78], [0.02, 0.72]].map(([a, b]) => P(x0 + a + (rnd() - 0.5) * 0.16, z0 + b + (rnd() - 0.5) * 0.16));
        g.beginPath(); pts.forEach(([u, v], k) => k ? g.lineTo(u, v) : g.moveTo(u, v)); g.closePath();
        g.fillStyle = 'rgba(' + (140 + rnd() * 22 | 0) + ',' + (100 + rnd() * 10 | 0) + ',' + (112 + rnd() * 10 | 0) + ',' + (0.6 + rnd() * 0.35) + ')'; g.fill();
        g.strokeStyle = 'rgba(40,34,36,.5)'; g.lineWidth = 2; g.stroke(); } }
    
  }), 'sol'), 0, 0.02, -22);
  slabs.rotation.x = -Math.PI / 2; Object.assign(slabs.material, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const far = add(new THREE.PlaneGeometry(400, 400), mat(0x6a6663, null, 'sol'), 0, 0, 0); far.rotation.x = -Math.PI / 2;

  // le grand escalier en boucle : monte à gauche, passe au-dessus, redescend derrière à droite
  const curve = new THREE.CatmullRomCurve3([V(-2.3, 0, -15), V(-3.4, 0.9, -18), V(-5.6, 3.2, -21), V(-6.4, 5.8, -23), V(-4.8, 8.6, -24.5), V(-1.6, 10.3, -25), V(1.8, 11, -25.5), V(5, 10.8, -26),
    V(7.8, 9.2, -28), V(8.6, 6.4, -31), V(7.6, 3.6, -34), V(5.6, 1.4, -36), V(4, 0, -37.5)]);
  const N = 190, path = curve.getSpacedPoints(N), W = 1.35;
  const red = M(0x925a62), red2 = M(0x70434b), stone = M(0x7b8381), rail = M(0xbdbcae);
  const sides = [[], []], posts = [];
  const open = v => v.x > 5 && v.x < 9 && v.y > 10 && v.z > -26.7 && v.z < -24.3;
  path.forEach((p, i) => {
    const q = path[Math.min(N, i + 1)], o = path[Math.max(0, i - 1)], yaw = Math.atan2(q.x - o.x, q.z - o.z), len = Math.hypot(q.x - o.x, q.z - o.z) / 2 + 0.08;
    const step = (w, h, y, m) => { add(new THREE.BoxGeometry(w, h, len), m, p.x, p.y + y, p.z).rotation.y = yaw; };
    step(W * 2, 0.16, -0.06, i % 2 ? red : red2); step(W * 2 + 0.3, 0.42, -0.36, stone);
    [-1, 1].forEach((k, j) => { const s = V(p.x + Math.cos(yaw) * k * W, p.y, p.z - Math.sin(yaw) * k * W); sides[j].push(s.clone().setY(s.y + 1.05)); if (i % 2 === 0 && !open(s)) posts.push(s); });
    if (p.y > 1.2 && p.y < 2.3) blocks.push([p.x, p.z, W * 0.8]);
  });
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.055, 1.05, 0.055), rail, posts.length), mx = new THREE.Matrix4();
  posts.forEach((s, i) => inst.setMatrixAt(i, mx.makeTranslation(s.x, s.y + 0.52, s.z))); inst.frustumCulled = false; park.add(inst);
  sides.forEach(a => { let run = []; a.concat([null]).forEach(v => { if (v && !open(v)) run.push(v); else { if (run.length > 1) add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(run), run.length * 2, 0.065, 6), rail); run = []; } }); });
  // pilier et passerelle qui part vers la droite
  add(new THREE.CylinderGeometry(0.75, 0.8, 10.2, 20), M(0x93a79d), 7, 5.1, -25); blocks.push([7, -25, 0.85]);
  const END = 22;   // le pont s'arrête net : c'est la sortie
  add(new THREE.BoxGeometry(END - 5, 0.9, 2.4), stone, (END + 5) / 2, 10.25, -25.6);
  [[6, -24.45], [8.6, -26.75]].forEach(([x0, z]) => { for (let x = x0; x < END - 0.6; x += 0.35) bar(V(x, 10.7, z), V(x, 11.75, z), 0.028, rail);
    bar(V(x0, 11.75, z), V(END - 0.6, 11.75, z), 0.065, rail); });
  for (let k = 0; k < 14; k++) add(new THREE.IcosahedronGeometry(0.12 + rnd() * 0.3, 0), stone, END + rnd() * 0.35, 9.9 + rnd() * 0.65, -26.7 + rnd() * 2.2);
  bar(V(END - 0.6, 11.75, -24.45), V(END + 0.5, 11.2, -24.2), 0.05, rail);
  add(new THREE.PlaneGeometry(0.5, 0.7), M(0xd5d3cc), 6.9, 4.4, -24.15);

  // rochers, touffes, poubelle, pot et sa plante, boîte blanche, barrière
  const blob = (x, y, z, r, color, sy) => { const g = new THREE.IcosahedronGeometry(r, 1), a = g.attributes.position;
    for (let i = 0; i < a.count; i++) { const k = 0.8 + 0.4 * Math.abs(Math.sin(a.getX(i) * 91 + a.getY(i) * 47 + a.getZ(i) * 23)); a.setXYZ(i, a.getX(i) * k, a.getY(i) * k, a.getZ(i) * k); }
    g.computeVertexNormals(); const col = []; for (let i = 0; i < a.count; i++) { const l = 0.7 + 0.45 * Math.max(0, a.getY(i) / r); col.push(l, l, l); } g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = M(color); m.vertexColors = true; add(g, m, x, y, z).scale.y = sy || 1; };
  [[2.7, -11.5, 0.65], [-3.3, -6.2, 0.55], [3.4, -6.4, 0.6], [-3.1, -4.2, 0.4], [-5, -13, 0.4], [9, -40, 2.2], [-12, -45, 2.6]].forEach(([x, z, r]) => { blob(x, r * 0.35, z, r, 0x7d8288, 0.75); blocks.push([x, z, r]); });
  const twig = M(0x2b2e25);
  [[2.5, -5.6], [-2.9, -4.4], [-3.6, -13.6], [7.6, -23], [4.5, -16]].forEach(([x, z]) => { for (let i = 0; i < 70; i++) { const a = V(x + (rnd() - 0.5) * 1.1, 0, z + (rnd() - 0.5) * 0.7), b = a.clone().add(V((rnd() - 0.5) * 0.6, 0.1 + rnd() * 0.4, (rnd() - 0.5) * 0.6)); bar(a, b, 0.012, twig); if (i % 3 === 0) blob(b.x, b.y, b.z, 0.06, 0x333a2c); } });
  add(new THREE.CylinderGeometry(0.42, 0.42, 1.25, 16), M(0x96604f), -5.6, 0.62, -15); add(new THREE.CylinderGeometry(0.45, 0.45, 0.2, 16), M(0xa8aa9c), -5.6, 1.33, -15); blocks.push([-5.6, -15, 0.45]);
  add(new THREE.CylinderGeometry(0.36, 0.27, 0.65, 14), M(0xd3d5d2), -4.2, 0.32, -14.6); blocks.push([-4.2, -14.6, 0.36]);
  for (let i = 0; i < 45; i++) blob(-4.2 + (rnd() - 0.5) * 0.8, 0.8 + rnd() * 1.1, -14.6 + (rnd() - 0.5) * 0.6, 0.08 + rnd() * 0.07, 0x45543c);
  add(new THREE.BoxGeometry(0.45, 0.25, 0.25), M(0xd9d5bd), -1.3, 0.12, -7).rotation.y = 0.3;
  for (let x = -14; x < -6; x += 0.3) bar(V(x, 0, -17), V(x, 1.2, -17), 0.025, rail);
  bar(V(-14, 1.2, -17), V(-6, 1.2, -17), 0.05, rail);
  for (let i = 0; i < 120; i++) add(new THREE.TetrahedronGeometry(0.02 + rnd() * 0.05), M(i % 4 ? 0x3c3a36 : 0x9a9a96), (rnd() - 0.5) * 14, 0.02, -rnd() * 30);

  // ─── tout autour (360°) : rochers, herbes sèches, gravats, barrières, lampadaires, collines et arches dans la brume ───
  const tile = new THREE.Group(), before = park.children.length;
  const spot = (min, max) => { for (;;) { const a = rnd() * 6.283, r = min + rnd() * (max - min), x = Math.sin(a) * r, z = -15 + Math.cos(a) * r;
    if (Math.abs(x) > 6 || z > 4 || z < -42) return [x, z]; } };
  const scatter = (geo, color, n, min, max, size, flat, solid) => { const im = new THREE.InstancedMesh(geo, M(color), n), d = new THREE.Object3D();
    for (let i = 0; i < n; i++) { const [x, z] = spot(min, max), r = size * (0.3 + rnd() * rnd() * 1.7); d.position.set(x, r * flat * 0.4, z); d.scale.set(r, r * flat, r * (0.7 + rnd() * 0.6)); d.rotation.set(0, rnd() * 6, 0); d.updateMatrix(); im.setMatrixAt(i, d.matrix); if (solid && r > 0.45) deco.push([x, z, r * 0.9]); }
    im.frustumCulled = false; park.add(im); };
  const rock = new THREE.DodecahedronGeometry(1, 1);
  scatter(rock, 0x777c82, 70, 7, 38, 0.6, 0.65, true);
  scatter(rock, 0x55524d, 500, 3, 34, 0.09, 0.4);
  scatter(new THREE.ConeGeometry(0.12, 1, 4), 0x2f3328, 600, 6, 40, 0.5, 1.6);
  scatter(rock, 0x6b7080, 26, 48, 70, 6, 0.55);
  for (let i = 0; i < 16; i++) { const [x, z] = spot(14, 40), lean = (rnd() - 0.5) * 0.6, top = V(x + lean, 3.5 + rnd() * 2, z);
    bar(V(x, 0, z), top, 0.07, rail); bar(top, top.clone().add(V(0.7, 0.1, 0)), 0.05, rail); deco.push([x, z, 0.15]); }
  for (let i = 0; i < 14; i++) { const [x, z] = spot(12, 30), dx = rnd() < 0.5 ? 0.4 : 0;
    for (let k = 0; k < 10; k++) bar(V(x + k * dx, 0, z + k * (0.4 - dx)), V(x + k * dx + (rnd() - 0.5) * 0.15, 1.1, z + k * (0.4 - dx)), 0.025, rail);
    bar(V(x, 1.1, z), V(x + 9 * dx, 1.1, z + 9 * (0.4 - dx)), 0.045, rail); }
  [[-34, -30, 0.7], [30, 8, -1.2], [-18, 30, 2.9]].forEach(([x, z, a]) => { const o = add(new THREE.TorusGeometry(8, 0.8, 6, 40, Math.PI), M(0x7b8381), x, 0, z); o.rotation.y = a; });

  park.children.slice(before).forEach(o => tile.add(o));
  const tiles = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = i || j ? tile.clone() : tile; c.userData = { i, j }; c.position.set(i * T, 0, j * T); park.add(c); tiles.push(c); }
  const wrap = v => ((v + T / 2) % T + T) % T - T / 2;

  // chute au bout du pont : voile de brume (jamais d'écran noir)
  const mist = document.createElement('div'); mist.style.cssText = 'position:fixed;inset:0;background:#7d849c;pointer-events:none;z-index:7;opacity:0';
  document.body.appendChild(mist);
  const arcade = createArcade(), others = park.children.slice(); park.add(arcade);
  const hall = createHall(true), metro = createMetro(); park.add(hall.group, metro.group); metro.group.position.set(HDM, 0, HMZ);
  let inArc = false, pz = 0, zone = 'park';                  // zone : 'park' | 'arc' | 'hall' | 'metro' (inArc = dans un intérieur)
  // les galeries voisines (vraies copies), qu'on voit par les passages
  const loop = new THREE.Group(); loop.visible = false; park.add(loop);
  { const T1 = new THREE.Matrix4().makeTranslation(LOOP.D[0], 0, LOOP.D[1]).multiply(new THREE.Matrix4().makeRotationY(LOOP.a)).multiply(new THREE.Matrix4().makeTranslation(-LOOP.B[0], 0, -LOOP.B[1]));
    [T1, T1.clone().invert()].forEach(T => { const M = new THREE.Matrix4(); for (let k = 0; k < 3; k++) { M.multiply(T); const c = arcade.clone(); c.userData = {}; c.visible = true;
      c.matrixAutoUpdate = false; c.matrix.copy(M); c.matrixWorldNeedsUpdate = true; loop.add(c); } }); }
  // le couloir vert, déjà là derrière la porte à loquet (sans son mur du fond)
  const view = createHall(false); view.group.position.set(SIDE.O[0], 0, SIDE.O[1]); view.group.rotation.y = SIDE.a; park.add(view.group);
  view.group.traverse(m => { if (m.userData.back) m.visible = false; });
  let asked = false, ouv = 0;
  const swing = () => { const u = arcade.userData; u.hinge.rotation.y = u.base + smooth(ouv) * 1.75; view.group.visible = zone === 'arc' && ouv > 0; };
  const showZone = name => { zone = name; inArc = name !== 'park'; arcade.visible = loop.visible = name === 'arc'; hall.group.visible = metro.group.visible = name === 'hall' || name === 'metro';
    others.forEach(o => { o.visible = !inArc; }); asked = false; ouv = 0; swing(); };
  const ray = new THREE.Raycaster();
  const click = (cam, ndc) => { if (zone !== 'arc' || asked) return false; ray.setFromCamera(ndc, cam); ray.far = 4.5;
    park.updateMatrixWorld(true); if (!ray.intersectObject(arcade.userData.hit, false).length) return false; asked = true; return true; };
  const enter = (name, color, pitch) => { showZone(name); mist.style.background = color; mist.style.opacity = 1; if (setView) setView(0, pitch); };
  let vy = 0, fy = 0, fx = 0, fz = 0, fade = 0;
  let bedT = -1, bedGone = false, bedX = 0, bedZ = 0, whiteOn = false;       // la porte du train : fondu au noir, puis la chambre
  // en touchant le sol : la galerie
  const nextPlace = () => { showZone('arc'); pz = 0; park.position.set(HILL.x, 0, HILL.z); uOff.value.set(HILL.x, HILL.z);   // recentré : loin de la limite ±60 m du jeu
    mist.style.background = '#14180a'; if (setView) setView(0, -0.037); return { x: 0, z: 0 }; };

  // le soleil : un vrai disque, pour qu'il reste visible dans la brume
  const sunDir = V(0.082, 0.112, -1).normalize();
  const sun = add(new THREE.CircleGeometry(1.5, 32), new THREE.MeshBasicMaterial({ color: 0xf0647e, fog: false, toneMapped: false }));
  sun.position.set(0, eye, 0).addScaledVector(sunDir, 100);

  let at = -1, time = 0, gate = null;
  return {
    setGate: v => { gate = v; }, doorAsked: () => asked, metro, park, onBridge: () => zone === 'park' && at === -2, END,
    uLift, inArc: () => inArc, zone: () => zone, click,
    // sauvegarde exacte du parc : la zone (dehors / galerie / couloir / métro), l'escalier, le pont, la chute, la porte à loquet, le décalage du monde
    getSave() { return { zone: zone, at: at, asked: asked, ouv: +ouv.toFixed(3), ox: park.position.x, oz: park.position.z, fall: at === -3 ? { vy: vy, fy: fy, fx: fx, fz: fz } : undefined }; },
    setSave(sv, p) {
      if (!sv) return;
      showZone(sv.zone || 'park');
      if (Number.isFinite(sv.ox) && Number.isFinite(sv.oz)) { park.position.set(sv.ox, 0, sv.oz); uOff.value.set(sv.ox, sv.oz); }
      mist.style.background = zone === 'park' ? '#7d849c' : '#14180a'; mist.style.opacity = 0; fade = 0;
      at = Number.isFinite(sv.at) ? sv.at : -1;
      if (at === -3 && sv.fall) { vy = sv.fall.vy; fy = sv.fall.fy; fx = sv.fall.fx; fz = sv.fall.fz; }
      if (zone === 'arc' && sv.asked) { asked = true; ouv = clamp(+sv.ouv || 0, 0, 1); swing(); }
      pz = p.z - park.position.z;
    },
    stop() { showZone('park'); mist.style.background = '#7d849c'; park.position.set(HILL.x, 0, HILL.z); uOff.value.set(HILL.x, HILL.z); at = -1; time = 0; fade = 0; bedT = -1; bedGone = false; mist.style.opacity = 0; whiteOn = false; metro.reset(); },
    step(dt, p) {
      time += dt;
      let x = p.x - park.position.x, z = p.z - park.position.z, y = 0;
      const d2 = i => (path[i].x - x) ** 2 + (path[i].z - z) ** 2;
      if (inArc) {
        if (fade > 0) { fade = Math.max(0, fade - dt / 1.5); mist.style.opacity = fade; }
        if (bedT >= 0) {   // on a franchi la porte du train : on te garde sur place le temps du fondu
          bedT += dt; mist.style.opacity = 0;
          if (!bedGone) { bedGone = true; if (onBed) onBed(); }
          p.set(park.position.x + bedX, eye, park.position.z + bedZ); return;
        }
        if (zone === 'arc') { ouv = clamp(ouv + (asked ? dt / 0.9 : 0), 0, 1); swing();
          const r = arcadeStep(x, z, ouv); x = r.x; z = r.z;
          const turn = (from, to, a) => { const q = rotY(x - from[0], z - from[1], a); x = to[0] + q[0]; z = to[1] + q[1]; if (setView) setView(getYaw() + a, getPitch()); };
          if (r.exit === 1) turn(LOOP.D, LOOP.B, -LOOP.a);                   // on continue dans la galerie suivante
          else if (r.exit === 2) turn(LOOP.B, LOOP.D, LOOP.a);               // ou dans la précédente
          if (r.exit === 1 || r.exit === 2) { asked = false; ouv = 0; swing(); }
          if (r.exit === 3) { turn(SIDE.O, [0, 0], -SIDE.a); if (setView) setView(getYaw() + Math.PI, getPitch()); showZone('hall'); } }   // la porte ouverte : le couloir vert, sans coupure
        else if (zone === 'hall') { metro.step(dt, 0, 0);   // le métro, derrière la vitre, vit déjà : papillons, poussière dorée
          const r = hall.step(dt, x, z, Math.cos(getYaw()) < -0.3); x = r.x; z = r.z;
          if (r.exit) zone = 'metro'; }                                                                // la porte vitrée : le vrai métro, sans coupure
        else {
          const r = metro.step(dt, x - HDM, z - HMZ, true); x = HDM + r.x; z = HMZ + r.z; hall.anim(dt, x, z);
          if (!(x > HALL.door[0] + 0.2 && x < HALL.door[1] - 0.2)) z = Math.min(z, HALL.z1 - 0.2);    // hors de la porte, la vitre fait mur
          else if (z > HALL.z1 + 0.05) zone = 'hall';                                                  // on repasse la porte à reculons : le couloir
          if (r.white > 0) { mist.style.background = '#fff'; mist.style.opacity = r.white; whiteOn = true; }       // on avance dans la lumière
          else if (whiteOn) { whiteOn = false; mist.style.opacity = 0; }
          if (r.exit && bedT < 0) { bedT = 0; bedGone = false; bedX = x; bedZ = z; }                  // la porte du train : la chambre
        }
        // le jeu limite le joueur à ±60 m : c'est le décor qui glisse (rien ne bouge à l'écran)
        if (zone === 'hall' || zone === 'metro') { park.position.z = HILL.z - Math.max(0, z - 8); park.updateMatrixWorld(true); }
        pz = z; p.set(park.position.x + x, eye, park.position.z + z); return;
      }
      // monde sans fin : on reste près du centre du jeu et c'est le monde qui glisse
      const mx0 = p.x - HILL.x, mz0 = p.z - HILL.z;
      if (Math.hypot(mx0, mz0) > 5) { park.position.x -= mx0; park.position.z -= mz0; p.x -= mx0; p.z -= mz0; uOff.value.set(park.position.x, park.position.z); }
      dome.position.set(x, 0, z); far.position.set(x, 0, z);
      const ti = Math.round(x / T), tj = Math.round(z / T);
      tiles.forEach(c => c.position.set((ti + c.userData.i) * T, 0, (tj + c.userData.j) * T));
      park.updateMatrixWorld(true);   // sinon une image est dessinée avec l'ancien décor (éclair blanc)
      sun.position.set(x, p.y, z).addScaledVector(sunDir, 100);
      if (fade > 0) { fade = Math.max(0, fade - dt / 1.5); mist.style.opacity = fade; }
      if (at >= 0 && path[at].y > 10 && x > 5.3 && z > -26.3) at = -2;      // en haut : tout droit = le pont
      if (at === -2) {
        if (gate !== null) x = Math.min(x, gate);
        if (x < 5.2) { at = 0; for (let i = 1; i <= N; i++) if (path[i].y > 10 && (at === 0 || d2(i) < d2(at))) at = i; }
        else if (x > END + 0.2) { at = -3; vy = 0; fy = 10.7; fx = x + 0.5; fz = z; }
        else { p.set(park.position.x + x, eye + 10.7, park.position.z + clamp(z, -26.5, -24.8)); return; }
      }
      if (at === -3) {
        vy += 9 * dt; fy -= vy * dt; const k = clamp((1.6 - fy) / 1.4, 0, 1); mist.style.opacity = k;
        if (k >= 1) mist.style.background = '#14180a';
        if (k >= 1) { const n = nextPlace(); at = -1; fade = 1; p.set(park.position.x + n.x, eye, park.position.z + n.z); }
        else p.set(park.position.x + fx, eye + fy, park.position.z + fz);
        return;
      }
      if (at < 0) { if (d2(0) < 1.6 && z < path[0].z + 0.9) at = 1; else if (d2(N) < 1.6 && z > path[N].z - 0.9) at = N - 1; }
      if (at >= 0) {                                   // sur l'escalier : on suit la courbe, retenu par les rambardes
        let best = at; for (let i = Math.max(0, at - 6); i <= Math.min(N, at + 6); i++) if (d2(i) < d2(best)) best = i;
        at = best; const c = path[at], a = path[Math.max(0, at - 1)], b = path[Math.min(N, at + 1)];
        let tx = b.x - a.x, tz = b.z - a.z; const l = Math.hypot(tx, tz); tx /= l; tz /= l;
        const along = (x - c.x) * tx + (z - c.z) * tz, side = clamp((z - c.z) * tx - (x - c.x) * tz, -W + 0.3, W - 0.3);
        if ((at <= 1 && (x - path[0].x) * tx + (z - path[0].z) * tz < -1) || (at >= N - 1 && (x - path[N].x) * tx + (z - path[N].z) * tz > 1)) at = -1;
        else { const t = clamp(along, -1.1, 1.1); x = c.x + tx * t - tz * side; z = c.z + tz * t + tx * side; y = Math.max(0, c.y + (b.y - a.y) / l * t); }
      } else blocks.forEach(([bx, bz, r]) => { const dx = x - bx, dz = z - bz, d = Math.hypot(dx, dz), m = r + 0.3; if (d < m && d > 1e-4) { x = bx + dx / d * m; z = bz + dz / d * m; } });
      if (at < 0) deco.forEach(([bx, bz, r]) => { const dx = wrap(x - bx), dz = wrap(z - bz), d = Math.hypot(dx, dz), m = r + 0.3; if (d < m && d > 1e-4) { x += dx / d * (m - d); z += dz / d * (m - d); } });
      p.set(park.position.x + x, eye + y, park.position.z + z);
    }
  };
}

export function createDreamcore(o) {
  const { scene, camera } = o;
  const flat = (c, extra) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, extra));
  const mesh = (geo, mat, parent, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); parent.add(m); return m; };

  // ─── textures ───
  const brickTex = (rx, ry) => canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#1c1715'; g.fillRect(0, 0, w, h);
    const rh = h / 12;
    for (let r = 0; r < 12; r++) for (let c = -1; c < 5; c++) {
      const v = 30 + Math.random() * 18;
      g.fillStyle = 'rgb(' + (v + 12) + ',' + (v + 2) + ',' + v + ')'; g.fillRect(c * 64 + (r % 2 ? 32 : 0) + 2, r * rh + 2, 60, rh - 4);
    }
    for (let k = 0; k < 14; k++) puff(g, Math.random() * w, Math.random() * h, 20 + Math.random() * 45, 0.55, '8,5,6');
    speckle(g, w, h, 1200, 'rgba(160,140,130,.14)', 'rgba(0,0,0,.25)');
  }, [rx, ry]);
  const floorTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#50463e'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 60; k++) puff(g, Math.random() * w, Math.random() * h, 20 + Math.random() * 60, 0.3, Math.random() < 0.6 ? '20,16,14' : '120,108,96');
    speckle(g, w, h, 5000, 'rgba(150,138,122,.35)', 'rgba(10,8,7,.45)');
  }, [2, 2]);
  const woodTex = canvasTex(64, 512, (g, w, h) => {
    g.fillStyle = '#7d7260'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 120; k++) { g.fillStyle = 'rgba(35,28,20,' + Math.random() * 0.3 + ')'; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 20 + Math.random() * 90); }
    speckle(g, w, h, 900, 'rgba(200,190,170,.25)', 'rgba(20,15,10,.3)');
  });
  const cloudTex = canvasTex(256, 256, (g) => { for (let k = 0; k < 40; k++) puff(g, 60 + Math.random() * 136, 96 + Math.random() * 74, 24 + Math.random() * 32, 0.3); });
  const glowTex = canvasTex(64, 64, (g) => puff(g, 32, 32, 32, 1));
  const eyeTex = canvasTex(512, 256, (g) => {
    puff(g, 256, 128, 240, 0.55, '74,48,40'); puff(g, 256, 128, 170, 0.4, '130,92,76');
    const almond = () => { g.beginPath(); g.moveTo(92, 136); g.bezierCurveTo(170, 62, 320, 54, 420, 124); g.bezierCurveTo(336, 188, 186, 196, 92, 136); g.closePath(); };
    almond(); g.fillStyle = '#9a8a80'; g.fill(); g.save(); almond(); g.clip();
    puff(g, 100, 136, 90, 0.8, '90,45,40'); puff(g, 420, 126, 90, 0.8, '80,45,40');
    g.fillStyle = '#3d382a'; g.beginPath(); g.arc(258, 122, 58, 0, 7); g.fill();
    for (let k = 0; k < 160; k++) { const a = Math.random() * 6.28; g.strokeStyle = Math.random() < 0.5 ? 'rgba(128,112,70,.55)' : 'rgba(12,10,6,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(258 + Math.cos(a) * 20, 122 + Math.sin(a) * 20); g.lineTo(258 + Math.cos(a) * 55, 122 + Math.sin(a) * 55); g.stroke(); }
    g.fillStyle = '#030202'; g.beginPath(); g.arc(258, 122, 24, 0, 7); g.fill();
    g.fillStyle = 'rgba(235,235,255,.8)'; g.beginPath(); g.arc(240, 103, 8, 0, 7); g.fill();
    const sh = g.createLinearGradient(0, 60, 0, 150); sh.addColorStop(0, 'rgba(20,8,8,.85)'); sh.addColorStop(1, 'rgba(20,8,8,0)'); g.fillStyle = sh; g.fillRect(0, 0, 512, 256); g.restore();
    g.strokeStyle = 'rgba(22,11,9,.95)'; g.lineWidth = 9; g.beginPath(); g.moveTo(92, 136); g.bezierCurveTo(170, 62, 320, 54, 420, 124); g.stroke();
    g.lineWidth = 3; for (let k = 0; k < 34; k++) { const t = k / 33, x = 100 + t * 310, y = 130 - Math.sin(t * 3.14) * 62; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (t - 0.5) * 20, y - 14, x + (t - 0.5) * 44, y - 18); g.stroke(); }
    g.strokeStyle = 'rgba(30,16,12,.6)'; g.lineWidth = 7; g.beginPath(); g.moveTo(108, 96); g.bezierCurveTo(190, 28, 320, 24, 408, 90); g.stroke();
    g.lineWidth = 4; g.beginPath(); g.moveTo(92, 136); g.bezierCurveTo(186, 196, 336, 188, 420, 124); g.stroke();
  });
  const windowTex = canvasTex(256, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#4f6fc8'); gr.addColorStop(1, '#93aee8'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    [[46, 62, 1], [210, 40, 0.9], [134, 140, 1.25], [56, 226, 1.1], [214, 222, 1.2]].forEach(c => {
      for (let k = 0; k < 26; k++) { const dx = (Math.random() - 0.5) * 74, up = Math.random() * (1 - Math.abs(dx) / 40); puff(g, c[0] + dx * c[2] * 1.25, c[1] - up * 44 * c[2], (13 + Math.random() * 13) * c[2], 0.9, '236,234,244'); }
      for (let k = 0; k < 8; k++) puff(g, c[0] + (Math.random() - 0.5) * 60 * c[2], c[1] + 6, 9 * c[2], 0.45, '150,160,205');
    });
  });
  const smileTex = canvasTex(128, 128, (g) => {
    g.strokeStyle = g.fillStyle = 'rgba(35,25,18,.9)'; g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.stroke();
    g.beginPath(); g.arc(46, 50, 7, 0, 7); g.arc(83, 48, 7, 0, 7); g.fill();
    g.beginPath(); g.arc(64, 66, 28, 0.12 * Math.PI, 0.9 * Math.PI); g.stroke();
  });
  const sc = document.createElement('canvas'); sc.width = 64; sc.height = 48;
  const sx = sc.getContext('2d'), simg = sx.createImageData(64, 48), staticTex = new THREE.CanvasTexture(sc);
  staticTex.magFilter = THREE.NearestFilter; staticTex.colorSpace = THREE.SRGBColorSpace;
  const drawStatic = () => { const d = simg.data; for (let i = 0; i < d.length; i += 4) { const v = 90 + Math.random() * 165; d[i] = v * 0.88; d[i + 1] = v * 0.92; d[i + 2] = v; d[i + 3] = 255; } sx.putImageData(simg, 0, 0); staticTex.needsUpdate = true; };
  drawStatic();

  const glow = (parent, x, y, z, c, s, a) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c, transparent: true, opacity: a, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); sp.position.set(x, y, z); sp.scale.set(s, s, 1); parent.add(sp); return sp; };

  // ═══ LA PIÈCE (image « O céu observa ») ═══
  // La lumière est calculée ici (fenêtre + télé), sans brouillard ni tone mapping : le jeu ne peut pas l'éclaircir.
  const W = ROOM.w, D = ROOM.d, H = ROOM.h, hw = W / 2, hd = D / 2;
  const room = new THREE.Group(); room.position.set(ROOM.x, 0, ROOM.z); room.visible = false; scene.add(room);
  const eyeCam = new THREE.PerspectiveCamera(VIEW.fov, 1, 0.1, 100);
  eyeCam.position.set(0, EYE, hd - 1.2); eyeCam.rotation.set(VIEW.pitch, 0, 0, 'YXZ'); eyeCam.rotateZ(VIEW.roll); eyeCam.updateMatrixWorld(true);
  const ray = (u, v) => new THREE.Vector3(u / 368 - 1, 1 - v / 368, 0.5).unproject(eyeCam).sub(eyeCam.position).normalize();
  const atZ = (u, v, z) => { const d = ray(u, v); return d.multiplyScalar((z - eyeCam.position.z) / d.z).add(eyeCam.position); };
  const onFloor = (u, v, y) => { const d = ray(u, v); return d.multiplyScalar(((y || 0) - EYE) / d.y).add(eyeCam.position); };
  // premier mur touché ; « lift » décolle l'objet du mur
  const onWall = (u, v, lift) => {
    const d = ray(u, v), o0 = eyeCam.position;
    let k = (-hd - o0.z) / d.z;
    if (d.x) k = Math.min(k, ((d.x > 0 ? hw : -hw) - o0.x) / d.x);
    return d.multiplyScalar(k * (1 - (lift || 0.004))).add(o0);
  };
  const c2 = atZ(325, 200, -hd);
  const WIN = { x: c2.x, y: c2.y };
  const tvFoot = onFloor(590, 385);
  const TV = { x: tvFoot.x, z: tvFoot.z };
  const raw = (extra) => flat(0xffffff, Object.assign({ fog: false, toneMapped: false }, extra));
  const LIGHTS = [
    { p: [WIN.x, 1.6, -hd + 0.9], c: [0.30, 0.38, 0.75], r: 2.6 },
    { p: [TV.x - 0.2, 0.55, TV.z + 0.7], c: [0.55, 0.62, 0.95], r: 1.25 },
    { p: [-1.0, 2.2, 3.0], c: [0.15, 0.12, 0.10], r: 2.8 }
  ];
  const AMB = [0.13, 0.115, 0.11];
  // éclaire un objet sommet par sommet (objet déjà placé dans la pièce)
  function lit(m) {
    room.updateMatrixWorld(true);
    const inv = room.matrixWorld.clone().invert().multiply(m.matrixWorld), g = m.geometry = m.geometry.clone(), pos = g.attributes.position, v = new THREE.Vector3(), col = [];
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(inv);
      const c = AMB.slice();
      LIGHTS.forEach(l => { const d2 = Math.pow(v.x - l.p[0], 2) + Math.pow(v.y - l.p[1], 2) + Math.pow(v.z - l.p[2], 2), k = 1 / (1 + d2 / (l.r * l.r)); for (let j = 0; j < 3; j++) c[j] += l.c[j] * k; });
      const corner = clamp((hw - Math.abs(v.x)) / 1.2 + 0.45, 0.45, 1) * clamp((H - v.y) / 1.1 + 0.4, 0.4, 1);
      col.push(c[0] * corner, c[1] * corner, c[2] * corner);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    m.material.vertexColors = true;
    return m;
  }
  const surface = (w, h, map, x, y, z, rx, ry) => { const m = mesh(new THREE.PlaneGeometry(w, h, 56, 40), raw({ map: map }), room, x, y, z); m.rotation.set(rx, ry, 0); return lit(m); };
  surface(W, D, floorTex, 0, 0, 0, -Math.PI / 2, 0);
  surface(W, D, floorTex, 0, H, 0, Math.PI / 2, 0);
  [[0, -hd, 0, W], [0, hd, Math.PI, W], [-hw, 0, Math.PI / 2, D], [hw, 0, -Math.PI / 2, D]].forEach(s => surface(s[3], H, brickTex(s[3] / 2.8, H / 2.8), s[0], H / 2, s[1], 0, s[2]));
  const solid = (sx, sy, sz, map, x, y, z, tint) => { const m = mesh(new THREE.BoxGeometry(sx, sy, sz, 2, 24, 2), raw({ map: map }), room, x, y, z); if (tint) m.material.color.set(tint); return m; };

  // quadrilatère dont les 4 coins sont donnés à l'écran (haut-gauche, haut-droit, bas-droit, bas-gauche)
  const quad = (pts, mat, lift) => {
    const P = pts.map(p => onWall(p[0], p[1], lift)), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([P[0], P[1], P[2], P[3]].reduce((a, p) => a.concat(p.x, p.y, p.z), []), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2)); g.setIndex([0, 3, 1, 1, 3, 2]);
    mat.side = THREE.DoubleSide; return mesh(g, mat, room);
  };
  const tinted = (c, extra) => { const m = raw(extra); m.color.set(c); return m; };

  // solives au plafond
  [-3.0, -1.5, 0.1, 1.7].forEach(z => lit(solid(W, 0.2, 0.16, woodTex, 0, H - 0.1, z, 0x6a5c52)));

  // la fenêtre de ciel (la sortie) : grande, de travers, dans une embrasure sombre
  quad([[222, 138], [390, 108], [414, 268], [244, 296]], tinted(0x0c090c), 0.003);
  quad([[252, 152], [372, 129], [392, 250], [274, 275]], tinted(0x2a2228), 0.006);
  quad([[260, 155], [366, 134], [388, 243], [284, 267]], raw({ map: windowTex }), 0.01);
  glow(room, WIN.x, WIN.y, -hd + 0.5, 0x7890e8, 4.2, 0.2).material.toneMapped = false;
  // montants de travers autour de la fenêtre
  const post = (a, b, w, map, tint) => {
    const len = a.distanceTo(b), m = solid(w, len, w, map, 0, 0, 0, tint);
    m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(b).normalize()); return lit(m);
  };
  post(atZ(195, 128, -hd + 0.15), atZ(245, 305, -hd + 0.15), 0.13, woodTex, 0x55463e);

  // grands yeux fondus dans la brique
  const eyes = [];
  [[157, 212, 138, 1], [672, 152, 140, 1], [426, 196, 68, 0.85]].forEach(e => {
    const c = onWall(e[0], e[1], 0.06), size = c.distanceTo(eyeCam.position) * e[2] / 578;
    const m = mesh(new THREE.PlaneGeometry(size, size / 2), tinted(0xa89894, { map: eyeTex, transparent: true, depthWrite: false, opacity: e[3] }), room, c.x, c.y, c.z);
    m.rotation.y = Math.atan2(-c.x, hd - 1.2 - c.z) * 0.7;
    m.userData = { t: 1 + Math.random() * 5, b: 0 }; eyes.push(m);
  });

  // deux cadres accrochés de travers
  [[[[155, 29], [189, 21], [202, 113], [167, 122]], [[161, 39], [184, 34], [194, 104], [172, 109]]],
   [[[549, 95], [573, 89], [583, 145], [558, 151]], [[554, 101], [569, 97], [577, 140], [562, 144]]]].forEach(f => {
    quad(f[0], tinted(0x9a8a74), 0.012); quad(f[1], tinted(0x17141c), 0.018);
  });

  // poutres : une énorme au premier plan, une au fond à droite, et la planche appuyée
  const obstacles = [];
  const beam = (top, foot, px, tint) => {
    const b = atZ(foot[0], foot[1], onFloor(foot[0], foot[1]).z), a = atZ(top[0], top[1], b.z - 0.25);
    const low = b.clone().addScaledVector(a.clone().sub(b).normalize(), -0.12), high = a.clone().addScaledVector(a.clone().sub(b).normalize(), 0.8);
    const w = b.distanceTo(eyeCam.position) * px / 578, m = post(high, low, w, woodTex, tint);
    obstacles.push({ x: b.x, z: b.z, r: w / 2 }); return { mesh: m, a: high, b: low, w: w };
  };
  const left = beam([22, 118], [240, 622], 62, 0xd0cabc);
  beam([447, 0], [520, 345], 40, 0x8a8078);
  { const b = onFloor(297, 655), a = atZ(176, 447, b.z + 0.08); const q = onFloor(299, 652), t2 = atZ(174, 442, left.b.z + left.w); post(t2, q, 0.06, woodTex, 0xffe8c0); }
  // smiley peint sur la face de la grosse poutre
  { const up = left.a.clone().sub(left.b).normalize(), p = atZ(128, 347, left.b.z + 0.3);
    const axis = left.b.clone().addScaledVector(up, p.clone().sub(left.b).dot(up));
    const front = new THREE.Vector3(0, 0, 1).applyQuaternion(left.mesh.quaternion);
    const sm = mesh(new THREE.PlaneGeometry(left.w * 0.9, left.w * 0.9), tinted(0xaaaaaa, { map: smileTex, transparent: true, depthWrite: false }), room);
    sm.position.copy(axis).addScaledVector(front, left.w / 2 + 0.006); sm.quaternion.copy(left.mesh.quaternion); }

  // grosse télé à neige + câble
  const tvSize = eyeCam.position.distanceTo(new THREE.Vector3(TV.x, 0.4, TV.z)) / 578;
  const tv = new THREE.Group(); tv.position.set(TV.x, 0, TV.z); tv.rotation.y = -0.28; tv.scale.setScalar(tvSize * 112 / 0.86); room.add(tv);
  mesh(new THREE.BoxGeometry(0.86, 0.68, 0.5), tinted(0x121015), tv, 0, 0.34, 0);
  mesh(new THREE.PlaneGeometry(0.67, 0.55), raw({ map: staticTex }), tv, -0.05, 0.35, 0.255);
  glow(tv, -0.05, 0.35, 0.4, 0x8fa4ff, 1.8, 0.45).material.toneMapped = false;
  obstacles.push({ x: TV.x, z: TV.z, r: 0.5 });
  const wire = (pts, r) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => onFloor(p[0], p[1], 0.02))), 60, r, 6), tinted(0x040405), room);
  wire([[645, 357], [700, 363], [712, 383], [695, 405], [712, 424], [750, 432]], 0.013);

  // gravats, débris et poussière : surtout au premier plan à gauche
  const rubbleGeo = new THREE.DodecahedronGeometry(1, 0);
  const chunk = (p, s, c, flatten) => { const r = mesh(rubbleGeo, raw(), room, p.x, s * flatten * 0.7, p.z); r.scale.set(s, s * flatten, s * (0.6 + Math.random())); r.rotation.set(Math.random() * 0.4, Math.random() * 6, Math.random() * 0.4); lit(r).material.color.set(c); };
  for (let k = 0; k < 420; k++) {
    const side = Math.random() < 0.5 ? -1 : 1, p = { x: side * (hw - Math.pow(Math.random(), 0.7) * 2.8), z: (Math.random() - 0.5) * (D - 0.3) };
    chunk(p, 0.012 + Math.pow(Math.random(), 3) * 0.11, [0x44382f, 0x5a4e42, 0x1e1815, 0x332a24][k % 4], 0.45);
  }
  [[60, 600], [105, 640], [35, 640], [150, 690], [75, 700], [300, 628], [690, 300], [710, 270], [660, 318]].forEach((q, i) => { const p = onFloor(q[0], q[1]); chunk(p, i > 5 ? 0.16 : 0.1, i % 2 ? 0x4a3d34 : 0x2a211d, 0.5); });
  { const p = onFloor(42, 668); mesh(new THREE.BoxGeometry(0.17, 0.08, 0.11), tinted(0x1c2a55), room, p.x, 0.05, p.z).rotation.y = 0.5; }
  for (let k = 0; k < 6; k++) { wire([[0, 690 + k * 9], [95, 668 + k * 11]], 0.006); wire([[k * 18, 684], [k * 18 + 22, 736]], 0.006); }
  wire([[120, 560], [200, 590], [260, 640], [330, 618]], 0.008);

  // nuages : de vraies boules de cumulus, aux mêmes endroits que sur l'image
  const bankTex = () => canvasTex(256, 160, (g, w, h) => {
    const grid = Array.from({ length: 4096 }, Math.random);
    const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), at = (i, j) => grid[((i & 63) << 6) | (j & 63)];
      return (at(xi, yi) * (1 - ux) + at(xi + 1, yi) * ux) * (1 - uy) + (at(xi, yi + 1) * (1 - ux) + at(xi + 1, yi + 1) * ux) * uy; };
    const fbm = (x, y) => { let v = 0, a = 0.5, f = 1; for (let o = 0; o < 5; o++) { v += a * vn(x * f, y * f); a *= 0.55; f *= 2.1; } return v; };
    const dens = (x, y) => { const dx = (x - w / 2) / (w * 0.47), dy = (y - h * 0.57) / (h * (y < h * 0.57 ? 0.52 : 0.4)); return (1 - (dx * dx + dy * dy)) + (fbm(x / 34, y / 30) - 0.52) * 1.9; };
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = dens(x, y), i = (y * w + x) * 4, edge = Math.min(1, Math.min(x, w - x, y, h - y) / 14);
      const lightUp = clamp((d - dens(x - 4, y - 11)) * 0.9, -0.5, 1);          // côté éclairé : le haut des volutes
      const v = clamp(150 + lightUp * 70 - (y / h - 0.5) * 70, 80, 225);
      img.data[i] = v; img.data[i + 1] = v - 8; img.data[i + 2] = v + 2; img.data[i + 3] = 235 * smooth((d - 0.02) / 0.9) * edge;
    }
    g.putImageData(img, 0, 0);
  });
  const banks = [bankTex(), bankTex(), bankTex(), bankTex()];
  const clouds = [];
  [[265, 385, 170], [345, 372, 130], [215, 455, 150], [318, 462, 250], [425, 455, 190], [392, 522, 230], [505, 512, 210], [300, 520, 130],
   [468, 588, 220], [580, 575, 200], [545, 648, 250], [640, 640, 180], [448, 690, 220], [610, 712, 230], [360, 420, 190]].forEach((c, k) => {
    const p = onFloor(c[0], c[1], 0.2), s = eyeCam.position.distanceTo(p) * c[2] / 578 * 1.3;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: banks[k % 4], transparent: true, opacity: 0.85, depthWrite: false, fog: false, toneMapped: false }));
    sp.material.color.set(k < 3 || k === 14 ? 0x716e92 : (k > 10 ? 0x77707a : 0x938c98));
    sp.position.copy(p); sp.scale.set(s, s * 0.6, 1); sp.userData = { x: p.x, z: p.z, ph: Math.random() * 6.28 }; room.add(sp); clouds.push(sp);
  });

  // voile de l'image : bords sombres, teinte violette, grain
  const grain = document.createElement('canvas'); grain.width = grain.height = 160;
  { const g = grain.getContext('2d'), d = g.createImageData(160, 160); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 17; } g.putImageData(d, 0, 0); }
  const film = document.createElement('div');
  film.style.cssText = 'position:fixed;pointer-events:none;z-index:5;display:none;background-image:url(' + grain.toDataURL() + '),radial-gradient(ellipse 75% 80% at 48% 55%, rgba(30,20,45,.04) 30%, rgba(8,4,14,.5) 70%, rgba(2,0,5,.88) 100%)';
  document.body.appendChild(film);

  // ═══ LA PRAIRIE SANS FIN (image « Dream core ») ═══
  // Monde « tapis roulant » : le joueur reste près du point d'arrivée (le jeu le limite à ±60 m) et c'est le monde qui glisse (off).
  // Sol et ciel le suivent, le relief et la route sont calculés à partir de la position VIRTUELLE : on peut marcher indéfiniment.
  const hill = new THREE.Group(); hill.position.set(HILL.x, 0, HILL.z); hill.visible = false; scene.add(hill);
  const world = new THREE.Group(); hill.add(world);          // ce qui a une place fixe : porte et nuage
  const off = { x: 0, z: 0 };
  const START = 10, DIST = 37, DOORZ = START - DIST, F = 338 / Math.tan(HILLFOV * Math.PI / 360);
  const atDoor = (u, v, d) => ({ x: (u - 368) * d / F, y: EYE + (338 - v) * d / F });
  const DOORX = atDoor(419, 0, DIST).x, DOORW = 108 * DIST / F;

  // relief (la même formule est recopiée dans le shader du sol)
  const height = (x, z) => {
    const d = START - z, r = Math.hypot(x, d - 20);
    const crest = -0.75 - 0.75 * smooth((x - 2) / 16) + 1.15 * Math.exp(-(x + 1) * (x + 1) / 84.5);
    return crest * smooth((d - 12) / 25) - Math.min(12, 0.13 * Math.max(d - DIST, 0))
      + smooth((r - 45) / 90) * (2.6 * Math.sin(x * 0.031 + 1.3) * Math.sin(z * 0.027) + 1.7 * Math.sin(x * 0.013 - z * 0.019) - 0.6);
  };

  // tracé de la route : x en fonction de la distance d. Une seule route, qui vient de loin derrière et s'arrête au seuil de la porte.
  const KNOTS = [[-6, -1.6], [0, 0], [7, -1.4], [14, 1.8], [22, 3.6], [30, 3.0], [37, DOORX], [45, DOORX]];
  const roadX = d => {
    if (d <= -6) return -1.6 + 4.5 * Math.sin((d + 6) * 0.045) + 2.5 * Math.sin((d + 6) * 0.017);
    let i = 0; while (i < KNOTS.length - 2 && d > KNOTS[i + 1][0]) i++;
    const p1 = KNOTS[i], p2 = KNOTS[i + 1], p0 = KNOTS[i - 1] || p1, p3 = KNOTS[i + 2] || p2, h = p2[0] - p1[0], t = clamp((d - p1[0]) / h, 0, 1);
    const m1 = (p2[1] - p0[1]) / (p2[0] - p0[0]) * h, m2 = (p3[1] - p1[1]) / (p3[0] - p1[0]) * h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
  };
  const RD0 = -40, RD1 = 45, RN = 1024, rd = new Float32Array(RN * 4);
  for (let i = 0; i < RN; i++) rd[i * 4] = roadX(RD0 + (RD1 - RD0) * i / (RN - 1));
  const roadData = new THREE.DataTexture(rd, RN, 1, THREE.RGBAFormat, THREE.FloatType); roadData.needsUpdate = true;

  // sol : disque centré sur le joueur, serré près des pieds, jusqu'à 520 m
  const disc = new THREE.BufferGeometry();
  { const RINGS = 150, SEG = 200, pos = [], idx = [];
    for (let i = 0; i <= RINGS; i++) { const r = 520 * Math.pow(i / RINGS, 2.3); for (let j = 0; j <= SEG; j++) { const a = j / SEG * Math.PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); } }
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < SEG; j++) { const a = i * (SEG + 1) + j, c = a + SEG + 1; idx.push(a, a + 1, c, a + 1, c + 1, c); }
    disc.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); disc.setIndex(idx); }
  const groundMat = new THREE.ShaderMaterial({
    uniforms: { uOff: { value: new THREE.Vector2() }, uCenter: { value: new THREE.Vector2() }, uRoad: { value: roadData } },
    side: THREE.DoubleSide,
    vertexShader: `
      uniform vec2 uOff, uCenter; varying vec2 vP, vRel; varying float vDist, vSlope;
      float S(float k){ k = clamp(k, 0.0, 1.0); return k*k*(3.0-2.0*k); }
      float H(vec2 p){
        float d = ${START.toFixed(1)} - p.y, r = length(vec2(p.x, d - 20.0));
        float crest = -0.75 - 0.75*S((p.x-2.0)/16.0) + 1.15*exp(-(p.x+1.0)*(p.x+1.0)/84.5);
        return crest*S((d-12.0)/25.0) - min(12.0, 0.13*max(d-${DIST.toFixed(1)}, 0.0))
          + S((r-45.0)/90.0)*(2.6*sin(p.x*0.031+1.3)*sin(p.y*0.027) + 1.7*sin(p.x*0.013-p.y*0.019) - 0.6);
      }
      void main(){
        vec2 local = position.xz + uCenter; vP = local + uOff; vRel = position.xz; vDist = length(position.xz);
        float h = H(vP); vSlope = H(vP) - H(vP + vec2(0.0, 2.5));
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(local.x, h, local.y, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D uRoad; varying vec2 vP, vRel; varying float vDist, vSlope;
      float hash(vec2 p){ return fract(sin(dot(mod(p, 289.0), vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
      float roadX(float d){
        if (d < ${RD0.toFixed(1)}) return -1.6 + 4.5*sin((d+6.0)*0.045) + 2.5*sin((d+6.0)*0.017);
        float u = (d - (${RD0.toFixed(1)})) / ${(RD1 - RD0).toFixed(1)};
        return texture2D(uRoad, vec2(u * ${((RN - 1) / RN).toFixed(6)} + ${(0.5 / RN).toFixed(6)}, 0.5)).r;
      }
      void main(){
        float d = ${START.toFixed(1)} - vP.y;
        // herbe : grandes taches, touffes, brins (les détails fins s'effacent au loin)
        float big = noise(vP*0.09) * 0.6 + noise(vP*0.31) * 0.4;
        float tuft = mix(noise(vP*2.3), 0.5, smoothstep(8.0, 35.0, vDist));
        float blade = mix(noise(vP*13.0), 0.5, smoothstep(3.0, 16.0, vDist));
        vec3 col = mix(vec3(0.31,0.35,0.17), vec3(0.41,0.46,0.23), smoothstep(3.0, 30.0, vDist));
        col *= 0.78 + big*0.34 + (tuft-0.5)*0.30 + (blade-0.5)*0.4;
        col *= 1.0 + clamp(vSlope*0.55, -0.2, 0.25);
        col = mix(col, vec3(0.55,0.59,0.38), 0.75*exp(-(pow(vP.x+4.0, 2.0)/260.0 + pow(d-36.0, 2.0)/130.0)));
        // route : deux ornières de terre, herbe rase au milieu, bords irréguliers
        if (d < ${(DIST + 0.3).toFixed(2)}) {
          float slope = (roadX(d+0.25) - roadX(d-0.25)) / 0.5;
          float x = (vP.x - roadX(d)) / sqrt(1.0 + slope*slope) + (noise(vP*2.7)-0.5)*0.11;
          float aa = fwidth(x) + 0.015;
          float verge = 1.0 - smoothstep(2.15, 2.45 + aa, abs(x));
          float rut = 1.0 - smoothstep(0.2, 0.55 + aa, abs(abs(x) - 1.05));
          float fade = 1.0 - 0.2*smoothstep(20.0, 37.0, d);
          vec3 dirt = vec3(0.56,0.51,0.38) * (0.75 + noise(vP*7.0)*0.3 + noise(vP*1.1)*0.2);
          vec3 pale = vec3(0.76,0.72,0.60) * (0.82 + noise(vP*11.0)*0.22 + noise(vP*1.3)*0.12);
          col = mix(col, dirt, verge * fade * 0.92);
          col = mix(col, pale, rut * fade);
        }
        // l'air bleuit le lointain jusqu'à l'horizon
        col = mix(col, vec3(0.47,0.55,0.66), smoothstep(45.0, 430.0, vDist) * 0.96);
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  const ground = mesh(disc, groundMat, hill); ground.frustumCulled = false;

  // ─── le blé : un champ au loin, en X -33.32 / Z 31.17. Il ne te suit pas, ses tiges sont longues, et s'écarte quand tu passes ───
  const wheatTime = { value: 0 };
  {
    const COUNT = 4500, pos = [], idx = [], base = new Float32Array(COUNT * 3);
    const tri = (a, b, c) => { const n = pos.length / 3; pos.push(...a, ...b, ...c); idx.push(n, n + 1, n + 2); };
    for (let k = 0; k < 7; k++) {                       // une touffe : 7 tiges fines, un épi rond et ses barbes
      const x = (Math.random() - 0.5) * 0.7, z = (Math.random() - 0.5) * 0.7, y = 0.85 + Math.random() * 0.3;
      tri([x - 0.008, 0, z], [x + 0.008, 0, z], [x, y, z]);
      tri([x, y - 0.02, z], [x + 0.028, y + 0.06, z], [x, y + 0.15, z]);
      tri([x, y - 0.02, z], [x, y + 0.15, z], [x - 0.028, y + 0.06, z]);
      tri([x, y - 0.02, z - 0.028], [x, y + 0.06, z + 0.028], [x, y + 0.15, z]);
      [-0.05, 0, 0.05].forEach(e => tri([x - 0.003, y + 0.11, z], [x + 0.003, y + 0.11, z], [x + e, y + 0.26, z]));
    }
    for (let i = 0; i < COUNT; i++) {
      const a = Math.random() * 6.2832, r = Math.sqrt(Math.random());   // champ ovale, pas de bord droit
      base[i * 3] = -33.32 + Math.cos(a) * r * 18; base[i * 3 + 1] = 31.17 + Math.sin(a) * r * 12; base[i * 3 + 2] = Math.random();
    }
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
    geo.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 3)); geo.instanceCount = COUNT;
    const wheat = mesh(geo, new THREE.ShaderMaterial({
      uniforms: { uOff: groundMat.uniforms.uOff, uCenter: groundMat.uniforms.uCenter, uT: wheatTime },
      side: THREE.DoubleSide,
      vertexShader: `
        attribute vec3 aBase; uniform vec2 uOff, uCenter; uniform float uT; varying float vY, vGust, vDist, vTone;
        float S(float k){ k = clamp(k, 0.0, 1.0); return k*k*(3.0-2.0*k); }
        float H(vec2 p){
          float d = ${START.toFixed(1)} - p.y, r = length(vec2(p.x, d - 20.0));
          float crest = -0.75 - 0.75*S((p.x-2.0)/16.0) + 1.15*exp(-(p.x+1.0)*(p.x+1.0)/84.5);
          return crest*S((d-12.0)/25.0) - min(12.0, 0.13*max(d-${DIST.toFixed(1)}, 0.0))
            + S((r-45.0)/90.0)*(2.6*sin(p.x*0.031+1.3)*sin(p.y*0.027) + 1.7*sin(p.x*0.013-p.y*0.019) - 0.6);
        }
        void main(){
          vec2 p = aBase.xy, away = p - (uCenter + uOff); vDist = length(away);
          vGust = sin(p.x*0.35 + p.y*0.22 - uT*0.9);          // une seule brise lente
          float a = aBase.z * 6.2832, c = cos(a), s = sin(a);
          vec3 v = vec3(c*position.x - s*position.z, position.y, s*position.x + c*position.z) * (0.85 + 0.3*aBase.z);
          vY = position.y; vTone = aBase.z;
          float bend = v.y * v.y * 0.5;
          v.x += bend * (0.10 + 0.14*vGust); v.z += bend * 0.05 * vGust;
          v.xz += normalize(away + 0.001) * bend * 0.9 * (1.0 - S(vDist / 1.4));   // les épis s'écartent autour de toi
          vec2 local = p - uOff;
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(local.x + v.x, H(p) + v.y, local.y + v.z, 1.0);
        }`,
      fragmentShader: `
        varying float vY, vGust, vDist, vTone;
        void main(){
          vec3 col = mix(vec3(0.24,0.22,0.11), vec3(0.55,0.45,0.22), smoothstep(0.0, 0.8, vY));   // pied dans l'ombre
          col = mix(col, vec3(0.70,0.60,0.36), smoothstep(0.9, 1.3, vY));                          // épis paille, sans éclat
          col *= 0.82 + 0.3*vTone + 0.07*vGust;
          col = mix(col, vec3(0.47,0.55,0.66), smoothstep(45.0, 430.0, vDist) * 0.96);
          gl_FragColor = vec4(col, 1.0);
        }`
    }), hill);
    wheat.frustumCulled = false;
  }

  const sky = mesh(new THREE.SphereGeometry(600, 48, 48), flat(0xffffff, { side: THREE.BackSide, fog: false, toneMapped: false, map: canvasTex(1024, 1024, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    [[0, '#324a73'], [0.33, '#3d5680'], [0.415, '#536a92'], [0.455, '#7281a0'], [0.49, '#8a94a8'], [0.505, '#778ca8'], [1, '#778ca8']].forEach(c => gr.addColorStop(c[0], c[1]));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 220; k++) { const x = Math.random() * w, y = h * (0.42 + Math.random() * 0.075), rx = 30 + Math.random() * 90, c = Math.random() < 0.5 ? 'rgba(165,172,190,.07)' : 'rgba(72,90,122,.08)';
      [x - w, x, x + w].forEach(px => { g.fillStyle = c; g.beginPath(); g.ellipse(px, y, rx, 1.5 + (k % 4), 0, 0, 7); g.fill(); }); }
  }) }), hill); sky.frustumCulled = false;

  // ─── le cumulus : un vrai volume 3D (on le voit tourner et se décaler en marchant) ───
  const CD = DIST + 8;                                    // son centre, derrière la porte
  const BOX = { w: 400 * CD / F, h: 370 * CD / F, t: 12 };
  let cloud = null;
  function buildCloud() {
    const NX = 128, NY = 120, NZ = 48, dens = new Float32Array(NX * NY * NZ), data = new Uint8Array(NX * NY * NZ * 2);
    const rnd = (() => { let a = 7; return () => (a = (a * 16807) % 2147483647) / 2147483647; })();
    const grid = Float32Array.from({ length: 32768 }, rnd);
    const at = (i, j, k) => grid[((i & 31) << 10) | ((j & 31) << 5) | (k & 31)];
    const lerp = (a, b, t) => a + (b - a) * t;
    const noise = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = smooth(x - i), v = smooth(y - j), w = smooth(z - k);
      return lerp(lerp(lerp(at(i, j, k), at(i + 1, j, k), u), lerp(at(i, j + 1, k), at(i + 1, j + 1, k), u), v), lerp(lerp(at(i, j, k + 1), at(i + 1, j, k + 1), u), lerp(at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1), u), v), w); };
    // contour relevé sur l'image : [u, v, rayon] en pixels
    const balls = [
      [422,100,40],[398,135,42],[460,132,46],[432,180,70],[385,195,45],[492,190,48],[420,255,88],[495,255,60],[375,272,55],[445,318,82],[378,325,45],[515,322,42],[420,350,48],[485,350,42],
      [405,85,26],[446,80,24],[478,108,22],[368,135,24],
      [325,168,18],[350,188,30],[345,235,22],[322,272,32],[296,272,15],[328,312,30],[345,345,22],
      [522,150,24],[545,188,26],[584,193,24],[600,212,12],[560,230,30],[545,272,28],[590,280,17],[535,350,22]
    ].map(b => ({ x: (b[0] - 450) * CD / F, y: (210 - b[1]) * CD / F, z: (rnd() - 0.5) * 3, r: b[2] * CD / F }));
    // petites bosses à la surface de chaque masse : l'aspect « chou-fleur » du cumulus
    const all = balls.slice();
    balls.forEach(b => { for (let k = 0; k < 14; k++) { const a = rnd() * 6.28, c = rnd() * 2 - 1, q = Math.sqrt(1 - c * c); all.push({ x: b.x + Math.cos(a) * q * b.r * 0.82, y: b.y + c * b.r * 0.82, z: b.z + Math.abs(Math.sin(a)) * q * b.r * 0.82, r: b.r * (0.2 + rnd() * 0.14) }); } });
    const field = new Float32Array(NX * NY * NZ).fill(-9), sx = BOX.w / NX, sy = BOX.h / NY, sz = BOX.t / NZ;
    const range = (c, r, size, step, n) => [Math.max(0, Math.floor((c - r + size / 2) / step)), Math.min(n - 1, Math.ceil((c + r + size / 2) / step))];
    all.forEach(b => {
      const m = b.r + 0.8, I = range(b.x, m, BOX.w, sx, NX), J = range(b.y, m, BOX.h, sy, NY), K = range(b.z, m, BOX.t, sz, NZ);
      for (let k = K[0]; k <= K[1]; k++) for (let j = J[0]; j <= J[1]; j++) for (let i = I[0]; i <= I[1]; i++) {
        const q = b.r - Math.hypot((i + 0.5) * sx - BOX.w / 2 - b.x, (j + 0.5) * sy - BOX.h / 2 - b.y, (k + 0.5) * sz - BOX.t / 2 - b.z), id = (k * NY + j) * NX + i;
        if (q > field[id]) field[id] = q;
      }
    });
    for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const id = (k * NY + j) * NX + i; if (field[id] < -0.8) continue;
      const x = i * sx, y = j * sy, z = k * sz;
      const n = noise(x * 1.1, y * 1.1, z * 1.1) * 0.55 + noise(x * 2.4, y * 2.4, z * 2.4) * 0.3 + noise(x * 5, y * 5, z * 5) * 0.15;
      const edge = Math.min(1, Math.min(i, NX - 1 - i, j, NY - 1 - j, k, NZ - 1 - k) / 3);
      dens[id] = clamp((field[id] + (n - 0.5) * 1.5) / 0.45, 0, 1) * edge;
    }
    // lumière précalculée : soleil en haut à gauche, devant
    const sun = [-0.55, 0.75, 0.38], step = 0.7;
    for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const id = (k * NY + j) * NX + i; if (!dens[id]) continue;
      let sum = 0;
      for (let q = 1; q <= 9; q++) {
        const a = Math.round(i + sun[0] * step * q / BOX.w * NX), b = Math.round(j + sun[1] * step * q / BOX.h * NY), c = Math.round(k + sun[2] * step * q / BOX.t * NZ);
        if (a < 0 || b < 0 || c < 0 || a >= NX || b >= NY || c >= NZ) break;
        sum += dens[(c * NY + b) * NX + a];
      }
      data[id * 2] = dens[id] * 255; data[id * 2 + 1] = Math.exp(-sum * 0.3) * 255;
    }
    // le volume est « photographié » de face dans une image : même relief, et ça s'affiche sur tous les appareils
    const CW = NX * 4, CH = NY * 4, cv = document.createElement('canvas'); cv.width = CW; cv.height = CH;
    const g = cv.getContext('2d'), img = g.createImageData(CW, CH), dz = BOX.t / NZ;
    // bruit qui déforme les bords : filaments et volutes d'un vrai nuage
    const grain2 = Float32Array.from({ length: 4096 }, rnd), gv = (i, j) => grain2[((i & 63) << 6) | (j & 63)];
    const n2 = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j); return lerp(lerp(gv(i, j), gv(i + 1, j), u), lerp(gv(i, j + 1), gv(i + 1, j + 1), u), v); };
    const fbm = (x, y) => (n2(x, y) * 0.5 + n2(x * 2.1, y * 2.1) * 0.27 + n2(x * 4.3, y * 4.3) * 0.15 + n2(x * 9, y * 9) * 0.08) - 0.5;
    for (let py = 0; py < CH; py++) {
      for (let px = 0; px < CW; px++) {
        const fx = clamp(px / 4 - 0.375 + fbm(px / 40, py / 40) * 11, 0, NX - 1.001), i = fx | 0, u = fx - i;
        const fy = clamp((CH - 1 - py) / 4 - 0.375 + fbm(px / 40 + 17, py / 40 + 9) * 11, 0, NY - 1.001), j = fy | 0, v = fy - j;
        const w0 = (1 - u) * (1 - v), w1 = u * (1 - v), w2 = (1 - u) * v, w3 = u * v;
        let sum = 0, alpha = 0;
        for (let k = NZ - 1; k >= 0 && alpha < 0.98; k--) {
          const p = ((k * NY + j) * NX + i) * 2, q = p + NX * 2;
          const d = (data[p] * w0 + data[p + 2] * w1 + data[q] * w2 + data[q + 2] * w3) / 255;
          if (d < 0.01) continue;
          const light = (data[p + 1] * w0 + data[p + 3] * w1 + data[q + 1] * w2 + data[q + 3] * w3) / 255 / Math.max(d, 0.35);
          const add = (1 - Math.exp(-d * dz * 3.4)) * (1 - alpha);
          sum += Math.pow(clamp(light, 0, 1), 0.8) * add; alpha += add;
        }
        const o = (py * CW + px) * 4, l = alpha ? sum / alpha : 0;
        const h = py / CH, air = 0.08 + 0.75 * smooth((h - 0.5) / 0.3), tex = fbm(px / 18 + 5, py / 18) * 26;   // l'air bleuit la base
        img.data[o] = lerp(128 + 112 * l + tex, 119, air); img.data[o + 1] = lerp(127 + 108 * l + tex, 140, air); img.data[o + 2] = lerp(150 + 85 * l + tex, 168, air);
        img.data[o + 3] = alpha * 255 * (1 - 0.6 * smooth((h - 0.7) / 0.2));
      }
    }
    g.putImageData(img, 0, 0);
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
    cloud = new THREE.Sprite(new THREE.SpriteMaterial({ map: map, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
    // très loin à l'horizon et géant : il bouge à peine quand on marche, comme un vrai nuage
    const FAR = 320, K = FAR / CD * 1.3;                 // 1.3 = sa taille vue depuis le point d'arrivée
    cloud.scale.set(BOX.w * K, BOX.h * K, 1);
    cloud.position.set((450 - 368) * CD / F * FAR / CD, EYE + (338 - 210) * CD / F * K - 3, START - FAR);
    world.add(cloud);
  }

  // la porte noire
  { const top = atDoor(419, 228, DIST), bottom = height(DOORX, DOORZ) - 0.05;
    mesh(new THREE.PlaneGeometry(DOORW + 0.25, top.y - bottom + 0.12), flat(0xdfe2ea, { fog: false, toneMapped: false, transparent: true, opacity: 0.5 }), world, DOORX, (top.y + bottom) / 2, DOORZ - 0.02);
    mesh(new THREE.PlaneGeometry(DOORW, top.y - bottom), flat(0x000000, { fog: false, toneMapped: false }), world, DOORX, (top.y + bottom) / 2, DOORZ); }

  // ═══ LE PARC (derrière la porte noire) : en vraie 3D, voir createPark plus haut ═══
  const park = new THREE.Group(); park.position.set(HILL.x, 0, HILL.z); park.visible = false; scene.add(park);
  const parc = createPark({ park, eye: EYE, lift: PARKCAM.lift, onBed: () => goBed(), setView: (y, p) => { if (o.setView) o.setView(y, p); },
    getYaw: () => new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ').y, getPitch: () => new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ').x });
  // ─── cliquer (ou toucher, ou touche E) sur la porte à loquet ───
  let canvas = null, down = null;
  const lens = new THREE.PerspectiveCamera();
  function tryOpen(e) {
    if (state !== 'park' || !canvas) return;
    lens.copy(camera, false); lens.fov = PARKCAM.fov; lens.updateProjectionMatrix(); camera.getWorldPosition(lens.position); camera.getWorldQuaternion(lens.quaternion); lens.updateMatrixWorld(true);
    const ndc = new THREE.Vector2(0, 0);                                        // souris capturée ou touche E : le centre de l'écran
    if (e && !document.pointerLockElement) { const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); }
    if (parc.click(lens, ndc)) sound('thud');
  }
  window.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; }, true);
  window.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10 && !(e.target.closest && e.target.closest('button,a,input,select'))) tryOpen(e); down = null; }, true);
  window.addEventListener('keydown', e => { if (e.code === 'KeyE' && !e.repeat) tryOpen(null); });
  function inPark() {
    parc.stop();
    state = 'park'; hill.visible = false; park.visible = true; off.x = off.z = 0; here = null; catV = null;
    film.style.display = 'block'; film.style.opacity = 0.2; if (o.dreamMode) o.dreamMode(true);
  }

  // ─── la chambre : la sortie du métro (dreambedroom.js), un dreamcore de plus ───
  let bedPos = null, bedAcc = 0;
  // goBed(saved) : on reprend TOUJOURS là où tu étais (même lieu, mêmes x/z, même regard) :
  // la SEULE source : la sauvegarde exacte (dreamcore.save). Plus de « dernier rêve » mémorisé à part.
  function goBed(saved) {
    if (state === 'bed') return;
    const dream = saved || null;
    try { localStorage.removeItem('dreamcore.last'); } catch (e) { /* rien */ }   // ancienne copie périmée : on la supprime, elle n'est plus jamais lue
    state = 'bed'; bedPos = camera.position.clone(); here = null; catV = null; G.zone = '';
    try { localStorage.setItem(KEY, JSON.stringify({ zone: 'bed', dream: dream })); } catch (e) { /* stockage refusé */ }
    try {
      window.IllusionDream.enter(() => leave(), dream, { white: false, quick: true });   // plus de « Wake up » : on n'en sort que par IllusionDream.exit() ou par RESET POSITION
      park.visible = false; film.style.display = 'none';
      say(4, 'bedArrive');
    } catch (e) { console.warn('[Dreamcore] la chambre ne démarre pas', e); leave(); }
  }

  // ─── le chat guide : il marche DEVANT toi, vers la sortie (fenêtre, puis porte noire), et parle selon l'endroit ───
  let cat = o.cat || null, catV = null, catP = null, catYaw = 0, catFall = null;
  const turnTo = (cur, goal, k) => { let d = goal - cur; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return cur + d * Math.min(1, k); };
  function moveToward(c, tx, tz, dt, speed) {
    const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
    if (d < 0.04) return 0;
    const s = Math.min(d, speed * dt); c.x += dx / d * s; c.z += dz / d * s; return s;
  }
  const WINSPOT = { x: WIN.x + 1.3, z: -hd + 1.1 };                          // où il t'attend, près de la fenêtre
  const FRAME_PTS = [onWall(178, 72, 0.01), onWall(566, 122, 0.01)];
  const walk = makeWalker(); let hop = 0, lastState = '';
  // ── la fenêtre gardée, et ses passages (fenêtre, porte noire) ──
  const CAT_SIZE = 1.15, ROOMKEY = 'dreamcore.roomtalk';
  const W8 = { jump: -1, shove: 0, pushing: false, pushed: false, sayT: 0, openT: 0, stuck: 0 };   // fenêtre
  const DR = { t: -1, from: null, first: false, away: 0, greet: false };                             // porte noire
  try { window.__catIntroDone = localStorage.getItem(ROOMKEY) === '1'; } catch (e) { window.__catIntroDone = false; }
  window.__roomTalkDone = () => { window.__catIntroDone = true; try { localStorage.setItem(ROOMKEY, '1'); } catch (e) {} };
  const sayNow = key => { const t = guideLine(key); if (t && o.say) o.say(t); };
  function resetPassages() {
    W8.jump = -1; W8.shove = W8.openT = W8.stuck = W8.sayT = 0; W8.pushing = W8.pushed = false;
    DR.t = -1; DR.first = DR.greet = false; DR.away = 0;
    if (cat) { cat.userData.mute = cat.userData.shoved = false; cat.scale.setScalar(CAT_SIZE); }
  }
  function vanish() { cat.visible = false; if (!cat.userData.mute && o.hush) o.hush(); cat.userData.mute = true; }
  const windowOpen = () => W8.jump >= 1;                     // on ne passe qu'après lui

  function roomWindowCat(dt, p, pos) {                       // renvoie la pose près de la fenêtre, ou null
    const sill = { x: ROOM.x + WIN.x, y: (WIN.y || 1.2) - 0.4, z: ROOM.z - hd + 0.32 };
    const near = Math.hypot(p.x - sill.x, p.z - sill.z) < 3.2, done = !!window.__catIntroDone;
    if (!done && !(o.choosing && o.choosing()) && (W8.stuck += dt) > 240) window.__roomTalkDone();          // sécurité : jamais bloqué pour toujours
    if (W8.jump >= 0) {                                      // il saute par la fenêtre : on le voit partir
      W8.jump = Math.min(1, W8.jump + dt / 1.1); const k = W8.jump;
      cat.scale.setScalar(CAT_SIZE * (1 - 0.92 * k * k));
      return { x: sill.x, y: sill.y + Math.sin(Math.PI * k) * 0.55 + k * 0.25, z: sill.z - k * 0.26, yaw: Math.PI, tilt: k * 0.7, gone: k >= 1 };
    }
    if (near) hop = Math.min(1, hop + dt * 2.2); else hop = Math.max(0, hop - dt * 1.4);
    if (done && near && hop >= 1) {                          // fin de la discussion : un mot, puis le saut
      if (!W8.openT) sayNow('winGo');
      if ((W8.openT += dt) > 3.2) W8.jump = 0;
    }
    if (!hop) return null;
    const s = W8.shove, wob = Math.sin(G.t * 19) * 0.3 * s;
    return { x: pos.x + (sill.x - pos.x) * hop + wob * 0.2, y: sill.y * hop + Math.sin(Math.PI * hop) * 0.6,
      z: pos.z + (sill.z - pos.z) * hop - 0.2 * s, yaw: Math.atan2(p.x - sill.x, p.z - sill.z), roll: wob, tilt: -0.35 * s };
  }
  function blockWindow(dt, p) {                              // appelé à chaque image dans la pièce
    if (windowOpen()) return;
    const limit = ROOM.z - hd + 1.3, facing = Math.abs(p.x - ROOM.x - WIN.x) < 1.5;
    W8.pushing = facing && p.z < limit - 0.001; W8.sayT -= dt;
    if (W8.pushing) {
      p.z = limit; W8.shove = Math.min(1, W8.shove + dt * 2.5);
      if (W8.sayT <= 0 && hop > 0.8 && W8.jump < 0) { W8.sayT = 3.5; W8.pushed = true; const t = guideLine('winPush'); if (t && o.bump) o.bump(t); }
    } else {
      W8.shove = Math.max(0, W8.shove - dt * 1.8);
      if (W8.pushed && p.z > limit + 0.9) { W8.pushed = false; sayNow('winBack'); }
    }
    if (cat) cat.userData.shoved = W8.shove > 0.15;
  }

  // la porte noire : s'il passe le premier, on le voit entrer dedans
  function doorCat(dt, p) {
    const door = { x: HILL.x + DOORX - off.x, z: HILL.z + DOORZ - off.z }, dd = Math.hypot(p.x - door.x, p.z - door.z);
    if (DR.t < 0) {
      if (hunt.choice !== 'go' || dd > 11 || dd < 3) return null;
      const look = camera.getWorldDirection(new THREE.Vector3()), l = Math.hypot(look.x, look.z) || 1;
      if ((look.x * (door.x - p.x) + look.z * (door.z - p.z)) / (l * dd) < 0.85) return null;       // seulement si tu regardes
      DR.t = 0; DR.from = { x: cat.position.x + off.x, z: cat.position.z + off.z };
    }
    const fx = DR.from.x - off.x, fz = DR.from.z - off.z, len = Math.max(1, Math.hypot(door.x - fx, door.z - fz));
    DR.t = Math.min(len / 3.6 + 0.5, DR.t + dt);
    const k = Math.min(1, DR.t / (len / 3.6)), v = clamp((DR.t - len / 3.6) / 0.5, 0, 1);
    const x = fx + (door.x - fx) * k, z = fz + (door.z + 0.15 - fz) * k - 0.12 * v;
    cat.scale.setScalar(CAT_SIZE * (1 - 0.9 * v));
    if (v > 0.99) {
      DR.away = dd > 18 ? DR.away + dt : 0;                  // tu repars : il ressort te chercher
      if (DR.away > 6) { DR.t = -1; DR.away = 0; hunt.choose('stay'); walk.at(x, height(x - HILL.x + off.x, z - HILL.z + off.z), z + 0.8); cat.userData.mute = false; cat.scale.setScalar(CAT_SIZE); sayNow('comeBack'); return null; }
    }
    return { x: x, y: height(x - HILL.x + off.x, z - HILL.z + off.z), z: z, yaw: Math.atan2(door.x - fx, door.z - fz), walk: k < 1 ? 3 : 0, gone: v > 0.99 };
  }

  // ── le pont : tant qu'il n'a pas parlé et sauté, on ne passe pas ──
  const BRKEY = 'dreamcore.bridge', BR = { done: false, phase: '', t: 0, x: 0, greet: false };
  try { BR.done = localStorage.getItem(BRKEY) === '1'; } catch (e) {}
  function resetBridge() { BR.done = BR.greet = false; BR.phase = ''; if (cat) cat.userData.scripted = false; try { localStorage.removeItem(BRKEY); } catch (e) {} }
  function bridgeCat(dt, p) {                              // renvoie true tant que c'est le pont qui place le chat
    if (BR.done || !o.bridge) { parc.setGate(null); return false; }
    parc.setGate(parc.END - 4.2);
    const ox = park.position.x, oz = park.position.z, lx = p.x - ox, spot = parc.END - 2;
    if (!BR.phase) { if (!parc.onBridge()) return false; BR.phase = 'go'; BR.x = Math.min(spot, lx + 1.2); }
    else if (!parc.onBridge() && BR.phase !== 'leap') { BR.phase = ''; cat.userData.scripted = false; if (o.interrupt) o.interrupt(); return false; }   // tu redescends : il te suit
    cat.userData.scripted = true; cat.userData.mute = false; cat.visible = true; cat.scale.setScalar(CAT_SIZE);
    let x = BR.x, y = 10.7, tilt = 0, walkSpeed = 0, yaw = -Math.PI / 2;
    if (BR.phase === 'go') {                                // il court se mettre devant toi
      x = BR.x = Math.min(spot, BR.x + 5 * dt); walkSpeed = x < spot ? 3 : 0; if (x < spot) yaw = Math.PI / 2;
      if (x >= spot && lx > parc.END - 8 && o.bridge(() => { if (BR.phase === 'talk') { BR.phase = 'leap'; BR.t = 0; } })) BR.phase = 'talk';
    } else if (BR.phase === 'leap') {                       // il saute le premier : on le voit tomber
      BR.t += dt; const k = Math.min(1, BR.t / 2.4);
      x = spot + k * 4.6; y = 10.7 + Math.sin(Math.PI * Math.min(1, k * 2)) * 0.9 - Math.max(0, k - 0.45) ** 2 * 22; tilt = k * 1.6; yaw = Math.PI / 2;
      if (k >= 1) { BR.done = BR.greet = true; BR.phase = ''; cat.userData.scripted = false; try { localStorage.setItem(BRKEY, '1'); } catch (e) {} vanish(); return true; }
    }
    o.place(ox + x, y, oz - 25.6, yaw, walkSpeed); cat.rotation.x = 0; cat.rotation.z = tilt; cat.updateMatrixWorld(true);
    return true;
  }

  // ── le métro : le papillon bleu (on peut refuser) ──
  const NETKEY = 'dreamcore.net', N = { s: '', asking: false, wait: 0, dance: 0, swing: 0, t: 0, spot: null };   // s : '' | floor | have | done | no
  try { N.s = localStorage.getItem(NETKEY) || ''; } catch (e) {}
  const netSave = s => { N.s = s; try { localStorage.setItem(NETKEY, s); } catch (e) {} };
  function resetNet() { N.s = ''; N.asking = false; N.wait = N.dance = N.swing = 0; netBtn.style.display = 'none'; if (cat) cat.userData.dance = false; try { localStorage.removeItem(NETKEY); } catch (e) {} }
  const netBtn = document.createElement('button'); netBtn.type = 'button'; netBtn.textContent = 'SWING THE NET (F)';
  netBtn.style.cssText = 'position:fixed;z-index:9550;right:16px;bottom:calc(150px + env(safe-area-inset-bottom,0px));display:none;font:22px VT323,monospace;background:#000;color:#fff;border:3px solid #fff;padding:10px 16px;touch-action:manipulation';
  ['pointerdown', 'mousedown', 'touchstart'].forEach(n => netBtn.addEventListener(n, e => e.stopPropagation()));
  netBtn.addEventListener('click', e => { e.stopPropagation(); swingNet(); });
  document.body.appendChild(netBtn);
  addEventListener('keydown', e => { if (e.code === 'KeyF' && !e.repeat) swingNet(); });
  addEventListener('pointerdown', () => { if (document.pointerLockElement) swingNet(); });
  function swingNet() {
    if (N.s !== 'have' || N.swing > 0 || state !== 'park' || parc.zone() !== 'metro') return;
    N.swing = 0.5; sound('trap');
    const b = parc.metro.blue.getWorldPosition(new THREE.Vector3()).sub(camera.position), d = b.length();
    if (d < 3.4 && camera.getWorldDirection(new THREE.Vector3()).angleTo(b.normalize()) < 0.45) { netSave('done'); N.dance = 8; if (o.interrupt) o.interrupt(); const t = guideLine('netDone'); if (o.bump) o.bump(t); }
    else sayNow('netMiss');
  }
  function netGame(dt, p) {                                 // renvoie true quand c'est la danse qui place le chat
    const M = parc.metro, here = parc.zone() === 'metro';
    N.t += dt; N.swing = Math.max(0, N.swing - dt);
    netBtn.style.display = here && N.s === 'have' ? 'block' : 'none';
    M.lock(N.s === 'floor' || N.s === 'have' || N.dance > 0 || (here && !N.s));
    M.net.visible = N.s === 'floor' || N.s === 'have';
    const me = M.group.worldToLocal(p.clone());
    M.fly(N.t, N.s === 'done' && N.spot ? { x: N.spot.x, y: 1.25, z: N.spot.z } : null);
    if (!here) return false;
    if (!N.s && !N.asking && o.ask && !cat.userData.mute && (N.wait += dt) > 3.5) {
      N.asking = o.ask('See that {blue:blue} butterfly?| It is not like the others.| Will you catch it for me?', ['Yes, I will.', 'No, thank you.'], c => {
        N.asking = false; if (state !== 'park') return;
        if (c !== 0) { netSave('no'); if (o.say) o.say('That is all right.| It can stay free.'); return; }
        const q = M.group.worldToLocal(cat.position.clone());
        N.spot = { x: clamp(q.x, -1.2, 1.2), z: clamp(q.z, METRO.z1 + 7, METRO.z0 - 1) };
        netSave('floor'); if (o.say) o.say('I found a {gold:butterfly net.}| Here,| pick it up.');
      });
    }
    if (N.s === 'floor') {
      if (!N.spot) N.spot = { x: 0, z: clamp(me.z - 1.5, METRO.z1 + 7, METRO.z0 - 1) };
      M.net.position.set(N.spot.x, 0.05, N.spot.z); M.net.rotation.set(Math.PI / 2, 0, 0.6);
      if (Math.hypot(me.x - N.spot.x, me.z - N.spot.z) < 0.8) { netSave('have'); sayNow('netGot'); }
    } else if (N.s === 'have') {                             // dans ta main, en bas à droite
      const k = Math.sin(Math.PI * N.swing / 0.5);
      M.net.position.copy(M.group.worldToLocal(new THREE.Vector3(0.38 - 0.35 * k, -0.62 + 0.18 * k, -0.95 - 0.35 * k).applyQuaternion(camera.quaternion).add(camera.position)));
      M.net.quaternion.copy(camera.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5 - k * 0.9, 0, -0.25 + k * 0.8)));
    }
    if (N.dance > 0) {                                       // la danse des fesses, devant toi
      if ((N.dance -= dt) <= 0) { cat.userData.dance = false; walk.at(cat.position.x, p.y - EYE, cat.position.z); return false; }
      const v = camera.getWorldDirection(new THREE.Vector3()), l = Math.hypot(v.x, v.z) || 1;
      const w = M.group.worldToLocal(new THREE.Vector3(p.x + v.x / l * 1.8, p.y - EYE, p.z + v.z / l * 1.8));
      if (!N.spot || N.dance > 7.9) N.spot = { x: clamp(w.x, -1.3, 1.3), z: clamp(w.z, METRO.z1 + 1.5, METRO.z0 - 0.5) };
      const at = M.group.localToWorld(new THREE.Vector3(N.spot.x, 0, N.spot.z));
      cat.userData.dance = true; cat.visible = true; cat.userData.mute = false;
      o.place(at.x, p.y - EYE, at.z, Math.atan2(p.x - at.x, p.z - at.z), 0); cat.rotation.x = cat.rotation.z = 0; cat.updateMatrixWorld(true);
      return true;
    }
    return false;
  }

  function guideCat(dt) {
    if (!cat || !o.place) return;
    const p = camera.position;
    cat.userData.dream = true; cat.visible = true;
    cat.userData.hunt = state === 'hill' && !hunt.done;
    if (state !== 'room') { cat.userData.shoved = false; hop = 0; }
    if (state !== lastState) { cat.userData.mute = false; cat.scale.setScalar(CAT_SIZE); }
    if (cat.userData.hunt) {                         // il flotte, le visage toujours tourné vers toi
      lastState = state;
      const q = hunt.place(dt, p);
      o.place(q.x, q.y, q.z, Math.atan2(p.x - q.x, p.z - q.z), 0);
      cat.rotation.x = 0; cat.rotation.z = q.roll;
      const yw = cat.rotation.y, side = 0.4 * Math.sin(q.roll);      // la roue tourne autour du ventre
      cat.position.x += Math.cos(yw) * side; cat.position.z -= Math.sin(yw) * side; cat.position.y += 0.4 * (1 - Math.cos(q.roll));
      cat.updateMatrixWorld(true); return;
    }
    if (lastState !== state) {
      if (lastState) {
        if (state === 'park' && DR.t >= 0) { walk.at(p.x + 0.6, p.y - EYE, p.z - 3.5); DR.first = true; DR.greet = true; }   // il t'attend déjà
        else { walk.enter(p, p.y - EYE); DR.first = false; DR.greet = state === 'park'; }
        DR.t = -1;
      }
      if (state === 'park' && o.interrupt) o.interrupt();      // les phrases de la colline ne le suivent pas
      lastState = state;
    }
    if (state === 'hill') {
      const q = doorCat(dt, p);
      if (q) { o.place(q.x, q.y, q.z, q.yaw, q.walk); cat.rotation.x = cat.rotation.z = 0; if (q.gone) vanish(); cat.updateMatrixWorld(true); return; }
    }
    if (state === 'park') {
      if (bridgeCat(dt, p)) return;
      if (BR.done && !parc.inArc()) { vanish(); return; }          // il est déjà tombé : on le retrouve en bas
      if (BR.greet && parc.inArc()) { BR.greet = false; walk.at(p.x + 0.7, p.y - EYE, p.z - 2); cat.userData.mute = false; sayNow('caughtUp'); }
    }
    if (state === 'park') {
      cat.userData.quiet = parc.inArc() && (parc.zone() === 'arc' || N.asking || N.s === 'floor' || N.s === 'have' || N.dance > 0);
      if (netGame(dt, p)) return;
    } else { cat.userData.quiet = false; netBtn.style.display = 'none'; }
    let goal = null;                                  // ce qu'il part faire devant toi
    if (state === 'room' && (G.zoneT > 35 || window.__catIntroDone)) goal = { x: ROOM.x + WINSPOT.x, z: ROOM.z + WINSPOT.z };
    else if (state === 'hill' && hunt.choice === 'go') { const s = START - (p.z - HILL.z + off.z), a = clamp(s + 5, 0, DIST - 1.6); goal = { x: HILL.x + roadX(a) + 0.9 - off.x, z: HILL.z + START - a - off.z };
      const gx = goal.x - p.x, gz = goal.z - p.z, gd = Math.hypot(gx, gz);     // loin de la route : il reste près de toi, tourné vers elle
      if (gd > 5.5) goal = { x: p.x + gx / gd * 3, z: p.z + gz / gd * 3 };
    }
    const w = walk(p, p.y - EYE, dt, goal, camera.getWorldDirection(new THREE.Vector3()));
    let wx = w.x, wy = w.y, wz = w.z, yaw = w.yaw, roll = w.roll, tilt = 0, gone = false;
    catYaw = w.yaw;
    if (state === 'hill') wy = height(wx - HILL.x + off.x, wz - HILL.z + off.z) + w.lift;          // toujours posé sur la colline
    if (state === 'room') {                                       // la fenêtre de la première pièce
      const q = roomWindowCat(dt, p, { x: wx, z: wz });
      if (q) { wx = q.x; wy = q.y; wz = q.z; yaw = q.yaw; roll = q.roll || 0; tilt = q.tilt || 0; gone = q.gone; }
    }
    o.place(wx, wy, wz, yaw, w.moved > 0.002 && !hop ? Math.min(3.2, w.moved / Math.max(dt, 1e-3)) : 0);
    cat.rotation.x = tilt; cat.rotation.z = roll;
    cat.visible = w.show || hop > 0;
    if (gone) vanish(); else if (!cat.visible) vanish(); else cat.userData.mute = false;
    if (state === 'park' && DR.greet && cat.visible) { DR.greet = false; sayNow(DR.first ? 'catFirst' : 'youFirst'); }
    cat.updateMatrixWorld(true);
  }

  // sur la colline, une fois rattrapé : partir ou se promener (jamais obligatoire)
  let asking = false, askAt = 0;
  function hillChoice(dt) {
    if (!hunt.done || hunt.choice || asking || !o.ask) return;
    if ((askAt += dt) < 6) return;
    asking = o.ask('So...| we leave now,| or walk around a little first?', ['Let us go.', 'Walk a little.'], c => {
      asking = false; askAt = 0; if (state !== 'hill') return;
      hunt.choose(c === 0 ? 'go' : 'stay'); sayNow(c === 0 ? 'goOk' : (c === 1 ? 'walkOk' : 'noAnswer'));
    });
  }

  // ─── ce que dit le guide : selon l'endroit, ce que tu regardes, ce que tu fais ───
  const G = { t: 0, cool: 6, lastTell: 0, zone: '', zoneT: 0, prev: null, walked: 0, still: 0, said: {}, inside: {}, intro: {}, doorSeen: false, longN: 0, nextWalk: 25, edgeT: 0 };
  const guideLine = key => { const arr = GUIDE[key]; if (!arr || !arr.length) return ''; return o.fresh ? o.fresh('dream:' + key, arr) : arr[Math.floor(Math.random() * arr.length)]; };
  function tell(key, gap, per) {
    if (!o.say || G.cool > 0 || (cat && (cat.userData.mute || cat.userData.scripted)) || (state === 'room' && !window.__catIntroDone)) return false;   // rien ne coupe le réveil
    if (per && G.t - (G.said[key] === undefined ? -1e9 : G.said[key]) < per) return false;
    const txt = guideLine(key); if (!txt) return false;
    G.said[key] = G.t; G.lastTell = G.t; G.cool = (gap || 9) * 1.6; o.say(txt); return true;
  }
  function guideTick(dt, p) {
    G.t += dt; G.cool -= dt;
    if (state === 'park' && parc.inArc()) {          // pas de phrases du parc à l'intérieur ; le couloir et le métro ont les leurs
      const z = parc.zone();
      if (z === 'arc') {
        if (G.zone !== z) { G.zone = z; G.arcT = 0; G.arcSaid = 0; }
        G.arcT += dt; const hidden = cat && cat.userData.mute;
        if (!hidden && G.arcSaid === 0 && G.arcT > 2.5) { sayNow('arcOpen'); sayNow('arcRun'); G.arcSaid = 1; }
        if (!hidden && G.arcSaid < 2 && parc.doorAsked()) { sayNow('arcExit'); G.arcSaid = 2; }
        return;
      }
      G.t += dt; G.cool -= dt; if (G.zone !== z) { G.zone = z; G.zoneT = 0; G.prev = null; G.still = 0; G.saw = {}; }
      if (cat && cat.userData.quiet) return;
      G.zoneT += dt;
      const mv = G.prev ? Math.hypot(p.x - G.prev.x, p.z - G.prev.z) : 0; G.prev = { x: p.x, z: p.z };
      G.still = mv / Math.max(dt, 1e-3) < 0.25 ? G.still + dt : 0;
      if (!G.saw.arrive && G.zoneT > 1.6 && tell(z + 'Arrive', 8)) G.saw.arrive = 1;
      if (z === 'hall' && !G.saw.door && p.z - park.position.z < HALL.z1 + 5 && tell('hallDoor', 8)) G.saw.door = 1;
      if (G.still > 14) tell(z + 'Idle', 10, 30);
      return;
    }
    if (G.zone !== state) { G.zone = state; G.zoneT = 0; G.prev = null; G.walked = 0; G.still = 0; G.inside = {}; G.doorSeen = false; G.longN = 0; G.nextWalk = 25; G.edgeT = 0; G.cool = Math.max(G.cool, 2.5); G.lastTell = G.t; }
    G.zoneT += dt;
    let x, z;
    if (state === 'room') { x = p.x - ROOM.x; z = p.z - ROOM.z; }
    else if (state === 'hill') { x = p.x - HILL.x + off.x; z = p.z - HILL.z + off.z; }
    else { x = p.x - park.position.x; z = p.z - park.position.z; }
    let mv = G.prev ? Math.hypot(x - G.prev.x, z - G.prev.z) : 0; if (mv > 3) mv = 0; G.prev = { x: x, z: z };
    G.walked += mv; G.still = mv / Math.max(dt, 1e-3) < 0.25 ? G.still + dt : 0;
    euler.setFromQuaternion(camera.quaternion); const yaw = euler.y, pitch = euler.x;
    const near = (id, x0, z0, r, key, per) => { const d = Math.hypot(x - x0, z - z0); if (d < r) { if (!G.inside[id] && tell(key, 8, per)) G.inside[id] = 1; } else if (d > r + 0.8) G.inside[id] = 0; };

    // arrivée dans le lieu
    const introKey = state === 'room' ? 'roomIntro' : (state === 'hill' ? 'hillArrive' : 'parkArrive');
    if (state !== 'room' && !G.intro[state] && G.zoneT > (state === 'room' ? 5 : 1.2) && tell(introKey, 8)) G.intro[state] = 1;

    if (state === 'room') {
      near('tv', TV.x, TV.z, 2.2, 'roomTv', 45);
      eyes.forEach((e, i) => near('eye' + i, e.position.x, e.position.z, 2.8, 'roomEyes', 45));
      near('beam', left.b.x, left.b.z, 2.0, 'roomBeam', 60);
      FRAME_PTS.forEach((f, i) => near('fr' + i, f.x, f.z, 2.6, 'roomFrames', 60));
      clouds.forEach((c, i) => near('cl' + i, c.userData.x, c.userData.z, 1.9, 'roomClouds', 60));
      if (Math.abs(x) > hw - 1.3) tell('roomRubble', 8, 70);
      if (pitch > 0.6) tell('roomCeiling', 8, 60);
      if (G.still > 12) tell('roomIdle', 10, 25);
    } else if (state === 'hill' && hunt.done) {
      hillChoice(dt);
      if (hunt.choice !== 'go') { if (pitch > 0.25) tell('hillSky', 9, 50); if (G.walked > G.nextWalk && tell('hillWalk', 10)) G.nextWalk = G.walked + 28 + Math.random() * 20; return; }
      const d = START - z, offRoad = Math.abs(x - roadX(d)), dd = Math.hypot(x - DOORX, z - DOORZ);
      if (G.intro.hill && !G.intro.hillHint && G.zoneT > 9 && tell('hillRoadHint', 9)) G.intro.hillHint = 1;
      if (dd < 30 && !G.doorSeen && tell('hillDoor', 8)) G.doorSeen = true;
      if (dd < 7) tell('hillDoorNear', 8, 30);
      if (offRoad > 9) tell('hillOff', 9, 35);
      if (d < -10) tell('hillBack', 9, 40);
      if (pitch > 0.25) tell('hillSky', 9, 50);
      if (G.walked > G.nextWalk && tell('hillWalk', 10)) G.nextWalk = G.walked + 28 + Math.random() * 20;
      if (G.longN < 3 && G.walked > [90, 200, 360][G.longN] && tell('hillLong', 10)) G.longN++;
      if (G.still > 14) tell(dd < 12 ? 'hillDoorNear' : 'hillIdle', 10, 60);
    } else if (state === 'park') {
      const PO = [];
      let best = null, bd = 0.11;
      PO.forEach(q => { const a = -Math.atan((q[1] - 250) / PF), dy = Math.abs(yaw - a); if (dy < bd && pitch > q[2] && pitch < q[3]) { bd = dy; best = q[0]; } });
      if (best) tell(best, 9, 45);
      if (pitch > 0.3) tell('parkSky', 9, 50);
      if (G.still > 15) tell('parkIdle', 10, 25);
    }
    if (G.t - G.lastTell > 80) tell('dreamIdle', 10, 70);       // long silence : un mot sur le dreamcore
  }

  // ═══ LA TRAPPE et son puits ═══
  const trap = new THREE.Group(); trap.visible = false; scene.add(trap);
  const HOLE = 1.5;
  const holeTex = canvasTex(256, 256, (g) => {
    for (let k = 0; k < 9; k++) {
      const s = 256 * Math.pow(0.82, k), v = Math.max(8, 62 - k * 7), x = (256 - s) / 2;
      g.fillStyle = 'rgb(' + (v + 14) + ',' + v + ',' + v + ')'; g.fillRect(x, x, s, s);
      g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 3; g.strokeRect(x, x, s, s);
    }
    for (let k = 0; k < 14; k++) puff(g, 110 + Math.random() * 36, 110 + Math.random() * 36, 12 + Math.random() * 14, 0.35, '190,180,215');
  });
  const hole = mesh(new THREE.PlaneGeometry(HOLE, HOLE), flat(0xffffff, { map: holeTex, fog: false }), trap, 0, 0.012, 0); hole.rotation.x = -Math.PI / 2;
  const plankTex = canvasTex(128, 256, (g) => {
    for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? '#8a6238' : '#9b7142'; g.fillRect(k * 32, 0, 31, 256); g.fillStyle = '#241608'; g.fillRect(k * 32 + 31, 0, 1, 256); }
    g.fillStyle = '#2b2b2e'; g.fillRect(0, 40, 128, 14); g.fillRect(0, 200, 128, 14); speckle(g, 128, 256, 700, 'rgba(220,180,130,.25)', 'rgba(30,18,6,.35)');
  });
  const flaps = [-1, 1].map(s => {
    const hinge = new THREE.Group(); hinge.position.set(s * HOLE / 2, 0.03, 0); trap.add(hinge);
    mesh(new THREE.BoxGeometry(HOLE / 2, 0.04, HOLE), flat(0xffffff, { map: plankTex, fog: false }), hinge, -s * HOLE / 4, 0, 0);
    hinge.userData.s = s; return hinge;
  });
  const shaft = mesh(new THREE.BoxGeometry(HOLE, 10, HOLE), flat(0xc0aaa6, { map: brickTex(1, 6), side: THREE.BackSide, fog: false }), trap, 0, -5.02, 0);
  shaft.material = [0, 1, 2, 3, 4, 5].map(i => i === 2 ? flat(0, { visible: false }) : i === 3 ? flat(0xbdb0d8, { map: cloudTex, side: THREE.BackSide, fog: false }) : shaft.material);   // dessus ouvert, nuages au fond
  shaft.visible = false;

  const music = createMusic();

  // ─── sons ───
  let ac = null;
  function sound(kind) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
      const t = ac.currentTime, len = kind === 'fall' ? T_FALL : 0.6, buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * len), ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); src.buffer = buf;
      if (kind === 'trap') { f.type = 'bandpass'; f.Q.value = 9; f.frequency.setValueAtTime(260, t); f.frequency.linearRampToValueAtTime(520, t + len); g.gain.setValueAtTime(0.7, t); g.gain.linearRampToValueAtTime(0, t + len); }
      else if (kind === 'fall') { f.type = 'lowpass'; f.frequency.setValueAtTime(200, t); f.frequency.exponentialRampToValueAtTime(1800, t + len); g.gain.setValueAtTime(0.05, t); g.gain.linearRampToValueAtTime(0.4, t + len * 0.85); g.gain.linearRampToValueAtTime(0, t + len); }
      else { f.type = 'lowpass'; f.frequency.value = 110; g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(0.01, t + len); }
      src.connect(f); f.connect(g); g.connect(ac.destination); src.start();
    } catch (e) { /* pas de son : tant pis */ }
  }

  // ═══ LA MISSION DE LA COLLINE : il s'envole, tu trouves la corde dans le blé, tu la lances pour le ramener ═══
  function createHunt() {
    const HK = 'dreamcore.hill', W = { x: -33.32, z: 31.17 };
    const S = { v: 2, rope: false, done: false, choice: '', rx: 0, rz: 0 };
    let t = 0, from = null, pos = null, fly = null, pull = null, hintT = 0, lastD = 0, told = 0, doorT = 0;
    const rope = new THREE.Group(), ropeMat = flat(0xb98a4a, { fog: false, toneMapped: false });
    for (let i = 0; i < 4; i++) { const c = mesh(new THREE.TorusGeometry(0.28 - i * 0.025, 0.03, 6, 28), ropeMat, rope, 0, i * 0.04, 0); c.rotation.x = Math.PI / 2; }
    world.add(rope);
    const cord = mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 6), ropeMat, scene); cord.visible = false; cord.frustumCulled = false;
    const btn = document.createElement('button');
    btn.type = 'button'; btn.textContent = 'THROW THE ROPE (F)';
    btn.style.cssText = 'position:fixed;z-index:9550;right:16px;bottom:calc(150px + env(safe-area-inset-bottom,0px));display:none;font:22px VT323,monospace;background:#000;color:#fff;border:3px solid #fff;padding:10px 16px;touch-action:manipulation';
    ['pointerdown', 'mousedown', 'touchstart'].forEach(n => btn.addEventListener(n, e => e.stopPropagation()));
    btn.addEventListener('click', e => { e.stopPropagation(); toss(); });
    document.body.appendChild(btn);
    const say = x => { if (o.urgent) o.urgent(x); else if (o.say) o.say(x); };
    const store = () => { try { localStorage.setItem(HK, JSON.stringify(S)); } catch (e) {} };
    function hide() {                                            // on choisit un endroit dans le blé
      const a = Math.random() * 6.2832, r = 0.3 + Math.random() * 0.4;
      S.rx = W.x + Math.cos(a) * r * 18; S.rz = W.z + Math.sin(a) * r * 12;
    }
    function reset() { S.rope = S.done = false; S.choice = ''; hide(); t = told = 0; from = pos = fly = pull = null; cord.visible = false; store(); }
    try { const old = JSON.parse(localStorage.getItem(HK)); if (old && old.v === 2) Object.assign(S, old); } catch (e) {}
    if (!S.rx) hide();
    const local = (vx, vz) => ({ x: HILL.x + vx - off.x, z: HILL.z + vz - off.z });
    const groundAt = (x, z) => height(x - HILL.x + off.x, z - HILL.z + off.z);
    function floating(p) {                                        // très haut, et il dérive loin
      const vx = -18 + Math.sin(t * 0.11) * 16 + Math.sin(t * 0.37) * 3, vz = 12 + Math.sin(t * 0.08 + 1) * 14;
      const q = local(vx, vz), k = smooth((t - 1.5) / 6);      // d'abord près de toi, puis il est emporté
      if (!from) {
        const d = camera.getWorldDirection(new THREE.Vector3()), n = Math.hypot(d.x, d.z) || 1;
        from = { x: p.x + d.x / n * 2.5 + off.x, z: p.z + d.z / n * 2.5 + off.z };
      }
      const x = from.x - off.x + (q.x - from.x + off.x) * k, z = from.z - off.z + (q.z - from.z + off.z) * k;
      return { x: x, y: groundAt(x, z) + (6.5 + Math.sin(t * 0.7) * 1.2 + Math.sin(t * 0.23) * 1.5) * k, z: z };
    }
    const CAUGHT = [                                           // selon le nombre de fois où tu l'as attrapé
      ['{wave:Phew...}| You caught me.| Now we can go on.', 'You did it.| I was drifting too far.| Thank you.', 'Got me.| Without me, you could not wake up.'],
      ['Twice now.| You are learning to hold on.', 'Again you caught me.| Your aim is better.', 'You came for me again.| I noticed.'],
      ['Three times or more.| I think you like this rope.', 'You always find me.| So you can find the way out.', 'I float,| you catch.| It is our habit now.'],
      ['So many times.| I am not even worried anymore.', 'You never let me go.| Remember that when you wake.', 'Caught again.| You are stronger than this dream.']
    ];
    function caughtLine() {
      let n = 1;
      try { n = (+localStorage.getItem('dreamcore.catches') || 0) + 1; localStorage.setItem('dreamcore.catches', n); } catch (e) {}
      const a = CAUGHT[Math.min(n, CAUGHT.length) - 1];
      return o.fresh ? o.fresh('caught' + Math.min(n, CAUGHT.length), a) : a[Math.floor(Math.random() * a.length)];
    }
    const pickOne = a => a[Math.floor(Math.random() * a.length)];
    function toss() {
      if (!S.rope || S.done || fly || pull || state !== 'hill' || !pos) return;
      const eyeP = camera.position, dir = camera.getWorldDirection(new THREE.Vector3());
      const to = new THREE.Vector3(pos.x, pos.y + 0.4, pos.z).sub(eyeP), d = to.length();
      const hit = d < 22 && dir.angleTo(to.normalize()) < Math.atan(1.2 / d) + 0.05;
      fly = { t: 0, hit: hit, far: d >= 22, end: eyeP.clone().addScaledVector(dir, 14) };
      sound('trap');
    }
    addEventListener('keydown', e => { if (e.code === 'KeyF' && !e.repeat) toss(); });
    addEventListener('pointerdown', () => { if (document.pointerLockElement) toss(); });
    function line(a, b) {
      const v = b.clone().sub(a), l = v.length();
      cord.position.copy(a).addScaledVector(v, 0.5); cord.scale.set(1, l, 1);
      cord.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); cord.visible = true;
    }
    function step(dt, p) {                                      // p = le joueur
      rope.visible = !S.rope && !S.done;
      rope.position.set(S.rx, height(S.rx, S.rz) + 0.08, S.rz);
      btn.style.display = S.rope && !S.done && !pull ? 'block' : 'none';
      if (S.done) { cord.visible = false; return; }
      t += dt;
      if (!told) {                                               // tout de suite, et il a peur
        told = 1; if (o.interrupt) o.interrupt();
        say(pickOne(['{shake:HELP!}| {shake:Something is pulling me up!}', '{shake:No, no, no!}| {shake:I cannot touch the ground!}']));
        say(pickOne(['{shake:I am scared.}| Please,| do not leave me.', '{shake:It is too high!}| I am scared!']));
        say('Without me| you cannot get out.| {gold:Find something to catch me.}');
      } else if (told === 1 && t > 30 && !pull && !fly) { told = 2; say(pickOne(['{shake:Please hurry!}| Find something that can reach me.', '{shake:I am drifting away!}| Find something to catch me.'])); }
      const vx = p.x - HILL.x + off.x, vz = p.z - HILL.z + off.z;
      if (!S.rope) {
        const d = Math.hypot(vx - S.rx, vz - S.rz), inWheat = Math.hypot((vx - W.x) / 18, (vz - W.z) / 12) < 1.1;
        if (d < 1.2) { S.rope = true; store(); say('{gold:The rope!}| Now look at me| and throw it.'); }
        else if ((hintT += dt) > 25) { hintT = 0; say(pickOne(['{shake:Help!}| I keep going higher!', '{shake:Do not give up on me!}', 'I am so dizzy...| {shake:please catch me.}'])); }
      }
      const hand = camera.position.clone(); hand.y -= 0.45;
      if (fly) {
        fly.t += dt; const k = Math.min(1, fly.t / 0.6);
        const end = fly.hit ? new THREE.Vector3(pos.x, pos.y + 0.3, pos.z) : fly.end;
        const tip = hand.clone().lerp(end, k); tip.y += Math.sin(Math.PI * k) * 1.5; line(hand, tip);
        if (k >= 1) {
          if (fly.hit) { if (o.interrupt) o.interrupt(); pull = { t: 0, from: { x: pos.x + off.x, y: pos.y, z: pos.z + off.z } }; say('{shake:Got me!}| Pull gently.'); }
          else { cord.visible = false; say(fly.far ? 'Too far.| Come closer| and try again.' : 'Missed.| Look straight at me,| then throw.'); }
          fly = null;
        }
      } else if (pull) line(hand, new THREE.Vector3(pos.x, pos.y + 0.3, pos.z));
    }
    function place(dt, p) {                                     // où est le chat pendant la mission
      if (pull) {
        pull.t += dt; const k = smooth(pull.t / 3), dir = camera.getWorldDirection(new THREE.Vector3()), n = Math.hypot(dir.x, dir.z) || 1;
        const x = p.x + dir.x / n * 1.8, z = p.z + dir.z / n * 1.8, y = groundAt(x, z), a = pull.from;
        pos = { x: a.x - off.x + (x - a.x + off.x) * k, y: a.y + (y - a.y) * k, z: a.z - off.z + (z - a.z + off.z) * k };
        if (k >= 1) {
          S.done = true; store(); pull = null; cord.visible = false; btn.style.display = 'none'; walk.at(pos.x, pos.y, pos.z);
          say(caughtLine()); say(guideLine('calm'));
        }
      } else pos = floating(p);
      const amp = pull ? 1 - smooth(pull.t / 3) : (S.done ? 0 : smooth((t - 1.5) / 3));
      const shiver = !pull && t < 5 ? Math.sin(t * 40) * 0.04 : 0;
      return { x: pos.x + shiver, y: pos.y, z: pos.z, roll: Math.sin(t * 1.4) * 2.1 * amp };
    }
    function locked() { if (G.t - doorT > 9 || !doorT) { doorT = G.t || 0.1; say('I know,| the door is right there.| But it leads nowhere without me.| {gold:Catch me first.}'); } }
    return { cord: cord, step: step, place: place, reset: reset, locked: locked, get done() { return S.done; }, get choice() { return S.choice; }, choose(c) { S.choice = c; store(); }, hideUI() { btn.style.display = 'none'; cord.visible = false; } };
  }
  const hunt = createHunt();

  // ═══ état ═══
  let state = 'house';   // house | trap | fall | land | room | window | hill
  let t = 0, staticAcc = 0, last = performance.now(), prevFog = null, prevBg = null, prevFar = 0;
  const from = new THREE.Vector3(), lines = [];
  let yaw0 = 0, pitch0 = 0, floorY = 0;
  const say = (delay, key) => lines.push({ at: delay, key: key });
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const look = (yaw, pitch, roll) => { euler.set(pitch, yaw, roll || 0); camera.quaternion.setFromEuler(euler); };
  const flash = document.createElement('div');
  flash.style.cssText = 'position:fixed;inset:0;background:#cfdcf8;pointer-events:none;z-index:8000;opacity:0;display:none';
  document.body.appendChild(flash);

  // Le Dreamcore est un monde à part : il garde sa propre position (le jeu, lui, ne connaît que la maison).
  const KEY = 'dreamcore.save';
  const spawn = z => z === 'room' ? { zone: z, x: ROOM.x, z: ROOM.z + hd - 1.2, yaw: 0, pitch: VIEW.pitch } : z === 'park' ? { zone: z, x: HILL.x, z: HILL.z, yaw: 0, pitch: 0 } : { zone: z, x: HILL.x, z: HILL.z + START, yaw: 0, pitch: 0 };
  window.__dreamSpawn = spawn;
  let resume = null, here = null, saveAcc = 0;
  try { resume = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* pas de sauvegarde */ }
  function keep(p) {
    const store = window.Illusion && window.Illusion.store;
    if (store && store.set) store.set('dreamSave', true);
    try { euler.setFromQuaternion(camera.quaternion); localStorage.setItem(KEY, JSON.stringify({ zone: state, x: p.x, y: p.y, z: p.z, ox: off.x, oz: off.z, yaw: euler.y, pitch: euler.x, pk: state === 'park' ? parc.getSave(p) : undefined })); } catch (e) { /* stockage refusé */ }
  }
  let houseWait = 0, noSave = false;
  const TRANS = ['trap', 'fall', 'land', 'window'];   // la chute, l'atterrissage, le saut par la fenêtre : on les reprend au même instant
  addEventListener('pagehide', () => { if (noSave || resume) return; if (TRANS.indexOf(state) >= 0) keepTrans(); else if (state === 'house' || state === 'room' || state === 'hill' || state === 'park') keepAll(camera.position); });
  function keepTrans() {
    const store = window.Illusion && window.Illusion.store; if (store && store.set) store.set('dreamSave', true);
    try { euler.setFromQuaternion(camera.quaternion); localStorage.setItem(KEY, JSON.stringify({ zone: state, t: t, fx: from.x, fy: from.y, fz: from.z, floorY: floorY, yaw0: yaw0, pitch0: pitch0, yaw: euler.y, pitch: euler.x })); } catch (e) { /* stockage refusé */ }
  }
  function resumeTrans(q) {
    from.set(q.fx, q.fy, q.fz); floorY = q.floorY; yaw0 = q.yaw0; pitch0 = q.pitch0; catFall = null; lines.length = 0;
    trap.position.set(from.x - Math.sin(yaw0) * 0.35, floorY, from.z - Math.cos(yaw0) * 0.35);
    if (cat && o.place) cat.userData.dream = true;
    if (o.dreamMode) o.dreamMode(true);
    if (q.zone === 'trap') { flaps.forEach(f => { f.rotation.z = 0; f.visible = true; }); trap.visible = true; shaft.visible = false; state = 'trap'; }
    else if (q.zone === 'fall') { flaps.forEach(f => { f.rotation.z = f.userData.s * 1.5; f.visible = true; }); trap.visible = true; shaft.visible = true; state = 'fall'; }
    else if (q.zone === 'land') { trap.visible = false; inRoom(); state = 'land'; }
    else { inRoom(); state = 'window'; }
    t = Number.isFinite(q.t) ? q.t : 0;
  }
  function keepAll(p) {
    if (state !== 'house') { keep(p); return; }
    try { euler.setFromQuaternion(camera.quaternion); localStorage.setItem(KEY, JSON.stringify({ zone: 'house', x: p.x, y: p.y, z: p.z, yaw: euler.y, pitch: euler.x })); } catch (e) { /* stockage refusé */ }
  }
  function put(q) {
    if (q.zone === 'hill') { off.x = q.ox || 0; off.z = q.oz || 0; }
    camera.position.set(q.x, q.zone === 'park' ? (Number.isFinite(q.y) ? q.y : EYE) : (q.zone === 'room' ? EYE : height(q.x - HILL.x + off.x, q.z - HILL.z + off.z) + EYE), q.z);
    if (o.setView) o.setView(q.yaw, q.pitch);
    here = { x: q.x, z: q.z };
  }
  function inRoom() { state = 'room'; room.visible = true; film.style.display = 'block'; film.style.opacity = 1; catP = null; if (o.dreamMode) o.dreamMode(true); }
  function inHill() {
    film.style.display = 'block'; film.style.opacity = 0.45;
    state = 'hill'; room.visible = false; hill.visible = true; off.x = off.z = 0; catV = null; if (o.dreamMode) o.dreamMode(true); if (!cloud) buildCloud();
    prevFog = scene.fog; prevBg = scene.background; scene.fog = null;
    if (camera.far < 800) { prevFar = camera.far; camera.far = 800; camera.updateProjectionMatrix(); }
  }
  function fall() {
    if (state !== 'house') return;
    const p = camera.position;
    console.log('[Dreamcore] trappe sous x=' + p.x.toFixed(1) + ' z=' + p.z.toFixed(1));
    from.copy(p); floorY = p.y - EYE;
    euler.setFromQuaternion(camera.quaternion); yaw0 = euler.y; pitch0 = euler.x;
    trap.position.set(from.x - Math.sin(yaw0) * 0.35, floorY, from.z - Math.cos(yaw0) * 0.35);
    flaps.forEach(f => { f.rotation.z = 0; f.visible = true; }); trap.visible = true; shaft.visible = false;
    state = 'trap'; t = 0; lines.length = 0; sound('trap');
    resetPassages(); resetBridge(); resetNet(); window.__catIntroDone = false; try { localStorage.removeItem(ROOMKEY); } catch (e) {}
    catFall = null;
    if (cat && o.place) {                                  // le chat saute à côté de toi, au bord du trou, et tombe avec toi
      const sy = Math.sin(yaw0), cy = Math.cos(yaw0), rx = cy, rz = -sy, fx = -sy, fz = -cy;
      const tx = trap.position.x + rx * 0.42 + fx * 0.15, tz = trap.position.z + rz * 0.42 + fz * 0.15;
      let sx = cat.position.x, sz = cat.position.z;
      if (Math.hypot(sx - tx, sz - tz) > 5) { sx = tx + rx * 2.4; sz = tz + rz * 2.4; }
      catFall = { sx: sx, sz: sz, tx: tx, tz: tz }; cat.userData.dream = true; if (o.dreamMode) o.dreamMode(true);
    }
    say(0.3, 'fallStart');
  }

  // placé juste avant le dessin : c'est nous qui avons le dernier mot sur la caméra pendant la chute
  function animate(dt) {
    const p = camera.position;
    if (state === 'trap') {
      t += dt; const k = smooth(t / T_TRAP), open = smooth((t - 0.3) / 0.35);
      flaps.forEach(f => { f.rotation.z = f.userData.s * open * 1.5; });
      shaft.visible = open > 0.05;
      const shake = t < 0.35 ? Math.sin(t * 90) * 0.015 : 0;
      p.set(from.x + (trap.position.x - from.x) * smooth((t - 0.55) / 0.35) + shake, from.y, from.z + (trap.position.z - from.z) * smooth((t - 0.55) / 0.35));
      look(yaw0, pitch0 + (-1.25 - pitch0) * k);
      if (cat && catFall && o.place) { const kk = smooth((t - 0.05) / 0.5); o.place(catFall.sx + (catFall.tx - catFall.sx) * kk, floorY + Math.sin(kk * Math.PI) * 0.22, catFall.sz + (catFall.tz - catFall.sz) * kk, Math.atan2(catFall.tx - catFall.sx, catFall.tz - catFall.sz), kk < 1 ? 2.8 : 0); }
      if (t >= T_TRAP) { state = 'fall'; t = 0; sound('fall'); say(0.2, 'fallMid'); }
    } else if (state === 'fall') {
      t += dt; const k = clamp(t / T_FALL, 0, 1);
      p.set(trap.position.x, from.y - 9 * k * k, trap.position.z);
      if (p.y < floorY + 0.1) flaps.forEach(f => { f.visible = false; });
      look(yaw0 + k * 0.5, -1.25, Math.sin(t * 7) * 0.12);
      if (cat && catFall && o.place) { o.place(catFall.tx, floorY - 9 * k * k, catFall.tz, Math.atan2(trap.position.x - catFall.tx, trap.position.z - catFall.tz), 0); cat.rotation.z = Math.sin(t * 8) * 0.5; cat.rotation.x = k * 0.9; }   // il tombe en tournoyant
      if (t >= T_FALL) {
        state = 'land'; t = 0; trap.visible = false;
        inRoom(); state = 'land'; catFall = null;
        p.set(ROOM.x, H - 0.25, ROOM.z + hd - 1.2);
        if (o.setView) o.setView(0, 0);
      }
    } else if (state === 'land') {
      t += dt; const k = clamp(t / 0.35, 0, 1), back = smooth((t - 0.35) / (T_LAND - 0.35));
      const y = k < 1 ? H - 0.25 + (1.05 - (H - 0.25)) * k * k : 1.05 + (EYE - 1.05) * back;
      p.set(ROOM.x, y, ROOM.z + hd - 1.2);
      look(0, VIEW.pitch - 0.6 * (1 - smooth(t / T_LAND)), 0.1 * (1 - back));
      if (k >= 1 && t - dt < 0.35) sound('thud');
      if (cat && o.place) { const cx = ROOM.x + 0.9, cz = ROOM.z + hd - 2.4, cy = k < 1 ? (H - 0.4) * (1 - k * k) : 0; o.place(cx, cy, cz, Math.atan2(p.x - cx, p.z - cz), 0); cat.rotation.x = 0; cat.rotation.z = 0.4 * (1 - clamp(t / 0.6, 0, 1)) * Math.sin(t * 10); }   // il atterrit à côté de toi
      if (t >= T_LAND) { state = 'room'; if (cat) { cat.rotation.x = 0; cat.rotation.z = 0; } catP = null; if (o.setView) o.setView(0, VIEW.pitch); say(0.3, 'land'); }
    } else if (state === 'window') {
      t += dt; const k = smooth(t / 0.8);
      p.set(from.x + (ROOM.x + WIN.x - from.x) * k, from.y + (WIN.y - from.y) * k, from.z + (ROOM.z - hd + 0.35 - from.z) * k);
      look(0, 0);
      flash.style.opacity = smooth((t - 0.45) / 0.35);
      if (t >= 0.85) {
        inHill(); hunt.reset(); t = 0; p.set(HILL.x, height(0, START) + EYE, HILL.z + START);
        if (o.setView) o.setView(0, 0);
        if (o.moveCat) o.moveCat(HILL.x + 2.2, HILL.z + START - 6);
      }
    } else if (state === 'hill') {
      if (t < 1) { t += dt; flash.style.opacity = 1 - smooth(t / 0.6); }
      const lx = p.x - HILL.x, lz = p.z - HILL.z;
      p.y = height(lx + off.x, lz + off.z) + EYE;
      sky.position.set(lx, 0, lz);
      wheatTime.value += dt;
      groundMat.uniforms.uCenter.value.set(lx, lz); groundMat.uniforms.uOff.value.set(off.x, off.z);
      world.position.set(-off.x, 0, -off.z);
      hill.updateMatrixWorld(true);
      hunt.step(dt, p);
    } else if (state === 'park') {
      if (t < 1) { t += dt; flash.style.opacity = 1 - smooth(t / 0.6); }
      parc.step(dt, p); here = { x: p.x, z: p.z };
    } else if (state === 'bed') {      // la chambre tourne dans son propre canvas : le jeu dessous reste figé
      p.copy(bedPos);
    } else return;
    camera.updateMatrixWorld(true);
  }

  const hidden = [], showAll = () => { while (hidden.length) hidden.pop().visible = true; };
  let lastDraw = performance.now(), tilted = false, gameFov = 0;
  const straight = new THREE.Quaternion();
  const before = scene.onBeforeRender;
  scene.onBeforeRender = function (renderer, s, cam, target) {
    if (before) before.call(this, renderer, s, cam, target);
    canvas = renderer.domElement;
    if (cam !== camera) return;                       // miroirs, télé, judas : on ne touche à rien
    const now = performance.now(), dt = Math.min(0.05, (now - lastDraw) / 1000); lastDraw = now;
    animate(dt);
    showAll();
    if (state !== 'hill') { hunt.hideUI(); if (cat) cat.userData.hunt = false; }
    if (state === 'room' || state === 'hill' || state === 'park') { if (o.seen) o.seen(camera.position); guideCat(dt); }
    if (state === 'hill' || state === 'park') scene.children.forEach(c => { if (c.visible && !c.isLight && c !== cat && c !== hill && c !== park && c !== camera && c !== trap && c !== room && c !== hunt.cord) { c.visible = false; hidden.push(c); } });
    if (state === 'room' || state === 'hill' || state === 'park') {
      const r = renderer.domElement.getBoundingClientRect();
      Object.assign(film.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
      straight.copy(camera.quaternion); gameFov = camera.fov; tilted = true;
      camera.fov = state === 'room' ? VIEW.fov : (state === 'park' ? PARKCAM.fov : HILLFOV); camera.updateProjectionMatrix(); camera.rotateZ(state === 'room' ? VIEW.roll : 0); camera.updateMatrixWorld(true);
    }
  };
  const after = scene.onAfterRender;
  scene.onAfterRender = function (renderer, s, cam, target) {
    if (after) after.call(this, renderer, s, cam, target);
    if (cam === camera) showAll();
    if (tilted && cam === camera) { tilted = false; camera.fov = gameFov; camera.updateProjectionMatrix(); camera.quaternion.copy(straight); camera.updateMatrixWorld(true); }
  };

  function collideRoom(p) {
    let x = clamp(p.x - ROOM.x, -hw + RAD, hw - RAD), z = clamp(p.z - ROOM.z, -hd + RAD, hd - RAD);
    obstacles.forEach(c => { const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + RAD; if (d < m && d > 1e-4) { x = c.x + dx / d * m; z = c.z + dz / d * m; } });
    p.x = ROOM.x + x; p.z = ROOM.z + z;
  }

  // bouton RESET POSITION : on quitte le rêve (où qu'on soit) pour revenir dans la maison normale
  function leave() {
    music.stop();
    try { if (window.IllusionDream && window.IllusionDream.leave) window.IllusionDream.leave(); } catch (e) { /* pas de chambre */ }
    parc.stop();
    try { localStorage.removeItem(KEY); } catch (e) {}
    if (state === 'hill' || state === 'park' || state === 'bed') { scene.fog = prevFog; if (prevFar) { camera.far = prevFar; camera.updateProjectionMatrix(); prevFar = 0; } }
    state = 'house'; resume = null; here = null; lines.length = 0;
    showAll(); room.visible = hill.visible = park.visible = trap.visible = false;
    netBtn.style.display = 'none'; N.asking = false; N.dance = 0; if (cat) cat.userData.dance = cat.userData.quiet = false;
    if (cat) { cat.position.y = 0; cat.rotation.x = cat.rotation.z = 0; cat.userData.dream = false; }
    catV = null; catP = null; catFall = null; G.zone = ''; if (cat) cat.userData.scripted = false; BR.phase = ''; resetPassages(); lastState = ''; hop = 0; window.__dreamZone = ''; if (o.dreamMode) o.dreamMode(false);
    film.style.display = 'none'; flash.style.opacity = 0;
    if (o.moveCat) o.moveCat(0.95, -11.45);       // le chat retourne près de la porte
  }

  // pour revenir à la maison / recommencer une partie : IllusionDreamcore.reset() dans la console
    // ---- Grimoire : direct teleport to any place of the dreamcore (no reload) ----
  // place : room | hill | park | arc | hall | metro | restaurant | chambre | snow | asile | home.  Uses the same "resume" path as a page reload.
  const seenPlaces = new Set(['home']);      // lieux déjà construits : plus d'écran
  function grimGoto(place, spot) {
    if (place === 'tree') place = 'chambre';      // l'arbre n'existe plus : un vieux grimoire qui l'appelle va à la chambre vide
    if (place === 'home' || place === 'snow' || place === 'asile') place = 'room';   // plus de maison, de neige ni d'asile ici : retour au premier lieu du rêve
    const PX = HILL.x, PZ = HILL.z, pk = zn => ({ zone: zn, at: -1, asked: false, ouv: 0, ox: PX, oz: PZ });
    const bed = d => ({ zone: 'bed', dream: Object.assign({ y: 0, vy: 0, t: 0 }, d) });
    let q = null;
    if (place === 'room' || place === 'hill' || place === 'park') q = spawn(place);
    else if (place === 'arc') q = { zone: 'park', x: PX, y: EYE, z: PZ, yaw: 0, pitch: -0.037, pk: pk('arc') };
    else if (place === 'hall') q = { zone: 'park', x: PX, y: EYE, z: PZ, yaw: 0, pitch: 0, pk: pk('hall') };
    else if (place === 'metro') q = { zone: 'park', x: PX + HDM, y: EYE, z: PZ + HALL.z1 - 1.2, yaw: 0, pitch: 0, pk: pk('metro') };
    else if (place === 'restaurant') q = bed({ place: 'hall', x: 0.9, z: -0.4, yaw: 0.15, pitch: 0.03 });
    else if (place === 'chambre') q = bed({ place: 'room', x: 0, z: -1.3, yaw: 0, pitch: 0.02 });
    else if (place === 'home') {
      const s = spot && Number.isFinite(spot.x) && Number.isFinite(spot.z) ? spot : { x: -5, y: EYE, z: 6.4, yaw: Math.PI, pitch: -0.1 };
      q = { zone: 'house', x: s.x, y: Number.isFinite(s.y) ? s.y : EYE, z: s.z, yaw: s.yaw || 0, pitch: s.pitch || 0 };
    }
    if (!q) return false;
    // Première visite d'un lieu : on affiche l'écran de chargement, on le laisse se dessiner, PUIS on construit
    if (!seenPlaces.has(place) && window.BTLoad && window.BTLoad.begin) {
      seenPlaces.add(place);
      const endLoad = window.BTLoad.begin('go-' + place);
      setTimeout(function () { try { grimGoto(place, spot); } finally { setTimeout(endLoad, 1500); } }, 400);
      return true;
    }
    if (state !== 'house') leave();              // leaves the current dream cleanly (music, bedroom, park, cat)
    else if (window.IllusionDream && window.IllusionDream.active) window.IllusionDream.leave();   // rêve ouvert depuis le lit
    window.__grimQuick = q.zone === 'bed'; setTimeout(function () { window.__grimQuick = false; }, 5000);
    houseWait = 0;
    resume = q;
    if (place === 'home') {                      // maison : placé tout de suite (puis confirmé par update)
      camera.position.set(q.x, q.y, q.z); if (o.setView) o.setView(q.yaw, q.pitch);
    }
    return true;
  }
  window.IllusionDreamcore = { goto: grimGoto, leave, parkLift(v) { parc.uLift.value = v; return v; }, reset() { noSave = true; try { localStorage.removeItem(KEY); localStorage.removeItem('dreamcore.last'); localStorage.removeItem('dreamcore.hill'); localStorage.removeItem('dreamcore.roomtalk'); localStorage.removeItem('dreamcore.bridge'); localStorage.removeItem('dreamcore.net'); } catch (e) {} location.reload(); } };
  return {
    fall,
    active: () => state !== 'house',
    line: key => guideLine(key),
    update() {
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
      const p = camera.position;
      window.__dreamZone = state;
      if (state === 'room' || state === 'hill' || state === 'park') { const pl = state === 'park' ? parc.zone() : state; notePlace(pl); music.play(MUSIC[pl] || null); }   // la musique suit le lieu
      else if (state === 'house' || state === 'bed') music.play(null);
      if (state === 'house') {   // on reprend exactement où on était
        if (resume && resume.zone === 'house') {
          if (++houseWait > 30) {   // on laisse la maison finir de se placer
            camera.position.set(resume.x, resume.y, resume.z); if (o.setView) o.setView(resume.yaw, resume.pitch); resume = null;
          }
          return;
        }
        if (!resume && (saveAcc += dt) > 0.4) { saveAcc = 0; keepAll(camera.position); }
        if (resume && TRANS.indexOf(resume.zone) >= 0) {   // rechargé en pleine chute : on reprend au même instant, au même endroit
          if (++houseWait > 30) { const q = resume; resume = null; G.intro = { room: 1, hill: 1, hillHint: 1, park: 1 }; resumeTrans(q); }
          return;
        }
        if (resume && (resume.zone === 'room' || resume.zone === 'hill' || resume.zone === 'park' || resume.zone === 'bed')) {
          const q = resume; resume = null; G.intro = { room: 1, hill: 1, hillHint: 1, park: 1 };   // partie reprise : pas de « bienvenue »
          // même lieu, même position, même regard
          if (q.zone === 'room') { inRoom(); put(q); } else { inHill(); t = 1; if (q.zone === 'hill') put(q); else { inPark(); if (q.zone === 'park') { put(q); parc.setSave(q.pk, camera.position); here = { x: q.x, z: q.z }; } else { put(spawn('park')); goBed(q.dream); } } }
        }
        return;
      }
      // saut brutal (bouton de remise en place, position de la maison rechargée) : retour au point d'arrivée DU RÊVE
      if ((state === 'room' || state === 'hill' || state === 'park') && here && Math.hypot(p.x - here.x, p.z - here.z) > 2) { parc.stop(); put(spawn(state)); }
      for (let i = lines.length - 1; i >= 0; i--) if ((lines[i].at -= dt) <= 0) { const l = lines.splice(i, 1)[0], txt = guideLine(l.key); if (txt && o.say) { o.say(txt); G.cool = Math.max(G.cool, 7); G.lastTell = G.t; } }
      if (state === 'room' || state === 'hill' || state === 'park') guideTick(dt, p);
      if (room.visible) {
        const s = now / 1000;
        clouds.forEach(c => { const u = c.userData; c.position.x = u.x + Math.sin(s * 0.14 + u.ph) * 0.12; c.position.z = u.z + Math.cos(s * 0.11 + u.ph) * 0.12; });
        eyes.forEach(e => { const u = e.userData; if ((u.t -= dt) < 0) { u.t = 2 + Math.random() * 6; u.b = 0.16; } if (u.b > 0) { u.b -= dt; e.scale.y = 0.1; } else e.scale.y = 1; });
        if ((staticAcc += dt) > 0.08) { staticAcc = 0; drawStatic(); }
      }
      if (state === 'room') {
        collideRoom(p);
        blockWindow(dt, p);
        if (windowOpen() && Math.abs(p.x - ROOM.x - WIN.x) < 1.1 && p.z - ROOM.z < -hd + 0.8) { state = 'window'; t = 0; from.copy(p); say(0.1, 'windowGo'); }
      } else if (state === 'hill') {
        let vx = p.x - HILL.x + off.x, vz = p.z - HILL.z + off.z;
        // traverser la porte noire : on arrive dans le parc
        if (Math.abs(vx - DOORX) < DOORW / 2 && vz < DOORZ + 1.2 && vz > DOORZ - 0.5) {
          if (!hunt.done) hunt.locked();
          else {
          inPark(); t = 0; flash.style.opacity = 1; p.set(HILL.x, EYE, HILL.z);
          if (o.setView) o.setView(0, 0.1);
          return;
          }
        }
        const sx = p.x - HILL.x, sz = p.z - HILL.z - START;
        if (Math.hypot(sx, sz) > 5) { off.x += sx; off.z += sz; p.x -= sx; p.z -= sz; }
      }
      if (state === 'room' || state === 'hill' || state === 'park') {
        here = { x: p.x, z: p.z };
        if ((saveAcc += dt) > 0.4) { saveAcc = 0; keep(p); }
      } else { here = null; if (TRANS.indexOf(state) >= 0 && (saveAcc += dt) > 0.4) { saveAcc = 0; keepTrans(); } }
    }
  };
}

// ════════════════════════════════════════════════════════════════════════════════════════
// ═══ LA CHAMBRE DU RÊVE (ex places/dreambedroom.js, fusionnée ici) ═══
// Dreamcore de plus, après le métro : son propre canvas plein écran posé par-dessus le jeu.
// Pas de « Wake up » : on en sort par window.IllusionDream.exit() ou .leave() (RESET POSITION).
// ════════════════════════════════════════════════════════════════════════════════════════
// BAD THERAPIST — LE RÊVE (places/immeuble/dreambedroom.js)
// Remplace l'ancienne page mini_world/dreambedroom/index.html (« Last Memory »).
// Quand le joueur s'endort dans bedroom.js, apartment.js appelle
//     window.IllusionDream.enter(callbackReveil)
// Le rêve a sa propre scène, sa propre caméra et son propre canvas plein écran, posé PAR-DESSUS le jeu
// (le jeu reste chargé dessous : on revient exactement où on s'est couché).
// C'est un DREAMCORE comme les autres : plus de bouton « Wake up », plus de touche Échap.
// On en sort par window.IllusionDream.exit() (fondu au noir, la musique s'arrête, puis callbackReveil())
// ou par window.IllusionDream.leave() (sortie immédiate, sans callback ; utilisé par RESET POSITION).
// Dans la suite du dreamcore (sortie du métro de dreamcore.js), il est lancé par IllusionDream.enter(cb).
// Musique : audio/ilovetoile.mp3 (volume et muet suivent audio-manager.js).
// Three.js r128, comme le jeu : le rendu est identique à l'ancienne page.

const BED_CSS = `
#dream-ui{position:fixed;inset:0;z-index:15;display:none;background:#000;touch-action:none;user-select:none;-webkit-user-select:none}
#dream-ui canvas{display:block;position:absolute;inset:0}
#dv{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,transparent 55%,rgba(0,0,0,.35) 100%)}
#dj,#dk{position:fixed;width:120px;height:120px;margin:-60px 0 0 -60px;border-radius:50%;border:2px solid rgba(255,255,255,.4);background:rgba(255,255,255,.08);opacity:.45;display:none;pointer-events:none}
#dj i,#dk i{position:absolute;left:35px;top:35px;width:50px;height:50px;border-radius:50%;background:rgba(255,255,255,.45)}
#dream-cover{position:absolute;inset:0;background:#000;pointer-events:none;z-index:4}
`;

let bedApi = null;

function buildBedroom() {
const style = document.createElement('style');
style.textContent = BED_CSS;
document.head.appendChild(style);

const ui = document.createElement('div');
ui.id = 'dream-ui';
ui.innerHTML = '<div id="dv"></div><div id="dj"><i></i></div><div id="dk"><i></i></div>' +
    '<div id="dream-cover"></div>';
document.body.appendChild(ui);
const cover = ui.querySelector('#dream-cover');

const music = document.createElement('audio');
music.id = 'dream-music';
music.loop = true;
music.preload = 'auto';
music.src = encodeURI(MUSIC.rest);   // (le tunnel ; l'arbre met sa propre musique quand on y va)
document.body.appendChild(music);

let active = false, waking = false, onWakeCb = null, musicTimer = null;
function setActive(v) { active = v; if (window.IllusionDream) window.IllusionDream.active = v; }

// ───────────── le monde de rêve (ancien index.html, inchangé) ─────────────
const M=THREE.MathUtils,ss=(x,a,b)=>M.smoothstep(x,a,b);
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));renderer.autoClear=false;
ui.insertBefore(renderer.domElement,ui.firstChild);
const cam=new THREE.PerspectiveCamera(72,1,.1,4000);cam.rotation.order='YXZ';

// joueur
const P={x:0,y:0,z:-0.4,vy:0,yaw:0,pitch:.02,bob:0};let jump=0;
const keys={};addEventListener('keydown',e=>{if(!active)return;keys[e.code]=1;if(e.code=='Space')e.preventDefault()});addEventListener('keyup',e=>{keys[e.code]=0});
const look=(dx,dy)=>{P.yaw-=dx;P.pitch=M.clamp(P.pitch-dy,-1.45,1.45)};
let drag=0;const cvs=renderer.domElement;

cvs.addEventListener('mousedown',()=>drag=1);addEventListener('mouseup',()=>drag=0);
addEventListener('mousemove',e=>{if(!active)return;if(document.pointerLockElement===cvs||drag)look(e.movementX*.0022,e.movementY*.0022)});
const isT=matchMedia('(pointer:coarse)').matches||'ontouchstart' in window;
const mk=id=>({el:document.getElementById(id),id:null,c:{x:0,y:0},v:{x:0,y:0}});
const SL=mk('dj'),SR=mk('dk'),jv=SL.v,lv=SR.v;
const place=(s,x,y)=>{s.el.style.left=x+'px';s.el.style.top=y+'px'};
const def=s=>{place(s,s==SL?100:innerWidth-100,innerHeight-120);s.el.style.opacity=.45;s.el.firstElementChild.style.transform=''},defJ=()=>{def(SL);def(SR)};
const gameJoy=!!document.getElementById('jL');   // les joysticks du bas du jeu pilotent le dreamcore
if(isT&&!gameJoy){SL.el.style.display=SR.el.style.display='block'}
function bindJoy(id,v){const c=document.getElementById(id);if(!c)return;let pid=null,bx=0,by=0;
 const pos=e=>{const r=c.getBoundingClientRect();return[(e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height]};
 c.addEventListener('pointerdown',e=>{if(!active)return;pid=e.pointerId;[bx,by]=pos(e)});
 c.addEventListener('pointermove',e=>{if(!active||e.pointerId!==pid)return;const p=pos(e);let x=(p[0]-bx)/45,y=(p[1]-by)/22;const l=Math.hypot(x,y);if(l>1){x/=l;y/=l}v.x=x;v.y=y});
 const up=e=>{if(e.pointerId!==pid)return;pid=null;v.x=v.y=0};
 ['pointerup','pointercancel','lostpointercapture'].forEach(n=>c.addEventListener(n,up));}
bindJoy('jL',jv);bindJoy('jR',lv);
addEventListener('touchstart',e=>{if(!active||e.target!==cvs)return;e.preventDefault();if(gameJoy)return;for(const t of e.changedTouches){
 
 const s=t.clientX<innerWidth*.5?SL:SR;if(s.id!=null)continue;
 s.id=t.identifier;s.c={x:t.clientX,y:t.clientY};place(s,s.c.x,s.c.y);s.el.style.opacity=.85}},{passive:false});
addEventListener('touchmove',e=>{if(!active||e.target!==cvs)return;e.preventDefault();for(const t of e.changedTouches)for(const s of[SL,SR])if(t.identifier==s.id){
 const dx=t.clientX-s.c.x,dy=t.clientY-s.c.y,l=Math.hypot(dx,dy)||1,m=Math.min(l,50)/50;s.v.x=dx/l*m;s.v.y=dy/l*m;s.el.firstElementChild.style.transform=`translate(${s.v.x*50}px,${s.v.y*50}px)`}},{passive:false});
const end=e=>{for(const t of e.changedTouches)for(const s of[SL,SR])if(t.identifier==s.id){s.id=null;s.v.x=s.v.y=0;def(s)}};
addEventListener('touchend',end);addEventListener('touchcancel',end);

let where = 'hall', seq = null, hallApi = null, restApi = null, outApi = null, asileApi = null, roomApi = null;
const dvEl = ui.querySelector('#dv');
function step(dt){
 let mx=0,mz=0,run=keys.ShiftLeft||keys.ShiftRight;
 if(keys.KeyW||keys.KeyZ||keys.ArrowUp)mz--;if(keys.KeyS||keys.ArrowDown)mz++;if(keys.KeyA||keys.KeyQ||keys.ArrowLeft)mx--;if(keys.KeyD||keys.ArrowRight)mx++;
 look(lv.x*dt*2.4,lv.y*dt*1.8);mx+=jv.x;mz+=jv.y;if(Math.hypot(jv.x,jv.y)>.92)run=1;
 const g=navigator.getGamepads?Array.from(navigator.getGamepads()).find(Boolean):null;
 if(g){const z=v=>Math.abs(v)<.15?0:v;mx+=z(g.axes[0]);mz+=z(g.axes[1]);look(z(g.axes[2]||0)*dt*2.6,z(g.axes[3]||0)*dt*2.2);
  if(g.buttons[0]&&g.buttons[0].pressed)jump=1;if((g.buttons[10]&&g.buttons[10].pressed)||(g.buttons[7]&&g.buttons[7].pressed))run=1}
 if(where==='hall'&&hallApi.frozen){mx=mz=0}
 const l=Math.hypot(mx,mz);if(l>1){mx/=l;mz/=l}P.mv=Math.min(l,1);
 const v=(run?10:5)*dt*((where==='hall'&&hallApi.speed)||1),s=Math.sin(P.yaw),c=Math.cos(P.yaw);
 P.x+=(mx*c+mz*s)*v;P.z+=(-mx*s+mz*c)*v;
 if((jump||keys.Space)&&P.y<=0&&!(where==='hall'&&hallApi.noJump)){P.vy=8}jump=0;
 P.vy-=22*dt;P.y+=P.vy*dt;if(P.y<0){P.y=0;P.vy=0}
 if(where==='hall')hallApi.collide(P);
 if(l>.1&&P.y==0)P.bob+=dt*(run?14:9);
 cam.position.set(P.x,1.7+P.y+Math.sin(P.bob)*.03*(l>.1?1:0),P.z);cam.rotation.set(P.pitch,P.yaw,0);
}


function rs(){renderer.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();defJ()}
addEventListener('resize',rs);rs();

let last=performance.now();
function loop(now){if(!active)return;requestAnimationFrame(loop);const dt=Math.min((now-last)/1000,.05);last=now;
 hallFrame(dt);
}



// ═══ CLIQUER / TOUCHER / TOUCHE E : agir sur ce qu'on regarde (porte du tunnel, porte de la chambre, omnichord...) ═══
const HALL_VIGNETTE = 'radial-gradient(ellipse at center,rgba(0,30,26,.1) 35%,rgba(0,16,14,.6) 100%)';
const NEIGE_VIGNETTE = NEIGE.NEIGE_VIGNETTE;   // défini dans neige.js
const rcast = new THREE.Raycaster();
function act(cx, cy) {                       // clic, toucher ou touche E : le centre de l'écran si la souris est capturée
  if (!active || waking || (seq && seq.n !== 'hallIn')) return;
  cam.updateMatrixWorld(true);
  const ndc = new THREE.Vector2(0, 0);
  if (cx != null && document.pointerLockElement !== cvs) ndc.set(cx / innerWidth * 2 - 1, 1 - cy / innerHeight * 2);
  rcast.setFromCamera(ndc, cam);
  if (where === 'hall' && hallApi) hallApi.click(rcast.ray);
}
let mdn = null; const tdn = {};
addEventListener('pointerdown', e => { if (active && e.pointerType === 'mouse') mdn = { x: e.clientX, y: e.clientY }; }, true);
addEventListener('pointerup', e => { if (!active || e.pointerType !== 'mouse' || !mdn) return; const m = Math.hypot(e.clientX - mdn.x, e.clientY - mdn.y); mdn = null; if (m < 8 && e.target === cvs) act(e.clientX, e.clientY); }, true);
addEventListener('touchstart', e => { if (!active || e.target !== cvs) return; for (const t of e.changedTouches) tdn[t.identifier] = { x: t.clientX, y: t.clientY, t: performance.now() }; }, { passive: true });
addEventListener('touchend', e => { if (!active) return; for (const t of e.changedTouches) { const s = tdn[t.identifier]; delete tdn[t.identifier]; if (s && performance.now() - s.t < 350 && Math.hypot(t.clientX - s.x, t.clientY - s.y) < 14) act(t.clientX, t.clientY); } }, { passive: true });
addEventListener('keydown', e => { if (active && e.code === 'KeyE' && !e.repeat) act(null, null); });

function setCover(op) { cover.style.transition = 'none'; cover.style.background = '#fff'; cover.style.opacity = op.toFixed(3); }
function placeCam() { cam.position.set(P.x, 1.7 + P.y, P.z); cam.rotation.set(P.pitch, P.yaw, 0); }
// ───── Ce que l'asile (Yandere) laisse à l'écran quand on le quitte ─────
// Le texte, le flou et la vignette de la Yandere appartiennent à l'asile. Quand on change de monde (grimoire, retour...), ils restaient collés.
// On note les éléments que l'asile ajoute à l'interface pendant qu'on y est, et on les cache en partant (et on les remet en y revenant).
const asileEls = new Set();
let asileObs = null, asileLive = false;
function collectAsile(recs) { if (!asileLive) return; recs.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) asileEls.add(n); }); }); }
function watchAsileEls() {
  if (asileObs || typeof MutationObserver === 'undefined') return;
  asileObs = new MutationObserver(collectAsile);
  asileObs.observe(ui, { childList: true });
}
function stopRoomAudio() { try { if (roomApi && roomApi.silence) roomApi.silence(); } catch (e) { /* rien */ } }
function hideAsileLeftovers() {
  stopRoomAudio();
  try { if (asileObs) collectAsile(asileObs.takeRecords()); } catch (e) { /* rien */ }
  asileLive = false;
  asileEls.forEach(function (n) { try { n.style.visibility = 'hidden'; } catch (e) { /* rien */ } });
  try { dvEl.style.background = ''; dvEl.style.backdropFilter = ''; dvEl.style.filter = ''; } catch (e) { /* rien */ }
  try { cvs.style.filter = ''; ui.style.filter = ''; } catch (e) { /* rien */ }
}
function showAsileLeftovers() { watchAsileEls(); asileLive = true; asileEls.forEach(function (n) { try { n.style.visibility = ''; } catch (e) { /* rien */ } }); }
function enterHall(resume) {
  notePlace('rest');
  hideAsileLeftovers();
  hallApi = restApi || (restApi = buildHall());
  where = 'hall'; hallApi.reset(); dvEl.style.background = HALL_VIGNETTE;
  seq = resume ? null : { n: 'hallIn', t: 0 };
  if (!resume) Object.assign(P, { x: 0, y: 0, z: -0.4, vy: 0, yaw: 0, pitch: 0.02, bob: 0, mv: 0 });   // sortie du train : on arrive au bout du tunnel, face à la salle
  const f = MUSIC.rest;
  if (f) { try { music.src = encodeURI(f); music.currentTime = 0; music.volume = 0; music.play().catch(function() {}); fadeMusic(1, 2500); } catch (e) { /* tant pis */ } }
  else fadeMusic(0, 2000);
}
// ───────── SAUVEGARDE DU RÊVE (là où tu t'arrêtes, tu reprends : arbre, restaurant, neige + nb de tours de balançoire) ─────────
const DREAM_SAVE = 'dreamcore.save';          // la même case que le reste du jeu : au chargement, dreamcore reprend là (zone 'bed' + dream = ce monde)
let saveTimer = 0, pendingAsile = false;
function saveDreamNow() {
  if (!active || waking || !where || pendingAsile) return;
  try {
    const s = getState(); if (!Number.isFinite(s.x) || !Number.isFinite(s.z)) return;
    s.rides = (where === 'hall' && hallApi && hallApi.isOut) ? Math.min(2, hallApi.rides || 0) : 0;   // jamais 3 : au 3e tour on part déjà
    localStorage.setItem(DREAM_SAVE, JSON.stringify({ zone: 'bed', dream: s }));
    // (plus de copie « dreamcore.last » : la seule sauvegarde est dreamcore.save)
    const st0 = window.Illusion && window.Illusion.store; if (st0 && st0.set) st0.set('dreamSave', true);   // sinon le jeu jette la sauvegarde au chargement
  } catch (e) { /* stockage refusé */ }
}
function stopDreamSave() { clearInterval(saveTimer); saveTimer = 0; }
function clearDreamSave() { try { localStorage.removeItem(DREAM_SAVE); localStorage.removeItem('dreamcore.last'); localStorage.removeItem('dreamcore.hill'); } catch (e) { /* rien */ } }
addEventListener('pagehide', saveDreamNow);
// ───── Tout est construit À L'AVANCE, derrière l'écran de chargement du jeu ─────
// Avant : la neige, Final Stage (la Yandere + Es) et le restaurant ne se construisaient qu'au moment d'y arriver (grimoire, sommeil...) :
// le jeu se figeait pendant la construction, sans écran de chargement. Maintenant ils sont prêts quand le jeu s'affiche, et y entrer est instantané.
// (?nowarm dans l'adresse = ancien comportement, si jamais ça pose un problème)
function warmDreams() {
  const B = window.BTLoad;
  if (!B || !B.active || !B.active() || /[?&]nowarm\b/.test(location.search)) return;
  B.hold('dreams');
  const steps = [
    function () { if (!restApi) restApi = buildHall(); },                                         // le restaurant
    function () { if (!roomApi) roomApi = buildRoom(); }                                          // la chambre vide
  ];
  let i = 0;
  (function run() {
    if (i >= steps.length) {
      // tout est construit : on envoie aussi shaders et textures à la carte graphique (sinon saccade à la première entrée)
      [restApi, roomApi].forEach(function (a) {
        if (!a || !a.scene) return;
        try {
          a.scene.traverse(function (o) { [].concat(o.material || []).forEach(function (m) { for (const k in m) { const t = m[k]; if (t && t.isTexture && t.image && t.image.complete !== false && renderer.initTexture) renderer.initTexture(t); } }); });
          renderer.compile(a.scene, cam);
        } catch (e) { console.warn('[dreamcore] préchauffage incomplet :', e); }
      });
    }
    if (i >= steps.length) { try { B.release('dreams'); } catch (e) { /* rien */ } return; }
    try { steps[i](); } catch (e) { console.warn('[dreamcore] préconstruction ratée (étape ' + (i + 1) + ') : ' + (e && e.message || e), e); }
    i++; setTimeout(run, 80);
  })();
}
setTimeout(warmDreams, 0);
let ht = 0;
function hallFrame(dt) {
  ht += dt;
  const out = seq && seq.n === 'out';
  if (out) { seq.t += dt; P.mv = 0; placeCam(); } else step(dt);
  let r; try { r = hallApi.update(dt, P, cam.position); } catch (e) { console.error('[dreamcore] ERREUR update :', e); r = { exit: true, white: 1 }; if (hallApi.isAsile) { seq = { n: 'out', t: 1 }; } }
  cam.position.z = P.z;
  seq = null; setCover(hallApi.isRoom ? (r.white || 0) : 0);   // aucun fondu (sauf la chambre vide : blanc à l'arrivée et à la fin)
  if (r.exit && !waking) {                     // on passe tout de suite au monde suivant
    if (hallApi.isRoom) { if (window.__catEnd) window.__catEnd(); }
    else { enterRoom(false); return; }   // le tunnel mène à la chambre vide
    return;
  }
  cam.rotation.z = Math.sin(ht * 0.45) * 0.012; cam.position.y += Math.sin(ht * 0.6) * 0.02;
  renderer.setRenderTarget(null); renderer.clippingPlanes = []; renderer.setClearColor(hallApi.fog); renderer.clear(); if (window.__catHall) window.__catHall(hallApi.scene, cam); window.__catGoal = hallApi.isRoom ? { x: 0.6, z: -11.4 } : null; if (hallApi.isRoom && window.__catRoom) window.__catRoom(dt); renderer.render(hallApi.scene, cam);
}
function finishWhite(fromRoom) {                     // la porte traversée : on rentre, sous un voile blanc qui se dissipe
  stopRoomAudio();
  stopDreamSave(); if (hallApi && (hallApi.isAsile || hallApi.isRoom)) clearDreamSave();   // rêve terminé : le prochain repart du tunnel
  
  waking = true; clearInterval(musicTimer); music.pause();
  try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* rien */ }
  if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
  const veil = document.createElement('div');
  veil.style.cssText = 'position:fixed;inset:0;background:#fff;pointer-events:none;z-index:9000;opacity:' + (fromRoom ? '1;transition:opacity 2.4s ease' : '0');   // (chambre vide : on sort du blanc, qui se dissipe)
  document.body.appendChild(veil);
  setActive(false); ui.style.display = 'none'; dvEl.style.background = '';
  for (const k in keys) keys[k] = 0; jv.x = jv.y = lv.x = lv.y = 0;
  if (window.IllusionAudio) window.IllusionAudio.applySettings();
  const cb = onWakeCb; onWakeCb = null; if (cb) cb();
  requestAnimationFrame(function() { requestAnimationFrame(function() { veil.style.opacity = '0'; }); });
  setTimeout(function() { veil.remove(); }, 2600);
}

// ═══════════════════════════════════════════════════════════════════════════════════════
// ═══ LE RESTAURANT ENGLOUTI (dernier dreamcore, image « salle voûtée, chaises roses, lustres ») ═══
// Un monde PÉRIODIQUE : une période = 6 travées de 5 m, rendue en 3 exemplaires (-L, 0, +L). Quand tu dépasses une période,
// on te ramène d'une période exacte : devant comme derrière, la salle ne finit jamais, sans couture.
// Sortie : cliquer la porte, sur le mur de droite. Elle s'ouvre sur du blanc ; on la traverse.
// ═══════════════════════════════════════════════════════════════════════════════════════
function buildHall() {
  const sc = new THREE.Scene(), FOG = 0x13211d;
  sc.fog = new THREE.FogExp2(FOG, 0.062);
  const HX = 3.7, WALL = 3.6, RISE = 2.4, B = 5, NB = 6, L = B * NB, DK = 1, DZ = -(DK + 0.5) * B, DW = 1.7, DH = 2.75;
  const TX = -2.2, TZ = [-1.25, 1.25], CH = [[-1.38, -0.48, -Math.PI / 2], [-1.38, 0.48, -Math.PI / 2], [-3.05, -0.48, Math.PI / 2], [-3.05, 0.48, Math.PI / 2]];
  let sd = 41; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const tex = (w, h, draw) => canvasTex(w, h, draw, [1, 1]);
  const bmat = (map, o) => new THREE.MeshBasicMaterial(Object.assign({ map, side: THREE.DoubleSide }, o || {}));
  const quad = (p0, p1, p2, p3, ux, vy) => { const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([].concat(p0, p1, p2, p3), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, ux, 0, ux, vy, 0, vy], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return g; };
  const merge = gs => { const pos = [], nor = [], uv = [], idx = []; let off = 0;
    gs.forEach(g => { const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
      for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(u.getX(i), u.getY(i)); }
      if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + off); else for (let i = 0; i < p.count; i++) idx.push(i + off);
      off += p.count; });
    const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    m.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); m.setIndex(idx); return m; };

  // ── textures ──
  const floorT = tex(512, 512, (g, w, h) => {
    g.fillStyle = '#6e4058'; g.fillRect(0, 0, w, h); speckle(g, w, h, 9000, 'rgba(230,170,200,.10)', 'rgba(30,8,24,.14)');
    g.strokeStyle = 'rgba(40,14,30,.18)'; for (let i = 0; i <= 4; i++) { g.strokeRect(i * w / 4, -2, w / 4, h + 4); }
  });
  const vaultT = tex(512, 512, (g, w, h) => {
    g.fillStyle = '#5d8477'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) puff(g, rn() * w, rn() * h, 20 + rn() * 60, 0.05, rn() < 0.5 ? '20,50,44' : '170,205,190');
  });
  const ribT = tex(1024, 96, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#5c2440'); gr.addColorStop(0.5, '#3b1228'); gr.addColorStop(1, '#5c2440'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(240,170,214,.55)'; g.fillRect(0, 4, w, 3); g.fillRect(0, h - 7, w, 3);
    const cs = ['#ffd6f2', '#c9a4ff', '#ffffff', '#ff9ad2', '#9fe8ff'];
    for (let i = 0; i < 2600; i++) { g.fillStyle = cs[(rn() * cs.length) | 0]; g.globalAlpha = 0.35 + rn() * 0.65; const s = 1 + rn() * 2.4; g.fillRect(rn() * w, rn() * h, s, s); }
    g.globalAlpha = 1;
  });
  const PPM = 204.8, BQ = 541;
  const niche = (g, x0, x1, yb, ys) => { const r = (x1 - x0) / 2; g.beginPath(); g.moveTo(x0, yb); g.lineTo(x0, ys); g.arc((x0 + x1) / 2, ys, r, Math.PI, 0); g.lineTo(x1, yb); g.closePath(); };
  const frameN = g => { g.lineWidth = 20; g.strokeStyle = '#b6e4d0'; g.stroke(); g.lineWidth = 7; g.strokeStyle = '#effbf6'; g.stroke(); };
  const wallTex = kind => tex(1024, 736, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#4f8f7e'); gr.addColorStop(0.5, '#86cbb0'); gr.addColorStop(1, '#5e9d8a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) puff(g, rn() * w, rn() * h, 20 + rn() * 60, 0.06, rn() < 0.5 ? '10,50,40' : '200,255,235');
    const speck = (n, x0, x1, y1) => { for (let i = 0; i < n; i++) { g.fillStyle = 'rgba(225,245,240,' + (0.15 + rn() * 0.6) + ')'; const z = 1 + rn() * 3; g.fillRect(x0 + rn() * (x1 - x0), rn() * y1, z, z); } };
    if (kind === 'L') {
      g.fillStyle = '#62756f'; g.fillRect(0, 0, w, BQ); speck(2200, 0, w, BQ);
      g.save(); niche(g, 130, 894, BQ, 400); g.clip(); g.fillStyle = '#54726c'; g.fillRect(130, 0, 764, BQ);
      for (let i = 0; i < 150; i++) { const a = rn() * 6.283, d = Math.sqrt(rn()); puff(g, 512 + Math.cos(a) * d * 270, 300 + Math.sin(a) * d * 190, 25 + rn() * 55, 0.3, ['38,62,98', '70,100,140', '30,48,72', '110,135,160'][i % 4]); }
      puff(g, 512, 300, 75, 0.55, '45,28,60'); speck(500, 130, 894, BQ);
      g.restore(); niche(g, 130, 894, BQ, 400); frameN(g);
      g.fillStyle = '#8d5872'; g.fillRect(0, BQ, w, h - BQ);                 // banquette capitonnée
      g.strokeStyle = 'rgba(52,20,40,.55)'; g.lineWidth = 4;
      for (let k = -4; k <= 18; k++) { g.beginPath(); g.moveTo(k * 64, BQ); g.lineTo(k * 64 + 195, h); g.moveTo(k * 64 + 195, BQ); g.lineTo(k * 64, h); g.stroke(); }
      g.fillStyle = '#b4d8c8'; g.fillRect(0, BQ - 10, w, 14);
    } else if (kind === 'R') {
      for (let k = 0; k < 4; k++) { const x = k * 256;
        g.fillStyle = '#173029'; g.fillRect(x + 78, 70, 150, h - 110); speck(70, x + 78, x + 228, h - 60);
        g.fillStyle = '#a9ccbc'; g.fillRect(x, 0, 52, h);
        g.fillStyle = '#dcefe5'; g.fillRect(x + 6, 0, 8, h); g.fillRect(x + 34, 0, 6, h); g.fillRect(x - 6, 90, 66, 34);
        g.strokeStyle = '#8fb8a6'; g.lineWidth = 8; g.strokeRect(x + 76, 68, 154, h - 106); }
    } else {                                                      // la travée de la porte : un grand arc, découpé
      const HW = DW * PPM / 2, top = h - DH * PPM;
      const hole = grow => { g.beginPath(); g.moveTo(512 - HW - grow, h + 4); g.lineTo(512 - HW - grow, top + HW); g.arc(512, top + HW, HW + grow, Math.PI, 0); g.lineTo(512 + HW + grow, h + 4); g.closePath(); };
      hole(8); g.lineWidth = 64; g.strokeStyle = '#b6e4d0'; g.stroke(); g.lineWidth = 22; g.strokeStyle = '#effbf6'; g.stroke();
      const tg = g.createLinearGradient(0, 0, 0, 330); tg.addColorStop(0, 'rgba(4,22,18,.45)'); tg.addColorStop(1, 'rgba(4,22,18,0)'); g.fillStyle = tg; g.fillRect(0, 0, w, 330);
      g.globalCompositeOperation = 'destination-out'; hole(0); g.fillStyle = '#000'; g.fill(); g.globalCompositeOperation = 'source-over';
      return;
    }
    const tg = g.createLinearGradient(0, 0, 0, 330); tg.addColorStop(0, 'rgba(4,22,18,.45)'); tg.addColorStop(1, 'rgba(4,22,18,0)'); g.fillStyle = tg; g.fillRect(0, 0, w, 330);
  });
  const dotT = tex(32, 32, g => puff(g, 16, 16, 16, 1));
  const starT = tex(64, 64, g => { puff(g, 32, 32, 30, 0.7, '255,230,250'); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(32, 2); g.lineTo(32, 62); g.moveTo(2, 32); g.lineTo(62, 32); g.stroke(); });
  const spillT = tex(128, 256, (g, w, h) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = Math.abs(x / (w - 1) * 2 - 1), v = y / (h - 1); g.fillStyle = 'rgba(255,255,255,' + (Math.pow(1 - v, 1.6) * Math.pow(1 - u, 1.4)).toFixed(3) + ')'; g.fillRect(x, y, 1, 1); } });

  // ── matériaux & géométries (partagés par les 3 exemplaires) ──
  const mFloor = bmat(floorT), mVault = bmat(vaultT), mRib = bmat(ribT), mL = bmat(wallTex('L')), mR = bmat(wallTex('R')), mD = bmat(wallTex('D'), { transparent: true, alphaTest: 0.5 });
  const arch = (len, rep, R, ry, zc) => { const g = new THREE.CylinderGeometry(R, R, len, 40, 1, true, Math.PI / 2, Math.PI); g.rotateX(Math.PI / 2); g.scale(1, ry / R, 1); g.translate(0, WALL, zc);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * rep); return g; };
  const gFloor = quad([-HX, 0, 0], [HX, 0, 0], [HX, 0, -L], [-HX, 0, -L], 1, NB), gVault = arch(L, NB, HX, RISE, -L / 2), gRib = arch(0.9, 1, HX - 0.06, RISE - 0.06, 0);
  const wq = (x, z0, z1, rep) => quad([x, 0, z0], [x, 0, z1], [x, WALL, z1], [x, WALL, z0], rep, 1);
  const gWL = wq(-HX, 0, -L, NB), gWR0 = wq(HX, 0, -B, 1), gWRD = wq(HX, -B, -2 * B, 1), gWR2 = wq(HX, -2 * B, -L, NB - 2);
  const pink = new THREE.MeshLambertMaterial({ color: 0xd98cb5 }), wood = new THREE.MeshLambertMaterial({ color: 0x7a4331 }), cloth = new THREE.MeshLambertMaterial({ color: 0x8fe6c3 }),
    topM = new THREE.MeshLambertMaterial({ color: 0xc8f5e0 }), plateM = new THREE.MeshLambertMaterial({ color: 0xf2fff9 }),
    glassM = new THREE.MeshBasicMaterial({ color: 0xcdeff0, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const cyl = (a, b, h, n) => new THREE.CylinderGeometry(a, b, h, n || 6);
  const gChairPink = merge([new THREE.BoxGeometry(0.46, 0.06, 0.44).translate(0, 0.44, 0), cyl(0.2, 0.2, 0.05, 20).rotateX(Math.PI / 2).scale(1, 1.32, 1).translate(0, 0.88, -0.21)]);
  const wl = [new THREE.TorusGeometry(0.205, 0.017, 6, 24).scale(1, 1.32, 1).translate(0, 0.88, -0.21), cyl(0.015, 0.015, 0.45, 5).translate(-0.17, 0.66, -0.2), cyl(0.015, 0.015, 0.45, 5).translate(0.17, 0.66, -0.2)];
  [-1, 1].forEach(a => [-1, 1].forEach(b => wl.push(cyl(0.022, 0.014, 0.44, 5).translate(a * 0.19, 0.22, b * 0.18))));
  const gChairWood = merge(wl);
  const gCloth = new THREE.BoxGeometry(1.08, 0.56, 1.62).translate(0, 0.47, 0), gTop = new THREE.BoxGeometry(1.14, 0.04, 1.68).translate(0, 0.77, 0);
  const pl = [], gl = [];
  [-1, 1].forEach(a => [-1, 1].forEach(b => { pl.push(cyl(0.13, 0.11, 0.015, 12).translate(a * 0.3, 0.797, b * 0.55)); gl.push(cyl(0.04, 0.016, 0.15, 8).translate(a * 0.14, 0.87, b * 0.3)); }));
  const gPlates = merge(pl), gGlass = merge(gl);
  const gCrystal = new THREE.OctahedronGeometry(1, 0).scale(0.028, 0.09, 0.028), gRing = new THREE.TorusGeometry(1, 0.012, 6, 40), gBulb = new THREE.SphereGeometry(0.05, 6, 5), gChain = cyl(0.012, 0.012, 1, 5);
  const mCrystal = new THREE.MeshBasicMaterial({ color: 0xd9f3ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }), mGold = new THREE.MeshBasicMaterial({ color: 0xd9c27a }), mBulb = new THREE.MeshBasicMaterial({ color: 0xfff0c8 });
  const mGlow = new THREE.PointsMaterial({ map: dotT, color: 0xffd9e8, size: 2.8, sizeAttenuation: true, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending });
  const sparkA = new THREE.PointsMaterial({ map: starT, color: 0xffe6fa, size: 0.2, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending });
  const sparkB = sparkA.clone();
  const mSpill = new THREE.MeshBasicMaterial({ map: spillT, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const mWhite = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide, fog: false }), mLeaf = new THREE.MeshBasicMaterial({ color: 0x3b7567, side: THREE.DoubleSide }),
    mLeaf2 = new THREE.MeshBasicMaterial({ color: 0x2a5248, side: THREE.DoubleSide }), mBrass = new THREE.MeshBasicMaterial({ color: 0xd8bd72 }), mReveal = new THREE.MeshBasicMaterial({ color: 0x5a9e89, side: THREE.DoubleSide }), mHit = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
  const mMould = new THREE.MeshLambertMaterial({ color: 0xbfe0d0 }), arcs = [];
  [[-0.5, 0.1], [-0.36, 0.035], [0.36, 0.035], [0.5, 0.1]].forEach(([dz, r]) => {
    const pts3 = []; for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI; pts3.push(new THREE.Vector3(Math.cos(a) * (HX - 0.1), WALL + Math.sin(a) * (RISE - 0.1), dz)); }
    arcs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts3), 40, r, 6, false));
    [-1, 1].forEach(side => arcs.push(new THREE.CylinderGeometry(r, r, WALL, 6).translate(side * (HX - 0.1), WALL / 2, dz))); });
  const gMould = merge(arcs);
  // positions à instancier
  const tmp = new THREE.Object3D(), mats = a => { tmp.updateMatrix(); a.push(tmp.matrix.clone()); };
  const mTable = [], mChair = [], mCry = [], mRing = [], mBulbs = [], mChain = [], glowPos = [], ribM = [], sparkPos = [[], []];
  for (let k = 0; k < NB; k++) {
    const zc = -(k + 0.5) * B, y0 = 4.35;
    tmp.rotation.set(0, 0, 0); tmp.scale.set(1, 1, 1); 
    TZ.forEach(tz => { tmp.rotation.set(0, 0, 0); tmp.scale.set(1, 1, 1.25); tmp.position.set(TX, 0, zc + tz); mats(mTable); tmp.scale.set(1, 1, 1);
      CH.forEach(c => { tmp.position.set(c[0], 0, zc + tz + c[1]); tmp.rotation.set(0, c[2], 0); mats(mChair); }); }); tmp.rotation.set(0, 0, 0);
    const CX = -0.6;
    [[0.95, 0, 90, 0.34], [0.7, -0.4, 70, 0.32], [0.45, -0.75, 46, 0.28], [0.22, -1.05, 26, 0.22], [0.5, 0.45, 40, 0.24]].forEach(t => { const r = t[0], dy = t[1], n = t[2], len = t[3];
      tmp.position.set(CX + 0, y0 + dy, zc); tmp.rotation.set(Math.PI / 2, 0, 0); tmp.scale.setScalar(r); mats(mRing);
      tmp.rotation.set(0, 0, 0);
      for (let i = 0; i < n; i++) { const a = i / n * 6.283 + k * 0.37; tmp.position.set(CX + Math.cos(a) * r, y0 + dy - len / 2 - 0.02, zc + Math.sin(a) * r); tmp.scale.set(1, len / 0.18, 1); mats(mCry); } });
    tmp.position.set(CX + 0, y0 - 1.0, zc); tmp.scale.set(2.2, 3.2, 2.2); mats(mCry);
    for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; tmp.position.set(CX + Math.cos(a) * 0.98, y0 + 0.2, zc + Math.sin(a) * 0.98); tmp.scale.set(1, 1, 1); mats(mBulbs); tmp.position.y -= 0.12; tmp.scale.set(2.2, 0.22, 2.2); mats(mChain); }
    tmp.position.set(CX + 0, y0 + 0.875, zc); tmp.scale.set(1, 1.75, 1); mats(mChain);
    glowPos.push(-0.6, y0 - 0.2, zc);
    tmp.position.set(0, 0, -k * B); tmp.scale.set(1, 1, 1); mats(ribM);
    for (let i = 0; i < 90; i++) { const f = 0.08 + rn() * 0.84, ph = f * Math.PI; sparkPos[i & 1].push(Math.cos(ph) * (HX - 0.08), WALL + Math.sin(ph) * (RISE - 0.08), -k * B + (rn() - 0.5) * 0.85); }
    for (let i = 0; i < 110; i++) sparkPos[i & 1].push(-HX + 0.04, 1.1 + rn() * 2.5, -k * B - (rn() < 0.5 ? rn() * 0.7 : B - rn() * 0.7));
  }
  const inst = (geo, mt, list) => { const m = new THREE.InstancedMesh(geo, mt, list.length); list.forEach((x, i) => m.setMatrixAt(i, x)); m.frustumCulled = false; return m; };
  const pts = (arr, mt) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); const o = new THREE.Points(g, mt); o.frustumCulled = false; return o; };
  const door = { asked: false, k: 0 }, leaves = [], hits = [];
  function segment(oz) {
    const gp = new THREE.Group(); gp.position.z = oz; sc.add(gp);
    const add = (geo, mt) => { const o = new THREE.Mesh(geo, mt); o.frustumCulled = false; gp.add(o); return o; };
    add(gFloor, mFloor); add(gVault, mVault); add(gWL, mL); add(gWR0, mR); add(gWRD, mD); add(gWR2, mR);
    gp.add(inst(gRib, mRib, ribM), inst(gMould, mMould, ribM));
    gp.add(inst(gCloth, cloth, mTable), inst(gTop, topM, mTable), inst(gPlates, plateM, mTable), inst(gGlass, glassM, mTable), inst(gChairPink, pink, mChair), inst(gChairWood, wood, mChair));
    gp.add(inst(gCrystal, mCrystal, mCry), inst(gRing, mGold, mRing), inst(gBulb, mBulb, mBulbs), inst(gChain, mGold, mChain), pts(glowPos, mGlow), pts(sparkPos[0], sparkA), pts(sparkPos[1], sparkB));
    // la porte, dans le mur de droite, travée n°1
    const pv = new THREE.Group(); pv.position.set(HX, 0, DZ - DW / 2); gp.add(pv); leaves.push(pv);
    const sp0 = DH - DW / 2, sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(DW, 0); sh.lineTo(DW, sp0); sh.absarc(DW / 2, sp0, DW / 2, 0, Math.PI, false); sh.lineTo(0, 0);
    const lg = new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: false, curveSegments: 14 }); lg.rotateY(-Math.PI / 2);
    pv.add(new THREE.Mesh(lg, mLeaf));
    [[0.3, 1.05], [1.15, 1.85]].forEach(r => pv.add(new THREE.Mesh(quad([-0.075, r[0], 0.22], [-0.075, r[0], DW - 0.22], [-0.075, r[1], DW - 0.22], [-0.075, r[1], 0.22], 1, 1), mLeaf2)));
    const hd = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.24), mBrass); hd.position.set(-0.1, 1.05, DW - 0.2); pv.add(hd);
    const rv = new THREE.CylinderGeometry(DW / 2, DW / 2, 0.4, 18, 1, true, 0, Math.PI); rv.rotateZ(Math.PI / 2); const ra = new THREE.Mesh(rv, mReveal); ra.position.set(HX + 0.2, sp0, DZ); gp.add(ra);
    [-1, 1].forEach(s => { const j = new THREE.Mesh(new THREE.BoxGeometry(0.4, sp0, 0.05), mReveal); j.position.set(HX + 0.2, sp0 / 2, DZ + s * DW / 2); gp.add(j); });
    const wr = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.4, 3.6), mWhite); wr.position.set(HX + 1.41, 1.7, DZ); gp.add(wr);
    const spill = new THREE.Mesh(quad([HX, 0.025, DZ - DW / 2], [HX - 3.6, 0.025, DZ - 1.7], [HX - 3.6, 0.025, DZ + 1.7], [HX, 0.025, DZ + DW / 2], 1, 1), mSpill); spill.frustumCulled = false; gp.add(spill);
    const hit = new THREE.Mesh(quad([HX - 0.03, 0, DZ + DW / 2], [HX - 0.03, 0, DZ - DW / 2], [HX - 0.03, DH + 0.5, DZ - DW / 2], [HX - 0.03, DH + 0.5, DZ + DW / 2], 1, 1), mHit); gp.add(hit); hits.push(hit);
  }
  [-L, 0, L].forEach(segment);
  sc.add(new THREE.AmbientLight(0xa4dccb, 1.0)); const key = new THREE.PointLight(0xffd0e4, 0.9, 16, 1.2); sc.add(key);
  const top = new THREE.DirectionalLight(0xffeedd, 0.35); top.position.set(-0.3, 1, 0.2); sc.add(top);
  // neige marine
  const SN = 380, sn = new Float32Array(SN * 3); for (let i = 0; i < SN * 3; i += 3) { sn[i] = (rn() - 0.5) * 18; sn[i + 1] = rn() * 5; sn[i + 2] = (rn() - 0.5) * 32; }
  const snow = pts(sn, new THREE.PointsMaterial({ map: dotT, color: 0xbfe6dc, size: 0.05, transparent: true, opacity: 0.55, depthWrite: false })); sc.add(snow);
  let t = 0; const rc = new THREE.Raycaster();
  const apply = () => { const e = ss(door.k, 0, 1); leaves.forEach(p => { p.rotation.y = 1.75 * e; }); mSpill.opacity = 0.9 * e; };
  return {
    scene: sc, fog: FOG, L,
    reset() { door.asked = false; door.k = 0; apply(); },
    getSave() { return { asked: !!door.asked, k: door.k }; },                                   // la porte du restaurant : cliquée / ouverte à quel point
    setSave(d) { if (!d) return; door.asked = !!d.asked; door.k = Math.max(0, Math.min(1, +d.k || 0)); apply(); },
    collide(p) {
      const zl = ((p.z - DZ + L / 2) % L + L) % L - L / 2, inDoor = door.k > 0.85 && Math.abs(zl) < DW / 2 - 0.22;
      let x = clamp(p.x, -HX + 0.45, inDoor ? HX + 1.9 : HX - 0.45), z = p.z;
      const kb = Math.floor(-z / B);
      for (let k = kb - 1; k <= kb + 1; k++) TZ.forEach(tz => { const zc = -(k + 0.5) * B + tz, dx = x - TX, dz = z - zc, hx = 0.97, hz = 1.2;
        if (Math.abs(dx) < hx && Math.abs(dz) < hz) { if (hx - Math.abs(dx) < hz - Math.abs(dz)) x = TX + (dx < 0 ? -hx : hx); else z = zc + (dz < 0 ? -hz : hz); }
        CH.forEach(c => { const ex = x - c[0], ez = z - (zc + c[1]), d = Math.hypot(ex, ez); if (d < 0.5 && d > 1e-4) { x = c[0] + ex / d * 0.5; z = zc + c[1] + ez / d * 0.5; } }); });
      p.x = x; p.z = z;
    },
    update(dt, p, cp) {
      t += dt;
      if (p.z < -L) p.z += L; else if (p.z > 0) p.z -= L;
      if (door.asked && door.k < 1) { door.k = Math.min(1, door.k + dt / 1.2); apply(); }
      mCrystal.opacity = 0.72 + 0.16 * Math.sin(t * 2.3); sparkA.opacity = 0.55 + 0.4 * Math.sin(t * 3.1); sparkB.opacity = 0.55 + 0.4 * Math.sin(t * 2.2 + 2);
      key.position.copy(cp);
      const a = snow.geometry.attributes.position, arr = a.array;
      for (let i = 0; i < SN; i++) { const j = i * 3; arr[j + 1] -= dt * (0.03 + 0.03 * ((i * 7) % 5) / 5); arr[j] += Math.sin(t * 0.5 + i) * dt * 0.02;
        if (arr[j + 1] < 0) arr[j + 1] += 5; if (arr[j] - cp.x > 9) arr[j] -= 18; else if (arr[j] - cp.x < -9) arr[j] += 18; if (arr[j + 2] - cp.z > 16) arr[j + 2] -= 32; else if (arr[j + 2] - cp.z < -16) arr[j + 2] += 32; }
      a.needsUpdate = true;
      let white = 0, exit = false;
      const zl = ((p.z - DZ + L / 2) % L + L) % L - L / 2;
      if (door.k > 0.85) exit = true;
      return { exit, white };
    },
    click(ray) { if (door.asked) return false; sc.updateMatrixWorld(true); rc.ray.copy(ray); rc.far = 7; const h = rc.intersectObjects(hits, false); if (h.length) { door.asked = true; return true; } return false; }
  };
}

// ═══════════════════════════════════════════════════════════════════════════════════════
// ═══ LA CHAMBRE VIDE (la FIN du dreamcore) ═══
// Après le tunnel : une chambre vide. Une longue table au milieu, des chaises tout autour, et sur les murs des tableaux féeriques
// (peints en code par PAINT, plus haut : aucun fichier image). Une petite lumière flotte au-dessus de la table.
// Sur la table : un omnichord qui invente ses morceaux au hasard (clic = un nouveau). Au fond : une porte. On clique dessus, elle s'ouvre sur du blanc ; on la traverse et le rêve se termine.
// Même mécanique que les autres mondes (restaurant, neige, asile) : scene, fog, reset, collide, update, click, getSave/setSave.
// ═══════════════════════════════════════════════════════════════════════════════════════
const ROOM_VIGNETTE = 'radial-gradient(ellipse at center,rgba(30,12,60,0) 45%,rgba(14,6,34,.55) 100%)';
function buildRoom() {
  const sc = new THREE.Scene(), FOG = 0x1c1430;
  sc.fog = new THREE.FogExp2(FOG, 0.03);
  const RW = 10, RD = 13, RH = 3.8, XL = -RW / 2, XR = RW / 2, ZB = -RD, DW = 1.7, DH = 2.7, TZ = -6.4;   // la porte est au fond (z = -13) ; tu arrives côté z = 0
  let sd = 77; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const TAU = Math.PI * 2, T = 2.56;                                        // une répétition du papier peint = 2,56 m
  const Lm = (c, o) => new THREE.MeshLambertMaterial(Object.assign({ color: c }, o || {}));
  const quad = (p0, p1, p2, p3, uv) => { const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([].concat(p0, p1, p2, p3), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return g; };

  // ── textures ──
  const wallT = canvasTex(512, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#b3acd8'); gr.addColorStop(1, '#d6cbe6'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 36; i++) puff(g, rn() * w, rn() * h * .68, 30 + rn() * 70, .07, rn() < .5 ? '255,255,255' : '120,100,175');
    g.fillStyle = 'rgba(214,180,110,.6)'; for (let i = 0; i < 26; i++) { const x = rn() * w, y = rn() * h * .66, r = 2 + rn() * 3; g.fillRect(x - r, y - .6, r * 2, 1.2); g.fillRect(x - .6, y - r, 1.2, r * 2); }
    const wy = h * .7; g.fillStyle = '#4b3668'; g.fillRect(0, wy, w, h - wy);                                   // le lambris
    g.strokeStyle = 'rgba(216,183,122,.9)'; g.lineWidth = 3; for (let i = 0; i < 2; i++) g.strokeRect(i * 256 + 26, wy + 22, 204, h - wy - 44);
    g.fillStyle = '#d8b77a'; g.fillRect(0, wy - 6, w, 9);
  }, [1, 1]);
  const floorT = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#6a4636'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) { g.fillStyle = 'hsl(' + (16 + rn() * 10) + ',' + (30 + rn() * 12) + '%,' + (23 + rn() * 9) + '%)'; g.fillRect(i * 64, 0, 64, h); g.fillStyle = 'rgba(20,8,4,.55)'; g.fillRect(i * 64, 0, 2, h); g.fillRect(i * 64, rn() * h, 64, 2); }
    for (let i = 0; i < 90; i++) { g.strokeStyle = 'rgba(255,220,180,' + (.03 + rn() * .05) + ')'; g.lineWidth = 1; g.beginPath(); const x = rn() * w; g.moveTo(x, 0); g.lineTo(x + (rn() - .5) * 12, h); g.stroke(); }
  }, [1, 1]);
  const woodT = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#51322c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { g.strokeStyle = 'rgba(' + (rn() < .5 ? '255,200,160' : '10,2,2') + ',' + (.04 + rn() * .08) + ')'; g.lineWidth = 1 + rn() * 2; g.beginPath(); g.moveTo(0, rn() * h); g.bezierCurveTo(w * .3, rn() * h, w * .6, rn() * h, w, rn() * h); g.stroke(); }
  }, [1, 1]);
  const doorT = canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = '#efe6f7'; g.fillRect(0, 0, w, h); puff(g, w / 2, h * .25, 44, .3, '255,200,240');
    g.strokeStyle = '#d8b77a'; g.lineWidth = 4; g.strokeRect(14, 14, w - 28, h * .42 - 14); g.strokeRect(14, h * .42 + 14, w - 28, h * .58 - 28);
    g.fillStyle = '#d8b77a'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 7 : 16; g.lineTo(w / 2 + Math.cos(a) * r, h * .25 + Math.sin(a) * r); } g.closePath(); g.fill();
  }, [1, 1]);
  const dotT = canvasTex(32, 32, g => puff(g, 16, 16, 16, 1), [1, 1]);
  const haloT = canvasTex(128, 128, g => puff(g, 64, 64, 64, 1), [1, 1]);
  const orbT = canvasTex(128, 128, g => { puff(g, 64, 64, 64, 1, '255,225,170'); puff(g, 64, 64, 22, 1, '255,250,235'); }, [1, 1]);
  const spillT = canvasTex(128, 256, (g, w, h) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = Math.abs(x / (w - 1) * 2 - 1), v = y / (h - 1); g.fillStyle = 'rgba(255,255,255,' + (Math.pow(1 - v, 1.6) * Math.pow(1 - u, 1.4)).toFixed(3) + ')'; g.fillRect(x, y, 1, 1); } }, [1, 1]);

  // ── la pièce : sol, plafond, murs (le mur du fond est percé pour la porte), corniche ──
  const mWall = new THREE.MeshLambertMaterial({ map: wallT, side: THREE.DoubleSide }), mFloor = Lm(0xffffff, { map: floorT }), mCeil = Lm(0xe3dbef, { side: THREE.DoubleSide });
  const mWood = Lm(0xffffff, { map: woodT }), mGold = Lm(0xd9b46c, { emissive: 0x3a2a10 });
  const add = (g, m) => { const o = new THREE.Mesh(g, m); sc.add(o); return o; };
  const wallX = (x0, x1, z, y0, y1) => quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [x0 / T, y0 / RH, x1 / T, y0 / RH, x1 / T, y1 / RH, x0 / T, y1 / RH]);
  const wallZ = (x, z0, z1, y0, y1) => quad([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], [z0 / T, y0 / RH, z1 / T, y0 / RH, z1 / T, y1 / RH, z0 / T, y1 / RH]);
  add(wallX(XL, -DW / 2, ZB, 0, RH), mWall); add(wallX(DW / 2, XR, ZB, 0, RH), mWall); add(wallX(-DW / 2, DW / 2, ZB, DH, RH), mWall);
  add(wallX(XL, XR, 0, 0, RH), mWall); add(wallZ(XL, ZB, 0, 0, RH), mWall); add(wallZ(XR, ZB, 0, 0, RH), mWall);
  add(quad([XL, 0, 0], [XR, 0, 0], [XR, 0, ZB], [XL, 0, ZB], [0, 0, RW / 2, 0, RW / 2, RD / 2, 0, RD / 2]), mFloor);
  add(quad([XL, RH, 0], [XR, RH, 0], [XR, RH, ZB], [XL, RH, ZB], [0, 0, 1, 0, 1, 1, 0, 1]), mCeil);
  [[RW, .12, .14, 0, RH - .06, -.07], [RW, .12, .14, 0, RH - .06, ZB + .07]].forEach(c => { const m = add(new THREE.BoxGeometry(c[0], c[1], c[2]), mGold); m.position.set(c[3], c[4], c[5]); });
  [XL + .07, XR - .07].forEach(x => { const m = add(new THREE.BoxGeometry(.14, .12, RD), mGold); m.position.set(x, RH - .06, ZB / 2); });

  // ── la porte du fond : cadre doré, battant, et derrière, du blanc ──
  [-1, 1].forEach(s => { const j = add(new THREE.BoxGeometry(.12, DH + .1, .16), mGold); j.position.set(s * (DW / 2 + .06), (DH + .1) / 2, ZB + .06); });
  const lin = add(new THREE.BoxGeometry(DW + .24, .14, .16), mGold); lin.position.set(0, DH + .07, ZB + .06);
  const door = { asked: false, k: 0 };
  const pv = new THREE.Group(); pv.position.set(-DW / 2, 0, ZB + .035); sc.add(pv);
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(DW - .04, DH - .05, .06), Lm(0xffffff, { map: doorT })); leaf.position.set(DW / 2, DH / 2 + .01, 0); pv.add(leaf);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(.045, 10, 8), mGold); knob.position.set(DW - .16, 1.05, .06); pv.add(knob);
  const mWhite = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide, fog: false });
  const wr = add(new THREE.BoxGeometry(2.6, 3.2, 3.4), mWhite); wr.position.set(0, 1.6, ZB - 1.68);
  const mSpill = new THREE.MeshBasicMaterial({ map: spillT, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const spill = add(quad([-1.5, .02, ZB], [1.5, .02, ZB], [2.7, .02, ZB + 3.8], [-2.7, .02, ZB + 3.8], [0, 1, 1, 1, 1, 0, 0, 0]), mSpill); spill.frustumCulled = false;
  const hit = new THREE.Mesh(new THREE.PlaneGeometry(DW + .3, DH + .2), new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })); hit.position.set(0, DH / 2, ZB + .08); sc.add(hit);

  // ── la table et les chaises ──
  const top = add(new THREE.BoxGeometry(1.3, .07, 3.1), mWood); top.position.set(0, .78, TZ);
  const apron = add(new THREE.BoxGeometry(1.1, .1, 2.9), mWood); apron.position.set(0, .7, TZ);
  [[-.52, -1.38], [.52, -1.38], [-.52, 1.38], [.52, 1.38]].forEach(l => { const m = add(new THREE.CylinderGeometry(.07, .05, .75, 10), mWood); m.position.set(l[0], .375, TZ + l[1]); });
  const mSeat = Lm(0xb9a2dd), gLeg = new THREE.BoxGeometry(.045, .45, .045), gSeat = new THREE.BoxGeometry(.46, .06, .44), gBase = new THREE.BoxGeometry(.5, .04, .48);
  const bs = new THREE.Shape(); bs.moveTo(-.21, 0); bs.lineTo(.21, 0); bs.lineTo(.21, .36); bs.absarc(0, .36, .21, 0, Math.PI, false); bs.lineTo(-.21, 0);
  const bh = new THREE.Path(); bh.absarc(0, .36, .075, 0, TAU, true); bs.holes.push(bh);                                          // un petit rond découpé dans le dossier
  const gBack = new THREE.ExtrudeGeometry(bs, { depth: .035, bevelEnabled: false, curveSegments: 12 });
  const chairs = [];
  const chair = (x, z, ry) => {
    const c = new THREE.Group();
    const seat = new THREE.Mesh(gSeat, mSeat); seat.position.y = .47; c.add(seat);
    const base = new THREE.Mesh(gBase, mWood); base.position.y = .43; c.add(base);
    [[-.2, -.19], [.2, -.19], [-.2, .19], [.2, .19]].forEach(p => { const l = new THREE.Mesh(gLeg, mWood); l.position.set(p[0], .225, p[1]); c.add(l); });
    const back = new THREE.Mesh(gBack, mWood); back.position.set(0, .5, -.22); c.add(back);
    c.position.set(x, 0, z); c.rotation.y = ry; sc.add(c); chairs.push([x, z]);
  };
  [-1, 0, 1].forEach(k => { chair(-.98, TZ + k, Math.PI / 2); if (k !== 0) chair(.98, TZ + k, -Math.PI / 2); });
  chair(1.38, TZ + .12, -Math.PI / 2 + .22);                                                                                       // une chaise un peu reculée, comme si quelqu'un venait de se lever
  chair(0, TZ + 1.95, Math.PI); chair(0, TZ - 1.95, 0);

  // ── l'omnichord, posé sur la table : il compose et joue tout seul ; clique dessus : un autre morceau, inventé sur le moment ──
  const omni = createOmnichord();
  const om = new THREE.Group(); om.position.set(0, .815, TZ + .45); sc.add(om);
  const oBody = new THREE.Mesh(new THREE.BoxGeometry(.54, .04, .28), Lm(0xf4ecf8)); oBody.position.y = .02; om.add(oBody);
  const oTrim = new THREE.Mesh(new THREE.BoxGeometry(.56, .012, .30), Lm(0xb59be0)); oTrim.position.y = .006; om.add(oTrim);
  const oPlate = new THREE.Mesh(new THREE.BoxGeometry(.40, .006, .075), Lm(0x24224e)); oPlate.position.set(0, .043, .085); om.add(oPlate);
  const segM = [], btnM = [];
  for (let i = 0; i < 14; i++) { const m = new THREE.MeshLambertMaterial({ color: 0x5a5fa8, emissive: 0x000000 }); const sg = new THREE.Mesh(new THREE.BoxGeometry(.021, .006, .05), m); sg.position.set(-.182 + i * .028, .048, .085); om.add(sg); segM.push(m); }   // la bande : 14 zones qui s'allument
  for (let i = 0; i < 12; i++) { const m = new THREE.MeshLambertMaterial({ color: i % 2 ? 0xf2d9a6 : 0xe9b8d8, emissive: 0x000000 }); const b = new THREE.Mesh(new THREE.BoxGeometry(.036, .012, .036), m); b.position.set(-.2 + (i % 6) * .048, .046, -.085 + Math.floor(i / 6) * .052); om.add(b); btnM.push(m); }   // 12 boutons d'accords
  const gm = Lm(0x6c5a8c); for (let i = 0; i < 9; i++) { const d = new THREE.Mesh(new THREE.CylinderGeometry(.007, .007, .004, 8), gm); d.position.set(.124 + (i % 3) * .026, .042, -.09 + Math.floor(i / 3) * .026); om.add(d); }   // la grille du haut-parleur
  const hitOm = new THREE.Mesh(new THREE.BoxGeometry(.6, .12, .34), new THREE.MeshBasicMaterial({ visible: false })); hitOm.position.set(0, .865, TZ + .45); sc.add(hitOm);

  // ── les tableaux ──
  const HALO = { lanterneChaude: 0xffb88a, fleurRose: 0xff9fd8, foretBleue: 0x7fe8ff, lac: 0xb8c8ff, nuages: 0xa8b8ff, papillons: 0xffc0e8, ronde: 0xffe0a0, foretRose: 0xff9ad8, lanterneBleue: 0x9ae0ff, fleurBleue: 0x9ac4ff };
  const SPEC = [   // [mur : B fond, F devant (derrière toi), L gauche, R droite ; position le long du mur ; largeur ; hauteur ; scène ; palette ; graine]
    ['B', -2.95, 1.7, 2.1, 'lanternes', 'lanterneChaude', 11], ['B', 2.95, 1.7, 2.1, 'fleur', 'fleurRose', 12],
    ['L', -3.2, 1.5, 1.9, 'foret', 'foretBleue', 13], ['L', -6.5, 2.5, 1.6, 'lac', 'lac', 14], ['L', -9.8, 1.5, 1.9, 'nuages', 'nuages', 15],
    ['R', -3.2, 1.5, 1.9, 'papillons', 'papillons', 16], ['R', -6.5, 2.5, 1.6, 'ronde', 'ronde', 17], ['R', -9.8, 1.5, 1.9, 'foret', 'foretRose', 18],
    ['F', -2.6, 1.3, 1.7, 'lanternes', 'lanterneBleue', 19], ['F', 2.6, 1.3, 1.7, 'fleur', 'fleurBleue', 20]
  ];
  const halos = [], backM = Lm(0x2a1a14);
  SPEC.forEach(s => {
    const wall = s[0], at = s[1], w = s[2], h = s[3], y = 1.9;
    const tex = new THREE.CanvasTexture(PAINT.make(s[4], s[5], Math.round(w * 280), Math.round(h * 280), s[6])); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const gp = new THREE.Group();
    if (wall === 'B') gp.position.set(at, y, ZB); else if (wall === 'F') { gp.position.set(at, y, 0); gp.rotation.y = Math.PI; }
    else if (wall === 'L') { gp.position.set(XL, y, at); gp.rotation.y = Math.PI / 2; } else { gp.position.set(XR, y, at); gp.rotation.y = -Math.PI / 2; }
    const back = new THREE.Mesh(new THREE.BoxGeometry(w + .04, h + .04, .05), backM); back.position.z = .025; gp.add(back);
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex })); pic.position.z = .052; gp.add(pic);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.9, h * 1.6), new THREE.MeshBasicMaterial({ map: haloT, color: HALO[s[5]], transparent: true, opacity: .28, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    halo.position.z = .004; gp.add(halo); halos.push(halo); sc.add(gp);
  });

  // ── lumières : une petite lueur flotte au-dessus de la table ; la porte éclaire quand elle s'ouvre ──
  sc.add(new THREE.AmbientLight(0xb9a8e0, .85));
  const key = new THREE.PointLight(0xffd9a8, 1.15, 18, 1.2); sc.add(key);
  const dl = new THREE.PointLight(0xcfe0ff, 0, 7, 1.5); dl.position.set(0, 1.8, ZB + 1); sc.add(dl);
  const orb = new THREE.Sprite(new THREE.SpriteMaterial({ map: orbT, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); orb.scale.set(1.3, 1.3, 1); sc.add(orb);
  const NP = 170, pa = new Float32Array(NP * 3); for (let i = 0; i < NP * 3; i += 3) { pa[i] = XL + rn() * RW; pa[i + 1] = .2 + rn() * (RH - .4); pa[i + 2] = ZB + rn() * RD; }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pa, 3));
  const dust = new THREE.Points(dg, new THREE.PointsMaterial({ map: dotT, color: 0xfff0d8, size: .07, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending })); dust.frustumCulled = false; sc.add(dust);

  let t = 0, fade = 0; const rc = new THREE.Raycaster();
  const apply = () => { const e = ss(door.k, 0, 1); pv.rotation.y = 1.75 * e; mSpill.opacity = .85 * e; dl.intensity = .9 * e; };
  orb.position.set(0, 2.4, TZ); key.position.copy(orb.position); apply();
  return {
    scene: sc, fog: FOG, isRoom: true,
    reset() { door.asked = false; door.k = 0; t = 0; fade = 0; apply(); omni.start(); },
    silence() { omni.stop(); },
    getSave() { return { asked: !!door.asked, k: door.k }; },                                       // la porte : cliquée / ouverte à quel point
    setSave(d) { t = 3; if (!d) return; door.asked = !!d.asked; door.k = Math.max(0, Math.min(1, +d.k || 0)); apply(); },   // (t = 3 : on reprend, pas de fondu d'arrivée)
    collide(p) {
      let x = clamp(p.x, XL + .45, XR - .45), z = p.z;
      const gate = door.k > .85 && Math.abs(x) < DW / 2 - .2;
      if (z < ZB + .45) { if (gate || z < ZB) { x = clamp(x, -(DW / 2 - .25), DW / 2 - .25); z = Math.max(z, ZB - 2.7); } else z = ZB + .45; }
      z = Math.min(z, -.45);
      const dx = x, dz = z - TZ, hx = 1.0, hz = 1.9;                                                // la table (et les chaises qui la longent)
      if (Math.abs(dx) < hx && Math.abs(dz) < hz) { if (hx - Math.abs(dx) < hz - Math.abs(dz)) x = dx < 0 ? -hx : hx; else z = TZ + (dz < 0 ? -hz : hz); }
      chairs.forEach(c => { const ex = x - c[0], ez = z - c[1], d = Math.hypot(ex, ez); if (d < .5 && d > 1e-4) { x = c[0] + ex / d * .5; z = c[1] + ez / d * .5; } });
      p.x = x; p.z = z;
    },
    update(dt, p, cp) {
      t += dt;
      if (door.asked && door.k < 1) { door.k = Math.min(1, door.k + dt / 1.4); apply(); }
      orb.position.y = 2.4 + Math.sin(t * .8) * .08; key.position.copy(orb.position); key.intensity = 1.15 + .08 * Math.sin(t * 1.7);
      halos.forEach((m, i) => { m.material.opacity = .26 + .08 * Math.sin(t * .9 + i * 1.3); });
      const arr = dg.attributes.position.array;
      for (let i = 0; i < NP; i++) { const j = i * 3; arr[j + 1] += dt * (.02 + .03 * ((i * 7) % 5) / 5); arr[j] += Math.sin(t * .4 + i) * dt * .03; if (arr[j + 1] > RH - .1) arr[j + 1] = .2; }
      dg.attributes.position.needsUpdate = true;
      const lv = omni.update(dt, 1 - ss(Math.hypot(p.x - om.position.x, p.z - om.position.z), 1.5, 9));   // l'omnichord joue ; plus tu t'approches, plus on l'entend
      for (let i = 0; i < 14; i++) segM[i].emissive.setRGB(lv.strip[i], lv.strip[i] * .75, lv.strip[i] * .95);
      for (let i = 0; i < 12; i++) btnM[i].emissive.setRGB(lv.btn[i] * .95, lv.btn[i] * .8, lv.btn[i] * .3);
      if (door.k >= 1 && p.z < ZB + .2) fade = Math.min(1, fade + dt / 1.7);                           // on est dans le blanc : il monte, puis c'est la fin
      return { exit: fade >= 1, white: Math.max(fade, 1 - ss(t, 0, 2.6)) };                         // (blanc au début : on arrive depuis la porte du tunnel)
    },
    click(ray) { sc.updateMatrixWorld(true); rc.ray.copy(ray); rc.far = 12; if (rc.intersectObject(hitOm, false).length) { omni.next(); return true; }   // l'omnichord : morceau suivant
      return false; }   // la porte du fond reste fermée : la chambre vide n'a pas de fin, on y reste
  };
}

function enterRoom(resume) {                  // après le tunnel : la chambre vide
  notePlace('chambreVide');
  hideAsileLeftovers();
  hallApi = roomApi || (roomApi = buildRoom());
  where = 'hall'; hallApi.reset(); dvEl.style.background = ROOM_VIGNETTE;
  seq = resume ? null : { n: 'hallIn', t: 0 };
  if (!resume) Object.assign(P, { x: 0, y: 0, z: -1.3, vy: 0, yaw: 0, pitch: 0.02, bob: 0, mv: 0 });
  const f = MUSIC.chambreVide;
  if (f) { try { music.src = encodeURI(f); music.currentTime = 0; music.volume = 0; music.play().catch(function() {}); fadeMusic(1, 2500); } catch (e) { /* tant pis */ } }
  else fadeMusic(0, 2500);
}
// ───────────── entrée / sortie ─────────────
function fadeMusic(to, ms) {
    clearInterval(musicTimer);
    const A = window.IllusionAudio;
    const tgt = to ? (A ? A.getVolume() : 0.7) : 0;
    const v0 = music.volume, t0 = performance.now();
    musicTimer = setInterval(function() {
        const k = Math.min((performance.now() - t0) / ms, 1);
        music.volume = Math.max(0, Math.min(1, v0 + (tgt - v0) * k));
        if (k >= 1) clearInterval(musicTimer);
    }, 50);
}

function wake() {
    
    if (!active || waking) return;
    stopRoomAudio(); waking = true; stopDreamSave(); clearDreamSave();      // réveil voulu : le dreamcore est fini, plus rien à reprendre
    cover.style.transition = 'opacity 1.6s ease';
    cover.style.background = '#000';
    cover.style.opacity = '1';
    fadeMusic(0, 1600);
    setTimeout(function() {
        clearInterval(musicTimer);
        music.pause();
        if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
        setActive(false);
        ui.style.display = 'none';
        for (const k in keys) keys[k] = 0;
        jv.x = jv.y = lv.x = lv.y = 0;
        if (window.IllusionAudio) window.IllusionAudio.applySettings();
        const cb = onWakeCb; onWakeCb = null;
        if (cb) cb();
    }, 1700);
}

function start(cb, saved, opts) {
    if (active) return;
    onWakeCb = cb; waking = false;
    const sp = saved && saved.place;
    Object.assign(P, { x: 0, y: 0, z: -0.4, vy: 0, yaw: 0, pitch: .02, bob: 0, mv: 0 });   // sortie du train : le bout du tunnel
    jump = 0; seq = null; dvEl.style.background = '';
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.z)) {
        P.x = saved.x; P.z = saved.z;
        P.yaw = Number.isFinite(saved.yaw) ? saved.yaw : 0;
        P.pitch = Number.isFinite(saved.pitch) ? saved.pitch : .02;
        P.y = Number.isFinite(saved.y) ? saved.y : 0; P.vy = Number.isFinite(saved.vy) ? saved.vy : 0;   // même hauteur, même saut en cours
    }
    for (const k in keys) keys[k] = 0;
    jv.x = jv.y = lv.x = lv.y = 0;
    setActive(true);
    ui.style.display = 'block';
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* rien */ }
    cover.style.transition = 'none';
    cover.style.background = (opts && opts.white) ? '#fff' : '#000';
    cover.style.opacity = '1';
    rs();
    last = performance.now();
    requestAnimationFrame(loop);
    if (window.IllusionAudio) window.IllusionAudio.applySettings();
    music.src = encodeURI(MUSIC.rest);   // (le lieu d'arrivée remet sa propre musique juste après)
    music.currentTime = 0;
    music.volume = 0;
    // Au rechargement de la page le navigateur peut bloquer le son : on le relance au premier geste
    music.play().catch(function() {
        const again = function() {
            ['pointerdown', 'keydown', 'touchstart'].forEach(function(n) { removeEventListener(n, again, true); });
            if (active && !waking) music.play().catch(function() {});
        };
        ['pointerdown', 'keydown', 'touchstart'].forEach(function(n) { addEventListener(n, again, true); });
    });
    fadeMusic(1, 3000);
    stopDreamSave(); saveTimer = setInterval(saveDreamNow, 1000);
    if (sp === 'room') { enterRoom(true); if (hallApi.setSave) hallApi.setSave(saved.hallSave); }
    else if (sp === 'hall') { enterHall(true); if (saved.hallSave && hallApi.setSave) hallApi.setSave(saved.hallSave); }
    else enterHall(false);   // sortie du train (ou ancienne sauvegarde sans lieu) : on arrive dans le tunnel
    // Les yeux s'ouvrent dans le rêve (les paupières de bedroom.js sont encore fermées dessous)
    requestAnimationFrame(function() { requestAnimationFrame(function() {   // (asile : le voile reste fermé tant qu'il charge, pas d'arbre entrevu)
        cover.style.transition = (opts && opts.quick) ? 'none' : 'opacity 3s ease';
        cover.style.opacity = '0';
    }); });
}

// sortie immédiate (RESET POSITION, retour à la maison) : pas de fondu, pas de callback
function leave() {
    hideAsileLeftovers();
    if (!active) return;
    stopDreamSave();
    waking = false; onWakeCb = null;
    clearInterval(musicTimer); music.pause();
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* rien */ }
    if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
    setActive(false);
    ui.style.display = 'none';
    for (const k in keys) keys[k] = 0;
    jv.x = jv.y = lv.x = lv.y = 0;
    if (window.IllusionAudio) window.IllusionAudio.applySettings();
}

function getState() {
    const r = function(v) { return +v.toFixed(3); };
    return { asile: where === 'hall' && hallApi.isAsile && hallApi.getSave ? hallApi.getSave() : undefined, hallSave: (where === 'hall' && !hallApi.isAsile && hallApi.getSave) ? hallApi.getSave() : undefined, y: r(P.y), vy: r(P.vy), x: r(P.x), z: r(P.z), yaw: r(P.yaw), pitch: r(P.pitch), t: 0, place: where === 'hall' && hallApi.isAsile ? 'asile' : where === 'hall' && hallApi.isOut ? 'out' : where === 'hall' && hallApi.isRoom ? 'room' : 'hall' };
}

function warp(place) {                    // raccourci de test : IllusionDream.warp('asile') | 'neige' | 'restaurant' | 'chambre'
    if (!active) return;
    seq = null; waking = false; cover.style.transition = 'none'; cover.style.opacity = '0';
    if (place === 'restaurant' || place === 'hall') enterHall(false);
    else if (place === 'chambre' || place === 'room' || place === 'vide') enterRoom(false);
}
return { start: start, wake: wake, leave: leave, getState: getState, warp: warp, isWaking: function() { return waking; } };
}

window.IllusionDream = {
    active: false,
    // saved (facultatif) : { x, z, yaw, pitch, t } pour reprendre le rêve là où on l'avait laissé
    enter: function(onWake, saved, opts) {
        if (!bedApi) bedApi = buildBedroom();
        bedApi.start(onWake, saved, opts);
    },
    // Réveil volontaire (fondu au noir, puis callbackReveil) : il n'y a plus de bouton, c'est le jeu qui décide quand
    exit: function() { if (bedApi) bedApi.wake(); },
    // Sortie immédiate, sans callback
    leave: function() { if (bedApi) bedApi.leave(); },
    // Raccourci de test, dans la console (F12) pendant le rêve : IllusionDream.warp('asile')  (ou 'neige', 'restaurant')
    warp: function(p) { if (bedApi) bedApi.warp(p); },
    // Oublier la sauvegarde (le prochain dreamcore repartira du début)
    resetSave: function() { try { localStorage.removeItem('dreamcore.save'); localStorage.removeItem('dreamcore.last'); localStorage.removeItem('dreamcore.hill'); } catch (e) { /* rien */ } },
    // État à sauvegarder pendant qu'on rêve (null sinon, ou pendant le réveil)
    getState: function() {
        return (bedApi && this.active && !bedApi.isWaking()) ? bedApi.getState() : null;
    }
};

// Construit les mondes de rêve PENDANT l'écran de chargement, même sans dormir : buildBedroom() lance warmDreams() (neige, Final Stage, restaurant).
if (window.BTLoad && window.BTLoad.active && window.BTLoad.active() && !window.BTLoad.light && !/[?&]nowarm\b/.test(location.search)) {
    try { if (!bedApi) bedApi = buildBedroom(); } catch (e) { console.warn('[dreamcore] préconstruction impossible :', e); }
}
