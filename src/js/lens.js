/* The Cutaway lens controller. Drives every [data-lens] surface:
   pointer-follow with inertia, idle Lissajous drift on the portrait,
   annotations, touch slider, System view sweep. The CSS fallback (blueprint
   image + radial mask) works on its own; WebGL (lens-gl.js) upgrades the
   system layer to a live Sobel rendering on capable devices. */

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2); // power3.inOut

export function initLens({ prefs, idle }) {
  const els = [...document.querySelectorAll("[data-lens]")];
  if (!els.length) return;
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const S = els.map((el) => {
    const hero = !!el.closest(".hero");
    const notes = [...el.querySelectorAll(".lens__note")].map((n) => ({ el: n, x: +n.style.getPropertyValue("--nx"), y: +n.style.getPropertyValue("--ny") }));
    return { el, hero, notes, w: 1, h: 1, x: 0.62, y: 0.38, tx: 0.62, ty: 0.38, r: 0, rBase: 0, hover: false, touched: false, visible: false, slide: 0, tween: null, gl: null };
  });
  let gl = null, raf = 0, t0 = performance.now();

  const measure = (s) => { const r = s.el.getBoundingClientRect(); s.w = r.width || 1; s.h = r.height || 1; };
  const full = (s) => Math.hypot(s.w, s.h);
  const idleR = (s) => (s.hero && !s.touched && fine ? 0.16 * s.w : 0);
  const restR = (s) => (prefs.system ? full(s) : s.hover ? 0.24 * s.w : s.slide > 0 ? (s.slide / 100) * full(s) : idleR(s));

  function tweenTo(s, to, ms = 700) {
    s.tween = { from: s.r, to, t: performance.now(), ms: prefs.reduced ? 1 : ms };
    kick();
  }

  function frame(now) {
    raf = 0;
    let busy = false;
    for (const s of S) {
      if (!s.visible) continue;
      // idle drift: slow Lissajous until the first pointer move (static under reduced motion)
      if (s.hero && !s.touched && !prefs.system && s.slide === 0) {
        if (!prefs.reduced) { const t = (now - t0) / 1000; s.tx = 0.5 + 0.2 * Math.sin((2 * Math.PI * t) / 14); s.ty = 0.5 + 0.18 * Math.sin((4 * Math.PI * t) / 14 + 1); busy = true; }
        else { s.tx = 0.62; s.ty = 0.38; }
      }
      const k = prefs.reduced ? 1 : 0.12;
      s.x += (s.tx - s.x) * k; s.y += (s.ty - s.y) * k;
      if (Math.abs(s.tx - s.x) + Math.abs(s.ty - s.y) > 0.0005) busy = true;
      if (s.tween) {
        const p = Math.min(1, (now - s.tween.t) / s.tween.ms);
        s.r = s.tween.from + (s.tween.to - s.tween.from) * ease(p);
        if (p >= 1) s.tween = null; else busy = true;
      } else {
        const want = restR(s);
        s.r += (want - s.r) * (prefs.reduced ? 1 : 0.2);
        if (Math.abs(want - s.r) > 0.3) busy = true; else s.r = want;
      }
      paint(s);
    }
    if (busy) raf = requestAnimationFrame(frame);
  }
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }

  function paint(s) {
    const st = s.el.style;
    st.setProperty("--lx", s.x.toFixed(4)); st.setProperty("--ly", s.y.toFixed(4)); st.setProperty("--lr", `${s.r.toFixed(1)}px`);
    const isFull = s.r >= full(s) * 0.98;
    s.el.classList.toggle("is-on", s.r > 2);
    s.el.classList.toggle("is-full", isFull);
    for (const n of s.notes) {
      const d = Math.hypot((n.x - s.x) * s.w, (n.y - s.y) * s.h);
      n.el.classList.toggle("is-on", d < s.r * 0.95);
    }
    if (s.gl) s.gl.draw(s);
  }

  /* visibility + size */
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    const s = S.find((x) => x.el === e.target);
    s.visible = e.isIntersecting; if (s.visible) { measure(s); kick(); }
  }), { rootMargin: "100px" });
  const ro = new ResizeObserver((es) => es.forEach((e) => { const s = S.find((x) => x.el === e.target); measure(s); if (s.visible) { if (!s.tween) s.r = restR(s); paint(s); } }));
  S.forEach((s) => { io.observe(s.el); ro.observe(s.el); });

  /* pointer: follow with inertia; click locks System view */
  if (fine) for (const s of S) {
    const pos = (e) => { const r = s.el.getBoundingClientRect(); s.tx = (e.clientX - r.left) / r.width; s.ty = (e.clientY - r.top) / r.height; };
    s.el.addEventListener("pointerenter", (e) => { s.touched = true; s.hover = true; pos(e); if (prefs.reduced) { s.x = s.tx; s.y = s.ty; } kick(); });
    s.el.addEventListener("pointermove", (e) => { pos(e); kick(); });
    s.el.addEventListener("pointerleave", () => { s.hover = false; kick(); });
    s.el.addEventListener("click", () => document.querySelector("[data-system-toggle]")?.click());
  }

  /* touch: Product ⟷ System slider (drag, tap, keyboard arrows) */
  for (const s of S) {
    const input = s.el.querySelector("[data-lens-slider]");
    if (!input) continue;
    input.addEventListener("input", () => { s.slide = +input.value; s.tx = 0.5; s.ty = 0.5; s.touched = true; kick(); });
    if (s.hero && !fine && !prefs.reduced) {
      // one-time hint: the reveal opens a little and closes again
      setTimeout(() => {
        const start = performance.now();
        const hint = (t) => { if (s.touched) return; const p = Math.min(1, (t - start) / 2400); s.slide = Math.sin(p * Math.PI) * 28; s.tx = 0.5; s.ty = 0.5; kick(); if (p < 1) requestAnimationFrame(hint); else s.slide = 0; };
        requestAnimationFrame(hint);
      }, 900);
    }
  }

  /* System view: every surface sweeps open over 700ms (power3.inOut) */
  document.addEventListener("ns:system", () => S.forEach((s) => { measure(s); tweenTo(s, restR(s)); }));
  document.addEventListener("ns:motion", kick);
  S.forEach((s) => { measure(s); s.r = restR(s); paint(s); });
  kick();

  /* WebGL upgrade: lazy, after first paint, only on capable devices */
  const capable = () => {
    if (new URLSearchParams(location.search).has("gl")) return true;
    if (!fine) return false; // touch devices use the slider + CSS blueprint (same UX, no GPU upload)
    if (navigator.connection?.saveData) return false;
    if ((navigator.hardwareConcurrency || 4) < 4 || (navigator.deviceMemory || 4) < 4) return false;
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl") || c.getContext("experimental-webgl"));
  };
  const fpsProbe = () => new Promise((res) => {
    let n = 0; const start = performance.now();
    const f = (t) => { n++; if (t - start < 1000) requestAnimationFrame(f); else res(n / ((t - start) / 1000)); };
    requestAnimationFrame(f);
  });
  const afterLoad = (fn) => (document.readyState === "complete" ? fn() : addEventListener("load", fn, { once: true }));
  const glSurfaces = S.filter((s) => s.el.dataset.system !== "photo"); // photo-backed System layers stay as-is
  afterLoad(() => idle(async () => {
    if (!glSurfaces.length || !capable()) return;
    const fps = await fpsProbe();
    const force = new URLSearchParams(location.search).has("gl"); // QA override
    if (fps < 40 && !force) return; // low tier keeps the CSS fallback
    try {
      const { createLensGL } = await import("./lens-gl.js");
      gl = createLensGL({
        dpr: Math.min(devicePixelRatio || 1, fine ? 1.75 : 1.5),
        onLost: () => S.forEach((s) => { s.gl = null; s.el.classList.remove("is-gl"); s.el.querySelector(".lens__gl")?.remove(); }),
      });
      if (!gl) return;
      // attach each surface as its own image arrives (lazy images load on approach)
      glSurfaces.forEach((s) => gl.attach(s).then((v) => { if (v) { s.gl = v; s.el.classList.add("is-gl"); paint(s); } }).catch(() => {}));
      document.addEventListener("visibilitychange", () => { if (!document.hidden) kick(); });
    } catch (err) { /* shader or context failure: CSS fallback stays */ }
  }, { timeout: 3000 }));
}
