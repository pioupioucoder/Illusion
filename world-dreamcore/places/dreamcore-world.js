// world-dreamcore/places/dreamcore-world.js : le monde « Dreamcore » tout seul, lancé par world_base.html?world=dreamcore.js
// Plus de maison : ce fichier crée le CHAT GARDIEN (world-dreamcore/engine/guardian-cat.js, en mode Dreamcore) et lui donne le Dreamcore.
// Le chat parle au-dessus de sa tête, guide le joueur, et range sa mémoire sous « dreamcore.cat ».
// (home.js n'est PAS chargé dans ce monde)
import { createGuardianCat } from '../engine/guardian-cat.js';

const SAVE = 'dreamcore.save';

export function buildWorld(scene, ctx) {
  // pas de outside / floor6 : le chat sait qu'il est seul dans le Dreamcore
  const cat = createGuardianCat({ scene: scene, camera: ctx.camera, renderer: ctx.renderer, setView: ctx.setView });
  const dream = cat.dream;

  // si le chat plante, le Dreamcore continue quand même
  let dreamRan = false;
  const realUpdate = dream.update.bind(dream);
  dream.update = function () { dreamRan = true; return realUpdate(); };

  // première partie (ou après RESET POSITION) : on démarre dans le premier dreamcore, la pièce aux yeux
  let wait = 1.5;
  function ensureStarted(dt) {
    if ((wait -= dt) > 0) return;
    wait = 1;
    let raw = null;
    try { raw = localStorage.getItem(SAVE); } catch (e) { /* rien */ }
    if (raw) {
      let zone = null; try { zone = JSON.parse(raw).zone; } catch (e) { /* sauvegarde illisible */ }
      if (zone !== 'house') return;                      // une vraie sauvegarde Dreamcore : il reprend là
      try { localStorage.removeItem(SAVE); } catch (e) { /* rien */ }   // ancienne position de la maison : inutile ici
    }
    if (dream.active()) return;
    const D = window.IllusionDreamcore;
    if (D && D.goto) { D.goto('room'); wait = 6; }
  }

  return {
    update(dt) {
      dreamRan = false;
      try { cat.update(dt); } catch (e) { console.error('[Dreamcore] chat :', e); }
      if (!dreamRan) { try { dream.update(); } catch (e) { console.error('[Dreamcore] update :', e); } }
      try { ensureStarted(dt || 0.016); } catch (e) { console.error('[Dreamcore] démarrage :', e); }
    }
  };
}
