// places/dreamcore.js : trappe -> courte chute -> la pièce aux yeux et aux nuages -> fenêtre de ciel -> la colline -> porte noire -> parc -> galerie -> couloir vert -> métro envahi de feuilles -> chambre du rêve (dreambedroom.js, un dreamcore de plus : plus de « Wake up »).
// Le chat gardien tombe avec le joueur, puis le GUIDE dans chaque lieu (phrases variées dans GUIDE, plus de script fixe).
// Aucun écran noir, aucun retour au lit.
// Fin du rêve : la porte du métro s'ouvre VRAIMENT sur du blanc -> l'arbre (on touche le cœur gravé : il s'enfonce, rougit, tout fond en blanc)
//   -> le restaurant englouti (salle sans fin devant et derrière ; cliquer la porte de droite, elle s'ouvre sur du blanc) -> la forêt enneigée sans fin et la balançoire (s'asseoir 3 fois ; la 3e fois tout devient blanc) -> retour à la maison (le prochain dreamcore se branchera là).
import * as THREE from 'three';
import * as ASILE from './final_stage.js';   // le dernier dreamcore (l'asile) est chargé AVEC le jeu, pendant l'écran de chargement : plus d'import à la demande


const ROOM = { x: 50, z: 50, w: 6.8, d: 8.4, h: 3.6 };
const HILLFOV = 52;
const VIEW = { fov: 65, pitch: -0.28, roll: -0.085 };   // cadrage d'arrivée (image « O céu observa »)
// Le jeu limite le joueur à ±60 m (filet de sécurité de home.js) : la colline doit tenir dedans, à côté de la maison,
// qui est masquée le temps du dessin.
const HILL = { x: -36, z: 20 };
const EYE = 1.7, RAD = 0.35;
// Le parc (3e lieu) : la photo est projetée depuis le point d'arrivée (fov vertical 60°, horizon au milieu de l'image).
// x / z = zone où l'on peut marcher, en mètres autour du point d'arrivée (z négatif = vers le fond du parc).
const PARKCAM = { fov: 62, lift: 1.0, x: [-16, 16], z: [-46, 6] };
const T_TRAP = 0.9, T_FALL = 1.3, T_LAND = 0.9;
const PF = 250 / Math.tan(PARKCAM.fov * Math.PI / 360);   // focale utilisée par le guide du parc

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

// ═══ LA MUSIQUE : un morceau par lieu du dreamcore (null = silence). Chemins relatifs à index.html. ═══
// Clés : room (pièce aux yeux) | hill (prairie) | park (escalier dans la brume) | arc (le magasin japonais / la galerie) | hall (couloir vert) | metro.
// La chambre (dreambedroom.js) joue sa propre musique (audio/ilovetoile.mp3).
const MUSIC = {
  room: null,
  hill: "audio/violetdiamond.mp3",   // la pelouse avec la porte noire
  park: "audio/Kate Bush - Army Dreamers (Karaoke Version).mp3",   // le pont
  arc: "audio/Level ! But it's a Metal Remix [VIDEO].mp3",
  hall: "audio/Belanova - Rosa Pastel (Instrumental Karaoke Original) NUEVO.mp3",
  metro: "audio/Belanova - Rosa Pastel (Instrumental Karaoke Original) NUEVO.mp3",
  rest: "audio/Princess Chelsea - The Cigarette Duet Instrumental.mp3",   // le restaurant englouti (le tunnel)
  // l'asile (la chambre blanche, le labyrinthe : yandere) :
  apresTunnel: "audio/Eisblume Eisblumen Karaoke Instrumental.mp3",
  yandere: "audio/Jazmin Bean - Yandere (Almost Official Instrumental) REQUEST.mp3"
};
function createMusic() {
  const el = document.createElement('audio'); el.id = 'dreamcore-music'; el.loop = true; el.preload = 'auto'; document.body.appendChild(el);
  let want = null, playing = null, timer = 0;
  const vol = () => { try { const A = window.IllusionAudio; return A && A.getVolume ? A.getVolume() : 0.7; } catch (e) { return 0.7; } };
  const ramp = (to, ms, done) => {
    clearInterval(timer); const v0 = el.volume, t0 = performance.now();
    timer = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / ms); el.volume = Math.max(0, Math.min(1, v0 + (to - v0) * k)); if (k >= 1) { clearInterval(timer); if (done) done(); } }, 50);
  };
  function begin(file) {
    playing = file; el.src = encodeURI(file); el.currentTime = 0; el.volume = 0;
    const pr = el.play();
    if (pr && pr.catch) pr.catch(() => {   // le navigateur peut bloquer le son : on relance au premier geste
      const again = () => { ['pointerdown', 'keydown', 'touchstart'].forEach(n => removeEventListener(n, again, true)); if (want === file) el.play().catch(() => {}); };
      ['pointerdown', 'keydown', 'touchstart'].forEach(n => addEventListener(n, again, true));
    });
    try { if (window.IllusionAudio && window.IllusionAudio.applySettings) window.IllusionAudio.applySettings(); } catch (e) { /* tant pis */ }
    ramp(vol(), 2500);
  }
  return {
    play(file) {
      file = file || null; if (file === want) return; want = file;
      if (playing === null) { if (file) begin(file); return; }
      ramp(0, 900, () => { el.pause(); playing = null; if (want) begin(want); });   // le morceau d'avant s'éteint, puis le nouveau monte
    },
    stop() { want = null; playing = null; clearInterval(timer); el.pause(); }
  };
}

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
function speckle(g, w, h, n, light, dark) {
  for (let k = 0; k < n; k++) { g.fillStyle = Math.random() < 0.5 ? light : dark; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3); }
}


// ═══ LE GUIDE : ce que dit le chat selon l'endroit (anglais, effets {shake:} {wave:} {gold:} {blue:} {pink:}, | = pause) ═══
// Chaque liste tourne sans répéter une phrase tant qu'il en reste d'autres (fresh() du chat, mémorisé d'une partie à l'autre).
const GUIDE = {
  arcDoor: ['That sign says {gold:exit.}| The door with the latch.| Click it.', 'The latch.| Click it.| That is the way out.'],
  hallArrive: ['So green.| So quiet.| {blue:School is over forever.}', 'A hallway.| The light is at the end.| Walk.', 'The floor remembers the window.| Look down.'],
  hallDoor: ['A glass door.| I can smell {gold:leaves.}', 'It opens by itself.| Polite door.', 'Something grows on the other side.'],
  hallIdle: ['The other doors are asleep.| Leave them.', 'The window is waiting.| So am I.'],
  metroArrive: ['A train.| It stopped a very long time ago.', 'The {gold:butterflies} took every seat.', 'Mind the gap.| Mind the ferns.| Mind everything.'],
  metroIdle: ['No next station.| Only leaves.', 'Listen.| Wings.| {wave:Thousands of them.}', 'I could nap here for a hundred years.'],
  bedArrive: ['A bedroom.| Whose,| I wonder.', 'The train let us off somewhere warm.| {gold:Look up.}', 'Another dream.| Same rules.| There is no way out,| only forward.'],
  // chute avec le joueur
  fallStart: ['{shake:I told you!}| Oh no,| I am coming too!', '{shake:Not the hole!}| Not the hole!', '{shake:Hold on!}| I am right behind you!', 'Of course.| Of course you opened it.| {shake:Aaaa!}', 'The floor is leaving us!', '{wave:Mrrrooow!}| This is the part I hate.', 'I knew it.| I {shake:knew} it.', 'Do not let go of me!| Or I of you!'],
  fallMid: ['Remember,| cats land on their feet!| Usually!', 'Tail tucked.| Eyes closed.| {shake:Breathe!}', 'Down,| down,| down...| {blue:Do not look at the walls.}', 'If we hit the bottom,| I was never scared.', '{wave:Falling is just flying with bad planning.}', 'Stay close!| The dream catches the rest!', 'This hole is longer than the house!'],
  land: ['Ow.| Everyone alright?| ...Good.', '{shake:Ow.}| That goes on my list.', 'Four paws.| I told you.| Mostly.', 'We are down.| {blue:Breathe.}| It is only a dream.', 'That was a long way down.| Let me fix my tie.', 'Still in one piece.| Do not move yet.', '...I am fine.| I meant to land like that.'],
  windowGo: ['Wait!| I am coming!', 'Through the window?| Fine.| After you.', '{wave:Here we go...}', 'Brave.| Or foolish.| I will follow.', 'The sky is not glass.| Probably.| Go on.'],
  // la pièce aux yeux
  roomIntro: ['Welcome to {gold:dreamcore}.| Places you remember,| but never lived in.', 'Look around.| Slowly.| Nothing in here is in a hurry.', 'This room is built from a half-forgotten memory.| The wrong parts are the right parts.', 'Eyes in the bricks.| Do not stare back.| {shake:Too long.}', 'The way out is that crooked window.| The one full of sky.', 'I know this kind of place.| Stay with me,| and do not trust the corners.', 'You will get used to it.| Nobody gets used to the eyes.'],
  roomWindow: ['That window.| The sky inside it is the exit.', 'The window leads out.| Out is forward.| Dreams are like that.', 'Step through the glass.| It is not glass.| Probably.', 'Fresh air is through there.| I can smell grass.', 'The frame is crooked on purpose.| Walk straight in anyway.', 'The way out is right here.| Unless you want to stay with the eyes.'],
  roomTv: ['The TV is only snow.| Do not wait for a show.', 'Static.| The sound of nobody in particular.', 'It is on,| but nothing is playing.| Typical.', 'Old TVs keep something alive in the dark.| The glow.', 'Do not touch the cable.| I did once.| {shake:Never again.}', 'The static hums.| Hum with it.| It helps.', 'Snow on a screen is a sky,| seen from the inside.'],
  roomEyes: ['They blink when you blink.| Or just after.', 'Eyes in the wall.| Only paint.| Mostly.', '{shake:Do not stare back.}', 'They look kind,| in a tired way.', 'Keep walking.| They only follow what stops.', 'The room remembers being watched.', 'Blink first.| You win.'],
  roomBeam: ['A smiley painted on a beam.| It smiles at everyone equally.', 'The beam holds the room up.| The smile holds the beam up.', 'That smile is older than the room.', 'Do not lean on it.| It is not that strong.', 'Someone painted that in a hurry.| Or in a good mood.', 'A smile does not mean it is okay.| Remember that.'],
  roomRubble: ['Bricks and dust.| The room is slowly forgetting itself.', 'Mind your paws.| Rubble everywhere.', 'Broken pieces.| Every dream keeps a few.', 'Walk around the rubble.| I would rather not carry you.', 'Dust,| wires,| bricks.| A very tidy mess.', 'The mess gathers at the walls.| Like sleepers do.'],
  roomFrames: ['Crooked frames.| Nothing in them.| That is the picture.', 'The frames hang crooked so you tilt your head.| Smart room.', 'An empty frame is a memory somebody took.', 'Do not straighten them.| They like it like that.', 'Two frames,| zero photographs.| I counted.'],
  roomClouds: ['Clouds on the floor?| Mind where you step.', 'Clouds indoors.| That is how you know it is a dream.', 'Do not try to sit on them.', 'They drift when you are not looking.', 'Soft clouds,| hard floor.| Fair deal.'],
  roomCeiling: ['Beams on the ceiling.| Nothing hangs there.| Yet.', 'The ceiling is higher than it looks.', 'Stop looking up.| That is only where we fell from.', 'Somewhere up there is the hole.| Do not ask how we get back.'],
  roomIdle: ['The exit is the window.| The crooked one.', 'Take your time.| But the window is waiting.', 'Walk toward the sky window.| I will be there.', 'Dreamcore rooms never end.| This one does.| By the window.', 'You are standing still.| That is how the eyes find you.', 'Whenever you are ready.| The window is not going anywhere.', 'Look for the bright part.| That is the way out.'],
  // la prairie
  hillArrive: ['Oh.| {gold:Outside.}| Take a breath.', 'A meadow.| Nobody mowed it.| Nobody ever will.', 'Look at that sky.| It is a memory of a sky.', 'Dreamcore again.| Wider this time.', 'See the road?| Roads in dreams always go somewhere.', 'Grass,| wind,| nothing.| This is as quiet as dreams get.'],
  hillRoadHint: ['Follow the road.| I will walk ahead.', 'The dirt road leads to a door.| A black one.', 'Stay on the road.| The grass goes on forever.| The road does not.', 'This way.| Short legs,| but fast.', 'There is a door at the end of the road.| Do not ask what is behind it.', 'Keep walking.| I know the way.'],
  hillWalk: ['Nice walk.| The grass never gets tired of you.', 'You can walk as far as you like.| The world follows you.', '{wave:Hmm-hmm-hmm...}| Do not tell anyone I hum.', 'The ground moves under us.| Do not think about it.', 'The wind never changes.| The road does.', 'Two ruts and a strip of grass.| A good road.', 'No houses,| no people.| Just us and the clouds.', 'Dream meadows have no fences.| That is what makes them scary.', 'Listen.| That is the sound of nothing happening.'],
  hillOff: ['You wandered off the road.| Cats never do that.', 'The road is that way.| The grass leads nowhere.', 'There is nothing out here.| I checked.| For miles.', 'Come back to the road.| The door will not move.', 'Lost?| Follow me back to the dirt.'],
  hillDoor: ['There.| The black door.| Do you feel it looking at you?', 'That door stands alone.| Doors in dreams always do.', 'Black as a closed eye.| It leads to a park.', 'That door is the reason for the road.', 'Whatever is behind it,| you will remember.| Not always happily.', 'Walk through it.| I will be right behind you.| Honest.'],
  hillDoorNear: ['Do not knock.| Just walk in.', 'One step,| and the dream changes.| Ready?', 'I will go first.| No,| you go first.| No,| together.', 'The door is open,| in its own way.', 'Take a breath.| It is only a park.', 'Stand still a moment.| Then step through.'],
  hillIdle: ['The door is straight ahead,| along the road.', 'You can stand here forever.| The sky does not mind.', 'The black door is further than it looks.', 'We will not find the end by standing here.', 'Take your time,| but not all of it.', 'Look ahead.| Not at your feet.'],
  hillBack: ['That way is only grass.| The door is the other way.', 'You are walking away from the door.| I will wait.', 'Turn around.| The road goes the other way.', 'Back there is nothing.| And more nothing.'],
  hillLong: ['You have walked quite far.| This meadow never ends.| Be careful.', 'Dreams have no edges.| You can walk until your legs give up.', 'Still walking?| The door is where the road ends.', 'Distance means little here.| The door gets closer when you decide.'],
  hillSky: ['That cloud on the horizon is huge.| It watches over the door.', 'Clouds here are not weather.| They are memories of clouds.', 'Do not stare at the sun.| It is not even there.', 'The sky is the colour of a very old photo.', 'A cloud like that is rarer than a good nap.'],
  // le parc
  parkArrive: ['...You cannot leave.| That is what it says.', 'Stairs that go up,| and come back down here.', 'The sun has not moved.| It will not.', 'Fog,| stairs,| and a pink sky.| Stay close.'],
  parkSlide: ['The slide.| Walk to the ladder,| behind it.', 'Go on.| Climb it.| I will watch.', 'Slides go one way.| Like days.'],
  parkSign: ['The yellow sign.| Words wiped by weather.| Or by me.', 'Signs in dreams never say anything.| They just wait.', 'It looks like a warning.| I trust it.', 'Yellow means pay attention.| So.| Attention.'],
  parkRack: ['A bike rack.| Where did the bikes go?', 'That curved bar holds bikes.| Today it holds nothing.', 'Empty racks make me sad.| Do not tell anyone.', 'Even the bike rack is waiting for someone.'],
  parkPost: ['A stone post.| It marks something.| Maybe the end.', 'The stone is cold.| I would not lean on it.', 'Ancient or yesterday.| No one knows.', 'That post has seen everyone who ever left.'],
  parkWall: ['The low wall.| Sit on it,| if you can find the seat.', 'A wall at the edge of the park.| Past it:| nothing.', 'Concrete,| low,| patient.| Like me.', 'Walls like that are for sitting and thinking.'],
  parkHouses: ['Windows,| and not a single light.| Dreamcore.', 'Someone lives there,| I am sure.| In a different dream.'],
  parkSky: ['A pink sky.| It never gets darker.'],
  parkIdle: ['The sun is waiting.| So are we.', 'Climb it,| if you like.| I will watch.', 'The fog has no end.'],
  parkEdge: ['There is nothing past the fog.', 'You cannot leave.| Turn back.'],
  // partout
  dreamIdle: ['Dreamcore is just a feeling.| A place that is almost familiar.', 'A dream is a house your mind builds at night.', 'These places are real in one way.| They are remembered.', 'In dreamcore,| empty means someone just left.', 'Nothing here is old.| Nothing here is new.', 'If it feels like you have been here,| you have.| Once.'],
  pet: ['Hm.| Not now.| We are in a dream.', '{wave:Purrrr...}| Even dream cats purr.', 'You are warm here too.| Strange.', 'Careful.| Dream fur gets everywhere.', 'Behind the ear.| Not that one.| The other.', 'I am real.| Mostly.| Do not test it.', 'Pet me again and I will wake you up.']
};

const ARC_PHOTO = 'data:image/jpeg;base64,COUPE';
// ═══ LA GALERIE MARCHANDE : un vrai lieu en 3D (murs, boutique d'angle, colonne, plafond, lampe, collisions).
// Ses textures viennent de TA photo : vue depuis le point d'arrivée, l'image est exactement la photo ; en marchant,
// les murs, la boutique et le sol sont de vraies surfaces (parallaxe, collisions). Là où la photo ne voit rien (derrière
// toi, côtés), une texture tirée de la photo prend le relais. Deux portes noires (devant et derrière) bouclent le lieu.
// Repère « photo-mètres » : arrivée en (0,0), on regarde vers -z, l'appareil est à 1,45 m ; le tout est agrandi de ARC.s (œil à 1,7 m).
const ARC = { s: 1.7 / 1.45 };
const HALL = { x0: -1.9, x1: 2.2, z0: 2.4, z1: -16, h: 8, door: [-0.75, 0.95] };
const A_CAM = 1.45, A_F = 480 / Math.tan(31 * Math.PI / 180), A_PITCH = 0.037;
// contour de la galerie (sens libre) : mur de gauche, colonne, mur de fond oblique + porte noire, flanc de la boutique, biseau, devanture, mur de droite, retour
const A_HALL = [[-1.46, 3.4], [-0.91, -2.04], [-0.72, -2.89], [-1.5, -7.45], [-1.35, -8.5], [-1.22, -9.0], [0.02, -9.0], [0.04, -5.82],
  [0.39, -5.18], [1.55, -4.77], [1.75, -3.88], [1.95, -2.9], [2.1, -1.5], [2.1, 3.4]];
const A_DOOR = [[-1.22, -9.0], [0.02, -9.0]];            // le bout de la ruelle : ouvert sur la galerie suivante
const A_BACK = { z: 3.4, x0: 0.28, x1: 1.52 };        // passage derrière toi (même largeur que celui du fond)
const A_SIDE = [[1.55, -4.77], [1.75, -3.88]], A_SIDE_H = 1.85;   // la porte à loquet, à droite du rideau : la SORTIE
// boucle sans coupure : le passage du fond d'une galerie EST le passage arrière de la suivante (rotation LOOP.a)
const LOOP = (() => { const s = ARC.s, [p, q] = A_DOOR, dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz), out = [dz / l, -dx / l];
  return { a: Math.atan2(-out[0], -out[1]), D: [(p[0] + q[0]) / 2 * s, (p[1] + q[1]) / 2 * s], B: [(A_BACK.x0 + A_BACK.x1) / 2 * s, A_BACK.z * s],
    out, along: [dx / l, dz / l], half: l / 2 * s }; })();
// le couloir vert, placé derrière la porte à loquet : arrivée du couloir = SIDE.O, tourné de SIDE.a
const SIDE = (() => { const s = ARC.s, [p, q] = A_SIDE, dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz), out = [dz / l, -dx / l];
  const M = [(p[0] + q[0]) / 2 * s, (p[1] + q[1]) / 2 * s];
  return { a: Math.atan2(-out[0], -out[1]), M, out, along: [dx / l, dz / l], half: l / 2 * s, O: [M[0] + out[0] * HALL.z0, M[1] + out[1] * HALL.z0] }; })();
const rotY = (x, z, a) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];
const A_LAMP = [-0.21, 2.6, -3.12], A_COL = [-0.70, -2.93, 0.17];
const aCeil = z => z > -3.2 ? 2.9 : z > -6.2 ? 2.9 + (-3.2 - z) / 3 * 1.2 : 4.1;
const A_SHOP_H = 1.85, A_BAND_H = 2.45;                 // rideau métallique puis bandeau (sous le plafond bas)

// collisions + portes (coordonnées du jeu, c.-à-d. photo-mètres × s)
function arcadeStep(x, z, open) {
  const s = ARC.s, R = 0.32, P = A_HALL.map(([a, b]) => [a * s, b * s]), n = P.length;
  let area = 0; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const sg = area > 0 ? 1 : -1;
  const dseg = (px, pz, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz, t = clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / l2, 0, 1);
    const cx = a[0] + dx * t, cz = a[1] + dz * t; return [Math.hypot(px - cx, pz - cz), cx, cz, t]; };
  // passages de la boucle : on marche à travers, puis on est replacé à l'identique dans la galerie voisine (invisible)
  { const u = (x - LOOP.D[0]) * LOOP.along[0] + (z - LOOP.D[1]) * LOOP.along[1], v = (x - LOOP.D[0]) * LOOP.out[0] + (z - LOOP.D[1]) * LOOP.out[1];
    if (Math.abs(u) < LOOP.half - 0.15 && v > -0.45 && v < 1) { const w = clamp(u, -LOOP.half + 0.3, LOOP.half - 0.3);
      return { x: x + LOOP.along[0] * (w - u), z: z + LOOP.along[1] * (w - u), exit: v > 0.4 ? 1 : 0 }; } }
  { const u = x - LOOP.B[0], v = z - LOOP.B[1];
    if (Math.abs(u) < LOOP.half - 0.15 && v > -0.45 && v < 1) return { x: LOOP.B[0] + clamp(u, -LOOP.half + 0.3, LOOP.half - 0.3), z, exit: v > 0.4 ? 2 : 0 }; }
  if (open > 0.7) { const u = (x - SIDE.M[0]) * SIDE.along[0] + (z - SIDE.M[1]) * SIDE.along[1], v = (x - SIDE.M[0]) * SIDE.out[0] + (z - SIDE.M[1]) * SIDE.out[1];
    if (Math.abs(u) < SIDE.half && v > -0.45 && v < 1) { const w = clamp(u, -SIDE.half + 0.28, SIDE.half - 0.28);
      return { x: x + SIDE.along[0] * (w - u), z: z + SIDE.along[1] * (w - u), exit: v > 0.4 ? 3 : 0 }; } }
  { let inside = false;                                      // hors du contour (téléportation, saut) : on ramène au bord le plus proche
    for (let i = 0, j = n - 1; i < n; j = i++) if (((P[i][1] > z) !== (P[j][1] > z)) && (x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0])) inside = !inside;
    if (!inside) { let best = 1e9, bx = x, bz = z; for (let i = 0; i < n; i++) { const r = dseg(x, z, P[i], P[(i + 1) % n]); if (r[0] < best) { best = r[0]; bx = r[1]; bz = r[2]; } } x = bx; z = bz; } }
  for (let it = 0; it < 4; it++) {
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      const nx = -sg * dz / l, nz = sg * dx / l;            // normale vers l'intérieur
      const [d, cx, cz] = dseg(x, z, a, b), side = (x - a[0]) * nx + (z - a[1]) * nz;
      if (d < R) { if (side >= 0 && d > 1e-5) { x = cx + (x - cx) / d * R; z = cz + (z - cz) / d * R; } else { x = cx + nx * R; z = cz + nz * R; } }
    }
    const cx = A_COL[0] * s, cz = A_COL[1] * s, r = A_COL[2] * s + R, dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);   // la colonne
    if (d < r && d > 1e-5) { x = cx + dx / d * r; z = cz + dz / d * r; }
  }
  return { x, z, exit: 0 };
}

