// world-looser-girl/finally-mine/places/final_stage.js : FINALLY MINE (ex « final stage »), le monde de la yandere (Es).
// Plus lié au Dreamcore ni à home : chargé par finally-mine/play.html (import { buildAsile } from './places/final_stage.js').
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
//  0) AU DÉBUT : un rêve flou. Tu es allongé sur le lit de la cellule capitonnée, Es se penche, s'assoit sur toi, les mains sur les joues, puis tu te réveilles
//     debout au milieu de la salle, face à la porte, et elle te regarde par la vitre. (Entrée ou Espace : passer le rêve, après 3 s.)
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
    scare() { noise(1.6, 1.0, 7000); tone(1300, 260, 0.7, 'sawtooth', 0.45); tone(2600, 1900, 0.35, 'square', 0.18); tone(55, 22, 1.1, 'sine', 1.0); setTimeout(function() { noise(0.5, 0.8, 1500); tone(70, 25, 0.8, 'sine', 0.9); tone(900, 200, 0.4, 'sawtooth', 0.3); }, 170); },   // jumpscare : bruit blanc, cri, grosse basse, puis un 2e choc
    beat(v) { tone(68, 38, 0.13, 'sine', 0.6 * v); }
  };

  // ───────────────────────── Es (modèle 3D + voix) : tout est dans engine/yandere-core.js ─────────────────────────
  const core = createYandere(S, { volume: gvol, voiceBase: env.voiceBase });
  const LINES = core.lines;
  const HURT = ['guard', 'why'], IDLE_ONCE = ['whisper', 'loveEvery'], SLEEP = ['sleep1', 'sleep2', 'sleep3'];   // chaque réplique de IDLE_ONCE n'est dite qu'une fois
  const voiceLen = id => core.voiceLen(id);
  const stopVoice = () => core.stop();
  const speak = id => { if (VOICE) core.say(id); };
  const laugh = () => { if (VOICE) core.laugh(); };
  // Les répliques à dire AVANT la dernière attaque : elle ne peut pas t'attraper (ni être vaincue) tant qu'il en manque une.
  const WIN_NEED = ['whisper', 'loveEvery', 'guard', 'why', 'behind', 'here'], LOSE_NEED = WIN_NEED.concat(['anything', 'loveDeath']);
  // Scénario : chaque réplique a sa place. Avant le 1er coup : whisper. Avant le 2e : loveEvery. Avant le 3e (final) : anything, loveDeath, puis le bluff « behind » -> « here ».
  const PRE_NEED = [['whisper'], ['loveEvery'], []], SCRIPT = [['whisper', 0], ['loveEvery', 1], ['anything', 2], ['loveDeath', 2]];   // [réplique, nombre de coups reçus minimum pour qu'elle la dise]
  const blockedNow = () => { const c = st.caught || 0; return c >= CATCH_END - 1 ? finalBlocked() : need(PRE_NEED[c] || []).length > 0; };   // vrai : elle n'a pas encore le droit d'attaquer
  const nextLine = () => { const c = st.caught || 0; for (let k = 0; k < SCRIPT.length; k++) if (!(st.said && st.said[SCRIPT[k][0]]) && c >= SCRIPT[k][1]) return SCRIPT[k][0]; return null; };
  const SKIP_REVE = false;                  // true = Entrée / Espace passe le rêve (mais alors sleep1-3 ne sont pas dits)
  let vEnd = 0, vNoFile = false; const vq = [];   // vq : répliques en attente (jamais coupées : chacune attend la fin de la précédente)
  const voiceBusy = () => core.isPlaying() || (vNoFile && performance.now() < vEnd);
  const sayLater = id => { vq.push(id); };
  const need = list => list.filter(id => !(st.said && st.said[id]));
  const finalBlocked = () => (st.caught || 0) >= CATCH_END - 1 && need(LOSE_NEED).length > 0;

  // ───────────────────────── interface : sous-titres, griffures, écran rouge, compteur ─────────────────────────
  const mk = (css, parent) => { const d = document.createElement('div'); d.style.cssText = css; (parent || ui).appendChild(d); return d; };
  const subEl = mk('position:absolute;left:50%;top:62%;transform:translateX(-50%);width:min(86vw,880px);text-align:center;font:italic 600 clamp(20px,3.1vw,34px)/1.35 Georgia,"Times New Roman",serif;color:#ffe3e8;text-shadow:0 0 14px #ff2a55,0 0 3px #000,0 2px 6px #000;opacity:0;transition:opacity .5s ease;pointer-events:none;z-index:8');
  const hudEl = mk('position:absolute;left:50%;top:14px;transform:translateX(-50%);font:600 13px/1 Georgia,serif;letter-spacing:.18em;text-transform:uppercase;color:#c9788a;text-shadow:0 0 8px #5a0010;opacity:0;transition:opacity 1s ease;pointer-events:none;z-index:8');
  const hintEl = mk('position:absolute;left:50%;bottom:11%;transform:translateX(-50%);font:600 14px/1.3 Georgia,serif;letter-spacing:.08em;color:#d8dadd;text-shadow:0 0 6px #000;opacity:0;transition:opacity .8s ease;pointer-events:none;z-index:8');
  const redEl = mk('position:absolute;inset:0;background:#6d0008;opacity:0;pointer-events:none;z-index:7');
  const flashEl = mk('position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:7');
  const clawC = document.createElement('canvas'); clawC.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:7;display:none'; ui.appendChild(clawC);      // trace de la lame
  const blurEl = mk('position:absolute;inset:0;pointer-events:none;z-index:6;display:none;-webkit-mask-image:radial-gradient(ellipse at 50% 42%,rgba(0,0,0,0) 14%,rgba(0,0,0,1) 64%);mask-image:radial-gradient(ellipse at 50% 42%,rgba(0,0,0,0) 14%,rgba(0,0,0,1) 64%)');   // flou sur les bords (le centre reste net)
  const fullEl = mk('position:absolute;inset:0;pointer-events:none;z-index:6;display:none');                                                                                       // flou sur tout l'écran (au réveil)
  const tintEl = mk('position:absolute;inset:0;pointer-events:none;z-index:6;opacity:0;background:radial-gradient(ellipse at 50% 45%,rgba(0,0,0,0) 35%,rgba(90,60,130,.55) 100%)');   // teinte violette du rêve
  const gateEl = mk('position:absolute;inset:0;background:#000;color:#f3d6de;display:none;align-items:center;justify-content:center;text-align:center;padding:24px;font:600 clamp(15px,2.2vw,22px)/1.6 Georgia,serif;letter-spacing:.04em;z-index:30;pointer-events:none;white-space:pre-line');
  const blackEl = mk('position:absolute;inset:0;background:#000;opacity:1;pointer-events:none;z-index:7');
  let subT = 0, hintT = 0, fallRed = 0, sub = null;
  // Un long texte n'est jamais affiché d'un bloc : il est découpé en petits morceaux (une phrase ou une moitié de phrase), affichés l'un après l'autre au rythme de la voix.
  const SUB_MAX = 48;   // nombre max de caractères par morceau (baisse-le pour des sous-titres encore plus courts)
  function chunkText(tx) {
    const parts = (tx.match(/[^.?!…,;—]+(?:[.?!…,;—]+\s*)?/g) || [tx]).map(function(x) { return x.trim(); }).filter(Boolean), out = []; let cur = '';
    parts.forEach(function(x) {
      if (cur && (cur + ' ' + x).length <= SUB_MAX && (!/[.?!]$/.test(cur) || cur.length < 16)) cur += ' ' + x;
      else { if (cur) out.push(cur); cur = x; }
    });
    if (cur) out.push(cur);
    const cut = function(c) {                                                         // un morceau encore trop long : on coupe à l'espace le plus proche du milieu
      if (c.length <= SUB_MAX + 6 || c.indexOf(' ') < 0) return [c];
      let k = -1, best = 1e9; for (let n = 0; n < c.length; n++) if (c[n] === ' ' && Math.abs(n - c.length / 2) < best) { best = Math.abs(n - c.length / 2); k = n; }
      return cut(c.slice(0, k)).concat(cut(c.slice(k + 1)));
    };
    return out.reduce(function(a, c) { return a.concat(cut(c)); }, []);
  }
  const FM_LOG = (...a) => { try { console.info('[Finally mine]', ...a); } catch (e) { /* rien */ } };   // journal de la partie (console F12) : mets false pour couper
  function say(id) { FM_LOG('réplique', id, '| coups reçus :', st.caught || 0, '| il manque :', (typeof LOSE_NEED !== 'undefined' ? LOSE_NEED.filter(function(k) { return !(st.said && st.said[k]); }).join(',') : '?'));                                                                 // affiche + prononce la réplique, renvoie sa durée (s)
    const len = voiceLen(id); const tx = LINES[id] === undefined ? id : LINES[id];
    const ch = tx ? chunkText(tx) : [], tot = ch.reduce(function(a, c) { return a + c.length + 8; }, 0) || 1; let acc = 0;
    sub = ch.length ? { ch: ch, cum: ch.map(function(c) { acc += c.length + 8; return acc / tot; }), age: 0, len: len, file: VOICE && core.has(id), started: false, i: 0 } : null;
    subEl.textContent = ch[0] || ''; subEl.style.opacity = ch.length ? '1' : '0'; subT = len + 0.7; speak(id); (st.said || (st.said = {}))[id] = true; vNoFile = !VOICE || !core.has(id); vEnd = performance.now() + (len + 0.3) * 1000; return len;
  }
  function subUpdate(dt) {                                                           // choisit le morceau à afficher selon l'avancement réel de la voix
    if (!sub) return; sub.age += dt; let pr;
    if (sub.file) { const q = core.progress(); if (q >= 0) sub.started = true; pr = sub.started ? (q >= 0 ? q : 1) : (sub.age > 3 ? Math.min(1, (sub.age - 3) / sub.len) : 0); }
    else pr = sub.age / sub.len;
    let i = 0; while (i < sub.cum.length - 1 && pr >= sub.cum[i]) i++;
    if (i !== sub.i) { sub.i = i; subEl.textContent = sub.ch[i]; }
  }
  function scare(lvl) {                                                              // jumpscare : 2 = gros (flashs qui clignotent blanc/rouge, cri, grosse basse, forte secousse), 1 = petit
    if (lvl >= 2) { st.flash = 1; st.shake = Math.max(st.shake, 1.1); st.strobe = { t: 0 }; sfx.scare(); }
    else { st.flash = Math.max(st.flash, 0.5); st.shake = Math.max(st.shake, 0.6); sfx.sting(); sfx.thud(); }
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
  // Capitonnage : une grille de coussins bombés gris-bleu séparés par des coutures sombres (cellule d'isolement). Beaucoup moins lumineux que l'ancienne chambre blanche.
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function coussins(g, w, h, nx, ny, hi, lo, seam, seed) {
    g.fillStyle = seam; g.fillRect(0, 0, w, h);
    const cw = w / nx, ch = h / ny, r = rng(seed || 11), m = Math.min(cw, ch) * 0.035;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = i * cw, y = j * ch, gr = g.createRadialGradient(x + cw * 0.5, y + ch * 0.4, 1, x + cw * 0.5, y + ch * 0.5, Math.max(cw, ch) * 0.75);
      gr.addColorStop(0, hi); gr.addColorStop(1, lo);
      rr(g, x + m, y + m, cw - 2 * m, ch - 2 * m, Math.min(cw, ch) * 0.22); g.fillStyle = gr; g.fill();
      g.fillStyle = 'rgba(0,0,0,' + (r() * 0.07).toFixed(3) + ')'; g.fill();
    }
    for (let k = 0; k < w * h / 90; k++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.05)'; g.fillRect(r() * w, r() * h, 1.5, 1.5); }   // grain du tissu
  }
  const wallM = bake(canvasTex(1050, 525, function(g, w, h) {
    coussins(g, w, h, 15, 7, '#a9b4c0', '#76828f', '#545e69', 11); edgeShade(g, w, h, 'b', h * 0.22, 0.24); edgeShade(g, w, h, 't', h * 0.14, 0.18); edgeShade(g, w, h, 'l', w * 0.04, 0.14); edgeShade(g, w, h, 'r', w * 0.04, 0.14);
  }, null));
  const floorRM = bake(canvasTex(504, 504, function(g, w, h) {
    coussins(g, w, h, 12, 12, '#a0abb7', '#78848f', '#58626d', 23); ['l', 'r', 't', 'b'].forEach(function(sd) { edgeShade(g, w, h, sd, w * 0.14, 0.24); });
  }, null));
  const ceilRM = bake(canvasTex(504, 504, function(g, w, h) {
    coussins(g, w, h, 12, 12, '#8a95a1', '#5f6a76', '#454e58', 37); ['l', 'r', 't', 'b'].forEach(function(sd) { edgeShade(g, w, h, sd, w * 0.12, 0.2); });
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
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.45), new THREE.MeshBasicMaterial({ color: 0xaab7c4, fog: false, toneMapped: false })); panel.rotation.x = PI / 2; panel.position.set(0, RH - 0.006, RCZ); room.add(panel);

  // la porte : blanc cassé, petite vitre transparente (charnière à gauche, elle s'ouvre vers le tunnel)
  const doorMat = new THREE.MeshBasicMaterial({ color: 0x8d98a5, fog: false }), frameMat = new THREE.MeshBasicMaterial({ color: 0x6f7a86, fog: false });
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

  // ───────────────────────── le lit : celui de l'image (petit lit bas capitonné, drap froissé, oreiller), tête contre le mur du fond ─────────────────────────
  const BX = 2.3, BZ0 = 3.75, BZ1 = 5.75, BW = 1.0, BTOP = 0.58, BZH = 5.2;      // BZH = où est ta tête quand tu es allongé
  const bedMats = [];
  function litBox(w, h, d, x, y, z, hex, tex) {                                   // boîte avec un faux éclairage cuit dans les couleurs de chaque face
    const base = new THREE.Color(hex), fac = [0.82, 0.74, 1.0, 0.55, 0.9, 0.7];   // +x −x +y −y +z −z
    const mats = fac.map(function(f, i) { const m = new THREE.MeshBasicMaterial({ color: base.clone().multiplyScalar(f), fog: false }); if (tex && tex[i]) m.map = tex[i]; m.userData.base = m.color.clone(); bedMats.push(m); return m; });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats); mesh.position.set(x, y, z); room.add(mesh); return mesh;
  }
  function shadeGeo(geo, hex) {                                                    // couleurs de sommet = ombrage doux selon la pente
    const c = new THREE.Color(hex), n = geo.attributes.normal, col = new Float32Array(n.count * 3);
    for (let i = 0; i < n.count; i++) { const k = 0.6 + 0.4 * clampv(n.getY(i) * 0.7 + n.getX(i) * 0.2 + n.getZ(i) * 0.25 + 0.35, 0, 1); col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k; }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  function bedMat() { const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }); m.userData.base = m.color.clone(); bedMats.push(m); return m; }
  (function buildBed() {
    const longT = canvasTex(512, 104, function(g, w, h) { coussins(g, w, h, 10, 2, '#e6ebf0', '#b4bcc6', '#8c96a1', 5); }, null), endT = canvasTex(204, 104, function(g, w, h) { coussins(g, w, h, 4, 2, '#e6ebf0', '#b4bcc6', '#8c96a1', 6); }, null);
    litBox(BW, 0.42, 2.0, BX, 0.21, 4.75, 0xc9d1d9, [longT, longT, null, null, endT, endT]);        // socle capitonné
    litBox(BW - 0.04, 0.16, 1.94, BX, 0.5, 4.75, 0xc3cbd3, null);                                     // matelas
    const pg = new THREE.SphereGeometry(1, 22, 14); shadeGeo(pg, 0xc9d1d9); pg.scale(0.3, 0.075, 0.22);
    const pillow = new THREE.Mesh(pg, bedMat()); pillow.position.set(BX, 0.64, 5.4); pillow.rotation.y = 0.06; room.add(pillow);
    const sg = new THREE.PlaneGeometry(BW - 0.01, 1.3, 26, 32); sg.rotateX(-PI / 2); const sp = sg.attributes.position;       // drap froissé, qui retombe sur le côté
    for (let i = 0; i < sp.count; i++) {
      const x = sp.getX(i), z = sp.getZ(i);
      let y = 0.012 * Math.sin(x * 11 + z * 4) + 0.018 * Math.sin(z * 6 + 1) * Math.cos(x * 5) + 0.055 * Math.exp(-Math.pow((z + 0.35) / 0.2, 2)) * (0.5 + 0.5 * Math.sin(x * 7));
      y -= Math.max(0, Math.abs(x) - 0.4) * 1.5; sp.setY(i, y);
    }
    sg.computeVertexNormals(); shadeGeo(sg, 0xbfc8d1);
    const sheet = new THREE.Mesh(sg, bedMat()); sheet.position.set(BX, BTOP + 0.005, 4.5); room.add(sheet);
  })();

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
      case 'search': return es.spd > 3.2 ? core.animPour('chasse') : es.spd > 0.3 ? core.animPour(es.happy > 0 ? 'chill' : 'patrouille') : 'idle';   // WalkingHappy / WalkingSerious
      case 'turn': return core.animPour('tourne', es.atkT);                         // Left Turn / Right Turn
      case 'windup': return (es.done && es.t > es.hitAt + 0.35 && st.mode !== 'end' && (st.caught || 0) < CATCH_END) ? core.animPour('rire') : core.animPour('attaque', es.atk);   // après le coup qui te touche : elle rit (Laughing.fbx)                         // StabbingLeft / StabbingRight
      case 'hurt': case 'dead': return core.animPour('touchee', es.stunS);            // Falling Down / Knocked Down
      case 'getup': return core.animPour('releve', es.hits >= 2);                     // lentement après la 1re touche, vite après la 2e
      default: return 'idle';
    }
  }
  function esApply(cam, t) {
    if (st.intro > 0 && dream.args) { es.x = BX; es.z = 4.95; es.y = 1.35; es.vis = dream.args.opacity; }   // (si le modèle n'est pas chargé : les yeux roses flottent au-dessus de toi)
                                                         // pose les deux yeux autour de (x, y, z), tournés vers la caméra
    const dx = cam.x - es.x, dz = cam.z - es.z, d = Math.hypot(dx, dz) || 1, sx = -dz / d * 0.075, sz = dx / d * 0.075;
    const blink = es.blink > 0 ? Math.abs(1 - es.blink / 0.16 * 2) : 1, sc = 0.13 + Math.min(d, 40) * 0.011;
    eyeSprites[0].position.set(es.x + sx, es.y, es.z + sz); eyeSprites[1].position.set(es.x - sx, es.y, es.z - sz);
    eyeSprites.forEach(function(s) { s.scale.set(sc, sc * 0.73 * Math.max(0.08, blink), 1); });
    const o = clampv(es.vis * (d > 46 ? 0 : 1), 0, 1); eyeMats[0].opacity = eyeMats[1].opacity = 0;   // plus de substitut : seul le vrai modèle d'Es s'affiche
    fig.position.set(es.x, es.y - 0.6, es.z); figMat.opacity = 0; figMat.rotation = Math.sin(t * 1.7) * 0.05;
    // le vrai modèle remplace les yeux dès qu'il est chargé (les yeux roses restent en secours)
    if (core.ready) {
      eyeMats[0].opacity = eyeMats[1].opacity = figMat.opacity = 0;
      if (st.intro > 0 && dream.args) { core.sit(dream.args); return; }
      if (st.mode === 'end' && st.endArgs) { core.sit(st.endArgs); return; }   // fin : elle est sur toi, les mains plaquées au sol
      const now = performance.now(), dtm = es.pt ? Math.min(0.2, (now - es.pt) / 1000) : 0;      // vitesse réelle d'Es (m/s) : l'animation s'y cale, ses pieds ne glissent plus
      if (dtm > 0.001) es.spd += (Math.hypot(es.x - es.px, es.z - es.pz) / dtm - es.spd) * 0.25;
      es.pt = now; es.px = es.x; es.pz = es.z;
      // elle regarde devant elle ; vers toi seulement pour attaquer (ou derrière la vitre)
      core.regard = (es.state === 'windup' || es.state === 'watch' || es.stare > 0) ? Math.atan2(cam.x - es.x, cam.z - es.z)
        : es.state === 'turn' ? es.h0 + (ecart(es.h1, es.h0) - core.angle(es.atkT < 0 ? 'turnLeft' : 'turnRight')) * clampv(es.t / es.dur, 0, 1)
        : (es.state === 'hurt' || es.state === 'getup' || es.state === 'dead') ? null : Math.atan2(es.hx, es.hz);
      core.fixer = (es.state === 'windup' || es.state === 'watch' || es.stare > 0);      // sa tête ne te suit que quand elle t'attaque (de face) ou te regarde derrière la vitre
      core.pose(es.x, es.z, cam, esAnim(), o, es.spd);
    }
  }

  // ───────────────────────── ton couteau : par terre dans la chambre, puis dans ta main ─────────────────────────
  const floorKnife = creerCouteau(); floorKnife.position.set(-2.5, 0.03, 4.3); floorKnife.rotation.set(PI / 2, 0, 0.7); floorKnife.scale.setScalar(1.25); S.add(floorKnife);
  const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(64, 64, function(g) { puff(g, 32, 32, 30, 0.9, '255,70,90'); }), transparent: true, depthWrite: false, fog: false, opacity: 0.5 }));
  glint.position.set(-2.5, 0.08, 4.3); glint.scale.set(0.5, 0.5, 1); S.add(glint);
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
    if (!st.intro && room.visible) pushBox(p, BX - BW / 2 - 0.02, BX + BW / 2 + 0.02, BZ0, BZ1);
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
  function setRoomLit(v) { st.litV = v; roomMats.forEach(function(m) { m.color.setScalar(v); }); bedMats.forEach(function(m) { m.color.copy(m.userData.base).multiplyScalar(v); }); }
  function showKnife() { floorKnife.visible = glint.visible = false; }   // plus de couteau à ramasser : la porte s'ouvre directement
  function hud() { hudEl.style.opacity = '0'; }   // plus de compteur de blessures
  function resetAll() {
    clearChunks();
    Object.assign(st, { v: 2, mode: 'cell', t: 0, doorOpen: false, doorShut: false, doorA: 0, doorTarget: 0, rattleT: 0, lift: 0, endT: 0, flash: 0, shake: 0, musicOn: false, mf: false, idleSay: 20, nr: -1, beat: 0, flk: 6, dip: 0, placed: false, intro: 1, it: 0, wk: 0, skip: false, caught: 0,
      knife: false, swing: 0, swingS: 1, down: 0, cut: 0, cutS: 1, l1: false, l2: false, l3: false, tW: 0, asy: 0, idleN: 0, ghost: null, said: {}, huntT: 12, ambushes: 0, endPose: false, endArgs: null, endA: null, stCd: 0 });
    doorPivot.rotation.y = 0; applyLift(); setRoomLit(1); floorM.visible = ceilM.visible = false; room.visible = true;
    Object.assign(es, { state: 'watch', vis: 0, route: null, goal: null, near: 0, happy: 0, hits: 0, last: null, unseen: 0, pathT: 0, pause: 0, calm: 0, t: 0, done: false, spd: 0, pt: 0, hx: 0, hz: 1, fadeT: 0, stare: 0, spotted: false });
    esPlace(0, RZN - 0.85, 1.56); showKnife(); handKnife.visible = false; pads(false);
    redEl.style.transition = 'none'; redEl.style.opacity = '0'; flashEl.style.opacity = '0'; clawC.style.display = 'none'; subEl.style.opacity = '0'; sub = null; hintEl.style.opacity = '0'; hudEl.style.opacity = '0';
    stopVoice(); vq.length = 0; vEnd = 0; fallRed = 0; sub = null; dreamReset(true);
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
    return false;   // plus d'animations de virage Mixamo : elle pivote simplement vers là où elle va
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
    else { es.state = 'hurt'; es.dur = core.duree(es.stunS < 0 ? 'fall' : 'knocked') || 1.6; const h = HURT[es.hits - 1]; if (!(st.said && st.said[h])) sayLater(h); }
    hud();
  }
  function startStrike() {
    es.state = 'windup'; es.t = 0; es.done = false; es.atk = Math.random() < 0.5 ? -1 : 1; es.route = null; core.rejouer();
    es.dur = core.duree(es.atk < 0 ? 'stabLeft' : 'stabRight') || 1.8; es.hitAt = core.coup(es.atk < 0 ? 'stabLeft' : 'stabRight') || clampv(es.dur * 0.6, 1.0, 1.6);
    scare(1); pads(true);   // jumpscare de l'attaque
    
  }
  // StabbingLeft = sa main gauche = à DROITE de ton écran. On contre donc de l'autre côté.
  const bladeSide = () => es.atk < 0 ? 1 : -1;                                        // côté de l'écran d'où vient sa lame : 1 droite, -1 gauche
  function counter(side) {
    if (es.state !== 'windup' || es.done || !st.knife || performance.now() - lastFrame > 300) return;
    st.swing = 0.35; st.swingS = side; noise(0.12, 0.3, 5000);
    if (side === -bladeSide()) { es.done = true; playerHits(); }
    else { es.done = true; es.hitAt = es.t + 0.1; es.failed = true; pads(false); core.accelerer(); }
  }
  const CATCH_END = 3;   // nombre de fois qu'elle doit t'attraper pour que l'asile se termine (plus de combat : c'est la nouvelle fin)
  function getCut() {
    st.caught = (st.caught || 0) + 1; FM_LOG('elle te touche : coup', st.caught, '/', CATCH_END);
    if (st.caught >= CATCH_END) { st.mode = 'end'; st.endT = 0; try { music.volume = Math.max(0, music.volume * 0.6); } catch (e) { /* rien */ } }
    st.down = 1.5; st.cut = 1.4; st.cutS = bladeSide(); st.shake = 0.45; sfx.thud(); noise(0.25, 0.7, 6000); tone(900, 200, 0.18, 'sawtooth', 0.25); pads(false);
    clawC.width = innerWidth; clawC.height = innerHeight; clawC.style.display = 'block';
    if (st.mode !== 'end') { sayLater('*laugh'); const h = HURT[st.caught - 1]; if (h && !(st.said && st.said[h])) sayLater(h); }   // elle rit, puis « Don't let your guard down » (1re) / « Why can't you love me? » (2e)
    else scare(2);                            // dernière attaque : jumpscare   // attrapée une fois ou deux : elle rit ; la dernière fois, c'est « Are you afraid of me? »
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

  // ── elle se cache : on ne la voit presque jamais. Elle reste derrière un mur près de toi, puis fonce d'un coup ──
  function playerSees(p, maxD) {                                                     // est-elle dans ton champ de vision (devant toi, sans mur) ?
    const dx = es.x - p.x, dz = es.z - p.z, d = Math.hypot(dx, dz); if (d < 0.01) return true; if (d > (maxD || 16)) return false;
    return (dx * -Math.sin(p.yaw) + dz * -Math.cos(p.yaw)) / d > 0.35 && los(p.x, p.z, es.x, es.z);
  }
  function pickHidden(p) {                                                           // une case près de toi, hors de ta vue, de préférence derrière toi
    const pc = cellOf(p.x, p.z), b = bfs(pc[0], pc[1], 7, 500), fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw); let best = null, bs = -1e9;
    b.q.forEach(function(c) {
      const d = b.dist.get(kk(c[0], c[1])); if (d < 2 || d > 5) return;
      const x = cxOf(c[0]), z = czOf(c[1]); if (los(p.x, p.z, x, z)) return;
      const dd = Math.hypot(x - p.x, z - p.z) || 1, sc = -((x - p.x) * fx + (z - p.z) * fz) / dd + Math.random() * 0.8 - d * 0.05;
      if (sc > bs) { bs = sc; best = c; }
    });
    if (!best) { const ring = b.q.filter(function(c) { const d = b.dist.get(kk(c[0], c[1])); return d >= 3 && d <= 6; }); best = ring.length ? ring[(Math.random() * ring.length) | 0] : null; }
    return best;
  }
  function vanishNow(p) {                                                            // tu l'as vue : elle disparaît et réapparaît cachée ailleurs
    const c = pickHidden(p); if (c) esPlace(cxOf(c[0]), czOf(c[1]), 1.56);
    es.route = null; es.pause = 2 + Math.random() * 2; es.vis = 1; es.stare = 0; es.fadeT = 0; es.spd = 0; es.pt = 0; es.lurkX = p.x; es.lurkZ = p.z;
    tone(70, 40, 0.5, 'sine', 0.22);
  }
  function blinkInFront(p) {                                                         // surgit d'un coup devant toi, puis fonce
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), ds = [3.4, 2.8, 2.3];
    for (let k = 0; k < ds.length; k++) {
      const x = p.x + fx * ds[k], z = p.z + fz * ds[k], c = cellOf(x, z);
      if (solid(c[0], c[1]) || !los(p.x, p.z, x, z)) continue;
      esPlace(x, z, 1.56); es.hx = -fx; es.hz = -fz; es.route = null; es.state = 'chase'; es.pathT = 0; es.calm = 0; es.spd = 0; es.pt = 0; es.last = cellOf(p.x, p.z); es.spotted = true;
      scare(2); st.stCd = 9; return true;
    }
    return false;
  }
  function startAmbush(p) {                                                          // embuscade : elle sort de sa cachette et fonce à pleine vitesse
    es.spotted = false; st.ambushes = (st.ambushes || 0) + 1; es.stare = 0;
    if (st.ambushes > 1 && Math.random() < 0.4 && blinkInFront(p)) return;
    es.route = null; es.state = 'chase'; es.pathT = 0; es.calm = 0; es.last = cellOf(p.x, p.z);
  }

  function esUpdate(dt, p, t) {
    if (es.happy > 0) es.happy -= dt;
    es.bt -= dt; if (es.bt <= 0) { es.blink = 0.16; es.bt = 2.5 + Math.random() * 4; } if (es.blink > 0) es.blink -= dt;
    es.y = 1.56; if (!(es.fadeT > 0)) es.vis = 1;
    const dist = Math.hypot(p.x - es.x, p.z - es.z), active = st.mode === 'maze' && st.doorShut;
    const seen = active && st.down <= 0 && !blockedNow();   // (tant qu'il manque une réplique du scénario, elle n'attaque pas : elle se cache)
    if (es.calm > 0) es.calm -= dt; if (st.stCd > 0) st.stCd -= dt;
    if (st.ppx !== undefined && dt > 0) st.pv = (st.pv || 0) + (Math.min(12, Math.hypot(p.x - st.ppx, p.z - st.ppz) / dt) - (st.pv || 0)) * Math.min(1, dt * 3);   // ta vitesse réelle : elle s'y adapte
    st.ppx = p.x; st.ppz = p.z;
    switch (es.state) {
      case 'flee': if (follow(dt, 3.6)) { es.state = 'search'; es.route = null; es.pause = 1; } break;
      case 'search':
        es.near = 0; es.unseen += dt;
        if (!active) {                                                               // avant la porte : elle erre au loin
          if (es.pause > 0) { es.pause -= dt; break; }
          if (!es.route || !es.route.length) routeTo(randomCell(cellOf(es.x, es.z), 3, 8));
          if (follow(dt, 1.3)) es.pause = 0.8 + Math.random();
          break;
        }
        if (es.fadeT > 0) { es.fadeT -= dt; es.vis = clampv(es.fadeT / 0.3, 0, 1); if (es.fadeT <= 0) vanishNow(p); break; }   // elle s'efface sous tes yeux
        if (st.huntT > 0) st.huntT -= dt;
        if (!blockedNow() && st.down <= 0 && es.calm <= 0 && st.huntT <= 0) { startAmbush(p); break; }
        if (playerSees(p, 16)) {
          if (!blockedNow() && st.down <= 0 && es.calm <= 0 && dist < 6) { startAmbush(p); break; }   // tu la vois de près : elle fonce
          es.route = null; es.spd = 0; es.stare += dt;                               // loin : elle reste figée à te fixer, puis disparaît
          es.hx = (p.x - es.x) / (dist || 1); es.hz = (p.z - es.z) / (dist || 1);
          if (es.stare > 1.4) es.fadeT = 0.3;
          break;
        }
        es.stare = 0;
        if (es.lurkX !== undefined && Math.hypot(p.x - es.lurkX, p.z - es.lurkZ) > 4) { es.route = null; es.pause = 0; }   // tu as bougé : elle change de cachette
        if (!es.route || !es.route.length) {
          if (es.pause > 0) { es.pause -= dt; break; }                               // elle attend, immobile, hors de ta vue
          const c = pickHidden(p); es.lurkX = p.x; es.lurkZ = p.z;
          if (!(c && routeTo(c))) es.pause = 1.5;
          break;
        }
        if (follow(dt, dist > 9 ? 4.5 : 2.6)) es.pause = 2.5 + Math.random() * 3;
        break;
      case 'turn':
        es.t += dt;
        if (es.t >= es.dur) { es.state = es.suite; es.hx = Math.sin(es.h1); es.hz = Math.cos(es.h1); es.pathT = 0; core.tourneNet(es.h1); }
        break;
      case 'chase': {
        es.near = clampv(1 - dist / 11, 0, 1); es.pathT -= dt;
        if (seen) es.last = cellOf(p.x, p.z);
        else if (!es.route || !es.route.length) { es.state = 'search'; es.pause = 1.2; break; }   // perdu de vue : elle va au dernier endroit puis cherche
        if (!es.spotted && seen && dist < 14 && los(es.x, es.z, p.x, p.z)) { es.spotted = true; if (!(st.stCd > 0)) { scare(2); st.stCd = 6; } }   // elle sort de l'ombre : cri strident
        if (seen && dist < 1.6 && es.calm <= 0) { startStrike(); break; }
        const sp = clampv(Math.max(4.6 + 0.5 * (st.caught || 0), (st.pv || 0) * 1.2), 4.6, 9);   // elle court toujours plus vite que toi : impossible de la semer
        if (seen && voieLibre(p)) { es.route = null; if (dist > 0.9) { es.hx = (p.x - es.x) / dist; es.hz = (p.z - es.z) / dist; es.x += es.hx * sp * dt; es.z += es.hz * sp * dt; wallPush(es); } }
        else { if (es.pathT <= 0 && es.last) { es.pathT = 0.4; routeTo(es.last); } follow(dt, sp); }
        break; }
      case 'windup':
        es.near = 1; es.t += dt;
        if (es.t >= es.hitAt && (!es.done || es.failed)) { es.done = true; es.failed = false; getCut(); }
        if (es.t >= es.dur + 3.4) { es.state = 'search'; es.route = null; es.pause = 1; es.calm = 2.5; es.last = null; es.unseen = 0; es.happy = 0; es.stare = 0; st.huntT = 12 + Math.random() * 8; }   // après un coup elle se recache, puis revient
        break;
      case 'hurt':
        es.t += dt;
        if (es.t >= es.dur) { es.state = 'getup'; es.t = 0; es.dur = core.duree(es.hits >= 2 ? 'getUpFast' : 'getUpSlow') || 1.8; core.rejouer(); }
        break;
      case 'getup':
        es.t += dt;
        if (es.t >= es.dur) {
          if (dist < 2.8 && st.down <= 0 && !finalBlocked() && los(es.x, es.z, p.x, p.z)) startStrike();   // tu es resté collé à elle : elle riposte tout de suite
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
    on = false;   // plus de contre-attaque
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
  // ───────────────────────── LE RÊVE (au début) ─────────────────────────
  // Réglages : tous les temps sont en secondes depuis le début de la scène.
  const T_APPEAR = 2.2, T_HANDS = 4.6, T_SIT = 5.2, T_SAY = 6.0, INTRO_VOICE = true;
  let T_WAKE0 = 1e4, T_CUT = 1e4 + 1, T_END = 1e4 + 4;   // fixés quand sleep1, sleep2 et sleep3 sont finis (le rêve dure autant que les voix)   // INTRO_VOICE = false : Es ne dit rien dans le rêve
  const dream = { args: null, eye: undefined, a1: false, a2: false, a3: false, a4: false, seq: 0, gate: 0, ended: false };
  const smooth = k => { k = clampv(k, 0, 1); return k * k * (3 - 2 * k); };
  function dreamReset(on) {
    try { core.release(); } catch (e) { /* rien */ }
    dream.args = null; dream.eye = undefined; dream.a1 = dream.a2 = dream.a3 = dream.a4 = false; dream.seq = 0; dream.gate = 0; dream.ended = false; T_WAKE0 = 1e4; T_CUT = 1e4 + 1; T_END = 1e4 + 4;
    blackEl.style.opacity = on ? '1' : '0'; blurEl.style.display = fullEl.style.display = 'none'; tintEl.style.opacity = '0';
  }
  function setBlur(el, px) {
    if (px < 0.3) { el.style.display = 'none'; return; }
    const f = 'blur(' + px.toFixed(1) + 'px)'; el.style.display = 'block'; el.style.backdropFilter = f; el.style.webkitBackdropFilter = f;
  }
  function dreamFx(dt) {                                                           // flou + teinte + noir : tout ce qui fait « rêve »
    let bl = 0, full = 0, tint = 0, black = 0;
    if (st.intro > 0) {
      const pre = clampv((st.it - T_WAKE0) / (T_CUT - T_WAKE0), 0, 1);
      bl = 8 + 2.5 * Math.sin(st.it * 0.9) + pre * 10; full = 4 + pre * pre * 12; tint = 0.45 + 0.3 * pre; black = 1 - smooth(st.it / 2.8);
    } else if (st.wk > 0) {
      st.wk = Math.max(0, st.wk - dt); const k = st.wk / (T_END - T_CUT); bl = 14 * k * k; full = 10 * k * k; tint = 0.4 * k;
    } else if (st.mode === 'end') {                                                  // FIN : tout se brouille et rougit jusqu'au blanc
      const lost = (st.caught || 0) >= CATCH_END, a = st.endT, k = smooth(a / (lost ? 16 : 5));
      bl = 3 + 11 * k; full = 6 * k + (lost ? 0 : 6 * k); tint = 0.2 + 0.5 * k;
      if (lost) black = a < 0.88 ? 0 : a < 1.0 ? (a - 0.88) / 0.12 : a < 1.15 ? 1 : Math.max(0, 1 - (a - 1.15) / 0.45);   // trou noir : tu perds connaissance, puis elle est sur toi
    } else if (blurEl.style.display === 'none' && tintEl.style.opacity === '0' && blackEl.style.opacity === '0') return;
    setBlur(blurEl, bl); setBlur(fullEl, full); tintEl.style.opacity = tint.toFixed(3); blackEl.style.opacity = black.toFixed(3);
  }
  function endScene(dt, p, cp, a) {
    const kf = smooth(a / 0.7);                                                       // tu t'écroules : la caméra tombe au ras du sol
    cp.y = cp.y * (1 - kf) + 0.16 * kf + Math.sin(st.t * 1.6) * 0.004 * kf;
    if (!st.endPose) { p.pitch += (0.55 - p.pitch) * Math.min(1, dt * 4); if (a >= 1.0) { st.endPose = true; const dx = p.x - es.x, dz = p.z - es.z, d = Math.hypot(dx, dz) || 1; st.endA = { fx: dx / d, fz: dz / d, yaw: Math.atan2(dx, dz) }; } }
    if (!st.endPose) return;
    const e = st.endA, b = a - 1.0, settle = b < 1.4 ? Math.exp(-b * 3) * Math.sin(b * 9) * 0.02 : 0;   // à genoux sur toi, penchée, bras tendus, mains à plat sur le sol
    st.endArgs = {
      hips: new THREE.Vector3(p.x - e.fx * 0.72, 0.36 + settle, p.z - e.fz * 0.72), yaw: e.yaw, lean: 1.0 + 0.2 * smooth((b - 0.4) / 9),
      look: new THREE.Vector3(p.x, 0.16, p.z), hands: smooth((b - 0.1) / 0.9), floorY: 0.03, spread: 0.42, opacity: 1, t: a, tilt: 0, sol: new THREE.Vector3(p.x, 0, p.z)
    };
    const hx = core.ready ? core.headPos : null;                                      // ton regard monte vers son visage
    if (hx && hx.y - 0.16 > 0.05) { const dx = hx.x - p.x, dz = hx.z - p.z, ty = Math.atan2(-dx, -dz), tp = Math.min(1.45, Math.atan2(hx.y - 0.16, Math.hypot(dx, dz))), k = Math.min(1, dt * 3); let dy = ty - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); p.yaw += dy * k; p.pitch += (tp - p.pitch) * k; }
  }
  function dreamUpdate(dt, p, cp) {
    if (dream.eye === undefined) dream.eye = cp.y;                                  // ta hauteur d'yeux debout, pour le réveil
    if (st.skip && !dream.ended) { st.skip = false; dream.ended = true; dream.seq = SLEEP.length; stopVoice(); T_WAKE0 = st.it; T_CUT = T_WAKE0 + 1; T_END = T_CUT + 3; }
    st.it += dt; const it = st.it;
    if (it >= T_CUT) {                                                              // RÉVEIL : debout au milieu de la salle, face à la porte ; elle te regarde par la vitre
      st.intro = 0; st.wk = T_END - T_CUT; dream.args = null; core.release(); stopVoice(); subEl.style.opacity = '0'; subT = 0; sub = null;
      p.x = 0; p.z = 2.3; p.yaw = 0; p.pitch = 0.02; cp.x = 0; cp.y = dream.eye; cp.z = 2.3;
      es.state = 'watch'; es.route = null; es.spd = 0; es.pt = 0; es.hx = 0; es.hz = 1; esPlace(0, RZN - 0.85, 1.56);
      st.flash = 1; st.shake = 0.3; sfx.thud(); return;
    }
    if (!dream.a1 && it > T_APPEAR) { dream.a1 = true; tone(150, 60, 2.6, 'sine', 0.35); }
    if (!dream.ended && it > T_SAY && it >= dream.gate && !voiceBusy()) {               // sleep1, puis sleep2, puis sleep3 : chacune commence quand la précédente est finie
      if (INTRO_VOICE && dream.seq < SLEEP.length) { say(SLEEP[dream.seq++]); dream.gate = it + 0.8; }
      else { dream.ended = true; T_WAKE0 = it + 1.2; T_CUT = T_WAKE0 + 1; T_END = T_CUT + 3; }   // plus rien à dire : le réveil
    }
    if (!dream.a4 && it > T_WAKE0) { dream.a4 = true; tone(880, 120, 1.0, 'sawtooth', 0.14); noise(0.8, 0.3, 900); }
    // Es descend lentement vers toi en se penchant, s'assoit sur toi, puis ses mains viennent se plaquer sur ses joues
    const ap = smooth((it - T_APPEAR) / 1.6), d = smooth((it - T_APPEAR) / (T_SIT - T_APPEAR));
    const settle = it > T_SIT ? Math.exp(-(it - T_SIT) * 3) * Math.sin((it - T_SIT) * 9) * 0.03 : 0;
    const cy = 0.72 + Math.sin(it * 1.3) * 0.006;
    dream.args = {
      hips: new THREE.Vector3(BX + Math.sin(it * 0.7) * 0.015, 1.75 - 0.82 * d + settle, 3.9 + 0.6 * d), yaw: 0, lean: 0.25 + 0.75 * d,
      look: new THREE.Vector3(BX, cy, BZH), hands: smooth((it - T_HANDS) / 2.0), floorY: BTOP + 0.03, spread: 0.42, opacity: ap, t: it, tilt: 0
    };
    // toi : allongé sur le lit, tu regardes le plafond, puis ton regard monte vers son visage
    p.x = BX; p.z = BZH; cp.x = BX; cp.y = cy; cp.z = BZH;
    const hx = (core.ready && ap > 0.05) ? core.headPos : null;
    let ty = Math.sin(it * 0.4) * 0.06, tp = 1.2 + Math.sin(it * 0.7) * 0.03;
    if (hx && hx.y - cy > 0.05) { const dx = hx.x - BX, dz = hx.z - BZH; ty = Math.atan2(-dx, -dz); tp = Math.min(1.45, Math.atan2(hx.y - cy, Math.hypot(dx, dz))); }
    const k = Math.min(1, dt * 2.5); let dy = ty - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); p.yaw += dy * k; p.pitch += (tp - p.pitch) * k;
  }
  addEventListener('keydown', function(e) { if ((e.code === 'Enter' || e.code === 'Space') && st.intro > 0 && st.it > 3 && SKIP_REVE) st.skip = true; });   // passer le rêve

  // ───────────────────────── ses répliques dans le labyrinthe ─────────────────────────
  // Scénario de la traque (dans l'ordre) : whisper -> 1er coup (guard) -> loveEvery -> 2e coup (why) -> anything -> loveDeath -> « I'm right behind you » (UNE seule fois, c'est un mensonge :
  // elle n'est pas derrière toi) -> tu te retournes, il n'y a rien -> « I'm here » : elle surgit DEVANT toi et attaque -> la fin (« Are you afraid of me? »).
  function idleTalk(p) {
    const n = nextLine(); if (n) { say(n); return; }
    if ((st.caught || 0) >= CATCH_END - 1 && !(st.said && st.said.here) && !st.ghost) startGhost(p, !(st.said && st.said.behind));
  }
  function startGhost(p, withLine) { st.ghost = { t: 0, yaw: p.yaw, stage: 0, t1: 0 }; if (withLine) say('behind'); }
  function ghostUpdate(dt, p) {
    const g = st.ghost; if (!g) return; g.t += dt;
    if (st.mode !== 'maze' || es.state !== 'search' || st.down > 0 || g.t > 40) { st.ghost = null; return; }   // (si ça échoue, idleTalk la relance, sans répéter « behind »)
    if (g.t < 0.4 || voiceBusy()) return;                                        // elle attend la fin de « I'm right behind you »
    const dy = Math.abs(Math.atan2(Math.sin(p.yaw - g.yaw), Math.cos(p.yaw - g.yaw))); let sg = 0;
    if (g.stage === 0) { if (dy > 2.0) { g.stage = 1; g.t1 = 0; } else if (g.t > 13) sg = -1; }   // tu ne te retournes pas : cette fois elle était vraiment derrière toi
    else { g.t1 += dt; if ((dy < 1.2 && g.t1 > 1.0) || g.t1 > 6) sg = 1; }         // tu t'es retourné : rien. Tu te remets face à la salle : elle est là, DEVANT toi
    if (!sg) return;
    const f0x = -Math.sin(g.yaw), f0z = -Math.cos(g.yaw), ds = [3.4, 2.8, 2.3, 1.9];
    for (let r = 0; r < 2; r++) for (let k = 0; k < ds.length; k++) {
      const dd = (r ? -sg : sg), x = p.x + f0x * dd * ds[k], z = p.z + f0z * dd * ds[k], c = cellOf(x, z);
      if (solid(c[0], c[1]) || !los(p.x, p.z, x, z)) continue;
      const d = Math.hypot(p.x - x, p.z - z) || 1;
      esPlace(x, z, 1.56); es.hx = (p.x - x) / d; es.hz = (p.z - z) / d; es.route = null; es.state = 'chase'; es.pathT = 0; es.calm = 0.3; es.fadeT = 0; es.vis = 1; es.spd = 0; es.pt = 0; es.last = cellOf(p.x, p.z); es.spotted = true;
      st.ghost = null; scare(2); say('here'); return;   // jumpscare : elle surgit et fonce
    }
  }

  function openDoor() {
    st.doorOpen = true; st.doorTarget = 1.95; sfx.unlock(); ensureChunks(0, czOf(0), true); startMusic(); hint('', 0.01);
  }

  return {
    scene: S, fog: 0x000000, isAsile: true, get ready() { return core.ready && !core.failed; },   // dreamcore.js peut attendre world.ready avant d'ouvrir l'asile
     speed: 0.55, noJump: true,
    get frozen() { return es.state === 'windup' && es.t < es.hitAt || st.down > 0 || st.mode === 'end' || st.intro > 0 || !core.ready || core.failed; },
    reset() { resetAll(); },
    // ── sauvegarde : tout ce que tu as fait dans l'asile ──
    getSave() {
      return { st: Object.assign({}, st, { said: Object.assign({}, st.said) }), es: Object.assign({}, es, { pt: 0 }), song: st.musicOn ? music.currentTime : 0 };
    },
    setSave(d) {                                                  // à appeler juste après reset()
      if (!d || !d.st || d.st.v !== 2) return;                    // ancienne sauvegarde (interrupteurs) : on recommence proprement
      Object.assign(st, d.st, { flash: 0, shake: 0, rattleT: 0, nr: -1, musicOn: false, mf: false, placed: true, dip: 0, endArgs: null, endPose: false, ghost: null });
      st.said = st.said || {}; SLEEP.forEach(function(id) { st.said[id] = true; }); if (st.doorShut) st.said.asylum = true;
      if (d.es) Object.assign(es, d.es, { pt: 0, spd: 0 });
      st.doorA = st.doorTarget; doorPivot.rotation.y = st.doorA;
      applyLift(); setRoomLit(1); showKnife(); hud(); st.intro = 0; st.wk = 0; dreamReset(false);
      clearChunks(); room.visible = !st.doorShut;
      if (es.state === 'windup') { es.state = 'search'; es.route = null; es.calm = 2; }
      // reprise après avoir quitté le jeu : dans le labyrinthe, Es repart toujours de l'état « elle te cherche » (un état figé dans la sauvegarde pouvait l'empêcher d'attaquer à jamais)
      if (st.mode === 'maze' && ['windup', 'turn', 'hurt', 'getup', 'watch', 'flee', 'hidden', 'chase'].indexOf(es.state) >= 0) { es.state = 'search'; es.route = null; es.goal = null; es.last = null; es.pause = 1; es.calm = 2; }
      if (st.mode === 'maze') { es.fadeT = 0; es.stare = 0; es.spotted = false; es.unseen = 0; es.happy = 0; st.stCd = 0; st.down = 0; st.cut = 0; st.ghost = null; st.huntT = Math.min(st.huntT || 0, 8); FM_LOG('reprise de la partie : coups', st.caught || 0, '| répliques dites :', Object.keys(st.said || {}).join(',')); }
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
      if (st.intro > 0 || !core.ready || core.failed) return false;
      S.updateMatrixWorld(true); rc.ray.copy(ray);
      if (st.mode === 'cell' && !st.doorOpen) {
        rc.far = 3.2;
        
        if (!rc.intersectObject(doorPivot, true).length) return false;
        if (es.state === 'watch') { flee(); return true; }
        
        openDoor(); return true;
      }
      if (!st.knife || st.mode !== 'maze' || st.down > 0 || st.swing > 0) return false;
      if (es.state === 'windup') return true;                        // pendant son attaque : ce sont les boutons gauche / droite qui comptent
      st.swing = 0.35; st.swingS = 1; noise(0.12, 0.3, 5000);
      const o = rc.ray.origin, cible = new THREE.Vector3(es.x, 1.1, es.z), aim = rc.ray.direction, to = cible.clone().sub(o);
      const flat = Math.hypot(to.x, to.z), al = Math.hypot(aim.x, aim.z) || 1;
      const face = (to.x * aim.x + to.z * aim.z) / (flat * al || 1);
      if (st.doorShut && flat < 2.5 && face > 0.88 && los(o.x, o.z, es.x, es.z) && (es.state === 'search' || es.state === 'chase' || es.state === 'turn') && !(es.hits >= 2 && need(WIN_NEED).length)) playerHits();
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
      if (core.failed || !core.ready) {                                              // pas d'Es, pas de jeu : rien ne démarre tant que son modèle n'est pas là
        gateEl.style.display = 'flex';                                              // écran noir, AUCUN texte ; si le chargement échoue, voir la console
        return { exit: false, white: 0 };
      }
      if (gateEl.style.display !== 'none') gateEl.style.display = 'none';
      st.t += dt; const t = st.t;
      let white = 0, exit = false;
      // au réveil : on te pose au milieu de la grande salle, face à la porte
      if (!st.placed) { st.placed = true; if (st.mode === 'cell' && !st.doorOpen && st.t < 1 && !st.intro) { p.x = 0; p.z = 2.3; p.yaw = 0; p.pitch = 0.02; } }
      if (st.intro > 0) dreamUpdate(dt, p, cp);
      dreamFx(dt);
      if (st.mode === 'cell' && room.visible) {
        st.flk -= dt; if (st.flk <= 0) { st.flk = 9 + Math.random() * 14; st.dip = 0.16; }
        if (st.dip > 0) { st.dip -= dt; setRoomLit(st.dip > 0 ? 0.8 + 0.2 * Math.abs(Math.sin(t * 55)) : 1); } else if (st.litV !== 1) setRoomLit(1);
      }
      if (subT > 0) { subT -= dt; if (subT <= 0) { subEl.style.opacity = '0'; sub = null; } } subUpdate(dt); if (hintT > 0) { hintT -= dt; if (hintT <= 0) hintEl.style.opacity = '0'; }
      if (st.rattleT > 0) st.rattleT -= dt;
      if (st.asy > 0) { st.asy -= dt; if (st.asy <= 0) say('asylum'); }
      st.doorA += (st.doorTarget - st.doorA) * Math.min(1, dt * (st.doorShut ? 14 : 3.4));
      doorPivot.rotation.y = st.doorA + (st.rattleT > 0 ? Math.sin(t * 60) * 0.012 : 0);
      if (st.doorShut && room.visible && st.doorA < 0.04) room.visible = false;
      const inTunnel = st.doorOpen && (st.mode !== 'cell' || p.z < RZN - 1.0); floorM.visible = ceilM.visible = inTunnel;

      if (st.mode === 'cell') {
        if (es.state === 'watch' && !st.doorOpen && p.z < RZN + 1.7 && Math.abs(p.x) < 1.4) flee();       // tu t'approches : elle s'enfuit, sans un mot
        if (st.doorOpen && p.z < RZN - 1.7) {                                        // tu franchis la porte : elle claque
          st.mode = 'maze'; st.doorShut = true; st.doorTarget = 0; sfx.thud(); st.shake = 0.45; dropChunk(ckey(0, 0)); hud(); st.asy = 1.1; st.huntT = 11 + Math.random() * 5; st.idleSay = 5; es.state = 'search'; es.pause = 3; es.stare = 0;   // la porte claque, puis « walk away… »
        }
      }
      if (st.doorOpen) { ensureChunks(p.x, p.z, false); floorM.position.set(Math.round(p.x / 3) * 3, -0.02, Math.round(p.z / 3) * 3); ceilM.position.set(floorM.position.x, WH, floorM.position.z); }

      if (vq.length && !voiceBusy()) { const nx = vq.shift(); if (nx === '*laugh') laugh(); else say(nx); }   // file d'attente : jamais deux voix en même temps, aucune coupée
      if (st.mode === 'end') {
        st.endT += dt; const a = st.endT; es.near = 0;                                 // elle reste au sol, bien visible
        const lost = (st.caught || 0) >= CATCH_END;                                   // elle t'a attrapé pour de bon (sinon : tu l'as vaincue)
        if (lost) {
          endScene(dt, p, cp, a);                                                      // tu t'écroules, noir, puis elle est À GENOUX SUR TOI, les mains plaquées au sol de chaque côté de ta tête
          if (st.endPose && a > 2.8 && !st.l1 && !voiceBusy()) { st.l1 = true; say('afraid'); }      // toute dernière réplique, dite en entier
          if (st.l1 && !st.l3 && a > 3.4 && !voiceBusy()) { st.l3 = true; st.tW = a + 1.0; }
        } else {
          if (a > 1.8 && !st.l1 && !voiceBusy()) { st.l1 = true; say('anything'); }
          if (st.l1 && !st.l2 && a > 2.5 && !voiceBusy()) { st.l2 = true; say('loveDeath'); }
          if (st.l2 && !st.l3 && a > 4.0 && !voiceBusy()) { st.l3 = true; st.tW = a + 1.0; }
        }
        if (a > 90 && !st.l3) { st.l3 = true; st.tW = a; }                              // sécurité si une voix ne finit jamais
        if (st.l3 && !st.fmEndLog) { st.fmEndLog = 1; FM_LOG('fin : dernières répliques finies à', a.toFixed(1), 's -> fondu au blanc (', lost ? 'perdu' : 'gagné', ')'); }
        if (st.l3) {                                                                    // la fin se fond dans le blanc une fois la voix terminée
          white = clampv((a - st.tW) / 1.8, 0, 1); if (!st.mf) { st.mf = true; fadeMusic(0, 1800); }
          if (a > st.tW + 2.0) { exit = true; white = 1; }
        }
      } else {
        esUpdate(dt, p, t); if (st.ghost) ghostUpdate(dt, p);
        st.idleSay -= dt; if (es.state === 'search' && st.doorShut && st.idleSay <= 0 && subT <= 0 && !voiceBusy() && !st.ghost && !(es.fadeT > 0) && !playerSees(p, 16)) { st.idleSay = blockedNow() ? 2.5 + Math.random() * 2.5 : 18 + Math.random() * 10; idleTalk(p); }   // elle parle cachée, à l'abri de ta vue
        const nk = es.near; if (nk > 0.25) { st.beat = (st.beat || 0) - dt; if (st.beat <= 0) { st.beat = 0.95 - nk * 0.5; sfx.beat(nk); } }
      }
      esApply(cp, t);
      // pendant son attaque : ton regard se tourne vers elle
      if (es.state === 'windup' && es.t < es.hitAt) {
        let d = Math.atan2(-(es.x - p.x), -(es.z - p.z)) - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
        p.yaw += d * Math.min(1, dt * 9); p.pitch += (0.02 - p.pitch) * Math.min(1, dt * 6);
      }
      // tu tombes puis tu te relèves tout seul
      if (st.down > 0 && !(st.mode === 'end' && (st.caught || 0) >= CATCH_END)) {
        st.down = Math.max(0, st.down - dt); const a = 1.5 - st.down, k = a < 0.25 ? a / 0.25 : a < 0.7 ? 1 : Math.max(0, 1 - (a - 0.7) / 0.8);
        cp.y -= 0.95 * k; p.pitch = 0.02 + 0.3 * k; fallRed = k;
      }
      if (st.cut > 0) { st.cut -= dt; drawCut(); if (st.cut <= 0) clawC.style.display = 'none'; }
      redEl.style.transition = 'none'; redEl.style.opacity = String(Math.max(clampv((st.cut - 1.0) * 0.8, 0, 0.3), st.down > 0 ? fallRed * 0.5 : 0));   // l'écran rougit pendant la chute
      let strobeOn = false;                                                           // flashs qui clignotent (blanc / rouge) pendant un gros jumpscare
      if (st.strobe) { const q = st.strobe, TS = [[0, 0.09], [0.16, 0.23], [0.32, 0.38], [0.5, 0.54]]; q.t += dt; for (let k = 0; k < TS.length; k++) if (q.t >= TS[k][0] && q.t < TS[k][1]) { strobeOn = true; flashEl.style.background = k % 2 ? '#c8001a' : '#fff'; } if (q.t > 0.7) st.strobe = null; }
      if (st.flash > 0) st.flash = Math.max(0, st.flash - dt * 1.4);
      if (strobeOn) flashEl.style.opacity = '1'; else { if (flashEl.style.background !== '#fff' && flashEl.style.background !== 'rgb(255, 255, 255)') flashEl.style.background = '#fff'; if (st.flash > 0) flashEl.style.opacity = String(st.flash); else if (flashEl.style.opacity !== '0') flashEl.style.opacity = '0'; }
      if (st.shake > 0) { st.shake = Math.max(0, st.shake - dt * 1.2); cp.x += (Math.random() - 0.5) * st.shake * 0.14; cp.y += (Math.random() - 0.5) * st.shake * 0.14; }
      glint.material.opacity = 0.3 + 0.25 * Math.sin(t * 3);
      drawHand(dt, p, cp);
      const nr = Math.round(es.near * 20) / 20; if (nr !== st.nr) { st.nr = nr; dvEl.style.background = 'radial-gradient(ellipse at center,rgba(0,0,0,0) ' + (34 - nr * 14) + '%,rgba(' + Math.round(8 + nr * 120) + ',0,2,' + (0.66 + nr * 0.26).toFixed(2) + ') 100%)'; }
      return { exit: exit, white: white };
    }
  };
}
