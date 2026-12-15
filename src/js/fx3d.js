/* 3D layer, drawn with plain 2D canvas and CSS (no library):
   - field(): a perspective dot terrain behind the page. It rolls toward the
     viewer as you scroll, lifts around the pointer and ripples on click.
   - globe(): the evidenced stack as a sphere of names. Drag to spin; pointing
     at a name shows the projects that use it.
   - tilt(): cards and screenshots lean toward the pointer, with a soft glare;
     hero layers drift at different depths.
   Every part is decorative (aria-hidden) and respects reduced motion. */

const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const fine = () => matchMedia("(hover: hover) and (pointer: fine)").matches;
// colours follow the theme (light default, optional midnight)
let INK = "15,19,32", ULTRA = "42,61,255";
const palette = () => { const m = document.documentElement.classList.contains("midnight"); INK = m ? "238,237,230" : "15,19,32"; ULTRA = m ? "143,155,255" : "42,61,255"; };
palette();
document.addEventListener("ns:theme", palette);

/* ---------------------------------------------------------------- field */
export function field({ prefs }) {
  const cv = document.createElement("canvas");
  cv.className = "bgfield"; cv.setAttribute("aria-hidden", "true");
  const host = document.querySelector(".hero");
  if (!host) return;
  host.prepend(cv);
  const ctx = cv.getContext("2d");
  const hover = fine();
  let W = 0, H = 0, cols = 0, rows = 0, raf = 0, last = 0, running = false, inView = true, box = null;
  let mx = -9999, my = -9999, sx = -9999, sy = -9999, yaw = 0, tyaw = 0;
  const ripples = [];

  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    W = host.clientWidth; H = host.clientHeight; box = null;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cols = W < 700 ? 24 : 44; rows = W < 700 ? 20 : 26;
  };

  // buckets: one path per (colour, alpha step) keeps fill calls few
  const STEPS = 8;
  const dots = [[], []].map(() => Array.from({ length: STEPS }, () => []));
  const prev = new Float32Array(128 * 2), cur = new Float32Array(128 * 2);

  function draw(t) {
    ctx.clearRect(0, 0, W, H);
    const sys = document.documentElement.classList.contains("system");
    const horizon = H * 0.3, f = H * 0.95, camH = 150;
    const zNear = 70, zFar = 1700, dz = (zFar - zNear) / rows, span = Math.max(1300, W * 1.1);
    const scroll = t * 0.02, zoff = scroll % dz, rowShift = Math.floor(scroll / dz); // slow drift toward the viewer
    for (const c of dots) for (const b of c) b.length = 0;
    const lines = [];
    const live = ripples.filter((r) => t - r.t0 < 1800);
    ripples.length = 0; ripples.push(...live);
    const R2 = 2 * 130 * 130;

    for (let r = rows; r >= 0; r--) {
      const z = zNear + r * dz - zoff;
      if (z < 30) continue;
      const wz = (r + rowShift) * dz; // world z of this row, stable while scrolling
      const depth = 1 - z / zFar;
      const fade = Math.min(1, Math.pow(depth, 1.8) * 1.5) * Math.min(1, (z - 30) / 80);
      let lp = null;
      for (let c = 0; c <= cols; c++) {
        const x = -span + (c / cols) * span * 2;
        let y = Math.sin(x * 0.0038 + t * 0.00055) * 24
              + Math.cos(wz * 0.0042 - t * 0.0005) * 28
              + Math.sin((x * 0.6 + wz) * 0.0021 + t * 0.0003) * 16;
        const px = W / 2 + (x + yaw * z) * f / z;
        let py = horizon + (camH - y) * f / z;
        let glow = 0;
        if (hover) {
          const d2 = (px - sx) ** 2 + (py - sy) ** 2;
          glow = Math.exp(-d2 / R2);
          py -= glow * 34;
        }
        for (const rp of live) {
          const a = (t - rp.t0) / 1800, rad = a * Math.max(W, H) * 0.8;
          const d = Math.hypot(px - rp.x, py - rp.y), e = Math.exp(-((d - rad) ** 2) / 2600) * (1 - a);
          py -= e * 22; glow = Math.max(glow, e * 0.9);
        }
        cur[c * 2] = px; cur[c * 2 + 1] = py;
        if (px < -20 || px > W + 20 || py < -20 || py > H + 20) { lp = null; continue; }
        const a = Math.min(1, fade * 0.32 + glow * 0.55);
        const blue = sys || glow > 0.12 ? 1 : 0;
        const size = 0.7 + depth * 1.7 + glow * 1.8;
        dots[blue][Math.min(STEPS - 1, (a * STEPS) | 0)].push(px - size / 2, py - size / 2, size);
        if (lp && fade > 0.05) lines.push(fade, lp[0], lp[1], px, py);
        if (r < rows && fade > 0.05) { const qx = prev[c * 2], qy = prev[c * 2 + 1]; if (qy > -20 && qy < H + 20) lines.push(fade, qx, qy, px, py); }
        lp = [px, py];
      }
      prev.set(cur);
    }
    // mesh lines, faint, grouped by depth
    ctx.lineWidth = 1;
    for (let s = 1; s <= 4; s++) {
      ctx.beginPath();
      for (let i = 0; i < lines.length; i += 5) { const k = Math.min(4, Math.ceil(lines[i] * 4)); if (k !== s) continue; ctx.moveTo(lines[i + 1], lines[i + 2]); ctx.lineTo(lines[i + 3], lines[i + 4]); }
      ctx.strokeStyle = `rgba(${sys ? ULTRA : INK},${(s / 4) * 0.07})`; ctx.stroke();
    }
    for (let b = 0; b < 2; b++) for (let s = 0; s < STEPS; s++) {
      const arr = dots[b][s]; if (!arr.length) continue;
      ctx.beginPath();
      for (let i = 0; i < arr.length; i += 3) ctx.rect(arr[i], arr[i + 1], arr[i + 2], arr[i + 2]);
      ctx.fillStyle = `rgba(${b ? ULTRA : INK},${((s + 1) / STEPS).toFixed(3)})`; ctx.fill();
    }
  }

  // ~30 fps, and only while the hero is on screen and the tab is visible
  const loop = (t) => {
    raf = requestAnimationFrame(loop);
    if (t - last < 32) return;
    last = t;
    sx += (mx - sx) * 0.2; sy += (my - sy) * 0.2; yaw += (tyaw - yaw) * 0.08;
    draw(t);
  };
  const start = () => { if (running || !hover || prefs.reduced || document.hidden || !inView) return; running = true; raf = requestAnimationFrame(loop); };
  const stop = () => { if (running) { running = false; cancelAnimationFrame(raf); } };
  const at = (e) => { box ||= cv.getBoundingClientRect(); return [e.clientX - box.left, e.clientY - box.top]; };

  new ResizeObserver(() => { resize(); if (!running) draw(0); }).observe(host);
  addEventListener("scroll", () => { box = null; }, { passive: true });
  new IntersectionObserver(([e]) => { inView = e.isIntersecting; inView ? start() : stop(); }).observe(host);
  if (hover) {
    host.addEventListener("pointermove", (e) => { [mx, my] = at(e); if (sx < -999) { sx = mx; sy = my; } tyaw = (mx / W - 0.5) * -0.35; }, { passive: true });
    host.addEventListener("pointerleave", () => { mx = my = -9999; tyaw = 0; });
    host.addEventListener("pointerdown", (e) => { if (running && !e.target.closest("a, button, input, .lens")) { const [x, y] = at(e); ripples.push({ x, y, t0: performance.now() }); } }, { passive: true });
  }
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
  document.addEventListener("ns:motion", () => (prefs.reduced ? (stop(), draw(0)) : start()));
  document.addEventListener("ns:system", () => { if (!running) draw(0); });
  document.addEventListener("ns:theme", () => { if (!running) draw(0); });
  resize(); draw(0); start(); // touch screens and reduced motion get one still frame
}

