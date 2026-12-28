// world-escape-game/places/escape-game-world.js : le monde Escape Game, lancé par world_base.html
import * as THREE from 'three';
import { buildRoom } from './escape-game.js';
import { defineEscapeItems } from '../escape-item.js';

export function buildWorld(scene, ctx) {
  const camera = ctx.camera, view = ctx.view;
  camera.position.set(0, 1.7, 1.2);           // face au miroir ; une position sauvegardée la remplace ensuite
  ctx.setView(0, -0.12);
  // on cache le ciel, la neige et les lumières de world_base : la chambre a les siennes
  scene.children.forEach(o => { o.visible = false; });
  camera.visible = true;
  if (scene.fog) scene.fog.density = 0;
  const room = buildRoom(scene);
  window.Illusion.whenItems(items => {
    defineEscapeItems(items, THREE);
    items.placeOnce('escape-key', 'escape_key', [[1.6, -1.6]], { floorY: 0 });
  });
  let t = 0, lastX = camera.position.x, lastZ = camera.position.z;
  return {
    update: function (dt) {
      room.collide(camera.position);
      room.moveAvatar(camera.position.x, camera.position.z, view.get().yaw);
      const moving = Math.hypot(camera.position.x - lastX, camera.position.z - lastZ) > dt * 0.3;
      lastX = camera.position.x; lastZ = camera.position.z;
      room.animate(Math.min(dt, 0.1), moving);
      t += dt;                                 // ampoule qui grésille
      room.lamp.intensity = 0.8 + Math.sin(t * 13) * 0.04 - (Math.random() < 0.01 ? 0.35 : 0);
    },
    getSaveState: function () { return null; },
    applySaveState: function () {}
  };
}
