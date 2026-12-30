// world-escape-game/engine/luna-core.js : le moteur de Luna, propre à l'escape game (indépendant de finally-mine)
// engine/yandere-core.js : tout ce qui est « Es » : son modèle 3D (avatars/Es/), ses animations et sa voix.
// Utilisation :
//   import { createYandere } from '../engine/yandere-core.js';
//   const es = createYandere(scene, { volume: () => 0.7 });
//   es.say('intro1');  es.laugh();  es.stop();
//   es.pose(x, z, camPos, 'walk' | 'run' | 'talk' | 'idle', opacite);  es.hide();  es.update(dt);
import * as THREE from 'three';

// ═══ RÉGLAGES (c'est ici que tu changes les choses) ═══════════════════════════
const DOSSIER_AVATAR = new URL('../avatars/Luna/', import.meta.url).href;
const DOSSIER_VOIX = new URL('../audio/YandereText/', import.meta.url).href;   // tes mp3 d'Es : <dossier>/<id>.mp3 (ids = clés de LINES plus bas). Adapte le chemin si ton dossier audio est ailleurs.
const MODELE = 'Luna.fbx';
const TEXTURE = 'texture_diffuse.png';
const TAILLE = 1.66;                       // hauteur d'Es en mètres
const EXT = '.mp3';                       // mets '.wav' si tes fichiers sont en wav
const VOIX_SECOURS = false;                // false = si un fichier manque, Es reste muette (PAS de voix robotique du navigateur). true = voix du navigateur à la place
const VOIX_MP3 = false;                    // false = ne cherche AUCUN fichier mp3 (voix du navigateur à la place). Mets true quand tes mp3 existeront.
// Animations : la première trouvée dans chaque liste est utilisée. Un fichier absent est simplement ignoré.
// (idle / talk : pris dans Es.fbx lui-même ; s'il n'y en a pas, Es reste figée sur la 1re image de la marche)
const ANIMS = {
  idle: [],                                 // fabriquée par le code (voir IDLE_PROC) : respiration, bras le long du corps
  talk: [],                                 // = idle
  walk: ['Walking.fbx'],
  walkHappy: ['Walking.fbx'],               // même fichier, joué un peu plus vite (voir VITESSE_FIXE / VITESSE_ANIM)
  run: [],
  stabLeft: [],                             // attaque au couteau : 100 % faite par le code (ATTAQUE_PROC), aucun FBX
  stabRight: [],
  fall: [],
  knocked: [],            // même chute, jouée plus lentement
  turnLeft: [],                             // demi-tours : le jeu fait pivoter Es lui-même, pas de FBX
  turnRight: [],
  getUpFast: [],            // même fichier, joué vite
  getUpSlow: [],            // même fichier, joué lentement
  // ── Es est TOUCHÉE (revolver) : la réaction dépend d'où la balle l'atteint. Le 1er fichier trouvé est utilisé : mets par ex. 'Head Hit.fbx' dans avatars/Es/ pour avoir une vraie animation de coup à la tête ──
  hitHead: [],     // tête : chute lourde, lente, elle reste au sol longtemps
  hitBody: [],      // torse : elle est repoussée et tombe d'un coup sec
  hitLeg: [],       // jambes : ses genoux lâchent, chute rapide (puis elle boite)
  getUpMid: [],             // se relever à vitesse moyenne (torse)
  laugh: []                   // elle rit (en boucle tant que le jeu la demande)
};
// Vitesse de lecture fixe de certaines animations (1 = normale). Permet de tirer 2 variantes d'un seul FBX.
const VITESSE_FIXE = { knocked: 1.2, getUpFast: 2.4, getUpSlow: 1.8, hitHead: 1.1, hitBody: 1.5, hitLeg: 1.9, getUpMid: 2.1 };   // elle tombe et se relève VITE : plus de cible facile
const IDLE_PROC = true;                    // true = l'attente (idle) est fabriquée par le code. false = utilise l'animation contenue dans Es.fbx (si elle existe)
const ONCE = ['stabLeft', 'stabRight', 'fall', 'knocked', 'turnLeft', 'turnRight', 'getUpFast', 'getUpSlow', 'hitHead', 'hitBody', 'hitLeg', 'getUpMid'];   // jouées une seule fois (puis figées sur la dernière image)
// Couteau : tenu dans la main qui attaque. Si c'est la mauvaise main, inverse 'lefthand' et 'righthand' ici.
const MAIN_ATTAQUE = { stabLeft: 'lefthand', stabRight: 'righthand' };
const MAIN_DEFAUT = 'righthand';
const COUTEAU_DECALAGE = 0.07;             // distance poignet -> creux de la paume (mètres)
const COUTEAU_ROT = [0, 0, 0];             // tourne la lame si elle pointe dans le mauvais sens (radians : x, y, z)
// Yeux : un maillage/matériau dont le nom contient « eye », « oeil », « cornea » ou « sclera » est affiché en blanc pur.
const YEUX = /eye(?!lash|brow|lid)|oeil|cornea|sclera/i;
const ECLAT = 1.0;
// Es existe toujours : elle ne disparaît jamais et ne se téléporte jamais. Si le jeu la cache, la rend transparente ou la déplace d'un coup,
// elle reste visible et MARCHE / COURT jusqu'au nouvel endroit (tournée vers là où elle va, animation de marche ou de course adaptée).
const PERMANENTE = false;                   // false = comportement d'origine (le jeu décide de tout, y compris disparitions et sauts)
const VMAX_MARCHE = 3.0, VMAX_COURSE = 6.5;   // vitesses max (m/s) quand elle rejoint la position demandée par le jeu
const SANS_DEPLACEMENT = true;             // true = on supprime le déplacement AVANCE/RECULE/CÔTÉ contenu dans les animations Mixamo (« With Skin » sans « In Place ») : c'est le jeu seul qui déplace Es. Corrige : glissades, pas qui reviennent en arrière à chaque boucle.
const VITESSE_ANIM = { walk: 1.4, walkHappy: 1.4, run: 4.2 };   // vitesse (m/s) à laquelle l'animation de marche/course semble « naturelle » ; l'animation est accélérée/ralentie pour coller à la vitesse réelle d'Es (plus de patinage)
const ATTAQUE_PROC = true;                 // true = l'attaque au couteau est animée par le code (levée, tenue qui tremble, coup en fente vers toi, retour) au lieu des FBX StabbingLeft/Right
const DUREE_ATTAQUE = 1.9, HIT_ATTAQUE = 1.14;   // durée totale (s) et instant où la lame t'atteint (le jeu coupe à ce moment-là)
const JOUE = { angle: 0.98, haut: -0.62, epaisseur: 0.024, paume: 0.07 };   // mains sur les joues : angle = autour de la tête (0 = devant le nez, 1.57 = côté de l'oreille), haut = hauteur sur la joue (0 = niveau du centre de la tête, négatif = plus bas), epaisseur = écart main/peau, paume = distance poignet -> centre de la paume. Réglable en direct : __yandere.joue.haut = -0.3
const DOIGTS = { colle: 0.08 };   // les doigts suivent la surface de la tête vers la tempe ; colle = de combien ils s'appuient vers le visage (0 = tangents, 0.4 = bien collés). Réglable : __yandere.doigts.colle = 0.3
// Forme de la tête (ellipsoïde, en mètres, par rapport à l'os de la tête : cy = hauteur du centre, cf = décalage vers l'avant, rx/ry/rz = demi-largeur / demi-hauteur / demi-profondeur). Les mains se posent sur cette surface : si elles traversent le visage, augmente rx/rz ; si elles flottent, diminue. Pour voir l'ellipsoïde pendant la scène : __yandere.debugTete(true)
const TETE_FORME = { cy: 0.11, cf: 0.0, rx: 0.108, ry: 0.125, rz: 0.128 };
const TETE_SUIT = true, TETE_MAX = 1.4;
const TETE_MAX_MARCHE = 0.6, TETE_MAX_COURSE = 0.1;   // en marche / en course la tête reste presque dans l'axe du corps (sinon elle te regarde par-dessus l'épaule en courant). 0 = jamais, TETE_MAX = comme à l'arrêt       // true = son visage te regarde toujours dans les yeux (TETE_MAX = angle max dont la tête peut tourner, en radians : 1.4 ≈ 80°)
const TETE_CONE = { dedans: 0.45, dehors: 0.9 };   // la tête ne te suit que si tu es DEVANT elle : angle (rad) entre son corps et toi, en dessous de 'dedans' elle te suit, au-dessus de 'dehors' sa tête reste dans l'axe du corps (jamais de tête tournée vers toi alors que le corps part ailleurs). Le jeu peut aussi dire __yandere.fixer = true/false (true = elle te regarde : attaque ou derrière la vitre ; false = jamais)
const DIAG = true;                         // true = écrit dans la console quelle animation / quel fichier FBX est joué, quand, et si Es « saute » d'un endroit à un autre. Mets false pour couper.                         // 1 = texture telle quelle ; 1.15 = tout un peu plus clair
// ═══ POSE DES MAINS de l'intro (réglable à l'écran avec &pose=1 dans l'adresse). Valeurs en mètres, par rapport à sa tête ═══
export const POSE = { cote: 0.03, haut: -0.055, avant: 0.09, ecart: 0.535, penche: -0.15, paume: -2.725, coudeCote: 0.715, coudeAvant: 1.015, d: { left: { thumb: [0.505, 0, 0], pinky: [-0.39, -0.23, -0.17] }, right: { thumb: [0.505, 0, 0], pinky: [-0.39, -0.23, -0.17] } } };
const POSE_DEFAUT = JSON.stringify(POSE);
try { Object.assign(POSE, JSON.parse(localStorage.getItem('lunaPose') || '{}')); } catch (e) { /* valeurs par défaut */ }
if (!POSE.d) POSE.d = {};   // réglage de chaque doigt : { left: { index: [base, bout, côté] }, right: ... }
// Panneau de réglage (&pose=1) : une main et un doigt à la fois, valeurs affichées et écrites dans la console
const DOIGTS_NOMS = { thumb: 'Pouce', index: 'Index', middle: 'Majeur', ring: 'Annulaire', pinky: 'Auriculaire' };
let panneauPose = null;
function ouvrirPanneauPose() {
  if (panneauPose || typeof document === 'undefined' || !/[?&#]pose=1\b/.test(location.href)) return;
  const el = (tag, css, parent, txt) => { const e = document.createElement(tag); e.style.cssText = css || ''; if (txt) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
  const etroit = innerWidth < 700;
  const box = panneauPose = el('div', 'position:fixed;z-index:2147483000;background:rgba(0,0,0,.85);color:#fff;font:12px sans-serif;padding:8px;box-sizing:border-box;overflow:auto;pointer-events:auto;' +
    (etroit ? 'left:0;right:0;bottom:0;max-height:32vh' : 'right:0;top:0;width:230px;max-height:100vh'), document.body);
  ['pointerdown', 'mousedown', 'click', 'touchstart', 'keydown'].forEach(n => box.addEventListener(n, e => e.stopPropagation()));
  const bouton = (txt, parent, action) => { const b = el('button', 'margin:2px;padding:4px 6px;font:12px sans-serif;cursor:pointer', parent, txt); b.onclick = action; return b; };
  const barre = el('div', '', box), corps = el('div', '', box);
  let onglet = 'mains', main = 'left', deux = true;
  const sauver = () => { try { localStorage.setItem('lunaPose', JSON.stringify(POSE)); } catch (e) { /* pas de stockage */ } };
  const ecrire = () => console.log('[pose]', JSON.stringify(POSE));
  const curseur = (nom, valeur, min, max, changer) => {
    const l = el('div', 'margin:4px 0', corps), t = el('div', '', l), c = el('input', 'width:100%', l);
    c.type = 'range'; c.min = min; c.max = max; c.step = 0.005; c.value = valeur;
    const montrer = () => { t.textContent = nom + ' : ' + Number(c.value).toFixed(3); };
    c.oninput = () => { changer(Number(c.value)); montrer(); sauver(); };
    c.onchange = ecrire; montrer();
  };
  const reglage = (cle, i, v) => {
    (deux ? ['left', 'right'] : [main]).forEach(m => {
      const h = POSE.d[m] || (POSE.d[m] = {}), f = h[cle] || (h[cle] = [0, 0, 0]); f[i] = v;
    });
  };
  function dessiner() {
    corps.textContent = '';
    if (onglet === 'mains') {
      [['cote', 'Mains écartées', -0.05, 0.25], ['haut', 'Mains hautes', -0.2, 0.2], ['avant', 'Mains devant', -0.05, 0.3], ['ecart', 'Doigts écartés', -1, 1], ['penche', 'Doigts vers toi', -1, 1],
       ['paume', 'Tourner les poignets', -3.14, 3.14], ['coudeCote', 'Coudes écartés', -1, 2], ['coudeAvant', 'Coudes devant', -1, 2]]
        .forEach(r => curseur(r[1], POSE[r[0]], r[2], r[3], v => { POSE[r[0]] = v; }));
      return;
    }
    const ligne = el('label', 'display:block', corps), case2 = el('input', '', ligne);
    case2.type = 'checkbox'; case2.checked = deux; case2.onchange = () => { deux = case2.checked; dessiner(); };
    ligne.appendChild(document.createTextNode(' les deux mains pareil'));
    if (!deux) [['left', 'Sa main gauche'], ['right', 'Sa main droite']].forEach(m => bouton((main === m[0] ? '● ' : '') + m[1], corps, () => { main = m[0]; dessiner(); }));
    const f = (POSE.d[main] || {})[onglet] || [0, 0, 0];
    curseur('Plier la base', f[0], -1.6, 1.6, v => reglage(onglet, 0, v));
    curseur('Plier le bout', f[1], -1.6, 1.6, v => reglage(onglet, 1, v));
    curseur('Gauche / droite', f[2], -1, 1, v => reglage(onglet, 2, v));
  }
  bouton('Mains', barre, () => { onglet = 'mains'; dessiner(); });
  Object.keys(DOIGTS_NOMS).forEach(k => bouton(DOIGTS_NOMS[k], barre, () => { onglet = k; dessiner(); }));
  bouton('Copier', barre, () => { ecrire(); if (navigator.clipboard) navigator.clipboard.writeText(JSON.stringify(POSE)); });
  bouton('Défaut', barre, () => { Object.assign(POSE, JSON.parse(POSE_DEFAUT)); sauver(); ecrire(); dessiner(); });
  bouton('Cacher / montrer', barre, () => { corps.style.display = corps.style.display === 'none' ? '' : 'none'; });
  dessiner(); ecrire();
  // cache l'ancien panneau de curseurs, qui couvrait le visage
  setInterval(() => document.querySelectorAll('input[type=range]').forEach(c => {
    if (box.contains(c)) return;
    let p = c; while (p.parentElement && p.parentElement !== document.body) p = p.parentElement;
    if (!p.querySelector('canvas')) p.style.display = 'none';
  }), 500);
}
// Répliques : id → sous-titre. Le fichier audio attendu est <id>.mp3
export const LINES = {
  // Le texte sert seulement de sous-titre. '' = aucun sous-titre.
  sleep1: "Zephyr… don’t wake up yet. Just wait for me, quietly, until I come back with a knife to cut off your legs — so you won’t run away from me again. And then, finally, we’ll be together forever.",   // le rêve du début (dits les uns après les autres)
  sleep2: "I love you so much, Zephyr… I can’t live without you, even if you hate me right now.",
  sleep3: "I love you.",
  asylum: "Haha… where are you going? Running away from me again? Hahaha… I won’t let you go this time.",   // quand tu passes la porte de l'asile vers le labyrinthe
  behind: "I’m right behind you.",   // parfois elle est vraiment là, parfois non
  here: "I’m here.",   // quand tu te retournes et qu'elle apparaît
  guard: "Don’t let your guard down, my dear…",   // après sa 1re attaque qui te touche
  why: "Why can’t you love me? Why don’t you choose me? Am I not enough for you?",   // après sa 2e attaque qui te touche
  whisper: "Zephyr…",   // elle chuchote ton nom (Zephyr.mp3), cachée
  loveEvery: "I love you, Zephyr, every inch of you. I love you, Zephyr.",
  anything: "I’d do anything for you. I love you more than anything, Zephyr.",
  loveDeath: "I love you… I love you to death.",
  afraid: "Are you afraid of me? Everything I’m doing is for us! We’ll live in a happy house together, and no one — neither Robin, Burned Toast, nor anyone else in your life — will keep us apart!",   // toute dernière réplique : elle t'a attrapé pour de bon
};
// Fichiers tels qu'ils sont dans audio/YandereText/ (si un fichier ne se charge pas, le jeu essaie aussi <id>.mp3, ex. why.mp3).
const FICHIERS = {   // [nom actuel, anciens noms en secours] : le jeu essaie dans l'ordre, puis <id>.mp3
  sleep1: ["sleep1-Zephyr… don’t wake up yet. Just wait for me, quietly, until I come back with a knife to cut off your legs—so you won’t run away from me again. And then, finally, we’ll be together foreve.mp3", "sleep1-Zephyr.... dont wake yet , wait me gently until I come back with a knofe to cut those legs of yours so you w'ont run away for meagain, so we'll be togerther ofrevenr.... finally.mp3"],
  sleep2: ["sleep2- I love you so much Zephyr.... I can't live without me, even if you hate me right now.mp3"],
  sleep3: ["sleep3- i love you.mp3"],
  asylum: ["haha where are you going running away from me again hahaha i won't let you go this time.mp3"],
  why: ["-Why-can’t-you-love-me-Why don't you chose me, am i not enough for you.mp3"],
  afraid: ["Are you afraid of me Everything I’m doing is for us! We’ll live in a happy house together, and no one—neither Robin, Burned Toast, nor anyone else in your life—will keep us apart!.mp3", "are you afraid of me everything i'm doing is for us! we'll living in a happy house togther, and noe one, either Robin, Burned Toast or whatever in your life will make us apart!.mp3"],
  guard: ["Don’t let your guard down, my dear….mp3"],
  here: ["I'm here.mp3"],
  behind: ["I'm right behing you.mp3"],
  loveEvery: ["I love you Zephyr,every inch of you ilove you Zephyr [angry voice].mp3"],
  loveDeath: ["I-love-you—I-love-you-to death.mp3"],
  anything: ["I I  do eanything for you, i love you more than anything Zephyr.mp3"],
  whisper: ["Zephyr.mp3", "whipsering name.mp3"]
};
const CRIS = ['scream1', 'scream2', 'scream3'];   // cris quand elle est touchée : scream1.mp3... (facultatifs, même dossier que les voix). Sans fichier : cri synthétisé
const RIRES = ['shortlaugh', 'longlaugh'];   // shortlaugh.mp3 / longlaugh.mp3 : un des deux au hasard quand elle rit
// ══════════════════════════════════════════════════════════════════════════════

// Le couteau (d'Es et le tien) : lame pointue le long de +Y, manche au centre, rivets, sang sur la pointe.
export function creerCouteau(mats) {
  const g = new THREE.Group();
  const mc = c => { const m = new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }); if (mats) mats.push(m); return m; };
  const plat = (pts, ep, mat, z) => {
    const s = new THREE.Shape(); pts.forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]));
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: ep, bevelEnabled: false }), mat);
    m.position.z = -ep / 2 + (z || 0); m.frustumCulled = false; g.add(m); return m;
  };
  plat([[-0.015, -0.06], [0.015, -0.06], [0.017, 0.055], [-0.017, 0.055]], 0.024, mc(0x1b0d0a));                                  // manche
  plat([[-0.034, 0.055], [0.034, 0.055], [0.034, 0.069], [-0.034, 0.069]], 0.028, mc(0x6b6b72));                                  // garde
  plat([[-0.02, 0.069], [0.021, 0.069], [0.024, 0.2], [0.018, 0.25], [-0.004, 0.3], [-0.02, 0.23]], 0.005, mc(0xc9ccd6));         // lame
  plat([[0.008, 0.08], [0.02, 0.08], [0.023, 0.2], [0.017, 0.248], [-0.003, 0.297], [0.006, 0.23]], 0.006, mc(0xf4f6ff));         // tranchant clair
  plat([[-0.016, 0.21], [-0.004, 0.235], [0.006, 0.215], [0.021, 0.226], [0.018, 0.249], [-0.004, 0.299], [-0.019, 0.232]], 0.0072, mc(0x8c0510));   // sang
  [-0.028, 0.022].forEach(y => plat([[-0.005, y], [0, y - 0.005], [0.005, y], [0, y + 0.005]], 0.027, mc(0xb8a060)));             // rivets
  return g;
}