/* ---------------------------------------------------------------- globe */
export function globe({ prefs }) {
  for (const cv of $$(".globe__cv")) {
    let data; try { data = JSON.parse(cv.dataset.globe); } catch { continue; }
    const box = cv.parentElement, cap = box.querySelector(".globe__cap"), idleCap = cap.textContent;
    const ctx = cv.getContext("2d");
    const n = data.length, gold = Math.PI * (3 - Math.sqrt(5));
    const pts = data.map((d, i) => { const y = 1 - ((i + 0.5) / n) * 2, r = Math.sqrt(1 - y * y), th = i * gold; return { ...d, x: Math.cos(th) * r, y, z: Math.sin(th) * r }; });
    const rings = [];
    for (const lat of [-0.6, 0, 0.6]) { const r = Math.sqrt(1 - lat * lat); rings.push(Array.from({ length: 73 }, (_, k) => [Math.cos((k / 72) * Math.PI * 2) * r, lat, Math.sin((k / 72) * Math.PI * 2) * r])); }
    for (let m = 0; m < 6; m++) { const a = (m / 6) * Math.PI; rings.push(Array.from({ length: 73 }, (_, k) => { const b = (k / 72) * Math.PI * 2; return [Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a)]; })); }

    let S = 0, ax = -0.35, ay = 0, vx = 0, vy = 0.004, drag = null, px = -1, py = -1, active = null, visible = false, raf = 0;
    const resize = () => { const dpr = Math.min(devicePixelRatio || 1, 2); S = cv.clientWidth; cv.width = cv.height = Math.round(S * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    const rot = (x, y, z) => {
      const cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax);
      const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
      return [x1, y * cx - z1 * sx, y * sx + z1 * cx];
    };
    const proj = ([x, y, z]) => { const R = S * 0.36, k = 2.6 / (2.6 - z); return [S / 2 + x * R * k, S / 2 + y * R * k, z]; };

    function draw() {
      ctx.clearRect(0, 0, S, S);
      const sys = document.documentElement.classList.contains("system");
      // halo
      const g = ctx.createRadialGradient(S / 2, S / 2, S * 0.05, S / 2, S / 2, S * 0.48);
      g.addColorStop(0, `rgba(${ULTRA},.10)`); g.addColorStop(1, `rgba(${ULTRA},0)`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      ctx.lineWidth = 1;
      for (const ring of rings) {
        let last = null;
        for (const p of ring) {
          const q = proj(rot(...p));
          if (last) { ctx.beginPath(); ctx.moveTo(last[0], last[1]); ctx.lineTo(q[0], q[1]); ctx.strokeStyle = `rgba(${sys ? ULTRA : INK},${q[2] > 0 ? 0.16 : 0.05})`; ctx.stroke(); }
          last = q;
        }
      }
      const shown = pts.map((p) => { const q = proj(rot(p.x, p.y, p.z)); return { p, x: q[0], y: q[1], z: q[2] }; }).sort((a, b) => a.z - b.z);
      // hover target: nearest front-facing name
      if (!drag && px >= 0) {
        let best = null, bd = 34 * 34;
        for (const s of shown) { if (s.z < 0) continue; const d = (s.x - px) ** 2 + (s.y - py) ** 2; if (d < bd) { bd = d; best = s.p; } }
        if (best !== active) { active = best; cap.textContent = active ? `${active.t} → ${active.p.join(", ")}` : idleCap; box.classList.toggle("is-hot", !!active); }
      }
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      for (const s of shown) {
        const d = (s.z + 1) / 2, on = s.p === active;
        const size = Math.round(10 + d * 7 + (on ? 3 : 0));
        ctx.font = `500 ${size}px "Geist Mono", ui-monospace, monospace`;
        const a = on ? 1 : 0.18 + d * 0.82;
        if (on) {
          const w = ctx.measureText(s.p.t).width + 18;
          ctx.fillStyle = `rgb(${ULTRA})`; ctx.fillRect(s.x - w / 2, s.y - size * 0.9, w, size * 1.8);
          ctx.fillStyle = INK === "15,19,32" ? "#F3F2ED" : "#161D33";
        } else ctx.fillStyle = `rgba(${sys ? ULTRA : INK},${a.toFixed(3)})`;
        ctx.fillText(s.p.t, s.x, s.y);
        if (!on && s.z > 0.2) { ctx.fillStyle = `rgba(${ULTRA},${a})`; ctx.fillRect(s.x - 1.5, s.y - size * 0.95, 3, 3); }
      }
    }
    const loop = () => {
      if (!drag) {
        const auto = prefs.reduced || active ? 0 : 0.0035;
        vy += (auto - vy) * 0.02; vx *= 0.95;
        ay += vy; ax = Math.max(-1.2, Math.min(1.2, ax + vx));
      }
      draw();
      raf = visible && (!prefs.reduced || drag || Math.abs(vy) + Math.abs(vx) > 1e-4) ? requestAnimationFrame(loop) : 0;
    };
    const kick = () => { if (!raf && visible) raf = requestAnimationFrame(loop); };
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) kick(); }).observe(cv);
    new ResizeObserver(() => { resize(); draw(); }).observe(cv);
    const at = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); box.classList.add("is-drag"); kick(); });
    cv.addEventListener("pointermove", (e) => {
      [px, py] = at(e);
      if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY }; vy = dx * 0.006; vx = dy * 0.006; ay += vy; ax = Math.max(-1.2, Math.min(1.2, ax + vx)); }
      kick();
    });
    const end = () => { drag = null; box.classList.remove("is-drag"); kick(); };
    cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
    cv.addEventListener("pointerleave", () => { px = py = -1; active = null; cap.textContent = idleCap; box.classList.remove("is-hot"); kick(); });
    // tapping a name traces it in the stack map below
    cv.addEventListener("click", () => {
      if (!active) return;
      const node = [...document.querySelectorAll(".map__node[data-t]")].find((m) => m.dataset.t === active.t);
      if (node && node.getBoundingClientRect().width) { node.focus({ preventScroll: true }); node.scrollIntoView({ block: "center", behavior: prefs.reduced ? "auto" : "smooth" }); }
    });
    document.addEventListener("ns:motion", kick);
    document.addEventListener("ns:system", () => draw());
    document.addEventListener("ns:theme", () => draw());
    resize(); draw();
  }
}

