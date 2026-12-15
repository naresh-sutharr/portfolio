/**
 * CUTAWAY page renderer. Every page is generated from data/*.json:
 *   index.html, work/<slug>/index.html, 404.html, sitemap.xml
 * All content is in the delivered HTML; JS only enhances it.
 */
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { loadImageManifest } from "./images.mjs";
import { renderResume } from "./resume.mjs";

const SITE = "https://nareshsuthar.me";
const TODAY = new Date().toISOString().slice(0, 10);

export const esc = (s = "") => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ext = 'target="_blank" rel="noopener noreferrer"';
const host = (u) => u.replace(/^https?:\/\//, "").replace(/\/$/, "");
const pad = (n) => String(n).padStart(2, "0");

/* ---------- icons (inline SVG, 1.5px strokes) ---------- */
const svg = (d, label) => `<svg class="ic" viewBox="0 0 24 24" width="18" height="18" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'} fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const IC = {
  arrow: svg('<path d="M7 17 17 7M8 7h9v9"/>'),
  down: svg('<path d="M12 4v14m-6-6 6 6 6-6"/>'),
  dl: svg('<path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/>'),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/><path d="M19 3v4M17 5h4"/>'),
  share: svg('<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4"/>'),
  copy: svg('<rect x="8" y="8" width="12" height="12" rx="1"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  menu: svg('<path d="M4 8h16M4 16h16"/>'),
  shield: svg('<path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6l-7-3Z"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="1"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  spark: svg('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>'),
  check: svg('<path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6l-7-3Z"/><path d="m9 12 2 2 4-4"/>'),
  signal: svg('<path d="M4 19h.01M8 19v-4M12 19v-8M16 19V7M20 19V3"/><path d="M3 3l18 18"/>'),
  model: svg('<circle cx="6" cy="6" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="12" cy="18" r="2"/><path d="M8 6h8M7 8l4 8M17 8l-4 8"/>'),
};

/* ---------- validation: fail the build on missing required fields ---------- */
function validate(d) {
  const errs = [];
  const need = (obj, keys, where) => keys.forEach((k) => (obj[k] === undefined || obj[k] === "") && errs.push(`${where}: missing "${k}"`));
  need(d.profile, ["name", "role", "email", "cv", "availability", "hero", "manifesto", "faq"], "profile.json");
  for (const p of d.projects.items) {
    need(p, ["slug", "kind", "name"], `projects.json[${p.slug}]`);
    if (p.kind === "case") need(p, ["title", "description", "role", "stack", "live", "screenshot", "screenshotAlt"], `projects.json[${p.slug}]`);
    if (p.kind === "flagship") need(p, ["name", "badge", "tag", "description", "tiles", "layers", "stack", "sourceStatus"], `projects.json[${p.slug}]`);
    if (p.kind === "team") need(p, ["title", "description", "team", "stack"], `projects.json[${p.slug}]`);
  }
  for (const h of d.hackathons.items) {
    need(h, ["id", "name", "result"], `hackathons.json[${h.id}]`);
    if (!["Participant", "Finalist", "Winner"].includes(h.result)) errs.push(`hackathons.json[${h.id}]: bad result "${h.result}"`);
  }
  const text = JSON.stringify(d);
  if (/co-?founder/i.test(text.replace(/never write Co-Founder/gi, ""))) errs.push('content contains "co-founder"');
  if (errs.length) throw new Error("Content validation failed:\n  " + errs.join("\n  "));
}

/* ---------- images ---------- */
function picture(IM, name, { alt, sizes, cls = "", eager = false, attrs = "" }) {
  const m = IM[name];
  const set = (fmt) => m.variants.map((w) => `/assets/img/${name}-${w}.${fmt} ${w}w`).join(", ");
  const w = m.variants[m.variants.length - 1];
  const h = Math.round((m.height / m.width) * w);
  const avif = (m.formats || ["avif"]).includes("avif") ? `<source type="image/avif" srcset="${set("avif")}" sizes="${sizes}">` : "";
  return `<picture class="${cls}">${avif}<img src="/assets/img/${name}-${m.variants[0]}.webp" srcset="${set("webp")}" sizes="${sizes}" width="${w}" height="${h}" alt="${esc(alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" ${attrs}></picture>`;
}
const shotName = (p) => path.basename(p.screenshot || "", ".png");

/* ---------- lens surface (product layer + system layer + annotations) ---------- */
function lens(IM, name, { alt, sizes, eager, notes = [], label, systemPhoto }) {
  // System layer: the build-time blueprint of the same image, or (hero) a second
  // real photo chosen by Naresh. A photo layer is revealed as-is, without the edge shader.
  const sp = systemPhoto && IM[systemPhoto];
  const bp = sp ? `/assets/img/${systemPhoto}-${sp.variants[Math.min(1, sp.variants.length - 1)]}.webp` : IM[name].blueprint;
  return `<div class="lens${sp ? " lens--photo" : ""}" data-lens="${name}"${sp ? ' data-system="photo"' : ""} style="--lx:.62;--ly:.38">
            ${picture(IM, name, { alt, sizes, eager, cls: "lens__product" })}
            <div class="lens__system" aria-hidden="true" style="background-image:url(${bp})"></div>
            <span class="lens__ring" aria-hidden="true"></span>
            ${notes.length ? `<ul class="lens__notes" aria-label="${esc(label || "Annotations")}">${notes.map((n) => `<li class="lens__note"${n.x > 0.55 ? ' data-side="left"' : ""} style="--nx:${n.x};--ny:${n.y}"><span>${esc(n.label)}</span></li>`).join("")}</ul>` : ""}
            <label class="lens__slider"><span class="sr-only">Reveal the system layer of ${esc(alt)}</span><input type="range" min="0" max="100" value="0" data-lens-slider></label>
          </div>`;
}

/* ---------- shared chrome ---------- */
/* Theme bootstrap runs inline (no extra render-blocking request); CSP allows exactly this script by its hash. */
const THEME_JS = `try{if(localStorage.getItem("ns-theme")==="midnight")document.documentElement.classList.add("midnight")}catch(e){}`;
const THEME_HASH = "sha256-" + crypto.createHash("sha256").update(THEME_JS).digest("base64");

function head(d, page) {
  const desc = page.description;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' '${THEME_HASH}'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://formsubmit.co; form-action https://formsubmit.co; frame-src 'none'; object-src 'none'; base-uri 'self'; upgrade-insecure-requests">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta name="theme-color" content="#F3F2ED">
<meta name="color-scheme" content="light">
<title>${esc(page.title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="${page.noindex ? "noindex, follow" : "index, follow, max-image-preview:large"}">
<meta name="author" content="Naresh Suthar">
${page.noindex ? "" : `<link rel="canonical" href="${SITE}${page.path}">`}
<meta property="og:type" content="${page.ogType || "website"}">
<meta property="og:title" content="${esc(page.title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${SITE}${page.path}">
<meta property="og:image" content="${SITE}${page.ogImage || "/og-image.jpg"}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(page.ogAlt || "Naresh Suthar, Full-Stack Developer and Founder of Groww-IT")}">
<meta property="og:site_name" content="Naresh Suthar">
<meta property="og:locale" content="en_IN">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon-48.png" type="image/png" sizes="48x48">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/assets/fonts/instrument-serif-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/geist.woff2" as="font" type="font/woff2" crossorigin>
${page.preload || ""}
<script>${THEME_JS}</script>
<link rel="stylesheet" href="/assets/css/site.css">
<script type="module" src="/assets/js/main.js"></script>
${page.jsonld ? `<script type="application/ld+json">${JSON.stringify(page.jsonld)}</script>` : ""}
</head>`;
}

