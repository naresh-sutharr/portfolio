/* CUTAWAY runtime. Everything here enhances server-rendered HTML; the site
   is fully readable and navigable without it. */
import { initLens } from "./lens.js";

const root = document.documentElement;
root.classList.add("js");
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} },
};
const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 200));

/* ---------- preferences: reduced motion + System view ---------- */
const mqReduce = matchMedia("(prefers-reduced-motion: reduce)");
export const prefs = {
  get reduced() { const o = store.get("ns-motion"); return o ? o === "reduce" : mqReduce.matches; },
  get system() { return root.classList.contains("system"); },
};
function applyMotion() { root.classList.toggle("reduce-motion", prefs.reduced); }
applyMotion();
mqReduce.addEventListener?.("change", applyMotion);
function toggleMotion() {
  store.set("ns-motion", prefs.reduced ? "full" : "reduce");
  applyMotion();
  toast(prefs.reduced ? "Reduced motion on" : "Full motion on");
  document.dispatchEvent(new CustomEvent("ns:motion"));
}
function setSystem(on, persist = true) {
  root.classList.toggle("system", on);
  $$("[data-system-toggle]").forEach((b) => b.setAttribute("aria-pressed", String(on)));
  if (persist) store.set("ns-system", on ? "1" : null);
  document.dispatchEvent(new CustomEvent("ns:system", { detail: on }));
}
/* midnight theme: optional, light stays the default */
function setTheme(on, persist = true) {
  root.classList.toggle("midnight", on);
  $$("[data-theme-toggle]").forEach((b) => b.setAttribute("aria-pressed", String(on)));
  $('meta[name="theme-color"]')?.setAttribute("content", on ? "#161D33" : "#F3F2ED");
  if (persist) { store.set("ns-theme", on ? "midnight" : null); toast(on ? "Midnight theme on" : "Light theme on"); }
  document.dispatchEvent(new CustomEvent("ns:theme", { detail: on }));
}
if (root.classList.contains("midnight")) setTheme(true, false);
$$("[data-theme-toggle]").forEach((b) => b.addEventListener("click", () => setTheme(!root.classList.contains("midnight"))));
if (store.get("ns-system") === "1") setSystem(true, false);
$$("[data-system-toggle]").forEach((b) => b.addEventListener("click", () => setSystem(!prefs.system)));
addEventListener("keydown", (e) => {
  if ((e.key === "s" || e.key === "S") && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(e.target) && !$("dialog[open]")) setSystem(!prefs.system);
});
function isTyping(el) { return el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)); }

/* ---------- toast ---------- */
const toastEl = $("[data-toast]");
let toastT;
function toast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg; toastEl.classList.add("is-on");
  clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("is-on"), 2200);
}
async function copy(text, label = "Copied") {
  try { await navigator.clipboard.writeText(text); toast(`${label}: ${text}`); }
  catch { toast(text); }
}
$$("[data-copy]").forEach((b) => b.addEventListener("click", () => copy(b.dataset.copy, "Email copied")));

/* ---------- IST clock (tabular numerals, no layout shift) ---------- */
const clocks = $$("[data-clock]");
if (clocks.length) {
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false });
  const tick = () => { const t = fmt.format(new Date()); clocks.forEach((c) => { c.textContent = t; c.dateTime = t; }); };
  tick(); setInterval(tick, 30000);
}
/* contact: the visitor's own time next to IST, and how far through the IST day it is */
const tz = $("[data-tz]");
if (tz) {
  const you = $("[data-tz-you]", tz), fill = $("[data-tz-day]", tz);
  const istMin = () => { const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()).split(":").map(Number); return h * 60 + m; };
  const upd = () => {
    const ist = istMin();
    fill.style.transform = `scaleX(${(ist / 1440).toFixed(4)})`;
    tz.style.setProperty("--p", (ist / 1440).toFixed(4));
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!zone || zone === "Asia/Kolkata" || zone === "Asia/Calcutta") { you.textContent = "You are in the same time zone."; you.hidden = false; return; }
    const d = new Date(), mine = d.getHours() * 60 + d.getMinutes();
    let diff = ist - mine; if (diff > 720) diff -= 1440; if (diff < -720) diff += 1440;
    const h = Math.floor(Math.abs(diff) / 60), m = Math.abs(diff) % 60, span = `${h ? h + "h" : ""}${h && m ? " " : ""}${m ? m + "m" : ""}`;
    const t = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    you.textContent = diff === 0 ? `Your time is ${t}, the same as mine.` : `Your time is ${t}. I'm ${span} ${diff > 0 ? "ahead of" : "behind"} you.`;
    you.hidden = false;
  };
  upd(); setInterval(upd, 30000);
}

/* ---------- navigation: hide on scroll down, scroll-spy, deep links ---------- */
const nav = $("[data-nav]");
const links = $$(".nav__links .nav__link");
const dash = $(".nav__dash");
const spyTargets = [...new Set($$("[data-spy]").map((a) => a.dataset.spy))].map((id) => document.getElementById(id)).filter(Boolean);
let lastY = 0; // read on the first scroll event, not at load (reading scrollY here forced a full layout)
let userScrolled = false;
addEventListener("scroll", () => {
  const y = scrollY;
  if (nav && !$("dialog[open]")) nav.classList.toggle("is-hidden", y > lastY && y > 320);
  lastY = y;
}, { passive: true });
["wheel", "touchmove", "keydown", "pointerdown"].forEach((t) => addEventListener(t, () => { userScrolled = true; }, { passive: true, once: true }));

