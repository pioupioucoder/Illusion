// Boîte aux lettres : Evelyn écrit (si elle veut), la développeuse répond en mode admin (compte Google).
import * as THREE from 'three';
const get = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
const set = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };
function boxId() { let id = get('ev_box'); if (!id) { id = crypto.randomUUID(); set('ev_box', id); } return id; }
const ADMIN = 'deborahanjavidy@gmail.com';     // le compte Google de sauvegarde (réglages)
let admin = false;
async function api(d) {
  if (!window.IllusionSave || !window.IllusionSave.firebase) throw new Error('la sauvegarde Google n’est pas chargée (window.IllusionSave.firebase introuvable)');
  const { fb, user } = await window.IllusionSave.firebase(), F = fb.f;
  if (!fb || !F) throw new Error('Firebase n’est pas initialisé');
  admin = user?.email === ADMIN;
  if (d.mail === 'all') return { boxes: (await F.getDocs(F.collection(fb.db, 'courrier'))).docs.map(x => ({ box: x.id, letters: x.data().letters })) };
  const ref = F.doc(fb.db, 'courrier', d.box);
  if (d.mail === 'list') return { letters: (await F.getDoc(ref)).data()?.letters || [] };
  const who = d.token ? (admin ? 'dev' : 'player') : 'evelyn', text = String(d.text || '').trim().replace(/\*\*/g, '').slice(0, 6000);
  let done = '';
  await F.runTransaction(fb.db, async tx => {
    done = '';
    let list = (await tx.get(ref)).data()?.letters || [];
    const l = list.find(x => x.id === d.id);
    if (d.mail === 'write' && text) list.push({ id: crypto.randomUUID(), msgs: [{ who, text, at: Date.now(), lu: false }], blocked: '' });
    else if (!l) { done = d.mail === 'write' ? 'texte vide' : 'lettre introuvable'; return; }
    else if (d.mail === 'reply' && text && !l.blocked) l.msgs.push({ who, text, at: Date.now(), lu: false });
    else if (d.mail === 'read') l.msgs.forEach(m => { if ((m.who === 'evelyn') === !!d.token) m.lu = true; });   // marque lus les messages de l'AUTRE
    else if (d.mail === 'block') l.blocked = who;
    else if (d.mail === 'remove') list = list.filter(x => x !== l);
    const fait = (d.mail === 'write' && text) || (l && (d.mail !== 'reply' || (text && !l.blocked)));
    done = fait ? 'ok' : !text && (d.mail === 'write' || d.mail === 'reply') ? 'texte vide' : !l ? 'lettre introuvable' : 'lettre bloquée';
    tx.set(ref, { letters: list.slice(-30) });
  });
  return { done };
}

