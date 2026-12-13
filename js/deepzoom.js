// Deep-zoom viewer of Roman's Abell 3128 image, laid out like the viewer on NASA's release page
// (NASA's own viewer cannot be framed on other sites, so this rebuilds it on the same NASA/STScI image tiles).
(function () {
  var el = document.getElementById('dz-a3128'), v = null;
  if (!el) return;
  var ICON = {
    reset: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg>',
    plus: '<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    minus: '<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14"/></svg>',
    rotate: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10a8 8 0 0 1 14-4l2 2"/><path d="M20 3v5h-5"/><rect x="6" y="12" width="9" height="8" rx="1"/></svg>',
    flip: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M9 7 4 17h5z"/><path d="M15 7l5 10h-5z" fill="currentColor"/></svg>',
    full: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg>'
  };
  function btn(cls, label, svg, fn) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'dz-btn ' + cls; b.title = label; b.setAttribute('aria-label', label); b.innerHTML = svg;
    b.addEventListener('click', function (e) { e.stopPropagation(); fn(); }); return b;
  }
  function navW() { return Math.max(70, Math.round(el.offsetWidth * 0.3)); }
  function fitNav() { if (v && v.navigator) { var w = navW(); v.navigator.setWidth(w); v.navigator.setHeight(Math.round(w * 21 / 31)); } }
  window.addEventListener('resize', fitNav);
  function start() {
    if (v || !window.OpenSeadragon || !el.offsetParent) return;
    v = OpenSeadragon({
      element: el, showNavigationControl: false,
      tileSources: { Image: { xmlns: 'http://schemas.microsoft.com/deepzoom/2008',
        Url: 'https://stsci-opo.org/STScI-01M8G3A09A2C9YBP30DJNDAQNK/manifest_files/', Format: 'jpg', Overlap: '1', TileSize: '256',
        Size: { Width: '31000', Height: '21000' } } },
      showNavigator: true, navigatorPosition: 'BOTTOM_RIGHT', navigatorWidth: navW(), navigatorHeight: Math.round(navW() * 21 / 31), navigatorAutoFade: false,
      navigatorBorderColor: '#fff', navigatorDisplayRegionColor: '#fff', navigatorBackground: '#000', navigatorOpacity: 1,
      drawer: 'canvas', navigatorRotate: true, crossOriginPolicy: false, animationTime: 0.6,
      gestureSettingsMouse: { scrollToZoom: true, clickToZoom: false, dblClickToZoom: true },
      visibilityRatio: 1, minZoomImageRatio: 1, maxZoomPixelRatio: 2
    });
    var stack = document.createElement('div'); stack.className = 'dz-stack';
    stack.appendChild(btn('dz-reset', 'Reset view', ICON.reset, function () { v.viewport.setRotation(0); v.viewport.setFlip(false); v.viewport.goHome(); }));
    stack.appendChild(btn('dz-in', 'Zoom in', ICON.plus, function () { v.viewport.zoomBy(1.6); v.viewport.applyConstraints(); }));
    stack.appendChild(btn('dz-out', 'Zoom out', ICON.minus, function () { v.viewport.zoomBy(1 / 1.6); v.viewport.applyConstraints(); }));
    stack.appendChild(btn('dz-rot', 'Rotate 90°', ICON.rotate, function () { v.viewport.setRotation((v.viewport.getRotation() + 90) % 360); }));
    stack.appendChild(btn('dz-flip', 'Mirror left–right', ICON.flip, function () { v.viewport.toggleFlip(); }));
    var full = btn('dz-full', 'Full screen', ICON.full, function () { v.setFullScreen(!v.isFullPage()); });
    v.addHandler('full-screen', function () { setTimeout(fitNav, 150); }); v.addHandler('full-page', function () { setTimeout(fitNav, 150); }); v.addHandler('resize', fitNav);
    [stack, full].forEach(function (c) {
      ['pointerdown', 'mousedown', 'touchstart', 'wheel'].forEach(function (t) { c.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
      v.container.appendChild(c);
    });
  }
  new MutationObserver(start).observe(el.closest('section'), { attributes: true, attributeFilter: ['hidden'] });
  window.addEventListener('load', start); window.addEventListener('hashchange', function () { setTimeout(start, 50); });
})();