function setActive(id) {
  $$("[data-spy]").forEach((a) => a.classList.toggle("is-active", a.dataset.spy === id));
  const a = links.find((l) => l.dataset.spy === id);
  const wrap = $(".nav__links");
  if (!wrap || !dash) return;
  wrap.classList.toggle("has-active", !!a);
  if (a) dash.style.setProperty("--dx", `${a.offsetLeft + a.offsetWidth / 2 - 7}px`);
  $$(".nav__link").forEach((l) => (l.dataset.spy === id ? l.setAttribute("aria-current", "location") : l.removeAttribute("aria-current")));
}
if (spyTargets.length && "IntersectionObserver" in window) {
  const visible = new Map();
  const spy = new IntersectionObserver((entries) => {
    for (const e of entries) visible.set(e.target.id, e.isIntersecting ? e.intersectionRect.height : 0);
    // the section crossing the upper third of the viewport wins
    let best = null;
    for (const t of spyTargets) { const r = t.getBoundingClientRect(); if (r.top <= innerHeight * 0.35 && r.bottom > innerHeight * 0.35) best = t.id; }
    setActive(best);
  }, { rootMargin: "-30% 0px -60% 0px", threshold: [0, 0.01] });
  spyTargets.forEach((t) => spy.observe(t));
}

/* In-page anchors: scroll, then write the hash once the scroll has settled */
function scrollToId(id, push = true) {
  const t = document.getElementById(id);
  if (!t) return false;
  // Sections below the fold render lazily (content-visibility), so their real
  // height is only known once scrolled past: when the scroll ends, check where
  // the target actually is and correct (at most twice) before settling.
  let tries = 0;
  const go = (smooth) => t.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
  const off = () => t.getBoundingClientRect().top - (parseFloat(getComputedStyle(t).scrollMarginTop) || 0);
  const wait = (smooth) => {
    let fired = false;
    const once = () => { if (fired) return; fired = true; removeEventListener("scrollend", once); clearTimeout(tm); done(); };
    const tm = setTimeout(once, smooth ? 1600 : 80);
    if (smooth && "onscrollend" in window) addEventListener("scrollend", once);
  };
  const done = () => {
    const d = off();
    if (Math.abs(d) > 6 && tries++ < 2) { const smooth = !prefs.reduced && Math.abs(d) > 240; go(smooth); return wait(smooth); }
    if (push && location.hash !== "#" + id) history.pushState(null, "", "#" + id);
    if (!t.hasAttribute("tabindex")) t.setAttribute("tabindex", "-1");
    t.focus({ preventScroll: true });
  };
  go(!prefs.reduced); wait(!prefs.reduced);
  return true;
}
document.addEventListener("click", (e) => {
  const a = e.target.closest('a[href*="#"]');
  if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const url = new URL(a.href, location.href);
  if (url.pathname !== location.pathname || !url.hash || url.hash === "#") return;
  const id = decodeURIComponent(url.hash.slice(1));
  if (id === "main") return;
  if (scrollToId(id)) { e.preventDefault(); $("#sheet")?.open && $("#sheet").close(); }
});
/* Deep link on load (/#hackathons): re-assert the target after fonts and images settle,
   unless the visitor has already started scrolling. */
if (location.hash.length > 1) {
  const id = decodeURIComponent(location.hash.slice(1));
  const fix = () => { const t = document.getElementById(id); if (t && !userScrolled) { t.scrollIntoView({ block: "start", behavior: "instant" }); setTimeout(() => setActive(spyTargets.find((s) => s.id === id)?.id ?? null), 50); } };
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  document.fonts?.ready.then(fix);
  addEventListener("load", () => { fix(); setTimeout(fix, 300); });
  addEventListener("ns:layout", fix); // deferred enhancements (pinned route) change heights
}

/* ---------- mobile sheet ---------- */
const sheet = $("#sheet");
$$("[data-sheet-open]").forEach((b) => b.addEventListener("click", () => { sheet.showModal(); }));
$$("[data-sheet-close]").forEach((b) => b.addEventListener("click", () => sheet.close()));
sheet?.addEventListener("click", (e) => { if (e.target === sheet) sheet.close(); });

/* ---------- naresh.exe command palette ---------- */
const pal = $("#palette");
let opener = null;
if (pal) {
  const input = $("#pal-input", pal);
  const items = $$(".pal__item", pal);
  let sel = 0;
  const shown = () => items.filter((i) => !i.hidden);
  const mark = (n) => {
    const s = shown(); if (!s.length) return;
    sel = (n + s.length) % s.length;
    items.forEach((i) => i.setAttribute("aria-selected", "false"));
    s[sel].setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", s[sel].id);
    s[sel].scrollIntoView({ block: "nearest" });
  };
  const filter = () => {
    const q = input.value.trim().toLowerCase();
    items.forEach((i) => { i.hidden = q && !i.textContent.toLowerCase().includes(q); });
    mark(0);
  };
  const open = () => { if (pal.open) return; opener = document.activeElement; input.value = ""; filter(); pal.showModal(); input.focus(); };
  const close = () => { pal.close(); };
  pal.addEventListener("close", () => { opener?.focus?.(); });
  const run = (it) => {
    if (!it) return;
    close();
    const { href, action } = it.dataset;
    if (action === "copy-email") return copy(pal.dataset.email, "Email copied");
    if (action === "system") return setSystem(!prefs.system);
    if (action === "motion") return toggleMotion();
    if (action === "theme") return setTheme(!root.classList.contains("midnight"));
    if (it.hasAttribute("data-download")) { const a = document.createElement("a"); a.href = href; a.download = ""; a.click(); return; }
    if (it.hasAttribute("data-external")) return void window.open(href, "_blank", "noopener");
    const u = new URL(href, location.href);
    if (u.pathname === location.pathname && u.hash) return void scrollToId(u.hash.slice(1));
    location.href = href;
  };
  input.addEventListener("input", filter);
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); mark(sel + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); mark(sel - 1); }
    else if (e.key === "Enter") { e.preventDefault(); run(shown()[sel]); }
  });
  items.forEach((i) => {
    i.addEventListener("click", () => run(i));
    i.addEventListener("pointermove", () => { const s = shown(); const n = s.indexOf(i); if (n !== sel) mark(n); });
  });
  pal.addEventListener("click", (e) => { if (e.target === pal) close(); });
  $$("[data-palette-open]").forEach((b) => b.addEventListener("click", open));
  addEventListener("keydown", (e) => { if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) { e.preventDefault(); pal.open ? close() : open(); } });
}