function createArcade() {
  const s = ARC.s, g = new THREE.Group(); g.visible = false;
  const root = new THREE.Group(); root.scale.setScalar(s); g.add(root);
  let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;

  // ── la photo (sans la lampe, qui devient un vrai objet) + des textures de secours découpées dans la photo ──
  const mkCv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const mkTex = (c, rx, ry) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = rx ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.wrapT = ry ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = 8; return t; };
  const pc = mkCv(720, 960), ptex = mkTex(pc, 0, 0);
  const cFloor = mkCv(256, 128), cWall = mkCv(256, 256), cCarpet = mkCv(128, 64), cCeil = mkCv(128, 128);
  const tFloor = mkTex(cFloor, 1, 1), tWall = mkTex(cWall, 1, 0), tCarpet = mkTex(cCarpet, 1, 1), tCeil = mkTex(cCeil, 1, 1);
  const grain = (c, w, h, n, a) => { for (let i = 0; i < n; i++) { c.fillStyle = rnd() < 0.5 ? 'rgba(220,230,150,' + a * rnd() + ')' : 'rgba(0,0,0,' + a * 1.3 * rnd() + ')'; c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); } };
  { const c = cCeil.getContext('2d'); c.fillStyle = '#7d8546'; c.fillRect(0, 0, 128, 128); grain(c, 128, 128, 900, 0.3); tCeil.needsUpdate = true; }
  const img = new Image();
  img.onload = () => {
    pc.getContext('2d').drawImage(img, 0, 0, 720, 960); ptex.needsUpdate = true;
    cFloor.getContext('2d').drawImage(img, 430, 835, 270, 120, 0, 0, 256, 128); tFloor.needsUpdate = true;
    const w = cWall.getContext('2d'); w.fillStyle = '#2a2e14'; w.fillRect(0, 0, 256, 256);
    w.drawImage(img, 446, 400, 150, 250, 0, 90, 256, 166);                 // rideau de la boutique : lames horizontales
    w.fillStyle = 'rgba(0,0,0,.35)'; w.fillRect(0, 90, 256, 166);
    w.drawImage(img, 640, 420, 60, 40, 0, 0, 256, 90); w.fillStyle = 'rgba(0,0,0,.55)'; w.fillRect(0, 0, 256, 90);   // haut du mur
    tWall.needsUpdate = true;
    cCarpet.getContext('2d').drawImage(img, 470, 300, 140, 38, 0, 0, 128, 64); tCarpet.needsUpdate = true;
  };
  img.src = ARC_PHOTO;

  const ps = Math.sin(A_PITCH), pco = Math.cos(A_PITCH), f1 = v => v.toFixed(5);
  const LAMPV = `vec3(${A_LAMP.map(f1).join(',')})`;
  const mk = (fb, fbRep, proj, tint) => {
    const m = new THREE.MeshBasicMaterial({ map: ptex, fog: false, toneMapped: false, side: THREE.DoubleSide });
    m.onBeforeCompile = sh => {
      sh.uniforms.fbMap = { value: fb };
      sh.vertexShader = 'varying vec3 vL; varying vec3 vNl; varying vec2 vFb;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vL = position; vNl = normal; vFb = uv;');
      sh.fragmentShader = 'varying vec3 vL; varying vec3 vNl; varying vec2 vFb; uniform sampler2D fbMap;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
        vec3 dd = vL - vec3(0.0, ${f1(A_CAM)}, 0.0);
        float dep = max(-dd.y * ${f1(ps)} - dd.z * ${f1(pco)}, 0.05);
        float yc = dd.y * ${f1(pco)} - dd.z * ${f1(ps)};
        vec2 q = vec2((360.0 + ${f1(A_F)} * dd.x / dep) / 720.0, 1.0 - (480.0 - ${f1(A_F)} * yc / dep) / 960.0);
        float vis = step(0.03, dot(normalize(vNl), normalize(vec3(0.0, ${f1(A_CAM)}, 0.0) - vL)));
        vec2 ed = min(q, 1.0 - q);
        float inside = ${proj ? '1.0' : '0.0'} * vis * smoothstep(0.0, 0.02, min(ed.x, ed.y)) * step(0.0, dep - 0.06);
        vec3 ph = texture2D(map, clamp(q, 0.002, 0.998)).rgb;
        float dl = distance(vL, ${LAMPV});
        float lf = 0.34 + 1.0 / (1.0 + dl * dl * 0.5);
        vec3 fb = texture2D(fbMap, vFb * vec2(${f1(fbRep[0])}, ${f1(fbRep[1])})).rgb * lf * vec3(${tint});
        diffuseColor.rgb *= mix(fb, ph, inside);`);
    };
    m.customProgramCacheKey = () => 'galerie3d-' + fbRep.join('x') + '-' + proj + '-' + tint; return m;
  };
  const MAT = {
    wall: mk(tWall, [1, 1], true, '1.0,1.0,1.0'), floor: mk(tFloor, [1, 1], true, '0.95,0.95,0.9'), ceil: mk(tCeil, [1, 1], true, '0.55,0.55,0.55'),
    carpet: mk(tCarpet, [1, 1], true, '1.0,1.0,1.0'), back: mk(tWall, [1, 1], false, '0.8,0.8,0.8')
  };
  const flat = (color, extra) => new THREE.MeshBasicMaterial(Object.assign({ color, fog: false, toneMapped: false, side: THREE.DoubleSide }, extra || {}));

  // ── constructeur de maillages : une liste de quads (a,b,c,d en [x,y,z]) + normale vers l'intérieur ──
  const meshes = new Map();
  const quad = (mat, a, b, c, d, n, uvs) => {
    let m = meshes.get(mat); if (!m) { m = { p: [], u: [], n: [] }; meshes.set(mat, m); }
    const U = uvs || [[0, 0], [1, 0], [1, 1], [0, 1]];
    [0, 1, 2, 0, 2, 3].forEach(i => { const v = [a, b, c, d][i]; m.p.push(v[0], v[1], v[2]); m.u.push(U[i][0], U[i][1]); m.n.push(n[0], n[1], n[2]); });
  };
  const area = A_HALL.reduce((t, a, i) => { const b = A_HALL[(i + 1) % A_HALL.length]; return t + a[0] * b[1] - b[0] * a[1]; }, 0), sg = area > 0 ? 1 : -1;
  const inN = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return [-sg * dz / l, 0, sg * dx / l]; };
  const zbreaks = [-3.2, -6.2];
  // bande de mur de a à b, de y0 à y1 (fonction de z), découpée aux cassures du plafond
  const strip = (mat, a, b, y0, y1, off, along0) => {
    const n = inN(a, b), len = Math.hypot(b[0] - a[0], b[1] - a[1]); let ts = [0, 1];
    zbreaks.forEach(zb => { const t = (zb - a[1]) / (b[1] - a[1]); if (isFinite(t) && t > 0.001 && t < 0.999) ts.push(t); }); ts.sort((p, q) => p - q);
    const at = (t, y) => [a[0] + (b[0] - a[0]) * t + n[0] * (off || 0), y, a[1] + (b[1] - a[1]) * t + n[2] * (off || 0)];
    for (let i = 0; i < ts.length - 1; i++) { const t0 = ts[i], t1 = ts[i + 1], z0 = a[1] + (b[1] - a[1]) * t0, z1 = a[1] + (b[1] - a[1]) * t1;
      const ya = typeof y1 === 'function' ? y1(z0) : y1, yb = typeof y1 === 'function' ? y1(z1) : y1;
      const u0 = ((along0 || 0) + len * t0) / 1.4, u1 = ((along0 || 0) + len * t1) / 1.4;
      quad(mat, at(t0, y0), at(t1, y0), at(t1, yb), at(t0, ya), n, [[u0, y0 / 2.75], [u1, y0 / 2.75], [u1, yb / 2.75], [u0, ya / 2.75]]); }
  };
  const flatPoly = (mat, poly, yfn, n, uvk) => {   // sol / plafond : bandes entre les cassures, puis triangulation
    const cuts = [10, ...zbreaks, -12];
    for (let k = 0; k < cuts.length - 1; k++) {
      const hi = cuts[k], lo = cuts[k + 1];
      let out = poly; const clip = (pts, keep) => { const r = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], ia = keep(a), ib = keep(b);
        if (ia) r.push(a); if (ia !== ib) { const t = (keep.z - a[1]) / (b[1] - a[1]); r.push([a[0] + (b[0] - a[0]) * t, keep.z]); } } return r; };
      const kHi = p => p[1] <= hi; kHi.z = hi; const kLo = p => p[1] >= lo; kLo.z = lo;
      out = clip(out, kHi); if (out.length < 3) continue; out = clip(out, kLo); if (out.length < 3) continue;
      const tri = THREE.ShapeUtils.triangulateShape(out.map(p => new THREE.Vector2(p[0], p[1])), []);
      tri.forEach(t => { const [a, b, c] = t.map(i => out[i]); const mm = (() => { let m = meshes.get(mat); if (!m) { m = { p: [], u: [], n: [] }; meshes.set(mat, m); } return m; })();
        [a, b, c].forEach(v => { mm.p.push(v[0], yfn(v[1]), v[1]); mm.u.push(v[0] / uvk[0], v[1] / uvk[1]); mm.n.push(n[0], n[1], n[2]); }); });
    }
  };
  const ceilPoly = [[-1.46, 3.4], [-0.91, -2.04], [-0.72, -2.89], [-1.5, -7.45], [-1.35, -8.5], [-1.22, -9.0], [0.02, -9.0], [1.75, -9.0], [1.75, -3.88], [1.95, -2.9], [2.1, -1.5], [2.1, 3.4]];
  flatPoly(MAT.floor, A_HALL, () => 0, [0, 1, 0], [1.4, 0.8]);
  flatPoly(MAT.ceil, ceilPoly, aCeil, [0, -1, 0], [1.6, 1.6]);

  // ── murs : arête par arête ──
  const N = A_HALL.length;
  for (let i = 0; i < N; i++) {
    const a = A_HALL[i], b = A_HALL[(i + 1) % N];
    if (i === 6) {                                                  // D → F : flanc de la boutique, toute hauteur
      strip(MAT.wall, a, b, 0, aCeil); continue; }
    if (i === 7 || i === 8) {                                       // biseau et devanture : rideau, puis bandeau en saillie
      strip(MAT.wall, a, b, 0, A_SHOP_H);
      strip(MAT.carpet, a, b, A_SHOP_H, A_BAND_H, 0);
      continue; }
    if (i === 9) {                                                  // la porte à loquet : ouverture, bandeau, haut du mur
      strip(MAT.wall, a, b, A_SIDE_H, A_SHOP_H + 0.001); strip(MAT.carpet, a, b, A_SHOP_H, A_BAND_H, 0); strip(MAT.wall, a, b, A_BAND_H, aCeil);
      continue; }
    if (i === 5) { strip(MAT.wall, a, b, 2.9, aCeil); continue; }   // passage du fond : ouvert sur la galerie suivante
    if (i === 13) {                                                 // derrière toi : ouvert sur la galerie précédente
      const x0 = A_BACK.x0, x1 = A_BACK.x1, z = A_BACK.z;
      strip(MAT.back, a, [x1, z], 0, aCeil); strip(MAT.back, [x0, z], b, 0, aCeil);
      continue; }
    strip(i >= 10 && i <= 12 ? MAT.wall : MAT.wall, a, b, 0, aCeil);
  }
  // la face beige au-dessus de la boutique, et sa fermeture à droite
  quad(MAT.wall, [0.04, A_BAND_H, -6.0], [1.75, A_BAND_H, -6.0], [1.75, 4.06, -6.0], [0.04, 4.06, -6.0], [0, 0, 1], [[0, 0.9], [1.2, 0.9], [1.2, 1.4], [0, 1.4]]);
  quad(MAT.wall, [1.75, A_BAND_H, -6.0], [1.75, A_BAND_H, -4.2], [1.75, 4.0, -4.2], [1.75, 4.06, -6.0], [-1, 0, 0]);

  // la colonne (vrai volume) et son retour
  { const [cx, cz, r] = A_COL, h = aCeil(cz);
    [[-r, -r, r, -r], [r, -r, r, r], [r, r, -r, r], [-r, r, -r, -r]].forEach(([x0, z0, x1, z1]) => {
      const nx = (z1 - z0) , nz = -(x1 - x0), l = Math.hypot(nx, nz);
      quad(MAT.wall, [cx + x0, 0, cz + z0], [cx + x1, 0, cz + z1], [cx + x1, h, cz + z1], [cx + x0, h, cz + z0], [nx / l, 0, nz / l], [[0, 0], [0.25, 0], [0.25, 1], [0, 1]]); }); }

  meshes.forEach((m, mat) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(m.p, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(m.u, 2)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(m.n, 3));
    const me = new THREE.Mesh(geo, mat); me.frustumCulled = false; root.add(me);
  });

  // ── la lampe : un vrai objet suspendu (la photo n'en garde que le reflet) ──
  const halo = (() => { const c = mkCv(64, 64), x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  { const dg = new THREE.SphereGeometry(0.19, 28, 12, 0, Math.PI * 2, 0, Math.PI * 0.62); dg.scale(1, 0.42, 1);
    const sh = new THREE.Mesh(dg, flat(0xffffff)); sh.position.set(A_LAMP[0], A_LAMP[1], A_LAMP[2]); sh.rotation.x = Math.PI; root.add(sh);
    const dome = new THREE.Mesh(new THREE.CircleGeometry(0.185, 28), flat(0xffffff)); dome.rotation.x = Math.PI / 2; dome.position.set(A_LAMP[0], A_LAMP[1] - 0.001, A_LAMP[2]); root.add(dome);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, aCeil(A_LAMP[2]) - A_LAMP[1], 6), flat(0x1b1f09)); cord.position.set(A_LAMP[0], (aCeil(A_LAMP[2]) + A_LAMP[1]) / 2, A_LAMP[2]); root.add(cord);
    [[1.5, 1.1, 0.6], [4.2, 3.0, 0.16]].forEach(([w, h, a]) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: 0xe6ffb4, transparent: true, opacity: a, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      sp.scale.set(w, h, 1); sp.position.set(A_LAMP[0], A_LAMP[1] + 0.08, A_LAMP[2]); root.add(sp); }); }

  // ── l'enseigne : 出口 (sortie en japonais), EXIT dessous, à la place de celle du magasin ──
  { const c = mkCv(512, 320), x = c.getContext('2d'); x.fillStyle = '#0d1208'; x.fillRect(0, 0, 512, 320); x.strokeStyle = '#d8f07a'; x.lineWidth = 10; x.strokeRect(12, 12, 488, 296);
    x.fillStyle = '#f0ffb8'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = 'bold 150px "Noto Sans JP","Hiragino Kaku Gothic ProN","Yu Gothic",Meiryo,sans-serif'; x.fillText('出口', 256, 112);
    x.font = 'bold 82px Arial,Helvetica,sans-serif'; x.fillText('EXIT  →', 256, 244);
    const dir = new THREE.Vector3((474 - 360) / A_F, 0, 0), yc = (480 - 366) / A_F;          // rayon vers l'ancienne enseigne (pixel de la photo)
    dir.y = yc * pco - ps; dir.z = -yc * ps - pco;
    const a = A_HALL[8], b = A_HALL[9], n = inN(a, b), eye = new THREE.Vector3(0, A_CAM, 0);
    const k = ((a[0] + n[0] * 0.09 - eye.x) * n[0] + (a[1] + n[2] * 0.09 - eye.z) * n[2]) / (dir.x * n[0] + dir.z * n[2]);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.41), flat(0xffffff, { map: mkTex(c, 0, 0) }));
    sign.position.copy(eye).addScaledVector(dir, k); sign.rotation.y = Math.atan2(n[0], n[2]); root.add(sign); }

  // ── la porte à loquet : son battant garde l'image de la photo, même quand il tourne ──
  const project = (X, Y, Z) => { const dy = Y - A_CAM, dep = Math.max(-dy * ps - Z * pco, 0.05), yc = dy * pco - Z * ps;
    return [(360 + A_F * X / dep) / 720, 1 - (480 - A_F * yc / dep) / 960]; };
  const [pa, pb] = A_SIDE, ex = pb[0] - pa[0], ez = pb[1] - pa[1], W = Math.hypot(ex, ez), sn = inN(pa, pb);
  const geo = new THREE.PlaneGeometry(W, A_SIDE_H, 12, 20), at = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < at.count; i++) { const t = 0.5 - at.getX(i) / W, y = at.getY(i) + A_SIDE_H / 2;
    const q = project(pa[0] + ex * t, y, pa[1] + ez * t); uv.setXY(i, q[0], q[1]); at.setXYZ(i, -(W / 2 - at.getX(i)), y, 0); }
  // charnière côté pb (vers toi), loquet côté pa (contre le rideau)
  const hinge = new THREE.Group(); hinge.name = 'porte'; hinge.position.set(pb[0], 0, pb[1]); root.add(hinge);
  const base = Math.atan2(sn[0], sn[2]); hinge.rotation.y = base;
  hinge.add(new THREE.Mesh(geo, flat(0xffffff, { map: ptex })));
  const metal = flat(0x8f9a48), hx = -W + 0.09;
  const knob = (w, h, d, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), metal); m.position.set(hx, y, z); hinge.add(m); };
  knob(0.05, 0.14, 0.015, 1.02, 0.01); knob(0.11, 0.025, 0.035, 1.05, 0.035);
  const hit = new THREE.Mesh(new THREE.PlaneGeometry(W, A_SIDE_H), flat(0xffffff)); hit.name = 'hit'; hit.visible = false;
  hit.position.set(-W / 2, A_SIDE_H / 2, 0.02); hinge.add(hit);
  g.userData = { hinge, base, hit };
  return g;
}

// ═══ LA SUITE : porte noire de la galerie -> LE COULOIR VERT -> porte vitrée -> LE MÉTRO ENVAHI DE FEUILLES ═══
// Deux lieux en vraie 3D, mètres réels, arrivée en (0,0), on regarde vers -z.
const METRO = { x0: -2.3, x1: 2.3, z0: 2.6, z1: -19, h: 3.15, door: [-0.6, 0.6] };
// Le métro est posé juste derrière la porte vitrée du couloir : mêmes coordonnées pour les deux (repère du couloir).
const HDM = (HALL.door[0] + HALL.door[1]) / 2, HMZ = HALL.z1 - METRO.z0 - 0.06;

function suiteKit(root) {
  let sd = 23; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const mat = (color, extra) => new THREE.MeshBasicMaterial(Object.assign({ color, fog: false, toneMapped: false, side: THREE.DoubleSide }, extra || {}));
  const add = (geo, m, x, y, z, parent) => { const o = new THREE.Mesh(geo, m); o.position.set(x || 0, y || 0, z || 0); (parent || root).add(o); return o; };
  const box = (w, h, d, m, x, y, z, parent) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, parent);
  const plane = (w, h, m, x, y, z, ry, rx, parent) => { const o = add(new THREE.PlaneGeometry(w, h), m, x, y, z, parent); o.rotation.order = 'YXZ'; o.rotation.set(rx || 0, ry || 0, 0); return o; };
  const grain = (g, w, h, n, a) => { for (let i = 0; i < n; i++) { g.fillStyle = (rnd() < 0.5 ? 'rgba(220,230,120,' : 'rgba(0,0,0,') + a * rnd() + ')'; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); } };
  return { rnd, tex, mat, add, box, plane, grain };
}

// ─── LE COULOIR VERT ───
function createHall(full) {   // full = le vrai couloir (métro visible derrière la vitre, couloir sans fin derrière toi) ; sinon, la version vue depuis la galerie
  const g = new THREE.Group(); g.visible = false;
  const room = new THREE.Group(); g.add(room);
  const endG = new THREE.Group(); endG.userData.end = true; room.add(endG);   // le fond : vitres, porte et battants
  const { rnd, tex, mat, box, plane, grain } = suiteKit(room);
  const { x0, x1, z0, z1, h } = HALL, len = z0 - z1, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0;

  // mur de droite : la lumière de la verrière le balaie en biais (u = 0 côté verrière)
  const right = tex(1536, 672, (c, w, hh) => {
    const P = (d, y) => [d / len * w, (1 - y / h) * hh];
    const poly = pts => { c.beginPath(); pts.forEach((p, i) => { const q = P(p[0], p[1]); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); c.closePath(); };
    c.fillStyle = '#242b03'; c.fillRect(0, 0, w, hh);
    const gr = c.createLinearGradient(0, 0, w * 0.75, 0); gr.addColorStop(0, '#a3b414'); gr.addColorStop(0.45, '#6d7a09'); gr.addColorStop(1, '#2e3703');
    c.save(); c.filter = 'blur(5px)'; poly([[-1, 0], [-1, 7.6], [6, 4.6], [11.5, 2.1], [13.5, 0]]); c.fillStyle = gr; c.fill(); c.clip();
    c.strokeStyle = 'rgba(12,16,0,.5)'; c.lineWidth = 11;
    for (let d = -5; d < 15; d += 1.45) { c.beginPath(); c.moveTo(...P(d, 7.8)); c.lineTo(...P(d + 5.2, 0)); c.stroke(); }
    c.restore();
    c.save(); c.filter = 'blur(9px)'; c.strokeStyle = 'rgba(150,165,20,.22)';
    [[9.5, 4.6, 22], [10.2, 4.3, 9], [11.4, 4.9, 34]].forEach(([d, y, lw]) => { c.lineWidth = lw; c.beginPath(); c.moveTo(...P(d, y)); c.lineTo(...P(d + 5, 8)); c.stroke(); });
    c.restore();
    c.fillStyle = 'rgba(8,11,0,.5)'; c.fillRect(0, P(0, 1.35)[1], w, hh);                        // soubassement
    c.fillStyle = '#121700'; c.fillRect(0, P(0, 1.42)[1], w, 7); c.fillRect(0, P(0, 0.14)[1], w, 20);
    grain(c, w, hh, 14000, 0.09);
  });
  plane(len, h, mat(0xffffff, { map: right }), x1, h / 2, cz, -Math.PI / 2);

  const dim = tex(512, 512, (c, w, hh) => { const gr = c.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#0c1000'); gr.addColorStop(1, '#343d04'); c.fillStyle = gr; c.fillRect(0, 0, w, hh);
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(0, hh * (1 - 1.4 / h), w, hh); grain(c, w, hh, 7000, 0.12); });
  plane(len, h, mat(0xffffff, { map: dim }), x0, h / 2, cz, Math.PI / 2);
  for (let z = -1.2; z > z1 + 1; z -= 2.7) {                                                     // pilastres et hautes niches à gauche
    box(0.16, h, 0.42, mat(0x1d2402), x0 + 0.08, h / 2, z);
    plane(0.04, h, mat(0x59670a), x0 + 0.17, h / 2, z - 0.19, Math.PI / 2);                      // arête éclairée
    plane(1.15, 4.6, mat(0x090c00), x0 + 0.012, 3.9, z - 1.35, Math.PI / 2);
  }
  plane(W, h, mat(0x0d1100), cx, h / 2, z0, Math.PI).userData.back = true;                     // mur derrière toi

  const ceil = tex(256, 1024, (c, w, hh) => { c.fillStyle = '#1c2203'; c.fillRect(0, 0, w, hh);
    c.strokeStyle = '#333b08'; c.lineWidth = 5; for (let y = 20; y < hh; y += 160) c.strokeRect(34, y, w - 68, 134);
    for (let y = 70; y < hh; y += 160) { c.fillStyle = '#050700'; c.fillRect(w / 2 - 30, y, 60, 30); c.fillStyle = '#4b5510'; for (let k = 0; k < 6; k++) c.fillRect(w / 2 - 25 + k * 9, y + 4, 3, 22); }
    grain(c, w, hh, 4000, 0.1); });
  plane(W, len, mat(0xffffff, { map: ceil }), cx, h, cz, 0, Math.PI / 2);

  // portes de bois peint dans le mur de droite
  const doorT = tex(256, 512, (c, w, hh) => { c.fillStyle = '#1b2202'; c.fillRect(0, 0, w, hh);
    c.strokeStyle = '#333d06'; c.lineWidth = 6; [[34, 36, 188, 190], [34, 260, 82, 220], [140, 260, 82, 220]].forEach(r => c.strokeRect(...r));
    c.fillStyle = '#030400'; c.fillRect(70, 86, 116, 92); grain(c, w, hh, 1500, 0.12); });
  [-3.6, -7.3, -13.4].forEach(z => {
    plane(1.15, 2.75, mat(0xffffff, { map: doorT }), x1 - 0.015, 1.375, z, -Math.PI / 2);
    box(0.14, 3.0, 0.18, mat(0x0b0f00), x1 - 0.06, 1.5, z + 0.67); box(0.14, 3.0, 0.18, mat(0x222a03), x1 - 0.06, 1.5, z - 0.67);
    box(0.16, 0.2, 1.52, mat(0x2b3404), x1 - 0.07, 3.02, z);
  });
  [[-10, 0.8], [-11.8, 0.55]].forEach(([z, w]) => { box(0.07, 1.25, w + 0.12, mat(0x0d1100), x1 - 0.035, 2.15, z); plane(w, 1.12, mat(0x87981c), x1 - 0.078, 2.15, z, -Math.PI / 2); });
  box(0.1, 0.07, len, mat(0x141a01), x1 - 0.05, 1.38, cz);

  // la verrière : grands carreaux jaune-vert, et la porte vitrée au milieu
  const glass = tex(512, 1024, (c, w, hh) => {
    const cols = 4, rows = 9, cw = w / cols, rh = hh / rows;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const l = 50 - j * 2.2 + rnd() * 5; c.fillStyle = 'hsl(' + (66 + rnd() * 4) + ',92%,' + l + '%)'; c.fillRect(i * cw, j * rh, cw + 1, rh + 1);
      puff(c, i * cw + rnd() * cw, j * rh + rnd() * rh, 30 + rnd() * 50, 0.2, rnd() < 0.5 ? '255,255,190' : '90,110,0');
    }
    c.fillStyle = '#141a02';
    for (let i = 0; i <= cols; i++) c.fillRect(i * cw - 5, 0, 10, hh);
    for (let j = 0; j <= rows; j++) c.fillRect(0, j * rh - 5, w, 10);
  });
  const [da, db] = HALL.door, dw = db - da, dm = (da + db) / 2, DH = 2.5;
  const pane = (a, b, ya, yb) => { const m = plane(b - a, yb - ya, mat(0xffffff, { map: glass }), (a + b) / 2, (ya + yb) / 2, z1, 0, 0, endG), uv = m.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (a - x0 + uv.getX(i) * (b - a)) / W, (ya + uv.getY(i) * (yb - ya)) / h); };
  pane(x0, da, 0, h); pane(db, x1, 0, h); pane(da, db, DH, h);
  const iron = mat(0x0c1001);
  box(dw + 0.2, 0.14, 0.14, iron, dm, DH + 0.05, z1, endG); box(0.1, DH, 0.14, iron, da - 0.03, DH / 2, z1, endG); box(0.1, DH, 0.14, iron, db + 0.03, DH / 2, z1, endG);
  // (vue depuis la galerie seulement) derrière la porte : on devine des feuilles. Dans le vrai couloir, c'est le vrai métro qu'on voit.
  const beyond = !full && tex(256, 384, (c, w, hh) => { const gr = c.createLinearGradient(0, 0, 0, hh); gr.addColorStop(0, '#f4ffc0'); gr.addColorStop(1, '#6f8a12'); c.fillStyle = gr; c.fillRect(0, 0, w, hh);
    for (let i = 0; i < 260; i++) { const y = hh - Math.pow(rnd(), 2) * hh * 0.7; c.fillStyle = 'rgba(' + (20 + rnd() * 40) + ',' + (50 + rnd() * 60) + ',8,' + (0.35 + rnd() * 0.4) + ')'; c.beginPath(); c.ellipse(rnd() * w, y, 5 + rnd() * 16, 3 + rnd() * 6, rnd() * 6, 0, 7); c.fill(); } });
  if (!full) plane(dw * 2.6, DH * 1.5, mat(0xffffff, { map: beyond }), dm, DH * 0.6, z1 - 1.8);
  const leaves = [-1, 1].map(s => {
    const piv = new THREE.Group(); piv.position.set(dm + s * dw / 2, 0, z1 + 0.02); endG.add(piv);
    const w = dw / 2, mx = -s * w / 2;
    plane(w, DH, mat(0xeaffb0, { transparent: true, opacity: 0.22, depthWrite: false }), mx, DH / 2, 0, 0, 0, piv);
    [[w, 0.08, mx, DH - 0.04], [w, 0.95, mx, 0.475], [w, 0.07, mx, 1.95], [0.07, DH, -s * 0.035, DH / 2], [0.07, DH, -s * (w - 0.035), DH / 2]].forEach(([bw, bh, px, py]) => box(bw, bh, 0.06, iron, px, py, 0, piv));
    box(0.04, 0.3, 0.1, mat(0x8d9c2a), -s * (w - 0.14), 1.2, 0.04, piv);
    return { piv, s };
  });

  // le reflet : la salle copiée à l'envers sous un sol sombre et brillant
  // derrière toi : le couloir ne finit jamais (des copies à la suite, et tout au fond le noir)
  const NB = full ? 3 : 0;
  if (full) {
    const dropBack = o => { const hit = []; o.traverse(c => { if (c.userData.back) hit.push(c); }); hit.forEach(c => c.parent.remove(c)); };
    const tpl = room.clone(true); tpl.remove(tpl.children.find(c => c.userData.end)); dropBack(tpl); dropBack(room);
    for (let k = 1; k <= NB; k++) { const c = tpl.clone(true); c.position.z = k * len; room.add(c); }
    plane(W, h, mat(0x050700), cx, h / 2, z0 + NB * len, Math.PI);
  }
  const mirror = room.clone(true); mirror.scale.y = -1; g.add(mirror);
  const mirrorEnd = mirror.children.find(c => c.userData.end);
  const floor = tex(512, 2048, (c, w, hh) => { c.fillStyle = 'rgba(6,9,0,.66)'; c.fillRect(0, 0, w, hh);
    c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 3; const tw = w / W * 0.6, th = hh / len * 0.6;
    for (let x = 0; x < w; x += tw) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, hh); c.stroke(); }
    for (let y = 0; y < hh; y += th) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    const s = c.createLinearGradient(0, 0, 0, hh); s.addColorStop(0, 'rgba(190,215,30,.3)'); s.addColorStop(0.5, 'rgba(90,110,0,0)'); c.fillStyle = s; c.fillRect(0, 0, w * 0.6, hh); });
  const f = new THREE.Mesh(new THREE.PlaneGeometry(W, len * (NB + 1)), mat(0xffffff, { map: floor, transparent: true, depthWrite: false }));
  floor.wrapT = THREE.RepeatWrapping; floor.repeat.set(1, NB + 1);
  f.rotation.x = -Math.PI / 2; f.position.set(cx, 0, cz + NB * len / 2); f.renderOrder = 2; g.add(f);

  let open = 0;
  const anim = (dt, x, z) => {   // les battants s'ouvrent quand on approche (aussi quand on est déjà dans le wagon)
    const near = z < z1 + 4.5 && x > da - 1 && x < db + 1;
    open = clamp(open + (near ? dt : -dt) / 1.1, 0, 1);
    const a = smooth(open) * 1.45;
    leaves.forEach(l => { l.piv.rotation.y = -l.s * a; }); mirrorEnd.children.forEach(m => { if (m.isGroup) m.rotation.y = -(m.position.x < dm ? -1 : 1) * a; });
  };
  return { group: g, anim, step(dt, x, z, back) {
    anim(dt, x, z);
    x = clamp(x, x0 + 0.5, x1 - 0.4);
    let wrapped = 0;
    if (full) { if (z > z0 + len) { z -= len; wrapped = 1; } z = Math.min(z, z0 + NB * len - 1); }   // regarder derrière soi : on peut reculer sans fin
    else z = Math.min(z, z0 - 0.35);
    const inDoor = x > da + 0.2 && x < db - 0.2 && open > 0.6;
    z = Math.max(z, inDoor ? z1 - 0.3 : z1 + 0.4);
    return { x, z, exit: z < z1 + 0.05 ? 1 : 0, wrapped };
  } };
}

// ─── LE MÉTRO ENVAHI DE FEUILLES ───
function createMetro() {
  const g = new THREE.Group(); g.visible = false;
  const { rnd, tex, mat, add, box, plane, grain } = suiteKit(g);
  const { x0, x1, z0, z1, h } = METRO, len = z0 - z1, cz = (z0 + z1) / 2, W = x1 - x0;
  const glowTex = tex(128, 128, c => puff(c, 64, 64, 64, 1));
  const glow = (color, opacity) => mat(color, { map: glowTex, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });

  // parois : tôle sale avec de vraies ouvertures de fenêtres (découpées dans la texture)
  const winZ = []; for (let z = -0.6; z > z1 + 1.5; z -= 2.5) winZ.push(z);
  const wallTex = side => tex(2048, 320, (c, w, hh) => {
    const gr = c.createLinearGradient(0, 0, 0, hh); gr.addColorStop(0, '#2b2d20'); gr.addColorStop(0.55, '#57573d'); gr.addColorStop(1, '#1d2112'); c.fillStyle = gr; c.fillRect(0, 0, w, hh);
    for (let i = 0; i < 260; i++) puff(c, rnd() * w, rnd() * hh, 8 + rnd() * 46, 0.28, rnd() < 0.55 ? '14,16,8' : '96,104,48');
    grain(c, w, hh, 9000, 0.14);
    winZ.forEach(z => { const d = side < 0 ? z0 - z : z - z1, px = d / len * w, pw = 1.35 / len * w, py = (1 - 2.3 / h) * hh, ph = 1.3 / h * hh;
      const round = (x, y, ww, hhh, r) => { c.beginPath(); c.roundRect(x, y, ww, hhh, r); };
      c.fillStyle = '#c9b56a'; round(px - pw / 2 - 7, py - 7, pw + 14, ph + 14, 26); c.fill();
      c.globalCompositeOperation = 'destination-out'; round(px - pw / 2, py, pw, ph, 20); c.fill(); c.globalCompositeOperation = 'source-over'; });
  });
  [[x0, Math.PI / 2, -1], [x1, -Math.PI / 2, 1]].forEach(([x, ry, side]) => {
    plane(len, h, mat(0xffffff, { map: wallTex(side), alphaTest: 0.5 }), x, h / 2, cz, ry);
    plane(len, h, mat(0xfff3bd), x + side * 0.35, h / 2, cz, ry);                                   // le jour, dehors
  });
  const ceil = tex(256, 1024, (c, w, hh) => { c.fillStyle = '#28291c'; c.fillRect(0, 0, w, hh);
    for (let i = 0; i < 200; i++) puff(c, rnd() * w, rnd() * hh, 6 + rnd() * 34, 0.35, rnd() < 0.6 ? '8,10,4' : '86,86,48'); grain(c, w, hh, 5000, 0.14); });
  plane(W, len, mat(0xffffff, { map: ceil }), 0, h, cz, 0, Math.PI / 2);
  plane(W, len, mat(0x0d1606), 0, 0, cz, 0, -Math.PI / 2);
  // bouts de wagon : porte au fond (sortie), deux petites fenêtres claires
  const endM = mat(0x3c3f2c);
  { const dl = HALL.door[0] - (HALL.door[0] + HALL.door[1]) / 2, dr = -dl, back = mat(0x20231a), DHm = 2.5;   // le bout du wagon est ouvert sur la porte vitrée du couloir
    plane(dl + W / 2, h, back, (dl - W / 2) / 2, h / 2, z0, Math.PI); plane(W / 2 - dr, h, back, (dr + W / 2) / 2, h / 2, z0, Math.PI); plane(dr - dl, h - DHm, back, 0, (h + DHm) / 2, z0, Math.PI); }
  // le bout du wagon : une VRAIE porte (battant sur charnière) ; derrière, rien que du blanc
  const DWd = 1.3, DHd = 2.35, hxd = DWd / 2;
  plane(W / 2 - hxd, h, endM, -(W / 2 + hxd) / 2, h / 2, z1); plane(W / 2 - hxd, h, endM, (W / 2 + hxd) / 2, h / 2, z1); plane(DWd, h - DHd, endM, 0, (h + DHd) / 2, z1);
  const frameM = mat(0x1b1d13);
  box(0.1, DHd + 0.1, 0.34, frameM, -hxd - 0.04, DHd / 2, z1 + 0.1); box(0.1, DHd + 0.1, 0.34, frameM, hxd + 0.04, DHd / 2, z1 + 0.1); box(DWd + 0.2, 0.1, 0.34, frameM, 0, DHd + 0.04, z1 + 0.1);
  add(new THREE.BoxGeometry(2.4, 3.0, 3.4), mat(0xffffff, { side: THREE.BackSide }), 0, 1.5, z1 - 1.7);          // la pièce blanche
  const spill = add(new THREE.PlaneGeometry(1.5, 3.4), mat(0xffffff, { map: tex(128, 256, (c, w, hh) => { for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const u = Math.abs(x / (w - 1) * 2 - 1), v = y / (hh - 1); c.fillStyle = 'rgba(255,255,255,' + (Math.pow(1 - v, 1.5) * Math.pow(1 - u, 1.3)).toFixed(3) + ')'; c.fillRect(x, y, 1, 1); } }), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 0.03, z1 + 1.75);
  spill.rotation.x = -Math.PI / 2;                                                                               // la lumière qui coule sur le sol
  const door = new THREE.Group(); door.position.set(-hxd, 0, z1 + 0.05); g.add(door);
  box(DWd, DHd, 0.08, mat(0x25281b), hxd, DHd / 2, 0, door);
  box(0.66, 0.86, 0.04, mat(0xc9b56a), hxd, 1.72, 0.06, door); plane(0.54, 0.74, mat(0xfff7cc), hxd, 1.72, 0.09, 0, 0, door);
  box(0.05, 0.3, 0.05, mat(0xb9ad6a), DWd - 0.12, 1.05, 0.07, door);
  [-1.35, 1.35].forEach(x => { box(0.66, 0.86, 0.04, mat(0xc9b56a), x, 1.72, z1 + 0.11); plane(0.54, 0.74, mat(0xfff7cc), x, 1.72, z1 + 0.14); });
  let openK = 0, asked = false;

  // barres, poignées, gaines
  const steel = mat(0x8d947a), dark = mat(0x14160e);
  const bar = (a, b, r, m) => { const va = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(va), o = add(new THREE.CylinderGeometry(r, r, d.length(), 8), m || steel);
    o.position.copy(va).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); };
  const poles = [];
  for (let z = -2.4, i = 0; z > z1 + 2; z -= 3.1, i++) { const x = i % 2 ? 0.75 : -0.8; bar([x, 0, z], [x, h, z], 0.032); bar([x + 0.012, 0, z], [x + 0.012, h, z], 0.01, mat(0xf2e7a8)); poles.push([x, z]); }
  [-1.25, 1.25].forEach(x => { bar([x, 2.55, z0 - 0.2], [x, 2.55, z1 + 0.2], 0.028); for (let z = 0; z > z1; z -= 2.5) bar([x, 2.55, z], [x, h, z], 0.02); });
  [-0.55, 0.7].forEach(x => bar([x, h - 0.14, z0], [x, h - 0.14, z1], 0.11, dark));
  for (let z = -3; z > z1; z -= 6) box(0.7, 0.04, 0.34, dark, 0.05, h - 0.03, z);

  // ── le feuillage (instancié : des milliers de feuilles) ──
  const leafGeo = (() => { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.42, 0.3, 0, 1); s.quadraticCurveTo(-0.42, 0.3, 0, 0);
    const geo = new THREE.ShapeGeometry(s, 7), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(p.getX(i)) * 0.5 - p.getY(i) * p.getY(i) * 0.3);
    const col = []; for (let i = 0; i < p.count; i++) { const l = Math.abs(p.getX(i)) < 0.02 ? 1 : 0.7 + 0.2 * p.getY(i); col.push(l, l, l); } geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return geo; })();
  const list = [], tmp = new THREE.Object3D(), col = new THREE.Color();
  const sunny = (x, y, z) => { let s = 0; winZ.forEach(wz => { const d = Math.abs(z - (wz - 0.6)); if (d < 1.1) s = Math.max(s, 1 - d / 1.1); }); return s * clamp(y * 1.6 + 0.15, 0, 1); };
  const leaf = (x, y, z, size, rx, ry, rz) => { tmp.position.set(x, y, z); tmp.rotation.set(rx, ry, rz); tmp.scale.setScalar(size); tmp.updateMatrix();
    const s = sunny(x, y, z) * (0.4 + rnd() * 0.6), deep = clamp(y / 1.1, 0, 1);
    col.setHSL(0.27 - s * 0.11 + rnd() * 0.04, 0.55 + s * 0.3, 0.045 + deep * 0.07 + s * 0.36 + rnd() * 0.04, THREE.SRGBColorSpace);
    list.push([tmp.matrix.clone(), col.clone()]); };
  // tapis de grandes feuilles ; plus bas au milieu pour laisser un sentier
  for (let i = 0; i < 1900; i++) { const x = x0 + rnd() * W, z = z1 + rnd() * len, side = clamp(Math.abs(x) / 2, 0, 1), top = 0.04 + side * side * 0.6;
    const bx = x, by = rnd() * top, yaw = rnd() * 6.28;
    for (let k = 0; k < 4; k++) leaf(bx, by, z, 0.09 + rnd() * (0.1 + side * 0.2), -0.9 - rnd() * 0.6, yaw + k * 1.6 + rnd(), 0); }
  // fougères et palmes le long des parois
  const e = new THREE.Euler(), q = new THREE.Quaternion(), up = new THREE.Vector3();
  for (let i = 0; i < 80; i++) { const side = i % 2 ? 1 : -1, x = side * (1.55 + rnd() * 0.65), z = z1 + 0.5 + rnd() * (len - 2), base = 0.35 + rnd() * 0.5;
    for (let f = 0; f < 7; f++) { const yaw = f / 7 * 6.28 + rnd(), L = 0.6 + rnd() * 0.7;
      for (let k = 1; k < 14; k++) { const t = k / 14, px = x + Math.sin(yaw) * L * t, pz = z + Math.cos(yaw) * L * t, py = base + Math.sin(t * 2.4) * L * 0.55;
        if (Math.abs(px) > 2.25) continue;
        [-1, 1].forEach(s => leaf(px, py, pz, 0.3 * (1 - t * 0.65), 1.45 + t * 0.4, yaw + s * 1.05, 0)); } } }
  // lierre : autour des fenêtres et au plafond
  winZ.forEach((wz, i) => [-1, 1].forEach(side => { if (rnd() < 0.3) return;
    for (let v = 0; v < 5; v++) { let z = wz + (rnd() - 0.5) * 1.8, y = 2.55 + rnd() * 0.5; const n = 14 + rnd() * 34;
      for (let k = 0; k < n; k++) { y -= 0.045; z += (rnd() - 0.5) * 0.11; if (y < 0.3) break;
        leaf(side * (2.27 - rnd() * 0.09), y, z, 0.08 + rnd() * 0.08, rnd() - 0.5, -side * Math.PI / 2 + (rnd() - 0.5), 3.14 + (rnd() - 0.5) * 2); } } }));
  for (let c = 0; c < 46; c++) { const x = (rnd() - 0.5) * W, z = z1 + rnd() * len;
    for (let k = 0; k < 45; k++) leaf(x + (rnd() - 0.5) * 0.9, h - 0.04 - rnd() * rnd() * 0.3, z + (rnd() - 0.5) * 0.9, 0.08 + rnd() * 0.09, Math.PI / 2 + (rnd() - 0.5), 0, rnd() * 6.28); }
  const inst = new THREE.InstancedMesh(leafGeo, mat(0xffffff, { vertexColors: true }), list.length);
  list.forEach(([m, c], i) => { inst.setMatrixAt(i, m); inst.setColorAt(i, c); }); inst.frustumCulled = false; g.add(inst);

  // ── rayons de soleil, halos, poussière dorée ──
  const rayT = tex(64, 256, (c, w, hh) => { const a = c.createLinearGradient(0, 0, w, 0); a.addColorStop(0, 'rgba(255,255,255,0)'); a.addColorStop(0.5, 'rgba(255,255,255,1)'); a.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = a; c.fillRect(0, 0, w, hh);
    c.globalCompositeOperation = 'destination-in'; const b = c.createLinearGradient(0, 0, 0, hh); b.addColorStop(0, 'rgba(0,0,0,1)'); b.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = b; c.fillRect(0, 0, w, hh); });
  winZ.forEach(wz => {
    plane(2.3, 2.1, glow(0xffe9a0, 0.3), x0 + 0.08, 1.65, wz, Math.PI / 2);
    plane(2.3, 2.1, glow(0xffe9a0, 0.18), x1 - 0.08, 1.65, wz, -Math.PI / 2);
    for (let k = 0; k < 2; k++) { const r = add(new THREE.PlaneGeometry(0.34 + rnd() * 0.5, 3.4), mat(0xffdf85, { map: rayT, transparent: true, opacity: 0.24 + rnd() * 0.12, blending: THREE.AdditiveBlending, depthWrite: false }), x0 + 1.35, 1.1, wz - 0.35 + k * 0.6); r.rotation.z = 0.85 + rnd() * 0.12; }
  });
  // brume dorée : des voiles de lumière de plus en plus loin
  for (let z = -4; z > z1; z -= 3) plane(W, 2.6, glow(0xd8c878, 0.11), 0, 1.45, z, 0);
  const N = 900, dp = new Float32Array(N * 3); for (let i = 0; i < N; i++) { dp[i * 3] = x0 + rnd() * W; dp[i * 3 + 1] = rnd() * h; dp[i * 3 + 2] = z1 + rnd() * len; }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dg, new THREE.PointsMaterial({ map: glowTex, color: 0xffeaa0, size: 0.035, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false })); g.add(dust);

  // ── les papillons ──
  const wingT = tex(128, 128, c => { c.beginPath(); c.moveTo(4, 64); c.bezierCurveTo(30, -6, 128, 0, 118, 40); c.bezierCurveTo(112, 62, 70, 66, 50, 68); c.bezierCurveTo(100, 76, 104, 122, 70, 122); c.bezierCurveTo(36, 120, 14, 90, 4, 64);
    c.fillStyle = '#f29a12'; c.fill(); c.lineWidth = 9; c.strokeStyle = '#2a1602'; c.stroke(); c.lineWidth = 3; [[112, 24], [112, 46], [86, 110], [48, 108]].forEach(([x, y]) => { c.beginPath(); c.moveTo(6, 64); c.lineTo(x, y); c.stroke(); }); });
  const wm = mat(0xffffff, { map: wingT, alphaTest: 0.4 });
  const flies = Array.from({ length: 34 }, () => {
    const b = new THREE.Group(), s = 0.07 + rnd() * 0.06; g.add(b);
    const wings = [-1, 1].map(k => { const p = new THREE.Group(), geo = new THREE.PlaneGeometry(s, s); geo.rotateX(-Math.PI / 2); geo.translate(s / 2, 0, 0); const m = new THREE.Mesh(geo, wm); p.add(m); p.scale.x = k; b.add(p); return p; });
    return { b, wings, x: (rnd() - 0.5) * 3, y: 0.7 + rnd() * 1.7, z: -1.5 - rnd() * (len - 5), ph: rnd() * 9, sp: 0.25 + rnd() * 0.5 };
  });

  let t = 0;
  return { group: g, step(dt, x, z, doorway) {
    t += dt;
    flies.forEach(f => { const a = t * f.sp + f.ph, px = f.x + Math.sin(a) * 0.7 + Math.sin(a * 2.3) * 0.2, pz = f.z + Math.cos(a * 0.8) * 0.9;
      f.b.rotation.y = Math.atan2(px - f.b.position.x, pz - f.b.position.z); f.b.position.set(px, f.y + Math.sin(a * 3.1) * 0.18, pz);
      const flap = Math.sin(t * 13 + f.ph * 3) * 0.95; f.wings[0].rotation.z = -flap; f.wings[1].rotation.z = flap; });
    dust.position.y = Math.sin(t * 0.25) * 0.12; dust.position.x = Math.sin(t * 0.17) * 0.1;
    // la porte du fond s'ouvre toute seule quand on approche (et reste ouverte) : du blanc derrière
    if (!asked && z < z1 + 5.8 && Math.abs(x) < 2.1) asked = true;
    if (asked && openK < 1) openK = Math.min(1, openK + dt / 1.15);
    const ok = smooth(openK); door.rotation.y = -ok * 1.75; spill.material.opacity = ok * 0.9;
    x = clamp(x, -1.65, 1.65);
    const through = openK > 0.9 && Math.abs(x) < 0.5;
    z = clamp(z, through ? z1 - 1.5 : z1 + 0.45, z0 + (doorway ? 0.7 : -0.4));
    if (z < z1 + 0.45) x = clamp(x, -0.5, 0.5);
    poles.forEach(([px, pz]) => { const dx = x - px, dz = z - pz, d = Math.hypot(dx, dz); if (d < 0.35 && d > 1e-4) { x = px + dx / d * 0.35; z = pz + dz / d * 0.35; } });
    return { x, z, exit: z < z1 - 0.3 ? 1 : 0, white: openK > 0.9 ? clamp((z1 + 0.9 - z) / 1.1, 0, 1) : 0 };
  },
  reset() { asked = false; openK = 0; door.rotation.y = 0; spill.material.opacity = 0; } };
}

// ═══ LE LIEU derrière la porte noire (« you can't leave ») : le grand escalier dans la brume
function createPark({ park, eye, lift, setView, getYaw, getPitch, onBed }) {
  const uLift = { value: lift }, uOff = { value: new THREE.Vector2(HILL.x, HILL.z) }, deco = [], T = 120, blocks = [], V = (...p) => new THREE.Vector3(...p);
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // même ciel pour le fond et pour la brume : tout se fond sans couture
  const SKY = `vec3 lin(float r,float g,float b){ return pow(vec3(r,g,b)/255.0, vec3(2.2)); }
    float hs(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float ns(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x), mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x), f.y); }
    float fbm(vec2 p){ return 0.5*ns(p)+0.25*ns(p*2.03)+0.15*ns(p*4.1)+0.1*ns(p*8.3); }
    vec3 sky(vec3 d){
      float y = max(d.y, 0.0);
      vec3 c = mix(lin(122.,129.,149.), lin(138.,149.,177.), smoothstep(0.0,0.16,y));
      c = mix(c, lin(147.,162.,194.), smoothstep(0.16,0.42,y));
      c = mix(c, lin(139.,157.,193.), smoothstep(0.42,1.0,y));
      vec2 q = vec2(d.x / 0.36, (y - 0.25) / (y > 0.25 ? 0.17 : 0.15));
      float m = exp(-pow(dot(q,q), 1.5)) * smoothstep(0.1,-0.6,d.z);
      c = mix(c, mix(lin(146.,134.,166.), lin(214.,166.,204.), smoothstep(0.05,0.24,y)), m);
      c *= 1.0 + (fbm(vec2(d.x*3.0 + d.z*1.7, y*8.0)) - 0.5) * 0.07;
      return c; }`;
  const mat = (color, map, isSky) => { const m = new THREE.MeshBasicMaterial({ color, map: map || null, fog: false, toneMapped: false, side: THREE.DoubleSide });
    m.onBeforeCompile = s => { s.uniforms.uLift = uLift; s.uniforms.uOff = uOff;
      s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vec4 w4 = vec4(transformed,1.0);\n #ifdef USE_INSTANCING\n w4 = instanceMatrix * w4;\n #endif\n vW = (modelMatrix * w4).xyz;');
      s.fragmentShader = 'uniform float uLift;\nuniform vec2 uOff;\nvarying vec3 vW;\n' + SKY + '\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n vec3 dir = normalize(vW - cameraPosition);\n' + (isSky === true
        ? ' diffuseColor.rgb = sky(dir);\n diffuseColor.rgb *= 1.0 + (hs(gl_FragCoord.xy) - 0.5) * 0.04;'
        : (isSky === 'sol' ? ' float g1 = fbm((vW.xz-uOff)*1.7), g2 = fbm((vW.xz-uOff)*14.0);\n diffuseColor.rgb *= 0.55 + 0.6*g1 + 0.35*g2;\n float wet = smoothstep(0.54,0.68,fbm((vW.xz-uOff)*0.28+7.0));\n diffuseColor.rgb = mix(diffuseColor.rgb, sky(vec3(dir.x,-dir.y,dir.z))*0.75, wet*(0.1+0.5*pow(1.0-abs(dir.y),3.0)));\n' : '') + ' diffuseColor.rgb = mix(diffuseColor.rgb, sky(vec3(dir.x, max(dir.y,0.0), dir.z)), smoothstep(30.0, 90.0, distance(vW, cameraPosition)) * 0.85);') + '\n diffuseColor.rgb = pow(diffuseColor.rgb, vec3(uLift));'); };
    m.customProgramCacheKey = () => isSky === 'sol' ? 'esc-sol' : (isSky ? 'esc-ciel' : 'esc'); return m; };
  const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const dirt = (g, w, h, n) => { for (let i = 0; i < n; i++) { g.fillStyle = 'rgba(' + (rnd() < 0.5 ? '255,255,255,' : '25,22,20,') + rnd() * 0.22 + ')'; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 3); }
    for (let i = 0; i < n / 150; i++) puff(g, rnd() * w, rnd() * h, 6 + rnd() * 30, 0.18, '45,42,40'); };
  const grain = tex(256, 256, (g, w, h) => { g.fillStyle = '#f0f0f0'; g.fillRect(0, 0, w, h); dirt(g, w, h, 5000); });
  const M = c => mat(c, grain);
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x || 0, y || 0, z || 0); park.add(o); return o; };
  const bar = (a, b, r, m) => { const d = b.clone().sub(a), o = add(new THREE.CylinderGeometry(r, r, d.length(), 7), m); o.position.copy(a).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); };

  const dome = add(new THREE.SphereGeometry(180, 48, 32), mat(0xffffff, null, true));
  // sol : terre humide et dalles roses cassées (x de -20 à 20, z de 8 à -52)
  const slabs = add(new THREE.PlaneGeometry(40, 60), mat(0xffffff, tex(1024, 1536, (g, w, h) => {
    const P = (x, z) => [(x + 20) * w / 40, (z + 52) * h / 60];
    
    for (let z = 7; z > -36; z -= 0.8) { const cx = Math.sin(z * 0.23) * 1.3 + (z < -10 ? (z + 10) * -0.03 : 0), half = 0.8 + rnd() * 0.8;
      for (let x = cx - half; x < cx + half; x += 0.85) { if (rnd() < 0.16) continue; const x0 = x + rnd() * 0.1, z0 = z + rnd() * 0.1;
        const pts = [[0, 0], [0.4, -0.04], [0.8, 0.02], [0.78, 0.74], [0.35, 0.78], [0.02, 0.72]].map(([a, b]) => P(x0 + a + (rnd() - 0.5) * 0.16, z0 + b + (rnd() - 0.5) * 0.16));
        g.beginPath(); pts.forEach(([u, v], k) => k ? g.lineTo(u, v) : g.moveTo(u, v)); g.closePath();
        g.fillStyle = 'rgba(' + (140 + rnd() * 22 | 0) + ',' + (100 + rnd() * 10 | 0) + ',' + (112 + rnd() * 10 | 0) + ',' + (0.6 + rnd() * 0.35) + ')'; g.fill();
        g.strokeStyle = 'rgba(40,34,36,.5)'; g.lineWidth = 2; g.stroke(); } }
    
  }), 'sol'), 0, 0.02, -22);
  slabs.rotation.x = -Math.PI / 2; Object.assign(slabs.material, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const far = add(new THREE.PlaneGeometry(400, 400), mat(0x6a6663, null, 'sol'), 0, 0, 0); far.rotation.x = -Math.PI / 2;

  // le grand escalier en boucle : monte à gauche, passe au-dessus, redescend derrière à droite
  const curve = new THREE.CatmullRomCurve3([V(-2.3, 0, -15), V(-3.4, 0.9, -18), V(-5.6, 3.2, -21), V(-6.4, 5.8, -23), V(-4.8, 8.6, -24.5), V(-1.6, 10.3, -25), V(1.8, 11, -25.5), V(5, 10.8, -26),
    V(7.8, 9.2, -28), V(8.6, 6.4, -31), V(7.6, 3.6, -34), V(5.6, 1.4, -36), V(4, 0, -37.5)]);
  const N = 190, path = curve.getSpacedPoints(N), W = 1.35;
  const red = M(0x925a62), red2 = M(0x70434b), stone = M(0x7b8381), rail = M(0xbdbcae);
  const sides = [[], []], posts = [];
  const open = v => v.x > 5 && v.x < 9 && v.y > 10 && v.z > -26.7 && v.z < -24.3;
  path.forEach((p, i) => {
    const q = path[Math.min(N, i + 1)], o = path[Math.max(0, i - 1)], yaw = Math.atan2(q.x - o.x, q.z - o.z), len = Math.hypot(q.x - o.x, q.z - o.z) / 2 + 0.08;
    const step = (w, h, y, m) => { add(new THREE.BoxGeometry(w, h, len), m, p.x, p.y + y, p.z).rotation.y = yaw; };
    step(W * 2, 0.16, -0.06, i % 2 ? red : red2); step(W * 2 + 0.3, 0.42, -0.36, stone);
    [-1, 1].forEach((k, j) => { const s = V(p.x + Math.cos(yaw) * k * W, p.y, p.z - Math.sin(yaw) * k * W); sides[j].push(s.clone().setY(s.y + 1.05)); if (i % 2 === 0 && !open(s)) posts.push(s); });
    if (p.y > 1.2 && p.y < 2.3) blocks.push([p.x, p.z, W * 0.8]);
  });
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.055, 1.05, 0.055), rail, posts.length), mx = new THREE.Matrix4();
  posts.forEach((s, i) => inst.setMatrixAt(i, mx.makeTranslation(s.x, s.y + 0.52, s.z))); inst.frustumCulled = false; park.add(inst);
  sides.forEach(a => { let run = []; a.concat([null]).forEach(v => { if (v && !open(v)) run.push(v); else { if (run.length > 1) add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(run), run.length * 2, 0.065, 6), rail); run = []; } }); });
  // pilier et passerelle qui part vers la droite
  add(new THREE.CylinderGeometry(0.75, 0.8, 10.2, 20), M(0x93a79d), 7, 5.1, -25); blocks.push([7, -25, 0.85]);
  const END = 22;   // le pont s'arrête net : c'est la sortie
  add(new THREE.BoxGeometry(END - 5, 0.9, 2.4), stone, (END + 5) / 2, 10.25, -25.6);
  [[6, -24.45], [8.6, -26.75]].forEach(([x0, z]) => { for (let x = x0; x < END - 0.6; x += 0.35) bar(V(x, 10.7, z), V(x, 11.75, z), 0.028, rail);
    bar(V(x0, 11.75, z), V(END - 0.6, 11.75, z), 0.065, rail); });
  for (let k = 0; k < 14; k++) add(new THREE.IcosahedronGeometry(0.12 + rnd() * 0.3, 0), stone, END + rnd() * 0.35, 9.9 + rnd() * 0.65, -26.7 + rnd() * 2.2);
  bar(V(END - 0.6, 11.75, -24.45), V(END + 0.5, 11.2, -24.2), 0.05, rail);
  add(new THREE.PlaneGeometry(0.5, 0.7), M(0xd5d3cc), 6.9, 4.4, -24.15);

  // rochers, touffes, poubelle, pot et sa plante, boîte blanche, barrière
  const blob = (x, y, z, r, color, sy) => { const g = new THREE.IcosahedronGeometry(r, 1), a = g.attributes.position;
    for (let i = 0; i < a.count; i++) { const k = 0.8 + 0.4 * Math.abs(Math.sin(a.getX(i) * 91 + a.getY(i) * 47 + a.getZ(i) * 23)); a.setXYZ(i, a.getX(i) * k, a.getY(i) * k, a.getZ(i) * k); }
    g.computeVertexNormals(); const col = []; for (let i = 0; i < a.count; i++) { const l = 0.7 + 0.45 * Math.max(0, a.getY(i) / r); col.push(l, l, l); } g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = M(color); m.vertexColors = true; add(g, m, x, y, z).scale.y = sy || 1; };
  [[2.7, -11.5, 0.65], [-3.3, -6.2, 0.55], [3.4, -6.4, 0.6], [-3.1, -4.2, 0.4], [-5, -13, 0.4], [9, -40, 2.2], [-12, -45, 2.6]].forEach(([x, z, r]) => { blob(x, r * 0.35, z, r, 0x7d8288, 0.75); blocks.push([x, z, r]); });
  const twig = M(0x2b2e25);
  [[2.5, -5.6], [-2.9, -4.4], [-3.6, -13.6], [7.6, -23], [4.5, -16]].forEach(([x, z]) => { for (let i = 0; i < 70; i++) { const a = V(x + (rnd() - 0.5) * 1.1, 0, z + (rnd() - 0.5) * 0.7), b = a.clone().add(V((rnd() - 0.5) * 0.6, 0.1 + rnd() * 0.4, (rnd() - 0.5) * 0.6)); bar(a, b, 0.012, twig); if (i % 3 === 0) blob(b.x, b.y, b.z, 0.06, 0x333a2c); } });
  add(new THREE.CylinderGeometry(0.42, 0.42, 1.25, 16), M(0x96604f), -5.6, 0.62, -15); add(new THREE.CylinderGeometry(0.45, 0.45, 0.2, 16), M(0xa8aa9c), -5.6, 1.33, -15); blocks.push([-5.6, -15, 0.45]);
  add(new THREE.CylinderGeometry(0.36, 0.27, 0.65, 14), M(0xd3d5d2), -4.2, 0.32, -14.6); blocks.push([-4.2, -14.6, 0.36]);
  for (let i = 0; i < 45; i++) blob(-4.2 + (rnd() - 0.5) * 0.8, 0.8 + rnd() * 1.1, -14.6 + (rnd() - 0.5) * 0.6, 0.08 + rnd() * 0.07, 0x45543c);
  add(new THREE.BoxGeometry(0.45, 0.25, 0.25), M(0xd9d5bd), -1.3, 0.12, -7).rotation.y = 0.3;
  for (let x = -14; x < -6; x += 0.3) bar(V(x, 0, -17), V(x, 1.2, -17), 0.025, rail);
  bar(V(-14, 1.2, -17), V(-6, 1.2, -17), 0.05, rail);
  for (let i = 0; i < 120; i++) add(new THREE.TetrahedronGeometry(0.02 + rnd() * 0.05), M(i % 4 ? 0x3c3a36 : 0x9a9a96), (rnd() - 0.5) * 14, 0.02, -rnd() * 30);

  // ─── tout autour (360°) : rochers, herbes sèches, gravats, barrières, lampadaires, collines et arches dans la brume ───
  const tile = new THREE.Group(), before = park.children.length;
  const spot = (min, max) => { for (;;) { const a = rnd() * 6.283, r = min + rnd() * (max - min), x = Math.sin(a) * r, z = -15 + Math.cos(a) * r;
    if (Math.abs(x) > 6 || z > 4 || z < -42) return [x, z]; } };
  const scatter = (geo, color, n, min, max, size, flat, solid) => { const im = new THREE.InstancedMesh(geo, M(color), n), d = new THREE.Object3D();
    for (let i = 0; i < n; i++) { const [x, z] = spot(min, max), r = size * (0.3 + rnd() * rnd() * 1.7); d.position.set(x, r * flat * 0.4, z); d.scale.set(r, r * flat, r * (0.7 + rnd() * 0.6)); d.rotation.set(0, rnd() * 6, 0); d.updateMatrix(); im.setMatrixAt(i, d.matrix); if (solid && r > 0.45) deco.push([x, z, r * 0.9]); }
    im.frustumCulled = false; park.add(im); };
  const rock = new THREE.DodecahedronGeometry(1, 1);
  scatter(rock, 0x777c82, 70, 7, 38, 0.6, 0.65, true);
  scatter(rock, 0x55524d, 500, 3, 34, 0.09, 0.4);
  scatter(new THREE.ConeGeometry(0.12, 1, 4), 0x2f3328, 600, 6, 40, 0.5, 1.6);
  scatter(rock, 0x6b7080, 26, 48, 70, 6, 0.55);
  for (let i = 0; i < 16; i++) { const [x, z] = spot(14, 40), lean = (rnd() - 0.5) * 0.6, top = V(x + lean, 3.5 + rnd() * 2, z);
    bar(V(x, 0, z), top, 0.07, rail); bar(top, top.clone().add(V(0.7, 0.1, 0)), 0.05, rail); deco.push([x, z, 0.15]); }
  for (let i = 0; i < 14; i++) { const [x, z] = spot(12, 30), dx = rnd() < 0.5 ? 0.4 : 0;
    for (let k = 0; k < 10; k++) bar(V(x + k * dx, 0, z + k * (0.4 - dx)), V(x + k * dx + (rnd() - 0.5) * 0.15, 1.1, z + k * (0.4 - dx)), 0.025, rail);
    bar(V(x, 1.1, z), V(x + 9 * dx, 1.1, z + 9 * (0.4 - dx)), 0.045, rail); }
  [[-34, -30, 0.7], [30, 8, -1.2], [-18, 30, 2.9]].forEach(([x, z, a]) => { const o = add(new THREE.TorusGeometry(8, 0.8, 6, 40, Math.PI), M(0x7b8381), x, 0, z); o.rotation.y = a; });

  park.children.slice(before).forEach(o => tile.add(o));
  const tiles = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = i || j ? tile.clone() : tile; c.userData = { i, j }; c.position.set(i * T, 0, j * T); park.add(c); tiles.push(c); }
  const wrap = v => ((v + T / 2) % T + T) % T - T / 2;

  // chute au bout du pont : voile de brume (jamais d'écran noir)
  const mist = document.createElement('div'); mist.style.cssText = 'position:fixed;inset:0;background:#7d849c;pointer-events:none;z-index:7;opacity:0';
  document.body.appendChild(mist);
  const arcade = createArcade(), others = park.children.slice(); park.add(arcade);
  const hall = createHall(true), metro = createMetro(); park.add(hall.group, metro.group); metro.group.position.set(HDM, 0, HMZ);
  let inArc = false, pz = 0, zone = 'park';                  // zone : 'park' | 'arc' | 'hall' | 'metro' (inArc = dans un intérieur)
  // les galeries voisines (vraies copies), qu'on voit par les passages
  const loop = new THREE.Group(); loop.visible = false; park.add(loop);
  { const T1 = new THREE.Matrix4().makeTranslation(LOOP.D[0], 0, LOOP.D[1]).multiply(new THREE.Matrix4().makeRotationY(LOOP.a)).multiply(new THREE.Matrix4().makeTranslation(-LOOP.B[0], 0, -LOOP.B[1]));
    [T1, T1.clone().invert()].forEach(T => { const M = new THREE.Matrix4(); for (let k = 0; k < 3; k++) { M.multiply(T); const c = arcade.clone(); c.userData = {}; c.visible = true;
      c.matrixAutoUpdate = false; c.matrix.copy(M); c.matrixWorldNeedsUpdate = true; loop.add(c); } }); }
  // le couloir vert, déjà là derrière la porte à loquet (sans son mur du fond)
  const view = createHall(false); view.group.position.set(SIDE.O[0], 0, SIDE.O[1]); view.group.rotation.y = SIDE.a; park.add(view.group);
  view.group.traverse(m => { if (m.userData.back) m.visible = false; });
  let asked = false, ouv = 0;
  const swing = () => { const u = arcade.userData; u.hinge.rotation.y = u.base + smooth(ouv) * 1.75; view.group.visible = zone === 'arc' && ouv > 0; };
  const showZone = name => { zone = name; inArc = name !== 'park'; arcade.visible = loop.visible = name === 'arc'; hall.group.visible = metro.group.visible = name === 'hall' || name === 'metro';
    others.forEach(o => { o.visible = !inArc; }); asked = false; ouv = 0; swing(); };
  const ray = new THREE.Raycaster();
  const click = (cam, ndc) => { if (zone !== 'arc' || asked) return false; ray.setFromCamera(ndc, cam); ray.far = 4.5;
    park.updateMatrixWorld(true); if (!ray.intersectObject(arcade.userData.hit, false).length) return false; asked = true; return true; };
  const enter = (name, color, pitch) => { showZone(name); mist.style.background = color; mist.style.opacity = 1; if (setView) setView(0, pitch); };
  let vy = 0, fy = 0, fx = 0, fz = 0, fade = 0;
  let bedT = -1, bedGone = false, bedX = 0, bedZ = 0, whiteOn = false;       // la porte du train : fondu au noir, puis la chambre
  // en touchant le sol : la galerie
  const nextPlace = () => { showZone('arc'); pz = 0; park.position.set(HILL.x, 0, HILL.z); uOff.value.set(HILL.x, HILL.z);   // recentré : loin de la limite ±60 m du jeu
    mist.style.background = '#14180a'; if (setView) setView(0, -0.037); return { x: 0, z: 0 }; };

  // le soleil : un vrai disque, pour qu'il reste visible dans la brume
  const sunDir = V(0.082, 0.112, -1).normalize();
  const sun = add(new THREE.CircleGeometry(1.5, 32), new THREE.MeshBasicMaterial({ color: 0xf0647e, fog: false, toneMapped: false }));
  sun.position.set(0, eye, 0).addScaledVector(sunDir, 100);

  let at = -1, time = 0;
  return {
    uLift, inArc: () => inArc, zone: () => zone, click,
    // sauvegarde exacte du parc : la zone (dehors / galerie / couloir / métro), l'escalier, le pont, la chute, la porte à loquet, le décalage du monde
    getSave() { return { zone: zone, at: at, asked: asked, ouv: +ouv.toFixed(3), ox: park.position.x, oz: park.position.z, fall: at === -3 ? { vy: vy, fy: fy, fx: fx, fz: fz } : undefined }; },
    setSave(sv, p) {
      if (!sv) return;
      showZone(sv.zone || 'park');
      if (Number.isFinite(sv.ox) && Number.isFinite(sv.oz)) { park.position.set(sv.ox, 0, sv.oz); uOff.value.set(sv.ox, sv.oz); }
      mist.style.background = zone === 'park' ? '#7d849c' : '#14180a'; mist.style.opacity = 0; fade = 0;
      at = Number.isFinite(sv.at) ? sv.at : -1;
      if (at === -3 && sv.fall) { vy = sv.fall.vy; fy = sv.fall.fy; fx = sv.fall.fx; fz = sv.fall.fz; }
      if (zone === 'arc' && sv.asked) { asked = true; ouv = clamp(+sv.ouv || 0, 0, 1); swing(); }
      pz = p.z - park.position.z;
    },
    stop() { showZone('park'); mist.style.background = '#7d849c'; park.position.set(HILL.x, 0, HILL.z); uOff.value.set(HILL.x, HILL.z); at = -1; time = 0; fade = 0; bedT = -1; bedGone = false; mist.style.opacity = 0; whiteOn = false; metro.reset(); },
    step(dt, p) {
      time += dt;
      let x = p.x - park.position.x, z = p.z - park.position.z, y = 0;
      const d2 = i => (path[i].x - x) ** 2 + (path[i].z - z) ** 2;
      if (inArc) {
        if (fade > 0) { fade = Math.max(0, fade - dt / 1.5); mist.style.opacity = fade; }
        if (bedT >= 0) {   // on a franchi la porte du train : on te garde sur place le temps du fondu
          bedT += dt; mist.style.background = '#fff'; mist.style.opacity = 1;          // pas de noir : on est déjà dans le blanc
          if (bedT >= 0.4 && !bedGone) { bedGone = true; if (onBed) onBed(); }
          p.set(park.position.x + bedX, eye, park.position.z + bedZ); return;
        }
        if (zone === 'arc') { ouv = clamp(ouv + (asked ? dt / 0.9 : 0), 0, 1); swing();
          const r = arcadeStep(x, z, ouv); x = r.x; z = r.z;
          const turn = (from, to, a) => { const q = rotY(x - from[0], z - from[1], a); x = to[0] + q[0]; z = to[1] + q[1]; if (setView) setView(getYaw() + a, getPitch()); };
          if (r.exit === 1) turn(LOOP.D, LOOP.B, -LOOP.a);                   // on continue dans la galerie suivante
          else if (r.exit === 2) turn(LOOP.B, LOOP.D, LOOP.a);               // ou dans la précédente
          if (r.exit === 1 || r.exit === 2) { asked = false; ouv = 0; swing(); }
          if (r.exit === 3) { turn(SIDE.O, [0, 0], -SIDE.a); showZone('hall'); } }   // la porte ouverte : le couloir vert, sans coupure
        else if (zone === 'hall') { metro.step(dt, 0, 0);   // le métro, derrière la vitre, vit déjà : papillons, poussière dorée
          const r = hall.step(dt, x, z, Math.cos(getYaw()) < -0.3); x = r.x; z = r.z;
          if (r.wrapped) { mist.style.background = '#14180a'; fade = 1; mist.style.opacity = 1; }   // le couloir derrière toi n'a pas de fin : on te ramène en arrière sous un voile sombre
          if (r.exit) zone = 'metro'; }                                                                // la porte vitrée : le vrai métro, sans coupure
        else {
          const r = metro.step(dt, x - HDM, z - HMZ, true); x = HDM + r.x; z = HMZ + r.z; hall.anim(dt, x, z);
          if (!(x > HALL.door[0] + 0.2 && x < HALL.door[1] - 0.2)) z = Math.min(z, HALL.z1 - 0.2);    // hors de la porte, la vitre fait mur
          else if (z > HALL.z1 + 0.05) zone = 'hall';                                                  // on repasse la porte à reculons : le couloir
          if (r.white > 0) { mist.style.background = '#fff'; mist.style.opacity = r.white; whiteOn = true; }       // on avance dans la lumière
          else if (whiteOn) { whiteOn = false; mist.style.opacity = 0; }
          if (r.exit && bedT < 0) { bedT = 0; bedGone = false; bedX = x; bedZ = z; }                  // la porte du train : la chambre
        }
        pz = z; p.set(park.position.x + x, eye, park.position.z + z); return;
      }
      // monde sans fin : on reste près du centre du jeu et c'est le monde qui glisse
      const mx0 = p.x - HILL.x, mz0 = p.z - HILL.z;
      if (Math.hypot(mx0, mz0) > 5) { park.position.x -= mx0; park.position.z -= mz0; p.x -= mx0; p.z -= mz0; uOff.value.set(park.position.x, park.position.z); }
      dome.position.set(x, 0, z); far.position.set(x, 0, z);
      const ti = Math.round(x / T), tj = Math.round(z / T);
      tiles.forEach(c => c.position.set((ti + c.userData.i) * T, 0, (tj + c.userData.j) * T));
      park.updateMatrixWorld(true);   // sinon une image est dessinée avec l'ancien décor (éclair blanc)
      sun.position.set(x, p.y, z).addScaledVector(sunDir, 100);
      if (fade > 0) { fade = Math.max(0, fade - dt / 1.5); mist.style.opacity = fade; }
      if (at >= 0 && path[at].y > 10 && x > 5.3 && z > -26.3) at = -2;      // en haut : tout droit = le pont
      if (at === -2) {
        if (x < 5.2) { at = 0; for (let i = 1; i <= N; i++) if (path[i].y > 10 && (at === 0 || d2(i) < d2(at))) at = i; }
        else if (x > END + 0.2) { at = -3; vy = 0; fy = 10.7; fx = x + 0.5; fz = z; }
        else { p.set(park.position.x + x, eye + 10.7, park.position.z + clamp(z, -26.5, -24.8)); return; }
      }
      if (at === -3) {
        vy += 9 * dt; fy -= vy * dt; const k = clamp((1.6 - fy) / 1.4, 0, 1); mist.style.opacity = k;
        if (k >= 1) mist.style.background = '#14180a';
        if (k >= 1) { const n = nextPlace(); at = -1; fade = 1; p.set(park.position.x + n.x, eye, park.position.z + n.z); }
        else p.set(park.position.x + fx, eye + fy, park.position.z + fz);
        return;
      }
      if (at < 0) { if (d2(0) < 1.6 && z < path[0].z + 0.9) at = 1; else if (d2(N) < 1.6 && z > path[N].z - 0.9) at = N - 1; }
      if (at >= 0) {                                   // sur l'escalier : on suit la courbe, retenu par les rambardes
        let best = at; for (let i = Math.max(0, at - 6); i <= Math.min(N, at + 6); i++) if (d2(i) < d2(best)) best = i;
        at = best; const c = path[at], a = path[Math.max(0, at - 1)], b = path[Math.min(N, at + 1)];
        let tx = b.x - a.x, tz = b.z - a.z; const l = Math.hypot(tx, tz); tx /= l; tz /= l;
        const along = (x - c.x) * tx + (z - c.z) * tz, side = clamp((z - c.z) * tx - (x - c.x) * tz, -W + 0.3, W - 0.3);
        if ((at <= 1 && (x - path[0].x) * tx + (z - path[0].z) * tz < -1) || (at >= N - 1 && (x - path[N].x) * tx + (z - path[N].z) * tz > 1)) at = -1;
        else { const t = clamp(along, -1.1, 1.1); x = c.x + tx * t - tz * side; z = c.z + tz * t + tx * side; y = Math.max(0, c.y + (b.y - a.y) / l * t); }
      } else blocks.forEach(([bx, bz, r]) => { const dx = x - bx, dz = z - bz, d = Math.hypot(dx, dz), m = r + 0.3; if (d < m && d > 1e-4) { x = bx + dx / d * m; z = bz + dz / d * m; } });
      if (at < 0) deco.forEach(([bx, bz, r]) => { const dx = wrap(x - bx), dz = wrap(z - bz), d = Math.hypot(dx, dz), m = r + 0.3; if (d < m && d > 1e-4) { x += dx / d * (m - d); z += dz / d * (m - d); } });
      p.set(park.position.x + x, eye + y, park.position.z + z);
    }
  };
}

export function createDreamcore(o) {
  const { scene, camera } = o;
  const flat = (c, extra) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, extra));
  const mesh = (geo, mat, parent, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); parent.add(m); return m; };

  // ─── textures ───
  const brickTex = (rx, ry) => canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#1c1715'; g.fillRect(0, 0, w, h);
    const rh = h / 12;
    for (let r = 0; r < 12; r++) for (let c = -1; c < 5; c++) {
      const v = 30 + Math.random() * 18;
      g.fillStyle = 'rgb(' + (v + 12) + ',' + (v + 2) + ',' + v + ')'; g.fillRect(c * 64 + (r % 2 ? 32 : 0) + 2, r * rh + 2, 60, rh - 4);
    }
    for (let k = 0; k < 14; k++) puff(g, Math.random() * w, Math.random() * h, 20 + Math.random() * 45, 0.55, '8,5,6');
    speckle(g, w, h, 1200, 'rgba(160,140,130,.14)', 'rgba(0,0,0,.25)');
  }, [rx, ry]);
  const floorTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#50463e'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 60; k++) puff(g, Math.random() * w, Math.random() * h, 20 + Math.random() * 60, 0.3, Math.random() < 0.6 ? '20,16,14' : '120,108,96');
    speckle(g, w, h, 5000, 'rgba(150,138,122,.35)', 'rgba(10,8,7,.45)');
  }, [2, 2]);
  const woodTex = canvasTex(64, 512, (g, w, h) => {
    g.fillStyle = '#7d7260'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 120; k++) { g.fillStyle = 'rgba(35,28,20,' + Math.random() * 0.3 + ')'; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 20 + Math.random() * 90); }
    speckle(g, w, h, 900, 'rgba(200,190,170,.25)', 'rgba(20,15,10,.3)');
  });
  const cloudTex = canvasTex(256, 256, (g) => { for (let k = 0; k < 40; k++) puff(g, 60 + Math.random() * 136, 96 + Math.random() * 74, 24 + Math.random() * 32, 0.3); });
  const glowTex = canvasTex(64, 64, (g) => puff(g, 32, 32, 32, 1));
  const eyeTex = canvasTex(512, 256, (g) => {
    puff(g, 256, 128, 240, 0.55, '74,48,40'); puff(g, 256, 128, 170, 0.4, '130,92,76');
    const almond = () => { g.beginPath(); g.moveTo(92, 136); g.bezierCurveTo(170, 62, 320, 54, 420, 124); g.bezierCurveTo(336, 188, 186, 196, 92, 136); g.closePath(); };
    almond(); g.fillStyle = '#9a8a80'; g.fill(); g.save(); almond(); g.clip();
    puff(g, 100, 136, 90, 0.8, '90,45,40'); puff(g, 420, 126, 90, 0.8, '80,45,40');
    g.fillStyle = '#3d382a'; g.beginPath(); g.arc(258, 122, 58, 0, 7); g.fill();
    for (let k = 0; k < 160; k++) { const a = Math.random() * 6.28; g.strokeStyle = Math.random() < 0.5 ? 'rgba(128,112,70,.55)' : 'rgba(12,10,6,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(258 + Math.cos(a) * 20, 122 + Math.sin(a) * 20); g.lineTo(258 + Math.cos(a) * 55, 122 + Math.sin(a) * 55); g.stroke(); }
    g.fillStyle = '#030202'; g.beginPath(); g.arc(258, 122, 24, 0, 7); g.fill();
    g.fillStyle = 'rgba(235,235,255,.8)'; g.beginPath(); g.arc(240, 103, 8, 0, 7); g.fill();
    const sh = g.createLinearGradient(0, 60, 0, 150); sh.addColorStop(0, 'rgba(20,8,8,.85)'); sh.addColorStop(1, 'rgba(20,8,8,0)'); g.fillStyle = sh; g.fillRect(0, 0, 512, 256); g.restore();
    g.strokeStyle = 'rgba(22,11,9,.95)'; g.lineWidth = 9; g.beginPath(); g.moveTo(92, 136); g.bezierCurveTo(170, 62, 320, 54, 420, 124); g.stroke();
    g.lineWidth = 3; for (let k = 0; k < 34; k++) { const t = k / 33, x = 100 + t * 310, y = 130 - Math.sin(t * 3.14) * 62; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (t - 0.5) * 20, y - 14, x + (t - 0.5) * 44, y - 18); g.stroke(); }
    g.strokeStyle = 'rgba(30,16,12,.6)'; g.lineWidth = 7; g.beginPath(); g.moveTo(108, 96); g.bezierCurveTo(190, 28, 320, 24, 408, 90); g.stroke();
    g.lineWidth = 4; g.beginPath(); g.moveTo(92, 136); g.bezierCurveTo(186, 196, 336, 188, 420, 124); g.stroke();
  });
  const windowTex = canvasTex(256, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#4f6fc8'); gr.addColorStop(1, '#93aee8'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    [[46, 62, 1], [210, 40, 0.9], [134, 140, 1.25], [56, 226, 1.1], [214, 222, 1.2]].forEach(c => {
      for (let k = 0; k < 26; k++) { const dx = (Math.random() - 0.5) * 74, up = Math.random() * (1 - Math.abs(dx) / 40); puff(g, c[0] + dx * c[2] * 1.25, c[1] - up * 44 * c[2], (13 + Math.random() * 13) * c[2], 0.9, '236,234,244'); }
      for (let k = 0; k < 8; k++) puff(g, c[0] + (Math.random() - 0.5) * 60 * c[2], c[1] + 6, 9 * c[2], 0.45, '150,160,205');
    });
  });
  const smileTex = canvasTex(128, 128, (g) => {
    g.strokeStyle = g.fillStyle = 'rgba(35,25,18,.9)'; g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.stroke();
    g.beginPath(); g.arc(46, 50, 7, 0, 7); g.arc(83, 48, 7, 0, 7); g.fill();
    g.beginPath(); g.arc(64, 66, 28, 0.12 * Math.PI, 0.9 * Math.PI); g.stroke();
  });
  const sc = document.createElement('canvas'); sc.width = 64; sc.height = 48;
  const sx = sc.getContext('2d'), simg = sx.createImageData(64, 48), staticTex = new THREE.CanvasTexture(sc);
  staticTex.magFilter = THREE.NearestFilter; staticTex.colorSpace = THREE.SRGBColorSpace;
  const drawStatic = () => { const d = simg.data; for (let i = 0; i < d.length; i += 4) { const v = 90 + Math.random() * 165; d[i] = v * 0.88; d[i + 1] = v * 0.92; d[i + 2] = v; d[i + 3] = 255; } sx.putImageData(simg, 0, 0); staticTex.needsUpdate = true; };
  drawStatic();

  const glow = (parent, x, y, z, c, s, a) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c, transparent: true, opacity: a, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); sp.position.set(x, y, z); sp.scale.set(s, s, 1); parent.add(sp); return sp; };

  // ═══ LA PIÈCE (image « O céu observa ») ═══
  // La lumière est calculée ici (fenêtre + télé), sans brouillard ni tone mapping : le jeu ne peut pas l'éclaircir.
  const W = ROOM.w, D = ROOM.d, H = ROOM.h, hw = W / 2, hd = D / 2;
  const room = new THREE.Group(); room.position.set(ROOM.x, 0, ROOM.z); room.visible = false; scene.add(room);
  const eyeCam = new THREE.PerspectiveCamera(VIEW.fov, 1, 0.1, 100);
  eyeCam.position.set(0, EYE, hd - 1.2); eyeCam.rotation.set(VIEW.pitch, 0, 0, 'YXZ'); eyeCam.rotateZ(VIEW.roll); eyeCam.updateMatrixWorld(true);
  const ray = (u, v) => new THREE.Vector3(u / 368 - 1, 1 - v / 368, 0.5).unproject(eyeCam).sub(eyeCam.position).normalize();
  const atZ = (u, v, z) => { const d = ray(u, v); return d.multiplyScalar((z - eyeCam.position.z) / d.z).add(eyeCam.position); };
  const onFloor = (u, v, y) => { const d = ray(u, v); return d.multiplyScalar(((y || 0) - EYE) / d.y).add(eyeCam.position); };
  // premier mur touché ; « lift » décolle l'objet du mur
  const onWall = (u, v, lift) => {
    const d = ray(u, v), o0 = eyeCam.position;
    let k = (-hd - o0.z) / d.z;
    if (d.x) k = Math.min(k, ((d.x > 0 ? hw : -hw) - o0.x) / d.x);
    return d.multiplyScalar(k * (1 - (lift || 0.004))).add(o0);
  };
  const c2 = atZ(325, 200, -hd);
  const WIN = { x: c2.x, y: c2.y };
  const tvFoot = onFloor(590, 385);
  const TV = { x: tvFoot.x, z: tvFoot.z };
  const raw = (extra) => flat(0xffffff, Object.assign({ fog: false, toneMapped: false }, extra));
  const LIGHTS = [
    { p: [WIN.x, 1.6, -hd + 0.9], c: [0.30, 0.38, 0.75], r: 2.6 },
    { p: [TV.x - 0.2, 0.55, TV.z + 0.7], c: [0.55, 0.62, 0.95], r: 1.25 },
    { p: [-1.0, 2.2, 3.0], c: [0.15, 0.12, 0.10], r: 2.8 }
  ];
  const AMB = [0.13, 0.115, 0.11];
  // éclaire un objet sommet par sommet (objet déjà placé dans la pièce)
  function lit(m) {
    room.updateMatrixWorld(true);
    const inv = room.matrixWorld.clone().invert().multiply(m.matrixWorld), g = m.geometry = m.geometry.clone(), pos = g.attributes.position, v = new THREE.Vector3(), col = [];
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(inv);
      const c = AMB.slice();
      LIGHTS.forEach(l => { const d2 = Math.pow(v.x - l.p[0], 2) + Math.pow(v.y - l.p[1], 2) + Math.pow(v.z - l.p[2], 2), k = 1 / (1 + d2 / (l.r * l.r)); for (let j = 0; j < 3; j++) c[j] += l.c[j] * k; });
      const corner = clamp((hw - Math.abs(v.x)) / 1.2 + 0.45, 0.45, 1) * clamp((H - v.y) / 1.1 + 0.4, 0.4, 1);
      col.push(c[0] * corner, c[1] * corner, c[2] * corner);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    m.material.vertexColors = true;
    return m;
  }
  const surface = (w, h, map, x, y, z, rx, ry) => { const m = mesh(new THREE.PlaneGeometry(w, h, 56, 40), raw({ map: map }), room, x, y, z); m.rotation.set(rx, ry, 0); return lit(m); };
  surface(W, D, floorTex, 0, 0, 0, -Math.PI / 2, 0);
  surface(W, D, floorTex, 0, H, 0, Math.PI / 2, 0);
  [[0, -hd, 0, W], [0, hd, Math.PI, W], [-hw, 0, Math.PI / 2, D], [hw, 0, -Math.PI / 2, D]].forEach(s => surface(s[3], H, brickTex(s[3] / 2.8, H / 2.8), s[0], H / 2, s[1], 0, s[2]));
  const solid = (sx, sy, sz, map, x, y, z, tint) => { const m = mesh(new THREE.BoxGeometry(sx, sy, sz, 2, 24, 2), raw({ map: map }), room, x, y, z); if (tint) m.material.color.set(tint); return m; };

  // quadrilatère dont les 4 coins sont donnés à l'écran (haut-gauche, haut-droit, bas-droit, bas-gauche)
  const quad = (pts, mat, lift) => {
    const P = pts.map(p => onWall(p[0], p[1], lift)), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([P[0], P[1], P[2], P[3]].reduce((a, p) => a.concat(p.x, p.y, p.z), []), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2)); g.setIndex([0, 3, 1, 1, 3, 2]);
    mat.side = THREE.DoubleSide; return mesh(g, mat, room);
  };
  const tinted = (c, extra) => { const m = raw(extra); m.color.set(c); return m; };

  // solives au plafond
  [-3.0, -1.5, 0.1, 1.7].forEach(z => lit(solid(W, 0.2, 0.16, woodTex, 0, H - 0.1, z, 0x6a5c52)));

  // la fenêtre de ciel (la sortie) : grande, de travers, dans une embrasure sombre
  quad([[222, 138], [390, 108], [414, 268], [244, 296]], tinted(0x0c090c), 0.003);
  quad([[252, 152], [372, 129], [392, 250], [274, 275]], tinted(0x2a2228), 0.006);
  quad([[260, 155], [366, 134], [388, 243], [284, 267]], raw({ map: windowTex }), 0.01);
  glow(room, WIN.x, WIN.y, -hd + 0.5, 0x7890e8, 4.2, 0.2).material.toneMapped = false;
  // montants de travers autour de la fenêtre
  const post = (a, b, w, map, tint) => {
    const len = a.distanceTo(b), m = solid(w, len, w, map, 0, 0, 0, tint);
    m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(b).normalize()); return lit(m);
  };
  post(atZ(195, 128, -hd + 0.15), atZ(245, 305, -hd + 0.15), 0.13, woodTex, 0x55463e);

  // grands yeux fondus dans la brique
  const eyes = [];
  [[157, 212, 138, 1], [672, 152, 140, 1], [426, 196, 68, 0.85]].forEach(e => {
    const c = onWall(e[0], e[1], 0.06), size = c.distanceTo(eyeCam.position) * e[2] / 578;
    const m = mesh(new THREE.PlaneGeometry(size, size / 2), tinted(0xa89894, { map: eyeTex, transparent: true, depthWrite: false, opacity: e[3] }), room, c.x, c.y, c.z);
    m.rotation.y = Math.atan2(-c.x, hd - 1.2 - c.z) * 0.7;
    m.userData = { t: 1 + Math.random() * 5, b: 0 }; eyes.push(m);
  });

  // deux cadres accrochés de travers
  [[[[155, 29], [189, 21], [202, 113], [167, 122]], [[161, 39], [184, 34], [194, 104], [172, 109]]],
   [[[549, 95], [573, 89], [583, 145], [558, 151]], [[554, 101], [569, 97], [577, 140], [562, 144]]]].forEach(f => {
    quad(f[0], tinted(0x9a8a74), 0.012); quad(f[1], tinted(0x17141c), 0.018);
  });

  // poutres : une énorme au premier plan, une au fond à droite, et la planche appuyée
  const obstacles = [];
  const beam = (top, foot, px, tint) => {
    const b = atZ(foot[0], foot[1], onFloor(foot[0], foot[1]).z), a = atZ(top[0], top[1], b.z - 0.25);
    const low = b.clone().addScaledVector(a.clone().sub(b).normalize(), -0.12), high = a.clone().addScaledVector(a.clone().sub(b).normalize(), 0.8);
    const w = b.distanceTo(eyeCam.position) * px / 578, m = post(high, low, w, woodTex, tint);
    obstacles.push({ x: b.x, z: b.z, r: w / 2 }); return { mesh: m, a: high, b: low, w: w };
  };
  const left = beam([22, 118], [240, 622], 62, 0xd0cabc);
  beam([447, 0], [520, 345], 40, 0x8a8078);
  { const b = onFloor(297, 655), a = atZ(176, 447, b.z + 0.08); const q = onFloor(299, 652), t2 = atZ(174, 442, left.b.z + left.w); post(t2, q, 0.06, woodTex, 0xffe8c0); }
  // smiley peint sur la face de la grosse poutre
  { const up = left.a.clone().sub(left.b).normalize(), p = atZ(128, 347, left.b.z + 0.3);
    const axis = left.b.clone().addScaledVector(up, p.clone().sub(left.b).dot(up));
    const front = new THREE.Vector3(0, 0, 1).applyQuaternion(left.mesh.quaternion);
    const sm = mesh(new THREE.PlaneGeometry(left.w * 0.9, left.w * 0.9), tinted(0xaaaaaa, { map: smileTex, transparent: true, depthWrite: false }), room);
    sm.position.copy(axis).addScaledVector(front, left.w / 2 + 0.006); sm.quaternion.copy(left.mesh.quaternion); }

  // grosse télé à neige + câble
  const tvSize = eyeCam.position.distanceTo(new THREE.Vector3(TV.x, 0.4, TV.z)) / 578;
  const tv = new THREE.Group(); tv.position.set(TV.x, 0, TV.z); tv.rotation.y = -0.28; tv.scale.setScalar(tvSize * 112 / 0.86); room.add(tv);
  mesh(new THREE.BoxGeometry(0.86, 0.68, 0.5), tinted(0x121015), tv, 0, 0.34, 0);
  mesh(new THREE.PlaneGeometry(0.67, 0.55), raw({ map: staticTex }), tv, -0.05, 0.35, 0.255);
  glow(tv, -0.05, 0.35, 0.4, 0x8fa4ff, 1.8, 0.45).material.toneMapped = false;
  obstacles.push({ x: TV.x, z: TV.z, r: 0.5 });
  const wire = (pts, r) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => onFloor(p[0], p[1], 0.02))), 60, r, 6), tinted(0x040405), room);
  wire([[645, 357], [700, 363], [712, 383], [695, 405], [712, 424], [750, 432]], 0.013);

  // gravats, débris et poussière : surtout au premier plan à gauche
  const rubbleGeo = new THREE.DodecahedronGeometry(1, 0);
  const chunk = (p, s, c, flatten) => { const r = mesh(rubbleGeo, raw(), room, p.x, s * flatten * 0.7, p.z); r.scale.set(s, s * flatten, s * (0.6 + Math.random())); r.rotation.set(Math.random() * 0.4, Math.random() * 6, Math.random() * 0.4); lit(r).material.color.set(c); };
  for (let k = 0; k < 420; k++) {
    const side = Math.random() < 0.5 ? -1 : 1, p = { x: side * (hw - Math.pow(Math.random(), 0.7) * 2.8), z: (Math.random() - 0.5) * (D - 0.3) };
    chunk(p, 0.012 + Math.pow(Math.random(), 3) * 0.11, [0x44382f, 0x5a4e42, 0x1e1815, 0x332a24][k % 4], 0.45);
  }
  [[60, 600], [105, 640], [35, 640], [150, 690], [75, 700], [300, 628], [690, 300], [710, 270], [660, 318]].forEach((q, i) => { const p = onFloor(q[0], q[1]); chunk(p, i > 5 ? 0.16 : 0.1, i % 2 ? 0x4a3d34 : 0x2a211d, 0.5); });
  { const p = onFloor(42, 668); mesh(new THREE.BoxGeometry(0.17, 0.08, 0.11), tinted(0x1c2a55), room, p.x, 0.05, p.z).rotation.y = 0.5; }
  for (let k = 0; k < 6; k++) { wire([[0, 690 + k * 9], [95, 668 + k * 11]], 0.006); wire([[k * 18, 684], [k * 18 + 22, 736]], 0.006); }
  wire([[120, 560], [200, 590], [260, 640], [330, 618]], 0.008);

  // nuages : de vraies boules de cumulus, aux mêmes endroits que sur l'image
  const bankTex = () => canvasTex(256, 160, (g, w, h) => {
    const grid = Array.from({ length: 4096 }, Math.random);
    const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), at = (i, j) => grid[((i & 63) << 6) | (j & 63)];
      return (at(xi, yi) * (1 - ux) + at(xi + 1, yi) * ux) * (1 - uy) + (at(xi, yi + 1) * (1 - ux) + at(xi + 1, yi + 1) * ux) * uy; };
    const fbm = (x, y) => { let v = 0, a = 0.5, f = 1; for (let o = 0; o < 5; o++) { v += a * vn(x * f, y * f); a *= 0.55; f *= 2.1; } return v; };
    const dens = (x, y) => { const dx = (x - w / 2) / (w * 0.47), dy = (y - h * 0.57) / (h * (y < h * 0.57 ? 0.52 : 0.4)); return (1 - (dx * dx + dy * dy)) + (fbm(x / 34, y / 30) - 0.52) * 1.9; };
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = dens(x, y), i = (y * w + x) * 4, edge = Math.min(1, Math.min(x, w - x, y, h - y) / 14);
      const lightUp = clamp((d - dens(x - 4, y - 11)) * 0.9, -0.5, 1);          // côté éclairé : le haut des volutes
      const v = clamp(150 + lightUp * 70 - (y / h - 0.5) * 70, 80, 225);
      img.data[i] = v; img.data[i + 1] = v - 8; img.data[i + 2] = v + 2; img.data[i + 3] = 235 * smooth((d - 0.02) / 0.9) * edge;
    }
    g.putImageData(img, 0, 0);
  });
  const banks = [bankTex(), bankTex(), bankTex(), bankTex()];
  const clouds = [];
  [[265, 385, 170], [345, 372, 130], [215, 455, 150], [318, 462, 250], [425, 455, 190], [392, 522, 230], [505, 512, 210], [300, 520, 130],
   [468, 588, 220], [580, 575, 200], [545, 648, 250], [640, 640, 180], [448, 690, 220], [610, 712, 230], [360, 420, 190]].forEach((c, k) => {
    const p = onFloor(c[0], c[1], 0.2), s = eyeCam.position.distanceTo(p) * c[2] / 578 * 1.3;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: banks[k % 4], transparent: true, opacity: 0.85, depthWrite: false, fog: false, toneMapped: false }));
    sp.material.color.set(k < 3 || k === 14 ? 0x716e92 : (k > 10 ? 0x77707a : 0x938c98));
    sp.position.copy(p); sp.scale.set(s, s * 0.6, 1); sp.userData = { x: p.x, z: p.z, ph: Math.random() * 6.28 }; room.add(sp); clouds.push(sp);
  });

  // voile de l'image : bords sombres, teinte violette, grain
  const grain = document.createElement('canvas'); grain.width = grain.height = 160;
  { const g = grain.getContext('2d'), d = g.createImageData(160, 160); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 17; } g.putImageData(d, 0, 0); }
  const film = document.createElement('div');
  film.style.cssText = 'position:fixed;pointer-events:none;z-index:5;display:none;background-image:url(' + grain.toDataURL() + '),radial-gradient(ellipse 75% 80% at 48% 55%, rgba(30,20,45,.04) 30%, rgba(8,4,14,.5) 70%, rgba(2,0,5,.88) 100%)';
  document.body.appendChild(film);

  // ═══ LA PRAIRIE SANS FIN (image « Dream core ») ═══
  // Monde « tapis roulant » : le joueur reste près du point d'arrivée (le jeu le limite à ±60 m) et c'est le monde qui glisse (off).
  // Sol et ciel le suivent, le relief et la route sont calculés à partir de la position VIRTUELLE : on peut marcher indéfiniment.
  const hill = new THREE.Group(); hill.position.set(HILL.x, 0, HILL.z); hill.visible = false; scene.add(hill);
  const world = new THREE.Group(); hill.add(world);          // ce qui a une place fixe : porte et nuage
  const off = { x: 0, z: 0 };
  const START = 10, DIST = 37, DOORZ = START - DIST, F = 338 / Math.tan(HILLFOV * Math.PI / 360);
  const atDoor = (u, v, d) => ({ x: (u - 368) * d / F, y: EYE + (338 - v) * d / F });
  const DOORX = atDoor(419, 0, DIST).x, DOORW = 108 * DIST / F;

  // relief (la même formule est recopiée dans le shader du sol)
  const height = (x, z) => {
    const d = START - z, r = Math.hypot(x, d - 20);
    const crest = -0.75 - 0.75 * smooth((x - 2) / 16) + 1.15 * Math.exp(-(x + 1) * (x + 1) / 84.5);
    return crest * smooth((d - 12) / 25) - Math.min(12, 0.13 * Math.max(d - DIST, 0))
      + smooth((r - 45) / 90) * (2.6 * Math.sin(x * 0.031 + 1.3) * Math.sin(z * 0.027) + 1.7 * Math.sin(x * 0.013 - z * 0.019) - 0.6);
  };

  // tracé de la route : x en fonction de la distance d. Une seule route, qui vient de loin derrière et s'arrête au seuil de la porte.
  const KNOTS = [[-6, -1.6], [0, 0], [7, -1.4], [14, 1.8], [22, 3.6], [30, 3.0], [37, DOORX], [45, DOORX]];
  const roadX = d => {
    if (d <= -6) return -1.6 + 4.5 * Math.sin((d + 6) * 0.045) + 2.5 * Math.sin((d + 6) * 0.017);
    let i = 0; while (i < KNOTS.length - 2 && d > KNOTS[i + 1][0]) i++;
    const p1 = KNOTS[i], p2 = KNOTS[i + 1], p0 = KNOTS[i - 1] || p1, p3 = KNOTS[i + 2] || p2, h = p2[0] - p1[0], t = clamp((d - p1[0]) / h, 0, 1);
    const m1 = (p2[1] - p0[1]) / (p2[0] - p0[0]) * h, m2 = (p3[1] - p1[1]) / (p3[0] - p1[0]) * h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
  };
  const RD0 = -40, RD1 = 45, RN = 1024, rd = new Float32Array(RN * 4);
  for (let i = 0; i < RN; i++) rd[i * 4] = roadX(RD0 + (RD1 - RD0) * i / (RN - 1));
  const roadData = new THREE.DataTexture(rd, RN, 1, THREE.RGBAFormat, THREE.FloatType); roadData.needsUpdate = true;

  // sol : disque centré sur le joueur, serré près des pieds, jusqu'à 520 m
  const disc = new THREE.BufferGeometry();
  { const RINGS = 150, SEG = 200, pos = [], idx = [];
    for (let i = 0; i <= RINGS; i++) { const r = 520 * Math.pow(i / RINGS, 2.3); for (let j = 0; j <= SEG; j++) { const a = j / SEG * Math.PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); } }
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < SEG; j++) { const a = i * (SEG + 1) + j, c = a + SEG + 1; idx.push(a, a + 1, c, a + 1, c + 1, c); }
    disc.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); disc.setIndex(idx); }
  const groundMat = new THREE.ShaderMaterial({
    uniforms: { uOff: { value: new THREE.Vector2() }, uCenter: { value: new THREE.Vector2() }, uRoad: { value: roadData } },
    side: THREE.DoubleSide,
    vertexShader: `
      uniform vec2 uOff, uCenter; varying vec2 vP; varying float vDist, vSlope;
      float S(float k){ k = clamp(k, 0.0, 1.0); return k*k*(3.0-2.0*k); }
      float H(vec2 p){
        float d = ${START.toFixed(1)} - p.y, r = length(vec2(p.x, d - 20.0));
        float crest = -0.75 - 0.75*S((p.x-2.0)/16.0) + 1.15*exp(-(p.x+1.0)*(p.x+1.0)/84.5);
        return crest*S((d-12.0)/25.0) - min(12.0, 0.13*max(d-${DIST.toFixed(1)}, 0.0))
          + S((r-45.0)/90.0)*(2.6*sin(p.x*0.031+1.3)*sin(p.y*0.027) + 1.7*sin(p.x*0.013-p.y*0.019) - 0.6);
      }
      void main(){
        vec2 local = position.xz + uCenter; vP = local + uOff; vDist = length(position.xz);
        float h = H(vP); vSlope = H(vP) - H(vP + vec2(0.0, 2.5));
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(local.x, h, local.y, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D uRoad; varying vec2 vP; varying float vDist, vSlope;
      float hash(vec2 p){ return fract(sin(dot(mod(p, 289.0), vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
      float roadX(float d){
        if (d < ${RD0.toFixed(1)}) return -1.6 + 4.5*sin((d+6.0)*0.045) + 2.5*sin((d+6.0)*0.017);
        float u = (d - (${RD0.toFixed(1)})) / ${(RD1 - RD0).toFixed(1)};
        return texture2D(uRoad, vec2(u * ${((RN - 1) / RN).toFixed(6)} + ${(0.5 / RN).toFixed(6)}, 0.5)).r;
      }
      void main(){
        float d = ${START.toFixed(1)} - vP.y;
        // herbe : grandes taches, touffes, brins (les détails fins s'effacent au loin)
        float big = noise(vP*0.09) * 0.6 + noise(vP*0.31) * 0.4;
        float tuft = mix(noise(vP*2.3), 0.5, smoothstep(8.0, 35.0, vDist));
        float blade = mix(noise(vP*13.0), 0.5, smoothstep(3.0, 16.0, vDist));
        vec3 col = mix(vec3(0.31,0.35,0.17), vec3(0.41,0.46,0.23), smoothstep(3.0, 30.0, vDist));
        col *= 0.78 + big*0.34 + (tuft-0.5)*0.30 + (blade-0.5)*0.4;
        col *= 1.0 + clamp(vSlope*0.55, -0.2, 0.25);
        col = mix(col, vec3(0.55,0.59,0.38), 0.75*exp(-(pow(vP.x+4.0, 2.0)/260.0 + pow(d-36.0, 2.0)/130.0)));
        // route : deux ornières de terre, herbe rase au milieu, bords irréguliers
        if (d < ${(DIST + 0.3).toFixed(2)}) {
          float slope = (roadX(d+0.25) - roadX(d-0.25)) / 0.5;
          float x = (vP.x - roadX(d)) / sqrt(1.0 + slope*slope) + (noise(vP*2.7)-0.5)*0.11;
          float aa = fwidth(x) + 0.015;
          float verge = 1.0 - smoothstep(2.15, 2.45 + aa, abs(x));
          float rut = 1.0 - smoothstep(0.2, 0.55 + aa, abs(abs(x) - 1.05));
          float fade = 1.0 - 0.2*smoothstep(20.0, 37.0, d);
          vec3 dirt = vec3(0.56,0.51,0.38) * (0.75 + noise(vP*7.0)*0.3 + noise(vP*1.1)*0.2);
          vec3 pale = vec3(0.76,0.72,0.60) * (0.82 + noise(vP*11.0)*0.22 + noise(vP*1.3)*0.12);
          col = mix(col, dirt, verge * fade * 0.92);
          col = mix(col, pale, rut * fade);
        }
        // l'air bleuit le lointain jusqu'à l'horizon
        col = mix(col, vec3(0.47,0.55,0.66), smoothstep(45.0, 430.0, vDist) * 0.96);
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  const ground = mesh(disc, groundMat, hill); ground.frustumCulled = false;

  const sky = mesh(new THREE.SphereGeometry(600, 48, 48), flat(0xffffff, { side: THREE.BackSide, fog: false, toneMapped: false, map: canvasTex(1024, 1024, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    [[0, '#324a73'], [0.33, '#3d5680'], [0.415, '#536a92'], [0.455, '#7281a0'], [0.49, '#8a94a8'], [0.505, '#778ca8'], [1, '#778ca8']].forEach(c => gr.addColorStop(c[0], c[1]));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 220; k++) { const x = Math.random() * w, y = h * (0.42 + Math.random() * 0.075), rx = 30 + Math.random() * 90, c = Math.random() < 0.5 ? 'rgba(165,172,190,.07)' : 'rgba(72,90,122,.08)';
      [x - w, x, x + w].forEach(px => { g.fillStyle = c; g.beginPath(); g.ellipse(px, y, rx, 1.5 + (k % 4), 0, 0, 7); g.fill(); }); }
  }) }), hill); sky.frustumCulled = false;

  // ─── le cumulus : un vrai volume 3D (on le voit tourner et se décaler en marchant) ───
  const CD = DIST + 8;                                    // son centre, derrière la porte
  const BOX = { w: 400 * CD / F, h: 370 * CD / F, t: 12 };
  let cloud = null;
  function buildCloud() {
    const NX = 128, NY = 120, NZ = 48, dens = new Float32Array(NX * NY * NZ), data = new Uint8Array(NX * NY * NZ * 2);
    const rnd = (() => { let a = 7; return () => (a = (a * 16807) % 2147483647) / 2147483647; })();
    const grid = Float32Array.from({ length: 32768 }, rnd);
    const at = (i, j, k) => grid[((i & 31) << 10) | ((j & 31) << 5) | (k & 31)];
    const lerp = (a, b, t) => a + (b - a) * t;
    const noise = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = smooth(x - i), v = smooth(y - j), w = smooth(z - k);
      return lerp(lerp(lerp(at(i, j, k), at(i + 1, j, k), u), lerp(at(i, j + 1, k), at(i + 1, j + 1, k), u), v), lerp(lerp(at(i, j, k + 1), at(i + 1, j, k + 1), u), lerp(at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1), u), v), w); };
    // contour relevé sur l'image : [u, v, rayon] en pixels
    const balls = [
      [422,100,40],[398,135,42],[460,132,46],[432,180,70],[385,195,45],[492,190,48],[420,255,88],[495,255,60],[375,272,55],[445,318,82],[378,325,45],[515,322,42],[420,350,48],[485,350,42],
      [405,85,26],[446,80,24],[478,108,22],[368,135,24],
      [325,168,18],[350,188,30],[345,235,22],[322,272,32],[296,272,15],[328,312,30],[345,345,22],
      [522,150,24],[545,188,26],[584,193,24],[600,212,12],[560,230,30],[545,272,28],[590,280,17],[535,350,22]
    ].map(b => ({ x: (b[0] - 450) * CD / F, y: (210 - b[1]) * CD / F, z: (rnd() - 0.5) * 3, r: b[2] * CD / F }));
    // petites bosses à la surface de chaque masse : l'aspect « chou-fleur » du cumulus
    const all = balls.slice();
    balls.forEach(b => { for (let k = 0; k < 14; k++) { const a = rnd() * 6.28, c = rnd() * 2 - 1, q = Math.sqrt(1 - c * c); all.push({ x: b.x + Math.cos(a) * q * b.r * 0.82, y: b.y + c * b.r * 0.82, z: b.z + Math.abs(Math.sin(a)) * q * b.r * 0.82, r: b.r * (0.2 + rnd() * 0.14) }); } });
    const field = new Float32Array(NX * NY * NZ).fill(-9), sx = BOX.w / NX, sy = BOX.h / NY, sz = BOX.t / NZ;
    const range = (c, r, size, step, n) => [Math.max(0, Math.floor((c - r + size / 2) / step)), Math.min(n - 1, Math.ceil((c + r + size / 2) / step))];
    all.forEach(b => {
      const m = b.r + 0.8, I = range(b.x, m, BOX.w, sx, NX), J = range(b.y, m, BOX.h, sy, NY), K = range(b.z, m, BOX.t, sz, NZ);
      for (let k = K[0]; k <= K[1]; k++) for (let j = J[0]; j <= J[1]; j++) for (let i = I[0]; i <= I[1]; i++) {
        const q = b.r - Math.hypot((i + 0.5) * sx - BOX.w / 2 - b.x, (j + 0.5) * sy - BOX.h / 2 - b.y, (k + 0.5) * sz - BOX.t / 2 - b.z), id = (k * NY + j) * NX + i;
        if (q > field[id]) field[id] = q;
      }
    });
    for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const id = (k * NY + j) * NX + i; if (field[id] < -0.8) continue;
      const x = i * sx, y = j * sy, z = k * sz;
      const n = noise(x * 1.1, y * 1.1, z * 1.1) * 0.55 + noise(x * 2.4, y * 2.4, z * 2.4) * 0.3 + noise(x * 5, y * 5, z * 5) * 0.15;
      const edge = Math.min(1, Math.min(i, NX - 1 - i, j, NY - 1 - j, k, NZ - 1 - k) / 3);
      dens[id] = clamp((field[id] + (n - 0.5) * 1.5) / 0.45, 0, 1) * edge;
    }
    // lumière précalculée : soleil en haut à gauche, devant
    const sun = [-0.55, 0.75, 0.38], step = 0.7;
    for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const id = (k * NY + j) * NX + i; if (!dens[id]) continue;
      let sum = 0;
      for (let q = 1; q <= 9; q++) {
        const a = Math.round(i + sun[0] * step * q / BOX.w * NX), b = Math.round(j + sun[1] * step * q / BOX.h * NY), c = Math.round(k + sun[2] * step * q / BOX.t * NZ);
        if (a < 0 || b < 0 || c < 0 || a >= NX || b >= NY || c >= NZ) break;
        sum += dens[(c * NY + b) * NX + a];
      }
      data[id * 2] = dens[id] * 255; data[id * 2 + 1] = Math.exp(-sum * 0.3) * 255;
    }
    // le volume est « photographié » de face dans une image : même relief, et ça s'affiche sur tous les appareils
    const CW = NX * 4, CH = NY * 4, cv = document.createElement('canvas'); cv.width = CW; cv.height = CH;
    const g = cv.getContext('2d'), img = g.createImageData(CW, CH), dz = BOX.t / NZ;
    // bruit qui déforme les bords : filaments et volutes d'un vrai nuage
    const grain2 = Float32Array.from({ length: 4096 }, rnd), gv = (i, j) => grain2[((i & 63) << 6) | (j & 63)];
    const n2 = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j); return lerp(lerp(gv(i, j), gv(i + 1, j), u), lerp(gv(i, j + 1), gv(i + 1, j + 1), u), v); };
    const fbm = (x, y) => (n2(x, y) * 0.5 + n2(x * 2.1, y * 2.1) * 0.27 + n2(x * 4.3, y * 4.3) * 0.15 + n2(x * 9, y * 9) * 0.08) - 0.5;
    for (let py = 0; py < CH; py++) {
      for (let px = 0; px < CW; px++) {
        const fx = clamp(px / 4 - 0.375 + fbm(px / 40, py / 40) * 11, 0, NX - 1.001), i = fx | 0, u = fx - i;
        const fy = clamp((CH - 1 - py) / 4 - 0.375 + fbm(px / 40 + 17, py / 40 + 9) * 11, 0, NY - 1.001), j = fy | 0, v = fy - j;
        const w0 = (1 - u) * (1 - v), w1 = u * (1 - v), w2 = (1 - u) * v, w3 = u * v;
        let sum = 0, alpha = 0;
        for (let k = NZ - 1; k >= 0 && alpha < 0.98; k--) {
          const p = ((k * NY + j) * NX + i) * 2, q = p + NX * 2;
          const d = (data[p] * w0 + data[p + 2] * w1 + data[q] * w2 + data[q + 2] * w3) / 255;
          if (d < 0.01) continue;
          const light = (data[p + 1] * w0 + data[p + 3] * w1 + data[q + 1] * w2 + data[q + 3] * w3) / 255 / Math.max(d, 0.35);
          const add = (1 - Math.exp(-d * dz * 3.4)) * (1 - alpha);
          sum += Math.pow(clamp(light, 0, 1), 0.8) * add; alpha += add;
        }
        const o = (py * CW + px) * 4, l = alpha ? sum / alpha : 0;
        const h = py / CH, air = 0.08 + 0.75 * smooth((h - 0.5) / 0.3), tex = fbm(px / 18 + 5, py / 18) * 26;   // l'air bleuit la base
        img.data[o] = lerp(128 + 112 * l + tex, 119, air); img.data[o + 1] = lerp(127 + 108 * l + tex, 140, air); img.data[o + 2] = lerp(150 + 85 * l + tex, 168, air);
        img.data[o + 3] = alpha * 255 * (1 - 0.6 * smooth((h - 0.7) / 0.2));
      }
    }
    g.putImageData(img, 0, 0);
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
    cloud = new THREE.Sprite(new THREE.SpriteMaterial({ map: map, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
    // très loin à l'horizon et géant : il bouge à peine quand on marche, comme un vrai nuage
    const FAR = 320, K = FAR / CD * 1.3;                 // 1.3 = sa taille vue depuis le point d'arrivée
    cloud.scale.set(BOX.w * K, BOX.h * K, 1);
    cloud.position.set((450 - 368) * CD / F * FAR / CD, EYE + (338 - 210) * CD / F * K - 3, START - FAR);
    world.add(cloud);
  }

  // la porte noire
  { const top = atDoor(419, 228, DIST), bottom = height(DOORX, DOORZ) - 0.05;
    mesh(new THREE.PlaneGeometry(DOORW + 0.25, top.y - bottom + 0.12), flat(0xdfe2ea, { fog: false, toneMapped: false, transparent: true, opacity: 0.5 }), world, DOORX, (top.y + bottom) / 2, DOORZ - 0.02);
    mesh(new THREE.PlaneGeometry(DOORW, top.y - bottom), flat(0x000000, { fog: false, toneMapped: false }), world, DOORX, (top.y + bottom) / 2, DOORZ); }

  // ═══ LE PARC (derrière la porte noire) : en vraie 3D, voir createPark plus haut ═══
  const park = new THREE.Group(); park.position.set(HILL.x, 0, HILL.z); park.visible = false; scene.add(park);
  const parc = createPark({ park, eye: EYE, lift: PARKCAM.lift, onBed: () => goBed(), setView: (y, p) => { if (o.setView) o.setView(y, p); },
    getYaw: () => new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ').y, getPitch: () => new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ').x });
  // ─── cliquer (ou toucher, ou touche E) sur la porte à loquet ───
  let canvas = null, down = null;
  const lens = new THREE.PerspectiveCamera();
  function tryOpen(e) {
    if (state !== 'park' || !canvas) return;
    lens.copy(camera, false); lens.fov = PARKCAM.fov; lens.updateProjectionMatrix(); camera.getWorldPosition(lens.position); camera.getWorldQuaternion(lens.quaternion); lens.updateMatrixWorld(true);
    const ndc = new THREE.Vector2(0, 0);                                        // souris capturée ou touche E : le centre de l'écran
    if (e && !document.pointerLockElement) { const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); }
    if (parc.click(lens, ndc)) sound('thud');
  }
  window.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; }, true);
  window.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10 && !(e.target.closest && e.target.closest('button,a,input,select'))) tryOpen(e); down = null; }, true);
  window.addEventListener('keydown', e => { if (e.code === 'KeyE' && !e.repeat) tryOpen(null); });
  function inPark() {
    parc.stop();
    state = 'park'; hill.visible = false; park.visible = true; off.x = off.z = 0; here = null; catV = null;
    film.style.display = 'block'; film.style.opacity = 0.2; if (o.dreamMode) o.dreamMode(true);
  }

  // ─── la chambre : la sortie du métro (dreambedroom.js), un dreamcore de plus ───
  let bedPos = null, bedAcc = 0;
  // goBed(saved) : on reprend TOUJOURS là où tu étais (même lieu, mêmes x/z, même regard) :
  // la SEULE source : la sauvegarde exacte (dreamcore.save). Plus de « dernier rêve » mémorisé à part.
  function goBed(saved) {
    if (state === 'bed') return;
    const dream = saved || null;
    try { localStorage.removeItem('dreamcore.last'); } catch (e) { /* rien */ }   // ancienne copie périmée : on la supprime, elle n'est plus jamais lue
    state = 'bed'; bedPos = camera.position.clone(); here = null; catV = null; G.zone = '';
    try { localStorage.setItem(KEY, JSON.stringify({ zone: 'bed', dream: dream })); } catch (e) { /* stockage refusé */ }
    try {
      window.IllusionDream.enter(() => leave(), dream, { white: true });   // plus de « Wake up » : on n'en sort que par IllusionDream.exit() ou par RESET POSITION
      park.visible = false; film.style.display = 'none';
      say(4, 'bedArrive');
    } catch (e) { console.warn('[Dreamcore] la chambre ne démarre pas', e); leave(); }
  }

  // ─── le chat guide : il marche DEVANT toi, vers la sortie (fenêtre, puis porte noire), et parle selon l'endroit ───
  let cat = o.cat || null, catV = null, catP = null, catYaw = 0, catFall = null;
  const turnTo = (cur, goal, k) => { let d = goal - cur; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return cur + d * Math.min(1, k); };
  function moveToward(c, tx, tz, dt, speed) {
    const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
    if (d < 0.04) return 0;
    const s = Math.min(d, speed * dt); c.x += dx / d * s; c.z += dz / d * s; return s;
  }
  const WINSPOT = { x: WIN.x + 1.3, z: -hd + 1.1 };                          // où il t'attend, près de la fenêtre
  const FRAME_PTS = [onWall(178, 72, 0.01), onWall(566, 122, 0.01)];
  function guideCat(dt) {
    if (!cat || !o.place) return;
    const p = camera.position;
    cat.userData.dream = true; cat.visible = true;
    let wx, wy = 0, wz, face, moved = 0;
    if (state === 'hill') {
      const lx = p.x - HILL.x + off.x, lz = p.z - HILL.z + off.z, d = START - lz;
      if (!catV || Math.hypot(catV.x - lx, catV.z - lz) > 30) catV = { x: lx + 1, z: lz - 5 };
      let tx, tz;
      if (Math.abs(lx - roadX(d)) > 14) { tx = lx + 1.2; tz = lz - 2.5; }              // tu es loin de la route : il vient te chercher
      else if (d > DIST - 6.6) { tx = DOORX + 1.8; tz = DOORZ + 2.2; }                 // près de la porte : il t'attend à côté
      else { const a = clamp(d + 5, 0, DIST - 1.6); tx = roadX(a) + 0.9; tz = START - a; }   // sinon : 5 m devant toi, sur la route
      const ox = catV.x, oz = catV.z; moved = moveToward(catV, tx, tz, dt, 4.2);
      face = moved > 0.002 ? Math.atan2(catV.x - ox, catV.z - oz) : Math.atan2(lx - catV.x, lz - catV.z);
      wx = HILL.x + catV.x - off.x; wz = HILL.z + catV.z - off.z; wy = height(catV.x, catV.z);
    } else if (state === 'room') {
      const lx = p.x - ROOM.x, lz = p.z - ROOM.z;
      if (!catP) catP = { x: clamp(lx + 0.9, -hw + 0.5, hw - 0.5), z: clamp(lz - 1.2, -hd + 0.6, hd - 0.6) };
      const wd = Math.hypot(lx - WINSPOT.x, lz - WINSPOT.z);
      let tx = WINSPOT.x, tz = WINSPOT.z;
      if (wd > 4.5) { tx = lx + (WINSPOT.x - lx) / wd * 3; tz = lz + (WINSPOT.z - lz) / wd * 3; }
      tx = clamp(tx, -hw + 0.5, hw - 0.5); tz = clamp(tz, -hd + 0.6, hd - 0.6);
      const ox = catP.x, oz = catP.z; moved = moveToward(catP, tx, tz, dt, 3.2);
      obstacles.forEach(c => { const dx = catP.x - c.x, dz = catP.z - c.z, dd = Math.hypot(dx, dz), m = c.r + 0.3; if (dd < m && dd > 1e-4) { catP.x = c.x + dx / dd * m; catP.z = c.z + dz / dd * m; } });
      face = moved > 0.002 ? Math.atan2(catP.x - ox, catP.z - oz) : Math.atan2(lx - catP.x, lz - catP.z);
      wx = ROOM.x + catP.x; wz = ROOM.z + catP.z;
    } else {                                                                            // le parc : il reste près de toi
      const lx = p.x - park.position.x, lz = p.z - park.position.z;
      if (!catV || Math.hypot(catV.x - lx, catV.z - lz) > 8) catV = { x: lx + 0.5, z: lz - 1.1 };
      const tx = parc.zone() === 'arc' ? clamp(lx + 0.5, -0.6, 1.6) : (parc.inArc() ? clamp(lx + 0.35, -1.2, 1.3) : lx + 1.1), tz = lz - 1.1;
      const ox = catV.x, oz = catV.z; moved = moveToward(catV, tx, tz, dt, 3);
      face = moved > 0.002 ? Math.atan2(catV.x - ox, catV.z - oz) : Math.atan2(lx - catV.x, lz - catV.z);
      wx = park.position.x + catV.x; wz = park.position.z + catV.z;
    }
    catYaw = turnTo(catYaw, face, dt * 8);
    o.place(wx, wy, wz, catYaw, moved > 0.002 ? Math.min(3.2, moved / Math.max(dt, 1e-3)) : 0);
    cat.updateMatrixWorld(true);
  }

  // ─── ce que dit le guide : selon l'endroit, ce que tu regardes, ce que tu fais ───
  const G = { t: 0, cool: 6, lastTell: 0, zone: '', zoneT: 0, prev: null, walked: 0, still: 0, said: {}, inside: {}, intro: {}, doorSeen: false, longN: 0, nextWalk: 25, edgeT: 0 };
  const guideLine = key => { const arr = GUIDE[key]; if (!arr || !arr.length) return ''; return o.fresh ? o.fresh('dream:' + key, arr) : arr[Math.floor(Math.random() * arr.length)]; };
  function tell(key, gap, per) {
    if (!o.say || G.cool > 0) return false;
    if (per && G.t - (G.said[key] === undefined ? -1e9 : G.said[key]) < per) return false;
    const txt = guideLine(key); if (!txt) return false;
    G.said[key] = G.t; G.lastTell = G.t; G.cool = gap || 9; o.say(txt); return true;
  }
  function guideTick(dt, p) {
    G.t += dt; G.cool -= dt;
    if (state === 'park' && parc.inArc()) {          // pas de phrases du parc à l'intérieur ; le couloir et le métro ont les leurs
      const z = parc.zone();
      if (z === 'arc') { G.cool -= dt; G.t += dt; const lx = p.x - park.position.x - SIDE.M[0], lz = p.z - park.position.z - SIDE.M[1]; if (Math.hypot(lx, lz) < 2.6) tell('arcDoor', 8, 40); return; }
      G.t += dt; G.cool -= dt; if (G.zone !== z) { G.zone = z; G.zoneT = 0; G.prev = null; G.still = 0; G.saw = {}; }
      G.zoneT += dt;
      const mv = G.prev ? Math.hypot(p.x - G.prev.x, p.z - G.prev.z) : 0; G.prev = { x: p.x, z: p.z };
      G.still = mv / Math.max(dt, 1e-3) < 0.25 ? G.still + dt : 0;
      if (!G.saw.arrive && G.zoneT > 1.6 && tell(z + 'Arrive', 8)) G.saw.arrive = 1;
      if (z === 'hall' && !G.saw.door && p.z - park.position.z < HALL.z1 + 5 && tell('hallDoor', 8)) G.saw.door = 1;
      if (G.still > 14) tell(z + 'Idle', 10, 30);
      return;
    }
    if (G.zone !== state) { G.zone = state; G.zoneT = 0; G.prev = null; G.walked = 0; G.still = 0; G.inside = {}; G.doorSeen = false; G.longN = 0; G.nextWalk = 25; G.edgeT = 0; G.cool = Math.max(G.cool, 2.5); G.lastTell = G.t; }
    G.zoneT += dt;
    let x, z;
    if (state === 'room') { x = p.x - ROOM.x; z = p.z - ROOM.z; }
    else if (state === 'hill') { x = p.x - HILL.x + off.x; z = p.z - HILL.z + off.z; }
    else { x = p.x - park.position.x; z = p.z - park.position.z; }
    let mv = G.prev ? Math.hypot(x - G.prev.x, z - G.prev.z) : 0; if (mv > 3) mv = 0; G.prev = { x: x, z: z };
    G.walked += mv; G.still = mv / Math.max(dt, 1e-3) < 0.25 ? G.still + dt : 0;
    euler.setFromQuaternion(camera.quaternion); const yaw = euler.y, pitch = euler.x;
    const near = (id, x0, z0, r, key, per) => { const d = Math.hypot(x - x0, z - z0); if (d < r) { if (!G.inside[id] && tell(key, 8, per)) G.inside[id] = 1; } else if (d > r + 0.8) G.inside[id] = 0; };

    // arrivée dans le lieu
    const introKey = state === 'room' ? 'roomIntro' : (state === 'hill' ? 'hillArrive' : 'parkArrive');
    if (!G.intro[state] && G.zoneT > (state === 'room' ? 5 : 1.2) && tell(introKey, 8)) G.intro[state] = 1;

    if (state === 'room') {
      near('win', WIN.x, -hd + 0.5, 2.6, 'roomWindow', 40);
      near('tv', TV.x, TV.z, 2.2, 'roomTv', 45);
      eyes.forEach((e, i) => near('eye' + i, e.position.x, e.position.z, 2.8, 'roomEyes', 45));
      near('beam', left.b.x, left.b.z, 2.0, 'roomBeam', 60);
      FRAME_PTS.forEach((f, i) => near('fr' + i, f.x, f.z, 2.6, 'roomFrames', 60));
      clouds.forEach((c, i) => near('cl' + i, c.userData.x, c.userData.z, 1.9, 'roomClouds', 60));
      if (Math.abs(x) > hw - 1.3) tell('roomRubble', 8, 70);
      if (pitch > 0.6) tell('roomCeiling', 8, 60);
      if (G.still > 12) tell('roomIdle', 10, 25);
    } else if (state === 'hill') {
      const d = START - z, offRoad = Math.abs(x - roadX(d)), dd = Math.hypot(x - DOORX, z - DOORZ);
      if (G.intro.hill && !G.intro.hillHint && G.zoneT > 9 && tell('hillRoadHint', 9)) G.intro.hillHint = 1;
      if (dd < 30 && !G.doorSeen && tell('hillDoor', 8)) G.doorSeen = true;
      if (dd < 7) tell('hillDoorNear', 8, 30);
      if (offRoad > 9) tell('hillOff', 9, 35);
      if (d < -10) tell('hillBack', 9, 40);
      if (pitch > 0.25) tell('hillSky', 9, 50);
      if (G.walked > G.nextWalk && tell('hillWalk', 10)) G.nextWalk = G.walked + 28 + Math.random() * 20;
      if (G.longN < 3 && G.walked > [90, 200, 360][G.longN] && tell('hillLong', 10)) G.longN++;
      if (G.still > 14) tell(dd < 12 ? 'hillDoorNear' : 'hillIdle', 10, 25);
    } else if (state === 'park') {
      const PO = [];
      let best = null, bd = 0.11;
      PO.forEach(q => { const a = -Math.atan((q[1] - 250) / PF), dy = Math.abs(yaw - a); if (dy < bd && pitch > q[2] && pitch < q[3]) { bd = dy; best = q[0]; } });
      if (best) tell(best, 9, 45);
      if (pitch > 0.3) tell('parkSky', 9, 50);
      if (G.still > 15) tell('parkIdle', 10, 25);
    }
    if (G.t - G.lastTell > 80) tell('dreamIdle', 10, 70);       // long silence : un mot sur le dreamcore
  }

  // ═══ LA TRAPPE et son puits ═══
  const trap = new THREE.Group(); trap.visible = false; scene.add(trap);
  const HOLE = 1.5;
  const holeTex = canvasTex(256, 256, (g) => {
    for (let k = 0; k < 9; k++) {
      const s = 256 * Math.pow(0.82, k), v = Math.max(8, 62 - k * 7), x = (256 - s) / 2;
      g.fillStyle = 'rgb(' + (v + 14) + ',' + v + ',' + v + ')'; g.fillRect(x, x, s, s);
      g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 3; g.strokeRect(x, x, s, s);
    }
    for (let k = 0; k < 14; k++) puff(g, 110 + Math.random() * 36, 110 + Math.random() * 36, 12 + Math.random() * 14, 0.35, '190,180,215');
  });
  const hole = mesh(new THREE.PlaneGeometry(HOLE, HOLE), flat(0xffffff, { map: holeTex, fog: false }), trap, 0, 0.012, 0); hole.rotation.x = -Math.PI / 2;
  const plankTex = canvasTex(128, 256, (g) => {
    for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? '#8a6238' : '#9b7142'; g.fillRect(k * 32, 0, 31, 256); g.fillStyle = '#241608'; g.fillRect(k * 32 + 31, 0, 1, 256); }
    g.fillStyle = '#2b2b2e'; g.fillRect(0, 40, 128, 14); g.fillRect(0, 200, 128, 14); speckle(g, 128, 256, 700, 'rgba(220,180,130,.25)', 'rgba(30,18,6,.35)');
  });
  const flaps = [-1, 1].map(s => {
    const hinge = new THREE.Group(); hinge.position.set(s * HOLE / 2, 0.03, 0); trap.add(hinge);
    mesh(new THREE.BoxGeometry(HOLE / 2, 0.04, HOLE), flat(0xffffff, { map: plankTex, fog: false }), hinge, -s * HOLE / 4, 0, 0);
    hinge.userData.s = s; return hinge;
  });
  const shaft = mesh(new THREE.BoxGeometry(HOLE, 10, HOLE), flat(0xc0aaa6, { map: brickTex(1, 6), side: THREE.BackSide, fog: false }), trap, 0, -5.02, 0);
  shaft.material = [0, 1, 2, 3, 4, 5].map(i => i === 2 ? flat(0, { visible: false }) : i === 3 ? flat(0xbdb0d8, { map: cloudTex, side: THREE.BackSide, fog: false }) : shaft.material);   // dessus ouvert, nuages au fond
  shaft.visible = false;

  const music = createMusic();

  // ─── sons ───
  let ac = null;
  function sound(kind) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
      const t = ac.currentTime, len = kind === 'fall' ? T_FALL : 0.6, buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * len), ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); src.buffer = buf;
      if (kind === 'trap') { f.type = 'bandpass'; f.Q.value = 9; f.frequency.setValueAtTime(260, t); f.frequency.linearRampToValueAtTime(520, t + len); g.gain.setValueAtTime(0.7, t); g.gain.linearRampToValueAtTime(0, t + len); }
      else if (kind === 'fall') { f.type = 'lowpass'; f.frequency.setValueAtTime(200, t); f.frequency.exponentialRampToValueAtTime(1800, t + len); g.gain.setValueAtTime(0.05, t); g.gain.linearRampToValueAtTime(0.4, t + len * 0.85); g.gain.linearRampToValueAtTime(0, t + len); }
      else { f.type = 'lowpass'; f.frequency.value = 110; g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(0.01, t + len); }
      src.connect(f); f.connect(g); g.connect(ac.destination); src.start();
    } catch (e) { /* pas de son : tant pis */ }
  }

  // ═══ état ═══
  let state = 'house';   // house | trap | fall | land | room | window | hill
  let t = 0, staticAcc = 0, last = performance.now(), prevFog = null, prevBg = null, prevFar = 0;
  const from = new THREE.Vector3(), lines = [];
  let yaw0 = 0, pitch0 = 0, floorY = 0;
  const say = (delay, key) => lines.push({ at: delay, key: key });
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const look = (yaw, pitch, roll) => { euler.set(pitch, yaw, roll || 0); camera.quaternion.setFromEuler(euler); };
  const flash = document.createElement('div');
  flash.style.cssText = 'position:fixed;inset:0;background:#cfdcf8;pointer-events:none;z-index:8000;opacity:0';
  document.body.appendChild(flash);

  // Le Dreamcore est un monde à part : il garde sa propre position (le jeu, lui, ne connaît que la maison).
  const KEY = 'dreamcore.save';
  const spawn = z => z === 'room' ? { zone: z, x: ROOM.x, z: ROOM.z + hd - 1.2, yaw: 0, pitch: VIEW.pitch } : z === 'park' ? { zone: z, x: HILL.x, z: HILL.z, yaw: 0, pitch: 0 } : { zone: z, x: HILL.x, z: HILL.z + START, yaw: 0, pitch: 0 };
  window.__dreamSpawn = spawn;
  let resume = null, here = null, saveAcc = 0;
  try { resume = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* pas de sauvegarde */ }
  function keep(p) {
    const store = window.Illusion && window.Illusion.store;
    if (store && store.set) store.set('dreamSave', true);
    try { euler.setFromQuaternion(camera.quaternion); localStorage.setItem(KEY, JSON.stringify({ zone: state, x: p.x, y: p.y, z: p.z, ox: off.x, oz: off.z, yaw: euler.y, pitch: euler.x, pk: state === 'park' ? parc.getSave(p) : undefined })); } catch (e) { /* stockage refusé */ }
  }
  let houseWait = 0, noSave = false;
  const TRANS = ['trap', 'fall', 'land', 'window'];   // la chute, l'atterrissage, le saut par la fenêtre : on les reprend au même instant
  addEventListener('pagehide', () => { if (noSave || resume) return; if (TRANS.indexOf(state) >= 0) keepTrans(); else if (state === 'house' || state === 'room' || state === 'hill' || state === 'park') keepAll(camera.position); });
  function keepTrans() {
    const store = window.Illusion && window.Illusion.store; if (store && store.set) store.set('dreamSave', true);
    try { euler.setFromQuaternion(camera.quaternion); localStorage.setItem(KEY, JSON.stringify({ zone: state, t: t, fx: from.x, fy: from.y, fz: from.z, floorY: floorY, yaw0: yaw0, pitch0: pitch0, yaw: euler.y, pitch: euler.x })); } catch (e) { /* stockage refusé */ }
  }
  function resumeTrans(q) {
    from.set(q.fx, q.fy, q.fz); floorY = q.floorY; yaw0 = q.yaw0; pitch0 = q.pitch0; catFall = null; lines.length = 0;
    trap.position.set(from.x - Math.sin(yaw0) * 0.35, floorY, from.z - Math.cos(yaw0) * 0.35);
    if (cat && o.place) cat.userData.dream = true;
    if (o.dreamMode) o.dreamMode(true);
    if (q.zone === 'trap') { flaps.forEach(f => { f.rotation.z = 0; f.visible = true; }); trap.visible = true; shaft.visible = false; state = 'trap'; }
    else if (q.zone === 'fall') { flaps.forEach(f => { f.rotation.z = f.userData.s * 1.5; f.visible = true; }); trap.visible = true; shaft.visible = true; state = 'fall'; }
    else if (q.zone === 'land') { trap.visible = false; inRoom(); state = 'land'; }
    else { inRoom(); state = 'window'; }
    t = Number.isFinite(q.t) ? q.t : 0;
  }
  function keepAll(p) {
    if (state !== 'house') { keep(p); return; }
    try { euler.setFromQuaternion(camera.quaternion); localStorage.setItem(KEY, JSON.stringify({ zone: 'house', x: p.x, y: p.y, z: p.z, yaw: euler.y, pitch: euler.x })); } catch (e) { /* stockage refusé */ }
  }
  function put(q) {
    if (q.zone === 'hill') { off.x = q.ox || 0; off.z = q.oz || 0; }
    camera.position.set(q.x, q.zone === 'park' ? (Number.isFinite(q.y) ? q.y : EYE) : (q.zone === 'room' ? EYE : height(q.x - HILL.x + off.x, q.z - HILL.z + off.z) + EYE), q.z);
    if (o.setView) o.setView(q.yaw, q.pitch);
    here = { x: q.x, z: q.z };
  }
  function inRoom() { state = 'room'; room.visible = true; film.style.display = 'block'; film.style.opacity = 1; catP = null; if (o.dreamMode) o.dreamMode(true); }
  function inHill() {
    film.style.display = 'block'; film.style.opacity = 0.45;
    state = 'hill'; room.visible = false; hill.visible = true; off.x = off.z = 0; catV = null; if (o.dreamMode) o.dreamMode(true); if (!cloud) buildCloud();
    prevFog = scene.fog; prevBg = scene.background; scene.fog = null;
    if (camera.far < 800) { prevFar = camera.far; camera.far = 800; camera.updateProjectionMatrix(); }
  }
  function fall() {
    if (state !== 'house') return;
    const p = camera.position;
    console.log('[Dreamcore] trappe sous x=' + p.x.toFixed(1) + ' z=' + p.z.toFixed(1));
    from.copy(p); floorY = p.y - EYE;
    euler.setFromQuaternion(camera.quaternion); yaw0 = euler.y; pitch0 = euler.x;
    trap.position.set(from.x - Math.sin(yaw0) * 0.35, floorY, from.z - Math.cos(yaw0) * 0.35);
    flaps.forEach(f => { f.rotation.z = 0; f.visible = true; }); trap.visible = true; shaft.visible = false;
    state = 'trap'; t = 0; lines.length = 0; sound('trap');
    catFall = null;
    if (cat && o.place) {                                  // le chat saute à côté de toi, au bord du trou, et tombe avec toi
      const sy = Math.sin(yaw0), cy = Math.cos(yaw0), rx = cy, rz = -sy, fx = -sy, fz = -cy;
      const tx = trap.position.x + rx * 0.42 + fx * 0.15, tz = trap.position.z + rz * 0.42 + fz * 0.15;
      let sx = cat.position.x, sz = cat.position.z;
      if (Math.hypot(sx - tx, sz - tz) > 5) { sx = tx + rx * 2.4; sz = tz + rz * 2.4; }
      catFall = { sx: sx, sz: sz, tx: tx, tz: tz }; cat.userData.dream = true; if (o.dreamMode) o.dreamMode(true);
    }
    say(0.3, 'fallStart');
  }

  // placé juste avant le dessin : c'est nous qui avons le dernier mot sur la caméra pendant la chute
  function animate(dt) {
    const p = camera.position;
    if (state === 'trap') {
      t += dt; const k = smooth(t / T_TRAP), open = smooth((t - 0.3) / 0.35);
      flaps.forEach(f => { f.rotation.z = f.userData.s * open * 1.5; });
      shaft.visible = open > 0.05;
      const shake = t < 0.35 ? Math.sin(t * 90) * 0.015 : 0;
      p.set(from.x + (trap.position.x - from.x) * smooth((t - 0.55) / 0.35) + shake, from.y, from.z + (trap.position.z - from.z) * smooth((t - 0.55) / 0.35));
      look(yaw0, pitch0 + (-1.25 - pitch0) * k);
      if (cat && catFall && o.place) { const kk = smooth((t - 0.05) / 0.5); o.place(catFall.sx + (catFall.tx - catFall.sx) * kk, floorY + Math.sin(kk * Math.PI) * 0.22, catFall.sz + (catFall.tz - catFall.sz) * kk, Math.atan2(catFall.tx - catFall.sx, catFall.tz - catFall.sz), kk < 1 ? 2.8 : 0); }
      if (t >= T_TRAP) { state = 'fall'; t = 0; sound('fall'); say(0.2, 'fallMid'); }
    } else if (state === 'fall') {
      t += dt; const k = clamp(t / T_FALL, 0, 1);
      p.set(trap.position.x, from.y - 9 * k * k, trap.position.z);
      if (p.y < floorY + 0.1) flaps.forEach(f => { f.visible = false; });
      look(yaw0 + k * 0.5, -1.25, Math.sin(t * 7) * 0.12);
      if (cat && catFall && o.place) { o.place(catFall.tx, floorY - 9 * k * k, catFall.tz, Math.atan2(trap.position.x - catFall.tx, trap.position.z - catFall.tz), 0); cat.rotation.z = Math.sin(t * 8) * 0.5; cat.rotation.x = k * 0.9; }   // il tombe en tournoyant
      if (t >= T_FALL) {
        state = 'land'; t = 0; trap.visible = false;
        inRoom(); state = 'land'; catFall = null;
        p.set(ROOM.x, H - 0.25, ROOM.z + hd - 1.2);
        if (o.setView) o.setView(0, 0);
      }
    } else if (state === 'land') {
      t += dt; const k = clamp(t / 0.35, 0, 1), back = smooth((t - 0.35) / (T_LAND - 0.35));
      const y = k < 1 ? H - 0.25 + (1.05 - (H - 0.25)) * k * k : 1.05 + (EYE - 1.05) * back;
      p.set(ROOM.x, y, ROOM.z + hd - 1.2);
      look(0, VIEW.pitch - 0.6 * (1 - smooth(t / T_LAND)), 0.1 * (1 - back));
      if (k >= 1 && t - dt < 0.35) sound('thud');
      if (cat && o.place) { const cx = ROOM.x + 0.9, cz = ROOM.z + hd - 2.4, cy = k < 1 ? (H - 0.4) * (1 - k * k) : 0; o.place(cx, cy, cz, Math.atan2(p.x - cx, p.z - cz), 0); cat.rotation.x = 0; cat.rotation.z = 0.4 * (1 - clamp(t / 0.6, 0, 1)) * Math.sin(t * 10); }   // il atterrit à côté de toi
      if (t >= T_LAND) { state = 'room'; if (cat) { cat.rotation.x = 0; cat.rotation.z = 0; } catP = null; if (o.setView) o.setView(0, VIEW.pitch); say(0.3, 'land'); }
    } else if (state === 'window') {
      t += dt; const k = smooth(t / 0.8);
      p.set(from.x + (ROOM.x + WIN.x - from.x) * k, from.y + (WIN.y - from.y) * k, from.z + (ROOM.z - hd + 0.35 - from.z) * k);
      look(0, 0);
      flash.style.opacity = smooth((t - 0.45) / 0.35);
      if (t >= 0.85) {
        inHill(); t = 0; p.set(HILL.x, height(0, START) + EYE, HILL.z + START);
        if (o.setView) o.setView(0, 0);
        if (o.moveCat) o.moveCat(HILL.x + 2.2, HILL.z + START - 6);
      }
    } else if (state === 'hill') {
      if (t < 1) { t += dt; flash.style.opacity = 1 - smooth(t / 0.6); }
      const lx = p.x - HILL.x, lz = p.z - HILL.z;
      p.y = height(lx + off.x, lz + off.z) + EYE;
      sky.position.set(lx, 0, lz);
      groundMat.uniforms.uCenter.value.set(lx, lz); groundMat.uniforms.uOff.value.set(off.x, off.z);
      world.position.set(-off.x, 0, -off.z);
      hill.updateMatrixWorld(true);
    } else if (state === 'park') {
      if (t < 1) { t += dt; flash.style.opacity = 1 - smooth(t / 0.6); }
      parc.step(dt, p); here = { x: p.x, z: p.z };
    } else if (state === 'bed') {      // la chambre tourne dans son propre canvas : le jeu dessous reste figé
      p.copy(bedPos);
    } else return;
    camera.updateMatrixWorld(true);
  }

  const hidden = [], showAll = () => { while (hidden.length) hidden.pop().visible = true; };
  let lastDraw = performance.now(), tilted = false, gameFov = 0;
  const straight = new THREE.Quaternion();
  const before = scene.onBeforeRender;
  scene.onBeforeRender = function (renderer, s, cam, target) {
    if (before) before.call(this, renderer, s, cam, target);
    canvas = renderer.domElement;
    if (cam !== camera) return;                       // miroirs, télé, judas : on ne touche à rien
    const now = performance.now(), dt = Math.min(0.05, (now - lastDraw) / 1000); lastDraw = now;
    animate(dt);
    showAll();
    if (state === 'room' || state === 'hill' || state === 'park') guideCat(dt);
    if (state === 'hill' || state === 'park') scene.children.forEach(c => { if (c.visible && !c.isLight && c !== cat && c !== hill && c !== park && c !== camera && c !== trap && c !== room) { c.visible = false; hidden.push(c); } });
    if (state === 'room' || state === 'hill' || state === 'park') {
      const r = renderer.domElement.getBoundingClientRect();
      Object.assign(film.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
      straight.copy(camera.quaternion); gameFov = camera.fov; tilted = true;
      camera.fov = state === 'room' ? VIEW.fov : (state === 'park' ? PARKCAM.fov : HILLFOV); camera.updateProjectionMatrix(); camera.rotateZ(state === 'room' ? VIEW.roll : 0); camera.updateMatrixWorld(true);
    }
  };
  const after = scene.onAfterRender;
  scene.onAfterRender = function (renderer, s, cam, target) {
    if (after) after.call(this, renderer, s, cam, target);
    if (cam === camera) showAll();
    if (tilted && cam === camera) { tilted = false; camera.fov = gameFov; camera.updateProjectionMatrix(); camera.quaternion.copy(straight); camera.updateMatrixWorld(true); }
  };

  function collideRoom(p) {
    let x = clamp(p.x - ROOM.x, -hw + RAD, hw - RAD), z = clamp(p.z - ROOM.z, -hd + RAD, hd - RAD);
    obstacles.forEach(c => { const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + RAD; if (d < m && d > 1e-4) { x = c.x + dx / d * m; z = c.z + dz / d * m; } });
    p.x = ROOM.x + x; p.z = ROOM.z + z;
  }

  // bouton RESET POSITION : on quitte le rêve (où qu'on soit) pour revenir dans la maison normale
  function leave() {
    music.stop();
    try { if (window.IllusionDream && window.IllusionDream.leave) window.IllusionDream.leave(); } catch (e) { /* pas de chambre */ }
    parc.stop();
    try { localStorage.removeItem(KEY); } catch (e) {}
    if (state === 'hill' || state === 'park' || state === 'bed') { scene.fog = prevFog; if (prevFar) { camera.far = prevFar; camera.updateProjectionMatrix(); prevFar = 0; } }
    state = 'house'; resume = null; here = null; lines.length = 0;
    showAll(); room.visible = hill.visible = park.visible = trap.visible = false;
    if (cat) { cat.position.y = 0; cat.rotation.x = cat.rotation.z = 0; cat.userData.dream = false; }
    catV = null; catP = null; catFall = null; G.zone = ''; if (o.dreamMode) o.dreamMode(false);
    film.style.display = 'none'; flash.style.opacity = 0;
    if (o.moveCat) o.moveCat(0.95, -11.45);       // le chat retourne près de la porte
  }

  // pour revenir à la maison / recommencer une partie : IllusionDreamcore.reset() dans la console
  window.IllusionDreamcore = { leave, parkLift(v) { parc.uLift.value = v; return v; }, reset() { noSave = true; try { localStorage.removeItem(KEY); localStorage.removeItem('dreamcore.last'); } catch (e) {} location.reload(); } };
  return {
    fall,
    active: () => state !== 'house',
    line: key => guideLine(key),
    update() {
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
      const p = camera.position;
      if (state === 'room' || state === 'hill' || state === 'park') music.play(MUSIC[state === 'park' ? parc.zone() : state] || null);   // la musique suit le lieu
      else if (state === 'house' || state === 'bed') music.play(null);
      if (state === 'house') {   // on reprend exactement où on était
        if (resume && resume.zone === 'house') {
          if (++houseWait > 30) {   // on laisse la maison finir de se placer
            camera.position.set(resume.x, resume.y, resume.z); if (o.setView) o.setView(resume.yaw, resume.pitch); resume = null;
          }
          return;
        }
        if (!resume && (saveAcc += dt) > 0.4) { saveAcc = 0; keepAll(camera.position); }
        if (resume && TRANS.indexOf(resume.zone) >= 0) {   // rechargé en pleine chute : on reprend au même instant, au même endroit
          if (++houseWait > 30) { const q = resume; resume = null; G.intro = { room: 1, hill: 1, hillHint: 1, park: 1 }; resumeTrans(q); }
          return;
        }
        if (resume && (resume.zone === 'room' || resume.zone === 'hill' || resume.zone === 'park' || resume.zone === 'bed')) {
          const q = resume; resume = null; G.intro = { room: 1, hill: 1, hillHint: 1, park: 1 };   // partie reprise : pas de « bienvenue »
          // même lieu, même position, même regard
          if (q.zone === 'room') { inRoom(); put(q); } else { inHill(); t = 1; if (q.zone === 'hill') put(q); else { inPark(); if (q.zone === 'park') { put(q); parc.setSave(q.pk, camera.position); here = { x: q.x, z: q.z }; } else { put(spawn('park')); goBed(q.dream); } } }
        }
        return;
      }
      // saut brutal (bouton de remise en place, position de la maison rechargée) : retour au point d'arrivée DU RÊVE
      if ((state === 'room' || state === 'hill' || state === 'park') && here && Math.hypot(p.x - here.x, p.z - here.z) > 2) { parc.stop(); put(spawn(state)); }
      for (let i = lines.length - 1; i >= 0; i--) if ((lines[i].at -= dt) <= 0) { const l = lines.splice(i, 1)[0], txt = guideLine(l.key); if (txt && o.say) { o.say(txt); G.cool = Math.max(G.cool, 7); G.lastTell = G.t; } }
      if (state === 'room' || state === 'hill' || state === 'park') guideTick(dt, p);
      if (room.visible) {
        const s = now / 1000;
        clouds.forEach(c => { const u = c.userData; c.position.x = u.x + Math.sin(s * 0.14 + u.ph) * 0.12; c.position.z = u.z + Math.cos(s * 0.11 + u.ph) * 0.12; });
        eyes.forEach(e => { const u = e.userData; if ((u.t -= dt) < 0) { u.t = 2 + Math.random() * 6; u.b = 0.16; } if (u.b > 0) { u.b -= dt; e.scale.y = 0.1; } else e.scale.y = 1; });
        if ((staticAcc += dt) > 0.08) { staticAcc = 0; drawStatic(); }
      }
      if (state === 'room') {
        collideRoom(p);
        if (Math.abs(p.x - ROOM.x - WIN.x) < 1.1 && p.z - ROOM.z < -hd + 0.8) { state = 'window'; t = 0; from.copy(p); say(0.1, 'windowGo'); }
      } else if (state === 'hill') {
        let vx = p.x - HILL.x + off.x, vz = p.z - HILL.z + off.z;
        // traverser la porte noire : on arrive dans le parc
        if (Math.abs(vx - DOORX) < DOORW / 2 && vz < DOORZ + 1.2 && vz > DOORZ - 0.5) {
          inPark(); t = 0; flash.style.opacity = 1; p.set(HILL.x, EYE, HILL.z);
          if (o.setView) o.setView(0, 0.1);
          return;
        }
        const sx = p.x - HILL.x, sz = p.z - HILL.z - START;
        if (Math.hypot(sx, sz) > 5) { off.x += sx; off.z += sz; p.x -= sx; p.z -= sz; }
      }
      if (state === 'room' || state === 'hill' || state === 'park') {
        here = { x: p.x, z: p.z };
        if ((saveAcc += dt) > 0.4) { saveAcc = 0; keep(p); }
      } else { here = null; if (TRANS.indexOf(state) >= 0 && (saveAcc += dt) > 0.4) { saveAcc = 0; keepTrans(); } }
    }
  };
}

