/**
 * Renders the data-driven sections (Experience, HackIndia Achievement,
 * Hackathons, Certificates) from data/*.json into static HTML inside
 * index.html between the GENERATED markers.
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const BEGIN = "<!-- BEGIN generated:sections (edit data/*.json, then run: npm run build) -->";
const END = "<!-- END generated:sections -->";

const esc = (v) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const ext = () => `target="_blank" rel="noopener noreferrer"`;

function formatDate(iso) {
  if (!iso) return null;
  const d = new Date(iso + "T00:00:00Z");
  return {
    iso,
    text: d.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }),
  };
}

const ICON = {
  external: '<i class="ph ph-arrow-up-right" aria-hidden="true"></i>',
  pin: '<i class="ph ph-map-pin-line" aria-hidden="true"></i>',
  calendar: '<i class="ph ph-calendar" aria-hidden="true"></i>',
  users: '<i class="ph ph-users" aria-hidden="true"></i>',
  trophy: '<i class="ph ph-trophy" aria-hidden="true"></i>',
  cert: '<i class="ph ph-certificate" aria-hidden="true"></i>',
  file: '<i class="ph ph-file-pdf" aria-hidden="true"></i>',
  check: '<i class="ph ph-check-circle" aria-hidden="true"></i>',
  globe: '<i class="ph ph-globe" aria-hidden="true"></i>',
};

const tagList = (items, label = "Technologies") =>
  items?.length
    ? `<ul class="ns-tags" aria-label="${esc(label)}">${items.map((t) => `<li class="ns-tag">${esc(t)}</li>`).join("")}</ul>`
    : "";

const CORE_CAPABILITIES = [
  {
    num: "01",
    title: "Full-Stack Web Applications",
    tech: ["React.js", "Node.js", "MongoDB", "Express.js"],
  },
  {
    num: "02",
    title: "Backend & REST API Architecture",
    tech: ["Node.js", "Express", "JWT Authentication", "Database Design"],
  },
  {
    num: "03",
    title: "Database & Cloud Management",
    tech: ["MongoDB", "Mongoose", "Firebase", "Vercel / Netlify"],
  },
  {
    num: "04",
    title: "Modern Frontend Engineering",
    tech: ["React.js", "Tailwind CSS", "Responsive UI/UX", "State Management"],
  },
];

const secHead = (num, eyebrow, id, title, lead) => `
                <header class="ns-sec-head ns-sec-head--split" data-reveal>
                    <div>
                        <p class="ns-index"><span>${num}</span> ${eyebrow}</p>
                        <h2 class="ns-h2" id="${id}">${title}</h2>
                    </div>
                    ${lead ? `<p class="ns-lead">${lead}</p>` : ""}
                </header>`;

/* ------------------------------------------------------------------ */