function navLinks(d, base) {
  const links = [
    ["about", "About"], ["projects", "Work"], ["experience", "Groww-IT"], ["achievements", "HackIndia"],
    ["hackathons", "Hackathons"], ...(d.hasCerts ? [["certificates", "Certificates"]] : []), ["skills", "Skills"], ["contact", "Contact"],
  ];
  return links.map(([id, label]) => `<a class="nav__link" href="${base}#${id}" data-spy="${id}">${label}</a>`).join("");
}

function header(d, base) {
  const p = d.profile;
  return `<a class="skip" href="#main">Skip to content</a>
<header class="nav" data-nav>
  <div class="nav__bar"><span class="nav__progress" aria-hidden="true"></span>
    <a class="nav__brand" href="${base || "/"}"><span class="nav__mono" aria-hidden="true">NS</span><span class="nav__name">Naresh Suthar</span><span class="sr-only">, home</span></a>
    <nav class="nav__links" aria-label="Primary">${navLinks(d, base)}<span class="nav__dash" aria-hidden="true"></span></nav>
    <div class="nav__actions">
      <a class="nav__btn" href="/${p.cv}" download data-magnetic>${IC.dl}<span>CV</span></a>
      <button type="button" class="nav__btn nav__btn--exe" data-palette-open aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K" data-magnetic><kbd>⌘K</kbd><span>naresh.exe</span></button>
      <button type="button" class="nav__btn nav__btn--theme" data-theme-toggle aria-pressed="false" aria-label="Midnight theme" data-magnetic><svg class="ic" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path class="ic-moon" d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/><g class="ic-sun"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></g></svg></button>
      <button type="button" class="nav__btn nav__btn--system" data-system-toggle aria-pressed="false" data-magnetic><span class="nav__sys-dot" aria-hidden="true"></span><span>System view</span></button>
    </div>
  </div>
</header>
<nav class="dock" aria-label="Quick actions">
  <a class="dock__item" href="${base}#projects">Work</a>
  <a class="dock__item" href="/${p.cv}" download>CV</a>
  <button type="button" class="dock__item" data-palette-open aria-haspopup="dialog">naresh.exe</button>
  <button type="button" class="dock__item" data-sheet-open aria-haspopup="dialog" aria-controls="sheet">Menu</button>
</nav>
<dialog class="sheet" id="sheet" aria-label="Site menu">
  <div class="sheet__head"><span class="mono">Menu</span><button type="button" class="sheet__close" data-sheet-close aria-label="Close menu">${IC.close}</button></div>
  <nav class="sheet__links" aria-label="Sections">${navLinks(d, base)}</nav>
  <button type="button" class="sheet__sys" data-system-toggle aria-pressed="false">System view</button>
  <button type="button" class="sheet__sys" data-theme-toggle aria-pressed="false">Midnight theme</button>
</dialog>`;
}

function footer(d, base) {
  const p = d.profile;
  const year = new Date().getFullYear();
  const sig = [p.givenName, p.familyName].map((w, k) => `<span class="foot__w">${[...w].map((c) => `<span class="ch">${esc(c)}</span>`).join("")}</span>`).join(" ");
  return `<footer class="foot night">
  <div class="wrap foot__grid">
    <div class="foot__cta">
      <p class="foot__kicker mono">Have a project, an internship or an idea?</p>
      <a class="foot__mail" href="mailto:${p.email}" data-magnetic><span>${esc(p.email)}</span>${IC.arrow}</a>
      <p class="foot__alt">or <a href="${p.whatsapp}" ${ext}>WhatsApp</a> · <a href="${base}#contact">the contact form</a></p>
    </div>
    <nav class="foot__links" aria-label="Footer">
      <div><p class="foot__h mono">Site</p><a href="${base}#projects">Work</a><a href="${base}#experience">Groww-IT</a><a href="${base}#hackathons">Hackathons</a><a href="${base}#faq">FAQ</a><a href="${base}#contact">Contact</a><a href="/resume/">Resume</a></div>
      <div><p class="foot__h mono">Web</p><a href="${p.site}">nareshsuthar.me</a><a href="https://groww-it.com/" ${ext}>groww-it.com</a></div>
      <div><p class="foot__h mono">Elsewhere</p>${p.profiles.map((x) => `<a href="${x.url}" ${ext}>${x.label}</a>`).join("")}</div>
    </nav>
    <div class="foot__base">
      <p class="foot__sig" data-letters><span class="sr-only">${esc(p.name)}</span><span aria-hidden="true">${sig}</span></p>
      <p class="foot__line mono">© ${year} ${esc(p.name)} · Founder, Groww-IT<span class="foot__keys"> · <button type="button" class="linkbtn" data-palette-open aria-haspopup="dialog">Ctrl/⌘ K runs naresh.exe</button> · <button type="button" class="linkbtn" data-keys-open aria-haspopup="dialog">? shortcuts</button></span></p>
    </div>
  </div>
</footer>`;
}

function keysDialog() {
  const K = (x) => `<kbd>${x}</kbd>`;
  const k = [[`${K("Ctrl")} / ${K("⌘")} + ${K("K")}`, "Run naresh.exe"], [`${K("J")} / ${K("K")}`, "Next / previous section"], [K("T"), "Light / midnight theme"], [K("S"), "System view"], [K("?"), "This list"], [K("Esc"), "Close"]];
  return `<dialog class="pal keys" id="keys" aria-labelledby="keys-title">
  <div class="pal__inner">
    <p class="pal__prompt mono" id="keys-title"><span aria-hidden="true">~$</span> keyboard shortcuts</p>
    <dl class="keys__list">${k.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl>
    <p class="pal__hint mono">Or type <b>help</b> in the terminal under About. <button type="button" class="linkbtn" data-keys-close>Close</button></p>
  </div>
</dialog>`;
}

/* naresh.exe command palette: commands are data; JS wires actions */
function palette(d, base) {
  const p = d.profile;
  const sections = [["about", "About"], ["projects", "Work"], ["experience", "Groww-IT"], ["achievements", "HackIndia"], ["hackathons", "Hackathons"], ...(d.hasCerts ? [["certificates", "Certificates"]] : []), ["skills", "Skills"], ["faq", "FAQ"], ["contact", "Contact"]];
  const cmds = [
    ...sections.map(([id, l]) => ({ group: "Go to", label: l, href: `${base}#${id}` })),
    ...d.cases.map((c) => ({ group: "Open project", label: c.name, href: `/work/${c.slug}/` })),
    { group: "Open project", label: "Groww-IT case study", href: "/work/groww-it/" },
    { group: "Action", label: "Download CV", href: `/${p.cv}`, download: true },
    { group: "Action", label: "Copy email address", action: "copy-email" },
    { group: "Action", label: "Open groww-it.com", href: "https://groww-it.com/", external: true },
    { group: "Action", label: "Toggle System view", action: "system" },
    { group: "Action", label: "Toggle midnight theme", action: "theme" },
    { group: "Action", label: "Toggle reduced motion", action: "motion" },
  ];
  const item = (c, i) => {
    const attrs = c.href ? `data-href="${esc(c.href)}"${c.download ? " data-download" : ""}${c.external ? " data-external" : ""}` : `data-action="${c.action}"`;
    return `<li role="option" id="cmd-${i}" class="pal__item" ${attrs} aria-selected="false"><span class="pal__group mono">${c.group}</span><span>${esc(c.label)}</span></li>`;
  };
  return `<dialog class="pal" id="palette" aria-labelledby="pal-title" data-email="${esc(p.email)}">
  <div class="pal__inner">
    <p class="pal__prompt mono" id="pal-title"><span aria-hidden="true">~$</span> run naresh.exe</p>
    <label class="sr-only" for="pal-input">Filter commands</label>
    <input id="pal-input" class="pal__input" type="text" autocomplete="off" spellcheck="false" placeholder="Type a command or section…" role="combobox" aria-expanded="true" aria-controls="pal-list" aria-autocomplete="list">
    <ul class="pal__list" id="pal-list" role="listbox" aria-label="Commands">${cmds.map(item).join("")}</ul>
    <p class="pal__hint mono" aria-hidden="true">↑↓ move · Enter run · Esc close</p>
  </div>
</dialog>
<p class="toast" role="status" aria-live="polite" data-toast></p>
<button type="button" class="totop" data-totop aria-label="Back to top"><svg viewBox="0 0 48 48" aria-hidden="true"><circle class="totop__track" cx="24" cy="24" r="22"/><circle class="totop__bar" cx="24" cy="24" r="22" pathLength="100"/></svg><span aria-hidden="true">↑</span></button>`;
}