// ════════════════════════════════════════════════════════════════════════════════════════
// ═══ LA CHAMBRE DU RÊVE (ex places/dreambedroom.js, fusionnée ici) ═══
// Dreamcore de plus, après le métro : son propre canvas plein écran posé par-dessus le jeu.
// Pas de « Wake up » : on en sort par window.IllusionDream.exit() ou .leave() (RESET POSITION).
// ════════════════════════════════════════════════════════════════════════════════════════
// BAD THERAPIST — LE RÊVE (places/immeuble/dreambedroom.js)
// Remplace l'ancienne page mini_world/dreambedroom/index.html (« Last Memory »).
// Quand le joueur s'endort dans bedroom.js, apartment.js appelle
//     window.IllusionDream.enter(callbackReveil)
// Le rêve a sa propre scène, sa propre caméra et son propre canvas plein écran, posé PAR-DESSUS le jeu
// (le jeu reste chargé dessous : on revient exactement où on s'est couché).
// C'est un DREAMCORE comme les autres : plus de bouton « Wake up », plus de touche Échap.
// On en sort par window.IllusionDream.exit() (fondu au noir, la musique s'arrête, puis callbackReveil())
// ou par window.IllusionDream.leave() (sortie immédiate, sans callback ; utilisé par RESET POSITION).
// Dans la suite du dreamcore (sortie du métro de dreamcore.js), il est lancé par IllusionDream.enter(cb).
// Musique : audio/ilovetoile.mp3 (volume et muet suivent audio-manager.js).
// Three.js r128, comme le jeu : le rendu est identique à l'ancienne page.