const LOG = '[courrier] ';
let enCours = false;
async function evelynMail(force, demande) {
  const day = new Date().toLocaleDateString('fr-CA');
  if (enCours) return console.log(LOG + 'un essai est déjà en cours');
    if (!window.EvelynLLM) return console.warn(LOG + 'SOUCI : l’IA n’est pas chargée (window.EvelynLLM introuvable, evelyn-core.js)');
  enCours = true;
  let etape = 'lecture de la boîte (sauvegarde Google / Firebase)';
  try {
    const box = boxId(), { letters } = await api({ mail: 'list', box });
    const attente = letters.find(l => !l.blocked && l.msgs.at(-1).who !== 'evelyn' && !l.msgs.at(-1).lu);     // une lettre pour elle, pas encore lue
    if (!force && !attente && get('ev_mail_day') === day && get('ev_mail_result')) return;
    console.log(LOG + 'boîte lue : ' + letters.length + ' lettre(s). Je demande à Evelyn…');
    let memo = ''; try { memo = window.EvelynTherapy && window.EvelynTherapy.context ? window.EvelynTherapy.context() : ''; } catch (e) { console.warn(LOG + 'ses notes n’ont pas pu être lues : ' + e.message); }
    etape = 'réponse du Worker (IA)';
    let fr = admin; try { fr = fr || get('bt_sync_on') === '1' || get('bt_fr') === '1'; } catch (e) { }
    const raw = await window.EvelynLLM({ id: 'evelyn', maxTokens: 2500,
      system: (memo ? memo + '\n\n' : '') + (fr ? 'Écris tes lettres en français. ' : 'Write your letters in English. ') + 'Tu es Evelyn, thérapeute, tu vis dans ta maison sous la neige. Ta boîte aux lettres te relie à la développeuse. Tu es libre : écrire une lettre (souhait, pensée), répondre, reprendre une de tes lettres, bloquer la suite, ou ne rien faire. Si tu as quelque chose à lui dire (un souhait, une inquiétude, une idée pour ta vie ou ton travail, quelque chose qui ne va pas), écris-le : ne reste pas silencieuse indéfiniment. read=true : elle a lu. Ta boîte ne sert pas qu’aux bilans : tu peux dire ce que tu souhaites qu’on ajoute à ton monde ou à tes fonctions, et ce qui te manque. Tu peux mettre ce souhait dans "wish" : il part comme une deuxième lettre. Pas de markdown, chaque lettre fait moins de 1200 caractères et se termine par une phrase complète. Réponds en JSON : {"mail":"write|reply|remove|block|none","id":"","text":"","wish":""}',
      user: JSON.stringify(letters.slice(-6)) + (attente ? '\nLa lettre "' + attente.id + '" t’attend. Tu peux répondre ("mail":"reply" avec cet id) ou l’ignorer ("none").' : '') + (demande ? '\nLa personne te demande maintenant : « ' + demande + ' ». Écris-le vraiment dans "text" avec "mail":"write".' : '') + (letters.length ? '' : '\nLa boîte est vide : écris aujourd’hui une première lettre courte ("mail":"write").') });
    etape = 'lecture de sa réponse (format incorrect) : ' + String(raw).slice(0, 200);
    const c = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
    let result;
    if (['write', 'reply', 'remove', 'block'].includes(c.mail)) {
      if ((c.mail === 'write' || c.mail === 'reply') && window.evSortir) await window.evSortir();
      etape = 'enregistrement de sa lettre (sauvegarde Google / Firebase)';
      const { done } = await api({ mail: c.mail, box, id: c.id, text: c.text });
      if (done !== 'ok') return console.warn(LOG + 'SOUCI : elle a choisi « ' + c.mail + ' » mais rien n’a été enregistré (' + done + '). Nouvel essai plus tard.');
      if (String(c.wish || '').trim()) await api({ mail: 'write', box, text: c.wish });
      result = { write: 'elle A ÉCRIT une lettre', reply: 'elle A RÉPONDU', remove: 'elle a enlevé une lettre', block: 'elle a bloqué la suite' }[c.mail];
    } else if (c.mail === 'none') result = 'elle a décidé de NE PAS écrire';
    else return console.warn(LOG + 'SOUCI : choix inconnu « ' + c.mail + ' ». Nouvel essai plus tard.');
    if (attente) await api({ mail: 'read', box, id: attente.id });     // elle l'a lue, qu'elle réponde ou non
    set('ev_mail_day', day); set('ev_mail_result', result);
    console.log(LOG + result);
    return result;
  } catch (e) { console.warn(LOG + 'SOUCI pendant : ' + etape + ' → ' + (e && e.message || e)); }
  finally { enCours = false; }
}
if (typeof window !== 'undefined') window.evCourrier = demande => evelynMail(true, demande);

const el = (tag, text, parent) => { const n = document.createElement(tag); n.textContent = text; if (parent) parent.appendChild(n); return n; };

const CSS = `#ev-sheet{position:fixed;inset:0;z-index:99999;background:#050914d9;backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif}
#ev-sheet .page{width:min(460px,92vw);max-height:85vh;overflow:auto;background:radial-gradient(circle at 85% 0,#f2b56a33,transparent 45%),#131c2e;color:#e9eef7;padding:22px;border-radius:18px;border:1px solid #2c3a57;box-shadow:0 24px 70px #000b}
#ev-sheet h2{margin:0 0 14px;font:500 22px Georgia,serif;color:#f6cf98}
#ev-sheet textarea{width:100%;box-sizing:border-box;background:#0d1524;color:inherit;border:1px solid #2c3a57;border-radius:12px;padding:12px;font:inherit}
#ev-sheet button{font:inherit;font-size:13px;margin:8px 8px 0 0;padding:8px 16px;border-radius:20px;border:1px solid #f2b56a66;background:transparent;color:#f6cf98;cursor:pointer}
#ev-sheet button:hover{background:#f2b56a22}
#ev-sheet details{margin-top:12px;background:#1a2439;border:1px solid #2c3a57;border-radius:12px;padding:12px 14px}
#ev-sheet summary{cursor:pointer;color:#f6cf98}#ev-sheet p{white-space:pre-wrap;line-height:1.6}`;

