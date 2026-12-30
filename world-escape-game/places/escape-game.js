// world-escape-game/places/escape-game.js : la chambre de départ (chambre vintage : grand miroir + porte)
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import * as SU from 'three/examples/jsm/utils/SkeletonUtils.js';
import { buildTheatre } from './theatre.js';
import { createLuna, lunaDialog } from '../engine/luna-core.js';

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

// tableau : l'image peinte à l'envers, pour apparaître à l'endroit dans le miroir
const PAINTING = 'world-escape-game/images/roommirror.png';
function hangPainting(room, frameMat, x, y, z) {
  const c = document.createElement('canvas');
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  const art = new THREE.PlaneGeometry(1, 1), frame = new THREE.BoxGeometry(1, 1, 0.03);
  const paint = (img, w, h) => {
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.translate(w, 0); g.scale(-1, 1);
    if (img) g.drawImage(img, 0, 0, w, h); else { g.fillStyle = '#4a4636'; g.fillRect(0, 0, w, h); }
    t.dispose(); t.needsUpdate = true;
  };
  let pw = 1.2, ph = 0.85;
  paint(null, 600, 425);
  mesh(room, frame, frameMat, x, y, z).scale.set(pw + 0.12, ph + 0.12, 1);
  const pic = mesh(room, art, new THREE.MeshBasicMaterial({ map: t, color: 0xcccccc }), x, y, z - 0.017);
  pic.rotation.y = Math.PI; pic.scale.set(pw, ph, 1);
  const img = new Image();
  img.onload = () => {
    // le tableau prend les proportions de l'image (géométries partagées avec le reflet)
    const k = Math.min(1.4 / img.width, 0.9 / img.height), w = img.width * k, h = img.height * k;
    art.scale(w / pw, h / ph, 1);
    frame.scale((w + 0.12) / (pw + 0.12), (h + 0.12) / (ph + 0.12), 1);
    paint(img, Math.round(w * 700), Math.round(h * 700));
  };
  img.onerror = () => console.warn('[Escape] image introuvable : ' + PAINTING);
  img.src = PAINTING;
}
// horloge qui marche vraiment : « miss you » à la place des chiffres, plus foncé aux quarts d'heure
function hangClock(room, frameMat, x, y, z) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
  const hand = (turn, len, width, color) => {
    const a = turn * Math.PI * 2;
    g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round';
    g.beginPath(); g.moveTo(256 - Math.sin(a) * 28, 256 + Math.cos(a) * 28);
    g.lineTo(256 + Math.sin(a) * len, 256 - Math.cos(a) * len); g.stroke();
  };
  let last = -1;
  const tick = () => {
    const now = new Date(), s = now.getSeconds();
    if (s === last) return;
    last = s;
    const m = now.getMinutes() + s / 60, h = now.getHours() % 12 + m / 60;
    g.fillStyle = '#f1e7cc'; g.beginPath(); g.arc(256, 256, 256, 0, 7); g.fill();
    for (let i = 0; i < 60; i++) {
      const a = i * Math.PI / 30, r = i % 5 ? 240 : 232;
      g.strokeStyle = '#6b5844'; g.lineWidth = i % 5 ? 2 : 5;
      g.beginPath(); g.moveTo(256 + Math.sin(a) * r, 256 - Math.cos(a) * r); g.lineTo(256 + Math.sin(a) * 248, 256 - Math.cos(a) * 248); g.stroke();
    }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < 12; i++) {
      const quarter = i % 3 === 0, low = i > 3 && i < 9;
      g.save(); g.translate(256, 256); g.rotate(i * Math.PI / 6); g.translate(0, -200);
      if (low) g.rotate(Math.PI);                  // en bas, on retourne le texte pour qu'il reste lisible
      g.font = quarter ? 'italic bold 27px Georgia, serif' : 'italic 22px Georgia, serif';
      g.fillStyle = quarter ? '#1d0d08' : '#8d7660';
      g.fillText('miss you', 0, 0); g.restore();
    }
    hand(h / 12, 105, 14, '#22130c');
    hand(m / 60, 160, 9, '#22130c');
    hand(s / 60, 180, 3, '#a8232a');
    g.fillStyle = '#b08a3e'; g.beginPath(); g.arc(256, 256, 13, 0, 7); g.fill();
    t.needsUpdate = true;
  };
  tick();
  const clock = new THREE.Group(); clock.position.set(x, y, z); clock.rotation.y = Math.PI / 2;
  mesh(clock, new THREE.CircleGeometry(0.27, 48), new THREE.MeshBasicMaterial({ map: t, color: 0xd8d8d8 }), 0, 0, 0.022);
  mesh(clock, new THREE.TorusGeometry(0.28, 0.025, 12, 48), frameMat, 0, 0, 0.022);
  mesh(clock, new THREE.CylinderGeometry(0.28, 0.28, 0.035, 48), frameMat, 0, 0, 0).rotation.x = Math.PI / 2;
  room.add(clock);
  return tick;
}
// texte en bas de l'écran
function say(text) {
  let e = document.getElementById('esc-say');
  if (!e) {
    e = document.createElement('div'); e.id = 'esc-say';
    e.style.cssText = 'position:fixed;left:50%;bottom:12%;transform:translateX(-50%);z-index:40;max-width:90vw;padding:10px 18px;border-radius:8px;background:rgba(0,0,0,.75);color:#f4ead0;font:18px Georgia,serif;text-align:center;pointer-events:none';
    document.body.appendChild(e);
  }
  e.textContent = text; e.style.display = 'block';
  clearTimeout(e.timer); e.timer = setTimeout(() => { e.style.display = 'none'; }, 3500);
}
// ce que l'avatar tient dans sa main droite (visible dans le miroir)
// taille réelle et décalage (en mètres) pour que la main tombe sur la poignée
const GRIP = { escape_key: [1.4, 0.09], music_crank: [1, 0.05] };
function makeHeldModel(id, held) {
  const make = window.EscapeModels && window.EscapeModels[id];
  if (make) return make();
  const m = held.clone();                      // objet du moteur (manivelle) : copie de celui tenu en main
  m.visible = true;
  m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1);
  return m;
}
// zone invisible autour de TON cou (mètres) : bas = jusqu'où elle descend sous le cou, rayon = largeur. Si on voit encore dedans, augmente.
const COU = { bas: 0.22, rayon: 0.24 };
function handHolder(model, curl) {
  let hand = null, shown = null, prop = null;
  const fingers = [];
  model.traverse(o => {
    if (/RightHand$/.test(o.name)) hand = o;
    if (/RightHand(Index|Middle|Ring|Pinky)[123]$/.test(o.name)) fingers.push(o);
  });
  return () => {
    if (!hand) return;
    const info = window.EscapeItems && window.EscapeItems.heldInfo();
    const id = info && GRIP[info.id] ? info.id : null;
    if (id !== shown) {
      if (prop) hand.remove(prop);
      prop = null; shown = id;
      if (id) {
        hand.updateWorldMatrix(true, false);
        const unit = 1 / Math.abs(hand.getWorldScale(new THREE.Vector3()).y);   // 1 mètre, en unités de l'os
        const item = makeHeldModel(id, info.model);
        item.scale.multiplyScalar(GRIP[id][0]); item.position.x = GRIP[id][1];
        prop = new THREE.Group(); prop.add(item);
        prop.scale.setScalar(unit); prop.position.set(0, 0.08 * unit, 0.025 * unit);
        hand.add(prop);
      }
    }
    if (curl) fingers.forEach(f => {                     // les doigts se referment sur l'objet
      const u = f.userData;
      if (u.set && f.quaternion.equals(u.set)) f.quaternion.copy(u.base);
      u.base = f.quaternion.clone();
      if (id) f.rotateX(1.0);
      u.set = f.quaternion.clone();
    });
  };
}

// nouvel objet : grande image au milieu de l'écran, qui descend vers l'inventaire
const PICKUPS = ['escape_key', 'music_crank'];
function showPickup(def) {
  const e = document.createElement('div');
  e.style.cssText = 'position:fixed;left:50%;top:45%;transform:translate(-50%,-50%);z-index:45;width:130px;height:130px;padding:14px;box-sizing:border-box;border-radius:18px;background:rgba(0,0,0,.75);border:2px solid #b08a3e;pointer-events:none';
  e.innerHTML = def.icon;
  e.firstElementChild.style.cssText = 'width:100%;height:100%';
  document.body.appendChild(e);
  say('I got the ' + def.name.toLowerCase() + '.');
  setTimeout(() => flyToItems(e), 1100);
}
// l'icône des objets, dans la barre du haut
function itemsIcon() {
  const direct = document.querySelector('#itemButton, #itemsButton, #itemBtn, #itemsBtn, #inventoryButton, #inventoryBtn, [data-panel="itemPanel"], [aria-controls="itemPanel"]');
  if (direct && direct.getBoundingClientRect().width) return direct;
  return [...document.querySelectorAll('#topHud *, button')].find(b => b.getBoundingClientRect().width &&
    /item|inventory|backpack|bag/i.test([b.id, b.getAttribute('aria-label'), b.title, b.getAttribute('data-panel'), b.tagName === 'BUTTON' ? b.textContent : ''].join(' ')));
}
function flyToItems(e) {
  const icon = itemsIcon(), r = icon && icon.getBoundingClientRect();
  const x = r ? r.left + r.width / 2 : window.innerWidth - 40, y = r ? r.top + r.height / 2 : 36;
  const from = e.getBoundingClientRect();
  const dx = x - (from.left + from.width / 2), dy = y - (from.top + from.height / 2);
  const at = (px, py, k) => 'translate(-50%,-50%) translate(' + px + 'px,' + py + 'px) scale(' + k + ')';
  e.style.zIndex = '2000';                       // passe au-dessus de la barre du haut
  e.animate([
    { transform: at(0, 0, 1), opacity: 1 },
    { transform: at(dx * 0.35, dy * 0.55, 0.7), opacity: 1, offset: 0.5 },
    { transform: at(dx, dy, 0.2), opacity: 0.8 }
  ], { duration: 850, easing: 'cubic-bezier(.5,0,.75,.5)', fill: 'forwards' }).onfinish = () => {
    e.remove();
    if (icon) icon.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 350, composite: 'add' });
  };
}
let owned = null, lastHeld = null;             // ce qu'on avait à l'image précédente
function watchItems() {
  const items = window.EscapeItems;
  if (!items) return;
  const first = !owned;                        // au chargement, on ne ré-annonce rien
  owned = owned || {};
  PICKUPS.forEach(id => {
    const has = items.has(id);
    if (has && !owned[id] && !first) {
      // le moteur l'a mis directement dans la main : on le range (hold = prendre / ranger)
      const held = items.heldInfo();
      if (held && held.id === id) {
        items.hold(id);
        if (lastHeld && lastHeld !== id && items.has(lastHeld)) items.hold(lastHeld);
      }
      showPickup(items.defs[id]);
    }
    owned[id] = has;
  });
  const held = items.heldInfo();
  lastHeld = held ? held.id : null;
}

// ---------- la main se lève quand on clique (même dans le vide) ----------
const REACH_TIME = 0.9;
const reach = { side: 1, t: REACH_TIME, x: 0, y: 0, point: new THREE.Vector3(), hold: new THREE.Vector3() };   // side : 1 = droite, -1 = gauche
const reachAmount = () => reach.t < REACH_TIME ? Math.sin(Math.PI * reach.t / REACH_TIME) : 0;

