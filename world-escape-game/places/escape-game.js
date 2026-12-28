// world-escape-game/places/escape-game.js : la chambre de départ (douche délabrée + grand miroir)
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

const W = 5, D = 5, H = 3;                    // taille de la pièce
const MW = 1.4, MH = 2.3;                     // miroir en pied
export const MIRROR_Z = -D / 2;

function tiles(base, rx, ry) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#2b2a24'; g.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) {
    g.fillStyle = base; g.globalAlpha = 0.7 + Math.random() * 0.3;
    g.fillRect(x * 64 + 2, y * 64 + 2, 60, 60);
  }
  g.globalAlpha = 0.25;
  for (let i = 0; i < 45; i++) {               // moisissures
    g.fillStyle = Math.random() < 0.5 ? '#3a2a12' : '#1d2616';
    g.beginPath(); g.arc(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 16, 0, 7); g.fill();
  }
  g.globalAlpha = 0.8; g.strokeStyle = '#14120f';
  for (let i = 0; i < 6; i++) {                // fissures
    let x = Math.random() * 256, y = Math.random() * 256;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += Math.random() * 30 - 15; y += Math.random() * 22; g.lineTo(x, y); }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 });
}

function mesh(parent, geo, mat, x, y, z) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m;
}

// Vraie Etoile : la silhouette reste affichée tant que le FBX n'est pas chargé
const DIR = 'world-escape-game/avatars/Etoile/';
function loadEtoile(holder) {
  const state = { mixer: null, idle: null, walk: null, moving: false };
  const loader = new FBXLoader();
  const load = f => new Promise((ok, ko) => loader.load(DIR + f, ok, undefined, ko));
  const tex = (f, color) => {
    const t = new THREE.TextureLoader().load(DIR + f);
    if (color) t.encoding = THREE.sRGBEncoding;
    return t;
  };
  (async () => {
    const model = await load('Etoile.fbx');
    const mat = new THREE.MeshStandardMaterial({
      map: tex('texture_diffuse.png', true), normalMap: tex('texture_normal.png'),
      roughnessMap: tex('texture_roughness.png'), metalnessMap: tex('texture_metallic.png'),
      metalness: 0.3, skinning: true
    });
    model.traverse(o => { if (o.isMesh) { o.material = mat; o.frustumCulled = false; } });
    // taille : 1,70 m, mesurée entre la tête et les orteils du squelette
    model.updateMatrixWorld(true);
    let head = null, toe = null;
    model.traverse(o => {
      if (/Head$/.test(o.name)) head = o;
      if (/LeftToeBase$/.test(o.name)) toe = o;
    });
    if (head && toe) {
      const h = head.getWorldPosition(new THREE.Vector3()).y, f = toe.getWorldPosition(new THREE.Vector3()).y;
      const k = 1.7 * 0.87 / (h - f);
      model.scale.multiplyScalar(k);
      model.position.y = -f * k + 0.03;
    }
    model.rotation.y = Math.PI;               // Mixamo regarde vers +z, le joueur vers -z
    holder.clear(); holder.add(model);
    state.mixer = new THREE.AnimationMixer(model);
    const clip = async f => {
      const c = (await load(f)).animations[0];
      c.tracks.forEach(t => {                  // marche sur place : les hanches n'avancent pas
        if (/Hips\.position$/.test(t.name)) for (let i = 0; i < t.values.length; i += 3) { t.values[i] = t.values[0]; t.values[i + 2] = t.values[2]; }
      });
      return state.mixer.clipAction(c);
    };
    state.idle = await clip('Idle.fbx'); state.idle.play();
    state.walk = await clip('Walking.fbx');
  })().catch(e => console.warn('[Escape] Etoile non chargée :', e));
  return (dt, moving) => {
    if (!state.mixer) return;
    if (state.walk && moving !== state.moving) {
      const from = moving ? state.idle : state.walk, to = moving ? state.walk : state.idle;
      from.fadeOut(0.2); to.reset().fadeIn(0.2).play();
      state.moving = moving;
    }
    state.mixer.update(dt);
  };
}