function page(d, meta, body, base = "") {
  return `${head(d, meta)}
<body>
${header(d, base)}
<main id="main" tabindex="-1">
${body}
</main>
${footer(d, base)}
${palette(d, base)}
${keysDialog()}
</body>
</html>
`;
}

/* ---------- home sections ---------- */
function hero(d, IM) {
  const p = d.profile, h = p.hero;
  return `<section class="hero" aria-labelledby="hero-name">
  <div class="wrap">
    <div class="hero__top">
      <p class="pill"><span class="pill__dot" aria-hidden="true"></span>${esc(p.availability)}</p>
      <p class="hero__clock mono">${esc(p.clockPlace)} · <time data-clock>IST</time> IST</p>
    </div>
    <div class="hero__grid">
      <div class="hero__copy">
        <p class="label">${esc(h.label)}</p>
        <h1 class="hero__name" id="hero-name"><span class="sr-only">${esc(p.givenName)} ${esc(p.familyName)}</span>${[p.givenName, p.familyName].map((w, k) => `<${k ? "em" : "span"} class="hero__w" aria-hidden="true">${[...w].map((c, i) => `<span class="ch" style="--i:${i + k * 6}">${esc(c)}</span>`).join("")}</${k ? "em" : "span"}>`).join("")}</h1>
        <p class="hero__line">${esc(h.line)}</p>
        <div class="hero__ctas">
          <a class="btn btn--ink" href="#projects" data-magnetic><span>View work</span>${IC.down}</a>
          <a class="btn btn--line" href="/${p.cv}" download data-magnetic><span>Download CV</span>${IC.dl}</a>
        </div>
      </div>
      <figure class="hero__figure" data-cursor="system">
        ${lens(IM, "portrait-main", { systemPhoto: "portrait", alt: h.portrait.alt, sizes: "(min-width: 1024px) 30vw, (min-width: 768px) 60vw, 100vw", eager: true, notes: h.annotations, label: "Portrait annotations" })}
        <figcaption class="mono">${esc(h.portrait.caption)}</figcaption>
        ${d.flagships[0] ? `<a class="hero__latest" href="#work-${d.flagships[0].slug}"><span class="mono">Latest project</span><strong>${esc(d.flagships[0].name)}</strong><span class="hero__latest-tag">${esc(d.flagships[0].tag)}</span>${IC.arrow}</a>` : ""}
        <a class="hero__badge" href="#projects" aria-label="Scroll to selected work">
          <svg viewBox="0 0 120 120" aria-hidden="true"><defs><path id="badge-ring" d="M60 60m-47 0a47 47 0 1 1 94 0a47 47 0 1 1-94 0"/></defs><text><textPath href="#badge-ring" textLength="292">${esc(h.label)} · </textPath></text></svg>
          <span class="hero__badge-arrow" aria-hidden="true">${IC.down}</span>
        </a>
      </figure>
    </div>
    <ul class="hero__facts" aria-label="Verified facts">${h.facts.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>
  </div>
</section>
<div class="ticker" aria-hidden="true"><div class="ticker__track">${[0, 1].map(() => `<p class="ticker__set">${d.stack.nodes.map((n) => n.id).filter((id) => d.usedTech.has(id)).map((t) => `<span>${esc(t)}</span>`).join("")}</p>`).join("")}</div></div>`;
}

function sectionHead(n, label, id, title, lead) {
  return `<header class="sec__head">
      <p class="sec__index mono"><span>${pad(n)}</span> ${label}</p>
      <h2 class="sec__title" id="${id}">${title}</h2>
      ${lead ? `<p class="sec__lead">${lead}</p>` : ""}
    </header>`;
}

// About: a terminal card. Every value comes from profile.json / experience.json; lines type in once when seen (static without JS or with reduced motion).
function terminal(d) {
  const p = d.profile, m = p.manifesto, g = d.experience.items.find((x) => x.id === "groww-it");
  const top = ["React", "Node.js", "PostgreSQL", "MongoDB"];
  const kv = [["role", p.role], ["founder", g ? g.organization : p.founderOf], ["studying", `B.Tech CSE · ${m.education.school.split(",")[0]}`], ["batch", m.education.batch.replace(/\s/g, "")], ["stack", top], ["open_to", p.availability.replace(/^Available for /, "")]];
  const val = (v) => Array.isArray(v) ? `[${v.map((x) => `<s>"${esc(x)}"</s>`).join(", ")}]` : `<s>"${esc(v)}"</s>`;
  const prompt = `<b>naresh@vadodara</b>:<i>~</i>$ `;
  const lines = [
    `<span class="term__cmd">${prompt}<u>whoami</u></span>`,
    `<span>${esc(p.name)}, ${esc(p.role)}</span>`,
    `<span class="term__cmd">${prompt}<u>cat now.json</u></span>`,
    `<span>{</span>`,
    ...kv.map(([k, v], i) => `<span>  <q>"${k}"</q>: ${val(v)}${i < kv.length - 1 ? "," : ""}</span>`),
    `<span>}</span>`,
    `<span class="term__cmd term__idle">${prompt}<span class="term__caret"></span></span>`,
  ];
  // Data for the interactive prompt (JSON, not script: CSP stays script-src 'self')
  const ach = d.achievements.hackindia;
  const data = {
    name: p.name, role: p.role, email: p.email, whatsapp: p.whatsapp, phone: p.phoneDisplay, cv: `/${p.cv}`, location: p.location,
    profiles: p.profiles.map((x) => ({ label: x.label, url: x.url })),
    groww: g ? { url: g.url, summary: g.summary, builds: g.highlights } : null,
    projects: [...d.flagships, ...d.cases].map((x) => ({ slug: x.slug, name: x.name, line: x.description, href: x.kind === "case" ? `/work/${x.slug}/` : `#work-${x.slug}` })),
    team: d.team.map((x) => ({ slug: x.slug, name: x.name, line: x.description, href: `#team-${x.slug}` })),
    hackathons: d.hackathons.items.map((h) => ({ name: h.name, result: h.result })),
    hackindia: { badges: ach.badges.map((b) => `${b.value} ${b.label}`), note: ach.note, url: ach.profileUrl },
    stack: d.stack.groups.map((gr) => ({ group: gr, items: d.stack.nodes.filter((n) => n.group === gr).map((n) => n.id) })),
  };
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return `<figure class="term" data-term>
        <div class="term__bar" aria-hidden="true"><span></span><span></span><span></span><p class="mono">~/naresh: zsh</p></div>
        <div class="term__scroll" data-term-scroll>
          <pre class="term__body" aria-hidden="true">${lines.map((l, i) => l.replace(/^<span/, `<span style="--i:${i}"`)).join("")}</pre>
          <div class="term__out" role="log" aria-live="polite" aria-label="Terminal output" data-term-out></div>
          <form class="term__form" data-term-form style="--i:${lines.length - 1}" autocomplete="off">
            <label for="term-in" class="term__ps"><span aria-hidden="true"><b>naresh@vadodara</b>:<i>~</i>$</span><span class="sr-only">Terminal. Type a command such as help, then press Enter</span></label>
            <input id="term-in" class="term__in" type="text" spellcheck="false" autocapitalize="off" enterkeyhint="send" placeholder="type help" data-term-in>
          </form>
        </div>
        <script type="application/json" id="term-data">${json}</script>
      </figure>`;
}

