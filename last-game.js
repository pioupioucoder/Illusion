// Retient le dernier jeu (ou sous-jeu) joué, pour le bouton LOAD GAME du menu.
// Nouveau jeu : ajoute une ligne dans GAMES (url depuis la racine du projet).
(function () {
  const KEY = 'illusion_last_game';
  const BASE = 'world_base.html?launch=1&world=';
  const GAMES = {
    'escape-game':  { name: 'Escape Game',          url: BASE + 'escape-game.js' },
    'dreamcore':    { name: 'Dreamcore',            url: BASE + 'dreamcore.js' },
    'neige':        { name: 'Evelyn the Therapist', url: BASE + 'neige.js' },
    'finally-mine': { name: 'Loveit',               url: BASE + 'finally-mine.js' },
    'home':         { name: 'Memory',               url: BASE + 'home.js' },
    'eternal':      { name: 'Eternal',              url: 'world-looser-girl/eternal/index.html' },
    'lytd':         { name: 'LYTD',                 url: 'world-looser-girl/LoveYouToDeath/index.html' }
  };
  const has = function (id) { return Object.prototype.hasOwnProperty.call(GAMES, id); };
  window.LastGame = {
    save: function (id) { if (has(id)) try { localStorage.setItem(KEY, id); } catch (e) { /* refusé */ } },
    get: function () { try { const id = localStorage.getItem(KEY); return has(id) ? GAMES[id] : null; } catch (e) { return null; } }
  };
  // Détection automatique quand la page d'un jeu s'ouvre (marche aussi avec les liens partagés).
  const path = location.pathname;
  if (/\/world_base(\.html)?$/.test(path)) {
    let w = (new URLSearchParams(location.search).get('world') || 'home.js').replace(/\.js$/, '');
    if (w === 'bedroom' || w === 'apartment') w = 'home';
    window.LastGame.save(w);
  } else if (path.indexOf('/world-looser-girl/eternal/') >= 0) window.LastGame.save('eternal');
  else if (path.indexOf('/world-looser-girl/LoveYouToDeath/') >= 0) window.LastGame.save('lytd');
})();
