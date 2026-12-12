/* Virtual Observatory page. Data: data/vo.json (refreshed by a GitHub Action every 6 h) and data/deadlines.json (edited by hand). */
(function () {
var F = [["COSMOS",150.119,2.206,0.75],["UDS",34.45,-5.2,0.45],["GOODS-S",53.12,-27.81,0.14],["GOODS-N",189.23,62.24,0.14],["CEERS",214.87,52.88,0.15],["NEP",269.73,66.02,1.2],["SEP",90.0,-66.56,1.0],["Abell 370",39.97,-1.58,0.1],["Abell 2744",3.59,-30.40,0.1]];
var PV = {VLA: {name: "VLA THISTLE", c: [39.973, -1.578], R: 0.114, beam: 1/60}, ALMA: {name: "ALMA COSMOS 1mm", c: [150.125, 2.335], R: 0.228}};
var D = null, DL = [], O = [];
var view = "past", on = {JWST: 1, ALMA: 1, VLA: 1}, prog = "VLA", sel = null;
var r = Math.PI / 180, $ = function (s) { return document.querySelector(s); };
var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
var bi = function (en, zh) { return '<span class="en">' + en + '</span><span class="zh">' + zh + '</span>'; };
var MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
var pad = function (n) { return (n < 10 ? "0" : "") + n; };
function date(s, time) { var m = +s.slice(5,7), d = +s.slice(8,10), t = time ? " " + s.slice(11,16) : "";
  return bi(pad(d) + " " + MON[m-1] + t, m + " 月 " + d + " 日" + t); }

/* symbols: ALMA dot, JWST square, VLA triangle */
function sym(t, x, y, k) { k = k || 1; x = +x; y = +y; var st = ' fill="var(--ink)"';
  if (t === "ALMA") return '<circle cx="' + x + '" cy="' + y + '" r="' + (3*k) + '"' + st + '/>';
  if (t === "JWST") { var a = 2.7*k; return '<rect x="' + (x-a).toFixed(1) + '" y="' + (y-a).toFixed(1) + '" width="' + (2*a).toFixed(1) + '" height="' + (2*a).toFixed(1) + '"' + st + '/>'; }
  var p = [], R = 4.4*k; for (var i = 0; i < 3; i++) { var b = i*2*Math.PI/3 - Math.PI/2; p.push((x + R*Math.cos(b)).toFixed(1) + "," + (y + R*Math.sin(b)).toFixed(1)); }
  return '<polygon points="' + p.join(" ") + '"' + st + '/>'; }

/* ---- deadline boards ---- */
function drawDL() { if (!DL.length) return; var now = Date.now();
  var L = DL.map(function (d) { var t = Date.parse(d.time), est = d.est, c = d.cycle, cz = d.cycle_zh || d.cycle;
    while (t < now) { var x = new Date(t); x.setUTCMonth(x.getUTCMonth() + (d.every || 12)); t = x.getTime(); est = 1; c = cz = ""; }
    return {n: d.name, c: c, cz: cz, t: t, est: est, tz: d.tz || 0}; }).sort(function (a, b) { return a.t - b.t; });
  $("#dl").innerHTML = L.map(function (d) { var ms = d.t - now, num;
    if (d.est) num = '<span class="bn">' + (ms/2629800000).toFixed(1) + '</span><span class="bu">' + bi("months", "个月") + '</span>';
    else { var Dd = Math.floor(ms/864e5), H = Math.floor(ms/36e5)%24, M = Math.floor(ms/6e4)%60;
      num = '<span class="bn">' + Dd + '</span><span class="bu">' + bi("d","天") + '</span><span class="bn">' + pad(H) + '</span><span class="bu">' + bi("h","时") + '</span><span class="bn">' + pad(M) + '</span><span class="bu">' + bi("m","分") + '</span>'; }
    var dt = new Date(d.t + d.tz*36e5), ds = pad(dt.getUTCDate()) + " " + MON[dt.getUTCMonth()] + " " + dt.getUTCFullYear();
    return '<li class="board' + (d.est ? " est" : "") + '"><span class="bt">' + esc(d.n) + (d.c ? ' <span class="bc">' + bi(esc(d.c), esc(d.cz)) + '</span>' : "") + '</span><span class="bnum">' + (d.est ? "≈ " : "") + num + '</span><span class="bd">' + (d.est ? bi("estimated · ", "预计 · ") : "") + ds + '</span></li>'; }).join(""); }

/* ---- all-sky map (Hammer, RA to the left) ---- */
function proj(ra, dec) { var l = -(ra - 180); l = ((l + 180) % 360 + 360) % 360 - 180; var la = l*r, p = dec*r, d = Math.sqrt(1 + Math.cos(p)*Math.cos(la/2));
  return [500 + 480*Math.cos(p)*Math.sin(la/2)/d, 260 - 240*Math.sin(p)/d]; }
function line(pts) { var s = "", prev = null; pts.forEach(function (pt) { var q = proj(pt[0], pt[1]); s += (prev && Math.abs(q[0]-prev[0]) < 200 ? "L" : "M") + q[0].toFixed(1) + "," + q[1].toFixed(1); prev = q; }); return s; }
function gal(l) { var a = 192.85948*r, d = 27.12825*r, ln = 122.93192*r, x = ln - l*r; return [((a + Math.atan2(Math.sin(x), -Math.sin(d)*Math.cos(x)))/r + 360) % 360, Math.asin(Math.cos(d)*Math.cos(x))/r]; }
function ecl(l) { var e = 23.4393*r; l *= r; return [(Math.atan2(Math.sin(l)*Math.cos(e), Math.cos(l))/r + 360) % 360, Math.asin(Math.sin(e)*Math.sin(l))/r]; }
var BASE = (function () { var s = "", i, a, d, p, edge = [];
  for (d = -90; d <= 90; d += 2) edge.push([359.999, d]); for (d = 90; d >= -90; d -= 2) edge.push([0.001, d]);
  s += '<path d="' + line(edge) + 'Z" fill="none" stroke="var(--ink)" stroke-width=".8"/>';
  for (d = -60; d <= 60; d += 30) { p = []; for (a = 0.001; a < 360; a += 3) p.push([a, d]); p.push([359.999, d]); s += '<path d="' + line(p) + '" fill="none" stroke="var(--rule)" stroke-width=".5"/>'; }
  for (a = 30; a < 360; a += 30) { p = []; for (d = -90; d <= 90; d += 3) p.push([a, d]); s += '<path d="' + line(p) + '" fill="none" stroke="var(--rule)" stroke-width=".5"/>';
    var q = proj(a, 0); s += '<text x="' + (q[0]+3) + '" y="' + (q[1]+14) + '" font-size="12" fill="var(--grey)">' + a/15 + 'h</text>'; }
  var g = []; for (i = 0; i <= 360; i += 2) g.push(gal(i)); g.sort(function (x, y) { return x[0] - y[0]; });
  s += '<path d="' + line(g) + '" fill="none" stroke="var(--grey)" stroke-width=".8" stroke-dasharray="1 3" stroke-linecap="round"/>';
  var e = []; for (i = 0; i <= 360; i += 2) e.push(ecl(i)); e.sort(function (x, y) { return x[0] - y[0]; });
  return s + '<path d="' + line(e) + '" fill="none" stroke="var(--grey)" stroke-width=".6" stroke-dasharray="5 4"/>'; })();
var vis = function () { return O.filter(function (o) { return on[o[0]]; }); };

function drawSky() { var s = BASE;
  F.forEach(function (f) { var q = proj(f[1], f[2]), rad = Math.max(5, f[3]*4);
    s += '<g class="f" data-f="' + esc(f[0]) + '"><circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="' + rad + '" fill="none" stroke="var(--ink)" stroke-width="' + (sel === f[0] ? 1.4 : .7) + '" stroke-dasharray="2 2"/><circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="18" fill="transparent"/><text x="' + (q[0]+rad+4).toFixed(1) + '" y="' + (q[1]+4).toFixed(1) + '" font-size="15" font-style="italic" fill="var(--ink)">' + esc(f[0]) + '</text></g>'; });
  vis().forEach(function (o) { if (o[3] == null) return; var q = proj(o[3], o[4]); s += '<g><title>' + esc(o[0] + " " + o[1] + " · " + o[2]) + '</title>' + sym(o[0], q[0], q[1]) + '</g>'; });
  $("#sky").setAttribute("viewBox", "0 0 1000 520"); $("#sky").innerHTML = s;
  Array.prototype.forEach.call(document.querySelectorAll("#sky .f"), function (n) { n.addEventListener("click", function () { sel = sel === n.dataset.f ? null : n.dataset.f; render(); }); }); }

function local(c, R, W, H) { var k = (W/2)/R, cd = Math.cos(c[1]*r); return function (ra, dec) { var dx = ra - c[0]; if (dx > 180) dx -= 360; if (dx < -180) dx += 360; return [W/2 - dx*cd*k, H/2 - (dec - c[1])*k, k]; }; }
function scale(k, H, deg, lab) { return '<line x1="16" y1="' + (H-16) + '" x2="' + (16 + deg*k).toFixed(1) + '" y2="' + (H-16) + '" stroke="var(--ink)" stroke-width=".8"/><text x="16" y="' + (H-22) + '" font-size="12" fill="var(--grey)">' + lab + '</text>'; }

function drawZoom() { var el = $("#zoom"); if (!sel || view !== "past") { el.hidden = true; el.innerHTML = ""; return; }
  var f = F.filter(function (x) { return x[0] === sel; })[0], R = Math.max(f[3]*2.2, .6), g = local([f[1], f[2]], R, 600, 260);
  var near = vis().filter(function (o) { if (o[3] == null) return false; var q = g(o[3], o[4]); return q[0] > 0 && q[0] < 600 && q[1] > 0 && q[1] < 260; });
  var c = g(f[1], f[2]), s = '<rect x=".5" y=".5" width="599" height="259" fill="none" stroke="var(--rule)"/><circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + (f[3]*c[2]).toFixed(1) + '" fill="none" stroke="var(--ink)" stroke-width=".8" stroke-dasharray="3 3"/>';
  near.forEach(function (o) { var q = g(o[3], o[4]); s += sym(o[0], q[0], q[1], 1.3) + '<text x="' + (q[0]+9).toFixed(1) + '" y="' + (q[1]+4).toFixed(1) + '" font-size="13" fill="var(--ink)">' + esc(o[1]) + '</text>'; });
  el.hidden = false;
  el.innerHTML = '<div class="zh-head"><i>' + esc(sel) + '</i><button type="button" id="zx">' + bi("close", "关闭") + '</button></div><svg viewBox="0 0 600 260">' + s + scale(c[2], 260, .5, "0.5°") + '</svg>';
  $("#zx").addEventListener("click", function () { sel = null; render(); }); }

function drawList() { var rows = vis().slice().sort(function (a, b) { return a[5] < b[5] ? 1 : -1; });
  $("#list").innerHTML = rows.map(function (o) { return '<li><span class="wn-date">' + date(o[5], true) + '</span><span><span class="tel">' + o[0] + '</span> <span class="pid">' + esc((o[0] === "JWST" ? "PID " : "") + o[1]) + '</span> · ' + esc(o[2]) + '</span></li>'; }).join(""); }

/* ---- my programmes ---- */
function progData() {
  if (prog === "VLA") { var L = D.vla_lp, by = {}, h = 0;
    L.ebs.forEach(function (e) { var k = e[0]; (by[k] = by[k] || {sb: k, p: e[2] || "", n: 0, d0: e[1], d1: e[1]}); by[k].n++; by[k].d1 = e[1]; h += e[3]; });
    var cum = 0; return {tot: L.tot, code: L.code, neb: L.ebs.length, h: h, est: false,
      sbs: Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return a.p < b.p ? -1 : a.p > b.p ? 1 : a.d0 < b.d0 ? -1 : 1; }),
      hist: L.ebs.map(function (e) { cum += e[3]; return [e[1], cum]; })}; }
  var A = D.alma_lp, pts = [], n = 0;
  A.sbs.forEach(function (s) { n += s.n; var t0 = Date.parse(s.d0), t1 = Date.parse(s.d1);
    for (var i = 0; i < s.n; i++) pts.push(s.n > 1 ? t0 + (t1 - t0)*i/(s.n - 1) : t0); });   /* EBs spread evenly between first and latest date */
  pts.sort(); var cum = [];
  pts.forEach(function (t, i) { cum.push([new Date(t).toISOString().slice(0,10), (i + 1)*A.per]); });
  return {tot: A.tot, code: A.code, neb: n, h: n*A.per, est: true,
    sbs: A.sbs.map(function (s) { return {sb: s.sb, p: s.sb.replace(/_06_TM1$/,"").replace("Mosaic_","").replace("_"," "), n: s.n, d0: s.d0, d1: s.d1, qa: s.qa}; }), hist: cum}; }