function manifesto(d, IM) {
  const m = d.profile.manifesto;
  return `<section class="sec manifesto" id="about" aria-labelledby="about-title">
  <div class="wrap">
    <div class="manifesto__top">
      ${sectionHead(2, "About", "about-title", `${esc(m.statement[0])} <em>${esc(m.statement[1])}</em>`)}
      ${terminal(d)}
    </div>
    <div class="manifesto__grid">
      <div class="manifesto__copy" data-words>
        ${m.paragraphs.map((t) => `<p>${esc(t)}</p>`).join("\n        ")}
      </div>
      <aside class="manifesto__side">
        ${picture(IM, "portrait-suit", { alt: "Naresh Suthar in a black suit and tie, standing in a dark doorway", sizes: "(min-width: 1024px) 26vw, 80vw", cls: "manifesto__photo" })}
        <dl class="specs">
          <div><dt class="mono">Education</dt><dd>${esc(m.education.degree)}<br>${esc(m.education.school)}</dd></div>
          <div><dt class="mono">Batch</dt><dd>${esc(m.education.batch)}</dd></div>
          <div><dt class="mono">CGPA</dt><dd>${esc(m.education.cgpa)}</dd></div>
          <div><dt class="mono">Roles</dt><dd>${m.roles.map(esc).join("<br>")}</dd></div>
        </dl>
      </aside>
    </div>
    <dl class="stats">${m.stats.map((s) => `<div><dt class="mono">${esc(s.label)}</dt><dd>${esc(s.value)}</dd></div>`).join("")}</dl>
  </div>
</section>`;
}

function facts(p) {
  const rows = [
    ["Stack", p.stack.join(" · ")],
    ["Responsibilities", p.role],
    ["Capabilities", p.capabilities.join(" · ")],
    ...(p.deployment ? [["Deployment", `${p.deployment} · <a href="${p.live}" ${ext}>${host(p.live)}</a>`]] : []),
  ];
  return `<dl class="facts">${rows.map(([k, v]) => `<div><dt class="mono">${k}</dt><dd>${k === "Deployment" ? v : esc(v)}</dd></div>`).join("")}</dl>`;
}

// hover preview: a real full-page capture of the live site scrolls inside the frame (loaded on hover only)
function preview(IM, name) {
  const f = IM[name + "-full"];
  if (!f) return "";
  const w = f.variants[f.variants.length - 1];
  return ` data-preview="/assets/img/${name}-full-${w}.webp" data-preview-ratio="${(f.height / f.width).toFixed(4)}"`;
}

function device(IM, p, eager = false, href = "") {
  const name = shotName(p);
  const tag = href ? "a" : "div";
  return `<${tag} class="device"${href ? ` href="${href}" data-transition data-cursor="preview"` : ""}${preview(IM, name)}>
          <div class="device__bar" aria-hidden="true"><span></span><span></span><span></span><span class="device__url mono">${host(p.live)}</span></div>
          <div class="device__view">${picture(IM, name, { alt: p.screenshotAlt, sizes: "(min-width: 1024px) 32vw, 100vw", eager, cls: "device__shot" })}</div>
        </${tag}>`;
}

function caseLinks(p) {
  return `<p class="pj__links">
          <a class="btn btn--ink btn--sm" href="${p.live}" ${ext}><span>Open live</span>${IC.arrow}</a>
          ${p.repo ? `<a class="btn btn--line btn--sm" href="${p.repo}" ${ext}><span>Repository</span>${IC.arrow}</a>` : ""}
        </p>`;
}