function renderExperience(data) {
  const founder = data.items.find((it) => it.type === "founder") || data.items[0];
  const others = data.items.filter((it) => it !== founder);
  const org = esc(founder.organization);

  const mark = founder.logo
    ? `<img class="ns-founder-logo" src="${esc(founder.logo)}" alt="${esc(founder.logoAlt || founder.organization + " logo")}" width="120" height="120" loading="lazy" decoding="async" />`
    : `<span class="ns-founder-logo ns-founder-logo--mono" aria-hidden="true">${esc(founder.organization.slice(0, 2))}</span>`;

  const services = founder.highlights?.length
    ? `<ol class="ns-founder-services">${founder.highlights
        .map((h, i) => `<li><span class="ns-founder-svc-num" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span><span>${esc(h)}</span></li>`)
        .join("")}</ol>`
    : "";

  const founderHtml = `
                <article class="ns-founder-card" data-reveal data-spotlight aria-labelledby="exp-${esc(founder.id)}">
                    <div class="ns-founder-mark">
                        <span class="ns-founder-orbit" aria-hidden="true"></span>
                        <span class="ns-founder-orbit ns-founder-orbit--2" aria-hidden="true"><i></i></span>
                        ${mark}
                    </div>
                    <div class="ns-founder-main">
                        <p class="ns-founder-role"><span class="ns-founder-role-dot" aria-hidden="true"></span>${esc(founder.role)}</p>
                        <h3 class="ns-founder-org" id="exp-${esc(founder.id)}">${org}</h3>
                        <div class="ns-founder-copy">
                            <p>${esc(founder.summary)}</p>
                            ${founder.role_details ? `<p>${esc(founder.role_details)}</p>` : ""}
                        </div>
                        <div class="ns-founder-actions">
                            <a class="ns-btn ns-btn--primary ns-btn--lg" href="${esc(founder.url)}" ${ext()} data-magnetic aria-label="Visit the ${org} website">
                                ${ICON.globe} <span>Visit ${org}</span> ${ICON.external}
                            </a>
                            <a class="ns-btn ns-btn--ghost ns-btn--lg" href="#projects">
                                <span>View Client &amp; Engineering Work</span>
                            </a>
                        </div>
                        ${tagList(founder.tech, org + " stack")}
                    </div>
                    <aside class="ns-founder-aside" aria-label="${org} services">
                        <p class="ns-founder-aside-title">What ${org} builds</p>
                        ${services}
                    </aside>
                </article>`;

  const site = founder.screenshotWebp
    ? `
                <figure class="ns-founder-site" data-reveal="mask">
                    <a class="ns-founder-site-link" href="${esc(founder.url)}" ${ext()} data-tilt data-cursor="Visit">
                        <div class="ns-preview">
                            <div class="ns-preview-chrome">
                                <span class="ns-chrome-dots" aria-hidden="true"><span></span><span></span><span></span></span>
                                <span class="ns-chrome-url">${esc(founder.url.replace(/^https?:\/\//, "").replace(/\/$/, ""))}</span>
                                <span class="ns-ui-badge ns-ui-badge--ok">LIVE</span>
                            </div>
                            <div class="ns-preview-shot"><img src="${esc(founder.screenshotWebp.src)}" width="${founder.screenshotWebp.width}" height="${founder.screenshotWebp.height}" alt="${esc(founder.screenshotAlt || founder.organization + " website")}" loading="lazy" decoding="async" /></div>
                        </div>
                    </a>
                    <figcaption>${org}: live homepage, captured from ${esc(founder.url.replace(/^https?:\/\//, "").replace(/\/$/, ""))}</figcaption>
                </figure>`
    : "";

  const capabilitiesHtml = `
                <div class="ns-cap-grid">${CORE_CAPABILITIES.map(
                  (cap) => `
                    <article class="ns-cap-card" data-reveal data-spotlight>
                        <p class="ns-cap-num">${cap.num} <span>/ Capability</span></p>
                        <h3>${esc(cap.title)}</h3>
                        ${tagList(cap.tech, cap.title + " stack")}
                    </article>`,
                ).join("")}
                </div>`;

  const secondaryHtml = others
    .map(
      (it) => `
                <article class="ns-exp-secondary" data-reveal aria-labelledby="exp-${esc(it.id)}">
                    <span class="ns-exp-mono" aria-hidden="true">${esc(it.organization.slice(0, 2))}</span>
                    <div class="ns-exp-secondary-body">
                        <h3 id="exp-${esc(it.id)}">${esc(it.organization)} <span class="ns-exp-role">${esc(it.role)}</span></h3>
                        <p>${esc(it.summary)} ${esc(it.role_details || "")}</p>
                    </div>
                    <a class="ns-btn ns-btn--ghost ns-btn--sm" href="${esc(it.url)}" ${ext()} aria-label="${esc(it.organization)} - ${esc(it.linkLabel)}">
                        ${ICON.globe} <span>${esc(it.linkLabel)}</span> ${ICON.external}
                    </a>
                </article>`,
    )
    .join("");

  return `
        <section class="ns-section ns-founder" id="experience" aria-labelledby="experience-heading">
            <div class="ns-container">${secHead(
              "03",
              "Founder &amp; Experience",
              "experience-heading",
              `Founder <span class="ns-h2-dash" aria-hidden="true">—</span> <span class="ns-accent-text">${org}</span>`,
              "Production web applications, business platforms &amp; search visibility alongside full-stack client builds.",
            )}${founderHtml}${site}${capabilitiesHtml}${secondaryHtml}
            </div>
        </section>`;
}

/* ------------------------------------------------------------------ */

