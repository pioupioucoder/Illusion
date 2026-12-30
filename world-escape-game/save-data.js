// world-escape-game/save-data.js : TOUTE la sauvegarde de l'escape game, dans UNE clé : 'escape-game.save'
// (déclarée dans le save-data.js principal, donc RESET / export / import / synchro la prennent en compte).
// S'utilise comme « store » du moteur d'objets : setupItems({ ..., store: window.EscapeSave })
(function () {
  'use strict';
  var KEY = 'escape-game.save';
  var RETRY = 'escape-retry';
  // RETRY : on efface au TOUT DÉBUT du chargement, avant que le jeu lise ou réécrive quoi que ce soit
  function toutEffacer() {
    try {
      localStorage.removeItem(KEY);                        // porte, cadenas, objets, inventaire, ordinateur, intro, fin du jour
      localStorage.removeItem('escape-game.book-page');
      localStorage.removeItem('escape-game.book-word');
      var st = JSON.parse(localStorage.getItem('bt_player_state') || 'null');
      if (st) {
        if (st.worlds) delete st.worlds['escape-game.js'];  // position du joueur
        if (st.misc) Object.keys(st.misc).forEach(function (k) {
          if (k === 'memory-curtain-v1' || k.indexOf('placed:escape') === 0) delete st.misc[k];
        });
        localStorage.setItem('bt_player_state', JSON.stringify(st));
      }
    } catch (e) { console.warn('[escape] retry incomplet', e); }
  }
  try {
    if (sessionStorage.getItem(RETRY) === '1') { sessionStorage.removeItem(RETRY); toutEffacer(); }
  } catch (e) { }
  // contenu : position, inventory, drops, mags (moteur d'objets), flags, 'placed:...'
  function read() {
    try { var o = JSON.parse(localStorage.getItem(KEY)); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; }
  }
  function write(o) {
    var s = JSON.stringify(o);
    try { if (localStorage.getItem(KEY) !== s) localStorage.setItem(KEY, s); } catch (e) { console.warn('[escape] sauvegarde impossible', e); }
  }
  function get(k, def) { var v = read()[k]; return v === undefined ? def : v; }
  function set(k, v) { var o = read(); o[k] = v; write(o); }
  function r2(n) { return Math.round(n * 100) / 100; }

  window.EscapeSave = {
    get: get, set: set,
    savePosition: function (p, yaw, pitch) { set('position', { x: r2(p.x), y: r2(p.y), z: r2(p.z), yaw: r2(yaw || 0), pitch: r2(pitch || 0) }); },
    loadPosition: function () { return get('position', null); },        // null = première visite
    flag: function (name, value) { var f = get('flags', {}); if (value === undefined) return f[name]; f[name] = value; set('flags', f); return value; },
    retry: function () {                                 // recommence toute la partie 1
      try { sessionStorage.setItem(RETRY, '1'); } catch (e) { toutEffacer(); }
      location.reload();
    },
    reset: function () { try { localStorage.removeItem(KEY); } catch (e) { } }   // efface SEULEMENT l'escape game
  };
})();