/* ---------- reveals (85% viewport, once) ---------- */
function reveals() {
  const els = $$(".sec__head, .case, .team__item, .night__copy, .night__shot, .rank__plate, .stats, .faq__item, .contact__side, .form, .manifesto__side, .pj__head, .pj__stage");
  if (prefs.reduced || !("IntersectionObserver" in window)) return;
  // The observer's first report says where each element is without forcing a
  // synchronous layout: anything already on screen (or above it) is left alone,
  // the rest is hidden and revealed as it scrolls in.
  const seen = new WeakSet();
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    const el = e.target;
    if (!seen.has(el)) {
      seen.add(el);
      // inside a section the browser has not rendered yet (content-visibility),
      // the box reads 0×0: that section is off screen, so it reveals later too
      const r = e.boundingClientRect, unrendered = r.width === 0 && r.height === 0;
      if (!unrendered && r.top < innerHeight) { io.unobserve(el); return; }
      const sibs = el.parentElement ? [...el.parentElement.children].filter((c) => c.matches(el.tagName)) : [];
      el.style.setProperty("--d", Math.max(0, sibs.indexOf(el)) % 6);
      el.setAttribute("data-reveal", "");
      return;
    }
    if (e.isIntersecting) { el.classList.add("is-in"); io.unobserve(el); }
  }), { rootMargin: "0px 0px -15% 0px" });
  els.forEach((el) => io.observe(el));
}

/* ---------- manifesto: words shift from graphite to ink past the centre ---------- */
function words() {
  const box = $("[data-words]");
  if (!box) return;
  if (prefs.reduced) return;
  let ws = null, raf = 0;
  // split lazily (when the paragraph approaches), then batch: read every position, then write
  const split = () => {
    for (const para of $$("p", box)) para.innerHTML = para.textContent.split(/(\s+)/).map((w) => (/\s/.test(w) ? w : `<span class="w">${w}</span>`)).join("");
    ws = $$(".w", box);
  };
  const upd = () => {
    raf = 0; const c = innerHeight * 0.55;
    const lit = ws.map((w) => w.getBoundingClientRect().top < c);
    ws.forEach((w, i) => w.classList.toggle("is-lit", lit[i]));
  };
  const on = () => { if (!raf) raf = requestAnimationFrame(upd); };
  const io = new IntersectionObserver(([e]) => {
    if (e.isIntersecting) { if (!ws) split(); addEventListener("scroll", on, { passive: true }); on(); }
    else removeEventListener("scroll", on);
  }, { rootMargin: "200px 0px" });
  io.observe(box);
}

/* ---------- HackIndia: count-up once, plates drift apart on pointer ---------- */
function ranks() {
  const nums = $$("[data-rank]");
  if (!prefs.reduced && nums.length) {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return; io.unobserve(e.target);
      const el = e.target, to = +el.dataset.rank, from = to + 9, t0 = performance.now();
      const step = (t) => { const k = Math.min(1, (t - t0) / 1200); const v = Math.round(from - (from - to) * (1 - Math.pow(1 - k, 3))); el.textContent = "#" + v; if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    }), { threshold: 0.6 });
    nums.forEach((n) => io.observe(n));
  }
  const grid = $("[data-plates]");
  if (grid && matchMedia("(hover: hover) and (pointer: fine)").matches) {
    grid.addEventListener("pointermove", (e) => {
      if (prefs.reduced) return;
      const r = grid.getBoundingClientRect();
      grid.style.setProperty("--px", `${((e.clientX - r.left) / r.width - 0.5) * 12}px`);
      grid.style.setProperty("--py", `${((e.clientY - r.top) / r.height - 0.5) * 12}px`);
    });
    grid.addEventListener("pointerleave", () => { grid.style.setProperty("--px", "0px"); grid.style.setProperty("--py", "0px"); });
  }
}

/* ---------- stat counters: numbers count up once when they scroll into view ---------- */
function counters() {
  if (prefs.reduced) return;
  const els = $$(".stats dd, .rank__extra dd").filter((el) => /\d/.test(el.textContent));
  if (!els.length) return;
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return; io.unobserve(e.target);
    const el = e.target, final = el.textContent, m = final.match(/^(\D*)([\d,]*\.?\d+)(.*)$/);
    if (!m) return;
    const [, pre, num, post] = m, to = parseFloat(num.replace(/,/g, "")), dec = (num.split(".")[1] || "").length, comma = num.includes(",");
    el.setAttribute("aria-label", final);
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 1400), v = to * (1 - Math.pow(1 - k, 3));
      let txt = v.toFixed(dec); if (comma) txt = Number(txt).toLocaleString("en-IN");
      el.textContent = k < 1 ? pre + txt + post : final;
      if (k < 1) requestAnimationFrame(step); else el.removeAttribute("aria-label");
    };
    requestAnimationFrame(step);
  }), { threshold: 0.8 });
  els.forEach((n) => io.observe(n));
}

