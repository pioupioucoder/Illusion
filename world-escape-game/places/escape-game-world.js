// world-escape-game/places/escape-game-world.js : le monde Escape Game, lancé par world_base.html
import * as THREE from 'three';
import { buildRoom } from './escape-game-day1.js';
import { defineEscapeItems } from '../escape-item.js';
import { buildEscapeComputer } from '../objects/escape-computer.js';

// COLLE ICI l'adresse de ton Worker YouTube (youtubeProxy) (sinon pas de vidéos)
const YT_PROXY = '';

export function buildWorld(scene, ctx) {
  const camera = ctx.camera, view = ctx.view;
  camera.position.set(0, 1.7, 1.2);           // face au miroir ; une position sauvegardée la remplace ensuite
  ctx.setView(0, -0.12);
  // on cache le ciel, la neige et les lumières de world_base : la chambre a les siennes
  scene.children.forEach(o => { o.visible = false; });
  camera.visible = true;
  if (scene.fog) scene.fog.density = 0;
  window.Illusion.whenItems(items => {
    defineEscapeItems(items, THREE);
  });
  // rien de lourd avant « tap to start » : la pièce est construite après le toucher
  let room = null, computer = null;
  const construire = () => {
    room = buildRoom(scene);
    const canvas = ctx.canvas || (ctx.renderer && ctx.renderer.domElement) || document.querySelector('canvas');
    computer = buildEscapeComputer(scene, {
      camera: camera, canvas: canvas, wallX: 2.5, seatX: 0.8, seatZ: 0.3,
      youtubeProxy: YT_PROXY
    });
    room.reflect(computer.group);

    // porte : clic pour ouvrir / fermer, état sauvegardé
    const save = window.EscapeSave;
    let open = !!(save && save.flag('doorOpen'));
    const opened = () => { open = true; if (save) save.flag('doorOpen', true); };
    if (room.setDoor(open, true) === false) open = false;
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    canvas.addEventListener('click', ev => {
      if (computer.isUsing()) return;
      const r = canvas.getBoundingClientRect();
      ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObject(room.door, true)[0];
      if (!hit || hit.distance > 3.5) return;
      const want = !open;
      if (room.setDoor(want, false, opened) === false) return;   // cadenas : on attend le code
      open = want;
      if (save) save.flag('doorOpen', open);
    });
  };
  if (window.BTLoad && window.BTLoad.whenStarted) window.BTLoad.whenStarted(construire); else construire();
  let t = 0, lastX = camera.position.x, lastZ = camera.position.z;
  return {
    update: function (dt) {
      if (!room) return;                       // pas encore construit
      computer.update(dt);
      room.updateDoor(Math.min(dt, 0.1));
      if (computer.isUsing()) return;          // devant le PC : on ne bouge pas l'avatar
      room.collide(camera.position);
      const p = camera.position;               // la table est solide
      if (p.x > 1.1 && p.z > -0.7 && p.z < 1.3) {
        const dx = p.x - 1.1, dn = p.z + 0.7, dp = 1.3 - p.z, m = Math.min(dx, dn, dp);
        if (m === dx) p.x = 1.1; else if (m === dn) p.z = -0.7; else p.z = 1.3;
      }
      room.moveAvatar(camera.position.x, camera.position.z, view.get().yaw);
      const moving = Math.hypot(camera.position.x - lastX, camera.position.z - lastZ) > dt * 0.3;
      lastX = camera.position.x; lastZ = camera.position.z;
      room.animate(Math.min(dt, 0.1), moving);
      t += dt;                                 // lumière chaude, très légèrement vivante
      room.lamp.intensity = 0.85 + Math.sin(t * 7) * 0.02;
    },
    getSaveState: function () { return null; },
    applySaveState: function () {}
  };
}