function flagship(p, i, total) {
  return `
    <article class="case flag" id="work-${p.slug}" aria-labelledby="case-${p.slug}">
      <header class="flag__head">
        <p class="case__index mono">${pad(i + 1)} / ${total} · ${esc(p.tag)}</p>
        <p class="flag__badge mono">${IC.shield}<span>${esc(p.badge)}</span></p>
        <h3 class="case__title flag__title" id="case-${p.slug}">${esc(p.name)}</h3>
        <p class="case__desc">${esc(p.description)}</p>
        <ul class="flag__chips mono" aria-label="Status">
          <li>${p.portals.count} portals</li>
          <li class="flag__lock">${IC.lock}<span>${esc(p.sourceStatus)}</span></li>
        </ul>
      </header>
      <ul class="flag__tiles">${p.tiles.map((t) => `
        <li class="flag__tile">${IC[t.icon] || ""}<h4>${esc(t.title)}</h4><p>${esc(t.line)}</p></li>`).join("")}
      </ul>
      <figure class="flag__layers" aria-labelledby="layers-${p.slug}">
        <figcaption class="mono" id="layers-${p.slug}">Stack by layer</figcaption>
        <ol>${p.layers.map((l, k) => `<li style="--k:${k}"><span class="mono">${esc(l.name)}</span><ul class="tags">${l.tech.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></li>`).join("")}</ol>
      </figure>
      <div class="flag__foot">
        <p class="flag__portals"><span class="mono">Portals</span> ${p.portals.known.map(esc).join(" · ")}&nbsp;<span class="flag__more mono">+1</span></p>
        <blockquote class="flag__quote"><p>${esc(p.quote)}</p></blockquote>
      </div>
    </article>`;
}

function work(d, IM) {
  const lead = d.flagships.length;
  const total = pad(lead + d.cases.length);
  const flags = d.flagships.map((p, i) => flagship(p, i, total)).join("");
  const cases = d.cases.map((p, j) => { const i = j + lead; return `
    <article class="case" id="work-${p.slug}" aria-labelledby="case-${p.slug}">
      <div class="case__stage">${device(IM, p, false, `/work/${p.slug}/`)}</div>
      <div class="case__body">
        <p class="case__index mono">${pad(i + 1)} / ${total} · ${esc(p.category)}</p>
        <h3 class="case__title" id="case-${p.slug}"><a href="/work/${p.slug}/" data-transition>${esc(p.name)}</a></h3>
        <p class="case__desc">${esc(p.description)}</p>
        ${facts(p)}
        <p class="case__links">
          <a class="btn btn--ink btn--sm" href="/work/${p.slug}/" data-transition data-cursor="open"><span>Case study</span>${IC.arrow}</a>
          <a class="btn btn--line btn--sm" href="${p.live}" ${ext}><span>Open live</span>${IC.arrow}</a>
          ${p.repo ? `<a class="btn btn--line btn--sm" href="${p.repo}" ${ext}><span>Repository</span>${IC.arrow}</a>` : ""}
        </p>
      </div>
    </article>`; }).join("");

  const team = d.team.map((p) => `
      <li class="team__item">
        <article aria-labelledby="team-${p.slug}">
          <p class="mono team__cat">${esc(p.category)}</p>
          <h3 class="team__title" id="team-${p.slug}">${esc(p.title)}</h3>
          <p class="team__badge mono">${esc(p.team)}</p>
          <p class="team__desc">${esc(p.description)}</p>
          <p class="team__role"><span class="mono">My part</span> ${esc(p.role)}</p>
          <ul class="tags" aria-label="${esc(p.name)} technologies">${p.stack.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
          <a class="team__link" href="${p.link.href}" ${p.link.href.startsWith("http") ? ext : ""}>${esc(p.link.label)} ${IC.arrow}</a>
        </article>
      </li>`).join("");

  return `<section class="sec work" id="projects" aria-labelledby="work-title">
  <div class="wrap">
    ${sectionHead(1, "Work", "work-title", "Selected <em>work</em>", "Client and personal products, shown with real screenshots of the live sites.")}
    <div class="work__layout">
      <nav class="work__rail" aria-label="Projects">${[...d.flagships, ...d.cases].map((p, i) => `<a href="#work-${p.slug}" class="mono"><span>${pad(i + 1)}</span> ${esc(p.name)}</a>`).join("")}<a href="#experience" class="mono"><span>→</span> Groww-IT</a><a href="#team-work" class="mono"><span>+</span> Team work</a></nav>
      <div class="work__cases">${flags}${cases}
      </div>
    </div>
    <div class="team" id="team-work">
      <h3 class="team__head">Team &amp; hackathon projects</h3>
      <p class="team__intro">Built with student and hackathon teams. My part in each is stated; repositories live on teammates' accounts.</p>
      <ul class="team__list">${team}
      </ul>
    </div>
    <p class="work__more"><a class="btn btn--line" href="https://github.com/naresh-sutharr" ${ext} data-magnetic><span>All repositories on GitHub</span>${IC.arrow}</a></p>
  </div>
</section>`;
}

function growwit(d, IM) {
  const g = d.experience.items.find((x) => x.id === "groww-it");
  return `<section class="sec night" id="experience" aria-labelledby="gi-title">
  <div class="wrap">
    <header class="sec__head">
      <p class="sec__index mono"><span>03</span> Venture</p>
      <h2 class="sec__title" id="gi-title">Founder, <em>Groww-IT</em></h2>
    </header>
    <div class="night__grid">
      <div class="night__copy">
        <img class="night__logo" src="/${g.logo}" width="72" height="72" alt="Groww-IT logo" loading="lazy" decoding="async">
        ${g.siteCopy ? `<blockquote class="night__quote" cite="${g.url}"><p>${esc(g.siteCopy.headline)}</p><p>${esc(g.siteCopy.lede)}</p><footer class="mono">From ${host(g.url)}</footer></blockquote>` : ""}
        <p class="night__lead">${esc(g.summary)}</p>
        <p>${esc(g.role_details)}</p>
        <h3 class="mono night__sub">What Groww-IT builds</h3>
        <ol class="night__list">${g.highlights.map((h, i) => `<li><span class="mono">${pad(i + 1)}</span>${esc(h)}</li>`).join("")}</ol>
        <p class="night__stack mono">Stack · ${g.tech.map(esc).join(" · ")}</p>
        <p class="night__ctas">
          <a class="btn btn--light" href="${g.url}" ${ext} data-magnetic><span>Visit groww-it.com</span>${IC.arrow}</a>
          <a class="btn btn--ghostlight" href="/work/groww-it/" data-transition><span>Case study</span>${IC.arrow}</a>
        </p>
      </div>
      <figure class="night__shot">
        ${device(IM, { live: g.url, screenshot: g.screenshot, screenshotAlt: g.screenshotAlt }, false, "/work/groww-it/")}
        <figcaption class="mono">Live homepage, captured from ${host(g.url)}</figcaption>
      </figure>
    </div>
  </div>
</section>`;
}

function hackindia(d, IM) {
  const a = d.achievements.hackindia;
  const [g, u] = a.badges;
  return `<section class="sec rank" id="achievements" aria-labelledby="hi-title">
  <div class="wrap">
    ${sectionHead(4, "HackIndia", "hi-title", "HackIndia <em>leaderboard</em>", esc(a.description))}
    <div class="rank__grid" data-plates>
      <div class="rank__plate" data-depth="1">
        <p class="rank__num" data-rank="${g.value.slice(1)}">${esc(g.value)}</p>
        <p class="mono">HackIndia · ${esc(g.label)}</p>
      </div>
      <div class="rank__plate" data-depth="2">
        <p class="rank__num" data-rank="${u.value.slice(1)}">${esc(u.value)}</p>
        <p class="mono">HackIndia · ${esc(u.label)} Rank</p>
      </div>
      <figure class="rank__photo">
        ${picture(IM, "trophy", { alt: "Naresh Suthar holding a trophy", sizes: "240px" })}
      </figure>
    </div>
    <dl class="rank__extra">${a.stats.map((s) => `<div><dt class="mono">${esc(s.label)}</dt><dd>${esc(s.value)}</dd></div>`).join("")}</dl>
    <p class="note">${esc(a.note)}</p>
    <p><a class="btn btn--line" href="${a.profileUrl}" ${ext} data-magnetic><span>${esc(a.profileLabel)}</span>${IC.arrow}</a></p>
  </div>
</section>`;
}

function fmtDate(iso) {
  const [y, m, dd] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, dd)).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

function hackathons(d) {
  const items = d.hackathons.items.map((h, i) => {
    const meta = [
      h.organizers?.length ? `<li><span class="sr-only">Organised by </span>${esc(h.organizers.join(" × "))}</li>` : "",
      h.location ? `<li><span class="sr-only">Location: </span>${esc(h.location)}</li>` : "",
      h.date ? `<li><time datetime="${h.date}">${fmtDate(h.date)}</time></li>` : "",
      Array.isArray(h.team) && h.team.length ? `<li>Team: ${esc(["Naresh Suthar", ...h.team].join(", "))}</li>` : typeof h.team === "string" && h.team ? `<li>${esc(h.team)}</li>` : "",
    ].join("");
    const proj = h.project ? `<p class="route__proj"><span class="mono">Built</span> ${esc(h.project.name)}: ${esc(h.project.tagline)}</p>` : "";
    return `
      <li class="route__node" id="hack-${h.id}">
        <span class="route__dot mono" aria-hidden="true">${pad(i + 1)}</span>
        <article class="route__card" aria-labelledby="hack-t-${h.id}">
          <p class="route__result mono">${esc(h.result)}</p>
          <h3 id="hack-t-${h.id}">${esc(h.name)}</h3>
          <ul class="route__meta mono">${meta}</ul>
          <p>${esc(h.description)}</p>${proj}
        </article>
      </li>`;
  }).join("");
  return `<section class="sec route" id="hackathons" aria-labelledby="hk-title">
  <div class="wrap">
    ${sectionHead(5, "Hackathons", "hk-title", "Six <em>sprints</em>", "Rapid architecture, live debugging and shipping working software under 24–36 hour deadlines.")}
  </div>
  <div class="route__track" data-route>
   <div class="route__sticky">
    <svg class="route__line" aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 1000 10"><path d="M0 5H1000" pathLength="1"/></svg>
    <ol class="route__list">${items}
    </ol>
   </div>
  </div>
</section>`;
}

function certificates(d) {
  if (!d.hasCerts) return "";
  const items = d.certs.map((c, i) => `
      <li class="drawer__card" style="--i:${i}">
        <button type="button" class="drawer__btn" data-cert="${i}" data-cursor="view">
          <img src="${esc(c.thumb)}" alt="${esc(`${c.title}: ${c.event}`)}" loading="lazy" decoding="async" width="800" height="566">
        </button>
        <figure><figcaption><span>${esc(c.event)}</span><span class="mono">${esc(c.issuer)}${c.date ? " · " + esc(c.date) : ""}</span></figcaption></figure>
      </li>`).join("");
  return `<section class="sec drawer" id="certificates" aria-labelledby="ct-title">
  <div class="wrap">
    ${sectionHead(6, "Certificates", "ct-title", "The <em>archive</em>", "Original certificates. Select one to read it at full size.")}
    <ul class="drawer__stack">${items}</ul>
  </div>
</section>`;
}

