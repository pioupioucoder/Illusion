// ==========================================================================
// world-dreamcore/engine/guardian-cat.js : LE CHAT GARDIEN (cerveau + corps dans un seul fichier)
// ==========================================================================
// MODE DREAMCORE : ce chat n'existe plus que dans le monde Dreamcore (world-dreamcore/places/dreamcore-world.js le crée).
// Sans maison (ctx.outside / ctx.floor6 absents) il ne touche ni à la porte, ni à la salle de bain, ni à la chambre :
// toutes ses animations et actions de la maison restent dans ce fichier, mais ne servent plus. Sa mémoire est rangée sous « dreamcore.cat ».
// 100 % hors ligne : pas de Worker, pas d'IA, pas de champ de saisie.
// Petit chat blanc debout, cravate bleue. Texte style RPG rétro, UNIQUEMENT au-dessus de sa tête :
// s'il est hors de vue, on entend seulement ses bips.
// Effets dans les textes : {wave:...} {shake:...} {gold:...} {pink:...} {blue:...}   et | = petite pause.
// ==========================================================================
import * as THREE from 'three';
import { createDreamcore } from '../places/dreamcore.js';

const CAT_SCALE = 1.15, KEY = 'dreamcore.cat', LOOK_UP = 0.6;
const CELL = 0.2, R_CAT = 0.2;
const GX0 = -13.6, GX1 = 13.6, GZ0 = -12.9, GZ1 = 8.4;
const NX = Math.ceil((GX1 - GX0) / CELL), NZ = Math.ceil((GZ1 - GZ0) / CELL);
const FOLLOW_DIST = 1.7;
const DOOR_SPOT = { x: 0.95, z: -11.45 }, REST_SPOT = { x: 1.45, z: -10.9 };
// ─── L'HISTOIRE (ancien cat-story.js) : un chat créé par ton imagination, le seul qui peut t'aider à sortir du rêve.
// Il ne répète jamais ta réponse.
function createStory(h) {
  const { say, ask, mood, fresh, M, save, askName } = h;
  const T = { close: 0, hide: 0, control: 0 };
  let touches = 0, step = 0;
  const any = a => a[Math.floor(Math.random() * a.length)];
  const line = async (text, m) => { mood(m || ''); await say(text); mood(''); };
  const tell = async (...groups) => { for (const g of groups) await say(any(g)); };
  async function choose(questions, opts) {
    const o = opts[await ask(any(questions), opts.map(x => x[0]))];
    T[o[1]]++; step++;
    await line(any(o[2]), o[1] === 'close' ? 'sweet' : '');
  }
  const chapters = [
    // première scène (la pièce aux yeux) : tant qu'elle n'est pas finie, il garde la fenêtre
    async () => {
      await tell(['Oh.| {gold:There you are.}| Are you conscious?', 'Hey.| Can you hear me?| Your eyes are open.'],
        ['You took your time| waking up.| Well...| waking up {blue:inside} a dream.', 'I have been poking your cheek| for ages.| You sleep like a stone.']);
      await choose(['So.| How do you feel?', 'Say something.| Anything.'], [
        ['Where am I?', 'close', ['In your head.| Your body is in bed,| perfectly fine.', 'In a dream.| Yours.| Nice and strange.']],
        ['Who are you?', 'control', ['A cat.| Your imagination made me.| It did a decent job.', 'The part of you| that stayed awake.| With ears.']],
        ['Five more minutes...', 'hide', ['No.| That is how people get {blue:stuck} here.', 'You already had| about a hundred of those.']]]);
      await tell(['I am the only one who can help you {gold:get out}.| So we go together.', 'Only I know the way {gold:out}.| So do not run off without me.']);
      if (!M.name && askName) {
        await say('By the way,| what should I call you?', { keep: true });
        M.name = await askName(); save();
        await say('Good,| ' + M.name + '.| Now I will not lose you.');
      }
      await choose(['Will you follow me?', 'Shall we look for the way out?'], [
        ['Yes.', 'close', ['Good.| We go slowly.', 'Thank you.| Stay where I can see you.']],
        ['I can manage alone.', 'control', ['You may try.| But the doors only open with me.', 'Very well.| I will stay near, just in case.']],
        ['I am a little scared.', 'hide', ['That is all right.| One room at a time.', 'Then stay close.| Nothing has to happen fast.']]]);
    },
    async () => {
      await tell(['Dreams feel calm.| That is why it is hard to leave them.', 'It is quiet here.| Quiet can make you forget to wake up.']);
      await choose(['What is waiting for you| when you wake?', 'Why would you want to wake up?'], [
        ['People who care about me.', 'close', ['That is a good reason| to keep walking.', 'Then keep their faces in mind.']],
        ['I am not sure.', 'hide', ['You can find out later.| First, wake up.', 'Not knowing is fine.| Morning gives you time.']],
        ['Too many things to do.', 'control', ['Choose only one for the morning.', 'They can wait in line.| One at a time.']]]);
    },
    async () => {
      await tell(['The longer you stay,| the more this place feels like home.| {blue:That is the danger.}', 'Be careful.| After a while,| a dream starts to feel true.']);
      await choose(['If you forget you are dreaming,| what should I do?', 'And if you want to stay here?'], [
        ['Call me until I hear you.', 'close', ['I can do that.| I am very loud for my size.', 'I will.| Listen for me.']],
        ['Let me rest a little.', 'hide', ['A little.| Then I will pull your sleeve.', 'Rest.| I will keep count of the time.']],
        ['I will not forget.', 'control', ['I hope so.| I will watch anyway.', 'Good.| Say it again at the next door.']]]);
    },
    async () => {
      await tell(['Morning is close.| The colours are getting thin.', 'I can feel it.| You are almost awake.']);
      await choose(['What will you keep from this dream?', 'When you wake,| what do you want to remember?'], [
        ['Being kinder to myself.', 'close', ['Then this walk was worth it.', 'Keep that one carefully.']],
        ['You.', 'hide', ['Keep the memory of me.| Not the sleep.', 'You made me once.| You can think of me awake.']],
        ['I do not know yet.', 'control', ['Some things make sense| only at breakfast.', 'It will come.| No hurry.']]]);
    }
  ];
  const touch = ['{wave:Prrr...}| That was behind the ear.| Correct.', 'You touched me.| I am still here.', 'Careful with the tie.', 'Again?| All right.| Once more.', 'Your hand is warm,| for a dream.', '{wave:Mrrp.}', 'You may scratch.| You may not squeeze.', 'If I purr,| pretend you did not hear.', 'That feels real.| Good sign.', 'You imagined me very soft.'];
  const idle = [
    ['Look at me for a moment.| I have something to explain.', 'Do not wander far.| This dream changes quickly.', 'I will sit here until you are ready.', 'You are safe.| You are only asleep.', 'Take a look around.| Then we go.'],
    ['Take your time.| I will not leave without you.', 'Still with me?| Good.', 'If something looks familiar,| do not stay too long.', 'I like it when you stop.| My legs are short.', 'Somewhere,| your real pillow is waiting.', 'Do you remember falling asleep?| Few people do.', 'This place came from your head.| You have odd taste.| I like it.', 'Breathe.| Then take one more step.'],
    ['Keep your eyes open.| Doors like to hide.', 'The dream is getting thinner.', 'I wonder what you will do first| when you wake.', 'You have come a long way.', 'I am still with you.']
  ];
  // sur le pont : il retient le joueur, parle un peu, puis saute le premier
  async function bridge() {
    await say('{shake:Wait.}| Not yet.| Talk with me first.');
    const c = await ask('Have you ever dreamed| of jumping off a bridge?', ['Yes.', 'No, never.', 'I do not remember.']);
    await say(['Then you know that feeling.| I am glad you are here.', 'Good.| Then we take this one slowly.', 'That is all right.| Dreams hide things.'][c]);
    await say('The one who made me| dreamed it many times.');
    await say('{blue:I am so glad it never happened.}| If it had,| I would not exist.', { hold: 4000 });
    await say('Listen.| In this dream,| falling from here| {gold:takes you to the next dream.}| Only here.| Only asleep.', { hold: 4500 });
    await say('Would you catch me| if I fell?', { keep: true, hold: 1800 });
  }
  return {
    T, chapters, bridge,
    touch() { touches++; if (h.meow) h.meow(0.25); return line(fresh('s2:touch', touch), ''); },
    idle() { const i = step === 0 ? 0 : (step < 4 ? 1 : 2); return line(fresh('s2:idle' + i, idle[i]), ''); },
    epilogue: () => touches ? 'You reached out to him ' + touches + ' times.' : 'You never touched him.'
  };
}