const BED_CSS = `
#dream-ui{position:fixed;inset:0;z-index:15;display:none;background:#000;touch-action:none;user-select:none;-webkit-user-select:none}
#dream-ui canvas{display:block;position:absolute;inset:0}
#dv{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,transparent 55%,rgba(0,0,0,.35) 100%)}
#dj,#dk{position:fixed;width:120px;height:120px;margin:-60px 0 0 -60px;border-radius:50%;border:2px solid rgba(255,255,255,.4);background:rgba(255,255,255,.08);opacity:.45;display:none;pointer-events:none}
#dj i,#dk i{position:absolute;left:35px;top:35px;width:50px;height:50px;border-radius:50%;background:rgba(255,255,255,.45)}
#dream-cover{position:absolute;inset:0;background:#000;pointer-events:none;z-index:4}
`;

let bedApi = null;

function buildBedroom() {
const style = document.createElement('style');
style.textContent = BED_CSS;
document.head.appendChild(style);

const ui = document.createElement('div');
ui.id = 'dream-ui';
ui.innerHTML = '<div id="dv"></div><div id="dj"><i></i></div><div id="dk"><i></i></div>' +
    '<div id="dream-cover"></div>';
document.body.appendChild(ui);
const cover = ui.querySelector('#dream-cover');

const music = document.createElement('audio');
music.id = 'dream-music';
music.loop = true;
music.preload = 'auto';
music.src = 'audio/ilovetoile.mp3';
document.body.appendChild(music);

let active = false, waking = false, onWakeCb = null, musicTimer = null;
function setActive(v) { active = v; if (window.IllusionDream) window.IllusionDream.active = v; }

// ───────────── le monde de rêve (ancien index.html, inchangé) ─────────────
const R=(()=>{let s=11;return()=>(s=(s*16807)%2147483647)/2147483647})(),rr=(a,b)=>a+(b-a)*R();
const M=THREE.MathUtils,ss=(x,a,b)=>M.smoothstep(x,a,b);
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));renderer.autoClear=false;
ui.insertBefore(renderer.domElement,ui.firstChild);
const scene=new THREE.Scene();scene.fog=new THREE.FogExp2(0xffa050,.0022);
const cam=new THREE.PerspectiveCamera(72,1,.1,4000);cam.rotation.order='YXZ';
const world=new THREE.Group();scene.add(world);

