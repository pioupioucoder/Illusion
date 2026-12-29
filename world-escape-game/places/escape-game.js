// world-escape-game/places/escape-game.js : la chambre de départ (chambre vintage : grand miroir + porte)
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { buildTheatre } from './theatre.js';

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

// ---------- menu : le bouton home et la fin du jour mènent ici ----------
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
#esc-lock,#esc-end{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;font-family:Georgia,serif;user-select:none;-webkit-user-select:none}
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
#esc-end{z-index:100;background:#000;color:#f4ead0;font-size:clamp(34px,9vw,72px);opacity:0;transition:opacity 1.4s}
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
function endOfDay() {
  const end = document.createElement('div'); end.id = 'esc-end'; end.textContent = 'end of Day 1';
  document.body.appendChild(end);
  setTimeout(() => { end.style.opacity = '1'; }, 30);
  const home = document.createElement('button');
  home.textContent = 'Home';
  home.style.cssText = 'position:absolute;left:50%;transform:translateX(-50%);bottom:calc(8% + env(safe-area-inset-bottom,0px));font:20px Georgia,serif;letter-spacing:.2em;color:#f4ead0;background:none;border:1px solid #b08a3e;border-radius:6px;padding:14px 34px;cursor:pointer';
  home.onclick = goMenu;
  end.appendChild(home);
  if (document.pointerLockElement) document.exitPointerLock();
  ['pointerdown', 'pointerup', 'click', 'touchstart', 'touchend'].forEach(t => end.addEventListener(t, e => e.stopPropagation()));
  setTimeout(goMenu, 6000);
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
    if (window.EscapeSave) window.EscapeSave.set('escape-day1-done', true);
    setTimeout(endOfDay, 1800);
  };
  const setDoor = (open, instant) => {
    if (open && !unlocked) {                     // verrouillée : on montre le cadenas
      if (!instant && Date.now() - lastTap < 1000) setTimeout(() => showPadlock(unlock), 0);
      return;
    }
    target = open ? 1.6 : 0; if (instant) setAngle(target);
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
  room.children.forEach(o => { if (o.isMesh) o.onBeforeRender = (renderer, s, camera) => { view = { camera: camera, canvas: renderer.domElement }; }; });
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
      p.x = Math.max(-W / 2 + 0.3, Math.min(W / 2 - 0.3, p.x));
      p.z = Math.max(-D / 2 + 0.4, Math.min(Math.abs(p.x) < 1.2 ? D / 2 - 0.65 : D / 2 - 0.3, p.z));
    },
    moveAvatar: (x, z, yaw) => { if (body.locked) return; avatar.position.set(x, 0, z); avatar.rotation.y = yaw; }
  };
}