// ═══ LE TEXTE DE LUNA : le même cadre pour toutes ses scènes (boutons Back / Next, bips rétro) ═══
//   import { lunaDialog } from '../engine/luna-core.js';
//   const d = lunaDialog(['First line', 'Second line'], { onEnd: () => { /* la suite */ } });
//   on peut se déplacer pendant le texte ; { bloque: true } empêche de bouger (utilisé par l'intro)
//   d.advance() = comme Next ; d.close() = fermer sans appeler onEnd
let bipCtx = null;
function bip() {
  try {
    bipCtx = bipCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (bipCtx.state === 'suspended') bipCtx.resume();
    const o = bipCtx.createOscillator(), g = bipCtx.createGain(), t = bipCtx.currentTime;
    o.type = 'square'; o.frequency.value = 520 + Math.random() * 60;
    g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    o.connect(g); g.connect(bipCtx.destination); o.start(t); o.stop(t + 0.06);
  } catch (e) { /* pas de son : le texte reste */ }
}
export function lunaDialog(lines, opts) {
  opts = opts || {};
  const mk = (tag, css, parent) => { const e = document.createElement(tag); e.style.cssText = css; parent.appendChild(e); return e; };
  const box = mk('div', 'position:fixed;left:50%;bottom:6%;z-index:70;transform:translateX(-50%);box-sizing:border-box;width:min(92%,640px);padding:18px 20px;background:#000;border:4px solid #fff;box-shadow:0 0 0 4px #000;color:#fff;font:bold 18px/1.5 "Courier New",monospace;touch-action:none;user-select:none', document.body);
  // toujours AU-DESSUS de la barre des manettes (#hud), sur téléphone comme sur PC
  const placer = () => {
    const hud = document.getElementById('hud');
    const h = hud ? window.innerHeight - hud.getBoundingClientRect().top : 0;
    box.style.bottom = 'calc(' + (Math.max(70, h) + 14) + 'px + env(safe-area-inset-bottom, 0px))';
  };
  placer(); window.addEventListener('resize', placer);
  const text = mk('div', 'min-height:54px', box);
  const bar = mk('div', 'display:flex;justify-content:space-between;margin-top:10px', box);
  const button = (label, action) => {
    const b = mk('button', 'min-width:110px;min-height:44px;background:#000;color:#fff;border:3px solid #fff;font:bold 16px "Courier New",monospace;cursor:pointer', bar);
    b.textContent = label;
    b.addEventListener('pointerdown', e => { e.preventDefault(); bip(); action(); });
    return b;
  };
  let line = 0, shown = 0, typed = 0, last = performance.now(), ouvert = true;
  const backBtn = button('◀ Back', () => back());
  button('Next ▶', () => advance());
  ['pointerdown', 'click', 'mousedown', 'touchstart'].forEach(n => box.addEventListener(n, e => e.stopPropagation()));

  function go(i, complete) {
    line = i; typed = 0; text.textContent = '';
    shown = complete ? lines[line].length : 0;
    backBtn.style.visibility = line > 0 ? 'visible' : 'hidden';
  }
  function advance() {
    if (!ouvert) return;
    if (shown < lines[line].length) shown = lines[line].length;
    else if (line + 1 < lines.length) go(line + 1);
    else { close(); if (opts.onEnd) opts.onEnd(); }
  }
  function back() { if (ouvert && line > 0) go(line - 1, true); }
  const keys = e => {
    // on peut se déplacer pendant qu'elle parle, sauf si la scène demande { bloque: true } (l'intro)
    const suivant = e.code === 'Enter' || (opts.bloque && (e.code === 'Space' || e.code === 'ArrowRight'));
    const retour = e.code === 'Backspace' || (opts.bloque && e.code === 'ArrowLeft');
    if (opts.bloque || suivant || retour) e.stopImmediatePropagation();
    if (e.type !== 'keydown' || e.repeat) return;
    if (suivant) { e.preventDefault(); advance(); }
    if (retour) { e.preventDefault(); back(); }
  };
  ['keydown', 'keyup'].forEach(n => window.addEventListener(n, keys, true));
  function close() {
    if (!ouvert) return;
    ouvert = false; box.remove(); window.removeEventListener('resize', placer);
    ['keydown', 'keyup'].forEach(n => window.removeEventListener(n, keys, true));
  }
  function tick(now) {
    if (!ouvert) return;
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now;
    const full = lines[line];
    shown = Math.min(full.length, shown + dt * 24);
    const n = Math.floor(shown);
    if (n !== typed) { if (n % 2 === 0 && full[n - 1] !== ' ') bip(); typed = n; text.textContent = full.slice(0, n); }
    requestAnimationFrame(tick);
  }
  go(0);
  requestAnimationFrame(tick);
  return { advance: advance, back: back, close: close };
}

