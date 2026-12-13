// Deep-zoom viewer of Roman's Abell 3128 image, using the public NASA/STScI tiles (same tiles as the NASA release page).
(function () {
  var el = document.getElementById('dz-a3128'), v = null;
  if (!el) return;
  function start() {
    if (v || !window.OpenSeadragon || !el.offsetParent) return;
    v = OpenSeadragon({
      element: el, prefixUrl: 'https://cdn.jsdelivr.net/npm/openseadragon@4.1.1/build/openseadragon/images/',
      tileSources: { Image: { xmlns: 'http://schemas.microsoft.com/deepzoom/2008',
        Url: 'https://stsci-opo.org/STScI-01M8G3A09A2C9YBP30DJNDAQNK/manifest_files/', Format: 'jpg', Overlap: '1', TileSize: '256',
        Size: { Width: '31000', Height: '21000' } } },
      showNavigator: true, navigatorPosition: 'BOTTOM_RIGHT', drawer: 'canvas', crossOriginPolicy: false,
      gestureSettingsMouse: { scrollToZoom: true }, visibilityRatio: 1, minZoomImageRatio: 1, maxZoomPixelRatio: 2
    });
  }
  // the panel starts hidden: build the viewer once it is shown
  new MutationObserver(start).observe(el.closest('section'), { attributes: true, attributeFilter: ['hidden'] });
  window.addEventListener('load', start); window.addEventListener('hashchange', function () { setTimeout(start, 50); });
})();
