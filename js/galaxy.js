/* Home-page galaxy: picks one of four drawings at random on each visit and
   animates it with WebGL (A + B + D, chosen by Frey 2026-12-07): the original swirl ripple and
   breathing (D), a gentle differential twist (A) and a dark density-wave crest drifting
   outwards along the arms (B). The drawing as a whole never rotates.
   Falls back to a still image when WebGL or motion is unavailable. */
(function () {
  var box = document.querySelector('.home-galaxy');
  if (!box) return;
  var ids = [7, 11], last = null;   // Frey 2026-12-07: alternate between these two
  try { last = sessionStorage.getItem('fy-galaxy'); } catch (e) {}
  var pool = ids.filter(function (n) { return String(n) !== last; });
  var pick = pool[Math.floor(Math.random() * pool.length)];
  try { sessionStorage.setItem('fy-galaxy', String(pick)); } catch (e) {}

  var s = document.createElement('script');
  s.src = 'assets/galaxies/galaxy' + pick + '.js';
  s.onload = function () { if (window.GALAXY) start(window.GALAXY); };
  document.head.appendChild(s);

  function fit(G) {
    // fit inside 62vw x 86vh (preserving aspect), then scale to 0.93x; never let the top be cut off
    var vw = window.innerWidth, vh = window.innerHeight;
    var mobile = vw <= 820;
    var maxW = mobile ? vw * 0.96 : vw * 0.62, maxH = mobile ? vh * 0.5 : vh * 0.86;
    var ar = G.w / G.h, w = maxW, h = w / ar;
    if (h > maxH) { h = maxH; w = h * ar; }
    w *= 0.93; h *= 0.93;   // 0.93x of the fitted size
    box.style.width = Math.round(w) + 'px'; box.style.height = Math.round(h) + 'px';
    // shift right by 10% of the free width (page width minus galaxy width)
    box.style.left = mobile ? '' : Math.round(vw * 0.015 + 0.10 * (vw - w)) + 'px';
    // let the lower part of the galaxy sink a little behind the telescopes
    var pano = document.querySelector('.home .pano'), home = document.querySelector('.home');
    if (!mobile && pano && home) {
      var pr = pano.getBoundingClientRect(), hr = home.getBoundingClientRect();
      var top = (pr.top - hr.top) + pr.height * 0.42 - h;
      box.style.top = Math.max(12, top) + 'px';
    } else { box.style.top = ''; }
    return [w, h];
  }

  function start(G) {
    var img = new Image();
    img.onload = function () {
      fit(G);
      var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduce || !webgl(G, img)) { img.alt = ''; box.appendChild(img); }
      box.classList.add('ready');
    };
    img.src = G.src;
    window.addEventListener('resize', function () { fit(G); });
  }

  function webgl(G, img) {
    var c = document.createElement('canvas');
    var gl = c.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl) return false;
    var vs = 'attribute vec2 p;varying vec2 uv;void main(){uv=p*0.5+0.5;uv.y=1.0-uv.y;gl_Position=vec4(p,0.0,1.0);}';
    var fs = [
      'precision highp float;',
      'varying vec2 uv;uniform sampler2D tex;uniform float t;uniform vec2 c;uniform float ar;uniform float q;uniform float pa;uniform float hd;',
      'void main(){',
      '  vec2 d=uv-c; d.x*=ar;',                                   // to square pixels
      '  float cp=cos(-pa), sp=sin(-pa);',
      '  vec2 e=vec2(d.x*cp-d.y*sp, d.x*sp+d.y*cp);',             // align major axis with x
      '  e.y/=q;',                                                  // de-project the inclined disk
      '  float r=length(e), th=atan(e.y,e.x);',
      '  float env=smoothstep(0.0,0.08,r)*(1.0-smoothstep(0.55,0.9,r));',
      // (D) the original swirl wave: a small angular ripple travelling outwards + gentle breathing of the arms
      '  float wave=sin(6.2831*(r*1.6 - t/16.0)) + 0.5*sin(6.2831*(r*3.1 - t/11.0) + 2.0*th);',
      '  th += 0.045*env*wave;',
      '  r  *= 1.0 + 0.012*env*sin(2.0*th - t/7.0);',
      // (A) differential twist: the inner disk turns a little more than the rim, then eases back
      '  float twist=smoothstep(0.0,0.10,r)*exp(-pow(r/0.30,2.0))*1.6;',
      '  th += 0.085*twist*sin(6.2831*t/18.0);',
      // (B) density wave: a dark crest drifting outwards along the arms.
      '  float band=pow(0.5+0.5*sin(6.2831*(r*3.0 - t/7.0) + 2.0*hd*th), 3.0);',   // narrow crest, one passes every 7 s
      '  e=vec2(cos(th),sin(th))*r; e.y*=q;',
      '  d=vec2(e.x*cp+e.y*sp, -e.x*sp+e.y*cp); d.x/=ar;',
      '  vec2 s=c+d;',
      '  vec4 col=texture2D(tex,s);',
      '  col.rgb *= 1.0 - 0.75*env*band;',                            // strokes darken where the crest passes (white stays white)
      '  col.a *= 1.0 - 0.4*env*(1.0-band);',                       // and lighten a little in between
      '  if(s.x<0.0||s.y<0.0||s.x>1.0||s.y>1.0) col=vec4(0.0);',
      '  gl_FragColor=vec4(col.rgb*col.a,col.a);',   // premultiplied output: transparent areas stay truly transparent on iOS Safari
      '}'].join('\n');
    function sh(type, src) { var o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); return gl.getShaderParameter(o, gl.COMPILE_STATUS) ? o : null; }
    var v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs);
    if (!v || !f) return false;
    var pr = gl.createProgram(); gl.attachShader(pr, v); gl.attachShader(pr, f); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
    gl.useProgram(pr);
    var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    var tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx);
    gl.clearColor(0, 0, 0, 0);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); } catch (e) { return false; }
    if (gl.getError() !== gl.NO_ERROR) return false;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    var U = {};
    ['t', 'c', 'ar', 'q', 'pa', 'hd'].forEach(function (k) { U[k] = gl.getUniformLocation(pr, k); });
    gl.uniform2f(U.c, G.cx, G.cy); gl.uniform1f(U.ar, G.w / G.h); gl.uniform1f(U.q, G.q); gl.uniform1f(U.pa, G.pa);
    gl.uniform1f(U.hd, pick === 7 ? -1.0 : 1.0);   // galaxy7: density wave mirrored (winds and turns the other way, anticlockwise)
    box.appendChild(c);
    function size() {
      var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      var w = Math.round(box.clientWidth * dpr), h = Math.round(box.clientHeight * dpr);
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; gl.viewport(0, 0, w, h); }
    }
    var t0 = performance.now(), visible = true;
    document.addEventListener('visibilitychange', function () { visible = !document.hidden; if (visible) requestAnimationFrame(frame); });
    function frame(now) {
      if (!visible) return;
      size();
      gl.uniform1f(U.t, (now - t0) / 1000);
      gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    return true;
  }
})();
