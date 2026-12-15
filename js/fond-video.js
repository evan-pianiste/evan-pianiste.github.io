/* ==========================================================================
   Portfolio piano — la vidéo « Carousel » en fond de page
   --------------------------------------------------------------------------
   La vidéo joue derrière tout le site, en boucle. Beaucoup de navigateurs
   interdisent le son tant que le visiteur n'a rien touché, alors :
     - à l'arrivée, on essaie de la lancer avec le son ;
     - si le navigateur refuse, elle joue sans le son ;
     - dans ce cas, le son s'allume dès le premier appui, n'importe où sur la page
       (bouton de la souris enfoncé, toucher, touche du clavier) ;
     - « Écouter avec le son » (en haut) relance la musique depuis le début ;
     - jouer sur le petit clavier du site ne coupe pas la musique : les deux se mélangent ;
     - une pastille en bas à droite permet de couper ou remettre le son.
   Petits plus, calés sur la musique :
     - les touches des claviers s'allument sur les notes qu'on entend
       (analysées à l'avance, fichier .notes.json) ;
     - les lignes de la portée de l'accueil vibrent avec le son ;
     - un projecteur suit la souris dans l'accueil ;
     - à l'arrivée sur « Réserver », la vidéo s'efface (fond uni)
       et la musique baisse de moitié pour laisser lire tranquillement.
   Rien à modifier ici : tout se règle dans index.html (bloc « VIDÉO EN FOND »).
   JavaScript "ancien" (ES5), sans bibliothèque, comme main.js.
   ========================================================================== */
