'use strict';
/* ============================================================================
   HACKERPLUS — MOTION & INTERACTION ENGINE v2.0
   Crafted for calm, tactile, 60 FPS enterprise polish:
     1. Dual-spectrum scroll progress hairline
     2. Tone-aware cursor spotlight across cards & panels
     3. Subtle magnetic feedback on primary CTAs (desktop fine pointer)
     4. Smooth GPU-only scroll parallax on Hero Command Deck
   Zero dependencies · Respects prefers-reduced-motion
   ============================================================================ */
(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return;

  /* ── 1. Top scroll progress hairline ───────────────────────────────────── */
  var bar = document.createElement('div');
  bar.id = 'hp-scroll-hairline';
  bar.setAttribute('aria-hidden', 'true');
  document.body.appendChild(bar);

  /* ── 2. Subtle scroll-driven parallax (GPU transform only) ─────────────── */
  var heroHead = document.querySelector('.hero-cmd-head');
  var cmdDeck  = document.querySelector('.cmd-deck');
  var scrollTick = false;

  function onScrollFrame() {
    var doc = document.documentElement;
    var y = window.scrollY || 0;
    var max = (doc.scrollHeight - window.innerHeight) || 1;
    bar.style.transform = 'scaleX(' + Math.min(1, Math.max(0, y / max)).toFixed(4) + ')';

    if (window.innerWidth > 900 && y < 950) {
      var p = Math.min(1, y / 950);
      if (heroHead) {
        heroHead.style.transform = 'translate3d(0,' + (p * 26).toFixed(1) + 'px,0)';
        heroHead.style.opacity   = (1 - p * 0.35).toFixed(3);
      }
      if (cmdDeck) {
        cmdDeck.style.transform = 'translate3d(0,' + (-p * 14).toFixed(1) + 'px,0)';
      }
    } else if (heroHead && y === 0) {
      heroHead.style.transform = '';
      heroHead.style.opacity   = '';
    }
    scrollTick = false;
  }

  window.addEventListener('scroll', function () {
    if (!scrollTick) {
      requestAnimationFrame(onScrollFrame);
      scrollTick = true;
    }
  }, { passive: true });
  onScrollFrame();

  /* ── 3. Desktop pointer FX (spotlight + micro magnetic CTAs) ───────────── */
  var finePointer = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
  if (!finePointer) return;

  var CARD_SEL = [
    '.pt-card', '.why-card', '.eco-card', '.achievement-card',
    '.member-card', '.product-showcase', '.product-feature-item',
    '.academy-card', '.value-card', '.org-card', '.partner-card',
    '.cmd-pane', '.engage-step'
  ].join(',');

  var activeCard = null;
  var spotRaf = 0;
  var lastEvt = null;

  function applySpotlight() {
    spotRaf = 0;
    if (!lastEvt || !activeCard) return;
    var rect = activeCard.getBoundingClientRect();
    activeCard.style.setProperty('--mx', (lastEvt.clientX - rect.left).toFixed(1) + 'px');
    activeCard.style.setProperty('--my', (lastEvt.clientY - rect.top).toFixed(1) + 'px');
  }

  document.addEventListener('pointermove', function (e) {
    var card = e.target && e.target.closest ? e.target.closest(CARD_SEL) : null;
    if (card !== activeCard) {
      if (activeCard) activeCard.classList.remove('is-spotlit');
      activeCard = card;
      if (activeCard) activeCard.classList.add('is-spotlit');
    }
    if (activeCard) {
      lastEvt = e;
      if (!spotRaf) spotRaf = requestAnimationFrame(applySpotlight);
    }
  }, { passive: true });

  document.addEventListener('pointerleave', function () {
    if (activeCard) {
      activeCard.classList.remove('is-spotlit');
      activeCard = null;
    }
  });

  /* Subtle magnetic pull on primary buttons (max 3px) */
  document.querySelectorAll('.btn-primary, .btn-red, .btn-blue, .nav-cta').forEach(function (btn) {
    btn.addEventListener('pointermove', function (e) {
      var r = btn.getBoundingClientRect();
      var dx = ((e.clientX - r.left) / r.width - 0.5) * 6;
      var dy = ((e.clientY - r.top) / r.height - 0.5) * 5;
      btn.style.transform = 'translate3d(' + dx.toFixed(1) + 'px,' + (dy - 1.5).toFixed(1) + 'px,0)';
    });
    btn.addEventListener('pointerleave', function () {
      btn.style.transform = '';
    });
  });

  /* Staggered reveal timing polish for grid children */
  document.querySelectorAll('.why-grid, .academy-grid, .trust-grid, .engage-grid, .product-features-grid').forEach(function (grid) {
    var items = grid.querySelectorAll('.reveal');
    items.forEach(function (el, idx) {
      if (!el.style.transitionDelay) {
        el.style.transitionDelay = ((idx % 4) * 55) + 'ms';
      }
    });
  });
})();