/* ---------- hackathon route: pinned horizontal scrub on desktop ---------- */
function route() {
  const sec = $(".route"); const track = $("[data-route]");
  if (!sec || !track) return;
  const list = $(".route__list", track); const nodes = $$(".route__node", track);
  const mq = matchMedia("(min-width: 1024px)");
  let dist = 0, raf = 0, on = false;
  const measure = () => {
    sec.classList.add("is-pinned");
    dist = Math.max(0, list.scrollWidth - track.clientWidth + 2 * parseFloat(getComputedStyle(track).paddingLeft));
    track.style.height = `${innerHeight - 120 + dist}px`;
    dispatchEvent(new Event("ns:layout"));
  };
  const upd = () => {
    raf = 0;
    const r = track.getBoundingClientRect();
    const p = dist ? Math.min(1, Math.max(0, -(r.top - 120) / dist)) : 1;
    track.style.setProperty("--shift", `${-p * dist}px`);
    track.style.setProperty("--draw", String(1 - Math.min(1, p * 1.05 + 0.12)));
    const reachX = track.getBoundingClientRect().left + track.clientWidth * 0.75;
    nodes.forEach((n) => n.classList.toggle("is-reached", n.getBoundingClientRect().left < reachX));
  };
  const onScroll = () => { if (!raf) raf = requestAnimationFrame(upd); };
  const setup = () => {
    const want = mq.matches && !prefs.reduced;
    if (want && !on) { on = true; measure(); addEventListener("scroll", onScroll, { passive: true }); addEventListener("resize", measure); upd(); }
    else if (!want && on) { on = false; sec.classList.remove("is-pinned"); track.style.height = ""; track.style.removeProperty("--shift"); removeEventListener("scroll", onScroll); removeEventListener("resize", measure); nodes.forEach((n) => n.classList.add("is-reached")); }
    if (!want) nodes.forEach((n) => n.classList.add("is-reached"));
  };
  mq.addEventListener?.("change", setup);
  document.addEventListener("ns:motion", setup);
  setup();
}

/* ---------- stack map tracing ---------- */
function stackMap() {
  const map = $(".map");
  if (!map) return;
  map.removeAttribute("aria-hidden");
  map.setAttribute("role", "group");
  map.setAttribute("aria-label", "Stack map: technologies linked to the projects that use them");
  const edges = $$(".map__edge", map); const nodes = $$(".map__node", map);
  const light = (n) => {
    const t = n.dataset.t, p = n.dataset.p;
    const es = edges.filter((e) => (t && e.dataset.t === t) || (p && e.dataset.p === p));
    const keep = new Set(es.flatMap((e) => ["t:" + e.dataset.t, "p:" + e.dataset.p]));
    map.classList.add("is-tracing");
    edges.forEach((e) => e.classList.toggle("is-lit", es.includes(e)));
    nodes.forEach((x) => x.classList.toggle("is-lit", x === n || keep.has(x.dataset.t ? "t:" + x.dataset.t : "p:" + x.dataset.p)));
  };
  const clear = () => { map.classList.remove("is-tracing"); [...edges, ...nodes].forEach((x) => x.classList.remove("is-lit")); };
  nodes.forEach((n) => { n.addEventListener("pointerenter", () => light(n)); n.addEventListener("focus", () => light(n)); n.addEventListener("pointerleave", clear); n.addEventListener("blur", clear); });
}

/* ---------- work rail ---------- */
function rail() {
  const as = $$(".work__rail a"); if (!as.length) return;
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) as.forEach((a) => a.classList.toggle("is-active", a.hash === "#" + e.target.id)); }), { rootMargin: "-45% 0px -50% 0px" });
  as.forEach((a) => { const t = document.getElementById(a.hash.slice(1)); t && io.observe(t); });
}

