/* ==========================================================================
   Portfolio piano — script
   --------------------------------------------------------------------------
   Pas de bibliothèque : environ 10 Ko, écrit en JavaScript "ancien" (ES5)
   pour fonctionner sur les vieux téléphones et tablettes.
   Le site reste lisible même si ce fichier ne se charge pas.

   Contenu :
     1. Outils
     2. En-tête, menu mobile, barre de progression
     3. Apparitions au défilement, titres mot à mot, compteurs
     4. Frise du parcours, bandeau des compositeurs, effets de profondeur
     5. Clavier jouable (son synthétisé, sans fichier audio)
     6. Vidéos YouTube légères
     7. Copier le numéro de téléphone
   ========================================================================== */
(function () {
  'use strict';

  var win = window;
  var doc = document;
  var root = doc.documentElement;
  win.__siteReady = true;

  var motion = /(^|\s)motion(\s|$)/.test(root.className);
  var lite = /(^|\s)lite(\s|$)/.test(root.className);
  var finePointer = !!(win.matchMedia && win.matchMedia('(hover: hover) and (pointer: fine)').matches);

  /* ---------- 1. Outils ---------- */

  function each(list, fn) {
    for (var i = 0; i < list.length; i++) {
      fn(list[i], i);
    }
  }

  function all(selector, context) {
    return (context || doc).querySelectorAll(selector);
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

  var raf = win.requestAnimationFrame || function (cb) { return setTimeout(cb, 16); };

  var passive = false;
  try {
    var probe = Object.defineProperty({}, 'passive', {
      get: function () { passive = { passive: true }; return true; }
    });
    win.addEventListener('passive-test', null, probe);
    win.removeEventListener('passive-test', null, probe);
  } catch (e) { /* ancien navigateur : écoute classique */ }

  function scrollTop() {
    return win.pageYOffset || root.scrollTop || 0;
  }

  // Toutes les actions liées au défilement passent par une seule boucle,
  // calculée au maximum une fois par image affichée.
  var scrollTasks = [];
  var ticking = false;

  function runScrollTasks() {
    ticking = false;
    var y = scrollTop();
    for (var i = 0; i < scrollTasks.length; i++) {
      scrollTasks[i](y);
    }
  }

  function requestScrollTasks() {
    if (!ticking) {
      ticking = true;
      raf(runScrollTasks);
    }
  }

  win.addEventListener('scroll', requestScrollTasks, passive);
  win.addEventListener('resize', requestScrollTasks);

  // Prévient quand un élément entre ou sort de l'écran
  var watchers = [];
  var watcher = ('IntersectionObserver' in win) ? new IntersectionObserver(function (entries) {
    each(entries, function (entry) {
      var fns = watchers[entry.target.getAttribute('data-watch')];
      var visible = entry.isIntersecting || entry.intersectionRatio > 0;
      if (fns) {
        each(fns, function (fn) { fn(visible); });
      }
    });
  }) : null;

  function watch(el, fn) {
    if (!watcher) {
      fn(true);
      return;
    }
    var id = el.getAttribute('data-watch');
    if (id === null) {
      id = String(watchers.length);
      el.setAttribute('data-watch', id);
      watchers.push([]);
      watcher.observe(el);
    }
    watchers[id].push(fn);
  }

  /* Année automatique dans le pied de page */
  var annee = doc.getElementById('annee');
  if (annee) {
    annee.textContent = new Date().getFullYear();
  }

  /* ---------- 2. En-tête, menu mobile, barre de progression ---------- */

  var header = doc.querySelector('.site-header');
  var progressBar = doc.querySelector('.scroll-progress');
  var menuToggle = doc.querySelector('.menu-toggle');
  var nav = doc.getElementById('site-nav');
  var menuOpen = false;
  var lastY = scrollTop();

  if (header) {
    scrollTasks.push(function (y) {
      setClass(header, 'is-top', y < 40);

      // L'en-tête se cache quand on descend et revient quand on remonte
      var delta = y - lastY;
      if (Math.abs(delta) > 6) {
        setClass(header, 'is-hidden', delta > 0 && y > 480 && !menuOpen);
        lastY = y;
      }

      if (progressBar) {
        var max = Math.max(doc.body.scrollHeight, root.scrollHeight) - win.innerHeight;
        setTransform(progressBar, 'scaleX(' + (max > 0 ? Math.min(1, y / max) : 0) + ')');
      }
    });
  }

  function setMenu(open) {
    menuOpen = open;
    setClass(root, 'menu-open', open);
    menuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    var label = menuToggle.querySelector('.menu-toggle-label');
    if (label) {
      label.textContent = open ? 'Fermer' : 'Menu';
    }
    if (open) {
      setClass(header, 'is-hidden', false);
      var first = nav.querySelector('a');
      if (first) {
        first.focus();
      }
    }
  }

  if (menuToggle && nav) {
    menuToggle.addEventListener('click', function () {
      setMenu(!menuOpen);
    });
    nav.addEventListener('click', function (event) {
      if (menuOpen && closest(event.target, 'a')) {
        setMenu(false);
      }
    });
    doc.addEventListener('keydown', function (event) {
      if (menuOpen && (event.key === 'Escape' || event.keyCode === 27)) {
        setMenu(false);
        menuToggle.focus();
      }
    });
  }

  /* ---------- 3. Apparitions au défilement ---------- */

  // Découpe un titre en mots pour les faire monter un par un
  function splitWords(el) {
    var label = el.textContent.replace(/\s+/g, ' ').trim();
    var nodes = [];
    var index = 0;
    var frag = doc.createDocumentFragment();

    each(el.childNodes, function (node) { nodes.push(node); });

    function wrap(content) {
      var outer = doc.createElement('span');
      var inner = doc.createElement('span');
      outer.className = 'split-word';
      outer.setAttribute('aria-hidden', 'true');
      inner.style.transitionDelay = (index * 0.07) + 's';
      if (typeof content === 'string') {
        inner.textContent = content;
      } else {
        inner.appendChild(content);
      }
      outer.appendChild(inner);
      index++;
      return outer;
    }

    each(nodes, function (node) {
      if (node.nodeType === 3) {
        each(node.nodeValue.split(/(\s+)/), function (part) {
          if (!part) {
            return;
          }
          frag.appendChild(/^\s+$/.test(part) ? doc.createTextNode(' ') : wrap(part));
        });
      } else if (node.nodeType === 1) {
        frag.appendChild(wrap(node));
      }
    });

    el.innerHTML = '';
    el.appendChild(frag);
    el.setAttribute('aria-label', label);
  }

  if (motion) {
    each(all('[data-split]'), splitWords);

    // Les éléments d'un même groupe apparaissent les uns après les autres
    each(all('[data-reveal-group]'), function (group) {
      each(group.children, function (child, i) {
        if (!child.hasAttribute('data-reveal')) {
          child.setAttribute('data-reveal', '');
        }
        child.style.transitionDelay = (i * 0.1) + 's';
      });
    });

    var pending = [];

    function reveal(el) {
      var index = pending.indexOf(el);
      if (index === -1) {
        return;
      }
      pending.splice(index, 1);
      revealer.unobserve(el);
      el.classList.add('is-in');

      // Une fois apparu, l'élément retrouve son comportement normal
      if (el.hasAttribute('data-reveal')) {
        setTimeout(function () {
          el.removeAttribute('data-reveal');
          el.classList.remove('is-in');
          el.style.transitionDelay = '';
        }, 2400);
      }
    }

    var revealer = new IntersectionObserver(function (entries) {
      each(entries, function (entry) {
        if (entry.isIntersecting || entry.intersectionRatio > 0) {
          reveal(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -10% 0px' });

    each(all('[data-reveal], [data-split]'), function (el) {
      pending.push(el);
      revealer.observe(el);
    });

    // Filet de sécurité : si un navigateur rate l'observateur,
    // tout ce qui est déjà passé dans l'écran s'affiche quand même.
    var safetyTimer = null;
    function safetyCheck() {
      safetyTimer = null;
      var limit = win.innerHeight * 0.95;
      for (var i = pending.length - 1; i >= 0; i--) {
        if (pending[i] && pending[i].getBoundingClientRect().top < limit) {
          reveal(pending[i]);
        }
      }
    }
    scrollTasks.push(function () {
      if (pending.length && !safetyTimer) {
        safetyTimer = setTimeout(safetyCheck, 350);
      }
    });
    setTimeout(safetyCheck, 1500);

    // Chiffres clés qui défilent jusqu'à leur valeur
    each(all('.stat-number'), function (el) {
      var text = el.textContent.replace(/\s/g, '');
      if (!/^\d+$/.test(text)) {
        return;
      }
      var target = parseInt(text, 10);
      var done = false;
      el.textContent = '0';
      watch(el, function (visible) {
        if (!visible || done) {
          return;
        }
        done = true;
        var start = Date.now();
        var duration = 1800;
        (function step() {
          var t = Math.min(1, (Date.now() - start) / duration);
          el.textContent = String(Math.round(target * (1 - Math.pow(1 - t, 4))));
          if (t < 1) {
            raf(step);
          }
        })();
      });
    });
  }

  /* ---------- 4. Frise, bandeau, profondeur ---------- */

  // Le trait de la frise se remplit au fil de la lecture
  var timelineWrap = doc.querySelector('[data-timeline]');
  if (timelineWrap && motion) {
    var track = doc.createElement('span');
    var fill = doc.createElement('span');
    track.className = 'timeline-track';
    track.setAttribute('aria-hidden', 'true');
    fill.className = 'timeline-fill';
    track.appendChild(fill);
    timelineWrap.appendChild(track);

    var timelineItems = all('.timeline-item', timelineWrap);
    var timelineVisible = false;

    watch(timelineWrap, function (visible) {
      timelineVisible = visible;
      if (visible) {
        requestScrollTasks();
      }
    });

    scrollTasks.push(function () {
      if (!timelineVisible) {
        return;
      }
      var rect = timelineWrap.getBoundingClientRect();
      var reach = win.innerHeight * 0.65 - rect.top;
      var progress = Math.max(0, Math.min(1, reach / rect.height));
      setTransform(fill, 'scaleY(' + progress + ')');
      each(timelineItems, function (item) {
        setClass(item, 'is-passed', item.offsetTop + 16 <= reach);
      });
    });
  }

  // Bandeau des compositeurs : on duplique le contenu pour une boucle sans fin
  each(all('[data-marquee]'), function (marquee) {
    var marqueeTrack = marquee.querySelector('.marquee-track');
    var group = marquee.querySelector('.marquee-group');
    if (!marqueeTrack || !group) {
      return;
    }
    marqueeTrack.appendChild(group.cloneNode(true));
    if (motion && !lite) {
      marquee.classList.add('is-running');
      watch(marquee, function (visible) {
        setClass(marquee, 'is-paused', !visible);
      });
    }
  });

  // Accueil : le texte s'éloigne doucement quand on descend
  var hero = doc.querySelector('.hero');
  if (hero && motion) {
    var heroVisible = true;
    watch(hero, function (visible) {
      heroVisible = visible;
      setClass(hero, 'is-offscreen', !visible);
    });

    if (!lite) {
      var heroInner = hero.querySelector('.hero-inner');
      var staff = hero.querySelector('.hero-staff');
      scrollTasks.push(function (y) {
        if (!heroVisible) {
          return;
        }
        var progress = Math.min(1, y / (hero.offsetHeight || 1));
        if (heroInner) {
          setTransform(heroInner, 'translate3d(0,' + (y * 0.22).toFixed(1) + 'px,0)');
          heroInner.style.opacity = Math.max(0, 1 - progress * 1.3).toFixed(3);
        }
        if (staff) {
          setTransform(staff, 'translate3d(0,' + (y * 0.1).toFixed(1) + 'px,0)');
        }
      });
    }
  }

  // Photo : léger effet de profondeur au défilement
  if (motion && !lite) {
    each(all('[data-parallax]'), function (img) {
      var frame = img.parentNode;
      var visible = false;
      watch(frame, function (v) { visible = v; });
      scrollTasks.push(function () {
        if (!visible) {
          return;
        }
        var rect = frame.getBoundingClientRect();
        var offset = (rect.top + rect.height / 2 - win.innerHeight / 2) * -0.08;
        setTransform(img, 'translate3d(0,' + offset.toFixed(1) + 'px,0) scale(1.12)');
      });
    });
  }

  // Boutons « aimantés » qui suivent un peu la souris
  if (motion && !lite && finePointer) {
    each(all('[data-magnetic]'), function (btn) {
      btn.addEventListener('mousemove', function (event) {
        var rect = btn.getBoundingClientRect();
        var x = event.clientX - (rect.left + rect.width / 2);
        var y = event.clientY - (rect.top + rect.height / 2);
        setTransform(btn, 'translate3d(' + (x * 0.22).toFixed(1) + 'px,' + (y * 0.3).toFixed(1) + 'px,0)');
      });
      btn.addEventListener('mouseleave', function () {
        setTransform(btn, '');
      });
    });
  }

  /* ---------- 5. Clavier jouable ---------- */

  var WHITE_STEPS = [0, 2, 4, 5, 7, 9, 11];        // do ré mi fa sol la si
  var HAS_BLACK_AFTER = [1, 1, 0, 1, 1, 1, 0];     // pas de touche noire après mi et si
  var AudioCtx = win.AudioContext || win.webkitAudioContext;
  var audio = null;
  var master = null;
  var hint = doc.querySelector('.piano-hint');

  function getAudio() {
    if (!AudioCtx) {
      return null;
    }
    if (!audio) {
      try {
        audio = new AudioCtx();
        var compressor = audio.createDynamicsCompressor();
        master = audio.createGain();
        master.gain.value = 0.55;
        master.connect(compressor);
        compressor.connect(audio.destination);
      } catch (e) {
        audio = null;
        return null;
      }
    }
    if (audio.state === 'suspended' && audio.resume) {
      audio.resume();
    }
    return audio;
  }

  // Petit son de piano fabriqué avec quelques ondes (aucun fichier audio à charger)
  function playNote(midi) {
    var ctx = getAudio();
    if (!ctx) {
      return;
    }
    try {
      var t = ctx.currentTime + 0.005;
      var freq = 440 * Math.pow(2, (midi - 69) / 12);
      var envelope = ctx.createGain();
      var tone = ctx.createBiquadFilter();

      envelope.gain.setValueAtTime(0.0001, t);
      envelope.gain.exponentialRampToValueAtTime(0.5, t + 0.006);
      envelope.gain.exponentialRampToValueAtTime(0.16, t + 0.3);
      envelope.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);

      tone.type = 'lowpass';
      tone.frequency.setValueAtTime(Math.min(freq * 10, 12000), t);
      tone.frequency.exponentialRampToValueAtTime(Math.max(freq * 2, 600), t + 1.2);

      envelope.connect(tone);
      tone.connect(master);

      var partials = [[1, 1], [2, 0.42], [3, 0.16], [4.02, 0.08]];
      each(partials, function (partial, i) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.value = freq * partial[0];
        gain.gain.value = partial[1] * 0.35;
        osc.connect(gain);
        gain.connect(envelope);
        osc.start(t);
        osc.stop(t + 2.5);
      });
    } catch (e) { /* son indisponible : la touche bouge quand même */ }
  }

  function keyCountFor(el) {
    var width = el.clientWidth || win.innerWidth;
    var count = Math.round(width / (width < 700 ? 36 : 46));
    return Math.max(10, Math.min(52, count));
  }

  function buildPiano(el) {
    var count = keyCountFor(el);
    var startMidi = 60 - 12 * Math.floor(count / 14);   // le do central reste vers le milieu
    var blackWidth = (100 / count) * 0.58;
    var frag = doc.createDocumentFragment();

    for (var i = 0; i < count; i++) {
      var degree = i % 7;
      var midi = startMidi + Math.floor(i / 7) * 12 + WHITE_STEPS[degree];
      var white = doc.createElement('span');
      white.className = 'key key--white';
      white.setAttribute('data-midi', midi);
      frag.appendChild(white);

      if (HAS_BLACK_AFTER[degree] && i < count - 1) {
        var black = doc.createElement('span');
        black.className = 'key key--black';
        black.setAttribute('data-midi', midi + 1);
        black.style.left = ((i + 1) * 100 / count - blackWidth / 2) + '%';
        black.style.width = blackWidth + '%';
        frag.appendChild(black);
      }
    }

    el.innerHTML = '';
    el.appendChild(frag);
    el.classList.add('is-built');
    el._count = count;
    el._whites = el.querySelectorAll('.key--white');
  }

  function spawnNote(key) {
    var piano = key.parentNode;
    if (!piano) {
      return;
    }
    var note = doc.createElement('span');
    note.className = 'float-note';
    note.style.left = (key.offsetLeft + key.offsetWidth / 2) + 'px';
    if (note.style.setProperty) {
      note.style.setProperty('--dx', Math.round(Math.random() * 40 - 20) + 'px');
      note.style.setProperty('--rot', Math.round(Math.random() * 30 - 15) + 'deg');
    }
    piano.appendChild(note);
    setTimeout(function () {
      if (note.parentNode) {
        note.parentNode.removeChild(note);
      }
    }, 1700);
  }

  function press(key, withSound) {
    if (!key || !key.getAttribute || key.getAttribute('data-midi') === null) {
      return;
    }
    key.classList.add('is-down');
    clearTimeout(key._timer);
    key._timer = setTimeout(function () { key.classList.remove('is-down'); }, 220);

    if (withSound) {
      playNote(parseInt(key.getAttribute('data-midi'), 10));
      if (motion) {
        spawnNote(key);
      }
      if (hint) {
        hint.classList.add('is-gone');
      }
    }
  }

  // Une vague de touches qui s'enfoncent, comme un glissando (sans son)
  function glissando(el) {
    var whites = el._whites;
    if (!whites) {
      return;
    }
    each(whites, function (key, i) {
      setTimeout(function () { press(key, false); }, i * 24);
    });
  }

  function bindPiano(el) {
    var lastPointer = '';
    var dragging = false;

    if (win.PointerEvent) {
      el.addEventListener('pointerdown', function (event) {
        lastPointer = event.pointerType;
        if (event.pointerType === 'touch') {
          return;           // au doigt, on attend le "click" pour ne pas jouer en faisant défiler
        }
        dragging = true;
        press(event.target, true);
      });
      el.addEventListener('pointerover', function (event) {
        if (dragging && event.pointerType !== 'touch') {
          press(event.target, true);
        }
      });
      win.addEventListener('pointerup', function () { dragging = false; });
    } else {
      el.addEventListener('mousedown', function (event) {
        lastPointer = 'mouse';
        dragging = true;
        press(event.target, true);
      });
      el.addEventListener('mouseover', function (event) {
        if (dragging) {
          press(event.target, true);
        }
      });
      win.addEventListener('mouseup', function () { dragging = false; });
    }

    el.addEventListener('click', function (event) {
      if (lastPointer === 'mouse' || lastPointer === 'pen') {
        return;
      }
      press(event.target, true);
    });
  }

  var pianos = all('[data-piano]');
  each(pianos, function (el) {
    buildPiano(el);
    bindPiano(el);
  });

  var resizeTimer;
  win.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      each(pianos, function (el) {
        if (keyCountFor(el) !== el._count) {
          buildPiano(el);
        }
      });
    }, 250);
  });

  if (motion) {
    var heroPiano = doc.querySelector('.hero [data-piano]');
    if (heroPiano) {
      setTimeout(function () { glissando(heroPiano); }, 1200);
    }
    each(pianos, function (el) {
      if (el === heroPiano) {
        return;
      }
      var played = false;
      watch(el, function (visible) {
        if (visible && !played) {
          played = true;
          setTimeout(function () { glissando(el); }, 300);
        }
      });
    });
  }

  /* ---------- 6. Vidéos YouTube "légères" ----------
     Au chargement, on n'affiche qu'une image (quelques Ko).
     Le lecteur YouTube (plus de 500 Ko) n'est chargé qu'au clic. */

  function getYouTubeId(url) {
    if (!url) {
      return null;
    }
    var match = url.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([A-Za-z0-9_-]{11})/);
    return match ? match[1] : null;
  }

  each(all('a.video'), function (link) {
    var id = getYouTubeId(link.getAttribute('href'));
    var card = link.parentNode;
    var heading = card.querySelector('h3');
    var title = heading ? heading.textContent : 'Vidéo';

    if (!id) {
      link.className += ' is-empty';
      link.removeAttribute('href');
      link.removeAttribute('target');
      var label = doc.createElement('span');
      label.className = 'video-empty-label';
      label.textContent = 'Vidéo à venir';
      link.appendChild(label);
      return;
    }

    var img = doc.createElement('img');
    img.setAttribute('loading', 'lazy');
    img.alt = '';
    img.width = 480;
    img.height = 360;
    img.src = 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg';
    link.insertBefore(img, link.firstChild);
    link.setAttribute('aria-label', 'Lire la vidéo : ' + title);

    link.addEventListener('click', function (event) {
      event.preventDefault();
      var frame = doc.createElement('div');
      var iframe = doc.createElement('iframe');
      frame.className = 'video is-playing';
      iframe.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0';
      iframe.title = title;
      iframe.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen');
      iframe.setAttribute('allowfullscreen', '');
      iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      frame.appendChild(iframe);
      card.replaceChild(frame, link);
      iframe.focus();
    });
  });

  /* ---------- 7. Copier le numéro (pratique sur ordinateur) ---------- */

  function selectText(el) {
    if (!win.getSelection || !doc.createRange) {
      return;
    }
    var range = doc.createRange();
    range.selectNodeContents(el);
    var selection = win.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }

  function fallbackCopy(el) {
    try {
      selectText(el);
      return doc.execCommand('copy');
    } catch (e) {
      return false;
    }
  }

  each(all('[data-copy]'), function (btn) {
    var source = doc.querySelector(btn.getAttribute('data-copy'));
    var status = doc.querySelector('.phone-status');
    var statusTimer;
    if (!source) {
      return;
    }
    btn.hidden = false;

    btn.addEventListener('click', function () {
      var text = source.textContent.replace(/\s+/g, ' ').trim();

      function done(ok) {
        if (!ok) {
          selectText(source);
        }
        if (status) {
          status.textContent = ok ? 'Numéro copié : ' + text : 'Le numéro est sélectionné : faites Ctrl + C pour le copier.';
          clearTimeout(statusTimer);
          statusTimer = setTimeout(function () { status.textContent = ''; }, 4000);
        }
      }

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          done(true);
        }, function () {
          done(fallbackCopy(source));
        });
      } else {
        done(fallbackCopy(source));
      }
    });
  });

  /* Premier calcul au chargement */
  runScrollTasks();
})();
