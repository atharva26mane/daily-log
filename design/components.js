/* =====================================================================
   Daily Log component kit: behaviour.
   Needs design/icons.js (window.DS_ICONS) loaded first for DS.icon().
   Everything lives on window.DS. No dependencies.
   ===================================================================== */
(function (root) {
  'use strict';
  var doc = root.document;
  var DS = root.DS = root.DS || {};

  /* ---------- small utils ---------- */
  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function reduced() { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function cssMs(name, fallback) {
    var v = getComputedStyle(doc.documentElement).getPropertyValue(name).trim();
    var n = parseFloat(v); if (!n && n !== 0) return fallback;
    return /ms$/.test(v) ? n : n * 1000;
  }
  function cssVal(name) { return getComputedStyle(doc.documentElement).getPropertyValue(name).trim(); }
  DS.util = { $: $, $$: $$, clamp: clamp, reduced: reduced };

  /* =====================================================================
     Haptics
     tap     light tick for any button, chip, tab
     tick    very short, once per slider / stepper step
     success logged, saved, goal reached
     warn    delete, error, refused
     Uses the Capacitor Haptics plugin if the app ever adds it, otherwise
     navigator.vibrate (the app already wraps it so the Vibration setting
     is respected), otherwise does nothing.
     ===================================================================== */
  var PATTERN = { tap: 8, tick: 4, success: [12, 40, 18], warn: [30, 60, 30] };
  DS.haptic = function (type) {
    type = PATTERN[type] !== undefined ? type : 'tap';
    try { if (root.localStorage && root.localStorage.getItem('daily_log_haptics_v1') === 'off') return false; } catch (e) {}
    try {
      var C = root.Capacitor, H = C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins.Haptics;
      if (H) {
        if (type === 'tick') H.selectionChanged && H.selectionChanged();
        else if (type === 'tap') H.impact({ style: 'LIGHT' });
        else H.notification({ type: type === 'success' ? 'SUCCESS' : 'WARNING' });
        return true;
      }
    } catch (e) {}
    try { if (root.navigator && root.navigator.vibrate) return root.navigator.vibrate(PATTERN[type]); } catch (e) {}
    return false;
  };

  /* =====================================================================
     Motion helpers. All use the Web Animations API with token durations.
     Under reduced motion they fade only, never move or scale.
     ===================================================================== */
  function anim(el, frames, opts) {
    if (!el || !el.animate) return null;
    return el.animate(frames, Object.assign({ duration: cssMs('--dur-med', 220), easing: cssVal('--ease-out') || 'ease-out' }, opts || {}));
  }
  DS.anim = anim;

  /* success pop: a short scale bounce (e.g. a number after logging) */
  DS.pop = function (el) {
    if (reduced()) return anim(el, [{ opacity: 0.4 }, { opacity: 1 }], { duration: cssMs('--dur-med', 220) });
    return anim(el, [{ transform: 'scale(1)' }, { transform: 'scale(1.08)', offset: 0.4 }, { transform: 'scale(1)' }],
      { duration: cssMs('--dur-slow', 380), easing: cssVal('--ease-spring') || 'ease-out' });
  };

  /* list item enter: rise a little and fade in, staggered */
  DS.enter = function (els, opts) {
    els = els && els.length !== undefined ? Array.prototype.slice.call(els) : [els];
    var step = (opts && opts.stagger) || 30, r = reduced();
    els.forEach(function (el, i) {
      anim(el, r ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }],
        { duration: cssMs('--dur-med', 220), delay: i * step, fill: 'backwards' });
    });
  };

  /* leave: fade (and slide) out, then collapse height, then callback */
  DS.leave = function (el, done, dir) {
    var r = reduced(), h = el.offsetHeight;
    var a = anim(el, r ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(' + (dir || 0) + 'px)' }],
      { duration: cssMs('--dur-med', 220), fill: 'forwards' });
    var finish = function () {
      var b = anim(el, [{ height: h + 'px' }, { height: '0px', marginTop: '0px', marginBottom: '0px', paddingTop: '0px', paddingBottom: '0px' }],
        { duration: cssMs('--dur-med', 220), fill: 'forwards' });
      if (b) b.onfinish = function () { done && done(); }; else done && done();
    };
    if (a) a.onfinish = finish; else finish();
  };

  /* press: scale to --press-scale while held (CSS does the drawing).
     Adds .is-pressed on pointer down so touch devices always show it. */
  var PRESSABLE = '.ds-btn,.ds-icon-btn,.ds-fab,.ds-chip,.ds-tile,.ds-row-card,.ds-set-row,.ds-tab,.ds-day,.ds-stepper button,.ds-seg button,[data-press]';
  DS.PRESSABLE = PRESSABLE;
  function pressInit() {
    var cur = null;
    function up() { if (cur) { cur.classList.remove('is-pressed'); cur = null; } }
    doc.addEventListener('pointerdown', function (e) {
      var t = e.target.closest && e.target.closest(PRESSABLE);
      if (!t || t.disabled || t.getAttribute('aria-disabled') === 'true') return;
      cur = t; t.classList.add('is-pressed');
    }, { passive: true });
    doc.addEventListener('pointerup', up, { passive: true });
    doc.addEventListener('pointercancel', up, { passive: true });
    doc.addEventListener('pointerleave', up, { passive: true });
  }

  /* =====================================================================
     Theme, mode and font. Applied on <html>, saved in one JSON key.
     ===================================================================== */
  DS.storeKey = DS.storeKey || 'daily_log_ds_v1';
  DS.prefs = function () { try { return JSON.parse(root.localStorage.getItem(DS.storeKey) || '{}') || {}; } catch (e) { return {}; } };
  function savePref(k, v) { try { var p = DS.prefs(); p[k] = v; root.localStorage.setItem(DS.storeKey, JSON.stringify(p)); } catch (e) {} }
  DS.THEMES = ['forest', 'volcano', 'himalaya'];
  DS.MODES = ['light', 'dark', 'device'];
  DS.FONTS = { manrope: '"Manrope"', jakarta: '"Plus Jakarta Sans"', inter: '"Inter"' };
  DS.setTheme = function (t) { if (DS.THEMES.indexOf(t) < 0) t = 'forest'; doc.documentElement.setAttribute('data-theme', t); savePref('theme', t); return t; };
  DS.setMode = function (m) { if (DS.MODES.indexOf(m) < 0) m = 'device'; doc.documentElement.setAttribute('data-mode', m); savePref('mode', m); return m; };
  DS.setFont = function (f) {
    if (!DS.FONTS[f]) f = 'manrope';
    doc.documentElement.style.setProperty('--font', DS.FONTS[f] + ', system-ui, -apple-system, "Segoe UI", Roboto, sans-serif');
    savePref('font', f); return f;
  };
  /* is dark showing right now (mode dark, or device mode on a dark phone) */
  DS.isDark = function () {
    var m = doc.documentElement.getAttribute('data-mode');
    return m === 'dark' || (m === 'device' && !!(root.matchMedia && root.matchMedia('(prefers-color-scheme: dark)').matches));
  };
  DS.applyPrefs = function () {
    var p = DS.prefs();
    DS.setTheme(p.theme || doc.documentElement.getAttribute('data-theme') || 'forest');
    DS.setMode(p.mode || doc.documentElement.getAttribute('data-mode') || 'device');
    if (p.font) DS.setFont(p.font);
    return DS.prefs();
  };

  /* boot hook; the component part below adds more init steps */
  DS._inits = DS._inits || [];
  DS._inits.unshift(pressInit);
  DS.init = function () { if (DS._done) return; DS._done = true; DS._inits.forEach(function (f) { f(); }); };
})(window);