/* ---------- contact form (formsubmit.co AJAX endpoint, unchanged) ---------- */
function form() {
  const f = $("#contact-form"); if (!f) return;
  const status = $(".form__status", f);
  const rules = [
    ["#f-name", (v) => (v.trim().length >= 2 ? "" : "Please enter your name."), "#e-name"],
    ["#f-email", (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? "" : "Please enter a valid email address."), "#e-email"],
    ["#f-msg", (v) => (v.trim().length >= 10 ? "" : "Please write at least 10 characters."), "#e-msg"],
  ];
  const check = (one) => {
    let ok = true;
    for (const [sel, fn, err] of rules) {
      const el = $(sel, f); if (one && el !== one) continue;
      const m = fn(el.value); $(err, f).textContent = m; el.setAttribute("aria-invalid", m ? "true" : "false"); if (m) ok = false;
    }
    return ok;
  };
  rules.forEach(([sel]) => $(sel, f).addEventListener("blur", (e) => e.target.value && check(e.target)));
  // live character count for the message, and the topic chips set the email subject
  const msg = $("#f-msg", f), count = $("[data-count]", f), subj = $('input[name="_subject"]', f), base = subj?.value || "";
  const recount = () => { const n = msg.value.trim().length; count.textContent = n >= 10 ? `${n} characters` : `${n} / 10 min`; count.classList.toggle("is-ok", n >= 10); if (n >= 10 && msg.getAttribute("aria-invalid") === "true") check(msg); };
  msg?.addEventListener("input", recount);
  const topic = () => { const t = $('input[name="topic"]:checked', f); if (subj && t) subj.value = `${base} · ${t.value}`; };
  // "Freelance project" opens the optional services list; ticks travel as one "needs" field
  const needs = $("[data-needs]", f), needsVal = needs && $('input[name="needs"]', needs);
  const syncNeeds = () => {
    if (!needs) return;
    const on = $('input[name="topic"]:checked', f)?.value === "Freelance project";
    needs.hidden = !on;
    needsVal.value = on ? $$('input[type="checkbox"]:checked', needs).map((c) => c.value).join(", ") : "";
  };
  f.addEventListener("change", (e) => { if (e.target.name === "topic") topic(); syncNeeds(); }); topic(); syncNeeds();
  f.addEventListener("reset", () => setTimeout(() => { recount(); topic(); syncNeeds(); }));
  let last = 0;
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!check()) { $('[aria-invalid="true"]', f)?.focus(); return; }
    if (f.elements._honey.value) return;
    if (Date.now() - last < 20000) { status.className = "form__status is-err"; status.textContent = "Please wait a few seconds before sending again."; return; }
    const btn = $("button[type=submit]", f); btn.disabled = true;
    status.className = "form__status"; status.textContent = "Sending…";
    try {
      const res = await fetch(f.action, { method: "POST", headers: { Accept: "application/json" }, body: new FormData(f) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === "false" || data.success === false) throw new Error(data.message || "Send failed");
      last = Date.now(); f.reset(); status.className = "form__status is-ok"; status.textContent = "Thanks. Your message was sent; I'll reply by email.";
    } catch {
      status.className = "form__status is-err";
      status.innerHTML = 'Could not send right now. Please email <a href="mailto:ns680578@gmail.com">ns680578@gmail.com</a>.';
    } finally { btn.disabled = false; }
  });
}

/* ---------- back to top: a ring that fills as the page is read ---------- */
/* ---------- about terminal: type once when it comes into view ---------- */
function term() {
  const t = $("[data-term]");
  if (!t) return;
  if (prefs.reduced) { t.classList.add("is-run"); return; }
  const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { t.classList.add("is-run"); io.disconnect(); } }, { threshold: 0.35 });
  io.observe(t);
}

/* ---------- spotlight: a soft light follows the pointer across cards ---------- */
function spot() {
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  const SEL = ".flag__tile, .route__card, .faq__item, .term";
  for (const el of $$(SEL)) el.classList.add("spot");
  let cur = null;
  addEventListener("pointermove", (e) => {
    if (prefs.reduced) return;
    const el = e.target?.closest?.(".spot");
    if (cur && cur !== el) cur.classList.remove("is-lit");
    cur = el;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--sx", (e.clientX - r.left).toFixed(0) + "px"); el.style.setProperty("--sy", (e.clientY - r.top).toFixed(0) + "px");
    el.classList.add("is-lit");
  }, { passive: true });
}

function toTop() {
  const b = $("[data-totop]"); if (!b) return;
  let raf = 0;
  const upd = () => { raf = 0; const max = document.documentElement.scrollHeight - innerHeight; const k = max > 0 ? scrollY / max : 0; b.style.setProperty("--p", (k * 100).toFixed(1)); b.classList.toggle("is-on", scrollY > innerHeight * 0.8); };
  addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(upd); }, { passive: true });
  b.addEventListener("click", () => { scrollTo({ top: 0, behavior: prefs.reduced ? "auto" : "smooth" }); $("#main")?.focus({ preventScroll: true }); });
  upd();
}