/* Stack map: nodes evidenced by projects, edges tech → project. Static, hand-tuned columns. */
function stack(d) {
  const { groups, nodes, selfReported } = d.stack;
  const projects = [
    ...d.flagships.map((p) => ({ id: p.slug, name: p.name, tech: p.stack })),
    ...d.cases.map((p) => ({ id: p.slug, name: p.name, tech: [...p.stack, p.deployment].filter(Boolean) })),
    { id: "groww-it", name: "Groww-IT", tech: d.experience.items.find((x) => x.id === "groww-it").tech },
    ...d.team.map((p) => ({ id: p.slug, name: p.name, tech: p.stack })),
  ];
  const canon = (t) => nodes.find((n) => n.id === t || n.alias?.includes(t))?.id;
  const used = nodes.map((n) => ({ ...n, projects: projects.filter((p) => p.tech.some((t) => canon(t) === n.id)).map((p) => p.id) })).filter((n) => n.projects.length);

  // layout: tech nodes in a left column grouped; projects in a right column
  const W = 900, rowH = 30, top = 24;
  let y = top; const tpos = {};
  for (const g of groups) { y += 30; for (const n of used.filter((n) => n.group === g)) { tpos[n.id] = y; y += rowH; } y += 6; }
  const H = y + 10;
  const pgap = (H - 2 * top) / (projects.length - 1 || 1);
  const ppos = Object.fromEntries(projects.map((p, i) => [p.id, top + i * pgap]));
  const tx = 300, px = 620;
  const edges = used.flatMap((n) => n.projects.map((pid) => `<path class="map__edge" data-t="${esc(n.id)}" data-p="${pid}" d="M${tx + 8} ${tpos[n.id]} C ${(tx + px) / 2} ${tpos[n.id]}, ${(tx + px) / 2} ${ppos[pid]}, ${px - 8} ${ppos[pid]}"/>`)).join("");
  let gy = top; const glabels = groups.map((g) => { const ids = used.filter((n) => n.group === g); const s = `<text class="map__group" x="${tx + 8}" y="${gy + 14}" text-anchor="end">${g.toUpperCase()}</text>`; gy += 30 + ids.length * rowH + 6; return ids.length ? s : ""; }).join("");
  const tnodes = used.map((n) => `<g class="map__node" tabindex="0" role="button" aria-label="${esc(n.id)}: used in ${n.projects.length} project${n.projects.length > 1 ? "s" : ""}" data-t="${esc(n.id)}" transform="translate(${tx} ${tpos[n.id]})"><circle r="4"/><text x="-14" y="4" text-anchor="end">${esc(n.id)}</text></g>`).join("");
  const pnodes = projects.map((p) => `<g class="map__node map__node--p" tabindex="0" role="button" aria-label="${esc(p.name)}" data-p="${p.id}" transform="translate(${px} ${ppos[p.id]})"><rect x="-4" y="-4" width="8" height="8"/><text x="16" y="4">${esc(p.name)}</text></g>`).join("");

  const list = groups.map((g) => {
    const ids = used.filter((n) => n.group === g);
    return ids.length ? `<div><h3 class="mono">${g}</h3><ul>${ids.map((n) => `<li>${esc(n.id)} <span class="stack__ev">${n.projects.map((pid) => projects.find((p) => p.id === pid).name).join(", ")}</span></li>`).join("")}</ul></div>` : "";
  }).join("");

  return `<section class="sec stack" id="skills" aria-labelledby="sk-title">
  <div class="wrap">
    <div class="stack__top">
    ${sectionHead(d.hasCerts ? 7 : 6, "Skills", "sk-title", "The stack, <em>by evidence</em>", "Each technology links to the projects that use it. Hover or focus one to trace it.")}
    <div class="globe" aria-hidden="true"><canvas class="globe__cv" data-cursor="drag" data-globe="${esc(JSON.stringify(used.map((n) => ({ t: n.id, p: n.projects.map((pid) => projects.find((p) => p.id === pid).name) }))))}"></canvas><p class="globe__cap mono">Drag to spin · point at a technology</p></div>
    </div>
    <div class="map" aria-hidden="true"><svg viewBox="0 0 ${W} ${H}" class="map__svg">${edges}${glabels}${tnodes}${pnodes}</svg></div>
    <div class="stack__list">${list}</div>
    <p class="stack__also"><span class="mono">Also works with</span> ${selfReported.map(esc).join(" · ")}</p>
  </div>
</section>`;
}

function faq(d) {
  return `<section class="sec faq" id="faq" aria-labelledby="faq-title">
  <div class="wrap">
    ${sectionHead(d.hasCerts ? 8 : 7, "Answers", "faq-title", "Naresh Suthar, <em>in brief</em>").replace("</header>", `<div class="ask">
        <p class="ask__q">Didn't find your answer?</p>
        <div class="ask__btns"><a class="btn btn--ink btn--sm" href="mailto:${esc(d.profile.email)}">Email me</a><a class="btn btn--line btn--sm" href="${esc(d.profile.whatsapp)}" ${ext}>WhatsApp</a><button type="button" class="btn btn--line btn--sm" data-palette-open aria-haspopup="dialog">Run naresh.exe</button></div>
      </div>
    </header>`)}
    <div class="faq__list">${d.profile.faq.map((f) => `
      <details class="faq__item"><summary><h3>${esc(f.q)}</h3><span class="faq__sign" aria-hidden="true"></span></summary><p>${esc(f.a)}</p></details>`).join("")}
    </div>
  </div>
</section>`;
}