function drawProg() { var p = PV[prog], d = progData(), W = 1000, H = 520, g = local(p.c, p.R, W, H), s = '<rect x=".5" y=".5" width="999" height="519" fill="none" stroke="var(--rule)"/>';
  if (prog === "VLA") { var cnt = {}, P = D.vla_lp.pointings; D.vla_lp.ebs.forEach(function (e) { cnt[e[2]] = (cnt[e[2]] || 0) + 1; });
    var mx = Math.max.apply(null, Object.keys(cnt).map(function (k) { return cnt[k]; }).concat([1]));
    Object.keys(P).sort().forEach(function (k) { var q = g(P[k][0], P[k][1]), rr = p.beam*q[2], n = cnt[k] || 0;
      s += '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="' + rr.toFixed(1) + '" fill="var(--ink)" fill-opacity="' + (n/mx*.28).toFixed(3) + '" stroke="var(--ink)" stroke-width=".8"/><text x="' + q[0].toFixed(1) + '" y="' + (q[1]+5).toFixed(1) + '" font-size="16" font-style="italic" text-anchor="middle" fill="var(--ink)">' + esc(k) + ' · ' + n + '</text>'; });
  } else { var sbs = D.alma_lp.sbs.filter(function (x) { return x.poly; });
    sbs.slice().sort(function (a, b) { return a.n - b.n; }).forEach(function (a) { var pts = a.poly.map(function (v) { var q = g(v[0], v[1]); return q[0].toFixed(1) + "," + q[1].toFixed(1); });
      s += '<polygon points="' + pts.join(" ") + '" fill="var(--ink)" fill-opacity="' + (.04 + Math.min(a.n, 20)/20*.3).toFixed(3) + '" stroke="var(--ink)" stroke-width=".7"/>'; });
    var lab = {}; sbs.forEach(function (a) { var k = a.sb.replace(/^Mosaic_(\d+).*/, "$1"); (lab[k] = lab[k] || {n: 0, e: null}); lab[k].n += a.n;
      var e = a.poly.reduce(function (m, v) { return v[0] < m[0] ? v : m; }); if (!lab[k].e || e[1] > lab[k].e[1]) lab[k].e = e; });
    Object.keys(lab).forEach(function (k) { var q = g(lab[k].e[0], lab[k].e[1]); s += '<text x="' + (q[0]+10).toFixed(1) + '" y="' + (q[1]+5).toFixed(1) + '" font-size="15" font-style="italic" fill="var(--ink)">' + esc(k) + ' · ' + lab[k].n + '</text>'; }); }
  s += scale(g(0, 0)[2], H, 1/60, "1′");
  $("#sky").setAttribute("viewBox", "0 0 " + W + " " + H); $("#sky").innerHTML = s;
  var pct = d.h/d.tot*100, ap = d.est ? "≈" : "";
  $("#pp").innerHTML = '<div class="pp-top"><span class="pp-pct">' + ap + pct.toFixed(0) + '<small>%</small></span><span class="pp-meta">' + esc(p.name) + ' · ' + esc(d.code) + '<br>' + bi(d.neb + " executions · " + ap + d.h.toFixed(0) + " / " + d.tot + " h", d.neb + " 次执行 · " + (d.est ? "约 " : "") + d.h.toFixed(0) + " / " + d.tot + " 小时") + '</span></div><span class="pbar"><b style="width:' + Math.min(pct, 100).toFixed(1) + '%"></b></span>' + histSVG(d) +
    '<table class="sbt"><thead><tr><th>SB</th><th>' + bi(prog === "VLA" ? "Pointing" : "Mosaic", prog === "VLA" ? "指向" : "Mosaic") + '</th><th>' + bi("Runs", "次数") + '</th><th>' + bi("First", "首次") + '</th><th>' + bi("Latest", "最近") + '</th></tr></thead><tbody>' +
    d.sbs.map(function (x) { return '<tr><td>' + esc(x.sb) + (x.qa ? ' <span class="pid">QA2 ✓</span>' : "") + '</td><td>' + esc(x.p) + '</td><td>' + x.n + '</td><td>' + date(x.d0) + '</td><td>' + date(x.d1) + '</td></tr>'; }).join("") + '</tbody></table>' +
    (d.est ? '<p class="pp-note">' + bi("Executions estimated from on-source time in the ALMA archive.", "执行次数由 ALMA 档案中的积分时间推算。") + '</p>' : ""); }

