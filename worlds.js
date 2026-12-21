// Liste des mondes. Pour en ajouter un : ajoute un objet dans WORLDS, rien d'autre.
// id    : identifiant (le même que dans loader.js > WORLD_FILES plus tard)
// name  : nom affiché
// image : image de la carte (optionnelle, sinon un fond sombre est utilisé)
// url   : page lancée au clic (null = pas encore jouable, la carte est affichée "bientôt")
window.WORLDS = [
  { id: 'dreamcore', name: 'Dreamcore',
    image: 'world-dreamcore/images/dreamcore/1.jpg',
    url: 'world_base.html?launch=1&world=dreamcore.js' },

  { id: 'evelyn', name: 'Snow house',
    image: 'world-neige/images/snowbound_house.png',
    url: 'world_base.html?launch=1&world=neige.js' },

  { id: 'looser-girl', name: 'Abnormal Es',
    image: 'world-looser-girl/images/looser-girl.jpg',   // à créer (si absente : fond sombre)
    url: 'world-looser-girl/index.html' }   // page à part : elle liste les 4 mondes de Looser Girl (Finally mine, puis 3 bientôt)
];
