/* =====================================================================
   Mood shape: one living shape that changes as a value slides from 1 to 5.
   1 = heavy, droopy blob, 2 = soft cloud, 3 = calm round, 4 = lifted,
   5 = bright sun. The face (eyes, brows, mouth) changes with it.

   Pure SVG drawn in code, so it takes the theme colours (tokens) and works
   in light and dark mode. No images, no emojis.

   Use:
     var s = DS.moodShape(el, { value: 3 });        // shape only
     s.set(4.2);                                    // any value 1..5
     var m = DS.moodPicker(el, { value: 3, labels: [...], onChange: fn });
     m.value()                                      // whole number 1..5

   Needs design/tokens.css. Uses DS.haptic from design/components.js if it
   is loaded (tick on each step).
   ===================================================================== */
(function (root) {
  'use strict';
  var DS = root.DS = root.DS || {};
  var NS = 'http://www.w3.org/2000/svg';
  var N = 120;                         // outline points
  // Colour stops, low to high, all theme tokens.
  var STOPS = ['--cat-sleep', '--cat-mood', '--water', '--good', '--warn'];
  var INK = '--l-text';                // face lines: always the dark ink token
  var LABELS = ['Very bad', 'Bad', 'Okay', 'Good', 'Great'];

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(e0, e1, x) { var t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }
  function reduced() { try { return root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }

  function parseColor(s) {
    s = (s || '').trim();
    var m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (m) {
      var h = m[1].length === 3 ? m[1].replace(/(.)/g, '$1$1') : m[1];
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
    m = s.match(/rgba?\(([^)]+)\)/i);
    if (m) { var p = m[1].split(/[ ,/]+/).map(parseFloat); return [p[0], p[1], p[2]]; }
    return [128, 128, 128];
  }
  function readStops(el) {
    var cs = root.getComputedStyle(el);
    var bg = parseColor(cs.getPropertyValue('--bg'));
    var light = (0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2]) / 255 > 0.5;
    // Light mode tokens are tuned for text contrast and look dull as big fills: lift them a little.
    var stops = STOPS.map(function (n) {
      var c = parseColor(cs.getPropertyValue(n));
      return light ? c.map(function (x) { return Math.round(x + (255 - x) * 0.16); }) : c;
    });
    return { stops: stops, ink: cs.getPropertyValue(INK).trim() || 'currentColor' };
  }
  function colorAt(stops, t) {
    var x = clamp(t, 0, 1) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(x)), f = x - i;
    var a = stops[i], b = stops[i + 1];
    return 'rgb(' + [0, 1, 2].map(function (k) { return Math.round(lerp(a[k], b[k], f)); }).join(',') + ')';
  }

  /* Outline in a -1..1 box. t = 0 (value 1) .. 1 (value 5). ph = slow phase for breathing. */
  function outline(t, ph) {
    var sy = lerp(0.74, 1, smooth(0, 0.6, t));                 // flattened when low
    var droop = lerp(0.22, 0, smooth(0, 0.55, t));            // heavy bottom when low
    var cloud = 0.085 * Math.exp(-Math.pow((t - 0.27) / 0.16, 2)); // lumps around value 2
    var rays = lerp(0, 0.095, smooth(0.62, 1, t));            // sun rays near value 5
    var lift = lerp(0.1, -0.02, t);                           // sits low when sad
    var breathe = 1 + 0.012 * Math.sin(ph);
    var pts = [];
    for (var i = 0; i < N; i++) {
      var a = (i / N) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
      var r = 0.78;
      r *= 1 + droop * Math.max(0, s) * (0.6 + 0.4 * Math.abs(c));
      if (s < 0.15) r *= 1 + cloud * Math.max(0, Math.cos(5 * a + 0.4));
      r *= 1 + rays * Math.cos(12 * a + ph * 0.15);
      r *= breathe;
      var x = c * r * lerp(1.12, 1, smooth(0, 0.6, t));       // wider when heavy
      var y = s * r * sy + lift;
      pts.push([x, y]);
    }
    return pts;
  }
  function pathFrom(pts) {
    // closed Catmull-Rom -> cubic Bezier
    var n = pts.length, d = '';
    for (var i = 0; i < n; i++) {
      var p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      if (i === 0) d += 'M' + p1[0].toFixed(4) + ' ' + p1[1].toFixed(4);
      var c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
      var c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += 'C' + c1x.toFixed(4) + ' ' + c1y.toFixed(4) + ' ' + c2x.toFixed(4) + ' ' + c2y.toFixed(4) + ' ' + p2[0].toFixed(4) + ' ' + p2[1].toFixed(4);
    }
    return d + 'Z';
  }
  function face(t) {
    var lift = lerp(0.1, -0.02, t), cy = lerp(0.02, -0.04, t) + lift * 0.6;
    var open = lerp(0.28, 1, smooth(0, 0.7, t));               // tired eyes when low
    var happy = smooth(0.82, 1, t);                            // eyes become smiling arcs at 5
    var ex = 0.27, ey = cy - 0.08, er = 0.075;
    var brow = lerp(0.42, 0, smooth(0, 0.6, t));                // inner ends raised when sad
    var browY = ey - 0.17 + lerp(0.04, 0, t);
    var mw = lerp(0.17, 0.24, t), my = cy + 0.2;
    var curve = lerp(-0.12, 0.17, smooth(0, 1, t));            // frown .. smile
    var eyes = [-1, 1].map(function (side) {
      var x = side * ex;
      var lidH = er * open * (1 - happy);
      var arc = 'M' + (x - er) + ' ' + ey + 'Q' + x + ' ' + (ey - er * 1.5 * happy) + ' ' + (x + er) + ' ' + ey;
      return { x: x, ry: Math.max(0.006, lidH), arc: arc, happy: happy };
    });
    var brows = [-1, 1].map(function (side) {
      var xo = side * (ex + 0.1), xi = side * (ex - 0.07);
      return 'M' + xo + ' ' + browY + 'L' + xi + ' ' + (browY - brow * 0.16 * 1) ;
    });
    var mouth = 'M' + (-mw) + ' ' + my + 'Q0 ' + (my + curve) + ' ' + mw + ' ' + my;
    return { eyes: eyes, ey: ey, er: er, brows: brows, mouth: mouth, showBrows: brow > 0.04 };
  }

  function el(tag, attrs, parent) {
    var e = root.document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  DS.moodShape = function (host, opts) {
    opts = opts || {};
    var value = clamp(+opts.value || 3, 1, 5), shown = value, ph = 0, raf = 0, colors;
    var svg = el('svg', { viewBox: '-1.15 -1.15 2.3 2.3', class: 'ds-mood-svg', role: 'img', 'aria-label': opts.label || 'Mood shape' });
    var body = el('path', { class: 'ds-mood-body' }, svg);
    var g = el('g', { class: 'ds-mood-face', fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-width': '0.045' }, svg);
    var brows = [el('path', {}, g), el('path', {}, g)];
    var eyes = [el('ellipse', { stroke: 'none' }, g), el('ellipse', { stroke: 'none' }, g)];
    var arcs = [el('path', {}, g), el('path', {}, g)];
    var mouth = el('path', {}, g);
    host.appendChild(svg);

    function readColors() { colors = readStops(host); g.setAttribute('stroke', colors.ink); eyes.forEach(function (e) { e.setAttribute('fill', colors.ink); }); }
    function draw() {
      var t = (shown - 1) / 4;
      body.setAttribute('d', pathFrom(outline(t, ph)));
      body.setAttribute('fill', colorAt(colors.stops, t));
      var f = face(t);
      f.brows.forEach(function (d, i) { brows[i].setAttribute('d', d); brows[i].style.opacity = f.showBrows ? 1 : 0; });
      f.eyes.forEach(function (e, i) {
        eyes[i].setAttribute('cx', e.x); eyes[i].setAttribute('cy', f.ey);
        eyes[i].setAttribute('rx', f.er * 0.85); eyes[i].setAttribute('ry', e.ry);
        eyes[i].style.opacity = 1 - e.happy;
        arcs[i].setAttribute('d', e.arc); arcs[i].style.opacity = e.happy;
      });
      mouth.setAttribute('d', f.mouth);
    }
    function loop() {
      var moving = Math.abs(shown - value) > 0.002;
      shown = moving ? lerp(shown, value, 0.22) : value;
      if (!reduced()) ph += 0.035;
      draw();
      raf = (moving || !reduced()) && host.isConnected !== false ? root.requestAnimationFrame(loop) : 0;
    }
    function kick() { if (!raf) raf = root.requestAnimationFrame(loop); }

    readColors(); draw(); kick();
    // re-read colours when theme or mode changes
    var mo = root.MutationObserver ? new root.MutationObserver(function () { readColors(); draw(); }) : null;
    if (mo) mo.observe(root.document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-mode', 'class', 'style'] });
    try { root.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () { readColors(); draw(); }); } catch (e) {}

    return {
      el: svg,
      set: function (v) { value = clamp(+v, 1, 5); if (reduced()) shown = value; kick(); },
      get: function () { return value; },
      refresh: function () { readColors(); draw(); },
      destroy: function () { if (raf) root.cancelAnimationFrame(raf); if (mo) mo.disconnect(); svg.remove(); }
    };
  };

  /* Shape + label + 5-step slider. Haptic tick on every step, snaps on release. */
  DS.moodPicker = function (host, opts) {
    opts = opts || {};
    var labels = opts.labels || LABELS, step = Math.round(clamp(+opts.value || 3, 1, 5));
    host.classList.add('ds-mood');
    host.innerHTML = '';
    var art = root.document.createElement('div'); art.className = 'ds-mood-art'; host.appendChild(art);
    var shape = DS.moodShape(art, { value: step, label: opts.ariaLabel });
    var lab = root.document.createElement('p'); lab.className = 'ds-mood-label'; lab.setAttribute('aria-live', 'polite'); host.appendChild(lab);
    var wrap = root.document.createElement('div'); wrap.className = 'ds-mood-range'; host.appendChild(wrap);
    var inp = root.document.createElement('input');
    inp.type = 'range'; inp.min = 1; inp.max = 5; inp.step = 0.01; inp.value = step;
    inp.setAttribute('aria-label', opts.ariaLabel || 'How did you feel');
    inp.setAttribute('aria-valuetext', labels[step - 1]);
    wrap.appendChild(inp);
    var ends = root.document.createElement('div'); ends.className = 'ds-mood-ends';
    ends.innerHTML = '<span></span><span></span>';
    ends.children[0].textContent = labels[0]; ends.children[1].textContent = labels[labels.length - 1];
    wrap.appendChild(ends);

    function setP(v) { wrap.style.setProperty('--p', ((v - 1) / 4).toFixed(4)); }
    function show(s) { lab.textContent = labels[s - 1]; inp.setAttribute('aria-valuetext', labels[s - 1]); }
    show(step); setP(step);

    inp.addEventListener('input', function () {
      var v = +inp.value, s = Math.round(v);
      shape.set(v); setP(v);
      if (s !== step) { step = s; show(s); if (DS.haptic) DS.haptic('tick'); if (opts.onChange) opts.onChange(s); }
    });
    inp.addEventListener('change', function () {
      inp.value = step; shape.set(step); setP(step);
      if (DS.haptic) DS.haptic('tap');
    });
    return {
      value: function () { return step; },
      set: function (v) { step = Math.round(clamp(+v, 1, 5)); inp.value = step; shape.set(step); setP(step); show(step); },
      shape: shape
    };
  };

  DS.moodShape.labels = LABELS;
  DS.moodShape._test = { outline: outline, face: face, colorAt: colorAt, parseColor: parseColor };
})(typeof window !== 'undefined' ? window : this);