function renderAchievement(data) {
  const a = data.hackindia;
  const badges = a.badges
    .map((b, i) => {
      const n = /^#(\d+)$/.exec(b.value);
      return `
                            <div class="ns-hi-stat${i === 0 ? " ns-hi-stat--primary" : ""}">
                                <dt>${esc(b.label)} <span>${esc(b.detail)}</span></dt>
                                <dd${n ? ` data-rank="${n[1]}"` : ""}>${esc(b.value)}</dd>
                            </div>`;
    })
    .join("");

  const stats = a.stats
    .map((s) => {
      const numeric = /^[\d,]+$/.test(s.value) ? s.value.replace(/,/g, "") : null;
      const level = /^Level (\d+)$/.exec(s.value);
      const dd = numeric
        ? `<dd data-count="${esc(numeric)}" data-locale>${esc(s.value)}</dd>`
        : level
          ? `<dd>${esc(s.value)}<span class="ns-pips" aria-hidden="true">${"<i></i>".repeat(Number(level[1]))}</span></dd>`
          : `<dd>${esc(s.value)}</dd>`;
      return `
                            <div class="ns-hi-stat"><dt>${esc(s.label)}</dt>${dd}</div>`;
    })
    .join("");

  const first = a.badges[0]?.value || "";
  const second = a.badges[1];

  const visual = a.posterWebp
    ? `
                        <a class="ns-hi-poster" href="${esc(a.poster)}" ${ext()} data-cursor="View poster" aria-label="Open the HackIndia achievement poster in a new tab">
                            <img src="${esc(a.posterWebp.src)}" srcset="${esc(a.posterWebp.srcset)}" sizes="(min-width: 992px) 40vw, 100vw"
                                width="${a.posterWebp.width}" height="${a.posterWebp.height}" alt="${esc(a.posterAlt)}" loading="lazy" decoding="async" />
                        </a>`
    : `
                        <div class="ns-hi-photo">
                            <img src="assets/images/shapes/banner-three-man.webp" width="469" height="532"
                                alt="Naresh Suthar holding a trophy" loading="lazy" decoding="async" />
                        </div>`;

  return `
        <section class="ns-section ns-hackindia" id="achievements" aria-labelledby="achievements-heading">
            <div class="ns-container">
                <div class="ns-hi-grid">
                    <div class="ns-hi-copy" data-reveal>
                        <p class="ns-index"><span>04</span> ${ICON.trophy} Signature Achievement</p>
                        <h2 class="ns-h2" id="achievements-heading">${esc(a.title)}</h2>
                        <p class="ns-lead">${esc(a.description)}</p>
                        <dl class="ns-hi-stats">${badges}${stats}
                        </dl>
                        <p class="ns-disclaimer"><i class="ph ph-info" aria-hidden="true"></i> ${esc(a.note)}</p>
                        <a class="ns-btn ns-btn--primary ns-btn--lg" href="${esc(a.profileUrl)}" ${ext()} data-magnetic>
                            <span>${esc(a.profileLabel)}</span> ${ICON.external}
                        </a>
                    </div>
                    <div class="ns-hi-stage" data-reveal data-tilt>
                        <div class="ns-hi-rings" aria-hidden="true"><span></span><span></span><span></span></div>
                        <p class="ns-hi-giant" aria-hidden="true">${esc(first)}</p>${visual}
                        ${second ? `<p class="ns-hi-tag" aria-hidden="true"><b>${esc(second.value)}</b> ${esc(second.label)}</p>` : ""}
                        <p class="ns-hi-tag ns-hi-tag--global" aria-hidden="true"><b>${esc(first)}</b> ${esc(a.badges[0]?.label || "")}</p>
                    </div>
                </div>
            </div>
        </section>`;
}

/* ------------------------------------------------------------------ */