export function createLuna(scene, opts) {
  opts = opts || {};
  const volume = () => Math.max(0, Math.min(1, opts.volume ? opts.volume() : 0.7));
  const lines = LINES;

  // ───────── voix ─────────
  let base = opts.voiceBase || DOSSIER_VOIX; if (!/\/$/.test(base)) base += '/';
  const sons = {};
  let courant = null, ac = null;
  if (VOIX_MP3 && typeof Audio !== 'undefined') {
    Object.keys(LINES).concat(RIRES).forEach(function(id) {
      const a = new Audio(); a.preload = 'auto'; a.__i = 0;
      const cands = [].concat(FICHIERS[id] || [], id + EXT);   // noms essayés dans l'ordre
      a.addEventListener('error', function() {
        if (a.__i < cands.length - 1) { a.__i++; a.src = base + encodeURIComponent(cands[a.__i]); return; }
        a.__bad = true; if (DIAG) console.warn('[Luna] voix introuvable :', decodeURIComponent(a.src));
      });
      a.src = base + encodeURIComponent(cands[0]);
      sons[id] = a;
    });
  }
  const sonsCri = [];
  // cris : uniquement synthétisés par le navigateur (aucun scream*.mp3 demandé)
  const fichier = id => { const a = sons[id]; return (a && !a.__bad) ? a : null; };   // (même si le fichier charge encore : play() démarre dès qu'il est prêt)
  const isPlaying = () => !!(courant && !courant.paused && !courant.ended);   // vrai tant qu'une réplique (ou un rire) est en cours
  function voiceLen(id) { const a = fichier(id); if (a && isFinite(a.duration) && a.duration > 0) return a.duration; return 1.3 + (LINES[id] || '').length * 0.075; }
  function stop() {
    try { if (courant) { courant.pause(); courant.currentTime = 0; } } catch (e) { /* rien */ }
    courant = null;
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* rien */ }
  }
  function rireSynth() {                        // secours quand il n'y a pas de fichier de rire
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      const t0 = ac.currentTime + 0.02, n = 4 + ((Math.random() * 3) | 0), f0 = 470 + Math.random() * 90;
      for (let k = 0; k < n; k++) {
        const t = t0 + k * 0.155 + Math.random() * 0.02, f = f0 + k * 16, o = ac.createOscillator();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 1.12, t); o.frequency.exponentialRampToValueAtTime(f * 0.88, t + 0.11);
        const b1 = ac.createBiquadFilter(); b1.type = 'bandpass'; b1.frequency.value = 850; b1.Q.value = 5;
        const b2 = ac.createBiquadFilter(); b2.type = 'bandpass'; b2.frequency.value = 2650; b2.Q.value = 6;
        const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.2 * volume()), t + 0.025); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.125);
        o.connect(b1); o.connect(b2); b1.connect(g); b2.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.15);
      }
    } catch (e) { /* pas de son */ }
  }
  function choisirVoix(ss) {                    // la voix du navigateur la plus naturelle disponible
    let best = null, bs = -99;
    ss.getVoices().filter(function(v) { return /^en/i.test(v.lang); }).forEach(function(v) {
      let s = 0; if (/natural|neural|online/i.test(v.name)) s += 6; if (/aria|jenny|ana\b|michelle|sonia|libby|emma|samantha|ava|zira|karen|serena|female|woman/i.test(v.name)) s += 4;
      if (/google/i.test(v.name)) s += 2; if (/david|mark|george|daniel|james|guy|ryan|alex|fred|\bmale\b/i.test(v.name) && !/female/i.test(v.name)) s -= 8;
      if (s > bs) { bs = s; best = v; }
    });
    return best;
  }
  function tts(text) {
    try {
      const ss = window.speechSynthesis; if (!ss || !text) return;
      const re = /\b(?:hehe(?:he)*|ahaha(?:ha)*|haha(?:ha)*)\b[….!?]*/gi, rit = re.test(text); re.lastIndex = 0;
      const u = new SpeechSynthesisUtterance(text.replace(re, ' ').replace(/’/g, "'").replace(/…/g, '...').replace(/\s+/g, ' ').trim());
      u.lang = 'en-US'; u.pitch = 1.2; u.rate = 0.9; u.volume = Math.max(0.2, volume());
      const v = choisirVoix(ss); if (v) u.voice = v;
      if (rit) u.onend = rireSynth;
      ss.speak(u);
    } catch (e) { /* tant pis */ }
  }
  function jouer(a, secours) {
    try { a.currentTime = 0; a.volume = Math.max(0.15, volume()); courant = a; const p = a.play(); if (p && p.catch) p.catch(function() { courant = null; if (secours) secours(); }); }
    catch (e) { if (secours) secours(); }
  }
  function say(id) {
    stop();
    const a = fichier(id);
    if (a) jouer(a, function() { if (VOIX_SECOURS) tts(LINES[id]); }); else if (VOIX_SECOURS) tts(LINES[id]);
  }
  function criSynth(doux) {                      // cri de douleur synthétisé : fort, saturé, avec un souffle rauque (il doit s'entendre PAR-DESSUS la musique et le coup de feu)
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      const t0 = ac.currentTime + 0.01, dur = 1.5, v = (doux ? 0.55 : 1) * Math.max(0.75, volume()), f0 = 520 + Math.random() * 120;
      const comp = ac.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 6; comp.connect(ac.destination);
      const sat = ac.createWaveShaper(), curve = new Float32Array(256);
      for (let i = 0; i < 256; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * 3.5); }
      sat.curve = curve; sat.connect(comp);
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.9 * v), t0 + 0.025); g.gain.setValueAtTime(Math.max(0.0002, 0.9 * v), t0 + 0.65); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); g.connect(sat);
      const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 11; lg.gain.value = 38; lfo.connect(lg); lfo.start(t0); lfo.stop(t0 + dur + 0.05);   // vibrato qui tremble
      [['sawtooth', 1, 1000, 0.7], ['square', 1.5, 2600, 0.35], ['sawtooth', 2.01, 3400, 0.25]].forEach(function(a) {
        const o = ac.createOscillator(), b = ac.createBiquadFilter(), og = ac.createGain(); o.type = a[0]; b.type = 'bandpass'; b.frequency.value = a[2]; b.Q.value = 2.2; og.gain.value = a[3];
        o.frequency.setValueAtTime(f0 * a[1], t0); o.frequency.exponentialRampToValueAtTime(f0 * a[1] * 2.3, t0 + 0.18); o.frequency.exponentialRampToValueAtTime(f0 * a[1] * 1.7, t0 + 0.7); o.frequency.exponentialRampToValueAtTime(f0 * a[1] * 0.8, t0 + dur);
        lg.connect(o.frequency); o.connect(b); b.connect(og); og.connect(g); o.start(t0); o.stop(t0 + dur + 0.05);
      });
      const len = Math.floor(ac.sampleRate * 1.0), buf = ac.createBuffer(1, len, ac.sampleRate), ch = buf.getChannelData(0);   // souffle rauque (la gorge qui déchire)
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.4);
      const ns = ac.createBufferSource(), nf = ac.createBiquadFilter(), ng = ac.createGain(); ns.buffer = buf; nf.type = 'bandpass'; nf.frequency.value = 2200; nf.Q.value = 0.8; ng.gain.value = 0.55 * v;
      ns.connect(nf); nf.connect(ng); ng.connect(sat); ns.start(t0);
    } catch (e) { /* pas de son */ }
  }
  function cry(doux) {                           // elle crie. doux = vrai : une réplique est en cours, le cri est un peu plus bas mais reste NET (il ne coupe pas la voix courante)
    const ok = sonsCri.filter(function(a) { return a && !a.__bad; });
    if (ok.length) { const a = ok[(Math.random() * ok.length) | 0]; try { a.currentTime = 0; a.volume = Math.max(0.6, volume()) * (doux ? 0.85 : 1); const p = a.play(); if (p && p.catch) p.catch(function() { /* le synthé joue déjà */ }); } catch (e) { /* le synthé joue déjà */ } }
    criSynth(doux);                              // toujours en plus : même avec un scream*.mp3 faible, le cri s'entend
  }
  function laugh() {
    const ok = RIRES.map(fichier).filter(Boolean);
    if (ok.length) jouer(ok[(Math.random() * ok.length) | 0]); else if (VOIX_SECOURS) rireSynth();
  }

  // ───────── modèle 3D ─────────
  const group = new THREE.Group(); group.visible = false; scene.add(group);
  const mats = [], actions = {};
  let mixer = null, forcer = false, animCourante = '', pret = false, pas = 0, osModele = null, mainCouteau = '', tChange = 0, lx = 0, lz = 0, rotB = 0, rotInit = false;
  const fichiersAnim = {};                       // nom d'animation -> fichier FBX réellement utilisé
  const rest = new Map(); let restHips = null, headFwd = null, headRestQ = null, custom = false, echec = null, attNom = '', attT0 = 0, camTete = null, camTeteInit = false;   // pose de repos (pour la scène « à la main »)
  let derniereDemande = '', dernierePos = null, derniereVis = null, ignores = 0, nbLogs = 0;
  function diag(m) {
    if (!DIAG) return;
    if (nbLogs < 400) console.log('[luna-core] ' + m); else if (nbLogs === 400) console.log('[luna-core] (trop de messages : diagnostic coupé)');
    nbLogs++;
  }

  async function chargerLoader() {
    try { return (await import('three/examples/jsm/loaders/FBXLoader.js')).FBXLoader; }   // le même chemin que world_base.html (donc son garde-fou FBX s'applique aussi à Es)
    catch (e0) { /* pas de three/examples/ : on essaie three/addons/ puis le CDN */ }
    try { return (await import('three/addons/loaders/FBXLoader.js')).FBXLoader; }
    catch (e) {                                  // pas de « three/addons/ » dans l'importmap : on prend la même version sur le CDN
      return (await import('https://cdn.jsdelivr.net/npm/three@0.' + parseInt(THREE.REVISION, 10) + '.0/examples/jsm/loaders/FBXLoader.js')).FBXLoader;
    }
  }
  // « mixamorig:Hips », « mixamorig1Hips », « Armature|Hips » et « Hips » désignent le même os
  const cle = nom => nom.replace(/^.*[:|]/, '').replace(/^mixamorig\d*/i, '').replace(/[^a-z0-9]/gi, '').toLowerCase();
  function adapter(clip, os) {                   // l'animation est jouée TELLE QUELLE (comme pour Evelyn) : on raccorde seulement les noms d'os
    const pistes = [], animes = new Set();
    clip.tracks.forEach(function(t) {
      const i = t.name.lastIndexOf('.'), prop = t.name.slice(i + 1), k = cle(t.name.slice(0, i)), o = os.get(k);
      if (!o || prop === 'scale' || (prop === 'position' && k !== 'hips')) return;
      const p = t.clone(); p.name = o.name + '.' + prop;
      if (SANS_DEPLACEMENT && prop === 'position' && k === 'hips') for (let j = 0; j + 2 < p.values.length; j += 3) { p.values[j] = p.values[0]; p.values[j + 2] = p.values[2]; }   // bassin : on garde la hauteur (respiration, pas), pas l'avancée
      if (prop === 'position' && echelle !== 1) for (let j = 0; j < p.values.length; j++) p.values[j] *= echelle;
      pistes.push(p); animes.add(k);
    });
    return { clip: new THREE.AnimationClip(clip.name, clip.duration, pistes), n: animes.size };
  }
  let echelle = 1;                               // reste à 1 si les animations ont la même unité que le modèle (cas normal avec Mixamo)
  async function mesurerEchelle(loader, url, os) {   // UNE seule mesure, sur la marche (elle est debout), valable pour tous les fichiers
    try {
      const a = await loader.loadAsync(url(ANIMS.walk[0])), hanches = os.get('hips');
      const piste = a.animations.map(c => c.tracks.find(t => /hips\.position$/i.test(t.name))).find(Boolean);
      if (!hanches || !piste) return;
      const r = hanches.position.length() / Math.hypot(piste.values[0], piste.values[1], piste.values[2]);
      if (isFinite(r) && (r < 0.7 || r > 1.4)) echelle = r;
      console.log('[luna-core] échelle des animations : ' + echelle.toFixed(3));
    } catch (e) { /* pas de marche : échelle 1 */ }
  }
  function meilleurClip(fbx, os) {             // un FBX peut contenir plusieurs clips, dont des vides : on prend celui qui bouge le plus d'os
    const liste = fbx.animations || [];
    let best = null;
    liste.forEach(function(c) {
      if (!(c.duration > 0.1)) return;
      const r = adapter(c, os);
      if (r.n && (!best || r.n > best.n || (r.n === best.n && c.duration > best.clip.duration))) best = r;
    });
    return best;
  }
  const couteau = creerCouteau(mats);
  function couteauSur(main) {                    // met le couteau dans la main demandée
    if (!osModele || main === mainCouteau) return;
    const os = osModele.get(main); if (!os) { console.warn('[luna-core] os « ' + main + ' » introuvable : pas de couteau'); return; }
    mainCouteau = main; os.add(couteau); group.updateMatrixWorld(true);
    const s = new THREE.Vector3(); os.getWorldScale(s);
    const k = s.x > 1e-6 ? 1 / s.x : 1;          // compense l'échelle du squelette (souvent x100 sur les FBX)
    couteau.scale.setScalar(k); couteau.position.set(0, COUTEAU_DECALAGE * k, 0); couteau.rotation.set(COUTEAU_ROT[0], COUTEAU_ROT[1], COUTEAU_ROT[2]);
  }
  async function charger() {
    const Loader = await chargerLoader(), loader = new Loader();
    const url = nom => new URL(encodeURIComponent(nom), DOSSIER_AVATAR).href;
    const modele = await loader.loadAsync(url(MODELE));
    const tex = new THREE.TextureLoader().load(url(TEXTURE), undefined, undefined, function() { echec = new Error('texture ' + TEXTURE + ' introuvable'); }); if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace; else if (window.FM_SRGB_OUTPUT) tex.encoding = THREE.sRGBEncoding;   // three r128 (world_base) : la sortie est réglée par finally-mine-world.js (FM_SRGB_OUTPUT = false : sortie « brute », comme l'asile a été dessiné)   // récent / r128
    modele.traverse(function(o) {                // matériau sans lumière : la scène n'en a aucune, sinon elle serait toute noire
      if (!o.isMesh) return;
      const noms = [].concat(o.material).map(function(x) { return x && x.name; }).join(', ');
      console.log('[luna-core] maillage « ' + o.name + ' » / matériau(x) : ' + noms);
      const oeil = YEUX.test(o.name + ' ' + noms);
      const m = new THREE.MeshBasicMaterial(oeil ? { color: 0xffffff, side: THREE.DoubleSide } : { map: tex, side: THREE.DoubleSide }); mats.push(m);
      if (!oeil) m.color.setRGB(ECLAT, ECLAT, ECLAT);
      if ('skinning' in m) m.skinning = true;    // three r128 (celui du jeu) : sans ça le corps reste figé pendant que l'animation joue (comme dans avatar-loader.js)
      o.material = m; o.frustumCulled = false;
    });
    modele.updateMatrixWorld(true);
    const boiteMaillage = new THREE.Box3().setFromObject(modele);
    const boiteOs = new THREE.Box3(), pv = new THREE.Vector3(); let nbOs = 0;     // taille mesurée sur le squelette (tête -> pieds) : plus fiable que la boîte du maillage
    modele.traverse(function(o) { if (o.isBone) { o.getWorldPosition(pv); boiteOs.expandByPoint(pv); nbOs++; } });
    const hM = boiteMaillage.max.y - boiteMaillage.min.y, hO = boiteOs.max.y - boiteOs.min.y;
    const boite = boiteMaillage, h = boite.max.y - boite.min.y;   // le squelette de Es n'a pas de bone « bout de la tête » ni de bouts de pieds : il mesure ~17 % trop petit, on utilise donc le maillage
    console.log('[luna-core] hauteur mesurée : maillage ' + hM.toFixed(2) + ', squelette ' + hO.toFixed(2) + ' (unités du FBX) -> utilisé : maillage, taille finale ' + TAILLE + ' m');
    if (h > 0) { const k = TAILLE / h; modele.scale.multiplyScalar(k); modele.position.y -= boite.min.y * k; }
    group.add(modele);
    const os = new Map();
    modele.traverse(function(o) { if (o.isBone && !os.has(cle(o.name))) os.set(cle(o.name), o); });
    console.log('[luna-core] ' + MODELE + ' : ' + os.size + ' os');
    osModele = os;
    os.forEach(function(o) { rest.set(o, o.quaternion.clone()); });            // pose de repos de chaque os
    const hb = os.get('hips'); if (hb) restHips = hb.position.clone();
    const tb = os.get('head');
    if (tb) { group.updateMatrixWorld(true); const qH = new THREE.Quaternion(), qG = new THREE.Quaternion(); tb.getWorldQuaternion(qH); group.getWorldQuaternion(qG); headRestQ = qG.clone().invert().multiply(qH); headFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(qG).applyQuaternion(qH.invert()); }   // « devant » du visage, dans le repère de la tête
    mixer = new THREE.AnimationMixer(modele);
    const cache = {};
    await mesurerEchelle(loader, url, os);
    const propre = IDLE_PROC ? null : meilleurClip(modele, os);       // l'animation contenue dans Es.fbx lui-même = son idle
    if (propre) { actions.idle = mixer.clipAction(propre.clip); fichiersAnim.idle = MODELE + ' (animation intégrée)'; console.log('[luna-core] ' + MODELE + ' : idle intégré OK, ' + propre.n + ' os animés'); }
    else if (!IDLE_PROC) console.warn('[luna-core] ' + MODELE + ' : aucune animation intégrée utilisable (' + (modele.animations || []).length + ' clip(s))');
    for (const nom in ANIMS) {
      for (const f of ANIMS[nom]) {
        if (!(f in cache)) {
          try {
            const a = await loader.loadAsync(url(f)), r = meilleurClip(a, os);
            cache[f] = r ? r.clip : null;
            if (r) console.log('[luna-core] ' + f + ' : OK, ' + r.n + ' os animés');
            else console.warn('[luna-core] ' + f + ' : aucune animation utilisable (' + a.animations.length + ' clip(s), squelette différent de ' + MODELE + ' ?)');
          } catch (e) { cache[f] = null; console.warn('[luna-core] ' + f + ' : fichier introuvable ou illisible'); }
        }
        if (cache[f]) {
          const a = mixer.clipAction(cache[f].clone()); actions[nom] = a; fichiersAnim[nom] = f;
          if (VITESSE_FIXE[nom]) a.timeScale = VITESSE_FIXE[nom];
          if (ONCE.indexOf(nom) >= 0) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
          break;
        }
      }
    }
    if (!IDLE_PROC && !actions.idle && actions.walk) { const a = mixer.clipAction(actions.walk.getClip().clone()); a.__gel = true; actions.idle = a; fichiersAnim.idle = '(aucun idle : pose figée de la marche)'; }   // pas d'Idle : pose figée
    couteauSur(MAIN_DEFAUT);
    const lus = Object.keys(fichiersAnim).map(function(k) { return k + ' = ' + fichiersAnim[k]; });
    console.log('[luna-core] animations chargées : ' + lus.join(' | '));
    pret = true;
  }
  charger().catch(function(e) { echec = e; console.warn('[luna-core] modèle Es non chargé :', e); });

  function jouerAnim(nom) {
    if (MAIN_ATTAQUE[nom]) couteauSur(MAIN_ATTAQUE[nom]);
    const a = actions[nom] || actions.idle || actions.walk; if (!a || (a === actions[animCourante] && !forcer)) return;
    const avant = actions[animCourante];
    if (avant && !forcer && pas - tChange < 0.4 && ONCE.indexOf(nom) < 0) { ignores++; return; }   // anti-clignotement
    tChange = pas; forcer = false;
    const sec = /^turn/.test(animCourante);      // après un demi-tour on change sans fondu (le jeu tourne le corps au même instant)
    if (!a.isRunning() || ONCE.indexOf(nom) >= 0 || sec) a.reset();
    a.play(); a.timeScale = a.__gel ? 0 : (VITESSE_FIXE[nom] || 1);
    if (avant && avant !== a) { if (sec) avant.stop(); else avant.crossFadeTo(a, 0.25, false); }
    const prec = animCourante;
    animCourante = actions[nom] ? nom : (actions.idle ? 'idle' : 'walk');
    diag('ANIMATION ' + (prec || '(aucune)') + ' -> ' + animCourante + ' | fichier : ' + (fichiersAnim[animCourante] || '?') + (animCourante !== nom ? ' | demandé « ' + nom + ' » mais absent, remplacé' : '') + (ignores ? ' | ' + ignores + ' changement(s) trop rapides ignorés avant' : ''));
    ignores = 0;
  }
  let alt = 0;
  // Traduit ce que fait Es dans le jeu en nom d'animation :
  //   'chill' (détendue) -> walkHappy | 'patrouille' (ne nous a pas vus) -> walk | 'chasse' (veut nous attraper) -> run
  //   'attaque' -> stabLeft / stabRight (sens = -1 gauche, 1 droite, rien = au hasard) | 'touchee' (on l'attaque) -> fall / knocked
  //   'tourne' (change de direction, ne nous voit pas) -> turnLeft (sens -1) / turnRight (sens 1) | 'parle' / autre -> idle
  function animPour(etat, sens) {
    switch (etat) {
      case 'chill': return 'walkHappy';
      case 'patrouille': return 'walk';
      case 'chasse': return 'run';
      case 'attaque': return (sens ? sens < 0 : (alt++ & 1)) ? 'stabLeft' : 'stabRight';
      case 'touchee': if (sens === 'head') return 'hitHead'; if (sens === 'body') return 'hitBody'; if (sens === 'leg') return 'hitLeg';   // touchée par une balle : selon la zone
        return (sens ? sens < 0 : (alt++ & 1)) ? 'fall' : 'knocked';
      case 'tourne': return sens < 0 ? 'turnLeft' : 'turnRight';
      case 'rire': return 'laugh';
      case 'releve': if (sens === 'head') return 'getUpSlow'; if (sens === 'body') return 'getUpMid'; if (sens === 'leg') return 'getUpFast';   // tête : lent, torse : moyen, jambes : vite
        return sens ? 'getUpFast' : 'getUpSlow';      // se relever après une chute : sens vrai = vite, faux = lentement
      default: return 'idle';
    }
  }
  // ───────── présence permanente : Es rejoint à pied la position demandée par le jeu ─────────
  const LOCO = ['idle', 'talk', 'walk', 'walkHappy', 'run'];
  let placee = false, aX = 0, aZ = 0, cibleX = 0, cibleZ = 0, animVoulue = 'idle', camRef = null, vitesseJeu = 0, vLisse = 0, rotY = 0, rawPrev = null, hideIgnore = false, vueInvisible = false;
  function avancer(dt) {
    dt = Math.max(0.001, Math.min(0.1, dt));
    const dx = cibleX - aX, dz = cibleZ - aZ, d = Math.hypot(dx, dz);
    const step = Math.min(d, ((animVoulue === 'run' || d > 6) ? VMAX_COURSE : VMAX_MARCHE) * dt);
    if (d > 1e-4) { aX += dx / d * step; aZ += dz / d * step; }
    vLisse += (step / dt - vLisse) * Math.min(1, dt * 6);
    const loco = LOCO.indexOf(animVoulue) >= 0;
    let anim = animVoulue;
    if (loco && (vLisse > 0.4 || d > 0.3)) anim = (animVoulue === 'run' || vLisse > 3.2 || d > 6) ? 'run' : (animVoulue === 'walkHappy' ? 'walkHappy' : 'walk');
    let cap = camRef ? Math.atan2(camRef.x - aX, camRef.z - aZ) : rotY;
    if (loco && vLisse > 0.6 && d > 1e-4) cap = Math.atan2(dx, dz);       // elle regarde où elle va (pas de marche à reculons)
    let diff = cap - rotY; diff = Math.atan2(Math.sin(diff), Math.cos(diff)); rotY += diff * Math.min(1, dt * 10);
    api.poseBrute(aX, aZ, camRef || { x: aX, z: aZ + 1 }, anim, 1, vitesseJeu > 0 ? vitesseJeu : (vLisse > 0.4 ? vLisse : 0));
    group.rotation.y = rotY;
  }
  const AU_SOL = a => a === 'fall' || a === 'knocked' || a === 'getUpFast' || a === 'getUpSlow' || a === 'hitHead' || a === 'hitBody' || a === 'hitLeg' || a === 'getUpMid';
  let solY = 0; const pointOs = new THREE.Vector3();
  function poserAuSol() {                        // chute / relevé : son os le plus bas touche toujours le sol, elle ne peut pas flotter
    if (!osModele || !AU_SOL(animCourante)) { solY = 0; return; }
    group.updateMatrixWorld(true);
    let bas = Infinity; osModele.forEach(function(o) { o.getWorldPosition(pointOs); if (pointOs.y < bas) bas = pointOs.y; });
    if (isFinite(bas)) { solY = group.position.y + 0.07 - bas; group.position.y = solY; }
  }
  function angle(nom) {                          // de combien l'animation fait pivoter le bassin (radians, + = vers sa gauche)
    const a = actions[nom]; if (!a) return 0;
    const t = a.getClip().tracks.find(function(x) { return /hips\.quaternion$/i.test(x.name); }); if (!t) return 0;
    const q = i => new THREE.Quaternion().fromArray(t.values, i), f = new THREE.Vector3(0, 0, 1);
    f.applyQuaternion(q(t.values.length - 4).multiply(q(0).invert()));
    return Math.atan2(f.x, f.z);
  }
  // ───────── sang : des taches collées à l'os touché (tête / torse / cuisse). Elles suivent son corps quand elle tombe et ne s'effacent pas ─────────
  // ───────── fantômes : copies rouges translucides figées dans la pose actuelle, qui s'effacent (sa course, sa disparition) ─────────
  let SkelUtils = null, skelEssai = false, fantRaf = 0, fantT0 = 0; const FANT = [];
  async function chargerSkel() {
    if (skelEssai) return; skelEssai = true;
    const urls = ['three/examples/jsm/utils/SkeletonUtils.js', 'three/addons/utils/SkeletonUtils.js', 'https://cdn.jsdelivr.net/npm/three@0.' + parseInt(THREE.REVISION, 10) + '.0/examples/jsm/utils/SkeletonUtils.js'];
    for (let i = 0; i < urls.length && !SkelUtils; i++) { try { SkelUtils = await import(urls[i]); } catch (e) { /* suivant */ } }
  }
  function tickFant() {
    const now = performance.now(), dt = Math.min(0.05, (now - fantT0) / 1000); fantT0 = now;
    for (let i = FANT.length - 1; i >= 0; i--) {
      const q = FANT[i]; q.age += dt; const k = q.age / q.life;
      if (k >= 1) { if (q.obj.parent) q.obj.parent.remove(q.obj); q.mat.dispose(); FANT.splice(i, 1); continue; }
      q.mat.opacity = q.a0 * (1 - k) * (1 - k);
    }
    fantRaf = FANT.length ? requestAnimationFrame(tickFant) : 0;
  }
  function afterimage(duree) {
    if (!pret || !group.visible) return;
    if (!SkelUtils) { chargerSkel(); return; }
    if (FANT.length > 9) return;
    try {
      const obj = SkelUtils.clone(group), mat = new THREE.MeshBasicMaterial({ color: Math.random() < 0.25 ? 0xffd0dc : 0xff1738, transparent: true, opacity: 0.4, depthWrite: false, fog: false });
      mat.skinning = true;
      obj.traverse(function(o) { if (o.isSkinnedMesh) { o.material = mat; o.renderOrder = 5; o.frustumCulled = false; } else if (o.isMesh || o.isSprite || o.isLight) o.visible = false; });
      obj.visible = true; scene.add(obj); FANT.push({ obj: obj, mat: mat, age: 0, life: duree || 0.45, a0: 0.4 });
      if (!fantRaf) { fantT0 = performance.now(); fantRaf = requestAnimationFrame(tickFant); }
    } catch (e) { SkelUtils = null; /* pas de fantômes, tant pis */ }
  }
  const sang = [], TEX_SANG = [], GOUTTES = [];
  const OS_SANG = { head: ['head'], body: ['spine2', 'spine1', 'spine', 'chest'], leg: ['leftupleg', 'rightupleg', 'leftleg', 'rightleg'] };
  const RAYON_SANG = { head: 0.105, body: 0.17, leg: 0.1 };      // rayon approximatif de la partie touchée (la tache est posée SUR cette surface)
  function texSang() {
    const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'); g.translate(48, 44);
    for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28, d = i ? Math.random() * 26 : 0, r = i ? 4 + Math.random() * 11 : 22 + Math.random() * 4; g.fillStyle = i % 3 ? '#9a0510' : '#c1121f'; g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, r, 0, 7); g.fill(); }
    g.fillStyle = '#7a0008'; g.fillRect(-3, 12, 6, 20 + Math.random() * 18); g.beginPath(); g.arc(0, 34 + Math.random() * 16, 4.5, 0, 7); g.fill();   // une coulure vers le bas
    g.fillStyle = 'rgba(255,170,170,.35)'; g.beginPath(); g.arc(-6, -8, 6, 0, 7); g.fill();   // reflet : le sang est mouillé
    const t = new THREE.CanvasTexture(c); if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  let sangRaf = 0, sangT0 = 0;
  function tickGouttes() {                       // les éclaboussures volent, retombent et disparaissent
    const now = performance.now(), dt = Math.min(0.05, (now - sangT0) / 1000); sangT0 = now;
    for (let i = GOUTTES.length - 1; i >= 0; i--) {
      const q = GOUTTES[i]; q.life -= dt;
      if (q.life <= 0 || q.sp.position.y < 0.01) { if (q.sp.parent) q.sp.parent.remove(q.sp); q.sp.material.dispose(); GOUTTES.splice(i, 1); continue; }
      q.v.y -= 9 * dt; q.sp.position.addScaledVector(q.v, dt); q.sp.material.opacity = Math.min(1, q.life * 3);
    }
    sangRaf = GOUTTES.length ? requestAnimationFrame(tickGouttes) : 0;
  }
  function marquerSang(zone, x, y, z, dir) {     // (x, y, z) : le point touché (monde) ; dir : direction de la balle
    if (!osModele) return;
    const liste = OS_SANG[zone] || OS_SANG.body, dep = zone === 'leg' && Math.random() < 0.5 ? 1 : 0; let os = null;
    for (let i = 0; i < liste.length && !os; i++) os = osModele.get(liste[(dep + i) % liste.length]);
    if (!os) return;
    if (!TEX_SANG.length) for (let i = 0; i < 4; i++) TEX_SANG.push(texSang());
    group.updateMatrixWorld(true);
    const R = RAYON_SANG[zone] || 0.15, bw = new THREE.Vector3(); os.getWorldPosition(bw);
    const C = zone === 'head' ? new THREE.Vector3(bw.x, bw.y + 0.09, bw.z) : new THREE.Vector3(bw.x, y, bw.z);   // centre de la partie touchée
    const n = new THREE.Vector3(x - C.x, zone === 'head' ? y - C.y : 0, z - C.z); if (n.lengthSq() < 1e-6) n.set(0, 0, 1); n.normalize();   // direction « vers le tireur » = là où la balle est entrée
    const up = Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), t1 = new THREE.Vector3().crossVectors(n, up).normalize(), t2 = new THREE.Vector3().crossVectors(n, t1).normalize();
    const nb = zone === 'head' ? 6 : 4;
    // ── les taches sont posées sur la VRAIE surface du maillage (lancer de rayon), courbées comme elle, et collées à l'os le plus proche ──
    const meshes = []; group.traverse(function(o) { if (o.isSkinnedMesh && o.visible) meshes.push(o); });
    const RC = new THREE.Raycaster(), hitP = new THREE.Vector3(x, y, z), dirB = dir ? dir.clone().normalize() : n.clone().negate();
    function surf(from, d, maxD) {
      if (!meshes.length) return null;
      let h = null;
      try { RC.set(from, d); RC.near = 0; RC.far = maxD; const r = RC.intersectObjects(meshes, false); h = r.length ? r[0] : null; } catch (e) { h = null; }
      if (!h) return null;
      const nm = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld).normalize() : d.clone().negate();
      if (nm.dot(d) > 0) nm.negate();
      return { p: h.point.clone(), n: nm };
    }
    let base = surf(hitP.clone().addScaledVector(dirB, -0.35), dirB, 0.9);
    if (base && base.p.distanceTo(hitP) > 0.3) base = null;                                   // (trop loin d'où la balle a touché : on ne s'y fie pas)
    if (!base) { base = surf(C.clone().addScaledVector(n, 0.5), n.clone().negate(), 0.9); if (base && base.p.distanceTo(hitP) > 0.4) base = null; }   // la balle est passée à côté du corps : on vise le centre de la partie touchée
    const P = base ? base.p : C.clone().addScaledVector(n, R * 1.04), N = base ? base.n : n.clone();
    let best = os, bd = 1e9; const tmpB = new THREE.Vector3();
    for (let i = 0; i < liste.length; i++) { const ob = osModele.get(liste[i]); if (!ob) continue; ob.getWorldPosition(tmpB); const dd = tmpB.distanceTo(P); if (dd < bd) { bd = dd; best = ob; } }
    const T1 = new THREE.Vector3().crossVectors(N, Math.abs(N.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize(), T2 = new THREE.Vector3().crossVectors(N, T1).normalize();
    for (let k = 0; k < nb; k++) {                // une tache au point d'impact + des petites autour, toutes plaquées SUR la peau
      const j = k === 0 ? 0 : 0.35 + Math.random() * 0.6, a = Math.random() * 6.28;
      let Pk = P.clone().addScaledVector(T1, Math.cos(a) * j * R * 0.9).addScaledVector(T2, Math.sin(a) * j * R * 0.9), Nk = N.clone();
      const s2 = surf(Pk.clone().addScaledVector(N, 0.25), N.clone().negate(), 0.5);
      if (s2 && s2.p.distanceTo(Pk) < 0.2) { Pk = s2.p; Nk = s2.n; }
      Pk.addScaledVector(Nk, 0.004);
      const m = new THREE.MeshBasicMaterial({ map: TEX_SANG[(Math.random() * TEX_SANG.length) | 0], transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      m.color.setScalar(0.85);
      const r = k === 0 ? (zone === 'head' ? 0.15 : 0.2) : 0.06 + Math.random() * 0.07, geo = new THREE.PlaneGeometry(1, 1, 6, 6), pa = geo.attributes.position;
      for (let v = 0; v < pa.count; v++) { const d = Math.min(Math.hypot(pa.getX(v), pa.getY(v)) * r, R * 0.92); pa.setZ(v, -(R - Math.sqrt(R * R - d * d)) / r); }   // les bords s'incurvent comme la peau : rien ne dépasse dans le vide
      pa.needsUpdate = true;
      const pl = new THREE.Mesh(geo, m);
      pl.scale.set(r, r, 1); pl.renderOrder = 6; pl.position.copy(Pk); scene.add(pl); pl.lookAt(Pk.clone().add(Nk)); pl.rotateZ((Math.random() - 0.5) * 1.2);
      pl.updateMatrixWorld(true); best.attach(pl); sang.push(pl);   // attach : garde la position dans le monde, puis suit l'os (elle tombe, la tache la suit)
    }
    const d = dir ? dir.clone().normalize() : n.clone().negate();   // éclaboussures : un jet part derrière elle, quelques gouttes reviennent vers toi
    const P0 = P.clone().addScaledVector(N, 0.02);
    for (let k = 0; k < 16; k++) {
      const m = new THREE.SpriteMaterial({ map: TEX_SANG[(Math.random() * TEX_SANG.length) | 0], transparent: true, depthWrite: false, fog: false }); m.color.setScalar(0.9);
      const sp = new THREE.Sprite(m), r = 0.04 + Math.random() * 0.07; sp.scale.set(r, r, 1); sp.renderOrder = 7; sp.position.copy(P0);
      const back = k < 11 ? 1 : -0.5, sp1 = 1.5 + Math.random() * 3.5;
      scene.add(sp); GOUTTES.push({ sp: sp, life: 0.5 + Math.random() * 0.6, v: new THREE.Vector3(d.x * back * sp1 + (Math.random() - 0.5) * 2, d.y * back * sp1 + Math.random() * 2, d.z * back * sp1 + (Math.random() - 0.5) * 2) });
    }
    if (!sangRaf) { sangT0 = performance.now(); sangRaf = requestAnimationFrame(tickGouttes); }
    while (sang.length > 60) { const o = sang.shift(); if (o.parent) o.parent.remove(o); o.material.dispose(); if (o.geometry) o.geometry.dispose(); }
  }
  function effacerSang() { while (sang.length) { const o = sang.pop(); if (o.parent) o.parent.remove(o); o.material.dispose(); } while (GOUTTES.length) { const q = GOUTTES.pop(); if (q.sp.parent) q.sp.parent.remove(q.sp); q.sp.material.dispose(); } }

  // ───────── pose « à la main » (scène du rêve) : le jeu place lui-même les os, sans animation FBX ─────────
  // Tout est calculé en coordonnées du MONDE (os visé vers une direction + IK à 2 segments) : ça marche quelle que soit l'orientation des os du FBX.
  const HP = new THREE.Vector3(), HW = new THREE.Vector3(), FD = new THREE.Vector3(), FWD = new THREE.Vector3(), LAT = new THREE.Vector3(), OUT = new THREE.Vector3(), HUP = new THREE.Vector3();
  const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), V4 = new THREE.Vector3(), V5 = new THREE.Vector3(), WS = new THREE.Vector3(), ELB = new THREE.Vector3(), TC = new THREE.Vector3();
  const DIRV = new THREE.Vector3(), DIRH = new THREE.Vector3(), POLE = new THREE.Vector3(), ATG = new THREE.Vector3(), FACE = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0); const NJ = new THREE.Vector3(), TJ = new THREE.Vector3(), PJ = new THREE.Vector3();
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), qd = new THREE.Quaternion();
  const osK = k => osModele ? osModele.get(k) : null;
  const wp = (o, v) => { o.updateWorldMatrix(true, false); return o.getWorldPosition(v); };
  const absents = {};
  function aimer(k, ck, dir, w) {                 // fait pivoter l'os k pour que le segment k -> ck pointe vers dir (w = 0..1 : de combien)
    const b = osK(k), c = osK(ck);
    if (!b || !c) { if (!absents[k + ck]) { absents[k + ck] = 1; console.warn('[luna-core] pose : os « ' + (!b ? k : ck) + ' » introuvable'); } return; }
    wp(b, V1); wp(c, V2); V2.sub(V1); if (V2.lengthSq() < 1e-10) return; V2.normalize();
    qa.setFromUnitVectors(V2, dir);
    if (w !== undefined && w < 1) qa.copy(qb.identity().slerp(qa, w));
    b.getWorldQuaternion(qc); qc.premultiply(qa);
    b.parent.getWorldQuaternion(qd); b.quaternion.copy(qd.invert().multiply(qc)); b.updateMatrixWorld(true);
  }
  function membre(k1, k2, k3, cible, pole) {      // épaule -> coude -> poignet (ou hanche -> genou -> cheville) : le bout atteint « cible », le coude/genou part vers « pole »
    const a = osK(k1), b = osK(k2), c = osK(k3); if (!a || !b || !c) return;
    wp(a, V3); wp(b, V4); wp(c, V5);
    const L1 = V3.distanceTo(V4), L2 = V4.distanceTo(V5);
    WS.subVectors(cible, V3); let d = WS.length(); if (d < 1e-6) return; WS.divideScalar(d);
    d = Math.max(Math.abs(L1 - L2) + 1e-3, Math.min(L1 + L2 - 1e-3, d));
    const ad = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - ad * ad));
    V1.copy(pole).addScaledVector(WS, -pole.dot(WS)); if (V1.lengthSq() < 1e-6) V1.set(0, 0, 1).addScaledVector(WS, -WS.z); V1.normalize();
    ELB.copy(V3).addScaledVector(WS, ad).addScaledVector(V1, h);
    TC.copy(V3).addScaledVector(WS, d);
    DIRV.subVectors(ELB, V3).normalize(); aimer(k1, k2, DIRV, 1);
    wp(b, V4); DIRV.subVectors(TC, V4).normalize(); aimer(k2, k3, DIRV, 1);
  }
  function rouler(side, voulu, k) {              // tourne le poignet autour des doigts : l'axe index -> petit doigt va vers « voulu »
    const main = osK(side + 'hand'), m1 = osK(side + 'handmiddle1'), i1 = osK(side + 'handindex1'), p1 = osK(side + 'handpinky1');
    if (!main || !m1 || !i1 || !p1 || k <= 0) return;
    const axe = wp(m1, new THREE.Vector3()).sub(wp(main, new THREE.Vector3())).normalize();
    const large = wp(p1, new THREE.Vector3()).sub(wp(i1, new THREE.Vector3())).projectOnPlane(axe).normalize();
    const cible = voulu.clone().projectOnPlane(axe).normalize();
    const tour = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(large, cible), Math.min(1, k));
    const monde = tour.multiply(main.getWorldQuaternion(new THREE.Quaternion()));
    main.quaternion.copy(main.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(monde));
    main.updateMatrixWorld(true);
  }
  function plierDoigts(side, k) {                // applique le réglage doigt par doigt (angles en radians)
    const reg = POSE.d[side]; if (!reg || k <= 0) return;
    const main = osK(side + 'hand'), m1 = osK(side + 'handmiddle1'), i1 = osK(side + 'handindex1'), p1 = osK(side + 'handpinky1');
    if (!main || !m1 || !i1 || !p1) return;
    const axe = wp(m1, new THREE.Vector3()).sub(wp(main, new THREE.Vector3())).normalize();
    const large = wp(p1, new THREE.Vector3()).sub(wp(i1, new THREE.Vector3())).normalize();   // index -> petit doigt
    const paume = new THREE.Vector3().crossVectors(axe, large).multiplyScalar(side === 'right' ? 1 : -1).normalize();
    const tourner = (b, d, vers, angle) => {
      const pivot = new THREE.Vector3().crossVectors(d, vers); if (!angle || pivot.lengthSq() < 1e-8) return;
      const q = new THREE.Quaternion().setFromAxisAngle(pivot.normalize(), angle).multiply(b.getWorldQuaternion(new THREE.Quaternion()));
      b.quaternion.copy(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q)); b.updateMatrixWorld(true);
    };
    Object.keys(reg).forEach(function(doigt) {
      let d = null;
      [1, 2, 3].forEach(function(n) {
        const b = osK(side + 'hand' + doigt + n), c = osK(side + 'hand' + doigt + (n + 1));
        if (!b) { const nom = side + 'hand' + doigt + n; if (!absents[nom]) { absents[nom] = 1; console.warn('[pose] os « ' + nom + ' » introuvable : ce doigt ne peut pas bouger'); } return; }
        const dir = () => c ? wp(c, new THREE.Vector3()).sub(wp(b, new THREE.Vector3())).normalize() : d;
        d = dir(); if (!d) return;
        if (n === 1) { tourner(b, d, large, reg[doigt][2] * k); d = dir(); }
        tourner(b, d, paume, reg[doigt][n === 1 ? 0 : 1] * k);
      });
    });
  }
  const lisse = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
  const dirAt = ang => DIRV.copy(FWD).multiplyScalar(Math.sin(ang)).addScaledVector(UPV, Math.cos(ang));
  // ───────── attaque au couteau faite à la main : levée -> tenue qui tremble -> coup en fente vers ta tête -> retour ─────────
  const SH = new THREE.Vector3(), PW = new THREE.Vector3(), DCV = new THREE.Vector3(), CAMV = new THREE.Vector3(), HDV = new THREE.Vector3();
  function attaquePose(nom, cam) {
    const hips = osK('hips'); if (!hips) return;
    custom = 'att'; couteauSur(MAIN_ATTAQUE[nom]);
    osModele.forEach(function(b) { const q = rest.get(b); if (q) b.quaternion.copy(q); });
    if (restHips) hips.position.copy(restHips);
    group.updateMatrixWorld(true);
    if (attNom !== nom || forcer) { attNom = nom; attT0 = pas; forcer = false; }
    const t = pas - attT0, side = nom === 'stabLeft' ? 'left' : 'right', other = side === 'left' ? 'right' : 'left', yaw = group.rotation.y;
    CAMV.set(cam.x, cam.y === undefined ? 1.56 : cam.y, cam.z);
    FWD.set(Math.sin(yaw), 0, Math.cos(yaw)); LAT.set(Math.cos(yaw), 0, -Math.sin(yaw));
    const T1 = 0.6, T2 = HIT_ATTAQUE - 0.16, T3 = HIT_ATTAQUE, T4 = T3 + 0.31, T5 = T4 + 0.45;      // levée, tenue, coup, extension, retour
    let wnd = 0, thr = 0, L = 0, hold = 0;                                                         // wnd = lame levée, thr = bras tendu vers toi, L = fente
    if (t < T1) { wnd = lisse(t / T1); L = 0.15 * wnd; }
    else if (t < T2) { wnd = 1; L = 0.15; hold = 1; }
    else if (t < T3) { thr = Math.pow((t - T2) / (T3 - T2), 2); wnd = 1 - thr; L = 0.15 + 0.85 * thr; }
    else if (t < T4) { thr = 1; L = 1; }
    else if (t < T5) { const k = lisse((t - T4) / (T5 - T4)); thr = 1 - k; L = 1 - k; }
    const neu = 1 - wnd - thr;
    const f0 = osK('leftfoot'); let fy = group.position.y + 0.09; if (f0) { wp(f0, V3); fy = V3.y; }
    // bassin : avance et descend dans la fente
    wp(hips, HW); V4.copy(HW).addScaledVector(FWD, 0.22 * L - 0.04 * wnd).addScaledVector(UPV, -0.12 * L);
    hips.parent.updateWorldMatrix(true, false); hips.parent.worldToLocal(V4); hips.position.copy(V4); hips.updateMatrixWorld(true); wp(hips, HW);
    // buste : se penche en arrière pour armer, puis se jette en avant
    const a = 0.04 - 0.14 * wnd + 0.38 * thr + Math.sin(pas * 1.7) * 0.015;
    aimer('spine', 'spine1', dirAt(a * 0.8), 1); aimer('spine1', 'spine2', dirAt(a * 0.95), 1); aimer('spine2', 'neck', dirAt(a * 1.1), 1); aimer('neck', 'head', dirAt(a * 0.4), 1);
    // tête : elle te fixe, légèrement penchée
    const head = osK('head');
    if (head && headFwd) {
      wp(head, HP); FD.subVectors(CAMV, HP).normalize(); head.getWorldQuaternion(qc); V1.copy(headFwd).applyQuaternion(qc); qa.setFromUnitVectors(V1, FD);
      qc.premultiply(qa);   // tête droite, aucune inclinaison
      head.parent.getWorldQuaternion(qd); head.quaternion.copy(qd.invert().multiply(qc)); head.updateMatrixWorld(true);
    }
    // bras qui frappe : le poignet va de « le long du corps » à « lame levée à côté de la tête » puis « droit vers toi »
    const arm = osK(side + 'arm');
    if (arm) {
      wp(arm, SH); const s1 = ((SH.x - HW.x) * LAT.x + (SH.z - HW.z) * LAT.z) >= 0 ? 1 : -1; OUT.copy(LAT).multiplyScalar(s1);
      DCV.subVectors(CAMV, SH).normalize(); PW.set(0, 0, 0);
      const devant = DCV.dot(FWD); if (devant < 0.5) DCV.addScaledVector(FWD, 0.5 - devant).normalize();   // le bras ne vise jamais derrière elle
      V1.copy(SH).addScaledVector(OUT, 0.2).addScaledVector(UPV, -0.5).addScaledVector(FWD, 0.15); PW.addScaledVector(V1, neu);
      V1.copy(SH).addScaledVector(OUT, 0.18).addScaledVector(UPV, 0.45).addScaledVector(FWD, 0.16);   // couteau levé AU-DESSUS de la tête if (hold) { V1.x += Math.sin(pas * 41) * 0.006; V1.y += Math.sin(pas * 37) * 0.006; } PW.addScaledVector(V1, wnd);
      V1.copy(SH).addScaledVector(DCV, 0.62).addScaledVector(UPV, Math.sin(thr * Math.PI) * 0.3); PW.addScaledVector(V1, thr);   // le bras passe par le haut puis s'abat sur toi (coup de haut en bas, pas un simple coup droit)
      POLE.copy(OUT).multiplyScalar(0.8).addScaledVector(FWD, 0.45).addScaledVector(UPV, -0.35);       // coude dehors et vers l'avant : il ne peut plus basculer dans le dos
      membre(side + 'arm', side + 'forearm', side + 'hand', PW, POLE);
      V1.copy(UPV).multiplyScalar(-0.7).addScaledVector(FWD, 0.5); HDV.copy(V1).multiplyScalar(neu);       // la lame suit : vers le bas, puis vers le haut, puis vers toi
      V1.copy(UPV).multiplyScalar(0.9).addScaledVector(FWD, 0.2); HDV.addScaledVector(V1, wnd); HDV.addScaledVector(DCV, thr);
      if (HDV.lengthSq() > 1e-6) { HDV.normalize(); aimer(side + 'hand', side + 'handmiddle1', HDV, 1); }
    }
    // autre bras : pend, et part en arrière pendant le coup
    const oa = osK(other + 'arm');
    if (oa) {
      wp(oa, V3); const s2 = ((V3.x - HW.x) * LAT.x + (V3.z - HW.z) * LAT.z) >= 0 ? 1 : -1; OUT.copy(LAT).multiplyScalar(s2);
      ATG.copy(V3).addScaledVector(OUT, 0.18).addScaledVector(UPV, -0.52).addScaledVector(FWD, 0.2 - 0.12 * thr);
      POLE.copy(OUT).multiplyScalar(0.5).addScaledVector(UPV, -0.7);
      membre(other + 'arm', other + 'forearm', other + 'hand', ATG, POLE);
    }
    // jambes : la jambe opposée à la main qui frappe avance dans la fente, les pieds restent au sol
    ['left', 'right'].forEach(function(sd) {
      const ul = osK(sd + 'upleg'); if (!ul) return;
      wp(ul, V3); const s3 = ((V3.x - HW.x) * LAT.x + (V3.z - HW.z) * LAT.z) >= 0 ? 1 : -1; OUT.copy(LAT).multiplyScalar(s3);
      const f = sd === other ? 0.12 + 0.26 * L : -0.12 - 0.06 * L;
      ATG.set(group.position.x + OUT.x * 0.12 + FWD.x * f, fy, group.position.z + OUT.z * 0.12 + FWD.z * f);
      POLE.copy(FWD).addScaledVector(OUT, 0.15);
      membre(sd + 'upleg', sd + 'leg', sd + 'foot', ATG, POLE);
      DIRH.copy(FWD).multiplyScalar(0.9).addScaledVector(UPV, -0.2).normalize(); aimer(sd + 'foot', sd + 'toebase', DIRH, 1);
    });
    group.updateMatrixWorld(true);
  }
  // ───────── attente (idle) faite à la main : respiration, léger balancement, bras qui pendent, visage tourné vers toi ─────────
  function reposPose(cam) {
    const hips = osK('hips'); if (!hips) return;
    custom = 'idle'; animCourante = 'idle';
    osModele.forEach(function(b) { const q = rest.get(b); if (q) b.quaternion.copy(q); });
    if (restHips) hips.position.copy(restHips);
    group.updateMatrixWorld(true);
    const yaw = group.rotation.y, t = pas;
    FWD.set(Math.sin(yaw), 0, Math.cos(yaw)); LAT.set(Math.cos(yaw), 0, -Math.sin(yaw));
    wp(hips, HW);
    const resp = Math.sin(t * 1.9), bal = Math.sin(t * 0.8);              // respiration (rapide) / balancement (lent)
    const a = 0.03 + resp * 0.018 + bal * 0.015;
    aimer('spine', 'spine1', dirAt(a * 0.8), 1); aimer('spine1', 'spine2', dirAt(a * 0.95), 1); aimer('spine2', 'neck', dirAt(a * 1.1), 1); aimer('neck', 'head', dirAt(a * 0.3), 1);
    ['left', 'right'].forEach(function(sd) {                              // bras : le long du corps, avec un léger flottement
      const arm = osK(sd + 'arm'); if (!arm) return;
      wp(arm, V3); const s1 = ((V3.x - HW.x) * LAT.x + (V3.z - HW.z) * LAT.z) >= 0 ? 1 : -1; OUT.copy(LAT).multiplyScalar(s1);
      const ph = sd === 'left' ? 0 : 1.3;
      ATG.copy(V3).addScaledVector(OUT, 0.17 + Math.sin(t * 0.9 + ph) * 0.012).addScaledVector(UPV, -0.5 + resp * 0.006).addScaledVector(FWD, 0.12 + Math.sin(t * 0.7 + ph) * 0.02);
      POLE.copy(OUT).multiplyScalar(0.5).addScaledVector(UPV, -0.7);
      membre(sd + 'arm', sd + 'forearm', sd + 'hand', ATG, POLE);
      DIRH.copy(UPV).multiplyScalar(-0.9).addScaledVector(FWD, 0.35).normalize(); aimer(sd + 'hand', sd + 'handmiddle1', DIRH, 1);
    });
    group.updateMatrixWorld(true);
    if (TETE_SUIT && headFwd && cam) { camTete = cam; suivreRegard(dtU, true); }
  }
  // ───────── son visage te suit : la tête se tourne vers tes yeux, quelle que soit l'animation (marche, course, attente...) ─────────
  function teteDroite() {                        // en marche / en course : la tête reste droite, dans l'axe du corps (pas de tête penchée ou tournée de côté)
    const head = osK('head'); if (!head || !headRestQ) return;
    group.updateMatrixWorld(true);
    group.getWorldQuaternion(qd); qc.copy(qd).multiply(headRestQ);
    head.parent.getWorldQuaternion(qd); head.quaternion.copy(qd.invert().multiply(qc)); head.updateMatrixWorld(true);
  }
  let dbgTete = null, dbgOn = false;      // aide au réglage : __yandere.debugTete(true) affiche l'ellipsoïde de la tête (fil de fer cyan) pendant la scène du lit
  function majDebugTete() {
    if (!dbgOn || !dbgTete) return; const F = TETE_FORME;
    V1.copy(HP).addScaledVector(HUP, F.cy).addScaledVector(FD, F.cf);
    dbgTete.matrix.makeBasis(V2.copy(LAT).multiplyScalar(F.rx), V3.copy(HUP).multiplyScalar(F.ry), V4.copy(FD).multiplyScalar(F.rz)).setPosition(V1); dbgTete.visible = true;
  }
  const camTeteS = new THREE.Vector3(); let dtU = 0.016, teteMaxS = TETE_MAX;
  function suivreRegard(dt, force) {
    const head = osK('head'); if (!head) return;
    CAMV.set(camTete.x, camTete.y === undefined ? 1.56 : camTete.y, camTete.z);
    if (!camTeteInit) { camTeteS.copy(CAMV); camTeteInit = true; } else camTeteS.lerp(CAMV, Math.min(1, dt * 8));
    group.updateMatrixWorld(true);
    wp(head, HP); FD.subVectors(camTeteS, HP); const dist = FD.length(); if (dist < 0.3) return; FD.divideScalar(dist);
    head.getWorldQuaternion(qc); V1.copy(headFwd).applyQuaternion(qc); qa.setFromUnitVectors(V1, FD);
    const ang = 2 * Math.acos(Math.min(1, Math.abs(qa.w)));
    const yawC = group.rotation.y, hl = Math.hypot(FD.x, FD.z); let fac = 1;      // tu es devant elle ? (angle corps -> toi)
    if (hl > 1e-4) { const cs = (FD.x * Math.sin(yawC) + FD.z * Math.cos(yawC)) / hl; const aCorps = Math.acos(Math.max(-1, Math.min(1, cs))); fac = 1 - lisse((aCorps - TETE_CONE.dedans) / (TETE_CONE.dehors - TETE_CONE.dedans)); }
    if (!force && api.fixer === false) fac = 0;      // le jeu dit « ne le regarde pas »
    const cible = fac * (animCourante === 'run' ? TETE_MAX_COURSE : (animCourante === 'walk' || animCourante === 'walkHappy') ? TETE_MAX_MARCHE : TETE_MAX);
    teteMaxS += (cible - teteMaxS) * Math.min(1, dt * (cible < teteMaxS ? 14 : 5));   // elle se « verrouille » vite dans l'axe du corps quand elle part en courant, et te regarde de nouveau doucement                       // l'angle autorisé change en douceur (pas de saut de la tête)
    if (ang > teteMaxS) qa.copy(qb.identity().slerp(qa, teteMaxS / ang));       // pas de cou de hibou : la tête ne tourne pas de plus de TETE_MAX
    qc.premultiply(qa); head.parent.getWorldQuaternion(qd); head.quaternion.copy(qd.invert().multiply(qc)); head.updateMatrixWorld(true);
  }
  const api = {
    angle: angle,
    tourneNet(cap) { rotB = cap; rotInit = true; },
    regard: null,
    duree: function(nom) { if (ATTAQUE_PROC && /^stab/.test(nom)) return DUREE_ATTAQUE; const a = actions[nom]; return a ? a.getClip().duration / (a.timeScale || 1) : 0; },   // durée (s) d'une animation, 0 si elle n'est pas chargée
    animPour: animPour, rejouer: function() { forcer = true; },   // rejouer() : permet de relancer la même attaque/chute deux fois de suite
    cry: cry, marquerSang: marquerSang, effacerSang: effacerSang, afterimage: afterimage,
    lines: lines, has: function(id) { return !!fichier(id); }, say: say, stop: stop, laugh: laugh, voiceLen: voiceLen, isPlaying: isPlaying, group: group,
    progress: function() { const a = courant; return (a && !a.paused && !a.ended && isFinite(a.duration) && a.duration > 0) ? a.currentTime / a.duration : -1; },   // avancement (0..1) de la réplique en cours, -1 si rien ne joue
    get ready() { return pret; },
    poseBrute(x, z, cam, anim, opacite, vitesse) {   // vitesse (facultatif) = vitesse réelle d'Es dans le jeu, en m/s             // place Es au sol en (x, z), tournée vers la caméra
      if (!pret) return;
      camTete = cam;
      group.visible = opacite > 0.02;
      if (group.visible !== derniereVis) { diag(group.visible ? 'Es devient VISIBLE en (' + x.toFixed(1) + ', ' + z.toFixed(1) + ') opacité ' + opacite.toFixed(2) : 'Es devient INVISIBLE (opacité ' + opacite.toFixed(2) + ')'); derniereVis = group.visible; }
      if (!PERMANENTE && anim !== derniereDemande) { diag('le jeu demande « ' + anim + ' » en (' + x.toFixed(1) + ', ' + z.toFixed(1) + ')' + (vitesse > 0 ? ' vitesse ' + vitesse.toFixed(1) + ' m/s' : '')); derniereDemande = anim; }
      if (!PERMANENTE && dernierePos) {          // saut de position = effet « fantôme »
        const d = Math.hypot(x - dernierePos[0], z - dernierePos[1]), ms = Math.round((pas - dernierePos[2]) * 1000);
        if (d > 0.5) diag('SAUT de position : ' + d.toFixed(2) + ' m en ' + ms + ' ms (de ' + dernierePos[0].toFixed(1) + ',' + dernierePos[1].toFixed(1) + ' à ' + x.toFixed(1) + ',' + z.toFixed(1) + ', animation ' + animCourante + ')');
      }
      dernierePos = [x, z, pas];
      const mdx = x - lx, mdz = z - lz, mv = Math.hypot(mdx, mdz); lx = x; lz = z;
      let cap = Math.atan2(cam.x - x, cam.z - z);                                  // au repos : face à la caméra
      if (LOCO.indexOf(anim) >= 0 && mv > 0.004 && mv < 3) cap = Math.atan2(mdx, mdz);   // en marche / course : elle regarde où elle va (pas de marche à reculons)
      if (AU_SOL(anim)) cap = rotB;   // au sol : elle ne pivote pas vers toi
      if (api.regard !== null) cap = api.regard;                                    // le jeu dit où elle regarde
      if (rotInit) { let df = cap - rotB; df = Math.atan2(Math.sin(df), Math.cos(df)); rotB += df * 0.2; } else { rotB = cap; rotInit = true; }
      group.position.set(x, AU_SOL(anim) ? solY : 0, z); group.rotation.y = rotB;
      const fondu = opacite < 0.99;
      mats.forEach(function(m) { if (m.transparent !== fondu) { m.transparent = fondu; m.needsUpdate = true; } m.opacity = fondu ? opacite : 1; });
      if (ATTAQUE_PROC && (anim === 'stabLeft' || anim === 'stabRight') && osModele) { attaquePose(anim, cam); return; }
      const veutIdle = IDLE_PROC && osModele && !actions.idle && (anim === 'idle' || anim === 'talk' || !actions[anim]);
      if (veutIdle && (custom === 'idle' || !actions[animCourante] || pas - tChange >= 0.4)) { reposPose(cam); group.rotation.z = 0; return; }   // (0,4 s d'anti-clignotement après une marche)
      if (custom === 'att' || custom === 'idle') api.release();
      jouerAnim(anim);
      const act = actions[anim];
      if (act && !act.__gel) {                                                      // marche / course : cadence de l'animation calée sur la vitesse réelle
        const ref = VITESSE_ANIM[anim];
        act.timeScale = (ref && vitesse > 0.3) ? Math.max(0.6, Math.min(1.7, vitesse / ref)) : 1;
      }
      if ((anim === 'walk' || anim === 'run') && !actions.walk && !actions.run) {   // secours sans animation de marche : elle tangue au lieu de glisser
        const v = anim === 'run' ? 11 : 7;
        group.position.y = Math.abs(Math.sin(pas * v)) * 0.06; group.rotation.z = Math.sin(pas * v) * 0.05;
      } else group.rotation.z = 0;
    },
    // Scène du rêve : Es penchée sur toi, assise à califourchon, mains sur les joues (pose « yandere »).
    // o = { hips: Vector3 (où est son bassin), yaw, lean 0..1 (penchée), look: Vector3 (ce que fixe son visage : la caméra), hands 0..1 (mains vers le visage),
    //       floorY (hauteur des genoux/pieds sur le matelas), spread (écart des jambes), opacity, t (temps, pour le balancement), tilt (tête penchée, radians) }
    sit(o) {
      if (!pret || !osModele) return false;
      const hips = osK('hips'); if (!hips) return false;
      ouvrirPanneauPose();
      custom = 'sit'; couteau.visible = false;     // pas de couteau dans la main pendant la scène du rêve
      osModele.forEach(function(b) { const q = rest.get(b); if (q) b.quaternion.copy(q); });
      if (restHips) hips.position.copy(restHips);
      const yaw = o.yaw || 0, op = o.opacity === undefined ? 1 : o.opacity, t = o.t || 0;
      group.visible = op > 0.02; group.rotation.set(0, yaw, 0); group.position.set(0, 0, 0); group.updateMatrixWorld(true);
      wp(hips, HW); group.position.set(o.hips.x - HW.x, o.hips.y - HW.y, o.hips.z - HW.z); group.updateMatrixWorld(true); wp(hips, HW);
      const fondu = op < 0.99; mats.forEach(function(m) { if (m.transparent !== fondu) { m.transparent = fondu; m.needsUpdate = true; } m.opacity = fondu ? op : 1; });
      FWD.set(Math.sin(yaw), 0, Math.cos(yaw)); LAT.set(Math.cos(yaw), 0, -Math.sin(yaw));
      // buste penché vers l'avant (la colonne se courbe un peu)
      const lean = (o.lean === undefined ? 1 : o.lean) * 0.95 + Math.sin(t * 0.9) * 0.025;
      aimer('spine', 'spine1', dirAt(lean * 0.8), 1); aimer('spine1', 'spine2', dirAt(lean * 0.95), 1); aimer('spine2', 'neck', dirAt(lean * 1.1), 1); aimer('neck', 'head', dirAt(lean * 0.55), 1);
      // visage tourné vers « look », tête légèrement penchée
      const head = osK('head'); wp(head || hips, HP);
      if (o.look) FD.subVectors(o.look, HP).normalize(); else FD.copy(FWD);
      if (head && headFwd) {
        head.getWorldQuaternion(qc); V1.copy(headFwd).applyQuaternion(qc); qa.setFromUnitVectors(V1, FD);
        if (o.tilt) { qb.setFromAxisAngle(FD, o.tilt); qa.premultiply(qb); }
        qc.premultiply(qa); head.parent.getWorldQuaternion(qd); head.quaternion.copy(qd.invert().multiply(qc)); head.updateMatrixWorld(true);
        wp(head, HP);
      }
      HUP.crossVectors(FD, LAT).normalize();      // le dessus de sa tête
      if (o.tilt) HUP.applyAxisAngle(FD, o.tilt);   // les mains suivent la tête penchée
      const COTE = new THREE.Vector3().crossVectors(HUP, FD).normalize();   // le côté du visage
      majDebugTete();
      const hk = lisse(o.hands || 0), sol = o.sol || null;   // sol : Vector3 = point du sol à côté de ta tête -> les mains se plaquent au sol (pas sur le visage)
      ['left', 'right'].forEach(function(side) {   // bras : de « qui pendent » à « mains plaquées sur les joues »
        const arm = osK(side + 'arm'); if (!arm) return;
        wp(arm, V3); const s = ((V3.x - HW.x) * LAT.x + (V3.z - HW.z) * LAT.z) >= 0 ? 1 : -1; OUT.copy(LAT).multiplyScalar(s);
        if (sol) {
          FACE.copy(sol).addScaledVector(OUT, 0.27).addScaledVector(FWD, 0.03); FACE.y = sol.y + 0.05;
          TJ.copy(FWD).multiplyScalar(0.96).addScaledVector(UPV, -0.12).normalize(); NJ.set(0, 0, 0);
        } else {
          FACE.copy(HP).addScaledVector(COTE, s * POSE.cote).addScaledVector(HUP, POSE.haut).addScaledVector(FD, POSE.avant);   // le poignet
          TJ.copy(HUP).addScaledVector(COTE, s * POSE.ecart).addScaledVector(FD, POSE.penche).normalize();                     // les doigts
          NJ.copy(COTE).multiplyScalar(s).addScaledVector(FD, 0.5).normalize();                                                // vers l'extérieur de la joue
        }
        ATG.copy(V3).addScaledVector(OUT, 0.26).addScaledVector(UPV, -0.5).addScaledVector(FWD, 0.2).lerp(FACE, hk); if (!sol) ATG.y += Math.sin(hk * Math.PI) * 0.12;
        if (sol) POLE.copy(OUT).multiplyScalar(0.8).addScaledVector(UPV, -0.7); else POLE.copy(HUP).multiplyScalar(-1).addScaledVector(OUT, POSE.coudeCote).addScaledVector(FD, POSE.coudeAvant);   // coudes rapprochés sous le menton
        const cv = (side === 'right' && o.look) ? lisse(o.cover || 0) : 0;   // cette main quitte la joue pour te cacher les yeux
        const PAUME = new THREE.Vector3(), TRAV = new THREE.Vector3();
        if (cv > 0) {
          TRAV.copy(OUT).multiplyScalar(-1).addScaledVector(HUP, 0.25).normalize();   // doigts en travers de tes yeux
          PAUME.copy(HP).sub(o.look).normalize().multiplyScalar(0.13).add(o.look);
          ATG.lerp(PAUME.clone().addScaledVector(TRAV, -JOUE.paume), cv);
        }
        membre(side + 'arm', side + 'forearm', side + 'hand', ATG, POLE);
        DIRH.copy(TJ);       // doigts : le long de la surface (ligne tangente à l'ellipsoïde = ne traverse pas le crâne), un peu appuyés vers la joue
        aimer(side + 'hand', side + 'handmiddle1', DIRH, hk);                                                   // les doigts remontent le long de la joue
        if (!sol && cv < 1) {
          const travers = new THREE.Vector3().crossVectors(DIRH, NJ).normalize();   // de l'index vers le petit doigt
          if (travers.dot(FD.clone().addScaledVector(OUT, -1)) < 0) travers.negate();   // petit doigt côté nez
          travers.applyAxisAngle(DIRH, s * POSE.paume);
          rouler(side, travers, hk * (1 - cv));
          ['index', 'middle', 'ring', 'pinky'].forEach(function(doigt) {
            [1, 2].forEach(function(n) {
              const k1 = side + 'hand' + doigt + n, k2 = side + 'hand' + doigt + (n + 1);
              if (!osK(k1) || !osK(k2)) return;
              const d = wp(osK(k2), new THREE.Vector3()).sub(wp(osK(k1), new THREE.Vector3())).normalize();
              aimer(k1, k2, d.addScaledVector(NJ, -0.22 * hk * (1 - cv)).normalize(), 1);
            });
          });
        }
        if (!sol) plierDoigts(side, hk * (1 - cv));
        if (cv > 0) {
          DIRH.lerp(TRAV, cv).normalize(); aimer(side + 'hand', side + 'handmiddle1', DIRH, 1);
          const i1 = osK(side + 'handindex1'), p1 = osK(side + 'handpinky1'), main = osK(side + 'hand');
          if (main && i1 && p1) {                  // paume à plat devant toi (et pas sur la tranche)
            const large = wp(p1, new THREE.Vector3()).sub(wp(i1, new THREE.Vector3()));
            const voulu = new THREE.Vector3().crossVectors(DIRH, o.look.clone().sub(wp(main, new THREE.Vector3()))).normalize();
            if (voulu.dot(large) < 0) voulu.negate();
            rouler(side, voulu, cv);
          }
        }
      });
      ['left', 'right'].forEach(function(side) {   // jambes : à genoux de chaque côté de toi
        const ul = osK(side + 'upleg'); if (!ul) return;
        wp(ul, V3); const s = ((V3.x - HW.x) * LAT.x + (V3.z - HW.z) * LAT.z) >= 0 ? 1 : -1; OUT.copy(LAT).multiplyScalar(s);
        ATG.copy(HW).addScaledVector(OUT, o.spread || 0.42).addScaledVector(FWD, -0.5); ATG.y = o.floorY === undefined ? 0.62 : o.floorY;
        POLE.copy(FWD).addScaledVector(OUT, 0.5);
        membre(side + 'upleg', side + 'leg', side + 'foot', ATG, POLE);
        DIRH.copy(FWD).multiplyScalar(-0.8).addScaledVector(UPV, -0.3).normalize();
        aimer(side + 'foot', side + 'toebase', DIRH, 1);
      });
      group.updateMatrixWorld(true);
      return true;
    },
    release() {                                    // retour aux animations normales
      if (!custom) return; custom = false; couteau.visible = true;
      if (osModele) { osModele.forEach(function(b) { const q = rest.get(b); if (q) b.quaternion.copy(q); }); const h = osK('hips'); if (h && restHips) h.position.copy(restHips); }
      if (mixer) mixer.stopAllAction(); if (dbgTete) dbgTete.visible = false;
      forcer = true; animCourante = '';
    },
    get headPos() { return HP; },
    get failed() { return !!echec; },              // le modèle ou sa texture n'a pas pu être chargé
    coup: function(nom) { return (ATTAQUE_PROC && /^stab/.test(nom)) ? HIT_ATTAQUE : 0; },   // instant (s) où la lame t'atteint
    accelerer: function() { if (custom === 'att') { const c = HIT_ATTAQUE - 0.1; if (pas - attT0 < c) attT0 = pas - c; } },   // contre-attaque ratée : le coup part tout de suite                  // où est sa tête (monde), mis à jour à chaque sit()
    hide(force) {
      if (PERMANENTE && !force) { if (!hideIgnore) { diag('hide() appelé par le jeu : ignoré, Es reste là (hide(true) pour forcer)'); hideIgnore = true; } return; }
      if (group.visible) diag('hide() appelé : Es cachée'); group.visible = false; derniereVis = false;
    },
    update(dt) { pas += dt; dtU = dt; if (PERMANENTE && placee) avancer(dt); if (mixer && !custom) mixer.update(dt);
      if (TETE_SUIT && !custom && camTete && headFwd && group.visible && !AU_SOL(animCourante)) suivreRegard(dt);
      if (!custom && group.visible && api.fixer === false && (animCourante === 'walk' || animCourante === 'walkHappy' || animCourante === 'run')) teteDroite();
      poserAuSol(); }
  };
  api.joue = JOUE; api.doigts = DOIGTS; api.forme = TETE_FORME; api.cone = TETE_CONE; api.fixer = null;
  api.debugTete = function(on) {
    dbgOn = on !== false;
    if (dbgOn && !dbgTete) { dbgTete = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: 0x00ffff, wireframe: true, depthTest: false, transparent: true })); dbgTete.matrixAutoUpdate = false; dbgTete.frustumCulled = false; dbgTete.renderOrder = 999; dbgTete.visible = false; scene.add(dbgTete); }
    if (!dbgOn && dbgTete) dbgTete.visible = false;
  };
  if (typeof window !== 'undefined') window.__luna = api;     // console du navigateur : __yandere.joue.haut = -0.09
  api.pose = function(x, z, cam, anim, opacite, vitesse) {
    if (!pret) return;
    if (!PERMANENTE) { api.poseBrute(x, z, cam, anim, opacite, vitesse); return; }
    const visible = opacite > 0.02;
    camRef = cam; vitesseJeu = vitesse || 0;
    if (visible && anim !== derniereDemande) { diag('le jeu demande « ' + anim + ' » en (' + x.toFixed(1) + ', ' + z.toFixed(1) + ')' + (vitesse > 0 ? ' vitesse ' + vitesse.toFixed(1) + ' m/s' : '')); derniereDemande = anim; }
    if (!visible) { if (!vueInvisible) { diag('le jeu la déclare invisible : ignoré, Es reste visible'); vueInvisible = true; } if (!placee) return; }
    else {
      vueInvisible = false;
      if (rawPrev) { const d = Math.hypot(x - rawPrev[0], z - rawPrev[1]); if (d > 0.5) diag('le jeu a déplacé Es de ' + d.toFixed(2) + ' m d\'un coup : elle MARCHE jusque-là, pas de téléportation'); }
      rawPrev = [x, z, pas];
      if (!placee) { aX = cibleX = x; aZ = cibleZ = z; placee = true; animVoulue = anim; diag('Es placée en (' + x.toFixed(1) + ', ' + z.toFixed(1) + ') : elle existe désormais en permanence'); return; }
      cibleX = x; cibleZ = z; animVoulue = anim;
    }
  };
  return api;
}