/* ---------- cursor + magnetic (fine pointers only) ---------- */
function pointerFx() {
  const fine = matchMedia("(hover: hover) and (pointer: fine)");
  if (!fine.matches) return;
  const mags = $$("[data-magnetic]");
  for (const m of mags) {
    let raf = 0, tx = 0, ty = 0, x = 0, y = 0;
    const loop = () => { x += (tx - x) * 0.18; y += (ty - y) * 0.18; m.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`; raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.05 ? requestAnimationFrame(loop) : 0; };
    m.addEventListener("pointermove", (e) => {
      if (prefs.reduced) return;
      const r = m.getBoundingClientRect(); const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const k = Math.min(1, 80 / Math.max(1, Math.hypot(dx, dy)));
      tx = Math.max(-12, Math.min(12, dx * 0.25 * k)); ty = Math.max(-12, Math.min(12, dy * 0.25 * k));
      if (!raf) raf = requestAnimationFrame(loop);
    });
    m.addEventListener("pointerleave", () => { tx = 0; ty = 0; if (!raf) raf = requestAnimationFrame(loop); });
  }
  if (prefs.reduced) return;
  const c = document.createElement("div");
  c.className = "cursor is-hidden"; c.setAttribute("aria-hidden", "true");
  c.innerHTML = '<span class="cursor__dot"></span><span class="cursor__label"></span>';
  document.body.append(c); root.classList.add("has-cursor");
  const label = $(".cursor__label", c);
  let x = -100, y = -100, cx = -100, cy = -100, raf = 0;
  const loop = () => { cx += (x - cx) * 0.35; cy += (y - cy) * 0.35; c.style.transform = `translate3d(${cx}px, ${cy}px, 0)`; raf = Math.abs(x - cx) + Math.abs(y - cy) > 0.1 ? requestAnimationFrame(loop) : 0; };
  const modeAt = (target) => {
    const t = target?.closest?.("input, textarea, [data-cursor], a, button, summary, [role=button], [role=option], label");
    let mode = "", text = "";
    if (!t) mode = "";
    else if (t.matches("input, textarea")) mode = "is-text";
    else if (t.dataset.cursor === "system") { mode = "is-ring"; text = prefs.system ? "Product" : "System"; }
    else if (t.dataset.cursor === "open") { mode = "is-open"; text = "Open"; }
    else if (t.dataset.cursor === "view") { mode = "is-ring"; text = "View"; }
    else if (t.dataset.cursor === "preview") { mode = "is-ring"; text = "Open"; }
    else if (t.dataset.cursor === "drag") { mode = "is-ring"; text = "Drag"; }
    else mode = "is-link";
    c.className = "cursor " + mode + (target?.closest?.(".night, .term") ? " on-dark" : ""); label.textContent = text;
  };
  let seen = false, sraf = 0;
  addEventListener("pointermove", (e) => { seen = true; x = e.clientX; y = e.clientY; if (!raf) raf = requestAnimationFrame(loop); modeAt(e.target); }, { passive: true });
  // scrolling moves content under a still pointer: re-read what is beneath it
  addEventListener("scroll", () => { if (!seen || sraf) return; sraf = requestAnimationFrame(() => { sraf = 0; modeAt(document.elementFromPoint(x, y)); }); }, { passive: true });
  document.addEventListener("ns:system", () => modeAt(document.elementFromPoint(x, y)));
  document.addEventListener("pointerleave", () => c.classList.add("is-hidden"));
  document.documentElement.addEventListener("pointerenter", () => c.classList.remove("is-hidden"));
  document.addEventListener("ns:motion", () => { if (prefs.reduced) { c.remove(); root.classList.remove("has-cursor"); } }, { once: true });
}

/* ---------- hover preview: the live site's real full-page capture scrolls in its frame ---------- */
function previews() {
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  for (const d of $$(".device[data-preview]")) {
    const shot = $(".device__view", d); // outside <picture>, so its <source> can't take over the preview image
    let img = null;
    const run = () => {
      const w = shot.clientWidth, h = shot.clientHeight;
      const dist = Math.max(0, w * Number(d.dataset.previewRatio) - h);
      d.style.setProperty("--dist", Math.round(dist) + "px");
      d.style.setProperty("--dur", Math.max(2.5, dist / 170).toFixed(2) + "s");
      d.classList.add("is-scrolling");
    };
    const start = () => {
      if (prefs.reduced) return;
      if (!img) {
        img = new Image(); img.alt = ""; img.className = "device__scroll"; img.decoding = "async";
        img.setAttribute("aria-hidden", "true");
        img.onload = () => { if (d.matches(":hover")) run(); };
        img.src = d.dataset.preview; shot.append(img);
        return;
      }
      if (img.complete) run();
    };
    d.addEventListener("pointerenter", start);
    d.addEventListener("pointerleave", () => d.classList.remove("is-scrolling"));
  }
}

/* ---------- section labels decode once as they enter ---------- */
function decode() {
  if (prefs.reduced) return;
  const glyphs = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/#_";
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    const node = [...e.target.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
    if (!node) return;
    const final = node.textContent, t0 = performance.now(), dur = 650;
    e.target.setAttribute("aria-label", e.target.textContent); // screen readers get the settled text
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / dur), done = Math.floor(p * final.length);
      node.textContent = [...final].map((ch, i) => (i < done || ch === " " ? ch : glyphs[(Math.random() * glyphs.length) | 0])).join("");
      if (p < 1) requestAnimationFrame(tick); else { node.textContent = final; e.target.removeAttribute("aria-label"); }
    };
    requestAnimationFrame(tick);
  }), { rootMargin: "0px 0px -15% 0px" });
  $$(".sec__index").forEach((el) => io.observe(el));
}

/* ---------- project page arrival: move focus to the heading ---------- */
function arrival() {
  const h = $("#pj-title");
  if (h && document.referrer && new URL(document.referrer).origin === location.origin) h.focus({ preventScroll: true });
}

/* ---------- share: the system share sheet where there is one, else copy the link ---------- */
function share() {
  const url = location.origin + "/";
  for (const b of $$("[data-share]")) {
    b.hidden = false;
    b.addEventListener("click", async () => {
      if (navigator.share) { try { await navigator.share({ title: document.title, url }); } catch {} return; }
      copy(url, "Link copied");
    });
  }
}

/* ---------- about terminal: a small real shell over the site's own data ---------- */
function shell() {
  const t = $("[data-term]"), form = $("[data-term-form]"), input = $("[data-term-in]"), out = $("[data-term-out]"), box = $("[data-term-scroll]");
  const raw = $("#term-data");
  if (!t || !form || !input || !out || !raw) return;
  let D; try { D = JSON.parse(raw.textContent); } catch { return; }
  const hist = []; let hp = 0;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const link = (text, href, ext) => { const a = el("a", "term__a", text); a.href = href; if (ext) { a.target = "_blank"; a.rel = "noopener"; } return a; };
  const line = (...parts) => { const p = el("p", "term__ln"); parts.forEach((x) => p.append(typeof x === "string" ? x : x)); out.append(p); return p; };
  const dim = (s) => el("span", "term__dim", s);
  const key = (s) => el("span", "term__key", s);
  const go = (id) => setTimeout(() => scrollToId(id), 350);
  const find = (q, list) => { q = q.toLowerCase().replace(/[^a-z0-9]/g, ""); const n = parseInt(q, 10); if (n && list[n - 1]) return list[n - 1]; return list.find((x) => x.slug.replace(/-/g, "") === q || x.name.toLowerCase().replace(/[^a-z0-9]/g, "").startsWith(q)); };
  const all = () => [...D.projects, ...D.team];
  const C = {
    help: { d: "list commands", f: () => { for (const [k, v] of Object.entries(C)) if (!v.hide) line(key(k.padEnd(11)), dim(v.d)); line(dim("Tab completes · ↑↓ history · Esc leaves the prompt")); } },
    whoami: { d: "who I am", f: () => { line(`${D.name}, ${D.role}`); line(dim(D.location)); } },
    projects: { d: "my projects (open <n>)", f: () => { D.projects.forEach((p, i) => line(key(String(i + 1).padStart(2, "0") + " "), link(p.name, p.href), dim(" " + p.line))); line(dim("Team builds: type team")); } },
    team: { d: "team projects", f: () => { D.team.forEach((p, i) => line(key(String(D.projects.length + i + 1).padStart(2, "0") + " "), link(p.name, p.href), dim(" " + p.line))); line(dim("Team projects: my part in each is stated on the page.")); } },
    open: { d: "open a project: open jobgold", f: (a) => { const p = a && find(a, all()); if (!p) return line("usage: open <name or number>. Type projects for the list."); line("opening ", key(p.name), "…"); setTimeout(() => { if (p.href[0] === "#") scrollToId(p.href.slice(1)); else location.href = p.href; }, 350); } },
    groww: { d: "my web studio, Groww-IT", f: () => { if (!D.groww) return; line(key("Groww-IT"), dim(" · Founder")); line(D.groww.summary); D.groww.builds.forEach((b) => line(dim("  · "), b)); line(link(D.groww.url.replace(/^https?:\/\/|\/$/g, ""), D.groww.url, true)); } },
    hackathons: { d: "hackathons I took part in", f: () => { D.hackathons.forEach((h) => line(dim("· "), h.name, dim(" (" + h.result.toLowerCase() + ")"))); } },
    hackindia: { d: "HackIndia leaderboard", f: () => { line(key(D.hackindia.badges.join(" · "))); line(dim(D.hackindia.note)); line(link("HackIndia profile", D.hackindia.url, true)); } },
    skills: { d: "my stack", f: () => { D.stack.forEach((g) => line(key(g.group.padEnd(10)), g.items.join(", "))); } },
    contact: { d: "how to reach me", f: () => { line(key("email".padEnd(10)), link(D.email, "mailto:" + D.email)); line(key("whatsapp".padEnd(10)), link(D.phone || "WhatsApp", D.whatsapp, true)); D.profiles.forEach((p) => line(key(p.label.toLowerCase().padEnd(10)), link(p.url.replace(/^https?:\/\/(www\.)?/, ""), p.url, true))); } },
    resume: { d: "my résumé", f: () => { line(link("Résumé (web)", "/resume/"), dim("  ·  "), link("PDF", D.cv)); } },
    cd: { d: "jump to a section: cd skills", f: (a) => { const map = { about: "about", work: "projects", projects: "projects", groww: "experience", "groww-it": "experience", hackindia: "achievements", hackathons: "hackathons", skills: "skills", faq: "faq", contact: "contact", "~": "top", "..": "top" }; const id = map[(a || "").toLowerCase()]; if (!id) return line("sections: " + Object.keys(map).filter((k) => !/[~.]/.test(k)).join(", ")); if (id === "top") return void scrollTo({ top: 0, behavior: prefs.reduced ? "auto" : "smooth" }); go(id); } },
    theme: { d: "light / midnight", f: () => { setTheme(!root.classList.contains("midnight")); line(dim("theme: " + (root.classList.contains("midnight") ? "midnight" : "light"))); } },
    system: { d: "toggle System view", f: () => { setSystem(!prefs.system); line(dim("System view " + (prefs.system ? "on" : "off"))); } },
    date: { d: "my local time", f: () => { line(new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "full", timeStyle: "short" }) + " IST"); } },
    ls: { d: "list files", f: () => { line(key("projects/  team/  groww-it/  hackathons/"), dim("  skills.json  contact.txt  resume.pdf")); } },
    cat: { hide: true, f: (a) => { const m = { "skills.json": "skills", "contact.txt": "contact", "resume.pdf": "resume", "now.json": "whoami" }; const c = m[(a || "").toLowerCase()]; c ? C[c].f() : line("cat: " + (a || "") + ": no such file. Try ls."); } },
    clear: { d: "clear the screen", f: () => { out.textContent = ""; t.classList.add("is-clear"); } },
    sudo: { hide: true, f: (a) => { if (/hire/i.test(a || "")) { line(key("[sudo]"), " permission granted. Taking you to contact…"); go("contact"); } else line("naresh is not in the sudoers file. Try: sudo hire naresh"); } },
    exit: { hide: true, f: () => { input.blur(); } },
  };
  const alias = { about: "whoami", work: "projects", stack: "skills", cv: "resume", mail: "contact", "groww-it": "groww", "?": "help", man: "help" };
  const run = (v) => {
    const raw = v.trim(); if (!raw) return;
    hist.push(raw); hp = hist.length;
    const echo = line(el("b", null, "naresh@vadodara"), ":", el("i", null, "~"), "$ ", el("u", null, raw)); echo.classList.add("term__echo");
    let [cmd, ...rest] = raw.split(/\s+/); cmd = cmd.toLowerCase(); cmd = alias[cmd] || cmd;
    if (C[cmd]) C[cmd].f(rest.join(" ")); else line(`command not found: ${cmd}. Type `, key("help"), ".");
    box.scrollTop = box.scrollHeight;
  };
  form.addEventListener("submit", (e) => { e.preventDefault(); run(input.value); input.value = ""; });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp" && hist.length) { e.preventDefault(); hp = Math.max(0, hp - 1); input.value = hist[hp]; }
    else if (e.key === "ArrowDown" && hist.length) { e.preventDefault(); hp = Math.min(hist.length, hp + 1); input.value = hist[hp] || ""; }
    else if (e.key === "Tab" && input.value.trim()) { const q = input.value.trim().toLowerCase(); const m = Object.keys(C).filter((k) => !C[k].hide && k.startsWith(q)); if (m.length) { e.preventDefault(); if (m.length === 1) input.value = m[0] + " "; else line(dim(m.join("  "))); } }
    else if (e.key === "Escape") input.blur();
  });
  t.addEventListener("click", (e) => { if (!e.target.closest("a") && !getSelection().toString()) input.focus({ preventScroll: true }); });
}

/* ---------- hero name: letters lean toward the pointer ---------- */
function heroLetters() {
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  for (const name of [$(".hero__name"), $("[data-letters]")]) if (name) letters(name);
}
function letters(name) {
  const chs = $$(".ch", name); let raf = 0, px = -1e4, py = -1e4, on = false;
  const draw = () => {
    raf = 0;
    for (const c of chs) {
      const r = c.getBoundingClientRect(); const dx = px - (r.left + r.width / 2), dy = py - (r.top + r.height / 2);
      const k = on && !prefs.reduced ? Math.max(0, 1 - Math.hypot(dx, dy) / 210) : 0;
      c.style.setProperty("--k", k.toFixed(3));
    }
  };
  const hero = name.closest(".hero, .foot") || name;
  hero.addEventListener("pointermove", (e) => { px = e.clientX; py = e.clientY; on = true; if (!raf) raf = requestAnimationFrame(draw); }, { passive: true });
  hero.addEventListener("pointerleave", () => { on = false; if (!raf) raf = requestAnimationFrame(draw); });
  name.classList.add("is-live");
}

/* ---------- stack ticker: follows scroll speed and direction ---------- */
function tickerFx() {
  const tr = $(".ticker__track"); if (!tr || !tr.getAnimations) return;
  let anim = null, v = 0, lastY = scrollY, raf = 0, seen = false;
  const loop = () => {
    raf = 0;
    if (!anim) anim = tr.getAnimations()[0] || null;
    if (!anim || prefs.reduced) return;
    const y = scrollY, dy = y - lastY; lastY = y;
    v += (dy - v) * 0.2;
    const dir = v < -0.5 ? -1 : 1;
    anim.playbackRate = dir * Math.min(6, 1 + Math.abs(v) / 6);
    if (seen) raf = requestAnimationFrame(loop);
  };
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; lastY = scrollY; if (seen && !raf) raf = requestAnimationFrame(loop); if (!seen && anim) anim.playbackRate = 1; }).observe(tr.parentElement);
}

/* ---------- keyboard shortcuts: J/K sections, T theme, ? help ---------- */
function keys() {
  const dlg = $("#keys");
  const secs = () => $$("main > .sec[id]").filter((s) => s.offsetParent !== null);
  const step = (dir) => {
    const list = secs(); const y = 96;
    const i = list.findIndex((s) => s.getBoundingClientRect().top > y + 4);
    let target;
    if (dir > 0) target = i === -1 ? null : list[i];
    else { const above = list.filter((s) => s.getBoundingClientRect().top < y - 4); target = above.length > 1 ? above[above.length - 2] : null; if (!target && above.length) return void scrollTo({ top: 0, behavior: prefs.reduced ? "auto" : "smooth" }); }
    if (target) scrollToId(target.id);
  };
  addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target) || $("dialog[open]")) return;
    if (e.key === "j" || e.key === "J") step(1);
    else if (e.key === "k" || e.key === "K") step(-1);
    else if (e.key === "t" || e.key === "T") setTheme(!root.classList.contains("midnight"));
    else if (e.key === "?" && dlg) { e.preventDefault(); dlg.showModal(); }
  });
  if (dlg) { dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target.closest("[data-keys-close]")) dlg.close(); }); $$("[data-keys-open]").forEach((b) => b.addEventListener("click", () => dlg.showModal())); }
}

/* ---------- boot ---------- */
// Listeners now; anything that reads layout waits until after the first frame
// (the browser has laid the page out by then, so the reads are cheap), and the
// below-the-fold enhancements wait for idle time.
form(); arrival(); share();
// Each enhancement runs in its own task so no single task blocks input for long.
const queue = (fns) => { const next = () => { const f = fns.shift(); if (!f) return; f(); setTimeout(next, 0); }; next(); };
requestAnimationFrame(() => setTimeout(() => {
  queue([reveals, term, shell, keys, () => initLens({ prefs, idle })]);
  idle(() => queue([pointerFx, previews, decode, ranks, counters, rail, stackMap, toTop, spot, heroLetters, tickerFx]), { timeout: 1200 });
  idle(() => queue([words, route]), { timeout: 2000 });
  // 3D layer: desktop loads it when idle; touch devices wait for the first
  // scroll or touch, so it never competes with the page's first paint
  const fx = () => idle(() => import("./fx3d.js").then((m) => { m.field({ prefs }); m.globe({ prefs }); m.tilt({ prefs }); }), { timeout: 1500 });
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) fx();
  else { const go = () => { ["scroll", "pointerdown", "keydown"].forEach((t) => removeEventListener(t, go)); fx(); }; ["scroll", "pointerdown", "keydown"].forEach((t) => addEventListener(t, go, { passive: true, once: true })); }
}, 0));