/* ---------------------------------------------------------------- tilt */
export function tilt({ prefs }) {
  if (!fine()) return;
  const sets = [[".case .device", 7], [".team__item article", 7], [".hero__latest", 12], [".stats > div", 10]];
  for (const [sel, max] of sets) for (const el of $$(sel)) {
    el.classList.add("tilt");
    const glare = document.createElement("span"); glare.className = "tilt__glare"; glare.setAttribute("aria-hidden", "true"); el.append(glare);
    let tx = 0, ty = 0, x = 0, y = 0, raf = 0;
    const loop = () => {
      x += (tx - x) * 0.14; y += (ty - y) * 0.14;
      const m = Math.hypot(x, y);
      el.style.rotate = m < 0.002 ? "" : `${(-y / m).toFixed(3)} ${(x / m).toFixed(3)} 0 ${(m * max).toFixed(2)}deg`;
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.002 ? requestAnimationFrame(loop) : 0;
    };
    el.addEventListener("pointermove", (e) => {
      if (prefs.reduced) return;
      const r = el.getBoundingClientRect();
      const u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height;
      tx = u - 0.5; ty = v - 0.5;
      el.style.setProperty("--gx", (u * 100).toFixed(1) + "%"); el.style.setProperty("--gy", (v * 100).toFixed(1) + "%");
      el.classList.add("is-tilting");
      if (!raf) raf = requestAnimationFrame(loop);
    });
    el.addEventListener("pointerleave", () => { tx = ty = 0; el.classList.remove("is-tilting"); if (!raf) raf = requestAnimationFrame(loop); });
  }
  // hero depth: photo-side layers drift against the pointer
  const hero = document.querySelector(".hero");
  if (hero) {
    let raf = 0, tx = 0, ty = 0, x = 0, y = 0;
    const loop = () => { x += (tx - x) * 0.08; y += (ty - y) * 0.08; hero.style.setProperty("--hx", x.toFixed(4)); hero.style.setProperty("--hy", y.toFixed(4)); raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.001 ? requestAnimationFrame(loop) : 0; };
    hero.addEventListener("pointermove", (e) => { if (prefs.reduced) return; tx = e.clientX / innerWidth - 0.5; ty = e.clientY / innerHeight - 0.5; if (!raf) raf = requestAnimationFrame(loop); });
    hero.addEventListener("pointerleave", () => { tx = ty = 0; if (!raf) raf = requestAnimationFrame(loop); });
  }
}