// ─── OUTILS ──────────────────────────────────────────────────────────────
const rnd = function (a, b) { return a + Math.random() * (b - a); };
const pick = function (arr) { return arr[Math.floor(Math.random() * arr.length)]; };
const clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }
function setSRGB(t) {
  if (THREE.SRGBColorSpace !== undefined && 'colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace;
  else if (THREE.sRGBEncoding !== undefined) t.encoding = THREE.sRGBEncoding;
}
// « dehors » factice : dans le Dreamcore il n'y a pas de porte d'entrée à ouvrir
const NO_OUTSIDE = { setLocked: function () {}, setDoorOpen: function () {}, getDoorOpen: function () { return true; } };
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
function IL() { return window.Illusion || {}; }
function hasItem(id) { try { const it = IL().items; return !!(it && it.has && it.has(id)); } catch (e) { return false; } }
function storeGet(k) { try { return !!(IL().store && IL().store.get(k, false)); } catch (e) { return false; } }

// ─── TEXTES ─────────────────────────────────────────────────────────────
const SCRIPT = {
  wake: 'Mrrp...?| Hold on.| I am coming.',
  hello: 'Chippy.| You condemned this place.| Come in anyway.| Stay close.',
  again: ['Back again?', 'Oh.| You again.', 'I had only just sat down.'],
  pushes: ['Knocking will not help.| The sign says {gold:ring}.', 'Psst...| the bell.| Ring the bell.', 'Pushing will not open it.| I watched you try.', 'The door is locked.| The bell is not.'],
  rebell: ['Oh, it is you.', 'Back so soon?', 'You rang?', 'I heard you.| Everyone heard you.']
};

const P = {
  greetNew: ['Chippy.| You {wave:came back}.', 'There you are.| I kept your spot warm.'],
  greetAway: ['You were gone a while.| The house did not fall apart.| {gold:Take the hint.}', 'I counted the days.| Then I lost count.| Cat mathematics.', 'Oh.| You remembered this address.'],
  greetSame: ['Back already?| I had not even finished missing you.', 'Twice in one day.| {shake:Go outside.}', 'Did you forget something,| or did you forget to live out there?'],
  pet: ['Careful.| I am a guardian,| not a cushion.', '{wave:Purrrr...}| You heard nothing.', 'Yes?| You have my attention.| It is very expensive.', 'Pet me again and I will pretend I hated it.', 'You are warm.| Good.| Stay warm.', 'Watch the tie.| {blue:I ironed it with my paws.}', 'You poke me when you do not know what to do next.', 'One scratch.| Behind the ear.| The left one.', '{shake:Hey!}| That was my nose.', 'I keep the keys to memories.| Not the keys to your future.| Those are yours.', 'You smell like indoors.| Fix that.', 'Have you had water today?| Do not answer.| Go drink some.', 'I stand on two legs now.| {gold:Be impressed.}', 'Is there a fish in your pocket?| No?| Then why are we talking.', 'I am grumpy because I care.| Write that down.'],
  idle: ['You stopped moving.| Where did you go, in your head?', 'Did you fall asleep standing up?| Teach me.', 'Staring at a wall will not make it a door.', 'Even statues blink.', '{wave:Hellooo?}| Your cat is bored.', 'Take your time.| Just not all of it.', 'I could sit on your feet.| This is a warning.', 'Whatever you are thinking,| it can be thought outside too.'],
  muse: ['What were you hoping to find in here?', 'I like it when you walk slowly.| It means you are looking.', 'Some rooms are for visiting.| None of them are for staying.', 'If you could take one thing outside,| what would it be?', 'I was thinking about roses.| Do not ask.', 'Do you remember why you left?| {blue:It was a good reason.}', 'I tried counting the tiles.| I got to {gold:seven}.| Then seven again.', 'The house creaks.| It does that to sound important.', 'Tell me something nice about outside.| Later.| From outside.', 'My tie is straight.| Thank you for noticing.| You did not.'],
  night: ['It is very late.| {blue:Go sleep in a real bed.}', 'Night owls get grumpy cats.'],
  morning: ['Morning.| Breakfast first,| mysteries second.', 'Early.| Suspicious.| Did you sleep?'],
  evening: ['Evening already.| Open a window at least.', 'The sun is leaving.| You could go and wave.'],
  hammer: ['That hammer keeps looking at me.', 'What does a quiet person need a hammer for?', 'Keep it away from the walls.| The walls were here first.'],
  cutter: ['A cutter.| Cut tape.| {shake:Nothing else.}', 'Sharp things in your pocket.| Soft things in mine.| Balance.'],
  crank: ['A winding key.| Somewhere a tune is waiting politely.', 'That little key is heavier than it looks.'],
  dark: ['I see well in the dark.| You do not.| Light, please?', '{shake:Who turned off the sun?}', 'Follow the eyes.| They are mine.| Probably.'],
  mirror: ['{shake:Step away from that mirror.}', 'Mirrors only show what is in front of them.| Look elsewhere.', 'You built that wall for a reason.', 'Not the mirror.| Any wall but that one.', 'Do you hear that?| That is me being {shake:very} against this.', 'Glass is patient.| It will still be glass tomorrow.'],
  hate: ['{shake:Do not look in there.}', 'That room only takes.| Close it.', 'Not that room.| Any room but that one.', 'I will guard the door.| You go make tea.', 'Close it, Chippy.| Please.| Then we talk about fish.'],
  shower: ['You are taking too long.| {shake:Es} will come looking.', 'Get out before Es hears the water.', 'I hear steps below.| {shake:Hurry.}', 'If you come out wrinkled I will not be impressed.', 'Hot water is not a place to live either.'],
  takeBack: ['Fine.| Take it.| You never listen.', 'Have your hammer.| I will be watching your {gold:wrists}.'],
  hammerWarn: ['{shake:NOT the mirror!}| Put that hammer away.', 'I see the hammer.| I see the mirror.| {shake:I do not like this.}', 'You are {shake:not} breaking that mirror.| I know what is behind it.', 'Please.| Not the mirror.', '{blue:Do not start this again.}']
};

// objets : lignes différentes selon l'état du jeu
const T_ = (at, near, extra, lines) => Object.assign({ at: at, near: near, lines: lines }, extra);
const TOPICS = {
  switch: T_([1.05, 0.9], 1.7, { hit: [1.05, 1.25, 0.03, 0.5] }, s => s.dark
    ? ['...The room did not like that.', 'The walls talk more when you cannot see them.', 'You can flip it back.| No one will judge.| {gold:I will.}']
    : ['That switch is looking at you.', 'Some rooms only speak once the light changes its mind.', 'Old switch.| It clicks like it has opinions.', 'Flip.| Unflip.| Flip.| Humans are strange.']),
  bed: T_([-6.2, 2.6], 2.4, {}, () => ['It is lovely,| dreaming in a bed like that.', 'The bed.| My second favourite loaf spot.', 'Lie down if you must.| Come back up after.', '{wave:Dreams are fine.}| Living in them is not.', 'I shed on that pillow.| You are welcome.', 'Close your eyes long enough and the house talks.']),
  phone: T_([-7.1, 2.0], 1.6, { hit: [-7.72, 0.8, 1.75, 0.45] }, () => ['A playlist for every mood.| She was thorough.', 'Some songs are hers.| Some are {pink:Zephyr’s}.', 'Pick a happy one.| My ears have rights.', 'Songs say what words trip over.', '{wave:La la laaa...}| No.| That is not on the list.']),
  journal: T_([-7.3, 1.9], 1.7, { kind: ['drawer', 'book'] }, () => ['That journal is private.| Gentle paws.', 'Write something.| Then save,| or the page forgets you.', 'I never read it.| I only sat on it.', 'A blank page is less scary than it pretends.', 'Put one good thing from today in there.']),
  computer: T_([7.0, 6.2], 2.1, { hit: [7.7, 1.0, 6.4, 0.9] }, () => ['{pink:Zephyr’s} two channels live in that screen.', 'The computer hums.| I hum better.', 'Something new might be up.| Go on, check.', 'It is warm on top.| I have done research.', 'Old machine.| Big feelings inside.']),
  musicbox: T_([6.9, 1.2], 1.8, { hit: [6.59, 0.95, 0.29, 0.5] }, () => storeGet('musicbox-crank-v1')
    ? ['{wave:Round and round she goes.}', 'Wind her up.| She has been waiting.', 'When she dances,| other things listen.']
    : ['Some curtains only move for music.', 'The little dancer lost something.', 'Pretty.| Silent.| Something is missing.', 'She cannot dance on good wishes alone.']),
  theatre: T_([7.6, 1.2], 1.6, { hit: [7.54, 0.95, 0.29, 0.5] }, () => storeGet('memory-curtain-v1')
    ? ['It is open.| Take it slowly.', '{blue:Those memories are soft.}| Hold them that way.', 'Read,| then come back to today.']
    : ['She is shy.| She waits for a song.', 'A closed curtain is not a locked one.', 'I peeked under it.| It was dark.| Very informative.']),
  ward: T_(null, 1.9, { kind: ['ward', 'plush'] }, s => ['What the dancer lost...| something soft might be keeping it.', 'I do not fit in that wardrobe.| I checked twice.', s.ward ? 'Well.| It is open now.| Be polite to who is inside.' : 'Something in there is very quiet.']),
  plush: { kind: ['plush'], lines: s => s.plushCut ? ['Poor bunny.| It kept the secret as long as it could.', 'Give it a little pat.| It earned one.', 'It is lighter now.'] : ['That bunny feels...| lumpy.', 'It is holding its breath.', 'Soft outside.| Not all the way through.'] },
  carton: T_(null, 2.4, { kind: ['flapA', 'flapB'] }, s => s.cut
    ? ['A box!| {shake:I call the box.}', 'Envelopes.| Each one keeps its mouth shut.', 'The paper around them talks more than they do.']
    : ['Old words,| shut away.| They fear a sharp afternoon.', 'A taped box.| My two weaknesses.', 'Your nails will lose against that tape.']),
  letters: { kindPrefix: 'msg', lines: () => ['That one wants a code.| I only know {gold:meow}.', 'Read what the sender wrote around it.', 'Not every letter needs opening today.', 'Count the characters.| Then count again.'] },
  fridge: T_(null, 2.2, { kind: ['fridge', 'kdoor'] }, () => ['{pink:Nikolaj de Mellos Art}.| Zephyr adores him.', 'A tiny gallery held up by magnets.', 'Lots of art on that fridge.| Zero tuna.| Tragic.', 'Have you eaten?| The kitchen is {gold:right there}.', 'She would stop here just to look.']),
  mirror: T_(null, 2.0, { kind: ['mirror', 'gear', 'tubin', 'tubwall', 'plug', 'tap', 'sinktap'] }, () => P.mirror),
  hate: T_(null, 2.0, { kind: ['doll', 'pistol'] }, () => P.hate)
};

// ─── MODELE : petit chat blanc debout, style autocollant, cravate bleue ───
function buildCatModel() {
  const flat = c => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, toneMapped: false });
  const white = flat(0xf4f1ea), ink = flat(0x17151c), eyeMat = flat(0x0d0c10), pink = flat(0xf2a3a8), blue = flat(0x2456c9);
  const line = new THREE.MeshBasicMaterial({ color: 0x17151c, side: THREE.BackSide, toneMapped: false });
  const ball = new THREE.SphereGeometry(1, 24, 18), T = 0.008;
  const mesh = (g, m, parent, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); parent.add(o); return o; };
  const group = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  function ell(m, rx, ry, rz, parent, x, y, z, outline) {
    const o = mesh(ball, m, parent, x, y, z); o.scale.set(rx, ry, rz);
    if (outline) mesh(ball, line, o).scale.set(1 + T / rx, 1 + T / ry, 1 + T / rz);
    return o;
  }
  const root = new THREE.Group(), body = group(root, 0, 0, 0);
  ell(white, 0.11, 0.13, 0.095, body, 0, 0.2, 0, true);                       // ventre
  const head = group(body, 0, 0.46, 0), RX = 0.2, RY = 0.165, RZ = 0.16;
  ell(white, RX, RY, RZ, head, 0, 0, 0, true);
  // pose un élément à plat sur la surface du visage
  function onFace(o, x, y, lift) {
    const z = RZ * Math.sqrt(Math.max(0, 1 - (x / RX) ** 2 - (y / RY) ** 2));
    const n = new THREE.Vector3(x / RX ** 2, y / RY ** 2, z / RZ ** 2).normalize();
    o.position.set(x, y, z).addScaledVector(n, lift); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n); return o;
  }
  const eyes = [-1, 1].map(s => { const g = onFace(group(head, 0, 0, 0), s * 0.072, -0.005, 0.002); ell(eyeMat, 0.021, 0.025, 0.007, g, 0, 0, 0); return g; });
  [-1, 1].forEach(s => onFace(ell(pink, 0.027, 0.015, 0.003, head, 0, 0, 0), s * 0.12, -0.048, 0.001));
  const smile = onFace(group(head, 0, 0, 0), 0, -0.042, 0.006), arc = new THREE.TorusGeometry(0.017, 0.0042, 8, 16, Math.PI);
  [-1, 1].forEach(s => { mesh(arc, ink, smile, s * 0.017, 0, 0).rotation.z = Math.PI; });   // la bouche « :3 »
  const mouthOpen = onFace(ell(ink, 0.018, 0.022, 0.004, head, 0, 0, 0), 0, -0.078, 0.004); mouthOpen.visible = false;
  [-1, 1].forEach(s => [0.012, -0.022].forEach((dy, k) => { mesh(new THREE.BoxGeometry(0.075, 0.0065, 0.004), ink, head, s * 0.195, -0.035 + dy, 0.092).rotation.z = s * (k ? -0.16 : 0.1); }));
  const earGeo = new THREE.ConeGeometry(0.075, 0.14, 20), inGeo = new THREE.ConeGeometry(0.042, 0.085, 20);
  const ears = [-1, 1].map(s => {
    const g = group(head, s * 0.12, 0.13, 0); g.rotation.z = -s * 0.42;
    const o = mesh(earGeo, white, g, 0, 0.035, 0); o.scale.z = 0.55; mesh(earGeo, line, o).scale.set(1.13, 1.09, 1.2);
    mesh(inGeo, pink, g, 0, 0.022, 0.03).scale.z = 0.3; return g;
  });
  // cravate bleue
  const tie = new THREE.Shape(); tie.moveTo(-0.014, 0); tie.lineTo(0.014, 0); tie.lineTo(0.033, -0.095); tie.lineTo(0, -0.135); tie.lineTo(-0.033, -0.095); tie.closePath();
  mesh(new THREE.ShapeGeometry(tie), blue, body, 0, 0.29, 0.104).rotation.x = -0.1;
  ell(blue, 0.024, 0.018, 0.018, body, 0, 0.296, 0.09, true);
  const limb = (x, y, rx, ry, rz, dy, tilt) => { const p = group(body, x, y, 0); p.rotation.z = tilt; ell(white, rx, ry, rz, p, 0, dy, 0, true); return p; };
  const arms = [-1, 1].map(s => limb(s * 0.098, 0.265, 0.033, 0.075, 0.035, -0.055, s * 0.5));
  const legs = [-1, 1].map(s => limb(s * 0.055, 0.11, 0.043, 0.063, 0.052, -0.052, 0));
  const tail = group(body, 0, 0.13, -0.08);
  const curve = new THREE.CatmullRomCurve3([[0, 0, 0], [0, -0.02, -0.09], [0, 0.07, -0.16], [0, 0.18, -0.14]].map(p => new THREE.Vector3(...p)));
  mesh(new THREE.TubeGeometry(curve, 20, 0.024, 10), white, tail); mesh(new THREE.TubeGeometry(curve, 20, 0.024 + T, 10), line, tail);
  ell(white, 0.024, 0.024, 0.024, tail, 0, 0.18, -0.14, true);
  const fang = flat(0xfff4ee), tear = flat(0x8fd0ff);
  const angry = group(head, 0, 0, 0), sad = group(head, 0, 0, 0); angry.visible = sad.visible = false;
  [-1, 1].forEach(s => {
    mesh(new THREE.BoxGeometry(0.085, 0.017, 0.006), ink, onFace(group(angry, 0, 0, 0), s * 0.072, 0.038, 0.012)).rotation.z = s * 0.55;   // sourcils froncés
    mesh(new THREE.BoxGeometry(0.06, 0.01, 0.006), ink, onFace(group(sad, 0, 0, 0), s * 0.075, 0.047, 0.01)).rotation.z = -s * 0.5;      // sourcils tristes
    ell(tear, 0.012, 0.03, 0.006, onFace(group(sad, 0, 0, 0), s * 0.078, -0.052, 0.012), 0, 0, 0);                                      // larmes
  });
  const snarl = onFace(group(angry, 0, 0, 0), 0, -0.07, 0.01);
  mesh(new THREE.TorusGeometry(0.038, 0.006, 8, 20, Math.PI), ink, snarl);
  [-1, 1].forEach(s => { mesh(new THREE.ConeGeometry(0.008, 0.028, 8), fang, snarl, s * 0.019, 0.017, 0.006).rotation.z = Math.PI; });
  mesh(new THREE.TorusGeometry(0.02, 0.0045, 8, 16, Math.PI), ink, onFace(group(sad, 0, 0, 0), 0, -0.065, 0.008));
  // visage terrifié : sourcils levés, grande bouche qui crie, reflets dans les yeux, larmes
  const fright = group(head, 0, 0, 0); fright.visible = false;
  const scream = onFace(group(fright, 0, 0, 0), 0, -0.078, 0.008);
  ell(ink, 0.042, 0.05, 0.006, scream, 0, 0, 0); ell(pink, 0.026, 0.018, 0.004, scream, 0, -0.024, 0.006);
  [-1, 1].forEach(s => {
    mesh(new THREE.BoxGeometry(0.07, 0.013, 0.006), ink, onFace(group(fright, 0, 0, 0), s * 0.078, 0.062, 0.012)).rotation.z = -s * 0.45;
    ell(flat(0xffffff), 0.009, 0.01, 0.003, onFace(group(fright, 0, 0, 0), s * 0.064, 0.008, 0.014), 0, 0, 0);
    ell(tear, 0.012, 0.022, 0.006, onFace(group(fright, 0, 0, 0), s * 0.128, 0.008, 0.012), 0, 0, 0);
  });
  return { fright, scream, root, body, head, eyes, eyeMat, mouthOpen, smile, ears, arms, legs, tail, white, blue, ink, angry, sad };
}

