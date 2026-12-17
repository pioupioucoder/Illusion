// sw.js – ILLUSION : redonne à la télé les vidéos déjà préchargées par loader.js (le reste passe normalement).
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener('fetch', function (e) {
    const url = new URL(e.request.url);
    if (url.origin !== location.origin || !/\.(mp4|webm|mp3|ogg|wav|m4a)$/i.test(url.pathname)) return;
    if (!e.request.headers.get('range')) return;          // le préchargement lui-même va sur le réseau
    e.respondWith((async function () {
        const key = new URL('__v/' + encodeURIComponent(decodeURIComponent(url.pathname)), self.registration.scope).href;
        const hit = await (await caches.open('bt-videos')).match(key);
        if (!hit) return fetch(e.request);
        const blob = await hit.blob();
        const m = /bytes=(\d*)-(\d*)/.exec(e.request.headers.get('range')) || [];
        let start = m[1] ? Number(m[1]) : 0;
        let end = m[2] ? Number(m[2]) : blob.size - 1;
        if (!m[1] && m[2]) { start = Math.max(0, blob.size - Number(m[2])); end = blob.size - 1; }
        end = Math.min(end, blob.size - 1);
        return new Response(blob.slice(start, end + 1), { status: 206, headers: {
            'Content-Type': hit.headers.get('content-type') || 'video/mp4',
            'Content-Range': 'bytes ' + start + '-' + end + '/' + blob.size,
            'Content-Length': String(end - start + 1),
            'Accept-Ranges': 'bytes'
        } });
    })());
});