// textures & matériaux
const cv=document.createElement('canvas');cv.width=cv.height=16;{const x=cv.getContext('2d');for(let i=0;i<16;i++)for(let j=0;j<16;j++){const v=180+(R()*75|0);x.fillStyle=`rgb(${v},${v},${v})`;x.fillRect(i,j,1,1)}}
const tx=new THREE.CanvasTexture(cv);tx.magFilter=tx.minFilter=THREE.NearestFilter;
const L=(c,m)=>new THREE.MeshLambertMaterial({color:c,map:m||null});
const BOX=new THREE.BoxGeometry(1,1,1),D=new THREE.Object3D();
function inst(list,mat){const m=new THREE.InstancedMesh(BOX,mat,list.length);list.forEach((b,i)=>{D.position.set(b[0],b[1],b[2]);D.scale.set(b[3]||1,b[4]||1,b[5]||1);D.updateMatrix();m.setMatrixAt(i,D.matrix);if(b[6])m.setColorAt(i,b[6])});m.frustumCulled=false;world.add(m);return m}

// arbre paradisiaque
const ob=[],Z0=-40,tp=[],ti=[],tu=[],V=(x,y,z)=>new THREE.Vector3(x,y,z);
const trunk=new THREE.CatmullRomCurve3([V(0,-.5,0),V(0,3,0),V(3.2,7,.8),V(-2.8,12,-.8),V(2.8,17,.6),V(-2.2,21,0),V(-5,25,1.2)]);
let tc0=0,tg0=0;while(trunk.getPoint(tc0).y<3.4&&tc0<1)tc0+=.001;while(trunk.getPoint(tg0).y<1.6&&tg0<1)tg0+=.001;
const TF=trunk.computeFrenetFrames(60,false),i0=Math.round(tg0*60),a0=Math.atan2(TF.binormals[i0].z,TF.normals[i0].z),
flip=(-Math.sin(a0)*TF.normals[i0].x+Math.cos(a0)*TF.binormals[i0].x)<0;
function tube(c,r0,r1,n,m,zn){const fr=c.computeFrenetFrames(n,false),b=tp.length/3,uo=zn?.5-a0/6.283:R();
 for(let i=0;i<=n;i++){const t=i/n,p=c.getPoint(t),r=M.lerp(r0,r1,t)*(1+1.4*Math.exp(-t*(zn?20:25))),N=fr.normals[i],B=fr.binormals[i],
  v=zn?(t<tc0?.75*t/tc0:.75+.25*(t-tc0)/(1-tc0)):.78+.22*t;
  for(let j=0;j<=m;j++){const a=j/m*6.283,q=Math.sin(a)*r,o=Math.cos(a)*r;tp.push(p.x+o*N.x+q*B.x,Math.max(0,p.y+o*N.y+q*B.y),p.z+o*N.z+q*B.z);tu.push(j/m+uo,v)}}
 for(let i=0;i<n;i++)for(let j=0;j<m;j++){const a=b+i*(m+1)+j,d=a+m+1;ti.push(a,d,a+1,d,d+1,a+1)}}
