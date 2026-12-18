// sw.js – ILLUSION : ne fait plus rien. Il se désinstalle tout seul (il perturbait la musique et les images).
// Tu peux supprimer ce fichier du dépôt dans quelques jours, quand tous les visiteurs l'auront chargé une fois.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
    e.waitUntil(self.registration.unregister());
});