function renderHackathons(data, certsById) {
  const items = data.items
    .map((h, i) => {
      const date = formatDate(h.date);
      const meta = [
        h.organizers?.length
          ? `<li>${ICON.globe}<span><span class="sr-only">Organized by </span>${esc(h.organizers.join(" × "))}</span></li>`
          : "",
        h.location
          ? `<li>${ICON.pin}<span><span class="sr-only">Location: </span>${esc(h.location)}</span></li>`
          : "",
        date
          ? `<li>${ICON.calendar}<time datetime="${date.iso}">${esc(date.text)}</time></li>`
          : "",
        h.team
          ? `<li>${ICON.users}<span>${esc(Array.isArray(h.team) ? "Team: Naresh Suthar, " + h.team.join(", ") : h.team)}</span></li>`
          : "",
      ].join("");

      const focusPills = h.focus?.length
        ? `<div class="ns-hack-pills">${h.focus.map((f) => `<span>${ICON.check}${esc(f)}</span>`).join("")}</div>`
        : "";

      const project = h.project
        ? `
                            <div class="ns-hack-study">
                                <h4>Case Study: ${esc(h.project.name)} <span>${esc(h.project.tagline)}</span></h4>
                                <ul class="ns-checklist">${h.project.features.map((f) => `<li>${ICON.check}<span>${esc(f)}</span></li>`).join("")}</ul>
                                ${tagList(h.project.tech, h.project.name + " technologies")}
                            </div>`
        : "";

      const cert = h.certificate && certsById.get(h.certificate);
      const certBtn = cert
        ? `<div class="ns-hack-actions"><a class="ns-btn ns-btn--ghost ns-btn--sm" href="${esc(cert.file)}" data-cert-open="${esc(cert.id)}" data-cursor="View certificate" ${ext()}>${ICON.cert} <span>View Certificate</span><span class="sr-only"> for ${esc(h.name)}</span></a></div>`
        : "";

      return `
                    <li class="ns-hack-item" id="hack-${esc(h.id)}" data-reveal>
                        <span class="ns-hack-node" aria-hidden="true"><span>${String(i + 1).padStart(2, "0")}</span></span>
                        <article class="ns-hack-card${h.project ? " ns-hack-card--case" : ""}" data-spotlight aria-labelledby="hack-title-${esc(h.id)}">
                            <div class="ns-hack-head">
                                <h3 id="hack-title-${esc(h.id)}">${esc(h.name)}</h3>
                                <span class="ns-status-pill ns-status-pill--${esc(h.result.toLowerCase())}">${esc(h.result)}</span>
                            </div>
                            <ul class="ns-hack-meta">${meta}</ul>
                            <p class="ns-hack-desc">${esc(h.description)}</p>${focusPills}${project}${certBtn}
                        </article>
                    </li>`;
    })
    .join("");

  return `
        <section class="ns-section ns-hackathons" id="hackathons" aria-labelledby="hackathons-heading">
            <div class="ns-container">${secHead(
              "05",
              "Hackathon Journey",
              "hackathons-heading",
              "Six Engineering Sprints",
              "Rapid architecture, live debugging, and shipping real software under 24–36 hour deadlines.",
            )}
                <ol class="ns-timeline" data-timeline>
                    <li class="ns-timeline-rail" aria-hidden="true"><span class="ns-timeline-fill"></span></li>${items}
                </ol>
            </div>
        </section>`;
}

/* ------------------------------------------------------------------ */

function renderCertificates(data, available) {
  const catLabels = new Map(data.categories.map((c) => [c.id, c.label]));
  const usedCats = data.categories.filter((cat) => available.some((c) => c.category === cat.id));
  const filterBtns = [
    `<button type="button" class="ns-filter-btn is-active" data-cert-filter="all" aria-pressed="true">All <span>${String(available.length).padStart(2, "0")}</span></button>`,
    ...usedCats.map(
      (cat) =>
        `<button type="button" class="ns-filter-btn" data-cert-filter="${esc(cat.id)}" aria-pressed="false">${esc(cat.label)}</button>`,
    ),
  ].join("");

  let bodyHtml = "";
  if (available.length) {
    const cards = available
      .map((c) => {
        const date = formatDate(c.date);
        const thumb = c.thumb
          ? `<img src="${esc(c.thumb.src)}" alt="" width="${c.thumb.width}" height="${c.thumb.height}" loading="lazy" decoding="async" />`
          : `<span class="ns-cert-pdf-badge" aria-hidden="true">${ICON.file}</span>`;
        return `
                    <li class="ns-cert-card" data-cert-cat="${esc(c.category)}" data-reveal data-tilt>
                        <a class="ns-cert-thumb" href="${esc(c.file)}" data-cert-open="${esc(c.id)}" data-cursor="View certificate" ${ext()} tabindex="-1" aria-hidden="true">${thumb}<span class="ns-cert-kind">${c.kind === "pdf" ? "PDF" : "IMG"}</span></a>
                        <div class="ns-cert-body">
                            <p class="ns-cert-cat">${esc(catLabels.get(c.category) || c.category)}</p>
                            <h3 class="ns-cert-title">${esc(c.event)}</h3>
                            <p class="ns-cert-issuer">${esc(c.title)} · ${esc(c.issuer)}${date ? ` · <time datetime="${date.iso}">${esc(date.text)}</time>` : ""}</p>
                            <a class="ns-btn ns-btn--ghost ns-btn--sm" href="${esc(c.file)}" data-cert-open="${esc(c.id)}" data-cursor="View certificate" ${ext()}>
                                ${ICON.cert} <span>View Certificate</span><span class="sr-only">: ${esc(c.event)}</span>
                            </a>
                        </div>
                    </li>`;
      })
      .join("");
    bodyHtml = `<ul class="ns-cert-grid">${cards}</ul>`;
  } else {
    bodyHtml = `
                <div class="ns-cert-empty" data-reveal>
                    <span class="ns-cert-empty-icon" aria-hidden="true">${ICON.cert}</span>
                    <div>
                        <h3>Verified credentials vault</h3>
                        <p>Original hackathon, technical course, and professional certification files appear here once uploaded. Placeholder entries without verified files are intentionally omitted.</p>
                    </div>
                    <a class="ns-btn ns-btn--ghost ns-btn--sm" href="#hackathons">View Hackathon History</a>
                </div>`;
  }

  const viewerData = available.map((c) => ({
    id: c.id,
    file: c.file,
    kind: c.kind,
    event: c.event,
    issuer: c.issuer,
    title: c.title,
    date: formatDate(c.date)?.text || null,
  }));

  return `
        <section class="ns-section ns-certs" id="certificates" aria-labelledby="certificates-heading">
            <div class="ns-container">${secHead(
              "06",
              "Credentials",
              "certificates-heading",
              "Certificate Gallery",
              "Verified certificates across hackathons, technical courses, and professional certifications. Supports high-resolution zoom, PDF preview, and download.",
            )}
                ${available.length ? `<div class="ns-filter-bar" role="group" aria-label="Filter certificates by category">${filterBtns}</div>` : ""}
                ${bodyHtml}
            </div>
            <script type="application/json" id="certificate-data">${JSON.stringify(viewerData).replace(/</g, "\\u003c")}</script>
        </section>`;
}

