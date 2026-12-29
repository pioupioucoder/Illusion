// world-escape-game/places/escape-game.js : la chambre de départ (chambre vintage : grand miroir + porte)
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

const W = 5, D = 5, H = 3;                    // taille de la pièce
const MW = 1.4, MH = 2.3;                     // miroir en pied
const EXIT_CODE = '200';                      // code du cadenas du placard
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
// mini calendrier : mars, avec le 12 entouré en rouge
function hangCalendar(room, x, y, z) {
  const c = document.createElement('canvas'); c.width = 420; c.height = 480;
  const g = c.getContext('2d');
  g.fillStyle = '#efe4c6'; g.fillRect(0, 0, 420, 480);
  g.fillStyle = '#5a2d24'; g.fillRect(0, 0, 420, 100);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#efe4c6'; g.font = 'bold 54px Georgia, serif'; g.fillText('MARCH', 210, 54);
  g.fillStyle = '#2a1710'; g.font = 'bold 26px Georgia, serif';
  ['M', 'T', 'W', 'T', 'F', 'S', 'S'].forEach((d, i) => g.fillText(d, 30 + i * 60, 135));
  g.font = '30px Georgia, serif';
  for (let d = 1; d <= 31; d++) g.fillText(String(d), 30 + ((d - 1) % 7) * 60, 190 + Math.floor((d - 1) / 7) * 62);
  g.strokeStyle = '#c0141c'; g.lineWidth = 6; g.beginPath(); g.ellipse(30 + 4 * 60, 252, 29, 27, -0.2, 0, 7); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  mesh(room, new THREE.PlaneGeometry(0.42, 0.48), new THREE.MeshBasicMaterial({ map: t, color: 0xcccccc }), x, y, z).rotation.y = -Math.PI / 2;
}
// le cadenas en grand : des molettes de chiffres à faire tourner
function openPadlock(onOk) {
  if (document.getElementById('esc-lock')) return;
  if (document.pointerLockElement) document.exitPointerLock();
  const div = (parent, css, text) => {
    const e = document.createElement('div'); e.style.cssText = css; e.textContent = text || ''; parent.appendChild(e); return e;
  };
  const back = div(document.body, 'position:fixed;inset:0;z-index:50;background:rgba(0,0,0,.6);display:flex;flex-direction:column;align-items:center;justify-content:center;user-select:none;font-family:Georgia,serif');
  back.id = 'esc-lock';
  const shackle = div(back, 'width:130px;height:90px;border:18px solid #a9a9a9;border-bottom:0;border-radius:85px 85px 0 0;transition:transform .35s');
  const body = div(back, 'display:flex;gap:2px;padding:18px 8px;border-radius:18px;background:linear-gradient(#b8934c,#7d5f2a);box-shadow:0 10px 30px #000');
  const AZ = '0123456789', values = [], faces = [];
  let current = 0, done = false;
  const set = (i, v) => {
    if (done) return;
    values[i] = (v + AZ.length) % AZ.length; faces[i].textContent = AZ[values[i]];
    if (values.map(n => AZ[n]).join('') === EXIT_CODE) {
      done = true; shackle.style.transform = 'translateY(-28px)';
      setTimeout(() => { close(); onOk(); }, 700);
    }
  };
  for (let i = 0; i < EXIT_CODE.length; i++) {
    const col = div(body, 'width:52px;text-align:center;cursor:pointer');
    div(col, 'color:#2a1a08;padding:6px 0', '▲').onclick = () => { current = i; set(i, values[i] + 1); };
    faces.push(div(col, 'background:linear-gradient(#999,#f4ead0 35%,#f4ead0 65%,#999);color:#1c120c;font-size:22px;padding:8px 0;border-radius:4px', '0'));
    div(col, 'color:#2a1a08;padding:6px 0', '▼').onclick = () => { current = i; set(i, values[i] - 1); };
    values.push(0);
  }
  const keys = e => {                          // le jeu ne bouge pas pendant qu'on règle le cadenas
    e.stopImmediatePropagation();
    if (e.type !== 'keydown') return;
    const k = e.key.toLowerCase();
    if (k === 'escape') close();
    else if (k.length === 1 && AZ.includes(k)) { set(current, AZ.indexOf(k)); current = (current + 1) % EXIT_CODE.length; }
  };
  const close = () => { ['keydown', 'keyup'].forEach(n => window.removeEventListener(n, keys, true)); back.remove(); };
  div(back, 'margin-top:18px;color:#fff;font-size:28px;cursor:pointer;padding:4px 16px', '✕').onclick = close;
  ['keydown', 'keyup'].forEach(n => window.addEventListener(n, keys, true));
  ['click', 'mousedown', 'pointerdown', 'touchstart'].forEach(n => back.addEventListener(n, e => e.stopPropagation()));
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
// porte secouée : trois coups sourds fabriqués en WebAudio (aucun fichier son)
let audio = null;
function rattleSound() {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    audio.resume();
    [0, 0.14, 0.3].forEach(d => {
      const t = audio.currentTime + d, o = audio.createOscillator(), g = audio.createGain();
      o.type = 'square'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.1);
      g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + 0.12);
    });
  } catch (e) {}
}
// la barre à pince doit être tenue en main
const hasCrowbar = () => {
  const held = window.EscapeItems && window.EscapeItems.heldInfo();
  return !!held && held.id === 'crowbar';
};