function contact(d) {
  const p = d.profile, g = d.experience.items.find((x) => x.id === "groww-it");
  return `<section class="sec contact" id="contact" aria-labelledby="ct-heading">
  <div class="wrap">
    <div class="contact__top">
    <header class="sec__head">
      <p class="sec__index mono"><span>${pad(d.hasCerts ? 9 : 8)}</span> Contact</p>
      <h2 class="sec__title contact__title" id="ct-heading">Let's build something <em>that ships.</em></h2>
    </header>
    <aside class="tz" aria-label="Time zones" data-tz>
      <div class="tz__head"><p class="tz__label mono"><span class="tz__live" aria-hidden="true"></span>Local time, ${esc(p.clockPlace)}</p><span class="tz__zone mono">IST · UTC+5:30</span></div>
      <p class="tz__time"><time data-clock>--:--</time></p>
      <p class="tz__you" data-tz-you hidden></p>
      <div class="tz__bar" aria-hidden="true"><span class="tz__fill" data-tz-day></span><span class="tz__dot"></span></div>
      <div class="tz__scale mono" aria-hidden="true"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>
      <p class="tz__note">Email and WhatsApp reach me fastest. Messages from any time zone are welcome.</p>
    </aside>
    </div>
    <div class="contact__grid">
      <div class="contact__side">
        <p class="pill"><span class="pill__dot" aria-hidden="true"></span>${esc(p.availability)}</p>
        <dl class="contact__rows">
          <div><dt class="mono">Email</dt><dd><a href="mailto:${p.email}">${esc(p.email)}</a> <button type="button" class="copy" data-copy="${esc(p.email)}" aria-label="Copy email address">${IC.copy}</button></dd></div>
          <div><dt class="mono">Phone / WhatsApp</dt><dd><a href="tel:${p.phone}">${esc(p.phoneDisplay)}</a> · <a href="${p.whatsapp}" ${ext}>WhatsApp</a></dd></div>
          <div><dt class="mono">Location</dt><dd><a href="${esc(p.mapsUrl)}" ${ext}>${esc(p.location)}</a></dd></div>
          <div><dt class="mono">Profiles</dt><dd>${p.profiles.map((x) => `<a href="${x.url}" ${ext}>${x.label}</a>`).join(" · ")}</dd></div>
        </dl>
        <p class="contact__acts"><a class="btn btn--line" href="/${p.cv}" download data-magnetic><span>Download CV</span>${IC.dl}</a><a class="btn btn--line" href="/naresh-suthar.vcf" download data-magnetic><span>Save contact</span>${IC.user}</a><button type="button" class="btn btn--line" data-share hidden><span>Share</span>${IC.share}</button></p>
      </div>
      <form class="form" action="https://formsubmit.co/ajax/${p.email}" method="POST" id="contact-form" aria-labelledby="form-title" novalidate>
        <h3 class="form__title" id="form-title">Send a message</h3>
        <input type="hidden" name="_captcha" value="false">
        <input type="hidden" name="_subject" value="New message from nareshsuthar.me">
        <p class="form__hp" aria-hidden="true"><label>Leave empty<input type="text" name="_honey" tabindex="-1" autocomplete="off"></label></p>
        <fieldset class="form__topics"><legend class="mono">What is it about?</legend>${["Internship", "Freelance project", "Collaboration", "Just saying hi"].map((t, i) => `<label class="chip"><input type="radio" name="topic" value="${t}"${i ? "" : " checked"}><span>${t}</span></label>`).join("")}</fieldset>
        ${g ? `<fieldset class="form__needs" data-needs hidden><legend class="mono">What do you need? <span>Optional</span></legend>${g.highlights.map((h) => `<label class="chip chip--sq"><input type="checkbox" value="${esc(h)}"><span>${esc(h)}</span></label>`).join("")}<input type="hidden" name="needs" value=""></fieldset>` : ""}
        <p class="field"><label for="f-name">Your name</label><input id="f-name" name="name" type="text" autocomplete="name" required aria-describedby="e-name"><span class="field__err" id="e-name"></span></p>
        <p class="field"><label for="f-email">Your email</label><input id="f-email" name="email" type="email" autocomplete="email" required aria-describedby="e-email"><span class="field__err" id="e-email"></span></p>
        <p class="field"><label for="f-msg">Message</label><textarea id="f-msg" name="message" rows="5" required aria-describedby="e-msg"></textarea><span class="field__row"><span class="field__err" id="e-msg"></span><span class="field__count mono" aria-hidden="true" data-count>0 / 10 min</span></span></p>
        <p class="form__foot"><button type="submit" class="btn btn--ink" data-magnetic><span>Send message</span>${IC.arrow}</button><span class="form__status" role="status" aria-live="polite"></span></p>
      </form>
    </div>
  </div>
</section>`;
}

/* ---------- structured data ---------- */
function personGraph(d) {
  const p = d.profile;
  const g = d.experience.items.find((x) => x.id === "groww-it");
  const knows = d.stack.nodes.map((n) => n.id).filter((id) => d.usedTech.has(id));
  return [
    {
      "@type": "Person", "@id": `${SITE}/#person`, name: p.name, url: `${SITE}/`,
      image: `${SITE}/assets/img/portrait-main-720.webp`, jobTitle: p.role,
      description: `${p.role}, Founder of Groww-IT, and Computer Science Engineering student at Parul University.`,
      email: `mailto:${p.email}`,
      address: { "@type": "PostalAddress", addressRegion: "Rajasthan", addressCountry: "IN" },
      affiliation: { "@type": "CollegeOrUniversity", name: "Parul University" },
      worksFor: { "@id": `${SITE}/#groww-it` },
      knowsAbout: knows,
      sameAs: p.profiles.map((x) => x.url),
    },
    {
      "@type": "Organization", "@id": `${SITE}/#groww-it`, name: "Groww-IT", url: g.url,
      logo: `${SITE}/${g.logo}`, description: g.summary, founder: { "@id": `${SITE}/#person` },
    },
    { "@type": "WebSite", "@id": `${SITE}/#website`, url: `${SITE}/`, name: p.name, inLanguage: "en-IN", publisher: { "@id": `${SITE}/#person` } },
  ];
}

function homeJsonld(d) {
  const env = d.hackathons.items.filter((h) => h.date).map((h) => ({
    "@type": "Event", name: h.name, startDate: h.date,
    eventStatus: "https://schema.org/EventScheduled", eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: { "@type": "Place", name: h.location },
    organizer: h.organizers?.length ? { "@type": "Organization", name: h.organizers.join(" × ") } : undefined,
    performer: { "@id": `${SITE}/#person` },
  }));
  return {
    "@context": "https://schema.org",
    "@graph": [
      ...personGraph(d),
      { "@type": "ProfilePage", "@id": `${SITE}/#profile`, url: `${SITE}/`, name: "Naresh Suthar | Full-Stack Developer & Founder of Groww-IT", isPartOf: { "@id": `${SITE}/#website` }, mainEntity: { "@id": `${SITE}/#person` }, dateModified: TODAY, inLanguage: "en-IN" },
      { "@type": "ItemList", "@id": `${SITE}/#projects`, name: "Projects by Naresh Suthar", itemListElement: [...d.flagships, ...d.cases, ...d.team].map((p, i) => ({ "@type": "ListItem", position: i + 1, item: { "@type": "WebApplication", name: p.title || p.name, description: p.description, applicationCategory: "WebApplication", operatingSystem: "Web", ...(p.kind !== "team" ? { ...(p.kind === "case" ? { url: `${SITE}/work/${p.slug}/` } : {}), author: { "@id": `${SITE}/#person` } } : { contributor: { "@id": `${SITE}/#person` } }) } })) },
      ...env,
      { "@type": "FAQPage", "@id": `${SITE}/#faq`, mainEntity: d.profile.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
    ],
  };
}

/* ---------- project pages ---------- */
function projectPage(d, IM, p) {
  const isGI = p.slug === "groww-it";
  const idx = d.cases.findIndex((c) => c.slug === p.slug);
  const next = isGI ? d.cases[0] : d.cases[idx + 1] || { slug: "groww-it", name: "Groww-IT" };
  const name = shotName(p);
  const body = `<article class="pj" aria-labelledby="pj-title">
  <div class="wrap">
    <nav class="crumbs mono" aria-label="Breadcrumb"><ol><li><a href="/">Home</a></li><li><a href="/#projects">Work</a></li><li aria-current="page">${esc(p.name)}</li></ol></nav>
    <header class="pj__head">
      <p class="label">${esc(p.category)}</p>
      <h1 class="pj__title" id="pj-title" tabindex="-1">${esc(p.name)}</h1>
      <p class="pj__desc">${esc(p.description)}</p>
      ${caseLinks(p)}
    </header>
    <div class="pj__stage">
      <div class="device device--lg">
        <div class="device__bar" aria-hidden="true"><span></span><span></span><span></span><span class="device__url mono">${host(p.live)}</span></div>
        ${picture(IM, name, { alt: p.screenshotAlt, sizes: "(min-width: 1440px) 1248px, 92vw", eager: true, cls: "device__shot" })}
      </div>
    </div>
    <div class="pj__grid">
      <section aria-labelledby="pj-facts"><h2 class="mono pj__h" id="pj-facts">Facts</h2>${facts(p)}</section>
      <section aria-labelledby="pj-resp"><h2 class="mono pj__h" id="pj-resp">Responsive</h2>
        <div class="resp">
          <figure class="resp__d">${picture(IM, name, { alt: `${p.name} at desktop width`, sizes: "(min-width: 1024px) 22vw, 50vw" })}</figure>
          <figure class="resp__t">${picture(IM, name + "-tablet", { alt: `${p.name} at tablet width`, sizes: "(min-width: 1024px) 11vw, 25vw" })}</figure>
          <figure class="resp__p">${picture(IM, name + "-phone", { alt: `${p.name} at phone width`, sizes: "(min-width: 1024px) 6vw, 16vw" })}</figure>
        </div>
        <p class="note">Captured from the live site at 1440, 820 and 390 pixels wide.</p>
      </section>
    </div>
    ${p.architecture ? `<section class="exploded" data-exploded aria-labelledby="pj-arch"><h2 class="mono pj__h" id="pj-arch">Architecture</h2><ol class="exploded__layers">${p.architecture.map((l) => `<li><button type="button" class="exploded__layer"><span class="mono">${esc(l.name)}</span> ${esc(l.detail || "")}</button></li>`).join("")}</ol></section>` : ""}
    <p class="pj__next"><span class="mono">Next</span> <a href="/work/${next.slug}/" data-transition>${esc(next.name)} ${IC.arrow}</a></p>
  </div>
</article>`;
  const meta = {
    title: `${p.name}: ${isGI ? "Founder case study" : "case study"} | Naresh Suthar`.slice(0, 60),
    description: `${p.description} ${isGI ? "Naresh Suthar is the Founder of Groww-IT." : "Built by Naresh Suthar, Full-Stack Developer."}`.slice(0, 160),
    path: `/work/${p.slug}/`, ogType: "article",
    preload: "",
    jsonld: {
      "@context": "https://schema.org",
      "@graph": [
        ...personGraph(d),
        isGI
          ? { "@type": "WebPage", "@id": `${SITE}/work/groww-it/#page`, url: `${SITE}/work/groww-it/`, name: "Groww-IT: Founder case study", about: { "@id": `${SITE}/#groww-it` }, author: { "@id": `${SITE}/#person` } }
          : { "@type": "WebApplication", "@id": `${SITE}/work/${p.slug}/#app`, name: p.title, url: p.live, description: p.description, image: `${SITE}/assets/img/${name}-1200.webp`, applicationCategory: "WebApplication", operatingSystem: "Web", author: { "@id": `${SITE}/#person` } },
        { "@type": "BreadcrumbList", itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: "Work", item: `${SITE}/#projects` },
          { "@type": "ListItem", position: 3, name: p.name, item: `${SITE}/work/${p.slug}/` },
        ] },
      ],
    },
  };
  return page(d, meta, body, "/");
}