/* ------------------------------------------------------------------ */

async function webpCopy(root, file, widths, quality = 80) {
  const src = path.join(root, file);
  const meta = await sharp(src).metadata();
  const outs = [];
  for (const w of widths) {
    const width = Math.min(w, meta.width);
    const rel = file.replace(/\.[a-z0-9]+$/i, `-${width}w.webp`);
    await sharp(src).resize({ width, withoutEnlargement: true }).webp({ quality, effort: 6 }).toFile(path.join(root, rel));
    const m = await sharp(path.join(root, rel)).metadata();
    outs.push({ src: rel, width: m.width, height: m.height });
  }
  return outs;
}

/* ------------------------------------------------------------------ */

export async function buildSections(root, log = console.log) {
  const read = (f) => JSON.parse(fs.readFileSync(path.join(root, "data", f), "utf8"));
  const experience = read("experience.json");
  const achievements = read("achievements.json");
  const hackathons = read("hackathons.json");
  const certificates = read("certificates.json");

  for (const [label, list] of [["hackathon", hackathons.items], ["certificate", certificates.items]]) {
    const seen = new Set();
    for (const it of list) {
      if (seen.has(it.id)) throw new Error(`Duplicate ${label} id: ${it.id}`);
      seen.add(it.id);
    }
  }
  const allowedResults = new Set(["Participant", "Finalist", "Winner"]);
  for (const h of hackathons.items) {
    if (!allowedResults.has(h.result)) throw new Error(`Hackathon ${h.id}: result must be Participant, Finalist or Winner`);
  }

  for (const it of experience.items) {
    if (it.screenshot) {
      const [out] = await webpCopy(root, it.screenshot, [900]);
      it.screenshotWebp = out;
    }
  }

  const a = achievements.hackindia;
  if (a.poster) {
    const outs = await webpCopy(root, a.poster, [640, 1080], 85);
    a.posterWebp = { ...outs.at(-1), srcset: outs.map((o) => `${o.src} ${o.width}w`).join(", ") };
  }

  const available = [];
  for (const c of certificates.items) {
    if (!c.file) continue;
    if (!fs.existsSync(path.join(root, c.file))) throw new Error(`Certificate file not found: ${c.file}`);
    c.kind = /\.pdf$/i.test(c.file) ? "pdf" : "image";
    const thumbSource = c.thumbnail || (c.kind === "image" ? c.file : null);
    if (thumbSource) [c.thumb] = await webpCopy(root, thumbSource, [640], 78);
    available.push(c);
  }
  const certsById = new Map(available.map((c) => [c.id, c]));
  log(`  sections: ${experience.items.length} experience, ${hackathons.items.length} hackathons, ${available.length}/${certificates.items.length} certificates with files${a.poster ? ", poster" : ", no poster yet"}`);

  const html = [
    renderExperience(experience),
    renderAchievement(achievements),
    renderHackathons(hackathons, certsById),
    renderCertificates(certificates, available),
  ].join("\n");

  const indexPath = path.join(root, "index.html");
  let page = fs.readFileSync(indexPath, "utf8");
  const nl = page.includes("\r\n") ? "\r\n" : "\n";
  page = page.replace(/\r\n/g, "\n");
  const block = `${BEGIN}${html}\n        ${END}`;
  if (page.includes(BEGIN)) {
    const i = page.indexOf(BEGIN), j = page.indexOf(END) + END.length;
    page = page.slice(0, i) + block + page.slice(j);
  } else {
    throw new Error("index.html has no section marker");
  }

  fs.writeFileSync(indexPath, page.replace(/\n/g, nl));
  return { certificates: available.length };
}