// ─── CHEMINS (A*) ───
function makeNav(boxes) {
  let staticBlocked = null, builtCount = -1, dyn = [];
  const idx = function (ix, iz) { return iz * NX + ix; };
  const cx = function (ix) { return GX0 + (ix + 0.5) * CELL; };
  const cz = function (iz) { return GZ0 + (iz + 0.5) * CELL; };
  const ix_ = function (x) { return Math.floor((x - GX0) / CELL); };
  const iz_ = function (z) { return Math.floor((z - GZ0) / CELL); };
  function hit(x, z, r, b) {
    const nx = Math.max(b.x0, Math.min(x, b.x1)), nz = Math.max(b.z0, Math.min(z, b.z1));
    const dx = x - nx, dz = z - nz; return dx * dx + dz * dz < r * r;
  }
  function boxOn(b) { let a = b.active; if (typeof a === 'function') { try { a = a(); } catch (e) { a = true; } } return a !== false; }
  function build() {
    builtCount = boxes.length; dyn = [];
    const st = [];
    boxes.forEach(function (b) {
      if (!(b.x1 > b.x0 && b.z1 > b.z0)) return;
      if (Object.prototype.hasOwnProperty.call(b, 'active')) dyn.push(b); else st.push(b);
    });
    staticBlocked = new Uint8Array(NX * NZ);
    for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) {
      const x = cx(ix), z = cz(iz);
      for (let k = 0; k < st.length; k++) { if (hit(x, z, R_CAT, st[k])) { staticBlocked[idx(ix, iz)] = 1; break; } }
    }
  }
  function ensure() { if (!staticBlocked || builtCount !== boxes.length) build(); }
  function freeCell(ix, iz) {
    ensure();
    if (ix < 0 || iz < 0 || ix >= NX || iz >= NZ) return false;
    if (staticBlocked[idx(ix, iz)]) return false;
    const x = cx(ix), z = cz(iz);
    for (let k = 0; k < dyn.length; k++) { if (boxOn(dyn[k]) && hit(x, z, R_CAT, dyn[k])) return false; }
    return true;
  }
  function freeAt(x, z) { return freeCell(ix_(x), iz_(z)); }
  function nearestFree(ix, iz) {
    if (freeCell(ix, iz)) return [ix, iz];
    for (let r = 1; r <= 12; r++) {
      let best = null, bd = 1e9;
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        if (!freeCell(ix + dx, iz + dz)) continue;
        const d = dx * dx + dz * dz; if (d < bd) { bd = d; best = [ix + dx, iz + dz]; }
      }
      if (best) return best;
    }
    return null;
  }
  function lineFree(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(L / 0.1));
    for (let i = 0; i <= n; i++) { if (!freeAt(a.x + dx * i / n, a.z + dz * i / n)) return false; }
    return true;
  }
  // tas binaire minimal
  function Heap() { this.a = []; }
  Heap.prototype.push = function (it) { const a = this.a; a.push(it); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; const t = a[p]; a[p] = a[i]; a[i] = t; i = p; } };
  Heap.prototype.pop = function () { const a = this.a, top = a[0], last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; const t = a[m]; a[m] = a[i]; a[i] = t; i = m; } } return top; };
  Heap.prototype.size = function () { return this.a.length; };

  // Chemin de (sx,sz) vers (gx,gz) ; si le but est inaccessible (porte fermee...), va au point le plus proche. Renvoie [{x,z}...] ou null.
  function path(sx, sz, gx, gz) {
    ensure();
    const s = nearestFree(ix_(sx), iz_(sz)), g = nearestFree(ix_(gx), iz_(gz));
    if (!s || !g) return null;
    const N = NX * NZ, gS = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const h = function (ix, iz) { const dx = Math.abs(ix - g[0]), dz = Math.abs(iz - g[1]); return (dx + dz) + (1.4142 - 2) * Math.min(dx, dz); };
    const heap = new Heap(), s0 = idx(s[0], s[1]);
    gS[s0] = 0; heap.push([h(s[0], s[1]), s0]);
    let best = s0, bestH = h(s[0], s[1]), n = 0;
    while (heap.size() && n++ < 25000) {
      const cur = heap.pop(), ci = cur[1]; if (closed[ci]) continue; closed[ci] = 1;
      const cxi = ci % NX, czi = (ci / NX) | 0, hh = h(cxi, czi);
      if (hh < bestH) { bestH = hh; best = ci; }
      if (cxi === g[0] && czi === g[1]) { best = ci; break; }
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const nx = cxi + dx, nz = czi + dz;
        if (!freeCell(nx, nz)) continue;
        if (dx && dz && (!freeCell(cxi + dx, czi) || !freeCell(cxi, czi + dz))) continue;     // pas de coupe dans les coins
        const ni = idx(nx, nz); if (closed[ni]) continue;
        const ng = gS[ci] + (dx && dz ? 1.4142 : 1);
        if (ng < gS[ni]) { gS[ni] = ng; from[ni] = ci; heap.push([ng + h(nx, nz), ni]); }
      }
    }
    const pts = []; let c = best;
    while (c !== -1) { pts.push({ x: cx(c % NX), z: cz((c / NX) | 0) }); c = from[c]; }
    pts.reverse();
    if (pts.length) pts[0] = { x: sx, z: sz };
    // lissage : on saute les points intermediaires tant que la ligne droite est libre
    const out = [pts[0]]; let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !lineFree(pts[i], pts[j])) j--;
      out.push(pts[j]); i = j;
    }
    return out;
  }
  return { path: path, freeAt: freeAt, lineFree: lineFree, ensure: ensure, nearestFree: function (x, z) { ensure(); const r = nearestFree(ix_(x), iz_(z)); return r ? { x: cx(r[0]), z: cz(r[1]) } : null; } };
}

// ─── LE CHAT ────────────────────────────────────────────────────────────
// UNE seule marche pour tous les mondes : il suit tes pas (escaliers, fenêtre, sauts), sans jamais se téléporter
// ses petites activités (partagées par la marche et la pose)
const ACT = { kind: '', t: 0, wait: 40, n: 0, say: '', bx: 0, by: 0, bz: 0 };
const ACTS = { ahead: [4.5, 'Come see.| ...No, nothing.| I just wanted to go first.'], fly: [6, '{wave:A butterfly!}'],
  happy: [2.2, 'I like it here with you.'], scared: [3, 'Did you hear that?| ...Stay close.'], sleepy: [4, '*yawn*| Even dreams get tired.'], wiggle: [1.3, ''] };
function nextAct(dt, free) {
  if (ACT.kind) { ACT.t += dt; if (ACT.t > ACTS[ACT.kind][0] || !free) { ACT.kind = ''; ACT.t = 0; ACT.wait = 9 + Math.random() * 9; } return; }
  if (!free || (ACT.wait -= dt) > 0) return;
  const order = ['fly', 'ahead', 'happy', 'sleepy', 'wiggle', 'ahead', 'scared', 'fly'];
  let next; do next = order[Math.floor(Math.random() * order.length)]; while (next === ACT.last); ACT.kind = ACT.last = next; ACT.say = ACTS[ACT.kind][1];
}
const ACT_MORE = {
  ahead: ['I scouted ahead.| All clear.| You may proceed.', 'Race you!| ...I already started.', 'This way looks interesting.| Come on!', 'I will go first.| If something bites,| it bites me.'],
  fly: ['It landed on my nose!| Did you see?', 'I almost had it.| Almost is my speciality.', 'That one looks like a tiny letter.']
};
export function makeWalker() {
  let entry = null, wait = 0, hop = 0, sx = 0, sz = 0;
  let trail = [], pos = null, prev = null, going = false, clock = 0, f = 0, hx = 0, hz = -1;
  let stay = 14, stroll = 0, face = null, turning = false, roll = 0, ox = 0, oz = 0, vx = 0, vz = 0, spin = 2, lead = 4, rest = 0;
  // UNE seule orientation : à l'arrêt le corps reste tel quel (seule la tête te suit) ; il se retourne si tu passes derrière lui
  function heading(walkYaw, toYou, dt, look) {
    const diff = a => Math.atan2(Math.sin(a - face), Math.cos(a - face));
    if (face === null) face = toYou;
    if (walkYaw !== null) { face += diff(walkYaw) * Math.min(1, dt * 10); turning = false; return face; }
    if (Math.abs(diff(toYou)) > (look ? 0.2 : 1.3)) turning = true;
    if (turning) { face += diff(toYou) * Math.min(1, dt * 5); if (Math.abs(diff(toYou)) < 0.15) turning = false; }
    return face;
  }
  let ps = 0;
  const walk = function (p, floor, dt, goal, look, ahead) {
    if (!pos) pos = { x: p.x + 0.9, y: floor, z: p.z - 1.2 };
    if (prev) { const mx = p.x - prev.x, mz = p.z - prev.z, m = Math.hypot(mx, mz); if (m > 0.005 && m < 1) { hx = mx / m; hz = mz / m; }
      ps += ((m < 1 ? m / Math.max(dt, 0.001) : ps) - ps) * Math.min(1, dt * 6); walk.pspeed = ps; }
    if (prev && Math.hypot(p.x - prev.x, p.z - prev.z) > 1.5) {          // le monde se recale : le chat se recale avec toi
      const dx = p.x - prev.x, dy = floor - prev.y, dz = p.z - prev.z;
      trail.concat(pos).forEach(q => { q.x += dx; q.y += dy; q.z += dz; });
    }
    prev = { x: p.x, y: floor, z: p.z };
    const last = trail[trail.length - 1] || pos;
    if (Math.hypot(p.x - last.x, floor - last.y, p.z - last.z) > 0.2) trail.push({ x: p.x, y: floor, z: p.z });
    const gap = Math.hypot(p.x - pos.x, p.z - pos.z);
    if (gap > 3.2) going = true; else if (gap < 2) going = false;          // marge : il ne hoquette plus
    stay = Math.max(0, stay - dt); stroll = (stroll + dt) % 14;
    const leading = !!ahead && !goal && !stay;
    let left = going && !goal && !stay && !leading ? dt * Math.min(5, 1.6 + trail.length * 0.15) : 0, moved = 0, yaw = null;
    while (left > 0 && trail.length) {
      const q = trail[0], dx = q.x - pos.x, dy = q.y - pos.y, dz = q.z - pos.z, d = Math.hypot(dx, dy, dz);
      if (dx || dz) yaw = Math.atan2(dx, dz);
      if (d <= left) { pos.x = q.x; pos.y = q.y; pos.z = q.z; trail.shift(); left -= d; moved += d; }
      else { pos.x += dx / d * left; pos.y += dy / d * left; pos.z += dz / d * left; moved += left; left = 0; }
    }
    if (leading) {                                // dehors, il prend les devants : il trotte ou court devant toi
      const far = Math.hypot(p.x - pos.x, p.z - pos.z) > 5, moving = ps > 0.4;
      if (moving || far) {
        const d = moving ? (ps > 4 ? 4 : 2.6) : 1.6, tx = p.x + hx * d - pos.x, tz = p.z + hz * d - pos.z, td = Math.hypot(tx, tz);
        if (td > 0.3) { const s = Math.min(td, Math.max(2.2, ps * 1.5) * dt); pos.x += tx / td * s; pos.z += tz / td * s; moved = s; yaw = Math.atan2(tx, tz); }
      }
      pos.y += (floor - pos.y) * Math.min(1, dt * 4); trail.length = 0;
    }
    if (goal) {                                   // 2,5 s de marche, puis il s'arrête et te regarde ; il t'attend si tu restes loin
      const gx = goal.x - pos.x, gz = goal.z - pos.z, gd = Math.hypot(gx, gz);
      if (lead > 0) { if ((lead -= dt) <= 0) rest = 0.6 + Math.random() * 2; }
      else if ((rest -= dt) <= 0 || ps > 1) lead = 3 + Math.random() * 5;
      const behind = Math.hypot(goal.x - p.x, goal.z - p.z) < gd;     // tu l'as dépassé : il court repasser devant
      const lost = !behind && gap > 9;                         // il est devant et tu t'es éloigné : il revient te chercher
      const tx = lost ? p.x - pos.x : gx, tz = lost ? p.z - pos.z : gz, td = Math.hypot(tx, tz);
      if (!stay && (lost || behind || (lead > 0 && gap < 8)) && td > 0.15) { const s = Math.min(td, Math.max(behind ? 4.5 : (lost || gap < 2.5 ? 3.4 : 2.4), ps * 1.3) * dt); pos.x += tx / td * s; pos.z += tz / td * s; moved = s; yaw = Math.atan2(tx, tz); }
      pos.y += (floor - pos.y) * Math.min(1, dt * 3);
      trail.length = 0;
    }
    // flottement : un objet léger porté par le vent, qui tourne comme une roue, sans destination
    clock = (clock + dt) % 90;
    const air = clock > 84;
    f += ((air ? 1 : 0) - f) * Math.min(1, dt * 1.2);
    if (air) {
      vx += (Math.random() - 0.5) * dt * 1.6 - (vx * 0.5 + ox * 0.15) * dt;      // rafales, avec un fil très lâche
      vz += (Math.random() - 0.5) * dt * 1.6 - (vz * 0.5 + oz * 0.15) * dt;
      ox += vx * dt; oz += vz * dt; roll = Math.sin(clock * 1.4) * 2.1 * f;      // comme une roue, sans finir la tête en bas
    } else {                                                                    // il se repose et se remet droit
      const k = Math.min(1, dt * 1.5);
      ox -= ox * k; oz -= oz * k; vx = vz = 0; roll -= roll * k;
    }
    const toYou = Math.atan2(p.x - pos.x - ox, p.z - pos.z - oz);
    let yw = heading(moved < 0.002 || yaw === null ? null : yaw, toYou, dt, stay > 0 || !!goal);
    if (f > 0.05) yw = face = toYou;                                            // en l'air : toujours le visage vers toi
    const c = 0.4, side = c * Math.sin(roll);                                   // il tourne autour de son ventre, pas de ses pieds
    nextAct(dt, !air && !stay && f < 0.05 && !entry);
    let ax = 0, az = 0, ay = 0, ayaw = yw, walking = 0;
    const k = ACT.kind, t = ACT.t;
    if ((k === 'ahead' || k === 'fly') && look) {                // il part devant toi, même si tu ne bouges pas
      const n = Math.hypot(look.x, look.z) || 1, lx = look.x / n, lz = look.z / n;
      const go = Math.sin(Math.PI * Math.min(1, t / ACTS[k][0])), sway = k === 'fly' ? Math.sin(t * 3) * 0.7 * go : 0;
      ax = (p.x + lx * 2.6 - lz * sway - pos.x) * go; az = (p.z + lz * 2.6 + lx * sway - pos.z) * go;
      if (k === 'fly') { ay = Math.max(0, Math.sin(t * 5)) * 0.35 * go; ayaw = toYou;
        ACT.bx = pos.x + ax + lx * 0.6 + Math.sin(t * 7) * 0.25; ACT.bz = pos.z + az + lz * 0.6; ACT.by = floor + 1 + Math.sin(t * 9) * 0.2; }
      else if (t < ACTS[k][0] / 2) ayaw = Math.atan2(lx, lz);
      walking = 0.03;
    } else if (k === 'happy') ay = Math.abs(Math.sin(t * 6)) * 0.3;
    else if (k === 'scared') ax = Math.sin(t * 2) * 0.05;
    else if (k === 'wiggle' && t > 0.25 && t < 1.05) ayaw = yw + Math.PI;        // demi-tour, fesses, et il revient
    const ease = Math.min(1, dt * 5); sx += (ax - sx) * ease; sz += (az - sz) * ease;     // jamais d’à-coup
    // arrivée dans un nouveau monde : il entre par le même endroit que toi, après toi
    let show = true;
    if (entry) {
      wait += dt; show = false;
      if (wait > 3 || (wait > 0.8 && Math.hypot(p.x - entry.x, p.z - entry.z) > 1.6)) { entry = null; hop = 0.6; }
    }
    if (hop > 0) { hop = Math.max(0, hop - dt); ay += Math.sin(Math.PI * hop / 0.6) * 0.6; }
    return { lift: ay + f * (0.8 + Math.sin(clock * Math.PI * 0.6) * 0.25) + c * (1 - Math.cos(roll)), x: pos.x + ox + sx + Math.cos(yw) * side, y: pos.y + ay + f * (0.8 + Math.sin(clock * Math.PI * 0.6) * 0.25) + c * (1 - Math.cos(roll)),
      z: pos.z + oz + sz - Math.sin(yw) * side, roll: roll, show: show, moved: f > 0.2 ? 0 : Math.max(moved, walking), yaw: ayaw };
  };
  walk.enter = function (p, floor) { stay = 4; ACT.kind = ''; entry = { x: p.x, z: p.z }; pos = { x: p.x, y: floor, z: p.z }; trail = []; prev = null; wait = 0; sx = sz = 0; };
  walk.at = function (x, y, z) { pos = { x: x, y: y, z: z }; trail = []; prev = null; entry = null; stay = 8; f = roll = ox = oz = sx = sz = hop = 0; clock = 0; ACT.kind = ACT.say = ''; ACT.t = 0; ACT.wait = 20; };
  return walk;
}

