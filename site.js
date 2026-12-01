(function () {
  'use strict';
  var root = document.documentElement;
  /* any failure, also inside observers and animation frames: drop the js class so nothing stays hidden */
  function fail(err) {
    root.classList.remove('js');
    if (window.console) console.error(err);
  }
  function safe(fn) {
    return function () {
      try { return fn.apply(this, arguments); } catch (err) { fail(err); }
    };
  }
  try {
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    var fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    var hasIO = 'IntersectionObserver' in window;
    var one = function (s, c) { return (c || document).querySelector(s); };
    var all = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

    /* ----- mobile menu ----- */
    var hdr = one('.hdr'), burger = one('.burger'), nav = one('#nav');
    function menu(open) {
      hdr.classList.toggle('open', open);
      burger.setAttribute('aria-expanded', String(open));
    }
    burger.addEventListener('click', function () { menu(!hdr.classList.contains('open')); });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) menu(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && hdr.classList.contains('open')) { menu(false); burger.focus(); }
    });
    /* the menu also closes when the layout crosses the desktop breakpoint, when focus leaves the header,
       and on a press or click anywhere but the menu and its button */
    var wide = window.matchMedia('(min-width: 68.75em)'), shut = function () { menu(false); };
    if (wide.addEventListener) wide.addEventListener('change', shut); else wide.addListener(shut);
    hdr.addEventListener('focusout', function (e) { if (e.relatedTarget && !hdr.contains(e.relatedTarget)) menu(false); });
    function away(e) {
      if (hdr.classList.contains('open') && !nav.contains(e.target) && !burger.contains(e.target)) menu(false);
    }
    /* pointerdown as well as click: iOS sends no click for taps on non-interactive elements */
    document.addEventListener('pointerdown', away, { passive: true });

    /* ----- smooth scroll for pointer clicks on in-page links ----- */
    document.addEventListener('click', function (e) {
      away(e);
      var a = e.target.closest('a[href^="#"]');
      /* detail === 0 is keyboard activation: keep the native jump so focus order follows */
      if (!a || e.detail === 0 || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var id = a.getAttribute('href').slice(1), target = id && document.getElementById(id);
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'start' });
      /* focus goes with the view (the clicked menu link is about to be hidden) */
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
      try { if (location.hash !== '#' + id) history.pushState(null, '', '#' + id); } catch (ignore) {}
    });

    /* ----- theme switch: dark unless the visitor chose light (the head script has already applied it) ----- */
    var themeBtn = one('.theme-btn'), themeMeta = one('meta[name="theme-color"]');
    function theme(light) {
      if (light) root.setAttribute('data-theme', 'light'); else root.removeAttribute('data-theme');
      themeBtn.setAttribute('aria-pressed', String(light));
      themeMeta.setAttribute('content', light ? '#f4f5f9' : '#06070b');
    }
    theme(root.getAttribute('data-theme') === 'light');
    themeBtn.addEventListener('click', function () {
      var light = root.getAttribute('data-theme') !== 'light';
      theme(light);
      try { localStorage.setItem('theme', light ? 'light' : 'dark'); } catch (ignore) {}
    });

    var toTop = one('.to-top');
    toTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: reduce.matches ? 'auto' : 'smooth' });
      /* the button hides near the top: focus moves to the first link of the page */
      one('.brand').focus({ preventScroll: true });
    });

    /* ----- stats count-up -----
       The real "50+" text node is never touched. While counting, an aria-hidden twin whose digits are
       drawn by CSS from data-v (no text node) covers it; the twin is removed when the count ends. */
    function countUp(band) {
      var nums = [], t0 = null, dur = 1700;
      all('b', band).forEach(function (b) {
        var m = /^(\d+)(\D*)$/.exec(b.textContent.trim());
        if (!m) return;
        var twin = document.createElement('span');
        twin.className = 'tick';
        twin.setAttribute('aria-hidden', 'true');
        twin.setAttribute('data-v', '0' + m[2]);
        b.appendChild(twin);
        b.classList.add('counting');
        nums.push({ b: b, twin: twin, to: parseInt(m[1], 10), suf: m[2] });
      });
      var step = safe(function (ts) {
        if (t0 === null) t0 = ts;
        var p = Math.min((ts - t0) / dur, 1), e = 1 - Math.pow(1 - p, 3);
        if (p < 1) {
          nums.forEach(function (n) { n.twin.setAttribute('data-v', Math.round(n.to * e) + n.suf); });
          requestAnimationFrame(step);
        } else {
          nums.forEach(function (n) { n.b.removeChild(n.twin); n.b.classList.remove('counting'); });
        }
      });
      if (nums.length) requestAnimationFrame(step);
    }

    /* ----- scroll reveal with stagger ----- */
    all('.stagger').forEach(function (group) {
      all('.rv', group).forEach(function (el, i) { el.style.setProperty('--d', (i * 90) + 'ms'); });
    });
    var reveals = all('.rv'), band = one('.stats'), revealer = null;
    /* live: the block is on screen right now, so the stats may count up */
    function show(el, live) {
      if (el.classList.contains('in')) return;
      el.classList.add('in');
      if (revealer) revealer.unobserve(el);
      if (live && el === band && !reduce.matches) countUp(el);
    }
    if (hasIO && !reduce.matches) {
      revealer = new IntersectionObserver(safe(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) show(en.target, true);
          /* already above the viewport (page opened or jumped below it): show without waiting */
          else if (en.boundingClientRect.bottom < 0) show(en.target, false);
        });
      }), { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
      reveals.forEach(function (el) { revealer.observe(el); });
    } else {
      reveals.forEach(function (el) { show(el, false); });
    }

    /* ----- active section in nav ----- */
    var links = {}, visible = {}, current = null, atEnd = false;
    all('a[href^="#"]', nav).forEach(function (a) { links[a.getAttribute('href').slice(1)] = a; });
    var sections = all('main section[id]').filter(function (s) { return links[s.id]; });
    function paint(cur) {
      Object.keys(links).forEach(function (id) {
        var on = id === cur;
        links[id].classList.toggle('is-active', on);
        if (on) links[id].setAttribute('aria-current', 'location');
        else links[id].removeAttribute('aria-current');
      });
    }
    if (hasIO) {
      var spy = new IntersectionObserver(safe(function (entries) {
        entries.forEach(function (en) { visible[en.target.id] = en.isIntersecting; });
        current = null;
        sections.forEach(function (s) { if (visible[s.id]) current = s.id; });
        /* at the very end of the page the scroll pass gives the highlight to the last section */
        if (!atEnd) paint(current);
      }), { rootMargin: '-45% 0px -54% 0px' });
      sections.forEach(function (s) { spy.observe(s); });
    }

    /* ----- looping layers (hero zoom, logo marquee) rest while off screen ----- */
    var hero = one('.hero'), box = one('.logos-box');
    if (hasIO) {
      var idle = new IntersectionObserver(safe(function (entries) {
        entries.forEach(function (en) { en.target.classList.toggle('idle', !en.isIntersecting); });
      }));
      idle.observe(hero);
      idle.observe(box);
    }

    /* ----- one rAF-throttled scroll pass: header, progress, hero, photo backdrops, timeline, to-top ----- */
    var bar = one('.progress span'), par = one('.hero-par'), heroIn = one('.hero-inner');
    var line = one('.tl-line'), fill = one('.tl-fill'), items = all('.tl-item');
    var photos = all('.photo-bg').map(function (b) { return { box: b, img: one('img', b) }; });
    var ticking = false, lastY = null;
    var frame = safe(function () {
      ticking = false;
      /* reads */
      var y = window.pageYOffset || 0, vh = window.innerHeight, move = !reduce.matches;
      var max = root.scrollHeight - vh, hh = hero.offsetHeight, top = hdr.offsetHeight;
      var end = max > 0 && y >= max - 2;
      /* distance from the top of the window to the bottom edge of the hero text block */
      var textEnd = heroIn.offsetTop + heroIn.offsetHeight - y;
      var r = line.getBoundingClientRect();
      var tops = items.map(function (li) { return li.offsetTop; });
      var p = r.height ? Math.max(0, Math.min(1, (vh * 0.62 - r.top) / r.height)) : 0;
      var shifts = photos.map(function (ph) {
        if (!move) return null;
        var b = ph.box.getBoundingClientRect();
        if (b.bottom < 0 || b.top > vh) return null;
        /* -6% .. +6% of the frame height across the whole pass of the section (the image has 7% spare on each side) */
        return (0.5 - (vh - b.top) / (vh + b.height)) * 0.12 * Math.min(b.height, vh);
      });
      /* at load, and after a jump of about a screen or more (hash link, restored scroll position, End key):
         blocks that were skipped never meet the observer, so whatever is above or on the screen is shown here */
      var late = [], onScreen = [];
      if (lastY === null || Math.abs(y - lastY) > vh * 0.9) {
        reveals.forEach(function (el) {
          if (el.classList.contains('in')) return;
          var b = el.getBoundingClientRect();
          if (b.bottom < 0) late.push(el);
          else if (b.top < vh) onScreen.push(el);
        });
      }
      lastY = y;
      /* writes */
      hdr.classList.toggle('scrolled', y > 12);
      bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(y / max, 1) : 0).toFixed(4) + ')';
      toTop.classList.toggle('show', y > vh * 0.7);
      /* in a tall window the last section never reaches the spy band: at the end of the page it takes the highlight */
      if (end !== atEnd) { atEnd = end; paint(end ? sections[sections.length - 1].id : current); }
      if (move && y <= hh) {
        par.style.transform = 'translate3d(0,' + (y * 0.22).toFixed(1) + 'px,0)';
        heroIn.style.transform = 'translate3d(0,' + (y * -0.08).toFixed(1) + 'px,0)';
        /* measured inside the hero itself: full opacity until the text block's bottom edge has risen into the
           top third of the hero / window, gone when it reaches the header, so the buttons never fade mid-screen */
        heroIn.style.opacity = Math.max(0, Math.min(1, (textEnd - top) / Math.max(Math.min(hh, vh) * 0.36 - top, 80))).toFixed(3);
      }
      shifts.forEach(function (s, i) {
        if (s !== null) photos[i].img.style.transform = 'translate3d(0,' + s.toFixed(1) + 'px,0)';
      });
      fill.style.transform = 'scaleY(' + p.toFixed(4) + ')';
      items.forEach(function (li, i) { li.classList.toggle('lit', tops[i] + 34 <= p * r.height); });
      late.forEach(function (el) { show(el, false); });
      onScreen.forEach(function (el) { show(el, true); });
    });
    function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    window.addEventListener('load', onScroll);
    frame();

    /* ----- pointer spotlight (fine pointers only) ----- */
    if (fine) {
      document.addEventListener('pointermove', function (e) {
        var card = e.target.closest && e.target.closest('.spot');
        if (!card) return;
        var b = card.getBoundingClientRect();
        card.style.setProperty('--mx', (e.clientX - b.left).toFixed(0) + 'px');
        card.style.setProperty('--my', (e.clientY - b.top).toFixed(0) + 'px');
      }, { passive: true });
    }

    /* ----- client logos: static grid by default, two-row marquee when motion is allowed ----- */
    if (!reduce.matches) {
      all('.logo-row', box).forEach(function (row) {
        all('.chip', row).forEach(function (chip) {
          var copy = chip.cloneNode(true), img = copy.querySelector('img');
          copy.setAttribute('aria-hidden', 'true');
          if (img) img.alt = '';
          row.appendChild(copy);
        });
      });
      box.classList.add('is-marquee');
      if (hasIO) {
        /* logos clipped by the track never trip native lazy-loading in time: fetch them as the section nears */
        new IntersectionObserver(safe(function (entries, obs) {
          if (!entries[0].isIntersecting) return;
          all('img', box).forEach(function (img) { img.loading = 'eager'; });
          obs.disconnect();
        }), { rootMargin: '600px 0px' }).observe(box);
      }
    }
  } catch (err) {
    fail(err);
  }
})();
