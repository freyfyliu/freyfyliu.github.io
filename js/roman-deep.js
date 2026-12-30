// Password-protected deep-zoom viewer of the Roman colour images of COSMOS and GOODS-South.
// The password is checked by the tile server, which then hands out a token that expires; nothing here can open the images by itself.
(function () {
  var el = document.getElementById('dz-deep'); if (!el || !window.OpenSeadragon) return;
  var API = el.dataset.api, KEY = 'fy-roman-deep', PX = 0.055, RAD = Math.PI / 180, K = RAD * PX / 3600;
  var FIELDS = {   // TAN projections, north up, east left
    'COSMOS': { ra: 150.39, dec: 2.39, cx: 65599.5, cy: 62442.5, width: 131072, height: 126976 },
    'GOODS-S': { ra: 53.16, dec: -27.85, cx: 54629.5, cy: 46217.5, width: 110592, height: 94208 }
  };
  var TOP = 8, form = el.querySelector('.dz-lock'), input = form.querySelector('input'), msg = form.querySelector('.dz-msg'), submit = form.querySelector('button');
  var tabs = [].slice.call(document.querySelectorAll('.dz-tabs [data-field]')), info = el.querySelector('.dz-info');
  var field = 'COSMOS', pass = null, v = null, blocks = {}, mouse = null;
  var MSG = {
    wrong: ['Incorrect password.', '密码不正确。'], many: ['Too many attempts. Please wait a minute.', '尝试次数过多，请一分钟后再试。'],
    net: ['The image server could not be reached. Please try again later.', '暂时无法连接图像服务器，请稍后再试。'], old: ['Please enter the password again.', '请重新输入密码。'], none: ['', '']
  };
  function say(k) { msg.querySelector('.en').textContent = MSG[k][0]; msg.querySelector('.zh').textContent = MSG[k][1]; }
  function fresh(p) { return p && p.token && p.blocks && p.expires > Date.now() / 1000 + 60; }
  function lock(k) {
    pass = null; try { sessionStorage.removeItem(KEY); } catch (e) {}
    if (v) { v.destroy(); v = null; }
    info.hidden = true; form.hidden = false; say(k || 'none');
  }
  function unlock(p) {
    pass = p; blocks = {};
    Object.keys(p.blocks).forEach(function (f) { blocks[f] = {}; p.blocks[f].forEach(function (b) { blocks[f][b] = 1; }); });
    form.hidden = true; info.hidden = false; build(); open();
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault(); if (!input.value || submit.disabled) return;
    submit.disabled = true; say('none');
    fetch(API + '/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: input.value }) })
      .then(function (r) { if (r.ok) return r.json(); throw r.status === 401 ? 'wrong' : r.status === 429 ? 'many' : 'net'; })
      .then(function (p) { input.value = ''; try { sessionStorage.setItem(KEY, JSON.stringify(p)); } catch (e2) {} unlock(p); })
      .catch(function (k) { say(MSG[k] ? k : 'net'); })
      .then(function () { submit.disabled = false; });
  });

  function svg(d) { return '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>'; }
  function btn(cls, label, d, fn) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'dz-btn ' + cls; b.title = label; b.setAttribute('aria-label', label); b.innerHTML = svg(d);
    b.addEventListener('click', function (e) { e.stopPropagation(); fn(); }); return b;
  }
  function navW() { return Math.round(Math.min(170, Math.max(84, el.offsetWidth * 0.27))); }
  function navH() { var M = FIELDS[field]; return Math.round(navW() * M.height / M.width); }
  function fitNav() { if (v && v.navigator) { v.navigator.setWidth(navW()); v.navigator.setHeight(navH()); } }
  function build() {
    v = OpenSeadragon({
      element: el.querySelector('.dz-canvas'), showNavigationControl: false, drawer: 'canvas', crossOriginPolicy: false,
      animationTime: 0.6, visibilityRatio: 0.6, constrainDuringPan: true, maxZoomPixelRatio: 4, imageLoaderLimit: 8, maxImageCacheCount: 150,
      gestureSettingsMouse: { scrollToZoom: true, clickToZoom: false, dblClickToZoom: true },
      // overview at the bottom left, with a frame around the part on screen
      showNavigator: true, navigatorPosition: 'BOTTOM_LEFT', navigatorWidth: navW(), navigatorHeight: navH(), navigatorAutoFade: false, navigatorBackground: '#000', navigatorOpacity: 1
    });
    var stack = document.createElement('div'); stack.className = 'dz-stack';
    stack.appendChild(btn('dz-reset', 'Reset view', 'M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5', function () { v.viewport.goHome(); }));
    stack.appendChild(btn('dz-in', 'Zoom in', 'M12 5v14M5 12h14', function () { v.viewport.zoomBy(1.6); v.viewport.applyConstraints(); }));
    stack.appendChild(btn('dz-out', 'Zoom out', 'M5 12h14', function () { v.viewport.zoomBy(1 / 1.6); v.viewport.applyConstraints(); }));
    var full = btn('dz-full', 'Full screen', 'M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7', function () { v.setFullScreen(!v.isFullPage()); });
    [stack, full].forEach(function (c) {
      ['pointerdown', 'mousedown', 'touchstart', 'wheel'].forEach(function (t) { c.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
      v.container.appendChild(c);
    });
    v.container.appendChild(info);
    ['open', 'animation', 'resize'].forEach(function (t) { v.addHandler(t, readout); });
    v.addHandler('resize', fitNav);
    v.addHandler('tile-load-failed', function () { if (pass && !fresh(pass)) lock('old'); });
    v.container.addEventListener('mousemove', function (e) { var r = v.container.getBoundingClientRect(); mouse = new OpenSeadragon.Point(e.clientX - r.left, e.clientY - r.top); readout(); });
    v.container.addEventListener('mouseleave', function () { mouse = null; readout(); });
  }
  function open() {
    var f = field, M = FIELDS[f], has = blocks[f], src = new OpenSeadragon.TileSource({
      width: M.width, height: M.height, tileSize: 512, tileOverlap: 0, minLevel: 0, maxLevel: TOP,
      getTileUrl: function (l, x, y) { return API + '/t/' + f + '/' + (TOP - l) + '/' + x + '_' + y + '.jpg?k=' + pass.token; }
    });
    var exists = src.tileExists;
    src.tileExists = function (l, x, y) {   // skip empty sky around the mosaic
      var n = TOP - l, k = 8 >> n; return exists.call(this, l, x, y) && (n > 3 || !!has[Math.floor(x / k) + '_' + Math.floor(y / k)]);
    };
    fitNav(); v.open(src);
  }
  function mark() { tabs.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.field === field)); }); }
  tabs.forEach(function (b) { b.addEventListener('click', function () { if (b.dataset.field === field) return; field = b.dataset.field; mark(); if (v) { if (fresh(pass)) open(); else lock('old'); } }); });

  function readout() {
    if (!v || !v.world.getItemCount()) return;
    var M = FIELDS[field], vp = v.viewport, p = vp.viewportToImageCoordinates(mouse ? vp.pointFromPixel(mouse, true) : vp.getCenter(true));
    var a = (M.cx - p.x) * K, b = (M.cy - p.y) * K, d = M.dec * RAD, c = Math.cos(d) - b * Math.sin(d);
    var ra = M.ra + Math.atan2(a, c) / RAD, dec = Math.atan2(Math.sin(d) + b * Math.cos(d), Math.hypot(c, a)) / RAD;
    var s = vp.viewportToImageZoom(vp.getZoom(true)), want = 80 * PX / s, r = Math.pow(10, Math.floor(Math.log10(want)));
    var u = want >= 60 ? [1, 2, 5, 10, 20, 30, 60].map(function (n) { return n * 60; }).filter(function (n) { return n <= want; }).pop() : [1, 2, 5].map(function (n) { return n * r; }).filter(function (n) { return n <= want; }).pop();
    info.querySelector('.dz-coord').textContent = 'RA ' + ra.toFixed(5) + '°  Dec ' + dec.toFixed(5) + '°';
    var bar = info.querySelector('.dz-bar'); bar.textContent = u >= 60 ? u / 60 + '′' : +u.toFixed(2) + '″'; bar.style.width = u * s / PX + 'px';
  }

  function start() {
    if (v || !el.offsetParent) return;
    var p = null; try { p = JSON.parse(sessionStorage.getItem(KEY)); } catch (e) {}
    if (fresh(p)) unlock(p);
  }
  mark();
  new MutationObserver(start).observe(el.closest('section'), { attributes: true, attributeFilter: ['hidden'] });
  window.addEventListener('load', start);
})();