function histSVG(d) { if (!d.hist.length) return "";
  var t0 = Date.parse(d.hist[0][0]) - 864e5, t1 = Date.parse(D.updated), W = 600, H = 120, top = d.hist[d.hist.length-1][1];
  var X = function (t) { return 30 + (t - t0)/(t1 - t0)*(W - 40); }, Y = function (v) { return H - 20 - v/top*(H - 40); };
  var path = "M" + X(t0).toFixed(1) + "," + Y(0); d.hist.forEach(function (h) { path += "H" + X(Date.parse(h[0])).toFixed(1) + "V" + Y(h[1]).toFixed(1); }); path += "H" + X(t1).toFixed(1);
  var lab = function (t, a) { var x = new Date(t); return '<text x="' + X(t).toFixed(1) + '" y="' + (H-4) + '" font-size="12" fill="var(--grey)" text-anchor="' + a + '">' + pad(x.getUTCDate()) + " " + MON[x.getUTCMonth()] + '</text>'; };
  return '<svg class="hist" viewBox="0 0 ' + W + ' ' + H + '"><line x1="30" y1="' + (H-20) + '" x2="' + (W-10) + '" y2="' + (H-20) + '" stroke="var(--rule)"/><path d="' + path + '" fill="none" stroke="var(--ink)" stroke-width="1.2"/>' +
    '<text x="' + (X(t1)-4).toFixed(1) + '" y="' + (Y(top)-6).toFixed(1) + '" font-size="13" text-anchor="end" fill="var(--ink)">' + (d.est ? "≈" : "") + top.toFixed(0) + ' h</text>' + lab(Date.parse(d.hist[0][0]), "start") + lab(t1, "end") + '</svg>'; }