tube(trunk,.75,.28,60,12,1);
const lp=[],lc=[],ls=[],lw=[],lph=[],cols=[[.5,.78,.3]];
function leaf(x,y,z,w){if(y<.35)return;const c=cols[0],k=.72+.5*R();lp.push(x,y,z);lc.push(c[0]*k,c[1]*k,c[2]*k);ls.push(.25+.35*R());lw.push(w);lph.push(R()*6.283)}
for(let i=0;i<18;i++){const t0=.35+R()*.65,p0=trunk.getPoint(t0),a=R()*6.283,L=rr(7,15)*(1.2-t0*.4),cx=Math.cos(a),cz=Math.sin(a),u=rr(1,5);
 const bc=new THREE.CatmullRomCurve3([p0,V(p0.x+cx*L*.35,p0.y+u,p0.z+cz*L*.35),V(p0.x+cx*L*.7,p0.y+u*.9,p0.z+cz*L*.7),V(p0.x+cx*L,p0.y+u*.2-rr(0,2),p0.z+cz*L)]);
 tube(bc,rr(.1,.2)*(1.2-t0*.5),.03,24,6,0);
 for(let k=0;k<17;k++){const t=.25+.75*k/16,q=bc.getPoint(t);
  for(let s=0;s<3;s++){const len=rr(2.5,11)*(.5+t*.6),ph=R()*6.283;
   for(let m=0;m*.38<len;m++)leaf(q.x+Math.sin(m*.3+ph)*.3+rr(-.2,.2),q.y-m*.38,q.z+Math.cos(m*.25+ph)*.3+rr(-.2,.2),Math.min(1,m*.38/9)+.1)}
  for(let s=0;s<6;s++)leaf(q.x+rr(-1.3,1.3),q.y+rr(-.8,1),q.z+rr(-1.3,1.3),.1)}}
const treeG=new THREE.Group();treeG.position.z=Z0;world.add(treeG);
const W=2048,HH=1024;
const bc=document.createElement('canvas'),bu=document.createElement('canvas');
bc.width=bu.width=W;
bc.height=bu.height=HH;

{
 const x=bc.getContext('2d'),y=bu.getContext('2d');

 x.fillStyle='rgb(48,40,35)';
 x.fillRect(0,0,W,HH);

 y.fillStyle='rgb(150,150,150)';
 y.fillRect(0,0,W,HH);

 // écorce
 for(let i=0;i<1400;i++){
   const px=R()*W,w=1+R()*4,l=60+R()*500,py=R()*HH,g=R()<.5;
   for(const o of[-W,0,W]){
     x.fillStyle=g?'rgba(90,78,66,.35)':'rgba(10,8,6,.35)';
     x.fillRect(px+o,py,w,l);
     y.fillStyle=g?'rgba(200,200,200,.5)':'rgba(60,60,60,.5)';
     y.fillRect(px+o,py,w,l);
   }
 }

 // gravure qui suit le tronc
 const ec=x=>{

   x.save();

   // zone autour de la partie basse du tronc
   const cx=W*.5;
   const cy=(1-.75*tg0/tc0)*HH;

   x.translate(cx,cy);

   // le texte suit l'inclinaison locale du tronc
   const p1=trunk.getPoint(Math.max(0,tg0-.035));
   const p2=trunk.getPoint(Math.min(1,tg0+.035));
   const ang=Math.atan2(p2.x-p1.x,p2.y-p1.y);

   x.rotate(-ang);

   x.textAlign='center';
   x.textBaseline='middle';

   // profondeur de gravure
x.fillStyle='rgba(255,225,180,.95)';

   x.font='bold 105px Georgia,"Times New Roman",serif';
   x.fillText('I',0,-105);

   x.font='bold 105px Georgia,"Times New Roman",serif';

   x.font='bold 78px Georgia,"Times New Roman",serif';
   x.fillText('Étoile',0,105);

   // petit reflet sur le bord de la gravure
   x.globalAlpha=.35;
   x.translate(2,2);
   x.fillStyle='rgb(255,210,165)';

   x.font='bold 105px Georgia,"Times New Roman",serif';
   x.fillText('I',0,-105);

   x.font='bold 105px Georgia,"Times New Roman",serif';

   x.font='bold 78px Georgia,"Times New Roman",serif';
   x.fillText('Étoile',0,105);

   x.restore();
 };

 ec(x);

 // correspondance bump map
 {
   const cx=W*.5;
   const cy=(1-.75*tg0/tc0)*HH;

   y.save();
   y.translate(cx,cy);

   const p1=trunk.getPoint(Math.max(0,tg0-.035));
   const p2=trunk.getPoint(Math.min(1,tg0+.035));
   y.rotate(-Math.atan2(p2.x-p1.x,p2.y-p1.y));

   y.textAlign='center';
   y.textBaseline='middle';
   y.fillStyle='rgb(5,5,5)';

   y.font='bold 105px Georgia,"Times New Roman",serif';
   y.fillText('I',0,-105);

   y.font='bold 105px Georgia,"Times New Roman",serif';

   y.font='bold 78px Georgia,"Times New Roman",serif';
   y.fillText('Étoile',0,105);

   y.restore();
 }
}

const tg=new THREE.BufferGeometry();
tg.setAttribute('position',new THREE.Float32BufferAttribute(tp,3));
tg.setAttribute('uv',new THREE.Float32BufferAttribute(tu,2));
tg.setIndex(ti);
tg.computeVertexNormals();

const tm=new THREE.CanvasTexture(bc);
const bm=new THREE.CanvasTexture(bu);

tm.wrapS=bm.wrapS=THREE.RepeatWrapping;

const bark=new THREE.Mesh(
 tg,
 new THREE.MeshPhongMaterial({
   map:tm,
   bumpMap:bm,
   bumpScale:2.5,
   shininess:5,
   specular:0x111111,
   side:THREE.DoubleSide
 })
);

bark.frustumCulled=false;
treeG.add(bark);

// Gravure lumineuse indépendante de l'éclairage jour/nuit
const glowCv=document.createElement('canvas');
glowCv.width=W; glowCv.height=HH;
{
 const g=glowCv.getContext('2d');
 g.clearRect(0,0,W,HH);
 g.save();

 const cx=W*.5;
 const cy=(1-.75*tg0/tc0)*HH;
 g.translate(cx,cy);

 const p1=trunk.getPoint(Math.max(0,tg0-.035));
 const p2=trunk.getPoint(Math.min(1,tg0+.035));
 g.rotate(-Math.atan2(p2.x-p1.x,p2.y-p1.y));

 g.textAlign='center';
 g.textBaseline='middle';
 g.shadowColor='rgba(255,190,105,.9)';
 g.shadowBlur=18;
 g.fillStyle='rgba(255,220,160,.92)';

 g.font='bold 105px Georgia,"Times New Roman",serif';
 g.fillText('I',0,-105);

 g.font='bold 78px Georgia,"Times New Roman",serif';
 g.fillText('Étoile',0,105);

 g.restore();
}
const glowTx=new THREE.CanvasTexture(glowCv);
const glowMat=new THREE.MeshBasicMaterial({
 map:glowTx,
 transparent:true,
 depthWrite:false,
 blending:THREE.AdditiveBlending,
 side:THREE.DoubleSide
});
const glowBark=new THREE.Mesh(tg,glowMat);
glowBark.frustumCulled=false;
glowBark.renderOrder=2;
treeG.add(glowBark);

// ═══ LE CŒUR DE L'ARBRE : le « ♥ » gravé devient un vrai cœur qu'on touche. Il s'enfonce, rougit, puis tout fond en blanc. ═══
// Un décalque posé sur le tronc, au pixel près de la gravure (même repère u/v que tube()) : rien d'autre à aligner.
const heartApi = (() => {
  const clampH = (v, a, b) => Math.max(a, Math.min(b, v));
  const frames = t => { const f = clampH(t * 60, 0, 59.999), i = Math.floor(f), k = f - i;
    return [TF.normals[i].clone().lerp(TF.normals[i + 1], k).normalize(), TF.binormals[i].clone().lerp(TF.binormals[i + 1], k).normalize()]; };
  const surf = (t, a, lift) => { const [Nn, Bb] = frames(t), r = M.lerp(.75, .28, t) * (1 + 1.4 * Math.exp(-t * 20)) + (lift || 0), p = trunk.getPoint(t);
    return { p: p.clone().addScaledVector(Nn, Math.cos(a) * r).addScaledVector(Bb, Math.sin(a) * r), n: Nn.clone().multiplyScalar(Math.cos(a)).addScaledVector(Bb, Math.sin(a)).normalize() }; };
  const p1 = trunk.getPoint(Math.max(0, tg0 - .035)), p2 = trunk.getPoint(Math.min(1, tg0 + .035)), ang = Math.atan2(p2.x - p1.x, p2.y - p1.y);
  const S = 256, C = document.createElement('canvas'); C.width = C.height = S;
  const g = C.getContext('2d'), tex = new THREE.CanvasTexture(C);
  // grille du décalque : S×S pixels de la grande texture du tronc, autour de la gravure
  const NG = 14, pos = [], uvs = [], idx = [], k2t = tc0 / (.75 * HH);
  for (let j = 0; j <= NG; j++) for (let i = 0; i <= NG; i++) {
    const dx = (i / NG - .5) * S, dy = (j / NG - .5) * S, s = surf(clampH(tg0 - dy * k2t, 0, 1), a0 + dx * 6.2832 / W, .006);
    pos.push(s.p.x, s.p.y, s.p.z); uvs.push(i / NG, 1 - j / NG); }
  for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) { const a = j * (NG + 1) + i, b = a + 1, c = a + NG + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  mesh.frustumCulled = false; mesh.renderOrder = 3; treeG.add(mesh);
  const c0 = surf(tg0, a0, 0), center = c0.p.clone().add(treeG.position), out = c0.n.clone();
  const path = s => { g.beginPath(); g.moveTo(0, 38 * s); g.bezierCurveTo(-8 * s, 30 * s, -52 * s, 8 * s, -50 * s, -18 * s); g.bezierCurveTo(-48 * s, -42 * s, -14 * s, -52 * s, 0, -26 * s);
    g.bezierCurveTo(14 * s, -52 * s, 48 * s, -42 * s, 50 * s, -18 * s); g.bezierCurveTo(52 * s, 8 * s, 8 * s, 30 * s, 0, 38 * s); g.closePath(); };
  let k = 0, pulse = 0, acc = 9, dirty = true;
  function draw() {
    g.clearRect(0, 0, S, S); g.save(); g.translate(S / 2, S / 2); g.rotate(-ang);
    const glow = .55 + .45 * Math.sin(pulse * 2.4), mix = (a, b) => Math.round(a + (b - a) * k), sc = 1 - .1 * k;
    g.shadowColor = k > 0 ? 'rgba(255,40,60,.9)' : 'rgba(255,190,105,' + (.65 + .3 * glow) + ')'; g.shadowBlur = 18 + 14 * (k > 0 ? k : glow);
    g.fillStyle = 'rgb(' + mix(255, 205) + ',' + mix(220, 14) + ',' + mix(160, 40) + ')'; path(sc); g.fill();
    g.restore(); tex.needsUpdate = true; dirty = false;
  }
  draw();
  return {
    center, out, hearts: mesh,
    reset() { k = 0; dirty = true; acc = 9; },
    press(v) { if (Math.abs(v - k) > .02 || (v >= 1 && k < 1)) { k = v; dirty = true; } },
    update(dt) { pulse += dt; acc += dt; if (k === 0 && acc > .12) { acc = 0; dirty = true; } if (dirty) draw(); },
    // le rayon passe-t-il sur le cœur, assez près pour le toucher ?
    hit(ray) { const to = center.clone().sub(ray.origin), al = to.dot(ray.direction); if (al < .2 || to.length() > 7) return false;
      if (ray.direction.dot(out) > -.05) return false; return to.addScaledVector(ray.direction, -al).length() < .55; }
  };
})();


const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.Float32BufferAttribute(lp,3));lg.setAttribute('aC',new THREE.Float32BufferAttribute(lc,3));
lg.setAttribute('aS',new THREE.Float32BufferAttribute(ls,1));lg.setAttribute('aW',new THREE.Float32BufferAttribute(lw,1));lg.setAttribute('aP',new THREE.Float32BufferAttribute(lph,1));
const leafU={uT:{value:0},uK:{value:0},uS:{value:700}};
const leaves=new THREE.Points(lg,new THREE.ShaderMaterial({uniforms:leafU,transparent:true,depthWrite:false,
vertexShader:`attribute vec3 aC;attribute float aS,aW,aP;uniform float uT,uS,uK;varying vec3 vC;
void main(){vec3 p=position;float w=aW*aW+.15;
p.x+=(sin(uT*.9+aP+p.y*.25)*.35+sin(uT*.35+p.z*.2)*.2)*w;p.z+=cos(uT*.7+aP*1.3+p.y*.2)*.3*w;p.y+=sin(uT*1.3+aP)*.05;
vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=aS*uS/-mv.z;
vC=aC*(.88+.12*sin(uT*2.+aP*5.))*(1.+uK*.35);}`,
fragmentShader:'varying vec3 vC;void main(){float r=length(gl_PointCoord-.5)*2.,a=smoothstep(1.,.2,r);if(a<.03)discard;gl_FragColor=vec4(vC,a*.8);}'}));
leaves.frustumCulled=false;treeG.add(leaves);
ob.push([0,Z0,1.7]);

// ciel
const skyU={uSun:{value:new THREE.Vector3(0,.1,-1)},uK:{value:0},uT:{value:0}};
const dome=new THREE.Mesh(new THREE.SphereGeometry(1500,32,16),new THREE.ShaderMaterial({uniforms:skyU,side:THREE.BackSide,depthWrite:false,
vertexShader:'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
fragmentShader:`varying vec3 vP;uniform vec3 uSun;uniform float uK,uT;
float hs(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+vec2(1.,1.)),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n2(p);p=p*2.1+vec2(5.3,1.7);a*=.5;}return s;}
void main(){vec3 d=normalize(vP);if(d.y<0.)discard;float h=d.y,k=uK;
float tw=smoothstep(0.,.45,k),nt=smoothstep(.35,1.,k);
float ang=acos(clamp(dot(d,uSun),-1.,1.)),sa=smoothstep(.3,2.4,ang),up=smoothstep(-.25,.08,uSun.y),s=cos(ang);
vec3 hD=mix(vec3(1.,.93,.72),vec3(.8,.66,.44),sa),mD=mix(vec3(1.,.94,.78),vec3(.82,.76,.6),sa),tD=mix(vec3(.85,.82,.7),vec3(.56,.62,.64),sa);
vec3 hT=mix(vec3(1.,.5,.25),vec3(.52,.44,.52),sa),zT=mix(vec3(.45,.35,.45),vec3(.16,.18,.34),sa);
vec3 hN=vec3(.05,.07,.17),zN=vec3(.004,.01,.04);
vec3 hor=mix(mix(hD,hT,tw),hN,nt);
vec3 cD=mix(mix(hD,mD,smoothstep(0.,.16,h)),tD,smoothstep(.1,.75,h)),cT=mix(hT,zT,pow(h,.6)),cN=mix(hN,zN,pow(h,.6));
vec3 c=mix(mix(cD,cT,tw),cN,nt);
c+=up*(vec3(1.,.9,.68)*exp(-ang*14.)*.4+vec3(1.,.95,.8)*exp(-ang*55.)*.8+vec3(1.,.98,.9)*smoothstep(.022,.009,ang)*2.2);
vec2 uv=d.xz/(h+.22)*.55+vec2(uT*.01,uT*.003),sx=normalize(uSun.xz+vec2(.0001))*.1;
float c0=fb(uv*1.2),c1=fb(uv*1.2+sx);
float dens=smoothstep(.38,.7,c0)*smoothstep(.003,.04,h)*.30,lit=clamp((c0-c1)*4.+.6,0.,1.);
vec2 u3=d.xz/(h+.07)*vec2(.3,1.5)+vec2(uT*.008,7.);
float ds=smoothstep(.42,.72,fb(u3*1.4))*smoothstep(.002,.03,h)*(1.-smoothstep(.1,.32,h))*.22;
vec3 lc=mix(mix(vec3(1.,.96,.85),vec3(1.,.62,.4),tw),vec3(.12,.14,.26),nt),sc=mix(mix(vec3(.7,.62,.5),vec3(.5,.32,.35),tw),vec3(.03,.04,.09),nt);
vec3 body=mix(mix(vec3(.62,.52,.4),vec3(.42,.24,.26),tw),vec3(.03,.04,.09),nt),rim=mix(mix(vec3(1.,.95,.75),vec3(1.,.55,.3),tw),vec3(.12,.14,.26),nt)*(1.+exp(-ang*3.)*.6*up);
vec3 cc=mix(mix(sc,lc,lit),mix(rim,body,smoothstep(.4,.8,c0)),exp(-ang*1.6));
c=mix(c,cc,dens);c=mix(c,mix(cc,lc,.4),ds*(1.-dens*.5));
vec2 u2=d.xz/(h+.12)*vec2(.18,.9)+vec2(uT*.006,0.);float ci=smoothstep(.5,.82,fb(u2*2.+3.)),cm=ci*smoothstep(.12,.45,h)*.45*(1.-dens);
vec3 cir=mix(mix(vec3(1.,.9,.75),vec3(1.,.6,.45),tw),vec3(.15,.17,.3),nt);c=mix(c,cir+vec3(1.,.8,.5)*exp(-ang*3.)*.4*up,cm);
c=mix(c,hor*1.04,exp(-h*12.)*.3);
c+=(hs(gl_FragCoord.xy)-.5)/255.;gl_FragColor=vec4(c,1.);}`}));
dome.renderOrder=-2;dome.frustumCulled=false;world.add(dome);
// Nuage de l'horizon près du soleil couchant — couche indépendante
const sunsetCv=document.createElement('canvas');sunsetCv.width=512;sunsetCv.height=180;
{
  const x=sunsetCv.getContext('2d');
  x.clearRect(0,0,512,180);
  const puffs=[[55,105,48],[105,88,62],[170,104,58],[235,82,68],[305,102,60],[365,86,52],[425,106,58],[470,95,42]];
  for(const [px,py,r] of puffs){
    const g=x.createRadialGradient(px,py,0,px,py,r);
    g.addColorStop(0,'rgba(255,225,205,.72)');
    g.addColorStop(.55,'rgba(225,185,175,.48)');
    g.addColorStop(1,'rgba(180,140,150,0)');
    x.fillStyle=g;x.beginPath();x.arc(px,py,r,0,Math.PI*2);x.fill();
  }
}
const sunsetTex=new THREE.CanvasTexture(sunsetCv);
sunsetTex.needsUpdate=true;
const sunsetCloud=new THREE.Mesh(
  new THREE.PlaneGeometry(260,92),
  new THREE.MeshBasicMaterial({map:sunsetTex,transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.NormalBlending})
);
world.add(sunsetCloud);


const N=1100,sp=new Float32Array(N*3),sa=new Float32Array(N);
for(let i=0;i<N;i++){const u=R()*6.283,v=R()*2-1,q=Math.sqrt(1-v*v);sp.set([Math.cos(u)*q*1400,v*1400,Math.sin(u)*q*1400],i*3);sa[i]=Math.pow(R(),2.2)*.8+.2}
const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.BufferAttribute(sp,3));sg.setAttribute('aS',new THREE.BufferAttribute(sa,1));
const starU={uA:{value:0},uT:{value:0},uPx:{value:2}},POLE=new THREE.Vector3(.35,.8,-.45).normalize();
const stars=new THREE.Points(sg,new THREE.ShaderMaterial({uniforms:starU,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
vertexShader:'attribute float aS;uniform float uT,uPx,uA;varying float vA;varying vec3 vC;void main(){float el=abs((modelMatrix*vec4(position,1.)).y)/1400.;vA=aS*uA*(.7+.3*sin(uT*(1.+aS*2.)+aS*50.))*smoothstep(0.,.12,el);vC=mix(vec3(.75,.88,1.),vec3(1.,.9,.72),fract(aS*37.));gl_PointSize=uPx*(1.4+aS*2.4);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
fragmentShader:'varying float vA;varying vec3 vC;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC*vA*smoothstep(1.,.1,r),1.);}'}));
stars.frustumCulled=false;stars.renderOrder=-3;world.add(stars);

function spr(draw,add,px,sz){const c=document.createElement('canvas');c.width=c.height=sz||256;draw(c.getContext('2d'));const t=new THREE.CanvasTexture(c);
 if(px)t.magFilter=THREE.NearestFilter;const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,fog:false,depthWrite:false,transparent:true,blending:add?THREE.AdditiveBlending:THREE.NormalBlending}));
 s.frustumCulled=false;world.add(s);return s}
const moonS=spr(x=>{const C=128,Rr=104;x.save();x.beginPath();x.arc(C,C,Rr,0,6.283);x.clip();
 let g=x.createRadialGradient(C-20,C-20,10,C,C,Rr);g.addColorStop(0,'#f7f3e6');g.addColorStop(1,'#d3cdbb');x.fillStyle=g;x.fillRect(0,0,256,256);
 const mare=[[100,92,38],[140,80,30],[118,138,44],[80,128,26],[150,130,26],[128,60,20]];
 for(const m of mare){g=x.createRadialGradient(m[0],m[1],2,m[0],m[1],m[2]);g.addColorStop(0,'rgba(110,110,125,.55)');g.addColorStop(1,'rgba(110,110,125,0)');x.fillStyle=g;x.fillRect(0,0,256,256)}
 for(let i=0;i<46;i++){const a=R()*6.283,d=Math.sqrt(R())*Rr*.9,cx=C+Math.cos(a)*d,cy=C+Math.sin(a)*d,r=2+R()*7;x.strokeStyle='rgba(255,255,245,.35)';x.lineWidth=1.2;x.beginPath();x.arc(cx,cy,r,0,6.283);x.stroke();x.fillStyle='rgba(90,90,100,.18)';x.beginPath();x.arc(cx+1,cy+1,r*.8,0,6.283);x.fill()}
 g=x.createRadialGradient(C-45,C-10,50,C+25,C+5,Rr*1.15);g.addColorStop(0,'rgba(5,8,25,0)');g.addColorStop(.7,'rgba(5,8,25,.25)');g.addColorStop(1,'rgba(5,8,25,.8)');x.fillStyle=g;x.fillRect(0,0,256,256);x.restore()},0);moonS.scale.set(95,95,1);moonS.renderOrder=-2;
const moonG=spr(x=>{const g=x.createRadialGradient(128,128,20,128,128,128);g.addColorStop(0,'rgba(190,210,255,.5)');g.addColorStop(.3,'rgba(150,175,235,.16)');g.addColorStop(1,'rgba(120,150,230,0)');x.fillStyle=g;x.fillRect(0,0,256,256)},1);moonG.scale.set(520,520,1);moonG.renderOrder=-2.5;

// Gros nuages 3D supprimés : le ciel utilise uniquement ses nuages procéduraux.

// lumières & sol miroir
const amb=new THREE.AmbientLight(0xffffff,.8),sunL=new THREE.DirectionalLight(0xffd9a0,1.6),moonL=new THREE.DirectionalLight(0x8fa8ff,0);const fillL=new THREE.DirectionalLight(0xffe0b0,.7);fillL.position.set(.3,.4,1);scene.add(amb,sunL,moonL,fillL);
const floor=new THREE.Mesh(new THREE.PlaneGeometry(6000,6000),new THREE.MeshBasicMaterial({color:0x0a0806,transparent:true,opacity:.17,fog:false,depthWrite:false}));
floor.rotation.x=-Math.PI/2;scene.add(floor);

// avatar (visible dans le reflet) & ombre
const av=new THREE.Group(),am=L(0xe9dccb),pm=L(0x39414f),gl=new THREE.BoxGeometry(.13,.8,.13).translate(0,-.4,0),ga=new THREE.BoxGeometry(.1,.65,.1).translate(0,-.3,0);
const bd=new THREE.Mesh(new THREE.CylinderGeometry(.2,.17,.7,12),am);bd.position.y=1.15;
const hd=new THREE.Mesh(new THREE.SphereGeometry(.12,14,10),L(0xe8c4a8));hd.position.y=1.65;
const legs=[-.09,.09].map(x=>{const m=new THREE.Mesh(gl,pm);m.position.set(x,.8,0);return m}),arms=[-.28,.28].map(x=>{const m=new THREE.Mesh(ga,am);m.position.set(x,1.45,0);return m});
av.add(bd,hd,...legs,...arms);world.add(av);
const shc=document.createElement('canvas');shc.width=shc.height=64;{const x=shc.getContext('2d'),g=x.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(0,0,0,.8)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,64,64)}
const shG=new THREE.Group(),shM=new THREE.Mesh(new THREE.PlaneGeometry(1,1).translate(0,.5,0),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shc),transparent:true,depthWrite:false}));
shM.rotation.x=-Math.PI/2;shM.position.y=.03;shG.add(shM);scene.add(shG);
function body(){av.position.set(P.x,0,P.z);av.rotation.y=P.yaw;const w=Math.sin(P.bob)*.7*(P.mv||0);legs[0].rotation.x=w;legs[1].rotation.x=-w;arms[0].rotation.x=-w*.8;arms[1].rotation.x=w*.8;
 const hh=Math.hypot(sd.x,sd.z)||1,len=Math.min(16,1.75/Math.max(sd.y/hh,.1));shG.position.set(P.x,0,P.z);shG.rotation.y=Math.atan2(sd.x/hh,sd.z/hh);shM.scale.set(.8,len,1);shM.material.opacity=.5*ss(sd.y,-.02,.12);stG.position.set(P.x,0,P.z);stG.rotation.y=Math.atan2(-sd.x/hh,-sd.z/hh);stM.material.opacity=.95*ss(sd.y,-.03,.1)*(1-ss(sd.y,.1,.6));}