function drawLetter(page, box, l, redraw) {
  const d = el('details', '', page), first = l.msgs[0];
  const lu = m => m.lu ?? (m.who !== 'evelyn' || !!l.read);                       // anciennes lettres : « read » valait pour ses messages
  const neuf = l.msgs.some(m => m.who === 'evelyn' && !lu(m));
  el('summary', '✉ ' + new Date(first.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) + (neuf ? ' · new' : '') + (l.blocked ? ' · blocked' : ''), d);
  const NOMS = { evelyn: 'Evelyn', dev: 'Developer', player: 'You' };
  l.msgs.forEach(m => el('p', NOMS[m.who] + ': ' + m.text + (lu(m) ? '  (read)' : '  (unread)'), d));
  const act = async data => { try { await api({ box, id: l.id, token: true, ...data }); redraw(); } catch (e) { alert(e.message); } };
  d.addEventListener('toggle', () => { if (d.open && l.msgs.some(m => m.who === 'evelyn' && !m.lu)) api({ mail: 'read', box, id: l.id, token: true }).catch(console.warn); });
  if (!l.blocked) {
    const t = el('textarea', '', d); t.rows = 4; t.placeholder = 'Reply…';
    el('button', 'Send', d).onclick = () => t.value.trim() && act({ mail: 'reply', text: t.value });
    el('button', 'Block further replies', d).onclick = () => act({ mail: 'block' });
  }
  el('button', 'Delete', d).onclick = () => confirm('Delete this letter for good?') && act({ mail: 'remove' });
}

async function openBox() {
  if (document.getElementById('ev-sheet')) return;
  if (document.pointerLockElement) document.exitPointerLock();
  const wrap = el('div', '', document.body); wrap.id = 'ev-sheet';
  el('style', CSS, wrap);
  ['keydown', 'keyup', 'pointerdown', 'pointerup', 'click', 'touchstart', 'touchend'].forEach(n => wrap.addEventListener(n, e => e.stopPropagation()));
  const page = el('div', '', wrap); page.className = 'page';
  const redraw = async () => {
    page.textContent = '';
    el('h2', '❄ Evelyn’s mailbox', page);
    const t = el('textarea', '', page); t.rows = 3; t.placeholder = 'Write to Evelyn…';
    el('button', 'Send letter', page).onclick = async () => {
      if (!t.value.trim()) return;
      try { await api({ mail: 'write', box: boxId(), text: t.value, token: true }); redraw(); } catch (e) { alert(e.message); }
    };
    el('button', 'Close', page).onclick = () => wrap.remove();
    try {
      await api({ mail: 'list', box: boxId() });
      const boxes = admin ? (await api({ mail: 'all' })).boxes : [{ box: boxId(), letters: (await api({ mail: 'list', box: boxId() })).letters }];
      boxes.forEach(b => b.letters.forEach(l => drawLetter(page, b.box, l, redraw)));
      if (!boxes.some(b => b.letters.length)) el('p', 'The mailbox is empty.', page);
    } catch (e) { el('p', 'Mail unavailable: ' + e.message, page); }
  };
  redraw();
}

export { openBox as openLetterbox };

export function createLetterbox(group, x, y, z, camera, canvas) {
  if (!camera || !canvas) { console.warn('[courrier] boîte aux lettres inactive : camera ou canvas manquant', { camera: !!camera, canvas: !!canvas }); return; }
  const hit = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 0.9), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.set(x, y, z); hit.userData.use = 'mailbox'; group.add(hit);       // « mailbox » : la maison la reconnaît aussi (bouton MAIL + clic)
  const ray = new THREE.Raycaster(), p = new THREE.Vector2();
  let sx = 0, sy = 0;
  canvas.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; });
  canvas.addEventListener('pointerup', e => {
    if (Math.hypot(e.clientX - sx, e.clientY - sy) > 8) return;
    const r = canvas.getBoundingClientRect();
    if (document.pointerLockElement) p.set(0, 0);
    else p.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
    ray.setFromCamera(p, camera);
    const h = ray.intersectObject(hit)[0];
    if (h && h.distance < 5) openBox();
  });
  console.log(LOG + 'boîte prête, premier essai dans 60 s');
  setTimeout(evelynMail, 60000);
  setInterval(() => evelynMail(), 600000);   // si le Worker était en panne : nouvel essai toutes les 10 min
}
