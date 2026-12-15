/***************************************************
  Naresh Suthar: experience layer
  Cursor, magnetic pull, tilt, spotlight, parallax, scroll choreography,
  ambient field (Canvas 2D) and the lazy WebGL universe.
  Progressive enhancement: every effect is optional and the page works
  without it. CSP-safe (no inline code, no eval).
***************************************************/
(function () {
  "use strict";

  var doc = document.documentElement;
  var mq = function (q) { return window.matchMedia ? window.matchMedia(q).matches : false; };
  var reduced = mq("(prefers-reduced-motion: reduce)");
  var fine = mq("(hover: hover) and (pointer: fine)");
  var conn = navigator.connection || {};
  var lowPower = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4 || !!conn.saveData;
  var script = document.currentScript;
  var BASE = script && script.src ? script.src.replace(/[^/]*$/, "") : "assets/js/";

  var raf = window.requestAnimationFrame.bind(window);
  var idle = window.requestIdleCallback || function (cb) { return setTimeout(cb, 300); };
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* ---------------------------------------------------------------
     Scroll-linked work (one rAF per scroll)
  --------------------------------------------------------------- */
  var progressBar = document.querySelector(".ns-progress");
  var parallaxEls = [].slice.call(document.querySelectorAll("[data-parallax]"));
  var timeline = document.querySelector("[data-timeline]");
  var tlItems = timeline ? [].slice.call(timeline.querySelectorAll(".ns-hack-item")) : [];
  var statement = document.querySelector("[data-words]");
  var words = [];

  if (statement && !reduced) {
    var KEY = /^(architecture|engineering|reliable|high-performing|real-world)/i;
    var text = statement.textContent.trim().replace(/\s+/g, " ");
    statement.textContent = "";
    var sr = document.createElement("span");
    sr.className = "sr-only";
    sr.textContent = text;
    statement.appendChild(sr);
    text.split(" ").forEach(function (w, i, arr) {
      var s = document.createElement("span");
      s.className = "ns-w" + (KEY.test(w) ? " is-key" : "");
      s.setAttribute("aria-hidden", "true");
      s.textContent = w;
      statement.appendChild(s);
      if (i < arr.length - 1) statement.appendChild(document.createTextNode(" "));
      words.push(s);
    });
  }

  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    raf(updateScroll);
  }
  function updateScroll() {
    ticking = false;
    var vh = window.innerHeight;
    var max = doc.scrollHeight - vh;
    if (progressBar) progressBar.style.setProperty("--progress", max > 0 ? (window.scrollY / max).toFixed(4) : 0);

    if (!reduced) {
      for (var i = 0; i < parallaxEls.length; i++) {
        var el = parallaxEls[i];
        var r = el.parentElement.getBoundingClientRect();
        if (r.bottom < -100 || r.top > vh + 100) continue;
        var speed = parseFloat(el.getAttribute("data-parallax")) || 0.08;
        var c = (r.top + r.height / 2 - vh / 2) / vh; // -1..1 around centre
        el.style.setProperty("--py", (c * speed * 100 - 6).toFixed(2) + "%");
      }
    }

    if (words.length) {
      var sr = statement.getBoundingClientRect();
      var p = clamp((vh * 0.85 - sr.top) / (sr.height + vh * 0.35), 0, 1);
      var lit = Math.round(p * words.length);
      for (var w = 0; w < words.length; w++) words[w].classList.toggle("is-lit", w < lit);
    }

    if (timeline) {
      var tr = timeline.getBoundingClientRect();
      var tp = clamp((vh * 0.6 - tr.top) / tr.height, 0, 1);
      timeline.style.setProperty("--tl", tp.toFixed(4));
      var line = tr.top + tr.height * tp;
      tlItems.forEach(function (it) {
        var node = it.querySelector(".ns-hack-node");
        if (node) it.classList.toggle("is-active", node.getBoundingClientRect().top < line);
      });
    }
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  /* No layout read at load: the initial state (nothing lit, progress 0) is
     already correct at the top of the page. Deep links get one pass later. */
  if (window.scrollY > 0 || location.hash) idle(updateScroll, { timeout: 1500 });

  /* ---------------------------------------------------------------
     Live IST clock (Naresh is based in India)
  --------------------------------------------------------------- */
  var clock = document.querySelector("[data-clock]");
  if (clock) {
    var fmt;
    try {
      fmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata", hour12: false });
    } catch (e) { fmt = null; }
    var tick = function () { if (fmt) clock.textContent = fmt.format(new Date()); };
    tick();
    setInterval(tick, 15000);
  }

  /* ---------------------------------------------------------------
     Rank numbers: scramble into place when visible
  --------------------------------------------------------------- */
  var ranks = [].slice.call(document.querySelectorAll("[data-rank]"));
  if (ranks.length && !reduced && "IntersectionObserver" in window) {
    var rankObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        rankObs.unobserve(en.target);
        var el = en.target, final = el.textContent, n = 0;
        var iv = setInterval(function () {
          n++;
          el.textContent = n > 14 ? final : "#" + (1 + Math.floor(Math.random() * 99));
          if (n > 14) clearInterval(iv);
        }, 45);
      });
    }, { threshold: 0.6 });
    ranks.forEach(function (r) { rankObs.observe(r); });
  }

  /* ---------------------------------------------------------------
     Ambient field (Canvas 2D): drifting light filaments that bend
     around the pointer. Used on touch / low-power devices, and on
     desktop until the WebGL universe takes over.
  --------------------------------------------------------------- */
  var field = document.getElementById("ns-field");
  var fieldApi = null;

  function startField() {
    if (!field || reduced || !field.getContext) return null;
    var ctx = field.getContext("2d");
    if (!ctx) return null;
    var small = window.innerWidth < 768 || !fine;
    var N = lowPower ? 70 : small ? 110 : 260;
    var step = small || lowPower ? 2 : 1; // 30fps on phones
    var W = 0, H = 0, ps = [], frame = 0, running = true, lastScroll = window.scrollY;
    var mx = -9999, my = -9999;
    var hues = [[255, 122, 51], [255, 170, 110], [92, 140, 255], [140, 110, 255], [246, 239, 227]];

    function size() {
      W = field.width = Math.ceil(window.innerWidth * (small ? 0.75 : 1));
      H = field.height = Math.ceil(window.innerHeight * (small ? 0.75 : 1));
    }
    function spawn(p) {
      p.x = Math.random() * W; p.y = Math.random() * H;
      p.z = 0.35 + Math.random() * 0.65;
      p.life = 120 + Math.random() * 260;
      p.c = hues[Math.random() < 0.62 ? (Math.random() < 0.6 ? 0 : 1) : 2 + Math.floor(Math.random() * 3)];
      return p;
    }
    size();
    for (var i = 0; i < N; i++) ps.push(spawn({}));

    function loop(now) {
      if (!running) return;
      raf(loop);
      if (++frame % step) return;
      var t = now * 0.00006;
      var sc = small ? 0.75 : 1;
      var dy = (window.scrollY - lastScroll) * sc;
      lastScroll = window.scrollY;

      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "rgba(0,0,0,0.075)";
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";
      ctx.lineWidth = 1;

      for (var i = 0; i < ps.length; i++) {
        var p = ps[i];
        var px = p.x, py = p.y;
        var a = Math.sin(p.x * 0.0021 + t * 1.8) * 1.7 + Math.cos(p.y * 0.0024 - t * 1.4) * 1.7 + Math.sin((p.x + p.y) * 0.0011 + t);
        var sp = (0.55 + p.z) * step;
        var vx = Math.cos(a) * sp, vy = Math.sin(a) * sp;
        var dx = p.x - mx, dy2 = p.y - my, d2 = dx * dx + dy2 * dy2, R = 190 * sc;
        var glow = 0;
        if (d2 < R * R) {
          var d = Math.sqrt(d2) || 1, f = 1 - d / R;
          vx += (-dy2 / d) * f * 3.2 * step + (dx / d) * f * 0.9;
          vy += (dx / d) * f * 3.2 * step + (dy2 / d) * f * 0.9;
          glow = f;
        }
        p.x += vx; p.y += vy - dy * p.z * 0.25;
        if (--p.life < 0 || p.x < -20 || p.x > W + 20 || p.y < -20 || p.y > H + 20) { spawn(p); continue; }
        var alpha = (0.1 + p.z * 0.22 + glow * 0.5) * Math.min(1, p.life / 60);
        ctx.strokeStyle = "rgba(" + p.c[0] + "," + p.c[1] + "," + p.c[2] + "," + alpha.toFixed(3) + ")";
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
    }

    window.addEventListener("resize", size, { passive: true });
    window.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch") return;
      mx = e.clientX * sc0(); my = e.clientY * sc0();
    }, { passive: true });
    function sc0() { return small ? 0.75 : 1; }
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) running = false;
      else if (!running && fieldApi && !fieldApi.retired) { running = true; raf(loop); }
    });
    field.classList.add("is-live");
    raf(loop);
    return {
      retired: false,
      stop: function () { running = false; this.retired = true; field.classList.remove("is-live"); },
      pause: function () { running = false; },
      resume: function () { if (!this.retired && !running && !document.hidden) { running = true; raf(loop); } },
    };
  }

  /* ---------------------------------------------------------------
     Custom cursor (fine pointers only)
  --------------------------------------------------------------- */
  var cursor = null;
  var setCursorLabel = function () {};

  function startCursor() {
    if (!fine || reduced) return;
    cursor = document.createElement("div");
    cursor.className = "ns-cursor";
    cursor.setAttribute("aria-hidden", "true");
    cursor.innerHTML = '<div class="ns-cursor-ring"><span class="ns-cursor-shape"></span><span class="ns-cursor-label"></span></div><div class="ns-cursor-dot"></div>';
    document.body.appendChild(cursor);
    doc.classList.add("has-cursor");

    var ring = cursor.querySelector(".ns-cursor-ring");
    var dot = cursor.querySelector(".ns-cursor-dot");
    var label = cursor.querySelector(".ns-cursor-label");
    var x = -100, y = -100, rx = -100, ry = -100, on = false, ext = null;
    var STATES = ["is-link", "is-label", "is-text", "is-hidden"];

    function setState(state, text) {
      STATES.forEach(function (s) { cursor.classList.toggle(s, s === state); });
      if (state === "is-label") label.textContent = text || "";
    }
    setCursorLabel = function (text) {
      ext = text;
      if (text) setState("is-label", text);
      else resolve(lastTarget);
    };

    var lastTarget = null;
    function resolve(t) {
      lastTarget = t;
      if (ext) return setState("is-label", ext);
      if (!t || !t.closest) return setState("");
      var lab = t.closest("[data-cursor]");
      if (lab) return setState("is-label", lab.getAttribute("data-cursor"));
      if (t.closest("input, textarea, select, [contenteditable]")) return setState("is-hidden");
      if (t.closest("a, button, label[for], summary, [role='button']")) return setState("is-link");
      if (t.closest("p, h1, h2, h3, h4, li, dd, dt") && !t.closest(".ns-band")) return setState("is-text");
      setState("");
    }

    window.addEventListener("pointermove", function (e) {
      if (e.pointerType !== "mouse") return;
      x = e.clientX; y = e.clientY;
      if (!on) { on = true; rx = x; ry = y; cursor.classList.add("is-on"); }
    }, { passive: true });
    document.addEventListener("pointerover", function (e) { if (e.pointerType === "mouse") resolve(e.target); });
    document.addEventListener("pointerdown", function () { cursor.classList.add("is-press"); });
    document.addEventListener("pointerup", function () { cursor.classList.remove("is-press"); });
    document.documentElement.addEventListener("mouseleave", function () { on = false; cursor.classList.remove("is-on"); });

    (function loop() {
      raf(loop);
      rx += (x - rx) * 0.2;
      ry += (y - ry) * 0.2;
      dot.style.transform = "translate3d(" + x + "px," + y + "px,0)";
      ring.style.transform = "translate3d(" + rx.toFixed(1) + "px," + ry.toFixed(1) + "px,0)";
    })();
  }

  /* Expose for exe.js (moves the cursor into its dialog) */
  window.NSFX = {
    cursorEl: function () { return cursor; },
    setCursorLabel: function (t) { setCursorLabel(t); },
    pauseAmbient: function () { fieldApi && fieldApi.pause(); universe && universe.pause && universe.pause(); },
    resumeAmbient: function () { fieldApi && fieldApi.resume(); universe && universe.resume && universe.resume(); },
  };

  /* ---------------------------------------------------------------
     Magnetic, tilt and spotlight (fine pointers only)
  --------------------------------------------------------------- */
  function startPointerFx() {
    if (!fine || reduced) return;

    [].forEach.call(document.querySelectorAll("[data-magnetic]"), function (el) {
      el.addEventListener("pointermove", function (e) {
        var r = el.getBoundingClientRect();
        var dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        el.style.translate = (dx * 0.28).toFixed(1) + "px " + (dy * 0.38).toFixed(1) + "px";
        if (el.classList.contains("ns-btn--ghost")) {
          el.style.setProperty("--bx", ((e.clientX - r.left) / r.width * 100).toFixed(1) + "%");
          el.style.setProperty("--by", ((e.clientY - r.top) / r.height * 100).toFixed(1) + "%");
        }
      });
      el.addEventListener("pointerleave", function () { el.style.translate = ""; });
    });

    [].forEach.call(document.querySelectorAll("[data-tilt]"), function (el) {
      var max = el.classList.contains("ns-case-stage") ? 7 : 9;
      el.addEventListener("pointermove", function (e) {
        var r = el.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        el.classList.add("is-tilting");
        el.style.setProperty("--ry", ((px - 0.5) * max * 2).toFixed(2) + "deg");
        el.style.setProperty("--rx", ((0.5 - py) * max * 2).toFixed(2) + "deg");
        el.style.setProperty("--sx", (px * 100).toFixed(1) + "%");
        el.style.setProperty("--sy", (py * 100).toFixed(1) + "%");
      });
      el.addEventListener("pointerleave", function () {
        el.classList.remove("is-tilting");
        el.style.setProperty("--rx", "0deg");
        el.style.setProperty("--ry", "0deg");
      });
    });

    [].forEach.call(document.querySelectorAll("[data-spotlight]"), function (el) {
      el.addEventListener("pointermove", function (e) {
        var r = el.getBoundingClientRect();
        el.style.setProperty("--sx", (e.clientX - r.left).toFixed(0) + "px");
        el.style.setProperty("--sy", (e.clientY - r.top).toFixed(0) + "px");
      });
    });

    /* Depth: hero chips drift against the pointer */
    var scope = document.querySelector("[data-depth-scope]");
    if (scope) {
      var chips = [].slice.call(scope.querySelectorAll("[data-depth]"));
      window.addEventListener("pointermove", function (e) {
        var cx = e.clientX / window.innerWidth - 0.5, cy = e.clientY / window.innerHeight - 0.5;
        chips.forEach(function (c) {
          var d = parseFloat(c.getAttribute("data-depth")) || 20;
          c.style.setProperty("--dx", (-cx * d).toFixed(1) + "px");
          c.style.setProperty("--dy", (-cy * d).toFixed(1) + "px");
        });
      }, { passive: true });
    }

    /* Clicking a project stage opens its primary link */
    [].forEach.call(document.querySelectorAll(".ns-case-stage"), function (stage) {
      stage.addEventListener("click", function () {
        var a = stage.parentElement.querySelector(".ns-case-links a");
        if (a) a.click();
      });
    });
  }

  /* ---------------------------------------------------------------
     WebGL universe: desktop-class devices, loaded on first interaction
  --------------------------------------------------------------- */
  var universe = null;
  function canWebGL() {
    try {
      var c = document.createElement("canvas");
      return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
    } catch (e) { return false; }
  }

  function loadUniverse() {
    if (universe || reduced || !fine || lowPower || window.innerWidth < 992 || !canWebGL()) return;
    universe = { pending: true };
    var env = document.querySelector(".ns-env");
    var canvas = document.createElement("canvas");
    canvas.className = "ns-universe";
    env.insertBefore(canvas, env.querySelector(".ns-env-grain"));

    var projects = [].map.call(document.querySelectorAll(".ns-case"), function (a) {
      var h = a.querySelector(".ns-case-title");
      return { id: h ? h.id : "", title: h ? h.textContent.trim() : "", color: getComputedStyle(a).getPropertyValue("--p").trim() || "#ff6a1a" };
    });
    var stageMap = [
      ["hero-heading", 0], ["about", 1], ["projects", 1], ["experience", 2], ["achievements", 2],
      ["hackathons", 3], ["certificates", 3], ["skills", 4], ["contact", 4],
    ];
    var sections = stageMap.map(function (s) {
      var el = document.getElementById(s[0]);
      return { el: el && (el.closest("section") || el), stage: s[1] };
    }).filter(function (s) { return s.el; });

    import(BASE + "universe.min.js").then(function (mod) {
      var api = mod.start({
        canvas: canvas,
        projects: projects,
        sections: sections,
        onHover: function (p) { setCursorLabel(p ? "Interact" : null); },
      });
      universe = api;
      canvas.classList.add("is-live");
      doc.classList.add("has-universe");
      if (fieldApi) setTimeout(function () { fieldApi.stop(); }, 900);
    }).catch(function () {
      canvas.remove();
      universe = null;
    });
  }

  function onFirstIntent() {
    ["pointermove", "scroll", "keydown", "wheel"].forEach(function (ev) { window.removeEventListener(ev, onFirstIntent); });
    idle(loadUniverse, { timeout: 1200 });
  }

  /* ---------------------------------------------------------------
     Boot: effects start after load, off the critical path
  --------------------------------------------------------------- */
  /* The ambient field and the WebGL universe start on the visitor's first
     interaction (pointer, touch, scroll, key). Until then the static CSS
     environment is shown, so first paint and load stay light. */
  var fieldStarted = false;
  function startAmbient() {
    if (fieldStarted) return;
    fieldStarted = true;
    idle(function () { fieldApi = startField(); }, { timeout: 600 });
  }
  function boot() {
    startCursor();
    startPointerFx();
    var first = function () {
      ["pointermove", "pointerdown", "touchstart", "scroll", "keydown", "wheel"].forEach(function (ev) { window.removeEventListener(ev, first); });
      startAmbient();
    };
    ["pointermove", "pointerdown", "touchstart", "scroll", "keydown", "wheel"].forEach(function (ev) { window.addEventListener(ev, first, { passive: true }); });
    ["pointermove", "scroll", "keydown", "wheel"].forEach(function (ev) { window.addEventListener(ev, onFirstIntent, { passive: true }); });
  }
  if (document.readyState === "complete") boot();
  else window.addEventListener("load", boot);
})();