const stc=document.createElement('canvas');stc.width=64;stc.height=256;{const x=stc.getContext('2d');for(let j=0;j<256;j++){const f=Math.pow(j/255,1.6);for(let i=0;i<64;i++){const u=(i/63-.5)*2;x.fillStyle=`rgba(255,215,140,${Math.exp(-u*u*5)*f})`;x.fillRect(i,255-j,1,1)}}}
const stM=new THREE.Mesh(new THREE.PlaneGeometry(1,1).translate(0,.5,0),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(stc),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false}));
stM.rotation.x=-Math.PI/2;stM.position.y=.05;stM.scale.set(16,1400,1);const stG=new THREE.Group();stG.add(stM);scene.add(stG);
const pA=new THREE.Plane(new THREE.Vector3(0,-1,0),.6),pB=new THREE.Plane(new THREE.Vector3(0,1,0),.6);

// joueur
const P={x:0,y:0,z:-25,vy:0,yaw:0,pitch:.28,bob:0};let jump=0,T=0;
const keys={};addEventListener('keydown',e=>{if(!active)return;keys[e.code]=1;if(e.code=='Space')e.preventDefault()});addEventListener('keyup',e=>{keys[e.code]=0});
const look=(dx,dy)=>{P.yaw-=dx;P.pitch=M.clamp(P.pitch-dy,-1.45,1.45)};
let drag=0;const cvs=renderer.domElement;

cvs.addEventListener('mousedown',()=>drag=1);addEventListener('mouseup',()=>drag=0);
addEventListener('mousemove',e=>{if(!active)return;if(document.pointerLockElement===cvs||drag)look(e.movementX*.0022,e.movementY*.0022)});
const isT=matchMedia('(pointer:coarse)').matches||'ontouchstart' in window;
const mk=id=>({el:document.getElementById(id),id:null,c:{x:0,y:0},v:{x:0,y:0}});
const SL=mk('dj'),SR=mk('dk'),jv=SL.v,lv=SR.v;
const place=(s,x,y)=>{s.el.style.left=x+'px';s.el.style.top=y+'px'};
const def=s=>{place(s,s==SL?100:innerWidth-100,innerHeight-120);s.el.style.opacity=.45;s.el.firstElementChild.style.transform=''},defJ=()=>{def(SL);def(SR)};
const gameJoy=!!document.getElementById('jL');   // les joysticks du bas du jeu pilotent le dreamcore
if(isT&&!gameJoy){SL.el.style.display=SR.el.style.display='block'}
function bindJoy(id,v){const c=document.getElementById(id);if(!c)return;let pid=null,bx=0,by=0;
 const pos=e=>{const r=c.getBoundingClientRect();return[(e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height]};
 c.addEventListener('pointerdown',e=>{if(!active)return;pid=e.pointerId;[bx,by]=pos(e)});
 c.addEventListener('pointermove',e=>{if(!active||e.pointerId!==pid)return;const p=pos(e);let x=(p[0]-bx)/45,y=(p[1]-by)/22;const l=Math.hypot(x,y);if(l>1){x/=l;y/=l}v.x=x;v.y=y});
 const up=e=>{if(e.pointerId!==pid)return;pid=null;v.x=v.y=0};
 ['pointerup','pointercancel','lostpointercapture'].forEach(n=>c.addEventListener(n,up));}
bindJoy('jL',jv);bindJoy('jR',lv);
addEventListener('touchstart',e=>{if(!active||e.target!==cvs)return;e.preventDefault();if(gameJoy)return;for(const t of e.changedTouches){
 
 const s=t.clientX<innerWidth*.5?SL:SR;if(s.id!=null)continue;
 s.id=t.identifier;s.c={x:t.clientX,y:t.clientY};place(s,s.c.x,s.c.y);s.el.style.opacity=.85}},{passive:false});
addEventListener('touchmove',e=>{if(!active||e.target!==cvs)return;e.preventDefault();for(const t of e.changedTouches)for(const s of[SL,SR])if(t.identifier==s.id){
 const dx=t.clientX-s.c.x,dy=t.clientY-s.c.y,l=Math.hypot(dx,dy)||1,m=Math.min(l,50)/50;s.v.x=dx/l*m;s.v.y=dy/l*m;s.el.firstElementChild.style.transform=`translate(${s.v.x*50}px,${s.v.y*50}px)`}},{passive:false});
const end=e=>{for(const t of e.changedTouches)for(const s of[SL,SR])if(t.identifier==s.id){s.id=null;s.v.x=s.v.y=0;def(s)}};
addEventListener('touchend',end);addEventListener('touchcancel',end);

let where = 'tree', seq = null, hallApi = null, restApi = null, outApi = null, asileApi = null;
const dvEl = ui.querySelector('#dv');
function step(dt){
 let mx=0,mz=0,run=keys.ShiftLeft||keys.ShiftRight;
 if(keys.KeyW||keys.KeyZ||keys.ArrowUp)mz--;if(keys.KeyS||keys.ArrowDown)mz++;if(keys.KeyA||keys.KeyQ||keys.ArrowLeft)mx--;if(keys.KeyD||keys.ArrowRight)mx++;
 look(lv.x*dt*2.4,lv.y*dt*1.8);mx+=jv.x;mz+=jv.y;if(Math.hypot(jv.x,jv.y)>.92)run=1;
 const g=navigator.getGamepads?Array.from(navigator.getGamepads()).find(Boolean):null;
 if(g){const z=v=>Math.abs(v)<.15?0:v;mx+=z(g.axes[0]);mz+=z(g.axes[1]);look(z(g.axes[2]||0)*dt*2.6,z(g.axes[3]||0)*dt*2.2);
  if(g.buttons[0]&&g.buttons[0].pressed)jump=1;if((g.buttons[10]&&g.buttons[10].pressed)||(g.buttons[7]&&g.buttons[7].pressed))run=1}
 if(where==='hall'&&hallApi.frozen){mx=mz=0}
 const l=Math.hypot(mx,mz);if(l>1){mx/=l;mz/=l}P.mv=Math.min(l,1);
 const v=(run?10:5)*dt*((where==='hall'&&hallApi.speed)||1),s=Math.sin(P.yaw),c=Math.cos(P.yaw);
 P.x+=(mx*c+mz*s)*v;P.z+=(-mx*s+mz*c)*v;
 if((jump||keys.Space)&&P.y<=0&&!(where==='hall'&&hallApi.noJump)){P.vy=8}jump=0;
 P.vy-=22*dt;P.y+=P.vy*dt;if(P.y<0){P.y=0;P.vy=0}
 if(where==='hall')hallApi.collide(P);else for(const o of ob){const dx=P.x-o[0],dz=P.z-o[1],d=Math.hypot(dx,dz),r=o[2]+.4;if(d<r&&d>0){P.x=o[0]+dx/d*r;P.z=o[1]+dz/d*r}}
 if(l>.1&&P.y==0)P.bob+=dt*(run?14:9);
 cam.position.set(P.x,1.7+P.y+Math.sin(P.bob)*.03*(l>.1?1:0),P.z);cam.rotation.set(P.pitch,P.yaw,0);
}

const cA=new THREE.Color(1,.88,.62),cT=new THREE.Color(.95,.4,.2),cB=new THREE.Color(.05,.07,.17),hor=new THREE.Color(),sd=new THREE.Vector3(),md=new THREE.Vector3();
const aA=new THREE.Color(1,.88,.68),aB=new THREE.Color(.13,.16,.3);
const put=(o,v,d)=>o.position.set(P.x+v.x*d,v.y*d,P.z+v.z*d);
const KF=[[0,.13,0],[10,-.1,.45],[20,-.45,1],[40,-.45,1],[44,-.15,.55],[48,.1,.05],[54,.38,0],[60,.13,0]],
MK=[[0,-.3],[8,-.12],[14,.12],[26,.62],[34,.78],[44,.4],[52,.02],[56,-.25],[60,-.3]],CY=60;
function kf(a,t,i){for(let n=0;n<a.length-1;n++)if(t<=a[n+1][0]){const f=(t-a[n][0])/(a[n+1][0]-a[n][0]);return M.lerp(a[n][i],a[n+1][i],f)}return a[a.length-1][i]}
function sky(dt){
 T+=dt;const t=T%CY,e=kf(KF,t,1),K=kf(KF,t,2);
 const az=t<20?.17:t<40?M.lerp(.17,-2,(t-20)/20):M.lerp(-2,.17,(t-40)/20);
 sd.set(Math.sin(az)*Math.cos(e),Math.sin(e),-Math.cos(az)*Math.cos(e));
 const em=kf(MK,t,1),am=Math.PI+1.17-2.2*M.clamp((t-10)/46,0,1);
 md.set(Math.sin(am)*Math.cos(em),Math.sin(em),-Math.cos(am)*Math.cos(em));
 skyU.uSun.value.copy(sd);skyU.uK.value=K;skyU.uT.value=T;leafU.uT.value=T;leafU.uK.value=K;
 const up=ss(sd.y,-.15,.12),tw=ss(K,0,.45),nt=ss(K,.35,1);
 hor.copy(cA).lerp(cT,tw).lerp(cB,nt);scene.fog.color.copy(hor);renderer.setClearColor(hor);
 fillL.intensity=.7*(1-ss(K,.3,.9));sunL.intensity=1.8*up;moonL.intensity=.6*ss(K,.3,.9)*ss(em,-.05,.15);amb.color.copy(aA).lerp(aB,K);amb.intensity=.95-.35*K;
 sunL.position.copy(sd).multiplyScalar(100);moonL.position.copy(md).multiplyScalar(100);
 const vis=ss(K,.3,.75)*ss(em,-.08,.1);
 put(moonS,md,1200);put(moonG,md,1190);
 moonS.material.opacity=vis;moonG.material.opacity=vis*.6;moonS.material.color.setRGB(1,.82+.18*ss(em,0,.35),.62+.38*ss(em,0,.35));
 starU.uA.value=ss(K,.65,.95);starU.uT.value=T;
 dome.position.set(P.x,0,P.z);stars.position.copy(dome.position);stars.quaternion.setFromAxisAngle(POLE,T*.035);
  // Le nuage d'horizon reste très loin devant le joueur, près du soleil.
  sunsetCloud.position.set(P.x+sd.x*900,75,P.z+sd.z*900);
  sunsetCloud.rotation.y=Math.atan2(-sd.z,sd.x);
}

const mkRT=()=>renderer.capabilities.isWebGL2?new THREE.WebGLMultisampleRenderTarget(1,1):new THREE.WebGLRenderTarget(1,1);
const rtA=mkRT(),rtB=new THREE.WebGLRenderTarget(1,1,{depthBuffer:false});
const VS='varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}';
const rayM=new THREE.ShaderMaterial({uniforms:{tA:{value:rtA.texture},c0:{value:new THREE.Vector2()},c1:{value:new THREE.Vector2()},v:{value:new THREE.Vector2()}},vertexShader:VS,depthTest:false,depthWrite:false,
fragmentShader:`uniform sampler2D tA;uniform vec2 c0,c1,v;varying vec2 vU;
vec3 rays(vec2 cn){vec2 dl=(cn-vU)/22.,u=vU;float w=1.;vec3 s=vec3(0.);for(int i=0;i<22;i++){u+=dl;vec3 t=texture2D(tA,u).rgb;float l=dot(t,vec3(.3,.5,.2));s+=t*pow(max(l-.8,0.)*4.,2.)*w;w*=.95;}return s/22.;}
void main(){gl_FragColor=vec4(rays(c0)*v.x+rays(c1)*v.y,1.);}`});
const compM=new THREE.ShaderMaterial({uniforms:{tA:{value:rtA.texture},tB:{value:rtB.texture},gc:{value:new THREE.Color(1,.92,.7)},gs:{value:.8}},vertexShader:VS,depthTest:false,depthWrite:false,
fragmentShader:'uniform sampler2D tA,tB;uniform vec3 gc;uniform float gs;varying vec2 vU;void main(){gl_FragColor=vec4(texture2D(tA,vU).rgb+texture2D(tB,vU).rgb*gc*gs,1.);}'});
const fq=new THREE.Mesh(new THREE.PlaneGeometry(2,2),rayM),fs=new THREE.Scene(),fc=new THREE.OrthographicCamera(-1,1,1,-1,0,1),pv=new THREE.Vector3(),fw=new THREE.Vector3();fq.frustumCulled=false;fs.add(fq);
function rs(){const pr=renderer.getPixelRatio();rtA.setSize(innerWidth*pr|0,innerHeight*pr|0);rtB.setSize(innerWidth*pr/2|0,innerHeight*pr/2|0);renderer.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();starU.uPx.value=2*renderer.getPixelRatio();leafU.uS.value=innerHeight*renderer.getPixelRatio()/(2*Math.tan(cam.fov*Math.PI/360));defJ()}
addEventListener('resize',rs);rs();

let last=performance.now();
function loop(now){if(!active)return;requestAnimationFrame(loop);const dt=Math.min((now-last)/1000,.05);last=now;
 if(where==='hall'){hallFrame(dt);return}
 if(seq)seqStep(dt);else step(dt);
 sky(dt);body();floor.position.set(P.x,0,P.z);heartApi.update(dt);
 renderer.setRenderTarget(rtA);renderer.clear();
 world.scale.y=-1;floor.visible=false;av.visible=true;shG.visible=false;stG.visible=false;sunL.position.y*=-1;moonL.position.y*=-1;
 renderer.clippingPlanes=[pA];renderer.render(scene,cam);
 renderer.clearDepth();
 world.scale.y=1;floor.visible=true;av.visible=false;shG.visible=true;stG.visible=true;sunL.position.y*=-1;moonL.position.y*=-1;
 renderer.clippingPlanes=[pB];renderer.render(scene,cam);
 renderer.clippingPlanes=[];cam.getWorldDirection(fw);const u2=ss(sd.y,-.05,.12);
 const sp2=(dx,dy,dz)=>{pv.set(cam.position.x+dx*1000,cam.position.y+dy*1000,cam.position.z+dz*1000).project(cam);return[pv.x*.5+.5,pv.y*.5+.5,ss(dx*fw.x+dy*fw.y+dz*fw.z,0,.25)]};
 const a0=sp2(sd.x,sd.y,sd.z),a1=sp2(sd.x,-sd.y,sd.z);
 rayM.uniforms.c0.value.set(a0[0],a0[1]);rayM.uniforms.c1.value.set(a1[0],a1[1]);rayM.uniforms.v.value.set(a0[2]*u2,a1[2]*u2*.7);
 renderer.setRenderTarget(rtB);fq.material=rayM;renderer.render(fs,fc);
 renderer.setRenderTarget(null);fq.material=compM;renderer.render(fs,fc);
}



// ═══ TOUCHER LE CŒUR → BLANC → LE RESTAURANT ; CLIQUER LA PORTE → BLANC → LA MAISON ═══
const HALL_VIGNETTE = 'radial-gradient(ellipse at center,rgba(0,30,26,.1) 35%,rgba(0,16,14,.6) 100%)';
const NEIGE_VIGNETTE = 'radial-gradient(ellipse at center,rgba(0,0,0,0) 38%,rgba(6,6,8,.62) 100%)';   // la forêt dans la brume : coins sombres, tout en gris
const rcast = new THREE.Raycaster();
function act(cx, cy) {                       // clic, toucher ou touche E : le centre de l'écran si la souris est capturée
  if (!active || waking || (seq && seq.n !== 'hallIn')) return;
  cam.updateMatrixWorld(true);
  const ndc = new THREE.Vector2(0, 0);
  if (cx != null && document.pointerLockElement !== cvs) ndc.set(cx / innerWidth * 2 - 1, 1 - cy / innerHeight * 2);
  rcast.setFromCamera(ndc, cam);
  if (where === 'tree') { treeG.updateMatrixWorld(true); if (heartApi.hit(rcast.ray)) pressHeart(); }
  else if (where === 'hall' && hallApi) hallApi.click(rcast.ray);
}
let mdn = null; const tdn = {};
addEventListener('pointerdown', e => { if (active && e.pointerType === 'mouse') mdn = { x: e.clientX, y: e.clientY }; }, true);
addEventListener('pointerup', e => { if (!active || e.pointerType !== 'mouse' || !mdn) return; const m = Math.hypot(e.clientX - mdn.x, e.clientY - mdn.y); mdn = null; if (m < 8 && e.target === cvs) act(e.clientX, e.clientY); }, true);
addEventListener('touchstart', e => { if (!active || e.target !== cvs) return; for (const t of e.changedTouches) tdn[t.identifier] = { x: t.clientX, y: t.clientY, t: performance.now() }; }, { passive: true });
addEventListener('touchend', e => { if (!active) return; for (const t of e.changedTouches) { const s = tdn[t.identifier]; delete tdn[t.identifier]; if (s && performance.now() - s.t < 350 && Math.hypot(t.clientX - s.x, t.clientY - s.y) < 14) act(t.clientX, t.clientY); } }, { passive: true });
addEventListener('keydown', e => { if (active && e.code === 'KeyE' && !e.repeat) act(null, null); });

function pressHeart() { seq = { n: 'heart', t: 0 }; for (const k in keys) keys[k] = 0; fadeMusic(0, 2600); }
function setCover(op) { cover.style.transition = 'none'; cover.style.background = '#fff'; cover.style.opacity = op.toFixed(3); }
function placeCam() { cam.position.set(P.x, 1.7 + P.y, P.z); cam.rotation.set(P.pitch, P.yaw, 0); }
function seqStep(dt) {                       // le cœur s'enfonce, rougit, puis tout fond en blanc
  const s = seq; s.t += dt;
  const hc = heartApi.center, dx = hc.x - P.x, dz = hc.z - P.z, ty = Math.atan2(-dx, -dz), tp = Math.atan2(hc.y - 1.7, Math.hypot(dx, dz));
  let d = ty - P.yaw; while (d > Math.PI) d -= 6.2832; while (d < -Math.PI) d += 6.2832;
  const k = 1 - Math.exp(-dt * 5); P.yaw += d * k; P.pitch += (tp - P.pitch) * k; P.mv = 0;
  P.vy -= 22 * dt; P.y += P.vy * dt; if (P.y < 0) { P.y = 0; P.vy = 0; }
  heartApi.press(ss(s.t, 0.15, 0.75));
  setCover(ss(s.t, 1.1, 2.9)); placeCam();
  if (s.t >= 3.1) enterHall(false);
}
function enterHall(resume) {
  hallApi = restApi || (restApi = buildHall());
  where = 'hall'; hallApi.reset(); dvEl.style.background = HALL_VIGNETTE;
  seq = resume ? null : { n: 'hallIn', t: 0 };
  if (!resume) Object.assign(P, { x: 0.9, y: 0, z: -0.4, vy: 0, yaw: 0.15, pitch: 0.03, bob: 0, mv: 0 });
  const f = MUSIC.rest;
  if (f) { try { music.src = encodeURI(f); music.currentTime = 0; music.volume = 0; music.play().catch(function() {}); fadeMusic(1, 2500); } catch (e) { /* tant pis */ } }
  else fadeMusic(0, 2000);
}
function enterOut(resume) {                  // après le tunnel
  
  hallApi = outApi || (outApi = buildNeige()); where = 'hall'; dvEl.style.background = NEIGE_VIGNETTE;
  seq = resume ? null : { n: 'hallIn', t: 0 };
  hallApi.reset(); if (!resume) Object.assign(P, { x: 0, y: 0, z: 0, vy: 0, yaw: 0, pitch: 0.08, bob: 0, mv: 0 });
  try { music.src = encodeURI(MUSIC.apresTunnel); music.volume = 0; music.play().catch(function() {}); fadeMusic(1, 2500); } catch (e) { /* tant pis */ }
}
// ───────── SAUVEGARDE DU RÊVE (là où tu t'arrêtes, tu reprends : arbre, restaurant, neige + nb de tours de balançoire) ─────────
const DREAM_SAVE = 'dreamcore.save';          // la même case que le reste du jeu : au chargement, dreamcore reprend là (zone 'bed' + dream = ce monde)
let saveTimer = 0, pendingAsile = false;
function saveDreamNow() {
  if (!active || waking || !where || pendingAsile) return;
  try {
    const s = getState(); if (!Number.isFinite(s.x) || !Number.isFinite(s.z)) return;
    s.rides = (where === 'hall' && hallApi && hallApi.isOut) ? Math.min(2, hallApi.rides || 0) : 0;   // jamais 3 : au 3e tour on part déjà
    localStorage.setItem(DREAM_SAVE, JSON.stringify({ zone: 'bed', dream: s }));
    // (plus de copie « dreamcore.last » : la seule sauvegarde est dreamcore.save)
    const st0 = window.Illusion && window.Illusion.store; if (st0 && st0.set) st0.set('dreamSave', true);   // sinon le jeu jette la sauvegarde au chargement
  } catch (e) { /* stockage refusé */ }
}
function stopDreamSave() { clearInterval(saveTimer); saveTimer = 0; }
function clearDreamSave() { try { localStorage.removeItem(DREAM_SAVE); localStorage.removeItem('dreamcore.last'); } catch (e) { /* rien */ } }
addEventListener('pagehide', saveDreamNow);
// Le dernier dreamcore (la yandere) est dans un fichier séparé : final_stage.js, dans le MÊME dossier que dreamcore.js.
// Chargé à la demande (import dynamique) : s'il manque, le reste du jeu continue de marcher et le journal vert le dit.
// L'asile est déjà là (import statique en haut du fichier) : rien à attendre, rien à charger au moment d'y arriver.
let asilePromise = Promise.resolve(ASILE), asileMod = ASILE, asileFailed = false;
function loadAsileModule() { return asilePromise; }
function enterAsile(resume) {                // après la balançoire : la chambre blanche des fous
  if (!asileMod) {
    if (asileFailed) { hallApi = outApi; finishWhite(); return; }      // fichier introuvable : on ne reste pas bloqué
    loadAsileModule(); return;                                          // pas encore chargé : hallFrame réessaie à la frame suivante
  }
  
  try {
    hallApi = asileApi || (asileApi = asileMod.buildAsile({ ui: ui, music: music, fadeMusic: fadeMusic, dvEl: dvEl, musicUrl: MUSIC.yandere })); where = 'hall'; dvEl.style.background = asileMod.ASILE_VIGNETTE;
    seq = resume ? null : { n: 'hallIn', t: 0 };   // rechargé dans l'asile : pas de fondu d'entrée, on y est déjà
    hallApi.reset(); Object.assign(P, { x: 0, y: 0, z: 0.9, vy: 0, yaw: 0, pitch: 0.02, bob: 0, mv: 0 }); 
  } catch (e) {                              // l'asile n'a pas pu se charger : on ne reste jamais bloqué dans la neige, on rentre à la maison
    console.error('[dreamcore] ERREUR asile :', e); asileApi = null; hallApi = outApi; finishWhite(); return;
  }
  fadeMusic(0, 1500);                        // silence dans la chambre : la musique (Yandere) ne démarre qu'à l'ouverture de la porte
}
let ht = 0;
function hallFrame(dt) {
  ht += dt;
  const out = seq && seq.n === 'out';
  if (out) { seq.t += dt; P.mv = 0; placeCam(); } else step(dt);
  let r; try { r = hallApi.update(dt, P, cam.position); } catch (e) { console.error('[dreamcore] ERREUR update :', e); r = { exit: true, white: 1 }; if (hallApi.isAsile) { seq = { n: 'out', t: 1 }; } }
  cam.position.z = P.z;
  let op = 0;
  if (seq && seq.n === 'hallIn') { seq.t += dt; op = 1 - ss(seq.t, 0.15, 2.8); if (seq.t > 3) seq = null; }
  op = Math.max(op, r.white); if (out) op = 1;
  setCover(op);
  if (!out && r.exit && !waking) { seq = { n: 'out', t: 0 }; }
  if (out && seq.t > 0.5) { if (hallApi.isAsile) finishWhite(); else if (hallApi.isOut) enterAsile(false); else enterOut(false); return; }
  cam.rotation.z = Math.sin(ht * 0.45) * 0.012; cam.position.y += Math.sin(ht * 0.6) * 0.02;
  renderer.setRenderTarget(null); renderer.clippingPlanes = []; renderer.setClearColor(hallApi.fog); renderer.clear(); renderer.render(hallApi.scene, cam);
}
function finishWhite() {                     // la porte traversée : on rentre, sous un voile blanc qui se dissipe
  stopDreamSave(); if (hallApi && hallApi.isAsile) clearDreamSave();   // l'asile terminé : le prochain rêve repart de l'arbre
  
  waking = true; clearInterval(musicTimer); music.pause();
  try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* rien */ }
  if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
  const veil = document.createElement('div');
  veil.style.cssText = 'position:fixed;inset:0;background:#fff;pointer-events:none;z-index:9000;opacity:1;transition:opacity 2.4s ease';
  document.body.appendChild(veil);
  setActive(false); ui.style.display = 'none'; dvEl.style.background = '';
  for (const k in keys) keys[k] = 0; jv.x = jv.y = lv.x = lv.y = 0;
  if (window.IllusionAudio) window.IllusionAudio.applySettings();
  const cb = onWakeCb; onWakeCb = null; if (cb) cb();
  requestAnimationFrame(function() { requestAnimationFrame(function() { veil.style.opacity = '0'; }); });
  setTimeout(function() { veil.remove(); }, 2600);
}

