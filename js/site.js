/* Shared behaviour: language toggle, telescope panorama, research page. */
(function () {
  var root = document.documentElement;

  /* ---------- language ---------- */
  function getLang() { return root.getAttribute('data-lang') === 'zh' ? 'zh' : 'en'; }
  function setLang(l) {
    root.setAttribute('data-lang', l);
    root.setAttribute('lang', l === 'zh' ? 'zh-Hans' : 'en');
    try { localStorage.setItem('fy-lang', l); } catch (e) {}
    document.querySelectorAll('.lang-toggle button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.lang === l));
    });
    // carry the language through internal links (works on file:// too)
    document.querySelectorAll('a[href]').forEach(function (a) {
      var h = a.getAttribute('href');
      if (!h || /^(https?:|mailto:|#)/.test(h) || a.hasAttribute('download') || /\.pdf/.test(h)) return;
      var parts = h.split('#'), base = parts[0].replace(/[?&]lang=(en|zh)/, '').replace(/\?$/, '');
      if (!base) return;
      a.setAttribute('href', base + (base.indexOf('?') > -1 ? '&' : '?') + 'lang=' + l + (parts[1] ? '#' + parts[1] : ''));
    });
    var t = document.querySelector('title');
    if (t && t.dataset[l]) t.textContent = t.dataset[l];
    document.dispatchEvent(new CustomEvent('langchange'));
  }
  document.querySelectorAll('.lang-toggle button').forEach(function (b) {
    b.addEventListener('click', function () { setLang(b.dataset.lang); });
  });
  setLang(getLang());

  /* ---------- panorama ---------- */
  var pano = document.querySelector('.pano');
  if (pano && window.PANO) buildPanorama(pano, window.PANO, window.SCOPES || {});

  function buildPanorama(el, P, S) {
    var prefix = el.dataset.prefix || '';
    var imgsByGroup = {}, boxes = {};
    P.layers.forEach(function (L) {
      var img = new Image();
      img.src = prefix + 'assets/telescopes/' + L.id + '.webp';
      img.alt = ''; img.decoding = 'async';
      img.style.left = L.x + '%'; img.style.top = L.y + '%';
      img.style.width = L.w + '%'; img.style.height = L.h + '%';
      el.appendChild(img);
      (imgsByGroup[L.g] = imgsByGroup[L.g] || []).push(img);
      var b = boxes[L.g] || (boxes[L.g] = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 });
      b.x0 = Math.min(b.x0, L.x); b.y0 = Math.min(b.y0, L.y);
      b.x1 = Math.max(b.x1, L.x + L.w); b.y1 = Math.max(b.y1, L.y + L.h);
    });
    // decode run-length hit grid
    var G = P.grid, grid = new Uint8Array(G.w * G.h);
    G.rows.forEach(function (r, y) {
      var x = 0;
      for (var i = 0; i < r.length; i += 2) { grid.fill(r[i], y * G.w + x, y * G.w + x + r[i + 1]); x += r[i + 1]; }
    });
    var tip = document.createElement('div'); tip.className = 'pano-tip'; el.appendChild(tip);

    // keyboard / screen-reader links, one per telescope group
    P.groups.forEach(function (g) {
      var s = S[g]; if (!s) return;
      var a = document.createElement('a'); a.className = 'hit'; a.href = prefix + s.href;
      var b = boxes[g];
      a.style.left = b.x0 + '%'; a.style.top = b.y0 + '%'; a.style.width = (b.x1 - b.x0) + '%'; a.style.height = (b.y1 - b.y0) + '%';
      a.style.pointerEvents = 'none';
      a.setAttribute('aria-label', s.en);
      a.addEventListener('focus', function () { show(g); });
      a.addEventListener('blur', function () { show(null); });
      el.appendChild(a);
    });

    // "I'm here" label under the person
    var pb = boxes.person, here = document.querySelector('.im-here');
    if (pb && here) { here.style.left = ((pb.x0 + pb.x1) / 2) + '%'; el.appendChild(here); here.style.display = ''; }

    var current = null;
    function show(g) {
      if (g === current) return;
      if (current) imgsByGroup[current].forEach(function (i) { i.classList.remove('lift'); });
      current = g;
      el.classList.toggle('has-hover', !!g);
      el.classList.toggle('is-hot', !!g);
      if (!g) { tip.classList.remove('show'); return; }
      imgsByGroup[g].forEach(function (i) { i.classList.add('lift'); });
      var s = S[g] || {}, b = boxes[g];
      tip.textContent = (root.getAttribute('data-lang') === 'zh' ? s.zh : s.en) || g;
      tip.style.left = ((b.x0 + b.x1) / 2) + '%';
      tip.style.top = Math.max(b.y0 - 4, 2) + '%';
      tip.classList.add('show');
    }
    function groupAt(ev) {
      var r = el.getBoundingClientRect();
      var gx = Math.floor((ev.clientX - r.left) / r.width * G.w), gy = Math.floor((ev.clientY - r.top) / r.height * G.h);
      // when lifted, the drawing moved up a little; also test slightly below the cursor
      if (gx < 0 || gy < 0 || gx >= G.w || gy >= G.h) return null;
      var v = grid[gy * G.w + gx];
      if (!v && current) { var dy = Math.round(G.h * 0.05); if (gy + dy < G.h) v = grid[(gy + dy) * G.w + gx]; if (P.groups[v - 1] !== current) v = 0; }
      return v ? P.groups[v - 1] : null;
    }
    el.addEventListener('mousemove', function (ev) { show(groupAt(ev)); });
    el.addEventListener('mouseleave', function () { show(null); });
    el.addEventListener('click', function (ev) {
      var g = groupAt(ev);
      if (g && S[g]) window.location.href = withLang(prefix + S[g].href);
    });
    document.addEventListener('langchange', function () { var g = current; current = null; show(g); });
  }
  function withLang(h) { return h + (h.indexOf('?') > -1 ? '&' : '?') + 'lang=' + getLang(); }

  /* ---------- research: sub-tabs, parent nav and scroll-linked figures ---------- */
  var panels = document.querySelectorAll('[data-panel]');
  if (panels.length) {
    function route() {
      var id = (location.hash || '#overview').slice(1);
      if (!document.querySelector('[data-panel="' + id + '"]')) id = 'overview';
      panels.forEach(function (p) { p.hidden = p.dataset.panel !== id; });
      document.querySelectorAll('[data-route]').forEach(function (a) {
        var on = a.dataset.route === id || (a.dataset.route === 'concepts' && document.querySelector('.subtabs [data-route="' + id + '"]'));
        a.setAttribute('aria-current', on ? 'true' : 'false');
      });
      document.querySelectorAll('[data-only]').forEach(function (el) { el.style.display = el.dataset.only === id ? '' : 'none'; });
      var tabs = document.querySelector('.subtabs');
      if (tabs) tabs.style.display = document.querySelector('.subtabs [data-route="' + id + '"]') ? '' : 'none';
    }
    window.addEventListener('hashchange', function () { route(); window.scrollTo({ top: 0 }); });
    route();
  }
  var steps = document.querySelectorAll('[data-fig]');
  if (steps.length && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var f = e.target.dataset.fig, stack = document.querySelector('.fig-stack');
        if (!stack) return;
        stack.querySelectorAll('figure').forEach(function (fig) { fig.classList.toggle('on', fig.dataset.figId === f); });
      });
    }, { rootMargin: '-45% 0px -45% 0px' });
    steps.forEach(function (s) { io.observe(s); });
  }
  /* ---------- research overview: hotspots link to the project pages.
     Mouse: hover reveals, click opens. Touch: first tap reveals, second tap opens. ---------- */
  var noHover = window.matchMedia && window.matchMedia('(hover: none)').matches;
  document.querySelectorAll('.cv-spot').forEach(function (b) {
    b.addEventListener('click', function (ev) {
      var was = b.classList.contains('is-on');
      document.querySelectorAll('.cv-spot.is-on').forEach(function (o) { o.classList.remove('is-on'); });
      if (noHover && !was) { ev.preventDefault(); b.classList.add('is-on'); }
    });
  });
  /* ---------- home: keep the telescopes and galaxy still whatever the text size ----------
     The intro block is held at the height it has at medium size; larger text simply runs into the
     empty space below it (it sits above the panorama), so nothing underneath moves. */
  var homeTop = document.querySelector('.home-top');
  function lockHome() {
    if (!homeTop) return;
    homeTop.style.height = ''; homeTop.style.flex = '';
    if (window.innerWidth <= 820) return;
    var z = root.getAttribute('data-size');
    root.setAttribute('data-size', 'm');
    var h = homeTop.offsetHeight;
    root.setAttribute('data-size', z);
    homeTop.style.height = h + 'px'; homeTop.style.flex = 'none';
  }
  if (homeTop) {
    lockHome();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { lockHome(); window.dispatchEvent(new Event('resize')); });
    window.addEventListener('resize', lockHome);
  }

  /* ---------- text size: small / medium (default) / large ---------- */
  var sizeBtn = document.querySelector('.size-btn'), sizeMenu = document.querySelector('.size-menu');
  function markSize() {
    var z = root.getAttribute('data-size') || 'm';
    document.querySelectorAll('.size-menu button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.size === z)); });
  }
  if (sizeBtn && sizeMenu) {
    markSize();
    sizeBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      sizeMenu.hidden = !sizeMenu.hidden; sizeBtn.setAttribute('aria-expanded', String(!sizeMenu.hidden));
    });
    sizeMenu.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-size]'); if (!b) return;
      root.setAttribute('data-size', b.dataset.size);
      try { localStorage.setItem('fy-size', b.dataset.size); } catch (err) {}
      markSize(); sizeMenu.hidden = true; sizeBtn.setAttribute('aria-expanded', 'false');
      lockHome();
      window.dispatchEvent(new Event('resize'));   // let the home galaxy refit
    });
    document.addEventListener('click', function (e) {
      if (!sizeMenu.hidden && !e.target.closest('.size-toggle')) { sizeMenu.hidden = true; sizeBtn.setAttribute('aria-expanded', 'false'); }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { sizeMenu.hidden = true; sizeBtn.setAttribute('aria-expanded', 'false'); } });
  }

  /* ---------- about: one of the photos at random on each visit ---------- */
  var photos = document.querySelectorAll('.about-photos figure');
  if (photos.length > 1) {
    var pick = Math.floor(Math.random() * photos.length);
    photos.forEach(function (f, i) { f.hidden = i !== pick; });
  }

  /* ---------- publications: first-/co-author lists, expand / collapse all ---------- */
  var lists = document.querySelectorAll('.pub-list');
  if (lists.length) {
    function visibleList() { return document.querySelector('.pub-list:not([hidden])'); }
    function markAll() {
      var d = visibleList().querySelectorAll('details'), open = 0;
      d.forEach(function (x) { if (x.open) open++; });
      document.querySelectorAll('.toggle-all').forEach(function (b) {
        b.classList.toggle('on', (b.dataset.act === 'open' && open === d.length) || (b.dataset.act === 'close' && open === 0));
      });
    }
    function showTab(tab) {
      lists.forEach(function (l) { l.hidden = l.dataset.list !== tab; });
      document.querySelectorAll('.pub-tabs button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.tab === tab)); });
      markAll();
    }
    document.querySelectorAll('.pub-tabs button').forEach(function (b) {
      b.addEventListener('click', function () { showTab(b.dataset.tab); history.replaceState(null, '', b.dataset.tab === 'co' ? '#co-author' : location.pathname + location.search); });
    });
    document.querySelectorAll('.toggle-all').forEach(function (b) {
      b.addEventListener('click', function () {
        var o = b.dataset.act === 'open';
        visibleList().querySelectorAll('details').forEach(function (x) { x.open = o; });
        markAll();
      });
    });
    document.querySelectorAll('.pub-list details').forEach(function (x) { x.addEventListener('toggle', markAll); });
    showTab(location.hash === '#co-author' ? 'co' : 'first');
  }
})();
