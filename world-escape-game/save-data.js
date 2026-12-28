// world-escape-game/save-data.js : TOUTE la sauvegarde de l'escape game, dans UNE clé : 'escape-game.save'
// (déclarée dans le save-data.js principal, donc RESET / export / import / synchro la prennent en compte).
// S'utilise comme « store » du moteur d'objets : setupItems({ ..., store: window.EscapeSave })
(function () {
  'use strict';
  var KEY = 'escape-game.save';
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
    reset: function () { try { localStorage.removeItem(KEY); } catch (e) { } }   // efface SEULEMENT l'escape game
  };
})();
