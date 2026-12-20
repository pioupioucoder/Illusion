// world-looser-girl/finally-mine/loader-finally-mine.js : écran de chargement de FINALLY MINE (?world=finally-mine.js).
// Chargé par world_base.html (ligne 6) à la place de loader.js. Il ne télécharge QUE ce dont Finally mine a besoin :
// le modèle d'Es et ses animations, ses voix et la musique yandere. (three.js et les scripts du jeu viennent de world_base.html.)
// Contrat avec world_base.html : window.BTLoad.active() = vrai tant que l'écran est affiché ; finish() le ferme (appelé par le monde quand Es est prête).
(function () {
  'use strict';
  var BASE = 'world-looser-girl/finally-mine/';
  var ES = ['Es.fbx', 'texture_diffuse.png', 'Walking.fbx', 'Running.fbx', 'Falling Down.fbx', 'Getting Up.fbx', 'Laughing.fbx'];
  var VOICES = [   // [noms possibles] : le premier trouvé suffit (mêmes noms que dans engine/yandere-core.js)
    ["sleep1-Zephyr… don’t wake up yet. Just wait for me, quietly, until I come back with a knife to cut off your legs—so you won’t run away from me again. And then, finally, we’ll be together foreve.mp3"],
    ["sleep2- I love you so much Zephyr.... I can't live without me, even if you hate me right now.mp3"],
    ["sleep3- i love you.mp3"],
    ["haha where are you going running away from me again hahaha i won't let you go this time.mp3"],
    ["-Why-can’t-you-love-me-Why don't you chose me, am i not enough for you.mp3"],
    ["Are you afraid of me Everything I’m doing is for us! We’ll live in a happy house together, and no one—neither Robin, Burned Toast, nor anyone else in your life—will keep us apart!.mp3"],
    ["Don’t let your guard down, my dear….mp3"], ["I'm here.mp3"], ["I'm right behing you.mp3"],
    ["I love you Zephyr,every inch of you ilove you Zephyr [angry voice].mp3"], ["I-love-you—I-love-you-to death.mp3"],
    ["I I  do eanything for you, i love you more than anything Zephyr.mp3"], ["Zephyr.mp3", "whipsering name.mp3"],
    ["shortlaugh.mp3"], ["longlaugh.mp3"]
  ];
  var MUSIC = 'audio/Jazmin Bean - Yandere (Almost Official Instrumental) REQUEST.mp3';   // pareil dans places/finally-mine-world.js

  var active = true, done = 0, total = 0, shown = 6, missing = [], bar, msg, root;
  function url(rel) { return BASE + rel.split('/').map(encodeURIComponent).join('/'); }

  function build() {
    root = document.createElement('div');
    root.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;background:radial-gradient(ellipse at center,#1a0309 0%,#050001 75%);color:#ffe3e8;font-family:Georgia,"Times New Roman",serif;transition:opacity .9s ease';
    root.innerHTML = '<div style="font-size:13px;letter-spacing:.34em;text-transform:uppercase;color:#c9788a">Looser Girl</div>' +
      '<div style="font:italic 600 clamp(34px,7vw,72px)/1 Georgia,serif;letter-spacing:.06em;color:#ffd6de;text-shadow:0 0 24px #ff2a55,0 0 4px #000">Finally mine</div>' +
      '<div style="width:min(420px,70vw);height:3px;background:#2a0710;border-radius:2px;overflow:hidden"><i id="fmBar" style="display:block;height:100%;width:6%;background:linear-gradient(90deg,#8c0510,#ff4a6a);transition:width .3s ease"></i></div>' +
      '<div id="fmMsg" style="font-size:13px;color:#a7606d;min-height:18px;text-align:center;max-width:80vw">Loading…</div>';
    document.documentElement.appendChild(root);
    bar = root.querySelector('#fmBar'); msg = root.querySelector('#fmMsg');
  }
  function setBar(p) { shown = Math.max(shown, p); if (bar) bar.style.width = Math.min(100, shown) + '%'; }
  function ok(rel) { return fetch(url(rel), { cache: 'force-cache' }).then(function (r) { return r.ok ? r.blob().then(function () { return true; }) : false; }).catch(function () { return false; }); }
  function one(names, label) {
    var i = 0;
    return (function next() { return ok(names[i]).then(function (g) { if (g) return; if (++i < names.length) return next(); missing.push(label); }); })()
      .then(function () { done++; setBar(6 + (done / total) * 74); });
  }
  function preload() {
    var jobs = [];
    ES.forEach(function (f) { jobs.push(function () { return one(['avatars/Es/' + f], 'avatars/Es/' + f); }); });
    VOICES.forEach(function (n) { jobs.push(function () { return one(n.map(function (x) { return 'audio/YandereText/' + x; }), 'voix ' + n[0].slice(0, 24)); }); });
    jobs.push(function () { return one([MUSIC], MUSIC); });
    total = jobs.length;
    var i = 0;
    function worker() { if (i >= jobs.length) return Promise.resolve(); return jobs[i++]().then(worker); }
    return Promise.all([worker(), worker(), worker(), worker()]).then(function () {
      if (missing.length) { console.warn('[Finally mine] fichiers introuvables :', missing); if (msg) msg.textContent = 'Missing files: ' + missing.length + ' (see the console, F12)'; }
      else if (msg) msg.textContent = 'Waking up…';
      setBar(85);
      var t = setInterval(function () { if (!active) clearInterval(t); else setBar(shown + (99 - shown) * 0.04); }, 400);   // la barre avance doucement pendant qu'Es se prépare
    });
  }
  function finish() {
    if (!active) return; active = false; setBar(100);
    if (root) { root.style.opacity = '0'; root.style.pointerEvents = 'none'; setTimeout(function () { if (root && root.parentNode) root.parentNode.removeChild(root); }, 1000); }
  }
  window.BTLoad = { active: function () { return active; }, finish: finish };

  if (document.body) build(); else document.addEventListener('DOMContentLoaded', build);
  preload();
  // sécurité : erreur de chargement du décor (panneau d'erreur de world_base) ou attente trop longue -> on ferme l'écran
  var guard = setInterval(function () {
    var p = document.getElementById('errorPanel');
    if ((p && p.style.display === 'flex') || !active) { clearInterval(guard); finish(); }
  }, 1000);
  setTimeout(finish, 180000);
})();
