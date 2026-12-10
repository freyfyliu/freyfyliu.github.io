/* 0.0.9: floating poster viewer — drag the title bar to move, drag the corner to resize,
   scroll / drag to pan, buttons · ctrl+wheel · trackpad or two-finger pinch · double-click to zoom. */
(function () {
  var links = document.querySelectorAll('[data-poster]');
  if (!links.length) return;
  var mq = matchMedia('(max-width: 820px)');
  var t = function (en, zh) { return '<span class="en">' + en + '</span><span class="zh">' + zh + '</span>'; };

  var win = document.createElement('div');
  win.className = 'pv'; win.hidden = true;
  win.setAttribute('role', 'dialog'); win.setAttribute('aria-label', 'Poster viewer');
  win.innerHTML =
    '<div class="pv-bar"><span class="pv-title"></span><span class="pv-tools">' +
    '<button type="button" data-z="out" aria-label="Zoom out" title="Zoom out">−</button>' +
    '<button type="button" data-z="fit" class="pv-pct" title="Fit to window">100%</button>' +
    '<button type="button" data-z="in" aria-label="Zoom in" title="Zoom in">+</button>' +
    '<button type="button" class="pv-fs" aria-label="Full screen" title="Full screen"><svg viewBox=\"0 0 16 16\" width=\"14\" height=\"14\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.3\"><path class=\"i-max\" d=\"M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4\"/><path class=\"i-min\" d=\"M6 2v4H2M14 6h-4V2M10 14v-4h4M2 10h4v4\"/></svg></button>' +
    '<a class="pv-pdf" href="#" target="_blank" rel="noopener" title="Open or download the PDF">PDF</a>' +
    '<button type="button" class="pv-x" aria-label="Close" title="Close">×</button></span></div>' +
    '<div class="pv-body" tabindex="0"><div class="pv-stage"><img class="pv-img" alt="" draggable="false"></div>' +
    '<p class="pv-msg" hidden></p></div>' +
    '<div class="pv-grip" aria-hidden="true"></div>';
  document.body.appendChild(win);
  var bar = win.querySelector('.pv-bar'), body = win.querySelector('.pv-body'), stage = win.querySelector('.pv-stage'),
      img = win.querySelector('.pv-img'), pct = win.querySelector('.pv-pct'), grip = win.querySelector('.pv-grip'),
      fsb = win.querySelector('.pv-fs'), pdf = win.querySelector('.pv-pdf'), msg = win.querySelector('.pv-msg');

  var cur = null, natW = 1, natH = 1, w = 0, fitted = true, hiLoaded = false, opener = null;

  function vw() { return document.documentElement.clientWidth; }
  function vh() { return window.innerHeight; }
  function fitW() { var bw = body.clientWidth, bh = body.clientHeight; return Math.max(40, Math.min(bw, bh * natW / natH)); }
  function px(side) { return natW >= natH ? side : side * natW / natH; }   // pixel width of the -lo (1800) / -hi (4800) image
  function bounds() { var f = fitW(); return [f * 0.5, Math.max(f * 1.5, px(4800) * 1.25 / (window.devicePixelRatio || 1))]; }
  function off(iw, ih) { return [Math.max(0, (body.clientWidth - iw) / 2), Math.max(0, (body.clientHeight - ih) / 2)]; }

  // set image width, keeping the content point under (fx, fy) (body-client coords) fixed
  function setW(nw, fx, fy) {
    var b = bounds(); nw = Math.min(b[1], Math.max(b[0], nw));
    var oh = w * natH / natW, o0 = off(w, oh);
    if (fx == null) { fx = body.clientWidth / 2; fy = body.clientHeight / 2; }
    var u = w ? (body.scrollLeft + fx - o0[0]) / w : .5, v = w ? (body.scrollTop + fy - o0[1]) / oh : .5;
    w = nw; var h = w * natH / natW;
    img.style.width = w + 'px'; img.style.height = h + 'px';
    stage.style.width = Math.max(body.clientWidth, w) + 'px'; stage.style.height = Math.max(body.clientHeight, h) + 'px';
    var o1 = off(w, h);
    body.scrollLeft = u * w + o1[0] - fx; body.scrollTop = v * h + o1[1] - fy;
    fitted = Math.abs(w - fitW()) < 1;
    pct.textContent = Math.round(w / fitW() * 100) + '%';
    if (!hiLoaded && cur && w * (window.devicePixelRatio || 1) > px(1800) * 1.15) loadHi();
  }
  function fit() { setW(fitW()); body.scrollLeft = body.scrollTop = 0; fitted = true; }
  function loadHi() {
    hiLoaded = true; var src = cur.dataset.img + '-hi.webp', me = cur, pre = new Image();
    pre.onload = function () { if (cur === me) img.src = src; }; pre.src = src;
  }

  // ---------- placement ----------
  function place(a) {
    var W = vw(), H = vh(), barH = 34, ar = natW / natH, x, y, ww, hh;
    if (mq.matches) {
      ww = W - 16; hh = Math.min(ww / ar + barH, H * 0.78); x = 8;
      var r = a.getBoundingClientRect(); y = r.bottom + 8;
      if (y + hh > H - 8) y = Math.max(8, H - 8 - hh);
    } else {
      var side = document.querySelector('.presentations-page .side'), nav = side && side.querySelector('.parent-nav');
      var sr = side.getBoundingClientRect(), nr = nav ? nav.getBoundingClientRect() : sr;
      x = sr.left; ww = sr.width; y = Math.max(8, nr.bottom + 10);
      hh = Math.min(ww / ar + barH, H - y - 16);
      if (hh < 260) { y = Math.max(8, H - 16 - Math.min(ww / ar + barH, H - 24)); hh = Math.min(ww / ar + barH, H - y - 16); }
    }
    win.style.left = x + 'px'; win.style.top = y + 'px'; win.style.width = ww + 'px'; win.style.height = hh + 'px';
  }
  function clampWin() {
    var r = win.getBoundingClientRect(), W = vw(), H = vh();
    var x = Math.min(Math.max(r.left, 60 - r.width), W - 60), y = Math.min(Math.max(r.top, 0), H - 34);
    win.style.left = x + 'px'; win.style.top = y + 'px';
  }

  // ---------- open / close ----------
  function open(a) {
    var first = win.hidden;
    if (cur === a && !first) { body.focus({ preventScroll: true }); return; }
    cur = a; opener = a; hiLoaded = false;
    var ar = (a.dataset.ar || '1 / 1').split('/'); natW = +ar[0]; natH = +ar[1];
    var d = a.closest('details'), b = d && d.querySelector('.detail b');
    pdf.href = a.dataset.poster;
    msg.hidden = true; img.style.visibility = 'hidden';
    img.onload = function () { img.style.visibility = ''; };
    img.onerror = function () { msg.innerHTML = t('Could not load the preview. <a href="' + a.dataset.poster + '" target="_blank" rel="noopener">Open the PDF</a>.', '预览加载失败。<a href="' + a.dataset.poster + '" target="_blank" rel="noopener">打开 PDF</a>。'); msg.hidden = false; };
    img.src = a.dataset.img + '-lo.webp';
    img.alt = (b ? b.textContent : 'Poster') + ' (poster)';
    links.forEach(function (x) { x.classList.toggle('on', x === a); });
    win.hidden = false;
    if (first) place(a);
    w = 0; fit();
    body.focus({ preventScroll: true });
  }
  function close() {
    if (prev) setMax(false);
    win.hidden = true; cur = null; img.removeAttribute('src');
    links.forEach(function (x) { x.classList.remove('on'); });
    if (opener) { try { opener.focus({ preventScroll: true }); } catch (e) {} }
  }
  links.forEach(function (a) { a.addEventListener('click', function (ev) {
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button === 1) return; // let "open in new tab" through
    ev.preventDefault(); open(a);
  }); });
  win.querySelector('.pv-x').addEventListener('click', close);
  document.addEventListener('keydown', function (e) {
    if (win.hidden) return;
    if (e.key === 'Escape') close();
    else if ((e.key === '+' || e.key === '=') && !e.metaKey && !e.ctrlKey) setW(w * 1.25);
    else if (e.key === '-' && !e.metaKey && !e.ctrlKey) setW(w / 1.25);
    else if (e.key === '0' && !e.metaKey && !e.ctrlKey) fit();
  });
  document.addEventListener('pres-tab', function (e) { if (e.detail !== 'posters' && !win.hidden) close(); });

  // ---------- zoom controls ----------
  win.querySelectorAll('[data-z]').forEach(function (btn) { btn.addEventListener('click', function () {
    var z = btn.dataset.z; if (z === 'fit') fit(); else setW(z === 'in' ? w * 1.25 : w / 1.25);
  }); });
  body.addEventListener('wheel', function (e) {
    if (!e.ctrlKey) return; // plain wheel/two-finger swipe scrolls
    e.preventDefault(); var r = body.getBoundingClientRect();
    setW(w * Math.exp(-Math.max(-40, Math.min(40, e.deltaY * (e.deltaMode ? 16 : 1))) * 0.01), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  img.addEventListener('dblclick', function (e) {
    var r = body.getBoundingClientRect();
    if (fitted) setW(fitW() * 2.5, e.clientX - r.left, e.clientY - r.top); else fit();
  });
  // Safari trackpad pinch
  var gs = 0;
  body.addEventListener('gesturestart', function (e) { e.preventDefault(); gs = w; });
  body.addEventListener('gesturechange', function (e) { e.preventDefault(); var r = body.getBoundingClientRect(); setW(gs * e.scale, e.clientX - r.left, e.clientY - r.top); });
  body.addEventListener('gestureend', function (e) { e.preventDefault(); });

  // mouse: drag the image to pan
  var pan = null;
  body.addEventListener('pointerdown', function (e) {
    if (e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('a')) return;
    e.preventDefault(); body.focus({ preventScroll: true });
    pan = { x: e.clientX, y: e.clientY, l: body.scrollLeft, t: body.scrollTop }; body.setPointerCapture(e.pointerId); body.classList.add('panning');
  });
  body.addEventListener('pointermove', function (e) { if (!pan) return; body.scrollLeft = pan.l - (e.clientX - pan.x); body.scrollTop = pan.t - (e.clientY - pan.y); });
  function endPan() { pan = null; body.classList.remove('panning'); }
  body.addEventListener('pointerup', endPan); body.addEventListener('pointercancel', endPan);

  // touch: two-finger pinch (one finger scrolls natively)
  var pinch = null;
  function tdist(ts) { return Math.hypot(ts[0].clientX - ts[1].clientX, ts[0].clientY - ts[1].clientY); }
  body.addEventListener('touchstart', function (e) {
    if (e.touches.length === 2) { pinch = { d: tdist(e.touches), w: w }; }
  }, { passive: true });
  body.addEventListener('touchmove', function (e) {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault(); var r = body.getBoundingClientRect(),
        cx = (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, cy = (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top;
    setW(pinch.w * tdist(e.touches) / pinch.d, cx, cy);
  }, { passive: false });
  body.addEventListener('touchend', function (e) { if (e.touches.length < 2) pinch = null; });

  // ---------- move & resize the window ----------
  function dragger(el, onMove) {
    var s = null;
    el.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || e.target.closest('button, a')) return;
      if (prev) { prev = null; win.classList.remove('max'); fsb.title = 'Full screen'; fsb.setAttribute('aria-label', 'Full screen'); }
      var r = win.getBoundingClientRect();
      s = { x: e.clientX, y: e.clientY, l: r.left, t: r.top, w: r.width, h: r.height };
      el.setPointerCapture(e.pointerId); win.classList.add('moving'); e.preventDefault();
    });
    el.addEventListener('pointermove', function (e) { if (s) onMove(s, e.clientX - s.x, e.clientY - s.y); });
    function end() { if (!s) return; s = null; win.classList.remove('moving'); clampWin(); }
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }
  dragger(bar, function (s, dx, dy) { win.style.left = (s.l + dx) + 'px'; win.style.top = (s.t + dy) + 'px'; });
  dragger(grip, function (s, dx, dy) {
    var wasFit = fitted, ow = w;
    win.style.width = Math.max(220, Math.min(vw() - s.l - 2, s.w + dx)) + 'px';
    win.style.height = Math.max(160, Math.min(vh() - s.t - 2, s.h + dy)) + 'px';
    if (wasFit) fit(); else setW(ow, 0, 0);
  });
  // full screen inside the page (fills the browser window) / back to the small window
  var prev = null;
  function setMax(on) {
    if (on === !!prev) return;
    if (on) { prev = [win.style.left, win.style.top, win.style.width, win.style.height];
      win.style.left = win.style.top = '0px'; win.style.width = vw() + 'px'; win.style.height = vh() + 'px'; }
    else { win.style.left = prev[0]; win.style.top = prev[1]; win.style.width = prev[2]; win.style.height = prev[3]; prev = null; }
    win.classList.toggle('max', on);
    var l = on ? 'Exit full screen' : 'Full screen'; fsb.title = l; fsb.setAttribute('aria-label', l);
    if (fitted) fit(); else setW(w);
  }
  fsb.addEventListener('click', function () { setMax(!prev); });
  bar.addEventListener('dblclick', function (e) { if (!e.target.closest('button, a')) setMax(!prev); });
  window.addEventListener('resize', function () {
    if (win.hidden) return;
    if (prev) { win.style.width = vw() + 'px'; win.style.height = vh() + 'px'; if (fitted) fit(); else setW(w); return; }
    var r = win.getBoundingClientRect();
    if (r.width > vw() - 8) win.style.width = (vw() - 16) + 'px';
    if (r.height > vh() - 8) win.style.height = (vh() - 16) + 'px';
    clampWin(); if (fitted) fit(); else setW(w);
  });
})();