/* ---------- entry ---------- */
export async function renderSite(root, log = console.log) {
  const rd = (f) => JSON.parse(fs.readFileSync(path.join(root, "data", f), "utf8"));
  const d = {
    profile: rd("profile.json"), projects: rd("projects.json"), stack: rd("stack.json"),
    experience: rd("experience.json"), achievements: rd("achievements.json"),
    hackathons: rd("hackathons.json"), certificates: rd("certificates.json"), resume: rd("resume.json"),
  };
  validate(d);
  const IM = loadImageManifest(root);
  d.flagships = d.projects.items.filter((p) => p.kind === "flagship");
  d.cases = d.projects.items.filter((p) => p.kind === "case");
  d.team = d.projects.items.filter((p) => p.kind === "team");
  d.certs = (d.certificates.items || []).filter((c) => c.file && c.thumb);
  d.hasCerts = d.certs.length > 0;
  d.usedTech = new Set();
  const all = [...d.flagships.flatMap((p) => p.stack), ...d.cases.flatMap((p) => [...p.stack, p.deployment]), ...d.team.flatMap((p) => p.stack), ...d.experience.items.find((x) => x.id === "groww-it").tech];
  for (const n of d.stack.nodes) if (all.some((t) => t === n.id || n.alias?.includes(t))) d.usedTech.add(n.id);

  const home = page(d, {
    title: "Naresh Suthar | Full-Stack Developer & Founder of Groww-IT",
    description: "Naresh Suthar: Full-Stack Developer, Founder of Groww-IT, and Computer Science Engineering student at Parul University. Work, hackathons and contact.",
    path: "/", ogType: "profile",
    preload: `<link rel="preload" as="image" type="image/webp" imagesrcset="/assets/img/portrait-main-480.webp 480w, /assets/img/portrait-main-720.webp 720w, /assets/img/portrait-main-1108.webp 1108w" imagesizes="(min-width: 1024px) 30vw, (min-width: 768px) 60vw, 100vw" fetchpriority="high">`,
    jsonld: homeJsonld(d),
  }, [hero(d, IM), work(d, IM), manifesto(d, IM), growwit(d, IM), hackindia(d, IM), hackathons(d), certificates(d), stack(d), faq(d), contact(d)].join("\n"));
  fs.writeFileSync(path.join(root, "index.html"), home);

  const g = d.experience.items.find((x) => x.id === "groww-it");
  const giProject = {
    slug: "groww-it", kind: "case", name: "Groww-IT", title: "Groww-IT", category: "Founder · web engineering studio",
    description: g.summary, role: g.role_details, capabilities: g.highlights, stack: g.tech,
    live: g.url, repo: null, screenshot: g.screenshot, screenshotAlt: g.screenshotAlt,
  };
  const pages = [...d.cases, giProject];
  for (const p of pages) {
    const dir = path.join(root, "work", p.slug);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "index.html"), projectPage(d, IM, p));
  }

  const notFound = page(d, { title: "Page not found | Naresh Suthar", description: "This page does not exist on nareshsuthar.me.", path: "/404.html", noindex: true },
    `<section class="lost"><div class="wrap"><p class="label">404</p><h1 class="sec__title" tabindex="-1">Nothing is built <em>here.</em></h1><p class="sec__lead">The address may be mistyped, or the page has moved.</p><p class="hero__ctas"><a class="btn btn--ink" href="/">Home</a><a class="btn btn--line" href="/#projects">Work</a><a class="btn btn--line" href="/#contact">Contact</a></p></div></section>`, "/");
  fs.writeFileSync(path.join(root, "404.html"), notFound);
  // contact card for "Save contact" (vCard 3.0, CRLF lines)
  { const p = d.profile, v = (x) => String(x).replace(/([,;\\])/g, "\\$1");
    fs.writeFileSync(path.join(root, "naresh-suthar.vcf"), ["BEGIN:VCARD", "VERSION:3.0", `N:${v(p.familyName)};${v(p.givenName)};;;`, `FN:${v(p.name)}`, "ORG:Groww-IT", `TITLE:${v(`Founder & ${p.role}`)}`, `EMAIL;TYPE=INTERNET:${p.email}`, `TEL;TYPE=CELL:${p.phone}`, `URL:${SITE}/`, `X-SOCIALPROFILE;TYPE=linkedin:${p.profiles.find((x) => x.id === "linkedin")?.url || ""}`, "END:VCARD", ""].join("\r\n")); }

  fs.mkdirSync(path.join(root, "resume"), { recursive: true });
  fs.writeFileSync(path.join(root, "resume", "index.html"), renderResume(d, SITE));

  const urls = ["/", ...pages.map((p) => `/work/${p.slug}/`), "/resume/"];
  fs.writeFileSync(path.join(root, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${SITE}${u}</loc><lastmod>${TODAY}</lastmod></url>`).join("\n")}\n</urlset>\n`);
  log(`  pages: index.html, 404.html, resume/, ${pages.map((p) => `work/${p.slug}/`).join(", ")}, sitemap.xml`);
}
