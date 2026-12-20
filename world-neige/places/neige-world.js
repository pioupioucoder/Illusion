// world-neige/places/neige-world.js : le monde « Neige » tout seul, lancé par world_base.html?world=neige.js
// Forêt enneigée + balançoire + maison d'Evelyn (world-neige/places/neige.js). Aucun lien avec home.js, dreamcore.js ni l'asile.
// (il remplace ce que dreamcore.js faisait pour la neige : choix de la scène, mouvements pendant la balançoire, clics, sauvegarde)
import * as THREE from 'three';
import * as NEIGE from './neige.js';

export function buildWorld(scene, ctx) {
  const camera = ctx.camera, renderer = ctx.renderer, view = ctx.view;
  const canvas = renderer.domElement;

  // départ : au milieu de la clairière, face à la balançoire (la maison est derrière). Une position sauvegardée la remplace ensuite.
  camera.position.set(0, 1.7, 0);
  ctx.setView(0, 0.08);                                    // comme dreamcore.js : regard à peine levé
  // Comme dans l'ancien dreamcore.js : champ de vision 72° et vue jusqu'à 4000. Avec une vue plus courte, la forêt, le ciel et la maison au loin sont coupés (et l'horizon paraît « bizarre »).
  try { camera.fov = 72; camera.near = 0.1; camera.far = 4000; camera.updateProjectionMatrix(); } catch (e) { /* rien */ }

  const N = NEIGE.buildNeige({
    camera: camera,
    canvas: canvas,
    view: view,
    isBusy: function () { return !!(window.BTLocks && window.BTLocks.size > 0); },
    onHouseInside: function () { /* pas de musique dans la neige */ }
  });

  // Rendu comme dans l'ancien dreamcore.js : aucune correction de couleurs (tone mapping), sinon la brume grise devient plus sombre / délavée.
  try { renderer.toneMapping = THREE.NoToneMapping; renderer.toneMappingExposure = 1; } catch (e) { /* rien */ }
  // world_base.html met renderer.outputEncoding = sRGBEncoding pour ses autres mondes (three r128). La neige a été réglée sans ça :
  // avec sRGB, la brume 0x464948, le sol et les murs sont éclaircis / délavés, et la couleur de fond (setClearColor, non convertie) ne
  // colle plus avec le brouillard à l'horizon. On remet l'encodage linéaire pour ce monde, puis on force les matériaux à se recompiler.
  try {
    renderer.outputEncoding = THREE.LinearEncoding;
    N.scene.traverse(function (o) { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) { m.needsUpdate = true; }); });
  } catch (e) { /* rien */ }
  console.log('[Neige] rendu :', { toneMapping: renderer.toneMapping, colorSpace: renderer.outputColorSpace, pixelRatio: renderer.getPixelRatio(), autoClear: renderer.autoClear, fov: camera.fov, near: camera.near, far: camera.far });
  window.NEIGE_DEBUG = N;                                  // test dans la console (F12) : NEIGE_DEBUG.scene.fog
  console.log('[Neige] brouillard de la scène :', N.scene.fog ? N.scene.fog.constructor.name + ' densité/portée ' + (N.scene.fog.density != null ? N.scene.fog.density : N.scene.fog.near + '→' + N.scene.fog.far) : 'AUCUN', '| N.fog =', N.fog);

  // Ancien dreamcore.js : reset() à l'arrivée dans la neige (ciel, brouillard, balançoire remis au départ)
  try { if (N.reset) N.reset(); } catch (e) { console.warn('[Neige] reset :', e); }
  if (!N.scene.fog) console.warn('[Neige] la scène de la neige n\'a PAS de brouillard après reset() : il est peut-être créé ailleurs (neige.js).');

  // Le jeu dessine toujours sa propre scène : on lui fait dessiner celle de la neige (ciel, brouillard et lumières à elle).
  // Couleur de fond = N.fog (c'est ce que dreamcore.js utilisait), pas seulement le fond de la scène.
  const realRender = renderer.render.bind(renderer);
  function clearColor() { try { renderer.setClearColor(N.fog != null ? N.fog : N.scene.background); } catch (e) { /* rien */ } }
  clearColor();
  renderer.render = function (s, c) {
    if (s !== scene) return realRender(s, c);
    clearColor();
    return realRender(N.scene, c);
  };

  // bords sombres de la forêt dans la brume
  const vig = document.createElement('div');
  vig.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:3;background:' + NEIGE.NEIGE_VIGNETTE;
  document.body.appendChild(vig);

  // le joueur, tel que neige.js le lit : position, direction du regard, hauteur
  const p = { x: camera.position.x, z: camera.position.z, y: 0, vy: 0, yaw: 0, pitch: 0 };

  // ── clic ou touche E sur la balançoire : on s'assoit ──
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function trySwing(ev) {
    if (window.BTLocks && window.BTLocks.size > 0) return;
    if (ev) {
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    } else ndc.set(0, 0);                                    // touche E : on vise le centre de l'écran
    camera.updateMatrixWorld(true);
    raycaster.setFromCamera(ndc, camera);
    try { N.click(raycaster.ray); } catch (e) { console.warn('[Neige] clic sur la balançoire :', e); }
  }

  let downX = 0, downY = 0;
  canvas.addEventListener('pointerdown', function (e) { downX = e.clientX; downY = e.clientY; });
  canvas.addEventListener('click', function (e) {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 8) return;      // un glissé (regarder autour de soi) n'est pas un clic
    trySwing(e);
  });
  window.addEventListener('keydown', function (e) {
    if (e.code !== 'KeyE' || e.repeat) return;
    const tag = ((document.activeElement || {}).tagName || '');
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    trySwing(null);
  });

  return {
    // pendant la balançoire (ou le sommeil) c'est neige.js qui conduit la caméra
    get controlsLocked() { return !!(N.controlsLocked || N.frozen); },

    update: function (dt) {
      try {
        const v = view.get();
        p.x = camera.position.x; p.z = camera.position.z; p.yaw = v.yaw; p.pitch = v.pitch; p.y = 0; p.vy = 0;
        N.collide(p);                                        // arbres, rochers, pieds de la balançoire, murs de la maison
        camera.position.x = p.x; camera.position.z = p.z;
        N.update(Math.min(dt, 0.1), p, camera.position);
        if (p.yaw !== v.yaw || p.pitch !== v.pitch) view.set(p.yaw, p.pitch);     // la balançoire tourne la tête vers l'avant
      } catch (e) { console.error('[Neige] update :', e); }   // si la neige plante, l'erreur est dans la console et le jeu continue
    },

    // sauvegarde : la balançoire (assis ou non, combien de tours) et la nuit ; la position est gérée par world_base.html
    getSaveState: function () { try { return N.getSave(); } catch (e) { return null; } },
    applySaveState: function (extra) { try { if (extra) N.setSave(extra); } catch (e) { console.warn('[Neige] sauvegarde non restaurée :', e); } }
  };
}
