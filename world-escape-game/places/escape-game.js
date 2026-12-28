// world-escape-game/places/escape-game.js : la chambre de départ (chambre vintage : grand miroir + porte)
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

const W = 5, D = 5, H = 3;                    // taille de la pièce
const MW = 1.4, MH = 2.3;                     // miroir en pied
const DW = 1.0, DH = 2.15;                    // porte
export const MIRROR_Z = -D / 2;

function texture(rx, ry, paint) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  paint(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 });
}
// papier peint rayé à petites fleurs
const wallpaper = (rx, ry) => texture(rx, ry, g => {
  g.fillStyle = '#b9a47e'; g.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 64) {
    g.fillStyle = '#a88f6a'; g.fillRect(x, 0, 26, 256);
    g.fillStyle = '#8c6f52'; g.fillRect(x + 29, 0, 3, 256);
    for (let y = 24; y < 256; y += 64) {
      g.fillStyle = '#7d4a44';
      for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + 48 + Math.cos(k * 1.26) * 6, y + Math.sin(k * 1.26) * 6, 4, 0, 7); g.fill(); }
      g.fillStyle = '#d9c48f'; g.beginPath(); g.arc(x + 48, y, 3, 0, 7); g.fill();
    }
  }
});
// parquet
const planks = (rx, ry) => texture(rx, ry, g => {
  for (let x = 0; x < 256; x += 32) {
    g.fillStyle = 'hsl(22,42%,' + (19 + Math.random() * 9) + '%)'; g.fillRect(x, 0, 32, 256);
    g.fillStyle = '#1c0f08'; g.fillRect(x, 0, 2, 256); g.fillRect(x, Math.random() * 250, 32, 2);
  }
});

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
  const go = () => (async () => {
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
  // on attend le « tap to start » : lire le FBX bloque la page, le bouton ne répondait plus
  if (window.BTLoad && window.BTLoad.whenStarted) window.BTLoad.whenStarted(go); else go();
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
  const wall = wallpaper(3, 2);
  const std = (c, m) => new THREE.MeshStandardMaterial({ color: c, roughness: m ? 0.35 : 0.8, metalness: m || 0 });
  const wood = std(0x4a2a1a), woodL = std(0x6a3f26), brass = std(0xb08a3e, 0.6);
  const plane = (w, h, mat, x, y, z, rx, ry) => {
    const m = mesh(room, new THREE.PlaneGeometry(w, h), mat, x, y, z);
    m.rotation.set(rx || 0, ry || 0, 0); return m;
  };
  const box = (parent, w, h, d, mat, x, y, z) => mesh(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
  plane(W, D, planks(3, 3), 0, 0, 0, -Math.PI / 2);
  plane(W, D, std(0xcbbd9f), 0, H, 0, Math.PI / 2);
  plane(W, H, wall, 0, H / 2, D / 2, 0, Math.PI);
  plane(D, H, wall, W / 2, H / 2, 0, 0, -Math.PI / 2);
  // mur de la porte (à gauche), avec une vraie ouverture
  const part = (D - DW) / 2;
  plane(part, H, wallpaper(1.2, 2), -W / 2, H / 2, -(DW + part) / 2, 0, Math.PI / 2);
  plane(part, H, wallpaper(1.2, 2), -W / 2, H / 2, (DW + part) / 2, 0, Math.PI / 2);
  plane(DW, H - DH, wallpaper(0.6, 0.5), -W / 2, DH + (H - DH) / 2, 0, 0, Math.PI / 2);
  plane(DW, DH, new THREE.MeshBasicMaterial({ color: 0x050302 }), -W / 2 - 0.05, DH / 2, 0, 0, Math.PI / 2);
  [-1, 1].forEach(s => box(room, 0.06, DH, 0.09, wood, -W / 2 + 0.03, DH / 2, s * (DW / 2 + 0.045)));
  box(room, 0.06, 0.09, DW + 0.18, wood, -W / 2 + 0.03, DH + 0.045, 0);
  // la porte : pivote sur sa charnière, vers l'intérieur
  const door = new THREE.Group(); door.name = 'door';
  door.position.set(-W / 2 + 0.06, 0, -DW / 2);
  box(door, 0.05, DH - 0.02, DW, woodL, 0, DH / 2, DW / 2);
  [0.55, 1.5].forEach(y => box(door, 0.012, 0.7, DW - 0.3, wood, 0.03, y, DW / 2));
  mesh(door, new THREE.SphereGeometry(0.04, 12, 10), brass, 0.07, 1.02, DW - 0.12);
  room.add(door);
  // mur du miroir : en 3 morceaux, avec une vraie ouverture
  const side = (W - MW) / 2;
  plane(side, H, wallpaper(1, 2), -(MW + side) / 2, H / 2, MIRROR_Z);
  plane(side, H, wallpaper(1, 2), (MW + side) / 2, H / 2, MIRROR_Z);
  plane(MW, H - MH, wallpaper(1, 0.5), 0, MH + (H - MH) / 2, MIRROR_Z);
  [-1, 1].forEach(s => box(room, 0.09, MH, 0.06, wood, s * (MW / 2 + 0.045), MH / 2, MIRROR_Z + 0.03));
  box(room, MW + 0.18, 0.09, 0.06, wood, 0, MH + 0.045, MIRROR_Z + 0.03);
  // plinthes
  box(room, W, 0.12, 0.03, wood, 0, 0.06, D / 2 - 0.015);
  box(room, 0.03, 0.12, D, wood, W / 2 - 0.015, 0.06, 0);
  // cadres anciens et lampe suspendue (rien par terre)
  [[-0.5, 1.75, 0.5, 0.65], [0.45, 1.65, 0.4, 0.5]].forEach(f => {
    box(room, f[2] + 0.08, f[3] + 0.08, 0.03, brass, f[0], f[1], D / 2 - 0.02);
    box(room, f[2], f[3], 0.012, std(0x3b3a30), f[0], f[1], D / 2 - 0.04);
  });
  mesh(room, new THREE.CylinderGeometry(0.006, 0.006, 0.4, 6), wood, 0, H - 0.2, 0);
  mesh(room, new THREE.CylinderGeometry(0.08, 0.24, 0.18, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xd9a35f, side: THREE.DoubleSide }), 0, H - 0.46, 0);
  scene.add(room);

  // le reflet : la même pièce retournée derrière le mur, avec l'avatar dedans
  const mirror = new THREE.Group();
  mirror.scale.z = -1;
  mirror.position.z = 2 * MIRROR_Z;
  const reflection = room.clone();
  mirror.add(reflection);
  const reflectedDoor = reflection.getObjectByName('door');
  const avatar = makeAvatar(); mirror.add(avatar);
  const animate = loadEtoile(avatar);
  scene.add(mirror);
  const glass = new THREE.MeshBasicMaterial({ color: 0x9fb8b4, transparent: true, opacity: 0.08, depthWrite: false });
  mesh(scene, new THREE.PlaneGeometry(MW, MH), glass, 0, MH / 2, MIRROR_Z + 0.002);

  scene.add(new THREE.HemisphereLight(0xfff0d8, 0x2a1a10, 0.6));
  const lamp = new THREE.PointLight(0xffd9a0, 0.8, 9); lamp.position.set(0, 2.6, 0); scene.add(lamp);

  let angle = 0, target = 0;
  const setAngle = a => { angle = a; door.rotation.y = a; reflectedDoor.rotation.y = a; };
  return {
    door: door,
    setDoor: (open, instant) => { target = open ? 1.6 : 0; if (instant) setAngle(target); },
    updateDoor: dt => { if (angle !== target) setAngle(angle + Math.sign(target - angle) * Math.min(Math.abs(target - angle), dt * 2.2)); },
    // l'ordinateur apparaît aussi dans le miroir (sans dupliquer ses lumières)
    reflect: obj => {
      const copy = obj.clone(), lights = [];
      copy.traverse(o => { if (o.isLight) lights.push(o); });
      lights.forEach(l => l.parent.remove(l));
      mirror.add(copy);
    },
    lamp: lamp,
    animate: animate,
    collide: p => {
      p.x = Math.max(-W / 2 + 0.3, Math.min(W / 2 - 0.3, p.x));
      p.z = Math.max(-D / 2 + 0.4, Math.min(D / 2 - 0.3, p.z));
    },
    moveAvatar: (x, z, yaw) => { avatar.position.set(x, 0, z); avatar.rotation.y = yaw; }
  };
}
