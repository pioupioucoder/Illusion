// world-looser-girl/finally-mine/places/finally-mine-world.js : FINALLY MINE (ex « final stage ») branché sur world_base.html.
// world_base.html (?world=finally-mine.js) appelle buildWorld(scene, ctx) ; ce fichier construit l'asile d'Es (final_stage.js)
// et fait le lien entre le joueur de world_base (caméra, vue) et le moteur de l'asile (position, collisions, voix, combat).
// Ne dépend ni du Dreamcore ni de home. Sauvegarde : looser-girl.finally-mine.save (déclarée dans save-data.js).
import * as THREE from 'three';
import { buildAsile, ASILE_VIGNETTE } from './final_stage.js';

// ══════ RÉGLAGES ══════
const MUSIC_FILE = 'audio/Jazmin Bean - Yandere (Almost Official Instrumental) REQUEST.mp3';   // dans finally-mine/ (pareil dans loader-finally-mine.js)
const SAVE_KEY = 'looser-girl.finally-mine.save';       // dernier état du jeu
const END_KEY  = 'looser-girl.finally-mine.endings';    // nombre de fins vues
const BACK_URL = 'world-looser-girl/index.html';        // où l'on revient après la mort (JAMAIS home)
const EYE = 1.7;                                        // hauteur des yeux de world_base

const here = rel => new URL('../' + rel, import.meta.url).href;   // places/ -> finally-mine/
const lget = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lset = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* tant pis */ } };
const ldel = k => { try { localStorage.removeItem(k); } catch (e) { /* tant pis */ } };

