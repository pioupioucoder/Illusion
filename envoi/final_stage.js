// places/final_stage.js : LE DERNIER DREAMCORE, celui de la yandere (Es). Fichier séparé de dreamcore.js.
// Chargé par dreamcore.js : import { buildAsile, ASILE_VIGNETTE } from './final_stage.js';  (les deux fichiers doivent être dans le MÊME dossier)
// Il ne dépend de rien d'autre que de three et de ce que dreamcore.js lui passe (env) :
//   env = { ui, music, fadeMusic, dvEl, musicUrl, voiceBase? }   (voix et modèle d'Es : voir engine/yandere-core.js)
// buildAsile(env) renvoie un monde avec la même forme que les autres : { scene, fog, isAsile, speed, noJump, frozen, reset, click, collide, update }.
import * as THREE from 'three';
import { createYandere, creerCouteau } from '../engine/yandere-core.js';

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

// ═══════════════════════════════════════════════════════════════════════════════════════
// ═══ L'ASILE ═══
//  1) La chambre blanche : un couteau est posé par terre. Es te regarde par la vitre, sans rien dire.
//     Quand tu t'approches de la porte, elle s'enfuit en courant. Prends le couteau, puis ouvre la porte.
//  2) Derrière : le tunnel puis le LABYRINTHE INFINI. Elle ne sait pas où tu es : elle te cherche, et te poursuit seulement si elle te voit.
//  3) Combat : frappe-la AVANT qu'elle attaque (clic sur elle), ou contre-attaque du côté OPPOSÉ à sa lame
//     (boutons à l'écran, flèches ← →, A/Q/D, ou clic gauche/droit si la souris est capturée).
//     Raté : la lame te coupe, tu tombes et tu te relèves tout seul. 3 touches = elle est vaincue.
//  Elle ne traverse pas les murs et ne disparaît jamais.
// ═══════════════════════════════════════════════════════════════════════════════════════
export const ASILE_VIGNETTE = 'radial-gradient(ellipse at center,rgba(0,0,0,0) 34%,rgba(8,0,2,.66) 100%)';
export function buildAsile(env) {
  const ui = env.ui, music = env.music, fadeMusic = env.fadeMusic, dvEl = env.dvEl;
  const MUSIC = { yandere: env.musicUrl };
  const PI = Math.PI, CS = 3, OZ = -3.1, WH = 3.1, WT = 0.16, CHK = 8, VOICE = true;   // VOICE = false : plus aucune voix, seulement les sous-titres
  const clampv = (v, a, b) => Math.max(a, Math.min(b, v));
  const S = new THREE.Scene(); S.background = new THREE.Color(0x000000); S.fog = new THREE.FogExp2(0x000000, 0.085);
  const FOG_D0 = 0.085;

  // ───────────────────────── le labyrinthe : pur calcul, infini, déterministe ─────────────────────────
  // Cellule (i,j) : centre x = i*CS, z = OZ + j*CS. wallN(i,j) : mur entre (i,j) et (i,j-1) ; wallW(i,j) : mur entre (i-1,j) et (i,j).
  const hh = (i, j, k) => { let h = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(k | 0, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  const solid = (i, j) => i >= -1 && i <= 1 && j >= 1 && j <= 3;                    // le bloc de la grande chambre blanche : plein
  const wallN = (i, j) => { if (solid(i, j) || solid(i, j - 1)) return true; if (i === 0 && j >= -5 && j <= 0) return false; return !(hh(i, j, 1) < 0.5 || hh(i, j, 2) < 0.18); };
  const wallW = (i, j) => { if (solid(i, j) || solid(i - 1, j)) return true; if ((i === 0 || i === 1) && j >= -5 && j <= 0) return true; return !(hh(i - 1, j, 1) >= 0.5 || hh(i - 1, j, 3) < 0.18); };   // x=0, j de -5 à 0 : le mini tunnel droit de 18 m
  const cxOf = i => i * CS, czOf = j => OZ + j * CS;
  const cellOf = (x, z) => [Math.round(x / CS), Math.round((z - OZ) / CS)];
  const kk = (i, j) => (i + 2048) * 4096 + (j + 2048);
  function bfs(si, sj, R, maxN) {                                                    // distances depuis une cellule (largeur d'abord)
    const dist = new Map(), par = new Map(), q = [[si, sj]]; dist.set(kk(si, sj), 0);
    for (let h = 0; h < q.length && q.length < maxN; h++) {
      const i = q[h][0], j = q[h][1], d = dist.get(kk(i, j)), nb = [];
      if (!wallN(i, j)) nb.push([i, j - 1]); if (!wallN(i, j + 1)) nb.push([i, j + 1]); if (!wallW(i, j)) nb.push([i - 1, j]); if (!wallW(i + 1, j)) nb.push([i + 1, j]);
      for (let n = 0; n < nb.length; n++) {
        const a = nb[n][0], b = nb[n][1];
        if (Math.abs(a - si) > R || Math.abs(b - sj) > R || solid(a, b)) continue;
        const key = kk(a, b); if (dist.has(key)) continue;
        dist.set(key, d + 1); par.set(key, [i, j]); q.push([a, b]);
      }
    }
    return { dist, par, q };
  }

  // ───────────────────────── sons synthétisés ─────────────────────────
  let ac = null;
  const audio = () => { try { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) { ac = null; } return ac; };
  const gvol = () => { const A = window.IllusionAudio; return (A && A.getVolume) ? A.getVolume() : 0.7; };
  function tone(f0, f1, dur, type, g0) {
    const a = audio(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain(), t0 = a.currentTime;
    o.type = type; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    g.gain.setValueAtTime(Math.max(0.0002, g0 * gvol()), t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(a.destination); o.start(); o.stop(t0 + dur + 0.03);
  }
  function noise(dur, g0, lp) {
    const a = audio(); if (!a) return;
    const n = Math.floor(a.sampleRate * dur), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = a.createBufferSource(); s.buffer = b;
    const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp;
    const g = a.createGain(); g.gain.value = g0 * gvol();
    s.connect(f); f.connect(g); g.connect(a.destination); s.start();
  }
  const sfx = {
    thud() { tone(90, 30, 0.4, 'sine', 0.9); noise(0.3, 0.55, 420); },
    click() { tone(1800, 600, 0.05, 'square', 0.22); noise(0.05, 0.25, 5000); },
    rattle() { for (let k = 0; k < 4; k++) setTimeout(function() { noise(0.07, 0.35, 1800); tone(260, 180, 0.06, 'square', 0.12); }, k * 85); },
    unlock() { tone(420, 300, 0.09, 'square', 0.2); setTimeout(function() { tone(260, 160, 0.12, 'square', 0.22); noise(0.1, 0.3, 2500); }, 140); },
    sting() { noise(1.0, 0.85, 3200); tone(520, 80, 0.9, 'sawtooth', 0.32); },
    beat(v) { tone(68, 38, 0.13, 'sine', 0.6 * v); }
  };

  // ───────────────────────── Es (modèle 3D + voix) : tout est dans engine/yandere-core.js ─────────────────────────
  const core = createYandere(S, { volume: gvol, voiceBase: env.voiceBase });
  const LINES = core.lines;
  const DEATH = ['death1', 'death2', 'death3', 'death4'], HURT = ['hurt1', 'hurt2'], IDLE = ['idle1', 'idle2', 'idle3', 'idle4', 'idle5'];
  const voiceLen = id => core.voiceLen(id);
  const stopVoice = () => core.stop();
  const speak = id => { if (VOICE) core.say(id); };
  const laugh = () => { if (VOICE) core.laugh(); };

  // ───────────────────────── interface : sous-titres, griffures, écran rouge, compteur ─────────────────────────
  const mk = (css, parent) => { const d = document.createElement('div'); d.style.cssText = css; (parent || ui).appendChild(d); return d; };
  const subEl = mk('position:absolute;left:50%;top:62%;transform:translateX(-50%);width:min(86vw,880px);text-align:center;font:italic 600 clamp(20px,3.1vw,34px)/1.35 Georgia,"Times New Roman",serif;color:#ffe3e8;text-shadow:0 0 14px #ff2a55,0 0 3px #000,0 2px 6px #000;opacity:0;transition:opacity .5s ease;pointer-events:none;z-index:8');
  const hudEl = mk('position:absolute;left:50%;top:14px;transform:translateX(-50%);font:600 13px/1 Georgia,serif;letter-spacing:.18em;text-transform:uppercase;color:#c9788a;text-shadow:0 0 8px #5a0010;opacity:0;transition:opacity 1s ease;pointer-events:none;z-index:8');
  const hintEl = mk('position:absolute;left:50%;bottom:11%;transform:translateX(-50%);font:600 14px/1.3 Georgia,serif;letter-spacing:.08em;color:#d8dadd;text-shadow:0 0 6px #000;opacity:0;transition:opacity .8s ease;pointer-events:none;z-index:8');
  const redEl = mk('position:absolute;inset:0;background:#6d0008;opacity:0;pointer-events:none;z-index:7');
  const flashEl = mk('position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:7');
  const clawC = document.createElement('canvas'); clawC.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:7;display:none'; ui.appendChild(clawC);      // trace de la lame
  let subT = 0, hintT = 0;
  function say(id) {                                                                 // affiche + prononce la réplique, renvoie sa durée (s)
    const len = voiceLen(id); subEl.textContent = LINES[id] || id; subEl.style.opacity = '1'; subT = len + 0.7; speak(id); return len;
  }
  function hint(text, dur) { hintEl.textContent = text; hintEl.style.opacity = '1'; hintT = dur || 5; }

  // ───────────────────────── textures des murs du labyrinthe ─────────────────────────
  // Chaque texture couvre exactement UN pan de mur (2,84 m × 3,1 m), rempli d'inscriptions yandere :
  // elles ne se chevauchent jamais et ne touchent pas le bord, donc pas de texte écrasé ou coupé.
  function rng(seed) { let a = seed >>> 0; return function() { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // Même écriture et mêmes dessins que la chambre « maudite » de floor6.js (interrupteur éteint).
  const COLS = ['#b3001b', '#cf0f22', '#e8202f', '#8f0012', '#5a0009', '#ff3040', '#d4152a'];
  const FONT = '"Segoe Script","Bradley Hand","Brush Script MT","Comic Sans MS",cursive';
  const pick = (r, a) => a[(r() * a.length) | 0];
  function drip(ctx, x, y, size, col, r) {
      const len = size * (0.8 + r() * 3.0);
      const lw = Math.max(3.5, size * (0.045 + r() * 0.05));
      const dx = (r() - 0.5) * lw * 0.6;
      if (CUR) { CUR.list.push({ x: x, y: y, dx: dx, len: len, lw: lw, col: col }); return; }
      ctx.save();
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx, y + len); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + dx, y + len, lw * 0.85, 0, PI * 2); ctx.fill();
      ctx.restore();
  }
  function splat(ctx, x, y, rad, col, r) {
      ctx.save();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(x, y, rad, 0, PI * 2); ctx.fill();
      const n = 6 + ((r() * 8) | 0);
      for (let i = 0; i < n; i++) {
          const a = r() * PI * 2, d = rad * (1.2 + r() * 3.2);
          ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, rad * (0.12 + r() * 0.35), 0, PI * 2); ctx.fill();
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
  function glyph(ctx, ch, w, size, r, mode) {
      ctx.save();
      ctx.translate(0, (r() - 0.5) * size * 0.24);
      ctx.rotate((r() - 0.5) * 0.6);
      ctx.scale(1, 0.85 + r() * 0.55);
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
          if (ch !== ' ' && o.drips && r() < 0.22) drips.push([x + w * (0.2 + r() * 0.6), size * 0.08]);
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
              const t = i / 48 * PI * 2;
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
          ctx.arc(tx, ty, w1 / 2, PI, 0, false);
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
      ctx.beginPath(); ctx.arc(0, 0, s * 0.34, 0, PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, s * 0.17, 0, PI * 2); ctx.fill();
      ctx.lineWidth = s * 0.035;
      for (let i = 0; i < 9; i++) {                 // cils
          const a = -PI * (0.15 + 0.7 * i / 8);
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

  // ── les textes ──
  const MAIN = 'I love you Zephyr';
  const SMALL = ['I love you', 'I love you', 'Zephyr', 'Zephyr', 'I love Zephyr', 'I love you Zephyr', 'You’re mine'];
  const SAYS = [                                                                        // les grandes phrases ; « | » = retour à la ligne
    'You’re mine', 'I won’t let you go|away this time', 'Why didn’t you|choose me?', 'I wanna hate you,|but I can’t stop myself|from loving you',
    'I will make you mine', 'I will eat you alive', 'I will cut these legs|that run away from me', 'My Zephyr, Étoile', 'You belong to me', 'Run, rabbit,|run, rabbit'
  ];
  let CUR = null;                                                                       // coulures du mur en cours de dessin
  const TW = 1024, TH = 1120, NT = 10;                                                  // 10 murs différents ; 1024×1120 ≈ le rapport d'un pan de mur
  function paintWall(g, w, h, r, k) {
    g.fillStyle = '#160809'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 110; i++) puff(g, r() * w, r() * h, 36 + r() * 130, 0.05 + r() * 0.08, r() < 0.55 ? '70,12,18' : '0,0,0');
    for (let i = 0; i < 900; i++) { g.fillStyle = 'rgba(0,0,0,' + (0.15 + r() * 0.25) + ')'; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3); }
    const S = { ctx: g, r: r, gravity: true, placed: [] };
    const C = 8, GW = Math.ceil(w / C), GH = Math.ceil(h / C), used = new Uint8Array(GW * GH);   // cases occupées : rien ne s'écrase
    const reserve = function(bw, bh, tries, ang) {
      const a = ang || 0, c = Math.cos(a), sn = Math.sin(a), M = 14;
      const W2 = (Math.abs(c) * bw + Math.abs(sn) * bh) / 2, H2 = (Math.abs(sn) * bw + Math.abs(c) * bh) / 2;
      if (W2 * 2 > w - 2 * M || H2 * 2 > h - 2 * M) return null;
      for (let t = 0; t < tries; t++) {
        const cx = M + W2 + r() * (w - 2 * M - 2 * W2), cy = M + H2 + r() * (h - 2 * M - 2 * H2), cells = [];
        let ok = true;
        for (let j = Math.floor((cy - H2) / C); ok && j <= Math.floor((cy + H2) / C); j++) for (let i = Math.floor((cx - W2) / C); i <= Math.floor((cx + W2) / C); i++) {
          const dx = (i + 0.5) * C - cx, dy = (j + 0.5) * C - cy;
          if (Math.abs(dx * c + dy * sn) > bw / 2 || Math.abs(dy * c - dx * sn) > bh / 2) continue;
          if (used[j * GW + i]) { ok = false; break; }
          cells.push(j * GW + i);
        }
        if (ok) { cells.forEach(function(n) { used[n] = 1; }); return [cx, cy]; }
      }
      return null;
    };
    const widthOf = function(t, size) { g.font = 'bold ' + size + 'px ' + FONT; return g.measureText(t).width * 1.02 + size * 0.25; };
    // écrit un bloc d'une ou plusieurs lignes, en rapetissant tant qu'il ne rentre pas
    const say = function(text, size, min, opt) {
      const rows = text.split('|');
      while (size >= min) {
        const bw = Math.max.apply(null, rows.map(function(t) { return widthOf(t, size); })), bh = rows.length * size * 1.22 + size * 0.12;
        let ang = (r() < 0.5 ? -1 : 1) * (0.07 + r() * (opt.tilt || 0.22));
        if (opt.wild && r() < 0.14) ang = (r() < 0.5 ? -1 : 1) * (1.2 + r() * 0.35);       // quelques-uns presque à la verticale
        const o = reserve(bw, bh, opt.tries || 90, ang);
        if (o) {
          const col = opt.col || pick(r, COLS), q = r(), mode = opt.mode || (q < 0.7 ? 'fill' : q < 0.85 ? 'thin' : 'double');
          rows.forEach(function(t, i) { const dy = (i - (rows.length - 1) / 2) * size * 1.22, slip = (r() - 0.5) * size * 0.5;
            scrawl(S, t, o[0] - Math.sin(ang) * dy + Math.cos(ang) * slip, o[1] + Math.cos(ang) * dy + Math.sin(ang) * slip, size, ang + (r() - 0.5) * 0.06, col, { mode: mode, alpha: opt.alpha || 1, drips: opt.drips, strike: opt.strike || 0 }); });
          return true;
        }
        size *= 0.88;
      }
      return false;
    };
    // 0) au fond : griffonnages et éclaboussures
    for (let i = 0; i < 5; i++) zigzag(g, r() * w, r() * h, 120 + r() * 300, 60, (r() - 0.5) * 1.2, pick(r, COLS), r);
    for (let i = 0; i < 22; i++) splat(g, r() * w, r() * h, 3 + r() * 11, pick(r, COLS), r);
    for (let n = 0; n < 9; n++) {                                                       // longues traînées de sang séché
      const x = r() * w, y = r() * h * 0.7, lw = 10 + r() * 34, len = 150 + r() * 520, gr = g.createLinearGradient(0, y, 0, y + len);
      gr.addColorStop(0, 'rgba(120,0,14,.55)'); gr.addColorStop(1, 'rgba(70,0,8,0)'); g.fillStyle = gr; g.fillRect(x, y, lw, len);
    }
    for (let n = 0; n < 3; n++) {                                                       // coups de griffes
      const x = r() * w, y = r() * h * 0.75, lean = (r() - 0.5) * 260; g.lineCap = 'round';
      for (let f = 0; f < 4; f++) {
        const x0 = x + f * 30, l = 220 + r() * 170;
        g.strokeStyle = '#050102'; g.lineWidth = 13; g.beginPath(); g.moveTo(x0, y); g.quadraticCurveTo(x0 + lean * 0.3, y + l * 0.6, x0 + lean, y + l); g.stroke();
        g.strokeStyle = '#b00016'; g.lineWidth = 4 + r() * 3; g.beginPath(); g.moveTo(x0 + 3, y + 4); g.quadraticCurveTo(x0 + lean * 0.3 + 3, y + l * 0.6, x0 + lean, y + l); g.stroke();
      }
    }
    // 1) « I love you Zephyr » en très grand
    say(MAIN, 130, 60, { tilt: 0.16, col: pick(r, ['#e8202f', '#ff3040', '#d4152a']), mode: 'fill', drips: true });
    // 4) les dessins de la chambre : mains, yeux, cœurs, traits de comptage
    { const s = 165, o = reserve(s * 1.0, s * 2.2, 80); if (o) hand(S, o[0], o[1] - s * 0.4, s, (r() - 0.5) * 0.3, pick(r, COLS), r() < 0.5); }
    { const s = 70, o = reserve(s * 2.4, s * 2.4, 80); if (o) eye(S, o[0], o[1] - s * 0.25, s, pick(r, ['#cf0f22', '#b3001b'])); }
    { const s = 150, o = reserve(s * 1.2, s * 1.5, 80); if (o) heart(S, o[0], o[1] - s * 0.15, s, '#d4152a'); }
    if (k % 2 === 0) { const s = 62, o = reserve(s * 4 * 1.35, s * 1.5, 80); if (o) tally(S, o[0] - s * 2.6, o[1] - s * 0.5, s, 4, '#8f0012'); }
    // 3) les lignes recopiées, de plus en plus déglinguées
    { const t = k % 2 ? 'You’re mine' : MAIN, size = 34, rows = 4, o = reserve(widthOf(t, size * 1.35), rows * size * 1.4, 120);
      if (o) for (let i = 0; i < rows; i++) { const m = i / (rows - 1); scrawl(S, t, o[0] + (r() - 0.5) * m * size, o[1] - rows * size * 0.7 + (i + 0.6) * size * 1.3, size * (1 + m * 0.25), -0.12 + (r() - 0.5) * m * 0.35, '#e8202f', { mode: 'fill', alpha: 0.95 - m * 0.2, drips: i === rows - 1, strike: 0.1 + m * 0.4 }); } }
    // 2) les phrases : chaque mur en prend trois différentes, toutes les phrases passent
    for (let n = 0; n < 3; n++) say(SAYS[(k * 3 + n) % SAYS.length], 78 - n * 6, 34, { col: pick(r, ['#e8202f', '#ff3040', '#d4152a', '#cf0f22']), mode: 'fill', drips: true });
    // 5) on remplit le reste avec les petits textes de la chambre
    for (let i = 0; i < 520; i++) say(pick(r, SMALL), 26 + 40 * Math.pow(r(), 2), 22, { tries: 25, alpha: 0.65 + r() * 0.35, strike: 0.25, tilt: 0.55, wild: true, drips: r() < 0.12 });
  }
  // Les coulures : deux petites images par mur (leur couleur, et « où on en est le long de la coulure / décalage / vitesse »).
  // Le shader les fait descendre puis fait glisser une goutte le long du trait.
  function dripLayers(list) {
    const mkc = function() { const c = document.createElement('canvas'); c.width = TW / 2; c.height = TH / 2; const x = c.getContext('2d'); x.scale(0.5, 0.5); x.lineCap = 'round'; return [c, x]; };
    const col = mkc(), info = mkc(), r = rng(list.length + 7);
    const trace = function(x, d) { x.lineWidth = d.lw; x.beginPath(); x.moveTo(d.x, d.y); x.lineTo(d.x + d.dx, d.y + d.len); x.stroke(); x.beginPath(); x.arc(d.x + d.dx, d.y + d.len, d.lw * 0.95, 0, 7); x.fill(); };
    list.forEach(function(d) {
      col[1].strokeStyle = col[1].fillStyle = d.col; trace(col[1], d);
      const phase = (r() * 255) | 0, speed = (60 + r() * 195) | 0, gr = info[1].createLinearGradient(0, d.y, 0, d.y + d.len);
      gr.addColorStop(0, 'rgb(0,' + phase + ',' + speed + ')'); gr.addColorStop(1, 'rgb(255,' + phase + ',' + speed + ')');
      info[1].strokeStyle = gr; info[1].fillStyle = 'rgb(255,' + phase + ',' + speed + ')'; trace(info[1], d);
    });
    const a = new THREE.CanvasTexture(col[0]); a.colorSpace = THREE.SRGBColorSpace;
    const b = new THREE.CanvasTexture(info[0]); b.generateMipmaps = false; b.minFilter = b.magFilter = THREE.LinearFilter;
    return [a, b];
  }
  const dripTime = { value: 0 };
  function wallMat(k) {
    CUR = { list: [] };
    const map = canvasTex(TW, TH, function(g, w, h) { paintWall(g, w, h, rng(1000 + k * 77), k); });
    const layers = dripLayers(CUR.list); CUR = null;
    const m = new THREE.MeshBasicMaterial({ map: map, side: THREE.DoubleSide });
    m.onBeforeCompile = function(sh) {
      sh.uniforms.dripColor = { value: layers[0] }; sh.uniforms.dripInfo = { value: layers[1] }; sh.uniforms.dripTime = dripTime;
      // « dripUv » est à nous : le nom des coordonnées de texture change d'une version de three à l'autre (sinon les murs disparaissent)
      sh.vertexShader = 'varying vec2 dripUv;\n' + sh.vertexShader.replace('void main() {', 'void main() {\n  dripUv = uv;');
      sh.fragmentShader = 'varying vec2 dripUv; uniform sampler2D dripColor; uniform sampler2D dripInfo; uniform float dripTime;\n' + sh.fragmentShader.replace('#include <map_fragment>', [
        '#include <map_fragment>',
        '{ vec4 c = texture2D(dripColor, dripUv); vec4 d = texture2D(dripInfo, dripUv);',
        '  if (c.a > 0.02 && d.a > 0.02) {',
        '    float t = dripTime * (0.04 + d.b * 0.11) + d.g;',
        '    float front = 0.25 + 0.75 * min(fract(t) * 1.6, 1.0);',                        // le sang avance, reste, puis recommence
        '    if (d.r <= front) {',
        '      float bead = smoothstep(0.09, 0.0, abs(d.r - fract(t * 3.0))) + smoothstep(0.07, 0.0, front - d.r);',
        '      diffuseColor.rgb = mix(diffuseColor.rgb, c.rgb * (1.0 + 0.7 * bead) + vec3(0.06, 0.0, 0.0) * bead, c.a);',
        '    }',
        '  } }'
      ].join('\n'));
    };
    return m;
  }
  const wallMats = [];
  for (let k = 0; k < NT; k++) wallMats.push(wallMat(k));
  const pillarMat = new THREE.MeshBasicMaterial({ color: 0x1d0c0f, side: THREE.DoubleSide });   // poteaux de coin, unis : plus aucun pan de mur ne se superpose à un autre
  const floorTex = canvasTex(256, 256, function(g, w, h) {
    const r = rng(5); g.fillStyle = '#0e0708'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) puff(g, r() * w, r() * h, 14 + r() * 40, 0.08, r() < 0.5 ? '70,12,16' : '0,0,0');
    g.strokeStyle = 'rgba(40,18,20,.9)'; g.lineWidth = 3; g.strokeRect(0, 0, w, h); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
    for (let i = 0; i < 300; i++) { g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(r() * w, r() * h, 2, 2); }
  }, [40, 40]);
  const floorM = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshBasicMaterial({ map: floorTex })); floorM.rotation.x = -PI / 2; floorM.position.y = -0.02; floorM.visible = false; S.add(floorM);
  const ceilM = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshBasicMaterial({ color: 0x060304 })); ceilM.rotation.x = PI / 2; ceilM.position.y = WH; ceilM.visible = false; S.add(ceilM);

  // ───────────────────────── les chunks du labyrinthe ─────────────────────────
  // Géométrie sans aucun recouvrement : chaque pan de mur est UN quad par face visible (jamais une face tournée vers l'intérieur du bloc plein),
  // et les coins sont des poteaux séparés. Avant, les murs étaient des boîtes qui se chevauchaient aux jonctions → faces coplanaires qui clignotaient.
  const st = { mode: 'cell', t: 0, unlocked: false, doorOpen: false, doorShut: false, doorA: 0, doorTarget: 0, line: 0, rattleT: 0, flipped: 0, lift: 0, huntAt: 0, deaths: 0, endT: 0, fastT: 0, flash: 0, shake: 0, musicOn: false, attT: 0, respT: 0, gaveHint: false, idleSay: 0, nextAt: 0, unlockAt: 0, laughAt: 0, flk: 0, dip: 0, placed: false };
  const chunks = new Map(), ckey = (a, b) => a + ',' + b;
  const newG = () => ({ p: [], u: [], i: [] });
  function quad(G, a, b, c, d) {
    const n = G.p.length / 3; G.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    G.u.push(0, 0, 1, 0, 1, 1, 0, 1); G.i.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  function pillar(G, x, z) {
    const h = WT / 2, x0 = x - h, x1 = x + h, z0 = z - h, z1 = z + h;
    quad(G, [x0, 0, z0], [x1, 0, z0], [x1, WH, z0], [x0, WH, z0]); quad(G, [x1, 0, z0], [x1, 0, z1], [x1, WH, z1], [x1, WH, z0]);
    quad(G, [x1, 0, z1], [x0, 0, z1], [x0, WH, z1], [x1, WH, z1]); quad(G, [x0, 0, z1], [x0, 0, z0], [x0, WH, z0], [x0, WH, z1]);
  }
  function toGeo(G) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(G.p), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(G.u), 2));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(G.i), 1)); return g;
  }
  const bulbMat = new THREE.SpriteMaterial({ map: canvasTex(64, 64, function(g) { puff(g, 32, 32, 32, 1, '255,40,60'); puff(g, 32, 32, 9, 1, '255,200,200'); }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 });
  const drawN = (i, j) => wallN(i, j) && !(solid(i, j) && solid(i, j - 1)) && !(i === 0 && j === 1 && !st.doorShut);   // le mur de la porte n'existe qu'une fois la porte refermée
  const drawW = (i, j) => wallW(i, j) && !(solid(i, j) && solid(i - 1, j));
  const tk = (i, j, f) => (hh(i, j, 40 + f) * NT) | 0;                                  // quelle texture pour quelle face
  function buildChunk(ci, cj) {
    const B = [], PG = newG(), grp = new THREE.Group(); for (let k = 0; k < NT; k++) B.push(newG());
    for (let i = ci * CHK; i < ci * CHK + CHK; i++) for (let j = cj * CHK; j < cj * CHK + CHK; j++) {
      const x = cxOf(i), z = czOf(j), hw = WT / 2;
      if (drawN(i, j)) {
        const x1 = x - CS / 2 + hw, x2 = x + CS / 2 - hw, z0 = z - CS / 2;
        if (!solid(i, j - 1)) quad(B[tk(i, j, 0)], [x2, 0, z0 - hw], [x1, 0, z0 - hw], [x1, WH, z0 - hw], [x2, WH, z0 - hw]);      // face nord (on la voit en regardant vers +z)
        if (!solid(i, j)) quad(B[tk(i, j, 1)], [x1, 0, z0 + hw], [x2, 0, z0 + hw], [x2, WH, z0 + hw], [x1, WH, z0 + hw]);          // face sud
      }
      if (drawW(i, j)) {
        const z1 = z - CS / 2 + hw, z2 = z + CS / 2 - hw, x0 = x - CS / 2;
        if (!solid(i - 1, j)) quad(B[tk(i, j, 2)], [x0 - hw, 0, z1], [x0 - hw, 0, z2], [x0 - hw, WH, z2], [x0 - hw, WH, z1]);      // face ouest
        if (!solid(i, j)) quad(B[tk(i, j, 3)], [x0 + hw, 0, z2], [x0 + hw, 0, z1], [x0 + hw, WH, z1], [x0 + hw, WH, z2]);          // face est
      }
      if (drawN(i, j) || drawN(i - 1, j) || drawW(i, j) || drawW(i, j - 1)) pillar(PG, x - CS / 2, z - CS / 2);                    // poteau au coin nord-ouest de la cellule
    }
    for (let k = 0; k < NT; k++) if (B[k].p.length) grp.add(new THREE.Mesh(toGeo(B[k]), wallMats[k]));
    if (PG.p.length) grp.add(new THREE.Mesh(toGeo(PG), pillarMat));
    // les ampoules rouges du mini tunnel (train fantôme)
    if (ci === 0 && (cj === -1 || cj === 0)) for (let j = -5; j <= 0; j++) if (Math.floor(j / CHK) === cj) { const s = new THREE.Sprite(bulbMat); s.position.set(0, WH - 0.35, czOf(j)); s.scale.set(1.1, 1.1, 1); grp.add(s); }
    S.add(grp); chunks.set(ckey(ci, cj), grp); return grp;
  }
  function dropChunk(k) { const grp = chunks.get(k); if (!grp) return; grp.children.forEach(function(m) { if (m.isMesh && m.geometry) m.geometry.dispose(); }); S.remove(grp); chunks.delete(k); }
  function ensureChunks(px, pz, all) {
    const c = cellOf(px, pz), ci = Math.floor(c[0] / CHK), cj = Math.floor(c[1] / CHK), need = [];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (!chunks.has(ckey(ci + a, cj + b))) need.push([ci + a, cj + b, Math.abs(a) + Math.abs(b)]);
    need.sort(function(u, v) { return u[2] - v[2]; });
    const lim = all ? 9 : 2; for (let n = 0; n < need.length && n < lim; n++) buildChunk(need[n][0], need[n][1]);
    const far = []; chunks.forEach(function(_, k) { const p = k.split(','); if (Math.abs(+p[0] - ci) > 2 || Math.abs(+p[1] - cj) > 2) far.push(k); }); far.forEach(dropChunk);
  }
  function clearChunks() { Array.from(chunks.keys()).forEach(dropChunk); }

  // ───────────────────────── la chambre : grande, blanche, VIDE ─────────────────────────
  // Rien dedans : ni lit, ni caméra, ni tache, ni inscription. Seulement des murs blancs, un sol blanc, un plafonnier plat et la porte.
  // Tout est « cuit » dans les textures (légère ombre dans les coins) : aucune lumière à régler, aucun brouillard (le blanc reste blanc).
  const room = new THREE.Group(); S.add(room);
  const RX = 3.6, RZN = -1.6, RZS = 5.8, RH = 3.5, DW = 1.0, DH = 2.1, RCZ = (RZN + RZS) / 2, RD = RZS - RZN;
  const roomMats = [];
  const bake = tex => { const m = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, fog: false }); roomMats.push(m); return m; };
  function edgeShade(g, w, h, side, size, a) {
    let gr;
    if (side === 'l') gr = g.createLinearGradient(0, 0, size, 0); else if (side === 'r') gr = g.createLinearGradient(w, 0, w - size, 0);
    else if (side === 't') gr = g.createLinearGradient(0, 0, 0, size); else gr = g.createLinearGradient(0, h, 0, h - size);
    gr.addColorStop(0, 'rgba(78,78,72,' + a + ')'); gr.addColorStop(1, 'rgba(78,78,72,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }
  const wallM = bake(canvasTex(512, 256, function(g, w, h) {
    g.fillStyle = '#f9f9f6'; g.fillRect(0, 0, w, h); edgeShade(g, w, h, 'b', h * 0.2, 0.16); edgeShade(g, w, h, 't', h * 0.12, 0.1); edgeShade(g, w, h, 'l', w * 0.05, 0.1); edgeShade(g, w, h, 'r', w * 0.05, 0.1);
  }, null));
  const floorRM = bake(canvasTex(256, 256, function(g, w, h) {
    g.fillStyle = '#f2f2ef'; g.fillRect(0, 0, w, h); ['l', 'r', 't', 'b'].forEach(function(s) { edgeShade(g, w, h, s, w * 0.14, 0.16); });
  }, null));
  const ceilRM = bake(canvasTex(256, 256, function(g, w, h) {
    g.fillStyle = '#fbfbf9'; g.fillRect(0, 0, w, h); ['l', 'r', 't', 'b'].forEach(function(s) { edgeShade(g, w, h, s, w * 0.12, 0.1); });
  }, null));
  function roomPlane(w, h, x, y, z, ry, rx, mat) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, 0); room.add(m); return m; }
  roomPlane(RD, RH, -RX, RH / 2, RCZ, PI / 2, 0, wallM); roomPlane(RD, RH, RX, RH / 2, RCZ, -PI / 2, 0, wallM); roomPlane(RX * 2, RH, 0, RH / 2, RZS, PI, 0, wallM);
  (function northWall() {                                                            // mur nord d'une seule pièce, découpé pour la porte
    const sh = new THREE.Shape(); sh.moveTo(-RX, 0); sh.lineTo(-DW / 2, 0); sh.lineTo(-DW / 2, DH); sh.lineTo(DW / 2, DH); sh.lineTo(DW / 2, 0); sh.lineTo(RX, 0); sh.lineTo(RX, RH); sh.lineTo(-RX, RH); sh.closePath();
    const sg = new THREE.ShapeGeometry(sh), su = sg.attributes.uv, sp = sg.attributes.position;
    for (let k = 0; k < su.count; k++) su.setXY(k, (sp.getX(k) + RX) / (RX * 2), sp.getY(k) / RH);
    const m = new THREE.Mesh(sg, wallM); m.position.set(0, 0, RZN); room.add(m);
  })();
  roomPlane(RX * 2, RD, 0, 0, RCZ, 0, -PI / 2, floorRM); roomPlane(RX * 2, RD, 0, RH, RCZ, 0, PI / 2, ceilRM);
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.9), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, toneMapped: false })); panel.rotation.x = PI / 2; panel.position.set(0, RH - 0.006, RCZ); room.add(panel);

  // la porte : blanc cassé, petite vitre transparente (charnière à gauche, elle s'ouvre vers le tunnel)
  const doorMat = new THREE.MeshBasicMaterial({ color: 0xe0e3e3, fog: false }), frameMat = new THREE.MeshBasicMaterial({ color: 0xbfc5c6, fog: false });
  const addBox = (par, w, h, d, x, y, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); par.add(m); return m; };
  addBox(room, 0.07, DH + 0.06, 0.13, -DW / 2 - 0.035, (DH + 0.06) / 2, RZN, frameMat); addBox(room, 0.07, DH + 0.06, 0.13, DW / 2 + 0.035, (DH + 0.06) / 2, RZN, frameMat); addBox(room, DW + 0.14, 0.07, 0.13, 0, DH + 0.035, RZN, frameMat);
  const doorPivot = new THREE.Group(); doorPivot.position.set(-DW / 2, 0, RZN); room.add(doorPivot);
  const WW = 0.36, WHH = 0.26, WY = 1.55, sideW = (DW - WW) / 2;
  addBox(doorPivot, DW, WY - WHH / 2, 0.07, DW / 2, (WY - WHH / 2) / 2, 0, doorMat);
  addBox(doorPivot, DW, DH - (WY + WHH / 2), 0.07, DW / 2, (WY + WHH / 2 + DH) / 2, 0, doorMat);
  addBox(doorPivot, sideW, WHH, 0.07, sideW / 2, WY, 0, doorMat); addBox(doorPivot, sideW, WHH, 0.07, DW - sideW / 2, WY, 0, doorMat);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(WW, WHH), new THREE.MeshBasicMaterial({ color: 0x9fc4d4, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide, fog: false })); glass.position.set(DW / 2, WY, 0); glass.renderOrder = 6; doorPivot.add(glass);
  [[WW + 0.04, 0.024, DW / 2, WY + WHH / 2], [WW + 0.04, 0.024, DW / 2, WY - WHH / 2], [0.024, WHH, DW / 2 - WW / 2, WY], [0.024, WHH, DW / 2 + WW / 2, WY]].forEach(function(a) { addBox(doorPivot, a[0], a[1], 0.1, a[2], a[3], 0, frameMat); });
  addBox(doorPivot, 0.16, 0.035, 0.06, DW - 0.14, 1.0, 0.06, frameMat);

  // ───────────────────────── Es : on ne voit que ses yeux (roses, pupilles en cœur) et une ombre ─────────────────────────
  const eyeTex = canvasTex(128, 96, function(g, w, h) {
    puff(g, 64, 48, 62, 0.55, '255,60,150');
    g.save(); g.beginPath(); g.moveTo(8, 48); g.quadraticCurveTo(64, 2, 120, 48); g.quadraticCurveTo(64, 94, 8, 48); g.closePath(); g.clip();
    g.fillStyle = '#ffe9f0'; g.fillRect(0, 0, w, h);
    const ir = g.createRadialGradient(64, 48, 6, 64, 48, 36); ir.addColorStop(0, '#ff8fc0'); ir.addColorStop(0.55, '#ff2f86'); ir.addColorStop(1, '#a00040'); g.fillStyle = ir; g.beginPath(); g.arc(64, 48, 34, 0, 7); g.fill();
    g.fillStyle = '#26000f'; g.beginPath();                                                    // pupille en cœur
    for (let i = 0; i <= 40; i++) { const t = i / 40 * PI * 2, hx = 16 * Math.pow(Math.sin(t), 3), hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)); const px = 64 + hx * 0.85, py = 50 + hy * 0.85; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
    g.fill(); g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(52, 38, 4, 0, 7); g.fill(); g.restore();
    g.strokeStyle = '#2a000e'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(8, 48); g.quadraticCurveTo(64, 2, 120, 48); g.stroke();
  }, null);
  const eyeMats = [0, 1].map(function() { return new THREE.SpriteMaterial({ map: eyeTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0 }); });
  const eyeSprites = eyeMats.map(function(m) { const s = new THREE.Sprite(m); s.scale.set(0.15, 0.11, 1); S.add(s); return s; });
  const figTex = canvasTex(128, 256, function(g, w, h) {                                      // ombre : longue chevelure, robe
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0b0305'); gr.addColorStop(1, '#030102'); g.fillStyle = gr;
    g.beginPath(); g.ellipse(64, 38, 24, 28, 0, 0, 7); g.fill();
    g.beginPath(); g.moveTo(38, 30); g.quadraticCurveTo(14, 120, 30, 250); g.lineTo(98, 250); g.quadraticCurveTo(114, 120, 90, 30); g.closePath(); g.fill();
    g.fillStyle = '#0a0406'; g.beginPath(); g.moveTo(46, 70); g.lineTo(82, 70); g.lineTo(104, 250); g.lineTo(24, 250); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(120,30,50,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(38, 32); g.quadraticCurveTo(14, 120, 30, 248); g.moveTo(90, 32); g.quadraticCurveTo(114, 120, 98, 248); g.stroke();
  }, null);
  const figMat = new THREE.SpriteMaterial({ map: figTex, transparent: true, depthWrite: false, opacity: 0 });
  const fig = new THREE.Sprite(figMat); fig.scale.set(1.0, 2.0, 1); S.add(fig);
  const es = { vis: 0, x: 0, z: 0, state: 'hidden', blink: 0, bt: 3, near: 0, route: null, goal: null, spd: 0, pt: 0, px: 0, pz: 0, hx: 0, hz: 1,
    t: 0, dur: 0, atk: -1, atkT: 1, h0: 0, h1: 0, suite: 'search', happy: 0, hitAt: 0, done: false, stunS: 1, hits: 0, last: null, unseen: 0, pathT: 0, pause: 0, calm: 0 };
  function esPlace(x, z, y) { es.x = x; es.z = z; es.y = y || 1.56; }
  function esAnim() {                                                                // quelle animation (quel FBX) selon ce que fait Es
    switch (es.state) {
      case 'flee': return core.animPour('chasse');
      case 'chase': es.court = es.spd > (es.court ? 2.1 : 2.6); return core.animPour(es.court ? 'chasse' : es.spd > 0.3 ? 'patrouille' : 'idle');
      case 'search': return es.spd > 0.3 ? core.animPour(es.happy > 0 ? 'chill' : 'patrouille') : 'idle';   // WalkingHappy / WalkingSerious
      case 'turn': return core.animPour('tourne', es.atkT);                         // Left Turn / Right Turn
      case 'windup': return core.animPour('attaque', es.atk);                         // StabbingLeft / StabbingRight
      case 'hurt': case 'dead': return core.animPour('touchee', es.stunS);            // Falling Down / Knocked Down
      case 'getup': return core.animPour('releve', es.hits >= 2);                     // lentement après la 1re touche, vite après la 2e
      default: return 'idle';
    }
  }
  function esApply(cam, t) {                                                      // pose les deux yeux autour de (x, y, z), tournés vers la caméra
    const dx = cam.x - es.x, dz = cam.z - es.z, d = Math.hypot(dx, dz) || 1, sx = -dz / d * 0.075, sz = dx / d * 0.075;
    const blink = es.blink > 0 ? Math.abs(1 - es.blink / 0.16 * 2) : 1, sc = 0.13 + Math.min(d, 40) * 0.011;
    eyeSprites[0].position.set(es.x + sx, es.y, es.z + sz); eyeSprites[1].position.set(es.x - sx, es.y, es.z - sz);
    eyeSprites.forEach(function(s) { s.scale.set(sc, sc * 0.73 * Math.max(0.08, blink), 1); });
    const o = clampv(es.vis * (d > 46 ? 0 : 1), 0, 1); eyeMats[0].opacity = eyeMats[1].opacity = o;
    fig.position.set(es.x, es.y - 0.6, es.z); figMat.opacity = o * 0.9; figMat.rotation = Math.sin(t * 1.7) * 0.05;
    // le vrai modèle remplace les yeux dès qu'il est chargé (les yeux roses restent en secours)
    if (core.ready) {
      eyeMats[0].opacity = eyeMats[1].opacity = figMat.opacity = 0;
      const now = performance.now(), dtm = es.pt ? Math.min(0.2, (now - es.pt) / 1000) : 0;      // vitesse réelle d'Es (m/s) : l'animation s'y cale, ses pieds ne glissent plus
      if (dtm > 0.001) es.spd += (Math.hypot(es.x - es.px, es.z - es.pz) / dtm - es.spd) * 0.25;
      es.pt = now; es.px = es.x; es.pz = es.z;
      // elle regarde devant elle ; vers toi seulement pour attaquer (ou derrière la vitre)
      core.regard = (es.state === 'windup' || es.state === 'watch') ? Math.atan2(cam.x - es.x, cam.z - es.z)
        : es.state === 'turn' ? es.h0 + (ecart(es.h1, es.h0) - core.angle(es.atkT < 0 ? 'turnLeft' : 'turnRight')) * clampv(es.t / es.dur, 0, 1)
        : (es.state === 'hurt' || es.state === 'getup' || es.state === 'dead') ? null : Math.atan2(es.hx, es.hz);
      core.pose(es.x, es.z, cam, esAnim(), o, es.spd);
    }
  }

  // ───────────────────────── ton couteau : par terre dans la chambre, puis dans ta main ─────────────────────────
  const floorKnife = creerCouteau(); floorKnife.position.set(2.5, 0.03, 4.3); floorKnife.rotation.set(PI / 2, 0, 0.7); floorKnife.scale.setScalar(1.25); S.add(floorKnife);
  const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(64, 64, function(g) { puff(g, 32, 32, 30, 0.9, '255,70,90'); }), transparent: true, depthWrite: false, fog: false, opacity: 0.5 }));
  glint.position.set(2.5, 0.08, 4.3); glint.scale.set(0.5, 0.5, 1); S.add(glint);
  const handKnife = new THREE.Group(), blade = creerCouteau(); handKnife.add(blade); handKnife.visible = false; S.add(handKnife);
  blade.children.forEach(function(m, i) { m.material.depthTest = false; m.material.depthWrite = false; m.material.transparent = true; m.renderOrder = 30 + i; });
  function drawHand(dt, p, cp) {
    handKnife.visible = st.knife && st.down <= 0 && st.mode !== 'end';
    if (!handKnife.visible) return;
    if (st.swing > 0) st.swing = Math.max(0, st.swing - dt);
    const k = st.swing > 0 ? Math.sin((1 - st.swing / 0.35) * PI) : 0;
    handKnife.position.set(cp.x, cp.y, cp.z); handKnife.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
    blade.position.set(0.22 - k * 0.3 * st.swingS, -0.2 + k * 0.08, -0.5 - k * 0.3);
    blade.rotation.set(-0.7 - k * 0.7, 0, 0.25 + k * 1.3 * st.swingS);
  }

  // ───────────────────────── collisions ─────────────────────────
  const RR = 0.28;
  function pushBox(p, x0, x1, z0, z1) {
    const nx = clampv(p.x, x0, x1), nz = clampv(p.z, z0, z1), dx = p.x - nx, dz = p.z - nz, d = Math.hypot(dx, dz);
    if (d >= RR) return;
    if (d > 1e-5) { p.x = nx + dx / d * RR; p.z = nz + dz / d * RR; return; }
    const l = p.x - x0, r = x1 - p.x, u = p.z - z0, w = z1 - p.z, m = Math.min(l, r, u, w);
    if (m === l) p.x = x0 - RR; else if (m === r) p.x = x1 + RR; else if (m === u) p.z = z0 - RR; else p.z = z1 + RR;
  }
  function collideAll(p) {
    const h = WT / 2;
    pushBox(p, -RX - 0.1, -RX, RZN - 0.08, RZS + 0.1); pushBox(p, RX, RX + 0.1, RZN - 0.08, RZS + 0.1); pushBox(p, -RX - 0.1, RX + 0.1, RZS, RZS + 0.1);
    pushBox(p, -RX - 0.1, -DW / 2, RZN - 0.08, RZN + 0.08); pushBox(p, DW / 2, RX + 0.1, RZN - 0.08, RZN + 0.08);
    if (!st.doorOpen || st.doorShut) pushBox(p, -DW / 2, DW / 2, RZN - 0.08, RZN + 0.08);
    if (st.mode === 'cell' && !st.doorOpen) return;
    const c = cellOf(p.x, p.z);
    for (let i = c[0] - 1; i <= c[0] + 2; i++) for (let j = c[1] - 1; j <= c[1] + 2; j++) {
      const x = cxOf(i), z = czOf(j);
      if (!(i === 0 && j === 1) && wallN(i, j) && !(solid(i, j) && solid(i, j - 1))) pushBox(p, x - CS / 2 - h, x + CS / 2 + h, z - CS / 2 - h, z - CS / 2 + h);
      if (wallW(i, j) && !(solid(i, j) && solid(i - 1, j))) pushBox(p, x - CS / 2 - h, x - CS / 2 + h, z - CS / 2 - h, z + CS / 2 + h);
    }
  }

  // ───────────────────────── mise en route / remise à zéro ─────────────────────────
  const rc = new THREE.Raycaster();
  let lastFrame = 0;
  function startMusic() {
    if (st.musicOn) return; st.musicOn = true;
    try { music.src = encodeURI(MUSIC.yandere); music.currentTime = 0; music.volume = 0; music.play().catch(function() {}); fadeMusic(1, 2800); } catch (e) { /* tant pis */ }
  }
  function applyLift() {
    const k = st.lift, v = 1 + k * 1.15; wallMats.forEach(function(m) { m.color.setRGB(v, v, v); }); pillarMat.color.setRGB(0.114 * v, 0.047 * v, 0.059 * v);
    S.fog.color.setRGB(0.1 * k, 0.025 * k, 0.03 * k); S.background.copy(S.fog.color); S.fog.density = FOG_D0 * (1 - 0.28 * k);
    ceilM.material.color.setRGB(0.02 + 0.07 * k, 0.012 + 0.03 * k, 0.015 + 0.035 * k);
  }
  function setRoomLit(v) { st.litV = v; roomMats.forEach(function(m) { m.color.setScalar(v); }); }
  function showKnife() { floorKnife.visible = glint.visible = !st.knife; }
  function hud() { hudEl.textContent = 'Her wounds  ' + es.hits + ' / 3'; hudEl.style.opacity = (st.doorShut && st.mode === 'maze') ? '1' : '0'; }
  function resetAll() {
    clearChunks();
    Object.assign(st, { v: 2, mode: 'cell', t: 0, doorOpen: false, doorShut: false, doorA: 0, doorTarget: 0, rattleT: 0, lift: 0, endT: 0, flash: 0, shake: 0, musicOn: false, mf: false, idleSay: 20, nr: -1, beat: 0, flk: 6, dip: 0, placed: false,
      knife: false, swing: 0, swingS: 1, down: 0, cut: 0, cutS: 1, l1: false, l2: false, l3: false });
    doorPivot.rotation.y = 0; applyLift(); setRoomLit(1); floorM.visible = ceilM.visible = false; room.visible = true;
    Object.assign(es, { state: 'watch', vis: 0, route: null, goal: null, near: 0, happy: 0, hits: 0, last: null, unseen: 0, pathT: 0, pause: 0, calm: 0, t: 0, done: false, spd: 0, pt: 0, hx: 0, hz: 1 });
    esPlace(0, RZN - 0.85, 1.56); showKnife(); handKnife.visible = false; pads(false);
    redEl.style.transition = 'none'; redEl.style.opacity = '0'; flashEl.style.opacity = '0'; clawC.style.display = 'none'; subEl.style.opacity = '0'; hintEl.style.opacity = '0'; hudEl.style.opacity = '0';
    stopVoice();
  }

  // ── les déplacements d'Es : toujours case par case, donc jamais à travers un mur ──
  function routeTo(goal) {
    const sc = cellOf(es.x, es.z), b = bfs(sc[0], sc[1], 40, 6000);
    if (!b.dist.has(kk(goal[0], goal[1]))) return false;
    const r = []; let c = goal;
    while (c && !(c[0] === sc[0] && c[1] === sc[1])) { r.push([cxOf(c[0]), czOf(c[1])]); c = b.par.get(kk(c[0], c[1])); }
    r.reverse();
    const x0 = cxOf(sc[0]), z0 = czOf(sc[1]);                                        // si elle est décentrée, elle repasse par le milieu de sa case avant de tourner
    if (!r.length) r.push([x0, z0]);
    else { const side = Math.abs(r[0][0] - x0) > 0.1 ? Math.abs(es.z - z0) : Math.abs(es.x - x0); if (side > 0.25) r.unshift([x0, z0]); }
    es.route = r; es.goal = goal; return true;
  }
  function randomCell(from, minD, maxD) {
    const b = bfs(from[0], from[1], 22, 2600), ring = b.q.filter(function(c) { const d = b.dist.get(kk(c[0], c[1])); return d >= minD && d <= maxD; });
    return ring.length ? ring[(Math.random() * ring.length) | 0] : b.q[b.q.length - 1];
  }
  function follow(dt, speed) {
    let m = speed * dt;
    while (es.route && es.route.length && m > 1e-6) {
      const w = es.route[0], dx = w[0] - es.x, dz = w[1] - es.z, d = Math.hypot(dx, dz);
      if (d > 0.001) { es.hx = dx / d; es.hz = dz / d; }
      if (d <= m) { es.x = w[0]; es.z = w[1]; es.route.shift(); m -= d; } else { es.x += es.hx * m; es.z += es.hz * m; m = 0; }
    }
    return !es.route || !es.route.length;
  }
  function voieLibre(p) {                                                             // assez de place pour aller tout droit (ses épaules passent)
    const d = Math.hypot(p.x - es.x, p.z - es.z) || 1, ox = -(p.z - es.z) / d * 0.35, oz = (p.x - es.x) / d * 0.35;
    return los(es.x + ox, es.z + oz, p.x + ox, p.z + oz) && los(es.x - ox, es.z - oz, p.x - ox, p.z - oz);
  }
  function los(ax, az, bx, bz) {                                                      // y a-t-il un mur entre les deux ?
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.15) + 1; let a = cellOf(ax, az);
    const open = (i, j, a2, b2) => a2 !== i ? !wallW(Math.max(i, a2), j) : !wallN(i, Math.max(j, b2));
    for (let k = 1; k <= n; k++) {
      const c = cellOf(ax + (bx - ax) * k / n, az + (bz - az) * k / n);
      if (c[0] === a[0] && c[1] === a[1]) continue;
      if (c[0] !== a[0] && c[1] !== a[1]) { if (!(open(a[0], a[1], c[0], a[1]) && open(c[0], a[1], c[0], c[1]))) return false; }
      else if (!open(a[0], a[1], c[0], c[1])) return false;
      a = c;
    }
    return true;
  }
  function sees(p) {
    const dx = p.x - es.x, dz = p.z - es.z, d = Math.hypot(dx, dz);
    if (d > 14 || !los(es.x, es.z, p.x, p.z)) return false;
    return d < 3.2 || (dx * es.hx + dz * es.hz) / d > -0.2;                            // devant elle (ou tout près : elle t'entend)
  }
  function flee() {                                                                  // tu t'approches de la porte : elle part en courant
    const c = randomCell(cellOf(es.x, es.z), 13, 17); es.hx = 0; es.hz = -1;
    routeTo(c); es.state = 'flee'; es.vis = 1; sfx.thud();
  }

  // ── virage : Left Turn / Right Turn avant de repartir ──
  const ecart = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  function tourner(x, z, suite) {
    const h0 = Math.atan2(es.hx, es.hz), h1 = Math.atan2(x - es.x, z - es.z), d = ecart(h1, h0);
    if (Math.abs(d) < 1.0 || Math.hypot(x - es.x, z - es.z) < 0.3) return false;
    es.atkT = d > 0 ? -1 : 1; es.h0 = h0; es.h1 = h1; es.suite = suite; es.state = 'turn'; es.t = 0;
    es.dur = core.duree(es.atkT < 0 ? 'turnLeft' : 'turnRight') || 0.8; core.rejouer();
    return true;
  }

  // ── combat ──
  function playerHits() {
    es.hits++; st.lift = es.hits / 3; applyLift(); sfx.thud(); sfx.click(); st.flash = 0.25; st.shake = 0.25; pads(false);
    es.stunS = es.hits === 2 ? 1 : -1;      // 1re : Falling Down, 2e : Knocked Down, 3e : Falling Down es.t = 0; es.route = null; es.near = 0; core.rejouer();
    if (es.hits >= 3) { es.state = 'dead'; st.mode = 'end'; st.endT = 0; try { music.volume = Math.max(0, music.volume * 0.6); } catch (e) { /* rien */ } }
    else { es.state = 'hurt'; es.dur = core.duree(es.stunS < 0 ? 'fall' : 'knocked') || 1.6; say(HURT[es.hits - 1]); }
    hud();
  }
  function startStrike() {
    es.state = 'windup'; es.t = 0; es.done = false; es.atk = Math.random() < 0.5 ? -1 : 1; es.route = null; core.rejouer();
    es.dur = core.duree(es.atk < 0 ? 'stabLeft' : 'stabRight') || 1.8; es.hitAt = clampv(es.dur * 0.6, 1.0, 1.6);
    sfx.sting(); pads(true);
    if (!st.taught) { st.taught = true; hint('Her blade comes from one side: strike the OTHER side!', 4); }
  }
  // StabbingLeft = sa main gauche = à DROITE de ton écran. On contre donc de l'autre côté.
  const bladeSide = () => es.atk < 0 ? 1 : -1;                                        // côté de l'écran d'où vient sa lame : 1 droite, -1 gauche
  function counter(side) {
    if (es.state !== 'windup' || es.done || !st.knife || performance.now() - lastFrame > 300) return;
    st.swing = 0.35; st.swingS = side; noise(0.12, 0.3, 5000);
    if (side === -bladeSide()) { es.done = true; playerHits(); }
    else { es.done = true; es.hitAt = es.t + 0.1; es.failed = true; pads(false); }
  }
  function getCut() {
    st.down = 1.5; st.cut = 1.4; st.cutS = bladeSide(); st.shake = 0.45; sfx.thud(); noise(0.25, 0.7, 6000); tone(900, 200, 0.18, 'sawtooth', 0.25); pads(false);
    clawC.width = innerWidth; clawC.height = innerHeight; clawC.style.display = 'block';
    say(DEATH[(Math.random() * DEATH.length) | 0]);
  }
  function drawCut() {                                                                // UNE entaille nette de lame + quelques coulures fines, qui s'effacent
    const g = clawC.getContext('2d'), w = clawC.width, h = clawC.height, age = 1.4 - st.cut, s = st.cutS;
    g.clearRect(0, 0, w, h); g.globalAlpha = clampv(st.cut / 0.6, 0, 1);
    const pr = clampv(age / 0.09, 0, 1), X = u => w * (0.5 + s * (0.42 - 0.8 * u)), Y = u => h * (0.22 + 0.42 * u - 0.07 * Math.sin(u * PI));
    const lame = (width, color) => {                                                  // trait effilé aux deux bouts
      g.fillStyle = color; g.beginPath();
      for (let i = 0; i <= 30; i++) { const u = i / 30 * pr; g.lineTo(X(u), Y(u) - width * Math.sin(i / 30 * PI)); }
      for (let i = 30; i >= 0; i--) { const u = i / 30 * pr; g.lineTo(X(u), Y(u) + width * Math.sin(i / 30 * PI)); }
      g.closePath(); g.fill();
    };
    lame(h * 0.014, '#6e0009'); lame(h * 0.006, '#d40f1e'); lame(h * 0.0012, '#ffc9c9');
    g.strokeStyle = g.fillStyle = '#8a0010'; g.lineCap = 'round';
    [0.16, 0.3, 0.44, 0.52, 0.66, 0.8].forEach(function(u, i) {
      if (u > pr) return;
      const len = h * (0.05 + (i * 37 % 11) / 70) * clampv(age / 1.1, 0, 1), lw = 2.5 + (i % 3);
      g.lineWidth = lw; g.beginPath(); g.moveTo(X(u), Y(u)); g.lineTo(X(u), Y(u) + len); g.stroke();
      g.beginPath(); g.arc(X(u), Y(u) + len, lw * 0.9, 0, 7); g.fill();
    });
    g.globalAlpha = 1;
  }

  function esUpdate(dt, p, t) {
    if (es.happy > 0) es.happy -= dt;
    es.bt -= dt; if (es.bt <= 0) { es.blink = 0.16; es.bt = 2.5 + Math.random() * 4; } if (es.blink > 0) es.blink -= dt;
    es.y = 1.56; es.vis = 1;
    const dist = Math.hypot(p.x - es.x, p.z - es.z), active = st.mode === 'maze' && st.doorShut;
    const seen = active && st.down <= 0 && sees(p);
    if (es.calm > 0) es.calm -= dt;
    switch (es.state) {
      case 'flee': if (follow(dt, 3.6)) { es.state = 'search'; es.route = null; es.pause = 1; } break;
      case 'search':
        es.near = 0; es.unseen += dt;
        if (seen && es.calm <= 0) { es.pathT = 0; es.unseen = 0; es.happy = 0; es.last = cellOf(p.x, p.z); if (!tourner(p.x, p.z, 'chase')) es.state = 'chase'; break; }
        if (es.pause > 0) { es.pause -= dt; break; }
        if (!es.route || !es.route.length) {
          if (es.last) { const c = es.last; es.last = null; if (routeTo(c)) { tourner(es.route[0][0], es.route[0][1], 'search'); break; } }
          // sinon elle fouille au hasard ; après 30 s sans rien, elle se rapproche de l'endroit où elle a cru t'entendre
          routeTo(es.unseen > 30 && active ? randomCell(cellOf(p.x, p.z), 3, 6) : randomCell(cellOf(es.x, es.z), 3, 8));
          if (es.happy <= 0 && Math.random() < 0.25) es.happy = 8;                    // parfois elle se promène, joyeuse
          if (es.route && es.route.length && tourner(es.route[0][0], es.route[0][1], 'search')) break;
        }
        if (follow(dt, 1.3)) es.pause = 0.8 + Math.random();
        break;
      case 'turn':
        es.t += dt;
        if (es.t >= es.dur) { es.state = es.suite; es.hx = Math.sin(es.h1); es.hz = Math.cos(es.h1); es.pathT = 0; core.tourneNet(es.h1); }
        break;
      case 'chase': {
        es.near = clampv(1 - dist / 11, 0, 1); es.pathT -= dt;
        if (seen) es.last = cellOf(p.x, p.z);
        else if (!es.route || !es.route.length) { es.state = 'search'; es.pause = 1.2; break; }   // perdu de vue : elle va au dernier endroit puis cherche
        if (seen && dist < 1.6 && es.calm <= 0) { startStrike(); break; }
        const sp = dist < 3 ? 1.3 : 3.4 + 0.2 * es.hits;                             // tout près elle ralentit : tu as le temps de frapper le premier
        if (seen && voieLibre(p)) { es.route = null; if (dist > 0.9) { es.hx = (p.x - es.x) / dist; es.hz = (p.z - es.z) / dist; es.x += es.hx * sp * dt; es.z += es.hz * sp * dt; wallPush(es); } }
        else { if (es.pathT <= 0 && es.last) { es.pathT = 0.4; routeTo(es.last); } follow(dt, sp); }
        break; }
      case 'windup':
        es.near = 1; es.t += dt;
        if (es.t >= es.hitAt && (!es.done || es.failed)) { es.done = true; es.failed = false; getCut(); }
        if (es.t >= es.dur + 1.6) { es.state = 'search'; es.route = null; es.pause = 0.5; es.calm = 1.5; es.last = null; es.unseen = 0; es.happy = 14; }   // elle savoure : profites-en pour fuir
        break;
      case 'hurt':
        es.t += dt;
        if (es.t >= es.dur) { es.state = 'getup'; es.t = 0; es.dur = core.duree(es.hits >= 2 ? 'getUpFast' : 'getUpSlow') || 1.8; core.rejouer(); }
        break;
      case 'getup':
        es.t += dt;
        if (es.t >= es.dur) {
          if (dist < 2.8 && st.down <= 0 && los(es.x, es.z, p.x, p.z)) startStrike();   // tu es resté collé à elle : elle riposte tout de suite
          else { es.state = 'search'; es.route = null; es.pause = 1; es.last = null; es.unseen = 0; }   // sinon elle ne sait plus où tu es
        }
        break;
      default: es.near = 0;
    }
  }

  // ── boutons de contre-attaque (visibles seulement pendant son attaque) ──
  const padCss = 'position:absolute;bottom:22%;width:92px;height:92px;border-radius:50%;border:2px solid rgba(255,220,225,.85);background:rgba(120,0,20,.45);color:#fff;font:700 38px/88px Georgia,serif;text-align:center;pointer-events:auto;cursor:pointer;z-index:9;display:none;touch-action:none;user-select:none;';
  const padL = mk(padCss + 'left:8%'), padR = mk(padCss + 'right:8%'); padL.textContent = '◀'; padR.textContent = '▶';
  const glintEl = mk('position:absolute;top:30%;width:9px;height:34%;background:linear-gradient(transparent,#fff,transparent);box-shadow:0 0 26px 9px rgba(255,40,70,.8);pointer-events:none;z-index:8;display:none');
  function pads(on) {
    padL.style.display = padR.style.display = glintEl.style.display = on ? 'block' : 'none';
    if (on) { glintEl.style.left = bladeSide() < 0 ? '3%' : 'auto'; glintEl.style.right = bladeSide() > 0 ? '3%' : 'auto'; }
  }
  [[padL, -1], [padR, 1]].forEach(function(a) { a[0].addEventListener('pointerdown', function(e) { e.preventDefault(); e.stopPropagation(); counter(a[1]); }); });
  addEventListener('keydown', function(e) { if (e.code === 'ArrowLeft' || e.code === 'KeyA') counter(-1); else if (e.code === 'ArrowRight' || e.code === 'KeyD') counter(1); });   // KeyA = touche Q sur un clavier AZERTY
  addEventListener('mousedown', function(e) { if (document.pointerLockElement && (e.button === 0 || e.button === 2)) counter(e.button === 0 ? -1 : 1); }, true);

  function wallPush(o) {                                                              // repousse hors des murs (pour toi comme pour elle)
    const h = WT / 2, c = cellOf(o.x, o.z);
    for (let i = c[0] - 1; i <= c[0] + 2; i++) for (let j = c[1] - 1; j <= c[1] + 2; j++) {
      const x = cxOf(i), z = czOf(j);
      if (!(i === 0 && j === 1) && wallN(i, j) && !(solid(i, j) && solid(i, j - 1))) pushBox(o, x - CS / 2 - h, x + CS / 2 + h, z - CS / 2 - h, z - CS / 2 + h);
      if (wallW(i, j) && !(solid(i, j) && solid(i - 1, j))) pushBox(o, x - CS / 2 - h, x - CS / 2 + h, z - CS / 2 - h, z + CS / 2 + h);
    }
  }
  function openDoor() {
    st.doorOpen = true; st.doorTarget = 1.95; sfx.unlock(); ensureChunks(0, czOf(0), true); startMusic(); hint('', 0.01);
  }

  return {
    scene: S, fog: 0x000000, isAsile: true, speed: 0.55, noJump: true,
    get frozen() { return es.state === 'windup' && es.t < es.hitAt || st.down > 0 || st.mode === 'end'; },
    reset() { resetAll(); },
    // ── sauvegarde : tout ce que tu as fait dans l'asile ──
    getSave() {
      return { st: Object.assign({}, st), es: Object.assign({}, es, { pt: 0 }), song: st.musicOn ? music.currentTime : 0 };
    },
    setSave(d) {                                                  // à appeler juste après reset()
      if (!d || !d.st || d.st.v !== 2) return;                    // ancienne sauvegarde (interrupteurs) : on recommence proprement
      Object.assign(st, d.st, { flash: 0, shake: 0, rattleT: 0, nr: -1, musicOn: false, mf: false, placed: true, dip: 0 });
      if (d.es) Object.assign(es, d.es, { pt: 0, spd: 0 });
      st.doorA = st.doorTarget; doorPivot.rotation.y = st.doorA;
      applyLift(); setRoomLit(1); showKnife(); hud();
      clearChunks(); room.visible = !st.doorShut;
      if (es.state === 'windup') { es.state = 'search'; es.route = null; es.calm = 2; }
      if (st.cut > 0) { clawC.width = innerWidth; clawC.height = innerHeight; clawC.style.display = 'block'; }
      if (d.st.musicOn) {
        startMusic();
        const at = d.song || 0;
        try { music.currentTime = at; } catch (e) { /* pas encore chargée */ }
        music.addEventListener('loadedmetadata', function() { music.currentTime = at; }, { once: true });
        const again = function() { removeEventListener('pointerdown', again, true); removeEventListener('keydown', again, true); if (music.paused) music.play().catch(function() {}); };
        addEventListener('pointerdown', again, true); addEventListener('keydown', again, true);   // le navigateur bloque le son avant un premier geste
      }
    },
    click(ray) {
      S.updateMatrixWorld(true); rc.ray.copy(ray);
      if (st.mode === 'cell' && !st.doorOpen) {
        rc.far = 3.2;
        if (!st.knife && rc.ray.distanceToPoint(floorKnife.position) < 0.45 && rc.ray.origin.distanceTo(floorKnife.position) < 3) { st.knife = true; showKnife(); sfx.click(); hint('You took the knife.', 3); return true; }
        if (!rc.intersectObject(doorPivot, true).length) return false;
        if (es.state === 'watch') { flee(); return true; }
        if (!st.knife) { st.rattleT = 0.5; sfx.rattle(); hint('Not without something to defend yourself…', 4); return true; }
        openDoor(); return true;
      }
      if (!st.knife || st.mode !== 'maze' || st.down > 0 || st.swing > 0) return false;
      if (es.state === 'windup') return true;                        // pendant son attaque : ce sont les boutons gauche / droite qui comptent
      st.swing = 0.35; st.swingS = 1; noise(0.12, 0.3, 5000);
      const o = rc.ray.origin, cible = new THREE.Vector3(es.x, 1.1, es.z), aim = rc.ray.direction, to = cible.clone().sub(o);
      const flat = Math.hypot(to.x, to.z), al = Math.hypot(aim.x, aim.z) || 1;
      const face = (to.x * aim.x + to.z * aim.z) / (flat * al || 1);
      if (st.doorShut && flat < 2.5 && face > 0.88 && los(o.x, o.z, es.x, es.z) && (es.state === 'search' || es.state === 'chase' || es.state === 'turn')) playerHits();
      return true;
    },
    collide(p) {
      collideAll(p);
      if (st.doorShut && es.state !== 'hurt' && es.state !== 'dead') {    // on ne passe pas à travers elle
        const dx = p.x - es.x, dz = p.z - es.z, d = Math.hypot(dx, dz);
        if (d > 0.001 && d < 0.6) { p.x = es.x + dx / d * 0.6; p.z = es.z + dz / d * 0.6; collideAll(p); }
      }
    },
    update(dt, p, cp) {
      lastFrame = performance.now(); dripTime.value += dt;
      core.update(dt);
      st.t += dt; const t = st.t;
      let white = 0, exit = false;
      // au réveil : on te pose au milieu de la grande salle, face à la porte
      if (!st.placed) { st.placed = true; if (st.mode === 'cell' && !st.doorOpen && st.t < 1) { p.x = 0; p.z = 2.3; p.yaw = 0; p.pitch = 0.02; } }
      if (st.mode === 'cell' && room.visible) {
        st.flk -= dt; if (st.flk <= 0) { st.flk = 9 + Math.random() * 14; st.dip = 0.16; }
        if (st.dip > 0) { st.dip -= dt; setRoomLit(st.dip > 0 ? 0.8 + 0.2 * Math.abs(Math.sin(t * 55)) : 1); } else if (st.litV !== 1) setRoomLit(1);
      }
      if (subT > 0) { subT -= dt; if (subT <= 0) subEl.style.opacity = '0'; } if (hintT > 0) { hintT -= dt; if (hintT <= 0) hintEl.style.opacity = '0'; }
      if (st.rattleT > 0) st.rattleT -= dt;
      st.doorA += (st.doorTarget - st.doorA) * Math.min(1, dt * (st.doorShut ? 14 : 3.4));
      doorPivot.rotation.y = st.doorA + (st.rattleT > 0 ? Math.sin(t * 60) * 0.012 : 0);
      if (st.doorShut && room.visible && st.doorA < 0.04) room.visible = false;
      const inTunnel = st.doorOpen && (st.mode !== 'cell' || p.z < RZN - 1.0); floorM.visible = ceilM.visible = inTunnel;

      if (st.mode === 'cell') {
        if (es.state === 'watch' && !st.doorOpen && p.z < RZN + 1.7 && Math.abs(p.x) < 1.4) flee();       // tu t'approches : elle s'enfuit, sans un mot
        if (st.doorOpen && p.z < RZN - 1.7) {                                        // tu franchis la porte : elle claque
          st.mode = 'maze'; st.doorShut = true; st.doorTarget = 0; sfx.thud(); st.shake = 0.45; dropChunk(ckey(0, 0)); hud();
        }
      }
      if (st.doorOpen) { ensureChunks(p.x, p.z, false); floorM.position.set(Math.round(p.x / 3) * 3, -0.02, Math.round(p.z / 3) * 3); ceilM.position.set(floorM.position.x, WH, floorM.position.z); }

      if (st.mode === 'end') {
        st.endT += dt; const a = st.endT; es.near = 0;                                 // elle reste au sol, bien visible
        if (a > 1.8 && !st.l1) { st.l1 = true; say('end1'); }
        if (a > 5.0 && !st.l2) { st.l2 = true; say('end2'); }
        if (a > 8.2 && !st.l3) { st.l3 = true; say('end3'); }
        if (a > 11.4) { white = clampv((a - 11.4) / 1.8, 0, 1); if (!st.mf) { st.mf = true; fadeMusic(0, 1800); } }
        if (a > 13.4) { exit = true; white = 1; }
      } else {
        esUpdate(dt, p, t);
        st.idleSay -= dt; if (es.state === 'search' && st.doorShut && st.idleSay <= 0 && subT <= 0) { st.idleSay = 24 + Math.random() * 16; say(IDLE[(Math.random() * IDLE.length) | 0]); }
        const nk = es.near; if (nk > 0.25) { st.beat = (st.beat || 0) - dt; if (st.beat <= 0) { st.beat = 0.95 - nk * 0.5; sfx.beat(nk); } }
      }
      esApply(cp, t);
      // pendant son attaque : ton regard se tourne vers elle
      if (es.state === 'windup' && es.t < es.hitAt) {
        let d = Math.atan2(-(es.x - p.x), -(es.z - p.z)) - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
        p.yaw += d * Math.min(1, dt * 9); p.pitch += (0.02 - p.pitch) * Math.min(1, dt * 6);
      }
      // tu tombes puis tu te relèves tout seul
      if (st.down > 0) {
        st.down = Math.max(0, st.down - dt); const a = 1.5 - st.down, k = a < 0.25 ? a / 0.25 : a < 0.7 ? 1 : Math.max(0, 1 - (a - 0.7) / 0.8);
        cp.y -= 0.95 * k; p.pitch = 0.02 + 0.3 * k;
      }
      if (st.cut > 0) { st.cut -= dt; drawCut(); if (st.cut <= 0) clawC.style.display = 'none'; }
      redEl.style.transition = 'none'; redEl.style.opacity = String(clampv((st.cut - 1.0) * 0.8, 0, 0.3));
      if (st.flash > 0) { st.flash = Math.max(0, st.flash - dt * 1.4); flashEl.style.opacity = String(st.flash); } else if (flashEl.style.opacity !== '0') flashEl.style.opacity = '0';
      if (st.shake > 0) { st.shake = Math.max(0, st.shake - dt * 1.2); cp.x += (Math.random() - 0.5) * st.shake * 0.14; cp.y += (Math.random() - 0.5) * st.shake * 0.14; }
      glint.material.opacity = 0.3 + 0.25 * Math.sin(t * 3);
      drawHand(dt, p, cp);
      const nr = Math.round(es.near * 20) / 20; if (nr !== st.nr) { st.nr = nr; dvEl.style.background = 'radial-gradient(ellipse at center,rgba(0,0,0,0) ' + (34 - nr * 14) + '%,rgba(' + Math.round(8 + nr * 120) + ',0,2,' + (0.66 + nr * 0.26).toFixed(2) + ') 100%)'; }
      return { exit: exit, white: white };
    }
  };
}