export function createGuardianCat(ctx) {
  let scene = ctx.scene, camera = ctx.camera;
  const renderer = ctx.renderer, outside = ctx.outside || NO_OUTSIDE, floor6 = ctx.floor6 || null;
  const DREAM_ONLY = !ctx.outside;                 // vrai dans le monde Dreamcore : pas de maison autour de lui
  const canvasEl = renderer && renderer.domElement;
  const nav = makeNav(ctx.boxes || []);
  const S = { met: DREAM_ONLY, rung: false, shown: false, tasks: [0, 0, 0, 0, 0], zephyr: 0 };

  // mémoire du chat (visites, phrases déjà dites)
  let M = { visits: 0, last: 0, away: 0, used: {} };
  try { Object.assign(M, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) {}
  if (!M.used) M.used = {};
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(M)); } catch (e) {} };
  M.away = M.last ? Math.floor((Date.now() - M.last) / 86400000) : 0;
  M.visits++; M.last = Date.now(); save();

  // aucune phrase ne revient tant que toutes les autres du même groupe n'ont pas été dites
  let lastLine = '';
  function fresh(key, arr) {
    let used = M.used[key] || [], left = arr.filter(l => used.indexOf(l) < 0);
    if (!left.length) {
      if (/^(dream:|s2:|act:)/.test(key)) return '';                  // dans le rêve : plutôt se taire que se répéter
      used = []; left = arr.filter(l => l !== lastLine);
    }
    const l = pick(left.length ? left : arr);
    M.used[key] = used.concat(l); lastLine = l; save(); return l;
  }
  const line = k => fresh(k, P[k]);
  const greet = () => line(M.away ? 'greetAway' : (M.visits > 1 ? 'greetSame' : 'greetNew'));
  const inv = () => IL().items;

  const model = buildCatModel(), cat = model.root;
  cat.scale.setScalar(CAT_SCALE); cat.position.set(REST_SPOT.x, 0, REST_SPOT.z); cat.rotation.y = Math.PI; scene.add(cat);
  cat.traverse(m => { if (m.isMesh) m.userData.catPart = true; });

  const A = { x: REST_SPOT.x, z: REST_SPOT.z, yaw: Math.PI, path: null, pi: 0, speed: 0, gait: 0, want: 'stand', arrive: null, followT: 0, blinkT: 3, blink: 0, headYaw: 0, headPitch: 0, talk: 0 };
  let mode = 'rest', busy = false, lastBubbleAt = -99, tNow = 0;
  const lastNearAt = {}, lastTouchAt = {};
  // marche vers un point ; promesse resolue a l'arrivee (ou apres 25 s)
  function walkTo(x, z, run) {
    return new Promise(function (resolve) {
      const p = nav.path(A.x, A.z, x, z);
      A.path = p && p.length > 1 ? p : null; A.pi = 1; A.run = !!run; A.arrive = resolve; A.want = 'walk';
      A.timeout = tNow + 25;
      if (!A.path) { A.arrive = null; resolve(); }
    });
  }
  function stopWalk() { A.path = null; if (A.arrive) { const r = A.arrive; A.arrive = null; r(); } A.want = 'stand'; }
  function faceTo(x, z) { A.faceTarget = Math.atan2(x - A.x, z - A.z); }
  // ─── sons : bips rétro ───
  let ac = null;
  function audio() {
    if (!ac) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; try { ac = new AC(); } catch (e) { return null; } }
    if (ac.state === 'suspended') { try { ac.resume(); } catch (e) {} }
    return ac;
  }
  window.addEventListener('pointerdown', audio, { once: true });       // téléphone : débloque le son au premier toucher
  function blip(pitch) {
    const a = audio(); if (!a) return;
    const d = Math.hypot(camera.position.x - A.x, camera.position.z - A.z), vol = 0.06 * clamp(1 - (d - 2) / 12, 0.2, 1);
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
    o.type = 'square'; o.frequency.value = pitch * rnd(0.97, 1.03);
    g.gain.setValueAtTime(vol, t); g.gain.setValueAtTime(vol, t + 0.035); g.gain.linearRampToValueAtTime(0, t + 0.05);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + 0.055);
  }
  function meow(len) {
    const a = audio(); if (!a) return;
    len = len || 0.55; const t0 = a.currentTime;
    const o = a.createOscillator(), bp = a.createBiquadFilter(), g = a.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(520, t0); o.frequency.linearRampToValueAtTime(860, t0 + len * 0.35); o.frequency.linearRampToValueAtTime(480, t0 + len);
    bp.type = 'bandpass'; bp.Q.value = 3.5;
    bp.frequency.setValueAtTime(900, t0); bp.frequency.linearRampToValueAtTime(1700, t0 + len * 0.4); bp.frequency.linearRampToValueAtTime(800, t0 + len);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.14, t0 + 0.07); g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    o.connect(bp); bp.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + len + 0.05);
  }
  function chime() {
    const a = audio(); if (!a) return;
    [0, 4, 7, 12].forEach(function (n, k) {
      const t0 = a.currentTime + k * 0.09, o = a.createOscillator(), g = a.createGain();
      o.type = 'sine'; o.frequency.value = 660 * Math.pow(2, n / 12);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.06, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
      o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + 0.55);
    });
  }
  // ─── boîte de dialogue ───
  const font = document.createElement('link'); font.rel = 'stylesheet'; font.href = 'https://fonts.googleapis.com/css2?family=VT323&display=swap'; document.head.appendChild(font);
  const css = document.createElement('style');
  css.textContent =
    '.gcat-bubble{position:fixed;z-index:9500;left:0;top:0;box-sizing:border-box;width:max-content;max-width:min(520px,90vw);padding:8px 26px 14px 12px;pointer-events:auto;cursor:pointer;touch-action:manipulation;display:none;' +
    'background:#000;border:3px solid #fff;color:#fff;font:20px/1.1 VT323,"Courier New",monospace}' +
    '.gcat-bubble .gnext{position:absolute;right:8px;bottom:3px;font-size:13px;color:#ffe14d;animation:gnext .8s ease-in-out infinite}@keyframes gnext{50%{transform:translateY(3px)}}' +
    '.gcat-bubble .w{display:inline-block;white-space:nowrap}.gcat-bubble i{display:inline-block;font-style:normal;visibility:hidden}.gcat-bubble i.v{visibility:visible}' +
    '.gcat-bubble i.wave{animation:gwave .9s ease-in-out infinite}.gcat-bubble i.shake{animation:gshake .12s steps(2) infinite}' +
    '.gcat-bubble i.gold{color:#ffe14d}.gcat-bubble i.pink{color:#ff9ac4}.gcat-bubble i.blue{color:#7cc8ff}' +
    '@keyframes gwave{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}' +
    '@keyframes gshake{0%{transform:translate(-1px,1px)}50%{transform:translate(1px,0)}100%{transform:translate(0,-1px)}}' +
    '.gcat-choices{position:fixed;z-index:9600;left:50%;bottom:calc(120px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);display:none;flex-direction:column;gap:8px;min-width:220px;max-width:86vw}' +
    '.gcat-choices button{padding:9px 18px;cursor:pointer;touch-action:manipulation;background:#000;border:3px solid #fff;color:#fff;font:20px VT323,"Courier New",monospace}' +
    '.gcat-choices button:hover,.gcat-choices button:active{color:#ffe14d;border-color:#ffe14d}.gcat-choices em{font-style:normal;margin-right:8px;opacity:.6}';
  document.head.appendChild(css);
  const bubble = document.createElement('div'); bubble.className = 'gcat-bubble';
  const bubText = document.createElement('div'); bubble.appendChild(bubText); document.body.appendChild(bubble);
  const choicesEl = document.createElement('div'); choicesEl.className = 'gcat-choices'; document.body.appendChild(choicesEl);
  ['pointerdown', 'mousedown', 'touchstart', 'click'].forEach(ev => choicesEl.addEventListener(ev, e => e.stopPropagation()));

  // transforme « {shake:mot}| suite » en lettres animées
  function typeset(text) {
    bubText.textContent = '';
    const letters = []; let word = null;
    const add = (str, fx) => {
      for (const ch of str) {
        if (ch === '|') { if (letters.length) letters[letters.length - 1].pause += 750; continue; }
        if (ch === ' ') { word = null; bubText.appendChild(document.createTextNode(' ')); continue; }
        if (!word) { word = document.createElement('span'); word.className = 'w'; bubText.appendChild(word); }
        const i = document.createElement('i'); i.textContent = ch; if (fx) i.className = fx;
        if (fx === 'wave') i.style.animationDelay = (letters.length * 0.06) + 's';
        word.appendChild(i); letters.push({ el: i, ch: ch, fx: fx, pause: 0 });
      }
    };
    add('* ', '');
    String(text).split(/(\{\w+:[^}]*\})/).forEach(part => { const m = part.match(/^\{(\w+):([^}]*)\}$/); if (m) add(m[2], m[1]); else add(part, ''); });
    return letters;
  }
  let bubbleVisible = false, sayId = 0, lockUntil = 0;
  function say(text, opts) {
    opts = opts || {};
    return new Promise(resolve => {
      if (!text) return resolve();
      if (cat.userData.hunt && !opts.urgent) return resolve();      // les anciennes phrases se taisent
      if (cat.userData.mute && !opts.urgent) return resolve();      // on ne voit pas son corps : il se tait
      const wait = lockUntil - performance.now();                   // laisse finir sa réaction (poussé à la fenêtre)
      if (wait > 0 && !opts.cut && !opts.urgent) return setTimeout(() => say(text, opts).then(resolve), wait);
      if (opts.cut) lockUntil = performance.now() + 2600;
      const id = ++sayId, letters = typeset(text);
      const pitch = /\{shake/.test(text) ? 260 : (/\{blue/.test(text) ? 390 : 520);
      bubbleVisible = true; lastBubbleAt = tNow; A.talk = 1;
      let i = 0, timer = 0, ended = false;
      const close = () => { if (ended) return; ended = true; if (advance === skip) advance = null; if (id === sayId && !opts.keep) hideBubble(); resolve(); };
      const skip = () => {                                            // 1er clic : toute la phrase ; 2e clic : la suite
        if (id !== sayId) return;
        clearTimeout(timer); lockUntil = 0;
        if (i < letters.length) { while (i < letters.length) letters[i++].el.classList.add('v'); A.talk = 0; timer = setTimeout(close, 3200 + letters.length * 65); }
        else close();
      };
      advance = skip;
      (function step() {
        if (id !== sayId) return resolve();
        if (i >= letters.length) {
          A.talk = 0;
          timer = setTimeout(close, opts.urgent ? 1500 + letters.length * 45 : Math.max(opts.hold || 0, 3200 + letters.length * 65));
          return;
        }
        const L = letters[i++]; L.el.classList.add('v');
        if (/[a-z0-9]/i.test(L.ch) && i % 2) blip(pitch);
        timer = setTimeout(step, (opts.urgent ? 0.5 : 1) * (L.pause + (/[.?!]/.test(L.ch) ? 650 : (L.ch === ',' ? 300 : (L.fx === 'wave' ? 110 : 75)))));
      })();
    });
  }
  let advance = null;
  const arrow = document.createElement('span'); arrow.className = 'gnext'; arrow.textContent = '▼'; bubble.appendChild(arrow);
  ['pointerdown', 'mousedown', 'touchstart', 'click'].forEach(n => bubble.addEventListener(n, e => { e.stopPropagation(); if (n === 'click' && advance) advance(); }));
  addEventListener('pointerdown', () => { if (document.pointerLockElement && bubbleVisible && advance) advance(); });   // souris capturée : un clic suffit
  addEventListener('keydown', e => { if (e.code === 'Enter' && !e.repeat && bubbleVisible && advance) advance(); });
  function hideBubble() { bubbleVisible = false; bubble.style.display = 'none'; }
  const canTalk = () => S.met && !introRunning && choicesEl.style.display !== 'flex' && Math.hypot(camera.position.x - A.x, camera.position.z - A.z) < 6;
  async function sayAll(lines) { for (let i = 0; i < lines.length; i++) await say(lines[i], { keep: i < lines.length - 1, hold: i < lines.length - 1 ? 900 + lines[i].length * 30 : undefined }); }
  // choix : renvoie l'index choisi (le joueur ne peut repondre que comme ca)
  let cancelAsk = null, urgentChain = Promise.resolve(), urgentGen = 0;
  function interrupt() {                 // le danger coupe tout : phrases en attente et questions
    queue.length = 0; sayId++; urgentGen++; urgentChain = Promise.resolve();
    if (cancelAsk) cancelAsk();
    hideBubble();
  }
  function urgent(text) { const gen = urgentGen; urgentChain = urgentChain.then(() => { if (gen !== urgentGen) return; meow(0.5); return say(text, { urgent: true }); }); }
  function ask(question, options, o) {
    const free = !!(o && o.free);
    return new Promise(function (resolve) {
      try { if (document.exitPointerLock) document.exitPointerLock(); } catch (e) {}
      say(question, { keep: true, hold: 200 }).then(function () {
        if (cat.userData.hunt || cat.userData.mute) return resolve(free ? -1 : 0);
        cancelAsk = () => done(free ? -1 : 0);
        const timer = free ? setTimeout(() => done(-1), 25000) : 0;
        choicesEl.innerHTML = '';
        options.forEach(function (label, i) {
          const b = document.createElement('button'); b.type = 'button';
          const em = document.createElement('em'); em.textContent = (i + 1); b.appendChild(em); b.appendChild(document.createTextNode(label));
          b.addEventListener('click', function (e) { e.stopPropagation(); done(i); });
          choicesEl.appendChild(b);
        });
        choicesEl.style.display = 'flex';
        function key(e) { if (!free && /^(Arrow|Key[WASDZQ]|Space)/.test(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); return; } const n = parseInt(e.key, 10); if (n >= 1 && n <= options.length) { e.preventDefault(); e.stopImmediatePropagation(); done(n - 1); } }
        window.addEventListener('keydown', key, true);
        function done(i) {
          window.removeEventListener('keydown', key, true); cancelAsk = null; clearTimeout(timer);
          choicesEl.style.display = 'none'; choicesEl.innerHTML = ''; hideBubble(); resolve(i);
        }
      });
    });
  }
  // ─── tâches ───
  function markTask(i) { if (DREAM_ONLY) return; if (!S.tasks[i]) { S.tasks[i] = 1; chime(); } }
  function pollTasks() {
    try { if (floor6.bedroom.isDark()) markTask(0); } catch (e) {}
    if (window.IllusionDream && window.IllusionDream.active) markTask(1);
    if (IL().hateDoorOpen) markTask(4);
  }
  window.addEventListener('illusion-musicbox-play', () => { if (S.met) markTask(2); });
  window.addEventListener('bt-letter-unlocked', () => { if (S.met) markTask(3); });
  // file d'attente : une seule scene a la fois (les commentaires attendent leur tour, au plus 2 en attente)
  const queue = []; let running = false, solo = false;
  function enqueue(fn, low) {
    if (solo) return;
    if (low && (busy || running || queue.length)) return;
    if (queue.length > 2) return;
    queue.push(fn); pump();
  }
  async function pump() {
    if (running) return; running = true;
    while (queue.length) { const fn = queue.shift(); busy = true; try { await fn(); } catch (e) { console.warn('[chat]', e); } busy = false; lastBubbleAt = tNow; }
    running = false;
  }

  let introRunning = false, pushes = 0, lastPush = -99;
  async function introScene(first) {
    introRunning = true; solo = true; busy = true; mode = 'script';
    A.want = 'stand'; meow();
    await say(first ? SCRIPT.wake : fresh('again', SCRIPT.again), { hold: 350 });
    await walkTo(DOOR_SPOT.x, DOOR_SPOT.z, true); faceTo(0, -14);
    await sleep(200); outside.setLocked(false); outside.setDoorOpen(true); await sleep(800);
    S.met = true; greeted = true;                                   // plus de question : la porte s'ouvre, on peut entrer
    const aside = walkTo(0, -9.6);                                  // il se pousse pour laisser passer, en parlant
    if (first) await say(SCRIPT.hello, { hold: 700 });
    await aside; faceTo(camera.position.x, camera.position.z);
    mode = 'follow'; introRunning = false; solo = false; busy = false;
  }
  async function rebellScene() {
    solo = true; busy = true; meow(0.4); await say(fresh('rebell', SCRIPT.rebell));
    if (!outside.getDoorOpen()) { await walkTo(DOOR_SPOT.x, DOOR_SPOT.z); outside.setDoorOpen(true); await sleep(1000); }
    solo = false; busy = false;
  }
  // appels de home.js
  function onBell() {
    if (introRunning || busy) return;
    if (!S.met) { introScene(!S.rung); S.rung = true; return; }
    if (camera.position.z < -13.1) rebellScene();
  }
  function onKnock() {
    if (S.met || introRunning || busy) return;
    pushes++;
    if (pushes >= 2 && tNow - lastPush > 7) { lastPush = tNow; enqueue(function () { meow(0.3); return say(SCRIPT.pushes[(pushes - 2) % SCRIPT.pushes.length]); }); }
  }
  // ─── commentaires ───
  function worldState() {
    let f = {}, dark = false;
    try { f = floor6.fourooms.getSaveState() || {}; } catch (e) {}
    try { dark = floor6.bedroom.isDark(); } catch (e) {}
    return { dark: dark, cut: f.cut, plushCut: f.plush, ward: f.ward };
  }
  const topicLine = id => fresh('obj:' + id, TOPICS[id].lines(worldState()));
  // phrase qui colle à la situation : objet tenu, obscurité, objet proche, heure
  function contextLine() {
    const c = [], has = id => hasItem(id);
    if (has('hammer')) c.push(() => line('hammer'));
    if (has('cutter')) c.push(() => line('cutter'));
    if (has('music_crank')) c.push(() => line('crank'));
    if (worldState().dark) c.push(() => line('dark'));
    spots.forEach(p => { if (p.inside) c.push(() => topicLine(p.id)); });
    const h = new Date().getHours(), t = h >= 23 || h < 5 ? 'night' : (h < 11 ? 'morning' : (h >= 18 ? 'evening' : ''));
    if (t) c.push(() => line(t));
    return c.length ? pick(c)() : null;
  }
  const chatter = kind => (Math.random() < 0.45 && contextLine()) || line(kind);

  // marteau près du miroir : simple avertissement (plus de chute ni de vol) ; porte de la chambre haïe
  let lastHammerWarn = -99, giveBack = M.stolen ? 5 : 0;           // giveBack : rend le marteau aux anciennes sauvegardes où il a été pris
  function react(id) {
    if (id !== 'mirror' && id !== 'hate') return false;
    const it = inv();
    if (id === 'mirror' && it && it.has && it.has('hammer')) {
      if (tNow - lastHammerWarn > 20) { lastHammerWarn = tNow; enqueue(() => say(line('hammerWarn'))); }
    } else enqueue(() => say(line(id)), true);
    return true;
  }
  function onNear(id) { if (!react(id)) enqueue(() => say(topicLine(id)), true); }
  function onTouch(id) {
    if (!TOPICS[id] || react(id) || tNow - (lastTouchAt[id] || -99) < 6) return;     // pas de rafale si on clique sans arrêt
    lastTouchAt[id] = tNow; enqueue(() => say(topicLine(id)), true);
  }
  async function catMenu() { meow(0.3); if (mode !== 'dream') await say(chatter('pet')); }
  // ─── detection : clic (toucher) et approche ───
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), tmpV = new THREE.Vector3();
  let downX = 0, downY = 0;
  function visibleChain(o) { for (let p = o; p; p = p.parent) { if (p.visible === false) return false; } return true; }
  function kindOf(obj) { for (let p = obj; p; p = p.parent) { if (p.userData && p.userData.kind) return String(p.userData.kind); if (p.userData && p.userData.catPart) return 'cat'; } return null; }
  function topicForKind(k) {
    for (const id in TOPICS) {
      const T = TOPICS[id];
      if (T.kind && T.kind.indexOf(k) >= 0 && id !== 'ward') return id;
    }
    if (TOPICS.ward.kind.indexOf(k) >= 0) return 'ward';
    if (k.indexOf('msg') === 0) return 'letters';
    return null;
  }
  function onClick(ev) {
    if (!S.met && !introRunning) { /* avant l'entree : seule la porte compte, geree par home.js */ }
    if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > 8) return;
    const r = canvasEl.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera); ray.far = 4.5;
    const hits = ray.intersectObjects(scene.children, true);
    let found = null;
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i]; if (!h.object.isMesh || !visibleChain(h.object)) continue;
      const k = kindOf(h.object);
      if (k === 'cat') { found = { cat: true }; }
      else if (k) { const id = topicForKind(k); if (id) found = { id: id, k: k }; else if (k === 'door' && h.point.z < -12.5 && Math.abs(h.point.x) < 1) found = null; }
      if (!found) {
        for (const id in TOPICS) {
          const hp = TOPICS[id].hit; if (!hp) continue;
          if (h.point.distanceTo(tmpV.set(hp[0], hp[1], hp[2])) < hp[3]) { found = { id: id }; break; }
        }
      }
      break;                                                    // le premier objet touche gagne (le mobilier cache bien)
    }
    if (!found || !S.met) return;
    if (found.cat) { if (!busy && !running) enqueue(catMenu); return; }
    setTimeout(function () { onTouch(found.id); }, 160);        // on laisse l'objet reagir d'abord : on lit l'etat apres le clic
  }
  if (canvasEl) {
    canvasEl.addEventListener('pointerdown', function (e) { downX = e.clientX; downY = e.clientY; }, true);
    canvasEl.addEventListener('click', onClick, true);
  }

  // positions des sujets trouves par leur 'kind' dans la scene (une seule fois, apres la construction)
  const spots = [];
  let scanned = 0, scanAt = 0;
  function scanSpots() {
    scanned++;
    const byKind = {};
    scene.traverse(function (o) {
      const k = o.userData && o.userData.kind; if (!k || typeof k !== 'string' || byKind[k]) return;
      if (!(o.isMesh || o.isGroup)) return;
      const b = new THREE.Box3().setFromObject(o); if (b.isEmpty()) return;
      b.getCenter(tmpV); byKind[k] = { x: tmpV.x, z: tmpV.z };
    });
    spots.length = 0;
    for (const id in TOPICS) {
      const T = TOPICS[id]; if (!T.near && !T.nearLines && !T.explain) continue;
      let p = T.at ? { x: T.at[0], z: T.at[1] } : null;
      if (!p && T.kind) { for (let i = 0; i < T.kind.length && !p; i++) p = byKind[T.kind[i]] || null; }
      if (!p) continue;
      const s = nav.nearestFree(p.x, p.z);
      spots.push({ id: id, x: p.x, z: p.z, sx: s ? s.x : p.x, sz: s ? s.z : p.z, r: T.near || 1.8, inside: false });
    }
  }
  function checkNear() {
    const px = camera.position.x, pz = camera.position.z;
    if (Math.abs(camera.position.y - 1.7) > 1.4) return;
    for (let i = 0; i < spots.length; i++) {
      const sp = spots[i], d = Math.hypot(px - sp.x, pz - sp.z);
      if (d < sp.r && nav.lineFree({ x: px, z: pz }, { x: sp.sx, z: sp.sz })) {
        if (!sp.inside) {
          sp.inside = true;
          if (tNow - (lastNearAt[sp.id] || -999) > 90 && tNow - lastBubbleAt > 15) { lastNearAt[sp.id] = tNow; onNear(sp.id); }
        }
      } else if (d > sp.r + 0.6) sp.inside = false;
    }
  }
  // ─── chute + rêve ───
  let down = false, rising = false, fallX = 0, fallZ = 0, camY = 1.7, camPitch = 0;
  const yawOf = () => { const d = camera.getWorldDirection(camera.position.clone()); return Math.atan2(-d.x, -d.z); };
  function knockDown(on) {
    if (on) { down = true; rising = false; fallX = camera.position.x; fallZ = camera.position.z; camY = camera.position.y; camPitch = 0; try { ctx.setView(yawOf(), LOOK_UP); } catch (e) {} }
    else { down = false; rising = true; try { ctx.setView(yawOf(), 0); } catch (e) {} }
  }
  function stepFall(dt) {
    if (down) { const k = Math.min(1, dt * 5); camY += (0.4 - camY) * k; camPitch += (LOOK_UP - camPitch) * k; }
    else if (rising) { const k = Math.min(1, dt * 3); camY += (1.7 - camY) * k; camPitch -= camPitch * k; if (Math.abs(1.7 - camY) < 0.03) { camY = 1.7; camPitch = 0; rising = false; } }
  }
  const prevBR = scene.onBeforeRender;
  scene.onBeforeRender = function () {
    if (prevBR) prevBR.apply(this, arguments);
    if (!down && !rising) return;
    if (down) { camera.position.x = fallX; camera.position.z = fallZ; }
    camera.position.y = camY;
    const yaw = yawOf(); camera.rotation.order = 'YXZ'; camera.rotation.set(camPitch, yaw, 0);
  };

  // ─── bulle : seulement au-dessus de sa tête, et seulement si on le voit ───
  const headW = new THREE.Vector3(), topW = new THREE.Vector3(), seeRay = new THREE.Raycaster(), p2 = new THREE.Vector2();
  let seeT = 0, seen = true;
  function canSee(v) {
    try {
      p2.set(v.x, v.y); seeRay.setFromCamera(p2, camera); seeRay.far = camera.position.distanceTo(headW) - 0.3;
      return !seeRay.intersectObjects(scene.children, true).some(h => h.object.isMesh && !h.object.userData.catPart && visibleChain(h.object) && !(h.object.material && h.object.material.transparent && h.object.material.opacity < 0.5));
    } catch (e) { return true; }
  }
  function placeBubble() {                      // toujours en bas, au-dessus des commandes : facile à lire
    const asking = choicesEl.style.display === 'flex';
    if (!bubbleVisible && !asking) return;
    bubble.style.display = 'block';
    let low = 205;
    if (asking) {
      Object.assign(choicesEl.style, { top: 'auto', left: '50%', transform: 'translateX(-50%)', bottom: 'calc(120px + env(safe-area-inset-bottom,0px))' });
      low = 130 + choicesEl.offsetHeight;
    }
    Object.assign(bubble.style, { left: '50%', transform: 'translateX(-50%)', bottom: 'calc(' + low + 'px + env(safe-area-inset-bottom,0px))',
      top: 'auto' });
  }

  // ─── animation ───
  let bug = null;
  function animate(dt) {
    const m = model;
    A.tailT += dt; cat.rotation.x = 0; cat.rotation.z = 0;
    // marche le long du chemin
    let moving = false;
    if (A.path && A.pi < A.path.length) {
      const wp = A.path[A.pi], dx = wp.x - A.x, dz = wp.z - A.z, d = Math.hypot(dx, dz);
      const far = Math.hypot(camera.position.x - A.x, camera.position.z - A.z);
      const spd = A.run || far > 7 ? 3.6 : (far > 3.5 ? 2.2 : 1.25);
      if (d < 0.12) { A.pi++; if (A.pi >= A.path.length) { A.path = null; if (A.arrive) { const r = A.arrive; A.arrive = null; r(); } } }
      else {
        const target = Math.atan2(dx, dz); A.yaw += clamp(angDiff(target, A.yaw), -dt * 7, dt * 7) * 1;
        const turnPenalty = Math.abs(angDiff(target, A.yaw)) > 1.0 ? 0.25 : 1;
        const st = Math.min(d, spd * dt * turnPenalty);
        A.x += Math.sin(A.yaw) * st; A.z += Math.cos(A.yaw) * st;
        A.speed += (spd * turnPenalty - A.speed) * Math.min(1, dt * 8); moving = true;
      }
      if (A.arrive && tNow > A.timeout) { A.path = null; const r = A.arrive; A.arrive = null; r(); }
    }
    if (!moving && A.fake) { A.speed += (A.fake - A.speed) * Math.min(1, dt * 8); moving = true; }      // le rêve le déplace lui-même : on anime quand même ses pattes
    if (!moving) A.speed += (0 - A.speed) * Math.min(1, dt * 8);
    // orientation a l'arret
    if (!moving && A.faceTarget !== undefined) A.yaw += clamp(angDiff(A.faceTarget, A.yaw), -dt * 4, dt * 4);
    A.jump = Math.max(0, (A.jump || 0) - dt);
    cat.position.set(A.x, Math.sin(Math.PI * A.jump / 0.6) * 0.7, A.z); cat.rotation.y = A.yaw;
    A.gait += dt * (4 + A.speed * 5);
    const k = moving ? Math.min(1, A.speed) : 0, sw = Math.sin(A.gait), talk = A.talk;
    m.body.position.y = k ? Math.abs(sw) * 0.025 : Math.sin(tNow * 2) * 0.003;
    m.body.rotation.z = sw * 0.09 * k;                                          // dandinement
    m.legs.forEach((L, i) => { L.rotation.x = (i ? -sw : sw) * 0.75 * k; });
    m.arms.forEach((a, i) => { const s = i ? 1 : -1; a.rotation.x = (i ? sw : -sw) * 0.6 * k; a.rotation.z = s * (0.5 + (talk && i ? 0.9 + Math.sin(tNow * 9) * 0.35 : 0)); });
    m.tail.rotation.y = Math.sin(tNow * (k ? 7 : 2)) * 0.35;
    const act = mode === 'dream' ? ACT.kind : '';
    m.body.rotation.y = act === 'wiggle' && ACT.t > 0.45 && ACT.t < 0.95 ? Math.sin((ACT.t - 0.45) * Math.PI * 8) * 0.5 : 0;
    m.body.scale.y = act === 'scared' ? 0.85 : 1;
    if (act === 'scared' || act === 'happy') m.ears.forEach((e, i) => { e.rotation.z = (i ? -1 : 1) * (act === 'scared' ? 1.3 : 0.2); });
    else if (!A.mood) m.ears.forEach((e, i) => { e.rotation.z = (i ? -1 : 1) * 0.42; });
    if (!bug) { bug = new THREE.Group(); [-1, 1].forEach(s => { const w = new THREE.Mesh(new THREE.CircleGeometry(0.07, 8), new THREE.MeshBasicMaterial({ color: 0xffb3d1, side: THREE.DoubleSide })); w.position.x = s * 0.06; bug.add(w); }); }
    if (bug.parent !== scene) scene.add(bug);
    bug.visible = act === 'fly'; bug.position.set(ACT.bx, ACT.by, ACT.bz);
    bug.children.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * Math.sin(tNow * 22); });
    const eyeAt = mode === 'dream' && A.eye ? A.eye : camera.position;      // dans le rêve : là où tes yeux sont vraiment dessinés
    const dx = eyeAt.x - A.x, dz = eyeAt.z - A.z, dist = Math.hypot(dx, dz);
    const hy = dist > 9 ? 0 : clamp(angDiff(Math.atan2(dx, dz), A.yaw), -1, 1);
    const hp = clamp(-Math.atan2(eyeAt.y - (A.h || 0) - 0.55, Math.max(0.4, dist)), -1, 0.3);
    A.headYaw += (hy - A.headYaw) * Math.min(1, dt * 4); A.headPitch += (hp - A.headPitch) * Math.min(1, dt * 4);
    m.head.rotation.order = 'YXZ';                                              // tourne puis baisse la tête : elle reste droite
    m.head.rotation.set(A.headPitch + (talk ? Math.sin(tNow * 12) * 0.05 : 0), A.headYaw, 0);
    A.blinkT -= dt; if (A.blinkT <= 0) { A.blink = 0.13; A.blinkT = rnd(2.5, 6); }
    A.blink = Math.max(0, A.blink - dt);
    const shut = A.blink > 0 || mode === 'rest';
    m.eyes.forEach(e => { e.scale.y = shut ? 0.12 : 1; });
    // dans le noir de la chambre : seuls les yeux restent
    let dark = false; try { dark = floor6.bedroom.isDark() && A.z > 0 && !cat.userData.dream; } catch (e) {}
    cat.traverse(o => { if (o.isMesh) o.visible = !dark; });
    m.eyes.forEach(e => { e.children[0].visible = true; });
    m.eyeMat.color.set(A.demon ? 0xff2a3c : (dark ? 0xffe98a : 0x0d0c10));
    const open = !!talk && !dark && Math.sin(tNow * 22) > 0;
    m.mouthOpen.visible = open;
    if (A.demon || A.mood) moodAnim();
    frightAnim(dt);
    if (cat.userData.dance) {                            // dos tourné, les fesses qui se trémoussent
      m.body.rotation.y = Math.PI + Math.sin(tNow * 11) * 0.55; m.body.rotation.z = Math.sin(tNow * 11) * 0.14;
      m.body.position.y = Math.abs(Math.sin(tNow * 11)) * 0.07; m.head.rotation.y = Math.sin(tNow * 5.5) * 0.5;
      m.tail.rotation.y = Math.sin(tNow * 22) * 0.8; m.arms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * (1.6 + Math.sin(tNow * 11) * 0.3); });
    }                                    // colère / tristesse : par-dessus l'animation normale
  }
  // emporté dans le ciel (mission de la colline) ou poussé vers la fenêtre : il a peur et il crie
  let screamT = 0.3, wasFright = false;
  function frightAnim(dt) {
    const m = model, on = cat.visible && !!(cat.userData.hunt || cat.userData.shoved);
    m.fright.visible = on;
    if (!on) {
      if (wasFright) { wasFright = false; m.tail.scale.setScalar(1); m.eyes.forEach(e => { e.scale.x = e.scale.z = 1; }); m.smile.visible = A.mood !== 'angry' && A.mood !== 'sad'; m.ears.forEach((e, i) => { e.rotation.z = (i ? -1 : 1) * 0.42; }); screamT = 0.3; }
      return;
    }
    wasFright = true;
    m.smile.visible = m.mouthOpen.visible = m.angry.visible = m.sad.visible = false;
    m.eyes.forEach(e => { e.scale.set(1.45, 1.55, 1); });
    m.scream.scale.setScalar(1 + Math.sin(tNow * 17) * 0.18);                       // la bouche tremble en criant
    m.ears.forEach((e, i) => { e.rotation.z = (i ? -1 : 1) * 1.25; });
    m.arms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * (2.3 + Math.sin(tNow * 13 + i * 2) * 0.5); });
    m.legs.forEach((L, i) => { L.rotation.x = Math.sin(tNow * 12 + i * 3) * 0.9; });
    m.tail.scale.setScalar(1.45); m.tail.rotation.y = Math.sin(tNow * 18) * 0.8;
    if (cat.userData.hunt && (screamT -= dt) <= 0) { screamT = rnd(2.2, 3.8); meow(0.9); }
  }
  // suit le joueur : chemin jusqu'a lui, on s'arrete a FOLLOW_DIST
  function followStep(dt) {
    A.followT -= dt; if (A.followT > 0 || busy) return; A.followT = 0.55;
    const px = camera.position.x, pz = camera.position.z;
    // Chippy n'entre jamais dans la salle de bain (ni dans la pièce secrète) : il attend devant la porte
    if (zoneAt(px, pz) || zoneAt(A.x, A.z)) {
      const w = floor6.bathroom.outsideSpot();
      if (zoneAt(A.x, A.z)) { stopWalk(); A.x = w.x; A.z = w.z; return; }
      if (Math.hypot(w.x - A.x, w.z - A.z) < 0.35) { stopWalk(); faceTo(px, pz); return; }
      const q = nav.path(A.x, A.z, w.x, w.z);
      if (q && q.length > 1) { A.path = q; A.pi = 1; A.run = false; A.want = 'walk'; A.arrive = null; A.timeout = 1e9; }
      return;
    }
    if (pz < -13.0 || Math.abs(px) > 13.5 || pz > GZ1) { if (!A.path) A.want = 'stand'; return; }   // le joueur est dehors : il attend
    const d = Math.hypot(px - A.x, pz - A.z);
    if (d < FOLLOW_DIST + 0.35 && !A.path) { A.want = A.idleT > 14 ? 'loaf' : 'stand'; faceTo(px, pz); return; }
    if (d < FOLLOW_DIST && A.path) { stopWalk(); return; }
    const p = nav.path(A.x, A.z, px, pz); if (!p || p.length < 2) return;
    // on coupe la fin : il s'arrete a FOLLOW_DIST du joueur
    let L = 0; for (let i = p.length - 1; i > 0; i--) { L += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); if (L >= FOLLOW_DIST) { const t = (L - FOLLOW_DIST) / Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); p[i] = { x: p[i].x + (p[i - 1].x - p[i].x) * t, z: p[i].z + (p[i - 1].z - p[i].z) * t }; p.length = i + 1; break; } }
    if (p.length < 2) return;
    A.path = p; A.pi = 1; A.run = false; A.want = 'walk'; A.arrive = null; A.timeout = 1e9;
  }
  function legacyEnter() {
    S.met = true; S.shown = true; mode = 'follow'; outside.setLocked(false);
    const inside = camera.position.z > -12.5;
    const sp = nav.nearestFree(inside ? camera.position.x : 0.9, inside ? Math.max(-12, camera.position.z - 1.5) : -11);
    if (sp) { A.x = sp.x; A.z = sp.z; }
    A.want = 'stand';
  }

  // ─── marteau ───
  const mouth = new THREE.Group(), held = new THREE.Group(); mouth.add(held); model.head.add(mouth);
  const wood = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.03), new THREE.MeshBasicMaterial({ color: 0x8a5a2b }));
  const iron = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.07, 0.13), new THREE.MeshBasicMaterial({ color: 0x777b80 }));
  iron.position.x = 0.18; wood.userData.catPart = iron.userData.catPart = true; held.add(wood, iron); held.position.set(0, -0.085, 0.18); held.visible = false;
  const floorHam = new THREE.Group(); floorHam.add(wood.clone(), iron.clone()); floorHam.scale.setScalar(1.8); floorHam.visible = false; scene.add(floorHam);
  floorHam.children.forEach(c => { c.userData = {}; });
  let floorPos = null;
  const fwd = new THREE.Vector3();
  function viewDir() { camera.getWorldDirection(fwd); const h = Math.hypot(fwd.x, fwd.z) || 1; return { x: fwd.x / h, z: fwd.z / h }; }
  function dropOnFloor() {                                    // posé à ~1,8 m devant toi : il faut aller le chercher
    const v = viewDir(), x0 = camera.position.x + v.x * 1.8, z0 = camera.position.z + v.z * 1.8, p = nav.nearestFree(x0, z0) || { x: x0, z: z0 };
    floorHam.position.set(p.x, 0.04, p.z); floorHam.rotation.set(0, Math.random() * 6.28, 0); floorHam.visible = true; floorPos = { x: p.x, z: p.z, t: Date.now() };
  }
  // il fonce sur toi, te plaque au sol et reste PAR-DESSUS toi (grab : tu tombes + il prend le marteau), te fait la leçon (lines),
  // puis se pose, dépose le marteau par terre (release : tu te relèves) et recule
  function pounce(grab, lines, release) {
    queue.unshift(async function () {
      meow(0.8);
      await walkTo(camera.position.x, camera.position.z, true);
      faceTo(camera.position.x, camera.position.z); A.jump = 0.6; await sleep(300);
      grab(); held.visible = true; meow(0.3);
      const v = viewDir(), px = camera.position.x, pz = camera.position.z; let tt = 0;
      const hover = setInterval(function () {                 // il reste debout sur toi, en l'air au-dessus de ta poitrine, et s'agite
        tt += 0.03; A.jump = 0.3; A.x = px + v.x * 0.45 + Math.sin(tt * 9) * 0.05; A.z = pz + v.z * 0.45 + Math.cos(tt * 7) * 0.05; A.faceTarget = Math.atan2(px - A.x, pz - A.z);
      }, 30);
      try {
        await sleep(1200);
        if (lines && lines.length) await sayAll(lines);
      } finally { clearInterval(hover); }
      A.jump = 0.3; held.visible = false; dropOnFloor(); meow(0.25);
      if (release) release();
      await sleep(900);
      await walkTo(A.x - v.x * 2, A.z - v.z * 2, true);
    });
    pump();
  }
  // ─── LES DISCUSSIONS DU RÊVE : il parle au-dessus de sa tête, tu réponds, il rebondit ───
  function askName() {
    return new Promise(res => {
      try { if (document.exitPointerLock) document.exitPointerLock(); } catch (e) {}
      choicesEl.innerHTML = ''; choicesEl.style.display = 'flex';
      const i = document.createElement('input'), b = document.createElement('button');
      i.maxLength = 20; i.style.cssText = 'font:20px VT323,monospace;padding:8px'; b.textContent = 'That is me';
      ['keydown', 'keyup'].forEach(n => i.addEventListener(n, e => e.stopPropagation()));
      b.onclick = () => { choicesEl.style.display = 'none'; choicesEl.innerHTML = ''; res(i.value.trim() || 'Dreamer'); };
      choicesEl.append(i, b);
    });
  }
  const story = createStory({ say: say, ask: ask, mood: setMood, M: M, save: save, fresh: fresh, askName: askName, meow: meow });
  const T = story.T, talks = story.chapters;
  // le toucher dans les rêves : clic ou tap sur lui (centre de l'écran si la souris est capturée), ou touche E
  const petRay = new THREE.Raycaster(), petAt = new THREE.Vector2();
  function petCat() { if (mode === 'dream' && !busy && !running && !cat.userData.hunt) enqueue(() => story.touch()); }
  window.addEventListener('pointerdown', e => {
    if (mode !== 'dream') return;
    const lock = !!document.pointerLockElement;
    petAt.set(lock ? 0 : e.clientX / window.innerWidth * 2 - 1, lock ? 0 : 1 - e.clientY / window.innerHeight * 2);
    petRay.setFromCamera(petAt, camera);
    if (petRay.intersectObject(cat, true).length) petCat();
  }, true);
  window.addEventListener('keydown', e => { if (e.code === 'KeyE' && Math.hypot(camera.position.x - A.x, camera.position.z - A.z) < 3) petCat(); });
  let roomT = 0, roomDone = false, ended = false;
  window.__catRoom = function (dt) {
    if (roomDone || busy || running || (roomT += dt) < 4) return;
    roomDone = true;
    enqueue(async () => {
      await say('Hear that?| Just random notes,| played by the omnichord in this room.', { hold: 3000 });
      await say('You will probably be the only one| to ever hear| {gold:this exact sound}.', { hold: 3500 });
      await say('See that door?| Go through it,| and the dream ends.', { hold: 3500 });
      setMood('sweet');
      await say('I am so happy| I got to cross this dream| {gold:with you}.', { hold: 3500 });
      setMood('');
    });
  };
  window.__catEnd = function () {
    if (ended) return; ended = true;
    const k = ['close', 'hide', 'control'].sort((x, y) => T[y] - T[x])[0];
    const E = {
      close: ['The open window', 'You answered like someone who still wants to be reached.', 'I think you are braver than you say. Call someone. Then tell me.'],
      hide: ['The quiet room', 'You chose the soft places, where nobody could ask for you.', 'I think you are tired of being seen halfway. I would have kept you, and that would have been wrong.'],
      control: ['The locked smile', 'You pushed back so nothing could push you.', 'I think you test people to see who stays. I stayed. It still hurt.']
    }[k];
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;inset:0;z-index:100000;overflow:auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:24px;background:#000;color:#fff;font:24px VT323,monospace;text-align:center';
    const add = (tag, text, css) => { const e = document.createElement(tag); e.textContent = text; e.style.cssText = 'max-width:520px;' + (css || ''); el.appendChild(e); return e; };
    add('div', 'ENDING: ' + E[0], 'font-size:46px;color:#ffe14d');
    add('div', E[1]);
    add('div', 'Stayed close ' + T.close + ', hid ' + T.hide + ', pushed back ' + T.control);
    add('div', 'What the cat thinks: “' + E[2] + '”', 'color:#7cc8ff'); add('div', story.epilogue(), 'opacity:.8');
    const btn = (label, fn) => { add('button', label, 'font:22px VT323,monospace;background:#000;color:#fff;border:3px solid #fff;padding:8px 20px;cursor:pointer').onclick = fn; };
    btn('Dream again', () => { if (window.IllusionDream) window.IllusionDream.resetSave(); location.reload(); });
    btn('Go home', () => { if (window.IllusionDream) window.IllusionDream.resetSave(); location.href = '../index.html'; });
    ['keydown', 'pointerdown', 'mousedown', 'click'].forEach(n => el.addEventListener(n, e => e.stopPropagation()));
    document.body.appendChild(el);
    try { if (document.exitPointerLock) document.exitPointerLock(); } catch (e) {}
  };
  let roomTalking = false, talkI = 1, talkT = 0, idleT = 0, idleAt = 18, where = '';
  function dreamTalk(dt) {
    if (mode !== 'dream' || busy || running) return;
    if (cat.userData.mute || cat.userData.scripted || cat.userData.quiet) return;
    const zone = window.__dreamZone;
    // la première scène se joue dans la pièce aux yeux, tout de suite
    if (zone === 'room' && !window.__catIntroDone) {
      if (!roomTalking && queue.length < 3 && (talkT += dt) > 1.2) {
        roomTalking = true; talkT = 0;
        enqueue(async () => { try { await talks[0](); } finally { roomTalking = false; if (window.__roomTalkDone) window.__roomTalkDone(); } });
      }
      return;
    }
    if (ACT.say) { const txt = fresh('act:' + ACT.kind, [ACT.say].concat(ACT_MORE[ACT.kind] || [])); ACT.say = ''; if (txt) enqueue(async () => { await say(txt); }); return; }
    if (cat.userData.hunt) return;                // pendant la chasse à la corde, seule la mission parle
    const at = camera.position.x.toFixed(1) + camera.position.z.toFixed(1);
    idleT = at === where ? idleT + dt : idleT + dt * 0.35; where = at;       // il parle plus vite quand tu ne fais rien
    if (idleT > idleAt) { idleT = 0; idleAt = rnd(10, 24); enqueue(() => story.idle()); return; }
    if (zone === 'room' || talkI >= talks.length || Math.hypot(camera.position.x - A.x, camera.position.z - A.z) > 6) return;
    if ((talkT += dt) > 70 && queue.length < 3) { talkT = 0; enqueue(talks[talkI++]); }
  }
  // les mondes qui ont leur propre scène (tunnel, métro, chambre vide) : le chat y entre, avec sa voix
  let hallAt = 0, hallScene = null, hallWalk = null, eye = 1.7;
  window.__catHall = function (sc, cm) {
    const now = performance.now(), dt = Math.min(0.05, (now - hallAt) / 1000 || 0.016); hallAt = now; tNow += dt;
    scene = sc; camera = cm;
    if (sc !== hallScene) { hallScene = sc; sc.add(cat); hallWalk = makeWalker(); eye = cm.position.y; hallWalk.enter(cm.position, 0); }
    mode = 'dream'; S.met = true;
    const w = hallWalk(cm.position, cm.position.y - eye, dt, window.__catGoal, cm.getWorldDirection(new THREE.Vector3()));
    A.x = w.x; A.z = w.z; A.yaw = A.faceTarget = w.yaw; A.path = null; A.fake = w.moved > 0.002 ? Math.min(3, w.moved / dt) : 0;
    cat.visible = w.show; A.h = w.y; dreamTalk(dt); animate(dt); cat.position.y += w.y; cat.rotation.z = w.roll; cat.updateMatrixWorld(true); placeBubble(dt);
  };
  // interface donnée à dreamcore.js
  const api = {
    pounce: pounce,
    carry: v => { held.visible = v; },
    hammerOnFloor: () => floorPos,
    takeFloorHammer: () => { floorHam.visible = false; floorPos = null; },
    around: () => spots.filter(p => Math.hypot(camera.position.x - p.x, camera.position.z - p.z) < 3.5).map(p => p.id).join(', ') || 'nothing special',
    scene: scene, camera: camera, floor6: floor6, setView: ctx.setView, bubble: bubble, outside: outside,
    teleport: (x, z) => { const p = nav.nearestFree(x, z); if (p) { camera.position.set(p.x, 1.7, p.z); stopWalk(); A.x = p.x; A.z = p.z; } },
    say: t => enqueue(() => say(t)),
    bump: t => { meow(0.35); if (choicesEl.style.display !== 'flex') say(t, { cut: true }); },   // réaction immédiate (on le pousse)
    ask: (q, options, done) => {                                                       // choix libre : réponse, ou -1
      if (running || queue.length) return false;
      enqueue(async () => { done(await ask(q, options, { free: true })); });
      return true;
    },
    bridge: done => {
      if (running || queue.length) return false;
      enqueue(async () => { try { await story.bridge(); } finally { done(); } });
      return true;
    },
    hush: () => { hideBubble(); if (cancelAsk) cancelAsk(); },
    interrupt: interrupt, urgent: urgent,
    isMet: () => S.met && !introRunning,
    choosing: () => choicesEl.style.display === 'flex',
    cat: cat,
    moveCat: (x, z) => { stopWalk(); A.x = x; A.z = z; A.fake = 0; },
    fresh: (k, arr) => fresh(k, arr),                                                  // phrase du rêve, sans répétition
    dreamMode: on => { if (on) { if (mode === 'follow' || mode === 'rest') mode = 'dream'; } else if (mode === 'dream') mode = 'follow'; },
    seen: p => { (A.eye || (A.eye = p.clone())).copy(p); },                              // position des yeux du joueur, donnée par le rêve
    newGame: () => { M.used = {}; save(); },                                             // nouvelle partie : toutes les phrases redeviennent inédites
    name: () => M.name || '',
    place: (x, y, z, yaw, walk) => {                                                   // le rêve place le chat (position, hauteur, direction, vitesse de marche)
      if (mode === 'follow' || mode === 'rest') mode = 'dream';
      stopWalk(); A.h = y; A.x = x; A.z = z; A.yaw = yaw; A.faceTarget = yaw; A.fake = walk || 0; A.want = walk ? 'walk' : 'stand';
      cat.position.set(x, y, z); cat.rotation.y = yaw;
    }
  };
  const dream = createDreamcore(api);

  // ─── LA SCÈNE DE LA PIÈCE SECRÈTE : Chippy (Es sous forme de chat) ───
  const SECRET_DELAY = 10;
  let secretT = 0, sceneOn = false, vulnerable = false, dead = false, veil = null, heart = 0;
  function zoneAt(x, z) { try { return floor6.bathroom.zoneAt(x, z); } catch (e) { return null; } }
  function demonForm(on) {
    A.demon = on;
    model.white.color.set(on ? 0x1b1218 : 0xf4f1ea);
    model.blue.color.set(on ? 0x9c0b1c : 0x2456c9);
    model.ink.color.set(on ? 0xd9b8c0 : 0x17151c);
    cat.scale.setScalar(CAT_SCALE * (on ? 1.4 : 1));
    if (!on) setMood('');
  }
  // 'angry', 'sad' ou 'sweet' (le faux sourire)
  function setMood(mood) {
    A.mood = mood;
    model.angry.visible = mood === 'angry';
    model.sad.visible = mood === 'sad';
    model.smile.visible = mood !== 'angry' && mood !== 'sad';
    if (!mood) { model.ears.forEach((e, i) => { e.rotation.z = (i ? -1 : 1) * 0.42; e.rotation.x = 0; }); model.tail.scale.setScalar(1); model.head.rotation.z = 0; }
  }
  function moodAnim() {
    const m = model, mad = A.mood === 'angry', sad = A.mood === 'sad';
    m.ears.forEach((e, i) => { const side = i ? -1 : 1; e.rotation.z = side * (mad ? 1.15 : (sad ? 1.35 : 0.42)); e.rotation.x = mad ? -0.35 : 0; });   // oreilles couchées
    m.tail.scale.setScalar(mad ? 1.6 : 1);
    if (mad) {
      m.tail.rotation.y = Math.sin(tNow * 16) * 0.9;                                   // la queue fouette
      m.arms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * (1.9 + Math.sin(tNow * 14) * 0.15); });   // pattes levées
      if (mode !== 'dream') cat.position.x += Math.sin(tNow * 55) * 0.008;                                    // elle tremble de rage
      m.head.rotation.x += 0.18;
    } else if (sad) {
      m.head.rotation.x += 0.3; if (mode !== 'dream') cat.position.x += Math.sin(tNow * 30) * 0.003;          // tête basse, petits sanglots
      m.body.position.y += Math.max(0, Math.sin(tNow * 7)) * 0.012;
    } else if (A.mood === 'sweet') m.head.rotation.z = mode === 'dream' ? 0 : 0.28;                            // tête penchée, trop douce
  }
  function thump(vol) {
    const a = audio(); if (!a) return;
    [0, 0.17].forEach(function (d) {
      const t = a.currentTime + d, o = a.createOscillator(), g = a.createGain();
      o.frequency.setValueAtTime(75, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.14);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + 0.18);
    });
  }
  // voile autour de l'écran + battements de coeur (ms = vitesse du coeur, 0 = silence)
  function tension(color, strength, ms) {
    if (!veil) {
      veil = document.createElement('div');
      veil.style.cssText = 'position:fixed;inset:0;z-index:9400;pointer-events:none;transition:box-shadow 1.2s';
      document.body.appendChild(veil);
    }
    veil.style.boxShadow = 'inset 0 0 ' + strength + 'px ' + (strength / 3) + 'px ' + color;
    clearInterval(heart); heart = 0;
    if (ms) heart = setInterval(function () {
      thump(0.25); veil.style.opacity = '1'; setTimeout(function () { veil.style.opacity = '0.65'; }, 220);
    }, ms);
  }
  function musicBox() {
    const a = audio(); if (!a) return;
    [76, 72, 69, 72, 74, 71, 67, 71, 72, 69, 64, 69].forEach(function (n, k) {
      const t = a.currentTime + k * 0.55, o = a.createOscillator(), g = a.createGain();
      o.type = 'sine'; o.frequency.value = 440 * Math.pow(2, (n - 69) / 12);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
      o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + 1.4);
    });
  }
  function faceMe() { A.faceTarget = A.yaw = Math.atan2(camera.position.x - A.x, camera.position.z - A.z); }
  async function approach(minDist, speed) {
    for (let i = 0; i < 80 && !dead; i++) {
      const vx = camera.position.x - A.x, vz = camera.position.z - A.z, d = Math.hypot(vx, vz);
      if (d < minDist) break;
      A.x += vx / d * speed; A.z += vz / d * speed; faceMe(); A.fake = speed * 40;
      await sleep(40);
    }
    A.fake = 0;
  }
  function lunge() { A.jump = 0.6; meow(0.35); thump(0.5); }
  // une réplique : humeur, texte, pause ; s'arrête si elle est morte
  async function beat(mood, text, hold) {
    if (dead) return false;
    setMood(mood); faceMe();
    await say(text, { keep: true, hold: hold || 1300 });
    return !dead;
  }
  async function secretScene() {
    sceneOn = true; solo = true; busy = true; mode = 'script'; queue.length = 0; stopWalk();
    const px = camera.position.x, pz = camera.position.z, mid = floor6.bathroom.secretCenter();
    let dx = mid.x - px, dz = mid.z - pz; const len = Math.hypot(dx, dz);
    if (len < 0.5) { dx = 1; dz = 0; } else { dx /= len; dz /= len; }
    const start = floor6.bathroom.secretClamp(px + dx * 2.6, pz + dz * 2.6);
    tension('rgba(0,0,0,0.9)', 160, 1300);                   // le noir se referme, un coeur bat
    A.x = start.x; A.z = start.z; faceMe();
    demonForm(true); setMood('angry'); cat.visible = true; meow(1.1);
    try { ctx.setView(Math.atan2(px - A.x, pz - A.z), -0.45); } catch (e) {}
    await sleep(1800);
    await approach(2.0, 0.015);                              // lentement
    tension('rgba(110,0,10,0.85)', 190, 850); vulnerable = true;
    if (!await beat('angry', 'I told you not to open it.', 1200)) return;
    lunge(); await approach(1.4, 0.07);                      // elle bondit
    if (!await beat('angry', '{shake:ONE LAST CHANCE.}| I gave you {shake:one.}')) return;
    if (!await beat('angry', 'And you walked straight in here.| {shake:To look at THEM.}')) return;
    lunge();
    if (!await beat('angry', 'So what now?| {shake:You are going to kill me?}', 1800)) return;
    // la manipulation : le sourire revient, trop doux
    tension('rgba(150,20,70,0.7)', 150, 1100);
    if (!await beat('sweet', '{pink:...No.}| {pink:You would not.}| Not you.', 1500)) return;
    if (!await beat('sweet', 'Who waited at the door for you?| Who kept your spot warm?')) return;
    if (!await beat('sweet', 'They forgot you.| {wave:I never did.}| {wave:Not once.}')) return;
    // la peur, puis la tristesse
    tension('rgba(20,40,90,0.8)', 170, 700);
    if (!await beat('sad', '{blue:Why are you still looking at me like that?}', 1500)) return;
    if (!await beat('sad', '{blue:Like this I am only a cat.}| {blue:One hit.| That is all it takes.}')) return;
    if (!await beat('sad', '{blue:Please.}| {blue:I am scared.}| {blue:Do not leave me.}', 1800)) return;
    setMood('sad');
    const c = await ask('So choose.| {blue:Choose me.}', ['Spare her.', 'Kill her.']);
    if (dead) return;
    if (c === 0) return badEnding();
    tension('rgba(110,0,10,0.9)', 210, 520);
    if (!await beat('angry', '{shake:LIAR.}')) return;
    if (!await beat('sad', '{blue:...Then do it.}| {blue:With your own hands.}', 2500)) return;
    if (!await beat('sweet', '{pink:You cannot, can you?}| I knew it.', 3000)) return;
    setMood('sad');                                          // elle attend le coup
  }
  async function badEnding() {
    vulnerable = false;
    tension('rgba(150,20,70,0.8)', 180, 900);
    await beat('sad', '{wave:You...| you are staying?}', 1600);
    await beat('sweet', '{pink:I knew you would.}| You always give in when I cry.', 2000);
    lunge(); await approach(1.1, 0.03);
    await beat('sweet', 'No more doors.| No more chances to leave.', 1800);
    tension('rgba(0,0,0,0.97)', 420, 1400);
    await beat('sweet', '{shake:Forever.}', 2200);
    hideBubble();
    theEnd('BAD ENDING', 'You spared her. The door never opened again.', '#b00020');
  }
  async function goodEnding() {
    vulnerable = false; sayId++; choicesEl.style.display = 'none'; hideBubble(); A.fake = 0; A.jump = 0.6;
    meow(1.3); tension('rgba(255,255,255,0.9)', 320, 0);     // éclair blanc, puis le silence
    await sleep(900);
    tension('rgba(20,30,60,0.75)', 180, 1500); musicBox();
    const talk = async (mood, text, hold) => { setMood(mood); faceMe(); await say(text, { keep: true, hold: hold }); };
    await talk('sad', '{blue:...Oh.}| {blue:You really did it.}', 1600);
    await talk('sad', 'I was so sure| you would be too kind.', 1500);
    demonForm(false); cat.scale.setScalar(CAT_SCALE); setMood('sad');                     // le masque tombe : petit chat blanc
    await talk('sad', 'I kept you here| because I did not know| how to ask you to stay.', 2000);
    await talk('sweet', 'Go outside.| {gold:Live.}', 2200);
    await talk('sweet', '...Zephyr.| {pink:Thank you for coming back.}', 2500);
    hideBubble(); clearInterval(heart);
    for (let k = 1; k > 0.02; k -= 0.02) { cat.scale.setScalar(CAT_SCALE * k); cat.position.y = (1 - k) * 0.6; await sleep(60); }
    cat.visible = false; A.x = 999;
    theEnd('GOOD ENDING', 'The door is open. You are free.', '#ffe14d');
  }
  function theEnd(title, text, color) {
    clearInterval(heart);
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;inset:0;z-index:100000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;background:#000;color:#fff;font:26px VT323,"Courier New",monospace;text-align:center;padding:20px;opacity:0;transition:opacity 3s';
    const h = document.createElement('div'); h.textContent = title; h.style.cssText = 'font-size:52px;color:' + color;
    const t = document.createElement('div'); t.textContent = text;
    const b = document.createElement('button'); b.textContent = 'Play again';
    b.style.cssText = 'font:22px VT323,monospace;background:#000;color:#fff;border:3px solid #fff;padding:8px 20px;cursor:pointer';
    b.onclick = () => location.reload();
    ['keydown', 'pointerdown', 'mousedown', 'click'].forEach(n => el.addEventListener(n, ev => ev.stopPropagation()));
    el.append(h, t, b); document.body.appendChild(el);
    try { if (document.exitPointerLock) document.exitPointerLock(); } catch (err) {}
    requestAnimationFrame(() => requestAnimationFrame(() => { el.style.opacity = '1'; }));
  }
  // un seul coup : marteau, cutter (lame sortie) ou arme à feu, pendant la scène
  window.addEventListener('bt-attack', function (ev) {
    const d = ev.detail;
    if (!vulnerable || dead || !d || !d.origin || !d.dir) return;
    if (d.id !== 'hammer' && d.id !== 'cutter' && d.id !== 'pistol') return;
    if (d.id === 'cutter' && (d.damage || 0) < 6) return;
    const o = d.origin, v = d.dir, n = Math.hypot(v.x, v.y, v.z) || 1;
    const cx = A.x - o.x, cy = 0.45 - o.y, cz = A.z - o.z;
    const t = (cx * v.x + cy * v.y + cz * v.z) / n;
    if (t < 0 || t > (d.id === 'pistol' ? 30 : 2.6)) return;
    if (Math.sqrt(Math.max(0, cx * cx + cy * cy + cz * cz - t * t)) > 0.5) return;
    dead = true;
    goodEnding().catch(e => console.warn('[chat] fin', e));
  });
  function watchSecret(dt) {
    if (sceneOn || !S.met || introRunning || mode !== 'follow') return;
    if (!IL().hateDoorOpen || zoneAt(camera.position.x, camera.position.z) !== 'secret') { secretT = 0; return; }
    if ((secretT += dt) >= SECRET_DELAY) secretScene().catch(e => console.warn('[chat] scene', e));
  }

  let initDone = false, pollT = 0, nearT = 0, still = 0, lastPos = '', wet = 0, open = !!IL().hateDoorOpen, greeted = false;
  function liveMind(dt) {
    const near = canTalk(), pos = camera.position.x.toFixed(1) + '/' + camera.position.z.toFixed(1);
    still = pos === lastPos ? still + dt : 0; lastPos = pos;
    const quiet = tNow - lastBubbleAt;
    const calm = mode !== 'dream';                                    // dans le rêve, c'est le guide de dreamcore.js qui parle
    if (calm && near && still > 45 && quiet > 60) { still = 0; enqueue(() => say(line('idle')), true); }
    else if (calm && near && quiet > 180) enqueue(() => say(chatter('muse')), true);
    if (!DREAM_ONLY && S.met && !introRunning && !greeted) { greeted = true; if (M.visits > 1) api.say(greet()); }
    try { wet = floor6.bathroom.isSitting() ? wet + dt : 0; } catch (e) {}
    if (wet > 20) { wet = 0; api.say(line('shower')); }
    const now = !!IL().hateDoorOpen;
    if (now && !open) api.say(line('hate'));          // plus de chute quand la porte secrète s'ouvre
    open = now;
    watchSecret(dt);
    dream.update(); dreamTalk(dt); stepFall(dt);
    if (floorPos && !down && !rising && Date.now() - floorPos.t > 2500 && Math.hypot(camera.position.x - floorPos.x, camera.position.z - floorPos.z) < 0.9) {
      const it = inv(); if (it) { it.add('hammer', 1); api.takeFloorHammer(); M.stolen = false; save(); }
    }
    if (giveBack > 0 && (giveBack -= dt) <= 0) {
      const it = inv(); if (it) { it.add('hammer', 1); M.stolen = false; save(); api.say(line('takeBack')); } else giveBack = 1;
    }
  }

  return {
    mesh: cat, dream: dream, onBell: onBell, onKnock: onKnock, isMet: () => S.met,
    update: function (dt) {
      if (performance.now() - hallAt < 300) return;          // il est dans un autre monde
      if (hallScene) { hallScene = null; scene = ctx.scene; camera = ctx.camera; scene.add(cat); cat.rotation.x = cat.rotation.z = 0; mode = 'follow'; }
      dt = Math.min(dt || 0.016, 0.1); tNow += dt;
      if (!initDone) { initDone = true; outside.setLocked(!S.met); if (S.met && mode === 'rest') mode = 'follow'; }
      if (!S.met && !introRunning && camera.position.z > -12.4) legacyEnter();
      scanAt -= dt; if ((scanned === 0 && tNow > 1.5) || (scanned > 0 && scanned < 4 && scanAt <= 0 && spots.length < 6)) { scanAt = 4; try { scanSpots(); } catch (e) { console.warn('[chat] scan', e); } }
      pollT -= dt; if (pollT <= 0) { pollT = 0.5; if (S.met && !DREAM_ONLY) pollTasks(); }
      nearT -= dt; if (nearT <= 0) { nearT = 0.4; if (S.met && !busy && mode === 'follow') checkNear(); }
      if (mode === 'follow') followStep(dt);
      liveMind(dt);
      animate(dt);
      if (mode === 'dream') cat.position.y += A.h || 0;
      cat.updateMatrixWorld(true);
      placeBubble(dt);
    },
    getSaveState: () => ({ met: S.met, rung: S.rung, shown: S.shown, tasks: S.tasks.slice(), zephyr: S.zephyr, x: A.x, z: A.z }),
    applySaveState: function (st) {
      if (!st) return;
      S.met = !!st.met; S.rung = !!st.rung; S.shown = !!st.shown; S.zephyr = st.zephyr || 0;
      if (Array.isArray(st.tasks)) S.tasks = st.tasks.slice(0, 5).map(v => v ? 1 : 0);
      if (S.met) {
        mode = 'follow'; outside.setLocked(false);
        if (typeof st.x === 'number' && nav.freeAt(st.x, st.z)) { A.x = st.x; A.z = st.z; }
        else { A.x = camera.position.x; A.z = Math.max(-12, camera.position.z - 1.5); }
      }
    },
    markLegacy: legacyEnter
  };
}
