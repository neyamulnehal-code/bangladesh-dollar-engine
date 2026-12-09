(function () {
"use strict";

var C = { ink: "#F2EFE6", mut: "#9AA4B8", soft: "#C7CFDB", line: "#26304A", line2: "#334061", rem: "#35D0E6", exp: "#FF8A3D",
          bad: "#FF4B3E", warn: "#FFC53D", good: "#52E08A", bg2: "#0F131A" };
var FLOOR = 3;
var $ = function (id) { return document.getElementById(id); };
var CFG = window.SITE_CONFIG || {};
var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function load(f) {
  return new Promise(function (res, rej) {
    Papa.parse("data/" + f, { download: true, header: true, dynamicTyping: true, skipEmptyLines: true,
      complete: function (r) { res(r.data); }, error: rej });
  });
}
function loadText(f) { return fetch("data/" + f).then(function (r) { if (!r.ok) throw new Error(f); return r.text(); }); }
function num(v) { return typeof v === "number" && isFinite(v) ? v : null; }
function f1(v) { return v == null ? "n/a" : v.toFixed(1); }
function f2(v) { return v == null ? "n/a" : v.toFixed(2); }
function fm(v, d) { return v == null ? "n/a" : v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); }
function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
function zone(m) { return m < FLOOR ? "bad" : m < 6 ? "warn" : "good"; }
function zcol(m) { return C[zone(m)]; }
function sgn(v, d) { return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(d == null ? 0 : d); }

Promise.all([load("site_panel.csv"), load("site_stress_base.csv"), load("site_recent_official.csv"), load("site_events.csv"),
             load("site_analogs.csv"), load("site_stress_grid.csv"), loadText("findings_5.txt")])
  .then(function (d) { init.apply(null, d); })
  .catch(function (e) {
    console.error(e);
    $("hero-title").textContent = "The data files did not load";
    $("hero-sub").textContent = "Check that the docs/data folder holds the CSV files from the notebook and that the page is served over http, not opened from a file.";
  });

function init(panel, baseRows, official, events, analogs, grid, findingsTxt) {
  /* ---------- data helpers ---------- */
  var NAMES = {}, P = {};
  panel.forEach(function (r) {
    NAMES[r.iso] = r.country;
    (P[r.iso] = P[r.iso] || {})[r.year] = r;
  });
  var ISOS = ["BGD", "VNM", "IND", "LKA", "PAK", "NPL", "IDN"].filter(function (i) { return P[i]; });
  var COLORS = { BGD: "#FFFFFF", VNM: "#F472B6", IND: "#60A5FA", LKA: "#FFC53D", PAK: "#34D399", NPL: "#A78BFA", IDN: "#FB923C" };
  function val(iso, y, k) { var r = P[iso] && P[iso][y]; return r ? num(r[k]) : null; }
  function lastNN(iso, k) {
    var ys = Object.keys(P[iso] || {}).map(Number).sort(function (a, b) { return a - b; });
    for (var i = ys.length - 1; i >= 0; i--) { var v = val(iso, ys[i], k); if (v != null) return { year: ys[i], value: v }; }
    return null;
  }
  var BASE = baseRows[0];
  var latestYear = BASE.base_year;
  function offv(re) { for (var i = 0; i < official.length; i++) if (re.test(official[i].item)) return Number(official[i].value); return NaN; }
  var WTO = offv(/WTO/), UNC = offv(/UNCTAD/);
  if (!isFinite(WTO)) WTO = -14.28;
  if (!isFinite(UNC)) UNC = -32.24;

  /* ---------- scenario bases ---------- */
  var fuelShare = lastNN("BGD", "fuel_imports_pct");
  var bases = {};
  function addBase(id, label, res, imp, exp, rem, note) {
    if ([res, imp, exp, rem].some(function (v) { return !isFinite(v) || v <= 0; })) return;
    bases[id] = { id: id, label: label, res: res, imp: imp, exp: exp, rem: rem, note: note,
                  fuel: fuelShare ? imp * fuelShare.value / 100 : 0 };
  }
  addBase("wdi", "World Bank data, " + latestYear, BASE.reserves_bn, BASE.imports_bn, BASE.exports_bn, BASE.remittances_bn,
    "World Bank figures for " + latestYear + ": total reserves, imports of goods and services, merchandise exports and remittances, in current US$.");
  var oRem = offv(/FY2025-26 remittances/), oExp = offv(/merchandise exports \(EPB\)/), oImp = offv(/imports \(Bangladesh Bank\)/);
  addBase("bpm6", "Official FY26 flows, BPM6 reserves", offv(/BPM6/), oImp, oExp, oRem,
    "Reserves are a one-day stock (3 Dec 2026, BPM6 measure). Flows are fiscal year 2025-26 from Bangladesh Bank and the Export Promotion Bureau. The dates differ, so read it as a guide.");
  addBase("gross", "Official FY26 flows, gross reserves", offv(/^Gross reserves/), oImp, oExp, oRem,
    "Gross reserves on 3 Dec 2026 count some assets that the IMF-style BPM6 measure leaves out, so cover looks about a month better than in the BPM6 option.");

  var S = { basis: "wdi", x: 0, r: 0, f: 0, o: 0 };
  (function readHash() {
    var h = (location.hash || "").replace(/^#/, "");
    if (h.indexOf("=") < 0) return;
    h.split("&").forEach(function (kv) {
      var p = kv.split("="), v = p[1];
      if (p[0] === "b" && bases[v]) S.basis = v;
      else if (["x", "r", "f", "o"].indexOf(p[0]) >= 0 && isFinite(Number(v))) S[p[0]] = Number(v);
    });
    S.x = clamp(S.x, -40, 10); S.r = clamp(S.r, -40, 40); S.f = clamp(S.f, 0, 100); S.o = clamp(S.o, 0, 80);
  })();

  function stress(b, sx, sr, sf, so) {
    var dExp = b.exp * sx / 100, dRem = b.rem * sr / 100;
    var dImp = b.fuel * sf / 100 + dExp * so / 100;           // a fall in exports (dExp < 0) also trims imports
    var resA = b.res + dExp + dRem - dImp, impA = b.imp + dImp;
    var cover = resA / (impA / 12);
    var drain = -(dExp + dRem - dImp) / 12;                   // US$ bn lost per month if the shortfall continues
    var toFloor = cover <= FLOOR ? 0 : (drain > 0 ? (resA - FLOOR * impA / 12) / drain : Infinity);
    return { resA: resA, impA: impA, cover: cover, toFloor: toFloor, drain: drain, expA: b.exp + dExp, remA: b.rem + dRem, dImp: dImp };
  }

  /* ---------- gauge ---------- */
  function buildGauge(svg) {
    var cx = 150, cy = 160, R = 118, r = 90;
    function pol(a, rad) { var t = Math.PI * (1 - a); return [cx + rad * Math.cos(t), cy - rad * Math.sin(t)]; }
    function arc(a0, a1, col) {
      var p0 = pol(a0, R), p1 = pol(a1, R), p2 = pol(a1, r), p3 = pol(a0, r);
      return '<path d="M' + p0 + "A" + R + " " + R + " 0 0 1 " + p1 + "L" + p2 + "A" + r + " " + r + " 0 0 0 " + p3 + 'Z" fill="' + col + '" opacity=".92"/>';
    }
    var h = arc(0, .247, C.bad) + arc(.253, .497, C.warn) + arc(.503, 1, C.good);
    for (var m = 0; m <= 12; m++) {
      var big = m % 3 === 0, a = pol(m / 12, R + 3), b = pol(m / 12, R + (big ? 15 : 9));
      h += '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="' + C.soft + '" stroke-width="' + (big ? 2.4 : 1.2) + '"/>';
      if (big) { var t = pol(m / 12, R + 30); h += '<text x="' + t[0] + '" y="' + (t[1] + 5) + '" text-anchor="middle" font-size="14" fill="' + C.soft + '">' + m + "</text>"; }
    }
    h += '<g class="needle" style="transform:rotate(-90deg)"><polygon points="146.5,160 153.5,160 150,50" fill="#F2EFE6"/></g>' +
         '<circle cx="150" cy="160" r="11" fill="#0A0C10" stroke="#F2EFE6" stroke-width="3"/>' +
         '<text class="gv" x="150" y="196" text-anchor="middle" font-size="40" font-weight="900" fill="#F2EFE6" style="font-family:var(--disp)">--</text>';
    svg.innerHTML = h;
    var needle = svg.querySelector(".needle"), gv = svg.querySelector(".gv");
    return function (v) {
      var a = clamp(v / 12, 0, 1);
      needle.style.transform = "rotate(" + (-90 + a * 180) + "deg)";
      gv.textContent = v.toFixed(1);
      gv.setAttribute("fill", zcol(v));
    };
  }
  var gaugeHero = buildGauge($("gauge-hero")), gaugeLab = buildGauge($("gauge-lab"));

  /* ---------- HERO ---------- */
  var bgdCover = [];
  Object.keys(P.BGD).forEach(function (y) { var v = val("BGD", +y, "cover_months"); if (v != null && +y >= 2000) bgdCover.push([+y, v]); });
  bgdCover.sort(function (a, b) { return a[0] - b[0]; });
  var peak = bgdCover.reduce(function (a, b) { return b[1] > a[1] ? b : a; });
  var bLast = bgdCover[bgdCover.length - 1];
  var remNow = val("BGD", latestYear, "remittances_bn"), remPrev = val("BGD", latestYear - 1, "remittances_bn");
  var expNow = BASE.exports_bn;
  $("hero-title").innerHTML = "Reserves now cover <em>" + bLast[1].toFixed(1) + " months</em> of imports. In " + peak[0] + " they covered " + peak[1].toFixed(1) + ".";
  $("hero-sub").textContent = "That is " + Math.round(100 * (1 - bLast[1] / peak[1])) + "% less. Remittances reached US$" + f1(remNow) + "bn in " + latestYear + ", " +
    f2(remNow / expNow) + " dollars for every dollar of merchandise exports. Below you can stall either engine and watch the gauge.";
  var facts = [
    [fm(BASE.reserves_bn, 1), "US$bn of reserves, " + latestYear, C.warn],
    [fm(BASE.imports_bn, 1), "US$bn import bill, goods and services", C.bad],
    [fm(remNow, 1), "US$bn of remittances" + (remPrev ? ", " + sgn(100 * (remNow / remPrev - 1), 0) + "% on " + (latestYear - 1) : ""), C.rem],
    [fm(expNow, 1), "US$bn of merchandise exports", C.exp]
  ];
  $("facts").innerHTML = facts.map(function (f) { return '<li style="--c:' + f[2] + '"><b>' + f[0] + "</b><span>" + f[1] + "</span></li>"; }).join("");
  $("hero-gauge-cap").textContent = "World Bank data, " + latestYear + ". Cover = reserves ÷ (imports of goods and services ÷ 12). Red zone: under 3 months.";
  gaugeHero(0);
  setTimeout(function () { gaugeHero(bLast[1]); }, reduceMotion ? 0 : 350);

  /* ---------- STRESS LAB ---------- */
  var basisSel = $("basis");
  Object.keys(bases).forEach(function (k) { var o = document.createElement("option"); o.value = k; o.textContent = bases[k].label; basisSel.appendChild(o); });
  $("fuel-note").textContent = fuelShare ? "Fuel was " + f1(fuelShare.value) + "% of merchandise imports in " + fuelShare.year + ", the latest year the World Bank reports. The site applies that share to today's import bill, so the oil effect is rough." : "No fuel-share data, so this slider does nothing.";
  if (!fuelShare) $("s-fuel").disabled = true;

  var presets = [
    { n: "Baseline", s: { x: 0, r: 0, f: 0, o: 0 } },
    { n: "WTO estimate " + WTO + "%", s: { x: WTO, r: 0, f: 0, o: 0 } },
    { n: "UNCTAD estimate " + UNC + "%", s: { x: UNC, r: 0, f: 0, o: 0 } },
    { n: "Remittances −20%", s: { x: 0, r: -20, f: 0, o: 0 } },
    { n: "Fuel +30%", s: { x: 0, r: 0, f: 30, o: 0 } },
    { n: "Perfect storm", s: { x: UNC, r: -20, f: 30, o: 0 }, danger: true }
  ];
  var presetBox = $("presets");
  presets.forEach(function (p, i) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "chip" + (p.danger ? " danger" : ""); b.textContent = p.n; b.setAttribute("aria-pressed", "false");
    b.addEventListener("click", function () { S.x = p.s.x; S.r = p.s.r; S.f = p.s.f; S.o = p.s.o; sync(true); });
    presetBox.appendChild(b); p.el = b;
  });

  function setSlider(id, v) { $(id).value = v; }
  $("s-exp").addEventListener("input", function () { S.x = +this.value; sync(); });
  $("s-rem").addEventListener("input", function () { S.r = +this.value; sync(); });
  $("s-fuel").addEventListener("input", function () { S.f = +this.value; sync(); });
  $("s-off").addEventListener("input", function () { S.o = +this.value; sync(); });
  basisSel.addEventListener("change", function () { S.basis = this.value; sync(); });

  function dTxt(el, v, ref, goodUp) {
    var p = 100 * (v / ref - 1);
    el.textContent = Math.abs(p) < 0.05 ? "unchanged" : sgn(p, 1) + "% vs start";
    el.className = "eng-delta" + (Math.abs(p) < 0.05 ? "" : (p > 0) === goodUp ? " up" : " down");
  }
  function pipe(id, v) { var p = $(id); p.style.setProperty("--dur", v > 0.05 ? clamp(60 / v, .7, 4) + "s" : "0s"); p.firstElementChild.style.animationPlayState = v > 0.05 ? "running" : "paused"; }

  function sync(fromPreset) {
    var b = bases[S.basis], r = stress(b, S.x, S.r, S.f, S.o), r0 = stress(b, 0, 0, 0, 0);
    basisSel.value = S.basis; $("basis-note").textContent = b.note;
    setSlider("s-exp", S.x); setSlider("s-rem", S.r); setSlider("s-fuel", S.f); setSlider("s-off", S.o);
    $("o-exp").textContent = (S.x > 0 ? "+" : S.x < 0 ? "−" : "") + Math.abs(+S.x.toFixed(2)) + "%";
    $("o-rem").textContent = (S.r > 0 ? "+" : S.r < 0 ? "−" : "") + Math.abs(S.r) + "%";
    $("o-fuel").textContent = (S.f > 0 ? "+" : "") + S.f + "%";
    $("o-off").textContent = S.o + "%";
    $("n-exp").textContent = b.id === "wdi" ? "Merchandise exports" : "Exports (EPB)";
    $("v-rem").textContent = fm(r.remA, 1); dTxt($("d-rem"), r.remA, b.rem, true);
    $("v-exp").textContent = fm(r.expA, 1); dTxt($("d-exp"), r.expA, b.exp, true);
    $("v-imp").textContent = fm(r.impA, 1); dTxt($("d-imp"), r.impA, b.imp, false);
    $("v-res").textContent = fm(r.resA, 1);
    pipe("p-rem", r.remA); pipe("p-exp", r.expA); pipe("p-out", r.impA);
    var liq = $("liquid"); liq.style.height = clamp(r.cover / 12 * 100, 3, 100) + "%"; liq.style.setProperty("--c", zcol(r.cover));
    gaugeLab(clamp(r.cover, 0, 12));
    $("hud-val").textContent = r.cover.toFixed(1); $("hud-led").style.color = zcol(r.cover);
    var head = r.cover < FLOOR ? "Below the three-month floor" : r.cover < 4 ? "Just above the floor" : r.cover < 6 ? "A thin cushion" : "A comfortable cushion";
    var lines = "Reserves go from US$" + f1(b.res) + "bn to US$" + f1(r.resA) + "bn and cover goes from " + f1(r0.cover) + " to " + f1(r.cover) + " months.";
    var tf;
    if (r.cover <= FLOOR) tf = "Cover is already under three months.";
    else if (r.drain > 0.0005) tf = "If the shortfall carried on, reserves would lose US$" + f2(r.drain) + "bn a month and hit the floor in about " + (r.toFloor < 24 ? f1(r.toFloor) + " months." : Math.round(r.toFloor / 12 * 10) / 10 + " years.");
    else tf = "The scenario does not drain reserves.";
    $("verdict").innerHTML = '<span style="color:' + zcol(r.cover) + '">' + head + "</span><small>" + lines + " " + tf + "</small>";
    $("nums").innerHTML = [
      ["Cover after", f1(r.cover), "months"], ["Change in cover", sgn(r.cover - r0.cover, 1), "months"],
      ["Reserves after", f1(r.resA), "US$bn"], ["Import bill after", f1(r.impA), "US$bn"]
    ].map(function (n) { return "<div><dt>" + n[0] + "</dt><dd>" + n[1] + "<small>" + n[2] + "</small></dd></div>"; }).join("");
    presets.forEach(function (p) {
      var on = Math.abs(p.s.x - S.x) < .01 && Math.abs(p.s.r - S.r) < .01 && Math.abs(p.s.f - S.f) < .01 && Math.abs(p.s.o - S.o) < .01;
      p.el.setAttribute("aria-pressed", on ? "true" : "false");
    });
    drawHeat();
    var cmp = presets.slice(1).map(function (p) { var q = stress(b, p.s.x, p.s.r, p.s.f, p.s.o); return '<button type="button" class="cmp" data-i="' + presets.indexOf(p) + '"><span>' + esc(p.n) + '</span><i style="--w:' + clamp(q.cover / 12 * 100, 1, 100) + '%;--c:' + zcol(q.cover) + '"></i><b>' + Math.max(0, q.cover).toFixed(1) + "</b></button>"; }).join("");
    $("compare").innerHTML = '<h4>Cover under each preset, from this starting point</h4>' + cmp;
    var h = "b=" + S.basis + "&x=" + +S.x.toFixed(2) + "&r=" + S.r + "&f=" + S.f + "&o=" + S.o;
    try { history.replaceState(null, "", "#" + h); } catch (e) {}
  }

  var HX = [0, -5, -10, WTO, -20, -30, UNC, -40].sort(function (a, b) { return b - a; });
  var HR = [-30, -20, -10, 0, 10, 20];
  function drawHeat() {
    var b = bases[S.basis], t = $("heat");
    var head = "<tr><th class=\"rh\">Exports ↓ / Remittances →</th>" + HR.map(function (r) { return "<th>" + (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r) + "%</th>"; }).join("") + "</tr>";
    var body = HX.map(function (x) {
      var tag = x === WTO ? " WTO" : x === UNC ? " UNCTAD" : "";
      return "<tr><th class=\"rh\">" + (x < 0 ? "−" : "") + Math.abs(x) + "%" + tag + "</th>" + HR.map(function (r) {
        var s = stress(b, x, r, S.f, S.o), z = zone(s.cover), pct = z === "bad" ? 44 : z === "warn" ? 30 : 22;
        var on = Math.abs(x - S.x) < .01 && Math.abs(r - S.r) < .01;
        return '<td><button type="button" class="hc' + (on ? " on" : "") + '" data-x="' + x + '" data-r="' + r + '" style="--cbg:color-mix(in srgb,' + C[z] + " " + pct + '%,#0F131A)" aria-label="Exports ' + x + " percent, remittances " + r + " percent: " + (s.cover < 0 ? "reserves exhausted" : s.cover.toFixed(1) + " months") + '">' + Math.max(0, s.cover).toFixed(1) + "</button></td>";
      }).join("") + "</tr>";
    }).join("");
    t.innerHTML = head + body;
  }
  $("heat").addEventListener("click", function (e) {
    var c = e.target.closest(".hc"); if (!c) return;
    S.x = +c.dataset.x; S.r = +c.dataset.r; sync();
    document.getElementById("lab").scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  });
  $("compare").addEventListener("click", function (e) { var c = e.target.closest(".cmp"); if (!c) return; var p = presets[+c.dataset.i]; S.x = p.s.x; S.r = p.s.r; S.f = p.s.f; S.o = p.s.o; sync(); });
  $("btn-share").addEventListener("click", function () {
    var url = location.href;
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () { $("copied").textContent = "Link copied"; }, function () { $("copied").textContent = "Copy the address bar to share this scenario"; });
    setTimeout(function () { $("copied").textContent = ""; }, 3000);
  });
  sync();

  /* ---------- line chart ---------- */
  function niceStep(span, n) {
    var raw = span / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
    return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag;
  }
  function lineChart(host, o) {
    host.innerHTML = "";
    var W = Math.max(300, host.clientWidth), H = o.height || (W < 520 ? 300 : 380);
    var m = { l: W < 520 ? 40 : 52, r: (o.endLabels && W >= 640) ? 96 : 14, t: 14, b: 30 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var vis = o.series.filter(function (s) { return !(o.hidden && o.hidden[s.id]); });
    var ymin = Infinity, ymax = -Infinity;
    vis.forEach(function (s) { s.pts.forEach(function (p) { if (p[1] != null) { ymin = Math.min(ymin, p[1]); ymax = Math.max(ymax, p[1]); } }); });
    if (!isFinite(ymin)) { ymin = 0; ymax = 1; }
    if (o.hline != null) { ymin = Math.min(ymin, o.hline); ymax = Math.max(ymax, o.hline); }
    var ticks = [], y0, y1, ys;
    if (o.log) {
      var cand = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
      y0 = Math.max(1, cand.filter(function (c) { return c <= ymin; }).pop() || ymin); y1 = cand.filter(function (c) { return c >= ymax; })[0] || ymax;
      ticks = cand.filter(function (c) { return c >= y0 && c <= y1; });
      ys = function (v) { return m.t + ih - (Math.log10(v) - Math.log10(y0)) / (Math.log10(y1) - Math.log10(y0)) * ih; };
    } else {
      if (o.zero) ymin = Math.min(0, ymin);
      var st = niceStep(ymax - ymin, 5); y0 = Math.floor(ymin / st) * st; y1 = Math.ceil(ymax / st) * st;
      for (var t = y0; t <= y1 + 1e-9; t += st) ticks.push(+t.toFixed(6));
      ys = function (v) { return m.t + ih - (v - y0) / (y1 - y0) * ih; };
    }
    var xs = function (v) { return m.l + (v - o.x0) / (o.x1 - o.x0) * iw; };
    var g = "";
    ticks.forEach(function (t) {
      g += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + ys(t) + '" y2="' + ys(t) + '" stroke="' + C.line + '"/><text x="' + (m.l - 8) + '" y="' + (ys(t) + 4) + '" text-anchor="end" font-size="11" fill="' + C.mut + '">' + (o.yfmt ? o.yfmt(t) : t) + "</text>";
    });
    var xstep = (o.x1 - o.x0) > 18 ? 5 : (o.x1 - o.x0) > 9 ? 2 : 1;
    for (var x = Math.ceil(o.x0 / xstep) * xstep; x <= o.x1; x += xstep) g += '<text x="' + xs(x) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="' + C.mut + '">' + x + "</text>";
    if (o.hline != null) g += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + ys(o.hline) + '" y2="' + ys(o.hline) + '" stroke="' + C.bad + '" stroke-dasharray="6 5" stroke-width="1.6"/><text x="' + (m.l + 6) + '" y="' + (ys(o.hline) - 6) + '" font-size="11" fill="' + C.bad + '">' + esc(o.hlineLabel || "") + "</text>";
    var ends = [];
    var order = vis.slice().sort(function (a, b) { return (a.w || 2) - (b.w || 2); });
    order.forEach(function (s) {
      var d = "", pen = false, dim = o.active && o.active !== s.id;
      s.pts.forEach(function (p) { if (p[1] == null) { pen = false; return; } d += (pen ? "L" : "M") + xs(p[0]).toFixed(1) + " " + ys(p[1]).toFixed(1); pen = true; });
      g += '<path d="' + d + '" fill="none" stroke="' + s.color + '" stroke-width="' + (s.w || 2) + '" stroke-linejoin="round" stroke-linecap="round"' + (s.dash ? ' stroke-dasharray="' + s.dash + '"' : "") + ' opacity="' + (dim ? .22 : 1) + '"/>';
      var lp = null; s.pts.forEach(function (p) { if (p[1] != null) lp = p; });
      if (lp) { g += '<circle cx="' + xs(lp[0]) + '" cy="' + ys(lp[1]) + '" r="' + ((s.w || 2) + 1.5) + '" fill="' + s.color + '" opacity="' + (dim ? .22 : 1) + '"/>'; ends.push({ s: s, y: ys(lp[1]) }); }
    });
    if (o.endLabels && W >= 640) {
      ends.sort(function (a, b) { return a.y - b.y; });
      for (var i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 13) ends[i].y = ends[i - 1].y + 13;
      ends.forEach(function (e) { g += '<text x="' + (W - m.r + 8) + '" y="' + (e.y + 4) + '" font-size="12" font-weight="600" fill="' + e.s.color + '">' + esc(e.s.name) + "</text>"; });
    }
    (o.marks || []).forEach(function (mk) {
      var s = vis.filter(function (v) { return v.id === mk.id; })[0]; if (!s) return;
      g += '<circle cx="' + xs(mk.x) + '" cy="' + ys(mk.y) + '" r="9" fill="none" stroke="' + C.bad + '" stroke-width="2.4"/>';
    });
    g += '<line class="xh" x1="0" x2="0" y1="' + m.t + '" y2="' + (m.t + ih) + '" stroke="' + C.ink + '" stroke-dasharray="3 4" opacity="0"/>';
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 " + W + " " + H); svg.setAttribute("tabindex", "0"); svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", o.aria || "Line chart. Use the arrow keys to read each year.");
    svg.innerHTML = g; host.appendChild(svg);
    var tip = document.createElement("div"); tip.className = "tip"; tip.style.display = "none"; host.appendChild(tip);
    var xh = svg.querySelector(".xh"), cur = null;
    function show(year) {
      year = clamp(Math.round(year), o.x0, o.x1); cur = year;
      var rows = vis.map(function (s) { var p = s.pts.filter(function (q) { return q[0] === year; })[0]; return { s: s, v: p ? p[1] : null }; }).filter(function (r) { return r.v != null; });
      rows.sort(function (a, b) { return b.v - a.v; });
      xh.setAttribute("x1", xs(year)); xh.setAttribute("x2", xs(year)); xh.setAttribute("opacity", ".7");
      tip.innerHTML = "<b>" + year + "</b>" + rows.map(function (r) { return '<div class="' + (r.s.id === "BGD" ? "me" : "") + '"><span><i style="background:' + r.s.color + '"></i>' + esc(r.s.name) + "</span><span>" + (o.vfmt ? o.vfmt(r.v) : r.v.toFixed(1)) + "</span></div>"; }).join("");
      tip.style.display = "block";
      var left = xs(year) + 14; if (left + tip.offsetWidth > W - 4) left = xs(year) - tip.offsetWidth - 14;
      tip.style.left = Math.max(4, left) + "px"; tip.style.top = (m.t + 6) + "px";
    }
    function hide() { tip.style.display = "none"; xh.setAttribute("opacity", "0"); cur = null; }
    svg.addEventListener("pointermove", function (e) {
      var rect = svg.getBoundingClientRect(), px = (e.clientX - rect.left) * (W / rect.width);
      show(o.x0 + (px - m.l) / iw * (o.x1 - o.x0));
    });
    svg.addEventListener("pointerleave", hide);
    svg.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); show((cur == null ? o.x1 : cur) + (e.key === "ArrowLeft" ? -1 : 1)); }
      else if (e.key === "Escape") hide();
    });
    svg.addEventListener("blur", hide);
  }

  /* ---------- PEER LAB ---------- */
  var YEARS0 = 2000, YEARS1 = Math.max.apply(null, panel.map(function (r) { return r.year; }));
  var METRICS = [
    { id: "cover", label: "Reserve cover", key: "cover_months", fmt: function (v) { return v.toFixed(1) + " mo"; }, yfmt: function (v) { return v; }, zero: true, hline: FLOOR, hlineLabel: "3-month floor",
      note: "Months of imports = total reserves ÷ (imports of goods and services ÷ 12). Red rings mark the lowest point each of the two reference crises reached." },
    { id: "remit", label: "Remittances, % of GDP", key: "remit_pct_gdp", fmt: function (v) { return v.toFixed(1) + "%"; }, yfmt: function (v) { return v + "%"; }, zero: true, note: "Vietnam has no remittance series in this pull, so it is missing here." },
    { id: "infl", label: "Inflation", key: "inflation_pct", fmt: function (v) { return v.toFixed(1) + "%"; }, yfmt: function (v) { return v + "%"; }, zero: true, note: "Annual CPI inflation. Sri Lanka's 2022 peak is the tall spike." },
    { id: "debt", label: "Debt service, % of exports", key: "debt_service_pct_exports", fmt: function (v) { return v.toFixed(1) + "%"; }, yfmt: function (v) { return v + "%"; }, zero: true, note: "Total debt service as a share of exports of goods, services and primary income." },
    { id: "gdp", label: "GDP per person, 2000 = 100", key: "gdp_pc_index_2000", fmt: function (v) { return v.toFixed(0); }, yfmt: function (v) { return v; }, log: true, note: "Current US$, so exchange-rate falls pull the line down. Log scale." }
  ];
  var peerState = { metric: METRICS[0], hidden: {}, active: null };
  var mt = $("metric-tabs");
  METRICS.forEach(function (mm) {
    var b = document.createElement("button"); b.type = "button"; b.className = "tab"; b.setAttribute("role", "tab"); b.textContent = mm.label;
    b.setAttribute("aria-selected", mm === peerState.metric ? "true" : "false");
    b.addEventListener("click", function () { peerState.metric = mm; Array.prototype.forEach.call(mt.children, function (c) { c.setAttribute("aria-selected", c === b ? "true" : "false"); }); drawPeers(); });
    mt.appendChild(b);
  });
  var lg = $("peer-legend");
  ISOS.forEach(function (iso) {
    var b = document.createElement("button"); b.type = "button"; b.className = "lg"; b.setAttribute("aria-pressed", "true");
    b.style.setProperty("--c", COLORS[iso]); b.innerHTML = "<i></i>" + esc(NAMES[iso]);
    b.addEventListener("click", function () { peerState.hidden[iso] = !peerState.hidden[iso]; b.setAttribute("aria-pressed", peerState.hidden[iso] ? "false" : "true"); drawPeers(); });
    b.addEventListener("mouseenter", function () { peerState.active = iso; drawPeers(true); });
    b.addEventListener("mouseleave", function () { peerState.active = null; drawPeers(true); });
    lg.appendChild(b);
  });
  var troughs = {};
  analogs.forEach(function (a) { troughs[a.iso] = a; });
  function drawPeers() {
    var mm = peerState.metric;
    var series = ISOS.map(function (iso) {
      var pts = []; for (var y = YEARS0; y <= YEARS1; y++) pts.push([y, val(iso, y, mm.key)]);
      return { id: iso, name: NAMES[iso], color: COLORS[iso], w: iso === "BGD" ? 4 : 1.8, pts: pts };
    });
    var marks = [];
    if (mm.id === "cover") ["LKA", "PAK"].forEach(function (i) { var t = troughs[i]; if (t && !peerState.hidden[i]) marks.push({ id: i, x: t.trough_year, y: t.trough_cover }); });
    lineChart($("peer-chart"), { series: series, x0: YEARS0, x1: YEARS1, zero: mm.zero, log: mm.log, hline: mm.hline, hlineLabel: mm.hlineLabel, yfmt: mm.yfmt, vfmt: mm.fmt,
      hidden: peerState.hidden, active: peerState.active, endLabels: true, marks: marks, aria: mm.label + " for seven countries, " + YEARS0 + " to " + YEARS1 + ". Use the arrow keys to read each year." });
    $("peer-note").textContent = mm.note;
  }
  var tL = troughs.LKA, tP = troughs.PAK, tB = troughs.BGD;
  if (tL && tP && tB) $("peers-lede").textContent = "Sri Lanka's reserves covered " + f1(tL.trough_cover) + " months of imports in " + tL.trough_year + " and Pakistan's " + f1(tP.trough_cover) + " in " + tP.trough_year + ". Those are the reference crises. Bangladesh's own low since 2000 was " + f1(tB.trough_cover) + " months in " + tB.trough_year + ", and it stands at " + f1(bLast[1]) + " now.";
  drawPeers();

  /* then and now */
  var AM = [
    { k: "cover_months", ak: "trough_cover", l: "Reserve cover, months", worse: -1, d: 1 },
    { k: "inflation_pct", ak: "inflation_pct", l: "Inflation, %", worse: 1, d: 1 },
    { k: "fx_change_pct", ak: "fx_change_pct", l: "Currency fall in the year, %", worse: 1, d: 1 },
    { k: "debt_service_pct_exports", ak: "debt_service_pct_exports", l: "Debt service, % of exports", worse: 1, d: 1 },
    { k: "cab_pct_gdp", ak: "cab_pct_gdp", l: "Current account, % of GDP", worse: -1, d: 1 }
  ];
  var analogIso = "LKA", seg = $("analog-seg");
  ["LKA", "PAK"].forEach(function (iso) {
    if (!troughs[iso]) return;
    var b = document.createElement("button"); b.type = "button"; b.className = "segb"; b.setAttribute("aria-pressed", iso === analogIso ? "true" : "false");
    b.textContent = NAMES[iso] + " " + troughs[iso].trough_year;
    b.addEventListener("click", function () { analogIso = iso; Array.prototype.forEach.call(seg.children, function (c) { c.setAttribute("aria-pressed", c === b ? "true" : "false"); }); drawAnalog(); });
    seg.appendChild(b);
  });
  function drawAnalog() {
    var a = troughs[analogIso]; if (!a) return;
    var html = '<div class="ahead"><span></span><span>Bangladesh, latest</span><span>' + esc(NAMES[analogIso]) + ", " + a.trough_year + " trough</span></div>";
    var less = 0, cmp = 0;
    AM.forEach(function (m) {
      var bl = lastNN("BGD", m.k), av = num(a[m.ak]);
      if (m.k === "cover_months") bl = { year: bLast[0], value: bLast[1] };
      var mx = Math.max(Math.abs(bl ? bl.value : 0), Math.abs(av == null ? 0 : av), 0.0001);
      function cell(v, yr, col) {
        if (v == null) return '<div class="abar"><span>n/a</span></div>';
        return '<div class="abar"><i style="width:' + (Math.abs(v) / mx * 100) + "%;--c:" + col + '"></i><span>' + (Math.abs(v) < 0.05 ? "0.0" : v.toFixed(m.d)) + "<em>" + (yr || "") + "</em></span></div>";
      }
      html += '<div class="arow"><div class="al">' + m.l + "</div>" + cell(bl && bl.value, bl && bl.year, "#8E9AB5") + cell(av, a.trough_year, C.bad) + "</div>";
      if (bl && av != null) { cmp++; if ((bl.value - av) * m.worse < 0) less++; }
    });
    $("analog").innerHTML = html;
    $("analog-sub").textContent = "Each row compares Bangladesh's latest reading with " + NAMES[analogIso] + " in the year its reserve cover hit bottom.";
    $("analog-verdict").textContent = "On " + less + " of " + cmp + " measures Bangladesh's latest reading is less severe than " + NAMES[analogIso] + "'s trough. That is a snapshot comparison: it says where the numbers sit, not whether a crisis follows.";
  }
  drawAnalog();

  /* ---------- ENGINES ---------- */
  var engSeries = [
    { id: "rem", name: "Remittances", color: C.rem, w: 3.4, key: "remittances_bn" },
    { id: "exp", name: "Exports of goods and services", color: C.exp, w: 3.4, key: "exports_bn" },
    { id: "imp", name: "Imports of goods and services", color: C.bad, w: 2.4, key: "imports_bn", dash: "7 5" },
    { id: "res", name: "Reserves", color: C.warn, w: 2.4, key: "reserves_bn" }
  ];
  $("eng-legend").innerHTML = engSeries.map(function (s) { return '<span class="lg" style="--c:' + s.color + '"><i' + (s.dash ? ' class="ln"' : "") + "></i>" + s.name + "</span>"; }).join("");
  var resPk = null; for (var yr = YEARS0; yr <= YEARS1; yr++) { var rv = val("BGD", yr, "reserves_bn"); if (rv != null && (!resPk || rv > resPk[1])) resPk = [yr, rv]; }
  var resLast = lastNN("BGD", "reserves_bn");
  var resPeakTxt = resPk && resLast ? ". Reserves peaked at US$" + f1(resPk[1]) + "bn in " + resPk[0] + " and were US$" + f1(resLast.value) + "bn in " + resLast.year + "." : ".";
  var r0 = val("BGD", 2000, "remit_to_exports"), r1 = val("BGD", latestYear, "remit_to_exports");
  var remJump = remPrev ? 100 * (remNow / remPrev - 1) : null;
  $("engines-lede").textContent = "In 2000 remittances were " + (r0 != null ? Math.round(100 * r0) : "n/a") + "% of exports of goods and services. In " + latestYear + " they were " + (r1 != null ? Math.round(100 * r1) : "n/a") + "%" + (remJump != null ? ", after a " + Math.round(remJump) + "% jump in the latest year" : "") + resPeakTxt;
  function drawEng() {
    lineChart($("eng-chart"), { x0: YEARS0, x1: YEARS1, zero: true, endLabels: true, yfmt: function (v) { return v; }, vfmt: function (v) { return "$" + v.toFixed(1) + "bn"; },
      aria: "Bangladesh remittances, exports, imports and reserves in US dollars billion, " + YEARS0 + " to " + YEARS1 + ". Use the arrow keys to read each year.",
      series: engSeries.map(function (s) { var pts = []; for (var y = YEARS0; y <= YEARS1; y++) pts.push([y, val("BGD", y, s.key)]); return { id: s.id, name: s.name.split(" of ")[0], color: s.color, w: s.w, dash: s.dash, pts: pts }; }) });
  }
  drawEng();

  /* ---------- TWO TRUTHS ---------- */
  (function () {
    var gross = offv(/^Gross reserves/), bp = offv(/BPM6/), imp = oImp, cards = [];
    if ([gross, bp, imp].every(isFinite)) {
      var cg = gross / (imp / 12), cb = bp / (imp / 12);
      cards.push('<article class="panel truth"><h3>Which reserves?</h3><div class="pair"><div><small>Gross, 3 Dec 2026</small><b class="a">' + f1(cg) + '</b></div><div><small>BPM6, 3 Dec 2026</small><b class="b">' + f1(cb) + '</b></div></div><p>Months of FY26 imports covered. Gross reserves are US$' + f2(gross) + "bn and the IMF-style BPM6 measure is US$" + f2(bp) + "bn.</p><p class=\"gap\">" + f1(cg - cb) + " months apart</p></article>");
    }
    var wbm = val("BGD", latestYear, "reserves_months_wb"), mine = val("BGD", latestYear, "cover_months");
    if (wbm != null && mine != null) cards.push('<article class="panel truth"><h3>Which import bill?</h3><div class="pair"><div><small>This site, ' + latestYear + '</small><b class="a">' + f1(mine) + '</b></div><div><small>World Bank series</small><b class="b">' + f1(wbm) + '</b></div></div><p>This site divides by imports of goods and services. The World Bank\'s own months-of-imports series uses its own definition of the import bill.</p><p class="gap">' + f1(Math.abs(mine - wbm)) + " months apart</p></article>");
    var epb = null;
    official.forEach(function (o) { var mm = /overstated by US\$([\d.]+)bn/.exec(o.note || ""); if (mm) epb = Number(mm[1]); });
    if (epb != null && isFinite(oExp)) cards.push('<article class="panel truth"><h3>Which exports?</h3><div class="pair"><div><small>FY24 overstatement</small><b class="a">' + f2(epb) + '</b></div><div><small>EPB exports, FY26</small><b class="b">' + f1(oExp) + '</b></div></div><p>In July 2024 Bangladesh Bank found the Export Promotion Bureau\'s FY24 figures overstated by US$' + f2(epb) + "bn. Always name the agency behind an export number.</p><p class=\"gap\">US$" + f2(epb) + "bn revision</p></article>");
    $("truth-cards").innerHTML = cards.join("");
  })();

  /* ---------- TIMELINE ---------- */
  function ev2x(s) {
    var p = String(s).split("-").map(Number), y = p[0], mo = p[1] || 6, d = p[2];
    return y + (mo - 1) / 12 + (d ? (d - 1) / 365 : 0.5 / 12);
  }
  var evList = events.map(function (e, i) { return { n: i + 1, x: ev2x(e.date), e: e }; }).sort(function (a, b) { return a.x - b.x; });
  evList.forEach(function (e, i) { e.n = i + 1; });
  $("events").innerHTML = evList.map(function (e) {
    var after = e.x >= YEARS1 + 1;
    return '<li data-n="' + e.n + '"><span class="n' + (after ? " after" : "") + '">' + e.n + "</span><div>" + esc(e.e.event) + "<small>" + esc(e.e.date) + " &middot; " + esc(e.e.source) + "</small></div></li>";
  }).join("");
  function drawTL() {
    var host = $("tl-chart"); host.innerHTML = "";
    var W = Math.max(300, host.clientWidth), H = W < 520 ? 340 : 400, m = { l: 40, r: 52, t: 58, b: 30 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
    var x0 = 2018, x1 = Math.max(YEARS1 + 2, Math.ceil(evList[evList.length - 1].x) + 0.2);
    var xs = function (v) { return m.l + (v - x0) / (x1 - x0) * iw; };
    var cov = [], fx = [];
    for (var y = x0; y <= YEARS1; y++) { cov.push([y, val("BGD", y, "cover_months")]); fx.push([y, val("BGD", y, "fx_lcu_per_usd")]); }
    var cmax = Math.ceil(Math.max.apply(null, cov.map(function (c) { return c[1] || 0; }))), fv = fx.map(function (f) { return f[1]; }).filter(Boolean);
    var fmin = Math.floor(Math.min.apply(null, fv) / 10) * 10, fmax = Math.ceil(Math.max.apply(null, fv) / 10) * 10;
    var yc = function (v) { return m.t + ih - v / cmax * ih; }, yf = function (v) { return m.t + ih - (v - fmin) / (fmax - fmin) * ih; };
    var g = "";
    for (var t = 0; t <= cmax; t += 2) g += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + yc(t) + '" y2="' + yc(t) + '" stroke="' + C.line + '"/><text x="' + (m.l - 8) + '" y="' + (yc(t) + 4) + '" text-anchor="end" font-size="11" fill="' + C.mut + '">' + t + "</text>";
    for (var q = fmin; q <= fmax; q += 20) g += '<text x="' + (W - m.r + 8) + '" y="' + (yf(q) + 4) + '" font-size="11" fill="' + C.soft + '">' + q + "</text>";
    for (var yy = x0; yy <= Math.floor(x1); yy++) g += '<text x="' + xs(yy + 0.5) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="' + C.mut + '">' + yy + "</text>";
    var bw = Math.max(10, iw / (x1 - x0) * 0.6);
    cov.forEach(function (c) { if (c[1] == null) return; g += '<rect x="' + (xs(c[0] + 0.5) - bw / 2) + '" y="' + yc(c[1]) + '" width="' + bw + '" height="' + (yc(0) - yc(c[1])) + '" rx="3" fill="' + zcol(c[1]) + '" opacity=".85"/><text x="' + xs(c[0] + 0.5) + '" y="' + (yc(c[1]) - 5) + '" text-anchor="middle" font-size="11" font-weight="600" fill="' + C.ink + '">' + c[1].toFixed(1) + "</text>"; });
    var d = ""; fx.forEach(function (f, i) { if (f[1] == null) return; d += (d ? "L" : "M") + xs(f[0] + 0.5) + " " + yf(f[1]); });
    g += '<path d="' + d + '" fill="none" stroke="' + C.ink + '" stroke-width="2.6" stroke-linejoin="round"/>';
    fx.forEach(function (f) { if (f[1] != null) g += '<circle cx="' + xs(f[0] + 0.5) + '" cy="' + yf(f[1]) + '" r="3.6" fill="' + C.ink + '"/>'; });
    var cut = xs(YEARS1 + 1);
    if (cut < W - m.r - 20) g += '<rect x="' + cut + '" y="' + m.t + '" width="' + (W - m.r - cut) + '" height="' + ih + '" fill="' + C.warn + '" opacity=".05"/><text x="' + (cut + 8) + '" y="' + (m.t + ih - 8) + '" font-size="10" fill="' + C.mut + '">after World Bank data</text>';
    var lastX = -99, row = 0;
    evList.forEach(function (e) {
      var px = xs(e.x); row = (px - lastX < 26) ? (row + 1) % 2 : 0; lastX = px;
      var py = m.t - 34 + row * 26;
      g += '<line x1="' + px + '" x2="' + px + '" y1="' + (py + 11) + '" y2="' + (m.t + ih) + '" stroke="' + C.warn + '" stroke-dasharray="3 4" opacity=".55"/>' +
           '<g class="pin" data-n="' + e.n + '" tabindex="0" role="button" aria-label="Event ' + e.n + ': ' + esc(e.e.event) + '" style="cursor:pointer"><circle cx="' + px + '" cy="' + py + '" r="12" fill="' + (e.x >= YEARS1 + 1 ? C.bg2 : C.warn) + '" stroke="' + C.warn + '" stroke-width="2" ' + (e.x >= YEARS1 + 1 ? 'stroke-dasharray="3 2"' : "") + '/><text x="' + px + '" y="' + (py + 5) + '" text-anchor="middle" font-size="13" font-weight="800" fill="' + (e.x >= YEARS1 + 1 ? C.warn : "#000") + '">' + e.n + "</text></g>";
    });
    host.innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Reserve cover bars and the taka rate by year with numbered event pins">' + g + "</svg>";
    var items = document.querySelectorAll("#events li");
    function hl(n) { Array.prototype.forEach.call(items, function (li) { li.classList.toggle("on", li.dataset.n === String(n)); }); }
    Array.prototype.forEach.call(host.querySelectorAll(".pin"), function (p) {
      ["mouseenter", "focus"].forEach(function (ev) { p.addEventListener(ev, function () { hl(p.dataset.n); }); });
      p.addEventListener("click", function () { hl(p.dataset.n); var li = document.querySelector('#events li[data-n="' + p.dataset.n + '"]'); if (li) li.scrollIntoView({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" }); });
    });
  }
  drawTL();

  /* ---------- FINDINGS ---------- */
  var lines = findingsTxt.split(/\r?\n/).filter(Boolean), finds = [], limits = "";
  lines.forEach(function (l) { if (/^Limits?:/i.test(l)) limits = l.replace(/^Limits?:\s*/i, ""); else finds.push(l.replace(/^\d+\.\s*/, "")); });
  $("finds").innerHTML = finds.map(function (f) { return "<li><span>" + esc(f) + "</span></li>"; }).join("");
  $("limits").textContent = limits || "See the README for the limits of this analysis.";
  $("official").innerHTML = "<tr><th>Item</th><th>Value</th></tr>" + official.map(function (o) {
    return "<tr><td>" + esc(o.item) + "<small>" + esc(o.source) + (o.note ? " &middot; " + esc(o.note) : "") + "</small></td><td>" + (typeof o.value === "number" ? o.value.toFixed(2) : esc(o.value)) + "</td></tr>";
  }).join("");

  /* ---------- footer + model check ---------- */
  $("who").textContent = CFG.name || "";
  if (CFG.github) { var a = $("lnk-gh"); a.href = CFG.github; a.hidden = false; }
  if (CFG.notebook) { var n = $("lnk-nb"); n.href = CFG.notebook; n.hidden = false; }
  var bw0 = bases.wdi, maxGap = 0, cells = 0;
  grid.forEach(function (g) {
    if (g.fuel_price_change_pct !== 0) return;
    var s = stress(bw0, g.export_change_pct, g.remittance_change_pct, 0, 0);
    maxGap = Math.max(maxGap, Math.abs(s.cover - g.cover_months_after)); cells++;
  });
  $("model-check").textContent = "Model check: this page's stress test reproduces " + cells + " cells of the notebook's grid (fuel unchanged) to within " + maxGap.toFixed(2) + " months.";

  /* ---------- resize ---------- */
  var rt; window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(function () { drawPeers(); drawEng(); drawTL(); }, 150); });
}
})();
