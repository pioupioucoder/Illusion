import * as THREE from 'three';
import { createBookReader } from './bookreader.js';

// ==========================================
// ILLUSION — LA TÉLÉ (objects/tv.js)
// ==========================================
// Télé vintage + lecteur de disquettes sous la télé + étagère à disquettes.
// Chaque dossier de /videos = une disquette (liste dynamique via videos.php).
// Utilisation : buildTV(scene, { camera, canvas });

export function buildTV(scene, o) {
    const camera = o.camera;
    const canvas = o.canvas;

    // Mémoire de la télé : UNE clé « bt_tv_state » déclarée dans save-data.js (KEYS.tv).
    // save-data.js la redirige tout seul vers le bon profil (joueur / admin) et, pour l'admin, l'envoie au cloud.
    const TV_MEM_KEY = 'bt_tv_state';
    let lastTVMem = null;
    function readTVMem() {
        try {
            const raw = localStorage.getItem(TV_MEM_KEY);
            const o = raw ? JSON.parse(raw) : null;
            if (o && typeof o === 'object') { lastTVMem = JSON.stringify(o); return o; }
        } catch (e) {}
        return null;
    }
    function writeTVMem(obj) {
        const str = JSON.stringify(obj);
        if (str === lastTVMem) return;          // rien n'a changé : on n'écrit pas (pas d'envoi cloud pour rien)
        lastTVMem = str;
        try { localStorage.setItem(TV_MEM_KEY, str); } catch (e) {}
    }
    const tvInitial = readTVMem();              // état de la dernière partie (null = première partie)

    // ─── TÉLÉVISION ──────────────────────────────────────────────
    function createIconTexture(kind) {
        const c = document.createElement('canvas');
        c.width = 64; c.height = 64;
        const x = c.getContext('2d');
        x.clearRect(0, 0, 64, 64);
        x.strokeStyle = '#ffffff';
        x.lineWidth = 8;
        x.lineCap = 'round';
        x.beginPath();
        if (kind === 'power') {                 // ⏻ : cercle ouvert en haut + trait vertical
            x.arc(32, 35, 17, -Math.PI / 2 + 0.7, -Math.PI / 2 - 0.7 + Math.PI * 2);
            x.moveTo(32, 9); x.lineTo(32, 30);
        } else {                                // + (vidéo suivante) / − (vidéo précédente)
            x.moveTo(14, 32); x.lineTo(50, 32);
            if (kind === 'plus') { x.moveTo(32, 14); x.lineTo(32, 50); }
        }
        x.stroke();
        return new THREE.CanvasTexture(c);
    }

    // Vidéos de la télé : chaque sous-dossier de /videos = une disquette.
    // Liste lue dynamiquement via videos.php (rien à écrire à la main). Disquette par défaut : Zeph.
    // Lecture ALÉATOIRE sans répétition : on tire dans un « sac » mélangé, et on ne rejoue une vidéo
    // que quand toutes celles de la disquette ont été vues.
    const TVTapes = {
        cassettes: [],
        current: null,
        bags: {},      // nom de disquette → { queue: [fichiers], last: dernier fichier joué }
        refresh() {
            const getJson = url => fetch(url + '?t=' + Date.now())
                .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
            // En ligne il n'y a pas de PHP (le serveur renvoie le texte de videos.php) : on lit alors assets-manifest.json,
            // déjà tenu à jour avec le reste du jeu, et on en déduit les disquettes (dossiers de videos/) et leurs vidéos.
            const fromManifest = () => getJson('assets-manifest.json').then(m => {
                const isVid = /\.(mp4|webm|ogv|mov|m4v)$/i, by = {}, loose = [];
                ((m && m.files) || []).forEach(f => {
                    const p = String((f && f.path) || '');
                    if (!/^videos\//i.test(p) || !isVid.test(p)) return;
                    const parts = p.split('/');
                    if (parts.length === 2) loose.push(parts[1]);
                    else if (parts.length === 3) (by[parts[1]] = by[parts[1]] || []).push(parts[2]);
                });
                const cmp = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });
                const out = Object.keys(by).sort(cmp).map(n => ({ name: n, videos: by[n].sort(cmp) }));
                if (loose.length) out.push({ name: '(vrac)', videos: loose.sort(cmp), root: true });
                return { cassettes: out };
            });
            return getJson('videos.php')
                .catch(fromManifest)
                .then(data => {
                    this.cassettes = (data && data.cassettes) || [];
                    if (!this.cassettes.length) console.warn('[TV] aucune disquette trouvée dans /videos');
                    if (!this.current) {
                        const saved = (tvInitial && typeof tvInitial.disk === 'string') ? tvInitial.disk : null;
                        const pick = [saved, 'Zeph'].find(n => n && this.find(n));
                        this.current = pick || (this.cassettes[0] && this.cassettes[0].name) || null;
                    }
                })
                .catch(err => console.error('[TV] liste des vidéos illisible (ni videos.php ni assets-manifest.json)', err));
        },
        find(name) { return this.cassettes.find(c => c.name === name); },
        names() { return this.cassettes.map(c => c.name); },
        select(name) {
            this.current = name;
        },
        fillBag(c) {
            const bag = this.bags[c.name] || (this.bags[c.name] = { queue: [], last: null });
            // on enlève ce qui n'existe plus ; les nouvelles vidéos s'ajoutent au sac
            bag.queue = bag.queue.filter(f => c.videos.includes(f));
            if (!bag.queue.length) {
                const q = c.videos.slice();
                for (let i = q.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    const tmp = q[i]; q[i] = q[j]; q[j] = tmp;
                }
                // pas deux fois la même d'affilée quand le sac se vide
                if (q.length > 1 && q[0] === bag.last) { const tmp = q[0]; q[0] = q[q.length - 1]; q[q.length - 1] = tmp; }
                bag.queue = q;
            }
            return bag;
        },
        pathOf(c, file) {
            const base = c.root ? 'videos/' : 'videos/' + encodeURIComponent(c.name) + '/';
            return base + encodeURIComponent(file);
        },
        // la prochaine vidéo, SANS la consommer (pour la précharger)
        peekPath() {
            const c = this.find(this.current);
            if (!c || !c.videos.length) return null;
            return this.pathOf(c, this.fillBag(c).queue[0]);
        },
        nextPath() {
            const c = this.find(this.current);
            if (!c || !c.videos.length) return null;
            const bag = this.fillBag(c);
            const file = bag.queue.shift();
            bag.last = file;
            return this.pathOf(c, file);
        }
    };
    window.TVTapes = TVTapes;
    let tapesReady = null;
    function ensureTVTapes() {
        if (!tapesReady) tapesReady = TVTapes.refresh();
        return tapesReady.then(() => TVTapes);
    }

    function getNextVideoPath() {
        return ensureTVTapes().then(t => {
            const path = t.nextPath();
            if (!path) throw new Error('aucune vidéo sur la disquette');
            return path;
        });
    }

    function createVintageTV() {
        const group = new THREE.Group();
        // Le poste est surélevé : le lecteur de disquettes prend la place sous la télé (sans toucher l'étagère du bas)
        const top = new THREE.Group();
        top.position.y = 0.11;
        group.add(top);
        const shelfMat = new THREE.MeshLambertMaterial({ color: 0x2a1a0a });
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 1.0), shelfMat);
        shelf.position.set(0, 0.30, 0);
        shelf.castShadow = true;
        shelf.receiveShadow = true;
        group.add(shelf);

        const legMat = new THREE.MeshLambertMaterial({ color: 0x666666 });
        const legPositions = [
            [-0.75, 0.15, -0.40],
            [0.75, 0.15, -0.40],
            [-0.75, 0.15, 0.40],
            [0.75, 0.15, 0.40]
        ];
        legPositions.forEach(pos => {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.30, 6), legMat);
            leg.position.set(pos[0], pos[1], pos[2]);
            leg.castShadow = true;
            group.add(leg);
        });



        const bodyMat = new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.7, roughness: 0.3 });
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 0.7), bodyMat);
        body.position.set(0, 0.90, 0);
        body.castShadow = true;
        body.receiveShadow = true;
        top.add(body);

        const screenWidth = 1.05,
            screenHeight = 0.68;
        const blackMat = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide });
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(screenWidth, screenHeight), blackMat);
        screen.position.set(0, 0.90, 0.39);
        top.add(screen);

        // ════════════════════════════════════════════════════════════════════════════════════════
        //  VIDÉO DE LA TÉLÉ : POURQUOI ELLE SE COUPAIT, ET CE QUI LA PROTÈGE  (NE PAS « SIMPLIFIER »)
        //  Symptôme : la vidéo se figeait, sautait à une autre ou repartait du début (surtout au démarrage, et en ligne).
        //  Causes probables, trouvées en lisant le code (pas reproduites à la main). CHACUNE est traitée plus bas :
        //  si tu en retires une, le bug peut revenir.
        //   1. SON. Un AudioContext créé SANS geste du joueur démarre « suspended ». Y brancher la vidéo
        //      (createMediaElementSource) avant qu'il tourne peut figer la vidéo (le son pilote l'horloge de lecture).
        //      -> attachAudioGraph() ne branche le graphe WebAudio QUE quand le contexte est « running ».
        //         Avant, la télé utilise le volume simple de la vidéo (même rendu, sans le filtre « étouffé »).
        //   2. GARDIEN (setInterval « lecture figée »). Il confondait « page occupée » et « vidéo cassée » (écran de chargement,
        //      onglet masqué, son suspendu) et rechargeait ou remplaçait une vidéo saine.
        //      -> il ne contrôle plus dans ces cas ; ensuite il essaie un coup de pouce (nudge), puis un rechargement au même
        //         endroit (retryHere), et seulement après la vidéo suivante (skipBroken). stallInfo() écrit l'état exact dans la console.
        //   3. FICHIERS. Les mp4 YouTube sont souvent en VP9/AV1 (lourds à décoder) ou avec l'index en fin de fichier (démarrage lent).
        //      -> convertir en H.264 + AAC, 720p max, « faststart » : script convertir-videos.ps1. Plus léger sur XAMPP ET en ligne.
        //  Ne remplace pas ce système par un simple video.src = ... ; video.play() : c'est ce qui coupait avant.
        // ════════════════════════════════════════════════════════════════════════════════════════
        const video = document.createElement('video');
        video.loop = false;
        video.muted = false;
        video.playsInline = true;
        video.crossOrigin = "anonymous";
        video.preload = "metadata";   // la télé est éteinte au départ : on ne télécharge rien avant de l'allumer

        let history = [];
        let historyIndex = -1;

        // ── Lecture simple et robuste ──
        //    Avant : la vidéo suivante était téléchargée ENTIÈRE en mémoire (blob) pendant que l'actuelle jouait.
        //    Ça pouvait saccader la lecture, saturer la mémoire et mélanger les vidéos. Le navigateur a déjà son
        //    propre cache (et les mp4 sont en "faststart"), donc on lit directement le fichier. ──
        let loadToken = 0;      // un chargement plus récent annule les précédents (évite les mélanges de vidéos)
        let failStreak = 0;     // vidéos illisibles d'affilée (sécurité anti-boucle)
        let stuck = 0;          // contrôles consécutifs où la vidéo n'avance pas
        let reloads = 0;        // relances déjà tentées pour la vidéo en cours
        let lastT = -1;

        function cancelLoads() { loadToken++; }

        function setSource(path) {
            stuck = 0; reloads = 0; lastT = -1;
            video.src = path;
            video.load();
            if (window._isOn && window._tvHasDisk) {        // pas de son sans disquette dans le lecteur
                video.preload = 'auto';
                video.play().catch(() => {});
            }
        }

        function loadVideoAndAddToHistory(videoPath) {
            if (historyIndex < history.length - 1) {
                history = history.slice(0, historyIndex + 1);
            }
            history.push(videoPath);
            historyIndex = history.length - 1;
            setSource(videoPath);
        }

        function loadRandomVideo() {
            const my = ++loadToken;
            getNextVideoPath()
                .then(videoPath => {
                    if (my !== loadToken) return;           // un chargement plus récent a pris le relais
                    loadVideoAndAddToHistory(videoPath);
                })
                .catch(err => {
                    console.error('❌ Aucune vidéo disponible pour la télé', err);
                });
        }

        function nextVideo() {
            if (!window._tvHasDisk) return;
            failStreak = 0;
            loadRandomVideo();
        }

        function prevVideo() {
            if (!window._tvHasDisk) return;
            cancelLoads();
            if (historyIndex <= 0) {                // pas de vidéo précédente : on relance celle en cours
                try { video.currentTime = 0; if (window._isOn) video.play().catch(() => {}); } catch (e) {}
                return;
            }
            historyIndex--;
            setSource(history[historyIndex]);
        }

        // ── Anti-bug : une vidéo cassée ou figée ne bloque plus jamais la télé ──
        function skipBroken(why) {
            if (!window._isOn || !window._tvHasDisk) return;
            failStreak++;
            console.warn('[TV] vidéo ignorée (' + why + ') :', video.currentSrc || video.src);
            if (failStreak > 5) {                   // évite une boucle infinie (serveur coupé, dossier vide...)
                console.error('[TV] trop d\'erreurs d\'affilée : lecture automatique arrêtée (bouton suivant pour réessayer)');
                return;
            }
            loadRandomVideo();
        }

        video.addEventListener('error', function () {
            if (video.getAttribute('src')) skipBroken('erreur de lecture');
        });
        video.addEventListener('playing', function () { failStreak = 0; stuck = 0; });

        function retryHere() {
            const t = video.currentTime;
            console.warn('[TV] lecture figée, nouvelle tentative à', t.toFixed(1), 's');
            video.addEventListener('loadedmetadata', function once() {
                video.removeEventListener('loadedmetadata', once);
                try { video.currentTime = t; } catch (e) {}
                video.play().catch(() => {});
            });
            video.load();
        }

        // Petit coup de pouce avant de recharger : un décodeur qui s'endort repart souvent avec un tout petit saut en avant
        function nudge() {
            console.warn('[TV] coup de pouce à', video.currentTime.toFixed(1), 's');
            try { video.currentTime = video.currentTime + 0.1; } catch (e) {}
            video.play().catch(() => {});
        }

        // Écrit dans la console POURQUOI la vidéo est figée (état du lecteur, tampon, son, fichier)
        function stallInfo() {
            let buf = '0';
            try { const b = video.buffered; if (b.length) buf = b.end(b.length - 1).toFixed(1); } catch (e) {}
            return 'etat=' + video.readyState + ' reseau=' + video.networkState + ' temps=' + video.currentTime.toFixed(1) +
                ' tampon=' + buf + ' son=' + (actx ? actx.state : 'simple') + ' fichier=' + (video.currentSrc || video.src);
        }

        // GARDIEN : toutes les 2 s, si la vidéo "joue" mais n'avance plus -> coup de pouce, puis rechargement au même endroit,
        // puis vidéo suivante. NE CONTRÔLE PAS quand la page est occupée (écran de chargement, onglet masqué, son suspendu) :
        // la vidéo y est figée sans être cassée, et la recharger la COUPERAIT. (Voir le bloc « VIDÉO DE LA TÉLÉ » plus haut.)
        setInterval(function () {
            const pageBusy = document.hidden ||
                (window.BTLoad && window.BTLoad.active && window.BTLoad.active()) ||
                (actx && graphReady && actx.state !== 'running');
            if (pageBusy || !window._isOn || !window._tvHasDisk || !video.getAttribute('src') ||
                video.paused || video.ended || video.seeking) {
                stuck = 0; lastT = video.currentTime; return;
            }
            if (Math.abs(video.currentTime - lastT) > 0.05) {   // ça avance : tout va bien
                stuck = 0; lastT = video.currentTime; return;
            }
            const limit = video.readyState < 3 ? 8 : 3;          // ~16 s si ça charge, ~6 s sinon
            if (++stuck >= limit) {
                stuck = 0;
                console.warn('[TV] lecture figée : ' + stallInfo());
                if (reloads === 0) { reloads++; nudge(); }
                else if (reloads === 1) { reloads++; retryHere(); }
                else skipBroken('lecture figée');
            }
        }, 2000);

        loadRandomVideo();

        video.addEventListener('ended', function() {
            loadRandomVideo();
        });

        // ── La télé est ÉTEINTE au départ : rien ne joue tant qu'on ne l'allume pas ──
        window._isOn = false;
        window._tvHasDisk = false;
        video.pause();

        // ── Mémoire : la télé retrouve l'état de la dernière partie (allumée/éteinte, volume, disquette dans le lecteur).
        //    Première partie (rien de sauvegardé) : télé ÉTEINTE, disquette Zeph dans le lecteur. ──
        const initialState = tvInitial;
        let volumeSetting = (initialState && initialState.volume > 0) ? initialState.volume : 0.6;
        let savedDiskName;        // undefined = jamais choisi (1re partie) ; null = éjectée ; sinon nom de la disquette insérée
        let stateReady = false;   // on ne sauvegarde qu'une fois l'état restauré (sinon on écraserait la mémoire)

        const videoTexture = new THREE.VideoTexture(video);
        videoTexture.minFilter = THREE.LinearFilter;
        videoTexture.magFilter = THREE.LinearFilter;
        window._videoTexture = videoTexture;
        const videoMaterial = new THREE.MeshBasicMaterial({ map: videoTexture, side: THREE.DoubleSide });

        function saveTVState() {
            if (!stateReady) return;
            writeTVMem({
                isOn: !!window._isOn,
                volume: volumeSetting,
                disk: savedDiskName
            });
        }

        // ── Son réaliste : WebAudio (volume + filtre "étouffé" selon l'endroit où on se trouve) ──
        // SON — NE PAS brancher la vidéo sur un AudioContext « suspended » : la vidéo se fige (voir le bloc « VIDÉO DE LA TÉLÉ »).
        // Tant que le contexte ne tourne pas (pas encore de clic / touche), gainNode reste null et audioUpdate() règle video.volume.
        let actx = null, lpNode = null, gainNode = null, graphReady = false;
        function attachAudioGraph() {
            if (graphReady || !actx || actx.state !== 'running') return;
            try {
                const src = actx.createMediaElementSource(video);   // ne peut être fait qu'UNE fois par élément vidéo
                lpNode = actx.createBiquadFilter();
                lpNode.type = 'lowpass';
                lpNode.frequency.value = 20000;
                gainNode = actx.createGain();
                gainNode.gain.value = 0;
                src.connect(lpNode);
                lpNode.connect(gainNode);
                gainNode.connect(actx.destination);
                video.volume = 1;
                graphReady = true;
            } catch (e) {
                console.warn('[TV] WebAudio indisponible, volume simple utilisé.', e);
                lpNode = null; gainNode = null;
            }
        }
        function initAudioGraph() {
            try {
                if (!actx) {
                    const AC = window.AudioContext || window.webkitAudioContext;
                    actx = new AC();
                    actx.onstatechange = attachAudioGraph;           // dès qu'il passe à « running » (après un geste), on branche
                }
                if (actx.state === 'suspended') actx.resume().catch(() => {});
                attachAudioGraph();
            } catch (e) {
                console.warn('[TV] WebAudio indisponible, volume simple utilisé.', e);
                actx = null; lpNode = null; gainNode = null;
            }
        }

        let curGain = 0, curCut = 20000;
        video.volume = 0;
        function audioUpdate(dt, targetGain, targetCut) {
            if (!window._isOn) targetGain = 0;
            const k = Math.min(1, dt * 5);
            curGain += (targetGain - curGain) * k;
            curCut += (targetCut - curCut) * k;
            if (gainNode) {
                gainNode.gain.value = curGain * volumeSetting;
                lpNode.frequency.value = curCut;
            } else {
                video.volume = Math.max(0, Math.min(1, curGain * volumeSetting));
            }
        }

        // Écran : la vidéo ne s'affiche que si la télé est allumée ET qu'une disquette est dans le lecteur
        function applyScreen() {
            if (window._isOn && window._tvHasDisk) {
                screen.material = videoMaterial;
                video.preload = 'auto';
                if (video.src) video.play().catch(err => {
                    if (!err || err.name !== 'AbortError') console.warn('[TV] lecture impossible :', err);
                });
            } else {
                video.pause();
                screen.material = blackMat;
            }
            screen.material.needsUpdate = true;
        }

        function setPower(on) {
            window._isOn = !!on;
            if (on) {
                initAudioGraph();
                if (actx && actx.state === 'suspended') actx.resume();
                if (window._tvRefreshDisks) window._tvRefreshDisks();
            }
            applyScreen();
            saveTVState();
        }

        video.addEventListener('error', function(e) {
            console.error('❌ Erreur vidéo :', video.src, e);
        });

        const frameMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.75, 0.04), frameMat);
        frame.position.set(0, 0.90, 0.35);
        top.add(frame);

        const knobMat = new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 0.5, roughness: 0.4 });
        const knobConfigs = [
            { x: -0.4, symbol: 'power', action: 'power' },
            { x: 0, symbol: 'plus', action: 'next' },
            { x: 0.4, symbol: 'minus', action: 'prev' }
        ];
        const knobMeshes = [];
        knobConfigs.forEach((cfg) => {
            const mat = knobMat.clone();
            const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.10, 8), mat);
            knob.rotation.x = Math.PI / 2;
            knob.position.set(cfg.x, 0.47, 0.42);
            knob.castShadow = true;
            top.add(knob);
            knobMeshes.push(knob);
            knob.userData.action = cfg.action;
            const iconTex = createIconTexture(cfg.symbol);
            const iconMat = new THREE.MeshBasicMaterial({
                map: iconTex,
                transparent: true,
                side: THREE.DoubleSide,
                depthTest: true,
                depthWrite: false
            });
            const icon = new THREE.Mesh(new THREE.PlaneGeometry(0.10, 0.10), iconMat);
            // enfant du bouton : suit son enfoncement ; le cylindre est couché, sa face avant = +y local
            icon.rotation.x = -Math.PI / 2;
            icon.position.set(0, 0.052, 0);
            knob.add(icon);
        });
        const antMat = new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.8, roughness: 0.2 });
        const start1 = new THREE.Vector3(-0.30, 1.35, 0.1);
        const end1 = new THREE.Vector3(-0.40, 2.05, 0.15);
        const mid1 = new THREE.Vector3().addVectors(start1, end1).multiplyScalar(0.5);
        const dir1 = new THREE.Vector3().subVectors(end1, start1);
        const len1 = dir1.length();
        dir1.normalize();
        const ant1 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len1, 4), antMat);
        ant1.position.copy(mid1);
        ant1.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir1);
        top.add(ant1);
        const ballMat = new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.8, roughness: 0.2 });
        const ball1 = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), ballMat);
        ball1.position.copy(end1);
        top.add(ball1);
        const start2 = new THREE.Vector3(0.30, 1.35, 0.1);
        const end2 = new THREE.Vector3(0.40, 2.05, 0.15);
        const mid2 = new THREE.Vector3().addVectors(start2, end2).multiplyScalar(0.5);
        const dir2 = new THREE.Vector3().subVectors(end2, start2);
        const len2 = dir2.length();
        dir2.normalize();
        const ant2 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len2, 4), antMat);
        ant2.position.copy(mid2);
        ant2.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir2);
        top.add(ant2);
        const ball2 = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), ballMat);
        ball2.position.copy(end2);
        top.add(ball2);

        group.position.set(-7, 0.0, 7.2);
        group.rotation.y = +Math.PI / 1.2;
        scene.add(group);

        window._knobMeshes = knobMeshes;
        window._screen = screen;
        window._video = video;
        window._blackMat = blackMat;
        window._tvSetPower = setPower;
        window._tvSave = saveTVState;
        window._tvAudioUpdate = audioUpdate;
        window._tvPosition = group.position.clone();

        function highlightKnob(knob) {
            if (knob) {
                knob.material.color.setHex(0xcccccc);
                knob.material.emissive = new THREE.Color(0xffffaa);
                knob.material.emissiveIntensity = 0.2;
            }
        }

        function unhighlightKnob(knob) {
            if (knob) {
                knob.material.color.setHex(0x888888);
                knob.material.emissive = new THREE.Color(0x000000);
                knob.material.emissiveIntensity = 0;
            }
        }

        function animateKnobPress(knob, callback) {
            const originalY = knob.position.y;
            const targetY = originalY - 0.02;
            const duration = 150;
            const startTime = performance.now();

            function press(time) {
                const elapsed = time - startTime;
                const progress = Math.min(elapsed / duration, 1);
                const eased = 1 - Math.pow(1 - progress, 3);
                const currentY = originalY + (targetY - originalY) * eased;
                knob.position.y = currentY;
                if (progress < 1) {
                    requestAnimationFrame(press);
                } else {
                    const upStart = performance.now();
                    function up(time2) {
                        const elapsed2 = time2 - upStart;
                        const progress2 = Math.min(elapsed2 / duration, 1);
                        const eased2 = 1 - Math.pow(1 - progress2, 3);
                        const currentY2 = targetY + (originalY - targetY) * eased2;
                        knob.position.y = currentY2;
                        if (progress2 < 1) {
                            requestAnimationFrame(up);
                        } else {
                            knob.position.y = originalY;
                            if (callback) callback();
                        }
                    }
                    requestAnimationFrame(up);
                }
            }
            requestAnimationFrame(press);
        }

        window._highlightKnob = highlightKnob;
        window._unhighlightKnob = unhighlightKnob;
        window._animateKnobPress = animateKnobPress;
        window._nextVideo = nextVideo;
        window._prevVideo = prevVideo;

        // ── LECTEUR DE DISQUETTES (sous la télé) + ÉTAGÈRE À DISQUETTES ──
        // Chaque dossier de /videos = une disquette 3,5" rangée dans l'étagère. Survol = on lit le nom du dossier.
        // Clic sur une disquette = elle glisse dans le lecteur et la télé joue ses vidéos (au hasard).
        // Clic sur la disquette insérée ou sur le bouton du lecteur = éjection.
        (function buildFloppySystem() {
            const DRIVE = { x: 0, y: 0.45, zFront: 0.32, fx: -0.10 };   // lecteur 0,9 × 0,22 × 0,5 posé sur l'étagère (dessus à 0,56)
            // Étagère murale : accrochée au mur du fond (z = 8), à gauche de la télé.
            const shelfFrame = new THREE.Object3D();
            group.add(shelfFrame);
            group.updateMatrixWorld(true);
            shelfFrame.position.copy(group.worldToLocal(new THREE.Vector3(-5.0, 1.25, 7.985)));
            shelfFrame.rotation.y = Math.PI - group.rotation.y;     // fait face à la pièce (-z monde)
            shelfFrame.updateMatrix();
            const FW = 0.22, FT = 0.014;
            const flatQuat = new THREE.Quaternion();
            const boxQuat = shelfFrame.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, Math.PI, 0, 'YXZ')));
            const insertedPos = new THREE.Vector3(DRIVE.fx, DRIVE.y, DRIVE.zFront - FW / 2 + 0.03);
            const frontPos = new THREE.Vector3(DRIVE.fx, DRIVE.y, DRIVE.zFront + 0.28);
            const readyPos = new THREE.Vector3(DRIVE.fx, DRIVE.y + 0.16, DRIVE.zFront + 0.32);

            function textTex(w, h, bg, fg, font, text, y) {
                const c = document.createElement('canvas');
                c.width = w; c.height = h;
                const x = c.getContext('2d');
                x.fillStyle = bg; x.fillRect(0, 0, w, h);
                x.fillStyle = fg; x.font = font;
                x.textAlign = 'center'; x.textBaseline = 'middle';
                x.fillText(text, w / 2, y);
                return new THREE.CanvasTexture(c);
            }

            // ─ Lecteur ─
            const drive = new THREE.Group();
            const dBody = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.22, 0.50), new THREE.MeshLambertMaterial({ color: 0xd2c6ac }));
            dBody.position.set(DRIVE.x, DRIVE.y, DRIVE.zFront - 0.25);
            dBody.castShadow = true; dBody.receiveShadow = true;
            drive.add(dBody);
            const dPanel = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.17, 0.01), new THREE.MeshLambertMaterial({ color: 0xbfb398 }));
            dPanel.position.set(DRIVE.x, DRIVE.y, DRIVE.zFront + 0.002);
            drive.add(dPanel);
            const dSlot = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.024, 0.012), new THREE.MeshBasicMaterial({ color: 0x050505 }));
            dSlot.position.set(DRIVE.fx, DRIVE.y, DRIVE.zFront + 0.009);
            drive.add(dSlot);
            const ledMat = new THREE.MeshBasicMaterial({ color: 0x550000 });
            const led = new THREE.Mesh(new THREE.CircleGeometry(0.012, 12), ledMat);
            led.position.set(DRIVE.x + 0.30, DRIVE.y + 0.055, DRIVE.zFront + 0.0085);
            drive.add(led);
            const ejectBtn = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.035, 0.02), new THREE.MeshLambertMaterial({ color: 0x6d6d6d }));
            ejectBtn.position.set(DRIVE.x + 0.30, DRIVE.y - 0.01, DRIVE.zFront + 0.015);
            ejectBtn.userData.eject = true;
            drive.add(ejectBtn);
            // Étiquette du lecteur : affiche le nom de la disquette insérée (lisible aussi sur téléphone)
            const dlCanvas = document.createElement('canvas');
            dlCanvas.width = 460; dlCanvas.height = 50;
            const dlTex = new THREE.CanvasTexture(dlCanvas);
            function drawDriveLabel(name) {
                const x = dlCanvas.getContext('2d');
                x.fillStyle = '#bfb398'; x.fillRect(0, 0, 460, 50);
                x.fillStyle = '#4a3f2e';
                x.textAlign = 'left'; x.textBaseline = 'middle';
                let txt = name ? '▶ ' + name : 'DISK DRIVE 3½"  — vide —';
                let size = 30;
                do { x.font = 'bold ' + size + 'px "Courier New", monospace'; size -= 2; } while (x.measureText(txt).width > 440 && size > 12);
                x.fillText(txt, 10, 27);
                dlTex.needsUpdate = true;
            }
            drawDriveLabel(null);
            const dLabel = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.05), new THREE.MeshBasicMaterial({ map: dlTex }));
            dLabel.position.set(DRIVE.x - 0.17, DRIVE.y - 0.065, DRIVE.zFront + 0.0085);
            drive.add(dLabel);
            for (let i = 0; i < 3; i++) {
                const v = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.006, 0.004), new THREE.MeshBasicMaterial({ color: 0x6b6050 }));
                v.position.set(DRIVE.x + 0.30, DRIVE.y - 0.07 - i * 0.0, DRIVE.zFront + 0.008);
                v.position.y = DRIVE.y + 0.0 - 0.07 + i * 0.0;
                if (i === 0) { v.position.set(DRIVE.x + 0.13, DRIVE.y + 0.05, DRIVE.zFront + 0.008); }
                if (i === 1) { v.position.set(DRIVE.x + 0.13, DRIVE.y + 0.035, DRIVE.zFront + 0.008); }
                if (i === 2) { v.position.set(DRIVE.x + 0.13, DRIVE.y + 0.02, DRIVE.zFront + 0.008); }
                drive.add(v);
            }
            group.add(drive);

            // ─ Grande étagère murale (bibliothèque accrochée au mur du fond) ─
            // Caisson en bois : 2 montants, fond, 3 planches, corniche moulurée avec le ruban orange
            // (sensibilisation à l'automutilation). Rayon du haut = les disquettes debout, étiquettes de face ;
            // rayon du bas = des livres. Repère local (shelfFrame) : origine = dessus de la planche à disquettes,
            // contre le mur ; +z = vers la pièce.
            const tableGroup = new THREE.Group();
            window.__grimShelf = shelfFrame;
            tableGroup.userData.box = true;
            shelfFrame.add(tableGroup);

            const grainTex = (function () {
                const c = document.createElement('canvas');
                c.width = 256; c.height = 256;
                const x = c.getContext('2d');
                x.fillStyle = '#6f4526'; x.fillRect(0, 0, 256, 256);
                for (let i = 0; i < 170; i++) {
                    const dark = Math.random() < 0.55;
                    x.fillStyle = (dark ? 'rgba(38,18,6,' : 'rgba(170,115,65,') + (0.05 + Math.random() * 0.14) + ')';
                    x.fillRect(0, Math.random() * 256, 256, 1 + Math.random() * 3);
                }
                const t = new THREE.CanvasTexture(c);
                t.wrapS = t.wrapT = THREE.RepeatWrapping;
                return t;
            })();
            const woodMat = new THREE.MeshLambertMaterial({ map: grainTex, color: 0xd6b08a });
            const woodDarkMat = new THREE.MeshLambertMaterial({ map: grainTex, color: 0xa9825d });
            const backMat = new THREE.MeshLambertMaterial({ color: 0x4a301c });

            // Ruban orange : ton image (fond blanc retiré), légèrement auto-éclairé pour rester visible dans le noir
            const RIBBON_PNG = 'data:image/png;base64,COUPE';
            const ribbonTex = new THREE.TextureLoader().load(RIBBON_PNG);
            const ribbonMat = new THREE.MeshLambertMaterial({
                map: ribbonTex, transparent: true, alphaTest: 0.05,
                emissive: 0xffffff, emissiveMap: ribbonTex, emissiveIntensity: 0.35
            });

            const SHELF_W = 1.9, SHELF_D = 0.32;
            const DISK_Z0 = 0.11;
            function stepX(n) { return Math.min(0.19, (SHELF_W - 0.3) / Math.max(1, n)); }
            function stepZ(n) { return Math.min(0.016, 0.16 / Math.max(1, n)); }

            // ── Vrais livres : json/books/player/book01.json, book02.json… (même format que le lecteur de livre) ──
            // On charge book01, book02… jusqu'au premier fichier absent. Clic sur un dos de livre → lecteur.
            const BOOKS_DIR = 'json/books/player/';
            const BOOKS_MAX = 40;
            let bookDefs = [];
            let spineCache = {};
            let bookReader = null;
            let bookHover = null;
            function makeBookMesh(bk, i) {
                const c = bk.cover || {};
                const color = c.color || '#7c2431', accent = c.accent || '#d6ae5c', tcol = c.textColor || '#e8d6a8';
                const title = typeof bk.title === 'string' ? bk.title : '';
                const pages = bk.type === 'album' ? 14 : (Array.isArray(bk.pages) ? bk.pages.length : 1);   // album : épaisseur fixe (le nombre d'images est lu à l'ouverture)
                const bw = Math.min(0.075, Math.max(0.035, 0.03 + pages * 0.0025));
                const bh = 0.22 + ((i * 3 + title.length) % 5) * 0.02;
                const key = i + '|' + color + '|' + accent + '|' + title;
                let spineTex = spineCache[key];
                if (!spineTex) {
                    const cv = document.createElement('canvas');
                    cv.width = 64; cv.height = 256;
                    const x = cv.getContext('2d');
                    x.fillStyle = color; x.fillRect(0, 0, 64, 256);
                    x.fillStyle = accent;
                    x.fillRect(0, 12, 64, 5); x.fillRect(0, 21, 64, 2);
                    x.fillRect(0, 233, 64, 2); x.fillRect(0, 239, 64, 5);
                    x.save();
                    x.translate(32, 128); x.rotate(-Math.PI / 2);
                    x.fillStyle = tcol; x.textAlign = 'center'; x.textBaseline = 'middle';
                    let size = 30;
                    do { x.font = size + 'px Georgia, serif'; size -= 2; } while (x.measureText(title).width > 190 && size > 10);
                    x.fillText(title, 0, 1);
                    x.restore();
                    spineTex = spineCache[key] = new THREE.CanvasTexture(cv);
                }
                const plain = new THREE.MeshLambertMaterial({ color: new THREE.Color(color).multiplyScalar(0.8) });
                const spineMat = new THREE.MeshLambertMaterial({ map: spineTex, emissive: 0xffffff, emissiveMap: spineTex, emissiveIntensity: 0.18 });
                const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.2), [plain, plain, plain, plain, spineMat, plain]);
                m.castShadow = true; m.receiveShadow = true;
                m.userData.book = i;
                m.userData.bw = bw; m.userData.bh = bh;
                m.userData.spineMat = spineMat;
                m.userData.title = title;
                return m;
            }
            function setBookHover(m) {
                if (bookHover === m) return;
                if (bookHover) bookHover.userData.spineMat.emissiveIntensity = 0.18;
                bookHover = m;
                if (bookHover) bookHover.userData.spineMat.emissiveIntensity = 0.55;
            }
            // ── Album : les images du dossier (json : "folder") sont relues À CHAQUE OUVERTURE du livre → toute nouvelle image apparaît toute seule.
            //    En local (XAMPP) : album.php liste le dossier. En ligne (pas de PHP) : on lit assets-manifest.json (régénéré avec le reste du jeu).
            function listAlbumImages(folder) {
                const isImg = /\.(png|jpe?g|gif|webp|avif|bmp)$/i;
                const cmp = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });
                const base = String(folder || 'images/album/').replace(/\/?$/, '/');
                const getJson = url => fetch(url + '?t=' + Date.now()).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
                const fromManifest = () => getJson('assets-manifest.json').then(m => ((m && m.files) || [])
                    .map(f => String((f && f.path) || ''))
                    .filter(pth => pth.toLowerCase().indexOf(base.toLowerCase()) === 0 && isImg.test(pth) && pth.slice(base.length).indexOf('/') < 0));
                return getJson('album.php')
                    .then(d => (d && Array.isArray(d.images)) ? d.images : [])
                    .catch(fromManifest)
                    .catch(() => [])
                    .then(list => list.filter(x => typeof x === 'string').sort(cmp));
            }
            function openBook(i) {
                const def = bookDefs[i];
                if (!def) return;
                if (!bookReader) bookReader = createBookReader();
                if (def.type === 'album') {
                    listAlbumImages(def.folder).then(imgs => bookReader.open(Object.assign({}, def, { images: imgs })));
                    return;
                }
                bookReader.open(def);
            }
            function loadBooks() {
                const out = [];
                function done() { bookDefs = out; spineCache = {}; rebuildTable(order.length); }
                // Ancienne méthode : essayer book01, book02… jusqu'au premier absent (génère un 404 dans la console à la fin)
                function probe() {
                    (function next(n) {
                        if (n > BOOKS_MAX) { done(); return; }
                        const url = BOOKS_DIR + 'book' + (n < 10 ? '0' + n : n) + '.json?t=' + Date.now();
                        fetch(url).then(r => {
                            if (!r.ok) { done(); return; }
                            return r.json().then(d => { out.push(d); next(n + 1); },
                                e => { console.warn('[Livres] JSON invalide :', url, e); next(n + 1); });
                        }).catch(done);
                    })(1);
                }
                // Méthode propre : assets-manifest.json liste les livres qui existent, on ne demande que ceux-là (aucun 404)
                fetch('assets-manifest.json?t=' + Date.now())
                    .then(r => (r.ok ? r.json() : null)).catch(() => null)
                    .then(m => {
                        const re = /^json\/books\/player\/(book\d+\.json)$/i;
                        const names = (m && Array.isArray(m.files))
                            ? m.files.map(f => { const x = re.exec(String((f && f.path) || '')); return x ? x[1] : null; }).filter(Boolean).sort()
                            : [];
                        if (!names.length) { probe(); return; }
                        (function nextName(i) {
                            if (i >= names.length || i >= BOOKS_MAX) { done(); return; }
                            const url = BOOKS_DIR + names[i] + '?t=' + Date.now();
                            fetch(url).then(r => (r.ok ? r.json() : null))
                                .then(d => { if (d) out.push(d); nextName(i + 1); })
                                .catch(() => nextName(i + 1));
                        })(0);
                    });
            }

            function rebuildTable(n) {
                while (tableGroup.children.length) tableGroup.remove(tableGroup.children[0]);
                const W = SHELF_W, D = SHELF_D, T = 0.028;
                const yTop = 0.37, yBot = -0.43;                  // dessus de la planche du haut / dessous de celle du bas
                const hSide = yTop - yBot;
                const add = (mat, w, h, d, x, y, z) => {
                    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
                    m.position.set(x, y, z);
                    m.castShadow = true; m.receiveShadow = true;
                    tableGroup.add(m);
                    return m;
                };
                // Montants + fond
                [-1, 1].forEach(s => add(woodMat, T, hSide, D, s * (W / 2 - T / 2), (yTop + yBot) / 2, D / 2 + 0.002));
                add(backMat, W - 2 * T, hSide, 0.012, 0, (yTop + yBot) / 2, 0.008);
                // 3 planches
                const inner = W - 2 * T;
                add(woodMat, inner, T, D, 0, yTop - T / 2, D / 2 + 0.002);        // haut
                add(woodMat, inner, T, D, 0, -T / 2, D / 2 + 0.002);              // milieu (porte les disquettes)
                add(woodMat, inner, T, D, 0, yBot + T / 2, D / 2 + 0.002);         // bas
                // Rebord avant bas (retient les livres) + plinthe décorative sous le caisson
                add(woodDarkMat, W, 0.05, 0.03, 0, yBot - 0.025, D - 0.006);
                add(woodDarkMat, W + 0.03, 0.02, 0.05, 0, yBot - 0.06, D - 0.014);

                // Corniche au-dessus : 3 moulures + bandeau qui porte le ruban
                add(woodDarkMat, W + 0.10, 0.025, D + 0.06, 0, yTop + 0.0125, D / 2 + 0.03);
                add(woodMat, W + 0.04, 0.24, 0.03, 0, yTop + 0.025 + 0.12, D - 0.01);
                add(woodDarkMat, W + 0.10, 0.03, D + 0.06, 0, yTop + 0.025 + 0.255, D / 2 + 0.03);
                add(woodDarkMat, W + 0.14, 0.02, D + 0.09, 0, yTop + 0.025 + 0.28, D / 2 + 0.045);
                const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(0.125, 0.207), ribbonMat);
                ribbon.position.set(0, yTop + 0.025 + 0.12, D - 0.01 + 0.0155);
                tableGroup.add(ribbon);

                // Vrais livres sur la planche du bas, de gauche à droite
                setBookHover(null);
                let bx = -inner / 2 + 0.06;
                bookDefs.forEach((bk, i) => {
                    const m = makeBookMesh(bk, i);
                    m.position.set(bx + m.userData.bw / 2, yBot + T + m.userData.bh / 2, 0.16);
                    tableGroup.add(m);
                    bx += m.userData.bw + 0.006;
                });
            }

            // ─ Disquette 3,5" (coin coupé, volet métallique, étiquette) ─
            const PALETTE = [0x1d3a8a, 0xa12a2a, 0x2a2a2a, 0x2f6b3a, 0x8a6a1d, 0x5a2a7a];
            function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
            const floppyGeo = (function () {
                const h = FW / 2, c = 0.04, sh = new THREE.Shape();
                sh.moveTo(-h, -h); sh.lineTo(h, -h); sh.lineTo(h, h - c); sh.lineTo(h - c, h); sh.lineTo(-h, h); sh.lineTo(-h, -h);
                const g = new THREE.ExtrudeGeometry(sh, { depth: FT, bevelEnabled: false });
                g.rotateX(-Math.PI / 2);
                g.translate(0, -FT / 2, 0);
                return g;
            })();
            function makeFloppy(name) {
                const g = new THREE.Group();
                const bodyMat = new THREE.MeshLambertMaterial({ color: PALETTE[hash(name) % PALETTE.length] });
                g.add(new THREE.Mesh(floppyGeo, bodyMat));
                const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.09, FT + 0.004, 0.075),
                    new THREE.MeshStandardMaterial({ color: 0xb9b9b9, metalness: 0.8, roughness: 0.35 }));
                shutter.position.set(0.01, 0, -FW / 2 + 0.04);
                g.add(shutter);
                const notch = new THREE.Mesh(new THREE.BoxGeometry(0.022, FT + 0.002, 0.022), new THREE.MeshBasicMaterial({ color: 0x050505 }));
                notch.position.set(-FW / 2 + 0.03, 0, FW / 2 - 0.02);
                g.add(notch);
                const c = document.createElement('canvas');
                c.width = 384; c.height = 280;
                const x = c.getContext('2d');
                x.fillStyle = '#f3ecd6'; x.fillRect(0, 0, 384, 280);
                x.fillStyle = '#c0392b'; x.fillRect(0, 0, 384, 34);
                x.fillStyle = '#9aa'; x.fillRect(20, 200, 344, 2); x.fillRect(20, 240, 344, 2);
                x.fillStyle = '#1b1b1b';
                let size = 78;
                x.textAlign = 'center'; x.textBaseline = 'middle';
                do { x.font = 'bold ' + size + 'px "Comic Sans MS", "Segoe Print", cursive'; size -= 3; } while (x.measureText(name).width > 350 && size > 14);
                x.fillText(name, 192, 120);
                const label = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.11), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) }));
                label.rotation.set(-Math.PI / 2, 0, Math.PI);
                label.position.set(0, FT / 2 + 0.0007, FW / 2 - 0.075);
                g.add(label);
                g.userData.disk = name;
                g.userData.bodyMat = bodyMat;
                return g;
            }

            const disks = {};
            let order = [];
            let inserted = null;
            let busy = false;

            function slot(k) {
                const n = Math.max(1, order.length);
                const v = new THREE.Vector3((k - (n - 1) / 2) * stepX(n), FW / 2 + 0.002, DISK_Z0 + (n - 1 - k) * stepZ(n));
                return v.applyMatrix4(shelfFrame.matrix);
            }
            function outFront(p) {      // sortir/rentrer une disquette par l'avant du rayon
                return p.clone().add(new THREE.Vector3(0, 0, 0.32).applyQuaternion(shelfFrame.quaternion));
            }
            function tween(obj, toPos, toQuat, ms) {
                return new Promise(resolve => {
                    const p0 = obj.position.clone(), q0 = obj.quaternion.clone(), t0 = performance.now();
                    (function step(t) {
                        const k = Math.min(1, (t - t0) / ms);
                        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
                        obj.position.lerpVectors(p0, toPos, e);
                        obj.quaternion.copy(q0).slerp(toQuat, e);
                        if (k < 1) requestAnimationFrame(step); else resolve();
                    })(t0);
                });
            }

            function sync(names) {
                order = names.slice();
                Object.keys(disks).forEach(n => {
                    if (!order.includes(n) && n !== inserted) { group.remove(disks[n]); delete disks[n]; }
                });
                order.forEach(n => {
                    if (!disks[n]) { disks[n] = makeFloppy(n); group.add(disks[n]); }
                });
                rebuildTable(order.length);
                order.forEach((n, k) => {
                    if (n === inserted) return;
                    disks[n].position.copy(slot(k));
                    disks[n].quaternion.copy(boxQuat);
                });
            }

            async function insertDisk(name) {
                const g = disks[name];
                if (!g) return;
                await tween(g, outFront(g.position), boxQuat, 260);
                await tween(g, readyPos, flatQuat, 520);
                await tween(g, frontPos, flatQuat, 160);
                await tween(g, insertedPos, flatQuat, 300);
                inserted = name;
                ledMat.color.setHex(0x00ff00);
                drawDriveLabel(name);
                toast('📼 ' + name);
                TVTapes.select(name);
                window._tvHasDisk = true;
                savedDiskName = name;
                history = []; historyIndex = -1;
                loadRandomVideo();
                applyScreen();
                if (!window._isOn) setPower(true);      // la télé s'allume toute seule dès qu'on insère une disquette
                saveTVState();
            }

            async function ejectDisk() {
                const name = inserted;
                if (!name) return;
                const g = disks[name];
                inserted = null;
                ledMat.color.setHex(0x550000);
                drawDriveLabel(null);
                window._tvHasDisk = false;
                savedDiskName = null;
                video.pause();
                video.removeAttribute('src');
                video.load();
                cancelLoads();
                applyScreen();
                saveTVState();
                await tween(g, frontPos, flatQuat, 300);
                const k = order.indexOf(name);
                if (k < 0) { group.remove(g); delete disks[name]; return; }
                const s = slot(k);
                const above = outFront(s);
                await tween(g, readyPos, flatQuat, 200);
                await tween(g, above, boxQuat, 520);
                await tween(g, s, boxQuat, 240);
            }

            async function onDiskClick(name) {
                if (busy) return;
                busy = true;
                try {
                    if (inserted === name) await ejectDisk();
                    else { if (inserted) await ejectDisk(); await insertDisk(name); }
                } finally { busy = false; }
            }

            window._tvRefreshDisks = function () {
                if (busy) return Promise.resolve();
                return TVTapes.refresh().then(() => sync(TVTapes.names()));
            };

            // Départ : on restaure l'état de la dernière partie (voir plus haut)
            ensureTVTapes().then(() => {
                sync(TVTapes.names());
                const cur = TVTapes.current;
                let wanted = cur;                                          // 1re partie : disquette par défaut
                if (initialState && initialState.disk === null) wanted = null;   // éjectée la dernière fois
                else if (initialState && typeof initialState.disk === 'string' && disks[initialState.disk]) wanted = initialState.disk;
                if (wanted && wanted !== cur) {                            // autre disquette que celle chargée au départ
                    TVTapes.current = wanted;
                    history = []; historyIndex = -1;
                    loadRandomVideo();
                }
                if (wanted && disks[wanted]) {
                    disks[wanted].position.copy(insertedPos);
                    disks[wanted].quaternion.copy(flatQuat);
                    inserted = wanted;
                    savedDiskName = wanted;
                    ledMat.color.setHex(0x00ff00);
                    drawDriveLabel(wanted);
                    window._tvHasDisk = true;
                } else if (wanted === null) {
                    savedDiskName = null;
                }
                if (initialState && initialState.isOn) {                   // télé allumée la dernière fois
                    window._isOn = true;
                    initAudioGraph();
                    // le navigateur peut exiger un geste avant de lancer le son/la vidéo : au 1er clic/touche on relance
                    const kick = () => {
                        document.removeEventListener('pointerdown', kick, true);
                        document.removeEventListener('keydown', kick, true);
                        if (window._isOn) {
                            if (actx && actx.state === 'suspended') actx.resume();
                            applyScreen();
                        }
                    };
                    document.addEventListener('pointerdown', kick, true);
                    document.addEventListener('keydown', kick, true);
                }
                applyScreen();
                stateReady = true;      // on n'écrit rien au chargement : seulement quand tu fais une action
            });

            // ─ Souris / toucher : nom du dossier + clic ─
            const isTouch = !!(window.matchMedia && window.matchMedia('(hover: none)').matches);
            const tip = document.createElement('div');
            tip.style.cssText = 'position:fixed;display:none;padding:6px 12px;background:rgba(15,12,8,.88);color:#f3ecd6;' +
                'font:14px "Courier New",monospace;border:1px solid #8a6a3a;border-radius:4px;z-index:9999;pointer-events:none;';
            document.body.appendChild(tip);
            let tipTimer = null;
            function showTip(text, x, y, ms) {
                tip.textContent = text;
                tip.style.left = Math.min(x + 16, window.innerWidth - 220) + 'px';
                tip.style.top = (y + 16) + 'px';
                tip.style.display = 'block';
                clearTimeout(tipTimer);
                if (ms) tipTimer = setTimeout(() => { tip.style.display = 'none'; }, ms);
            }
            const toastEl = document.createElement('div');
            toastEl.style.cssText = 'position:fixed;left:50%;bottom:14%;transform:translateX(-50%);padding:8px 18px;' +
                'background:rgba(15,12,8,.88);color:#f3ecd6;font:16px "Courier New",monospace;border:1px solid #8a6a3a;' +
                'border-radius:6px;z-index:9999;pointer-events:none;opacity:0;transition:opacity .3s;';
            document.body.appendChild(toastEl);
            let toastTimer = null;
            function toast(text) {
                toastEl.textContent = text;
                toastEl.style.opacity = '1';
                clearTimeout(toastTimer);
                toastTimer = setTimeout(() => { toastEl.style.opacity = '0'; }, 3000);
            }
            function tipText(name) {
                const c = TVTapes.find(name);
                return '📼 ' + name + (c ? '  (' + c.videos.length + ' vidéo' + (c.videos.length > 1 ? 's' : '') + ')' : '') +
                    (inserted === name ? '  — toucher/cliquer pour éjecter' : '');
            }
            const rc = new THREE.Raycaster();
            const mv = new THREE.Vector2();
            let hovered = null;
            let selected = null;      // toucher : 1er tap = voir le nom, 2e tap = insérer
            function clearGlow() {
                if (hovered && hovered.userData.bodyMat && hovered !== selected) hovered.userData.bodyMat.emissive.setHex(0x000000);
            }
            function pick(ev) {
                const r = canvas.getBoundingClientRect();
                mv.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
                rc.setFromCamera(mv, camera);
                const list = Object.keys(disks).map(n => disks[n]).concat([ejectBtn, tableGroup], window._knobMeshes || []);
                const hits = rc.intersectObjects(list, true);   // les boutons de la télé bouchent la vue : s'ils sont touchés en 1er, on ignore
                if (!hits.length || hits[0].distance > 7) return null;
                let o = hits[0].object;
                while (o && !o.userData.disk && !o.userData.eject && !o.userData.box && typeof o.userData.book !== 'number') o = o.parent;
                return o || null;
            }
            canvas.addEventListener('mousemove', function (ev) {
                if (isTouch) return;
                const o = pick(ev);
                clearGlow();
                hovered = (o && o.userData.disk) ? o : null;
                const bookObj = (o && typeof o.userData.book === 'number') ? o : null;
                setBookHover(bookObj);
                if (o) canvas.style.cursor = 'pointer';
                if (hovered) {
                    hovered.userData.bodyMat.emissive.setHex(0x444444);
                    showTip(tipText(hovered.userData.disk), ev.clientX, ev.clientY, 0);
                } else if (o && o.userData.eject) {
                    showTip('⏏ Éjecter', ev.clientX, ev.clientY, 0);
                } else if (bookObj) {
                    showTip('📖 ' + (bookObj.userData.title || 'Livre'), ev.clientX, ev.clientY, 0);
                } else {
                    tip.style.display = 'none';
                }
            });
            canvas.addEventListener('click', function (ev) {
                const o = pick(ev);
                if (selected && (!o || o !== selected)) { selected.userData.bodyMat.emissive.setHex(0x000000); selected = null; }
                if (!o) return;
                if (o.userData.disk) {
                    const name = o.userData.disk;
                    if (isTouch && selected !== o) {
                        selected = o;
                        o.userData.bodyMat.emissive.setHex(0x444444);
                        showTip(tipText(name) + '  — touche encore pour ' + (inserted === name ? 'éjecter' : 'insérer'), ev.clientX, ev.clientY, 3500);
                        return;
                    }
                    if (selected) { selected.userData.bodyMat.emissive.setHex(0x000000); selected = null; }
                    tip.style.display = 'none';
                    onDiskClick(name);
                } else if (o.userData.eject) {
                    if (!busy && inserted) { busy = true; ejectDisk().finally(() => { busy = false; }); }
                } else if (typeof o.userData.book === 'number') {
                    tip.style.display = 'none';
                    openBook(o.userData.book);
                } else if (o.userData.box) {
                    window._tvRefreshDisks();
                }
            });
            loadBooks();
        })();

        console.log('📺 Télévision ajoutée.');
    }

    createVintageTV();




    // ─── INTERACTIONS ──────────────────────────────────────────────
    function setupTVInteractions() {
        const raycaster = new THREE.Raycaster();
        const mouse = new THREE.Vector2();
        let hoveredKnob = null;

        canvas.addEventListener('mousemove', function(event) {
            const rect = canvas.getBoundingClientRect();
            mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
            mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
            raycaster.setFromCamera(mouse, camera);

            const knobMeshes = window._knobMeshes || [];
            const intersects = raycaster.intersectObjects(knobMeshes, false);
            let newHover = null;
            if (intersects.length > 0) {
                newHover = intersects[0].object;
                canvas.style.cursor = 'pointer';
            } else {
                canvas.style.cursor = 'default';
            }

            if (newHover !== hoveredKnob) {
                if (hoveredKnob) {
                    window._unhighlightKnob(hoveredKnob);
                }
                hoveredKnob = newHover;
                if (hoveredKnob) {
                    window._highlightKnob(hoveredKnob);
                }
            }
        });

        canvas.addEventListener('click', function(event) {
            const rect = canvas.getBoundingClientRect();
            mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
            mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
            raycaster.setFromCamera(mouse, camera);

            const knobMeshes = window._knobMeshes || [];
            const intersects = raycaster.intersectObjects(knobMeshes, false);
            if (intersects.length > 0) {
                const obj = intersects[0].object;
                const action = obj.userData.action;
                if (action) {
                    window._animateKnobPress(obj, function() {
                        handleKnobAction(action);
                    });
                }
            }
        });

        function handleKnobAction(action) {
            const video = window._video;
            const screen = window._screen;
            const blackMat = window._blackMat;
            const videoMaterial = window._videoMaterial;
            let isOn = window._isOn;

            switch (action) {
                case 'power':
                    window._tvSetPower(!window._isOn);
                    break;
                case 'next':
                    window._nextVideo();
                    break;
                case 'prev':
                    window._prevVideo();
                    break;
            }
            if (window._tvSave) window._tvSave();
        }
    }
    setupTVInteractions();
}
