// intro.js : bouton « Enter » (clématite en pixels) puis court chargement des couvertures et musiques.
(function () {
  'use strict';
  var ROOT = new URL('./', document.currentScript.src).href;
  var MIN_MS = 1500, MAX_MS = 8000, CELLS = 20;   // au-delà de MAX_MS on entre, le reste finit en arrière-plan

  var css = document.createElement('style');
  css.textContent =
    '#intro{position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#ededed;font-family:"Press Start 2P",monospace;text-align:center;transition:opacity .5s;' +
    'background:repeating-linear-gradient(transparent 0 3px,rgba(0,0,0,.14) 3px 4px),radial-gradient(ellipse at center,#292929 0%,#171717 48%,#090909 100%)}' +
    '#intro .go{background:none;border:0;padding:12px;color:inherit;font:18px "Press Start 2P",monospace;cursor:pointer;text-shadow:3px 3px 0 #000}' +
    '#intro canvas{display:block;width:min(192px,52vw);aspect-ratio:4/5;margin-bottom:18px;image-rendering:pixelated;animation:bob 2s steps(4) infinite alternate}@keyframes bob{to{transform:translateY(-8px)}}@media (prefers-reduced-motion:reduce){#intro canvas{animation:none}}' +
    '#intro .go:hover canvas,#intro .go:focus-visible canvas{filter:brightness(1.2)}' +
    '#intro .go:focus-visible{outline:2px dashed #ccc}' +
    '#intro p{position:absolute;left:20px;right:20px;bottom:calc(22px + env(safe-area-inset-bottom,0px));margin:0;font:19px/1.3 "VT323",monospace;color:#999}' +
    '#intro a{color:#fff}' +
    '#intro h2{font-weight:400;font-size:clamp(22px,6vw,38px);margin:0 0 30px;text-shadow:3px 3px 0 #555}' +
    '#intro .cells{display:flex;gap:3px;width:min(420px,80vw)}' +
    '#intro .cells i{flex:1;height:10px;background:#252525}#intro .cells i.on{background:#cfcfcf}';
  document.head.appendChild(css);
  var font = document.createElement('link'); font.rel = 'stylesheet';
  font.href = 'https://fonts.googleapis.com/css2?family=Press+Start+2P&family=VT323&display=swap';
  document.head.appendChild(font);

  var root = document.createElement('div'); root.id = 'intro';
  document.documentElement.appendChild(root);

  // Petite clématite en pixels : elle pousse de la tige vers la fleur, puis flotte.
  var ART = [
    '................................',
    '...............oo...............',
    '..............ommo..............',
    '.............owmmwo.............',
    '............owwmmwwo............',
    '............owwmmwwo............',
    '........oo..owwmmwwo..oo........',
    '....oooowwo..ogmmgo..owwoooo....',
    '...ommwwwwo..ogmmgo..owwwwmmo...',
    '....ommmwwgo..ommo..ogwwmmmo....',
    '....owwmmggo..oggo..oggmmwwo....',
    '....owwwwmmgooggggoogmmwwwwo....',
    '.....owwgggmgggoogggmgggwwo.....',
    '.....ooooooggoggggoggoooooo.....',
    '...........oggooooggo...........',
    '...........oggogogggo...........',
    '.....ooooooggogoogoggoooooo.....',
    '.....owwgggmgggoggggmgggwwo.....',
    '....owwwwmmgooggggoogmmwwwwo....',
    '....owwmmggo..oggo..oggmmwwo....',
    '....ommmwwgo..ommo..ogwwmmmo....',
    '...ommwwwwo..ogmmgo..owwwwmmo...',
    '....oooowwo..ogmmgo..owwoooo....',
    '........oo..owwmmwwo..oo........',
    '............owwmmwwo............',
    '............owwmmwwo............',
    '.............owmmwos.....mmmss..',
    '..............ommoss...mmmmsm...',
    '...............oo.ss..mmmssmm...',
    '.....smmmm........ss.mmmsmmm....',
    '.....mssmmmm......ssmmssmmm.....',
    '......mmssmmm....ss.msmmmm......',
    '.......mmsssmm...ssssmmm........',
    '........mmmssmm.ss..............',
    '.........mmmmssmss..............',
    '...........mmmmss...............',
    '..............ss................',
    '..............ss................',
    '..............ss................',
    '..............ss................'
  ];
  function clematis(cv) {
    cv.width = 32; cv.height = 40;
    var g = cv.getContext('2d'), y = ART.length;
    var col = { o: '#464646', m: '#969696', g: '#bababa', w: '#ebebeb', s: '#787878' };
    var iv = setInterval(function () {
      y--;
      for (var x = 0; x < 32; x++) if (col[ART[y][x]]) { g.fillStyle = col[ART[y][x]]; g.fillRect(x, y, 1, 1); }
      if (!y) clearInterval(iv);
    }, 30);
  }

  function load(files, done) {
    root.innerHTML = '<h2>ILLUSION</h2><div class="cells">' + new Array(CELLS + 1).join('<i></i>') + '</div>';
    var cells = root.querySelectorAll('.cells i'), n = 0, t0 = Date.now();
    files.forEach(function (f) {
      fetch(new URL(f, ROOT).href).then(function (r) { return r.blob(); }).catch(function () { }).then(function () { n++; });
    });
    var iv = setInterval(function () {
      var el = Date.now() - t0, p = Math.min(n / files.length, el / MIN_MS);
      if (el >= MAX_MS) p = 1;
      cells.forEach(function (c, i) { c.className = i < Math.round(p * CELLS) ? 'on' : ''; });
      if (p < 1) return;
      clearInterval(iv);
      root.style.opacity = '0'; root.style.pointerEvents = 'none';
      setTimeout(function () { root.remove(); }, 500);
      if (done) done();
    }, 100);
  }

  function gate(onClick) {
    root.innerHTML = '<button type="button" class="go"><canvas aria-hidden="true"></canvas>ENTER</button>' +
      '<p>This is a little indie game that I craft.<br>Find a bit of <a href="' + ROOT + 'credit.html">info</a> about it here.</p>';
    clematis(root.querySelector('canvas'));
    root.querySelector('.go').addEventListener('click', onClick);
  }

  window.Intro = {
    gate: gate, load: load, close: function () { root.remove(); },
    seen: function (k) { try { return sessionStorage.getItem(k) === '1'; } catch (e) { return false; } },
    remember: function (k) { try { sessionStorage.setItem(k, '1'); } catch (e) { /* tant pis */ } }
  };
})();