// Silhouette provisoire
function makeAvatar() {
  const g = new THREE.Group();
  const mat = c => new THREE.MeshStandardMaterial({ color: c });
  const skin = mat(0xe0b394), dress = mat(0x6b5a8e), dark = mat(0x241c1c);
  mesh(g, new THREE.SphereGeometry(0.14, 20, 16), skin, 0, 1.66, 0);
  mesh(g, new THREE.SphereGeometry(0.16, 20, 16), dark, 0, 1.7, 0.05);
  mesh(g, new THREE.CylinderGeometry(0.14, 0.3, 0.75, 18), dress, 0, 1.12, 0);
  [-1, 1].forEach(s => {
    mesh(g, new THREE.CylinderGeometry(0.065, 0.055, 0.75, 12), skin, s * 0.11, 0.38, 0);
    mesh(g, new THREE.CylinderGeometry(0.045, 0.04, 0.65, 10), skin, s * 0.23, 1.15, 0).rotation.z = s * 0.14;
    mesh(g, new THREE.SphereGeometry(0.022, 8, 8), dark, s * 0.05, 1.68, -0.135);
  });
  return g;
}

export function buildRoom(scene) {
  const room = new THREE.Group();
  const wall = tiles('#8d9484', 3, 2);
  const plane = (w, h, mat, x, y, z, rx, ry) => {
    const m = mesh(room, new THREE.PlaneGeometry(w, h), mat, x, y, z);
    m.rotation.set(rx || 0, ry || 0, 0); return m;
  };
  plane(W, D, tiles('#686357', 4, 4), 0, 0, 0, -Math.PI / 2);
  plane(W, D, tiles('#77756a', 2, 2), 0, H, 0, Math.PI / 2);
  plane(D, H, wall, -W / 2, H / 2, 0, 0, Math.PI / 2);
  plane(D, H, wall, W / 2, H / 2, 0, 0, -Math.PI / 2);
  plane(W, H, wall, 0, H / 2, D / 2, 0, Math.PI);
  // mur du miroir : en 3 morceaux, avec une vraie ouverture
  const side = (W - MW) / 2;
  plane(side, H, wall, -(MW + side) / 2, H / 2, MIRROR_Z);
  plane(side, H, wall, (MW + side) / 2, H / 2, MIRROR_Z);
  plane(MW, H - MH, wall, 0, MH + (H - MH) / 2, MIRROR_Z);

  const rust = new THREE.MeshStandardMaterial({ color: 0x6b4428, metalness: 0.5, roughness: 0.6 });
  [-1, 1].forEach(s => mesh(room, new THREE.BoxGeometry(0.07, MH, 0.05), rust, s * (MW / 2 + 0.035), MH / 2, MIRROR_Z + 0.025));
  mesh(room, new THREE.BoxGeometry(MW + 0.14, 0.07, 0.05), rust, 0, MH + 0.035, MIRROR_Z + 0.025);
  // douche
  mesh(room, new THREE.CylinderGeometry(0.02, 0.02, 1.6, 10), rust, -W / 2 + 0.06, 1.6, 1);
  mesh(room, new THREE.BoxGeometry(0.4, 0.03, 0.03), rust, -W / 2 + 0.24, 2.4, 1);
  mesh(room, new THREE.CylinderGeometry(0.04, 0.14, 0.08, 16), rust, -W / 2 + 0.45, 2.36, 1);
  mesh(room, new THREE.CylinderGeometry(0.12, 0.12, 0.01, 20), rust, -W / 2 + 0.55, 0.006, 1);
  scene.add(room);

  // le reflet : la même pièce retournée derrière le mur, avec l'avatar dedans
  const mirror = new THREE.Group();
  mirror.scale.z = -1;
  mirror.position.z = 2 * MIRROR_Z;
  mirror.add(room.clone());
  const avatar = makeAvatar(); mirror.add(avatar);
  const animate = loadEtoile(avatar);
  scene.add(mirror);
  const glass = new THREE.MeshBasicMaterial({ color: 0x9fb8b4, transparent: true, opacity: 0.08, depthWrite: false });
  mesh(scene, new THREE.PlaneGeometry(MW, MH), glass, 0, MH / 2, MIRROR_Z + 0.002);

  scene.add(new THREE.HemisphereLight(0xaab4a0, 0x1a1410, 0.55));
  const lamp = new THREE.PointLight(0xffd9a0, 0.8, 9); lamp.position.set(0, 2.6, 0); scene.add(lamp);

  return {
    lamp: lamp,
    animate: animate,
    collide: p => {
      p.x = Math.max(-W / 2 + 0.3, Math.min(W / 2 - 0.3, p.x));
      p.z = Math.max(-D / 2 + 0.4, Math.min(D / 2 - 0.3, p.z));
    },
    moveAvatar: (x, z, yaw) => { avatar.position.set(x, 0, z); avatar.rotation.y = yaw; }
  };
}