// ce que l'avatar tient dans sa main droite (visible dans le miroir)
// taille réelle et décalage (en mètres) pour que la main tombe sur la poignée
const GRIP = { crowbar: [1.75, 0.13], crowbar_broken: [1.75, 0.13], escape_key: [1.4, 0.09], music_crank: [1, 0.05] };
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
const PICKUPS = ['crowbar', 'crowbar_broken', 'escape_key', 'music_crank'];
function showPickup(def) {
  const e = document.createElement('div');
  e.style.cssText = 'position:fixed;left:50%;top:45%;transform:translate(-50%,-50%);z-index:45;width:130px;height:130px;padding:14px;box-sizing:border-box;border-radius:18px;background:rgba(0,0,0,.75);border:2px solid #b08a3e;pointer-events:none';
  e.innerHTML = def.icon;
  e.firstElementChild.style.cssText = 'width:100%;height:100%';
  document.body.appendChild(e);
  say('I got the ' + def.name.toLowerCase() + '.');
  setTimeout(() => {
    e.style.transition = 'all .6s ease-in';
    e.style.top = '95%'; e.style.opacity = '0'; e.style.transform = 'translate(-50%,-50%) scale(.3)';
    setTimeout(() => e.remove(), 700);
  }, 1300);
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
const REACH_TIME = 0.6;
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
  // cadre vintage simple en bois, quatre côtés
  const mz = MIRROR_Z + 0.025;
  [-1, 1].forEach(s => box(room, 0.07, MH + 0.07, 0.05, wood, s * (MW / 2 + 0.035), (MH + 0.07) / 2, mz));
  [0.035, MH + 0.035].forEach(y => box(room, MW, 0.07, 0.05, wood, 0, y, mz));
  // plinthes
  box(room, W, 0.12, 0.03, wood, 0, 0.06, D / 2 - 0.015);
  box(room, 0.03, 0.12, D, wood, W / 2 - 0.015, 0.06, 0);
  // un seul tableau (lisible dans le miroir) et lampe suspendue
  hangPainting(room, wood, 0, 2.0, D / 2 - 0.02);
  hangCalendar(room, W / 2 - 0.012, 2.15, 0.3);        // au-dessus du PC
  mesh(room, new THREE.CylinderGeometry(0.006, 0.006, 0.4, 6), wood, 0, H - 0.2, 0);
  mesh(room, new THREE.CylinderGeometry(0.08, 0.24, 0.18, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xd9a35f, side: THREE.DoubleSide }), 0, H - 0.46, 0);
  // placard sous le tableau, tiroir fermé par un cadenas à chiffres
  const cz = D / 2 - 0.22;                               // centre du meuble
  box(room, 1.0, 0.5, 0.4, wood, 0, 0.25, cz);
  [-1, 1].forEach(s => box(room, 0.04, 0.3, 0.4, wood, s * 0.48, 0.65, cz));
  box(room, 1.08, 0.04, 0.44, woodL, 0, 0.82, cz);
  [-0.24, 0.24].forEach(x => box(room, 0.44, 0.38, 0.015, woodL, x, 0.26, cz - 0.205));
  const drawer = new THREE.Group(); drawer.name = 'drawer'; drawer.position.z = cz;
  box(drawer, 0.88, 0.02, 0.38, woodL, 0, 0.52, 0);
  [-1, 1].forEach(s => box(drawer, 0.02, 0.1, 0.38, woodL, s * 0.43, 0.57, 0));
  box(drawer, 0.91, 0.27, 0.03, woodL, 0, 0.65, -0.2);
  const lock = new THREE.Group(); lock.name = 'lock';
  box(lock, 0.11, 0.09, 0.045, brass, 0, 0.63, -0.238);
  mesh(lock, new THREE.TorusGeometry(0.035, 0.01, 8, 20, Math.PI), std(0xa9a9a9, 0.8), 0, 0.675, -0.238);
  drawer.add(lock);
  mesh(drawer, new THREE.SphereGeometry(0.025, 10, 8), brass, 0.25, 0.65, -0.23);
  room.add(drawer);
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

  let angle = 0, target = 0, shake = 0;
  let forcing = null;                          // animation en cours : { t, step, done }
  // la barre coincée entre la porte et le cadre (et sa copie dans le miroir)
  const wedges = [room, reflection].map(parent => {
    const pivot = new THREE.Group(); pivot.position.set(-W / 2 + 0.1, 1.05, DW / 2 - 0.02);
    pivot.visible = false; parent.add(pivot); return pivot;
  });
  const setWedge = id => wedges.forEach(p => {
    p.clear(); p.visible = !!id;
    if (!id) return;
    const bar = window.EscapeModels[id]();
    bar.scale.multiplyScalar(1.75); bar.rotation.y = Math.PI; bar.position.x = 0.25;
    p.add(bar);
  });
  const updateForcing = dt => {
    const f = forcing;
    f.t += dt;
    if (f.t < 1.5) {                           // 1) on fait levier : trois efforts
      const push = Math.max(0, Math.sin(f.t * Math.PI * 4));
      wedges.forEach(p => { p.rotation.y = push * 0.5; });
      door.rotation.y = reflectedDoor.rotation.y = push * 0.045;
      const n = Math.floor(f.t / 0.5);
      if (n >= f.step) { f.step = n + 1; rattleSound(); }
    } else if (!f.broken) {                    // 2) la serrure cède, la barre se tord
      f.broken = true;
      setWedge('crowbar_broken'); rattleSound();
      target = 1.6; say('The crowbar is broken.');
    } else {                                   // 3) la porte s'ouvre lentement
      setAngle(Math.min(target, angle + dt * 1.1));
      if (angle === target && (f.wait = (f.wait || 0) + dt) > 0.5) {
        forcing = null; setWedge(null);
        window.EscapeItems.add('crowbar_broken', 1);   // va dans l'inventaire, pas dans la main
        if (f.done) f.done();
      }
    }
  };
  const setAngle = a => { angle = a; door.rotation.y = a; reflectedDoor.rotation.y = a; };
  const flag = k => !!(window.EscapeSave && window.EscapeSave.get(k, false));
  const keep = k => { if (window.EscapeSave) window.EscapeSave.set(k, true); };
  const setDoor = (open, instant, onOpened) => {
    if (forcing) return false;
    if (open && !flag('doorForced')) {
      target = 0;
      if (instant) setAngle(0);
      else if (hasCrowbar()) {
        keep('doorForced'); window.EscapeItems.remove('crowbar', 1);
        forcing = { t: 0, step: 0, done: onOpened }; setWedge('crowbar');
      }
      else { shake = 0.55; rattleSound(); say('I need something to force the door open.'); }
      return false;
    }
    target = open ? 1.6 : 0; if (instant) setAngle(target);
  };

  // tiroir : clic dessus (près du meuble) -> cadenas, puis il coulisse avec les objets dedans
  const reflectedDrawer = reflection.getObjectByName('drawer');
  let openNow = false, slide = 0, placed = false, view = null, down = null;
  drawer.children[0].onBeforeRender = (renderer, s, camera) => { view = { camera: camera, canvas: renderer.domElement }; };
  drawer.children[3].onBeforeRender = drawer.children[0].onBeforeRender;
  const ray = new THREE.Raycaster();
  window.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; }, true);
  window.addEventListener('pointerup', e => {
    if (!view || !down || openNow || flag('cabinetUnlocked') || body.locked || document.getElementById('esc-lock')) return;
    const locked = document.pointerLockElement;
    if (!locked && (e.target !== view.canvas || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8)) return;
    if (Math.hypot(avatar.position.x, avatar.position.z - cz) > 1.4) return;
    const r = view.canvas.getBoundingClientRect();
    ray.setFromCamera(locked ? { x: 0, y: 0 } : { x: (e.clientX - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - r.top) / r.height * 2 }, view.camera);
    if (ray.intersectObject(drawer, true).length) openPadlock(() => { keep('cabinetUnlocked'); openNow = true; });
  }, true);
  // on retient la caméra et l'écran dès que la pièce est dessinée
  room.children.forEach(o => { if (o.isMesh) o.onBeforeRender = (renderer, s, camera) => { view = { camera: camera, canvas: renderer.domElement }; }; });
  window.addEventListener('pointerup', e => {
    if (!view || !down || body.locked || document.getElementById('esc-lock')) return;
    const locked = document.pointerLockElement;
    if (!locked && (e.target !== view.canvas || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8)) return;
    const r = view.canvas.getBoundingClientRect();
    reach.x = locked ? 0 : (e.clientX - r.left) / r.width * 2 - 1;
    reach.y = locked ? 0 : 1 - (e.clientY - r.top) / r.height * 2;
    // main droite occupée : c'est la gauche ; sinon le côté cliqué
    const busy = window.EscapeItems && window.EscapeItems.heldInfo();
    reach.side = busy || reach.x < -0.05 ? -1 : 1;
    reach.t = 0;
  }, true);
  const updateHand = dt => {
    reach.t = Math.min(REACH_TIME, reach.t + dt);
    animate.show(!body.locked);
    if (!view) return;
    const cam = view.camera, half = Math.tan(cam.fov * Math.PI / 360);
    cam.updateMatrixWorld();
    reach.point.set(reach.x * half * cam.aspect * 0.55, reach.y * half * 0.55 - 0.08, -0.55).applyMatrix4(cam.matrixWorld);
    reach.hold.set(0.2, -0.24, -0.48).applyMatrix4(cam.matrixWorld);
    const info = window.EscapeItems && window.EscapeItems.heldInfo();
    if (info && info.model && GRIP[info.id]) info.model.visible = false;   // plus d'objet flottant : il est dans sa vraie main
  };
  const updateDrawer = dt => {
    openNow = flag('cabinetUnlocked');                    // suit aussi un RESET
    slide = openNow ? Math.min(0.34, slide + dt * 0.6) : 0;
    [drawer, reflectedDrawer].forEach(d => { d.position.z = cz - slide; d.getObjectByName('lock').visible = !openNow; });
    if (!openNow) placed = false;
    else if (!placed && slide === 0.34 && window.EscapeItems) {
      placed = true;
      window.EscapeItems.placeOnce('escape-crowbar', 'crowbar', [[-0.12, cz - 0.36]], { floorY: 0.53 });
      window.EscapeItems.placeOnce('escape-crank', 'music_crank', [[0.27, cz - 0.34]], { floorY: 0.53 });
    }
  };
  return {
    door: door,
    setDoor: setDoor,
    updateDoor: dt => {
      updateDrawer(dt);
      watchItems();
      updateHand(dt);
      if (forcing) { updateForcing(dt); return; }
      if (shake > 0) {
        shake = Math.max(0, shake - dt);
        const a = shake ? Math.abs(Math.sin(shake * 40)) * 0.035 * shake / 0.55 : 0;
        door.rotation.y = reflectedDoor.rotation.y = angle + a;
      }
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
      p.z = Math.max(-D / 2 + 0.4, Math.min(Math.abs(p.x) < 0.75 ? D / 2 - 0.65 : D / 2 - 0.3, p.z));
    },
    moveAvatar: (x, z, yaw) => { if (body.locked) return; avatar.position.set(x, 0, z); avatar.rotation.y = yaw; }
  };
}