export function buildWorld(scene, ctx) {
  const cam = ctx.camera;
  // Couleurs : world_base.html utilise three r128 avec renderer.outputEncoding = sRGB, ce qui éclaircit toutes les couleurs « brutes »
  // (sombres, rouges, brouillard) que l'asile a été dessiné pour afficher telles quelles. Ici on repasse en sortie linéaire.
  // Si l'asile te semble trop sombre, mets SRGB_OUTPUT = true.
  const SRGB_OUTPUT = false;
  window.FM_SRGB_OUTPUT = SRGB_OUTPUT;
  try { if (!SRGB_OUTPUT && THREE.LinearEncoding !== undefined) ctx.renderer.outputEncoding = THREE.LinearEncoding; } catch (e) { /* three récent : rien à faire */ }
  const params = new URLSearchParams(location.search);

  // ── volume / muet (réglages communs du jeu) ──
  const A = () => window.IllusionAudio;
  const gvol = () => { const a = A(); if (a && a.getVolume) return a.getVolume(); const v = parseFloat(lget('lmtd_volume')); return isNaN(v) ? 0.7 : v; };
  const gmuted = () => { const a = A(); if (a && a.isMuted) return !!a.isMuted(); return lget('lmtd_muted') === '1'; };
  window.IllusionAudio = window.IllusionAudio || {};
  if (!window.IllusionAudio.getVolume) window.IllusionAudio.getVolume = () => gmuted() ? 0 : gvol();

  // ── musique d'Es + fondu ──
  const music = new Audio(); music.loop = true; music.preload = 'auto';
  let fadeTimer = 0, fadeTarget = 0, fading = false;
  function fadeMusic(target, ms) {
    fadeTarget = target; clearInterval(fadeTimer); fading = true;
    const from = music.volume, t0 = performance.now();
    fadeTimer = setInterval(function () {
      const k = Math.min(1, (performance.now() - t0) / Math.max(1, ms));
      try { music.volume = Math.max(0, Math.min(1, from + (fadeTarget * gvol() - from) * k)); } catch (e) { /* rien */ }
      music.muted = gmuted();
      if (k >= 1) { clearInterval(fadeTimer); fading = false; }
    }, 40);
  }
  setInterval(() => { music.muted = gmuted(); if (!music.paused && fadeTarget > 0 && !fading) { try { music.volume = Math.min(1, fadeTarget * gvol()); } catch (e) { /* rien */ } } }, 500);

  // ── interface du monde (sous-titres, boutons de combat, flou, sang) : par-dessus world_base ──
  const ui = document.createElement('div');
  ui.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:15';
  const dvEl = document.createElement('div');
  dvEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:14;background:' + ASILE_VIGNETTE;
  const white = document.createElement('div');
  white.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:40;background:#fff;opacity:0';
  document.body.appendChild(dvEl); document.body.appendChild(ui); document.body.appendChild(white);

  // ── l'asile ──
  const world = buildAsile({ ui, music, fadeMusic, dvEl, musicUrl: decodeURI(here(MUSIC_FILE)), voiceBase: here('audio/YandereText/') });
  const S = world.scene;
  scene.add(S);                                    // tout le décor de l'asile entre dans la scène de world_base
  scene.fog = S.fog; scene.background = S.background;   // même objets : l'asile les modifie lui-même (fondu au blanc, lumière qui monte)
  scene.children.forEach(o => { if (o.isMesh && o.renderOrder === -100) o.visible = false; });   // le ciel de world_base
  try { ctx.snow.setEnabled(false); } catch (e) { /* pas de neige ici */ }

  // ── état du joueur pour le moteur de l'asile ──
  const P = { x: 0, z: 2.3, yaw: 0, pitch: 0.02 }, CP = { x: 0, y: EYE, z: 0 };
  let px = 0, pz = 0, started = false, ended = false, saveT = 0;
  const syncCam = () => { px = cam.position.x; pz = cam.position.z; };

  function begin() {                                     // reprend la sauvegarde, sinon début du jeu (&new = recommencer)
    world.reset();
    P.x = 0; P.z = 2.3; P.yaw = 0; P.pitch = 0.02;
    if (params.has('new')) ldel(SAVE_KEY);
    else {
      try {
        const d = JSON.parse(lget(SAVE_KEY) || 'null');
        if (d && d.game) { world.setSave(d.game); if (d.p) { P.x = d.p.x; P.z = d.p.z; P.yaw = d.p.yaw; P.pitch = d.p.pitch; } }
      } catch (e) { /* sauvegarde illisible : on recommence */ }
    }
    cam.position.set(P.x, EYE, P.z); ctx.setView(P.yaw, P.pitch); syncCam();
    started = true;
  }
  begin();

  // « Reset data » (réglages) efface la clé dans un autre onglet : cet onglet ne la réécrit plus (sinon la partie revenait toute seule)
  let blocked = false;
  addEventListener('storage', e => { if (e.key === null || (e.key === SAVE_KEY && e.newValue === null)) blocked = true; });
  function saveNow() {
    if (!started || ended || blocked) return;
    try {
      const g = world.getSave();
      if (!g || !g.st || g.st.intro > 0 || g.st.mode === 'end') return;     // pas pendant le rêve du début ni la scène finale
      lset(SAVE_KEY, JSON.stringify({ v: 1, game: g, p: { x: P.x, z: P.z, yaw: P.yaw, pitch: P.pitch }, at: Date.now() }));
    } catch (e) { /* tant pis */ }
  }
  addEventListener('pagehide', saveNow);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });

  // ── clic / toucher : coup de couteau, ouvrir la porte ──
  addEventListener('pointerdown', e => {
    if (!started || ended || e.button > 0) return;
    if (e.target !== ctx.renderer.domElement) return;
    const d = new THREE.Vector3(); cam.getWorldDirection(d);
    world.click(new THREE.Ray(cam.position.clone(), d));
  });

  // ── fin : mort (ou victoire) -> écran blanc, puis retour aux mondes Looser Girl ──
  function finish() {
    ended = true; ldel(SAVE_KEY);
    lset(END_KEY, String((parseInt(lget(END_KEY), 10) || 0) + 1));
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;inset:0;z-index:50;background:#fff;color:#8c0510;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;font-family:Georgia,serif';
    box.innerHTML = '<div style="font:italic 600 clamp(34px,7vw,64px)/1 Georgia,serif;letter-spacing:.06em">Finally mine</div><div style="font-size:13px;letter-spacing:.32em;text-transform:uppercase">The end</div>';
    const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:14px;flex-wrap:wrap;justify-content:center';
    const mk = (txt, fn) => { const b = document.createElement('button'); b.textContent = txt; b.style.cssText = 'font:600 14px Georgia,serif;letter-spacing:.2em;text-transform:uppercase;color:#8c0510;background:transparent;border:1px solid #8c0510;padding:12px 26px;cursor:pointer'; b.onclick = fn; row.appendChild(b); };
    mk('Play again', () => { const u = new URL(location.href); u.searchParams.set('new', '1'); location.href = u.href; });
    mk('Looser Girl worlds', () => { location.href = BACK_URL; });
    box.appendChild(row); document.body.appendChild(box);
  }

  let loaderDone = false, readyFrames = 0;
  return {
    get controlsHeight() { return true; },              // la hauteur des yeux vient de l'asile (chute, rêve, secousses)
    get controlsLocked() { return ended; },
    getSaveState() { saveNow(); return false; },        // la sauvegarde est la nôtre (clé looser-girl.finally-mine.save), pas celle de world_base
    update(dt) {
      if (ended) return;
      const v = ctx.view.get();
      P.yaw = v.yaw; P.pitch = v.pitch;
      // world_base a déjà avancé la caméra à sa vitesse : on garde la même direction à la vitesse de l'asile
      let dx = cam.position.x - px, dz = cam.position.z - pz;
      if (world.frozen || !world.ready) { dx = 0; dz = 0; }
      const k = world.speed || 1;
      P.x += dx * k; P.z += dz * k;
      world.collide(P);
      CP.x = P.x; CP.y = EYE; CP.z = P.z;
      const r = world.update(Math.min(dt, 0.05), P, CP);
      cam.position.set(CP.x, CP.y, CP.z); px = CP.x; pz = CP.z;
      if (P.yaw !== v.yaw || P.pitch !== v.pitch) ctx.setView(P.yaw, P.pitch);
      white.style.opacity = String(Math.max(0, Math.min(1, (r && r.white) || 0)));
      if (!loaderDone && world.ready && ++readyFrames >= 3) {   // 3 images : la chambre est déjà dessinée derrière le loader
        loaderDone = true; if (window.BTLoad && window.BTLoad.finish) window.BTLoad.finish(); }
      if (r && r.exit) { finish(); return; }
      saveT += dt; if (saveT > 2) { saveT = 0; saveNow(); }
    }
  };
}
