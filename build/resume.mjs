/**
 * /resume/: a one-page, print-ready resume built from the same data as the site
 * (data/resume.json for resume-only text; Groww-IT, projects, hackathons and
 * HackIndia come from their own files). Print it to PDF from Chrome to refresh
 * Nareshresume.pdf (steps in data/resume.json).
 */
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const host = (u) => u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
const link = (u, label = host(u)) => `<a href="${esc(u)}">${esc(label)}</a>`;

export function renderResume(d, SITE) {
  const R = d.resume, p = d.profile;
  const nm = (x) => (x.title && !x.title.includes(":") ? x.title : x.name);
  const proj = (slug) => {
    const x = d.projects.items.find((i) => i.slug === slug);
    if (!x) throw new Error(`resume.json: unknown project "${slug}"`);
    return x;
  };
  const gh = p.profiles.find((x) => x.id === "github"), li = p.profiles.find((x) => x.id === "linkedin");
  const hi = d.achievements.hackindia;
  const hacks = d.hackathons.items, allP = hacks.every((h) => h.result === "Participant");

  const entry = ({ title, sub, right, stack, bullets }) => `<article class="r-e">
      <header><h3>${title}${sub ? ` <span>${sub}</span>` : ""}</h3>${right ? `<p class="r-d">${right}</p>` : ""}</header>
      ${stack?.length ? `<p class="r-st">${stack.map(esc).join(" · ")}</p>` : ""}
      ${bullets?.length ? `<ul>${bullets.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>` : ""}
    </article>`;

  const exp = R.experience.map((e) => {
    const g = d.experience.items.find((x) => x.id === e.from);
    return entry({ title: `${esc(g.role)}, ${esc(g.organization)}`, sub: "Web engineering studio", right: link(g.url), stack: g.tech, bullets: e.bullets });
  }).join("");

  const clients = R.clients.map((c) => {
    const x = proj(c.project);
    return entry({ title: esc(nm(x)), sub: esc(x.category.split(" · ")[0]), right: `${c.date ? esc(c.date) + " · " : ""}${link(x.live)}`, stack: c.stack || x.stack, bullets: c.bullets });
  }).join("");

  const projects = R.projects.map((c) => {
    if (!c.project) return entry({ title: esc(c.name), right: esc(c.date || ""), stack: c.stack, bullets: c.bullets });
    const x = proj(c.project);
    const right = x.live ? link(x.live) : x.repo ? link(x.repo) : esc(x.sourceStatus ? "Source private during judging" : "");
    return entry({ title: esc(nm(x)), sub: esc(x.tag || x.category || ""), right, stack: x.stack.slice(0, 8), bullets: c.bullets });
  }).join("");

  const team = R.team.map((slug) => {
    const x = proj(slug);
    return `<li><b>${esc(x.name)}</b> <span class="r-tag">Team</span> ${esc(x.category.split(" · ")[0])}. <i>My part:</i> ${esc(x.role)} <span class="r-st">${x.stack.map(esc).join(" · ")}</span></li>`;
  }).join("");

  const badges = hi.badges.map((b) => `${esc(b.value)} ${esc(b.label === "Global Rank" ? "global" : `at ${b.label}`)}`).join(" and ");
  const stats = hi.stats.map((s) => `${esc(s.value)}${s.label === "XP" ? " XP" : ` ${esc(s.label)}`}`).join(", ");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; object-src 'none'; base-uri 'self'; upgrade-insecure-requests">
<title>Resume | Naresh Suthar, Full-Stack Developer & Founder of Groww-IT</title>
<meta name="description" content="Resume of Naresh Suthar: Full-Stack Developer, Founder of Groww-IT and B.Tech CSE student at Parul University. Experience, client work, projects, skills and hackathons.">
<meta name="robots" content="index, follow">
<meta name="author" content="Naresh Suthar">
<link rel="canonical" href="${SITE}/resume/">
<meta property="og:type" content="profile">
<meta property="og:title" content="Resume | Naresh Suthar">
<meta property="og:url" content="${SITE}/resume/">
<meta property="og:image" content="${SITE}/og-image.jpg">
<meta name="theme-color" content="#F3F2ED">
<link rel="icon" href="/favicon-48.png" sizes="48x48" type="image/png">
<link rel="preload" href="/assets/fonts/geist.woff2" as="font" type="font/woff2" crossorigin>
<style>
@font-face { font-family: "Geist"; src: url("/assets/fonts/geist.woff2") format("woff2"); font-weight: 100 900; font-display: swap; }
@font-face { font-family: "Geist Mono"; src: url("/assets/fonts/geist-mono.woff2") format("woff2"); font-weight: 100 900; font-display: swap; }
@font-face { font-family: "Instrument Serif"; src: url("/assets/fonts/instrument-serif-400.woff2") format("woff2"); font-weight: 400; font-display: swap; }
:root { --ink: #0F1320; --graphite: #4E5363; --line: #D6D5CE; --ultra: #2A3DFF; }
* { box-sizing: border-box; }
html { background: #E9E8E1; }
body { margin: 0; font: 400 8.4pt/1.32 "Geist", Arial, sans-serif; color: var(--ink); -webkit-font-smoothing: antialiased; }
a { color: inherit; text-decoration: none; }
h1, h2, h3, p, ul { margin: 0; }
.bar { display: flex; gap: 10px; justify-content: center; padding: 18px; font: 500 13px/1 "Geist", sans-serif; }
.bar a { display: inline-flex; align-items: center; min-height: 44px; padding: 0 18px; border: 1px solid var(--ink); border-radius: 2px; background: #F3F2ED; }
.bar a.pri { background: var(--ink); color: #F3F2ED; }
.sheet { width: 210mm; min-height: 297mm; margin: 0 auto 40px; padding: 9mm 12mm 8mm; background: #fff; box-shadow: 0 20px 60px -30px rgba(15,19,32,.4); }
.r-top { display: grid; grid-template-columns: 1fr auto; gap: 4px 20px; align-items: end; padding-bottom: 9px; border-bottom: 1.5px solid var(--ink); }
.r-top h1 { font: 400 28pt/0.95 "Instrument Serif", Georgia, serif; letter-spacing: -.01em; }
.r-top .r-head { grid-column: 1; color: var(--graphite); font-size: 9.6pt; }
.r-contact { grid-column: 2; grid-row: 1 / span 2; text-align: right; font: 400 8pt/1.55 "Geist Mono", monospace; color: var(--graphite); }
.r-contact a { color: var(--ink); }
section { margin-top: 7px; }
h2 { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; font: 600 7.6pt/1 "Geist Mono", monospace; letter-spacing: .12em; text-transform: uppercase; color: var(--ultra); }
h2::after { content: ""; flex: 1; height: 1px; background: var(--line); }
.r-sum { color: #252A38; }
.r-e { margin-top: 4px; break-inside: avoid; }
.r-e header { display: flex; justify-content: space-between; gap: 12px; align-items: baseline; }
.r-e h3 { font-size: 9.2pt; font-weight: 600; }
.r-e h3 span { font-weight: 400; color: var(--graphite); }
.r-d { flex: none; font: 400 7.8pt/1.3 "Geist Mono", monospace; color: var(--graphite); }
.r-st { font: 400 7.6pt/1.4 "Geist Mono", monospace; color: var(--graphite); }
ul { padding-left: 13px; }
li { margin-top: 1px; }
li::marker { color: var(--ultra); }
.r-team { padding-left: 13px; }
.r-team li { margin-top: 2px; }
.r-team i { font-style: normal; color: var(--graphite); }
.r-team .r-st { margin-left: 4px; }
.r-tag { font: 500 6.8pt/1 "Geist Mono", monospace; letter-spacing: .06em; text-transform: uppercase; border: 1px solid var(--line); padding: 1px 4px; border-radius: 2px; color: var(--graphite); vertical-align: 1px; }
.r-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0 20px; }
.r-sk { display: grid; grid-template-columns: auto 1fr; gap: 0 10px; }
.r-sk dt { font-weight: 600; } .r-sk dd { margin: 0; }
.r-certs li, .r-hacks li { margin-top: 1px; }
.r-certs { padding-left: 12px; font-size: 8.2pt; }
.r-certs span, .r-hacks span { color: var(--graphite); }
.r-note { color: var(--graphite); font-size: 7.6pt; }
@media screen { .r-contact { line-height: 26px; } .r-contact a { display: inline-block; min-height: 24px; } }
@media screen and (max-width: 820px) {
  .sheet { width: auto; min-height: 0; margin: 0 12px 24px; padding: 22px 18px; font-size: 10pt; }
  .r-top, .r-grid { grid-template-columns: 1fr; }
  .r-contact { grid-column: 1; grid-row: auto; text-align: left; }
  .r-e header { flex-direction: column; gap: 0; }
}
@page { size: A4; margin: 0; }
@media print {
  html, body { background: #fff; }
  .bar { display: none; }
  .sheet { margin: 0; box-shadow: none; width: 210mm; min-height: 0; }
}
</style>
</head>
<body>
<nav class="bar" aria-label="Resume actions"><a href="/">← nareshsuthar.me</a><a class="pri" href="/${esc(p.cv)}" download>Download PDF</a></nav>
<main class="sheet">
  <header class="r-top">
    <h1>${esc(p.name)}</h1>
    <p class="r-contact">${esc(R.location)}<br><a href="mailto:${esc(p.email)}">${esc(p.email)}</a> · <a href="tel:${esc(p.phone)}">${esc(p.phoneDisplay)}</a><br>${link(p.site)} · ${link(gh.url)}<br>${link(li.url)}</p>
    <p class="r-head">${esc(R.headline)}</p>
  </header>

  <section><h2>Summary</h2><p class="r-sum">${esc(R.summary)}</p></section>

  <section><h2>Experience</h2>${exp}</section>

  <section><h2>Client work</h2>${clients}</section>

  <section><h2>Projects</h2>${projects}</section>

  <section><h2>Team projects</h2><ul class="r-team">${team}</ul></section>

  <div class="r-grid">
    <section><h2>Skills</h2><dl class="r-sk">${R.skills.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl></section>
    <div>
      <section><h2>Education</h2>
        <article class="r-e"><h3>${esc(R.education.degree)}</h3><p>${esc(R.education.school)} · ${esc(R.education.dates)}<br>${esc(R.education.note)}</p></article>
      </section>
      <section><h2>Certifications</h2><ul class="r-certs">${R.certifications.map(([t, by, when]) => `<li>${esc(t)} <span>· ${esc(by)}, ${esc(when)}</span></li>`).join("")}</ul></section>
    </div>
  </div>

  <section><h2>Achievements & hackathons</h2>
    <ul class="r-hacks">
      <li><b>HackIndia leaderboard:</b> ${badges}; ${stats} <span>(HackIndia profile, December 2026; leaderboard positions change)</span></li>
      <li><b>${hacks.length} hackathons</b>${allP ? ", all as participant" : ""}: ${hacks.map((h) => `${esc(h.name.replace(/ — .*/, ""))}${h.location ? ` <span>(${esc(h.location.split(",").pop().trim())})</span>` : ""}${allP ? "" : ` <span>· ${esc(h.result)}</span>`}`).join(", ")}</li>
      ${R.activities.map((a) => `<li>${esc(a)}</li>`).join("")}
    </ul>
  </section>
</main>
</body>
</html>
`;
}
