(() => {
  const body = document.body;
  const navVerb = document.querySelector('.nav-verb');
  let markLearnSection = () => {};   // set up by the Learn section bar below
  const closePopouts = [];           // filled by the Call/Text disclosure below

  /* Theme follows the device (prefers-color-scheme); no manual toggle. */

  /* ── Cluster expand/collapse ──────────── */
  const validTargets = new Set(['talk', 'learn', 'explore']);
  const baseTitle = document.title;
  const learnPanel = document.getElementById('panel-learn');
  let homeY = 0;   // the home view's scroll position, restored when a section closes back to it

  const updateAria = () => {
    const active = body.dataset.active || null;
    const bannerWrap = document.querySelector('.banner-wrap');
    if (bannerWrap) {
      bannerWrap.setAttribute('aria-hidden', active ? 'true' : 'false');
      if (active) bannerWrap.setAttribute('inert', '');
      else bannerWrap.removeAttribute('inert');
    }
    // only the tiles are disclosures; the Learn page's closing "Get in touch" also carries data-go
    document.querySelectorAll('[data-go][aria-expanded]').forEach((tile) => {
      const target = tile.getAttribute('data-go');
      const isOpen = target === active;
      tile.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    });
    document.querySelectorAll('.cluster').forEach((cluster) => {
      // inert keeps Tab off the tiles of the collapsed clusters (WCAG)
      if (active && cluster.dataset.cluster !== active) cluster.setAttribute('inert', '');
      else cluster.removeAttribute('inert');
    });
    document.querySelectorAll('.panel').forEach((panel) => {
      const isOpen = panel.id === `panel-${active}`;
      panel.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
      // inert keeps tab focus from landing inside collapsed panels (WCAG)
      if (isOpen) panel.removeAttribute('inert');
      else panel.setAttribute('inert', '');
    });
  };

  const applyActive = (next) => {
    if (next && !validTargets.has(next)) next = null;
    const prev = body.dataset.active || null;
    const prevPanel = prev && document.getElementById(`panel-${prev}`);
    const focusWasInside = !!prevPanel && prevPanel.contains(document.activeElement);
    if (next) body.dataset.active = next;
    else delete body.dataset.active;
    const label = next ? next[0].toUpperCase() + next.slice(1) : '';
    if (navVerb) navVerb.textContent = label;
    document.title = next ? `${label} – ${baseTitle}` : baseTitle;
    updateAria();
    markLearnSection();
    if (next !== 'talk') closePopouts.forEach((close) => close());
    // focus left inside a panel that just went inert would strand keyboard users; hand it to the tile
    if (focusWasInside && prev !== next) document.querySelector(`[data-go="${next || prev}"]`).focus({ preventScroll: true });
    if (next === 'learn' && learnPanel && !learnPanel.classList.contains('is-warm')) {
      // render the rest of Learn once this frame has painted (style.css, "Learn: first open")
      requestAnimationFrame(() => setTimeout(() => learnPanel.classList.add('is-warm')));
    }
  };

  // a section opens at its top (on a phone the tiles stack, so the tapped one can sit far down);
  // home comes back where it was left. 'instant' overrides html's smooth scrolling.
  const settleScroll = (next) => window.scrollTo({ top: next ? 0 : homeY, behavior: 'instant' });

  const readPath = () => {
    const p = location.pathname.slice(1).replace(/\/$/, '');
    return validTargets.has(p) ? p : null;
  };

  const open = (target) => {
    if (!validTargets.has(target)) return;
    const current = body.dataset.active || null;
    if (current === target) return;
    if (current) {
      // Swapping tiles – don't grow the back stack; carry the "home sits beneath" flag
      history.replaceState({ cgHome: !!(history.state && history.state.cgHome) }, '', `/${target}`);
      applyActive(target);
    } else {
      // Opening from home – push a flagged entry so back/close can land home again
      homeY = window.scrollY;
      history.pushState({ cgHome: true }, '', `/${target}`);
      applyActive(target);
    }
    settleScroll(target);
  };

  const close = () => {
    if (!body.dataset.active) return;
    if (history.state && history.state.cgHome) {
      // We pushed this entry from home; pop it so back-gesture parity is preserved
      history.back();
    } else {
      // Deep-loaded (or already at root): show home in place without leaving the site
      if (location.pathname !== '/') history.replaceState(null, '', '/');
      applyActive(null);
      settleScroll(null);
    }
  };

  document.addEventListener('click', (e) => {
    // Skip link: move focus without a #main history entry, which would drop
    // the cgHome flag that lets Back return home through history.
    if (e.target.closest('.skip-link')) {
      e.preventDefault();
      const main = document.getElementById('main');
      main.focus({ preventScroll: true });
      main.scrollIntoView();
      return;
    }

    const goTrigger = e.target.closest('[data-go]');
    const backTrigger = e.target.closest('[data-back]');

    if (goTrigger) {
      e.preventDefault();
      const target = goTrigger.getAttribute('data-go');
      const current = body.dataset.active || null;
      if (current === target) close();
      else open(target);
      return;
    }

    if (backTrigger) {
      e.preventDefault();
      close();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && body.dataset.active) close();
  });

  window.addEventListener('popstate', () => {
    const next = readPath();
    applyActive(next);
    settleScroll(next);
  });

  /* ── Warm a section's images on intent ──
     Closed panels are display:none with lazy images, so the home view loads none of them.
     Pointing at, focusing or touching a tile switches its panel's images to eager, so the
     requests are already under way when the click lands. Once per panel. */
  document.querySelectorAll('[data-go]').forEach((tile) => {
    const panel = document.getElementById(tile.getAttribute('aria-controls'));
    if (!panel) return;
    const intents = ['pointerenter', 'focus', 'touchstart', 'pointerdown'];
    const warm = () => {
      intents.forEach((type) => tile.removeEventListener(type, warm));
      panel.querySelectorAll('img[loading="lazy"]').forEach((img) => { img.loading = 'eager'; });
    };
    intents.forEach((type) => tile.addEventListener(type, warm, { passive: true }));
  });

  /* ── Learn section bar: jump without a history entry, mark the section in view ── */
  const learnNav = document.querySelector('.learn-nav');
  if (learnNav) {
    const links = [...learnNav.querySelectorAll('a[href^="#"]')];
    const headings = links.map((a) => document.getElementById(a.hash.slice(1)));

    // A clicked link keeps the highlight until the visitor scrolls on their own. Otherwise a
    // short section near the end lands at the bottom of the page and the at-bottom rule below
    // lights the last link instead of the one clicked.
    let pinned = null;
    let settledY = null;
    let settleTimer = 0;
    const unpin = () => { pinned = null; settledY = null; };
    const settleSoon = () => {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => { if (pinned !== null) settledY = window.scrollY; }, 150);
    };
    ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((type) =>
      window.addEventListener(type, unpin, { passive: true }));
    // once the jump has settled, any further scroll (scrollbar, find-in-page, a script) hands it back too
    window.addEventListener('scroll', () => {
      if (pinned === null) return;
      if (settledY !== null && Math.abs(window.scrollY - settledY) > 4) unpin();
      else settleSoon();
    }, { passive: true });

    learnNav.addEventListener('click', (e) => {
      const link = e.target.closest('a[href^="#"]');
      if (!link) return;
      e.preventDefault();   // a #hash entry would drop the router's cgHome flag, like the skip link
      const heading = document.getElementById(link.hash.slice(1));
      if (!heading) return;
      pinned = links.indexOf(link);
      settledY = null;
      settleSoon();
      markLearnSection();
      heading.focus({ preventScroll: true });   // Tab and screen readers carry on from the section
      heading.scrollIntoView({ block: 'start' });
    });

    // a timeline role's "Case study" link jumps to its card the same way
    learnPanel.addEventListener('click', (e) => {
      const link = e.target.closest('a.timeline-case');
      if (!link) return;
      e.preventDefault();
      const card = document.getElementById(link.hash.slice(1));
      if (!card) return;
      card.focus({ preventScroll: true });
      card.scrollIntoView({ block: 'start' });
    });

    markLearnSection = () => {
      if (body.dataset.active !== 'learn') { pinned = null; return; }
      let current = 0;
      if (pinned !== null) {
        current = pinned;
      } else {
        const line = learnNav.getBoundingClientRect().bottom + 24;
        const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
        headings.forEach((h, i) => { if (h && h.getBoundingClientRect().top <= line) current = i; });
        if (atBottom) current = headings.length - 1;
      }
      links.forEach((a, i) => {
        if (i === current) a.setAttribute('aria-current', 'location');
        else a.removeAttribute('aria-current');
      });
      // on a narrow screen the bar scrolls sideways: nudge the current link into view
      const bar = learnNav.getBoundingClientRect();
      const chip = links[current].getBoundingClientRect();
      if (chip.left < bar.left) learnNav.scrollLeft += chip.left - bar.left - 16;
      else if (chip.right > bar.right) learnNav.scrollLeft += chip.right - bar.right + 16;
    };

    let queued = false;
    window.addEventListener('scroll', () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; markLearnSection(); });
    }, { passive: true });
  }

  /* ── Intro: lift the gate after choreography finishes ── */
  const initialTarget = readPath();
  if (initialTarget) {
    // Deep link – skip intro, just show the panel
    body.classList.remove('has-intro');
    applyActive(initialTarget);
  } else if (body.classList.contains('has-intro')) {
    window.setTimeout(() => body.classList.remove('has-intro'), 1500);
  }

  /* ── Card flip (inside Learn panel) ───── */
  document.querySelectorAll('[data-flip]').forEach((flip) => {
    const front = flip.querySelector('.card-face--front');
    const back  = flip.querySelector('.card-face--back');
    const buttons = flip.querySelectorAll('.card-spin');

    const setFlipped = (flipped) => {
      flip.classList.toggle('is-flipped', flipped);
      front.setAttribute('aria-hidden', flipped ? 'true' : 'false');
      back.setAttribute('aria-hidden', flipped ? 'false' : 'true');
      buttons.forEach((btn) => {
        const onFront = !!btn.closest('.card-face--front');
        btn.setAttribute('aria-pressed', flipped ? 'true' : 'false');
        btn.tabIndex = flipped === onFront ? -1 : 0;
      });
      const focusTarget = flipped ? back.querySelector('.card-spin') : front.querySelector('.card-spin');
      focusTarget?.focus({ preventScroll: true });
    };

    buttons.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation(); // don't bubble to the tile button
        setFlipped(!flip.classList.contains('is-flipped'));
      });
    });
  });

  /* ── Talk panel: Call/Text disclosure ── */
  document.querySelectorAll('[data-dual]').forEach((el) => {
    const toggle = el.querySelector('[data-dual-toggle]');
    const popout = el.querySelector('.channel-popout');
    if (!toggle || !popout) return;
    const setOpen = (open) => {
      el.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      // inert keeps the hidden Call/Text links out of the tab order (WCAG)
      if (open) popout.removeAttribute('inert');
      else popout.setAttribute('inert', '');
    };
    toggle.addEventListener('click', () => setOpen(!el.classList.contains('is-open')));
    closePopouts.push(() => setOpen(false));   // Talk starts closed again after you leave it
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && el.classList.contains('is-open')) {
        e.stopPropagation(); // close only the popout; the section stays open
        setOpen(false);
        toggle.focus();
      }
    });
  });

  /* ── Case-study cards: expand/collapse the deep dive ── */
  document.querySelectorAll('[data-expand]').forEach((btn) => {
    const card = btn.closest('.case-card');
    const detail = document.getElementById(btn.getAttribute('aria-controls'));
    if (!card || !detail) return;

    const setOpen = (open) => {
      card.classList.toggle('is-expanded', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      // inert keeps tab focus out of the collapsed region (WCAG)
      if (open) detail.removeAttribute('inert');
      else detail.setAttribute('inert', '');
    };

    btn.addEventListener('click', (e) => {
      e.stopPropagation(); // a real <button>, so Enter/Space already fire click
      setOpen(btn.getAttribute('aria-expanded') !== 'true');
    });
  });

  /* ── Explore: project preview videos ──
     A preview holds on its poster until the visitor presses play, then plays only
     while it's on screen. The video and its button stay hidden until the poster
     loads, so a missing file leaves the card's placeholder rather than an empty
     player. */
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  document.querySelectorAll('[data-preview]').forEach((media) => {
    const video = media.querySelector('video');
    const button = media.querySelector('.badge-play');
    if (!video) return;
    const what = button ? button.getAttribute('aria-label').replace(/^\S+ /, '') : '';
    let onScreen = false;
    let held = true;           // still until the visitor presses play

    const sync = () => {
      if (onScreen && !held) video.play().catch(() => {});
      else video.pause();
      if (!button) return;
      button.classList.toggle('is-paused', held);
      button.setAttribute('aria-label', `${held ? 'Play' : 'Pause'} ${what}`);
    };

    if (video.poster) {
      const poster = new Image();
      poster.onload = () => {
        media.classList.add('has-poster');
        if (button) button.hidden = false;
      };
      poster.src = video.poster;
    }
    video.addEventListener('loadeddata', () => media.classList.add('has-video'));
    // a clip that won't play goes back to its poster and a Play button, not a frozen frame under Pause
    video.addEventListener('error', () => { held = true; video.load(); sync(); });
    if (button) button.addEventListener('click', () => { held = !held; sync(); });
    calm.addEventListener('change', () => { if (calm.matches) { held = true; sync(); } });

    new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; sync(); }).observe(media);
  });

  /* ── Explore: card pictures settle in once ──
     The stamps press in and Raven's lines draw across the first time a picture
     is mostly on screen. Skipped for reduced motion and forced colours. */
  if ('IntersectionObserver' in window && !calm.matches && !matchMedia('(forced-colors: active)').matches) {
    const reveal = new IntersectionObserver((entries) => entries.forEach((entry) => {
      // mostly on screen, or filling most of a short screen (a phone held sideways)
      const tall = entry.rootBounds && entry.intersectionRect.height >= 0.6 * entry.rootBounds.height;
      if (!entry.isIntersecting || (entry.intersectionRatio < 0.6 && !tall)) return;
      entry.target.classList.add('is-in');
      reveal.unobserve(entry.target);
    }), { threshold: [0, 0.25, 0.6] });
    document.querySelectorAll('[data-reveal]').forEach((pic) => {
      pic.classList.add('is-armed');
      reveal.observe(pic);
    });
  }

  /* ── Footer clock + year ──────────────── */
  const clock = document.getElementById('clock');
  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  // the visitor's own time, labelled with its zone
  const tick = () => {
    if (!clock) return;
    clock.textContent = new Date().toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    });
  };
  tick();
  window.setInterval(tick, 30000);

  updateAria();

  /* Hero glow + grain are static now — positioned at the resting --gx/--gy
     defaults in :root, no cursor tracking. The atmosphere paints once and
     never repaints on mouse move (a fully compositor-free, zero-cost surface). */
})();
