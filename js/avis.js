/* ==========================================================================
   Portfolio piano — bandeau des avis
   --------------------------------------------------------------------------
   Les avis défilent lentement et sans fin. Le script recopie la rangée
   autant de fois qu'il faut pour remplir l'écran (les copies sont ignorées
   par les lecteurs d'écran). Pause au survol, et quand le bandeau est hors
   de l'écran. Sans animations (réglage du visiteur), les avis restent une
   rangée qu'on fait glisser du doigt.
   Rien à modifier ici : les avis se changent dans index.html (bloc « AVIS »).
   ========================================================================== */
(function () {
  'use strict';

  var win = window;
  var doc = document;
  var band = doc.querySelector('[data-reviews]');
  var track = band && band.querySelector('.reviews-track');
  var group = band && band.querySelector('.reviews-group');

  if (!track || !group || !/(^|\s)motion(\s|$)/.test(doc.documentElement.className)) {
    return;
  }

  var SPEED = 34;   // pixels par seconde : lent, pour avoir le temps de lire
  var clones = [];
  var lastWidth = 0;

  function build() {
    var width = group.offsetWidth;
    if (!width || width === lastWidth) {
      return;
    }
    lastWidth = width;

    for (var i = 0; i < clones.length; i++) {
      track.removeChild(clones[i]);
    }
    clones = [];

    var copies = Math.ceil(win.innerWidth / width) + 1;
    for (var k = 0; k < copies; k++) {
      var copy = group.cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      var withId = copy.querySelectorAll('[id]');
      for (var j = 0; j < withId.length; j++) {
        withId[j].removeAttribute('id');
      }
      var focusable = copy.querySelectorAll('a, button');
      for (var f = 0; f < focusable.length; f++) {
        focusable[f].setAttribute('tabindex', '-1');
      }
      track.appendChild(copy);
      clones.push(copy);
    }

    var duration = (width / SPEED).toFixed(1) + 's';
    track.style.setProperty('--shift', (-width) + 'px');
    track.style.webkitAnimationDuration = duration;
    track.style.animationDuration = duration;
    band.classList.add('is-running');
  }

  build();

  var resizeTimer;
  win.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(build, 200);
  });

  // Au doigt : un toucher met le bandeau en pause quelques secondes, le temps de lire
  var touchTimer;
  band.addEventListener('touchstart', function () {
    band.classList.add('is-held');
    clearTimeout(touchTimer);
    touchTimer = setTimeout(function () { band.classList.remove('is-held'); }, 4000);
  }, { passive: true });

  if ('IntersectionObserver' in win) {
    new IntersectionObserver(function (entries) {
      var visible = entries[0].isIntersecting || entries[0].intersectionRatio > 0;
      band.classList[visible ? 'remove' : 'add']('is-paused');
    }).observe(band);
  }
})();