function drawTabs() {
  var items = view === "past" ? [["JWST","JWST"],["ALMA","ALMA"],["VLA","VLA"]] : [["VLA","VLA THISTLE"],["ALMA","ALMA COSMOS 1mm"]];
  $("#sub").innerHTML = items.map(function (k, i) { var pr = view === "past" ? !!on[k[0]] : prog === k[0];
    return (i ? '<span class="bar">·</span>' : "") + '<button type="button" aria-pressed="' + pr + '" data-k="' + k[0] + '">' + (view === "past" ? '<svg viewBox="-6 -6 12 12">' + sym(k[0], 0, 0, .9) + '</svg>' : "") + k[1] + '</button>'; }).join("");
  Array.prototype.forEach.call(document.querySelectorAll("#sub button"), function (b) { b.addEventListener("click", function () { if (view === "past") on[b.dataset.k] = !on[b.dataset.k]; else prog = b.dataset.k; render(); }); });
  $("#v-past").setAttribute("aria-pressed", view === "past"); $("#v-prog").setAttribute("aria-pressed", view === "prog"); }

function render() { if (!D) return; drawTabs(); var past = view === "past";
  $("#list").hidden = !past; $("#pp").hidden = past; $(".vo-meta").hidden = !past;
  if (past) { drawSky(); drawList(); } else drawProg(); drawZoom(); }