// le VRAI bras d'Etoile se tend vers le point visé (et reste levé quand elle tient un objet)
function aim(bone, tip, point, k) {
  bone.updateWorldMatrix(true, true);
  const from = bone.getWorldPosition(new THREE.Vector3());
  const now = tip.getWorldPosition(new THREE.Vector3()).sub(from).normalize();
  const want = point.clone().sub(from).normalize();
  const turn = new THREE.Quaternion().setFromUnitVectors(now, want);
  const parent = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  const local = parent.clone().invert().multiply(turn).multiply(parent);
  bone.quaternion.premultiply(new THREE.Quaternion().slerp(local, k));
}
function armRaiser(model) {
  const arms = [];
  model.traverse(o => {
    const m = /(Right|Left)Arm$/.exec(o.name);
    if (!m) return;
    const fore = o.children.find(c => /ForeArm$/.test(c.name));
    const hand = fore && fore.children.find(c => /Hand$/.test(c.name));
    if (hand) arms.push({ side: m[1] === 'Right' ? 1 : -1, arm: o, fore: fore, hand: hand });
  });
  return () => {
    const items = window.EscapeItems, info = items && items.heldInfo();
    const holding = !!(info && GRIP[info.id]);
    arms.forEach(a => {
      [a.arm, a.fore].forEach(b => {             // on repart de la pose de l'animation
        const u = b.userData;
        if (u.set && b.quaternion.equals(u.set)) b.quaternion.copy(u.base);
        u.base = b.quaternion.clone();
      });
      const click = a.side === reach.side ? reachAmount() : 0;
      let k = click, point = reach.point;
      if (holding && a.side === 1 && !click) { k = 1; point = reach.hold; }
      if (k > 0) { aim(a.arm, a.fore, point, k); aim(a.fore, a.hand, point, k); }
      a.arm.userData.set = a.arm.quaternion.clone();
      a.fore.userData.set = a.fore.quaternion.clone();
    });
  };
}

