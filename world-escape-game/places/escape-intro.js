// world-escape-game/places/escape-intro.js : la scène du début (Luna), avant de pouvoir bouger
// Pour la rejouer : RESET de la sauvegarde.
import * as THREE from 'three';
import * as SU from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createLuna, lunaDialog, POSE } from '../engine/luna-core.js';

const LINES = [
  'Oi oi oi, look who got kidnapped… my adorable Étoile.',
  'Did you really think I’d let you marry her without doing anything about it?',
  'Everything is just like in my dream now: just you and me, with absolutely no one around to steal you away from me.',
  'There’s just one last obstacle standing between us and our happiness…',
  '…those legs of yours that keep carrying you far away from me.',
  'So be a good girl and wait patiently for me while I go get my tools.',
  'Soon, we’ll be very, very happy together!!',
  'I love you, Étoile.'
];
const T_SAY = 3.0;
const smooth = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };

export function buildIntro(scene, camera) {
  const none = { active: () => false, update: () => {} };
  const reglage = new URLSearchParams(location.search).has('pose');   // &pose=1 : régler les mains à l'écran
  if (!camera || (!reglage && window.EscapeSave && window.EscapeSave.get('introDone', false))) return none;

  // Luna se charge après le tap (sinon le bouton ne répond plus), pendant que la barre avance
  let luna = null;
  let since = 0;
  const load = () => { luna = createLuna(scene); since = performance.now(); };
  if (window.BTLoad && window.BTLoad.whenStarted) window.BTLoad.whenStarted(load); else load();
  // le loader attend ce « oui » : Luna, puis Étoile (15 s maximum pour elle)
  window.EscapeIntroReady = () => !!luna && (luna.failed || (luna.ready &&
    ((window.EscapeAvatar && window.EscapeAvatar.ready()) || performance.now() - since > 15000)));

  // ── écran : flou, teinte, noir, cadre de texte (sans nom) ──
  const mk = (css, parent) => { const e = document.createElement('div'); e.style.cssText = css; (parent || root).appendChild(e); return e; };
  const root = mk('position:fixed;inset:0;z-index:60;touch-action:none;user-select:none', document.body);
  const mask = 'radial-gradient(ellipse at 50% 42%,rgba(0,0,0,0) 14%,rgba(0,0,0,1) 64%)';
  const edge = mk('position:absolute;inset:0;-webkit-mask-image:' + mask + ';mask-image:' + mask);
  const full = mk('position:absolute;inset:0');
  const tint = mk('position:absolute;inset:0;background:radial-gradient(ellipse at 50% 45%,rgba(0,0,0,0) 35%,rgba(90,60,130,.55) 100%)');
  const black = mk('position:absolute;inset:0;background:#000');
  const blur = (el, px) => { const f = px < 0.3 ? 'none' : 'blur(' + px.toFixed(1) + 'px)'; el.style.backdropFilter = f; el.style.webkitBackdropFilter = f; };

  // ── le vrai avatar d'Étoile : assis dans le miroir, et une copie devant toi pour voir tes mains ──
  const cloneSkinned = SU.clone || SU.SkeletonUtils.clone;
  const NAMES = ['Hips', 'Head', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot',
    'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand'];
  const bones = root3 => {
    const b = {}, all = [];
    root3.traverse(o => {
      if (!o.isBone) return;
      all.push(o);
      NAMES.forEach(n => { if (!b[n] && o.name.endsWith(n)) b[n] = o; });
    });
    return { b: b, all: all };
  };
  let me = null;
  function setupBody() {
    const av = window.EscapeAvatar;
    if (me || !av || !av.ready()) return;
    av.animate(0.016, false);                          // pose debout normale, qui sert de base
    const copy = cloneSkinned(av.holder), real = bones(copy), mir = bones(av.holder);
    if (NAMES.some(n => !real.b[n])) return;
    const base = mir.all.map(o => ({ p: o.position.clone(), q: o.quaternion.clone() }));
    copy.visible = false; scene.add(copy);
    av.locked = true;
    me = { av: av, copy: copy, real: real, mir: mir, base: base };
  }
  // tourne un os pour que son enfant pointe vers « dir » (w : 0 = debout, 1 = pose complète)
  function aim(bone, child, x, y, z, w) {
    const from = bone.getWorldPosition(new THREE.Vector3());
    const cur = child.getWorldPosition(new THREE.Vector3()).sub(from).normalize();
    const turn = new THREE.Quaternion().setFromUnitVectors(cur, new THREE.Vector3(x, y, z).normalize());
    const world = new THREE.Quaternion().slerp(turn, w).multiply(bone.getWorldQuaternion(new THREE.Quaternion()));
    bone.quaternion.copy(bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
  }
  // w : assise (1) → debout (0) ; up : mains levées devant le visage ; wrist : poignets qui tournent
  function pose(w, up, wrist) {
    if (!me) return;
    const b = me.real.b;
    me.real.all.forEach((o, i) => { o.position.copy(me.base[i].p); o.quaternion.copy(me.base[i].q); });
    [me.copy, me.av.holder].forEach(h => { h.position.set(sx, 0, sz); h.rotation.set(0, 0, 0); });
    me.copy.updateMatrixWorld(true);
    const hips = b.Hips.getWorldPosition(new THREE.Vector3());
    hips.lerp(new THREE.Vector3(sx, 0.14, sz), w);
    b.Hips.position.copy(b.Hips.parent.worldToLocal(hips));
    [['Left', -1], ['Right', 1]].forEach(([n, s]) => {
      aim(b[n + 'UpLeg'], b[n + 'Leg'], s * 0.15, 0.12, -1, w);
      aim(b[n + 'Leg'], b[n + 'Foot'], s * 0.05, -0.2, -1, w);
      aim(b[n + 'Arm'], b[n + 'ForeArm'], s * (0.25 - 0.05 * up), -1, -0.1 - 0.3 * up, w);
      aim(b[n + 'ForeArm'], b[n + 'Hand'], s * (0.05 - 0.2 * up), -0.6 + 0.9 * up, -0.8 - 0.2 * up, w);
      b[n + 'Hand'].rotateY(s * wrist);
    });
    me.real.all.forEach((o, i) => { me.mir.all[i].position.copy(o.position); me.mir.all[i].quaternion.copy(o.quaternion); });
    b.Head.scale.setScalar(0.001);                     // la caméra est dans sa tête (le reflet la garde)
    me.copy.updateMatrixWorld(true);
  }
  function releaseBody() {
    if (!me) return;
    me.mir.all.forEach((o, i) => { o.position.copy(me.base[i].p); o.quaternion.copy(me.base[i].q); });
    scene.remove(me.copy);
    me.av.locked = false; me = null;
  }
  // tes yeux, et le point entre tes deux mains
  function eyes() {
    if (!me) return new THREE.Vector3(sx, 0.78, sz);
    return me.real.b.Head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.08, -0.07));
  }
  function handsPitch(from) {
    if (!me) return -0.75;
    const m = me.real.b.LeftHand.getWorldPosition(new THREE.Vector3())
      .add(me.real.b.RightHand.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5);
    return Math.atan2(m.y - from.y, Math.max(0.05, from.z - m.z));
  }

  function panneau() {
    const p = mk('position:fixed;left:0;right:0;top:0;z-index:80;max-height:34%;overflow:auto;background:rgba(0,0,0,.8);color:#fff;font:13px monospace;padding:8px', document.body);
    ['pointerdown', 'click', 'mousedown', 'touchstart'].forEach(n => p.addEventListener(n, ev => ev.stopPropagation()));
    const sortie = document.createElement('textarea');
    const noter = () => { sortie.value = JSON.stringify(POSE); try { localStorage.setItem('lunaPose', sortie.value); } catch (err) { /* à copier à la main */ } };
    [['cote', 'mains écartées', 0, 0.25], ['haut', 'mains hautes', -0.12, 0.2], ['avant', 'mains devant', 0, 0.25],
     ['ecart', 'doigts écartés', -0.6, 1], ['penche', 'doigts vers toi', -1, 1], ['paume', 'tourner les poignets', -3.14, 3.14],
     ['coudeCote', 'coudes écartés', -1, 1.5], ['coudeAvant', 'coudes devant', -0.5, 2]].forEach(a => {
      const l = mk('display:flex;gap:8px;align-items:center;min-height:30px', p);
      mk('width:150px', l).textContent = a[1];
      const r = document.createElement('input');
      r.type = 'range'; r.min = a[2]; r.max = a[3]; r.step = 0.005; r.value = POSE[a[0]]; r.style.flex = '1';
      r.addEventListener('input', () => { POSE[a[0]] = +r.value; noter(); });
      l.appendChild(r);
    });
    sortie.style.cssText = 'width:100%;height:44px'; sortie.readOnly = true; p.appendChild(sortie); noter();
  }
  if (reglage) panneau();

  const savedPos = new THREE.Vector3(), savedQ = new THREE.Quaternion();
  let phase = 'wait', t = 0, last = 0, dialog = null, sx = 0, sz = 0, yaw = 0, pitch = 1.2;
  // la scène ne commence qu'une fois le loader disparu (1,1 s de fondu)
  let started = !(window.BTLoad && window.BTLoad.whenReady);
  if (!started) window.BTLoad.whenReady(() => { setTimeout(() => { started = true; }, 1100); });

  root.addEventListener('pointerdown', e => { e.stopPropagation(); if (dialog) dialog.advance(); });
  ['click', 'mousedown', 'touchstart'].forEach(n => root.addEventListener(n, e => e.stopPropagation()));
  const keys = e => {                                  // on ne bouge pas pendant la scène
    if (dialog || (window.BTLoad && window.BTLoad.active())) return;   // pendant le texte, c'est lui qui gère les touches
    e.stopImmediatePropagation();
  };
  ['keydown', 'keyup'].forEach(n => window.addEventListener(n, keys, true));

  function finish() {
    phase = 'done';
    delete window.EscapeIntroReady;
    ['keydown', 'keyup'].forEach(n => window.removeEventListener(n, keys, true));
    root.remove(); releaseBody(); if (dialog) dialog.close();
    luna.hide(true);
    camera.position.copy(savedPos); camera.quaternion.copy(savedQ);
    if (window.EscapeSave) window.EscapeSave.set('introDone', true);
  }
  const look = (x, y, z, ya, pi) => { camera.position.set(x, y, z); camera.rotation.set(pi, ya, 0, 'YXZ'); };

  function update() {
    const now = performance.now(), dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    if (phase === 'done') return;
    if (phase === 'wait') {
      savedPos.copy(camera.position); savedQ.copy(camera.quaternion);
      if (!started || !luna) return;
      luna.update(dt);
      if (luna.failed) { console.warn('[Escape] Luna non chargée : scène du début sautée'); finish(); return; }
      if (!luna.ready) return;
      sx = Math.max(-1.5, Math.min(1.5, savedPos.x)); sz = Math.max(-0.8, Math.min(1.8, savedPos.z));
      phase = 'dream'; t = 0;
    }
    t += dt;
    luna.update(dt);
    setupBody();
    if (phase === 'dream' || phase === 'talk' || phase === 'leave') pose(1, 0, 0);
    let bl = 0, fl = 0, ti = 0, bk = 0;

    if (phase === 'dream' || phase === 'talk' || phase === 'leave') {
      const it = phase === 'leave' ? 100 + t : t;
      if (!reglage && phase === 'dream' && t > T_SAY) { phase = 'talk';
        dialog = lunaDialog(LINES, { bloque: true, onEnd: () => { dialog = null; phase = 'leave'; t = 0; } });
      }
      const clock = now / 1000;
      const eye = 0.22;
      luna.sit({
        hips: new THREE.Vector3(sx + Math.sin(clock * 0.7) * 0.015, 0.44, sz - 0.55),   // déjà sur toi
        yaw: 0, lean: 0.7, look: new THREE.Vector3(sx, eye, sz),
        hands: 1, floorY: 0.03, spread: 0.42, opacity: 1, t: clock, tilt: 0.18,
        cover: phase === 'leave' ? smooth(t / 1.4) : 0   // puis une main te cache les yeux
      });
      // allongée par terre : ton regard monte vers son visage
      let ty = 0, tp = 1.2;
      const h = luna.headPos;
      if (h.y - eye > 0.05) {
        const dx = h.x - sx, dz = h.z - sz;
        ty = Math.atan2(-dx, -dz); tp = Math.min(1.45, Math.atan2(h.y - eye, Math.hypot(dx, dz)));
      }
      const k = (phase === 'dream' && t <= dt) ? 1 : Math.min(1, dt * 2.5);
      yaw += Math.atan2(Math.sin(ty - yaw), Math.cos(ty - yaw)) * k; pitch += (tp - pitch) * k;
      look(sx, eye + Math.sin(clock * 1.3) * 0.006, sz, yaw, pitch);

      bl = 6 + 2 * Math.sin(it * 0.9); fl = 1; ti = 0.45; bk = 1 - smooth(it / 2.8);
      if (phase === 'leave') {                        // sa main sur tes yeux, puis noir
        const q = smooth((t - 1.1) / 1.0); bl += q * 6; fl += q * 4; bk = q;
        if (t > 2.6) { phase = 'hands'; t = 0; luna.release(); luna.hide(true); }
      }
    } else {
      // réveil : assise par terre, tu regardes tes mains, puis tu te relèves
      const open = smooth(t / 1.8);
      bl = 14 * (1 - open); fl = 10 * (1 - open); ti = 0.4 * (1 - open); bk = 1 - smooth(t / 1.2);
      if (me) me.copy.visible = true;
      if (phase === 'hands') {
        const down = smooth((t - 1.4) / 1.2), up = smooth((t - 1.8) / 1.0);
        pose(1, up, Math.sin(Math.max(0, t - 3.2) * 2.2) * 0.9);
        const e = eyes();
        look(e.x, e.y, e.z, 0, handsPitch(e) * down);
        if (t > 6) { phase = 'rise'; t = 0; }
      } else {
        const q = smooth(t / 2.4);
        bl = fl = ti = bk = 0;
        pose(1 - q, 1 - smooth(t / 0.8), 0);
        const e = eyes();
        look(e.x, e.y, e.z, 0, -0.75);
        const fromQ = camera.quaternion.clone(), end = smooth((q - 0.6) / 0.4);
        camera.position.lerp(savedPos, end);
        camera.quaternion.copy(fromQ).slerp(savedQ, q);
        if (me && q > 0.85) me.copy.visible = false;
        if (t >= 2.4) { finish(); return; }
      }
    }
    if (reglage) bl = fl = ti = bk = 0;              // image nette pour régler
    blur(edge, bl); blur(full, fl); tint.style.opacity = ti.toFixed(3); black.style.opacity = bk.toFixed(3);
  }

  return { active: () => phase !== 'done', update: update };
}