(function () {
  'use strict';

  var win = window;
  var doc = document;
  var root = doc.documentElement;
  var backdrop = doc.querySelector('[data-backdrop]');
  var video = backdrop && backdrop.querySelector('video');

  if (!video || !video.canPlayType || !video.canPlayType('video/mp4')) {
    return;   // l'image fixe reste en fond
  }

  /* ---------- Outils ---------- */

  var motion = /(^|\s)motion(\s|$)/.test(root.className);
  var lite = /(^|\s)lite(\s|$)/.test(root.className);
  var reduce = !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var finePointer = !!(win.matchMedia && win.matchMedia('(hover: hover) and (pointer: fine)').matches);
  var connection = navigator.connection;
  var saveData = !!(connection && connection.saveData);
  // La vidéo peut-elle démarrer toute seule ? Pas si le visiteur a demandé moins
  // d'animations, économise ses données, ou si l'appareil est lent (mode « lite ») :
  // dans ces cas, seule l'image fixe s'affiche et la pastille « Vidéo et son » la lance.
  var autoMotion = !reduce && !saveData && !lite;
  var raf = win.requestAnimationFrame || function (cb) { return setTimeout(cb, 16); };
  var VOLUME = 0.9;

  function now() {
    return (win.performance && win.performance.now) ? win.performance.now() : Date.now();
  }

  function t0Seconds() {
    return now() / 1000;
  }

  function each(list, fn) {
    for (var i = 0; i < list.length; i++) {
      fn(list[i], i);
    }
  }

  function setClass(el, name, on) {
    if (on) {
      el.classList.add(name);
    } else {
      el.classList.remove(name);
    }
  }

  function setTransform(el, value) {
    el.style.webkitTransform = value;
    el.style.transform = value;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  var matches = Element.prototype.matches || Element.prototype.webkitMatchesSelector || Element.prototype.msMatchesSelector;

  function closest(el, selector) {
    while (el && el.nodeType === 1) {
      if (matches.call(el, selector)) {
        return el;
      }
      el = el.parentNode;
    }
    return null;
  }

  /* ---------- 1. Bonne version de la vidéo ---------- */

  // Téléphone tenu droit : la version recadrée sur le pianiste
  var portraitSrc = backdrop.getAttribute('data-portrait');
  if (portraitSrc && win.matchMedia && win.matchMedia('(orientation: portrait) and (max-width: 56em)').matches) {
    video.setAttribute('src', portraitSrc);
    var portraitPoster = backdrop.getAttribute('data-portrait-poster');
    if (portraitPoster) {
      video.setAttribute('poster', portraitPoster);
    }
    backdrop.classList.add('is-portrait');
  }

  video.muted = true;
  video.defaultMuted = true;
  video.loop = true;
  video.setAttribute('muted', '');
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');

  /* ---------- 2. La pastille du son ---------- */

  var toggle = doc.createElement('button');
  toggle.type = 'button';
  toggle.className = 'sound-toggle';
  toggle.setAttribute('aria-pressed', 'false');
  toggle.setAttribute('aria-label', 'Son de la vidéo en fond');
  toggle.innerHTML = '<span class="sound-hint"></span>' +
    '<span class="sound-icon" aria-hidden="true"><span class="sound-eq"><i></i><i></i><i></i><i></i></span></span>';
  toggle.firstChild.textContent = !autoMotion ? 'Vidéo et son' : (finePointer ? 'Cliquez pour le son' : 'Touchez pour le son');
  toggle.firstChild.setAttribute('aria-hidden', 'true');
  doc.body.appendChild(toggle);
  var eqBars = toggle.querySelectorAll('i');
  setTimeout(function () { toggle.classList.add('is-ready'); }, 1400);

  /* ---------- 3. Son : fondus, refus du navigateur ---------- */

  var state = {
    sound: false,      // le son est allumé
    userMuted: false,  // le visiteur l'a coupé lui-même
    hiddenPaused: false,
    booking: 0         // 0 = loin de « Réserver », 1 = dessus
  };
  var fadeTimer = null;
  var guardUntil = 0;
  var expectPauseUntil = 0;

  function setVolume(v) {
    try { video.volume = clamp(v, 0, 1); } catch (e) { /* iPhone : volume fixe */ }
  }

  function fadeVolume(to, ms, done) {
    if (fadeTimer) {
      clearInterval(fadeTimer);
      fadeTimer = null;
    }
    var from = video.volume;
    var start = now();
    fadeTimer = setInterval(function () {
      var k = ms ? Math.min(1, (now() - start) / ms) : 1;
      setVolume(from + (to - from) * k * k * (3 - 2 * k));
      if (k >= 1) {
        clearInterval(fadeTimer);
        fadeTimer = null;
        if (done) { done(); }
      }
    }, 30);
  }

  function targetVolume() {
    if (!state.sound) {
      return 0;
    }
    return VOLUME * (1 - state.booking * 0.5);
  }

  function applyVolume(ms) {
    fadeVolume(targetVolume(), ms, function () {
      if (!state.sound) {
        video.muted = true;
      }
    });
  }

  function playVideo(ok, fail) {
    var p;
    try {
      p = video.play();
    } catch (e) {
      if (fail) { fail(e); }
      return;
    }
    if (p && typeof p.then === 'function') {
      p.then(function () { if (ok) { ok(); } }, function (e) { if (fail) { fail(e); } });
    } else if (ok) {
      ok();
    }
  }

  // Lecture muette en fond (aucun geste nécessaire)
  function playMuted() {
    if (!video.paused || doc.hidden) {
      return;
    }
    if (!state.sound) {
      video.muted = true;
    }
    playVideo(null, function () { /* mode économie d'énergie : l'image fixe reste */ });
  }

  // Le navigateur a refusé le son : la vidéo continue sans, la pastille invite à toucher
  function blocked(e) {
    if (e && (e.name === 'AbortError' || e.name === 'NotSupportedError')) {
      return;
    }
    state.sound = false;
    video.muted = true;
    setVolume(0);
    if (autoMotion) {
      playMuted();
    }
    sync();
  }

  function enableSound(opts) {
    opts = opts || {};
    if (opts.restart) {
      try { video.currentTime = 0; } catch (e) { /* pas encore chargée */ }
    }
    if (!state.sound) {
      state.sound = true;
      state.userMuted = false;
      setVolume(0);
      video.muted = false;
    }
    if (video.preload !== 'auto') {
      video.preload = 'auto';
    }
    guardUntil = now() + 900;
    playVideo(function () {
      if (state.sound) {
        applyVolume(opts.fast ? 700 : 2400);
      }
    }, blocked);
    sync();
  }

  function mute() {
    state.sound = false;
    state.userMuted = true;
    applyVolume(450);
    sync();
  }

  function sync() {
    setClass(toggle, 'is-on', state.sound);
    setClass(toggle, 'is-quiet', state.userMuted);
    setClass(root, 'has-sound', state.sound);
    toggle.setAttribute('aria-pressed', state.sound ? 'true' : 'false');
  }

  video.addEventListener('pause', function () {
    var t = now();
    if (t > expectPauseUntil && t < guardUntil && state.sound) {
      blocked();   // Safari : le son a été refusé et la vidéo s'est arrêtée
    }
  });

  // Si le serveur ne permet pas la lecture en continu (rare), on télécharge
  // la vidéo d'un coup puis on la relance.
  var rescued = false;
  video.addEventListener('error', function () {
    if (rescued || !win.fetch || !win.URL || !URL.createObjectURL) {
      return;
    }
    rescued = true;
    win.fetch(video.getAttribute('src')).then(function (response) {
      if (!response.ok) {
        throw new Error('vidéo introuvable');
      }
      return response.blob();
    }).then(function (blob) {
      video.src = URL.createObjectURL(blob);
      if (state.sound) {
        video.muted = false;
        playVideo(function () { applyVolume(900); }, blocked);
      } else if (autoMotion) {
        playMuted();
      }
    })['catch'](function () { /* l'image fixe reste en fond */ });
  });

  /* ---------- 4. Le moindre appui allume le son ---------- */

  // Les navigateurs n'acceptent le son qu'après un vrai geste du visiteur : clic,
  // toucher ou touche du clavier. Faire défiler la page ou bouger la souris ne compte
  // pas, et aucun site ne peut passer outre. On tente donc le son sur chacun de ces
  // gestes, au plus tôt : dès que le bouton de la souris s'enfonce, sans attendre le clic.
  var activation = navigator.userActivation;   // dit si le navigateur accepte le son à cet instant

  function onGesture(event) {
    if (closest(event.target, '.sound-toggle')) {
      return;   // la pastille gère elle-même
    }
    if (!state.sound && !state.userMuted && autoMotion) {
      enableSound({ fast: true });
    } else if (video.paused && autoMotion && !doc.hidden) {
      playVideo(null, blocked);
    }
  }

  if (win.PointerEvent) {
    doc.addEventListener('pointerdown', function (event) {
      if (event.pointerType === 'mouse') {
        onGesture(event);   // souris : dès l'appui
      }
    }, true);
  } else {
    doc.addEventListener('mousedown', onGesture, true);
  }
  doc.addEventListener('click', onGesture, true);
  doc.addEventListener('keydown', function (event) {
    var key = event.key || '';
    if (key === 'Escape' || key === 'Tab' || key === 'Shift' || key === 'Control' || key === 'Alt' || key === 'Meta') {
      return;
    }
    onGesture(event);
  }, true);

  // Au doigt : à la fin de chaque toucher (sur iPhone, toucher du texte n'envoie pas
  // toujours de « click »). Si le navigateur sait dire qu'il accepte le son, on le
  // croit ; sinon (vieux téléphones), on tente seulement après un toucher qui n'a pas
  // fait défiler la page, pour ne pas faire hoqueter la vidéo à chaque défilement.
  var touchStart = null;
  doc.addEventListener('touchstart', function (event) {
    var t = event.touches && event.touches[0];
    touchStart = t ? { x: t.clientX, y: t.clientY } : null;
  }, { capture: true, passive: true });
  doc.addEventListener('touchend', function (event) {
    var t = event.changedTouches && event.changedTouches[0];
    var tap = !!(touchStart && t && Math.abs(t.clientX - touchStart.x) < 12 && Math.abs(t.clientY - touchStart.y) < 12);
    touchStart = null;
    if (activation ? activation.isActive : tap) {
      onGesture(event);
    }
  }, true);

  toggle.addEventListener('click', function () {
    if (state.sound) {
      mute();
    } else {
      enableSound({ fast: true });
    }
  });

  // « Écouter avec le son » (accueil) : la musique repart du début
  each(doc.querySelectorAll('[data-listen]'), function (link) {
    link.addEventListener('click', function (event) {
      event.preventDefault();
      enableSound({ restart: true, fast: true });
    });
  });

  // Les petits claviers du site (ils s'allument sur les notes de la musique)
  var pianos = doc.querySelectorAll('[data-piano]');

  // Onglet caché : pause ; retour : reprise
  doc.addEventListener('visibilitychange', function () {
    if (doc.hidden) {
      if (!video.paused) {
        state.hiddenPaused = true;
        expectPauseUntil = now() + 400;
        video.pause();
      }
    } else if (state.hiddenPaused) {
      state.hiddenPaused = false;
      playVideo(null, function (e) {
        if (state.sound) {
          blocked(e);
        }
      });
    }
  });

  /* ---------- 5. Mouvement : égaliseur, profondeur, pastille qui évite le clavier ---------- */

  var wave = null;
  var waveFps = 20;
  var waveUrl = backdrop.getAttribute('data-wave');
  if (waveUrl && win.XMLHttpRequest && win.JSON) {
    var xhr = new XMLHttpRequest();
    xhr.open('GET', waveUrl, true);
    xhr.onload = function () {
      try {
        var data = JSON.parse(xhr.responseText);
        if (data && data.onde && data.onde.length) {
          wave = data.onde;
          waveFps = data.fps || 20;
          findOnsets();
        }
      } catch (e) { /* l'égaliseur bougera sans la forme du son */ }
    };
    xhr.send();
  }

  function ampAt(t) {
    if (!wave || t < 0) {
      return 0.45;
    }
    var x = t * waveFps;
    var i = Math.floor(x);
    var a = wave[i] || 0;
    var b = wave[i + 1] || 0;
    return (a + (b - a) * (x - i)) / 99;
  }

  var obstacles = doc.querySelectorAll('[data-piano], .hero-foot');
  var hero = doc.querySelector('.hero');
  var lastLift = -1;

  // La pastille se pose au-dessus du clavier quand il est en bas de l'écran
  function liftToggle() {
    var h = win.innerHeight;
    var lift = 0;
    if (hero) {
      setClass(toggle, 'in-hero', hero.getBoundingClientRect().bottom > h * 0.4);
    }
    each(obstacles, function (el) {
      var r = el.getBoundingClientRect();
      if (r.height && r.top < h - 8 && r.bottom > h - 150) {
        lift = Math.max(lift, h - r.top);
      }
    });
    lift = Math.round(Math.min(lift, h * 0.5));
    if (lift !== lastLift) {
      lastLift = lift;
      setTransform(toggle, lift ? 'translate3d(0,' + (-lift + 8) + 'px,0)' : '');
    }
  }

  var scrollQueued = false;
  function onScroll() {
    if (!scrollQueued) {
      scrollQueued = true;
      raf(function () {
        scrollQueued = false;
        liftToggle();
      });
    }
  }
  win.addEventListener('scroll', onScroll, { passive: true });
  win.addEventListener('resize', onScroll);

  // Les attaques de notes, repérées dans la forme du son (environ 2 par seconde)
  var onsets = [];
  var onsetIndex = 0;
  var lastTime = 0;
  var walk = 0.5;

  function findOnsets() {
    var last = -99;
    onsets = [];
    for (var i = 2; i < wave.length; i++) {
      var rise = wave[i] - Math.min(wave[i - 1], wave[i - 2]);
      if (rise >= 9 && wave[i] >= 30 && (i - last) / waveFps >= 0.14) {
        onsets.push({ t: i / waveFps, s: clamp(rise / 30, 0, 1) });
        last = i;
      }
    }
  }

  function onsetAfter(t) {
    for (var i = 0; i < onsets.length; i++) {
      if (onsets[i].t > t) {
        return i;
      }
    }
    return onsets.length;
  }

  function pressKey(key, piano, withNote) {
    if (!key) {
      return;
    }
    key.classList.add('is-down');
    setTimeout(function () { key.classList.remove('is-down'); }, 190);
    if (withNote && motion && !lite) {
      var note = doc.createElement('span');
      note.className = 'float-note';
      note.style.left = (key.offsetLeft + key.offsetWidth / 2) + 'px';
      note.style.setProperty('--dx', Math.round(Math.random() * 40 - 20) + 'px');
      note.style.setProperty('--rot', Math.round(Math.random() * 30 - 15) + 'deg');
      piano.appendChild(note);
      setTimeout(function () {
        if (note.parentNode) {
          note.parentNode.removeChild(note);
        }
      }, 1700);
    }
  }

  // Les claviers visibles « jouent » en rythme : une mélodie qui se promène,
  // des accords sur les attaques fortes
  function strike(strength) {
    var h = win.innerHeight;
    walk = clamp(walk + (Math.random() - 0.5) * 0.24 + (0.5 - walk) * 0.06, 0.12, 0.88);
    var useBlack = Math.random() < 0.22;
    each(pianos, function (piano) {
      var r = piano.getBoundingClientRect();
      if (r.bottom < 0 || r.top > h) {
        return;
      }
      var whites = piano.querySelectorAll('.key--white');
      if (!whites.length) {
        return;
      }
      var i = Math.round(walk * (whites.length - 1));
      var key = whites[i];
      if (useBlack) {
        var black = piano.querySelector('.key--black[data-midi="' + (parseInt(key.getAttribute('data-midi'), 10) + 1) + '"]');
        key = black || key;
      }
      pressKey(key, piano, strength > 0.55);
      if (strength > 0.7) {
        pressKey(whites[i - 2], piano, false);
      }
      if (strength > 0.85) {
        pressKey(whites[i + 2], piano, false);
      }
    });
  }

  // Les notes qui résonnent dans la musique, analysées à l'avance (fichier .notes.json) :
  // pour chaque instant (20 par seconde), les touches présentes et leur intensité.
  // Chaque touche s'allume plus ou moins fort ; une note qui démarre enfonce la touche.
  // Si ce fichier manque, les claviers reviennent au jeu « en rythme » ci-dessus.
  var noteFrames = null;
  var notesFps = 20;
  var notesUrl = backdrop.getAttribute('data-notes');
  if (notesUrl && motion && win.XMLHttpRequest && win.JSON) {
    var nxhr = new XMLHttpRequest();
    nxhr.open('GET', notesUrl, true);
    nxhr.onload = function () {
      try {
        var data = JSON.parse(nxhr.responseText);
        if (data && data.notes) {
          noteFrames = decodeNotes(data.notes, data.bas || 21);
          notesFps = data.fps || 20;
        }
      } catch (e) { /* les claviers joueront en rythme */ }
    };
    nxhr.send();
  }

  // « #a$M » -> [touche, intensité, touche, intensité…] pour chaque image
  function decodeNotes(text, low) {
    var alph = '';
    for (var c = 35; c < 127; c++) {
      if (c !== 92) {
        alph += String.fromCharCode(c);
      }
    }
    var frames = text.split(' ');
    for (var f = 0; f < frames.length; f++) {
      var s = frames[f];
      var out = [];
      for (var k = 0; k + 1 < s.length; k += 2) {
        out.push(low + alph.indexOf(s.charAt(k)), alph.indexOf(s.charAt(k + 1)) / 31);
      }
      frames[f] = out;
    }
    return frames;
  }

  // Prépare un clavier : une lueur par touche (à refaire quand main.js le reconstruit)
  function glowSetup(piano) {
    if (piano._glow && piano._glowFor === piano._whites) {
      return piano._glow;
    }
    var g = { keys: {}, list: [], lo: 999, hi: -1, lit: false };
    each(piano.querySelectorAll('[data-midi]'), function (key) {
      var midi = parseInt(key.getAttribute('data-midi'), 10);
      var glow = doc.createElement('span');
      glow.className = 'key-glow';
      key.appendChild(glow);
      var item = { key: key, glow: glow, target: 0, prev: 0, v: 0, shown: 0 };
      g.keys[midi] = item;
      g.list.push(item);
      g.lo = Math.min(g.lo, midi);
      g.hi = Math.max(g.hi, midi);
    });
    piano._glow = g;
    piano._glowFor = piano._whites;
    return g;
  }

  // Une note hors du clavier affiché (petit écran) est ramenée à l'octave visible
  function keyFor(g, midi) {
    while (midi < g.lo) {
      midi += 12;
    }
    while (midi > g.hi) {
      midi -= 12;
    }
    return g.keys[midi] || g.keys[midi - 12] || g.keys[midi + 12];
  }

  var lastNoteFrame = -1;
  var lastGlowAt = 0;
  var lastFloat = 0;

  function lightKeys(t, active) {
    var h = win.innerHeight;
    var tn = now();
    var dt = Math.min(0.1, (tn - lastGlowAt) / 1000);
    lastGlowAt = tn;
    var fade = Math.exp(-dt / 0.24);   // les notes s'éteignent doucement, comme un son qui résonne
    var idx = active ? Math.floor(t * notesFps) : -1;
    var frameNotes = (idx >= 0 && idx < noteFrames.length) ? noteFrames[idx] : null;
    var fresh = idx !== lastNoteFrame;
    lastNoteFrame = idx;

    each(pianos, function (piano) {
      if (!piano._whites) {
        return;   // clavier pas encore construit par main.js
      }
      var r = piano.getBoundingClientRect();
      var visible = r.bottom > 0 && r.top < h;
      var wasLit = piano._glow && piano._glowFor === piano._whites && piano._glow.lit;
      if (!(visible && active) && !wasLit) {
        return;   // rien à allumer ni à éteindre
      }
      var g = glowSetup(piano);
      var i;
      var item;

      if (fresh) {
        for (i = 0; i < g.list.length; i++) {
          g.list[i].prev = g.list[i].target;
          g.list[i].target = 0;
        }
        if (frameNotes && visible) {
          for (i = 0; i + 1 < frameNotes.length; i += 2) {
            item = keyFor(g, frameNotes[i]);
            if (item && frameNotes[i + 1] > item.target) {
              item.target = frameNotes[i + 1];
            }
          }
          // Une note qui démarre enfonce la touche ; les plus fortes font s'envoler une croche
          for (i = 0; i < g.list.length; i++) {
            item = g.list[i];
            if (item.target > 0.4 && item.target - item.prev > 0.28) {
              var flies = item.target > 0.75 && tn - lastFloat > 380;
              if (flies) {
                lastFloat = tn;
              }
              pressKey(item.key, piano, flies);
            }
          }
        }
      }

      g.lit = false;
      for (i = 0; i < g.list.length; i++) {
        item = g.list[i];
        item.v = item.target >= item.v ? item.target : item.target + (item.v - item.target) * fade;
        if (item.v < 0.03) {
          item.v = 0;
        }
        if (Math.abs(item.v - item.shown) > 0.02 || (item.v === 0 && item.shown !== 0)) {
          item.glow.style.opacity = item.v ? item.v.toFixed(2) : '';
          item.shown = item.v;
        }
        if (item.v) {
          g.lit = true;
        }
      }
    });
  }

  var spot = null;
  var spotX = 0;
  var spotY = 0;
  var mouse = null;
  var staffLines = hero ? hero.querySelectorAll('.staff-line') : [];
  var linesLit = false;
  var reserver = doc.getElementById('reserver');
  var parked = false;

  if (hero && motion) {
    spot = doc.createElement('span');
    spot.className = 'hero-spot';
    spot.setAttribute('aria-hidden', 'true');
    hero.insertBefore(spot, hero.firstChild);
    spotX = hero.offsetWidth * 0.72;
    spotY = hero.offsetHeight * 0.4;
    setTimeout(function () { spot.classList.add('is-on'); }, 900);
    if (finePointer) {
      hero.addEventListener('mousemove', function (event) {
        mouse = { x: event.clientX, y: event.clientY };
      });
      hero.addEventListener('mouseleave', function () { mouse = null; });
    }
  }

  function frame() {
    raf(frame);
    if (doc.hidden) {
      return;
    }
    var t = video.currentTime || 0;
    var playing = !video.paused;
    var h = win.innerHeight;
    var amp = (playing && state.sound) ? ampAt(t) : 0;

    // Arrivée sur « Réserver » (fond uni) : la musique baisse de moitié
    if (reserver) {
      var rr = reserver.getBoundingClientRect();
      state.booking = clamp((h * 0.95 - rr.top) / (h * 0.75), 0, 1);
      if (rr.top < h * 0.7) {
        reserver.classList.add('is-arrived');
      }
      // Vidéo entièrement cachée et muette : pause pour économiser la batterie
      if (rr.top <= 0 && !state.sound && playing) {
        parked = true;
        expectPauseUntil = now() + 400;
        video.pause();
      } else if (parked && rr.top > 0) {
        parked = false;
        if (autoMotion) {
          playMuted();
        }
      }
    }
    if (state.sound && !fadeTimer) {
      setVolume(targetVolume());
    }

    // Les touches s'allument sur les notes de la vidéo (seulement avec le son)
    if (noteFrames) {
      lightKeys(t, playing && state.sound);
    } else if (onsets.length && playing) {
      // Sans le fichier des notes : les claviers jouent en rythme
      if (t < lastTime - 0.5 || t > lastTime + 1.5) {
        onsetIndex = onsetAfter(t);   // la vidéo a bouclé ou sauté
      }
      while (onsetIndex < onsets.length && onsets[onsetIndex].t <= t) {
        if (state.sound && motion) {
          strike(onsets[onsetIndex].s);
        }
        onsetIndex++;
      }
      lastTime = t;
    }

    if (hero) {
      var hr = hero.getBoundingClientRect();
      if (hr.bottom > 0) {
        // La portée de l'accueil vibre avec la musique
        if (amp > 0 && motion) {
          for (var s = 0; s < staffLines.length; s++) {
            staffLines[s].style.opacity = (0.11 + clamp(ampAt(t - s * 0.06), 0, 1) * 0.34).toFixed(3);
          }
          linesLit = true;
        } else if (linesLit) {
          for (var z = 0; z < staffLines.length; z++) {
            staffLines[z].style.opacity = '';
          }
          linesLit = false;
        }

        // Projecteur : suit la souris, sinon flotte doucement autour du pianiste
        if (spot) {
          var tx;
          var ty;
          if (mouse) {
            tx = mouse.x - hr.left;
            ty = mouse.y - hr.top;
          } else {
            tx = hr.width * (0.7 + Math.sin(t0Seconds() / 7) * 0.08);
            ty = hr.height * (0.4 + Math.cos(t0Seconds() / 9) * 0.07);
          }
          spotX += (tx - spotX) * 0.07;
          spotY += (ty - spotY) * 0.07;
          setTransform(spot, 'translate3d(' + spotX.toFixed(1) + 'px,' + spotY.toFixed(1) + 'px,0) scale(' + (1 + amp * 0.22).toFixed(3) + ')');
        }
      }
    }

    // Égaliseur de la pastille, calé sur la musique
    var t0 = now();
    for (var i = 0; i < eqBars.length; i++) {
      var v = 0.18;
      if (state.sound && playing) {
        v = clamp(ampAt(t - i * 0.11) * (1.15 - i * 0.1) + Math.sin(t0 / (150 + i * 40)) * 0.08, 0.18, 1);
      }
      setTransform(eqBars[i], 'scaleY(' + v.toFixed(3) + ')');
    }

    // La vidéo se rapproche doucement à mesure qu'on descend dans la page
    if (motion && !lite) {
      var max = Math.max(1, (doc.body.scrollHeight || root.scrollHeight) - win.innerHeight);
      var p = clamp((win.pageYOffset || root.scrollTop || 0) / max, 0, 1);
      setTransform(video, 'scale(' + (1 + p * 0.06).toFixed(4) + ')');
    }
  }

  /* ---------- 6. Écran verrouillé du téléphone : titre et image ---------- */

  if ('mediaSession' in navigator && win.MediaMetadata) {
    try {
      var logo = doc.querySelector('.logo');
      navigator.mediaSession.metadata = new win.MediaMetadata({
        title: video.getAttribute('title') || 'Carousel mashup',
        artist: logo ? logo.textContent.replace(/\s+/g, ' ').trim() : '',
        artwork: [{ src: video.getAttribute('poster'), sizes: '1280x720', type: 'image/jpeg' }]
      });
    } catch (e) { /* facultatif */ }
  }

  /* ---------- Démarrage ---------- */

  // Dès l'arrivée, on tente la lecture avec le son. Si le navigateur refuse,
  // « blocked » relance la vidéo sans le son, et le premier geste l'allumera.
  // Page ouverte dans un onglet caché : on attend que le visiteur la regarde.
  function startOnArrival() {
    if (doc.hidden) {
      return;
    }
    doc.removeEventListener('visibilitychange', startOnArrival);
    if (!state.sound && !state.userMuted) {
      enableSound();
    }
  }

  if (autoMotion) {
    video.preload = 'auto';
    doc.addEventListener('visibilitychange', startOnArrival);
    startOnArrival();
  }
  liftToggle();
  sync();
  raf(frame);
})();