function load() {
  return Promise.all([fetch("data/vo.json?" + Date.now()).then(function (x) { return x.json(); }), fetch("data/deadlines.json?" + Date.now()).then(function (x) { return x.json(); })])
    .then(function (a) { D = a[0]; DL = a[1].deadlines || [];
      O = [].concat(D.jwst || [], D.alma || [], D.vla || []);
      $("#upd").innerHTML = bi("Updated ", "更新于 ") + date(D.updated.replace("T", " ").replace("Z", ""), true) + " UTC";
      drawDL(); render(); })
    .catch(function () { $("#upd").innerHTML = bi("Data could not be loaded.", "数据加载失败。"); }); }

$("#v-past").addEventListener("click", function () { view = "past"; render(); });
$("#v-prog").addEventListener("click", function () { view = "prog"; sel = null; render(); });
$("#refresh").addEventListener("click", function () { var hs = [], now = Date.now(); try { hs = JSON.parse(localStorage.getItem("vo-r") || "[]"); } catch (e) {}
  hs = hs.filter(function (t) { return now - t < 60000; }); if (hs.length >= 30) { $("#rl").innerHTML = " · " + bi("please wait a minute", "请稍后再试"); return; }
  hs.push(now); try { localStorage.setItem("vo-r", JSON.stringify(hs)); } catch (e) {} $("#rl").textContent = ""; load(); });
load(); setInterval(drawDL, 30000);
})();