// Vraie Etoile : la silhouette reste affichée tant que le FBX n'est pas chargé
const DIR = 'world-escape-game/avatars/Etoile/';
function loadEtoile(holder, scene) {
  const state = { mixer: null, idle: null, walk: null, moving: false };
  const loader = new FBXLoader();
  const load = f => new Promise((ok, ko) => loader.load(DIR + f, ok, undefined, ko));
  const tex = (f, color) => {
    const t = new THREE.TextureLoader().load(DIR + f);
    if (color) t.encoding = THREE.sRGBEncoding;
    return t;
  };
  const go = () => (async () => {
    const model = await load('Etoile.fbx');     // le corps que TOI tu vois (tes vraies mains)
    const twin = await load('Etoile.fbx');      // le même, dans le miroir
    const mat = new THREE.MeshStandardMaterial({
      map: tex('texture_diffuse.png', true), normalMap: tex('texture_normal.png'),
      roughnessMap: tex('texture_roughness.png'), metalnessMap: tex('texture_metallic.png'),
      metalness: 0.3, skinning: true
    });
    [model, twin].forEach(m => m.traverse(o => { if (o.isMesh) { o.material = mat; o.frustumCulled = false; } }));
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
    twin.scale.copy(model.scale); twin.position.copy(model.position); twin.rotation.copy(model.rotation);
    holder.clear(); holder.add(twin);
    const self = new THREE.Group(); self.add(model); scene.add(self);
    const bones = m => { const list = []; m.traverse(o => { if (o.isBone) list.push(o); }); return list; };
    state.self = self;
    // vue subjective : on ne dessine pas le col ni le haut des épaules de TON corps (sinon on voit dedans)
    const cou = { value: new THREE.Vector3(0, 99, 0) };
    const matMoi = mat.clone();
    matMoi.onBeforeCompile = sh => {
      sh.uniforms.uCou = cou;
      sh.vertexShader = 'varying vec3 vCou;\n' + sh.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nvCou = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'uniform vec3 uCou;\nvarying vec3 vCou;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\nif (vCou.y > uCou.y - ' + COU.bas.toFixed(3) + ' && distance(vCou.xz, uCou.xz) < ' + COU.rayon.toFixed(3) + ') discard;');
    };
    model.traverse(o => { if (o.isMesh) o.material = matMoi; });
    state.cou = cou;
    state.from = bones(model); state.to = bones(twin);
    state.head = state.from.find(o => /Head$/.test(o.name));
    state.neck = state.from.find(o => /Neck$/.test(o.name));
    state.grip = handHolder(model, true);
    state.gripTwin = handHolder(twin, false);
    state.raise = armRaiser(model);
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
  const step = (dt, moving) => {
    if (!state.mixer) return;
    if (state.walk && moving !== state.moving) {
      const from = moving ? state.idle : state.walk, to = moving ? state.walk : state.idle;
      from.fadeOut(0.2); to.reset().fadeIn(0.2).play();
      state.moving = moving;
    }
    const yaw = holder.rotation.y;             // ton corps, un peu en retrait de tes yeux
    state.self.position.set(holder.position.x + Math.sin(yaw) * 0.14, holder.position.y, holder.position.z + Math.cos(yaw) * 0.14);
    state.self.rotation.y = yaw;
    state.mixer.update(dt);
    state.raise();
    state.grip();
    state.from.forEach((b, i) => {             // le miroir copie exactement la même pose
      const t = state.to[i];
      if (t) { t.position.copy(b.position); t.quaternion.copy(b.quaternion); }
    });
    state.gripTwin();
    if (state.neck) state.neck.getWorldPosition(state.cou.value);
    if (state.head) state.head.scale.setScalar(0.001);   // ta tête ne bouche pas la vue
  };
  step.show = v => { if (state.self) state.self.visible = v; };
  step.ready = () => !!state.idle;
  return step;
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

// ---------- menu : le bouton home mène ici ----------
// en local : l'index.html du dossier qui contient world-escape-game
const LOCAL = location.protocol === 'file:' || /^(localhost|127\.|0\.0\.0\.0|192\.168\.|10\.|\[::1\])/.test(location.hostname);
const MENU_URL = LOCAL ? new URL('../../index.html', import.meta.url).href : 'https://pioupioucoder.github.io/Illusion/';
['pointerup', 'click'].forEach(type => window.addEventListener(type, e => {
  if (!e.target.closest || !e.target.closest('#homeButton')) return;
  e.preventDefault(); e.stopImmediatePropagation();
  window.location.href = MENU_URL;
}, true));

// ---------- cadenas à 6 molettes ----------
const DOOR_CODE = '120300';
const LOCK_CSS = `
#esc-lock{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;font-family:Georgia,serif;user-select:none;-webkit-user-select:none}
#esc-lock{z-index:60;background:radial-gradient(circle,rgba(40,24,14,.88),rgba(0,0,0,.95));touch-action:none}
#esc-lock .x{position:absolute;top:calc(14px + env(safe-area-inset-top,0px));right:16px;width:44px;height:44px;border-radius:50%;border:1px solid #b08a3e;background:#160d08;color:#f4ead0;font-size:20px;cursor:pointer}
#esc-lock .pad{position:relative;width:min(380px,94vw);padding-top:150px}
#esc-lock .shackle{position:absolute;left:19%;right:19%;top:14px;height:170px;box-sizing:border-box;border:30px solid transparent;border-bottom:0;border-radius:130px 130px 0 0;
 background:linear-gradient(#0000,#0000) padding-box,linear-gradient(100deg,#4b5057,#f4f6f8 22%,#878d95 45%,#e4e7ea 68%,#3d4248) border-box;
 -webkit-mask:linear-gradient(#000 0 0) padding-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;transition:transform .45s cubic-bezier(.3,1.8,.5,1)}
#esc-lock.open .shackle{transform:translateY(-38px)}
#esc-lock .body{position:relative;padding:34px 16px 40px;border-radius:26px 26px 48px 48px;
 background:repeating-linear-gradient(0deg,#fff1 0 1px,#0000 1px 3px),linear-gradient(105deg,#6e4f18,#e9c977 20%,#a87f30 45%,#f3dc97 62%,#8b6522 85%,#5a3f12);
 box-shadow:inset 0 3px 2px #fff8,inset 0 -8px 12px #0007,0 24px 40px #000c}
#esc-lock .wheels{display:flex;gap:5px;padding:9px;border-radius:12px;background:#140d05;box-shadow:inset 0 4px 10px #000,0 2px 0 #fff6}
#esc-lock .w{position:relative;flex:1;height:132px;overflow:hidden;border-radius:6px;cursor:ns-resize;touch-action:none;outline:none;
 background:repeating-linear-gradient(0deg,#0003 0 2px,#0000 2px 8px),linear-gradient(#17191c,#9aa0a8 30%,#f2f3f5 50%,#9aa0a8 70%,#17191c)}
#esc-lock .w:focus-visible{box-shadow:0 0 0 3px #fff}
#esc-lock .w b{display:block;height:44px;line-height:44px;text-align:center;font-size:30px;color:#17120c;text-shadow:0 1px 0 #fff9;transform:scaleY(.65);opacity:.7}
#esc-lock .w b:nth-child(2){transform:none;opacity:1;font-size:36px}
#esc-lock .screw{position:absolute;bottom:14px;width:13px;height:13px;border-radius:50%;background:linear-gradient(45deg,#0000 42%,#3a2808 43% 57%,#0000 58%),radial-gradient(#f3dc97,#7a5a1e)}
`;
let lockSound = null;
function clickSound(freq, dur) {
  try {
    lockSound = lockSound || new (window.AudioContext || window.webkitAudioContext)();
    const o = lockSound.createOscillator(), v = lockSound.createGain(), t = lockSound.currentTime;
    o.type = 'square'; o.frequency.value = freq;
    v.gain.setValueAtTime(0.07, t); v.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(v); v.connect(lockSound.destination); o.start(t); o.stop(t + dur);
  } catch (e) {}
}
// si le jeu est affiché dans un cadre, on change toute la page
function goMenu() {
  try { window.top.location.href = MENU_URL; } catch (e) { window.location.href = MENU_URL; }
}
function endOfDay(recommencer) {
  if (window.EscapeSave) window.EscapeSave.set('escape-day1-done', true);
  const end = document.createElement('div'); end.id = 'esc-end'; end.textContent = 'end of Day 1';
  end.style.cssText = 'position:fixed;inset:0;z-index:100;display:flex;align-items:center;justify-content:center;background:#000;color:#f4ead0;font:clamp(34px,9vw,72px) Georgia,serif;user-select:none;opacity:0;transition:opacity 1.4s';
  document.body.appendChild(end);
  setTimeout(() => { end.style.opacity = '1'; }, 30);
  const barre = document.createElement('div');
  barre.style.cssText = 'position:absolute;left:0;right:0;bottom:calc(8% + env(safe-area-inset-bottom,0px));display:flex;justify-content:center;gap:18px';
  end.appendChild(barre);
  const bouton = (nom, action) => {
    const b = document.createElement('button');
    b.textContent = nom;
    b.style.cssText = 'font:20px Georgia,serif;letter-spacing:.2em;color:#f4ead0;background:none;border:1px solid #b08a3e;border-radius:6px;padding:14px 34px;cursor:pointer';
    b.onclick = action;
    barre.appendChild(b);
  };
  bouton('Retry', () => { end.remove(); recommencer(); });
  bouton('Home', goMenu);
  if (document.pointerLockElement) document.exitPointerLock();
  ['pointerdown', 'pointerup', 'click', 'touchstart', 'touchend'].forEach(t => end.addEventListener(t, e => e.stopPropagation()));
}
let lockBox = null, lockKey = null;
window.addEventListener('keydown', e => { if (lockKey) { e.stopImmediatePropagation(); lockKey(e); } }, true);
function showPadlock(onOpen) {
  if (lockBox) return;
  if (document.pointerLockElement) document.exitPointerLock();
  if (!document.getElementById('esc-lock-css')) {
    const s = document.createElement('style'); s.id = 'esc-lock-css'; s.textContent = LOCK_CSS; document.head.appendChild(s);
  }
  const box = lockBox = document.createElement('div'); box.id = 'esc-lock';
  box.innerHTML = '<button class="x" aria-label="Close">✕</button><div class="pad"><div class="shackle"></div><div class="body"><div class="wheels"></div><i class="screw" style="left:20px"></i><i class="screw" style="right:20px"></i></div></div>';
  ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchend', 'wheel'].forEach(t => box.addEventListener(t, e => e.stopPropagation()));
  const digits = [0, 0, 0, 0, 0, 0], wheels = [];
  let solved = false;
  const close = () => { box.remove(); lockBox = null; lockKey = null; window._doorAnimating = false; };
  const turn = (i, step) => {
    if (solved) return;
    digits[i] = (digits[i] + step + 10) % 10;
    [...wheels[i].children].forEach((n, k) => { n.textContent = (digits[i] + k + 9) % 10; });
    wheels[i].setAttribute('aria-valuenow', digits[i]);
    clickSound(1400, 0.03);
    if (digits.join('') !== DOOR_CODE) return;
    solved = true;
    setTimeout(() => { box.classList.add('open'); clickSound(220, 0.25); }, 350);
    setTimeout(() => { close(); onOpen(); }, 1500);
  };
  digits.forEach((d, i) => {
    const w = document.createElement('div'); w.className = 'w'; w.tabIndex = 0;
    w.setAttribute('role', 'spinbutton'); w.setAttribute('aria-label', 'Digit ' + (i + 1));
    w.innerHTML = '<b>9</b><b>0</b><b>1</b>';
    let y = null, moved = false;
    w.addEventListener('pointerdown', e => { y = e.clientY; moved = false; w.focus(); w.setPointerCapture(e.pointerId); });
    w.addEventListener('pointermove', e => {
      if (y === null || Math.abs(e.clientY - y) < 26) return;
      turn(i, e.clientY < y ? 1 : -1); y = e.clientY; moved = true;
    });
    w.addEventListener('pointerup', e => {
      const r = w.getBoundingClientRect();
      if (y !== null && !moved) turn(i, e.clientY < r.top + r.height / 2 ? -1 : 1);
      y = null;
    });
    w.addEventListener('pointercancel', () => { y = null; });
    w.addEventListener('wheel', e => { e.preventDefault(); turn(i, e.deltaY > 0 ? 1 : -1); }, { passive: false });
    wheels.push(w); box.querySelector('.wheels').appendChild(w);
  });
  lockKey = e => {
    const i = Math.max(0, wheels.indexOf(document.activeElement));
    const go = n => wheels[(n + 6) % 6].focus();
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowUp') turn(i, -1);
    else if (e.key === 'ArrowDown') turn(i, 1);
    else if (e.key === 'ArrowLeft') go(i - 1);
    else if (e.key === 'ArrowRight') go(i + 1);
    else if (/^[0-9]$/.test(e.key)) { turn(i, +e.key - digits[i]); go(i + 1); }
    else return;
    e.preventDefault();
  };
  box.querySelector('.x').onclick = close;
  window._doorAnimating = true;          // le PC ignore les clics pendant ce temps
  document.body.appendChild(box);
  wheels[0].focus();
}

// ---------- la chambre sombre derrière la porte (inscriptions reprises de floor6.js) ----------
function buildDarkRoom(scene, o) {
    const W = o.W, H = o.H, DW = o.DW, DH = o.DH;
    const L = 12, D = 9;
    const Z0 = -2.5, Z1 = Z0 + D, CZ = (Z0 + Z1) / 2;   // agrandie vers +z : le reflet du miroir ne la traverse pas                          // profondeur et largeur
    const X0 = -W / 2 - 0.1, X1 = X0 - L, CX = (X0 + X1) / 2;
    const WALL_H = H;
    const group = new THREE.Group();
    scene.add(group);
    const surfMats = [];
        // ── Générateur pseudo-aléatoire (mêmes inscriptions à chaque partie)
        function rng(seed) {
            let a = seed >>> 0;
            return function() {
                a = (a + 0x6D2B79F5) >>> 0;
                let t = a;
                t = Math.imul(t ^ (t >>> 15), t | 1);
                t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
                return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
            };
        }
        const COLS = ['#b3001b', '#cf0f22', '#e8202f', '#8f0012', '#5a0009', '#ff3040', '#d4152a'];
        const FONT = '"Segoe Script","Bradley Hand","Brush Script MT","Comic Sans MS",cursive';
        const pick = function(r, arr) { return arr[(r() * arr.length) | 0]; };

        // ── Briques de dessin
        let CUR = null;   // { list, ctx } : coulures de la surface en cours, dessinées sur un calque à part (animé par un shader)
        function addDrip(x, y, dx, len, lw, col) {
            CUR.list.push({ x: x, y: y, dx: dx, len: len, lw: lw });
            const c = CUR.ctx;                    // même dessin que les anciennes coulures : trait de la couleur de la lettre + goutte ronde au bout
            c.save();
            c.strokeStyle = col; c.fillStyle = col; c.lineWidth = lw; c.lineCap = 'butt';
            c.beginPath(); c.moveTo(x, y); c.lineTo(x + dx, y + len); c.stroke();
            c.beginPath(); c.arc(x + dx, y + len, lw * 0.85, 0, Math.PI * 2); c.fill();
            c.restore();
        }
        function drip(ctx, x, y, size, col, r) {
            const len = size * (0.4 + r() * 2.6);
            const lw = Math.max(2, size * (0.03 + r() * 0.04));
            const dx = (r() - 0.5) * lw * 0.6;
            if (CUR) { addDrip(x, y, dx, len, lw, col); return; }
            ctx.save();
            ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx, y + len); ctx.stroke();
            ctx.beginPath(); ctx.arc(x + dx, y + len, lw * 0.85, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
        }
        function splat(ctx, x, y, rad, col, r) {
            ctx.save();
            ctx.fillStyle = col;
            ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
            const n = 6 + ((r() * 8) | 0);
            for (let i = 0; i < n; i++) {
                const a = r() * Math.PI * 2, d = rad * (1.2 + r() * 3.2);
                ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, rad * (0.12 + r() * 0.35), 0, Math.PI * 2); ctx.fill();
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

        // Une lettre tremblante (légèrement tournée, étirée, décalée)
        function glyph(ctx, ch, w, size, r, mode) {
            ctx.save();
            ctx.translate(0, (r() - 0.5) * size * 0.14);
            ctx.rotate((r() - 0.5) * 0.35);
            ctx.scale(1, 0.9 + r() * 0.3);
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

        // Écrit un texte centré en (cx, cy). o.mode : 'fill' | 'thin' | 'double'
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
                if (ch !== ' ' && o.drips && r() < 0.38) drips.push([x + w * (0.2 + r() * 0.6), size * 0.08]);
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

        // Place un texte sans trop chevaucher les autres (un léger chevauchement reste possible)
        function putText(S, text, sizeM, o) {
            o = o || {};
            const r = S.r, size = sizeM * S.ppm;
            S.ctx.save(); S.ctx.font = 'bold ' + size + 'px ' + FONT;
            const w = S.ctx.measureText(text).width * 0.92;
            S.ctx.restore();
            const rad = Math.hypot(w, size * 1.15) / 2 * 0.8;
            const ang = o.ang !== undefined ? o.ang : (S.free ? r() * Math.PI * 2 : (r() - 0.5) * 0.5);
            let cx = o.x, cy = o.y;
            if (cx === undefined) {
                let ok = false;
                for (let t = 0; t < 70 && !ok; t++) {
                    cx = r() * S.W; cy = r() * S.H;
                    ok = S.fits(cx, cy, rad);
                }
                if (!ok) return false;
            }
            scrawl(S, text, cx, cy, size, ang, o.col || pick(r, COLS), {
                mode: o.mode || 'fill', alpha: o.alpha, drips: o.drips !== undefined ? o.drips : S.gravity, strike: o.strike !== undefined ? o.strike : 0.25
            });
            S.placed.push({ x: cx, y: cy, r: rad });
            return true;
        }

        const PHRASES = ['I love you', 'I love you', 'Zephyr', 'Zephyr', 'I love Zephyr', 'I love you Zephyr'];
        // Remplit les espaces libres : surtout du petit/moyen texte lisible, quelques gros
        function fillTexts(S, n, minM, maxM) {
            const r = S.r;
            for (let i = 0; i < n; i++) {
                const sz = minM + (maxM - minM) * Math.pow(r(), 2.2);
                const q = r();
                putText(S, pick(r, PHRASES), sz, { mode: q < 0.65 ? 'fill' : q < 0.85 ? 'thin' : 'double', alpha: 0.72 + r() * 0.28 });
            }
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
                    const t = i / 48 * Math.PI * 2;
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

        // Main : paume étroite, quatre doigts effilés avec leurs plis, pouce, traînée du bras
        // et du sang qui coule des bouts de doigts. mirror = main inversée.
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
                ctx.arc(tx, ty, w1 / 2, Math.PI, 0, false);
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
            ctx.beginPath(); ctx.arc(0, 0, s * 0.34, 0, Math.PI * 2); ctx.stroke();
            ctx.beginPath(); ctx.arc(0, 0, s * 0.17, 0, Math.PI * 2); ctx.fill();
            ctx.lineWidth = s * 0.035;
            for (let i = 0; i < 9; i++) {                 // cils
                const a = -Math.PI * (0.15 + 0.7 * i / 8);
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

        // Le même texte recopié ligne après ligne, de plus en plus déglingué (« punition »)
        function lines(S, text, cx, y0, rows, sizeM, col) {
            const r = S.r, size = sizeM * S.ppm;
            for (let i = 0; i < rows; i++) {
                const m = i / (rows - 1 || 1);
                const w = scrawl(S, text, cx + (r() - 0.5) * m * size * 1.2, y0 + i * size * 1.25, size * (1 + m * 0.35), (r() - 0.5) * m * 0.22, col,
                    { mode: 'fill', alpha: 0.95 - m * 0.2, drips: i === rows - 1 || r() < 0.2, strike: 0.1 + m * 0.4 });
                S.placed.push({ x: cx, y: y0 + i * size * 1.25, r: w / 2 * 0.8 });
            }
        }

        // Texte en cercle / en spirale. r1 === r0 : cercle ; sinon spirale qui s'ouvre vers l'extérieur
        function ringText(S, text, cx, cy, r0, r1, sizeM, col, turns) {
            const ctx = S.ctx, r = S.r, size = sizeM * S.ppm;
            ctx.save();
            ctx.font = 'bold ' + size + 'px ' + FONT;
            ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineJoin = 'round';
            ctx.shadowColor = col; ctx.shadowBlur = size * 0.04;
            let th = r() * 6.28, rad = r0 * S.ppm, i = 0;
            const R0 = r0 * S.ppm, R1 = r1 * S.ppm, end = th + Math.PI * 2 * (turns || 1);
            while (th < end && i < 2500) {
                const ch = text[i % text.length]; i++;
                const w = ctx.measureText(ch).width;
                if (ch !== ' ') {
                    ctx.save();
                    ctx.translate(cx + Math.cos(th) * rad, cy + Math.sin(th) * rad);
                    ctx.rotate(th + Math.PI / 2);
                    glyph(ctx, ch, w, size, r, 'fill');
                    ctx.restore();
                }
                const dth = (w * 0.9) / Math.max(rad, 1);
                th += dth;
                rad = R0 + (R1 - R0) * ((th - (end - Math.PI * 2 * (turns || 1))) / (Math.PI * 2 * (turns || 1)));
            }
            ctx.restore();
            S.placed.push({ x: cx, y: cy, r: Math.max(R0, R1) });
        }

        // Pas nus de (x0,y0) à (x1,y1) (pixels), pied gauche / pied droit
        function footprints(S, x0, y0, x1, y1, step, col, wob) {
            const ctx = S.ctx, r = S.r, ppm = S.ppm;
            const L = Math.hypot(x1 - x0, y1 - y0), n = Math.floor(L / step);
            const hd = Math.atan2(y1 - y0, x1 - x0), nx = -Math.sin(hd), ny = Math.cos(hd);
            for (let i = 0; i <= n; i++) {
                const t = i * step, side = i % 2 ? 1 : -1;
                const off = side * 0.11 * ppm + Math.sin(i * 0.7) * wob * ppm;
                const px = x0 + Math.cos(hd) * t + nx * off, py = y0 + Math.sin(hd) * t + ny * off;
                ctx.save();
                ctx.translate(px, py);
                ctx.rotate(hd + Math.PI / 2 + (r() - 0.5) * 0.25);
                ctx.globalAlpha = 0.9 - (i / (n + 1)) * 0.45;   // l'empreinte s'estompe en s'éloignant
                ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = ppm * 0.01;
                ctx.beginPath(); ctx.ellipse(0, 0, 0.05 * ppm, 0.115 * ppm, 0, 0, Math.PI * 2); ctx.fill();     // plante
                ctx.beginPath(); ctx.arc(0, 0.1 * ppm, 0.04 * ppm, 0, Math.PI * 2); ctx.fill();                  // talon
                for (let f = 0; f < 5; f++) {
                    ctx.beginPath();
                    ctx.arc((f - 2) * 0.022 * ppm * side, -0.125 * ppm + Math.abs(f - 1) * 0.006 * ppm, (0.021 - f * 0.0016) * ppm, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
                S.placed.push({ x: px, y: py, r: 0.12 * ppm });
            }
        }

        // Longues coulures qui partent du haut du mur (comme si ça avait coulé du plafond)
        function streaks(S, n) {
            const ctx = S.ctx, r = S.r;
            for (let i = 0; i < n; i++) {
                const x = r() * S.W, len = (0.3 + r() * 2.2) * S.ppm, lw = (0.012 + r() * 0.03) * S.ppm;
                const col = pick(r, COLS);
                addDrip(x, 0, (r() - 0.5) * lw, len, lw, col);
            }
        }

        // ── Carte des coulures : chaque coulure est un trait vertical dont les canaux codent
        //    R = avancement le long de la coulure (0 en haut → 1 au bout), G = retard de départ, B = vitesse.
        //    Le shader la fait couler : elle s'allonge peu à peu, puis une goutte glisse sans fin le long du trait.
        function renderDrips(S, holes) {
            const c = document.createElement('canvas');
            c.width = S.cw; c.height = S.ch;
            const ctx = c.getContext('2d');
            ctx.scale(1, S.ch / S.H);
            S.drips.forEach(function(d) {
                const vel = 0.04 + Math.random() * 0.1;                      // mètres par seconde
                const rate = Math.min(0.3, Math.max(0.015, vel / Math.max(d.len / S.ppm, 0.05)));
                const dB = Math.round(Math.random() * 255), rB = Math.round(rate / 0.3 * 255);
                const g = ctx.createLinearGradient(0, d.y, 0, d.y + d.len);
                g.addColorStop(0, 'rgb(0,' + dB + ',' + rB + ')');
                g.addColorStop(1, 'rgb(255,' + dB + ',' + rB + ')');
                ctx.strokeStyle = g; ctx.lineWidth = d.lw; ctx.lineCap = 'butt';
                ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.dx, d.y + d.len); ctx.stroke();
                ctx.fillStyle = 'rgb(255,' + dB + ',' + rB + ')';             // la goutte au bout
                ctx.beginPath(); ctx.arc(d.x + d.dx, d.y + d.len, d.lw * 0.85, 0, Math.PI * 2); ctx.fill();
            });
            holes.forEach(function(h) { ctx.clearRect(h[0], h[1], h[2] - h[0], h[3] - h[1]); });
            return flatTex(c);
        }
        function flatTex(c) {      // pas de mipmaps : les canaux codés ne doivent pas se mélanger
            const tex = new THREE.CanvasTexture(c);
            tex.generateMipmaps = false;
            tex.minFilter = THREE.LinearFilter;
            tex.magFilter = THREE.LinearFilter;
            return tex;
        }
        const DRIP_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
        // dripColor = les coulures telles qu'elles étaient dessinées (couleur de la lettre, bout rond) ;
        // dripInfo = avancement / retard / vitesse. On garde les couleurs d'origine telles quelles (pas de conversion).
        const DRIP_FS = [
            'uniform sampler2D dripColor; uniform sampler2D dripInfo; uniform float uTime; uniform float uOpacity; varying vec2 vUv;',
            'void main(){',
            '  vec4 c = texture2D(dripColor, vUv);',
            '  vec4 d = texture2D(dripInfo, vUv);',
            '  if (c.a < 0.02 || d.a < 0.02) discard;',
            '  float p = d.r;',
            '  float t0 = uTime - d.g * 8.0;',
            '  float rate = max(d.b * 0.3, 0.012);',
            '  float g = clamp(t0 * rate, 0.0, 1.0);',
            '  if (t0 <= 0.0 || p > g) discard;',
            '  float done = step(0.999, g);',
            '  float cyc = fract(t0 * rate * 0.5 + fract(d.g * 37.1));',
            '  float bead = done * smoothstep(0.06, 0.0, abs(p - cyc));',
            '  float tip = (1.0 - done) * smoothstep(0.05, 0.0, g - p);',
            '  vec3 col = mix(c.rgb, min(c.rgb * 1.3 + vec3(0.05, 0.02, 0.03), vec3(1.0)), 0.8 * (bead + tip));',
            '  gl_FragColor = vec4(col, c.a * uOpacity);',
            '}'
        ].join('\n');
        const dripMats = [];

        // ── Une surface = un canvas. wm × hm en mètres ; spec.holes = [u0, v0, u1, v1] laissés vides ; spec.compose(S)
        function makeSurface(wm, hm, cw, ch, seed, spec) {
            const c = document.createElement('canvas');
            c.width = cw; c.height = ch;
            const ctx = c.getContext('2d');
            const ppm = cw / wm;
            ctx.scale(1, ch / (hm * ppm));             // on dessine en pixels « carrés »
            const holes = (spec.holes || []).map(function(h) { return [h[0] * ppm, h[1] * ppm, h[2] * ppm, h[3] * ppm]; });
            const S = {
                ctx: ctx, r: rng(seed), W: cw, H: hm * ppm, ppm: ppm, free: !!spec.free, gravity: !spec.free,
                cw: cw, ch: ch, placed: [], tol: 0.62,
                fits: function(x, y, rad) {
                    for (let i = 0; i < holes.length; i++) {
                        const h = holes[i], pad = rad * 0.5;
                        if (x > h[0] - pad && x < h[2] + pad && y > h[1] - pad && y < h[3] + pad) return false;
                    }
                    for (let i = 0; i < S.placed.length; i++) {
                        const p = S.placed[i], dx = p.x - x, dy = p.y - y, m = (p.r + rad) * S.tol;
                        if (dx * dx + dy * dy < m * m) return false;
                    }
                    return true;
                }
            };
            const dcv = document.createElement('canvas');       // calque des coulures (mêmes dimensions)
            dcv.width = cw; dcv.height = ch;
            const dctx = dcv.getContext('2d');
            dctx.scale(1, ch / (hm * ppm));
            CUR = { list: [], ctx: dctx };
            S.drips = CUR.list;
            spec.compose(S);
            CUR = null;
            holes.forEach(function(h) { ctx.clearRect(h[0], h[1], h[2] - h[0], h[3] - h[1]); });
            const tex = new THREE.CanvasTexture(c);
            tex.encoding = THREE.sRGBEncoding;
            tex.anisotropy = 8;
            let dripColor = null, dripInfo = null;
            if (S.drips.length) {
                holes.forEach(function(h) { dctx.clearRect(h[0], h[1], h[2] - h[0], h[3] - h[1]); });
                dripColor = flatTex(dcv);
                dripInfo = renderDrips(S, holes);
            }
            return { tex: tex, dripColor: dripColor, dripInfo: dripInfo };
        }

        function addSurface(w, h, cw, ch, seed, spec, px, py, pz, rx, ry) {
            const res = makeSurface(w, h, cw, ch, seed, spec);
            const mat = new THREE.MeshBasicMaterial({
                map: res.tex, transparent: true, opacity: 0, depthWrite: false,
                polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
            });
            surfMats.push(mat);
            const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
            m.position.set(px, py, pz);
            m.rotation.x = rx || 0;
            m.rotation.y = ry || 0;
            m.renderOrder = 5;
            group.add(m);
            if (res.dripInfo) {                      // calque des coulures animées, posé sur la même surface
                const dm = new THREE.ShaderMaterial({
                    uniforms: { dripColor: { value: res.dripColor }, dripInfo: { value: res.dripInfo }, uTime: { value: 0 }, uOpacity: { value: 0 } },
                    vertexShader: DRIP_VS, fragmentShader: DRIP_FS, transparent: true, depthWrite: false,
                    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
                });
                dripMats.push(dm);
                const dmesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), dm);
                dmesh.renderOrder = 6;
                m.add(dmesh);
            }
        }

        function scribbles(S, n) {
            const r = S.r;
            for (let i = 0; i < n; i++) zigzag(S.ctx, r() * S.W, r() * S.H, (0.4 + r() * 1.2) * S.ppm, 0.2 * S.ppm, S.free ? r() * 6.283 : (r() - 0.5) * 1.2, pick(r, COLS), r);
        }
        function splats(S, n, maxM) {
            const r = S.r;
            for (let i = 0; i < n; i++) splat(S.ctx, r() * S.W, r() * S.H, (0.01 + r() * maxM) * S.ppm, pick(r, COLS), r);
        }


        // ── La lumière de l'autre chambre : elle n'entre QUE par l'ouverture, et le battant fait de l'ombre.
        const uAngle = { value: 0 };
        const num = v => v.toFixed(4);
        const FS = `
uniform vec3 base; uniform float uAngle; varying vec3 vP;
const float WX = ${num(-W / 2)}, HW = ${num(DW / 2)}, DOORH = ${num(DH)}, DOORW = ${num(DW)};
// 1 si le rayon entre ce point et la lampe passe par la porte sans toucher le battant
float ray(vec3 lamp) {
  vec3 d = lamp - vP;
  if (d.x <= 0.001) return 0.0;
  vec3 q = vP + d * ((WX - vP.x) / d.x);
  float open = smoothstep(-0.02, 0.02, HW - abs(q.z)) * smoothstep(-0.02, 0.02, DOORH - q.y) * step(0.0, q.y);
  vec2 h = vec2(WX + 0.06, -HW), e = vec2(sin(uAngle), cos(uAngle)) * DOORW, s = d.xz;
  float den = s.x * e.y - s.y * e.x;
  if (abs(den) > 0.00001) {
    vec2 w = h - vP.xz;
    float t = (w.x * e.y - w.y * e.x) / den, u = (w.x * s.y - w.y * s.x) / den;
    if (t > 0.0 && t < 1.0 && u > -0.03 && u < 1.03 && vP.y + d.y * t < DOORH + 0.02) return 0.0;
  }
  return open;
}
void main() {
  float lit = 0.0;                       // plusieurs points de lampe = bords d'ombre doux
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++)
    lit += ray(vec3(0.0, 2.45 + float(i) * 0.14, float(j) * 0.16));
  lit /= 9.0;
  float openness = smoothstep(0.0, 0.5, uAngle);      // porte fermée : exactement 0
  float fall = 1.0 / (1.0 + 0.09 * dot(vP - vec3(WX, 1.4, 0.0), vP - vec3(WX, 1.4, 0.0)));
  vec3 warm = vec3(1.0, 0.78, 0.5);
  vec3 col = base * (vec3(0.025) + warm * (lit * fall * 0.9 + openness * fall * 0.12));
  gl_FragColor = vec4(col, 1.0);
}`;
        const lightMat = hex => new THREE.ShaderMaterial({
            uniforms: { base: { value: new THREE.Color(hex) }, uAngle: uAngle },
            vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
            fragmentShader: FS
        });
        const wallMat = lightMat(0x6a5a4c), floorMat = lightMat(0x543423), ceilMat = lightMat(0x58504a);
        const woodMat = lightMat(0x5a3220), trimMat = lightMat(0x341c10), brassMat = lightMat(0xc8a050);
        // géométrie placée directement en coordonnées du monde (le shader en a besoin, même dans le miroir)
        function solid(geo, mat, x, y, z, rx, ry) {
            if (rx) geo.rotateX(rx);
            if (ry) geo.rotateY(ry);
            geo.translate(x, y, z);
            const m = new THREE.Mesh(geo, mat);
            group.add(m);
            return m;
        }
        const plane = (w, h, mat, x, y, z, rx, ry) => solid(new THREE.PlaneGeometry(w, h), mat, x, y, z, rx, ry);
        const box = (w, h, d, mat, x, y, z) => solid(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
        const P = Math.PI / 2;
        plane(L, D, floorMat, CX, 0, CZ, -P, 0);
        plane(L, D, ceilMat, CX, H, CZ, P, 0);
        plane(L, H, wallMat, CX, H / 2, Z0, 0, 0);
        plane(L, H, wallMat, CX, H / 2, Z1, 0, Math.PI);
        plane(D, H, wallMat, X1, H / 2, CZ, 0, P);
        // mur côté porte, avec l'ouverture
        [[Z0, -DW / 2], [DW / 2, Z1]].forEach(s => plane(s[1] - s[0], H, wallMat, X0, H / 2, (s[0] + s[1]) / 2, 0, -P));
        plane(DW, H - DH, wallMat, X0, DH + (H - DH) / 2, 0, 0, -P);
        // épaisseur du mur + feuillure : aucune fente de lumière quand la porte est fermée
        const MID = -W / 2 - 0.05;
        [-1, 1].forEach(s => box(0.1, DH, 0.04, trimMat, MID, DH / 2, s * (DW / 2 + 0.02)));
        box(0.1, 0.04, DW + 0.08, trimMat, MID, DH + 0.02, 0);
        [-1, 1].forEach(s => box(0.02, DH, 0.05, trimMat, -W / 2 + 0.02, DH / 2, s * (DW / 2 - 0.01)));
        box(0.02, 0.05, DW, trimMat, -W / 2 + 0.02, DH - 0.01, 0);
        box(0.12, 0.012, DW, trimMat, MID + 0.02, 0.006, 0);
        box(0.02, 0.03, DW, trimMat, -W / 2 + 0.02, 0.015, 0);
        // la porte du fond (fermée)
        box(0.05, DH, DW, woodMat, X1 + 0.035, DH / 2, 0);
        [0.55, 1.5].forEach(y => box(0.012, 0.7, DW - 0.3, trimMat, X1 + 0.064, y, 0));
        [-1, 1].forEach(s => box(0.07, DH + 0.09, 0.09, trimMat, X1 + 0.035, (DH + 0.09) / 2, s * (DW / 2 + 0.045)));
        box(0.07, 0.09, DW, trimMat, X1 + 0.035, DH + 0.045, 0);
        solid(new THREE.SphereGeometry(0.04, 12, 10), brassMat, X1 + 0.1, 1.02, DW / 2 - 0.12);

        // ── Les inscriptions rouges, les coulures, les mains, les yeux, les pas
        const doorHole = u => [[u - 0.62, H - DH - 0.12, u + 0.62, H]];
        addSurface(D, H, 1536, 512, 11, { holes: doorHole(Z1), compose: function(S) {   // mur du fond
            const p = S.ppm;
            putText(S, 'I love you Zephyr', 0.34, { x: Z1 * p, y: 0.42 * p, ang: -0.015, col: '#d3101f', drips: true });
            hand(S, (Z1 - 1) * p, 1.7 * p, 0.5 * p, -0.2, '#b3001b');
            hand(S, (Z1 + 1) * p, 1.5 * p, 0.5 * p, 0.25, '#cf0f22', true);
            eye(S, 1.0 * p, 1.0 * p, 0.4 * p, '#b3001b');
            eye(S, 4.0 * p, 1.6 * p, 0.45 * p, '#cf0f22');
            heart(S, 2.5 * p, 1.7 * p, 1.0 * p, '#d4152a');
            fillTexts(S, 46, 0.1, 0.36); streaks(S, 14); scribbles(S, 7); splats(S, 28, 0.05);
        } }, X1 + 0.006, H / 2, CZ, 0, P);
        [[37, Z0 + 0.006, 0], [41, Z1 - 0.006, Math.PI]].forEach(function(w, n) {       // les deux longs murs
            addSurface(L, H, 2048, 512, w[0], { compose: function(S) {
                const p = S.ppm;
                if (n) putText(S, 'Zephyr', 0.8, { x: 4.0 * p, y: 1.2 * p, ang: -0.06, col: '#cf0f22', drips: true });
                else heart(S, 7.5 * p, 1.25 * p, 1.4 * p, '#d4152a');
                lines(S, 'I love you Zephyr', (n ? 9.2 : 2.0) * p, 0.55 * p, 7, 0.17, '#e8202f');
                hand(S, (n ? 6.8 : 10.4) * p, 1.6 * p, 0.55 * p, 0.1, '#b3001b');
                eye(S, (n ? 1.2 : 4.6) * p, 2.1 * p, 0.42 * p, '#b3001b');
                tally(S, (n ? 10.2 : 0.6) * p, 2.2 * p, 0.3 * p, 5, '#8f0012');
                fillTexts(S, 66, 0.12, 0.44); streaks(S, 22); scribbles(S, 11); splats(S, 44, 0.05);
            } }, CX, H / 2, w[1], 0, w[2]);
        });
        addSurface(D, H, 1536, 512, 23, { holes: doorHole(-Z0), compose: function(S) {  // autour de la porte d'entrée
            const p = S.ppm;
            putText(S, 'I love you', 0.3, { x: -Z0 * p, y: 0.4 * p, ang: 0.02, col: '#d3101f', drips: true });
            heart(S, 0.9 * p, 1.6 * p, 0.8 * p, '#b3001b');
            tally(S, 4.0 * p, 1.9 * p, 0.3 * p, 6, '#cf0f22');
            eye(S, 7.6 * p, 1.2 * p, 0.45 * p, '#cf0f22');
            fillTexts(S, 44, 0.1, 0.36); streaks(S, 14); splats(S, 26, 0.05);
        } }, X0 - 0.006, H / 2, CZ, 0, -P);
        addSurface(L, D, 2048, 1536, 53, { free: true, compose: function(S) {          // plafond
            const p = S.ppm;
            ringText(S, 'I love you Zephyr  ', 6.0 * p, 4.5 * p, 2.0, 2.0, 0.24, '#cf0f22', 1);
            heart(S, 6.0 * p, 4.5 * p, 1.4 * p, '#d4152a');
            ringText(S, 'I love you Zephyr  ', 2.4 * p, 4.5 * p, 0.12, 1.4, 0.13, '#e8202f', 5);     // la spirale en boule de floor6
            ringText(S, 'I love you Zephyr  ', 9.6 * p, 4.5 * p, 0.12, 1.4, 0.13, '#e8202f', 5);
            fillTexts(S, 80, 0.14, 0.46); scribbles(S, 16); splats(S, 70, 0.05);
        } }, CX, H - 0.006, CZ, P, 0);
        addSurface(L, D, 2048, 1536, 67, { free: true, compose: function(S) {          // sol : des pas vers la porte du fond
            const p = S.ppm;
            footprints(S, 11.7 * p, -Z0 * p, 0.5 * p, -Z0 * p, 0.55 * p, '#8f0012', 0.08);
            fillTexts(S, 66, 0.14, 0.46); scribbles(S, 14); splats(S, 90, 0.06);
        } }, CX, 0.006, CZ, 0 - P, 0);
        // rouge vif, comme dans floor6 : ça doit choquer
        surfMats.forEach(m => { m.opacity = 1; });

        // dos de la porte vu depuis le noir : sinon il est éclairé par la lampe de l'autre chambre et il « brille »
        const flat = hex => new THREE.ShaderMaterial({
            uniforms: { c: { value: new THREE.Color(hex) } },
            vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
            fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor = vec4(c, 1.0); }'
        });
        const back = new THREE.Group();
        back.visible = false;
        const panel = (w, h, mat, x, y, z) => {
            const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
            m.rotation.y = -P; m.position.set(x, y, z); back.add(m);
        };
        panel(DW, DH, flat(0x080503), -0.027, DH / 2, DW / 2);
        [0.55, 1.5].forEach(y => panel(DW - 0.3, 0.7, flat(0x040201), -0.028, y, DW / 2));
        panel(0.06, 0.06, flat(0x1c1207), -0.029, 1.02, DW - 0.12);
        o.door.add(back);

        // ── Luna : debout devant la porte du fond dès le début, les yeux brillants ; elle parle quand on entre
        const PAROLES = [
            'Why are you trying so hard to get away from me??',
            "Oh, I see… Can't wait to see our new home, can you?",
            "I've been giving your little legs some thought.",
            'As tempting as it might be to keep you from running off again…',
            "I realized we'd be missing out on so much.",
            'Our walks together, dancing, all those lovely little things.',
            'And then I thought… perhaps, with a little time and enough moments together,',
            'you might just forget about wanting to leave.',
            "Wouldn't that be lovely?"
        ];
        const LUNA_X = X1 + 0.45;                        // juste devant la porte de sortie
        const holder = new THREE.Group();
        group.parent.add(holder);                        // hors de « group » : pas de copie dans le miroir
        let luna = { ready: false, release() {} };      // son vrai modèle (lourd) arrive après « tap to start »
        const GRANDE = 1.15;                             // 1 = taille d'origine (1,66 m) ; 1.15 = environ 1,90 m
        const chargerLuna = () => {
            luna = createLuna(holder);
            if (holder.children[0]) holder.children[0].scale.setScalar(GRANDE);
        };
        if (window.BTLoad && window.BTLoad.whenStarted) window.BTLoad.whenStarted(chargerLuna); else chargerLuna();
        window.EscapeLunaReady = () => !!(luna.ready || luna.failed);   // le loader attend qu'elle soit là
        // ses VRAIS yeux : dans la zone des yeux, les pixels rouges de sa texture brillent ; le reste reste presque noir
        const uTete = { value: new THREE.Vector3(0, -99, 0) };
        const uOeil = { value: 1 };                           // 1 = yeux brillants, 0 = visage normal
        const uDroite = { value: new THREE.Vector3(1, 0, 0) };   // axe gauche/droite de son visage
        const uHaut = { value: new THREE.Vector3(0, 1, 0) };     // axe bas/haut de sa tête
        function yeuxSeuls(mat) {
            if (!mat.map) { mat.color.set(0xff2a1a); return; }      // yeux sur un maillage séparé
            mat.color.multiplyScalar(0.04);
            mat.onBeforeCompile = shader => {
                shader.uniforms.uTete = uTete;
                shader.uniforms.uDroite = uDroite;
                shader.uniforms.uHaut = uHaut;
                shader.uniforms.uOeil = uOeil;
                shader.vertexShader = 'varying vec3 vMonde;\n' + shader.vertexShader.replace('#include <skinning_vertex>',
                    '#include <skinning_vertex>\n vMonde = (modelMatrix * vec4(transformed, 1.0)).xyz;');
                shader.fragmentShader = 'uniform vec3 uTete; uniform vec3 uDroite; uniform vec3 uHaut; uniform float uOeil; varying vec3 vMonde;\n' + shader.fragmentShader.replace('#include <dithering_fragment>',
                    `#include <dithering_fragment>
                    vec3 t = texture2D(map, vUv).rgb;
                    float rouge = (t.r - max(t.g, t.b)) / max(t.r, 0.001);
                    float haut = dot(vMonde - uTete, uHaut) / ${GRANDE.toFixed(3)};
                    float cote = abs(dot(vMonde - uTete, uDroite)) / ${GRANDE.toFixed(3)};   // la bouche est au milieu, les yeux sur les côtés
                    float oeil = smoothstep(0.42, 0.6, rouge) * step(0.12, t.r)
                        * step(0.072, haut) * step(haut, 0.17) * step(0.017, cote) * step(cote, 0.085)
                        * step(distance(vMonde, uTete), 0.26);
                    gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0, 0.16, 0.1) + vec3(0.0, 0.5, 0.4) * smoothstep(0.55, 0.9, t.r), oeil * uOeil);`);
            };
            mat.needsUpdate = true;
        }
        const camPos = new THREE.Vector3();
        let tete = null, sombre = false, aParle = false, attente = 0, playerX = 0, apparue = false;
        const APPROCHE = 3.5;                            // distance (m) à la porte de sortie où elle apparaît
        holder.visible = false;
        // la musique de la chambre rouge (en boucle tant qu'on y est)
        const FICHIER = 'world-looser-girl/finally-mine/audio/' + encodeURIComponent('Jazmin Bean - Yandere (Almost Official Instrumental) REQUEST.mp3');
        const CHEMINS = [
            '/projet/Illusion/' + FICHIER,               // XAMPP : C:\\xampp\\htdocs\\projet\\Illusion
            '/Illusion/' + FICHIER,                      // GitHub Pages
            new URL('../../' + FICHIER, import.meta.url).href
        ];
        const musique = typeof Audio === 'undefined' ? null : new Audio();
        if (musique) {
            let essai = 0;
            musique.loop = true; musique.volume = 0.07; musique.preload = 'none';
            musique.addEventListener('error', () => {    // mauvais chemin : on essaie le suivant
                if (++essai < CHEMINS.length) musique.src = CHEMINS[essai];
                else console.warn('[chambre rouge] musique introuvable', CHEMINS);
            });
            musique.src = CHEMINS[0];
        }
        // vrai tant qu'un écran plein (le loader) cache le jeu
        function cache() {
            if (typeof window === 'undefined' || !document.elementFromPoint) return false;
            for (let e = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2); e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
                if (e.tagName === 'CANVAS' || e.querySelector('canvas')) continue;
                const r = e.getBoundingClientRect();
                if (r.width > window.innerWidth * 0.8 && r.height > window.innerHeight * 0.8) return true;
            }
            return false;
        }
        function updateMusique(dt) {
            if (!musique) return;
            attente -= dt;
            if ((!inDark && !apparue && attaque < 0) || cache()) { if (!musique.paused) musique.pause(); return; }
            if (musique.paused && attente <= 0) {        // si le navigateur refuse, on réessaie une seconde plus tard
                attente = 1;
                const p = musique.play();
                if (p && p.catch) p.catch(() => {});
            }
        }
        // ── l'attaque : elle se jette sur nous, on tombe, les yeux se ferment, puis « end of Day 1 »
        let attaque = -1, regard = 0, lunaX = LUNA_X, lunaZ = 0, dialogue = null, chute = 0, paupieres = null, fini = false, gele = null;
        function choc() {
            try {
                const ac = new (window.AudioContext || window.webkitAudioContext)();
                const o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime;
                o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(35, t + 0.4);
                v.gain.setValueAtTime(0.5, t); v.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
                o.connect(v); v.connect(ac.destination); o.start(t); o.stop(t + 0.5);
            } catch (e) { /* pas de son */ }
        }
        const porteX = () => -W / 2;
        let vitesse = 0, pose = 'idle', arrivee = -1, yeux = null, couche = null;
        // un pas vers le joueur, en passant par la porte s'il est dans l'autre chambre ; renvoie la distance restante
        function marcher(dt, v, arret) {
            const dehors = camPos.x > porteX(), A = X0 - 0.5, B = porteX() + 0.5;
            const axe = Math.abs(lunaZ) < 0.08, dansPorte = axe && lunaX > A - 0.02 && lunaX < B + 0.02;
            let but = null;
            if (dehors && lunaX < B - 0.02) but = dansPorte ? [B, 0] : [A, 0];
            else if (!dehors && lunaX > A + 0.02) but = dansPorte ? [A, 0] : [B, 0];
            if (but && o.porteFermee()) { o.ouvrirPorte(); choc(); }     // porte fermée ? elle l'ouvre
            const vise = but || [camPos.x, camPos.z];
            const dx = vise[0] - lunaX, dz = vise[1] - lunaZ, d = Math.hypot(dx, dz);
            const reste = but ? d + 1 : d - arret;
            if (reste > 0.02 && d > 1e-4) {
                const pasM = Math.min(v * dt, but ? d : d - arret);
                lunaX += dx / d * pasM; lunaZ += dz / d * pasM;
            }
            return reste;
        }
        function suivre(dt) {                                // pendant qu'elle parle : elle nous suit
            const d = Math.hypot(camPos.x - lunaX, camPos.z - lunaZ);
            const loin = vitesse > 0 ? d > 1.45 : d > 1.8 || (camPos.x > porteX()) !== (lunaX > porteX());
            vitesse = loin ? Math.min(2.8, 1 + Math.max(0, d - 1.5)) : 0;
            if (loin && marcher(dt, vitesse, 1.4) <= 0.02) vitesse = 0;
            pose = vitesse > 0 ? 'walk' : 'idle';
        }
        function commencerAttaque(camera, renderer) {
            if (attaque >= 0) return;
            attaque = 0;
            camera.getWorldPosition(camPos);
            // la chute : la caméra descend et bascule seulement pendant le dessin (le jeu garde la sienne)
            if (renderer && !enveloppe) {                    // une seule fois, même après Retry
                enveloppe = true;
                const dessiner = renderer.render.bind(renderer);
                renderer.render = (s, c) => {
                    if (c !== camera || (regard <= 0 && chute <= 0)) return dessiner(s, c);
                    const p = c.position.clone(), q = c.quaternion.clone(), up = new THREE.Vector3(0, 1, 0);
                    if (couche) {                             // la tête part en arrière et touche le sol
                        c.position.x += (couche.oeil.x - camPos.x) * chute;
                        c.position.z += (couche.oeil.z - camPos.z) * chute;
                        c.position.y = p.y + (couche.oeil.y - p.y) * chute;
                        up.lerp(couche.d.clone().negate(), chute).normalize();
                    }
                    const face = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(c.position, uTete.value, up));
                    c.quaternion.slerp(face, regard);
                    c.rotateZ(0.22 * chute);
                    const sec = Math.max(0, 1 - Math.abs(arrivee - 1.55) / 0.3);   // secousse à l'impact
                    c.rotateX(Math.sin(arrivee * 70) * 0.05 * sec);
                    c.updateMatrixWorld(true);
                    dessiner(s, c);
                    c.position.copy(p); c.quaternion.copy(q); c.updateMatrixWorld(true);
                };
            }
            paupieres = [['top', 'bottom'], ['bottom', 'top']].map(b => {
                const e = document.createElement('div');
                e.style.cssText = 'position:fixed;left:-10%;right:-10%;height:0;z-index:90;background:#000;box-shadow:0 0 60px 40px #000;' + b[0] + ':-100px';
                document.body.appendChild(e);
                return e;
            });
        }
        // fermeture des yeux : se ferment à moitié, se rouvrent un peu, puis se ferment pour de bon
        const YEUX_TEMPS = [[0.8, 0], [1.5, 0.7], [2.0, 0.3], [3.0, 1]];
        function fermer(t) {
            let v = 0;
            for (let i = 1; i < YEUX_TEMPS.length; i++) {
                const a = YEUX_TEMPS[i - 1], b = YEUX_TEMPS[i];
                if (t >= a[0]) v = a[1] + (b[1] - a[1]) * Math.min(1, (t - a[0]) / (b[0] - a[0]));
            }
            paupieres.forEach(e => { e.style.height = v > 0 ? 'calc(' + (v * 52) + '% + ' + (v * 100) + 'px)' : '0'; });
        }
        const doux = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
        function updateAttaque(dt) {
            attaque += dt;
            regard = Math.min(1, attaque / 0.35);
            if (arrivee < 0) {                               // 1. elle fonce sur nous
                pose = 'run'; vitesse = 4.5;
                if (marcher(dt, vitesse, 0.75) <= 0.02 || attaque > 4) arrivee = 0;
                return;
            }
            const avant = arrivee; arrivee += dt;
            const u = arrivee;
            if (u < 1) { pose = 'stabRight'; return; }       // 2. elle lève le bras, tremblante
            if (!couche) {                                   // 3. elle se jette sur nous
                const d = new THREE.Vector3(lunaX - camPos.x, 0, lunaZ - camPos.z);
                if (d.lengthSq() < 1e-6) d.set(-1, 0, 0);
                d.normalize();
                const oeil = new THREE.Vector3(camPos.x - d.x * 0.15, 0.2, camPos.z - d.z * 0.15);
                couche = { d: d, oeil: oeil, depart: new THREE.Vector3(lunaX, 1.05, lunaZ),
                    hanches: new THREE.Vector3(oeil.x + d.x * 0.5, 0.4, oeil.z + d.z * 0.5) };
            }
            pose = 'sit';
            const k = doux((u - 1.1) / 0.5);
            chute = k * k;
            if (avant < 1.55 && u >= 1.55) choc();
            fermer(u - 2);                                   // 4. les yeux se ferment
            if (!fini && u > 5.4) {
                fini = true;
                if (musique) { adresse = musique.src; musique.pause(); musique.removeAttribute('src'); }
                endOfDay(recommencer);
                const voiles = paupieres;
                setTimeout(() => voiles.forEach(e => e.remove()), 1600);
            }
        }
        // Retry : la scène repart du début, à l'entrée de la chambre rouge
        let enveloppe = false, replacer = false, adresse = '';
        function recommencer() {
            paupieres.forEach(e => e.remove()); paupieres = null;
            attaque = -1; arrivee = -1; couche = null; regard = 0; chute = 0; fini = false; gele = null;
            lunaX = LUNA_X; lunaZ = 0; vitesse = 0; pose = 'idle';
            dialogue = null; zone = null; vu = ''; pause = 0;
            apparue = false; aParle = false; holder.visible = false;
            luna.release();                                  // elle se relève
            if (musique) { musique.src = adresse; attente = 0; }
            replacer = true;
        }
        // son reflet : une copie qui reprend exactement sa pose, placée dans le miroir
        const reflet = new THREE.Group();
        const peaux = [], os = {};
        let copie = null, paires = [], clair = 0;
        function refleter() {
            if (!copie) {
                const cloner = SU.clone || SU.SkeletonUtils.clone;
                copie = cloner(luna.group);
                const a = [], b = [];
                luna.group.traverse(n => a.push(n)); copie.traverse(n => b.push(n));
                paires = a.map((n, i) => [n, b[i]]);
                reflet.add(copie);
            }
            paires.forEach(c => { c[1].position.copy(c[0].position); c[1].quaternion.copy(c[0].quaternion); c[1].scale.copy(c[0].scale); });
            reflet.visible = holder.visible && lunaX > -W / 2;      // seulement quand elle est dans la chambre claire
        }
        function eclairer(dt) {
            clair += ((lunaX > -W / 2 - 0.25 ? 1 : 0) - clair) * Math.min(1, dt * 6);
            peaux.forEach(m => m.color.setScalar(0.04 + 0.96 * clair));
            uOeil.value = 1 - clair;
        }
        // pendant qu'elle lève la main droite, la gauche se tend vers nous (au lieu de partir en arrière)
        function viser(a, b, dir, w) {
            if (!a || !b) return;
            a.updateWorldMatrix(true, false); b.updateWorldMatrix(true, false);
            const v = b.getWorldPosition(new THREE.Vector3()).sub(a.getWorldPosition(new THREE.Vector3())).normalize();
            const tour = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(v, dir), w);
            const monde = tour.multiply(a.getWorldQuaternion(new THREE.Quaternion()));
            a.quaternion.copy(a.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(monde));
            a.updateMatrixWorld(true);
        }
        function tendreMain() {
            if (pose !== 'stabRight') return;
            const vers = new THREE.Vector3(camPos.x - lunaX, 0, camPos.z - lunaZ).normalize(), w = doux(arrivee / 0.5);
            viser(os.leftarm, os.leftforearm, vers.clone().add(new THREE.Vector3(0, -0.35, 0)).normalize(), w);
            viser(os.leftforearm, os.lefthand, vers.clone().add(new THREE.Vector3(0, 0.15, 0)).normalize(), w);
            viser(os.lefthand, os.lefthandmiddle1, vers, w);
        }
        function placerLuna() {
            if (pose !== 'sit') { luna.pose(lunaX, lunaZ, camPos, pose, 1, vitesse); return; }
            const u = arrivee, k = doux((u - 1) / 0.5), pres = doux((u - 2) / 2.5);
            const h = couche.depart.clone().lerp(couche.hanches, k);
            h.y += Math.sin(k * Math.PI) * 0.18;             // le bond
            luna.sit({
                hips: h, yaw: Math.atan2(-couche.d.x, -couche.d.z),
                lean: 0.2 + 0.95 * k + 0.18 * pres,          // elle se penche de plus en plus près
                look: couche.oeil, hands: doux((u - 1.05) / 0.45),
                sol: new THREE.Vector3(couche.oeil.x, 0, couche.oeil.z),   // ses mains plaquées de chaque côté
                floorY: 0.08, spread: 0.38, t: u, tilt: 0.35 * pres
            });
        }
        // son texte défile tout seul (Next permet d'aller plus vite) ; elle n'attaque qu'à la fin
        let zone = null, vu = '', pause = 0;
        function avancerTexte(dt) {
            if (!zone || attaque >= 0) return;
            const t = zone.textContent;
            if (t !== vu) { vu = t; pause = 0; return; }     // le texte s'écrit encore, ou on a cliqué
            pause += dt;
            if (t && pause > 2 + t.length * 0.02) { pause = 0; dialogue.advance(); }
        }
        function updateLuna(dt, camera, renderer) {
            if (!fini) updateMusique(dt);
            if (!luna.ready || !camera) return;
            camera.getWorldPosition(camPos);
            if (!sombre) {
                sombre = true;
                holder.traverse(o => {
                    if (o.isBone) os[o.name.replace(/^.*[:|]/, '').replace(/^mixamorig\d*/i, '').toLowerCase()] = o;
                    if (o.isBone && !tete && /head$/i.test(o.name)) tete = o;
                    if (!o.isMesh) return;
                    if (o.isSkinnedMesh) { yeuxSeuls(o.material); peaux.push(o.material); }
                    else o.visible = false;              // le couteau : pas dans cette scène
                });
                if (tete) {                                  // sa pose de départ : on repère « haut » et « droite » de sa tête
                    holder.updateMatrixWorld(true);
                    const inv = tete.getWorldQuaternion(new THREE.Quaternion()).invert();
                    const corps = luna.group.getWorldQuaternion(new THREE.Quaternion());
                    yeux = { haut: new THREE.Vector3(0, 1, 0).applyQuaternion(inv), droite: new THREE.Vector3(1, 0, 0).applyQuaternion(corps).applyQuaternion(inv) };
                }
            }
            avancerTexte(dt);                                // son texte continue, même si on fuit
            if (attaque >= 0) updateAttaque(dt);
            else if (dialogue) suivre(dt);
            placerLuna();
            luna.update(dt);                                 // fait vivre ses animations
            tendreMain();
            if (tete && yeux) {
                holder.updateMatrixWorld(true);
                tete.getWorldPosition(uTete.value);
                const qt = tete.getWorldQuaternion(new THREE.Quaternion());
                uHaut.value.copy(yeux.haut).applyQuaternion(qt);
                uDroite.value.copy(yeux.droite).applyQuaternion(qt);
            }
            if (sombre) { eclairer(dt); refleter(); }
            if (!apparue && inDark && playerX < X1 + APPROCHE && !cache()) { apparue = true; holder.visible = true; }
            if (apparue && !aParle) {
                aParle = true;
                if (document.pointerLockElement) document.exitPointerLock();
                dialogue = lunaDialog(PAROLES, { onEnd: () => commencerAttaque(camera, renderer) });
                zone = document.body.lastElementChild.firstElementChild;   // la zone de texte de sa boîte
            }
        }

        let clock = 0, inDark = false;
        return {
            group: group,
            reflet: reflet,
            update: function(dt, angle, camera, renderer) {
                updateLuna(dt, camera, renderer);
                uAngle.value = angle;
                if (angle > 0.01 || inDark) clock += dt;       // les coulures avancent dès qu'on ouvre
                dripMats.forEach(m => { m.uniforms.uTime.value = clock; m.uniforms.uOpacity.value = 1; });
            },
            // limites de marche ; renvoie true si le joueur est côté chambre sombre
            collide: function(p, angle) {
                if (replacer) { replacer = false; inDark = true; p.x = X0 - 0.6; p.z = 0; }
                if (attaque >= 0) {                           // on ne peut plus bouger
                    if (!gele) gele = { x: p.x, z: p.z };
                    p.x = gele.x; p.z = gele.z;
                    return true;
                }
                const open = angle > 1.2, edge = -W / 2 + 0.3, far = X0 - 0.3;
                if (p.x < edge && p.x > far) {                 // dans l'encadrement
                    if (open && Math.abs(p.z) < 0.45) p.z = Math.max(-0.22, Math.min(0.22, p.z));
                    else p.x = inDark ? far : edge;
                }
                inDark = p.x < -W / 2;
                back.visible = inDark;
                if (p.x <= far) {
                    if (apparue) {                            // on ne la traverse pas
                        const dx = p.x - lunaX, dz = p.z - lunaZ, d = Math.hypot(dx, dz);
                        if (d > 1e-4 && d < 0.7) { p.x = lunaX + dx / d * 0.7; p.z = lunaZ + dz / d * 0.7; }
                    }
                    p.x = Math.max(X1 + 0.35, p.x);
                    p.z = Math.max(Z0 + 0.3, Math.min(Z1 - 0.3, p.z));
                }
                playerX = p.x;
                return inDark;
            }
        };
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
  [-1, 1].forEach(s => box(room, 0.06, DH, 0.09, wood, -W / 2 + 0.03, DH / 2, s * (DW / 2 + 0.045)));
  box(room, 0.06, 0.09, DW + 0.18, wood, -W / 2 + 0.03, DH + 0.045, 0);
  // la porte : pivote sur sa charnière, vers l'intérieur
  const door = new THREE.Group(); door.name = 'door';
  door.position.set(-W / 2 + 0.06, 0, -DW / 2);
  box(door, 0.05, DH - 0.02, DW, woodL, 0, DH / 2, DW / 2);
  [0.55, 1.5].forEach(y => box(door, 0.012, 0.7, DW - 0.3, wood, 0.03, y, DW / 2));
  mesh(door, new THREE.SphereGeometry(0.04, 12, 10), brass, 0.07, 1.02, DW - 0.12);
  // le cadenas accroché à la porte : moraillon, anse en acier, corps en laiton et 6 molettes
  const padlock = new THREE.Group(); padlock.name = 'padlock';
  const metal = (color, m, r) => new THREE.MeshStandardMaterial({ color: color, metalness: m, roughness: r, emissive: color, emissiveIntensity: 0.08 });
  const gold = metal(0xd6ac52, 0.55, 0.3), steel = metal(0xd5d9de, 0.6, 0.22), iron = metal(0x55585e, 0.5, 0.45);
  const lock = new THREE.Group(); lock.position.set(0.085, 1.2, DW - 0.1); lock.scale.setScalar(1.25); padlock.add(lock);
  const shape = new THREE.Shape();                  // corps aux coins arrondis
  shape.moveTo(-0.065, 0.05); shape.lineTo(0.065, 0.05); shape.lineTo(0.065, -0.025);
  shape.quadraticCurveTo(0.065, -0.06, 0.03, -0.06); shape.lineTo(-0.03, -0.06);
  shape.quadraticCurveTo(-0.065, -0.06, -0.065, -0.025);
  const body3d = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.006, bevelSegments: 4 });
  body3d.translate(0, 0, -0.015);
  mesh(lock, body3d, gold, 0, 0, 0).rotation.y = Math.PI / 2;
  mesh(lock, new THREE.TorusGeometry(0.04, 0.0115, 12, 28, Math.PI), steel, 0, 0.085, 0).rotation.y = Math.PI / 2;
  [-0.04, 0.04].forEach(dz => mesh(lock, new THREE.CylinderGeometry(0.0115, 0.0115, 0.04, 12), steel, 0, 0.068, dz));
  const face = document.createElement('canvas'); face.width = 336; face.height = 120;
  const fg = face.getContext('2d');
  fg.fillStyle = '#1a1208'; fg.fillRect(0, 0, 336, 120);
  for (let i = 0; i < 6; i++) {
    const x = 9 + i * 54, shade = fg.createLinearGradient(0, 8, 0, 112);
    shade.addColorStop(0, '#22242a'); shade.addColorStop(0.5, '#f2f3f5'); shade.addColorStop(1, '#22242a');
    fg.fillStyle = shade; fg.fillRect(x, 8, 48, 104);
    fg.fillStyle = '#17120c'; fg.font = 'bold 48px Georgia, serif'; fg.textAlign = 'center'; fg.textBaseline = 'middle'; fg.fillText('0', x + 24, 60);
  }
  const faceTex = new THREE.CanvasTexture(face); faceTex.encoding = THREE.sRGBEncoding; faceTex.anisotropy = 8;
  mesh(lock, new THREE.PlaneGeometry(0.114, 0.041), new THREE.MeshBasicMaterial({ map: faceTex, color: 0xdddddd }), 0.0235, -0.004, 0).rotation.y = Math.PI / 2;
  box(padlock, 0.008, 0.055, 0.21, iron, 0.043, 1.35, DW - 0.06);          // moraillon entre porte et cadre
  box(padlock, 0.05, 0.018, 0.018, iron, 0.065, 1.35, DW - 0.1);           // anneau qui tient l'anse
  [DW - 0.14, DW + 0.025].forEach(z => mesh(padlock, new THREE.SphereGeometry(0.009, 10, 8), steel, 0.049, 1.35, z));
  door.add(padlock);
  room.add(door);
  // mur du miroir : en 3 morceaux, avec une vraie ouverture
  const side = (W - MW) / 2;
  plane(side, H, wallpaper(1, 2), -(MW + side) / 2, H / 2, MIRROR_Z);
  plane(side, H, wallpaper(1, 2), (MW + side) / 2, H / 2, MIRROR_Z);
  plane(MW, H - MH, wallpaper(1, 0.5), 0, MH + (H - MH) / 2, MIRROR_Z);
  // cadre vintage simple en bois, quatre côtés
  const mz = MIRROR_Z + 0.025;
  [-1, 1].forEach(s => box(room, 0.07, MH + 0.07, 0.05, wood, s * (MW / 2 + 0.035), (MH + 0.07) / 2, mz));
  [0.035, MH + 0.035].forEach(y => box(room, MW, 0.07, 0.05, wood, 0, y, mz));
  // plinthes
  box(room, W, 0.12, 0.03, wood, 0, 0.06, D / 2 - 0.015);
  box(room, 0.03, 0.12, D, wood, W / 2 - 0.015, 0.06, 0);
  // un seul tableau (lisible dans le miroir) et lampe suspendue
  hangPainting(room, wood, 1.35, 2.0, D / 2 - 0.02);   // décalé : le théâtre prend le milieu
  const tickClock = hangClock(room, wood, -W / 2 + 0.02, 1.9, 1.87);   // mur de la porte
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
  // la chambre sombre derrière la porte (et son reflet, visible dans le miroir par la porte ouverte)
  const dark = buildDarkRoom(scene, { W: W, H: H, DW: DW, DH: DH, door: door,
    porteFermee: () => angle < 1.2,
    ouvrirPorte: () => { target = 1.6; } });
  mirror.add(dark.group.clone());
  mirror.add(dark.reflet);                         // Luna apparaît dans le miroir
  const avatar = makeAvatar(); mirror.add(avatar);
  const animate = loadEtoile(avatar, scene);
  // la scène du début prend la main sur l'avatar avec « locked »
  const body = window.EscapeAvatar = { holder: avatar, animate: animate, ready: animate.ready, locked: false };
  scene.add(mirror);
  const glass = new THREE.MeshBasicMaterial({ color: 0x9fb8b4, transparent: true, opacity: 0.08, depthWrite: false });
  mesh(scene, new THREE.PlaneGeometry(MW, MH), glass, 0, MH / 2, MIRROR_Z + 0.002);

  scene.add(new THREE.HemisphereLight(0xfff0d8, 0x2a1a10, 0.6));
  const lamp = new THREE.PointLight(0xffd9a0, 0.8, 9); lamp.position.set(0, 2.6, 0); scene.add(lamp);

  let angle = 0, target = 0;
  const setAngle = a => { angle = a; door.rotation.y = a; reflectedDoor.rotation.y = a; };
  let unlocked = false, lastTap = 0;
  const unlock = () => {
    unlocked = true;
    padlock.visible = false;
    reflectedDoor.getObjectByName('padlock').visible = false;
    setDoor(true);
    if (window.EscapeSave) {
      window.EscapeSave.set('escape-door-unlocked', true);
    }
  };
  // le cadenas ouvert le reste, même après un rechargement
  let restored = false;
  const restoreLock = () => {
    const save = window.EscapeSave;
    if (restored || !save) return;
    restored = true;
    if (!save.get('escape-door-unlocked', false) && !save.get('escape-day1-done', false)) return;
    unlocked = true;
    padlock.visible = false;
    reflectedDoor.getObjectByName('padlock').visible = false;
    if (save.get('escape-door-open', false)) { target = 1.6; setAngle(target); }
  };
  const setDoor = (open, instant) => {
    restoreLock();
    if (open && !unlocked) {                     // verrouillée : on montre le cadenas
      if (!instant && Date.now() - lastTap < 1000) setTimeout(() => showPadlock(unlock), 0);
      return;
    }
    target = open ? 1.6 : 0; if (instant) setAngle(target);
    else if (window.EscapeSave) window.EscapeSave.set('escape-door-open', !!open);
  };

  // la table de Home (boîte à musique, cadres, livre) : construite dès qu'on connaît la caméra
  let view = null, down = null, theatre = null, twins = [], cleaned = false;
  window.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; }, true);
  const updateTheatre = dt => {
    if (!theatre) {
      if (!view) return;
      theatre = buildTheatre(scene, { x: 0, z: D / 2 - 0.27, camera: view.camera, canvas: view.canvas, say: say, canUse: () => !body.locked });
      twins = theatre.roots.map(root => {
        const copy = root.clone(), from = [], to = [];
        root.traverse(o => from.push(o)); copy.traverse(o => to.push(o));
        mirror.add(copy);
        return { from: from, to: to };
      });
    }
    theatre.update(dt);
    twins.forEach(t => t.to.forEach((o, i) => {          // le reflet suit (danseuse, couvercle, cadres)
      const a = t.from[i];
      o.position.copy(a.position); o.quaternion.copy(a.quaternion); o.scale.copy(a.scale); o.visible = a.visible;
    }));
  };
  // on retient la caméra et l'écran dès que la pièce est dessinée
  room.children.forEach(o => { if (o.isMesh) o.onBeforeRender = (renderer, s, camera) => { view = { camera: camera, canvas: renderer.domElement, renderer: renderer }; }; });
  window.addEventListener('pointerup', e => {
    if (!view || !down || body.locked) return;
    const locked = document.pointerLockElement;
    if (!locked && (e.target !== view.canvas || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8)) return;
    const r = view.canvas.getBoundingClientRect();
    reach.x = locked ? 0 : (e.clientX - r.left) / r.width * 2 - 1;
    reach.y = locked ? 0 : 1 - (e.clientY - r.top) / r.height * 2;
    // main droite occupée : c'est la gauche ; sinon le côté cliqué
    const busy = window.EscapeItems && window.EscapeItems.heldInfo();
    reach.side = busy || reach.x < -0.05 ? -1 : 1;
    reach.t = 0;
    lastTap = Date.now();
    // clic sur la porte (à moins de 3 m) : le cadenas s'ouvre en grand
    restoreLock();
    if (!unlocked && !window._doorAnimating) {
      const ray = new THREE.Raycaster();
      ray.setFromCamera({ x: reach.x, y: reach.y }, view.camera);
      const hit = ray.intersectObjects(room.children, true)[0];
      let o = hit && hit.distance < 3 ? hit.object : null;
      while (o && o !== door) o = o.parent;
      if (o) setTimeout(() => showPadlock(unlock), 0);
    }
  }, true);
  const updateHand = dt => {
    reach.t = Math.min(REACH_TIME, reach.t + dt);
    animate.show(!body.locked);
    if (!view) return;
    const cam = view.camera, half = Math.tan(cam.fov * Math.PI / 360);
    cam.updateMatrixWorld();
    reach.point.set(reach.x * half * cam.aspect * 0.55, reach.y * half * 0.55 + 0.02, -0.55).applyMatrix4(cam.matrixWorld);
    reach.hold.set(0.18, -0.13, -0.48).applyMatrix4(cam.matrixWorld);
    const info = window.EscapeItems && window.EscapeItems.heldInfo();
    if (info && info.model && GRIP[info.id]) info.model.visible = false;   // plus d'objet flottant : il est dans sa vraie main
  };
  // anciennes parties sauvegardées : on retire de l'inventaire les objets qui ne servent plus
  const cleanItems = () => {
    const items = window.EscapeItems;
    if (cleaned || !items) return;
    cleaned = true;
    // la manivelle : par terre, tant qu'elle n'est ni dans l'inventaire ni sur la boîte
    const onBox = !!(window.EscapeSave && window.EscapeSave.get('escape-crank-on-box', false));
    if (!onBox && !items.has('music_crank')) items.placeOnce('escape-crank-floor-2', 'music_crank', [[-1.78, -2.10]], { floorY: 0, clean: true });
    ['crowbar', 'crowbar_broken'].forEach(id => { if (items.has(id)) items.remove(id, 1); });
  };
  return {
    door: door,
    setDoor: setDoor,
    updateDoor: dt => {
      updateTheatre(dt);
      cleanItems();
      watchItems();
      updateHand(dt);
      tickClock();
      if (angle !== target) setAngle(angle + Math.sign(target - angle) * Math.min(Math.abs(target - angle), dt * 2.2));
      dark.update(dt, angle, view && view.camera, view && view.renderer);
      restoreLock();
    },
    // l'ordinateur apparaît aussi dans le miroir (sans dupliquer ses lumières)
    reflect: obj => {
      const copy = obj.clone(), lights = [];
      copy.traverse(o => { if (o.isLight) lights.push(o); });
      lights.forEach(l => l.parent.remove(l));
      mirror.add(copy);
    },
    lamp: lamp,
    animate: (dt, moving) => { if (!body.locked) animate(dt, moving); },
    collide: p => {
      if (dark.collide(p, angle)) return;
      p.x = Math.max(angle > 1.2 && Math.abs(p.z) < 0.45 ? -Infinity : -W / 2 + 0.3, Math.min(W / 2 - 0.3, p.x));
      p.z = Math.max(-D / 2 + 0.4, Math.min(Math.abs(p.x) < 1.2 ? D / 2 - 0.65 : D / 2 - 0.3, p.z));
    },
    moveAvatar: (x, z, yaw) => { if (body.locked) return; avatar.position.set(x, 0, z); avatar.rotation.y = yaw; }
  };
}
