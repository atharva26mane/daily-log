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

/* =====================================================================
   Component behaviour (step 5). Event delegation on document, so it
   works for markup added later too. Call DS.init() once after load.
   ===================================================================== */
(function (root) {
  'use strict';
  var doc = root.document, DS = root.DS, U = DS.util, $ = U.$, $$ = U.$$;
  function emit(el, name, detail) { el.dispatchEvent(new CustomEvent(name, { bubbles: true, detail: detail })); }

  /* ---------- Icons ---------- */
  DS.icon = function (name, o) {
    o = o || {};
    var set = root.DS_ICONS || {}, g = set[name];
    if (!g) return '';
    var cls = 'ds-icon' + (o.size ? ' ds-icon--' + o.size : '') + (o.cls ? ' ' + o.cls : '');
    var a11y = o.label ? ' role="img" aria-label="' + String(o.label).replace(/"/g, '&quot;') + '"' : ' aria-hidden="true" focusable="false"';
    return '<svg class="' + cls + '" data-name="' + name + '" viewBox="0 0 256 256" fill="currentColor"' + a11y + '>' + g[o.fill ? 1 : 0] + '</svg>';
  };
  /* <i data-icon="drop" data-fill data-size="sm"></i> -> inline svg */
  DS.mountIcons = function (ctx) {
    $$('[data-icon]', ctx).forEach(function (el) {
      el.outerHTML = DS.icon(el.getAttribute('data-icon'), { fill: el.hasAttribute('data-fill'), size: el.getAttribute('data-size'), cls: el.getAttribute('data-class'), label: el.getAttribute('data-label') });
    });
  };
  function setIconFill(svg, fill) {
    if (!svg) return; var name = svg.getAttribute('data-name'); if (!name) return;
    var g = (root.DS_ICONS || {})[name]; if (g) svg.innerHTML = g[fill ? 1 : 0];
  }

  /* ---------- Ring ---------- */
  /* DS.ring(el, p, {stroke}) draws/updates a ring in el (.ds-ring). p = 0..1 */
  DS.ring = function (el, p, o) {
    o = o || {}; p = U.clamp(+p || 0, 0, 1);
    var svg = el.querySelector('svg');
    if (!svg) {
      var sw = o.stroke || +el.getAttribute('data-stroke') || 4, r = 18 - sw / 2;
      el.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 36 36" aria-hidden="true"><circle class="ds-ring-track" cx="18" cy="18" r="' + r + '" stroke-width="' + sw + '"/>' +
        '<circle class="ds-ring-bar" cx="18" cy="18" r="' + r + '" stroke-width="' + sw + '" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/></svg>');
      svg = el.querySelector('svg');
      svg.getBoundingClientRect(); /* start from empty so the first draw animates */
    }
    var bar = svg.querySelector('.ds-ring-bar');
    bar.style.strokeDashoffset = String(100 - p * 100);
    bar.style.opacity = p > 0 ? '1' : '0';
    el.setAttribute('data-p', p);
  };

  /* ---------- Button loading ---------- */
  DS.loading = function (btn, on) {
    btn.classList.toggle('is-loading', !!on); btn.setAttribute('aria-busy', on ? 'true' : 'false');
  };

  /* ---------- Count dot ---------- */
  DS.badge = function (el, n) {
    if (!n) { el.hidden = true; return; }
    el.hidden = false; el.textContent = n > 99 ? '99+' : String(n);
    el.classList.remove('is-bump'); void el.offsetWidth; el.classList.add('is-bump');
  };

  /* ---------- Toast (above the tab bar) ---------- */
  DS.toast = function (msg, o) {
    o = o || {};
    var region = o.container ? $('.ds-toasts', o.container) : $('body > .ds-toasts');
    if (!region) {
      region = doc.createElement('div'); region.className = 'ds-toasts' + (o.container ? ' ds-toasts--static' : '');
      region.setAttribute('role', 'status'); region.setAttribute('aria-live', 'polite');
      (o.container || doc.body).appendChild(region);
    }
    $$('.ds-toast', region).forEach(function (t) { t._close && t._close(); });
    var t = doc.createElement('div'); t.className = 'ds-toast';
    t.innerHTML = (o.icon ? DS.icon(o.icon, { size: 'sm' }) : '') + '<span class="ds-toast-msg"></span>' + (o.action ? '<button type="button" class="ds-toast-act"></button>' : '');
    $('.ds-toast-msg', t).textContent = msg;
    var timer, closed = false;
    t._close = function () {
      if (closed) return; closed = true; clearTimeout(timer);
      var a = DS.anim(t, U.reduced() ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(8px)' }], { duration: 160, fill: 'forwards' });
      if (a) a.onfinish = function () { t.remove(); }; else t.remove();
    };
    if (o.action) $('.ds-toast-act', t).textContent = o.action;
    if (o.action) $('.ds-toast-act', t).addEventListener('click', function () { DS.haptic('tap'); o.onAction && o.onAction(); t._close(); });
    region.appendChild(t);
    DS.anim(t, U.reduced() ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(12px) scale(0.98)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: getComputedStyle(doc.documentElement).getPropertyValue('--ease-spring') || 'ease-out' });
    timer = setTimeout(t._close, o.duration || (o.action ? 5000 : 2600));
    return t;
  };

  /* ---------- Bottom sheet ---------- */
  var openSheet = null, lastFocus = null;
  function scrimOf(x) { var el = typeof x === 'string' ? doc.getElementById(x) : x; return el && (el.classList.contains('ds-scrim') ? el : el.closest('.ds-scrim')); }
  DS.sheet = {
    open: function (x) {
      var s = scrimOf(x); if (!s || s === openSheet) return;
      if (openSheet) DS.sheet.close(openSheet, true);
      lastFocus = doc.activeElement; openSheet = s;
      s.hidden = false; void s.offsetWidth; s.classList.add('is-open');
      var sh = $('.ds-sheet', s); sh.style.transform = '';
      DS.haptic('tap');
      var f = $('[autofocus], button, input, [tabindex]:not([tabindex="-1"])', sh); if (f) setTimeout(function () { f.focus({ preventScroll: true }); }, 50);
      emit(s, 'ds-sheet-open');
    },
    close: function (x, quiet) {
      var s = scrimOf(x || openSheet); if (!s || s.hidden) return;
      var sh = $('.ds-sheet', s);
      s.classList.remove('is-open'); sh.style.transform = '';
      if (openSheet === s) openSheet = null;
      var done = function () { if (!s.classList.contains('is-open')) s.hidden = true; };
      setTimeout(done, parseFloat(getComputedStyle(sh).transitionDuration) * 1000 + 40 || 420);
      if (!quiet) { DS.haptic('tap'); if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); }
      emit(s, 'ds-sheet-close');
    }
  };
  function sheetDrag() {
    var st = null;
    doc.addEventListener('pointerdown', function (e) {
      var g = e.target.closest && e.target.closest('.ds-sheet-grab, .ds-sheet-head');
      if (!g || e.target.closest('button, input, a')) return;
      var sh = g.closest('.ds-sheet'); if (!sh) return;
      st = { sh: sh, y0: e.clientY, t0: performance.now(), dy: 0, id: e.pointerId };
      sh.classList.add('is-dragging'); try { g.setPointerCapture(e.pointerId); } catch (x) {}
    });
    doc.addEventListener('pointermove', function (e) {
      if (!st || e.pointerId !== st.id) return;
      st.dy = Math.max(0, e.clientY - st.y0);
      st.sh.style.transform = 'translateY(' + (U.reduced() ? 0 : st.dy) + 'px)';
      if (U.reduced()) st.sh.style.opacity = String(1 - Math.min(0.6, st.dy / 400));
    });
    function end(e) {
      if (!st || (e && e.pointerId !== st.id)) return;
      var s = st; st = null; s.sh.classList.remove('is-dragging'); s.sh.style.opacity = '';
      var v = s.dy / Math.max(1, performance.now() - s.t0);
      if (s.dy > s.sh.offsetHeight * 0.25 || (v > 0.6 && s.dy > 24)) DS.sheet.close(s.sh);
      else s.sh.style.transform = '';
    }
    doc.addEventListener('pointerup', end); doc.addEventListener('pointercancel', end);
  }

  /* ---------- Stepper ---------- */
  function stepperSet(st, v, quiet) {
    var min = +st.dataset.min || 0, max = st.dataset.max !== undefined ? +st.dataset.max : Infinity, step = +st.dataset.step || 1;
    v = U.clamp(Math.round(v / step) * step, min, max);
    var out = $('output', st), unit = st.dataset.unit;
    out.innerHTML = ''; out.appendChild(doc.createTextNode(v.toLocaleString()));
    if (unit) { var sm = doc.createElement('small'); sm.textContent = unit; out.appendChild(sm); }
    st.dataset.value = v;
    var b = $$('button', st); b[0].disabled = v <= min; b[1].disabled = v >= max;
    if (!quiet) { DS.haptic('tick'); DS.pop(out); emit(st, 'change', { value: v }); }
  }
  DS.stepper = stepperSet;

  /* ---------- Slider ---------- */
  function sliderUpdate(inp, quiet) {
    var min = +inp.min || 0, max = +inp.max || 100, v = +inp.value, wrap = inp.closest('.ds-slider');
    wrap.style.setProperty('--p', (v - min) / (max - min || 1));
    var out = $('output', wrap); if (out) out.textContent = v.toLocaleString() + (wrap.dataset.unit ? ' ' + wrap.dataset.unit : '');
    if (!quiet && inp._last !== undefined && inp._last !== v) DS.haptic('tick');
    inp._last = v;
  }

  /* ---------- Segmented control ---------- */
  function segSelect(seg, btn, quiet) {
    var bs = $$('button', seg), i = bs.indexOf(btn); if (i < 0) return;
    bs.forEach(function (b, j) { b.setAttribute('aria-checked', j === i ? 'true' : 'false'); b.tabIndex = j === i ? 0 : -1; });
    seg.style.setProperty('--n', bs.length); seg.style.setProperty('--i', i);
    if (!quiet) { DS.haptic('tick'); emit(seg, 'change', { index: i, value: btn.value || btn.textContent.trim() }); }
  }
  DS.seg = segSelect;
  function segInit(seg) {
    var bs = $$('button', seg); if (!$('.ds-seg-thumb', seg)) seg.insertAdjacentHTML('afterbegin', '<span class="ds-seg-thumb" aria-hidden="true"></span>');
    seg.setAttribute('role', 'radiogroup'); bs.forEach(function (b) { b.setAttribute('role', 'radio'); b.type = 'button'; });
    segSelect(seg, bs.filter(function (b) { return b.getAttribute('aria-checked') === 'true'; })[0] || bs[0], true);
  }

  /* ---------- Week strip ---------- */
  /* DS.week(el, days): days = [{ name: 'Mon', date: 8, p: 0.6, today, future, label }] */
  DS.week = function (el, days, sel) {
    el.innerHTML = days.map(function (d, i) {
      var cls = 'ds-day' + (d.today ? ' is-today' : '') + (d.future ? ' is-future' : '') + (d.p >= 1 ? ' is-met' : '');
      var lbl = (d.label || d.name + ' ' + d.date) + ', ' + Math.round((d.p || 0) * 100) + '% of goal';
      return '<button type="button" class="' + cls + '" aria-pressed="' + ((sel === undefined ? d.today : sel === i) ? 'true' : 'false') + '" aria-label="' + lbl + '"' + (d.future ? ' disabled' : '') + '>' +
        '<span class="ds-day-name" aria-hidden="true">' + d.name + '</span><span class="ds-ring" data-stroke="3.5"><span class="ds-ring-in" aria-hidden="true">' + d.date + '</span></span></button>';
    }).join('');
    $$('.ds-day', el).forEach(function (b, i) { DS.ring($('.ds-ring', b), days[i].p || 0); });
  };

  /* ---------- Swipe row ---------- */
  function swipeInit() {
    var st = null;
    doc.addEventListener('pointerdown', function (e) {
      var front = e.target.closest && e.target.closest('.ds-swipe-front'); if (!front || e.button > 0) return;
      var row = front.closest('.ds-swipe');
      st = { row: row, front: front, x0: e.clientX, y0: e.clientY, dx: 0, on: false, armed: false, id: e.pointerId, w: row.offsetWidth };
    });
    doc.addEventListener('pointermove', function (e) {
      if (!st || e.pointerId !== st.id) return;
      var dx = e.clientX - st.x0, dy = e.clientY - st.y0;
      if (!st.on) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { st = null; return; }
        if (Math.abs(dx) < 10) return;
        st.on = true; st.row.classList.add('is-dragging'); try { st.front.setPointerCapture(e.pointerId); } catch (x) {}
      }
      st.dx = dx;
      var lim = st.w * 0.85, shown = Math.sign(dx) * Math.min(Math.abs(dx), lim);
      st.front.style.transform = 'translateX(' + shown + 'px)';
      st.row.classList.toggle('is-right', dx > 0); st.row.classList.toggle('is-left', dx < 0);
      var armed = Math.abs(dx) > Math.max(80, st.w * 0.3);
      if (armed !== st.armed) { st.armed = armed; st.row.classList.toggle('is-armed', armed); DS.haptic('tick'); }
    });
    function end(e) {
      if (!st || (e && e.pointerId !== st.id)) return;
      var s = st; st = null; if (!s.on) return;
      s.row.classList.remove('is-dragging', 'is-armed');
      if (s.armed && s.dx > 0) { s.front.style.transform = ''; setTimeout(function () { s.row.classList.remove('is-right'); }, 220); swipeEdit(s.row); }
      else if (s.armed && s.dx < 0) swipeDelete(s.row);
      else { s.front.style.transform = ''; setTimeout(function () { s.row.classList.remove('is-right', 'is-left'); }, 220); }
    }
    doc.addEventListener('pointerup', end); doc.addEventListener('pointercancel', end);
    /* keyboard: Enter = edit, Delete / Backspace = delete */
    doc.addEventListener('keydown', function (e) {
      var f = e.target.closest && e.target.closest('.ds-swipe-front'); if (!f) return;
      if (e.key === 'Enter') { e.preventDefault(); swipeEdit(f.closest('.ds-swipe')); }
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); swipeDelete(f.closest('.ds-swipe')); }
    });
  }
  function swipeEdit(row) { DS.haptic('tap'); emit(row, 'ds-edit'); }
  function swipeDelete(row) {
    var parent = row.parentNode, next = row.nextSibling, front = $('.ds-swipe-front', row);
    DS.haptic('warn');
    if (!U.reduced()) front.style.transform = 'translateX(-100%)';
    emit(row, 'ds-delete');
    setTimeout(function () {
      DS.leave(row, function () {
        row.remove();
        row.classList.remove('is-left'); front.style.transform = ''; row.style.cssText = '';
        row.getAnimations && row.getAnimations().forEach(function (a) { a.cancel(); });
        DS.toast(row.getAttribute('data-deleted') || 'Deleted', {
          action: 'Undo', icon: 'trash',
          container: row._toastIn || undefined,
          onAction: function () { parent.insertBefore(row, next && next.parentNode === parent ? next : null); DS.enter(row); emit(row, 'ds-undo'); }
        });
      });
    }, U.reduced() ? 0 : 180);
  }

  /* ---------- Delegated clicks ---------- */
  var TAP = '.ds-btn,.ds-icon-btn,.ds-fab,.ds-tile,.ds-row-card,.ds-set-row,[data-haptic]';
  function clicks() {
    doc.addEventListener('click', function (e) {
      var t = e.target;
      if (!t.closest) return;
      /* stepper */
      var sb = t.closest('.ds-stepper button');
      if (sb) { var st = sb.closest('.ds-stepper'); stepperSet(st, (+st.dataset.value || 0) + (+sb.dataset.step || 1) * (+st.dataset.step || 1)); return; }
      /* segmented */
      var gb = t.closest('.ds-seg button'); if (gb) { segSelect(gb.closest('.ds-seg'), gb); return; }
      /* tabs */
      var tab = t.closest('.ds-tab');
      if (tab) {
        var bar = tab.closest('.ds-tabbar');
        $$('.ds-tab', bar).forEach(function (x) { var on = x === tab; if (on) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); setIconFill($('svg[data-name]', x), on); });
        DS.haptic('tap'); emit(tab, 'ds-tab', { tab: tab.dataset.tab }); return;
      }
      /* week day */
      var day = t.closest('.ds-day');
      if (day && !day.disabled) { $$('.ds-day', day.parentNode).forEach(function (d) { d.setAttribute('aria-pressed', d === day ? 'true' : 'false'); }); DS.haptic('tick'); emit(day, 'ds-day'); return; }
      /* chips: selectable ones toggle; in [data-single] groups only one is on */
      var chip = t.closest('.ds-chip');
      if (chip && !chip.disabled) {
        if (chip.hasAttribute('aria-pressed')) {
          var grp = chip.closest('[data-single]'), on = chip.getAttribute('aria-pressed') !== 'true';
          if (grp) { $$('.ds-chip[aria-pressed]', grp).forEach(function (c) { c.setAttribute('aria-pressed', 'false'); }); on = true; }
          chip.setAttribute('aria-pressed', on ? 'true' : 'false');
        }
        DS.haptic('tap'); return;
      }
      /* alert dismiss */
      var ac = t.closest('.ds-alert-close');
      if (ac) { var al = ac.closest('.ds-alert'); DS.haptic('tap'); DS.leave(al, function () { al.hidden = true; al.style.cssText = ''; al.getAnimations && al.getAnimations().forEach(function (a) { a.cancel(); }); emit(doc, 'ds-alert-dismiss', { id: al.id }); }); return; }
      /* search clear */
      var sc = t.closest('.ds-search .ds-icon-btn');
      if (sc) { var si = $('input', sc.closest('.ds-search')); si.value = ''; si.focus(); DS.haptic('tap'); emit(si, 'input'); return; }
      /* AI mic */
      var mic = t.closest('.ds-ai-mic');
      if (mic) { var l = !mic.classList.contains('is-listening'); mic.classList.toggle('is-listening', l); mic.setAttribute('aria-pressed', l ? 'true' : 'false'); DS.haptic('tap'); return; }
      /* sheets */
      var so = t.closest('[data-sheet-open]'); if (so) { DS.sheet.open(so.getAttribute('data-sheet-open')); return; }
      var scl = t.closest('[data-sheet-close]'); if (scl) { DS.sheet.close(scl); return; }
      if (t.classList.contains('ds-scrim')) { DS.sheet.close(t); return; }
      /* everything else that is tappable */
      var any = t.closest(TAP);
      if (any && !any.disabled && !any.classList.contains('is-loading')) DS.haptic(any.getAttribute('data-haptic') || 'tap');
    });
    doc.addEventListener('change', function (e) {
      if (e.target.matches && e.target.matches('.ds-switch input')) DS.haptic('tap');
    });
    doc.addEventListener('input', function (e) {
      var t = e.target;
      if (t.matches && t.matches('.ds-slider input[type="range"]')) sliderUpdate(t);
      if (t.matches && t.matches('.ds-ai-bar input')) { var s = $('.ds-ai-send', t.closest('.ds-ai-bar')); if (s) s.disabled = !t.value.trim(); }
    });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && openSheet) { DS.sheet.close(openSheet); return; }
      var gb = e.target.closest && e.target.closest('.ds-seg button');
      if (gb && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        var bs = $$('button', gb.closest('.ds-seg')), i = bs.indexOf(gb) + (e.key === 'ArrowRight' ? 1 : -1);
        if (bs[i]) { e.preventDefault(); bs[i].focus(); segSelect(gb.closest('.ds-seg'), bs[i]); }
      }
    });
  }

  /* ---------- Enhance markup already on the page ---------- */
  DS.enhance = function (ctx) {
    DS.mountIcons(ctx);
    $$('.ds-tab svg', ctx).forEach(function (svg) { var tab = svg.closest('.ds-tab'); if (tab && tab.dataset.icon) svg.setAttribute('data-name', tab.dataset.icon); });
    $$('.ds-tab[aria-current="page"] svg[data-name]', ctx).forEach(function (svg) { setIconFill(svg, true); });
    $$('.ds-ring[data-p]', ctx).forEach(function (r) { if (!r.querySelector('svg')) DS.ring(r, +r.getAttribute('data-p')); });
    $$('.ds-stepper', ctx).forEach(function (s) { stepperSet(s, +s.dataset.value || 0, true); });
    $$('.ds-slider input[type="range"]', ctx).forEach(function (i) { sliderUpdate(i, true); });
    $$('.ds-seg', ctx).forEach(segInit);
    $$('.ds-ai-bar', ctx).forEach(function (b) { var i = $('input', b), s = $('.ds-ai-send', b); if (i && s) s.disabled = !i.value.trim(); });
    $$('.ds-swipe-front', ctx).forEach(function (f) { if (!f.hasAttribute('tabindex')) f.tabIndex = 0; });
  };

  DS._inits.push(clicks, sheetDrag, swipeInit, function () { DS.enhance(doc); });
})(window);
