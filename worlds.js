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

  { id: 'looser-girl', name: 'Looser Girl',
    image: '',
    url: null }   // pas encore un monde à part : la carte reste grisée (BIENTÔT)
];