// ═══════════════════════════════════════════════════════════════════════════════════════
// ═══ LE RESTAURANT ENGLOUTI (dernier dreamcore, image « salle voûtée, chaises roses, lustres ») ═══
// Un monde PÉRIODIQUE : une période = 6 travées de 5 m, rendue en 3 exemplaires (-L, 0, +L). Quand tu dépasses une période,
// on te ramène d'une période exacte : devant comme derrière, la salle ne finit jamais, sans couture.
// Sortie : cliquer la porte, sur le mur de droite. Elle s'ouvre sur du blanc ; on la traverse.
// ═══════════════════════════════════════════════════════════════════════════════════════
function buildHall() {
  const sc = new THREE.Scene(), FOG = 0x13211d;
  sc.fog = new THREE.FogExp2(FOG, 0.062);
  const HX = 3.7, WALL = 3.6, RISE = 2.4, B = 5, NB = 6, L = B * NB, DK = 1, DZ = -(DK + 0.5) * B, DW = 1.7, DH = 2.75;
  const TX = -2.2, TZ = [-1.25, 1.25], CH = [[-1.38, -0.48, -Math.PI / 2], [-1.38, 0.48, -Math.PI / 2], [-3.05, -0.48, Math.PI / 2], [-3.05, 0.48, Math.PI / 2]];
  let sd = 41; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const tex = (w, h, draw) => canvasTex(w, h, draw, [1, 1]);
  const bmat = (map, o) => new THREE.MeshBasicMaterial(Object.assign({ map, side: THREE.DoubleSide }, o || {}));
  const quad = (p0, p1, p2, p3, ux, vy) => { const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([].concat(p0, p1, p2, p3), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, ux, 0, ux, vy, 0, vy], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return g; };
  const merge = gs => { const pos = [], nor = [], uv = [], idx = []; let off = 0;
    gs.forEach(g => { const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
      for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(u.getX(i), u.getY(i)); }
      if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + off); else for (let i = 0; i < p.count; i++) idx.push(i + off);
      off += p.count; });
    const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    m.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); m.setIndex(idx); return m; };

  // ── textures ──
  const floorT = tex(512, 512, (g, w, h) => {
    g.fillStyle = '#6e4058'; g.fillRect(0, 0, w, h); speckle(g, w, h, 9000, 'rgba(230,170,200,.10)', 'rgba(30,8,24,.14)');
    g.strokeStyle = 'rgba(40,14,30,.18)'; for (let i = 0; i <= 4; i++) { g.strokeRect(i * w / 4, -2, w / 4, h + 4); }
  });
  const vaultT = tex(512, 512, (g, w, h) => {
    g.fillStyle = '#5d8477'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) puff(g, rn() * w, rn() * h, 20 + rn() * 60, 0.05, rn() < 0.5 ? '20,50,44' : '170,205,190');
  });
  const ribT = tex(1024, 96, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#5c2440'); gr.addColorStop(0.5, '#3b1228'); gr.addColorStop(1, '#5c2440'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(240,170,214,.55)'; g.fillRect(0, 4, w, 3); g.fillRect(0, h - 7, w, 3);
    const cs = ['#ffd6f2', '#c9a4ff', '#ffffff', '#ff9ad2', '#9fe8ff'];
    for (let i = 0; i < 2600; i++) { g.fillStyle = cs[(rn() * cs.length) | 0]; g.globalAlpha = 0.35 + rn() * 0.65; const s = 1 + rn() * 2.4; g.fillRect(rn() * w, rn() * h, s, s); }
    g.globalAlpha = 1;
  });
  const PPM = 204.8, BQ = 541;
  const niche = (g, x0, x1, yb, ys) => { const r = (x1 - x0) / 2; g.beginPath(); g.moveTo(x0, yb); g.lineTo(x0, ys); g.arc((x0 + x1) / 2, ys, r, Math.PI, 0); g.lineTo(x1, yb); g.closePath(); };
  const frameN = g => { g.lineWidth = 20; g.strokeStyle = '#b6e4d0'; g.stroke(); g.lineWidth = 7; g.strokeStyle = '#effbf6'; g.stroke(); };
  const wallTex = kind => tex(1024, 736, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#4f8f7e'); gr.addColorStop(0.5, '#86cbb0'); gr.addColorStop(1, '#5e9d8a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) puff(g, rn() * w, rn() * h, 20 + rn() * 60, 0.06, rn() < 0.5 ? '10,50,40' : '200,255,235');
    const speck = (n, x0, x1, y1) => { for (let i = 0; i < n; i++) { g.fillStyle = 'rgba(225,245,240,' + (0.15 + rn() * 0.6) + ')'; const z = 1 + rn() * 3; g.fillRect(x0 + rn() * (x1 - x0), rn() * y1, z, z); } };
    if (kind === 'L') {
      g.fillStyle = '#62756f'; g.fillRect(0, 0, w, BQ); speck(2200, 0, w, BQ);
      g.save(); niche(g, 130, 894, BQ, 400); g.clip(); g.fillStyle = '#54726c'; g.fillRect(130, 0, 764, BQ);
      for (let i = 0; i < 150; i++) { const a = rn() * 6.283, d = Math.sqrt(rn()); puff(g, 512 + Math.cos(a) * d * 270, 300 + Math.sin(a) * d * 190, 25 + rn() * 55, 0.3, ['38,62,98', '70,100,140', '30,48,72', '110,135,160'][i % 4]); }
      puff(g, 512, 300, 75, 0.55, '45,28,60'); speck(500, 130, 894, BQ);
      g.restore(); niche(g, 130, 894, BQ, 400); frameN(g);
      g.fillStyle = '#8d5872'; g.fillRect(0, BQ, w, h - BQ);                 // banquette capitonnée
      g.strokeStyle = 'rgba(52,20,40,.55)'; g.lineWidth = 4;
      for (let k = -4; k <= 18; k++) { g.beginPath(); g.moveTo(k * 64, BQ); g.lineTo(k * 64 + 195, h); g.moveTo(k * 64 + 195, BQ); g.lineTo(k * 64, h); g.stroke(); }
      g.fillStyle = '#b4d8c8'; g.fillRect(0, BQ - 10, w, 14);
    } else if (kind === 'R') {
      for (let k = 0; k < 4; k++) { const x = k * 256;
        g.fillStyle = '#173029'; g.fillRect(x + 78, 70, 150, h - 110); speck(70, x + 78, x + 228, h - 60);
        g.fillStyle = '#a9ccbc'; g.fillRect(x, 0, 52, h);
        g.fillStyle = '#dcefe5'; g.fillRect(x + 6, 0, 8, h); g.fillRect(x + 34, 0, 6, h); g.fillRect(x - 6, 90, 66, 34);
        g.strokeStyle = '#8fb8a6'; g.lineWidth = 8; g.strokeRect(x + 76, 68, 154, h - 106); }
    } else {                                                      // la travée de la porte : un grand arc, découpé
      const HW = DW * PPM / 2, top = h - DH * PPM;
      const hole = grow => { g.beginPath(); g.moveTo(512 - HW - grow, h + 4); g.lineTo(512 - HW - grow, top + HW); g.arc(512, top + HW, HW + grow, Math.PI, 0); g.lineTo(512 + HW + grow, h + 4); g.closePath(); };
      hole(8); g.lineWidth = 64; g.strokeStyle = '#b6e4d0'; g.stroke(); g.lineWidth = 22; g.strokeStyle = '#effbf6'; g.stroke();
      const tg = g.createLinearGradient(0, 0, 0, 330); tg.addColorStop(0, 'rgba(4,22,18,.45)'); tg.addColorStop(1, 'rgba(4,22,18,0)'); g.fillStyle = tg; g.fillRect(0, 0, w, 330);
      g.globalCompositeOperation = 'destination-out'; hole(0); g.fillStyle = '#000'; g.fill(); g.globalCompositeOperation = 'source-over';
      return;
    }
    const tg = g.createLinearGradient(0, 0, 0, 330); tg.addColorStop(0, 'rgba(4,22,18,.45)'); tg.addColorStop(1, 'rgba(4,22,18,0)'); g.fillStyle = tg; g.fillRect(0, 0, w, 330);
  });
  const dotT = tex(32, 32, g => puff(g, 16, 16, 16, 1));
  const starT = tex(64, 64, g => { puff(g, 32, 32, 30, 0.7, '255,230,250'); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(32, 2); g.lineTo(32, 62); g.moveTo(2, 32); g.lineTo(62, 32); g.stroke(); });
  const spillT = tex(128, 256, (g, w, h) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = Math.abs(x / (w - 1) * 2 - 1), v = y / (h - 1); g.fillStyle = 'rgba(255,255,255,' + (Math.pow(1 - v, 1.6) * Math.pow(1 - u, 1.4)).toFixed(3) + ')'; g.fillRect(x, y, 1, 1); } });

  // ── matériaux & géométries (partagés par les 3 exemplaires) ──
  const mFloor = bmat(floorT), mVault = bmat(vaultT), mRib = bmat(ribT), mL = bmat(wallTex('L')), mR = bmat(wallTex('R')), mD = bmat(wallTex('D'), { transparent: true, alphaTest: 0.5 });
  const arch = (len, rep, R, ry, zc) => { const g = new THREE.CylinderGeometry(R, R, len, 40, 1, true, Math.PI / 2, Math.PI); g.rotateX(Math.PI / 2); g.scale(1, ry / R, 1); g.translate(0, WALL, zc);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * rep); return g; };
  const gFloor = quad([-HX, 0, 0], [HX, 0, 0], [HX, 0, -L], [-HX, 0, -L], 1, NB), gVault = arch(L, NB, HX, RISE, -L / 2), gRib = arch(0.9, 1, HX - 0.06, RISE - 0.06, 0);
  const wq = (x, z0, z1, rep) => quad([x, 0, z0], [x, 0, z1], [x, WALL, z1], [x, WALL, z0], rep, 1);
  const gWL = wq(-HX, 0, -L, NB), gWR0 = wq(HX, 0, -B, 1), gWRD = wq(HX, -B, -2 * B, 1), gWR2 = wq(HX, -2 * B, -L, NB - 2);
  const pink = new THREE.MeshLambertMaterial({ color: 0xd98cb5 }), wood = new THREE.MeshLambertMaterial({ color: 0x7a4331 }), cloth = new THREE.MeshLambertMaterial({ color: 0x8fe6c3 }),
    topM = new THREE.MeshLambertMaterial({ color: 0xc8f5e0 }), plateM = new THREE.MeshLambertMaterial({ color: 0xf2fff9 }),
    glassM = new THREE.MeshBasicMaterial({ color: 0xcdeff0, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const cyl = (a, b, h, n) => new THREE.CylinderGeometry(a, b, h, n || 6);
  const gChairPink = merge([new THREE.BoxGeometry(0.46, 0.06, 0.44).translate(0, 0.44, 0), cyl(0.2, 0.2, 0.05, 20).rotateX(Math.PI / 2).scale(1, 1.32, 1).translate(0, 0.88, -0.21)]);
  const wl = [new THREE.TorusGeometry(0.205, 0.017, 6, 24).scale(1, 1.32, 1).translate(0, 0.88, -0.21), cyl(0.015, 0.015, 0.45, 5).translate(-0.17, 0.66, -0.2), cyl(0.015, 0.015, 0.45, 5).translate(0.17, 0.66, -0.2)];
  [-1, 1].forEach(a => [-1, 1].forEach(b => wl.push(cyl(0.022, 0.014, 0.44, 5).translate(a * 0.19, 0.22, b * 0.18))));
  const gChairWood = merge(wl);
  const gCloth = new THREE.BoxGeometry(1.08, 0.56, 1.62).translate(0, 0.47, 0), gTop = new THREE.BoxGeometry(1.14, 0.04, 1.68).translate(0, 0.77, 0);
  const pl = [], gl = [];
  [-1, 1].forEach(a => [-1, 1].forEach(b => { pl.push(cyl(0.13, 0.11, 0.015, 12).translate(a * 0.3, 0.797, b * 0.55)); gl.push(cyl(0.04, 0.016, 0.15, 8).translate(a * 0.14, 0.87, b * 0.3)); }));
  const gPlates = merge(pl), gGlass = merge(gl);
  const gCrystal = new THREE.OctahedronGeometry(1, 0).scale(0.028, 0.09, 0.028), gRing = new THREE.TorusGeometry(1, 0.012, 6, 40), gBulb = new THREE.SphereGeometry(0.05, 6, 5), gChain = cyl(0.012, 0.012, 1, 5);
  const mCrystal = new THREE.MeshBasicMaterial({ color: 0xd9f3ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }), mGold = new THREE.MeshBasicMaterial({ color: 0xd9c27a }), mBulb = new THREE.MeshBasicMaterial({ color: 0xfff0c8 });
  const mGlow = new THREE.PointsMaterial({ map: dotT, color: 0xffd9e8, size: 2.8, sizeAttenuation: true, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending });
  const sparkA = new THREE.PointsMaterial({ map: starT, color: 0xffe6fa, size: 0.2, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending });
  const sparkB = sparkA.clone();
  const mSpill = new THREE.MeshBasicMaterial({ map: spillT, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const mWhite = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide, fog: false }), mLeaf = new THREE.MeshBasicMaterial({ color: 0x3b7567, side: THREE.DoubleSide }),
    mLeaf2 = new THREE.MeshBasicMaterial({ color: 0x2a5248, side: THREE.DoubleSide }), mBrass = new THREE.MeshBasicMaterial({ color: 0xd8bd72 }), mReveal = new THREE.MeshBasicMaterial({ color: 0x5a9e89, side: THREE.DoubleSide }), mHit = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
  const mMould = new THREE.MeshLambertMaterial({ color: 0xbfe0d0 }), arcs = [];
  [[-0.5, 0.1], [-0.36, 0.035], [0.36, 0.035], [0.5, 0.1]].forEach(([dz, r]) => {
    const pts3 = []; for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI; pts3.push(new THREE.Vector3(Math.cos(a) * (HX - 0.1), WALL + Math.sin(a) * (RISE - 0.1), dz)); }
    arcs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts3), 40, r, 6, false));
    [-1, 1].forEach(side => arcs.push(new THREE.CylinderGeometry(r, r, WALL, 6).translate(side * (HX - 0.1), WALL / 2, dz))); });
  const gMould = merge(arcs);
  // positions à instancier
  const tmp = new THREE.Object3D(), mats = a => { tmp.updateMatrix(); a.push(tmp.matrix.clone()); };
  const mTable = [], mChair = [], mCry = [], mRing = [], mBulbs = [], mChain = [], glowPos = [], ribM = [], sparkPos = [[], []];
  for (let k = 0; k < NB; k++) {
    const zc = -(k + 0.5) * B, y0 = 4.35;
    tmp.rotation.set(0, 0, 0); tmp.scale.set(1, 1, 1); 
    TZ.forEach(tz => { tmp.rotation.set(0, 0, 0); tmp.scale.set(1, 1, 1.25); tmp.position.set(TX, 0, zc + tz); mats(mTable); tmp.scale.set(1, 1, 1);
      CH.forEach(c => { tmp.position.set(c[0], 0, zc + tz + c[1]); tmp.rotation.set(0, c[2], 0); mats(mChair); }); }); tmp.rotation.set(0, 0, 0);
    const CX = -0.6;
    [[0.95, 0, 90, 0.34], [0.7, -0.4, 70, 0.32], [0.45, -0.75, 46, 0.28], [0.22, -1.05, 26, 0.22], [0.5, 0.45, 40, 0.24]].forEach(t => { const r = t[0], dy = t[1], n = t[2], len = t[3];
      tmp.position.set(CX + 0, y0 + dy, zc); tmp.rotation.set(Math.PI / 2, 0, 0); tmp.scale.setScalar(r); mats(mRing);
      tmp.rotation.set(0, 0, 0);
      for (let i = 0; i < n; i++) { const a = i / n * 6.283 + k * 0.37; tmp.position.set(CX + Math.cos(a) * r, y0 + dy - len / 2 - 0.02, zc + Math.sin(a) * r); tmp.scale.set(1, len / 0.18, 1); mats(mCry); } });
    tmp.position.set(CX + 0, y0 - 1.0, zc); tmp.scale.set(2.2, 3.2, 2.2); mats(mCry);
    for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; tmp.position.set(CX + Math.cos(a) * 0.98, y0 + 0.2, zc + Math.sin(a) * 0.98); tmp.scale.set(1, 1, 1); mats(mBulbs); tmp.position.y -= 0.12; tmp.scale.set(2.2, 0.22, 2.2); mats(mChain); }
    tmp.position.set(CX + 0, y0 + 0.875, zc); tmp.scale.set(1, 1.75, 1); mats(mChain);
    glowPos.push(-0.6, y0 - 0.2, zc);
    tmp.position.set(0, 0, -k * B); tmp.scale.set(1, 1, 1); mats(ribM);
    for (let i = 0; i < 90; i++) { const f = 0.08 + rn() * 0.84, ph = f * Math.PI; sparkPos[i & 1].push(Math.cos(ph) * (HX - 0.08), WALL + Math.sin(ph) * (RISE - 0.08), -k * B + (rn() - 0.5) * 0.85); }
    for (let i = 0; i < 110; i++) sparkPos[i & 1].push(-HX + 0.04, 1.1 + rn() * 2.5, -k * B - (rn() < 0.5 ? rn() * 0.7 : B - rn() * 0.7));
  }
  const inst = (geo, mt, list) => { const m = new THREE.InstancedMesh(geo, mt, list.length); list.forEach((x, i) => m.setMatrixAt(i, x)); m.frustumCulled = false; return m; };
  const pts = (arr, mt) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); const o = new THREE.Points(g, mt); o.frustumCulled = false; return o; };
  const door = { asked: false, k: 0 }, leaves = [], hits = [];
  function segment(oz) {
    const gp = new THREE.Group(); gp.position.z = oz; sc.add(gp);
    const add = (geo, mt) => { const o = new THREE.Mesh(geo, mt); o.frustumCulled = false; gp.add(o); return o; };
    add(gFloor, mFloor); add(gVault, mVault); add(gWL, mL); add(gWR0, mR); add(gWRD, mD); add(gWR2, mR);
    gp.add(inst(gRib, mRib, ribM), inst(gMould, mMould, ribM));
    gp.add(inst(gCloth, cloth, mTable), inst(gTop, topM, mTable), inst(gPlates, plateM, mTable), inst(gGlass, glassM, mTable), inst(gChairPink, pink, mChair), inst(gChairWood, wood, mChair));
    gp.add(inst(gCrystal, mCrystal, mCry), inst(gRing, mGold, mRing), inst(gBulb, mBulb, mBulbs), inst(gChain, mGold, mChain), pts(glowPos, mGlow), pts(sparkPos[0], sparkA), pts(sparkPos[1], sparkB));
    // la porte, dans le mur de droite, travée n°1
    const pv = new THREE.Group(); pv.position.set(HX, 0, DZ - DW / 2); gp.add(pv); leaves.push(pv);
    const sp0 = DH - DW / 2, sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(DW, 0); sh.lineTo(DW, sp0); sh.absarc(DW / 2, sp0, DW / 2, 0, Math.PI, false); sh.lineTo(0, 0);
    const lg = new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: false, curveSegments: 14 }); lg.rotateY(-Math.PI / 2);
    pv.add(new THREE.Mesh(lg, mLeaf));
    [[0.3, 1.05], [1.15, 1.85]].forEach(r => pv.add(new THREE.Mesh(quad([-0.075, r[0], 0.22], [-0.075, r[0], DW - 0.22], [-0.075, r[1], DW - 0.22], [-0.075, r[1], 0.22], 1, 1), mLeaf2)));
    const hd = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.24), mBrass); hd.position.set(-0.1, 1.05, DW - 0.2); pv.add(hd);
    const rv = new THREE.CylinderGeometry(DW / 2, DW / 2, 0.4, 18, 1, true, 0, Math.PI); rv.rotateZ(Math.PI / 2); const ra = new THREE.Mesh(rv, mReveal); ra.position.set(HX + 0.2, sp0, DZ); gp.add(ra);
    [-1, 1].forEach(s => { const j = new THREE.Mesh(new THREE.BoxGeometry(0.4, sp0, 0.05), mReveal); j.position.set(HX + 0.2, sp0 / 2, DZ + s * DW / 2); gp.add(j); });
    const wr = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.4, 3.6), mWhite); wr.position.set(HX + 1.41, 1.7, DZ); gp.add(wr);
    const spill = new THREE.Mesh(quad([HX, 0.025, DZ - DW / 2], [HX - 3.6, 0.025, DZ - 1.7], [HX - 3.6, 0.025, DZ + 1.7], [HX, 0.025, DZ + DW / 2], 1, 1), mSpill); spill.frustumCulled = false; gp.add(spill);
    const hit = new THREE.Mesh(quad([HX - 0.03, 0, DZ + DW / 2], [HX - 0.03, 0, DZ - DW / 2], [HX - 0.03, DH + 0.5, DZ - DW / 2], [HX - 0.03, DH + 0.5, DZ + DW / 2], 1, 1), mHit); gp.add(hit); hits.push(hit);
  }
  [-L, 0, L].forEach(segment);
  sc.add(new THREE.AmbientLight(0xa4dccb, 1.0)); const key = new THREE.PointLight(0xffd0e4, 0.9, 16, 1.2); sc.add(key);
  const top = new THREE.DirectionalLight(0xffeedd, 0.35); top.position.set(-0.3, 1, 0.2); sc.add(top);
  // neige marine
  const SN = 380, sn = new Float32Array(SN * 3); for (let i = 0; i < SN * 3; i += 3) { sn[i] = (rn() - 0.5) * 18; sn[i + 1] = rn() * 5; sn[i + 2] = (rn() - 0.5) * 32; }
  const snow = pts(sn, new THREE.PointsMaterial({ map: dotT, color: 0xbfe6dc, size: 0.05, transparent: true, opacity: 0.55, depthWrite: false })); sc.add(snow);
  let t = 0; const rc = new THREE.Raycaster();
  const apply = () => { const e = ss(door.k, 0, 1); leaves.forEach(p => { p.rotation.y = 1.75 * e; }); mSpill.opacity = 0.9 * e; };
  return {
    scene: sc, fog: FOG, L,
    reset() { door.asked = false; door.k = 0; apply(); },
    getSave() { return { asked: !!door.asked, k: door.k }; },                                   // la porte du restaurant : cliquée / ouverte à quel point
    setSave(d) { if (!d) return; door.asked = !!d.asked; door.k = Math.max(0, Math.min(1, +d.k || 0)); apply(); },
    collide(p) {
      const zl = ((p.z - DZ + L / 2) % L + L) % L - L / 2, inDoor = door.k > 0.85 && Math.abs(zl) < DW / 2 - 0.22;
      let x = clamp(p.x, -HX + 0.45, inDoor ? HX + 1.9 : HX - 0.45), z = p.z;
      const kb = Math.floor(-z / B);
      for (let k = kb - 1; k <= kb + 1; k++) TZ.forEach(tz => { const zc = -(k + 0.5) * B + tz, dx = x - TX, dz = z - zc, hx = 0.97, hz = 1.2;
        if (Math.abs(dx) < hx && Math.abs(dz) < hz) { if (hx - Math.abs(dx) < hz - Math.abs(dz)) x = TX + (dx < 0 ? -hx : hx); else z = zc + (dz < 0 ? -hz : hz); }
        CH.forEach(c => { const ex = x - c[0], ez = z - (zc + c[1]), d = Math.hypot(ex, ez); if (d < 0.5 && d > 1e-4) { x = c[0] + ex / d * 0.5; z = zc + c[1] + ez / d * 0.5; } }); });
      p.x = x; p.z = z;
    },
    update(dt, p, cp) {
      t += dt;
      if (p.z < -L) p.z += L; else if (p.z > 0) p.z -= L;
      if (door.asked && door.k < 1) { door.k = Math.min(1, door.k + dt / 1.2); apply(); }
      mCrystal.opacity = 0.72 + 0.16 * Math.sin(t * 2.3); sparkA.opacity = 0.55 + 0.4 * Math.sin(t * 3.1); sparkB.opacity = 0.55 + 0.4 * Math.sin(t * 2.2 + 2);
      key.position.copy(cp);
      const a = snow.geometry.attributes.position, arr = a.array;
      for (let i = 0; i < SN; i++) { const j = i * 3; arr[j + 1] -= dt * (0.03 + 0.03 * ((i * 7) % 5) / 5); arr[j] += Math.sin(t * 0.5 + i) * dt * 0.02;
        if (arr[j + 1] < 0) arr[j + 1] += 5; if (arr[j] - cp.x > 9) arr[j] -= 18; else if (arr[j] - cp.x < -9) arr[j] += 18; if (arr[j + 2] - cp.z > 16) arr[j + 2] -= 32; else if (arr[j + 2] - cp.z < -16) arr[j + 2] += 32; }
      a.needsUpdate = true;
      let white = 0, exit = false;
      const zl = ((p.z - DZ + L / 2) % L + L) % L - L / 2;
      if (door.k > 0.85 && Math.abs(zl) < DW / 2 && p.x > HX - 1.2) { white = clamp((p.x - (HX - 1.0)) / 1.2, 0, 1); if (p.x > HX + 0.3) exit = true; }
      return { exit, white };
    },
    click(ray) { if (door.asked) return false; sc.updateMatrixWorld(true); rc.ray.copy(ray); rc.far = 7; const h = rc.intersectObjects(hits, false); if (h.length) { door.asked = true; return true; } return false; }
  };
}

// ═══ APRÈS LE TUNNEL : LA FORÊT ENNEIGÉE ET LA BALANÇOIRE (image « balançoire dans la brume ») ═══
// Tout est modélisé en 3D (aucune photo). Monde PÉRIODIQUE comme le restaurant : une tuile de 64 m est rendue en 3×3 autour du joueur,
// donc la forêt ne finit jamais, dans aucune direction.
// Sortie : cliquer (ou E) sur la balançoire pour s'asseoir ; elle se balance toute seule, puis tout devient blanc et on se retrouve debout devant elle.
// On s'assoit UNE fois : la balançoire fait 3 tours toute seule, puis le blanc ne se dissipe plus et on arrive dans l'ASILE (hallFrame -> enterAsile(), buildAsile() plus bas). Entre deux tours, la brume s'épaissit un peu : c'est le seul indice du compte.
function buildNeige() {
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
  S.add(new THREE.HemisphereLight(0xaeb4b2, 0x3d403f, 1.0));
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
  const wood = LM(0x3b322a), plank = LM(0x5e3b29);
  const rod = (a, b, r, m, par) => { const v = b.clone().sub(a), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.12, v.length(), 6), m); o.position.copy(a).addScaledVector(v, 0.5); o.quaternion.setFromUnitVectors(Yv, v.clone().normalize()); (par || T).add(o); return o; };
  rod(V(PX - 2.45, PY, PZ), V(PX + 2.45, PY, PZ), 0.1, wood);                         // la barre
  const leaves = [];
  [-2.1, 2.1].forEach(sx => [-1, 1].forEach(sz => {
    const top = V(PX + sx, PY + 0.12, PZ), foot = V(PX + sx + (sx < 0 ? -0.32 : 0.32), 0, PZ + sz * 1.35);
    rod(top, foot, 0.075, wood); obstC.push([foot.x, foot.z, 0.22]);
    for (let i = 0; i < 7; i++) {                                                     // la vigne grimpe le long des pieds
      const u = 0.12 + i * 0.12 + rn() * 0.05, g = new THREE.PlaneGeometry(0.11, 0.17);
      g.rotateZ(rn() * PI); g.rotateY(rn() * PI); g.translate(mix(top.x, foot.x, u) + (rn() - 0.5) * 0.1, mix(top.y, foot.y, u), mix(top.z, foot.z, u) + (rn() - 0.5) * 0.1); leaves.push(g);
    }
  }));
  [-2.1, 2.1].forEach(sx => {                                                         // petite traverse entre les deux pieds de chaque côté
    const a = V(PX + sx + (sx < 0 ? -0.2 : 0.2), PY * 0.35, PZ + 0.85), b = V(PX + sx + (sx < 0 ? -0.2 : 0.2), PY * 0.35, PZ - 0.85); rod(a, b, 0.05, wood);
  });
  T.add(new THREE.Mesh(merge(leaves), LM(0x3a5630, { side: THREE.DoubleSide })));
  const pv = new THREE.Group(); pv.name = 'pv'; pv.position.set(PX, PY, PZ); T.add(pv);   // tourne autour de la barre
  [-0.42, 0.42].forEach(x => rod(V(x, 0, 0), V(x, -LR, 0), 0.013, BM(0x2a2a2a), pv));
  const seatG = new THREE.Group(); seatG.position.set(0, -LR, 0); pv.add(seatG);
  add(new THREE.BoxGeometry(0.95, 0.06, 0.34), plank, 0, 0, 0, seatG); add(new THREE.BoxGeometry(0.88, 0.05, 0.3), SNOW, 0, 0.05, 0, seatG);
  const hit = add(new THREE.BoxGeometry(1.7, 1.3, 1.0), new THREE.MeshBasicMaterial({ visible: false }), 0, 0.3, 0, seatG); hit.name = 'seat';   // zone où l'on clique
  const haloMat = new THREE.SpriteMaterial({ map: glowT, color: 0xfff1d0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.3 });
  const halo = new THREE.Sprite(haloMat); halo.position.set(0, 0.45, 0); halo.scale.set(1.6, 1.6, 1); seatG.add(halo);   // un souffle de lumière au-dessus de la planche : c'est là qu'on s'assoit

  // ── la piste usée dans la neige (cercles autour de la balançoire) ──
  const trackT = canvasTex(512, 512, g => {
    g.strokeStyle = 'rgba(60,64,66,.38)'; g.lineWidth = 6; g.beginPath(); g.arc(256, 256, 214, 0.15, 5.2); g.stroke();
    g.strokeStyle = 'rgba(60,64,66,.22)'; g.lineWidth = 4; g.beginPath(); g.arc(256, 256, 190, 1.2, 6.0); g.stroke();
    puff(g, 256, 256, 60, 0.2, '40,42,44');
  });
  const track = add(new THREE.PlaneGeometry(26, 26), new THREE.MeshBasicMaterial({ map: trackT, transparent: true, depthWrite: false }), PX + 2, 0.03, PZ + 1, T); track.rotation.x = -PI / 2;
  const dent = add(new THREE.CircleGeometry(1.4, 20), new THREE.MeshBasicMaterial({ map: glowT, color: 0x2c2e30, transparent: true, opacity: 0.35, depthWrite: false }), PX, 0.035, PZ); dent.rotation.x = -PI / 2;

  // ── rochers noirs sous la neige, gros cailloux blancs au fond, congères ──
  const rock = (x, z, r) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rn() * PI; T.add(g);
    add(new THREE.IcosahedronGeometry(r, 1), LM(0x28282a), 0, r * 0.35, 0, g).scale.set(1.2, 0.8, 0.95);
    add(new THREE.SphereGeometry(r * 0.85, 10, 6), SNOW, 0, r * 0.95, 0, g).scale.set(1.1, 0.32, 0.9);
    obstC.push([x, z, r * 1.05]);
  };
  [[-4.2, -6.3, 0.7], [-3.5, -5.3, 0.5], [4.3, -5.9, 0.75], [4.9, -6.9, 0.55], [5.2, -5.2, 0.45], [-1.5, -15.5, 0.9]].forEach(a => rock(a[0], a[1], a[2]));
  [[-3, -13, 0.9], [-1.8, -13.5, 0.6], [-0.2, -13.1, 0.5], [2.6, -14.2, 0.7]].forEach(([x, z, r]) => { add(new THREE.SphereGeometry(r, 10, 7), LM(0xd2d4d4), x, r * 0.3, z).scale.set(1.3, 0.55, 0.9); });
  [[-8, -2, 1.6], [6, -2.5, 1.1], [-12, 6, 1.5], [12, -10, 1.3], [-4, 9, 0.9], [-18, -14, 1.8], [18, 12, 1.6], [3, 14, 1.2]].forEach(([x, z, r]) => { add(new THREE.SphereGeometry(r, 12, 8), SNOW, x, 0, z).scale.set(1, 0.32, 1); });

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
    if (placed.some(a => Math.hypot(a[0] - x, a[1] - z) < 5)) continue;
    placed.push([x, z, 1 + rn() * 0.8]);
  }
  placed.forEach(([x, z, s], i) => { limb(V(x, 0, z), Yv.clone(), 5.5 * s, 0.28 * s, i < 8 ? 4 : 3); obstC.push([x, z, 0.38 * s]); });
  T.add(new THREE.Mesh(merge(geos), BM(0x161717)));

  // ── la tuile est rendue 9 fois : la forêt ne finit jamais ──
  const tiles = [T]; for (let n = 1; n < 9; n++) tiles.push(T.clone());
  tiles.forEach(t => S.add(t));
  const pivots = tiles.map(t => t.getObjectByName('pv')), seatHits = tiles.map(t => t.getObjectByName('seat'));
  const rc = new THREE.Raycaster();

  // ── neige qui tombe (dans le monde, autour du joueur) ──
  const N = 1700, a = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { a[i * 3] = rn() * 30 - 15; a[i * 3 + 1] = rn() * 12; a[i * 3 + 2] = rn() * 30 - 15; }
  const fl = new THREE.BufferGeometry(); fl.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const flakes = new THREE.Points(fl, new THREE.PointsMaterial({ color: 0xf0f2f4, map: glowT, size: 0.12, transparent: true, opacity: 0.55, depthWrite: false })); flakes.frustumCulled = false; S.add(flakes);

  // ── la balançoire qui bouge toute seule : 0 repos | 1 on s'avance et on s'assoit | 2 elle se balance | 3 debout, le blanc se dissipe | 4 fini ──
  const PER = 2 * Math.PI / 2.1, RIDE = 3 * PER + 1.6, STAND = PZ + 1.7, eyeY = th => PY - LR * Math.cos(th) + 0.85;
  const ride = { ph: 0, t: 0, cx: 0, cz: 0, x0: 0, z0: 0 }; let rides = 0, t = 0; const last = { x: 0, z: 0 };
  const sm = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
  return {
    scene: S, fog: FOG, isOut: true,
    reset() { ride.ph = 0; ride.t = 0; rides = 0; S.fog.density = FOG0; },
    getSave() { return { rides: rides, ph: ride.ph, t: ride.t, n: ride.n || 0, cx: ride.cx, cz: ride.cz, x0: ride.x0, z0: ride.z0 }; },   // la balançoire : assis ou non, à quel moment, combien de tours
    setSave(d) { if (!d) return; rides = d.rides || 0; ride.ph = d.ph || 0; ride.t = d.t || 0; ride.n = d.n || 0; ride.cx = d.cx || 0; ride.cz = d.cz || 0; ride.x0 = d.x0 || 0; ride.z0 = d.z0 || 0; S.fog.density = FOG0 + 0.008 * Math.max(rides, ride.n); },
    get rides() { return rides; },
    setRides(n) { rides = n; S.fog.density = FOG0 + 0.008 * n; },
    click(ray) {
      if (ride.ph !== 0 || rides >= 3) return false;
      S.updateMatrixWorld(true); rc.ray.copy(ray); rc.far = 9;
      const h = rc.intersectObjects(seatHits, false); if (!h.length) return false;
      ride.cx = Math.round(h[0].point.x / P) * P; ride.cz = Math.round(h[0].point.z / P) * P;   // la tuile de la balançoire touchée
      ride.x0 = last.x; ride.z0 = last.z; ride.ph = 1; ride.t = 0; ride.n = 0; return true;
    },
    collide(p) {
      if (ride.ph === 1 || ride.ph === 2) return;
      const tx = Math.round(p.x / P) * P, tz = Math.round(p.z / P) * P;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const ox = tx + i * P, oz = tz + j * P;
        obstC.forEach(o => { const dx = p.x - (ox + o[0]), dz = p.z - (oz + o[1]), d = Math.hypot(dx, dz), r = o[2] + 0.35; if (d < r && d > 1e-4) { p.x = ox + o[0] + dx / d * r; p.z = oz + o[1] + dz / d * r; } });
      }
    },
    update(dt, p, cp) {
      t += dt;
      const tx = Math.round(p.x / P) * P, tz = Math.round(p.z / P) * P;
      let k = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) tiles[k++].position.set(tx + i * P, 0, tz + j * P);
      ground.position.set(tx, 0, tz); sky.position.set(p.x, 0, p.z);
      for (let i = 0; i < N; i++) {
        const j = i * 3; a[j + 1] -= dt * (0.4 + (i % 5) * 0.1); a[j] += dt * 0.15; if (a[j + 1] < 0) a[j + 1] += 12;
        const dx = a[j] - p.x; if (dx > 15) a[j] -= 30; else if (dx < -15) a[j] += 30;
        const dz = a[j + 2] - p.z; if (dz > 15) a[j + 2] -= 30; else if (dz < -15) a[j + 2] += 30;
      }
      fl.attributes.position.needsUpdate = true;

      let th = 0.03 * Math.sin(t * 0.9), white = 0, exit = false;                   // au repos elle bouge à peine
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
        white = sm((ride.t - (RIDE - 1.4)) / 1.4);
        const tour = Math.min(3, Math.floor(ride.t / PER));                       // un tour = un aller-retour complet de la balançoire
        if (tour > ride.n) { ride.n = tour; S.fog.density = FOG0 + 0.008 * tour; }
        if (ride.t >= RIDE) { rides = 3; white = 1; ride.ph = 4; exit = true; }
      } else if (ride.ph === 3) {                                                   // le blanc se dissipe, on peut bouger
        ride.t += dt; white = 1 - sm(ride.t / 1.5); if (ride.t >= 1.5) ride.ph = 0;
      } else if (ride.ph === 4) { white = 1; exit = true; }
      pivots.forEach(g => { g.rotation.x = th; });
      haloMat.opacity = (ride.ph === 0 && rides < 3) ? 0.22 + 0.12 * Math.sin(t * 2) : 0;
      last.x = p.x; last.z = p.z;
      return { exit, white };
    }
  };
}

// ───────────── entrée / sortie ─────────────
function fadeMusic(to, ms) {
    clearInterval(musicTimer);
    const A = window.IllusionAudio;
    const tgt = to ? (A ? A.getVolume() : 0.7) : 0;
    const v0 = music.volume, t0 = performance.now();
    musicTimer = setInterval(function() {
        const k = Math.min((performance.now() - t0) / ms, 1);
        music.volume = Math.max(0, Math.min(1, v0 + (tgt - v0) * k));
        if (k >= 1) clearInterval(musicTimer);
    }, 50);
}

function wake() {
    
    if (!active || waking) return;
    waking = true; stopDreamSave(); clearDreamSave();      // réveil voulu : le dreamcore est fini, plus rien à reprendre
    cover.style.transition = 'opacity 1.6s ease';
    cover.style.background = '#000';
    cover.style.opacity = '1';
    fadeMusic(0, 1600);
    setTimeout(function() {
        clearInterval(musicTimer);
        music.pause();
        if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
        setActive(false);
        ui.style.display = 'none';
        for (const k in keys) keys[k] = 0;
        jv.x = jv.y = lv.x = lv.y = 0;
        if (window.IllusionAudio) window.IllusionAudio.applySettings();
        const cb = onWakeCb; onWakeCb = null;
        if (cb) cb();
    }, 1700);
}

function start(cb, saved, opts) {
    loadAsileModule();                       // précharge le dernier dreamcore (final_stage.js)
    
    if (active) return;
    onWakeCb = cb; waking = false;
    Object.assign(P, { x: 0, y: 0, z: -25, vy: 0, yaw: 0, pitch: .28, bob: 0, mv: 0 });
    T = 0; jump = 0; where = 'tree'; seq = null; heartApi.reset(); dvEl.style.background = '';
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.z)) {
        P.x = saved.x; P.z = saved.z;
        P.yaw = Number.isFinite(saved.yaw) ? saved.yaw : 0;
        P.pitch = Number.isFinite(saved.pitch) ? saved.pitch : .28;
        T = Number.isFinite(saved.t) ? saved.t : 0;
        P.y = Number.isFinite(saved.y) ? saved.y : 0; P.vy = Number.isFinite(saved.vy) ? saved.vy : 0;   // même hauteur, même saut en cours
    }
    for (const k in keys) keys[k] = 0;
    jv.x = jv.y = lv.x = lv.y = 0;
    setActive(true);
    ui.style.display = 'block';
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* rien */ }
    cover.style.transition = 'none';
    cover.style.background = (opts && opts.white) ? '#fff' : '#000';
    cover.style.opacity = '1';
    rs();
    last = performance.now();
    requestAnimationFrame(loop);
    if (window.IllusionAudio) window.IllusionAudio.applySettings();
    music.currentTime = 0;
    music.volume = 0;
    // Au rechargement de la page le navigateur peut bloquer le son : on le relance au premier geste
    music.play().catch(function() {
        const again = function() {
            ['pointerdown', 'keydown', 'touchstart'].forEach(function(n) { removeEventListener(n, again, true); });
            if (active && !waking) music.play().catch(function() {});
        };
        ['pointerdown', 'keydown', 'touchstart'].forEach(function(n) { addEventListener(n, again, true); });
    });
    fadeMusic(1, 3000);
    stopDreamSave(); saveTimer = setInterval(saveDreamNow, 1000);
    if (saved && saved.place === 'hall') { enterHall(true); if (saved.hallSave && hallApi.setSave) hallApi.setSave(saved.hallSave); }
    if (saved && saved.place === 'out') { enterOut(true); if (saved.rides && hallApi.setRides) hallApi.setRides(saved.rides); if (saved.hallSave && hallApi.setSave) hallApi.setSave(saved.hallSave); }
    if (saved && saved.place === 'tree' && Number.isFinite(saved.heart)) { seq = { n: 'heart', t: saved.heart }; fadeMusic(0, 600); }   // le cœur était en train de s'enfoncer : on reprend à ce moment
    if (saved && saved.place === 'asile') { pendingAsile = true; try { if (window.BTLoad && window.BTLoad.hold) window.BTLoad.hold('asile'); } catch (e) { /* pas de loader */ }   // l'écran de chargement reste tant que l'asile n'est pas en place
    loadAsileModule().then(function() { pendingAsile = false; setTimeout(function() { try { if (window.BTLoad && window.BTLoad.release) window.BTLoad.release('asile'); } catch (e) { /* rien */ } }, 400); if (active && !waking) { enterAsile(true); if (hallApi && hallApi.isAsile) Object.assign(P, { x: saved.x, z: saved.z, yaw: saved.yaw || 0, pitch: saved.pitch || 0 }); if (saved.asile && hallApi.setSave) hallApi.setSave(saved.asile); } }); }
    // Les yeux s'ouvrent dans le rêve (les paupières de bedroom.js sont encore fermées dessous)
    if (!(saved && saved.place === 'asile')) requestAnimationFrame(function() { requestAnimationFrame(function() {   // (asile : le voile reste fermé tant qu'il charge, pas d'arbre entrevu)
        cover.style.transition = 'opacity 3s ease';
        cover.style.opacity = '0';
    }); });
}

// sortie immédiate (RESET POSITION, retour à la maison) : pas de fondu, pas de callback
function leave() {
    
    if (!active) return;
    stopDreamSave();
    waking = false; onWakeCb = null;
    clearInterval(musicTimer); music.pause();
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* rien */ }
    if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
    setActive(false);
    ui.style.display = 'none';
    for (const k in keys) keys[k] = 0;
    jv.x = jv.y = lv.x = lv.y = 0;
    if (window.IllusionAudio) window.IllusionAudio.applySettings();
}

function getState() {
    const r = function(v) { return +v.toFixed(3); };
    return { asile: where === 'hall' && hallApi.isAsile && hallApi.getSave ? hallApi.getSave() : undefined, hallSave: (where === 'hall' && !hallApi.isAsile && hallApi.getSave) ? hallApi.getSave() : undefined, heart: (seq && seq.n === 'heart') ? r(seq.t) : undefined, y: r(P.y), vy: r(P.vy), x: r(P.x), z: r(P.z), yaw: r(P.yaw), pitch: r(P.pitch), t: r(T % 60), place: where === 'hall' && hallApi.isAsile ? 'asile' : where === 'hall' && hallApi.isOut ? 'out' : where };
}

function warp(place) {                    // raccourci de test : IllusionDream.warp('asile') | 'neige' | 'restaurant'
    if (!active) return;
    seq = null; waking = false; cover.style.transition = 'none'; cover.style.opacity = '0';
    if (place === 'asile') { loadAsileModule().then(function() { enterAsile(false); }); } else if (place === 'neige' || place === 'out') enterOut(false); else if (place === 'restaurant' || place === 'hall') enterHall(false);
}
return { start: start, wake: wake, leave: leave, getState: getState, warp: warp, isWaking: function() { return waking; } };
}

window.IllusionDream = {
    active: false,
    // saved (facultatif) : { x, z, yaw, pitch, t } pour reprendre le rêve là où on l'avait laissé
    enter: function(onWake, saved, opts) {
        if (!bedApi) bedApi = buildBedroom();
        bedApi.start(onWake, saved, opts);
    },
    // Réveil volontaire (fondu au noir, puis callbackReveil) : il n'y a plus de bouton, c'est le jeu qui décide quand
    exit: function() { if (bedApi) bedApi.wake(); },
    // Sortie immédiate, sans callback
    leave: function() { if (bedApi) bedApi.leave(); },
    // Raccourci de test, dans la console (F12) pendant le rêve : IllusionDream.warp('asile')  (ou 'neige', 'restaurant')
    warp: function(p) { if (bedApi) bedApi.warp(p); },
    // Oublier la sauvegarde (le prochain dreamcore repartira du début)
    resetSave: function() { try { localStorage.removeItem('dreamcore.save'); localStorage.removeItem('dreamcore.last'); } catch (e) { /* rien */ } },
    // État à sauvegarder pendant qu'on rêve (null sinon, ou pendant le réveil)
    getState: function() {
        return (bedApi && this.active && !bedApi.isWaking()) ? bedApi.getState() : null;
    }
};
