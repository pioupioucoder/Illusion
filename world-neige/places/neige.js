// world-neige/places/neige.js : le monde de la NEIGE, tout seul.
// Forêt enneigée sans fin + balançoire dans la brume, et la maison d'Evelyn (avec son intérieur) à ~23 m de la balançoire.
// Chargé par world-neige/places/neige-world.js (lancé par world_base.html?world=neige.js). Ce fichier ne dépend de RIEN d'autre que :
//   avatar-loader.js, objects/bookreader.js, objects/journal.js, world-neige/engine/evelyn-core.js (la séance + la voix piper).
// Plus aucun lien avec home.js, dreamcore.js, final_stage.js (l'asile) ni les autres avatars : Evelyn est le seul avatar.
//
// La balançoire marche toujours : on clique dessus (ou E), on s'assoit, elle se balance 3 tours, la brume s'épaissit... puis on se relève.
// Elle ne mène NULLE PART : plus de blanc final, plus de sortie, on peut recommencer autant qu'on veut.
//
// Ce fichier est AUTONOME : la forêt, la balançoire ET la maison d'Evelyn (intérieur, objets, lumières, lit, livres, carnet, et Evelyn elle-même
// avec son corps et ses animations) sont tous ici. Elle partage les clés de sauvegarde (bt_house_lights, bt_house_doors, carnet) avec l'ancienne maison.
// Si la maison plante, la neige marche quand même (erreur dans la console).
// neige-world.js appelle buildNeige({ camera, canvas, view, isBusy }) : la maison en a besoin pour les clics, les murs et la hauteur des yeux.
import * as THREE from 'three';
// ── pour la maison d'Evelyn (plus bas dans ce fichier) ──
import { loadMixamoAvatar } from '../../avatar-loader.js';
import { createBookReader, bookDir } from '../../objects/bookreader.js';
import { createJournal } from '../../objects/journal.js';

// La séance vit dans world-neige/engine/evelyn-core.js (window.EvelynTherapy). Personne d'autre ne le charge ici : on le charge nous-mêmes.
// Import « à part » : s'il échoue, la neige marche quand même et la console dit pourquoi.
if (typeof window !== 'undefined' && !window.EvelynTherapy) {
  import('../engine/evelyn-core.js').catch(function (e) { console.error('[séance] world-neige/engine/evelyn-core.js ne se charge pas :', e); });
}

// ═══ PETITS OUTILS INTÉGRÉS (avant : lightpool.js, outils.js → createHub, objects/sleepable.js) ═══
// Ce fichier n'a donc plus besoin d'aucun de ces trois fichiers.

// ── flaque de lumière posée sur le sol : disque dégradé additif, aucune vraie lumière ──
let _poolTex = null;
const _poolMats = new Map();
function lightPool(parent, x, y, z, r, color, alpha) {
  if (!_poolTex) {
    const S = 128, c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    gr.addColorStop(0.7, 'rgba(255,255,255,0.16)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    _poolTex = new THREE.CanvasTexture(c);
  }
  const key = color + ':' + alpha;
  let m = _poolMats.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({
      map: _poolTex, color: color, transparent: true, opacity: alpha,
      blending: THREE.AdditiveBlending, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -12, polygonOffsetUnits: -80
    });
    _poolMats.set(key, m);
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), m);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y + 0.05, z);
  mesh.renderOrder = 2;
  parent.add(mesh);
  return mesh;
}

// ── bouton d'action partagé : un seul bouton à l'écran, le plus proche gagne ──
function createHub(action) {
  let cands = [];
  let shownId = null, shownLabel = null;
  return {
    request: function (id, label, fn, dist) { cands.push({ id: id, label: label, fn: fn, dist: dist }); },
    flush: function () {
      let best = null;
      for (let i = 0; i < cands.length; i++) if (!best || cands[i].dist < best.dist) best = cands[i];
      cands = [];
      if (!action) return;
      if (best) {
        if (shownId !== best.id || shownLabel !== best.label) {
          action.show(best.label, best.fn);
          shownId = best.id; shownLabel = best.label;
        }
      } else if (shownId !== null) {
        action.hide();
        shownId = null; shownLabel = null;
      }
    }
  };
}

// ── dormir dans un lit (même déroulé que le lit de la chambre dans home.js) ──
// s'allonge → regarde le plafond → les paupières se ferment → onSleep() (le mini-jeu de Pitou) → wakeUp() → se relève là où on était.
// o : { camera, lyingPos (Vector3), headDir (Vector3 pieds → tête), onSleep() (le rêve ; il doit rappeler wakeUp), onWake(), autoWake (secondes, seulement sans onSleep) }
// Renvoie { startSleep, wakeUp, isSleeping, update(dt) }. Le clic sur le lit est géré par la maison (addItem).
function makeSleepable(o) {
  const camera = o.camera;
  const S = { phase: 'idle', t: 0, clock: 0 };
  const startPos = new THREE.Vector3(), startQ = new THREE.Quaternion();
  const lyingQ = new THREE.Quaternion();
  const e0 = new THREE.Euler(), e1 = new THREE.Euler(), PITCH = Math.PI / 2 - 0.01;
  let yaw1 = 0;
  function pencher(k) {                                  // 0 = debout, 1 = couché : on tourne la tête puis on lève les yeux, jamais de roulis
    const d = Math.atan2(Math.sin(yaw1 - e0.y), Math.cos(yaw1 - e0.y));
    camera.quaternion.setFromEuler(e1.set(e0.x + (PITCH - e0.x) * k, e0.y + d * k, 0, 'YXZ'));
  }
  const ease = function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  const autoWake = o.autoWake === undefined ? 8 : o.autoWake;

  // paupières : deux bandes noires qui se rejoignent au milieu de l'écran
  let lidsEl = null, lidTop = null, lidBot = null;
  function setLids(a) {
    if (!lidsEl) {
      lidsEl = document.createElement('div');
      lidsEl.style.cssText = 'position:fixed;inset:0;z-index:40;pointer-events:none;display:none;overflow:hidden';
      const bar = 'position:absolute;left:0;right:0;height:0;background:#000;box-shadow:0 0 60px 36px #000';
      lidTop = document.createElement('div'); lidTop.style.cssText = bar + ';top:0';
      lidBot = document.createElement('div'); lidBot.style.cssText = bar + ';bottom:0';
      lidsEl.appendChild(lidTop); lidsEl.appendChild(lidBot);
      document.body.appendChild(lidsEl);
    }
    lidsEl.style.display = a <= 0.001 ? 'none' : 'block';
    lidTop.style.height = (a * 50.5) + '%';
    lidBot.style.height = (a * 50.5) + '%';
  }

  function next(phase) { S.phase = phase; S.t = 0; }

  function startSleep() {
    if (S.phase !== 'idle') return;
    startPos.copy(camera.position);
    startQ.copy(camera.quaternion);
    e0.setFromQuaternion(startQ, 'YXZ');
    yaw1 = Math.atan2(o.headDir.x, o.headDir.z);        // au plafond, le haut de l'écran vers la tête de lit
    lyingQ.setFromEuler(e1.set(PITCH, yaw1, 0, 'YXZ'));
    next('lying');
  }

  function wakeUp() {
    if (S.phase !== 'asleep' && S.phase !== 'closing') return;
    next('waking');
    if (o.onWake) o.onWake();
  }

  function update(dt) {
    if (S.phase === 'idle') return;
    S.t += dt; S.clock += dt;
    let k;
    if (S.phase === 'lying') {
      k = Math.min(S.t / 2.0, 1);
      const e = ease(k);
      camera.position.lerpVectors(startPos, o.lyingPos, e);
      camera.position.y += Math.sin(Math.PI * e) * 0.12;
      pencher(e);
      if (k >= 1) next('rest');
    } else if (S.phase === 'rest') {
      camera.position.copy(o.lyingPos);
      camera.position.y += Math.sin(S.clock * 1.6) * 0.008;
      camera.quaternion.copy(lyingQ);
      if (S.t >= 1.4) next('closing');
    } else if (S.phase === 'closing') {
      k = Math.min(S.t / 1.8, 1);
      camera.position.copy(o.lyingPos);
      camera.quaternion.copy(lyingQ);
      setLids(ease(k));
      if (k >= 1) { next('asleep'); if (o.onSleep) o.onSleep(); }       // endormi : le rêve (mini-jeu) commence
    } else if (S.phase === 'asleep') {
      camera.position.copy(o.lyingPos);
      camera.quaternion.copy(lyingQ);
      if (!o.onSleep && autoWake > 0 && S.t >= autoWake) wakeUp();      // sans rêve : on se réveille tout seul
    } else if (S.phase === 'waking') {
      k = Math.min(S.t / 2.2, 1);
      camera.position.copy(o.lyingPos);
      camera.quaternion.copy(lyingQ);
      setLids(1 - ease(k));
      if (k >= 1) next('rising');
    } else if (S.phase === 'rising') {
      k = Math.min(S.t / 1.6, 1);
      const e = ease(k);
      camera.position.lerpVectors(o.lyingPos, startPos, e);
      camera.position.y += Math.sin(Math.PI * e) * 0.15;
      pencher(1 - e);
      if (k >= 1) { setLids(0); S.phase = 'idle'; }
    }
  }

  return {
    startSleep: startSleep,
    wakeUp: wakeUp,
    isSleeping: function () { return S.phase !== 'idle'; },
    update: update
  };
}

// ── mini-jeu du lit (copié de home.js) : Pitou traverse la nuit de nuage en nuage (quitter : ✕ ou Échap) ──
// Renvoie la fonction qui le ferme.
function playPitouGame(onQuit) {
    if (document.getElementById('pitouGame')) return;
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* ignore */ }
    const box = document.createElement('div');
    box.id = 'pitouGame';
    box.style.cssText = 'position:fixed;inset:0;z-index:2147482500;background:#0b1030;touch-action:none;user-select:none;-webkit-user-select:none';
    const cv = document.createElement('canvas');
    cv.style.cssText = 'display:block;width:100%;height:100%';
    box.appendChild(cv);
    const keys = { left: false, right: false, jump: false, down: false };

    // ── musique et bruitages (synthétisés : aucun fichier à ajouter) ──
    let ac = null, musicTimer = 0, beat = 0, nextNote = 0;
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* pas de son */ }
    function tone(midi, when, dur, type, vol, slide) {
        if (!ac) return;
        const o = ac.createOscillator(), g = ac.createGain(), f = 440 * Math.pow(2, (midi - 69) / 12);
        o.type = type; o.frequency.setValueAtTime(f, when);
        if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, when + dur);
        g.gain.setValueAtTime(vol, when); g.gain.exponentialRampToValueAtTime(0.001, when + dur);
        o.connect(g); g.connect(ac.destination); o.start(when); o.stop(when + dur + 0.02);
    }
    function sfx(midi, dur, type, slide) { if (ac) tone(midi, ac.currentTime, dur, type || 'square', 0.07, slide); }
    const MELODY = [76, 0, 72, 69, 74, 0, 71, 67, 72, 0, 69, 65, 71, 74, 76, 0, 81, 0, 79, 76, 77, 0, 74, 71, 72, 76, 74, 71, 69, 0, 0, 0];
    const BASS = [45, 43, 41, 40, 45, 41, 40, 45];
    function music() {
        if (!ac || ac.state !== 'running') return;
        if (nextNote < ac.currentTime) nextNote = ac.currentTime + 0.05;
        while (nextNote < ac.currentTime + 0.25) {
            const i = beat % MELODY.length;
            if (MELODY[i]) tone(MELODY[i], nextNote, 0.34, 'triangle', 0.09);
            if (i % 2 === 0) tone(BASS[Math.floor(i / 4)] + (i % 4 ? 7 : 0), nextNote, 0.3, 'square', 0.025);
            beat++; nextNote += 0.21;
        }
    }
    function wakeAudio() { if (ac && ac.state === 'suspended') ac.resume(); }
    wakeAudio();
    box.addEventListener('pointerdown', wakeAudio);
    musicTimer = setInterval(music, 80);

    function button(label, css, key) {
        const b = document.createElement('button');
        b.textContent = label;
        b.style.cssText = 'position:absolute;width:62px;height:62px;border-radius:50%;border:1px solid rgba(255,255,255,.45);background:rgba(255,255,255,.14);color:#fff;font:24px Arial;touch-action:none;cursor:pointer;' + css;
        if (key) {
            b.addEventListener('pointerdown', function (e) { e.preventDefault(); b.setPointerCapture(e.pointerId); keys[key] = true; });
            ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { b.addEventListener(n, function () { keys[key] = false; }); });
        }
        box.appendChild(b);
        return b;
    }
    button('◀', 'left:16px;bottom:20px', 'left');
    button('▶', 'left:92px;bottom:20px', 'right');
    button('▼', 'right:92px;bottom:20px', 'down');
    button('▲', 'right:16px;bottom:20px', 'jump');
    button('✕', 'right:14px;top:14px;width:46px;height:46px;font-size:20px').addEventListener('click', quit);
    document.body.appendChild(box);
    const ctx = cv.getContext('2d');

    // ── le niveau ── nuage : x, y (dessus), largeur, options
    function C(x, y, w, o) { return Object.assign({ x0: x, x: x, y: y, w: w, amp: 0, dx: 0, fade: false, spring: false, spike: 0, lamp: false, age: -1 }, o); }
    const clouds = [C(0, 420, 300, { lamp: true }), C(380, 370, 140), C(600, 300, 260, { spike: 130 }), C(940, 360, 130, { amp: 60 }),
        C(1180, 300, 300, { lamp: true }), C(1240, 400, 140), C(1560, 320, 110, { fade: true }), C(1750, 270, 110, { fade: true }),
        C(1940, 340, 140, { spring: true }), C(2180, 170, 150), C(2420, 250, 260, { spike: 130 }), C(2760, 330, 130, { amp: 70 }),
        C(2990, 380, 340, { lamp: true }), C(3430, 310, 110, { fade: true }), C(3620, 250, 110, { amp: 50 }), C(3830, 300, 240, { spike: 120 }),
        C(4150, 370, 360)];
    const goal = clouds[clouds.length - 1], HOUSE_X = 4390;
    let foes, stars;
    function fill() {
        foes = [[1360, 300, 90, false], [3170, 380, 120, false], [880, 230, 70, true], [1530, 220, 80, true], [2710, 210, 90, true], [3390, 230, 80, true], [3770, 190, 80, true]]
            .map(function (f, i) { return { x0: f[0], x: f[0], y0: f[1], y: f[1], range: f[2], fly: f[3], k: i, dead: false }; });
        stars = [[450, 320], [730, 210], [1005, 310], [1310, 370], [1615, 270], [1805, 220], [2255, 120], [2550, 160], [2825, 280], [3485, 260], [3675, 200], [3950, 210]]
            .map(function (s) { return { x: s[0], y: s[1], got: false }; });
    }
    fill();

    const cat = { x: 80, y: 420, vx: 0, vy: 0, on: clouds[0], dir: 1, drop: null };
    let safe = clouds[0], hearts = 3, safeTime = 0, coyote = 0, buffer = 0, jumpWas = false, downWas = false, won = false, t = 0, last = performance.now(), raf = 0;

    const MAP = { ArrowLeft: 'left', KeyA: 'left', KeyQ: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'jump', KeyW: 'jump', KeyZ: 'jump', Space: 'jump', ArrowDown: 'down', KeyS: 'down' };
    function onKey(e) {
        e.stopImmediatePropagation(); e.preventDefault();
        wakeAudio();
        if (e.code === 'Escape') { if (e.type === 'keydown') quit(); return; }
        if (MAP[e.code]) keys[MAP[e.code]] = e.type === 'keydown';
    }
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);
    let over = false;
    function quit() {
        if (over) return;
        over = true;
        cancelAnimationFrame(raf);
        clearInterval(musicTimer);
        if (ac) ac.close();
        window.removeEventListener('keydown', onKey, true);
        window.removeEventListener('keyup', onKey, true);
        box.remove();
        if (onQuit) onQuit();
    }

    function hurt() {
        sfx(52, 0.4, 'sawtooth', 0.4);
        hearts--;
        if (hearts <= 0) { quit(); return; }      // plus de cœur : on se réveille tout seul
        cat.x = safe.x + 50; cat.y = safe.y; cat.vy = 0; cat.on = safe; cat.drop = null; safeTime = 1.5;
    }

    function step(dt) {
        t += dt;
        clouds.forEach(function (c) {
            const nx = c.x0 + Math.sin(t * 1.1) * c.amp; c.dx = nx - c.x; c.x = nx;
            if (c.fade && c.age >= 0) { c.age += dt; if (c.age > 3) c.age = -1; }        // fond sous ses pattes, puis revient
        });
        foes.forEach(function (f) {
            f.x = f.x0 + Math.sin(t * (f.fly ? 1.3 : 1) + f.k) * (f.fly ? 35 : f.range);
            f.y = f.y0 + (f.fly ? Math.sin(t * 2.1 + f.k) * f.range : 0);
        });
        if (won) return;
        const gone = function (c) { return c.fade && c.age > 0.7; };
        safeTime = Math.max(0, safeTime - dt);
        if (cat.on) cat.x += cat.on.dx;
        cat.vx = ((keys.right ? 1 : 0) - (keys.left ? 1 : 0)) * 240;
        if (cat.vx) cat.dir = cat.vx > 0 ? 1 : -1;
        cat.x = Math.max(20, cat.x + cat.vx * dt);
        coyote = cat.on ? 0.1 : coyote - dt;
        buffer = (keys.jump && !jumpWas) ? 0.12 : buffer - dt;
        if (buffer > 0 && coyote > 0) { cat.vy = -650; cat.on = null; coyote = buffer = 0; sfx(64, 0.15, 'square', 2); }
        if (keys.down && !downWas && cat.on && clouds.some(function (c) { return c !== cat.on && c.y > cat.on.y && cat.x > c.x && cat.x < c.x + c.w; })) { cat.drop = cat.on; cat.on = null; coyote = 0; }
        jumpWas = keys.jump; downWas = keys.down;
        if (cat.on && (cat.x < cat.on.x || cat.x > cat.on.x + cat.on.w || gone(cat.on))) cat.on = null;
        const before = cat.y;
        if (!cat.on) {
            cat.vy = Math.min(800, cat.vy + 1700 * dt);
            cat.y += cat.vy * dt;
            if (cat.vy > 0) clouds.forEach(function (c) {
                if (!cat.on && c !== cat.drop && !gone(c) && before <= c.y && cat.y >= c.y && cat.x >= c.x && cat.x <= c.x + c.w) {
                    cat.y = c.y; cat.vy = 0; cat.on = c; cat.drop = null;
                    if (c.lamp) safe = c;
                    if (c.fade && c.age < 0) c.age = 0;
                    if (c.spring) { cat.vy = -900; cat.on = null; sfx(60, 0.3, 'triangle', 3); }
                }
            });
            if (cat.y > 640) { hurt(); return; }
        }
        for (let i = 0; i < foes.length; i++) {
            const f = foes[i];
            if (f.dead || Math.abs(f.x - cat.x) > 26 || Math.abs((f.y - 16) - (cat.y - 24)) > 36) continue;
            if (cat.vy > 0 && before <= f.y - 18) { f.dead = true; cat.vy = -450; cat.on = null; sfx(72, 0.2, 'square', 0.5); }   // sauter dessus
            else if (!safeTime) { hurt(); return; }
        }
        if (!safeTime && clouds.some(function (c) { return c.spike && Math.abs(c.x + c.spike - cat.x) < 26 && cat.y > c.y - 26 && cat.y <= c.y + 4; })) { hurt(); return; }
        stars.forEach(function (s) { if (!s.got && Math.abs(s.x - cat.x) < 26 && Math.abs(s.y - (cat.y - 28)) < 36) { s.got = true; sfx(88, 0.18, 'square', 1.5); } });
        if (cat.on === goal && cat.x > HOUSE_X - 60) { won = true; [72, 76, 79, 84].forEach(function (n, i) { if (ac) tone(n, ac.currentTime + i * 0.12, 0.4, 'triangle', 0.1); }); }
    }

    function ball(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
    function oval(x, y, rx, ry, fillColor) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fillStyle = fillColor || '#f4f1ea'; ctx.fill(); ctx.stroke(); }
    function tri(a, b, c, d, e, f, color) { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.lineTo(e, f); ctx.closePath(); ctx.fillStyle = color; ctx.fill(); }
    // Pitou, comme dans la maison : petit chat blanc debout, contour noir, joues roses, bouche « :3 », cravate bleue
    function pitou() {
        const run = cat.on && cat.vx ? Math.sin(t * 16) * 4 : 0;
        ctx.save(); ctx.translate(cat.x, cat.y); ctx.scale(cat.dir, 1);
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        [['#17151c', 8], ['#f4f1ea', 5]].forEach(function (l) {                 // queue
            ctx.strokeStyle = l[0]; ctx.lineWidth = l[1]; ctx.beginPath(); ctx.moveTo(-7, -12); ctx.quadraticCurveTo(-28, -10, -22, -30 + Math.sin(t * 4) * 3); ctx.stroke();
        });
        ctx.strokeStyle = '#17151c'; ctx.lineWidth = 1.5;
        oval(-6 + run, -5, 5, 6); oval(6 - run, -5, 5, 6);                     // pattes
        oval(-11, -18, 4, 8); oval(11, -18, 4, 8);                             // bras
        oval(0, -18, 11, 13);                                                  // ventre
        [-1, 1].forEach(function (s) {                                          // oreilles
            tri(s * 5, -47, s * 17, -60, s * 19, -40, '#f4f1ea'); ctx.stroke();
            tri(s * 9, -46, s * 15.5, -55, s * 16, -43, '#f2a3a8');
        });
        oval(0, -37, 20, 16);                                                  // tête
        ctx.fillStyle = '#0d0c10'; ball(-7, -37, 2.3); ball(8, -37, 2.3);
        ctx.fillStyle = '#f2a3a8'; oval(-13, -32, 3, 1.8, '#f2a3a8'); oval(13, -32, 3, 1.8, '#f2a3a8');
        ctx.beginPath(); ctx.arc(-2, -33, 2.2, 0, Math.PI); ctx.stroke(); ctx.beginPath(); ctx.arc(2.4, -33, 2.2, 0, Math.PI); ctx.stroke();
        [-1, 1].forEach(function (s) { ctx.beginPath(); ctx.moveTo(s * 16, -33); ctx.lineTo(s * 25, -35); ctx.moveTo(s * 16, -30); ctx.lineTo(s * 24, -28); ctx.stroke(); });
        tri(-2, -22, 2, -22, 5, -12, '#2456c9'); tri(-2, -22, 5, -12, -5, -12, '#2456c9'); tri(-5, -12, 5, -12, 0, -7, '#2456c9');
        oval(0, -22, 4, 3, '#2456c9');
        ctx.restore();
    }
    function draw() {
        const dpr = Math.min(2, window.devicePixelRatio || 1), W = box.clientWidth, H = box.clientHeight;
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
        const k = Math.min(H / 560, W / 460), vw = W / k, vh = H / k;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#070a24'); g.addColorStop(1, '#3a3f7a');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        ctx.setTransform(dpr * k, 0, 0, dpr * k, 0, dpr * k * (vh - 560) / 2);
        const cam = Math.max(0, cat.x - vw * 0.4);
        ctx.fillStyle = '#fff';
        for (let i = 0; i < 90; i++) { ctx.globalAlpha = 0.3 + 0.7 * Math.abs(Math.sin(t + i)); ball(((i * 137 - cam * 0.2) % (vw + 40) + vw + 40) % (vw + 40), (i * 89) % 520, 1.4); }
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#f6efc8'; ball(vw - 90, 120, 40);
        ctx.fillStyle = '#10163a'; ball(vw - 74, 110, 34);
        ctx.save(); ctx.translate(-cam, 0);
        clouds.forEach(function (c) {
            if (c.fade && c.age > 0.7) return;
            ctx.globalAlpha = c.fade && c.age >= 0 ? 1 - c.age : 1;
            ctx.fillStyle = c.fade ? '#9d94c9' : '#c9d0f5';
            for (let x = 18; x < c.w; x += 30) ball(c.x + Math.min(x, c.w - 18), c.y + 18, 20);
            ctx.fillRect(c.x + 4, c.y, c.w - 8, 26);
            ctx.globalAlpha = 1;
            if (c.spring) { ctx.fillStyle = '#ff9ac4'; ctx.fillRect(c.x + 12, c.y - 5, c.w - 24, 7); }
            if (c.spike) [-14, 0, 14].forEach(function (d) { const x = c.x + c.spike + d; tri(x - 8, c.y + 2, x, c.y - 22, x + 8, c.y + 2, '#2b1238'); });
            if (c.lamp) { ctx.fillStyle = '#2a1c33'; ctx.fillRect(c.x + 14, c.y - 34, 4, 34); ctx.fillStyle = safe === c ? '#ffd97a' : '#6b6f95'; ball(c.x + 16, c.y - 38, 7); }
        });
        ctx.fillStyle = '#ffe36b';
        stars.forEach(function (s) {
            if (s.got) return;
            ctx.beginPath();
            for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - 1.57 + Math.sin(t * 2) * 0.3, r = i % 2 ? 5 : 11; ctx.lineTo(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r); }
            ctx.fill();
        });
        foes.forEach(function (f) {
            if (f.dead) return;
            if (f.fly) { const w = Math.sin(t * 12 + f.k) * 9; tri(f.x - 8, f.y - 16, f.x - 34, f.y - 24 + w, f.x - 16, f.y - 4, '#120a1f'); tri(f.x + 8, f.y - 16, f.x + 34, f.y - 24 + w, f.x + 16, f.y - 4, '#120a1f'); }
            ctx.fillStyle = '#120a1f'; ball(f.x, f.y - 16, 16);
            ctx.fillStyle = '#ff4a5e'; ball(f.x - 6, f.y - 19, 3); ball(f.x + 6, f.y - 19, 3);
        });
        // la maison au bout du chemin
        ctx.fillStyle = '#5a3a52'; ctx.fillRect(HOUSE_X - 40, 300, 80, 70);
        tri(HOUSE_X - 52, 300, HOUSE_X, 255, HOUSE_X + 52, 300, '#2a1c33');
        ctx.fillStyle = '#ffd97a'; ctx.fillRect(HOUSE_X - 12, 330, 24, 40);
        ctx.globalAlpha = safeTime && Math.floor(t * 12) % 2 ? 0.3 : 1;
        pitou();
        ctx.globalAlpha = 1;
        ctx.restore();
        ctx.font = '26px Georgia,serif'; ctx.textAlign = 'left';
        ctx.fillStyle = '#ff6f8f'; ctx.fillText('♥'.repeat(hearts), 18, 40);
        ctx.fillStyle = '#ffe36b'; ctx.fillText('★ ' + stars.filter(function (s) { return s.got; }).length + '/' + stars.length, 18, 74);
        if (won) { ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText('Home.', vw / 2, 160); }
    }
    function loop(now) {
        step(Math.max(0, Math.min(0.033, (now - last) / 1000))); last = now;
        if (over) return;                       // réveillé pendant ce pas : la boucle s'arrête
        draw();
        raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);
    return quit;
}

export const NEIGE_VIGNETTE = 'radial-gradient(ellipse at center,rgba(0,0,0,0) 38%,rgba(6,6,8,.62) 100%)';   // la forêt dans la brume : coins sombres, tout en gris

// (deux petits utilitaires intégrés, pour que ce fichier reste indépendant)
function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  t.anisotropy = 4; return t;
}
function puff(g, x, y, r, a, rgb) {
  const c = rgb || '255,255,255', gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, 'rgba(' + c + ',' + a + ')'); gr.addColorStop(1, 'rgba(' + c + ',0)');
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
}

// ═══ APRÈS LE TUNNEL : LA FORÊT ENNEIGÉE ET LA BALANÇOIRE (image « balançoire dans la brume ») ═══
// Tout est modélisé en 3D (aucune photo). Monde PÉRIODIQUE comme le restaurant : une tuile de 64 m est rendue en 3×3 autour du joueur,
// donc la forêt ne finit jamais, dans aucune direction.
// Balançoire : cliquer (ou E) dessus pour s'asseoir ; elle se balance toute seule, 3 tours, puis on se relève. Elle ne mène nulle part : on peut recommencer.
// Entre deux tours, la brume s'épaissit un peu : c'est le seul indice du compte.
export function buildNeige(env) {
  env = env || {};                                   // fourni par neige-world.js : { camera, canvas, view: { get, set }, isBusy }
  const PI = Math.PI, FOG = 0x464948, P = 64, FOG0 = 0.05;
  const S = new THREE.Scene(); S.background = new THREE.Color(FOG); S.fog = new THREE.FogExp2(FOG, FOG0);
  let sd = 23; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const LM = (c, o) => new THREE.MeshLambertMaterial(Object.assign({ color: c }, o || {}));
  const BM = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o || {}));
  const T = new THREE.Group();                       // UNE tuile : tout ce qui se répète
  const add = (geo, mat, x, y, z, par) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); (par || T).add(o); return o; };
  const SNOW = LM(0xdfe2e4);
  const obstC = [];                                  // ce qu'on ne traverse pas, en coordonnées de la tuile : [x, z, rayon]
  const Yv = new THREE.Vector3(0, 1, 0), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const mix = (u, v, k) => u + (v - u) * k;
  const glowT = canvasTex(64, 64, g => puff(g, 32, 32, 32, 1));
  // fusionne plein de petites géométries en une seule (un seul appel de dessin par tuile)
  const merge = list => {
    let nv = 0, ni = 0; list.forEach(g => { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; });
    const pos = new Float32Array(nv * 3), idx = new Uint32Array(ni); let vo = 0, io = 0;
    list.forEach(g => {
      const c = g.attributes.position.count; pos.set(g.attributes.position.array, vo * 3);
      if (g.index) { const ix = g.index.array; for (let i = 0; i < ix.length; i++) idx[io + i] = ix[i] + vo; io += ix.length; } else { for (let i = 0; i < c; i++) idx[io + i] = vo + i; io += c; }
      vo += c; g.dispose();
    });
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setIndex(new THREE.BufferAttribute(idx, 1)); out.computeVertexNormals(); return out;
  };

  // ── lumière : jour de brume épaisse, gris, tout est éteint ──
  const HEMI = new THREE.HemisphereLight(0xaeb4b2, 0x3d403f, 1.0); S.add(HEMI);   // (la maison la baisse en douceur quand on est dedans : voir stepAmbient)
  const sun = new THREE.DirectionalLight(0x9ca4a2, 0.3); sun.position.set(-20, 40, 10); S.add(sun);

  // ── ciel et sol (ils suivent le joueur) ──
  const skyT = canvasTex(8, 256, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, '#34373a'); r.addColorStop(0.5, '#424544'); r.addColorStop(0.72, '#464948'); r.addColorStop(1, '#464948'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
  const sky = add(new THREE.SphereGeometry(280, 24, 16), new THREE.MeshBasicMaterial({ map: skyT, side: THREE.BackSide, fog: false, depthWrite: false }), 0, 0, 0, S); sky.renderOrder = -2;
  const snowT = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#9a9c9d'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 560; i++) {
      const x = rn() * w, y = rn() * h, r = 4 + rn() * 24, l = rn() > 0.45;
      for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { const X = x + ox, Y = y + oy; if (X + r < 0 || X - r > w || Y + r < 0 || Y - r > h) continue; puff(g, X, Y, r, l ? 0.17 : 0.13, l ? '255,255,255' : '70,74,76'); }
    }
    for (let i = 0; i < 2200; i++) { g.fillStyle = 'rgba(255,255,255,' + (rn() * 0.35) + ')'; g.fillRect(rn() * w, rn() * h, 1.5, 1.5); }
  }, [50, 50]);                                      // 400 m / 50 = 8 m par motif, et 64 m = 8 motifs : le sol suit le joueur par pas de 64 m sans que la texture saute
  const ground = add(new THREE.PlaneGeometry(400, 400), LM(0xffffff, { map: snowT }), 0, 0, 0, S); ground.rotation.x = -PI / 2;

  // ── la balançoire : portique en rondins, deux cordes, planche rouillée enneigée ──
  const PX = 0, PZ = -7.5, PY = 2.8, LR = 2.25;      // pivot de la balançoire (au milieu de la barre), longueur des cordes
  const SWG = new THREE.Group(); SWG.name = 'swing'; S.add(SWG);     // LA balançoire : une seule, devant la maison, hors de la tuile (donc jamais répétée)
  const obstSw = [];                                                 // ses pieds : on ne les traverse pas
  const wood = LM(0x3b322a), plank = LM(0x5e3b29);
  const rod = (a, b, r, m, par) => { const v = b.clone().sub(a), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.12, v.length(), 6), m); o.position.copy(a).addScaledVector(v, 0.5); o.quaternion.setFromUnitVectors(Yv, v.clone().normalize()); (par || SWG).add(o); return o; };
  rod(V(PX - 2.45, PY, PZ), V(PX + 2.45, PY, PZ), 0.1, wood);                         // la barre
  const leaves = [];
  [-2.1, 2.1].forEach(sx => [-1, 1].forEach(sz => {
    const top = V(PX + sx, PY + 0.12, PZ), foot = V(PX + sx + (sx < 0 ? -0.32 : 0.32), 0, PZ + sz * 1.35);
    rod(top, foot, 0.075, wood); obstSw.push([foot.x, foot.z, 0.22]);
    for (let i = 0; i < 7; i++) {                                                     // la vigne grimpe le long des pieds
      const u = 0.12 + i * 0.12 + rn() * 0.05, g = new THREE.PlaneGeometry(0.11, 0.17);
      g.rotateZ(rn() * PI); g.rotateY(rn() * PI); g.translate(mix(top.x, foot.x, u) + (rn() - 0.5) * 0.1, mix(top.y, foot.y, u), mix(top.z, foot.z, u) + (rn() - 0.5) * 0.1); leaves.push(g);
    }
  }));
  [-2.1, 2.1].forEach(sx => {                                                         // petite traverse entre les deux pieds de chaque côté
    const a = V(PX + sx + (sx < 0 ? -0.2 : 0.2), PY * 0.35, PZ + 0.85), b = V(PX + sx + (sx < 0 ? -0.2 : 0.2), PY * 0.35, PZ - 0.85); rod(a, b, 0.05, wood);
  });
  SWG.add(new THREE.Mesh(merge(leaves), LM(0x3a5630, { side: THREE.DoubleSide })));
  const pv = new THREE.Group(); pv.name = 'pv'; pv.position.set(PX, PY, PZ); SWG.add(pv);   // tourne autour de la barre
  [-0.42, 0.42].forEach(x => rod(V(x, 0, 0), V(x, -LR, 0), 0.013, BM(0x2a2a2a), pv));
  const seatG = new THREE.Group(); seatG.position.set(0, -LR, 0); pv.add(seatG);
  add(new THREE.BoxGeometry(0.95, 0.06, 0.34), plank, 0, 0, 0, seatG); add(new THREE.BoxGeometry(0.88, 0.05, 0.3), SNOW, 0, 0.05, 0, seatG);
  const hit = add(new THREE.BoxGeometry(1.7, 1.3, 1.0), new THREE.MeshBasicMaterial({ visible: false }), 0, 0.3, 0, seatG); hit.name = 'seat';   // zone où l'on clique

  // ── la piste usée dans la neige (cercles autour de la balançoire) ──
  const trackT = canvasTex(512, 512, g => {
    g.strokeStyle = 'rgba(60,64,66,.38)'; g.lineWidth = 6; g.beginPath(); g.arc(256, 256, 214, 0.15, 5.2); g.stroke();
    g.strokeStyle = 'rgba(60,64,66,.22)'; g.lineWidth = 4; g.beginPath(); g.arc(256, 256, 190, 1.2, 6.0); g.stroke();
    puff(g, 256, 256, 60, 0.2, '40,42,44');
  });
  const track = add(new THREE.PlaneGeometry(26, 26), new THREE.MeshBasicMaterial({ map: trackT, transparent: true, depthWrite: false }), PX + 2, 0.03, PZ + 1, SWG); track.rotation.x = -PI / 2;
  const dent = add(new THREE.CircleGeometry(1.4, 20), new THREE.MeshBasicMaterial({ map: glowT, color: 0x2c2e30, transparent: true, opacity: 0.35, depthWrite: false }), PX, 0.035, PZ, SWG); dent.rotation.x = -PI / 2;

  // ── rochers noirs sous la neige, gros cailloux blancs au fond, congères ──
  const rock = (x, z, r) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rn() * PI; T.add(g);
    add(new THREE.IcosahedronGeometry(r, 1), LM(0x28282a), 0, r * 0.35, 0, g).scale.set(1.2, 0.8, 0.95);
    add(new THREE.SphereGeometry(r * 0.85, 10, 6), SNOW, 0, r * 0.95, 0, g).scale.set(1.1, 0.32, 0.9);
    obstC.push([x, z, r * 1.05]);
  };
  [[-4.2, -6.3, 0.7], [-3.5, -5.3, 0.5], [4.3, -5.9, 0.75], [4.9, -6.9, 0.55], [5.2, -5.2, 0.45], [-1.5, -15.5, 0.9]].forEach(a => rock(a[0], a[1], a[2]));
  [[-3, -13, 0.9], [-1.8, -13.5, 0.6], [-0.2, -13.1, 0.5], [2.6, -14.2, 0.7]].forEach(([x, z, r]) => { add(new THREE.SphereGeometry(r, 10, 7), LM(0xd2d4d4), x, r * 0.3, z).scale.set(1.3, 0.55, 0.9); });
  // (HOUSE, HZ0, HZ1 et inHouseYard sont définis ICI, avant leur premier usage : sinon « Cannot access 'inHouseYard' before initialization »)
  const HOUSE = { x: 0, z: 19.5 };
  const HZ0 = HOUSE.z - 13.7, HZ1 = HOUSE.z + 7.5;
  const inHouseYard = (x, z) => Math.abs(x - HOUSE.x) < 11.5 && [-1, 0, 1].some(k => z >= HZ0 + 64 * k && z <= HZ1 + 64 * k);   // la tuile est périodique : la clairière suit
  [[-8, -2, 1.6], [6, -2.5, 1.1], [-12, 6, 1.5], [12, -10, 1.3], [-4, 9, 0.9], [-18, -14, 1.8], [18, 12, 1.6], [3, 14, 1.2]].forEach(([x, z, r]) => { if (inHouseYard(x, z)) return; add(new THREE.SphereGeometry(r, 12, 8), SNOW, x, 0, z).scale.set(1, 0.32, 1); });

  // ── JOUR / NUIT ET TEMPÊTE : un cycle de 10 minutes ──
  // Le jour dure DAY_SEC secondes. Ensuite la nuit tombe avec une tempête, et elle ne finit QUE quand le joueur dort chez Evelyn (le jour revient alors d'un coup).
  // Evelyn peut aussi la déclencher tout de suite (problème technique : window.BT_STORM.begin('tech')) : il fait déjà nuit, même avant les 10 minutes.
  // Pendant la tempête on ne voit plus rien dehors et on ne peut pas s'éloigner de la maison. La séquence d'Evelyn (invitation, lumières, sommeil) est dans la maison (houseApi.storm).
  const DAY_SEC = 600;                                    // RÉGLAGE : durée du jour avant que la nuit tombe (secondes) : cycle de 10 minutes
  const DAY_BG = new THREE.Color(FOG), NIGHT_BG = new THREE.Color(0x080b11);
  let fogBase = FOG0;                                    // le brouillard « normal » (monte à chaque tour de balançoire) ; la tempête s'y ajoute
  const WX = {
    dayT: 0, night: 0, storm: 0, wantNight: false, rate: 1 / 45, indoors: 0, announced: false, nextToast: 0,
    light: function () { return 1 - 0.78 * WX.night; },              // multiplicateur de la lumière globale (la maison l'applique)
    isNight: function () { return WX.wantNight; },
    startNight: function (mode) { WX.wantNight = true; WX.rate = mode === 'instant' ? 1000 : mode === true ? 1 / 6 : 1 / 45; },
    dawn: function () { WX.wantNight = false; WX.dayT = 0; WX.night = 0; WX.storm = 0; WX.announced = false; WX.rate = 1 / 45; try { wxWind(); } catch (e) { /* rien */ } },
    toast: function (text, ms) { wxToast(text, ms); }
  };
  let toastEl = null, toastT = 0;
  function wxToast(text, ms) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.style.cssText = 'position:fixed;left:50%;bottom:18%;transform:translateX(-50%);z-index:216;max-width:min(520px,88vw);box-sizing:border-box;background:rgba(5,5,5,.86);border:3px solid #f2f2f2;padding:12px 14px;color:#f2f2f2;font-family:"Press Start 2P",monospace;font-size:10px;line-height:1.8;text-align:center;pointer-events:none;display:none';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = text; toastEl.style.display = 'block'; toastT = performance.now() + (ms || 4000);
  }
  // vent : bruit brun filtré, synthétisé (aucun fichier audio), plus sourd quand on est dans la maison
  let wnd = null;
  function wxWind() {
    const lvl = WX.storm * (1 - 0.6 * WX.indoors);
    let asleep = false; try { asleep = !!(houseApi && houseApi.bed && houseApi.bed.isSleeping()); } catch (e) { /* rien */ }
    if (!WX.wantNight || WX.storm < 0.01 || asleep) {        // pas de tempête, ou on dort (mini-jeu du lit) : aucun bruit de vent (coupé net)
      try { if (wnd && !wnd.dead) { const nw = wnd.ac.currentTime; wnd.gn.gain.cancelScheduledValues(nw); wnd.gn.gain.setTargetAtTime(0, nw, 0.04); } } catch (e) { /* rien */ }
      return;
    }
    if (!wnd) {
      if (lvl < 0.02) return;
      try {
        const ac = new (window.AudioContext || window.webkitAudioContext)();
        const len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0); let last = 0;
        for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
        const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
        const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400;
        const gn = ac.createGain(); gn.gain.value = 0;
        src.connect(lp); lp.connect(gn); gn.connect(ac.destination); src.start();
        wnd = { ac: ac, lp: lp, gn: gn };
      } catch (e) { wnd = { dead: true }; }
    }
    if (wnd.dead) return;
    try {
      const A = window.BadTherapistAudio, vol = (A && A.isMuted && A.isMuted()) ? 0 : (A && A.getVolume ? A.getVolume() : 0.7);
      if (wnd.ac.state === 'suspended') wnd.ac.resume();
      const now = wnd.ac.currentTime;
      wnd.gn.gain.setTargetAtTime(lvl * vol * 0.55 * (0.7 + 0.3 * Math.sin(t * 0.5)), now, 0.3);
      wnd.lp.frequency.setTargetAtTime(250 + 900 * lvl * (0.6 + 0.4 * Math.sin(t * 0.8)), now, 0.3);
    } catch (e) { /* pas de son : tant pis */ }
  }
  function wxStop() { try { if (wnd && !wnd.dead) wnd.gn.gain.setTargetAtTime(0, wnd.ac.currentTime, 0.1); } catch (e) { /* rien */ } if (toastEl) toastEl.style.display = 'none'; }

  // ── la maison d'Evelyn : la VRAIE (places/evelyn-house.js, mode « dream »), intérieur compris ──
  // Elle est derrière le joueur au départ (la façade et la porte regardent vers -z, donc vers la balançoire et le départ) :
  // façade à z ≈ 16, soit ~23 m de la balançoire. HOUSE.z = où elle se trouve ; plus il est grand, plus elle est loin.
  // Même maison que dans la rue : mêmes pièces, portes, interrupteurs, lit, livres, carnet, et les MÊMES clés de sauvegarde
  // (bt_house_lights, bt_house_doors, carnet...). Evelyn est dans son fauteuil, mais sans son cerveau ni ses globales (voir DREAM dans evelyn-house.js). La position : sauvegardée par dreamcore.js.
  // Emprise approximative : de HOUSE.z - 12.7 (jardin, clôture, allée) à HOUSE.z + 7 (fond de la maison), x de -11 à +11.
  const houseRects = []; let house = null, houseApi = null, excl = null;            // murs extérieurs (monde), l'API de la maison, la boîte sans neige
  try {
    house = buildHouse(S, {                                                          // buildHouse est plus bas dans ce même fichier
      x: HOUSE.x, z: HOUSE.z, y: 0,
      interior: !!env.camera, camera: env.camera, canvas: env.canvas, origin: { x: 0, y: 0, z: 0 },
      view: env.view, onTeleport: function () {}, isBusy: env.isBusy,
      ambient: { hemi: HEMI, sun: sun }, weather: WX, onInside: env.onHouseInside,   // lumière globale (réglée par stepAmbient) ; prévenir dreamcore.js quand on entre / sort (musique)
      snow: { excludeBox: function (x0, y0, z0, x1, y1, z1) { excl = [x0, y0, z0, x1, y1, z1]; } }   // pas de neige qui tombe dans la maison
    });
    houseApi = house.api || null;
    (house.colliders || []).forEach(c => houseRects.push(c));
  } catch (e) { house = null; houseApi = null; console.error('[neige] la maison d\'Evelyn n\'a pas pu se construire :', e); }   // jamais bloquant : la neige marche sans elle

  // ── la forêt : arbres nus, fusionnés en UN seul maillage par tuile (on laisse une clairière autour de la balançoire et du départ) ──
  const geos = [];
  const qt = new THREE.Quaternion(), mt = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  const limb = (p, d, len, r, n) => {
    const q = p.clone().addScaledVector(d, len), mid = p.clone().addScaledVector(d, len / 2);
    const g = new THREE.CylinderGeometry(r * 0.6, r, len, 4, 1, true);
    qt.setFromUnitVectors(Yv, d); mt.compose(mid, qt, one); g.applyMatrix4(mt); geos.push(g);
    if (n > 0) for (let i = 0; i < (n > 2 ? 3 : 2); i++) limb(q, d.clone().add(V(rn() - 0.5, rn() * 0.55 - 0.1, rn() - 0.5).multiplyScalar(1.15)).normalize(), len * 0.76, r * 0.6, n - 1);
  };
  const placed = [];
  for (let tries = 0; tries < 500 && placed.length < 26; tries++) {
    const x = (rn() - 0.5) * 62, z = (rn() - 0.5) * 62;
    if (Math.hypot(x - PX, z - (PZ + 3)) < 13) continue;                              // clairière
    if (inHouseYard(x, z)) continue;                                                  // clairière de la maison d'Evelyn
    if (placed.some(a => Math.hypot(a[0] - x, a[1] - z) < 5)) continue;
    placed.push([x, z, 1 + rn() * 0.8]);
  }
  placed.forEach(([x, z, s], i) => { limb(V(x, 0, z), Yv.clone(), 5.5 * s, 0.28 * s, i < 8 ? 4 : 3); obstC.push([x, z, 0.38 * s]); });
  T.add(new THREE.Mesh(merge(geos), BM(0x161717)));

  // ── la tuile est rendue 9 fois : la forêt ne finit jamais (mais la balançoire, elle, n'existe qu'une fois : SWG) ──
  const tiles = [T]; for (let n = 1; n < 9; n++) tiles.push(T.clone());
  tiles.forEach(t => S.add(t));
  const pivots = [SWG.getObjectByName('pv')], seatHits = [SWG.getObjectByName('seat')];     // une seule balançoire
  const rc = new THREE.Raycaster();

  // ── neige qui tombe (dans le monde, autour du joueur) ──
  const N = 4200, N0 = 1700, a = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { a[i * 3] = rn() * 30 - 15; a[i * 3 + 1] = rn() * 12; a[i * 3 + 2] = rn() * 30 - 15; }
  const fl = new THREE.BufferGeometry(); fl.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const flakeMat = new THREE.PointsMaterial({ color: 0xf0f2f4, map: glowT, size: 0.12, transparent: true, opacity: 0.55, depthWrite: false }); const flakes = new THREE.Points(fl, flakeMat); flakes.frustumCulled = false; S.add(flakes);

  // ── la balançoire qui bouge toute seule : 0 repos | 1 on s'avance et on s'assoit | 2 elle se balance | 3 debout, le blanc se dissipe | 4 fini ──
  const PER = 2 * Math.PI / 2.1, RIDE = 3 * PER + 1.6, STAND = PZ + 1.7, eyeY = th => PY - LR * Math.cos(th) + 0.85;
  const ride = { ph: 0, t: 0, cx: 0, cz: 0, x0: 0, z0: 0 }; let rides = 0, t = 0; const last = { x: 0, z: 0 };
  const sm = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
  function wxStep(dt, p, cp) {
    const hs = houseApi && houseApi.storm, now = performance.now();
    if (hs && ride.ph === 0) {                                                       // le cycle : jour -> nuit
      if (WX.wantNight) { if (!hs.active()) { if (hs.blocked()) WX.dawn(); else if (hs.canBegin('resume')) hs.begin('resume'); } }
      else if (hs.ticking()) { WX.dayT += dt; if (WX.dayT >= DAY_SEC && hs.canBegin('night')) hs.begin('night'); }
    }
    const st = dt * WX.rate;
    WX.night += Math.max(-st, Math.min(st, (WX.wantNight ? 1 : 0) - WX.night));
    WX.storm = WX.wantNight ? Math.max(0, (WX.night - 0.3) / 0.7) : 0;
    S.background.lerpColors(DAY_BG, NIGHT_BG, WX.night); S.fog.color.copy(S.background);
    sky.material.color.setScalar(1 - 0.92 * WX.night);
    S.fog.density = fogBase + WX.storm * 0.26 * (1 - WX.indoors);                    // dedans le brouillard de tempête ne noie pas les pièces
    fl.setDrawRange(0, Math.round(N0 + (N - N0) * WX.storm));
    flakeMat.size = 0.12 + 0.1 * WX.storm; flakeMat.opacity = 0.55 + 0.35 * WX.storm;
    if (WX.storm > 0.5 && !WX.announced) { WX.announced = true; }       // plus de texte « tempête » à l'écran
    if (WX.storm < 0.1) WX.announced = false;
    if (WX.storm > 0.5 && ride.ph === 0 && p && cp && houseApi) {                    // tempête : on est ramené vers la maison, on ne peut pas s'en éloigner
      const x0 = HOUSE.x - 7.5, x1 = HOUSE.x + 7.5, z0 = HOUSE.z - 8, z1 = HOUSE.z + 8.5;
      const cx = Math.max(x0, Math.min(x1, p.x)), cz = Math.max(z0, Math.min(z1, p.z)), dx = cx - p.x, dz = cz - p.z, len = Math.hypot(dx, dz);
      if (len > 0.01) {
        const mv = Math.min(len, Math.max(1.5, len * 3) * dt);
        p.x += dx / len * mv; p.z += dz / len * mv; cp.x = p.x; cp.z = p.z;
      }
    }
    wxWind();
    if (toastEl && toastEl.style.display !== 'none' && now > toastT) toastEl.style.display = 'none';
  }

  return {
    scene: S, fog: FOG, isOut: true,
    reset() { ride.ph = 0; ride.t = 0; rides = 0; fogBase = FOG0; WX.dawn(); try { if (houseApi && houseApi.storm) houseApi.storm.cancel(); } catch (e) { /* rien */ } wxStop(); },
    getSave() { return { rides: rides, ph: ride.ph, t: ride.t, n: ride.n || 0, cx: ride.cx, cz: ride.cz, x0: ride.x0, z0: ride.z0, dn: { t: Math.round(WX.dayT), n: WX.wantNight ? 1 : 0 } }; },   // la balançoire : assis ou non, à quel moment, combien de tours
    setSave(d) { if (!d) return; rides = d.rides || 0; if (rides >= 3) { try { localStorage.setItem('neige.free', '1'); } catch (e) { /* rien */ } } ride.ph = (d.ph === 4 ? 0 : d.ph) || 0; ride.t = d.t || 0; ride.n = d.n || 0; ride.cx = d.cx || 0; ride.cz = d.cz || 0; ride.x0 = d.x0 || 0; ride.z0 = d.z0 || 0; fogBase = FOG0 + 0.008 * Math.max(rides, ride.n); if (d.dn) { WX.dayT = +d.dn.t || 0; if (d.dn.n) { WX.wantNight = true; WX.night = 1; WX.rate = 1 / 6; } } },
    leave() { try { if (houseApi && houseApi.leave) houseApi.leave(); } catch (e) { /* rien */ } wxStop(); },   // on quitte la neige : se lever, se réveiller, cacher « Stand up »
    get rides() { return rides; },
    get controlsLocked() { return ride.ph === 1 || ride.ph === 2 || !!(houseApi && houseApi.bed && houseApi.bed.isSleeping()); },   // assis sur la balançoire ou endormi : le jeu ne déplace plus la caméra
    setRides(n) { rides = n; fogBase = FOG0 + 0.008 * n; },
    click(ray) {
      if (ride.ph !== 0 || WX.wantNight) return false;
      try { if (houseApi && houseApi.evelyn && houseApi.evelyn.onSwing && houseApi.evelyn.onSwing()) return false; } catch (e) { /* rien */ }   // Evelyn est sur la balançoire : on ne la lui prend pas
      S.updateMatrixWorld(true); rc.ray.copy(ray); rc.far = 9;
      const h = rc.intersectObjects(seatHits, false); if (!h.length) return false;
      ride.cx = 0; ride.cz = 0;   // il n'y a qu'une balançoire : au centre du monde
      ride.x0 = last.x; ride.z0 = last.z; ride.ph = 1; ride.t = 0; ride.n = 0; return true;
    },
    collide(p) {
      if (ride.ph === 1 || ride.ph === 2) return;
      const tx = Math.round(p.x / P) * P, tz = Math.round(p.z / P) * P;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const ox = tx + i * P, oz = tz + j * P;
        obstC.forEach(o => { const dx = p.x - (ox + o[0]), dz = p.z - (oz + o[1]), d = Math.hypot(dx, dz), r = o[2] + 0.35; if (d < r && d > 1e-4) { p.x = ox + o[0] + dx / d * r; p.z = oz + o[1] + dz / d * r; } });
      }
      obstSw.forEach(o => { const dx = p.x - o[0], dz = p.z - o[1], d = Math.hypot(dx, dz), r = o[2] + 0.35; if (d < r && d > 1e-4) { p.x = o[0] + dx / d * r; p.z = o[1] + dz / d * r; } });     // les pieds de la balançoire (une seule)
      houseRects.forEach(r => {                                                      // la maison : on ne la traverse pas (cercle de 0,3 m contre un rectangle, comme dans la maison)
        const cx = Math.max(r.x0, Math.min(p.x, r.x1)), cz = Math.max(r.z0, Math.min(p.z, r.z1)), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz), R = 0.3;
        if (d >= R) return;
        if (d > 1e-4) { p.x = cx + dx / d * R; p.z = cz + dz / d * R; return; }
        const l = p.x - r.x0, rr = r.x1 - p.x, f = p.z - r.z0, bk = r.z1 - p.z, m = Math.min(l, rr, f, bk);   // le centre est DANS le mur : on sort par le côté le plus proche
        if (m === l) p.x = r.x0 - R; else if (m === rr) p.x = r.x1 + R; else if (m === f) p.z = r.z0 - R; else p.z = r.z1 + R;
      });
    },
    update(dt, p, cp) {
      t += dt;
      if (house && ride.ph !== 1 && ride.ph !== 2) {                                 // (pas pendant la balançoire : elle pilote la caméra)
        try {
          house.update(dt, t);                                                       // portes, lumières, lit, assis, murs et meubles (peut pousser la caméra)
          p.x = cp.x; p.z = cp.z;                                                    // le joueur suit la caméra : mur, meuble ou siège l'ont peut-être déplacé
        } catch (e) { house = null; console.error('[neige] maison d\'Evelyn :', e); }
      }
      wxStep(dt, p, cp);
      const tx = Math.round(p.x / P) * P, tz = Math.round(p.z / P) * P;
      let k = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) tiles[k++].position.set(tx + i * P, 0, tz + j * P);
      ground.position.set(tx, 0, tz); sky.position.set(p.x, 0, p.z);
      for (let i = 0; i < N; i++) {
        const j = i * 3; a[j + 1] -= dt * (0.4 + (i % 5) * 0.1 + 2.4 * WX.storm); a[j] += dt * (0.15 + 7 * WX.storm * (0.6 + (i % 4) * 0.15)); if (a[j + 1] < 0) a[j + 1] += 12;
        if (excl && a[j] > excl[0] && a[j] < excl[3] && a[j + 1] > excl[1] && a[j + 1] < excl[4] && a[j + 2] > excl[2] && a[j + 2] < excl[5]) a[j] = (i & 1) ? excl[0] - 0.15 : excl[3] + 0.15;   // un flocon dans la maison : on le sort
        const dx = a[j] - p.x; if (dx > 15) a[j] -= 30; else if (dx < -15) a[j] += 30;
        const dz = a[j + 2] - p.z; if (dz > 15) a[j + 2] -= 30; else if (dz < -15) a[j + 2] += 30;
      }
      fl.attributes.position.needsUpdate = true;

      let th = 0.03 * Math.sin(t * 0.9);                   // au repos elle bouge à peine
      if (ride.ph === 1) {                                                          // on s'avance vers la planche et on s'assoit
        ride.t += dt; const kk = sm(ride.t / 1.1);
        p.x = mix(ride.x0, ride.cx + PX, kk); p.z = mix(ride.z0, ride.cz + PZ, kk); p.y = 0; p.vy = 0;
        let d = -p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); const f = 1 - Math.exp(-dt * 4); p.yaw += d * f; p.pitch += (0.05 - p.pitch) * f;
        cp.set(p.x, mix(1.7, eyeY(th), kk), p.z);
        if (ride.t >= 1.1) { ride.ph = 2; ride.t = 0; }
      } else if (ride.ph === 2) {                                                   // elle se balance toute seule, de plus en plus haut
        ride.t += dt; th = 0.95 * sm(ride.t / 3.5) * Math.sin(2.1 * ride.t);
        p.x = ride.cx + PX; p.z = ride.cz + PZ - LR * Math.sin(th); p.y = 0; p.vy = 0;
        cp.set(p.x, eyeY(th), p.z);
                const tour = Math.min(3, Math.floor(ride.t / PER));                       // un tour = un aller-retour complet de la balançoire
        if (tour > ride.n) { ride.n = tour; fogBase = FOG0 + 0.008 * Math.max(rides, tour); }
        if (ride.t >= RIDE) { rides = 3; ride.thEnd = th; ride.ph = 3; ride.t = 0; try { localStorage.setItem('neige.free', '1'); } catch (e) { /* rien */ } }     // fin des 3 tours : on se relève, rien d'autre ne se passe (Evelyn peut faire autant de séances qu'elle veut)
      } else if (ride.ph === 3) {                                                   // la balançoire ralentit, on peut bouger de nouveau
        ride.t += dt; th = (ride.thEnd || 0) * (1 - sm(ride.t / 1.5)); if (ride.t >= 1.5) ride.ph = 0;
      }
      const evE = houseApi && houseApi.evelyn;
      if (evE && evE.onSwing && evE.onSwing() && ride.ph === 0) th = evE.swingTheta ? evE.swingTheta() : 0.5 * Math.sin(1.7 * t);      // Evelyn joue sur la balançoire : elle se balance vraiment
      pivots.forEach(g => { g.rotation.x = th; });
      last.x = p.x; last.z = p.z;
      return { exit: false, white: 0 };
    }
  };
}


// ═══════════════════════════════════════════════════════════════════════════════════════
// ═══ LA MAISON D'EVELYN (copie de places/evelyn-house.js, version neige) ═══
// ═══════════════════════════════════════════════════════════════════════════════════════
// Mode « dream » (maison du dreamcore de la neige, world-neige/places/neige.js) : pas de séance de thérapie, et surtout on ne branche rien sur EvelynTherapy
function createDreamTalk(o) {
  // Même branchement que dans la vraie maison (evelyn-house.js, createTherapistTalk) : la séance est celle d'evelyn-core.js (window.EvelynTherapy),
  // avec SA mémoire (bt_evelyn_memory). Dans la neige elle n'a ni cerveau autonome ni téléphone : l'IA ne parle QUE pendant la séance,
  // tout le reste (balançoire, accueil) est écrit à l'avance dans la maison (voir « L'ACCUEIL D'EVELYN »).
  o = o || {};
  const none = function () {};
  function hook(t) { t.setHooks({ onSpeak: o.onSpeak, getWorld: o.getWorld, canStart: o.canStart, here: o.here }); }
  function T() {
    const t = (typeof window !== 'undefined' && window.EvelynTherapy) || null;
    if (t && !T.hooked) { T.hooked = true; hook(t); }
    return t;
  }
  T();
  return {
    open: function () { const t = T(); if (!t) return false; hook(t); return t.open(); },
    endSession: function () { const t = T(); if (t) t.endSession(); },
    pauseSession: function () { const t = T(); if (t && t.pause) t.pause(); else if (t) t.endSession(); },
    close: function () { const t = T(); if (t) t.endSession(); },
    setSeated: function (v) { const t = T(); if (t) { if (v) hook(t); t.setSeated(v); } },
    isOpen: function () { const t = T(); return !!(t && t.isOpen()); },
    openCall: none, reset: none, greetStanding: none, nudge: none, farewell: none, hideBubble: none, updateBubble: none,
    openDial: function () { return Promise.resolve({ answered: false }); },
    getSyncPayload: function () { return Promise.resolve({ context: '', memory: '', playerName: '' }); },
    callMissed: none, considerCall: function () { return Promise.resolve(null); }
  };
}


// ── Evelyn (Mixamo) : dossier world-neige/avatars/evelyn/ à côté de world_base.html ──
const AVATAR_DIR = 'world-neige/avatars/evelyn/';
const AVATAR_MODEL = 'evelyn.fbx';
// Liste des fichiers qui EXISTENT vraiment (assets-manifest.json, réécrit par assets.php) : on ne demande jamais un fichier absent,
// donc plus de 404 dans la console (livres pas encore écrits, images optionnelles, animations pas encore ajoutées...).
// Si le manifest est illisible, la liste vaut null et chaque fonction garde son ancien comportement.
let _manifestP = null;
function manifestFiles() {
  if (!_manifestP) {
    _manifestP = fetch('assets-manifest.json?v=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (m) { return m && Array.isArray(m.files) ? new Set(m.files.map(function (f) { return String(f && f.path); })) : null; })
      .catch(function () { return null; });
  }
  return _manifestP;
}

// Animations d'Evelyn (noms réels de world-neige/avatars/evelyn/). Les 2 premières suffisent pour la séance ; les autres servent à sa vie dans la maison.
// Une animation dont le fichier n'existe pas (encore) est simplement ignorée, sans 404. Il manque Walking.fbx (Mixamo, « In Place »).
const AVATAR_ANIMS = {
  sit: 'Sitting.fbx', sit_talk: 'Sitting Talking.fbx', stand_talk: 'Standing Talking.fbx',
  walk: 'Walking.fbx', sleep: 'Sleeping Idle.fbx',
  stand: 'Standing Idle.fbx',
  read: 'Sitting reading.fbx', write: 'Sitting writing.fbx',
  touch: 'touchbutton,takebook,touchelevator.fbx',   // elle écrit dans son carnet avec celle-ci (debout, au chevet)
  off: 'off.fbx',                                  // quand son cerveau est coupé (plus d'API) : ignorée tant que le fichier n'existe pas
  openDoor: 'OpeningDoor.fbx', closeDoor: 'ClosingDoor.fbx'
};
const AVATAR_ANIMS_MIN = { sit: 'Sitting.fbx', sit_talk: 'Sitting Talking.fbx' };   // secours si une des autres ne se charge pas
// Où elle dort (écart par rapport au centre du lit) : à régler selon l'animation « Sleeping Idle »
const SLEEP_POSE = { x: 0, y: 0, z: 0, yaw: 0 };
// Boutons d'action à l'écran (OPEN, SWITCH ON...) : false = on clique / touche directement les objets (curseur main)
const BUTTONS = false;
const AVATAR_HEIGHT = 1.7;

// ── PRÉCHARGEMENT D'EVELYN : dès que le jeu démarre (ce fichier est importé par neige-world.js, donc PENDANT l'écran de chargement),
// on télécharge son modèle, ses textures et ses animations, comme pour les autres avatars. Quand on arrive dans la neige, le navigateur les a
// déjà en cache : elle apparaît tout de suite au lieu de se charger après coup. L'écran de chargement attend ce téléchargement.
(function preloadEvelyn() {
  try {
    const B = window.BTLoad, hold = !!(B && B.active && B.active() && B.hold);
    if (hold) B.hold('evelyn');
    manifestFiles().then(function (set) {
      const d = AVATAR_DIR;
      const all = [d + AVATAR_MODEL, d + 'texture_diffuse.png', d + 'texture_normal.png', d + 'texture_roughness.png', d + 'texture_metallic.png']
        .concat(Object.keys(AVATAR_ANIMS).map(function (k) { return d + AVATAR_ANIMS[k]; }));
      const urls = all.filter(function (u) { return !set || set.has(u); });          // jamais un fichier absent du dossier (pas de 404)
      return Promise.all(urls.map(function (u) { return fetch(u).then(function (r) { return r.ok ? r.arrayBuffer() : null; }).catch(function () { return null; }); }));
    }).catch(function () { /* tant pis : elle se chargera à l'arrivée */ }).then(function () {
      if (hold) { try { B.release('evelyn'); } catch (e) { /* rien */ } }
    });
  } catch (e) { /* pas de loader : rien à faire */ }
})();
const AVATAR_OFFSET = { x: 0, y: 0, z: 0 };     // à ajuster si elle n'est pas bien assise
const AVATAR_YAW = 0;                           // 0 = elle regarde vers la porte de la pièce (vers le joueur)

// Livres de l'étagère : world-neige/json/books/evelyn/book01.json ... book20.json (4 rangées de 5 : rangée du bas = 01-05, tout en haut = 16-20)
const BOOK_DIR = bookDir('evelyn');
const BOOK_COUNT = 20;
// Livres réellement écrits (book01..bookNN). Sert quand assets-manifest.json ne connaît pas encore le dossier : on ne demande QUE ceux-là (plus de 404).
// Quand tu écris le livre 3, mets 3. (Régénérer assets-manifest.json rend ce réglage inutile.)
const BOOKS_WRITTEN = 2;

// ── Dimensions (repère « h » de la maison : x = largeur, z = profondeur, +z = façade) ──
const W = 12, D = 10, WALL_H = 3.1, RISE = 2.6, F = 0.5;
const TW = 0.3, PT = 0.15;                       // épaisseur des murs extérieurs / des cloisons
const ZOFF = -(D - 7) / 2;                       // la façade reste exactement là où elle était (la route et l'allée ne bougent pas)
const CEIL = F + WALL_H;
const Z_P1 = 1.3, Z_P2 = -0.5, X_P3 = 0.4;       // cloisons : attente | couloir | chambres ; séance | chambre
const IX0 = -W / 2 + TW, IX1 = W / 2 - TW, IZ0 = -D / 2 + TW, IZ1 = D / 2 - TW;
const ROOMS = {
  waiting:  { x0: IX0,          x1: IX1,          z0: Z_P1 + PT / 2, z1: IZ1 },
  corridor: { x0: IX0,          x1: IX1,          z0: Z_P2 + PT / 2, z1: Z_P1 - PT / 2 },
  session:  { x0: IX0,          x1: X_P3 - PT / 2, z0: IZ0,           z1: Z_P2 - PT / 2 },
  bedroom:  { x0: X_P3 + PT / 2, x1: IX1,         z0: IZ0,           z1: Z_P2 - PT / 2 }
};
const ROOM_IDS = ['waiting', 'corridor', 'session', 'bedroom'];

// Meubles importants
const CHAIR = { x: -1.2, z: -3.55 };             // fauteuil d'Evelyn (dos au mur du fond)
const SEAT = { x: -1.2, z: -1.65 };              // chaise du joueur (face à Evelyn)
const TABLE = { x: -1.2, z: -2.55, w: 1.6, d: 0.9 };
const SH = { z0: -4.4, z1: -1.2, d: 0.34 };      // étagère, contre le mur gauche de la séance
const FIRE = { x: -3.4, w: 1.1 };                // cheminée, mur du fond de la séance
const NIGHT = { x: 3.2, z: -4.45 };              // table de chevet (carnet intime)
const BED = { x: 4.3, z: -3.65 };                // lit, tête contre le mur du fond

// ==========================================
// LUMIÈRES (état partagé par toutes les copies de la maison, sauvegardé)
// ==========================================
const LIGHT_KEY = 'neige.lights';
const LIGHT_DEFAULT = { waiting: true, corridor: true, session: true, bedroom: false, fire: true,
  lampHall: true, lampDesk: true, lampSide: true, lampBed: false };   // première partie : tout est allumé SAUF la chambre (et sa lampe de chevet)   // lampes de table : chacune a son propre interrupteur (clic sur la lampe)
let lightState = null;
const lightListeners = [];

function getLights() {
  if (lightState) return lightState;
  lightState = Object.assign({}, LIGHT_DEFAULT);
  try {
    const raw = localStorage.getItem(LIGHT_KEY);
    const o = raw ? JSON.parse(raw) : null;
    if (o && typeof o === 'object') Object.keys(LIGHT_DEFAULT).forEach(function (k) { if (typeof o[k] === 'boolean') lightState[k] = o[k]; });
  } catch (e) { }
  return lightState;
}

function setLight(id, on, who) {
  const s = getLights();
  if (!(id in LIGHT_DEFAULT)) return false;
  on = !!on;
  if (s[id] === on) return true;
  s[id] = on;
  try { localStorage.setItem(LIGHT_KEY, JSON.stringify(s)); } catch (e) { }
  lightListeners.forEach(function (fn) { try { fn(id, on); } catch (e) { } });
  try { window.dispatchEvent(new CustomEvent('badtherapist:house-lights', { detail: { id: id, on: on, by: who || 'player', lights: Object.assign({}, s) } })); } catch (e) { }
  return true;
}

// Le carnet intime d'Evelyn : même code que le livre du tiroir (objects/journal.js), autre clé de sauvegarde
// Le carnet du JOUEUR (celui qui était dans le tiroir de la chambre de home.js) : même journal (id 'player'), rangé dans le tiroir d'Evelyn
let playerJournal = null;
function getPlayerJournal() {
  if (!playerJournal) playerJournal = createJournal({ id: 'player' });
  return playerJournal;
}
let evJournal = null;
function getEvelynJournal() {
  if (!evJournal) {
    evJournal = createJournal({ id: 'evelyn' });
  }
  return evJournal;
}

// ==========================================
// LA MAISON
// ==========================================

// ── Portes, placard et tiroir : le jeu retient s'ils sont ouverts (clé « bt_house_doors », déclarée dans save-data.js) ──
const DOOR_KEY = 'neige.doors';
let doorSave = null;
function savedDoors() {
  if (doorSave) return doorSave;
  doorSave = {};
  try {
    const o = JSON.parse(localStorage.getItem(DOOR_KEY) || 'null');
    if (o && typeof o === 'object' && !Array.isArray(o)) Object.keys(o).forEach(function (k) { if (o[k] === 1 || o[k] === 0) doorSave[k] = o[k]; });
  } catch (e) { }
  return doorSave;
}
function saveDoor(id, open) {
  const sv = savedDoors(), v = open ? 1 : 0;
  if (sv[id] === v) return;
  sv[id] = v;
  try { localStorage.setItem(DOOR_KEY, JSON.stringify(sv)); } catch (e) { }
  try { window.dispatchEvent(new CustomEvent('bt:house-door', { detail: { id: id, open: !!open } })); } catch (e) { }
}

// ── Bouton « Stand up » / « Wake up » : gros, tactile, lisible sur téléphone comme sur PC ──
function makePill() {
  let el = null, fn = null, shown = false, label = '';
  function build() {
    el = document.createElement('button');
    el.type = 'button';
    el.style.cssText = 'position:fixed;left:50%;bottom:calc(max(22px,env(safe-area-inset-bottom)) + 70px);transform:translate(-50%,14px);z-index:60;display:none;align-items:center;gap:10px;' +
      'padding:13px 28px;min-height:48px;border-radius:999px;border:1px solid rgba(214,174,92,.6);background:rgba(24,16,12,.84);color:#f0e2bd;' +
      'font:600 14px/1 Georgia,serif;letter-spacing:.16em;text-transform:uppercase;cursor:pointer;opacity:0;transition:opacity .25s,transform .25s,background .2s;' +
      'backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);box-shadow:0 8px 26px rgba(0,0,0,.45);touch-action:manipulation;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none';
    el.innerHTML = '<span aria-hidden="true" style="font-size:18px;line-height:1;color:#d6ae5c">&#8593;</span><span></span>';
    el.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    el.addEventListener('click', function (e) { e.stopPropagation(); if (fn) fn(); });
    el.addEventListener('mouseenter', function () { el.style.background = 'rgba(54,38,26,.92)'; });
    el.addEventListener('mouseleave', function () { el.style.background = 'rgba(24,16,12,.84)'; });
    document.body.appendChild(el);
  }
  return {
    show: function (text, f) {
      if (!el) build();
      fn = f;
      if (label !== text) { label = text; el.lastChild.textContent = text; }
      if (!shown) { shown = true; el.style.display = 'flex'; void el.offsetWidth; el.style.opacity = '1'; el.style.transform = 'translate(-50%,0)'; }
    },
    hide: function () {
      if (!shown || !el) return;
      shown = false;
      el.style.opacity = '0'; el.style.transform = 'translate(-50%,14px)';
      const e = el;
      setTimeout(function () { if (!shown) e.style.display = 'none'; }, 260);
    }
  };
}

// ── Musique de la neige : Eisblume (un fichier : world-neige/audio/...). Réglages communs : lmtd_volume / lmtd_muted ──
const NEIGE_MUSIC_SRC = 'world-neige/audio/Eisblume.mp3';   /*EISBLUME*/
const NEIGE_MUSIC_WHEN = 'outside';                           // 'outside' = dans la neige dehors (elle s'éteint en douceur dans la maison) · 'inside' = seulement dans la maison · 'always' = partout
let _nm = null, _nmWant = false, _nmTimer = 0;
function _nmVol() {
  try {
    if (localStorage.getItem('lmtd_muted') === '1') return 0;
    const r = localStorage.getItem('lmtd_volume'), v = r === null || r === '' ? 0.7 : Number(r);
    return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.7;
  } catch (e) { return 0.7; }
}
function _nmStep() {                                        // fondu doux vers le volume voulu ; pause quand on est à zéro
  if (!_nm) return;
  const target = _nmWant ? _nmVol() : 0, cur = _nm.volume;
  if (_nmWant && _nm.paused) { const p = _nm.play(); if (p && p.catch) p.catch(function () { /* bloqué : repart au prochain clic */ }); }
  _nm.muted = _nmVol() === 0;
  if (Math.abs(cur - target) > 0.02) _nm.volume = Math.max(0, Math.min(1, cur + Math.sign(target - cur) * 0.03));
  else { _nm.volume = target; if (!_nmWant && !_nm.paused) _nm.pause(); }
}
function neigeMusicZone(inside) {
  _nmWant = NEIGE_MUSIC_WHEN === 'always' || (NEIGE_MUSIC_WHEN === 'inside' ? !!inside : !inside);
  if (!_nm) {
    try {
      _nm = new Audio(); _nm.loop = true; _nm.preload = 'auto'; _nm.volume = 0; _nm.src = new URL(NEIGE_MUSIC_SRC, document.baseURI).href;
      _nm.addEventListener('error', function () { console.warn('[neige] musique introuvable : ' + NEIGE_MUSIC_SRC); });
      ['pointerdown', 'keydown', 'touchstart'].forEach(function (n) { window.addEventListener(n, function () { if (_nmWant && _nm && _nm.paused) _nmStep(); }, true); });
      _nmTimer = setInterval(_nmStep, 60);
    } catch (e) { _nm = null; return; }
  }
  _nmStep();
}

// ── Sonnette : petit « ding-dong » synthétisé (aucun fichier audio), volume du jeu respecté ──
let bellCtx = null;
function bellSound(gain) {
  try {
    if (localStorage.getItem('lmtd_muted') === '1') return;
    const vol = Math.max(0, Math.min(1, parseFloat(localStorage.getItem('lmtd_volume')) || 0.7));
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!bellCtx) bellCtx = new AC();
    if (bellCtx.state === 'suspended') bellCtx.resume();
    const t0 = bellCtx.currentTime + 0.02;
    [[880, 0], [659.25, 0.6]].forEach(function (n) {
      [[1, 0.22], [2.01, 0.08], [3.2, 0.03]].forEach(function (p) {
        const o = bellCtx.createOscillator(), gn = bellCtx.createGain();
        o.type = 'sine'; o.frequency.value = n[0] * p[0];
        const a = p[1] * vol * (gain || 1), t = t0 + n[1];
        gn.gain.setValueAtTime(0.0001, t);
        gn.gain.exponentialRampToValueAtTime(Math.max(0.0002, a), t + 0.012);
        gn.gain.exponentialRampToValueAtTime(0.0001, t + 1.7);
        o.connect(gn); gn.connect(bellCtx.destination);
        o.start(t); o.stop(t + 1.8);
      });
    });
  } catch (e) { }
}

// ── Textes lisibles posés dans la maison (magazines de la salle d'attente, feuilles du bureau) ──
const PAPERS = {
  mag1: {
    title: 'Frost & Hearth', author: 'Winter Quarterly, No. 47',
    cover: { color: '#8e3b2e', accent: '#f0dfb8', textColor: '#f6ead0', symbol: 'circle' },
    pages: [
      'TWELVE WAYS TO KEEP A FIRE ALIVE\n\nStack the logs loosely. A fire needs air more than it needs fuel. Keep one small log in reserve for the hour when everyone has stopped paying attention.',
      'LETTERS\n\n"Our house hums at night. My husband says it is the pipes. The pipes, apparently, hum in tune."\n\nWe suggest you stop listening for the tune.',
      'HOROSCOPE\n\nIf you are waiting for someone, you are early. If someone is waiting for you, you are late. Either way, the kettle is already warm.'
    ]
  },
  mag2: {
    title: 'The Quiet Reader', author: 'A digest for waiting rooms',
    cover: { color: '#2d4a6e', accent: '#d6ae5c', textColor: '#e8e0cc', symbol: 'moon' },
    pages: [
      'WAITING ROOM ETIQUETTE\n\n1. Do not read the notice aloud.\n2. Do not check the clock more than twice.\n3. If the door at the end of the corridor is open, it was already open.',
      'PUZZLE PAGE\n\nWhat has a face and two hands but no arms, and is never as slow as it feels?\n\n(Answer on the wall behind you.)',
      'A SHORT STORY\n\nThe snow fell all night and in the morning the footprints led only to the door. Nobody inside could remember going out.'
    ]
  },
  desk: {
    title: 'Appointment Book', author: 'Evelyn',
    cover: { color: '#2a2622', accent: '#a58b5a', textColor: '#e4d6b8', symbol: 'none' },
    pages: [
      'No names are written here.\n\nEvery line is a small drawing: a door, a lamp, a snowflake, a door again.',
      'In the margin, in pencil:\n\n"Ask them what they are afraid of. Then ask what they are pretending not to be afraid of."',
      'The last page is blank except for a date that has been crossed out and rewritten many times.'
    ]
  }
};

function buildHouse(parent, opts) {

  opts = opts || {};

  const hx = opts.x || 0;
  const hz = opts.z || 0;
  const gy = opts.y || 0;

  const NEAR = !!(opts.interior && opts.camera);          // maison complète (rue) ou maison « de loin »
  // DREAM = la MÊME maison, mais dans le dreamcore de la neige (world-neige/places/neige.js) : toutes les pièces, portes, lumières, lit, livres, carnet marchent
  // et se sauvegardent avec les mêmes clés que la vraie maison (bt_house_lights, bt_house_doors, carnet...). Evelyn est là (son corps, assise dans son fauteuil, ses animations),
  // mais SANS son cerveau, son téléphone, ses ponts ni les variables globales window.BadTherapist* ni sa position sauvegardée : ça reste à la vraie Evelyn de la rue.
  // La position du joueur est sauvegardée par world_base.html (position du monde), pas par bt_house_pos.
  const DREAM = true;      // dans neige.js c'est TOUJOURS le mode dream (les « if (!DREAM) » plus bas sont donc inertes : on ne touche pas à la vraie Evelyn)
  const camera = opts.camera;
  const origin = opts.origin || { x: 0, y: 0, z: 0 };
  const canvasEl = opts.canvas || (opts.renderer && opts.renderer.domElement) || document.getElementById('gc');

  // g : tourné de 180° (la façade regarde vers -z, vers la route qui arrive). h : la maison elle-même.
  const g = new THREE.Group();
  g.position.set(hx, gy, hz);
  g.rotation.y = Math.PI;
  parent.add(g);
  const h = new THREE.Group();
  h.position.z = ZOFF;
  g.add(h);

  // repère h (x, z) -> repère de la rue (parent)
  function toParent(x, z) { return { x: hx - x, z: hz - (z + ZOFF) }; }
  function fromParent(px, pz) { return { x: hx - px, z: hz - pz - ZOFF }; }
  function worldRect(r) { return { x0: hx - r.x1, x1: hx - r.x0, z0: hz - (r.z1 + ZOFF), z1: hz - (r.z0 + ZOFF) }; }

  const rnd = (function (a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  })(20261104);

  // Couleur "comme à l'écran" (three r128 : MeshBasic en linéaire)
  const disp = function (r, gr, b) {
    return new THREE.Color(Math.pow(r, 2.2), Math.pow(gr, 2.2), Math.pow(b, 2.2));
  };

  // ==========================================
  // TEXTURES
  // ==========================================

  function cv(w, hh) {
    const c = document.createElement('canvas');
    c.width = w; c.height = hh;
    return c;
  }
  function srgb(t) { if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding; return t; }

  // Bardage en planches horizontales
  const sidingCv = cv(128, 128);
  (function () {
    const c = sidingCv.getContext('2d');
    c.fillStyle = '#5d4b3d';
    c.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 16) {
      const v = (rnd() - 0.5) * 18;
      c.fillStyle = 'rgb(' + (93 + v | 0) + ',' + (75 + v | 0) + ',' + (61 + v | 0) + ')';
      c.fillRect(0, y, 128, 15);
      c.fillStyle = 'rgba(15,10,6,0.55)';
      c.fillRect(0, y + 15, 128, 1);
    }
    for (let i = 0; i < 700; i++) {
      c.fillStyle = 'rgba(0,0,0,' + (0.04 + rnd() * 0.06) + ')';
      c.fillRect(rnd() * 128, rnd() * 128, 1 + rnd() * 6, 1);
    }
  })();
  const sidingTex = new THREE.CanvasTexture(sidingCv);
  sidingTex.wrapS = sidingTex.wrapT = THREE.RepeatWrapping;
  srgb(sidingTex);

  // Parquet (1 m x 1 m : lames de 25 cm)
  const plankCv = cv(128, 128);
  (function () {
    const c = plankCv.getContext('2d');
    for (let i = 0; i < 4; i++) {
      const v = 190 + (rnd() * 50 | 0);
      c.fillStyle = 'rgb(' + v + ',' + (v - 35) + ',' + (v - 80) + ')';
      c.fillRect(0, i * 32, 128, 32);
      for (let k = 0; k < 40; k++) {
        c.fillStyle = 'rgba(40,20,5,' + (0.03 + rnd() * 0.07) + ')';
        c.fillRect(rnd() * 128, i * 32 + rnd() * 30, 6 + rnd() * 30, 1);
      }
      c.fillStyle = 'rgba(20,10,0,0.55)';
      c.fillRect(0, i * 32, 128, 1.5);
      c.fillRect(((i * 53) % 128), i * 32, 1.5, 32);
    }
  })();
  const plankTex = new THREE.CanvasTexture(plankCv);
  plankTex.wrapS = plankTex.wrapT = THREE.RepeatWrapping;
  srgb(plankTex);

  // Plaid du lit
  const blanketCv = cv(128, 128);
  (function () {
    const c = blanketCv.getContext('2d');
    c.fillStyle = '#7b8fa6'; c.fillRect(0, 0, 128, 128);
    c.fillStyle = 'rgba(240,235,220,0.55)';
    for (let i = 0; i < 128; i += 32) { c.fillRect(i, 0, 10, 128); c.fillRect(0, i, 128, 10); }
    c.fillStyle = 'rgba(30,40,60,0.35)';
    for (let i = 16; i < 128; i += 32) { c.fillRect(i, 0, 4, 128); c.fillRect(0, i, 128, 4); }
  })();
  const blanketTex = new THREE.CanvasTexture(blanketCv);
  blanketTex.wrapS = blanketTex.wrapT = THREE.RepeatWrapping;
  srgb(blanketTex);

  // Halo doux
  const glowCv = cv(128, 128);
  (function () {
    const c = glowCv.getContext('2d');
    const gr = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.25, 'rgba(255,255,255,0.45)');
    gr.addColorStop(0.6, 'rgba(255,255,255,0.10)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gr; c.fillRect(0, 0, 128, 128);
  })();
  const glowTex = new THREE.CanvasTexture(glowCv);

  // Bouffée de fumée
  const puffCv = cv(64, 64);
  (function () {
    const c = puffCv.getContext('2d');
    const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(190,195,200,0.9)');
    gr.addColorStop(0.5, 'rgba(160,166,172,0.35)');
    gr.addColorStop(1, 'rgba(150,156,162,0)');
    c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
  })();
  const puffTex = new THREE.CanvasTexture(puffCv);

  // Panneau de la maison (grande texture nette, police à empattements)
  const signCv = cv(512, 256);
  (function () {
    const c = signCv.getContext('2d');
    c.fillStyle = '#2b241f';
    c.fillRect(0, 0, 512, 256);
    c.strokeStyle = '#a58b5a';
    c.lineWidth = 9;
    c.strokeRect(14, 14, 484, 228);
    c.lineWidth = 2;
    c.strokeRect(30, 30, 452, 196);
    c.fillStyle = '#e4d6b8';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'bold 82px Georgia, "Times New Roman", serif';
    c.fillText('THERAPY', 256, 108);
    c.font = 'italic 34px Georgia, "Times New Roman", serif';
    c.fillStyle = '#b9a98a';
    c.fillText('by appointment only', 256, 176);
  })();
  const signTex = srgb(new THREE.CanvasTexture(signCv));
  signTex.anisotropy = 4;

  // ==========================================
  // MATÉRIAUX EXTÉRIEURS
  // ==========================================

  const mSiding = new THREE.MeshStandardMaterial({ map: sidingTex, color: 0xcdbfb0, roughness: 0.92 });
  mSiding.userData.tile = [3, 1.41];                      // 1 motif = 3 m de large, 1,41 m de haut (comme avant)
  const mTrim = new THREE.MeshStandardMaterial({ color: 0x2a231e, roughness: 0.9 });
  const mWood = new THREE.MeshStandardMaterial({ color: 0x4a3828, roughness: 0.95 });
  const mRoof = new THREE.MeshStandardMaterial({ color: 0x302c2c, roughness: 0.9 });
  const mStone = new THREE.MeshStandardMaterial({ color: 0x5d5954, roughness: 1 });
  const mSnow = new THREE.MeshStandardMaterial({ color: 0xbcc4c9, roughness: 0.92, emissive: 0x0a0d0f });   // un peu moins blanche : elle ressortait comme une tache lumineuse sur le sol gris
  const mDoor = new THREE.MeshStandardMaterial({ color: 0x3b2417, roughness: 0.8 });
  const mBrass = new THREE.MeshStandardMaterial({ color: 0xb08a3a, roughness: 0.4, metalness: 0.6 });
  const mMetal = new THREE.MeshStandardMaterial({ color: 0x343431, metalness: 0.5, roughness: 0.7 });
  const mPath = new THREE.MeshStandardMaterial({ color: 0x4a4540, roughness: 1 });
  const mGravel = new THREE.MeshStandardMaterial({ color: 0x6b6862, roughness: 1 });
  const mCap = new THREE.MeshStandardMaterial({ color: 0x2f2822, roughness: 1 });      // tranches des murs, dessous
  const mEdge = new THREE.MeshStandardMaterial({ color: 0x3b2417, roughness: 0.85 });  // tranche des portes
  const mGlassNear = new THREE.MeshBasicMaterial({ color: 0x9ab8c8, transparent: true, opacity: 0.09, side: THREE.DoubleSide, depthWrite: false });

  // ==========================================
  // MATÉRIAUX DES PIÈCES (éclairés « de l'intérieur » : un interrupteur = une pièce)
  // ==========================================
  // Chaque pièce a ses propres matériaux dont la lueur propre (emissive) suit l'interrupteur.
  // Pas de vraie lumière par pièce : aucune fuite à travers les murs, et rien à recompiler quand on allume.

  const WARM = new THREE.Color(1.0, 0.86, 0.62);
  const E_OFF = 0.03, E_ON = 0.52;
  // Les murs ne renvoient que 28 % des lumières de la rue (porche, lampadaires) : il n'y a pas d'ombres dans ce jeu,
  // donc sans ça le porche éclairerait toute la maison à travers les murs, même interrupteur éteint.
  const ALB = 0.2;
  const REG = { waiting: [], corridor: [], session: [], bedroom: [] };
  const rcache = {};

  function rm(room, color, o) {
    o = o || {};
    const key = room + '|' + color + '|' + (o.r === undefined ? '' : o.r) + '|' + (o.mapId || '');
    if (rcache[key]) return rcache[key];
    const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(ALB), roughness: o.r === undefined ? 0.9 : o.r, metalness: o.m || 0 });
    if (o.map) { m.map = o.map; m.emissiveMap = o.map; m.userData.tile = o.tile || [1, 1]; }
    REG[room].push({ mat: m, base: new THREE.Color(color), k: 1 });
    rcache[key] = m;
    return m;
  }

  // Tableaux / affiches : une texture sur un matériau de pièce
  function paintMat(room, tex) {
    const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(0xffffff).multiplyScalar(0.5), roughness: 0.8, map: tex, emissiveMap: tex });
    REG[room].push({ mat: m, base: new THREE.Color(0xffffff), k: 1.7 });
    return m;
  }

  // ==========================================
  // FUSION DES BOÎTES (une maison entière = quelques dizaines d'objets, pas des centaines)
  // ==========================================

  const buckets = new Map();
  const _m = new THREE.Matrix4(), _nm = new THREE.Matrix3(), _v = new THREE.Vector3();

  function bucketOf(mat) {
    let b = buckets.get(mat);
    if (!b) { b = { pos: [], nor: [], uv: [], idx: [], n: 0 }; buckets.set(mat, b); }
    return b;
  }

  function addGeo(geo, mats, x, y, z, rotY) {
    _m.makeRotationY(rotY || 0);
    _m.setPosition(x, y, z);
    _nm.getNormalMatrix(_m);
    const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
    const index = geo.index;
    const groups = geo.groups && geo.groups.length ? geo.groups : [{ start: 0, count: index ? index.count : pos.count, materialIndex: 0 }];
    groups.forEach(function (gr) {
      const mat = Array.isArray(mats) ? mats[gr.materialIndex] : mats;
      if (!mat) return;
      const b = bucketOf(mat);
      const tile = mat.userData && mat.userData.tile;
      const remap = new Map();
      for (let i = gr.start; i < gr.start + gr.count; i++) {
        const vi = index ? index.getX(i) : i;
        let ni = remap.get(vi);
        if (ni === undefined) {
          ni = b.n++;
          remap.set(vi, ni);
          _v.fromBufferAttribute(pos, vi).applyMatrix4(_m);
          const px = _v.x, py = _v.y, pz = _v.z;
          _v.fromBufferAttribute(nor, vi).applyMatrix3(_nm).normalize();
          b.pos.push(px, py, pz);
          b.nor.push(_v.x, _v.y, _v.z);
          if (tile) {                                   // motif aligné sur le monde : pas de raccord visible entre deux boîtes
            const ax = Math.abs(_v.x), ay = Math.abs(_v.y), az = Math.abs(_v.z);
            let u, vv;
            if (ay >= ax && ay >= az) { u = px; vv = pz; }
            else if (ax >= az) { u = pz; vv = py; }
            else { u = px; vv = py; }
            b.uv.push(u / tile[0], vv / tile[1]);
          } else if (uv) b.uv.push(uv.getX(vi), uv.getY(vi));
          else b.uv.push(0, 0);
        }
        b.idx.push(ni);
      }
    });
  }

  // x, y, z = centre de la boîte. mats : un matériau, ou [+x, -x, +y, -y, +z, -z]
  function addBox(w, hh, d, mats, x, y, z, rotY) {
    if (w <= 0 || hh <= 0 || d <= 0) return;
    const geo = new THREE.BoxGeometry(w, hh, d);
    addGeo(geo, mats, x, y, z, rotY);
    geo.dispose();
  }

  function addCyl(rt, rb, hh, seg, mats, x, y, z) {
    const geo = new THREE.CylinderGeometry(rt, rb, hh, seg || 12);
    addGeo(geo, mats, x, y, z, 0);
    geo.dispose();
  }

  function addSphere(r, mats, x, y, z, sx, sy, sz, segs) {
    const geo = new THREE.SphereGeometry(r, segs || 10, Math.max(6, Math.round((segs || 10) * 0.8)));
    if (sx !== undefined) geo.scale(sx, sy, sz);
    addGeo(geo, mats, x, y, z, 0);
    geo.dispose();
  }

  function flushStatic() {
    buckets.forEach(function (b, mat) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      geo.setIndex(b.n > 65535 ? new THREE.Uint32BufferAttribute(b.idx, 1) : new THREE.Uint16BufferAttribute(b.idx, 1));
      h.add(new THREE.Mesh(geo, mat));
    });
    buckets.clear();
  }

  // Objet d'ameublement tourné de `yaw` autour de (x, z) : fb(largeur, hauteur, profondeur, matériau, dx, y, dz)
  function furn(x, z, yaw) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const fb = function (w, hh, d, mat, lx, ly, lz) {
      addBox(w, hh, d, mat, x + lx * c + lz * s, ly, z - lx * s + lz * c, yaw);
    };
    fb.r = function (w, hh, d, r, mat, lx, ly, lz) {            // boîte aux arêtes arrondies (coussins, matelas...)
      addRBox(w, hh, d, r, mat, x + lx * c + lz * s, ly, z - lx * s + lz * c, yaw);
    };
    return fb;
  }

  // Boîte aux arêtes arrondies (le long de z) : un cœur en croix + 4 cylindres d'angle
  function addRBox(w, hh, d, r, mat, x, y, z, yaw) {
    r = Math.min(r, w / 2 - 0.002, hh / 2 - 0.002);
    yaw = yaw || 0;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    addBox(w - 2 * r, hh, d, mat, x, y, z, yaw);
    addBox(w, hh - 2 * r, d, mat, x, y, z, yaw);
    const geo = new THREE.CylinderGeometry(r, r, d, 10);
    geo.rotateX(Math.PI / 2);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (k) {
      const lx = k[0] * (w / 2 - r), ly = k[1] * (hh / 2 - r);
      addGeo(geo, mat, x + lx * c, y + ly, z - lx * s, yaw);
    });
    geo.dispose();
  }

  // ==========================================
  // COLLISIONS (repère h) : murs, meubles, portes
  // ==========================================

  const SOLIDS = [];                 // { x0, x1, z0, z1, active? }
  const WALL_RECTS = [];             // murs seulement (renvoyés au monde)
  function solid(x0, x1, z0, z1, active) {
    if (x1 - x0 < 0.01 || z1 - z0 < 0.01) return null;
    const r = { x0: x0, x1: x1, z0: z0, z1: z1, active: active };
    SOLIDS.push(r);
    return r;
  }
  function wallRect(x0, x1, z0, z1) {
    if (x1 - x0 < 0.01 || z1 - z0 < 0.01) return;
    WALL_RECTS.push({ x0: x0, x1: x1, z0: z0, z1: z1 });
    solid(x0, x1, z0, z1);
  }

  // Mur qui court le long de x (à z = zc), de xa à xb. ops : ouvertures { a, b, y0, y1, kind: 'door'|'window'|'fire' }
  function wallX(zc, t, xa, xb, ops, mPlus, mMinus) {
    const mats = [mCap, mCap, mCap, mCap, mPlus, mMinus];
    ops = ops.slice().sort(function (p, q) { return p.a - q.a; });
    let cur = xa;
    function seg(a, b, y0, y1) { addBox(b - a, y1 - y0, t, mats, (a + b) / 2, (y0 + y1) / 2, zc); }
    ops.forEach(function (o) {
      seg(cur, o.a, F, CEIL);
      seg(o.a, o.b, F, o.y0);
      seg(o.a, o.b, o.y1, CEIL);
      cur = o.b;
    });
    seg(cur, xb, F, CEIL);
    let c2 = xa;
    ops.filter(function (o) { return o.kind === 'door'; }).forEach(function (o) { wallRect(c2, o.a, zc - t / 2, zc + t / 2); c2 = o.b; });
    wallRect(c2, xb, zc - t / 2, zc + t / 2);
  }

  // Mur qui court le long de z (à x = xc), de za à zb. mPlus = face +x, mMinus = face -x
  function wallZ(xc, t, za, zb, ops, mPlus, mMinus) {
    const mats = [mPlus, mMinus, mCap, mCap, mCap, mCap];
    ops = ops.slice().sort(function (p, q) { return p.a - q.a; });
    let cur = za;
    function seg(a, b, y0, y1) { addBox(t, y1 - y0, b - a, mats, xc, (y0 + y1) / 2, (a + b) / 2); }
    ops.forEach(function (o) {
      seg(cur, o.a, F, CEIL);
      seg(o.a, o.b, F, o.y0);
      seg(o.a, o.b, o.y1, CEIL);
      cur = o.b;
    });
    seg(cur, zb, F, CEIL);
    let c2 = za;
    ops.filter(function (o) { return o.kind === 'door'; }).forEach(function (o) { wallRect(xc - t / 2, xc + t / 2, c2, o.a); c2 = o.b; });
    wallRect(xc - t / 2, xc + t / 2, c2, zb);
  }

  // ==========================================
  // OUTILS
  // ==========================================

  // Boîte individuelle (non fusionnée) : pièces qui bougent, toits inclinés, pile de bois...
  function mbox(w, hh, d, mat, x, y, z, rx, parentObj) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    (parentObj || h).add(m);
    return m;
  }

  function glowSprite(x, y, z, color, scale, opacity) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: color, transparent: true, opacity: opacity,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false
    }));
    sp.position.set(x, y, z);
    sp.scale.set(scale, scale, 1);
    sp.raycast = function () { };                 // un halo ne bloque jamais un clic
    h.add(sp);
    return sp;
  }

  const lights = getLights();
  const K = {};                                   // lueur actuelle de chaque pièce (0..1), suit l'interrupteur en douceur
  ROOM_IDS.forEach(function (r) { K[r] = lights[r] ? 1 : 0; });
  let fireK = lights.fire ? 1 : 0;

  // Papiers peints à motifs (style maison bourgeoise d'autrefois), un par pièce, dessinés à la volée
  function paperTex(kind) {
    const S = 256, c = cv(S, S), x = c.getContext('2d');
    const P = {
      damask: ['#c8b48c', '#a58a58', '#e8d9ae'],
      stripe: ['#b49e88', '#74393d', '#dcc58f'],
      flock:  ['#2d4838', '#1c2f24', '#58765a'],
      floral: ['#2f434d', '#202e36', '#6f8e98']
    }[kind];
    x.fillStyle = P[0]; x.fillRect(0, 0, S, S);
    function lattice(col, alpha, w) {
      x.strokeStyle = col; x.globalAlpha = alpha; x.lineWidth = w;
      for (let k = -2; k <= 4; k++) {
        x.beginPath(); x.moveTo(k * 128, 0); x.lineTo(k * 128 + 256, 256); x.stroke();
        x.beginPath(); x.moveTo(k * 128, 256); x.lineTo(k * 128 + 256, 0); x.stroke();
      }
      x.globalAlpha = 1;
    }
    function ell(cx, cy, rx, ry, rot, col, al) {
      x.globalAlpha = al; x.fillStyle = col; x.beginPath(); x.ellipse(cx, cy, rx, ry, rot, 0, 7); x.fill(); x.globalAlpha = 1;
    }
    if (kind === 'damask') {
      lattice(P[1], 0.45, 1.5);
      [[64, 64], [192, 192]].forEach(function (p) {
        const cx = p[0], cy = p[1];
        ell(cx, cy, 11, 30, 0, P[2], 0.85);
        [-1, 1].forEach(function (k) {
          ell(cx + k * 21, cy + 8, 9, 22, k * 0.7, P[2], 0.85);
          ell(cx + k * 14, cy - 24, 7, 14, -k * 0.6, P[2], 0.85);
          ell(cx + k * 9, cy + 30, 5, 12, k * 0.5, P[1], 0.6);
        });
        ell(cx, cy - 42, 5, 5, 0, P[1], 0.8); ell(cx, cy + 44, 5, 5, 0, P[1], 0.8); ell(cx, cy, 4, 12, 0, P[1], 0.7);
      });
    } else if (kind === 'stripe') {
      for (let i = 0; i < 8; i++) {
        x.fillStyle = P[1]; x.fillRect(i * 32 + 8, 0, 14, S);
        x.fillStyle = P[2]; x.fillRect(i * 32 + 3, 0, 2, S); x.fillRect(i * 32 + 25, 0, 2, S);
        for (let y = 16; y < S; y += 64) { x.fillStyle = P[2]; x.globalAlpha = 0.8; x.beginPath(); x.arc(i * 32 + 15, y + (i % 2) * 32, 2.6, 0, 7); x.fill(); x.globalAlpha = 1; }
      }
    } else if (kind === 'flock') {
      lattice(P[1], 0.8, 3);
      [[64, 64], [192, 192]].forEach(function (p) {
        [[-9, 0], [9, 0], [0, -9], [0, 9]].forEach(function (o) { ell(p[0] + o[0], p[1] + o[1], 9, 9, 0, P[2], 0.55); });
        ell(p[0], p[1], 4, 4, 0, P[1], 0.9);
      });
      [[192, 64], [64, 192]].forEach(function (p) { ell(p[0], p[1], 6, 6, 0, P[2], 0.35); });
    } else {
      [[64, 64], [192, 64], [128, 160], [32, 208], [224, 208], [128, 24]].forEach(function (p) {
        for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; ell(p[0] + Math.cos(a) * 11, p[1] + Math.sin(a) * 11, 9, 5, a, P[2], 0.6); }
        ell(p[0], p[1], 4, 4, 0, '#d6b46a', 0.95);
        ell(p[0] - 22, p[1] + 14, 10, 4, 0.5, P[1], 0.9); ell(p[0] + 22, p[1] + 14, 10, 4, -0.5, P[1], 0.9);
      });
    }
    for (let i = 0; i < 260; i++) { x.fillStyle = 'rgba(0,0,0,' + (0.02 + rnd() * 0.04) + ')'; x.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1); }
    const t = srgb(new THREE.CanvasTexture(c));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  }
  const WP = { waiting: 'damask', corridor: 'stripe', session: 'flock', bedroom: 'floral' };
  const wpTex = {};
  const WALLC = { waiting: 0xf2ece0, corridor: 0xf0e6dc, session: 0xe2e2da, bedroom: 0xd2dade };   // simple teinte : le motif donne la couleur
  function inner(room) {
    if (!wpTex[room]) wpTex[room] = paperTex(WP[room]);
    return rm(room, WALLC[room], { r: 1, map: wpTex[room], tile: [1.1, 1.1], mapId: 'wp' });
  }
  function woodMat(room) { return rm(room, 0x6b4a32, { r: 0.7 }); }
  function trimIn(room) { return rm(room, 0xd8cdb8, { r: 0.8 }); }

  // ==========================================
  // FONDATION
  // ==========================================

  addBox(W + 0.3, F, D + 0.3, mStone, 0, F / 2, 0);

  // ==========================================
  // MURS (avec de vraies ouvertures) ET CLOISONS
  // ==========================================

  const WY0 = F + 1.0, WY1 = F + 2.3, WH = WY1 - WY0;
  const WIN = [
    { face: 'front', c: -3.4, w: 1.3, room: 'waiting' },
    { face: 'front', c: 3.4, w: 1.3, room: 'waiting' },
    { face: 'left', c: 3.0, w: 1.2, room: 'waiting' },
    { face: 'left', c: 0.4, w: 1.0, room: 'corridor' },
    { face: 'right', c: 3.0, w: 1.2, room: 'waiting' },
    { face: 'right', c: 0.4, w: 1.0, room: 'corridor' },
    { face: 'right', c: -2.4, w: 1.2, room: 'bedroom' },
    { face: 'back', c: -0.95, w: 1.2, room: 'session' },
    { face: 'back', c: 2.0, w: 1.2, room: 'bedroom' }
  ];
  function winOps(face, lo, hi) {
    return WIN.filter(function (w) { return w.face === face && w.c > lo && w.c < hi; }).map(function (w) {
      return { a: w.c - w.w / 2, b: w.c + w.w / 2, y0: WY0, y1: WY1, kind: 'window' };
    });
  }
  function doorOp(cx, w, hh) { return { a: cx - w / 2, b: cx + w / 2, y0: F, y1: F + hh, kind: 'door' }; }

  const DOOR_H = 2.15, FRONT_H = 2.25;
  const ZF = D / 2 - TW / 2, ZB = -D / 2 + TW / 2, XL = -W / 2 + TW / 2, XR = W / 2 - TW / 2;   // plans médians des murs extérieurs

  // façade (+z) : porte d'entrée au milieu, deux fenêtres
  wallX(ZF, TW, -W / 2, W / 2, winOps('front', -W, W).concat([doorOp(0, 1.1, FRONT_H)]), mSiding, inner('waiting'));
  // fond (-z) : séance à gauche (cheminée + fenêtre), chambre à droite (fenêtre)
  wallX(ZB, TW, -W / 2, X_P3,
    winOps('back', -W, X_P3).concat([{ a: FIRE.x - FIRE.w / 2, b: FIRE.x + FIRE.w / 2, y0: F, y1: F + 0.95, kind: 'fire' }]),
    inner('session'), mSiding);
  wallX(ZB, TW, X_P3, W / 2, winOps('back', X_P3, W), inner('bedroom'), mSiding);
  // côté gauche (-x) : séance | couloir | attente
  wallZ(XL, TW, IZ0, Z_P2, winOps('left', IZ0, Z_P2), inner('session'), mSiding);
  wallZ(XL, TW, Z_P2, Z_P1, winOps('left', Z_P2, Z_P1), inner('corridor'), mSiding);
  wallZ(XL, TW, Z_P1, IZ1, winOps('left', Z_P1, IZ1), inner('waiting'), mSiding);
  // côté droit (+x) : chambre | couloir | attente  (face intérieure = -x)
  wallZ(XR, TW, IZ0, Z_P2, winOps('right', IZ0, Z_P2), mSiding, inner('bedroom'));
  wallZ(XR, TW, Z_P2, Z_P1, winOps('right', Z_P2, Z_P1), mSiding, inner('corridor'));
  wallZ(XR, TW, Z_P1, IZ1, winOps('right', Z_P1, IZ1), mSiding, inner('waiting'));
  // cloisons
  wallX(Z_P1, PT, IX0, IX1, [doorOp(0, 1.0, DOOR_H)], inner('waiting'), inner('corridor'));
  wallX(Z_P2, PT, IX0, X_P3, [doorOp(-2.8, 1.0, DOOR_H)], inner('corridor'), inner('session'));
  wallX(Z_P2, PT, X_P3, IX1, [doorOp(3.2, 1.0, DOOR_H)], inner('corridor'), inner('bedroom'));
  wallZ(X_P3, PT, IZ0, Z_P2 - PT / 2, [], inner('bedroom'), inner('session'));

  // Chaînages d'angle, frises haute et basse (autour de la maison : le dessus est creux)
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) {
    addBox(0.16, WALL_H, 0.16, mTrim, c[0] * (W / 2), F + WALL_H / 2, c[1] * (D / 2));
  });
  [[0, D / 2 + 0.05, W + 0.2, 0.1], [0, -D / 2 - 0.05, W + 0.2, 0.1]].forEach(function (f) {
    addBox(f[2], 0.14, f[3], mTrim, f[0], F + WALL_H - 0.05, f[1]);
    addBox(f[2] - 0.08, 0.12, f[3], mTrim, f[0], F + 0.06, f[1]);
  });
  [W / 2 + 0.05, -W / 2 - 0.05].forEach(function (x) {
    addBox(0.1, 0.14, D, mTrim, x, F + WALL_H - 0.05, 0);
    addBox(0.1, 0.12, D, mTrim, x, F + 0.06, 0);
  });

  // Cadre des portes (dans l'épaisseur du mur)
  function doorFrame(zc, t, cx, w, hh, mat) {
    // ⚠ anti-scintillement : la face intérieure du cadre ne doit JAMAIS être au même endroit que le bord de l'ouverture du mur
    // (sinon la carte graphique hésite à chaque image entre le marron du mur et le blanc du cadre). On rentre de 1 cm dans l'ouverture.
    addBox(0.09, hh + 0.04, t + 0.04, mat, cx - w / 2 - 0.035, F + hh / 2, zc);
    addBox(0.09, hh + 0.04, t + 0.04, mat, cx + w / 2 + 0.035, F + hh / 2, zc);
    addBox(w + 0.16, 0.09, t + 0.04, mat, cx, F + hh + 0.035, zc);
  }
  doorFrame(ZF, TW, 0, 1.1, FRONT_H, mTrim);
  doorFrame(Z_P1, PT, 0, 1.0, DOOR_H, trimIn('waiting'));
  doorFrame(Z_P2, PT, -2.8, 1.0, DOOR_H, trimIn('corridor'));
  doorFrame(Z_P2, PT, 3.2, 1.0, DOOR_H, trimIn('corridor'));

  // ==========================================
  // FENÊTRES : de vraies ouvertures (vitre transparente) ; de loin, un carreau lumineux
  // ==========================================

  const warm = disp(0.95, 0.70, 0.36);
  const warmDim = disp(0.70, 0.46, 0.22);
  const darkPane = disp(0.04, 0.045, 0.05);
  const winObjs = [];

  function faceInfo(face) {
    if (face === 'front') return { n: [0, 1], c: ZF, horiz: true, rot: 0 };
    if (face === 'back') return { n: [0, -1], c: ZB, horiz: true, rot: Math.PI };
    if (face === 'left') return { n: [-1, 0], c: XL, horiz: false, rot: -Math.PI / 2 };
    return { n: [1, 0], c: XR, horiz: false, rot: Math.PI / 2 };
  }
  // boîte posée sur une face : along = position le long du mur, off = décalage vers l'extérieur (négatif = vers l'intérieur)
  function faceBox(face, along, y, lenA, hh, dep, off, mat) {
    const f = faceInfo(face);
    const x = f.horiz ? along : f.c + f.n[0] * off;
    const z = f.horiz ? f.c + f.n[1] * off : along;
    addBox(f.horiz ? lenA : dep, hh, f.horiz ? dep : lenA, mat, x, y, z);
  }

  WIN.forEach(function (wd) {
    const f = faceInfo(wd.face), c = wd.c, w = wd.w, ym = (WY0 + WY1) / 2;
    const oE = TW / 2 + 0.02, oI = -(TW / 2 + 0.02);
    // cadre extérieur, appui, neige
    // (anti-scintillement : chaque pièce du cadre rentre de 1 cm dans l'ouverture, jamais à ras du bord du mur)
    faceBox(wd.face, c, WY1 + 0.045, w + 0.22, 0.11, 0.12, oE, mTrim);
    faceBox(wd.face, c, WY0 - 0.045, w + 0.22, 0.11, 0.12, oE, mTrim);
    faceBox(wd.face, c - w / 2 - 0.045, ym, 0.11, WH + 0.2, 0.12, oE, mTrim);
    faceBox(wd.face, c + w / 2 + 0.045, ym, 0.11, WH + 0.2, 0.12, oE, mTrim);
    faceBox(wd.face, c, WY0 - 0.14, w + 0.4, 0.09, 0.3, TW / 2 + 0.1, mTrim);
    faceBox(wd.face, c, WY0 - 0.08, w + 0.3, 0.07, 0.26, TW / 2 + 0.1, mSnow);
    // croisillons
    faceBox(wd.face, c, ym, 0.04, WH, 0.05, 0, mTrim);
    faceBox(wd.face, c, ym, w, 0.04, 0.05, 0, mTrim);
    // intérieur : encadrement blanc, tablette
    const ti = trimIn(wd.room);
    faceBox(wd.face, c, WY1 + 0.035, w + 0.18, 0.09, 0.05, oI, ti);
    faceBox(wd.face, c, WY0, w + 0.3, 0.05, 0.22, -(TW / 2 - 0.04), ti);            // tablette : dépasse de 2 cm la moulure du lambris (sinon les deux faces se superposent et scintillent)
    faceBox(wd.face, c - w / 2 - 0.035, ym, 0.09, WH, 0.05, oI, ti);
    faceBox(wd.face, c + w / 2 + 0.035, ym, 0.09, WH, 0.05, oI, ti);
    if (NEAR) faceBox(wd.face, c - w * 0.28, ym + 0.05, w * 0.4, WH + 0.1, 0.03, -(TW / 2 + 0.05), rm(wd.room, 0x6a4a3c, { r: 1 }));

    // vitre
    let pane = null;
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(w, WH), NEAR ? mGlassNear : (pane = new THREE.MeshBasicMaterial({ color: darkPane.clone() })));
    gl.rotation.y = f.rot;
    gl.position.set(f.horiz ? c : f.c, ym, f.horiz ? f.c : c);
    gl.userData.passThrough = true;
    h.add(gl);
    // halo vu de dehors (de très loin : fog false)
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: (wd.room === 'corridor' ? warmDim : warm).clone().multiplyScalar(0.55), transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false
    }));
    halo.position.set(gl.position.x + f.n[0] * 0.8, ym, gl.position.z + f.n[1] * 0.8);
    halo.scale.set(w * 3.4, WH * 3.4, 1);
    halo.raycast = function () { };
    h.add(halo);
    winObjs.push({ room: wd.room, pane: pane, halo: halo, lit: wd.room === 'corridor' ? warmDim : warm });
  });

  // Petites lucarnes rondes dans les pignons (décor, allumées côté route)
  [1, -1].forEach(function (side) {
    const round = new THREE.Mesh(new THREE.CircleGeometry(0.34, 16), new THREE.MeshBasicMaterial({ color: side > 0 ? warm : darkPane }));
    round.position.set(side * (W / 2 + 0.02), F + WALL_H + 0.75, 0);
    round.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    h.add(round);
  });

  function updateWindows() {
    winObjs.forEach(function (w) {
      const k = K[w.room];
      if (w.pane) w.pane.color.copy(darkPane).lerp(w.lit, k);
      w.halo.material.opacity = 0.5 * k;
    });
  }
  updateWindows();

  // ==========================================
  // PIGNONS, TOIT (deux pans, débord, neige épaisse), CHEMINÉE
  // ==========================================

  const gableShape = new THREE.Shape();
  gableShape.moveTo(-D / 2, 0);
  gableShape.lineTo(D / 2, 0);
  gableShape.lineTo(0, RISE);
  gableShape.lineTo(-D / 2, 0);
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: W - 0.02, bevelEnabled: false });
  const gableTex = sidingTex.clone();
  gableTex.repeat.set(1 / 3, 1 / 1.41);
  gableTex.needsUpdate = true;
  const gable = new THREE.Mesh(gableGeo, new THREE.MeshStandardMaterial({ map: gableTex, color: 0xcdbfb0, roughness: 0.92 }));
  gable.rotation.y = Math.PI / 2;
  gable.position.set(-(W - 0.02) / 2, F + WALL_H, 0);
  h.add(gable);

  const OV = 0.55;
  const halfRun = D / 2 + OV;
  const rise2 = RISE * halfRun / (D / 2);
  const slope = Math.atan2(RISE, D / 2);
  const slabLen = Math.hypot(halfRun, rise2);
  const roofCy = F + WALL_H + RISE - rise2 / 2;

  [1, -1].forEach(function (side) {
    mbox(W + 1.0, 0.16, slabLen, mRoof, 0, roofCy, side * halfRun / 2, side * slope);
    mbox(W + 0.9, 0.2, slabLen * 0.97, mSnow, 0, roofCy + 0.13, side * halfRun / 2, side * slope);
  });
  addBox(W + 1.0, 0.18, 0.5, mSnow, 0, F + WALL_H + RISE + 0.12, 0);

  // Cheminée : le conduit monte le long du mur du fond, juste derrière la cheminée de la salle de séance
  const CH_X = FIRE.x, CH_Z = -D / 2 - 0.45;
  const chTop = F + WALL_H + RISE + 1.1;
  addBox(1.15, chTop, 0.95, mStone, CH_X, chTop / 2, CH_Z);
  addBox(1.3, 0.12, 1.1, mTrim, CH_X, chTop + 0.02, CH_Z);
  addBox(1.2, 0.1, 1.0, mSnow, CH_X, chTop + 0.12, CH_Z);

  // Gouttières
  [1, -1].forEach(function (side) {
    addBox(W + 0.9, 0.08, 0.1, mMetal, 0, F + WALL_H - 0.32, side * (D / 2 + OV - 0.05));
  });

  // ==========================================
  // PORCHE
  // ==========================================

  const FZ = D / 2;

  // Plancher du porche + marches
  addBox(3.8, 0.2, 2.2, mWood, 0, F - 0.1, FZ + 1.1);
  addBox(3.7, 0.06, 2.1, mSnow, 0, F + 0.02, FZ + 1.1);
  addBox(1.8, 0.17, 0.5, mWood, 0, 0.085, FZ + 2.6);
  addBox(1.8, 0.34, 0.5, mWood, 0, 0.17, FZ + 2.2);
  addBox(1.7, 0.05, 0.42, mSnow, 0, 0.36, FZ + 2.2);

  // Poteaux et toit du porche
  [-1.7, 1.7].forEach(function (px) {
    addBox(0.15, 2.6, 0.15, mTrim, px, F + 1.3, FZ + 2.05);
  });
  mbox(4.2, 0.12, 2.7, mRoof, 0, F + 2.68, FZ + 1.2, 0.1);
  mbox(4.1, 0.2, 2.6, mSnow, 0, F + 2.82, FZ + 1.2, 0.1);

  // Lampe du porche (une seule vraie lumière : toute la façade en profite)
  addBox(0.18, 0.28, 0.16, mMetal, 1.0, F + 2.25, FZ + 0.1);
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.08), new THREE.MeshBasicMaterial({ color: disp(0.95, 0.78, 0.5) }));
  bulb.position.set(1.0, F + 2.22, FZ + 0.19);
  h.add(bulb);
  glowSprite(1.0, F + 2.2, FZ + 0.6, 0xffb870, 3.4, 0.55);

  // Le sol devant la maison est éclairé par le porche et par ses fenêtres (halos au sol : visibles de loin, sans coût)
  lightPool(h, 0.6, 0, FZ + 3.2, 8.5, 0xffa860, 0.26);
  lightPool(h, -3.4, 0, FZ + 3.0, 5.5, 0xffc888, 0.12);
  lightPool(h, 4.6, 0, FZ + 3.0, 5.5, 0xffc888, 0.12);

  if (opts.light !== false) {
    const light = new THREE.PointLight(0xffa860, 2.8, 6, 1.7);   // portée COURTE (6 m) : avant 26 m, elle éclairait l'intérieur à travers les murs (visible par les fenêtres) puis s'éteignait d'un coup en entrant ; le sol plus loin est éclairé par les flaques de lumière
    light.position.set(0.6, F + 2.1, FZ + 1.6);
    light.userData.keep = true;   // bedroom.js enlève les lumières de la rue, mais pas celle-ci
    light.userData.porch = true;  // éteinte en douceur quand on est DANS la maison (sinon elle éclaire l'intérieur à travers les murs)
    h.add(light);
  }

  // ==========================================
  // ALLÉE, PARKING, PANNEAU, CLÔTURE, BOIS, NEIGE
  // ==========================================

  // Sol qui se fond dans la neige : plan à bords flous (avant : des boîtes à bords nets et couleur sable, qui se voyaient comme un rectangle)
  function softGround(w, d, x, z, color, opacity, feather, y) {
    const tex = canvasTex(128, 128, function (g, tw, th) {
      const im = g.createImageData(tw, th), f = Math.max(0.05, feather);
      for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) {
        const u = Math.min(i, tw - 1 - i) / (tw * f), v = Math.min(j, th - 1 - j) / (th * f);
        const a = Math.min(1, u) * Math.min(1, v);                       // 0 au bord, 1 au centre
        const k = a * a * (3 - 2 * a) * (0.88 + 0.12 * Math.sin(i * 0.9 + j * 1.3));
        const q = (j * tw + i) * 4;
        im.data[q] = im.data[q + 1] = im.data[q + 2] = 255;
        im.data[q + 3] = Math.round(255 * Math.max(0, Math.min(1, k)));
      }
      g.putImageData(im, 0, 0);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({
      color: color, map: tex, transparent: true, opacity: opacity, roughness: 1, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.renderOrder = 1;
    h.add(m);
    return m;
  }
  softGround(2.3, 4.8, 0, FZ + 4.6, 0x585c5e, 0.9, 0.22, 0.03);     // allée déneigée jusqu'au porche
  softGround(11.5, 7.0, 0, FZ + 5.5, 0x777a7b, 0.85, 0.3, 0.025);   // aire de retournement au bout de la route

  // Clôture basse de chaque côté de l'allée
  const fenceZ = FZ + 3.1;
  [[-9, -1.2], [1.2, 9]].forEach(function (run) {
    const len = run[1] - run[0], cx = (run[0] + run[1]) / 2;
    const n = Math.max(2, Math.round(len / 1.6));
    for (let i = 0; i <= n; i++) {
      addBox(0.09, 1.0, 0.09, mWood, run[0] + i * len / n, 0.5, fenceZ);
    }
    addBox(len, 0.06, 0.05, mWood, cx, 0.38, fenceZ);
    addBox(len, 0.06, 0.05, mWood, cx, 0.84, fenceZ);
    addBox(len, 0.06, 0.1, mSnow, cx, 0.9, fenceZ);
  });

  // Pile de bois contre le mur droit (bûches couchées, axe en x)
  const logGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.9, 7);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 7; c++) {
      const log = new THREE.Mesh(logGeo, mWood);
      log.rotation.z = Math.PI / 2;
      log.position.set(W / 2 + 0.55, 0.12 + r * 0.19, -3.4 + c * 0.2 + (r % 2) * 0.1);
      h.add(log);
    }
  }
  addBox(0.7, 0.07, 1.6, mSnow, W / 2 + 0.3, 0.9, -2.8);

  // Neige accumulée contre les murs
  const lumpGeo = new THREE.SphereGeometry(1, 8, 5);
  // (les congères restent à l'extérieur : le centre est à 1,5 m du mur et la plus grosse fait 0,9 m de rayon)
  for (let i = 0; i < 26; i++) {
    const t = i / 26 * Math.PI * 2;
    const rx = (W / 2 + 1.5), rz = (D / 2 + 1.5);
    const px = Math.cos(t) * rx + (rnd() - 0.5) * 0.5;
    const pz = Math.sin(t) * rz + (rnd() - 0.5) * 0.5;
    if (pz > FZ - 0.2 && Math.abs(px) < 3.2) continue;   // pas devant le porche
    const hh = 0.22 + rnd() * 0.25;
    const lump = new THREE.Mesh(lumpGeo, mSnow);
    lump.scale.set(0.5 + rnd() * 0.4, hh, 0.5 + rnd() * 0.4);
    lump.position.set(px, hh * 0.3 - 0.04, pz);
    h.add(lump);
  }

  // Fumée de cheminée (seulement quand le feu est allumé)
  const smoke = [];
  for (let i = 0; i < 8; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: puffTex, color: 0xb8bec4, transparent: true, opacity: 0, depthWrite: false
    }));
    sp.raycast = function () { };
    h.add(sp);
    smoke.push(sp);
  }
  const chimneyY = chTop + 0.3;

  // Barrière du porche : on monte par les marches seulement
  solid(0.95, 1.95, FZ + 0.1, FZ + 2.45);
  solid(-1.95, -0.95, FZ + 0.1, FZ + 2.45);
  const pile = { x0: W / 2 + 0.1, x1: W / 2 + 0.9, z0: -3.5, z1: -1.8 };
  solid(pile.x0, pile.x1, pile.z0, pile.z1);
  WALL_RECTS.push(pile);
  WALL_RECTS.push({ x0: 0.95, x1: 1.95, z0: FZ + 0.1, z1: FZ + 2.45 });
  WALL_RECTS.push({ x0: -1.95, x1: -0.95, z0: FZ + 0.1, z1: FZ + 2.45 });

  // ==========================================
  // OBJETS UTILISABLES (bouton d'action partagé + clic)
  // ==========================================
  // item = { rooms: [zones où l'on peut s'en servir], x, z (repère h), range, label(), fn() }

  const ITEMS = {};
  function addItem(id, o) { o.id = id; ITEMS[id] = o; return o; }
  const pjFx = { hover: false, update: null };      // le carnet du joueur dans le tiroir d'Evelyn : survol (souris) + lueur, remplis plus bas

  // Sièges : on s'assoit en cliquant dessus (zone de clic invisible autour du meuble)
  const SITS = {};
  let sitHook = null;
  function addSit(id, o) {
    o.id = id;
    SITS[id] = o;
    const hit = new THREE.Mesh(new THREE.BoxGeometry(o.hit.w, o.hit.h, o.hit.d), new THREE.MeshBasicMaterial());
    hit.visible = false;
    hit.position.set(o.hit.x, F + o.hit.h / 2, o.hit.z);
    hit.userData.use = 'sit:' + id;
    h.add(hit);
    addItem('sit:' + id, {
      rooms: o.rooms, x: o.x, z: o.z, range: 1.9,
      enabled: function () { const e = evState(); return (!o.enabled || o.enabled()) && !(e && e.seatId === id && evelynHome()); },
      label: function () { return 'SIT'; },
      fn: function () { if (sitHook) sitHook(id); }
    });
  }

  // Portes de placard, tiroirs : t va de 0 (fermé) à 1 (ouvert), apply(e) pose les pièces
  const openables = [];
  function addOpenable(id, o) {
    const op = { id: id, t: 0, goal: 0, apply: o.apply };
    openables.push(op);
    addItem(id, {
      rooms: o.rooms, x: o.x, z: o.z, range: o.range || 2.2,
      label: function () { return op.goal ? 'CLOSE' : 'OPEN'; },
      fn: function () { op.goal = op.goal ? 0 : 1; }
    });
    if (savedDoors()[id] === 1) { op.goal = 1; op.t = 1; try { o.apply(1); } catch (e) { } }   // le jeu se souvient : ouvert la dernière fois
    op.saveGoal = op.goal;
    return op;
  }

  // ==========================================
  // PORTES : battant pivotant, on voit à travers en direct, collision seulement quand elle est fermée
  // ==========================================

  const doors = {};
  function makeDoor(id, o) {
    const hingeX = o.hinge === 'min' ? o.cx - o.w / 2 + 0.02 : o.cx + o.w / 2 - 0.02;
    const freeSign = o.hinge === 'min' ? 1 : -1;
    const lw = o.w - 0.04, lh = o.hh - 0.03;
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, F + o.hh / 2, o.zc);
    pivot.userData.use = id;
    h.add(pivot);

    const leaf = new THREE.Mesh(new THREE.BoxGeometry(lw, lh, 0.06), [mEdge, mEdge, mEdge, mEdge, o.mPlus, o.mMinus]);
    leaf.position.set(freeSign * lw / 2, 0, 0);
    pivot.add(leaf);
    [1, -1].forEach(function (side) {
      [0.45, -0.45].forEach(function (py) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(lw * 0.68, 0.8, 0.02), side > 0 ? o.pPlus : o.pMinus);
        p.position.set(freeSign * lw / 2, py, side * 0.035);
        pivot.add(p);
      });
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), mBrass);
      knob.position.set(freeSign * (lw - 0.12), -0.08, side * 0.085);
      pivot.add(knob);
    });
    // zone de clic un peu plus large que la porte (plus facile à viser, surtout au doigt)
    const hit = new THREE.Mesh(new THREE.BoxGeometry(o.w, lh, 0.4), new THREE.MeshBasicMaterial());
    hit.visible = false;
    hit.position.set(o.cx - hingeX, 0, 0);
    pivot.add(hit);

    const d = { id: id, pivot: pivot, openT: 0, goal: 0, s: -o.dir * freeSign, cx: o.cx, zc: o.zc };
    d.rect = solid(o.cx - o.w / 2, o.cx + o.w / 2, o.zc - 0.06, o.zc + 0.06, function () { return d.openT < 0.35; });
    doors[id] = d;
    if (savedDoors()[id] === 1) { d.goal = 1; d.openT = 1; }       // le jeu se souvient : la porte était ouverte
    d.saveGoal = d.goal;
    addItem(id, {
      rooms: o.rooms, x: o.cx, z: o.zc, range: o.range || 2.4,
      label: function () { return d.goal ? 'CLOSE' : 'OPEN'; },
      fn: function () {
        if (!d.goal && ((id === 'door:bedroom' && bedroomLocked()) || (id === 'door:front' && frontLocked()))) { if (opts.weather) opts.weather.toast('The door is locked.', 2500); try { lockedHook(id); } catch (e) { /* rien */ } return; }
        d.goal = d.goal ? 0 : 1;
      }
    });
    return d;
  }

  makeDoor('door:front', { zc: ZF, cx: 0, w: 1.1, hh: FRONT_H, hinge: 'min', dir: -1, range: 3.4, rooms: ['outside', 'waiting'],
    mPlus: mDoor, mMinus: woodMat('waiting'), pPlus: mWood, pMinus: rm('waiting', 0x5a3d28, { r: 0.7 }) });

  if (NEAR) {
    makeDoor('door:p1', { zc: Z_P1, cx: 0, w: 1.0, hh: DOOR_H, hinge: 'min', dir: 1, rooms: ['waiting', 'corridor'],
      mPlus: woodMat('waiting'), mMinus: woodMat('corridor'), pPlus: rm('waiting', 0x5a3d28, { r: 0.7 }), pMinus: rm('corridor', 0x5a3d28, { r: 0.7 }) });
    makeDoor('door:session', { zc: Z_P2, cx: -2.8, w: 1.0, hh: DOOR_H, hinge: 'min', dir: -1, rooms: ['corridor', 'session'],
      mPlus: woodMat('corridor'), mMinus: woodMat('session'), pPlus: rm('corridor', 0x5a3d28, { r: 0.7 }), pMinus: rm('session', 0x5a3d28, { r: 0.7 }) });
    makeDoor('door:bedroom', { zc: Z_P2, cx: 3.2, w: 1.0, hh: DOOR_H, hinge: 'max', dir: -1, rooms: ['corridor', 'bedroom'],
      mPlus: woodMat('corridor'), mMinus: woodMat('bedroom'), pPlus: rm('corridor', 0x5a3d28, { r: 0.7 }), pMinus: rm('bedroom', 0x5a3d28, { r: 0.7 }) });
  }

  // ==========================================
  // INTÉRIEUR (maison complète seulement)
  // ==========================================

  const lampBulbs = [];            // { mat, room }
  const lampGlows = [];            // { sp, room, base }
  const slots = [];                // les 20 livres lisibles : { mesh, data, glow, base, pages }
  const switches = {};
  const flames = [];
  let fireLight = null, followLight = null;
  let evPhone = null, evAvatar = null, mixer = null, avatar = null, avatarFailed = false, avatarError = '';
  let loadBooksFn = null;
  const extras = [];                // petites mises à jour à chaque image (horloge...)
  let ringBell = function () { };   // sonnette (définie avec l'intérieur)
  let evBellHook = null;            // appelé quand quelqu'un sonne : Evelyn l'entend (définie avec elle)
  let evState = function () { return null; };   // état d'Evelyn (EV), branché plus bas
  let bookInfo = function () { return []; };    // livres chargés de l'étagère (branché avec l'étagère)
  let bedSleep = null;              // le lit d'Evelyn, dormable (makeSleepable, en haut du fichier)
  let bedLyAt = null;               // règle où le joueur s'allonge dans le lit (dx en repère de la maison)
  const ST = { on: false, s: '', t: 0, reason: '', nag: 0, nextNag: 4, shared: false, hint: false, morning: false };   // la nuit de tempête chez Evelyn
  const STORM_SLEEP_DX = -0.42;     // RÉGLAGE : où Evelyn se couche dans le lit (x, repère de la maison) ; toi tu prends l'autre moitié
  let stormDawnFn = null;           // posé plus bas (autre bloc) : le réveil dans le lit appelle la fin de la nuit
  let lastL = null;                 // dernière position du joueur (collisions)
  let bedroomLocked = function () { return false; };
  let lockedHook = function () { };               // branché plus bas : elle réagit quand tu essaies d'ouvrir sa chambre
  let frontLocked = function () { return false; };   // branché plus bas, avec l'accueil
  let lastTick = 0;                 // dernière image de la maison (la tempête ne démarre que si la neige est le monde actif)
  let pitouQuit = null;             // ferme le mini-jeu de Pitou s'il est ouvert
  const LAMP_IDS = ['lampHall', 'lampDesk', 'lampSide', 'lampBed'];
  const LAMP_ROOM = { lampHall: 'waiting', lampDesk: 'session', lampSide: 'session', lampBed: 'bedroom' };
  const lampK = {};                 // lueur de chaque lampe de table (0..1)
  LAMP_IDS.forEach(function (id) { lampK[id] = getLights()[id] ? 1 : 0; });
  function lampBonus(room) { let t = 0; LAMP_IDS.forEach(function (id) { if (LAMP_ROOM[id] === room) t += lampK[id] * 0.06; }); return t; }
  function lampLevel(e) { return e.id ? lampK[e.id] : K[e.room]; }

  function loadInto(mat, urls) {
    let i = 0;
    (function next() {
      if (i >= urls.length) return;
      new THREE.TextureLoader().load(urls[i++], function (tex) {
        srgb(tex); mat.map = tex; mat.emissiveMap = tex; mat.needsUpdate = true;
      }, undefined, next);
    })();
  }

  // Tableaux d'Evelyn : peints à la volée. Si images/evelynpic1.jpg ... evelynpic5.jpg existent, ce sont elles qui s'affichent.
  //   evelynpic1 = le tableau de la chambre (paysage), evelynpic2..5 = les cadres du couloir (portrait)
  const PIC_BASE = 'images/evelynpic';
  function artTex(kind) {
    const land = kind === 1;
    const c = cv(land ? 320 : 220, land ? 220 : 290), x = c.getContext('2d'), W2 = c.width, H2 = c.height;
    if (kind === 1) {                                                // crépuscule sur la neige
      const sky = x.createLinearGradient(0, 0, 0, 130);
      sky.addColorStop(0, '#1b2a4a'); sky.addColorStop(0.7, '#6a5a7a'); sky.addColorStop(1, '#e0a070');
      x.fillStyle = sky; x.fillRect(0, 0, 320, 220);
      x.fillStyle = '#f2e8c8'; x.beginPath(); x.arc(250, 48, 16, 0, 7); x.fill();
      x.fillStyle = 'rgba(40,50,80,0.9)';
      x.beginPath(); x.moveTo(0, 130); x.lineTo(70, 90); x.lineTo(130, 125); x.lineTo(200, 80); x.lineTo(320, 130); x.lineTo(320, 140); x.lineTo(0, 140); x.fill();
      x.fillStyle = '#dfe6ee'; x.fillRect(0, 135, 320, 85);
      for (let i = 0; i < 14; i++) {
        const px = 10 + i * 24 + rnd() * 10, py = 150 + rnd() * 50, s2 = 18 + rnd() * 22;
        x.fillStyle = '#0e1a22';
        x.beginPath(); x.moveTo(px, py - s2 * 2.2); x.lineTo(px - s2 * 0.7, py); x.lineTo(px + s2 * 0.7, py); x.fill();
      }
      x.fillStyle = '#2a1c14'; x.fillRect(120, 150, 60, 38);
      x.beginPath(); x.moveTo(114, 150); x.lineTo(150, 126); x.lineTo(186, 150); x.fill();
      x.fillStyle = '#ffc060'; x.fillRect(132, 160, 14, 14); x.fillRect(156, 160, 14, 14);
    } else if (kind === 2) {                                         // aplats abstraits
      x.fillStyle = '#e9dcc0'; x.fillRect(0, 0, W2, H2);
      const cols = ['#b5523b', '#2f4b6e', '#d6a84a', '#4e7a64'];
      for (let i = 0; i < 4; i++) { x.fillStyle = cols[i]; x.fillRect(20 + i * 12, 30 + i * 52, 120 + (i % 2) * 40, 44); }
      x.fillStyle = '#1c1a18'; x.beginPath(); x.arc(150, 80, 34, 0, 7); x.fill();
      x.strokeStyle = '#1c1a18'; x.lineWidth = 4; x.beginPath(); x.moveTo(30, 250); x.lineTo(190, 190); x.stroke();
    } else if (kind === 3) {                                         // phare dans la brume
      const sky = x.createLinearGradient(0, 0, 0, H2); sky.addColorStop(0, '#9fb0b8'); sky.addColorStop(1, '#4a5c68');
      x.fillStyle = sky; x.fillRect(0, 0, W2, H2);
      x.fillStyle = '#2c3a44'; x.fillRect(0, 210, W2, 80);
      x.fillStyle = '#e9e4da'; x.beginPath(); x.moveTo(95, 210); x.lineTo(125, 210); x.lineTo(118, 80); x.lineTo(102, 80); x.fill();
      x.fillStyle = '#b5523b'; x.fillRect(100, 120, 20, 14); x.fillRect(98, 165, 24, 14);
      x.fillStyle = '#2a2a2a'; x.fillRect(98, 66, 24, 14);
      x.fillStyle = 'rgba(255,230,150,0.55)'; x.beginPath(); x.moveTo(110, 73); x.lineTo(220, 40); x.lineTo(220, 110); x.fill();
    } else if (kind === 4) {                                         // lune sur l'eau
      const sky = x.createLinearGradient(0, 0, 0, H2); sky.addColorStop(0, '#0f1a30'); sky.addColorStop(0.6, '#2a3a5a'); sky.addColorStop(1, '#101a28');
      x.fillStyle = sky; x.fillRect(0, 0, W2, H2);
      x.fillStyle = '#f0ead0'; x.beginPath(); x.arc(110, 90, 30, 0, 7); x.fill();
      for (let i = 0; i < 12; i++) { x.fillStyle = 'rgba(240,234,208,' + (0.5 - i * 0.04) + ')'; x.fillRect(110 - 26 + i * 2, 170 + i * 9, 52 - i * 4, 3); }
      x.fillStyle = '#05080e'; x.beginPath(); x.moveTo(0, 168); x.lineTo(60, 150); x.lineTo(120, 168); x.lineTo(220, 156); x.lineTo(220, 290); x.lineTo(0, 290); x.fill();
      x.fillStyle = 'rgba(160,190,230,0.25)'; for (let i = 0; i < 16; i++) x.fillRect(rnd() * 200, 180 + rnd() * 100, 20 + rnd() * 40, 2);
    } else {                                                         // vase et fleurs
      x.fillStyle = '#d9c9a8'; x.fillRect(0, 0, W2, H2);
      x.fillStyle = '#8a6a48'; x.fillRect(0, 215, W2, 75);
      x.fillStyle = '#3f6a7a'; x.beginPath(); x.moveTo(85, 250); x.lineTo(135, 250); x.lineTo(145, 190); x.lineTo(75, 190); x.fill();
      x.strokeStyle = '#3a5a34'; x.lineWidth = 3;
      for (let i = 0; i < 7; i++) { const ex = 70 + i * 13, ey = 60 + (i % 3) * 22; x.beginPath(); x.moveTo(110, 192); x.lineTo(ex, ey); x.stroke();
        x.fillStyle = ['#c9503c', '#e8c24a', '#d889a8'][i % 3]; x.beginPath(); x.arc(ex, ey, 15, 0, 7); x.fill(); }
    }
    return srgb(new THREE.CanvasTexture(c));
  }
  // Les tableaux sont DÉJÀ peints (artTex). Un fichier images/evelynpicN.jpg|png|webp ne remplace la peinture que s'il existe vraiment.
  function loadPic(mat, n) {
    manifestFiles().then(function (set) {
      if (!set) return;                                            // manifest illisible : on garde la peinture, rien n'est demandé
      const urls = ['.jpg', '.png', '.webp'].map(function (e) { return PIC_BASE + n + e; }).filter(function (u) { return set.has(u); });
      if (urls.length) loadInto(mat, urls);
    });
  }

  function noticeTex() {
    const c = cv(400, 200), x = c.getContext('2d');
    x.fillStyle = '#efe6d2'; x.fillRect(0, 0, 400, 200);
    x.strokeStyle = '#9a7a44'; x.lineWidth = 8; x.strokeRect(8, 8, 384, 184);
    x.strokeStyle = '#9a7a44'; x.lineWidth = 2; x.strokeRect(20, 20, 360, 160);
    x.fillStyle = '#3a2a1c'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = 'bold 27px serif';
    x.fillText('EVELYN, THE THERAPIST,', 200, 62);
    x.fillText('WILL WELCOME YOU SOON.', 200, 98);
    x.font = 'italic 24px serif'; x.fillStyle = '#6a5236';
    x.fillText('Please wait.', 200, 146);
    return srgb(new THREE.CanvasTexture(c));
  }

  function lampMat() { return new THREE.MeshBasicMaterial({ color: 0x3a3228 }); }
  function ceilingLamp(room, x, z) {
    addCyl(0.2, 0.2, 0.05, 14, rm(room, 0xe8e0d0, { r: 0.8 }), x, CEIL - 0.045, z);
    const m = lampMat();
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), m);
    b.position.set(x, CEIL - 0.15, z);
    h.add(b);
    lampBulbs.push({ mat: m, room: room });
    const sp = glowSprite(x, CEIL - 0.25, z, 0xffd9a0, 1.8, 0);
    lampGlows.push({ sp: sp, room: room, base: 0.38 });
  }
  // id (facultatif) : lampe de table qui a son PROPRE interrupteur (clic sur la lampe) ; sans id elle suit l'interrupteur de la pièce
  function lampShade(room, x, y, z, rTop, rBot, hh, glow, id) {
    const m = lampMat();
    const s = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, hh, 12, 1, true), m);
    m.side = THREE.DoubleSide;
    s.position.set(x, y, z);
    h.add(s);
    lampBulbs.push({ mat: m, room: room, id: id });
    if (glow) lampGlows.push({ sp: glowSprite(x, y, z, 0xffd9a0, glow, 0), room: room, base: 0.3, id: id });
    if (id) {
      const hit = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.5), new THREE.MeshBasicMaterial());
      hit.visible = false;
      hit.position.set(x, y - 0.2, z);
      hit.userData.use = 'lamp:' + id;
      h.add(hit);
      addItem('lamp:' + id, {
        rooms: [room], x: x, z: z, range: 2.2,
        label: function () { return getLights()[id] ? 'LAMP OFF' : 'LAMP ON'; },
        fn: function () { setLight(id, !getLights()[id], 'player'); }
      });
    }
  }

  function rug(room, x, z, w, d, color) { addBox(w, 0.02, d, rm(room, color, { r: 1 }), x, F + 0.03, z); }

  function armchair(room, x, z, yaw, mat) {
    const fb = furn(x, z, yaw), leg = rm(room, 0x1c1410, { r: 0.9 });
    [[-0.3, -0.26], [0.3, -0.26], [-0.3, 0.26], [0.3, 0.26]].forEach(function (p) { fb(0.06, 0.2, 0.06, leg, p[0], F + 0.1, p[1]); });
    fb(0.72, 0.2, 0.66, mat, 0, F + 0.3, 0);                          // caisse
    fb.r(0.5, 0.16, 0.56, 0.07, mat, 0, F + 0.48, 0.04);               // coussin d'assise
    fb.r(0.62, 0.62, 0.2, 0.09, mat, 0, F + 0.8, -0.27);               // dossier
    fb.r(0.16, 0.34, 0.66, 0.07, mat, -0.36, F + 0.55, 0);             // accoudoirs
    fb.r(0.16, 0.34, 0.66, 0.07, mat, 0.36, F + 0.55, 0);
  }

  // Plinthes, sans traverser les portes. gaps = [[a, b], ...] le long du mur
  function baseboard(room, axis, line, dirIn, a, b, gaps) {
    const m = rm(room, 0x4a362a, { r: 0.8 });
    const WAIN = { waiting: 0x5a3a28, corridor: 0x4a2f24, session: 0x2a1c14, bedroom: 0x3a2a22 };
    const wp = rm(room, WAIN[room], { r: 0.7 }), rail = rm(room, 0x6b4a32, { r: 0.6 });   // lambris bas + moulure
    let cur = a;
    (gaps || []).slice().sort(function (p, q) { return p[0] - q[0]; }).concat([[b, b]]).forEach(function (gp) {
      if (gp[0] - cur > 0.05) {
        const mid = (cur + gp[0]) / 2, len = gp[0] - cur;
        if (axis === 'x') {
          addBox(len, 0.12, 0.03, m, mid, F + 0.07, line + dirIn * 0.015);
          addBox(len, 0.9, 0.026, wp, mid, F + 0.5, line + dirIn * 0.013);
          addBox(len, 0.06, 0.05, rail, mid, F + 0.97, line + dirIn * 0.025);
          for (let st = cur + 0.35; st < gp[0] - 0.2; st += 0.7) addBox(0.04, 0.78, 0.034, rail, st, F + 0.5, line + dirIn * 0.017);
        } else {
          addBox(0.03, 0.12, len, m, line + dirIn * 0.015, F + 0.07, mid);
          addBox(0.026, 0.9, len, wp, line + dirIn * 0.013, F + 0.5, mid);
          addBox(0.05, 0.06, len, rail, line + dirIn * 0.025, F + 0.97, mid);
          for (let st = cur + 0.35; st < gp[0] - 0.2; st += 0.7) addBox(0.034, 0.78, 0.04, rail, line + dirIn * 0.017, F + 0.5, st);
        }
      }
      cur = gp[1];
    });
  }

  // Interrupteur : plaque + bascule (clic ou bouton). normal = -1 ou +1 selon le côté de la pièce
  function addSwitch(room, x, wallZ, normalZ) {
    const grp = new THREE.Group();
    grp.position.set(x, F + 1.3, wallZ + normalZ * 0.012);
    grp.rotation.y = normalZ > 0 ? 0 : Math.PI;
    grp.userData.use = 'light:' + room;
    h.add(grp);
    grp.add(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.13, 0.02), new THREE.MeshStandardMaterial({ color: 0xe8e0cc, roughness: 0.6 })));
    const rocker = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.07, 0.02), new THREE.MeshStandardMaterial({ color: 0xb8ad94, roughness: 0.6 }));
    rocker.position.z = 0.012;
    grp.add(rocker);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.2), new THREE.MeshBasicMaterial());
    hit.visible = false;
    hit.position.z = 0.06;
    grp.add(hit);
    switches[room] = rocker;
    rocker.rotation.x = getLights()[room] ? 0.4 : -0.4;
    addItem('light:' + room, {
      rooms: [room], x: x, z: wallZ, range: 1.9,
      label: function () { return getLights()[room] ? 'SWITCH OFF' : 'SWITCH ON'; },
      fn: function () { setLight(room, !getLights()[room], 'player'); }
    });
  }

  if (NEAR) {

    // ── sols, plafonds, plinthes ──
    const floorMats = {
      waiting: rm('waiting', 0x9a7a58, { r: 0.8, map: plankTex, tile: [1, 1], mapId: 'p' }),
      corridor: rm('corridor', 0x6a5444, { r: 0.8, map: plankTex, tile: [1, 1], mapId: 'p' }),
      session: rm('session', 0x8a6644, { r: 0.8, map: plankTex, tile: [1, 1], mapId: 'p' }),
      bedroom: rm('bedroom', 0xa88a68, { r: 0.8, map: plankTex, tile: [1, 1], mapId: 'p' })
    };
    ROOM_IDS.forEach(function (id) {
      const r = ROOMS[id], cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, w = r.x1 - r.x0, d = r.z1 - r.z0;
      addBox(w, 0.02, d, [mCap, mCap, floorMats[id], mCap, mCap, mCap], cx, F + 0.01, cz);
      addBox(w, 0.08, d, [mCap, mCap, mCap, rm(id, 0xe0d6c2, { r: 1 }), mCap, mCap], cx, CEIL + 0.02, cz);   // dessous à 2 cm sous le haut des murs
    });
    baseboard('waiting', 'x', IZ1, -1, IX0, IX1, [[-0.55, 0.55]]);
    baseboard('waiting', 'x', Z_P1 + PT / 2, 1, IX0, IX1, [[-0.5, 0.5]]);
    baseboard('waiting', 'z', IX0, 1, Z_P1 + PT / 2, IZ1);
    baseboard('waiting', 'z', IX1, -1, Z_P1 + PT / 2, IZ1);
    baseboard('corridor', 'x', Z_P1 - PT / 2, -1, IX0, IX1, [[-0.5, 0.5]]);
    baseboard('corridor', 'x', Z_P2 + PT / 2, 1, IX0, IX1, [[-3.3, -2.3], [2.7, 3.7]]);
    baseboard('corridor', 'z', IX0, 1, Z_P2 + PT / 2, Z_P1 - PT / 2);
    baseboard('corridor', 'z', IX1, -1, Z_P2 + PT / 2, Z_P1 - PT / 2);
    baseboard('session', 'x', IZ0, 1, IX0, X_P3 - PT / 2, [[FIRE.x - 0.55, FIRE.x + 0.55]]);
    baseboard('session', 'x', Z_P2 - PT / 2, -1, IX0, X_P3 - PT / 2, [[-3.3, -2.3]]);
    baseboard('session', 'z', X_P3 - PT / 2, -1, IZ0, Z_P2 - PT / 2);
    baseboard('bedroom', 'x', IZ0, 1, X_P3 + PT / 2, IX1);
    baseboard('bedroom', 'x', Z_P2 - PT / 2, -1, X_P3 + PT / 2, IX1, [[2.7, 3.7]]);
    baseboard('bedroom', 'z', X_P3 + PT / 2, 1, IZ0, Z_P2 - PT / 2);
    baseboard('bedroom', 'z', IX1, -1, IZ0, Z_P2 - PT / 2);

    // ── plafonniers + interrupteurs ──
    ceilingLamp('waiting', -3.0, 3.0); ceilingLamp('waiting', 3.0, 3.0);
    ceilingLamp('corridor', -3.5, 0.4); ceilingLamp('corridor', 0, 0.4); ceilingLamp('corridor', 3.5, 0.4);
    ceilingLamp('session', -2.6, -2.7);
    ceilingLamp('bedroom', 3.1, -2.7);
    addSwitch('waiting', 1.3, IZ1, -1);
    addSwitch('corridor', 0.95, Z_P1 - PT / 2, -1);
    addSwitch('session', -1.9, Z_P2 - PT / 2, -1);
    addSwitch('bedroom', 4.2, Z_P2 - PT / 2, -1);

    // Zone de clic invisible pour un papier / magazine posé sur un meuble : clic = lecture
    function paperItem(id, room, x, y, z, w, d, data) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d), new THREE.MeshBasicMaterial());
      m.visible = false;
      m.position.set(x, y, z);
      m.userData.use = 'paper:' + id;
      h.add(m);
      addItem('paper:' + id, {
        rooms: [room], x: x, z: z, range: 2.2,
        label: function () { return 'READ'; },
        fn: function () { if (reader) reader.open(data); }
      });
    }

    // ── sonnette, à droite de la porte d'entrée (dehors comme dedans on entend le « ding-dong ») ──
    (function () {
      const bx = 0.95, bz = D / 2;
      addBox(0.12, 0.2, 0.03, mTrim, bx, F + 1.3, bz + 0.015);
      const btnGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.02, 14);
      btnGeo.rotateX(Math.PI / 2);
      addGeo(btnGeo, mBrass, bx, F + 1.3, bz + 0.04, 0);
      const hit = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.45, 0.4), new THREE.MeshBasicMaterial());
      hit.visible = false;
      hit.position.set(bx, F + 1.3, bz + 0.1);
      hit.userData.use = 'bell';
      h.add(hit);
      let lastRing = -1e9;
      ringBell = function (who) {
        const now = performance.now();
        if (now - lastRing < 1500) return false;
        lastRing = now;
        bellSound(1);
        try { if (evBellHook) evBellHook(who || 'player'); } catch (e) { }
        if (!DREAM) try { window.dispatchEvent(new CustomEvent('badtherapist:doorbell', { detail: { by: who || 'player', at: Date.now() } })); } catch (e) { }
        return true;
      };
      addItem('bell', {
        rooms: ['outside', 'waiting'], x: bx, z: bz + 0.5, range: 2.6,
        label: function () { return 'RING'; },
        fn: function () { ringBell('player'); }
      });
    })();

    // ═════════ SALLE D'ATTENTE ═════════
    const sofaM = rm('waiting', 0x4b5a5e, { r: 0.95 }), sofaC = rm('waiting', 0x5f7176, { r: 0.95 }), leatherW = rm('waiting', 0x6a3f2c, { r: 0.7 });
    const woodW = rm('waiting', 0x6a4a30, { r: 0.7 }), woodDarkW = rm('waiting', 0x1c1410, { r: 0.9 });
    rug('waiting', -3.8, 2.7, 2.8, 1.9, 0x6a3a3a);
    (function () {                                                    // canapé contre le mur gauche, face à +x
      const fb = furn(-5.15, 2.7, Math.PI / 2);
      fb(2.2, 0.12, 0.84, woodDarkW, 0, F + 0.06, 0);
      fb(2.2, 0.26, 0.84, sofaM, 0, F + 0.25, 0);
      fb.r(1.0, 0.2, 0.7, 0.07, sofaC, -0.5, F + 0.46, 0.06);
      fb.r(1.0, 0.2, 0.7, 0.07, sofaC, 0.5, F + 0.46, 0.06);
      fb.r(1.0, 0.5, 0.2, 0.09, sofaM, -0.5, F + 0.78, -0.32);
      fb.r(1.0, 0.5, 0.2, 0.09, sofaM, 0.5, F + 0.78, -0.32);
      fb.r(0.2, 0.36, 0.84, 0.08, sofaM, -1.1, F + 0.5, 0);
      fb.r(0.2, 0.36, 0.84, 0.08, sofaM, 1.1, F + 0.5, 0);
      solid(-5.6, -4.7, 1.6, 3.8);
    })();
    addSit('sofaA', { x: -5.0, z: 2.2, dir: [1, 0], eye: 1.05, rooms: ['waiting'], stand: { x: 0.95, z: 0 }, hit: { w: 1.0, h: 1.0, d: 1.05, x: -5.15, z: 2.2 } });
    addSit('sofaB', { x: -5.0, z: 3.2, dir: [1, 0], eye: 1.05, rooms: ['waiting'], stand: { x: 0.95, z: 0 }, hit: { w: 1.0, h: 1.0, d: 1.05, x: -5.15, z: 3.2 } });
    armchair('waiting', 5.1, 3.0, -Math.PI / 2, leatherW);
    solid(4.7, 5.5, 2.6, 3.4);
    addSit('wArm', { x: 5.1, z: 3.0, dir: [-1, 0], eye: 1.05, rooms: ['waiting'], stand: { x: -0.95, z: 0 }, hit: { w: 0.9, h: 1.1, d: 0.9, x: 5.1, z: 3.0 } });
    (function () {                                                    // table basse + magazines
      const fb = furn(-3.8, 2.7, 0);
      fb.r(1.1, 0.06, 0.6, 0.02, woodW, 0, F + 0.43, 0);
      [[-0.5, -0.25], [0.5, -0.25], [-0.5, 0.25], [0.5, 0.25]].forEach(function (p) { fb(0.05, 0.4, 0.05, woodW, p[0], F + 0.2, p[1]); });
      fb(0.3, 0.02, 0.22, rm('waiting', 0xb44a3a, { r: 0.9 }), -0.2, F + 0.465, 0.05);
      fb(0.28, 0.02, 0.2, rm('waiting', 0x3a5a8a, { r: 0.9 }), 0.25, F + 0.465, -0.05);
      solid(-4.4, -3.2, 2.35, 3.05);
      paperItem('mag1', 'waiting', -4.0, F + 0.5, 2.75, 0.4, 0.3, PAPERS.mag1);      // magazines lisibles
      paperItem('mag2', 'waiting', -3.55, F + 0.5, 2.65, 0.4, 0.3, PAPERS.mag2);
    })();
    (function () {                                                    // plante
      addCyl(0.2, 0.15, 0.4, 12, rm('waiting', 0x7a4a34, { r: 0.9 }), -5.2, F + 0.2, 4.3);
      addSphere(0.42, rm('waiting', 0x2f5a34, { r: 1 }), -5.2, F + 0.85, 4.3, 1, 1.2, 1, 14);
      addSphere(0.28, rm('waiting', 0x3a6a3c, { r: 1 }), -5.0, F + 1.2, 4.35, 1, 1, 1, 14);
      solid(-5.5, -4.9, 4.0, 4.6);
    })();
    (function () {                                                    // petite console + lampe, à droite de la porte d'entrée
      addBox(0.9, 0.05, 0.36, woodW, 2.6, F + 0.8, 4.5);
      addBox(0.05, 0.78, 0.32, woodW, 2.2, F + 0.4, 4.5); addBox(0.05, 0.78, 0.32, woodW, 3.0, F + 0.4, 4.5);
      lampShade('waiting', 2.6, F + 1.1, 4.5, 0.1, 0.17, 0.22, 1.4, 'lampHall');
      addBox(0.05, 0.2, 0.05, woodDarkW, 2.6, F + 0.92, 4.5);
      solid(2.1, 3.1, 4.3, 4.7);
    })();
    (function () {                                                    // pancarte d'accueil + horloge, côté cloison
      const pm = paintMat('waiting', noticeTex());
      const poster = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.55), pm);
      poster.position.set(-2.3, F + 1.8, Z_P1 + PT / 2 + 0.012);
      h.add(poster);
      const gold = rm('waiting', 0x9a7a44, { r: 0.5 });
      addBox(1.18, 0.04, 0.03, gold, -2.3, F + 2.1, Z_P1 + PT / 2 + 0.014); addBox(1.18, 0.04, 0.03, gold, -2.3, F + 1.5, Z_P1 + PT / 2 + 0.014);
      addBox(0.04, 0.64, 0.03, gold, -2.3 - 0.57, F + 1.8, Z_P1 + PT / 2 + 0.014); addBox(0.04, 0.64, 0.03, gold, -2.3 + 0.57, F + 1.8, Z_P1 + PT / 2 + 0.014);
      const clockGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.05, 20);
      clockGeo.rotateX(Math.PI / 2);
      addGeo(clockGeo, rm('waiting', 0xe8e0cc, { r: 0.6 }), 0, F + 2.6, Z_P1 + PT / 2 + 0.03, 0);
      // 12 repères + vraies aiguilles : elles suivent l'heure de TON appareil
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * Math.PI * 2, big = i % 3 === 0, sz = big ? 0.03 : 0.016;
        addBox(sz * 0.7, sz, 0.012, rm('waiting', 0x1a1410), Math.sin(a) * 0.18, F + 2.6 + Math.cos(a) * 0.18, Z_P1 + PT / 2 + 0.058);
      }
      const handM = rm('waiting', 0x1a1410), secM = rm('waiting', 0x8a2a22);
      function hand(len, wd, mat, zo) {
        const pv = new THREE.Group();
        pv.position.set(0, F + 2.6, Z_P1 + PT / 2 + zo);
        const bx = new THREE.Mesh(new THREE.BoxGeometry(wd, len, 0.008), mat);
        bx.position.y = len / 2 - 0.02;
        pv.add(bx);
        h.add(pv);
        return pv;
      }
      const hH = hand(0.11, 0.02, handM, 0.062), hM = hand(0.165, 0.014, handM, 0.068), hS = hand(0.17, 0.006, secM, 0.074);
      extras.push(function () {
        const d = new Date();
        const sec = d.getSeconds() + d.getMilliseconds() / 1000, min = d.getMinutes() + sec / 60, hr = (d.getHours() % 12) + min / 60;
        hH.rotation.z = -hr / 12 * Math.PI * 2;
        hM.rotation.z = -min / 60 * Math.PI * 2;
        hS.rotation.z = -Math.floor(sec) / 60 * Math.PI * 2;
      });
    })();

    // ═════════ COULOIR ═════════
    rug('corridor', 0, 0.4, 8.5, 0.8, 0x5a2a2a);
    (function () {
      const bn = rm('corridor', 0x5a4030, { r: 0.8 });
      addBox(1.3, 0.06, 0.4, bn, -4.8, F + 0.45, 1.02);
      addBox(0.05, 0.43, 0.36, bn, -5.38, F + 0.22, 1.02); addBox(0.05, 0.43, 0.36, bn, -4.22, F + 0.22, 1.02);
      solid(-5.45, -4.15, 0.82, 1.225);
      addSit('bench', { x: -4.8, z: 1.0, dir: [0, -1], eye: 1.0, rooms: ['corridor'], stand: { x: 0, z: -0.8 }, hit: { w: 1.4, h: 0.9, d: 0.6, x: -4.8, z: 1.02 } });
      addBox(1.0, 0.05, 0.35, bn, 4.9, F + 0.8, -0.25);                // console + vase
      addBox(0.05, 0.78, 0.3, bn, 4.45, F + 0.4, -0.25); addBox(0.05, 0.78, 0.3, bn, 5.35, F + 0.4, -0.25);
      addCyl(0.07, 0.05, 0.28, 10, rm('corridor', 0x7a9aa8, { r: 0.4 }), 4.9, F + 0.97, -0.25);
      solid(4.4, 5.4, -0.425, -0.07);
    })();
    // cadres du couloir : images/evelynpic2.jpg ... evelynpic5.jpg (sinon tableaux peints à la volée)
    [[-3.2, Z_P1 - PT / 2 - 0.012, 2, Math.PI], [3.2, Z_P1 - PT / 2 - 0.012, 3, Math.PI],
     [0.2, Z_P2 + PT / 2 + 0.012, 4, 0], [-4.6, Z_P2 + PT / 2 + 0.012, 5, 0]].forEach(function (f) {
      const fm = paintMat('corridor', artTex(f[2]));
      const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.8), fm);
      pic.position.set(f[0], F + 1.7, f[1]);
      pic.rotation.y = f[3];
      h.add(pic);
      const gold = rm('corridor', 0xb89040, { r: 0.5 }), dz = f[3] === 0 ? 0.012 : -0.012;
      addBox(0.7, 0.04, 0.03, gold, f[0], F + 2.12, f[1] + dz); addBox(0.7, 0.04, 0.03, gold, f[0], F + 1.28, f[1] + dz);
      addBox(0.04, 0.88, 0.03, gold, f[0] - 0.33, F + 1.7, f[1] + dz); addBox(0.04, 0.88, 0.03, gold, f[0] + 0.33, F + 1.7, f[1] + dz);
      loadPic(fm, f[2]);
    });

    // ═════════ SALLE DE SÉANCE ═════════
    const leather = rm('session', 0x3a2a22, { r: 0.7 }), woodDark = rm('session', 0x1c1410, { r: 0.9 });
    const mTable = rm('session', 0x6a4a30, { r: 0.8 }), mShelf = rm('session', 0x3d2c20, { r: 0.9 }), stone = rm('session', 0x7a746c, { r: 1 });
    rug('session', -1.2, -2.6, 3.2, 2.6, 0x5b2a2a);
    armchair('session', CHAIR.x, CHAIR.z, 0, leather);
    solid(CHAIR.x - 0.4, CHAIR.x + 0.4, CHAIR.z - 0.4, CHAIR.z + 0.4);
    addSit('evChair', {
      x: CHAIR.x, z: CHAIR.z, dir: [0, 1], eye: 1.15, rooms: ['session'], stand: { x: -1.0, z: 0.1 },
      enabled: function () { const e = evState(); return !(evelynHome() && e && e.node === 'armchair'); },        // libre quand Evelyn n'y est pas
      hit: { w: 0.8, h: 1.1, d: 0.8, x: CHAIR.x, z: CHAIR.z }
    });

    (function () {                                                    // chaise du joueur (face à -z)
      const fb = furn(SEAT.x, SEAT.z, Math.PI), mSeat = rm('session', 0x4a3322, { r: 0.8 }), cush = rm('session', 0x6a2f2f, { r: 0.9 });
      fb(0.5, 0.05, 0.48, mSeat, 0, F + 0.44, 0);
      fb.r(0.44, 0.07, 0.42, 0.03, cush, 0, F + 0.5, 0.01);
      [[-0.21, -0.2], [0.21, -0.2], [-0.21, 0.2], [0.21, 0.2]].forEach(function (p) { fb(0.05, 0.42, 0.05, woodDark, p[0], F + 0.21, p[1]); });
      [[-0.21, -0.2], [0.21, -0.2]].forEach(function (p) { fb(0.04, 0.5, 0.04, woodDark, p[0], F + 0.7, p[1] - 0.02); });   // montants du dossier
      fb(0.46, 0.06, 0.04, mSeat, 0, F + 0.93, -0.22);
      [-0.12, 0, 0.12].forEach(function (dx) { fb(0.05, 0.34, 0.025, mSeat, dx, F + 0.72, -0.22); });
      solid(SEAT.x - 0.32, SEAT.x + 0.32, SEAT.z - 0.32, SEAT.z + 0.32);
      addSit('seat', {
        x: SEAT.x, z: SEAT.z, dir: [0, -1], eye: 1.15, rooms: ['session'], stand: { x: 0.8, z: 0 }, talk: true,
        enabled: function () { return true; },                         // on peut toujours s'y asseoir ; la séance, elle, dépend d'Evelyn (EvelynTherapy)
        hit: { w: 0.7, h: 1.1, d: 0.7, x: SEAT.x, z: SEAT.z }
      });
    })();

    // bureau (la table devant Evelyn)
    addBox(TABLE.w, 0.05, TABLE.d, mTable, TABLE.x, F + 0.75, TABLE.z);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) {
      addBox(0.06, 0.73, 0.06, woodDark, TABLE.x + s[0] * (TABLE.w / 2 - 0.07), F + 0.365, TABLE.z + s[1] * (TABLE.d / 2 - 0.07));
    });
    addBox(TABLE.w - 0.14, 0.08, 0.03, mTable, TABLE.x, F + 0.68, TABLE.z - TABLE.d / 2 + 0.07);
    solid(TABLE.x - TABLE.w / 2, TABLE.x + TABLE.w / 2, TABLE.z - TABLE.d / 2, TABLE.z + TABLE.d / 2);
    addBox(0.26, 0.015, 0.34, rm('session', 0xd9cdb0, { r: 1 }), TABLE.x - 0.35, F + 0.785, TABLE.z + 0.05, 0.2);   // carnet
    paperItem('desk', 'session', TABLE.x - 0.35, F + 0.82, TABLE.z + 0.05, 0.4, 0.45, PAPERS.desk);
    addBox(0.14, 0.01, 0.012, rm('session', 0x111111, { r: 0.6 }), TABLE.x - 0.2, F + 0.797, TABLE.z + 0.05, 0.5);   // stylo
    addCyl(0.04, 0.035, 0.09, 10, rm('session', 0xcfc7b8, { r: 0.6 }), TABLE.x + 0.3, F + 0.82, TABLE.z - 0.1);       // tasse
    addBox(0.12, 0.02, 0.12, woodDark, TABLE.x - 0.7, F + 0.785, TABLE.z + 0.15);                                       // lampe de bureau
    addBox(0.02, 0.28, 0.02, woodDark, TABLE.x - 0.7, F + 0.93, TABLE.z + 0.15);
    lampShade('session', TABLE.x - 0.7, F + 1.12, TABLE.z + 0.15, 0.06, 0.12, 0.14, 1.0, 'lampDesk');

    // table d'appoint + lampe, contre la cloison
    addBox(0.5, 0.55, 0.5, mShelf, -0.05, F + 0.28, -4.35);
    addBox(0.06, 0.3, 0.06, woodDark, -0.05, F + 0.7, -4.35);
    lampShade('session', -0.05, F + 0.98, -4.35, 0.14, 0.22, 0.26, 1.6, 'lampSide');
    solid(-0.3, 0.2, -4.6, -4.1);

    // fauteuil de lecture près du feu
    armchair('session', -4.0, -2.4, 2.5, rm('session', 0x4a2e2a, { r: 0.8 }));
    solid(-4.4, -3.6, -2.8, -2.0);
    addSit('readArm', { x: -4.0, z: -2.4, dir: [Math.sin(2.5), Math.cos(2.5)], eye: 1.05, rooms: ['session'], stand: { x: 0.2, z: 0.95 }, hit: { w: 0.8, h: 1.1, d: 0.8, x: -4.0, z: -2.4 } });

    // ── étagère (mur gauche) ──
    const SH_X0 = IX0, SH_Z0 = SH.z0, SH_Z1 = SH.z1, SH_D = SH.d, ROW_H = 0.55, ROW_Y0 = F + 0.08;
    addBox(0.03, 2.34, SH_Z1 - SH_Z0, mShelf, SH_X0 + 0.02, F + 1.17, (SH_Z0 + SH_Z1) / 2);
    addBox(SH_D, 2.34, 0.04, mShelf, SH_X0 + SH_D / 2, F + 1.17, SH_Z0 + 0.02);
    addBox(SH_D, 2.34, 0.04, mShelf, SH_X0 + SH_D / 2, F + 1.17, SH_Z1 - 0.02);
    for (let r = 0; r <= 4; r++) addBox(SH_D, 0.04, SH_Z1 - SH_Z0, mShelf, SH_X0 + SH_D / 2, ROW_Y0 + r * ROW_H, (SH_Z0 + SH_Z1) / 2);
    solid(SH_X0 - 0.2, SH_X0 + SH_D, SH_Z0, SH_Z1);

    function spineTexture(color, accent) {
      const c = cv(32, 128), x = c.getContext('2d');
      x.fillStyle = color; x.fillRect(0, 0, 32, 128);
      x.fillStyle = accent;
      x.fillRect(0, 10, 32, 3); x.fillRect(0, 17, 32, 1); x.fillRect(0, 110, 32, 1); x.fillRect(0, 115, 32, 3);
      x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(0, 0, 4, 128); x.fillRect(28, 0, 4, 128);
      return srgb(new THREE.CanvasTexture(c));
    }
    const DECOR_COLS = [0x5e2323, 0x27415c, 0x39503a, 0x7a5d27, 0x4d3359, 0x5a3d30, 0x2f2f36, 0x6b4a33];
    const rs = (function (a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })(77031);
    for (let r = 0; r < 4; r++) {
      const y0 = ROW_Y0 + r * ROW_H + 0.02;
      const zStart = SH_Z0 + 0.08, zEnd = SH_Z1 - 0.08, span = zEnd - zStart;
      const targets = [0.08, 0.28, 0.48, 0.68, 0.88].map(function (f) { return zStart + span * f; });
      let z = zStart, t = 0;
      while (z < zEnd - 0.04) {
        let isSlot = false, thick, bh;
        if (t < targets.length && z >= targets[t]) { isSlot = true; thick = 0.085; bh = 0.42; }
        else { thick = 0.045 + rs() * 0.055; bh = 0.28 + rs() * 0.14; }
        if (z + thick > zEnd) break;
        const bx = SH_X0 + 0.04 + 0.11 + (isSlot ? 0.02 : 0);
        if (isSlot) {
          const col = '#3a3a3e';
          const spineMap = spineTexture(col, '#8a8a8a');
          const spine = new THREE.MeshStandardMaterial({ map: spineMap, emissiveMap: spineMap, color: new THREE.Color(ALB, ALB, ALB), roughness: 0.8 });
          const cover = new THREE.MeshStandardMaterial({ color: new THREE.Color(0x3a3a3e).multiplyScalar(ALB), roughness: 0.85 });
          const top = new THREE.MeshStandardMaterial({ color: new THREE.Color(0xd9cdb0).multiplyScalar(ALB), roughness: 1 });
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, bh, thick), [spine, cover, top, top, cover, cover]);
          mesh.position.set(bx, y0 + bh / 2, z + thick / 2);
          mesh.userData.use = 'book';
          mesh.userData.idx = r * 5 + t;
          h.add(mesh);
          slots[r * 5 + t] = { mesh: mesh, mats: [spine, cover, top], data: null, glow: 0, base: new THREE.Color(0x3a3a3e) };
          t++;
        } else {
          addBox(0.22, bh, thick, rm('session', DECOR_COLS[Math.floor(rs() * DECOR_COLS.length)], { r: 0.85 }), bx, y0 + bh / 2, z + thick / 2);
        }
        z += thick + 0.004;
      }
    }

    let booksPromise = null;
    function loadBooks() {
      if (booksPromise) return booksPromise;
      booksPromise = manifestFiles().then(function (set) {
        // ⚠ Si assets-manifest.json ne contient AUCUN livre de ce dossier (manifeste pas régénéré après un déplacement de dossier, ex. json/livredetherapeute
        // -> json/books/evelyn), on l'ignore pour les livres : sinon TOUS les livres étaient pris pour « pas encore écrits » et l'étagère restait vide.
        if (set) { let any = false; set.forEach(function (p) { if (p.indexOf(BOOK_DIR) === 0) any = true; }); if (!any) set = null; }
        const limit = set ? BOOK_COUNT : Math.min(BOOK_COUNT, BOOKS_WRITTEN);
        const jobs = [];
        for (let i = 0; i < limit; i++) {
          const name = BOOK_DIR + 'book' + (i < 9 ? '0' : '') + (i + 1) + '.json';
          if (set && !set.has(name)) { jobs.push(Promise.resolve(null)); continue; }          // livre pas encore écrit : on ne le demande pas
          jobs.push(fetch(name).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }));
        }
        return Promise.all(jobs);
      }).then(function (list) {
        list.forEach(function (d, i) {
          const s = slots[i];
          if (!s || !d || !Array.isArray(d.pages)) return;
          const c = d.cover || {};
          const color = c.color || '#7c2431', accent = c.accent || '#d6ae5c';
          s.mats[0].map = spineTexture(color, accent);
          s.mats[0].emissiveMap = s.mats[0].map;
          s.mats[0].needsUpdate = true;
          s.mats[1].color.set(color).multiplyScalar(ALB);
          s.base.set(color);
          s.data = d;
        });
      });
      return booksPromise;
    }
    loadBooksFn = loadBooks;
    bookInfo = function () {
      const out = [];
      slots.forEach(function (sl, i) { if (sl && sl.data) out.push({ n: i + 1, title: sl.data.title || ('Book ' + (i + 1)), author: sl.data.author || '', pages: sl.data.pages }); });
      return out;
    };

    // ── cheminée (mur du fond, sous le conduit) ──
    (function () {
      const fz = IZ0;
      [-1, 1].forEach(function (s) { addBox(0.25, 1.15, 0.4, stone, FIRE.x + s * (FIRE.w / 2 + 0.125), F + 0.575, fz + 0.2); });
      addBox(FIRE.w + 0.5, 0.2, 0.4, stone, FIRE.x, F + 1.05, fz + 0.2);
      addBox(FIRE.w + 0.8, 0.07, 0.5, mTable, FIRE.x, F + 1.2, fz + 0.25);
      addBox(FIRE.w + 0.9, 0.06, 0.6, stone, FIRE.x, F + 0.03, fz + 0.3);
      addBox(FIRE.w, 0.95, 0.02, new THREE.MeshStandardMaterial({ color: 0x120d0a, roughness: 1 }), FIRE.x, F + 0.475, -4.96);   // fond noirci
      solid(FIRE.x - 0.95, FIRE.x + 0.95, fz, fz + 0.55);
      const mLog = new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 1 });
      [[-0.18, 0.1, 0.1], [0.15, 0.1, -0.1], [0, 0.2, 0.04]].forEach(function (l, i) {
        const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.62, 7), mLog);
        lg.rotation.z = Math.PI / 2; lg.rotation.y = l[2];
        lg.position.set(FIRE.x + l[0], F + l[1] - (i === 2 ? 0 : 0.03), -4.78);
        h.add(lg);
      });
      for (let i = 0; i < 4; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: i === 0 ? 0xffd070 : 0xff7a2a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
        sp.position.set(FIRE.x + (i - 1.5) * 0.14, F + 0.3, -4.8);
        sp.raycast = function () { };
        h.add(sp);
        flames.push({ sp: sp, ph: i * 1.7, x: FIRE.x + (i - 1.5) * 0.14 });
      }
      addItem('fire', {
        rooms: ['session'], x: FIRE.x, z: -4.1, range: 2.6,
        label: function () { return getLights().fire ? 'PUT OUT FIRE' : 'LIGHT FIRE'; },
        fn: function () { setLight('fire', !getLights().fire, 'player'); }
      });
    })();

    // ═════════ CHAMBRE D'EVELYN ═════════
    (function () {
      const bx0 = BED.x, hz0 = IZ0 + 0.04;                            // tête du lit contre le mur du fond
      const frameM = rm('bedroom', 0x7a5636, { r: 0.7 }), sheet = rm('bedroom', 0xeee6dc, { r: 1 });
      const duvet = rm('bedroom', 0xf0e6e0, { r: 1, map: blanketTex, tile: [0.8, 0.8], mapId: 'b' });
      const fold = rm('bedroom', 0xd8cdc6, { r: 1 }), pillowM = rm('bedroom', 0xf8f2ea, { r: 1 }), cushionM = rm('bedroom', 0x6f8aa6, { r: 1 });

      // lit : pieds, cadre, tête de lit haute aux angles arrondis, pied de lit bas, matelas rebondi, couette, oreillers
      [[-0.78, 0.04], [0.78, 0.04], [-0.78, 2.14], [0.78, 2.14]].forEach(function (p) { addBox(0.09, 0.2, 0.09, frameM, bx0 + p[0], F + 0.1, hz0 + p[1]); });
      addBox(1.64, 0.16, 2.14, frameM, bx0, F + 0.28, hz0 + 1.09);
      addRBox(1.74, 1.0, 0.08, 0.12, frameM, bx0, F + 0.82, hz0 + 0.04);
      addRBox(1.68, 0.42, 0.07, 0.09, frameM, bx0, F + 0.5, hz0 + 2.14);
      addRBox(1.54, 0.28, 2.04, 0.12, sheet, bx0, F + 0.5, hz0 + 1.08);             // matelas
      addRBox(1.64, 0.15, 1.4, 0.07, duvet, bx0, F + 0.7, hz0 + 1.45);                // couette
      addRBox(1.66, 0.1, 0.3, 0.05, fold, bx0, F + 0.77, hz0 + 0.82);                 // rabat
      addSphere(0.3, pillowM, bx0 - 0.4, F + 0.72, hz0 + 0.4, 1.2, 0.4, 0.82, 16);
      addSphere(0.3, pillowM, bx0 + 0.4, F + 0.72, hz0 + 0.4, 1.2, 0.4, 0.82, 16);
      addSphere(0.2, cushionM, bx0, F + 0.76, hz0 + 0.62, 1.15, 0.45, 0.8, 14);
      solid(bx0 - 0.85, bx0 + 0.85, IZ0, IZ0 + 2.2);

      // On peut dormir dans le lit (même déroulé que le lit de la chambre : makeSleepable + mini-jeu de Pitou)
      const bedHit = new THREE.Group();
      const bhm = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 2.2), new THREE.MeshBasicMaterial());
      bhm.visible = false;
      bhm.position.set(bx0, F + 0.6, hz0 + 1.1);
      bedHit.add(bhm);
      bedHit.userData.use = 'bed';
      h.add(bedHit);
      const lyingV = new THREE.Vector3();
      bedLyAt = function (dx) { const q = toParent(bx0 + dx, hz0 + 0.6); lyingV.set(origin.x + q.x, origin.y + gy + F + 0.98, origin.z + q.z); };
      bedLyAt(0);
      bedSleep = makeSleepable({
        camera: camera, canvas: document.createElement('canvas'),    // le clic passe par la maison (addItem), pas par un 2e écouteur
        target: bedHit,
        lyingPos: lyingV,
        headDir: new THREE.Vector3(0, 0, 1),                          // pieds -> tête : vers le mur du fond (repère de la rue)
        hours: 8, quality: 1, autoWake: 8, label: 'lit d\'Evelyn',
        onSleep: function () {                                          // comme le lit de la chambre (home.js) : le mini-jeu de Pitou
          pitouQuit = playPitouGame(function () { pitouQuit = null; if (bedSleep) bedSleep.wakeUp(); });
        },
        onWake: function () {                                           // réveillé autrement (ex. on quitte la neige) : on ferme le jeu
          if (pitouQuit) { const q = pitouQuit; pitouQuit = null; q(); }
          try { if (opts.weather && opts.weather.isNight() && stormDawnFn) stormDawnFn(); } catch (e) { console.error('[tempête] réveil :', e); }     // la nuit finit quand on dort : il fait jour
        }
      });
      addItem('bed', {
        rooms: ['bedroom'], x: bx0, z: hz0 + 1.5, range: 2.4,
        enabled: function () { const e = evState(); return !(evelynHome() && e && e.mode === 'sleep' && !ST.shared); },     // Evelyn y dort : le lit est pris (sauf la nuit de tempête : elle te laisse sa moitié)
        label: function () { return 'SLEEP'; },
        fn: function () { if (!bedSleep) return; if (bedLyAt) bedLyAt(ST.shared ? -STORM_SLEEP_DX : 0); bedSleep.startSleep(); }
      });

      // table de chevet : caisson ouvert devant + tiroir qui coulisse
      const nx = NIGHT.x, nz = NIGHT.z, nm = rm('bedroom', 0x7a5a3c, { r: 0.75 });
      addBox(0.03, 0.56, 0.46, nm, nx - 0.235, F + 0.28, nz);
      addBox(0.03, 0.56, 0.46, nm, nx + 0.235, F + 0.28, nz);
      addBox(0.5, 0.56, 0.03, nm, nx, F + 0.28, nz - 0.215);
      addBox(0.53, 0.04, 0.48, nm, nx, F + 0.58, nz);
      // lampe de chevet (son propre interrupteur : clic sur la lampe)
      addBox(0.12, 0.02, 0.12, rm('bedroom', 0x1c1410, { r: 0.9 }), nx + 0.15, F + 0.61, nz - 0.05);
      addBox(0.025, 0.2, 0.025, rm('bedroom', 0x1c1410, { r: 0.9 }), nx + 0.15, F + 0.72, nz - 0.05);
      lampShade('bedroom', nx + 0.15, F + 0.9, nz - 0.05, 0.07, 0.13, 0.17, 1.1, 'lampBed');
      addBox(0.44, 0.03, 0.42, nm, nx, F + 0.09, nz);
      addBox(0.44, 0.02, 0.42, nm, nx, F + 0.33, nz);
      addRBox(0.2, 0.2, 0.16, 0.03, rm('bedroom', 0x6a4a5a, { r: 0.9 }), nx - 0.1, F + 0.22, nz - 0.05);   // un livre rangé dans le casier du bas
      solid(nx - 0.27, nx + 0.27, nz - 0.25, nz + 0.25);
      addBox(0.05, 0.2, 0.05, woodDark, nx + 0.15, F + 0.7, nz - 0.1);
      lampShade('bedroom', nx + 0.15, F + 0.9, nz - 0.1, 0.08, 0.14, 0.18, 1.2);
      const drawer = new THREE.Group();
      drawer.position.set(nx, F + 0.45, nz + 0.2);
      h.add(drawer);
      mbox(0.44, 0.15, 0.03, nm, 0, 0, 0.025, 0, drawer);                              // façade
      mbox(0.04, 0.03, 0.04, mBrass, 0, 0.0, 0.06, 0, drawer);                          // bouton
      mbox(0.4, 0.015, 0.34, nm, 0, -0.06, -0.15, 0, drawer);                           // fond
      mbox(0.015, 0.1, 0.34, nm, -0.2, -0.01, -0.15, 0, drawer);
      mbox(0.015, 0.1, 0.34, nm, 0.2, -0.01, -0.15, 0, drawer);
      mbox(0.4, 0.1, 0.015, nm, 0, -0.01, -0.32, 0, drawer);
      drawer.children.forEach(function (c) { c.userData.use = 'drawer'; });
      const drawerOp = addOpenable('drawer', {
        rooms: ['bedroom'], x: nx, z: nz + 0.2, range: 2.2,
        apply: function (e) { drawer.position.z = nz + 0.2 + 0.28 * e; }
      });

      // ── dans le placard, sous les vêtements : un revolver et ses balles (on les prend en cliquant dessus, placard ouvert) ──
      const GUN_AMMO = 12;                                           // RÉGLAGE : balles de rechange (le revolver arrive déjà chargé : 6)
      const gunKey = 'neige.gun';
      let gunTaken = false; try { gunTaken = localStorage.getItem(gunKey) === '1'; } catch (e) { /* rien */ }
      const gunWrap = new THREE.Group(); gunWrap.userData.use = 'gun';
      let wardrobeOp = null;
      if (!gunTaken) {
        const steel = new THREE.MeshLambertMaterial({ color: 0x3a3f46, emissive: 0x16181b }), woodG = new THREE.MeshLambertMaterial({ color: 0x5a3820, emissive: 0x1a0f08 });
        const brass = new THREE.MeshLambertMaterial({ color: 0xb8892e, emissive: 0x2a1e08 }), lead = new THREE.MeshLambertMaterial({ color: 0x8a8f96, emissive: 0x1a1b1d });
        const gunM = new THREE.Group();                                // couché sur le côté : x = longueur, y = hauteur, z = épaisseur
        const gb = (w, hh, d, m, x, y, z, rz) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), m); b.position.set(x, y, z); if (rz) b.rotation.z = rz; gunM.add(b); return b; };
        gb(0.075, 0.045, 0.026, steel, 0, 0, 0);                         // carcasse
        gb(0.1, 0.022, 0.022, steel, 0.085, 0.012, 0);                   // canon
        gb(0.03, 0.075, 0.024, woodG, -0.045, -0.05, 0, 0.35);           // crosse
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.032, 10), steel); cyl.rotation.x = Math.PI / 2; cyl.position.set(0.012, 0.006, 0); gunM.add(cyl);   // barillet
        gunM.scale.setScalar(1.15); gunM.rotation.x = Math.PI / 2; gunM.position.set(-0.03, -0.037, -0.12);
        gunWrap.add(gunM);
        for (let k = 0; k < 5; k++) {                                    // les balles, couchées à côté
          const bl = new THREE.Group();
          const c1 = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.024, 8), brass); c1.rotation.z = Math.PI / 2; bl.add(c1);
          const c2 = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0055, 0.011, 8), lead); c2.rotation.z = -Math.PI / 2; c2.position.x = 0.0175; bl.add(c2);
          bl.position.set(0.11, -0.046, -0.27 + k * 0.02); bl.rotation.y = (k % 2 ? 0.08 : -0.06);
          gunWrap.add(bl);
        }
        const gunHit = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.3), new THREE.MeshBasicMaterial()); gunHit.visible = false; gunHit.position.set(0, -0.03, -0.17); gunWrap.add(gunHit);
      }
      function takeGun() {
        const api = window.IllusionItems;
        if (gunTaken || !api || !api.add) { if (!api && opts.weather) opts.weather.toast('Your hands find nothing to hold.', 2500); return false; }
        const g = api.add('pistol', 1);
        if (!g) { if (api.toast) api.toast('Inventory full.'); return false; }
        api.add('pistol_ammo', GUN_AMMO);
        gunTaken = true; try { localStorage.setItem(gunKey, '1'); } catch (e) { /* rien */ }
        if (gunWrap.parent) gunWrap.parent.remove(gunWrap);
        if (api.toast) api.toast('You take the revolver and ' + GUN_AMMO + ' bullets.');
        return true;
      }
      addItem('gun', {
        rooms: ['bedroom'], x: X_P3 + 1.0, z: -1.75, range: 2.0,
        enabled: function () { return !gunTaken && !!wardrobeOp && wardrobeOp.goal === 1 && wardrobeOp.t > 0.6; },
        label: function () { return 'TAKE REVOLVER'; },
        fn: takeGun
      });

      // armoire contre la cloison : caisson creux, deux portes battantes, penderie
      const wm = rm('bedroom', 0x6a5238, { r: 0.8 }), WX0 = X_P3 + PT / 2, WX1 = WX0 + 0.56, WZ0 = -2.4, WZ1 = -1.1;
      addBox(0.03, 2.1, WZ1 - WZ0, wm, WX0 + 0.015, F + 1.05, (WZ0 + WZ1) / 2);
      addBox(WX1 - WX0, 2.1, 0.03, wm, (WX0 + WX1) / 2, F + 1.05, WZ0 + 0.015);
      addBox(WX1 - WX0, 2.1, 0.03, wm, (WX0 + WX1) / 2, F + 1.05, WZ1 - 0.015);
      addBox(WX1 - WX0, 0.04, WZ1 - WZ0, wm, (WX0 + WX1) / 2, F + 2.08, (WZ0 + WZ1) / 2);
      addBox(WX1 - WX0, 0.08, WZ1 - WZ0, wm, (WX0 + WX1) / 2, F + 0.04, (WZ0 + WZ1) / 2);
      addBox(WX1 - WX0 - 0.04, 0.03, WZ1 - WZ0 - 0.06, wm, (WX0 + WX1) / 2, F + 1.72, (WZ0 + WZ1) / 2);   // tablette
      addBox(0.02, 0.02, WZ1 - WZ0 - 0.1, mMetal, (WX0 + WX1) / 2, F + 1.64, (WZ0 + WZ1) / 2);           // barre
      const clothCols = [0x3f4a56, 0x8a3a3a, 0xd8cdb8, 0x4a5a46, 0x2a2a30, 0x7a6a8a, 0xb89a6a];
      for (let i = 0; i < 7; i++) {
        addBox(0.34, 0.78 + (i % 3) * 0.06, 0.05, rm('bedroom', clothCols[i], { r: 1 }), (WX0 + WX1) / 2, F + 1.2 - (i % 3) * 0.03, WZ0 + 0.14 + i * 0.16);
      }
      solid(WX0, WX1, WZ0, WZ1);
      gunWrap.position.set((WX0 + WX1) / 2, F + 0.17, -1.58); h.add(gunWrap);          // au fond du placard, sous ses vêtements
      const wDoors = [];
      [{ hz: WZ0, dir: 1, th: 1 }, { hz: WZ1, dir: -1, th: -1 }].forEach(function (d) {
        const pv = new THREE.Group();
        pv.position.set(WX1 + 0.005, F + 1.05, d.hz);
        h.add(pv);
        const leaf = mbox(0.025, 2.06, 0.64, wm, 0, 0, d.dir * 0.32, 0, pv);
        const grip = mbox(0.03, 0.2, 0.03, mBrass, 0.02, 0, d.dir * 0.58, 0, pv);
        pv.children.forEach(function (c) { c.userData.use = 'wardrobe'; });
        wDoors.push({ pv: pv, th: d.th });
      });
      wardrobeOp = addOpenable('wardrobe', {
        rooms: ['bedroom'], x: WX1 + 0.4, z: -1.75, range: 2.4,
        apply: function (e) { wDoors.forEach(function (w) { w.pv.rotation.y = w.th * 1.95 * e; }); }
      });

      rug('bedroom', 2.6, -2.7, 2.2, 1.6, 0x4a5a70);

      // tableau au-dessus du lit : images/evelynpic1.jpg, sinon peinture à la volée
      const pm = paintMat('bedroom', artTex(1));
      const pic = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.76), pm);
      pic.position.set(bx0, F + 1.95, IZ0 + 0.03);
      h.add(pic);
      const gold = rm('bedroom', 0x9a7a3a, { r: 0.5 });
      addBox(1.2, 0.07, 0.04, gold, bx0, F + 2.36, IZ0 + 0.02); addBox(1.2, 0.07, 0.04, gold, bx0, F + 1.54, IZ0 + 0.02);
      addBox(0.07, 0.82, 0.04, gold, bx0 - 0.575, F + 1.95, IZ0 + 0.02); addBox(0.07, 0.82, 0.04, gold, bx0 + 0.575, F + 1.95, IZ0 + 0.02);
      loadPic(pm, 1);

      // carnet intime sur la table de chevet
      const note = new THREE.Group();
      note.position.set(nx - 0.08, F + 0.6, nz + 0.02);
      note.rotation.y = 0.35;
      note.userData.use = 'diary';
      h.add(note);
      const nmat = new THREE.MeshStandardMaterial({ color: 0x1f4a52, roughness: 0.6 });
      note.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.035, 0.28), nmat));
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.037, 0.28), new THREE.MeshStandardMaterial({ color: 0xc8a24a, roughness: 0.4, metalness: 0.5 }));
      strip.position.x = 0.07;
      note.add(strip);
      const nhit = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.45), new THREE.MeshBasicMaterial());
      nhit.visible = false;
      note.add(nhit);
      addItem('diary', {
        rooms: ['bedroom'], x: nx, z: nz, range: 2.4,
        label: function () { return 'READ NOTEBOOK'; },
        fn: function () { getEvelynJournal().open(); }
      });

      // ── le carnet du JOUEUR, rangé dans le tiroir de chevet (visible et cliquable seulement tiroir ouvert) ──
      const pj = new THREE.Group();
      pj.position.set(0.04, -0.035, -0.15);                       // repère du tiroir : posé sur le fond (le carnet d'Evelyn, lui, reste sur le dessus)
      pj.rotation.y = 0.12;
      pj.userData.use = 'playerdiary';
      drawer.add(pj);
      const pjLeather = new THREE.MeshStandardMaterial({ color: 0x4a111c, roughness: 0.7, emissive: 0xffc470, emissiveIntensity: 0 });
      const pjPages = new THREE.MeshStandardMaterial({ color: 0xe8dcbc, roughness: 0.9, emissive: 0xffc470, emissiveIntensity: 0 });
      [[0.17, 0.006, 0.25, pjLeather, 0, -0.017], [0.172, 0.006, 0.252, pjLeather, 0, 0.017], [0.010, 0.040, 0.252, pjLeather, -0.080, 0], [0.155, 0.028, 0.238, pjPages, 0.0025, 0]].forEach(function (b) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(b[0], b[1], b[2]), b[3]);
        m.position.set(b[4], b[5], 0);
        pj.add(m);
      });
      const pjHit = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.3), new THREE.MeshBasicMaterial());
      pjHit.visible = false;
      pj.add(pjHit);
      // halo doux au-dessus du livre (comme dans la chambre de home.js)
      const hc = document.createElement('canvas'); hc.width = hc.height = 128;
      const hg = hc.getContext('2d'), hgr = hg.createRadialGradient(64, 64, 2, 64, 64, 62);
      hgr.addColorStop(0, 'rgba(255,214,140,1)'); hgr.addColorStop(0.35, 'rgba(255,190,100,0.45)'); hgr.addColorStop(1, 'rgba(255,170,80,0)');
      hg.fillStyle = hgr; hg.fillRect(0, 0, 128, 128);
      const pjHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(hc), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      pjHalo.scale.set(0.55, 0.55, 1);
      pjHalo.position.set(0, 0.06, 0);
      pjHalo.raycast = function () {};                           // le halo n'intercepte jamais les clics
      pj.add(pjHalo);
      // Pas de bouton : tiroir ouvert, le livre brille doucement ; on le survole = il brille plus fort ; clic = il s'ouvre (comme avant)
      addItem('playerdiary', {
        rooms: ['bedroom'], x: nx, z: nz, range: 2.4, silent: true,
        enabled: function () { return drawerOp.t > 0.85; },
        label: function () { return 'JOURNAL'; },
        fn: function () { pjFx.hover = false; getPlayerJournal().open(); }
      });
      let pjGlow = 0, pjClock = 0;
      pjFx.update = function (dt) {
        dt = Math.min(dt || 0, 0.1); pjClock += dt;
        const jo = !!(playerJournal && playerJournal.isOpen());
        const target = (drawerOp.t > 0.85 && !jo) ? (pjFx.hover ? 0.75 : 0.16 + 0.1 * Math.sin(pjClock * 2.2)) : 0;
        pjGlow += (target - pjGlow) * Math.min(1, dt * 8);
        const g = Math.max(0, pjGlow);
        pjLeather.emissiveIntensity = g * 0.9; pjPages.emissiveIntensity = g * 0.9;
        pjHalo.material.opacity = Math.min(1, g * 0.9);
      };
    })();
  }

  // Tout ce qui est fixe est fusionné en quelques gros objets
  flushStatic();

  // ==========================================
  // VIE DE LA MAISON : lumières, feu, fumée
  // ==========================================

  const dirty = { waiting: true, corridor: true, session: true, bedroom: true };
  let fireBonus = 0, firstLights = true;
  const pagesColor = new THREE.Color(0xd9cdb0);
  let interiorUpdate = null, bubbleOn = false;
  let floorRiseFn = function () { return 0; };

  function applyRoom(room) {
    const s = E_OFF + (E_ON - E_OFF) * K[room] + (room === 'session' ? fireBonus : 0) + lampBonus(room);
    const reg = REG[room];
    for (let i = 0; i < reg.length; i++) reg[i].mat.emissive.copy(reg[i].base).multiply(WARM).multiplyScalar(s * reg[i].k);
  }

  const bulbOff = new THREE.Color(0x3a3228), bulbOn = disp(1.0, 0.9, 0.68), _c = new THREE.Color();

  function stepLights(dt, time) {
    const L = getLights();
    let changed = firstLights;
    firstLights = false;
    ROOM_IDS.forEach(function (r) {
      const target = L[r] ? 1 : 0;
      if (K[r] !== target) {
        K[r] += (target - K[r]) * Math.min(1, dt * 6);
        if (Math.abs(K[r] - target) < 0.003) K[r] = target;
        dirty[r] = true; changed = true;
      }
    });
    LAMP_IDS.forEach(function (id) {
      const target = L[id] ? 1 : 0;
      if (lampK[id] !== target) {
        lampK[id] += (target - lampK[id]) * Math.min(1, dt * 6);
        if (Math.abs(lampK[id] - target) < 0.003) lampK[id] = target;
        dirty[LAMP_ROOM[id]] = true; changed = true;
      }
    });
    const ft = L.fire ? 1 : 0;
    if (fireK !== ft) {
      fireK += (ft - fireK) * Math.min(1, dt * 3);
      if (Math.abs(fireK - ft) < 0.003) fireK = ft;
    }
    if (!NEAR) { if (changed) updateWindows(); return; }

    fireBonus = fireK * (0.085 + 0.025 * Math.sin(time * 7.3) + 0.015 * Math.sin(time * 13.1));
    ROOM_IDS.forEach(function (r) {
      if (dirty[r] || (r === 'session' && fireK > 0.003)) { applyRoom(r); dirty[r] = false; }
    });
    if (changed) {
      updateWindows();
      for (let i = 0; i < lampBulbs.length; i++) lampBulbs[i].mat.color.copy(bulbOff).lerp(bulbOn, lampLevel(lampBulbs[i]));
      for (let i = 0; i < lampGlows.length; i++) lampGlows[i].sp.material.opacity = lampGlows[i].base * lampLevel(lampGlows[i]);
      ROOM_IDS.forEach(function (r) { if (switches[r]) switches[r].rotation.x = L[r] ? 0.4 : -0.4; });
    }
  }

  // Feu : flammes qui dansent, lueur sur la salle de séance
  function stepFire(time, zone) {
    for (let i = 0; i < flames.length; i++) {
      const f = flames[i];
      const fl = 0.6 + 0.25 * Math.sin(time * 9 + f.ph) + 0.15 * Math.sin(time * 17 + f.ph * 2.3);
      f.sp.material.opacity = fireK * fl * (i === 0 ? 0.9 : 0.7);
      const s = (0.28 + 0.16 * fl) * (i === 0 ? 1.3 : 1);
      f.sp.scale.set(s, s * 1.5, 1);
      f.sp.position.y = F + 0.28 + 0.06 * fl;
      f.sp.position.x = f.x + 0.02 * Math.sin(time * 6 + f.ph);
    }
    if (fireLight) {
      const fl = 0.8 + 0.25 * Math.sin(time * 9) + 0.15 * Math.sin(time * 17.3);
      fireLight.intensity = zone === 'session' ? fireK * fl * 0.9 : 0;
    }
  }

  // Une seule vraie lumière suit le joueur de pièce en pièce (relief et ombres douces) ; la lueur des murs vient des matériaux
  const ROOM_LIGHT_POS = {
    waiting: { x: 0, z: 3.0 }, corridor: { x: 0, z: 0.4 }, session: { x: -2.6, z: -2.7 }, bedroom: { x: 3.1, z: -2.7 }
  };
  let lightRoom = null, lightFade = 0;
  function stepFollow(dt, zone) {
    if (!followLight) return;
    const L = getLights();
    const want = (zone !== 'outside' && L[zone]) ? zone : null;
    if (want !== lightRoom) {
      lightFade -= dt / 0.18;
      if (lightFade <= 0) {
        lightFade = 0; lightRoom = want;
        if (want) followLight.position.set(ROOM_LIGHT_POS[want].x, CEIL - 0.45, ROOM_LIGHT_POS[want].z);
      }
    } else if (lightRoom) {
      lightFade = Math.min(1, lightFade + dt / 0.25);
    }
    followLight.intensity = lightRoom ? 1.6 * lightFade : 0;
  }

  // ==========================================
  // INTÉRIEUR VIVANT : Evelyn, livres, carnet, téléphone, clics, déplacements
  // ==========================================

  let seated = false, seatSpot = null, zone = 'outside', raised = false, baseEye = null, curRoom = null;
  let hubActive = false, lastGreet = -1e9, hoverBook = -1, insideNow = false, insideLast = null;
  const playerL = { x: 1e9, z: 1e9 };
  const hub = createHub(opts.action);
  const pill = makePill();
  const _eu = new THREE.Euler();

  // La lumière de la rue (phares des voitures, lampadaires, porche) ne doit pas traverser les murs :
  // une fois dans la maison on l'éteint en douceur (intensité, jamais « visible » : rien à recompiler), elle revient en sortant.
  const dimList = [];
  let dimScan = 0, dimK = 0, rootObj = null;
  function outsideLights(dt, indoors) {
    if (!indoors && !dimList.length) return;
    if (!rootObj) { rootObj = g; while (rootObj.parent) rootObj = rootObj.parent; }
    if (indoors) {
      dimScan -= dt;
      if (dimScan <= 0) {
        dimScan = 1.5;
        rootObj.traverse(function (o) {
          if (!(o.isPointLight || o.isSpotLight) || o.userData.btDim) return;
          let mine = false;
          for (let p = o.parent; p; p = p.parent) if (p === g) { mine = true; break; }
          if (o.userData.porch || (!o.userData.keep && !mine)) { o.userData.btDim = { i: o.intensity, last: o.intensity }; dimList.push(o); }
        });
      }
    }
    const target = indoors ? 1 : 0;
    dimK += (target - dimK) * Math.min(1, dt * 2.5);
    if (Math.abs(dimK - target) < 0.01) dimK = target;
    for (let i = dimList.length - 1; i >= 0; i--) {
      const o = dimList[i], t = o.userData.btDim;
      if (o.intensity !== t.last) t.i = o.intensity;            // son propriétaire l'a changée : on suit
      o.intensity = t.i * (1 - dimK);
      t.last = o.intensity;
      if (dimK === 0) { o.userData.btDim = null; dimList.splice(i, 1); }
    }
  }

  // Lumière globale (hémisphère + « soleil ») : elle éclaire aussi l'intérieur à travers le toit, donc dedans tout était plat et aussi clair que dehors.
  // Dedans on la baisse EN DOUCEUR (environ 1 s) pour que ce soient les lampes de la maison qui éclairent ; dehors on la rend.
  const INDOOR_AMBIENT = 0.6;     // RÉGLAGE : 1 = aucun changement dedans ; 0.4 = intérieur bien plus sombre
  let ambK = 0, ambBase = null;
  function stepAmbient(dt, indoors) {
    const A = opts.ambient;
    if (!A || !A.hemi) return;
    if (!ambBase) ambBase = { h: A.hemi.intensity, s: A.sun ? A.sun.intensity : 0 };
    const target = indoors ? 1 : 0;
    ambK += (target - ambK) * Math.min(1, dt * 2.2);
    if (Math.abs(ambK - target) < 0.002) ambK = target;
    const f = 1 - (1 - INDOOR_AMBIENT) * ambK;
    const wl = opts.weather ? opts.weather.light() : 1;       // la nuit baisse la lumière globale
    if (opts.weather) opts.weather.indoors = ambK;            // pour que le brouillard de tempête ne noie pas l'intérieur
    A.hemi.intensity = ambBase.h * f * wl;
    if (A.sun) A.sun.intensity = ambBase.s * f * wl;
  }

  function evelynHome() {
    if (DREAM) return true;                                  // dans le dreamcore elle est toujours chez elle
    try {
      const s = window.BadTherapistSociety, a = s && s.registry && s.registry.actor('evelyn');
      return !a || (a.loc === 'therapist_house' && !a.travel);     // dès qu'elle part (a.travel), son corps de la maison disparaît : sinon elle restait aussi assise dans son fauteuil pendant sa marche
    } catch (e) { return true; }
  }

  let reader = null, talk = null, avatarPromise = null, houseApi = null;
  const BUBBLE_Y = 1.65;
  const bubbleV = new THREE.Vector3();
  const openedBooks = [];

  if (NEAR) {

    // ── lumières réelles : une qui suit le joueur, une pour le feu (jamais éteintes en « visible = false » : rien à recompiler) ──
    followLight = new THREE.PointLight(0xffd6a0, 0, 9, 1.6);
    followLight.userData.keep = true;
    followLight.position.set(0, CEIL - 0.45, 3.0);
    h.add(followLight);
    fireLight = new THREE.PointLight(0xff8a3c, 0, 5.5, 1.8);
    fireLight.userData.keep = true;
    fireLight.position.set(FIRE.x, F + 0.6, -4.2);
    h.add(fireLight);

    // ── pas de neige qui tombe dans la maison ──
    if (opts.snow && opts.snow.excludeBox) {
      const a = toParent(-W / 2 - 0.4, -D / 2 - 0.6), b = toParent(W / 2 + 0.4, D / 2 + 0.6);
      opts.snow.excludeBox(origin.x + Math.min(a.x, b.x), origin.y + gy - 1, origin.z + Math.min(a.z, b.z),
        origin.x + Math.max(a.x, b.x), origin.y + gy + CEIL + RISE + 2, origin.z + Math.max(a.z, b.z));
    }

    // (pas de téléphone d'Evelyn dans le dreamcore : il appartient à la vraie Evelyn de la rue)

    // ── avatar d'Evelyn, assise dans son fauteuil ──
    async function loadAvatar() {
      const d = AVATAR_DIR;
      async function load(list) {
        const set = await manifestFiles();
        const anims = {};
        Object.keys(list).forEach(function (k) {
          const p = d + list[k];
          if (!set || set.has(p)) anims[k] = p;                    // fichier absent du dossier : ignoré (pas de 404)
        });
        return loadMixamoAvatar({
          model: d + AVATAR_MODEL,
          textures: {
            map: d + 'texture_diffuse.png', normalMap: d + 'texture_normal.png',
            roughnessMap: d + 'texture_roughness.png', metalnessMap: d + 'texture_metallic.png'
          },
          animations: anims,
          height: AVATAR_HEIGHT
        });
      }
      let ev;
      try { ev = await load(AVATAR_ANIMS); }
      catch (e) {
        console.warn('[avatar] une animation de la vie d\'Evelyn ne charge pas, je garde seulement assise / assise qui parle', e);
        ev = await load(AVATAR_ANIMS_MIN);
      }
      if (ev.disabled) throw new Error('avatar désactivé : ajoute \'evelyn\' à AVATARS_ON dans loader.js');
      evAvatar = ev;
      const manque = Object.keys(AVATAR_ANIMS).filter(function (k) { return k !== 'off' && !(ev.actions && ev.actions[k]); });
      if (manque.length) console.warn('[Evelyn] animations absentes : ' + manque.map(function (k) { return AVATAR_ANIMS[k]; }).join(', '));
      mixer = ev.mixer;
      avatar = new THREE.Group();
      avatar.add(ev.root);
      avatar.position.set(EV.x + AVATAR_OFFSET.x, EV.y + AVATAR_OFFSET.y, EV.z + AVATAR_OFFSET.z);
      avatar.rotation.y = EV.yaw;
      avatar.userData.use = 'therapist';
      h.add(avatar);
      if (!DREAM) window.BadTherapistAvatar = { ev: ev, group: avatar, actions: ev.actions, play: ev.play };   // pour régler à la main dans la console (F12)
      EV.anim = '';
      evAnim(EV.mode === 'sleep' ? 'sleep' : EV.mode === 'sit' ? 'sit' : 'stand');
    }
    function makePlaceholder() {                                   // si son vrai corps ne charge pas : une silhouette violette, pour que tout reste visible et jouable
      if (avatar) return;
      const m = new THREE.MeshStandardMaterial({ color: 0xb48ae0, roughness: 0.8 });
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.8, 12), m); body.position.y = 0.4;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), m); head.position.y = 0.97;
      g.add(body); g.add(head);
      avatar = new THREE.Group(); avatar.add(g);
      avatar.position.set(EV.x + AVATAR_OFFSET.x, EV.y + AVATAR_OFFSET.y, EV.z + AVATAR_OFFSET.z);
      avatar.rotation.y = EV.yaw; avatar.userData.use = 'therapist';
      h.add(avatar);
    }
    function ensureAvatar() {
      if (!avatarPromise) avatarPromise = loadAvatar().catch(function (e) { avatarPromise = null; throw e; });
      return avatarPromise;
    }
    const therapistHit = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.5, 0.8), new THREE.MeshBasicMaterial());
    therapistHit.visible = false;
    therapistHit.position.set(CHAIR.x, F + 0.95, CHAIR.z);
    therapistHit.userData.use = 'therapist';
    h.add(therapistHit);
    // (la zone de clic suit Evelyn quand elle se déplace : voir evActorUpdate)

    // Livres : on les charge en même temps (loadBooks est défini avec l'étagère)
    reader = createBookReader({ id: 'evelyn' });
    talk = createDreamTalk({
      here: function () { return !!(seated && seatSpot && seatSpot.talk); },
      canStart: function () { return evelynHome() && EV.mode === 'sit' && EV.node === 'armchair'; },
      onSpeak: function (on) { if (evAvatar && EV.mode === 'sit' && evAvatar.actions.sit_talk) { evAvatar.play(on ? 'sit_talk' : 'sit'); EV.anim = on ? 'sit_talk' : 'sit'; } },
      getWorld: function () {
        return [
          seated ? 'La personne est assise en face de toi.' : 'La personne est debout près de toi.',
          openedBooks.length ? 'Livres que la personne a ouverts pendant cette visite : ' + openedBooks.join(' ; ') + '.' : '',
          introPhase !== 'swing' ? TXT.story : ''
        ];
      }
    });
    const evJ = getEvelynJournal();

    function ensureAll() {
      return Promise.all([
        ensureAvatar().catch(function (e) { console.error('[avatar] impossible de charger Evelyn :', e); avatarFailed = true; avatarError = String((e && e.message) || e); makePlaceholder(); }),
        loadBooksAll()
      ]);
    }

    // Tout est préparé à l'avance (derrière l'écran de chargement du jeu s'il y en a un) : aucune attente quand on ouvre la porte
    if (window.BTLoad && window.BTLoad.active()) {
      window.BTLoad.hold('house');
      setTimeout(function () {
        ensureAll().catch(function () { }).then(function () { window.BTLoad.release('house'); });
      }, 30);
    } else {
      setTimeout(function () { ensureAll().catch(function () { }); }, 800);
    }


    // ═════════════════════════════════════════════════════════════════
    // EVELYN VIT DANS SA MAISON : marche, ouvre les portes, allume / éteint, écrit son carnet, dort, s'assoit
    // ═════════════════════════════════════════════════════════════════
    // Elle utilise ses animations Mixamo (world-neige/avatars/evelyn/). Rien ne se déclenche tout seul : c'est life-sync.js (ou la console F12) qui décide.
    //     BadTherapistHouse.evelyn.sleep()  .wake()  .sit()  .write('texte')  .light('bedroom', false)  .goTo('bed')  .stop()  .demo()
    // ou, sans importer ce fichier :  window.dispatchEvent(new CustomEvent('badtherapist:evelyn-do', { detail: { action: 'write', text: '...' } }))

    const EVN = {
      armchair: { x: CHAIR.x, z: CHAIR.z }, s1: { x: -2.3, z: -3.3 }, s2: { x: -2.4, z: -1.6 }, sdoor: { x: -2.8, z: -1.05 },
      c1: { x: -2.8, z: 0.4 }, c2: { x: 0, z: 0.4 }, c3: { x: 3.2, z: 0.4 },
      b1: { x: 3.2, z: -1.15 }, b2: { x: 3.2, z: -2.3 }, bedside: { x: 3.3, z: -3.2 }, write: { x: 3.0, z: -3.8 }, bed: { x: BED.x, z: BED.z },
      p1c: { x: 0, z: 0.85 }, p1w: { x: 0, z: 1.95 }, w2: { x: 0, z: 3.2 },
      wN: { x: -3.8, z: 1.95 }, wS: { x: -3.8, z: 3.6 },
      outside: { x: 0, z: ZF + 1.4 },                     // sur le perron, devant la porte d'entrée : c'est par là qu'elle entre et sort
      yard: { x: 0, z: D / 2 + 3.6 },
      swSession: { x: -1.9, z: -1.05 }, swBedroom: { x: 4.2, z: -1.05 }, swCorridor: { x: 0.95, z: 0.85 }, swWaiting: { x: 1.3, z: 4.15 }
    };
    const EDGES = [
      ['armchair', 's1'], ['s1', 's2'], ['s2', 'sdoor'], ['s2', 'swSession'], ['sdoor', 'c1', 'door:session'],
      ['c1', 'c2'], ['c2', 'c3'], ['c3', 'b1', 'door:bedroom'], ['b1', 'b2'], ['b2', 'bedside'], ['bedside', 'bed'], ['b2', 'write'], ['b1', 'swBedroom'],
      ['c2', 'p1c'], ['p1c', 'swCorridor'], ['p1c', 'p1w', 'door:p1'], ['p1w', 'w2'], ['w2', 'swWaiting'], ['w2', 'wN'], ['w2', 'wS'], ['w2', 'outside', 'door:front'], ['outside', 'yard']
    ];
    let evDeparting = false;
    const EV = { node: 'armchair', mode: 'sit', x: CHAIR.x, z: CHAIR.z, y: F, yaw: AVATAR_YAW, anim: '', steps: [] };
    evState = function () { return EV; };
    const WALK_SPEED = 1.15;
    // Elle reprend là où elle était quand tu as fermé le jeu (aucun point de départ imposé)
    const EVPOS_KEY = DREAM ? 'neige.dream.evelynpos' : 'neige.evelynpos';      // clé à part dans la neige : on ne mélange pas avec la vraie Evelyn de la rue
    (function () {
      try {
        const sv = JSON.parse(localStorage.getItem(EVPOS_KEY) || 'null');
        if (!sv || typeof sv !== 'object' || !isFinite(sv.x) || !isFinite(sv.z)) return;
        if (Math.abs(sv.x) > W / 2 || sv.z > D / 2 + 3 || sv.z < -D / 2) return;
        let best = 'armchair', bd = 1e9;
        Object.keys(EVN).forEach(function (n) { const d = Math.hypot(EVN[n].x - sv.x, EVN[n].z - sv.z); if (d < bd) { bd = d; best = n; } });
        EV.x = sv.x; EV.z = sv.z; EV.y = isFinite(sv.y) ? sv.y : F; EV.yaw = isFinite(sv.yaw) ? sv.yaw : EV.yaw;
        EV.mode = sv.mode === 'sit' || sv.mode === 'sleep' ? sv.mode : 'stand';
        EV.node = (EV.mode === 'sit' || EV.mode === 'sleep') && typeof sv.node === 'string' && EVN[sv.node] ? sv.node : best;
        EV.seatId = typeof sv.seatId === 'string' ? sv.seatId : null;
      } catch (e) { }
    })();
    let evSavedAt = 0, evSavedStr = '';
    function evSavePos(dt) {
      evSavedAt += dt;
      if (evSavedAt < 1.5) return;
      evSavedAt = 0;
      const str = JSON.stringify({ x: +EV.x.toFixed(2), z: +EV.z.toFixed(2), y: +EV.y.toFixed(2), yaw: +EV.yaw.toFixed(2), mode: EV.mode, node: EV.node, seatId: EV.seatId || null });
      if (str === evSavedStr) return;
      evSavedStr = str;
      try { localStorage.setItem('neige.evelynpos', str); } catch (e) { }
    }

    // tu fermes l'onglet ou tu quittes : on écrit la position tout de suite, sans attendre le prochain relevé
    window.addEventListener('pagehide', function () { evSavedAt = 99; evSavedStr = ''; try { evSavePos(0); } catch (e) { /* rien */ } });
    document.addEventListener('visibilitychange', function () { if (document.hidden) { evSavedAt = 99; evSavedStr = ''; try { evSavePos(0); } catch (e) { /* rien */ } } });

    function evRoute(from, to) {
      const adj = {};
      EDGES.forEach(function (e) { (adj[e[0]] = adj[e[0]] || []).push([e[1], e[2]]); (adj[e[1]] = adj[e[1]] || []).push([e[0], e[2]]); });
      const prev = {}; prev[from] = null;
      const q = [from];
      while (q.length) {
        const a = q.shift();
        if (a === to) break;
        (adj[a] || []).forEach(function (n) { if (!(n[0] in prev)) { prev[n[0]] = [a, n[1]]; q.push(n[0]); } });
      }
      if (!(to in prev)) return null;
      const out = [];
      let c = to;
      while (prev[c]) { out.unshift([prev[c][0], c, prev[c][1]]); c = prev[c][0]; }
      return out;
    }

    // animation par son nom (si elle n'existe pas : on garde la précédente)
    function evAnim(name) {
      if (!evAvatar) return;
      if (name === 'stand' && evAvatar.actions && evAvatar.actions.stand_talk && evSpeaking()) name = 'stand_talk';     // debout et en train de parler : « Standing Talking »
      if (EV.anim === name) return;
      if (!(evAvatar.actions && evAvatar.actions[name])) return;
      if (name === 'walk' && !evAvatar.inPlace) {      // l'animation ne doit pas déplacer le bassin : sinon elle avance puis revient d'un coup
        evAvatar.inPlace = true;
        try {
          evAvatar.actions.walk.getClip().tracks.forEach(function (tr) {
            if (!/hips\.position$/i.test(tr.name)) return;
            for (let i = 3; i < tr.values.length; i += 3) { tr.values[i] = tr.values[0]; tr.values[i + 2] = tr.values[2]; }
          });
        } catch (e) { console.warn('[Evelyn] marche :', e); }
      }
      evAvatar.play(name);
      EV.anim = name;
    }
    function angDiff(a, b) { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; }

    // Une étape = fonction appelée à chaque image tant qu'elle renvoie false
    function stepWait(sec, anim, mid, midAt) {
      let t = 0, fired = false;
      return function (dt) {
        if (t === 0 && anim) evAnim(anim);
        t += dt;
        if (mid && !fired && t >= (midAt || 0)) { fired = true; mid(); }
        return t >= sec;
      };
    }
    function stepFace(yaw) {
      return function (dt) {
        const d = angDiff(EV.yaw, yaw);
        if (Math.abs(d) < 0.04) { EV.yaw = yaw; return true; }
        EV.yaw += Math.sign(d) * Math.min(Math.abs(d), dt * 5);
        return false;
      };
    }
    function stepSet(fn) { return function () { fn(); return true; }; }
    function stepWalk(a, b) {
      const A = EVN[a], B = EVN[b];
      return function (dt) {
        evAnim('walk');
        EV.mode = 'stand';
        const dx = B.x - EV.x, dz = B.z - EV.z, d = Math.hypot(dx, dz);
        if (d < 0.05) { EV.x = B.x; EV.z = B.z; EV.node = b; return true; }
        const k = Math.min(1, WALK_SPEED * dt / d);
        EV.x += dx * k; EV.z += dz * k;
        if (EV.z > D / 2) EV.y = F * Math.min(1, Math.max(0, (D / 2 + 2.95 - EV.z) / 0.5));   // porche et marches
        const want = Math.atan2(dx, dz), da = angDiff(EV.yaw, want);
        EV.yaw += Math.sign(da) * Math.min(Math.abs(da), dt * 7);
        return false;
      };
    }
    function stepClose(id) {
      let t = 0, waited = 0;
      return function (dt) {
        const door = doors[id];
        if (!door || !door.goal) return true;
        const me = h.worldToLocal(camera.position.clone());
        if (t === 0 && Math.hypot(me.x - door.cx, me.z - door.zc) < 1.1) { evAnim('stand'); waited += dt; return waited > 8; }   // tu es dans le passage : elle attend, jamais la porte au nez
        if (t === 0) { EV.yaw = Math.atan2(door.cx - EV.x, door.zc - EV.z); evAnim('closeDoor'); }
        t += dt;
        if (t > 0.6 && Math.hypot(me.x - door.cx, me.z - door.zc) >= 1.1) door.goal = 0;
        return t > 1.5;
      };
    }
    // « va à tel endroit » : se déploie au moment d'être joué (là où elle se trouve vraiment à ce moment-là)
    function stepGoto(target) {
      return function () {
        const route = evRoute(EV.node, target);
        if (!route) { console.warn('[Evelyn] pas de chemin de', EV.node, 'à', target); return true; }
        const out = [];
        if (EV.mode === 'sit' || EV.mode === 'sleep') {
          const wasSleep = EV.mode === 'sleep';
          out.push(stepSet(function () { if (wasSleep) { EV.x = EVN.bedside.x; EV.z = EVN.bedside.z; EV.y = F; EV.node = 'bedside'; } }));
          out.push(stepWait(wasSleep ? 1.1 : 0.7, 'stand'));
          out.push(stepSet(function () { EV.mode = 'stand'; EV.seatId = null; }));
        }
        route.forEach(function (e) {
          const door = e[2] && doors[e[2]];
          if (door) {
            out.push(stepFace(Math.atan2(EVN[e[1]].x - EVN[e[0]].x, EVN[e[1]].z - EVN[e[0]].z)));
            out.push((function () {
              let started = false, t = 0;
              return function (dt) {
                if (door.goal || door.openT > 0.5) return true;
                if (!started) { started = true; evAnim('openDoor'); }
                t += dt;
                if (t > 0.6) { door.goal = 1; door._ev = true; }
                return t > 1.5 && door.openT > 0.6;
              };
            })());
          }
          out.push(stepWalk(e[0], e[1]));
        });
        EV.steps.splice.apply(EV.steps, [0, 1].concat(out));        // cette étape est remplacée par le trajet détaillé
        return false;
      };
    }
    function evPush() { for (let i = 0; i < arguments.length; i++) EV.steps.push(arguments[i]); return true; }
    function stepPlace(node, yaw, mode, anim, y) {
      return stepSet(function () {
        EV.x = EVN[node].x; EV.z = EVN[node].z; EV.y = y === undefined ? F : y; EV.yaw = yaw; EV.mode = mode; EV.node = node; evAnim(anim);
        if (mode === 'sit' && node === 'armchair') EV.seatId = 'evChair';
      });
    }

    // ── UN SEUL CORPS : elle entre et sort à pied par la porte, sans disparaître ni réapparaître ──
    // Dehors c'est le corps de evelyn-core.js qui marche (routes, trajets) ; dedans c'est celui-ci. Le passage de relais se fait sur le perron :
    //   • ARRIVÉE  : le corps du dehors s'arrête devant la porte et se cache, celui-ci apparaît au même endroit, ouvre la porte et entre ;
    //   • DÉPART   : celui-ci sort par la porte (se lève, ouvre, marche jusqu'au perron), puis le corps du dehors reprend là, sans saut.
    // Sa dernière position (même sur le perron) est sauvegardée comme le reste (bt_evelyn_pos).
    const HB = DREAM ? {} : (window.BadTherapistHouseBody = window.BadTherapistHouseBody || {});
    HB.departing = false; HB.handoffAt = 0;
    HB.street = function () { if (!avatar || !avatar.visible) return null; const p = toParent(EV.x, EV.z); return { x: p.x, z: p.z }; };     // sa position dans le repère de la rue (point d'Evelyn sur la carte)
    HB.feet = function (v) { if (!avatar || !avatar.visible) return false; avatar.getWorldPosition(v); return true; };     // pour le bouton « Talk » et la bulle (evelyn-core.js)
    let evPrevHome = null, evDepartAt = 0;
    function evHandoff() { if (evDeparting) { evDeparting = false; HB.departing = false; HB.handoffAt = Date.now(); } }
    function evFlow() {
      const home = evelynHome();
      if (evPrevHome === null) {                                         // premier passage : elle reprend où elle était (sur le perron : elle rentre)
        evPrevHome = home;
        if (home && EV.node === 'outside') evPush(stepGoto('w2'));
        return;
      }
      if (home && !evPrevHome) {                                         // elle vient d'arriver devant sa porte
        evHandoff();
        EV.steps.length = 0;
        EV.x = EVN.outside.x; EV.z = EVN.outside.z; EV.y = F; EV.yaw = Math.PI; EV.mode = 'stand'; EV.node = 'outside'; EV.seatId = null;
        evAnim('stand');
        evPush(stepGoto('w2'));
      } else if (!home && evPrevHome) {                                  // elle vient de partir : d'abord elle sort par la porte
        EV.steps.length = 0;
        if (evAvatar) { evDeparting = true; HB.departing = true; evDepartAt = Date.now(); evPush(stepGoto('outside'), stepSet(evHandoff)); }
        else { EV.x = EVN.outside.x; EV.z = EVN.outside.z; EV.mode = 'stand'; EV.node = 'outside'; EV.seatId = null; }
      }
      if (evDeparting && Date.now() - evDepartAt > 45000) evHandoff();   // sécurité : le corps du dehors ne reste jamais caché
      evPrevHome = home;
    }

    const evelynApi = {
      // TÉLÉPORTATION : elle apparaît directement assise dans son fauteuil (début de séance), sans marcher depuis la porte.
      // À appeler AVANT de mettre son lieu (a.loc) à therapist_house : evFlow ne rejoue alors pas l'arrivée par la porte.
      onSwing: function () { return evSwOn; },
      swingTheta: function () { return evTh; },                                 // l'angle de la balançoire, décidé ici (buildNeige le copie sur les cordes)                                  // buildNeige : elle est sur la balançoire (le joueur ne peut pas la prendre)
      swingPose: function (wx, wy, wz) { evSw = { wx: wx, wy: wy, wz: wz }; },  // buildNeige : où est la planche, en coordonnées du monde, à chaque image
      teleportToChair: function () {
        EV.steps.length = 0;
        evDeparting = false; HB.departing = false;
        EV.x = EVN.armchair.x; EV.z = EVN.armchair.z; EV.y = F; EV.yaw = AVATAR_YAW; EV.mode = 'sit'; EV.node = 'armchair'; EV.seatId = 'evChair';
        EV.anim = ''; evAnim('sit');
        evPrevHome = true;
        return true;
      },
      goTo: function (place) { if (!EVN[place]) return false; return evPush(stepGoto(place)); },
      sit: function () {
        return evPush(stepGoto('armchair'), stepFace(AVATAR_YAW), stepPlace('armchair', AVATAR_YAW, 'sit', 'sit'));
      },
      sleep: function (dx) {
        return evPush(stepGoto('bed'), stepSet(function () {
          EV.bedDx = dx || -0.42; EV.x = BED.x + SLEEP_POSE.x + EV.bedDx; EV.z = BED.z + SLEEP_POSE.z; EV.y = F + 0.55 + SLEEP_POSE.y; EV.yaw = SLEEP_POSE.yaw; EV.mode = 'sleep'; EV.node = 'bed'; evAnim('sleep');
        }));
      },
      wake: function () {
        return evPush(stepSet(function () { }), stepGoto('bedside'), stepFace(Math.PI));
      },
      // ⚠ TEMPORAIRE : Mixamo n'a pas d'animation « écrire ». Pour l'instant elle écrit DEBOUT (animation « stand »).
      // Quand tu auras une vraie animation d'écriture : ajoute-la dans AVATAR_ANIMS (write: '...') et remplace 'stand' ci-dessous.
      write: function (text) {
        return evPush(stepGoto('write'), stepFace(Math.PI), stepWait(1.4, 'touch'),
          stepSet(function () { if (text) getEvelynJournal().write(text); }),     // sauvegardé tout de suite, comme ton carnet
          stepWait(4.5, 'touch'));
      },
      erase: function (text) {
        return evPush(stepGoto('write'), stepFace(Math.PI), stepWait(1.2, 'stand'),
          stepSet(function () { getEvelynJournal().erase(text); }), stepWait(3, 'stand'));
      },
      // allumer = animation « ouvrir la porte », éteindre = « fermer la porte » (ce sont les animations dont elle dispose pour l'instant)
      light: function (room, on) {
        const sw = { waiting: 'swWaiting', corridor: 'swCorridor', session: 'swSession', bedroom: 'swBedroom' }[room];
        if (!sw) return false;
        return evPush(stepGoto(sw), stepFace(0), stepWait(1.5, on ? 'openDoor' : 'closeDoor', function () { setLight(room, !!on, 'evelyn'); }, 0.6));
      },
      stop: function () { EV.steps.length = 0; return true; },
      where: function () { return { mode: EV.mode, node: EV.node, busy: EV.steps.length > 0, anim: EV.anim }; },
      nodes: Object.keys(EVN),
      demo: function () {                                           // petit tour pour voir toutes les animations
        evelynApi.light('bedroom', true);
        evelynApi.write('Demo : je note ça avant de dormir.');
        evelynApi.light('bedroom', false);
        evelynApi.sleep();
        return true;
      }
    };

    // ═════════════════════════════════════════════════════════════════
    // PONT GÉNÉRIQUE : Evelyn utilise N'IMPORTE QUEL objet de la maison, exactement comme toi
    // ═════════════════════════════════════════════════════════════════
    // Tout ce que tu peux cliquer est dans ITEMS (portes, tiroir, armoire, interrupteurs, lampes, sièges, lit, papiers, carnet, cheminée...).
    // Evelyn en reçoit la liste AUTOMATIQUEMENT et utilise la MÊME fonction que toi (it.fn) après avoir marché jusqu'à l'objet.
    // Un nouvel objet créé avec addItem(...) apparaît donc tout seul dans sa perception, sans rien changer dans ce bloc.
    // Le jeu est branché sur son cerveau par window.BadTherapistBridges (evelyn-core.js lit ce tableau : capacités, perception, exécution).
    const ROOM_NAME = { waiting: 'waiting room', corridor: 'corridor', session: 'session room', bedroom: 'bedroom', outside: 'outside' };
    const NOT_FOR_HER = { 'bell': 1, 'sit:seat': 1, 'gun': 1, 'playerdiary': 1 };           // la sonnette est dehors, la chaise d'en face est celle des patients
    const evHeard = [];                                          // ce qu'elle a entendu depuis sa dernière réflexion
    const evTouched = {};                                        // objets qu'elle vient d'utiliser elle-même (pas de « quelqu'un a changé... »)
    let evSnap = null;

    function evRoom() { return roomAt(EV.x, EV.z) || 'corridor'; }
    function playerName() { try { const a = window.BadTherapistSociety.registry.actor('player'); return (a && a.name) || 'the player'; } catch (e) { return 'the player'; } }
    function itemLabel(it) { try { return String(it.label ? it.label() : 'USE'); } catch (e) { return 'USE'; } }
    function stateWord(l) {
      if (l === 'OPEN') return 'closed';
      if (l === 'CLOSE') return 'open';
      if (/ON$/.test(l)) return 'off';
      if (/OFF$/.test(l)) return 'on';
      return l.toLowerCase();
    }
    function evItems() {
      const out = [];
      Object.keys(ITEMS).forEach(function (id) {
        const it = ITEMS[id];
        if (!it || NOT_FOR_HER[id]) return;
        if (it.enabled && !it.enabled()) return;
        out.push(it);
      });
      return out;
    }
    function evStates() {
      const o = {};
      evItems().forEach(function (it) { if (it.id.indexOf('paper:') !== 0 && it.id !== 'diary') o[it.id] = itemLabel(it); });
      return o;
    }

    // Un point où elle peut se tenir devant l'objet : on le relie au nœud le plus proche DANS LA MÊME PIÈCE
    function nodeFor(it, standDist, ex, ez) {
      const key = 'it:' + it.id;
      if (EVN[key]) return key;
      const room = it.rooms && it.rooms[0] !== 'outside' ? it.rooms[0] : null;
      let best = null, bd = 1e9;
      Object.keys(EVN).forEach(function (n) {
        if (n.indexOf('it:') === 0 || n === 'outside') return;
        if (room && roomAt(EVN[n].x, EVN[n].z) !== room) return;
        const d = Math.hypot(EVN[n].x - ex, EVN[n].z - ez);
        if (d < bd) { bd = d; best = n; }
      });
      if (!best) { best = 'c2'; bd = Math.hypot(EVN.c2.x - ex, EVN.c2.z - ez); }
      const nx = EVN[best].x, nz = EVN[best].z, d = Math.max(bd, 0.001);
      if (d <= standDist) EVN[key] = { x: nx, z: nz };
      else EVN[key] = { x: ex + (nx - ex) / d * standDist, z: ez + (nz - ez) / d * standDist };
      EDGES.push([best, key]);
      return key;
    }
    function stepFaceTo(x, z) {
      let f = null;
      return function (dt) { if (!f) f = stepFace(Math.atan2(x - EV.x, z - EV.z)); return f(dt); };
    }
    function evBusy() { return EV.steps.length > 0; }

    function evResolve(id) {
      if (ITEMS[id]) return id;
      const low = String(id).toLowerCase();
      const ks = Object.keys(ITEMS).filter(function (k) { return k.toLowerCase() === low || k.split(':').pop().toLowerCase() === low; });
      return ks.length === 1 ? ks[0] : id;
    }
    function evUse(id) {
      id = evResolve(id);
      const it = ITEMS[id];
      if (!it || NOT_FOR_HER[id]) return 'Unknown object: ' + id + '. Use one of the ids listed under "Things you can use".';
      if (!evelynHome()) return 'You cannot do that: you are not in your house.';
      if (it.enabled && !it.enabled()) return 'You cannot use ' + id + ' right now.';
      if (evBusy()) return 'You cannot do that yet: you are still busy with what you were doing.';
      const label = itemLabel(it);
      evTouched[id] = 1;

      // sièges
      if (id.indexOf('sit:') === 0) {
        const sid = id.slice(4), sp = SITS[sid];
        if (!sp) return 'Unknown object: ' + id + '.';
        if (EV.mode === 'sit' && EV.seatId === sid) {
          const sx = sp.x + (sp.stand ? sp.stand.x : 0.8), sz = sp.z + (sp.stand ? sp.stand.z : 0);
          evPush(stepWait(0.7, 'stand'), stepSet(function () { EV.mode = 'stand'; EV.seatId = null; EV.x = sx; EV.z = sz; }));
          return 'You stand up from ' + sid + '.';
        }
        if (seated && seatSpot && seatSpot.id === sid) return 'You cannot sit there: ' + playerName() + ' is sitting there.';
        const yaw = AVATAR_YAW + Math.atan2(sp.dir[0], sp.dir[1]);
        if (sid === 'evChair') evPush(stepGoto('armchair'), stepFace(yaw), stepPlace('armchair', yaw, 'sit', 'sit'));
        else {
          const key = nodeFor(it, 0.001, sp.x, sp.z);
          evPush(stepGoto(key), stepFace(yaw), stepPlace(key, yaw, 'sit', 'sit'), stepSet(function () { EV.seatId = sid; }));
        }
        return 'You walk to ' + sid + ' and sit down.';
      }
      // lit
      if (id === 'bed') {
        if (bedSleep && bedSleep.isSleeping()) return 'You cannot use the bed: ' + playerName() + ' is sleeping in it.';
        if (EV.mode === 'sleep') { evelynApi.wake(); return 'You get out of bed.'; }
        evelynApi.sleep();
        return 'You go to bed and fall asleep. Wake up when you want (use bed again).';
      }
      // papiers : tu lis le texte tout de suite (elle le reçoit dans la réponse)
      if (id.indexOf('paper:') === 0) {
        const p = PAPERS[id.slice(6)];
        if (!p) return 'Unknown object: ' + id + '.';
        evPush(stepGoto(nodeFor(it, 0.7, it.x, it.z)), stepFaceTo(it.x, it.z), stepWait(3, 'stand'));
        return 'You read "' + p.title + '" (' + p.author + '): ' + p.pages.join(' // ').replace(/\s+/g, ' ').slice(0, 900);
      }
      // carnet intime : elle relit ce qu'elle a écrit
      if (id === 'diary') {
        const pages = getEvelynJournal().getPages();
        const txt = pages.filter(function (t) { return t && String(t).trim(); }).slice(-4).join(' // ').replace(/\s+/g, ' ').slice(0, 1200);
        evPush(stepGoto('write'), stepFace(Math.PI), stepWait(2.5, 'stand'));
        return txt ? 'You read your own notebook: ' + txt : 'Your notebook is empty.';
      }
      // tout le reste : elle marche jusqu'à l'objet et fait EXACTEMENT ce que fait ton clic
      const key = nodeFor(it, 0.65, it.x, it.z);
      const anim = (id.indexOf('door') === 0 || id.indexOf('light:') === 0 || id.indexOf('lamp:') === 0 || id === 'fire' || id === 'drawer' || id === 'wardrobe') ? 'openDoor' : 'stand';
      evPush(stepGoto(key), stepFaceTo(it.x, it.z), stepWait(1.4, anim, function () { evActing = true; try { it.fn(); } catch (e) { console.warn('[Evelyn] ' + id, e); } evActing = false; }, 0.6));
      return 'You walk to ' + id + ' and use it (' + label + ').';
    }

    function evShelf() { return bookInfo().map(function (b) { return b.n + ' "' + b.title + '"' + (b.author ? ' by ' + b.author : ''); }); }
    function evReadBook(n) {
      const b = bookInfo().filter(function (x) { return x.n === n; })[0];
      if (!b) return 'Unknown book: ' + n + '. Your shelf has: ' + (evShelf().join(' ; ') || 'no readable book yet') + '.';
      if (!evelynHome()) return 'You cannot do that: you are not in your house.';
      if (evBusy()) return 'You cannot do that yet: you are still busy with what you were doing.';
      evPush(stepGoto('s1'), stepFace(-Math.PI / 2), stepWait(4, 'stand'));
      return 'You take "' + b.title + '" from the shelf and read it: ' + b.pages.join(' // ').replace(/\s+/g, ' ').slice(0, 1200);
    }

    function evPerceive() {
      if (!evelynHome()) return '';
      const L = [], room = evRoom(), asleep = EV.mode === 'sleep', pn = playerName();
      L.push('YOUR HOUSE. You are in your ' + ROOM_NAME[room] + ', ' + (asleep ? 'lying asleep in your bed' : EV.mode === 'sit' ? 'sitting' + (EV.seatId ? ' (' + EV.seatId + ')' : '') : 'standing') + '.');

      // tes sens : tu vois la personne seulement si elle est dans ta pièce ou derrière une porte ouverte
      if (!asleep) {
        if (zone === room) L.push(pn + ' is in the same room as you' + (seated && seatSpot ? ', sitting on ' + seatSpot.id : '') + '.');
        else {
          let through = false;
          Object.keys(doors).forEach(function (did) {
            const dd = doors[did], ir = ITEMS[did] && ITEMS[did].rooms;
            if (ir && ir.indexOf(zone) !== -1 && ir.indexOf(room) !== -1 && (dd.goal || dd.openT > 0.5)) through = true;
          });
          if (through) L.push('You can see ' + pn + ' through an open door (they are in the ' + ROOM_NAME[zone] + ').');
          else if (zone !== 'outside') L.push('You do not see ' + pn + ', but you hear footsteps in your house (the ' + ROOM_NAME[zone] + ').');
        }
        if (bedSleep && bedSleep.isSleeping()) L.push(pn + ' is asleep in your bed.');
      } else L.push('You are asleep: you only notice loud sounds, like the doorbell.');

      // ce qui a changé sans toi (une lumière allumée, une porte ouverte...) : seulement dans ta pièce
      const now = evStates(), here = [];
      if (evSnap) {
        Object.keys(now).forEach(function (id) {
          if (evSnap[id] !== undefined && evSnap[id] !== now[id] && !evTouched[id]) {
            const ir = ITEMS[id] && ITEMS[id].rooms;
            if (ir && ir.indexOf(room) !== -1) here.push(id + ' is now ' + stateWord(now[id]));
          }
        });
      }
      evSnap = now;
      Object.keys(evTouched).forEach(function (k) { delete evTouched[k]; });
      if (here.length) L.push('Someone else changed things near you: ' + here.join(', ') + '.');
      if (evHeard.length) { L.push('You heard: ' + evHeard.join(' ') ); evHeard.length = 0; }

      // ce qu'elle peut utiliser : le détail dans sa pièce, les noms ailleurs
      const byRoom = {};
      evItems().forEach(function (it) { const r = it.rooms && it.rooms[0] ? it.rooms[0] : 'waiting'; (byRoom[r] = byRoom[r] || []).push(it); });
      const parts = [];
      Object.keys(byRoom).forEach(function (r) {
        const mine = r === room || byRoom[r].some(function (it) { return it.rooms.indexOf(room) !== -1; });
        const txt = byRoom[r].filter(function (it) { return mine || r !== 'outside'; }).map(function (it) {
          return mine ? it.id + ' [' + itemLabel(it) + ']' : it.id;
        }).join(', ');
        if (txt) parts.push((mine ? '* ' : '') + ROOM_NAME[r] + ': ' + txt);
      });
      L.push('Things you can use (use_here {"object":"id"}; the word in [brackets] is what happens when you use it; * = where you are):\n' + parts.join('\n'));
      const shelf = evShelf();
      if (shelf.length) L.push('Your bookshelf (read_book {"n":number}): ' + shelf.join(' ; ') + '.');
      return L.join('\n');
    }

    const BRIDGES = DREAM ? [] : (window.BadTherapistBridges = (window.BadTherapistBridges || []).filter(function (b) { return b && b.id !== 'evelyn-house'; }));
    BRIDGES.push({
      id: 'evelyn-house',
      actor: 'evelyn',
      active: evelynHome,
      actions: ['use_here', 'read_book', 'diary_write', 'diary_read'],
      capabilities: function () {
        return [
          '- use_here {"object":"object_id"} : use one of the objects of YOUR HOUSE listed under "Things you can use", exactly like a person would: open or close a door, the drawer or the wardrobe; switch a light, a lamp or the fire on or off; sit down on a seat or stand up from it; go to bed or get up; read a paper. You walk there first (a few seconds).',
          '- read_book {"n":3} : take book number n from your bookshelf and read it.',
          '- diary_write {"text":"..."} : write in your private notebook (it is yours: nobody reads it unless they open it). Use it for what you do not want to forget.',
          '- diary_read {} : read what you wrote in your notebook.'
        ];
      },
      perceive: evPerceive,
      run: function (id, a) {
        a = a || {};
        if (id === 'use_here') return evUse(String(a.object || ''));
        if (id === 'read_book') return evReadBook(Number(a.n));
        if (id === 'diary_write') {
          if (!a.text) return 'You cannot write nothing.';
          if (!evelynHome()) return 'You cannot do that: you are not in your house.';
          if (evBusy()) return 'You cannot do that yet: you are still busy with what you were doing.';
          evelynApi.write(new Date().toLocaleDateString() + ' ' + new Date().toTimeString().slice(0, 5) + ' — ' + String(a.text).slice(0, 600));
          return 'You go to your desk and write in your notebook.';
        }
        if (id === 'diary_read') return evUse('diary');
        return 'Unknown action: ' + id;
      }
    });

    // Ce qu'elle entend : la sonnette (même si elle dort), puis son cerveau est réveillé
    if (!DREAM) window.addEventListener('badtherapist:doorbell', function (ev) {
      const by = ev && ev.detail && ev.detail.by;
      if (by === 'evelyn' || !evelynHome() || introPhase === 'swing') return;
      evHeard.push('The doorbell just rang: someone is at your front door.');
      try { window.BadTherapistSociety.brains.wake('evelyn', true, 'event'); } catch (e) { }
    });

    // Son cerveau est coupé (plus d'API / quota) : elle s'arrête là où elle est, sans disparaître. L'animation « off » sert si le fichier existe.
    if (!DREAM) window.addEventListener('badtherapist:brain-status', function (ev) {
      const online = !(ev && ev.detail && ev.detail.online === false);
      if (!online) { EV.steps.length = 0; if (EV.mode === 'stand') evAnim('off'); }
      else if (EV.anim === 'off') evAnim('stand');
    });

    if (!DREAM) window.addEventListener('badtherapist:evelyn-do', function (ev) {
      const d = (ev && ev.detail) || {};
      if (d.action === 'sleep') evelynApi.sleep();
      else if (d.action === 'wake') evelynApi.wake();
      else if (d.action === 'sit') evelynApi.sit();
      else if (d.action === 'stand') { if (EV.mode === 'sit') evelynApi.goTo('s1'); }      // fin de séance : elle se lève
      else if (d.action === 'write') evelynApi.write(d.text);
      else if (d.action === 'erase') evelynApi.erase(d.text);
      else if (d.action === 'light') evelynApi.light(d.room, d.on);
      else if (d.action === 'goto') evelynApi.goTo(d.place);
      else if (d.action === 'stop') evelynApi.stop();
    });

    // ═══════════════════════════════════════════════════════════════════════════════════════════
    // ═══ L'ACCUEIL D'EVELYN (neige) : balançoire -> elle t'appelle -> elle propose -> salle d'attente -> séance ═══
    // ═══════════════════════════════════════════════════════════════════════════════════════════
    // Tout ce qui précède la séance est ÉCRIT À L'AVANCE (aucun appel à l'IA). L'IA ne parle que dans la séance (EvelynTherapy).
    //   phase « swing »    : première fois (ou tant que tu n'as pas accepté) : elle joue sur la balançoire, t'appelle, te propose une thérapie. Refuser = elle reste là.
    //   phase « accepted » : elle descend, marche jusqu'à sa maison, allume la salle de séance et s'installe pendant que tu attends ; puis elle t'invite.
    //                         Tu t'assois en face d'elle : la séance s'ouvre ; tu te lèves : c'est fini.
    //   phase « done »     : la séance a eu lieu. Elle vit chez elle ; si tu t'assois en face d'elle, elle te propose une nouvelle séance.
    // Sauvegardé dans « neige.accueil » (déclaré dans save-data.js : export, import, Firebase).
    const SWING_SIT_DY = 0.42;           // à régler : de combien le bassin est au-dessus des pieds assis (plus grand = elle s'enfonce dans la planche)
    const TEXT_LANG = 'en';      // 'en' = toujours anglais (le jeu est en anglais) ; 'fr' = toujours français ; 'auto' = selon la langue du navigateur
    const ADMIN_FR = (function () { try { const L = localStorage.getItem('neige.lang'); if (L === 'en') return false; if (L === 'fr') return true; return localStorage.getItem('bt_sync_on') === '1' || localStorage.getItem('bt_fr') === '1'; } catch (e) { return false; } })();
    const FR = ADMIN_FR || TEXT_LANG === 'fr' || (TEXT_LANG === 'auto' && /^fr/i.test((typeof navigator !== 'undefined' && navigator.language) || 'en'));
    const TXT = FR ? {
      call: 'Oh… quelqu\'un d\'autre.',
      talk: ["Oh, bonjour.", "Je suis thérapeute.", "Tu veux entrer ?"],
      again: 'Tu as réfléchi ?',
      yes: 'Je viens', no: 'Pas maintenant',
      refuse: 'Comme tu veux.',
      accept: ['Bien.', 'Je prépare tout.'],
      wait: 'Attends ici.', waitRoom: 'Attends-moi dans la petite salle, près de la porte.',
      sleepYes: 'D\'accord, dormons', sleepNo: 'Plus tard',
      tech: ['Je suis désolée…', 'Je ne peux pas commencer la séance.', 'Un souci technique.'],
      stormFall: ['Oh… écoute.', 'Le vent a tourné.'],
      stormInvite: ['Il fait déjà nuit, et une tempête se lève.', 'Personne ne devrait marcher là-dehors ce soir.', 'Reste ici, avec moi. Cette maison est sûre.'],
      stormNag: ['La nuit passera vite si tu dors.', 'Repose-toi, même un peu.', 'Mon lit est assez grand pour deux. Vraiment.', 'Si tu ne dors pas, la nuit ne finira pas.', 'La tempête ne s\'arrêtera pas tant que nous resterons éveillés.', 'S\'il te plaît. Ferme les yeux un moment.'],
      stormSleep: ['Je vais dormir, maintenant.', 'Tu peux me rejoindre dans ma chambre, quand tu veux.'],
      stormMorning: ['Bonjour.', 'La tempête est partie.'],
      // ── nuit de tempête : on tire au hasard dans chaque liste, sans jamais retomber deux fois de suite sur la même (voir pickFresh) ──
      sleepAsk: [["Il est tard.", "On dort ?"], ["La tempête est forte.", "Tu veux dormir ?"], ["Je suis fatiguée.", "Et toi ?"]],
      sleepGo: [["Bien. Je t’attends."], ["Merci. À tout de suite."], ["D’accord. Viens quand tu veux."]],
      stayUp: [['D’accord.', 'Je reste encore un peu debout.'], ['Très bien. Moi non plus, je n’ai pas encore sommeil.'], ['Comme tu veux. Je reste éveillée un moment.']],
      sleepLater: [
        ['Comme tu voudras.', 'Ma chambre est ouverte, si tu changes d’avis.'],
        ['Alors je vais me coucher.', 'La nuit ne finira pas sans toi, c’est tout.'],
        ['Je ne te force pas. Je vais dormir.', 'Il y aura de la place à côté de moi.']
      ],
      morningNews: [
        ['Bonjour. Tu as réussi à dormir ?'],
        ['Ah, te voilà. Comment tu te sens, ce matin ?'],
        ['La tempête est partie. Et toi, ça va mieux ?'],
        ['Tu as les yeux de quelqu’un qui a beaucoup rêvé.']
      ],
      morningGun: [["Regarde dans mon placard, sous mes vêtements."], ["Regarde dans mon placard, sous mes vêtements."], ["Regarde dans mon placard, sous mes vêtements."]],
      morningSwing: [["La balançoire est dehors, si tu veux."], ["La balançoire est dehors, si tu veux."], ["La balançoire est dehors, si tu veux."], ["La balançoire est dehors, si tu veux."]],
      swingHint: ["La balançoire est dehors."],
      stormHint: 'Evelyn dort.',
      zzz: 'Zzz… zzz…',
      invite: 'Tu peux venir.',
      room: 'Tu veux qu\'on parle un moment ?', roomNo: 'D\'accord. Prends ton temps.',
      room_names: { waiting: 'la salle d\'attente', corridor: 'le couloir', session: 'la salle de séance', bedroom: 'ta chambre', fire: 'la cheminée' },
      lamp: 'une lampe', on: 'allumé', off: 'éteint', opened: 'ouvert', closed: 'fermé',
      doors: { 'door:front': 'la porte d\'entrée', 'door:session': 'la porte de la salle de séance', 'door:bedroom': 'la porte de ta chambre', 'door:p1': 'la porte de la salle d\'attente', wardrobe: 'ton placard', drawer: 'le tiroir' },
      sawLight: function (on, what) { return 'Il a ' + on + ' la lumière de ' + what + '.'; },
      sawDoor: function (st, what) { return 'Il a ' + st + ' ' + what + '.'; },
      jOpen: 'Il a ouvert ton carnet intime.', jWrite: 'Il a écrit dans ton carnet intime.',
      story: 'Tu as rencontré cette personne sur la balançoire, dans la neige. Elle voyage de monde en monde. Tu lui as parlé de ton inquiétude (l\'équilibre du monde est abîmé, deux personnes auraient disparu avec leur corps, peut-être à cause du livre d\'un sorcier qui échange les apparences) et tu lui as dit que pour avancer il faut apprendre à se connaître. Elle semblait perdue : tu l\'as invitée chez toi pour parler. Tu ne le présentes pas comme un « traitement » : tu es simplement quelqu\'un qui s\'y connaît en pensées.'
    } : {
      call: 'Oh... someone else.',
      talk: ["Oh, hello.", "I am a therapist.", "Would you like to come in?"],
      again: 'Did you think about it?',
      yes: 'I will come', no: 'Not now',
      refuse: 'As you wish.',
      accept: ['Good.', 'I will get things ready.'],
      wait: 'Wait here.', waitRoom: 'Wait for me in the small room by the door.',
      sleepYes: 'Yes, let us sleep', sleepNo: 'Later',
      tech: ['I am sorry...', 'I cannot start the session.', 'A technical problem.'],
      stormFall: ['Oh... listen.', 'The wind has changed.'],
      stormInvite: ['It is already dark, and a storm is breaking.', 'Nobody should walk out there tonight.', 'Stay here, with me. This house is safe.'],
      stormNag: ['The night will pass quickly if you sleep.', 'Rest, even a little.', 'My bed is big enough for two. Truly.', 'If you do not sleep, the night will not end.', 'The storm will not stop while we both stay awake.', 'Please. Just close your eyes for a while.'],
      stormSleep: ['I am going to sleep now.', 'You can still join me in my bedroom, whenever you want.'],
      stormMorning: ['Good morning.', 'The storm is gone.'],
      // ── the storm night: one entry is drawn at random from each list, never the same one twice in a row (see pickFresh) ──
      sleepAsk: [["It is late.", "Shall we sleep?"], ["The storm is strong.", "Do you want to sleep?"], ["I am tired.", "Are you?"]],
      sleepGo: [["Good. I will wait."], ["Thank you. See you soon."], ["All right. Come when you like."]],
      stayUp: [['All right.', 'I will stay up a little longer.'], ['Fine. I am not sleepy yet either.'], ['As you like. I will stay awake for a while.']],
      sleepLater: [
        ['As you like. I will not wait any longer.', 'My room is open if you change your mind.'],
        ['Then I am going to bed.', 'The night will not end without you, that is all.'],
        ['I will not force you. I am going to sleep.', 'There will be room beside me.']
      ],
      morningNews: [
        ['Good morning. Did you manage to sleep?'],
        ['Ah, there you are.'],
        ['The storm is gone.'],
        ['You have the eyes of someone who dreamed a lot.']
      ],
      morningGun: [["Look in my wardrobe, under my clothes."], ["Look in my wardrobe, under my clothes."], ["Look in my wardrobe, under my clothes."]],
      morningSwing: [["The swing is outside, if you like."], ["The swing is outside, if you like."], ["The swing is outside, if you like."], ["The swing is outside, if you like."]],
      swingHint: ["The swing is outside."],
      stormHint: 'Evelyn is asleep. There is room beside her.',
      zzz: 'Zzz... zzz...',
      invite: 'You can come in. Sit facing me, slowly.',
      room: 'Would you like to talk for a while?', roomNo: 'All right. Take your time.',
      room_names: { waiting: 'the waiting room', corridor: 'the corridor', session: 'the session room', bedroom: 'your bedroom', fire: 'the fireplace' },
      lamp: 'a lamp', on: 'turned on', off: 'turned off', opened: 'opened', closed: 'closed',
      doors: { 'door:front': 'the front door', 'door:session': 'the session room door', 'door:bedroom': 'your bedroom door', 'door:p1': 'the waiting room door', wardrobe: 'your wardrobe', drawer: 'the drawer' },
      sawLight: function (on, what) { return 'They ' + on + ' the light in ' + what + '.'; },
      sawDoor: function (st, what) { return 'They ' + st + ' ' + what + '.'; },
      jOpen: 'They opened your private journal.', jWrite: 'They wrote in your private journal.',
      story: 'You met this person on the swing, in the snow. They travel from world to world. You told them about your worry (the balance of the world is damaged, two people supposedly vanished with their bodies, maybe because of a sorcerer\'s book that swaps appearances) and that to move forward one must learn to know oneself. They seemed lost: you invited them to your house to talk. You do not present it as "treatment": you are simply someone who knows about thoughts.'
    };
    // ═════════ NOUVEAU SCÉNARIO : textes (tirés au hasard, jamais la même réplique deux fois de suite) ═════════
    Object.assign(TXT, FR ? {
      talk: ["Oh, un visiteur.", "Une tempête arrive.", "Tu viens chez moi ?"],
      accept: ['Bien.', 'Suis-moi.'],
      makeHome: ['Fais comme chez toi.', 'Attends-moi dans le salon.'],
      stormFall: ['Oh… écoute.', 'La tempête vient de tomber.'],
      therapist: ['En attendant… je dois te dire quelque chose.', 'Je suis thérapeute.', 'Si tu veux, je peux te faire une séance aujourd’hui.', 'Seulement si tu en as envie.'],
      therapistYes0: 'Oui, pourquoi pas', therapistNo0: 'Non, merci',
      therapistYes: ['Bien.', 'Installe-toi sur la chaise en face de moi quand tu es prêt.'],
      therapistNo: ['Pas de souci. Une autre fois, peut-être.'],
      story: 'Tu as rencontré cette personne sur la balançoire, dans la neige. Cela faisait très longtemps que tu n’avais pas eu de visiteur. Tu lui as dit qu’une tempête se préparait cette nuit et tu l’as invitée chez toi ; la tempête est tombée quand elle est entrée. Ensuite tu lui as dit que tu es thérapeute et tu lui as proposé une séance gratuite.'
    } : {
      talk: ["Oh, a visitor.", "A storm is coming.", "Will you come inside?"],
      accept: ['Good.', 'Follow me.'],
      makeHome: ['Make yourself at home.', 'Wait for me in the living room.'],
      stormFall: ['Oh… listen.', 'The storm has just broken.'],
      therapist: ['While we wait… I should tell you something.', 'I am a therapist.', 'If you would like, I can give you a session today.', 'Only if you want to.'],
      therapistYes0: 'Yes, why not', therapistNo0: 'No, thank you',
      therapistYes: ['Good.', 'Sit in the chair across from me when you are ready.'],
      therapistNo: ['No problem. Maybe another time.'],
      story: 'You met this person on the swing, in the snow. It had been a very long time since you had a visitor. You told them a storm was coming that night and invited them to your house; the storm broke as they came in. Then you told them you are a therapist and offered them a free session.'
    });
    // listes de répliques : on en tire une au hasard (jamais la même deux fois de suite)
    const S = FR ? {
      again: ['Tu as changé d’avis ?', 'La tempête approche. Tu viens ?', 'La porte reste fermée tant que tu n’as pas dit oui.', 'Moi, je peux attendre. Le vent, non.'],
      refuse: ['Comme tu veux.', 'Je comprends.', 'Très bien. Je vais me balancer encore un peu.'],
      songs: ['♪ la… la la… ♪', '♪ la neige tombe, tombe… ♪', '♪ hmm… hmm hmm… ♪', '♪ le vent appelle… ♪'],
      insist: ['Tu es sûr ? Le ciel tourne.', 'Tu peux encore changer d’avis, tu sais.', 'Ça ne va plus tarder.'],
      follow: ['Par ici.', 'Viens, ne reste pas derrière.', 'Suis-moi, ce n’est pas loin.'],
      swingNear: ['Oui ? Je peux t’aider ?', 'Tu voulais me dire quelque chose ?', 'Tu n’es pas d’ici, n’est-ce pas ?', 'La balançoire est plus agréable qu’elle n’en a l’air.'],
      swingFar: ['Approche-toi, je ne t’entends pas d’ici.', 'Viens un peu plus près, n’aie pas peur.', 'Tu peux venir jusqu’ici, je ne mords pas.'],
      refusedClick: ['Je t’ai dit ce que j’avais à dire.', 'Je ne te force à rien.', 'Fais comme tu veux. Moi, je reste ici.'],
      bellComing: 'On a sonné ? J’arrive.',
      bellFirst: ['Tu as sonné. Me voilà.', 'La tempête se lève cette nuit.', 'Tu veux passer la nuit chez moi, à l’abri ?'],
      bellAgain: ['Tu as sonné. Tu as changé d’avis ?', 'La tempête approche.'],
      bellRefuse: ['D’accord.', 'Comme tu veux.'],
      bye: ['C’est tout pour aujourd’hui.', 'Merci d’avoir parlé avec moi.', 'Repose-toi un peu.']
    } : {
      again: ['Have you changed your mind?', 'The storm is getting closer. Will you come?', 'The door stays locked until you say yes.', 'I can wait. The wind cannot.'],
      refuse: ['As you like. The door will stay locked, then.', 'I understand.', 'Very well.'],
      songs: ['♪ la… la la… ♪', '♪ snow falls, snow falls… ♪', '♪ hmm… hmm hmm… ♪', '♪ the wind is calling… ♪'],
      insist: ['Are you sure? The sky is turning.', 'You can still change your mind, you know.', 'It will not be long now.'],
      follow: ['This way.', 'Come, do not stay behind.', 'Follow me, it is not far.'],
      swingNear: ['Yes? Can I help you?', 'Did you want to tell me something?', 'You are not from around here, are you?', 'The swing is nicer than it looks.'],
      swingFar: ['Come closer, I cannot hear you from there.', 'Come a little nearer, do not be afraid.', 'You can come over here, I do not bite.'],
      refusedClick: ['I have said what I had to say.', 'I am not forcing you.', 'Do as you like. I am staying here.'],
      bellComing: 'Someone rang? I am coming.',
      bellFirst: ['You rang. Here I am.', 'A storm is gathering tonight.', 'Do you want to spend the night at my house, out of the storm?'],
      bellAgain: ['You rang. Have you changed your mind?', 'The storm is getting closer.'],
      bellRefuse: ['Very well.', 'As you like.'],
      bye: ['That is all for today.', 'Thank you for talking with me.', 'Rest a little. We will continue another day.']
    };
    // ses réactions hors ligne : [calme, agacée, en colère] — l’humeur monte si tu insistes, et retombe avec le temps
    const R = FR ? {
      click: [['Oui ? Je t’écoute.', 'Hm ? Tu voulais quelque chose ?', 'Je suis là.', 'Tu peux simplement me parler.'], ['Oui, je suis là. Pas besoin de me pousser.', 'Arrête de me toucher, s’il te plaît.', 'Je t’ai entendu la première fois.'], ['Ça suffit !', 'Stop. Je ne suis pas une sonnette.', 'Si tu veux quelque chose, dis-le.']],
      drawer: [['Tu cherches quelque chose ?', 'Ce tiroir est à moi, mais… bon.'], ['C’est mon tiroir. S’il te plaît.', 'Tu fouilles toujours chez les autres ?'], ['Laisse mes affaires tranquilles.', 'Ça suffit. Referme-le.']],
      journal: [['C’est mon carnet intime.', 'Ce n’est qu’un carnet… mais il est à moi.'], ['Ne lis pas mon carnet, s’il te plaît.', 'Je préférerais que tu ne le fasses pas.'], ['Ce carnet est PRIVÉ. Repose-le.', 'Comment oses-tu.']],
      light: [['Tiens, tu as trouvé l’interrupteur.', 'La lumière est à toi aussi.'], ['J’utilisais cette lumière.', 'Tu peux arrêter de jouer avec les lumières ?'], ['Les lumières ! Laisse-les tranquilles !', 'C’est ma maison. Arrête ça.']],
      locked: [['Cette porte est verrouillée.', 'Ma chambre est privée. Désolée.'], ['J’ai dit que cette chambre est privée.', 'La porte est fermée à clé, arrête d’essayer.'], ['ARRÊTE d’essayer d’ouvrir ma porte !', 'C’est MA chambre. Pas la tienne.']],
      sitspam: [['Assis, debout… tu es bien installé ?', 'Prends ton temps pour t’installer.'], ['Décide-toi, s’il te plaît.', 'Tu te relèves sans arrêt.'], ['Assieds-toi ou pars.', 'Assez de monter et descendre !']],
      idle: [['Tu es bien silencieux.', 'Quelque chose te préoccupe ?', 'On peut simplement rester assis, si tu veux.'], ['Tu restes planté là depuis longtemps.', 'Dis quelque chose, ou fais quelque chose.'], ['Tu vas rester là toute la nuit ?', 'Dis quelque chose ! N’importe quoi !']]
    } : {
      click: [['Yes? I am listening.', 'Hm? Did you want something?', 'I am here.', 'You can just talk to me, you know.'], ['Yes, I am here. You do not need to poke me.', 'Please stop poking me.', 'I heard you the first time.'], ['Enough!', 'Stop it. I am not a doorbell.', 'If you want something, say it.']],
      drawer: [['Looking for something?', 'That drawer is mine, but… all right.'], ['That is my drawer. Please.', 'Do you always go through other people’s things?'], ['Leave my things alone.', 'That is enough. Close it.']],
      journal: [['That is my private journal.', 'It is only a notebook… but it is mine.'], ['Please do not read my journal.', 'I would rather you did not.'], ['That journal is PRIVATE. Put it down.', 'How dare you.']],
      light: [['Oh, you found the switch.', 'The light is yours to use as well.'], ['I was using that light.', 'Could you stop playing with the lights?'], ['The lights! Leave them alone!', 'This is my house. Stop that.']],
      locked: [['That door is locked. It is my room.', 'My room is private. Sorry.'], ['I said that room is private.', 'The door is locked, please stop trying.'], ['STOP trying to open my door!', 'That is MY room. Not yours.']],
      sitspam: [['Sit down, stand up… are you comfortable?', 'Take your time to settle.'], ['Please decide. Sitting, standing, sitting…', 'You keep getting up. Is something wrong?'], ['Either sit or leave. I cannot work like this.', 'Enough getting up and down!']],
      idle: [['You are very quiet.', 'Is something on your mind?', 'We can simply sit, if you want.'], ['You have been standing there a long time.', 'Say something, or do something.'], ['Are you going to stand there all night?', 'Say something! Anything!']]
    };
    // ce qu'elle écrit dans son carnet : la date + UNE pensée, jamais la même deux fois de suite, parfois sur ce que tu as fait chez elle
    const DIARY = FR ? {
      general: ['La maison paraît plus grande quand quelqu’un d’autre est dedans.', 'J’écoute toujours le vent.', 'Je me demande combien de personnes se sont assises sur cette chaise avant moi.', 'La balançoire bougeait encore toute seule ce matin.', 'Certains jours, je ne sais pas si j’écoute ou si j’attends seulement.', 'Je devrais ouvrir la fenêtre plus souvent.', 'La neige ne fond pas.', 'Mes mains se souviennent d’écrire bien après que ma tête a oublié pourquoi.', 'C’est étrange d’être attendue, même pour une heure.', 'Je crois que j’ai plus peur du silence que de tout le reste.', 'Je pense encore à Chippy.'],
      light: ['Quelqu’un a changé les lumières de ma maison.', 'On a touché à la lumière aujourd’hui.'],
      door: ['Une porte était ouverte alors que je l’avais fermée.', 'On a ouvert une porte chez moi.'],
      journal: ['Je crois qu’on a regardé ce carnet.', 'Mon carnet n’était plus tout à fait comme je l’avais laissé.'],
      drawer: ['Quelqu’un a fouillé mon tiroir.', 'On a ouvert mon tiroir.'],
      session: ['Nous avons parlé aujourd’hui.', 'Une séance aujourd’hui.'],
      storm: ['La tempête est tombée fort ce soir.', 'Dehors, tout hurle.']
    } : {
      general: ['The house feels larger when someone else is in it.', 'I keep listening for the wind.', 'I wonder how many people have sat in that chair before me.', 'The swing was moving by itself again this morning.', 'Some days I cannot tell whether I am listening or only waiting.', 'I should open the window more often.', 'The snow does not melt.', 'My hands remember how to write long after my head forgets why.', 'It is strange to be expected, even for an hour.', 'I think I am more afraid of the silence than of anything else.', 'I keep thinking about Chippy.'],
      light: ['Someone changed the lights in my house.', 'The light was touched today.'],
      door: ['A door was open that I had closed.', 'A door was opened in my house.'],
      journal: ['I think someone looked at this journal.', 'My journal was not quite how I left it.'],
      drawer: ['Somebody went through my drawer.', 'My drawer was opened.'],
      session: ['We talked today.', 'A session today.'],
      storm: ['The storm came down hard tonight.', 'Everything howls outside.']
    };
    // humeur : 0 calme, 1 agacée, 2 en colère ; elle retombe d'un cran par minute
    const MOOD = { v: 0, at: 0, last: '' };
    function moodTick() { if (MOOD.v > 0 && performance.now() - MOOD.at > 60000) { MOOD.v--; MOOD.at = performance.now(); } }
    function moodUp() { MOOD.v = Math.min(2, MOOD.v + 1); MOOD.at = performance.now(); }
    function pickFresh(key, arr) {                                  // une réplique au hasard, jamais la même que la fois d'avant (même après avoir rechargé la page)
      let m = {}; try { m = JSON.parse(localStorage.getItem('neige.lastlines') || '{}') || {}; } catch (e) { m = {}; }
      let i = Math.floor(Math.random() * arr.length);
      if (arr.length > 1 && i === m[key]) i = (i + 1 + Math.floor(Math.random() * (arr.length - 1))) % arr.length;
      m[key] = i; try { localStorage.setItem('neige.lastlines', JSON.stringify(m)); } catch (e) { /* rien */ }
      return arr[i];
    }
    function freeSessions() { try { return localStorage.getItem('neige.free') === '1'; } catch (e) { return false; } }     // il a déjà pris la balançoire : plus de quête, plus de limite
    function morningLines() {                                         // le matin : des nouvelles, le revolver (s'il n'est pas déjà pris), la balançoire
      let gun = false; try { gun = localStorage.getItem('neige.gun') === '1'; } catch (e) { /* rien */ }
      return [].concat(pickFresh('mNews', TXT.morningNews), gun ? [] : pickFresh('mGun', TXT.morningGun), pickFresh('mSwing', TXT.morningSwing));
    }
    function pickLine(arr) {
      let l = arr[Math.floor(Math.random() * arr.length)];
      if (arr.length > 1 && l === MOOD.last) l = arr[(arr.indexOf(l) + 1) % arr.length];
      MOOD.last = l; return l;
    }
    const INTRO_KEY = 'neige.accueil', EVSTATE_KEY = 'neige.evelyn', CHOICES_KEY = 'neige.choices';
    function choiceGet() { try { const o = JSON.parse(localStorage.getItem(CHOICES_KEY) || 'null'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
    function choiceBump(k) { try { const o = choiceGet(); o[k] = (o[k] || 0) + 1; o.at = Date.now(); localStorage.setItem(CHOICES_KEY, JSON.stringify(o)); introSave(introPhase); } catch (e) { /* stockage refusé */ } }       // tes choix : combien de fois tu as refusé / accepté / sonné
    function introLoad() { try { const o = JSON.parse(localStorage.getItem(EVSTATE_KEY) || localStorage.getItem(INTRO_KEY) || localStorage.getItem('bt_evelyn_neige') || 'null'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
    function introSave(ph) { try { const at = Date.now(), bed = bedOpen ? 1 : 0; localStorage.setItem(INTRO_KEY, JSON.stringify({ phase: ph, at: at, bed: bed })); localStorage.setItem(EVSTATE_KEY, JSON.stringify({ v: 1, phase: ph, at: at, bed: bed, refused: choiceGet().refused || 0 })); } catch (e) { /* stockage refusé */ } }     // neige.evelyn = l'état d'Evelyn
    let bedOpen = !!introLoad().bed, evActing = false, bedChecked = false;
    bedroomLocked = function () { return !bedOpen && !evActing; };
    frontLocked = function () { return introPhase === 'swing' && !evActing; };     // fermée tant que tu n'as pas accepté
    let introPhase = introLoad().phase; if (introPhase === 'accepted') introPhase = 'done'; else if (introPhase !== 'done') introPhase = 'swing';   // Evelyn se souvient : acceptée ou séance finie = elle reste chez elle ; sinon elle est sur la balançoire   // seule une séance TERMINÉE est retenue ; accepter sans aller au bout, ou recharger la page, ramène Evelyn sur la balançoire
    const IN = { s: 'boot', t: 0, life: 0, talkUntil: 0, far: false, jOpen: false, jLen: 0, lastObs: '', lastObsAt: 0, gy: 0 };
    let evSwOn = false, evSw = null, evTh = 0;
    window.__evelyn = function () {                                 // F12 : __evelyn() -> où est-elle, visible ou non
      const w = new THREE.Vector3(); if (avatar) avatar.getWorldPosition(w);
      return { etat: IN.s, phase: introPhase, surBalancoire: evSwOn, EV: { x: EV.x, y: EV.y, z: EV.z, mode: EV.mode, node: EV.node }, avatarCharge: !!evAvatar, avatarErreur: avatarError || null, visible: avatar ? avatar.visible : null, mondeXYZ: [w.x, w.y, w.z], maisonY: h.rotation.y };
    };
    const _v = new THREE.Vector3();

    // ── la bulle d'Evelyn : au-dessus de sa tête, répliques courtes, « Next » pour la suite ──
    let sayEl = null, sayState = null, sayPlaced = 0;
    const SAY_TOP = false;      // sa parole (hors séance) est un sous-titre EN HAUT de l'écran ; false = ancienne bulle au-dessus de sa tête
    const sayV = new THREE.Vector3();
    function sayVisible() { return !!(sayEl && sayState && sayEl.style.display !== 'none'); }
    function sayBox() {
      if (sayEl) return sayEl;
      sayEl = document.createElement('div');
      sayEl.style.cssText = 'position:fixed;left:0;top:0;z-index:215;display:none;transform:translate(-50%,-100%);width:max-content;max-width:min(300px,86vw);box-sizing:border-box;background:#050505;border:3px solid #f2f2f2;padding:10px 12px;color:#f2f2f2;font-family:"Press Start 2P",monospace;text-align:center';
      sayEl.innerHTML = '<div class="t" style="font-size:10px;line-height:1.8"></div><div class="c" style="display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:8px"></div>';
      document.body.appendChild(sayEl);
      setInterval(function () { if (sayState && performance.now() - sayPlaced > 500) sayEl.style.display = 'none'; }, 300);   // tu as quitté la neige : la bulle disparaît
      return sayEl;
    }
    function evHideSay() { sayState = null; if (sayEl) sayEl.style.display = 'none'; }
    function evSpeaking() { return !!sayState && performance.now() < IN.talkUntil; }       // une bulle est affichée et sa réplique vient d'être dite
    function sayButton(label, fn) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
      b.style.cssText = 'background:transparent;border:2px solid #888;color:#f2f2f2;font-family:inherit;font-size:9px;padding:8px 10px;cursor:pointer';
      b.addEventListener('click', function (e) { e.stopPropagation(); fn(); });
      sayEl.querySelector('.c').appendChild(b);
    }
    function sayRender() {                     // elle parle toute seule ; des boutons seulement quand elle attend une réponse
      const st = sayState, line = st.lines[st.i], last = st.i === st.lines.length - 1;
      sayEl.querySelector('.t').textContent = line;
    if (window.evSpeak) window.evSpeak(line);
      try { if (window.EvelynTherapy && window.EvelynTherapy.dit) window.EvelynTherapy.dit('toi', line); } catch (e) { /* rien */ }
      sayEl.querySelector('.c').innerHTML = '';
      st.seen = 0;
      IN.talkUntil = performance.now() + Math.min(6000, 1200 + line.length * 55);
      if (last && st.choices) st.choices.forEach(function (label, i) { sayButton((i + 1) + '. ' + label, function () { sayChoose(i); }); });
    }
    function sayTick(ms) {                     // le temps de lecture ne compte que pendant que la bulle est à l'écran
      const st = sayState; st.seen += ms;
      if (st.seen < 1600 + st.lines[st.i].length * 60) return;
      if (st.i < st.lines.length - 1) { st.i++; sayRender(); }
      else if (!st.choices) evHideSay();
    }
    function sayChoose(i) {
      const st = sayState;
      if (!st || !st.choices || st.i < st.lines.length - 1) return;
      evHideSay(); st.onPick(i);
    }
    function evSay(text, choices, onPick, o) {
      sayBox();
      sayState = { lines: [].concat(text), i: 0, choices: choices && choices.length ? choices : null, onPick: onPick, seen: 0, direct: !!(o && o.direct) };
      sayPlaced = performance.now();
      sayRender();
    }
    function sayOccluded() {                                       // pas dans la même pièce : on ne voit sa bulle que par une porte ouverte
      const a = roomAt(playerL.x, playerL.z), b = roomAt(EV.x, EV.z);
      if (a === b) return false;
      if (evSwOn && !a) return false;                              // dehors, elle est sur la balançoire
      const ks = Object.keys(doors);
      for (let i = 0; i < ks.length; i++) {
        const d = doors[ks[i]];
        if (!d || !d.goal || d.openT < 0.4) continue;
        if (Math.hypot(playerL.x - d.cx, playerL.z - d.zc) < 3.2 && Math.hypot(EV.x - d.cx, EV.z - d.zc) < 4) return false;
      }
      return true;
    }
    function evPlaceSay() {
      if (!sayState) return;
      const now = performance.now(), ms = Math.min(200, now - sayPlaced); sayPlaced = now;
      let shown = !!avatar && avatar.visible && !talk.isOpen() && !reader.isOpen() && !evJ.isOpen(), close = false;
      if (shown) {                             // seulement si tu la regardes : sa tête doit être dans l'image
        avatar.getWorldPosition(sayV);
        close = Math.hypot(sayV.x - camera.position.x, sayV.z - camera.position.z) < 2.6;     // tout près : la bulle passe en sous-titre en bas de l'écran (elle cachait son visage)
        sayV.y += EV.mode === 'sit' ? 1.6 : EV.mode === 'sleep' ? 1.2 : 2.0;
        const far = sayV.distanceTo(camera.position) > 18;
        const blocked = sayOccluded();
        sayV.project(camera);
        shown = SAY_TOP ? (!far && (!blocked || !!(sayState && sayState.direct))) : (!far && !blocked && sayV.z < 1 && (close || (Math.abs(sayV.x) < 0.95 && sayV.y > -0.95 && sayV.y < 1.15)));
      }
      if (!shown) { sayEl.style.display = 'none'; return; }
      sayEl.style.display = 'block';
      const cr = canvasEl.getBoundingClientRect(), hh = sayEl.offsetHeight;
      if (SAY_TOP) {                                       // sous-titre : centré, EN HAUT, son visage reste libre
        sayEl.style.transform = 'translate(-50%,0)';
        sayEl.style.left = (cr.left + cr.width / 2) + 'px';
        sayEl.style.top = (cr.top + cr.height * 0.07) + 'px';
      } else {
        sayEl.style.transform = 'translate(-50%,-100%)';
        sayEl.style.left = (cr.left + (sayV.x * 0.5 + 0.5) * cr.width) + 'px';
        sayEl.style.top = Math.max(cr.top + hh + 4, cr.top + (-sayV.y * 0.5 + 0.5) * cr.height) + 'px';
      }
      sayTick(ms);
    }
    window.addEventListener('keydown', function (e) {           // 1 = accepter, 2 = refuser
      if (e.repeat || !sayVisible()) return;
      if (e.code === 'Digit1' || e.code === 'Numpad1') { e.preventDefault(); sayChoose(0); }
      else if (e.code === 'Digit2' || e.code === 'Numpad2') { e.preventDefault(); sayChoose(1); }
    }, true);

    // ── ce qu'elle remarque chez elle : noté dans SA mémoire (bt_evelyn_memory -> Firebase) ──
    function obs(text) {
      if (IN.life < 5) return;                                    // pas pendant le chargement / la mise en place
      const now = Date.now(); if (text === IN.lastObs && now - IN.lastObsAt < 20000) return;
      IN.lastObs = text; IN.lastObsAt = now;
      try { if (window.EvelynTherapy && window.EvelynTherapy.observe) window.EvelynTherapy.observe(text); } catch (e) { /* rien */ }
      
    }
    window.addEventListener('badtherapist:house-lights', function (ev) {
      const d = (ev && ev.detail) || {}; if (d.by === 'evelyn' || !d.id) return;
      const what = TXT.room_names[d.id] || TXT.lamp;
      obs(TXT.sawLight(d.on ? TXT.on : TXT.off, what)); diaryNote('light'); react('light', 0.35);
    });
    window.addEventListener('bt:house-door', function (ev) {
      const d = (ev && ev.detail) || {}; if (!d.id) return;
      if (EV.anim === 'openDoor' || EV.anim === 'closeDoor' || EV.steps.length) return;       // c'est elle qui l'ouvre / la ferme
      obs(TXT.sawDoor(d.open ? TXT.opened : TXT.closed, TXT.doors[d.id] || d.id));
      if (d.id === 'drawer' || d.id === 'wardrobe') { diaryNote('drawer'); if (d.open) react('drawer'); } else diaryNote('door');
    });
    function journalLen() { try { return (localStorage.getItem('bt_evelyn_journal') || '').length; } catch (e) { return 0; } }

    // ── la fin de séance : elle se lève (le noyau le demande par cet événement) ; la maison la fait asseoir quand il le faut ──
    window.addEventListener('badtherapist:evelyn-do', function (ev) {
      const d = (ev && ev.detail) || {};
      if (d.action === 'sit') { if (!EV.steps.length && !(EV.mode === 'sit' && EV.node === 'armchair')) evelynApi.sit(); }   // déjà en route ou déjà assise : on ne la fait pas repartir
      else if (d.action === 'stand') { if (!ST.on && EV.mode === 'sit' && EV.node === 'armchair') evelynApi.goTo('s1'); }
    });

    function introGround() { h.updateMatrixWorld(true); return h.worldToLocal(_v.set(0, 0, 0)).y; }
    function offerNow(text) {
      IN.s = 'offer';
      evSay(text, [TXT.yes, TXT.no], function (i) {
        if (i === 0) introAccept();
        else { evSay(pickLine(S.refuse)); IN.s = 'refused'; IN.t = 0; IN.far = false; choiceBump('refused'); }
      });
    }
    evBellHook = function (who) {                                  // la sonnette pendant qu'elle est sur la balançoire : elle vient au perron et te propose la nuit chez elle (que tu aies refusé ou non avant)
      if (who === 'evelyn' || introPhase !== 'swing' || !evSwOn || ['idle', 'called', 'refused', 'offer'].indexOf(IN.s) < 0) return;
      IN.bellFrom = IN.s === 'refused' ? 'refused' : 'first';
      evHideSay(); IN.atDoor = false; IN.s = 'bellwalk'; IN.t = 0;
      IN.gy = introGround(); evSwOn = false;
      EV.steps.length = 0; EV.mode = 'stand'; EV.node = 'outside'; EV.seatId = null; EV.y = IN.gy;
      evSay(S.bellComing);
    };
    function introAccept() {                                      // elle descend de la balançoire et part préparer la salle
      evSay(TXT.accept);
      introPhase = 'accepted'; introSave('accepted'); choiceBump('accepted');
      IN.gy = introGround(); evSwOn = false;
      EV.steps.length = 0; EV.mode = 'stand'; EV.node = 'outside'; EV.seatId = null; EV.y = IN.gy; EV.yaw = 0;
      IN.s = 'walk'; IN.t = 0;
    }
    function introRoomOffer() {                                   // tu t'assois en face d'elle : la séance commence tout de suite
      const T = window.EvelynTherapy;
      const inChair = EV.mode === 'sit' && EV.node === 'armchair';
      if (!T || talk.isOpen() || ['walk', 'enter', 'welcome', 'leave', 'prep', 'fetch', 'inviting', 'seating'].indexOf(IN.s) >= 0) return;
      if (ST.on && !inChair) {                                    // nuit de tempête : elle ne reste pas figée dans sa séquence, elle vient s'asseoir (sauf si elle dort déjà)
        if (EV.mode === 'sleep' || ['start', 'bedtime', 'tuck', 'asleep'].indexOf(ST.s) >= 0) return;
        ST.s = 'sess'; ST.t = 0; ST.opened = false; ST.endT = 0;
        EV.steps.length = 0;
      }
      if (doneToday()) { evSay(FR ? 'Nous avons assez parlé pour aujourd’hui. Reviens demain.' : 'We have talked enough for today. Come back tomorrow.'); return; }
      evHideSay(); IN.s = 'invited'; IN.t = 0;
      // S'asseoir en face d'elle = demander la séance : elle accepte tout de suite (c'est écrit à l'avance, pas besoin que son cerveau « décide »)
      // et, si elle est ailleurs dans la maison, elle VA s'asseoir dans son fauteuil ; la séance s'ouvre dès qu'elle y est.
      if (!inChair && !EV.steps.length) { try { evelynApi.sit(); } catch (e) { console.warn('[séance]', e); } }
      try { T.accept(); } catch (e) { console.warn('[séance]', e); }
    }
    // ═════════ SA VIE ENTRE LES SÉANCES : elle lit, écrit, s'assoit, te parle ═════════
    const L = { next: 15, i: 0, wait: 0, offered: -999, t: 0, sat: false, call: false, gun: false, back: false, after: 0, endedAt: 0 };
    window.addEventListener('badtherapist:evelyn-do', function (ev) {   // « stand » = la séance vient de finir
      if (ev.detail && ev.detail.action === 'stand' && ev.detail.done && !ST.on) { dayNote('The session with them took place and ended normally.'); L.after = 1; L.endedAt = L.t; L.call = false; }
    });
    const say = function (fr, en) { return FR ? fr : en; };
    const nextOf = function (a) { return a[L.i++ % a.length]; };
    // ═════════ SA VIE ENTRE LES SÉANCES : plus de scripts répétitifs. Elle écrit, elle réagit à ce que tu fais, c'est tout ═════════
    const NOTE_Q = [];
    // ── JOURNAL DE SA JOURNÉE : ce qui s'est vraiment passé depuis son réveil (séance ou pas, coupée ou pas). Il sert à son carnet : elle revoit sa journée avant d'écrire. ──
    const DAYLOG_KEY = 'neige.daylog';
    function dayRead() { try { const d = JSON.parse(localStorage.getItem(DAYLOG_KEY) || 'null'); return d && Array.isArray(d.ev) ? d : { ev: [], over: false }; } catch (e) { return { ev: [], over: false }; } }
    function dayWrite(d) { try { localStorage.setItem(DAYLOG_KEY, JSON.stringify(d)); } catch (e) { /* rien */ } }
    function pagePending() { try { return !!localStorage.getItem('neige.pagedue'); } catch (e) { return false; } }
    function dayNote(t) {
      t = String(t || '').trim().slice(0, 200); if (!t) return;
      const d = dayRead();
      if (d.over && !pagePending()) { d.ev = []; d.over = false; }          // une nouvelle journée commence
      const last = d.ev[d.ev.length - 1];
      if (last && last.slice(6) === t) return;                                // pas deux fois la même ligne de suite
      d.ev.push(new Date().toTimeString().slice(0, 5) + ' ' + t);
      while (d.ev.length > 40) d.ev.shift();
      dayWrite(d);
    }
    function dayText(n) { const d = dayRead(); return (n ? d.ev.slice(-n) : d.ev).join('\n'); }
    function dayDawn() { const d = dayRead(); d.over = true; if (!pagePending()) { d.ev = []; d.over = false; } dayWrite(d); }      // le jour se lève : on garde le journal seulement si une page reste à écrire
    function dayPageDone() { const d = dayRead(); if (d.over) dayWrite({ ev: [], over: false }); }
    const DAY_TXT = { light: 'They touched the lights of your house.', door: 'They opened or closed a door in your house.', journal: 'They opened or wrote in your private journal.', drawer: 'They opened your drawer or your wardrobe.' };
    function diaryNote(k) { if (DAY_TXT[k]) dayNote(DAY_TXT[k]); if (NOTE_Q.length < 5 && NOTE_Q.indexOf(k) < 0) NOTE_Q.push(k); }
    function secretPage(kind) {
      const last = localStorage.getItem('neige.lastpage') || '';
      const date = new Date().toLocaleDateString() + ' ' + new Date().toTimeString().slice(0, 5);
      if (!kind && NOTE_Q.length) kind = NOTE_Q.shift();                   // ce que tu as fait chez elle passe avant
      if (!kind && Math.random() < 0.25) {                                // parfois une de ses vraies pensées (mémoire de la séance), si elle est nouvelle
        try {
          const m = JSON.parse(localStorage.getItem('bt_evelyn_memory') || '{}');
          const th = [].concat(m.thoughts || [], m.secrets || []).map(function (x) { return x && (x.text || x.t); }).filter(Boolean);
          const t = th.length ? th[Math.floor(Math.random() * th.length)] : '';
          if (t && t !== last) { localStorage.setItem('neige.lastpage', t); return date + ' — ' + t; }
        } catch (e) { /* rien */ }
      }
      const pool = DIARY[kind] || DIARY.general;
      let t = pool[Math.floor(Math.random() * pool.length)];
      for (let k = 0; k < 8 && t === last; k++) t = pool[Math.floor(Math.random() * pool.length)];
      try { localStorage.setItem('neige.lastpage', t); } catch (e) { /* rien */ }
      return date + ' — ' + t;
    }
    // ═════════ LA PAGE D'APRÈS SÉANCE : écrite par SON IA (sa pensée secrète). Si le Worker ne répond pas, on la garde en attente et on réessaie ═════════
    const PAGE = { busy: false, next: 0 }, PAGE_KEY = 'neige.pagedue';
    function pageLog(t) { console.log('[carnet] ' + t); }
    function sessionPage() {
      try { localStorage.setItem(PAGE_KEY, new Date().toLocaleDateString() + ' ' + new Date().toTimeString().slice(0, 5)); } catch (e) { /* rien */ }
      PAGE.next = 0;
    }
    async function pageTick() {
      if (PAGE.busy || performance.now() < PAGE.next || talk.isOpen() || document.hidden) return;
      let date = null; try { date = localStorage.getItem(PAGE_KEY); } catch (e) { return; }
      let daily = false; if (!date && performance.now() > 180000) { try { daily = (localStorage.getItem('bt_evelyn_journal') || '').indexOf(new Date().toLocaleDateString()) < 0; } catch (e) { /* rien */ } }      // au moins une page par jour, avec ou sans séance
      if ((!date && !daily) || !(window.EvelynTherapy && window.EvelynTherapy.life)) return;
      PAGE.busy = true; PAGE.next = performance.now() + 180000;     // prochain essai dans 3 min si celui-ci rate
      let fr = FR;
      try {
        const dl = dayText();
        const perception = 'This is your private notebook. Nobody reads it unless they open it, and you owe it nothing: it is not a report. You are completely free: write whatever you want, about anything (the session, something that happened, a song, a memory, a thought that intrigues you, something you would never say aloud), as long or as short as you like, or write nothing at all if you do not feel like it. ' +
          'In case it helps you remember, here is what happened in your day (it may be incomplete, and it is only a memory, not a list of things you must mention):\n' + (dl || '(nothing was noted)') + '\n' +
          'To write: do \"write\" and put the page in \"text\". To write nothing: do \"none\". Write in ' + (fr ? 'French' : 'English') + '.';
        const res = await window.EvelynTherapy.life({ perception: perception });
        if (!res) throw new Error('pas de réponse (Worker en panne ou occupé)');
        const text = String(res.text || '').trim().slice(0, 1200);
        if (res.act === 'write' && text) {
          getEvelynJournal().write(new Date().toLocaleDateString() + ' ' + new Date().toTimeString().slice(0, 5) + ' — ' + text);
          pageLog('elle a écrit une page');
        } else pageLog('elle a choisi de ne rien écrire');
        localStorage.removeItem(PAGE_KEY); dayPageDone();
      } catch (e) { pageLog('SOUCI : ' + (e && e.message || e) + ' ; nouvel essai dans 3 min'); }
      PAGE.busy = false;
    }
    // rattrapage UNE fois : la dernière page toute faite redevient « à écrire »
    try {
      if (!localStorage.getItem('neige.pagerepair')) {
        const old = (localStorage.getItem('bt_evelyn_journal') || '').match(/(\d[\d\/.\-]+) — (A session today\.|We talked today\.|Une séance aujourd’hui\.|Nous avons parlé aujourd’hui\.)/g);
        if (old) localStorage.setItem(PAGE_KEY, old[old.length - 1].split(' — ')[0]);
        localStorage.setItem('neige.pagerepair', '1');
      }
    } catch (e) { /* rien */ }
    // ═════════ LUI PARLER HORS SÉANCE : Entrée (ou un clic sur elle) ouvre la réponse, son IA répond. Les phrases toutes faites = seulement en panne ═════════
    const CHAT = { box: null, input: null, btn: null, busy: false, until: 0 };
    function chatOk() { return LIFE.on && !!(window.EvelynTherapy && window.EvelynTherapy.life) && !document.hidden && !talk.isOpen() && !reader.isOpen() && !evJ.isOpen() && introPhase !== 'swing' && !evSwOn && EV.mode !== 'sleep'; }
    function chatBuild() {
      if (CHAT.box) return;
      const css = 'position:fixed;left:50%;transform:translateX(-50%);z-index:99990;display:none;background:#050505;color:#f2f2f2;border:3px solid #f2f2f2;box-shadow:0 0 0 3px #000;font-family:"Press Start 2P",monospace;font-size:10px;line-height:1.8;padding:10px 12px;';
      CHAT.btn = document.createElement('button'); CHAT.btn.textContent = '⏎ Enter'; CHAT.btn.style.cssText = 'display:none;margin-top:8px;background:transparent;color:#f2f2f2;border:2px solid #888;font-family:inherit;font-size:8px;padding:5px 8px;cursor:pointer';
      CHAT.box = document.createElement('div'); CHAT.box.style.cssText = css + 'bottom:12%;width:min(440px,90vw)';
      CHAT.input = document.createElement('input'); CHAT.input.maxLength = 300; CHAT.input.placeholder = 'Write to her… (Enter = send, Esc = close)';
      CHAT.input.style.cssText = 'width:100%;box-sizing:border-box;font:inherit;background:transparent;color:inherit;border:0;outline:0';
      CHAT.box.appendChild(CHAT.input); sayBox().appendChild(CHAT.btn); document.body.appendChild(CHAT.box);
      CHAT.btn.onclick = chatOpen;
      ['keyup', 'keypress', 'pointerdown', 'click', 'touchstart'].forEach(function (n) { CHAT.box.addEventListener(n, function (e) { e.stopPropagation(); }); });
    }
    function chatOpen() {
      chatBuild();
      try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* rien */ }
      CHAT.btn.style.display = 'none'; CHAT.box.style.display = 'block'; CHAT.input.value = ''; CHAT.input.focus();
    }
    function chatClose() { if (CHAT.box) { CHAT.box.style.display = 'none'; CHAT.input.blur(); } }
    function chatSessionAsk(text) {                                    // « faisons une séance » tapé : elle accepte pour de vrai (elle vient s'asseoir), au lieu de répondre à côté
      if (!/s[ée]ance|session|th[ée]rapie|therapy/i.test(text) || /pas de s[ée]ance|plus de s[ée]ance|no session|not a session|arr[êe]te|stop|annule|cancel/i.test(text)) return false;
      const T = window.EvelynTherapy; if (!T || talk.isOpen()) return false;
      if (ST.on && (EV.mode === 'sleep' || ['start', 'bedtime', 'tuck', 'asleep'].indexOf(ST.s) >= 0)) return false;
      if (ST.on) { ST.s = 'sess'; ST.t = 0; ST.opened = false; ST.endT = 0; EV.steps.length = 0; }
      lifeRec('they asked you for a session and you agreed');
      const onChair = !!(seated && seatSpot && seatSpot.talk);
      if (onChair) introRoomOffer();
      else { evelynApi.sit(); try { T.accept(); } catch (e) { /* rien */ } }
      evSay(onChair ? (FR ? 'D’accord, j’arrive.' : 'Alright, I am coming.') : TXT.therapistYes, null, null, { direct: true });
      return true;
    }
    async function chatSend() {
      const text = CHAT.input.value.trim();
      chatClose();
      try { if (text && window.EvelynTherapy && window.EvelynTherapy.dit) window.EvelynTherapy.dit('la personne', text); } catch (e) { /* rien */ }
      if (!text || CHAT.busy) return;
      if (chatSessionAsk(text)) return;
      CHAT.busy = true; LIFE.next = LIFE.t + 120; evSay('…', null, null, { direct: true });
      try {
        if (/l[èe]ve[- ]toi|debout|stand up/i.test(text)) evelynApi.goTo(ROOM_NODE[zone] || 'w2');     // elle se lève vraiment
        const res = await window.EvelynTherapy.life({ perception: lifePerception('they are speaking to you') + '\nThey say to you: "' + text + '". Answer them now with do "say". FIRST answer exactly what they said or asked, in their own terms. Do NOT bring up your own plans, the dream, the drawer, key words or homework unless they ask about them. If they ask for something simple, agree plainly. Your words move nothing: never claim you did or are doing an action. ' + (FR ? 'Speak French.' : 'Speak English.') });
        const say = String((res && res.say) || '').trim().slice(0, 300);
        if (!say) throw new Error('pas de réponse');
        lifeRec('they said: ' + text); lifeRec('you said: ' + say);
        CHAT.off = null; evSay(say, null, null, { direct: true });
      } catch (e) { console.warn('[parler]', e && e.message || e); CHAT.off = clickLine(); evSay(CHAT.off); }
      CHAT.busy = false;
    }
    function chatTick() {
      // petit bouton Enter SOUS son texte, tant que le Worker répond (un échec de sa « vie » en arrière-plan ne le cache plus : si une réponse rate, des phrases de secours prennent le relais)
      const show = sayVisible() && !sayState.choices && !CHAT.busy && chatOk() && sayState.lines[0] !== CHAT.off && !(CHAT.box && CHAT.box.style.display === 'block');
      if (show) chatBuild();
      if (CHAT.btn) CHAT.btn.style.display = show ? 'inline-block' : 'none';
    }
    window.addEventListener('keydown', function (e) {
      const typing = CHAT.input && e.target === CHAT.input;
      if (typing) { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); chatSend(); } else if (e.key === 'Escape') chatClose(); return; }
      if (e.key === 'Enter' && !e.repeat && sayVisible() && CHAT.btn && CHAT.btn.style.display !== 'none' && chatOk()) { e.preventDefault(); e.stopPropagation(); chatOpen(); }
    }, true);
    function doneToday() { return false; }   // plus de limite d'une séance par jour
    const RK = {}, CL = { q: [] }, SITLOG = [];
    function react(kind, chance) {                                         // elle réagit seulement si elle est dans la même pièce, jamais depuis une autre
      if (!kind || !evAvatar || EV.mode === 'sleep' || talk.isOpen() || introPhase === 'swing' || evSwOn || !R[kind]) return false;
      if (chance != null && Math.random() > chance) return false;
      if (lifeAvail()) { if (performance.now() - (react.woke || -600000) > 600000) { react.woke = performance.now(); lifeWake('reaction: ' + kind, 3); } return false; }      // son cerveau décide (elle sait que c'est toi) ; les phrases toutes faites ne servent que si il est hors service
      const now = performance.now(), r = RK[kind] || (RK[kind] = { n: 0, at: 0 });
      if (now - r.at > 45000) r.n = 0;
      r.n++; r.at = now;
      if (r.n >= 3) moodUp();
      if (now - (react.last || 0) < 5000) return false;
      if (roomAt(EV.x, EV.z) !== roomAt(playerL.x, playerL.z)) return false;
      if (!sayIdle()) return false;
      react.last = now;
      evSay(pickLine(R[kind][Math.min(MOOD.v, 2)]));
      return true;
    }
    function clickLine() {                                                 // un clic sur elle : elle répond TOUJOURS quelque chose
      const now = performance.now(); CL.q = CL.q.filter(function (t) { return now - t < 25000; }); CL.q.push(now);
      if (CL.q.length >= 4) moodUp();
      if (introPhase === 'done' && !freeSessions() && Math.random() < 0.3) return pickFresh('swingHint', TXT.swingHint);
      if (introPhase === 'swing' || evSwOn) return pickLine(Math.hypot(camera.position.x, camera.position.z + 7.5) > 5 ? S.swingFar : S.swingNear);     // une inconnue : « approche » de loin, « je peux t’aider ? » de près
      return pickLine(R.click[Math.min(MOOD.v, 2)]);
    }
    function trackSit() { const n = performance.now(); SITLOG.push(n); while (SITLOG.length && n - SITLOG[0] > 90000) SITLOG.shift(); if (SITLOG.length >= 5) { SITLOG.length = 0; moodUp(); react('sitspam'); } }
    lockedHook = function (id) { if (id === 'door:bedroom') { moodUp(); react('locked'); } };

    // ═════════ SON CERVEAU DE TOUS LES JOURS : une seule Evelyn, la même mémoire qu'en séance ═════════
    // Toutes les 1 à 20 min (et quand tu fais quelque chose chez elle), on lui décrit ce qu'elle perçoit ; EvelynTherapy.life() (evelyn-core.js) répond par une
    // décision (parler, venir te voir, écrire dans son carnet, aller quelque part, allumer, proposer une séance...) et note ses pensées dans SA mémoire.
    // Si le cerveau ne répond pas 4 fois de suite, l'ancien comportement écrit à l'avance reprend (puis on réessaie 10 min plus tard).
    const LIFE = { on: true, t: 0, next: 40, busy: false, fails: 0, failUntil: 0, log: [], why: '', lastAt: -999, pAcc: 0, lastInvite: -9999 };
    function lifeAvail() { try { return LIFE.on && LIFE.fails < 4 && !!(window.EvelynTherapy && window.EvelynTherapy.life) && !document.hidden; } catch (e) { return false; } }
    function lifeWake(reason, delay) { if (!lifeAvail()) return false; LIFE.next = Math.min(LIFE.next, LIFE.t + (delay == null ? 4 : delay)); if (!LIFE.why) LIFE.why = reason; return true; }
    const HOUSE_ROOMS = ['waiting', 'corridor', 'session', 'bedroom'];
    function lifeTick(dt) {
      LIFE.t += dt; LIFE.pAcc += dt;
      { const inH = HOUSE_ROOMS.indexOf(zone) >= 0; if (LIFE.was !== undefined && inH !== LIFE.was) dayNote(inH ? 'They came into your house.' : 'They left your house.'); LIFE.was = inH; }
      if (LIFE.pAcc >= 5) {                                        // le temps que tu passes chez elle, noté dans SA mémoire
        const secs = LIFE.pAcc; LIFE.pAcc = 0;
        try { if (HOUSE_ROOMS.indexOf(zone) >= 0 && window.EvelynTherapy && window.EvelynTherapy.presence) window.EvelynTherapy.presence(zone, secs); } catch (e) { /* rien */ }
      }
      if (LIFE.fails >= 4 && LIFE.t > LIFE.failUntil) LIFE.fails = 3;
      // elle se réveille d'elle-même après 10 min (sinon, endormie, elle ne pensait plus jamais)
      if (EV.mode === 'sleep' && !ST.on) { LIFE.slept = (LIFE.slept || 0) + dt; if (LIFE.slept > 600) { LIFE.slept = 0; evelynApi.wake(); } } else LIFE.slept = 0;
      if (LIFE.busy || LIFE.t < LIFE.next || LIFE.t - LIFE.lastAt < 25) return;
      const idleOk = evAvatar && !(ST.on && ST.s !== 'awake') && !talk.isOpen() && !reader.isOpen() && !evJ.isOpen() && IN.s === 'off' && EV.mode !== 'sleep' && !EV.steps.length && introPhase !== 'swing' && !evSwOn && !document.hidden;
      if (!idleOk) { LIFE.next = LIFE.t + 10; return; }
      if (!lifeAvail() || window.evWorkerOk === false) { offlineAct(); return; }       // Worker en panne : elle vit quand même (actions écrites à l'avance), sans tempête
      lifeThink();
    }
    // ═════════ SANS WORKER : elle ne reste pas plantée. Actions et phrases écrites à l'avance, une toutes les ~1 à 2 minutes ═════════
    const OFFLINE_SAY = FR
      ? ['Il fait calme, ici.', 'Je réfléchis un peu.', 'Assieds-toi en face de moi quand tu veux.', 'Je range quelques affaires.', 'Prends ton temps, je ne bouge pas.']
      : ['It is quiet in here.', 'I am thinking a little.', 'Sit across from me whenever you like.', 'I am tidying a few things.', 'Take your time, I am not going anywhere.'];
    const OFFLINE_PAGE = FR
      ? ['Journée tranquille. J’ai pensé à ce que je pourrais proposer demain.', 'Rien de spécial à noter, sinon le calme de la maison.']
      : ['A quiet day. I thought about what I could offer tomorrow.', 'Nothing special to note, except how calm the house is.'];
    function offlineAct() {
      LIFE.next = LIFE.t + 60 + Math.random() * 60;
      let k; do { k = Math.floor(Math.random() * 5); } while (k === LIFE.offLast);
      LIFE.offLast = k;
      switch (k) {
        case 0: if (!(EV.mode === 'sit' && EV.node === 'armchair')) evelynApi.sit(); break;
        case 1: evelynApi.goTo('w2'); break;
        case 2: evelynApi.goTo('c2'); break;
        case 3: evelynApi.write(new Date().toLocaleDateString() + ' ' + new Date().toTimeString().slice(0, 5) + ' — ' + OFFLINE_PAGE[Math.floor(Math.random() * OFFLINE_PAGE.length)]); break;
        default: evApproachSay(OFFLINE_SAY[Math.floor(Math.random() * OFFLINE_SAY.length)]); break;
      }
    }
    function lifePerception(why) {
      const T = window.EvelynTherapy, name = (T.visitor && T.visitor()) || 'the visitor';
      const rn = function (r) { return ROOM_NAME[r] || r || 'outside'; };
      const hr = roomAt(EV.x, EV.z) || 'outside', pr = zone || 'outside', now = new Date();
      const dist = Math.hypot(EV.x - playerL.x, EV.z - playerL.z);
      let lights = ''; try { const gl = getLights(); lights = Object.keys(gl).map(function (k) { return k + ': ' + (gl[k] ? 'on' : 'off'); }).join(', '); } catch (e) { /* rien */ }
      const out = [];
      out.push('SITUATION (it is ' + now.toTimeString().slice(0, 5) + ', ' + now.toLocaleDateString() + '). What woke you: ' + why + '.');
      out.push('You are in the ' + rn(hr) + ', ' + (EV.mode === 'sit' ? 'sitting' : EV.mode === 'sleep' ? 'lying down' : 'standing') + '.');
      if (HOUSE_ROOMS.indexOf(pr) >= 0) out.push(name + ' is in your house, in the ' + rn(pr) + ', ' + Math.round(dist) + ' m from you' + (seated ? ', sitting' : '') + (evJ.isOpen() ? ', and is reading your private journal RIGHT NOW' : '') + '.');
      else out.push(name + ' is not inside your house right now (outside, on your land or further).');
      if (lights) out.push('Lights: ' + lights + '.');
      const seenNow = T.recentSeen ? T.recentSeen(8) : [];
      if (seenNow.length) out.push('What you saw them do (newest last): ' + seenNow.join(' ; '));
      { const dl = dayText(12); if (dl) out.push('Your day so far (newest last; it may be incomplete):\n' + dl); }
      if (ST.on) out.push('It is night. You usually sleep at night, but nothing forces you to: going to bed is your choice, and staying up is allowed.');
      out.push('Your own recent words and journal pages (do not repeat them): ' + (LIFE.log.length ? LIFE.log.join(' | ') : 'none yet') + '.');
      return out.join('\n');
    }
    async function lifeThink() {
      LIFE.busy = true; LIFE.lastAt = LIFE.t;
      const why = LIFE.why || 'a quiet moment'; LIFE.why = '';
      try {
        const res = await window.EvelynTherapy.life({ perception: lifePerception(why) + '\nYou are at home, not in a session. Speak like a person, not like a therapist: never analyse what they do and never ask what it means or represents to them. Doors, lights, books and movements usually deserve no comment: then choose do "none". Never switch off the light of a room where they are: if you want it off, ask them first.' + (FR ? '\nSpeak and write in French.' : '') });
        if (!res) throw new Error('no answer');
        LIFE.fails = 0;
        LIFE.next = LIFE.t + Math.max(60, Math.min(1200, (res.nextMin || 3) * 60));
        if (!talk.isOpen() && IN.s === 'off' && (!ST.on || ST.s === 'awake')) lifeAct(res);
      } catch (e) {
        LIFE.fails++; LIFE.next = LIFE.t + 90; if (LIFE.fails >= 4) LIFE.failUntil = LIFE.t + 600;
        console.warn('[vie]', e && e.message || e);
      }
      LIFE.busy = false;
    }
    function lifeRec(s) { LIFE.log.push(String(s).slice(0, 170)); while (LIFE.log.length > 8) LIFE.log.shift(); dayNote(s); }
    function evApproachSay(lines, after) {                         // jamais de parole depuis une autre pièce : elle vient devant toi, te regarde, puis parle (sous-titre en haut)
      if (HOUSE_ROOMS.indexOf(zone) < 0) return false;
      const near = roomAt(EV.x, EV.z) === zone && Math.hypot(EV.x - playerL.x, EV.z - playerL.z) < 3.4;
      const st = [];
      if (!near) st.push(stepGoto(ROOM_NODE[zone] || 'w2'));
      let f = null;
      st.push(function (dt) { if (!f) f = stepFace(Math.atan2(playerL.x - EV.x, playerL.z - EV.z)); return f(dt); }, stepWait(0.5, 'stand'),
        stepSet(function () { if (after) after(); else evSay(lines, null, null, { direct: true }); }), stepWait(2.5, 'stand'));
      return evPush.apply(null, st);
    }
    function lifeAct(r) {
      const say = String(r.say || '').trim().slice(0, 300), text = String(r.text || '').trim().slice(0, 600), hm = new Date().toTimeString().slice(0, 5);
      switch (r.act) {
        case 'come_say': case 'say':
          if (!say) return;
          if (evApproachSay(say)) { lifeRec('you said: ' + say); CHAT.until = performance.now() + 45000; }
          break;
        case 'write':
          if (!text) return;
          lifeRec('you wrote in your journal: ' + text);
          evelynApi.write(new Date().toLocaleDateString() + ' ' + hm + ' — ' + text);
          break;
        case 'go': { const n = EVN[r.go] ? r.go : ROOM_NODE[r.go]; if (n && n !== 'bed' && n !== 'outside') { lifeRec('you went to the ' + r.go); evelynApi.goTo(n); } break; }
        case 'light': if (r.room && !r.on && zone === r.room) { lifeRec('you did not switch off the ' + r.room + ' light because they are in that room: ask them first'); break; } if (r.room) { lifeRec('you switched the ' + r.room + ' light ' + (r.on ? 'on' : 'off')); evelynApi.light(r.room, !!r.on); } break;
        case 'sit': evelynApi.sit(); break;
        case 'sleep':
          if (ST.on) { if (ST.s === 'awake') { nightGoBed(say); } }
          else if (LIFE.t - LIFE.lastInvite > 0) evelynApi.sleep();
          break;
        case 'invite_session':
          if (LIFE.t - LIFE.lastInvite < 1800) return;               // pas plus d'une proposition toutes les 30 min
          LIFE.lastInvite = LIFE.t;
          if (evApproachSay(null, function () { if (say) evSay(say, null, null, { direct: true }); setTimeout(function () { askTherapy(); }, say ? 4500 : 0); })) lifeRec('you proposed a session');
          break;
        default: break;
      }
    }

    function lifeStep(dt) {
      L.t += dt; moodTick(); lifeTick(dt); pageTick(); chatTick();
      if (!evAvatar || ST.on || talk.isOpen() || IN.s !== 'off' || EV.mode === 'sleep') return;
      const onChair = !!(seated && seatSpot && seatSpot.talk);
      if (onChair && !L.sat) { L.call = true; evelynApi.sit(); }      // tu viens de t'asseoir : elle vient
      L.sat = onChair;
      if (EV.steps.length || !sayIdle()) return;
      if (L.after === 1) { L.after = 2; sessionPage(); lifeWake('the session just ended: do what you want now, and keep what you said you would do', 30); return; }       // la séance vient de finir : elle va écrire
      if (L.after === 2) { L.after = 0; evSay(pickLine(S.bye)); return; }
      if (L.call) { if (!onChair) L.call = false; else if (EV.mode === 'sit' && EV.node === 'armchair') { L.call = false; introRoomOffer(); } return; }
      const near = Math.hypot(EV.x - playerL.x, EV.z - playerL.z) < 4;     // tu restes planté près d'elle trop longtemps
      if (near && Math.hypot(playerL.x - (L.px || playerL.x), playerL.z - (L.pz || playerL.z)) < 0.3) L.still = (L.still || 0) + dt; else { L.still = 0; L.px = playerL.x; L.pz = playerL.z; }
      if (L.still > 100) { L.still = 0; react('idle'); }
      if (lifeAvail() || L.t < L.next) return;      // plus de pages de carnet tirées au hasard : c'est son cerveau qui écrit
      L.next = L.t + 240 + Math.random() * 240;                            // rarement : toutes les 4 à 8 minutes
      if (Math.random() < 0.6) evelynApi.write(secretPage());
      else if (EV.mode === 'sit' && EV.node === 'armchair') evAnim(Math.random() < 0.5 ? 'read' : 'write');
      else evelynApi.sit();
    }

    function introStep(dt) {
      lifeStep(dt);
      IN.life += dt;
      if (ST.morning && zone === 'session' && Math.hypot(playerL.x - EV.x, playerL.z - EV.z) < 5) { ST.morning = false; evSay(morningLines()); }     // le matin : elle te dit bonjour quand tu la retrouves dans son salon
      // ce que tu fais avec son carnet
      const jo = evJ.isOpen();
      if (jo && !IN.jOpen) { IN.jOpen = true; IN.jLen = journalLen(); obs(TXT.jOpen); diaryNote('journal'); react('journal'); }
      else if (!jo && IN.jOpen) { IN.jOpen = false; if (journalLen() !== IN.jLen) obs(TXT.jWrite); }
      if (!evAvatar && !avatarFailed) return;                      // pas encore chargée (ou, si elle ne charge pas du tout, on joue quand même avec une silhouette)
      const cx = camera.position.x, cz = camera.position.z, dS = Math.hypot(cx, cz + 7.5);
      if (IN.s === 'boot') {
        if (introPhase === 'swing') { Object.keys(doors).forEach(function (k) { if (k.indexOf('door:') === 0) { doors[k].goal = 0; doors[k].openT = 0; } }); evSwOn = true; IN.s = (choiceGet().refused || introLoad().refused) > 0 ? 'refused' : 'idle'; IN.t = 0; EV.steps.length = 0; evAnim('sit'); }     // tu l'avais déjà refusée : elle ne refait pas son appel d'accueil
        else if (introPhase === 'accepted') { IN.s = 'ready'; IN.t = 0; try { window.EvelynTherapy && window.EvelynTherapy.accept(); } catch (e) { /* rien */ } }
        else IN.s = 'off';
      }
      if (evSwOn) {                                                // assise sur la planche, qui bouge (balançoire : pivot x 0, y 2.8, z -7.5, cordes 2.25 m, comme dans buildNeige)
        IN.swT = (IN.swT || 0) + dt; evTh = 0.5 * Math.sin(1.7 * IN.swT);
        h.updateMatrixWorld(true); h.worldToLocal(_v.set(0, 2.8 - 2.25 * Math.cos(evTh) - SWING_SIT_DY, -7.5 - 2.25 * Math.sin(evTh)));
        EV.x = _v.x; EV.y = _v.y; EV.z = _v.z; EV.yaw = -h.rotation.y; EV.mode = 'sit'; EV.node = 'swing'; EV.seatId = null;     // elle regarde vers le départ (+z du monde)
        if (avatar) avatar.visible = true;
      }
      if (IN.s !== 'off' && IN.s !== 'session' && (EV.mode === 'sit') && !talk.isOpen()) evAnim(performance.now() < IN.talkUntil ? 'sit_talk' : 'sit');
      // tu n'attends pas dans la petite salle : elle le redit, plusieurs fois
      if ((IN.s === 'leave' || IN.s === 'prep') && zone !== 'waiting' && zone !== 'outside' && performance.now() - (IN.toldAt || 0) > 7000) { IN.toldAt = performance.now(); evSay(TXT.waitRoom); }
      if (IN.s === 'idle') { IN.t += dt; if (IN.t > 2.5) { evSay(TXT.call); IN.s = 'called'; IN.t = 0; } }
      else if (IN.s === 'called') { IN.t += dt; if ((dS < 6 && IN.t > 3) || IN.t > 16) offerNow(TXT.talk); }   // toute la conversation, réplique par réplique
      else if (IN.s === 'refused') {
        IN.t += dt; IN.song = (IN.song || 0) + dt;        // tu as refusé : elle ne redemande plus d'elle-même (c'est à toi de sonner à la porte si tu changes d'avis)
        if (IN.song > 14 + (IN.songGap || 0) && sayIdle() && dS < 14) { IN.song = 0; IN.songGap = Math.random() * 12; evSay(pickLine(S.songs)); }     // elle se contente de chanter
      } else if (IN.s === 'bellwalk') {                             // on a sonné : elle descend de la balançoire et vient jusqu'au perron, là où tu es
        const tx = EVN.outside.x, tz = EVN.outside.z, dx = tx - EV.x, dz = tz - EV.z, d = Math.hypot(dx, dz);
        if (Math.hypot(playerL.x - tx, playerL.z - tz) > 9) { IN.s = 'bellback'; IN.t = 0; }          // tu es reparti : elle remonte sur sa balançoire
        else if (d < 0.2) {
          EV.x = tx; EV.z = tz; EV.y = F; EV.node = 'outside'; EV.mode = 'stand'; EV.yaw = Math.atan2(playerL.x - tx, playerL.z - tz); evAnim('stand');
          const again = IN.bellFrom === 'refused';
          IN.s = 'offer'; IN.atDoor = true; IN.t = 0;
          evSay(again ? S.bellAgain : S.bellFirst, [TXT.yes, TXT.no], function (i) {
            IN.atDoor = false;
            if (i === 0) { evSay(TXT.accept); introPhase = 'accepted'; introSave('accepted'); choiceBump('accepted'); IN.s = 'enter'; IN.t = 0; evPush(stepGoto('w2')); }     // elle ouvre la porte et te laisse entrer
            else { evSay(pickLine(S.bellRefuse)); IN.s = 'bellback'; IN.t = 0; choiceBump('bellRefused'); }
          });
        } else {
          evAnim('walk'); EV.yaw = Math.atan2(dx, dz);
          const st = Math.min(d, 1.45 * dt); EV.x += dx / d * st; EV.z += dz / d * st;
          EV.y = IN.gy + (F - IN.gy) * Math.min(1, Math.max(0, (3 - d) / 3));
        }
      } else if (IN.s === 'offer' && IN.atDoor) {                   // elle attend ta réponse sur le perron ; si tu ne réponds pas, elle retourne à sa balançoire
        IN.t += dt;
        if (IN.t > 45 || Math.hypot(playerL.x - EVN.outside.x, playerL.z - EVN.outside.z) > 10) { evHideSay(); IN.atDoor = false; IN.s = 'bellback'; IN.t = 0; }
      } else if (IN.s === 'bellback') {                             // elle retourne s'asseoir sur la balançoire
        h.updateMatrixWorld(true); h.worldToLocal(_v.set(0, 0, -7.5));
        const tx = _v.x, tz = _v.z, dx = tx - EV.x, dz = tz - EV.z, d = Math.hypot(dx, dz), dP = Math.hypot(EVN.outside.x - EV.x, EVN.outside.z - EV.z);
        if (d < 0.25) { evSwOn = true; IN.s = 'refused'; IN.t = 0; IN.song = 0; evAnim('sit'); }
        else {
          evAnim('walk'); EV.mode = 'stand'; EV.node = 'outside'; EV.yaw = Math.atan2(dx, dz);
          const st = Math.min(d, 1.45 * dt); EV.x += dx / d * st; EV.z += dz / d * st;
          EV.y = IN.gy + (F - IN.gy) * Math.min(1, Math.max(0, (3 - dP) / 3));
        }
      } else if (IN.s === 'walk') {                                // elle marche jusqu'au perron, en ligne droite dans la neige
        const tx = EVN.outside.x, tz = EVN.outside.z, dx = tx - EV.x, dz = tz - EV.z, d = Math.hypot(dx, dz);
        h.updateMatrixWorld(true); h.localToWorld(_v.set(EV.x, 0, EV.z));
        if (d > 0.2 && Math.hypot(_v.x - camera.position.x, _v.z - camera.position.z) > 6.5) {      // tu es trop loin : elle t'attend, elle ne te sème pas
          evAnim('stand'); IN.wt = (IN.wt || 0) + dt;
          if (IN.wt > 7 && sayIdle()) { IN.wt = 0; evSay(pickLine(S.follow)); }
          return;
        }
        IN.wt = 0;
        evAnim('walk');
        if (d < 0.2) {
          EV.x = tx; EV.z = tz; EV.y = F; EV.node = 'outside'; EV.mode = 'stand'; IN.s = 'enter'; IN.t = 0;
          evPush(stepGoto('w2'));                                  // elle ouvre la porte d'entrée et la laisse ouverte pour toi
        } else {
          EV.yaw = Math.atan2(dx, dz);
          const st = Math.min(d, 1.45 * dt); EV.x += dx / d * st; EV.z += dz / d * st;
          EV.y = IN.gy + (F - IN.gy) * Math.min(1, Math.max(0, (3 - d) / 3));
        }
      } else if (IN.s === 'enter') {
        if (!EV.steps.length) { IN.s = 'welcome'; IN.t = 0; }
      } else if (IN.s === 'welcome') {                              // elle attend que tu sois entré, loin de la porte
        evAnim('stand');
        const me = h.worldToLocal(camera.position.clone()), f = doors['door:front'];
        if (zone !== 'outside' && Math.hypot(me.x - f.cx, me.z - f.zc) > 1.2) {
          evSay(TXT.makeHome); IN.s = 'arrive'; IN.t = 0; IN.arr = 0;      // « fais comme chez toi, attends-moi dans le salon »
        }
      } else if (IN.s === 'arrive') {
        IN.t += dt;
        if (IN.arr === 0 && sayIdle() && IN.t > 1) { evSay(TXT.stormFall); evPush(stepClose('door:front')); IN.arr = 1; IN.t = 0; }   // la tempête tombe : elle referme la porte d'entrée derrière vous
        else if (IN.arr === 1 && !EV.steps.length && IN.t > 1) {
          if (stormBegin('arrival')) IN.arr = 2;
          else if (!opts.weather) { ST.on = true; ST.reason = 'arrival'; ST.s = 'tell'; ST.t = 0; ST.nag = 0; ST.nextNag = 4; ST.shared = false; ST.hint = false; ST.morning = false; IN.s = 'off'; IN.arr = 2; }
          else IN.t = 0;
        }
      } else if (IN.s === 'leave') {
        if (!EV.steps.length) { evelynApi.light('session', true); evPush(stepWait(6, 'stand')); IN.s = 'prep'; IN.t = 0; }   // elle prépare la salle
      } else if (IN.s === 'prep') {
        if (!EV.steps.length) {                                    // elle vient te chercher là où tu es vraiment
          IN.fetchTo = zone === 'session' ? '' : zone === 'corridor' ? 'c2' : 'p1w';
          if (IN.fetchTo) evPush(stepGoto(IN.fetchTo));
          IN.s = 'fetch'; IN.t = 0;
        }
      } else if (IN.s === 'fetch') {
        if (IN.fetchTo === 'p1w' && (zone === 'corridor' || zone === 'session')) {      // tu as bougé pendant qu'elle venait : elle change de chemin
          IN.fetchTo = zone === 'session' ? '' : 'c2';
          EV.steps.length = 0; evPush(stepWalk(EV.node, EV.node));                       // d'abord revenir au dernier point (jamais à travers un mur)
          if (IN.fetchTo) evPush(stepGoto(IN.fetchTo));
        }
        if (!EV.steps.length) {
          evSay(TXT.invite, null, null, { direct: true });
          let fz = null; evPush(function (dt) { if (!fz) fz = stepFace(Math.atan2(playerL.x - EV.x, playerL.z - EV.z)); return fz(dt); }, stepWait(1.0, 'stand'));
          IN.s = 'inviting'; IN.t = 0; IN.refetch = IN.refetch || 0;
        }
      } else if (IN.s === 'inviting') {                            // elle reste devant toi tant que sa phrase n'est pas lue ; si tu as bougé, elle te suit (3 fois au plus)
        IN.t += dt;
        if (!EV.steps.length && IN.t > 1.5 && roomAt(EV.x, EV.z) !== (zone === 'outside' ? 'waiting' : zone) && IN.refetch < 3) { IN.refetch++; IN.s = 'prep'; IN.t = 0; }
        else if (!EV.steps.length && ((IN.t > 2.5 && !sayState) || IN.t > 14)) { IN.refetch = 0; evelynApi.sit(); IN.s = 'seating'; IN.t = 0; }
      } else if (IN.s === 'seating') {
        if (!EV.steps.length && EV.mode === 'sit' && EV.node === 'armchair') {
          IN.s = 'invited'; IN.t = 0;
          if (seated && seatSpot && seatSpot.talk) introRoomOffer(); else { try { window.EvelynTherapy && window.EvelynTherapy.accept(); } catch (e) { /* rien */ } }
        }
      } else if (IN.s === 'invited') {
        if (talk.isOpen()) { IN.s = 'session'; IN.t = 0; evHideSay(); }
      } else if (IN.s === 'session') {                             // te lever = la séance est finie
        if (!talk.isOpen() && !seated) { IN.s = 'off'; introPhase = 'done'; introSave('done'); }
      }
    }

    // ═════════ LA TEMPÊTE : la nuit tombe, Evelyn te garde chez elle, éteint les lumières et s'endort ═════════
    // Déclenchée (1) par un souci technique de la séance (evelyn-core.js appelle window.BT_STORM.begin('tech')), (2) par le cycle de 10 minutes (buildNeige).
    // Déroulé : elle le dit -> se lève -> te dit de rester (il fait nuit, tempête) -> te suit en insistant (dormir fait passer la nuit) -> « je vais dormir »
    //   -> éteint les lumières des autres salles puis celle de sa chambre -> se couche sur une moitié du lit (animation « sleep »).
    //   Cliquer sur elle ne la réveille pas (« zzz »). Cliquer sur le lit : tu t'allonges à côté, rêve (mini-jeu de Pitou), et au réveil il fait jour,
    //   la tempête est partie et elle est déjà assise dans son salon. Si tu ne dors jamais, la nuit et la tempête ne finissent jamais.
    const ROOM_NODE = { waiting: 'w2', corridor: 'c2', session: 's2', bedroom: 'b2' };
    function sayDone() { return !sayState; }
    function stormCanBegin(reason) {
      if (ST.on || !opts.weather || !avatar) return false;
      if (performance.now() - lastTick > 1500) return false;                     // la neige n'est pas le monde actif
      if (introPhase === 'swing' || evSwOn || EV.node === 'swing') return false;  // pas avant qu'elle t'ait invité chez elle
      if (bedSleep && bedSleep.isSleeping()) return false;
      if (reason !== 'tech' && reason !== 'arrival' && (talk.isOpen() || reader.isOpen() || evJ.isOpen() || ['idle', 'called', 'offer', 'refused', 'walk', 'enter', 'welcome', 'leave', 'prep', 'fetch', 'inviting', 'seating', 'invited', 'session'].indexOf(IN.s) >= 0)) return false;
      return true;
    }
    function sayIdle() { const q = sayState; return !q || ST.t > 25 || (!!q.choices && q.i === q.lines.length - 1 && q.seen > 1600 + q.lines[q.i].length * 60); }   // toutes les répliques lues ; les boutons restent sans la bloquer
    function sayAskSleep(line) {                                                 // secours (cerveau coupé) : « non » = elle reste levée, elle ne se couche plus de force
      evSay(line, [TXT.sleepYes, TXT.sleepNo], function (i) {
        if (!ST.on || ST.s !== 'invite') return;
        if (i === 0) { evSay(pickFresh('sleepGo', TXT.sleepGo)); ST.s = 'bedtime'; ST.t = 0; }
        else { evSay(pickFresh('stayUp', TXT.stayUp)); ST.s = 'awake'; ST.t = 0; }
      });
    }
    function nightFallback() { ST.dec = (ST.dec || 0) + 1; ST.s = 'invite'; ST.t = 0; ST.retry = (ST.retry || 0) + 1; sayAskSleep(pickFresh('sleepAsk', TXT.sleepAsk)); }
    function nightGoBed(say) {                                                   // elle a CHOISI d'aller dormir
      const near = roomAt(EV.x, EV.z) === zone && Math.hypot(EV.x - playerL.x, EV.z - playerL.z) < 3.4;
      if (say && near) evSay(say, null, null, { direct: true });
      lifeRec('you went to bed for the night');
      ST.s = 'bedtime'; ST.t = 0;
    }
    async function nightDecide() {                                               // le cerveau choisit : dormir, rester debout, écrire, proposer une séance, parler…
      ST.s = 'deciding'; ST.t = 0; const my = ST.dec = (ST.dec || 0) + 1;
      if (!lifeAvail()) { nightFallback(); return; }
      try {
        const res = await window.EvelynTherapy.life({ perception: lifePerception('it is night and you decide what to do with it') +
          '\nYou are at home, not in a session. You usually sleep at night, but nothing forces you: choose freely. You may go to bed (do \"sleep\"), stay up and do something else (write in your journal, sit, go somewhere, read), propose a session (do \"invite_session\"), or speak to them first (do \"come_say\"). If they are in the room with you, ask them rather than assume. Never switch off the light of a room where they are. Do not reuse formulas: say something new, short and true to this moment (your recent lines are listed above). Do not announce the storm and do not announce that you are going to sleep with a fixed phrase. Doing nothing is a valid choice.' + (FR ? '\nSpeak and write in French.' : '') });
        if (!res) throw new Error('no answer');
        if (!ST.on || ST.dec !== my || ST.s !== 'deciding') return;             // entre-temps la situation a changé
        LIFE.fails = 0; LIFE.lastAt = LIFE.t; LIFE.next = LIFE.t + Math.max(60, Math.min(600, (res.nextMin || 3) * 60));
        if (res.act === 'sleep') { nightGoBed(String(res.say || '').trim().slice(0, 300)); return; }
        ST.s = 'awake'; ST.t = 0;
        lifeAct(res);
      } catch (e) {
        console.warn('[nuit]', e && e.message || e);
        if (ST.on && ST.dec === my && ST.s === 'deciding') nightFallback();
      }
    }
    stormDawnFn = function () { stormDawn(); };
    function stormBegin(reason, o) {
      if (reason === 'tech') return false;                                        // un Worker en panne ne fait JAMAIS tomber la nuit : seul le cycle de 10 min (ou l'arrivée) la déclenche
      if (!stormCanBegin(reason)) return false;
      if (reason === 'tech') {                                                    // un souci technique ne déclenche la tempête que PARFOIS
        let last = 0; try { last = +localStorage.getItem('neige.stormlast') || 0; } catch (e) { /* rien */ }
        if (Date.now() - last < 20 * 60000 || Math.random() > 0.3) return false;
      }
      try { localStorage.setItem('neige.stormlast', String(Date.now())); } catch (e) { /* rien */ }
      ST.on = true; ST.reason = reason; ST.s = 'start'; ST.t = 0; ST.nag = 0; ST.nextNag = 4; ST.shared = false; ST.hint = false; ST.morning = false; ST.retry = 0; ST.dec = 0;
      if (reason === 'tech') dayNote('A technical problem cut your session short: you do not remember how it ended. Night fell right after.');
      else if (reason === 'arrival') dayNote('You invited them into your house as night fell.');
      else if (reason !== 'resume') dayNote('Night fell.');
      evHideSay(); EV.steps.length = 0; IN.s = 'off';
      opts.weather.startNight(reason === 'tech' ? true : reason === 'resume' ? 'instant' : false);     // « il fait déjà nuit » : vite si c'est elle qui le déclenche
      return true;
    }
    function askTherapy() {                                                      // « je suis thérapeute, séance gratuite si tu veux » : accepter appelle EvelynTherapy.accept()
      evSay(TXT.therapist, [TXT.therapistYes0, TXT.therapistNo0], function (i) {
        if (i === 0) {
          dayNote('You proposed a session and they accepted.');
          ST.s = 'sess'; ST.t = 0; ST.opened = false; ST.endT = 0;
          evSay(TXT.therapistYes); evelynApi.sit();
          try { window.EvelynTherapy && window.EvelynTherapy.accept(); } catch (e) { console.warn('[séance]', e); }
        } else { dayNote('You proposed a session and they declined.'); evSay(TXT.therapistNo); ST.s = 'wait_in'; ST.t = 0; }       // pas de séance : pas de carnet, elle propose vite de dormir
      });
    }
    function stormDawn() {                                                       // on a dormi : le jour est là, la tempête est partie, elle est assise dans son salon
      if (opts.weather) opts.weather.dawn();
      EV.steps.length = 0; evHideSay();
      ST.on = false; ST.s = ''; ST.shared = false; ST.hint = false; ST.retry = 0;
      dayDawn(); dayNote('A new day began: you woke up.');
      try { localStorage.setItem('neige.stormdone', '1'); } catch (e) { /* rien */ }      // la première nuit est passée : plus d'annonces d'office
      evelynApi.teleportToChair();
      setLight('session', true, 'evelyn'); setLight('bedroom', false, 'evelyn');
      IN.s = 'off'; introPhase = 'done'; introSave('done');
      ST.morning = true;
    }
    function stormStep(dt) {
      ST.t += dt;
      const inside = zone !== 'outside';
      if (ST.s === 'start') {
        const first = (function () { try { return !localStorage.getItem('neige.stormdone'); } catch (e) { return true; } })();
        if (ST.reason === 'tech') { if (first) evSay(TXT.tech); ST.s = 'tech_wait'; ST.t = 0; }
        else if (ST.reason === 'arrival') { ST.s = 'tell'; ST.t = 0; }
        else { if (inside && first) evSay(TXT.stormFall); ST.s = 'wait_in'; ST.t = 0; }
      } else if (ST.s === 'tell') {                                              // elle vient te voir (jamais depuis une autre pièce), puis elle se présente
        const want = inside ? zone : 'waiting';
        if (!EV.steps.length) {
          if (roomAt(EV.x, EV.z) !== want || Math.hypot(EV.x - playerL.x, EV.z - playerL.z) > 3.4) evelynApi.goTo(ROOM_NODE[want] || 'w2');
          else if (sayIdle()) { askTherapy(); ST.s = 'offer_t'; ST.t = 0; }
        }
      } else if (ST.s === 'offer_t') {                                           // tu peux accepter ou refuser ; sans réponse, elle passe à autre chose
        if (ST.t > 120 && !sayState) { ST.s = 'wait_in'; ST.t = 0; }
      } else if (ST.s === 'sess') {                                              // séance gratuite acceptée : elle t'attend dans son fauteuil
        if (talk.isOpen()) { ST.opened = true; ST.endT = 0; }
        if (ST.opened && !talk.isOpen()) { ST.endT = (ST.endT || 0) + dt; if (!seated || ST.endT > 25) { dayNote('The session with them took place and ended.'); ST.s = 'diary'; ST.t = 0; } }
        else if (!ST.opened && ST.t > 240) { dayNote('You waited for them to start the session, but they never did.'); try { window.EvelynTherapy && window.EvelynTherapy.decline(); } catch (e) { /* rien */ } evSay(TXT.therapistNo); ST.s = 'wait_in'; ST.t = 0; }
      } else if (ST.s === 'diary') {                                             // dans tous les cas : elle va écrire dans son carnet, referme sa porte, elle reste verrouillée
        if (!EV.steps.length && sayIdle()) {
          sessionPage();                                           // elle décide elle-même, plus tard, si elle écrit et quoi
          if (!bedOpen) evPush(stepClose('door:bedroom'));       // seulement la toute première nuit : une fois la chambre ouverte, elle ne referme plus sa porte
          ST.s = 'diary_wait'; ST.t = 0;
        }
      } else if (ST.s === 'diary_wait') {
        if (!EV.steps.length) { ST.s = 'wait_in'; ST.t = 0; }
      } else if (ST.s === 'tech_wait') {                                         // elle dit le problème, assise ; puis elle se lève
        if ((sayDone() && ST.t > 1.5) || ST.t > 12) { if (seated) standUp(true); ST.s = 'wait_in'; ST.t = 0; }
      } else if (ST.s === 'wait_in') {
        if (inside && !seated) {
          const n = ROOM_NODE[zone] || 'w2';
          if (EV.node !== n || EV.mode !== 'stand') evelynApi.goTo(n);
          ST.s = 'come'; ST.t = 0;
        }
      } else if (ST.s === 'come') {
        if (!EV.steps.length) nightDecide();                                     // c'est son cerveau qui décide ce qu'elle fait de la nuit
      } else if (ST.s === 'deciding') {
        if (ST.t > 30) nightFallback();                                          // cerveau trop lent : on retombe sur la proposition simple
      } else if (ST.s === 'awake') {                                             // elle a choisi de rester levée : sa vie normale continue (lifeTick) ; la nuit ne finit que quand tu dors
        if (ST.t > 150 && !lifeAvail() && !EV.steps.length && sayIdle()) {
          if ((ST.retry || 0) < 2) nightFallback();
          else { evSay(pickFresh('sleepLater', TXT.sleepLater)); ST.s = 'bedtime'; ST.t = 0; }     // sans cerveau, après deux refus, elle se couche seule
        }
      } else if (ST.s === 'invite') {
        if (ST.t > 35 && !EV.steps.length) { evHideSay(); evSay(pickFresh('sleepLater', TXT.sleepLater)); ST.s = 'bedtime'; ST.t = 0; }       // sans réponse : elle se couche quand même (une seule proposition, pas d'insistance)
      } else if (ST.s === 'follow') {                                            // elle te suit et insiste, sans te forcer
        if (!EV.steps.length && sayIdle()) {
          const rm = roomAt(EV.x, EV.z), want = inside ? zone : 'waiting';
          if (rm !== want || (EV.node !== ROOM_NODE[want] && Math.hypot(EV.x - playerL.x, EV.z - playerL.z) > 3.4)) evelynApi.goTo(ROOM_NODE[want] || 'w2');
          else if (ST.t > ST.nextNag) {
            if (ST.nag >= 4) { evSay(TXT.stormSleep); ST.s = 'bedtime'; ST.t = 0; }
            else { sayAskSleep(TXT.stormNag[ST.nag % TXT.stormNag.length]); ST.nag++; ST.t = 0; ST.nextNag = 13; }
          }
        }
      } else if (ST.s === 'bedtime') {                                           // elle éteint, puis se couche
        if ((sayDone() && ST.t > 1) || ST.t > 20) {
          const L = getLights();
          ['session', 'corridor', 'waiting'].forEach(function (r) { if (L[r] && zone !== r) evelynApi.light(r, false); });     // jamais la lumière d'une pièce où tu es
          if (zone !== 'bedroom') evelynApi.light('bedroom', false);
          dayNote('You turned in for the night and went to bed.');
          evelynApi.sleep(STORM_SLEEP_DX);
          ST.s = 'tuck'; ST.t = 0;
        }
      } else if (ST.s === 'tuck') {
        if (!EV.steps.length && EV.mode === 'sleep') { ST.shared = true; ST.s = 'asleep'; ST.t = 0; evHideSay(); }
      } else if (ST.s === 'asleep') {                                            // elle dort : la nuit ne finit que si tu dors aussi
        /* plus de texte « Evelyn dort » */
      }
    }

    function evActorUpdate(dt) {
      evFlow();
      try { if (ST.on) stormStep(dt); else introStep(dt); } catch (e) { if (!introStep.warned) { introStep.warned = 1; console.error('[accueil d\'Evelyn]', e); } }
      evSavePos(dt);                                     // position gardée à chaque instant (clé à part dans la neige)
      if (EV.steps.length) {
        // plusieurs étapes instantanées d'affilée sont jouées dans la même image
        for (let guard = 0; guard < 8 && EV.steps.length; guard++) {
          if (EV.steps[0](dt)) EV.steps.shift(); else break;
        }
      }
      // plus de trajet en cours : elle s'arrête (avant, l'animation « walk » continuait sur place, par exemple après la séance)
      if (!EV.steps.length && EV.anim === 'walk' && !(IN.s === 'walk' && !ST.on)) evAnim(EV.mode === 'sit' ? 'sit' : 'stand');
      // sa chambre verrouillée reste fermée quand elle n'est pas en chemin ; les portes qu'ELLE a ouvertes, elle les referme derrière elle (jamais sur toi)
      Object.keys(doors).forEach(function (k) {
        const d = doors[k];
        if (!d || !d._ev) return;
        if (!d.goal) { d._ev = false; return; }
        if (EV.steps.length || IN.s === 'enter' || IN.s === 'welcome' || IN.s === 'walk') return;
        if (Math.hypot(playerL.x - d.cx, playerL.z - d.zc) < 1.4 || Math.hypot(EV.x - d.cx, EV.z - d.zc) < 1.1) return;
        d.goal = 0; d._ev = false;
      });
      { const bd0 = doors['door:bedroom']; if (bd0 && !bedOpen && bd0.goal && !EV.steps.length && Math.hypot(playerL.x - bd0.cx, playerL.z - bd0.zc) > 1.4) { bd0.goal = 0; bd0._ev = false; } }
      if (!bedChecked) {                                // une porte sauvegardée « ouverte » est refermée tant qu'elle est verrouillée
        bedChecked = true;
        const bd = doors['door:bedroom'];
        if (bd && !bedOpen && zone !== 'bedroom') { bd.goal = 0; bd.openT = 0; }
      }
      if (!bedOpen && EV.mode === 'sleep') { bedOpen = true; introSave(introPhase); }     // elle s'y couche : déverrouillée pour de bon (écrire dans son carnet ne l'ouvre pas)
      // elle parle debout : animation « Standing Talking » et corps tourné vers toi (avant : elle parlait de dos ou de profil)
      if (evAvatar && !EV.steps.length && EV.mode === 'stand' && !talk.isOpen() && IN.s !== 'walk' && IN.s !== 'bellwalk' && IN.s !== 'bellback') {
        const sp = evSpeaking();
        if (EV.anim === 'stand' && sp) evAnim('stand_talk');
        else if (EV.anim === 'stand_talk' && !sp) evAnim('stand');
        if (sp && (EV.anim === 'stand' || EV.anim === 'stand_talk') && !sayOccluded()) EV.yaw += angDiff(EV.yaw, Math.atan2(playerL.x - EV.x, playerL.z - EV.z)) * Math.min(1, dt * 5);
      }
      if (avatar) {
        avatar.position.set(EV.x + AVATAR_OFFSET.x, EV.y + AVATAR_OFFSET.y, EV.z + AVATAR_OFFSET.z);
      // au lit : on mesure le corps VRAIMENT affiché (les os seuls la laissaient en travers), puis : dans la longueur du lit,
      // tête à l'oreiller, sur sa moitié, et posée SUR la couette
      if (EV.mode === 'sleep' && avatar.parent) {
        avatar.updateMatrixWorld(true);
        const pts = [], v = new THREE.Vector3();
        let head = null;
        avatar.traverse(function (o) {
          if (o.isBone && !head && /Head$/i.test(o.name)) head = o;
          if (!o.isMesh || !o.visible || !o.geometry || !o.geometry.attributes.position) return;
          const n = o.geometry.attributes.position.count, pas = Math.max(1, Math.floor(n / 250));
          for (let i = 0; i < n; i += pas) {
            if (o.getVertexPosition) o.getVertexPosition(i, v);
            else { v.fromBufferAttribute(o.geometry.attributes.position, i); if (o.isSkinnedMesh) (o.applyBoneTransform || o.boneTransform).call(o, i, v); }
            pts.push(avatar.parent.worldToLocal(o.localToWorld(v.clone())));
          }
        });
        if (pts.length > 20) {
          const box = new THREE.Box3().setFromPoints(pts), c = box.getCenter(new THREE.Vector3());
          let xx = 0, zz = 0, xz = 0;
          pts.forEach(function (p) { const dx = p.x - c.x, dz = p.z - c.z; xx += dx * dx; zz += dz * dz; xz += dx * dz; });
          const t = 0.5 * Math.atan2(2 * xz, xx - zz);                // axe le plus long du corps, vu de dessus
          let ax = Math.cos(t), az = Math.sin(t);
          if (head) { const q = avatar.parent.worldToLocal(head.getWorldPosition(new THREE.Vector3())); if ((q.x - c.x) * ax + (q.z - c.z) * az < 0) { ax = -ax; az = -az; } }
          let turn = Math.PI - Math.atan2(ax, az);                     // la tête vers le mur du fond
          turn = Math.atan2(Math.sin(turn), Math.cos(turn));
          EV.yaw += turn * 0.15;
          EV.x += (BED.x + (EV.bedDx === undefined ? -0.42 : EV.bedDx) - c.x) * 0.15;
          EV.z += (IZ0 + 0.3 - box.min.z) * 0.15;
          EV.y += (F + 0.77 - box.min.y) * 0.15;
          avatar.position.set(EV.x + AVATAR_OFFSET.x, EV.y + AVATAR_OFFSET.y, EV.z + AVATAR_OFFSET.z);
        }
      }
        avatar.rotation.y = EV.yaw;
        therapistHit.position.set(EV.x, EV.y + 0.95, EV.z);
      }
      evPlaceSay();
    }

    // ── objets utilisables : assis, debout ──
    // On s'assoit en cliquant sur n'importe quel siège (canapé, fauteuils, banc, chaise de la séance)
    function sitDown(id) {
      const sp = SITS[id];
      if (!sp || seated || (sp.enabled && !sp.enabled())) return;
      seated = true;
      seatSpot = sp;
      trackSit();
      talk.hideBubble(true);
      if (opts.view) opts.view.set(Math.atan2(sp.dir[0], sp.dir[1]), -0.08);
      if (sp.talk) {
        talk.setSeated(true);                                                     // EvelynTherapy sait que tu es en face d'elle ; la séance s'ouvre seulement si elle a accepté
        try { introRoomOffer(); } catch (e) { console.warn('[séance]', e); }
        setTimeout(function () {                 // toujours rien : elle le dit, au lieu de rester muette
          if (ST.on || !seated || seatSpot !== sp || talk.isOpen() || reader.isOpen() || EV.mode !== 'sit' || EV.node !== 'armchair') return;
          const T = window.EvelynTherapy, S = window.BadTherapistSociety, a = S && S.registry && S.registry.actor('evelyn');
          console.warn('[séance] ne s\'ouvre pas : ' + JSON.stringify({ EvelynTherapy: !!T, accepte: T ? T.isAccepted() : null, etat: IN.s, lieuVraieEvelyn: a ? a.loc : null }));
          evSay(TXT.tech);                                                         // pas de tempête : juste sa phrase
        }, 25000);
        setTimeout(function () {
          if (seated && seatSpot === sp && !talk.isOpen() && !reader.isOpen()) talk.open();
        }, 900);
      }
    }

    function standUp(silent) {
      if (!seated) return;
      const sp = seatSpot;
      seated = false;
      seatSpot = null;
      trackSit();
      const p = toParent(sp.x + sp.stand.x, sp.z + sp.stand.z);
      camera.position.x = origin.x + p.x;
      camera.position.z = origin.z + p.z;
      camera.position.y = (baseEye === null ? origin.y + gy + 1.7 : baseEye) + F;
      if (sp.talk) {
        talk.endSession();                                                        // tu te lèves : la séance est FINIE (elle relit tout seule et met sa mémoire à jour)
        talk.setSeated(false);
        if (!silent) talk.farewell();
      }
    }
    sitHook = function (id) { if (seated) standUp(); else sitDown(id); };

    // ── clic / survol (souris et doigt) ──
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    function modalOpen() { return reader.isOpen() || talk.isOpen() || evJ.isOpen() || !!(playerJournal && playerJournal.isOpen()); }
    function busyWorld() { return !!(opts.isBusy && opts.isBusy()); }

    function ray(ev) {
      const r = canvasEl.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      return true;
    }

    function pick(ev) {
      if (modalOpen() || busyWorld() || !ray(ev)) return null;
      if (Math.hypot(playerL.x, playerL.z) > 30) return null;
      raycaster.far = 7;
      const hits = raycaster.intersectObject(g, true);
      for (let i = 0; i < hits.length; i++) {
        let o = hits[i].object;
        if (o.userData.passThrough) continue;
        while (o && !o.userData.use) o = o.parent;
        if (!o) return null;                       // quelque chose de plein est devant : rien à cliquer
        return { use: o.userData.use, idx: o.userData.idx };
      }
      return null;
    }

    function itemReach(it) {
      if (it.rooms.indexOf(zone) === -1) return false;
      if (it.enabled && !it.enabled()) return false;
      return Math.hypot(playerL.x - it.x, playerL.z - it.z) <= it.range + 0.6;
    }

    canvasEl.addEventListener('mousemove', function (ev) {
      const p = pick(ev);
      hoverBook = p && p.use === 'book' ? p.idx : -1;
      pjFx.hover = !!(p && p.use === 'playerdiary');
      if (p) canvasEl.style.cursor = 'pointer';
    });
    canvasEl.addEventListener('mouseleave', function () { hoverBook = -1; pjFx.hover = false; });

    let downX = 0, downY = 0;                       // on ignore le clic qui termine un glissé (regard autour de soi)
    canvasEl.addEventListener('pointerdown', function (ev) { downX = ev.clientX; downY = ev.clientY; });
    canvasEl.addEventListener('click', function (ev) {
      if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > 8) return;
      const p = pick(ev);
      if (!p) return;
      if (p.use === 'book') {
        if (zone !== 'session') return;
        const s = slots[p.idx];
        if (!s || !s.data) return;
        hoverBook = -1;
        const bt = s.data.title || s.data.titre;
        if (bt && openedBooks.indexOf(String(bt)) === -1) openedBooks.push(String(bt).slice(0, 60));
        reader.open(s.data);
      } else if (p.use === 'therapist') {
        if (EV.mode === 'sleep') return;     // elle dort : on ne la réveille pas, on voit juste des « zzz »
        if (introPhase === 'swing' && (IN.s === 'offer' || IN.s === 'bellwalk' || IN.s === 'bellback')) return;      // elle attend ta réponse / elle marche : un clic ne doit pas effacer les boutons
        if (introPhase === 'swing' && IN.s === 'called' && Math.hypot(camera.position.x, camera.position.z + 7.5) < 6) { offerNow(TXT.talk); return; }     // tu es venu lui parler : elle te fait sa proposition
        if (introPhase === 'swing' && evSwOn && IN.s === 'refused') {                 // tu as refusé : elle ne redemande pas, elle te dit comment entrer
          IN.clicks = (IN.clicks || 0) + 1; if (IN.clicks % 3 === 0) moodUp();
          evSay(pickLine(S.refusedClick));
          return;
        }
        let opened = false;
        if (zone === 'session' && introPhase !== 'swing' && !evSwOn) { hoverBook = -1; talk.hideBubble(true); opened = talk.open(); }    // dans la salle de séance : la conversation
        if (!opened) { if (chatOk() && !CHAT.busy) chatOpen(); else evSay(clickLine()); }                                                // partout ailleurs : une réplique, jamais le silence
      } else {
        const it = ITEMS[p.use];
        if (it && itemReach(it)) it.fn();
      }
    });

    // ── déplacements : murs, meubles et portes fermées ──
    const PR = 0.3;
    function pushOut(x, z) {
      for (let it = 0; it < 2; it++) {
        for (let i = 0; i < SOLIDS.length; i++) {
          const c = SOLIDS[i];
          if (c.active && !c.active()) continue;
          const cx = Math.max(c.x0, Math.min(c.x1, x)), cz = Math.max(c.z0, Math.min(c.z1, z));
          const dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
          if (d2 >= PR * PR) continue;
          if (d2 > 1e-8) {
            const d = Math.sqrt(d2);
            x += dx / d * (PR - d);
            z += dz / d * (PR - d);
          } else {
            const l = x - c.x0, rr = c.x1 - x, t = z - c.z0, b = c.z1 - z;
            const m = Math.min(l, rr, t, b);
            if (m === l) x = c.x0 - PR; else if (m === rr) x = c.x1 + PR; else if (m === t) z = c.z0 - PR; else z = c.z1 + PR;
          }
        }
      }
      return [x, z];
    }

    // Evelyn est solide : on ne la traverse plus (sauf couchée, ou sur la balançoire)
    const EV_R = 0.25;
    function pushEvelyn(x, z) {
      const e = evState();
      if (!avatar || !avatar.visible || !e || e.mode === 'sleep' || e.node === 'swing') return [x, z];
      const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz), r = PR + EV_R;
      if (d >= r || d < 1e-4) return [x, z];
      return [e.x + dx / d * r, e.z + dz / d * r];
    }
    function stormLock() { return ST.on || !!(opts.weather && opts.weather.isNight()); }
    // on avance par pas de 10 cm : même avec une image lente, on ne saute plus par-dessus un mur
    function resolveMove(from, to) {
      let dx = to.x - from.x, dz = to.z - from.z;
      const len = Math.hypot(dx, dz);
      let x = from.x, z = from.z;
      if (len > 1.5) { x = to.x; z = to.z; dx = 0; dz = 0; }          // téléportation, pas un pas
      const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.1));
      const keepIn = stormLock() && Math.abs(from.x) < W / 2 && from.z > -D / 2 && from.z < D / 2;
      for (let i = 0; i < n; i++) {
        let t = pushEvelyn(x + dx / n, z + dz / n);
        t = pushOut(t[0], t[1]);
        x = t[0]; z = t[1];
        if (keepIn && z > D / 2 - 0.5) { z = D / 2 - 0.5; stormBlockedAt = performance.now(); }      // porte ouverte ou non : on ne sort pas
      }
      return [x, z];
    }
    let stormBlockedAt = -1e9, stormTextAt = -1e9;
    function stormDoorText(at) {
      if (!stormLock() || !insideNow || !opts.weather) return;
      const d = doors['door:front'], now = performance.now();
      const atOpenDoor = d && d.goal && Math.hypot(at.x - d.cx, at.z - d.zc) < 1.6;
      if (!(atOpenDoor || now - stormBlockedAt < 200) || now - stormTextAt < 4500) return;
      stormTextAt = now;
      /* plus de texte : la porte reste simplement bloquée */
    }

    // hauteur du sol sous les pieds : porche et marches, puis plancher de la maison
    floorRiseFn = function (px, pz) {
      if (seated && seatSpot) return F + (seatSpot.eye - 1.7);     // assis : les yeux descendent
      const l = fromParent(px, pz);
      return riseAt(l.x, l.z);
    };
    function riseAt(x, z) {
      if (Math.abs(x) < W / 2 - 0.05 && z > -D / 2 && z < D / 2) return F;
      if (Math.abs(x) <= 1.0 && z >= D / 2) {
        const e = D / 2 + 2.45;
        if (z <= e) return F;
        const t = (D / 2 + 2.95 - z) / 0.5;
        if (t <= 0) return 0;
        return F * t * t * (3 - 2 * t);
      }
      return 0;
    }

    function roomAt(x, z) {
      for (let i = 0; i < ROOM_IDS.length; i++) {
        const r = ROOMS[ROOM_IDS[i]];
        if (x >= r.x0 - 0.02 && x <= r.x1 + 0.02 && z >= r.z0 - 0.02 && z <= r.z1 + 0.02) return ROOM_IDS[i];
      }
      return null;
    }

    // Livres (chargés avec l'étagère)
    function loadBooksAll() { return loadBooksFn ? loadBooksFn() : Promise.resolve(); }

    // ── mémoire de position : si tu quittes le jeu dans la maison, tu reviens là où tu étais (pas devant la porte) ──
    const POS_KEY = 'neige.save';
    let posTimer = 0, lastSaved = '', restoreDone = false;
    const t0 = performance.now();

    function getView() {
      try {
        if (opts.view && typeof opts.view.get === 'function') {
          const v = opts.view.get();
          if (v && typeof v.yaw === 'number') return { yaw: v.yaw, pitch: v.pitch || 0 };
          if (Array.isArray(v)) return { yaw: v[0], pitch: v[1] || 0 };
        }
      } catch (e) { }
      return { yaw: camera.rotation.y, pitch: camera.rotation.x };
    }
    function putPlayer(lx, lz, yaw, pitch) {
      lastL = null;
      const p = toParent(lx, lz);
      camera.position.x = origin.x + p.x;
      camera.position.z = origin.z + p.z;
      camera.position.y = (baseEye === null ? origin.y + gy + 1.7 : baseEye) + F;
      if (opts.view && yaw !== undefined) opts.view.set(yaw, pitch || 0);
      if (opts.onTeleport) opts.onTeleport();                // le monde recalcule la hauteur du joueur (outside.js : walkY)
    }
    function resetToEntrance() {
      lastL = null;
      if (seated) standUp(true);
      putPlayer(0, IZ1 - 0.9, Math.PI, 0);                  // dans la salle d'attente, face à l'intérieur
      doors['door:front'].goal = 1;
    }
    function keepPosition(dt, l, dH) {
      // 1) au démarrage : le monde remet peut-être le joueur devant la porte ; on le replace dans la maison
      if (!restoreDone) {
        if (performance.now() - t0 > 9000) restoreDone = true;
        else {
          let rec = null;
          try { rec = JSON.parse(localStorage.getItem(POS_KEY) || 'null'); } catch (e) { }
          if (!rec || !rec.inside) restoreDone = true;
          else if (!insideNow && dH < 12 && l.z > D / 2 - 0.5) {
            putPlayer(rec.x, rec.z, rec.yaw, rec.pitch);
            doors['door:front'].goal = 1;
            restoreDone = true;
          }
        }
      }
      // 2) en jeu : on retient où l'on est (une fois par seconde)
      posTimer += dt;
      if (posTimer < 1) return;
      posTimer = 0;
      if (!restoreDone) return;
      let rec;
      if (dH < 40 && insideNow) { const v = getView(); rec = { inside: true, x: +l.x.toFixed(2), z: +l.z.toFixed(2), yaw: +v.yaw.toFixed(3), pitch: +v.pitch.toFixed(3) }; }
      else rec = { inside: false };
      const j = JSON.stringify(rec);
      if (j !== lastSaved) { lastSaved = j; try { localStorage.setItem(POS_KEY, j); } catch (e) { } }
    }

    // ── mise à jour de l'intérieur, à chaque image ──
    interiorUpdate = function (dt, time) {
      lastTick = performance.now();

      // portes
      Object.keys(doors).forEach(function (id) {
        const d = doors[id];
        if (d.saveGoal !== d.goal) { d.saveGoal = d.goal; saveDoor(id, d.goal === 1); }
        if (d.openT < d.goal) d.openT = Math.min(d.goal, d.openT + dt / 0.65);
        else if (d.openT > d.goal) d.openT = Math.max(d.goal, d.openT - dt / 0.65);
        const e = d.openT * d.openT * (3 - 2 * d.openT);
        d.pivot.rotation.y = d.s * 1.65 * e;
      });

      // lit : le script de sommeil pilote la caméra pendant qu'on dort
      if (bedSleep) bedSleep.update(dt);
      const sleeping = !!(bedSleep && bedSleep.isSleeping());
      if (sleeping && opts.view && typeof opts.view.set === 'function') {
        _eu.setFromQuaternion(camera.quaternion, 'YXZ');
        try { opts.view.set(_eu.y, _eu.x); } catch (e) { }
      }

      const px = camera.position.x - origin.x, pz = camera.position.z - origin.z;
      const l = fromParent(px, pz);
      playerL.x = l.x; playerL.z = l.z;
      const dH = Math.hypot(l.x, l.z);

      // zone du joueur
      const inside = Math.abs(l.x) < W / 2 && l.z > -D / 2 && l.z < D / 2;
      insideNow = inside;
      if (inside !== insideLast) {
        try { neigeMusicZone(inside); } catch (e) { }                       // la musique de la neige suit le joueur (dehors / dedans)                                          // entrer / sortir : neige-world.js est prévenu (musique éventuelle)
        if (insideLast !== null || inside) { try { if (opts.onInside) opts.onInside(inside); } catch (e) { } }
        insideLast = inside;
      }
      if (!DREAM && window.__btHouseInside !== inside) {                  // pour les autres fichiers (ex. bulles des PNJ : à cacher quand on est dedans)
        window.__btHouseInside = inside;
        try { window.dispatchEvent(new CustomEvent('badtherapist:house-inside', { detail: { inside: inside } })); } catch (e) { }
      }
      const prevZone = zone;
      if (inside) {
        const r = roomAt(l.x, l.z);
        if (r) curRoom = r;
        else if (!curRoom) curRoom = 'waiting';              // dans l'épaisseur de la porte d'entrée
        zone = curRoom;
      } else { zone = 'outside'; curRoom = null; }

      // entrer dans la salle de séance : Evelyn dit bonjour (une fois par minute au plus)
      if (zone === 'session' && prevZone !== 'session' && !seated && evelynHome() && EV.mode === 'sit' && performance.now() - lastGreet > 45000) {
        lastGreet = performance.now();
        talk.greetStanding();
      }
      if (zone !== 'session' && !seated && talk.isOpen()) talk.endSession();   // on s'éloigne en pleine conversation

      // hauteur des yeux (porche, marches, plancher) et verrouillage assis
      if (sleeping) {
        // makeSleepable place la caméra
      } else if (seated) {
        const sp = toParent(seatSpot.x, seatSpot.z - (seatSpot.talk ? 0.02 : 0));
        camera.position.x = origin.x + sp.x;
        camera.position.z = origin.z + sp.z;
        camera.position.y = (baseEye === null ? origin.y + gy + 1.7 : baseEye) + F + (seatSpot.eye - 1.7);
      } else if (dH < 60) {
        const rise = riseAt(l.x, l.z);
        if (rise > 0.001) {
          if (baseEye === null) baseEye = origin.y + gy + 1.7;
          camera.position.y = baseEye + rise;
          raised = true;
        } else if (raised) {
          camera.position.y = baseEye;
          raised = false;
        } else if (dH < 40) baseEye = camera.position.y;
      } else raised = false;

      // murs, meubles, portes fermées, Evelyn
      if (!seated && !sleeping && Math.abs(l.x) < W / 2 + 3 && l.z > -D / 2 - 3 && l.z < D / 2 + 4) {
        const t = resolveMove(lastL || l, l);
        lastL = { x: t[0], z: t[1] };
        if (t[0] !== l.x || t[1] !== l.z) {
          const np = toParent(t[0], t[1]);
          camera.position.x = origin.x + np.x;
          camera.position.z = origin.z + np.z;
          playerL.x = t[0]; playerL.z = t[1];
        }
      } else lastL = null;
      stormDoorText(playerL);

      stepFollow(dt, zone);
      stepFire(time, zone);
      outsideLights(dt, zone !== 'outside');
      stepAmbient(dt, zone !== 'outside');
      for (let i = 0; i < extras.length; i++) extras[i](dt, time);
      evActorUpdate(dt);

      // portes de placard, tiroir
      for (let i = 0; i < openables.length; i++) {
        const op = openables[i];
        if (op.saveGoal !== op.goal) { op.saveGoal = op.goal; saveDoor(op.id, op.goal === 1); }
        if (op.t === op.goal) continue;
        op.t += Math.sign(op.goal - op.t) * Math.min(Math.abs(op.goal - op.t), dt / 0.5);
        op.apply(op.t * op.t * (3 - 2 * op.t));
      }

      if (!DREAM) keepPosition(dt, l, dH);            // dreamcore : la position est sauvegardée par world_base.html

      // Evelyn, livres, téléphone
      if (dH < (evSwOn || DREAM ? 90 : 40)) {      // neige : la balançoire est loin de la maison, elle doit rester animée en chemin
        if (avatar) avatar.visible = evelynHome() || evDeparting;           // absente : son fauteuil est vide
        if (mixer && dH < (evSwOn || DREAM ? 90 : 25)) mixer.update(dt);
        for (let i = 0; i < slots.length; i++) {
          const s = slots[i];
          if (!s) continue;
          const target = (hoverBook === i && s.data) ? 0.55 : 0;
          s.glow += (target - s.glow) * Math.min(1, dt * 10);
          const sc = E_OFF + (E_ON - E_OFF) * K.session + fireBonus;
          s.mats[0].emissive.setRGB(1, 1, 1).multiply(WARM).multiplyScalar(sc);          // le dos porte sa texture (emissiveMap)
          s.mats[1].emissive.copy(s.base).multiply(WARM).multiplyScalar(sc);
          s.mats[2].emissive.copy(pagesColor).multiply(WARM).multiplyScalar(sc);
          if (s.glow > 0.003) {
            [s.mats[0], s.mats[1]].forEach(function (m) { m.emissive.r += s.glow; m.emissive.g += s.glow * 0.78; m.emissive.b += s.glow * 0.4; });
          }
        }
        if (evPhone) evPhone.update(dt, time);
      }

      // bulle d'Evelyn : au-dessus de sa tête, debout dans la salle de séance et sans lecture en cours
      if (zone === 'session' && !seated && !talk.isOpen() && !reader.isOpen() && !evJ.isOpen()) {
        const cp = toParent(CHAIR.x, CHAIR.z);
        bubbleV.set(origin.x + cp.x, origin.y + gy + F + BUBBLE_Y, origin.z + cp.z).project(camera);
        const cr = canvasEl.getBoundingClientRect();
        talk.updateBubble(
          cr.left + (bubbleV.x * 0.5 + 0.5) * cr.width,
          cr.top + (-bubbleV.y * 0.5 + 0.5) * cr.height,
          bubbleV.z < 1 && Math.abs(bubbleV.x) < 1.1 && bubbleV.y > -1.1 && bubbleV.y < 1.2
        );
        bubbleOn = true;
      } else if (bubbleOn) {
        talk.updateBubble(0, 0, false);
        bubbleOn = false;
      }

      // bouton « Stand up » / « Wake up » (grand, tactile)
      if (dH < 40 && !modalOpen() && seated) pill.show('Stand up', function () { standUp(); });      // plus de bouton « Wake up » : on se réveille en quittant le mini-jeu du lit (✕ ou Échap)
      else pill.hide();

      // bouton d'action : le plus proche gagne (portes, interrupteurs, cheminée, carnet, chaise)
      if (dH < 14) {
        if (!modalOpen() && !busyWorld()) {
          if (BUTTONS) {
            const ids = Object.keys(ITEMS);
            for (let i = 0; i < ids.length; i++) {
              const it = ITEMS[ids[i]];
              if (it.rooms.indexOf(zone) === -1) continue;
              if (it.silent || (it.enabled && !it.enabled())) continue;      // silent = pas de bouton (le carnet du tiroir se clique directement)
              const dd = Math.hypot(l.x - it.x, l.z - it.z);
              if (dd <= it.range) hub.request(it.id, it.label(), it.fn, dd);
            }
          }
        }
        hub.flush();
        hubActive = true;
      } else if (hubActive) {
        hub.flush();
        hubActive = false;
      }
    };

    // ── accès pour Evelyn (sa vie future), la console (F12) et les autres fichiers ──
    function pos(x, z) { const p = toParent(x, z); return { x: p.x, y: gy + F, z: p.z }; }
    houseApi = {
      getLights: function () { return Object.assign({}, getLights()); },
      setLight: setLight,
      toggleLight: function (id, who) { return setLight(id, !getLights()[id], who); },
      journal: evJ,
      phone: evPhone,
      ring: function (who) { return ringBell(who); },   // sonner à la porte (Evelyn, ou toi en console)
      bed: bedSleep,
      evelyn: evelynApi,
      resetPosition: function () { resetToEntrance(); },
      // TÉLÉPORTATION du joueur : directement assis sur la chaise en face d'Evelyn (début de séance). Renvoie false s'il ne peut pas (il dort...).
      sitAtSession: function () {
        if (bedSleep && bedSleep.isSleeping()) return false;
        if (seated) standUp(true);
        putPlayer(SEAT.x, SEAT.z, Math.atan2(SITS.seat.dir[0], SITS.seat.dir[1]), -0.08);
        sitDown('seat');
        return seated;
      },
      use: function (id) { const it = ITEMS[id]; if (it && itemReach(it)) { it.fn(); return true; } return false; },   // ex. BadTherapistHouse.use('door:front') (tu dois être à côté)
      items: function () { return Object.keys(ITEMS); },
      isInside: function () { return insideNow; },
      doors: function () { const o = {}; Object.keys(doors).forEach(function (k) { o[k] = doors[k].goal === 1; }); return o; },
      setDoor: function (id, open) { const d = doors['door:' + id] || doors[id]; if (d) d.goal = open ? 1 : 0; return !!d; },
      spots: {
        floorY: gy + F,
        entrance: pos(0, IZ1 - 0.3), waitingRoom: pos(0, 3.0), corridor: pos(0, 0.4),
        sessionRoom: pos(-2.6, -2.7), bedroomRoom: pos(3.1, -2.7),
        armchair: pos(CHAIR.x, CHAIR.z), desk: pos(TABLE.x, TABLE.z), phone: pos(TABLE.x + 0.5, TABLE.z + 0.4), fireplace: pos(FIRE.x, -4.1),
        bed: pos(BED.x, BED.z + 1.2), notebook: pos(NIGHT.x, NIGHT.z + 0.6),
        switches: { waiting: pos(1.3, IZ1 - 0.5), corridor: pos(0.95, Z_P1 - 0.5), session: pos(-1.9, Z_P2 - 0.6), bedroom: pos(4.2, Z_P2 - 0.6) },
        doors: { front: pos(0, ZF), p1: pos(0, Z_P1), session: pos(-2.8, Z_P2), bedroom: pos(3.2, Z_P2) }
      },
      // quitter la neige : on se lève, on se réveille, le bouton « Stand up » disparaît
      leave: function () { try { if (bedSleep && bedSleep.isSleeping()) bedSleep.wakeUp(); } catch (e) { } if (seated) standUp(true); pill.hide(); }
    };
    houseApi.storm = {
      begin: function (reason, o) { return stormBegin(reason || 'night', o || {}); },
      canBegin: stormCanBegin,
      active: function () { return ST.on; },
      blocked: function () { return introPhase === 'swing'; },                         // avant l'invitation chez elle : jamais de nuit
      ticking: function () { return !ST.on && introPhase !== 'swing' && IN.s !== 'boot'; },
      cancel: function () { ST.on = false; ST.s = ''; ST.shared = false; ST.morning = false; }
    };
    window.BT_STORM = { begin: function (reason, o) { return stormBegin(reason || 'tech', o || {}); } };      // appelé par evelyn-core.js quand la séance ne répond pas
    if (!DREAM) window.BadTherapistHouse = houseApi;
  }

  // ==========================================
  // RETOUR
  // ==========================================

  return {
    group: g,
    colliders: WALL_RECTS.map(worldRect),
    // À AJOUTER à la hauteur du terrain sous le joueur (marches du porche, plancher, assis). x, z dans le repère de la rue.
    // outside.js l'utilise dans walkHeight : ainsi le monde lui-même monte les marches, sans que la hauteur « saute ».
    floorRise: function (x, z) { return floorRiseFn(x, z); },
    api: houseApi,                                   // (mode dream) : les mêmes méthodes que window.BadTherapistHouse, sans toucher à la globale
    interior: NEAR ? { isInside: function () { return insideNow; }, update: function () { }, reset: function () { if (window.BadTherapistHouse) window.BadTherapistHouse.resetPosition(); } } : null,
    update: function (dt, time) {

      stepLights(dt, time);

      // Fumée : monte, grossit, se dissipe, poussée par le vent (seulement si le feu est allumé)
      for (let i = 0; i < smoke.length; i++) {
        const t = ((time * 0.16) + i / smoke.length) % 1;
        const sp = smoke[i];
        sp.position.set(CH_X + t * 2.6 + Math.sin(time * 0.7 + i) * 0.12, chimneyY + t * 5.5, CH_Z + t * 0.4);
        const s = 0.5 + t * 2.6;
        sp.scale.set(s, s, 1);
        sp.material.opacity = Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.34 * fireK;
      }

      if (interiorUpdate) interiorUpdate(dt, time);
      if (pjFx.update) pjFx.update(dt);
    }
  };
}
