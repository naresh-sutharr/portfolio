/**
 * Renders the data-driven sections (Experience, Achievements, Hackathons,
 * Certificates) from data/*.json into static HTML inside index.html, between
 * the GENERATED markers. Static HTML keeps the content crawlable and usable
 * without JavaScript; certificates.js adds the viewer on top.
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const BEGIN = "<!-- BEGIN generated:sections (edit data/*.json, then run: npm run build) -->";
const END = "<!-- END generated:sections -->";
const LEGACY_MARKER = "<!-- @@NEW_SECTIONS@@ -->";

const esc = (v) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const ext = (lnk) =>
  `target="_blank" rel="noopener noreferrer"`;

function formatDate(iso) {
  if (!iso) return null;
  const d = new Date(iso + "T00:00:00Z");
  return {
    iso,
    text: d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }),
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

const pills = (items) =>
  items?.length
    ? `<ul class="ns-pills" aria-label="Technologies">${items.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`
    : "";

const sectionHead = (eyebrow, title, id, intro = "") => `
                <div class="ns-section-head" data-aos="fade-up" data-aos-duration="1000">
                    <p class="ns-eyebrow">${esc(eyebrow)}</p>
                    <h2 class="ns-section-title" id="${id}">${esc(title)}</h2>
                    ${intro ? `<p class="ns-section-intro">${esc(intro)}</p>` : ""}
                </div>`;

/* ------------------------------------------------------------------ */

function renderExperience(data) {
  const cards = data.items
    .map((it) => {
      const logo = it.logo
        ? `<img class="ns-exp-logo" src="${esc(it.logo)}" alt="${esc(it.logoAlt || it.organization + " logo")}" width="56" height="56" loading="lazy" decoding="async" />`
        : `<span class="ns-exp-logo ns-exp-logo--text" aria-hidden="true">${esc(it.organization.slice(0, 2))}</span>`;
      const shot = it.screenshotWebp
        ? `<a class="ns-exp-shot" href="${esc(it.url)}" ${ext()}><img src="${esc(it.screenshotWebp.src)}" alt="${esc(it.screenshotAlt)}" width="${it.screenshotWebp.width}" height="${it.screenshotWebp.height}" loading="lazy" decoding="async" /></a>`
        : "";
      const highlights = it.highlights?.length
        ? `<ul class="ns-checklist">${it.highlights.map((h) => `<li>${ICON.check}<span>${esc(h)}</span></li>`).join("")}</ul>`
        : "";
      return `
                    <div class="col-lg-6">
                        <article class="ns-card ns-exp-card h-100" data-aos="fade-up" data-aos-duration="1000" aria-labelledby="exp-${esc(it.id)}">
                            ${shot}
                            <div class="ns-exp-top">
                                ${logo}
                                <div>
                                    <h3 class="ns-card-title" id="exp-${esc(it.id)}">${esc(it.organization)}</h3>
                                    <p class="ns-exp-role">${esc(it.role)}</p>
                                </div>
                            </div>
                            <p class="ns-text">${esc(it.summary)}</p>
                            ${it.role_details ? `<p class="ns-text">${esc(it.role_details)}</p>` : ""}
                            ${highlights}
                            ${pills(it.tech)}
                            <div class="ns-actions">
                                <a class="tw-hover-btn bg-black text-white fw-medium tw-py-3 tw-px-6 d-inline-block hover-text-white tw-rounded-md"
                                    href="${esc(it.url)}" ${ext()} aria-label="${esc(it.organization)} - ${esc(it.linkLabel)}">${ICON.globe} ${esc(it.linkLabel)}</a>
                            </div>
                        </article>
                    </div>`;
    })
    .join("");
  return `
            <section class="ns-section py-120 position-relative z-1" id="experience" aria-labelledby="experience-heading">
                <div class="container tw-container-1800-px">${sectionHead("Experience", "Founder & Website Work", "experience-heading", "Building real products for real businesses: from co-founding a web studio to client website work.")}
                    <div class="row gy-4">${cards}
                    </div>
                </div>
            </section>`;
}

/* ------------------------------------------------------------------ */

function renderAchievement(data) {
  const a = data.hackindia;
  const badges = a.badges
    .map(
      (b, i) => `
                                <div class="ns-rank${i === 0 ? " ns-rank--primary" : ""}">
                                    <span class="ns-rank-value">${esc(b.value)}</span>
                                    <span class="ns-rank-label">${esc(b.label)}</span>
                                    <span class="ns-rank-detail">${esc(b.detail)}</span>
                                </div>`,
    )
    .join("");
  const stats = a.stats
    .map((s) => `<div class="ns-stat"><dt>${esc(s.label)}</dt><dd>${esc(s.value)}</dd></div>`)
    .join("");
  const poster = a.posterWebp
    ? `
                        <div class="col-lg-5">
                            <figure class="ns-poster" data-aos="fade-up" data-aos-duration="1000">
                                <a href="${esc(a.poster)}" ${ext()} aria-label="Open the HackIndia achievement poster in a new tab">
                                    <img src="${esc(a.posterWebp.src)}" srcset="${esc(a.posterWebp.srcset)}" sizes="(min-width: 992px) 40vw, 100vw"
                                        width="${a.posterWebp.width}" height="${a.posterWebp.height}" alt="${esc(a.posterAlt)}" loading="lazy" decoding="async" />
                                </a>
                            </figure>
                        </div>`
    : "";
  return `
            <section class="ns-section ns-achievement bg-black py-120 position-relative z-1" id="achievements" aria-labelledby="achievements-heading">
                <div class="container tw-container-1800-px">
                    <div class="row gy-5 align-items-center">
                        <div class="${poster ? "col-lg-7" : "col-12"}">
                            <div class="ns-achievement-body" data-aos="fade-up" data-aos-duration="1000">
                                <p class="ns-eyebrow ns-eyebrow--dark">${ICON.trophy} ${esc(a.eyebrow)}</p>
                                <h2 class="ns-section-title text-white" id="achievements-heading">${esc(a.title)}</h2>
                                <div class="ns-ranks">${badges}
                                </div>
                                <dl class="ns-stats">${stats}</dl>
                                <p class="ns-text ns-text--dark">${esc(a.description)}</p>
                                <p class="ns-note">${esc(a.note)}</p>
                                <a class="tw-hover-btn bg-white text-black fw-bold tw-py-3 tw-px-8 tw-rounded-md d-inline-block hover-text-black"
                                    href="${esc(a.profileUrl)}" ${ext()}>${esc(a.profileLabel)} ${ICON.external}</a>
                            </div>
                        </div>${poster}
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
        h.organizers?.length ? `<li>${ICON.globe}<span><span class="visually-hidden">Organized by </span>${esc(h.organizers.join(" × "))}</span></li>` : "",
        h.location ? `<li>${ICON.pin}<span><span class="visually-hidden">Location: </span>${esc(h.location)}</span></li>` : "",
        date ? `<li>${ICON.calendar}<time datetime="${date.iso}">${esc(date.text)}</time></li>` : "",
        h.team ? `<li>${ICON.users}<span>${esc(Array.isArray(h.team) ? "Team: Naresh Suthar, " + h.team.join(", ") : h.team)}</span></li>` : "",
      ].join("");
      const project = h.project
        ? `
                                <div class="ns-hack-project">
                                    <h4 class="ns-hack-project-title">Project: ${esc(h.project.name)} <span>— ${esc(h.project.tagline)}</span></h4>
                                    <ul class="ns-checklist ns-checklist--compact">${h.project.features.map((f) => `<li>${ICON.check}<span>${esc(f)}</span></li>`).join("")}</ul>
                                    ${pills(h.project.tech)}
                                </div>`
        : "";
      const cert = h.certificate && certsById.get(h.certificate);
      const certBtn = cert
        ? `<a class="ns-link-btn" href="${esc(cert.file)}" data-cert-open="${esc(cert.id)}" ${ext()}>${ICON.cert} View Certificate<span class="visually-hidden"> for ${esc(h.name)}</span></a>`
        : "";
      return `
                        <li class="ns-hack" data-aos="fade-up" data-aos-duration="1000">
                            <span class="ns-hack-index" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span>
                            <article class="ns-card ns-hack-card" aria-labelledby="hack-${esc(h.id)}">
                                <div class="ns-hack-head">
                                    <h3 class="ns-card-title" id="hack-${esc(h.id)}">${esc(h.name)}</h3>
                                    <span class="ns-result ns-result--${esc(h.result.toLowerCase())}">${esc(h.result)}</span>
                                </div>
                                <ul class="ns-meta">${meta}</ul>
                                <p class="ns-text">${esc(h.description)}</p>${project}
                                ${certBtn}
                            </article>
                        </li>`;
    })
    .join("");
  return `
            <section class="ns-section py-120 position-relative z-1" id="hackathons" aria-labelledby="hackathons-heading">
                <div class="container tw-container-1800-px">${sectionHead("Hackathon Journey", "Hackathons", "hackathons-heading", "Theory teaches you syntax, but hackathons teach you real software engineering: fast decisions, teamwork and shipping under strict deadlines.")}
                    <ol class="ns-timeline">${items}
                    </ol>
                </div>
            </section>`;
}

/* ------------------------------------------------------------------ */

function renderCertificates(data, available) {
  if (!available.length) return "";
  const groups = data.categories
    .map((cat) => {
      const certs = available.filter((c) => c.category === cat.id);
      if (!certs.length) return "";
      const cards = certs
        .map((c) => {
          const date = formatDate(c.date);
          const thumb = c.thumb
            ? `<img src="${esc(c.thumb.src)}" alt="" width="${c.thumb.width}" height="${c.thumb.height}" loading="lazy" decoding="async" />`
            : `<span class="ns-cert-placeholder" aria-hidden="true">${ICON.file}</span>`;
          return `
                            <li class="ns-cert" data-aos="fade-up" data-aos-duration="1000">
                                <article class="ns-card ns-cert-card" aria-labelledby="${esc(c.id)}-title">
                                    <a class="ns-cert-thumb" href="${esc(c.file)}" data-cert-open="${esc(c.id)}" ${ext()} tabindex="-1" aria-hidden="true">${thumb}</a>
                                    <div class="ns-cert-body">
                                        <p class="ns-cert-award">${esc(c.title)}</p>
                                        <h4 class="ns-cert-title" id="${esc(c.id)}-title">${esc(c.event)}</h4>
                                        <p class="ns-cert-issuer">${esc(c.issuer)}${date ? ` · <time datetime="${date.iso}">${esc(date.text)}</time>` : ""}</p>
                                        <a class="ns-link-btn" href="${esc(c.file)}" data-cert-open="${esc(c.id)}" ${ext()}>${ICON.cert} View Certificate<span class="visually-hidden">: ${esc(c.event)}</span></a>
                                    </div>
                                </article>
                            </li>`;
        })
        .join("");
      return `
                    <div class="ns-cert-group">
                        <h3 class="ns-cert-group-title">${esc(cat.label)}</h3>
                        <ul class="ns-cert-grid">${cards}
                        </ul>
                    </div>`;
    })
    .join("");

  // Metadata for the viewer (certificates.js); type="application/json" is
  // data, not script, so the CSP allows it.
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
            <section class="ns-section ns-certificates py-120 position-relative z-1" id="certificates" aria-labelledby="certificates-heading">
                <div class="container tw-container-1800-px">${sectionHead("Credentials", "Certificates", "certificates-heading", "Select a certificate to view it in full, zoom in, open the original or download it.")}${groups}
                </div>
                <script type="application/json" id="certificate-data">${JSON.stringify(viewerData).replace(/</g, "\\u003c")}</script>
            </section>`;
}

/* ------------------------------------------------------------------ */
/* Images referenced by the data                                       */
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

  // Duplicate guard (each hackathon and certificate exactly once).
  for (const [label, list] of [["hackathon", hackathons.items], ["certificate", certificates.items]]) {
    const seen = new Set();
    for (const it of list) {
      if (seen.has(it.id)) throw new Error(`Duplicate ${label} id: ${it.id}`);
      seen.add(it.id);
    }
  }
  const allowedResults = new Set(["Participant", "Finalist", "Winner"]);
  for (const h of hackathons.items)
    if (!allowedResults.has(h.result)) throw new Error(`Hackathon ${h.id}: result must be Participant, Finalist or Winner`);

  // Experience screenshots
  for (const it of experience.items) {
    if (it.screenshot) {
      const [out] = await webpCopy(root, it.screenshot, [900]);
      it.screenshotWebp = out;
    }
  }

  // Poster
  const a = achievements.hackindia;
  if (a.poster) {
    const outs = await webpCopy(root, a.poster, [640, 1080], 85);
    a.posterWebp = { ...outs.at(-1), srcset: outs.map((o) => `${o.src} ${o.width}w`).join(", ") };
  }

  // Certificates: only entries with a real file are shown.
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

  // Write into index.html
  const indexPath = path.join(root, "index.html");
  let page = fs.readFileSync(indexPath, "utf8");
  const nl = page.includes("\r\n") ? "\r\n" : "\n";
  page = page.replace(/\r\n/g, "\n");
  const block = `${BEGIN}${html}\n            ${END}`;
  if (page.includes(BEGIN)) {
    const i = page.indexOf(BEGIN), j = page.indexOf(END) + END.length;
    page = page.slice(0, i) + block + page.slice(j);
  } else if (page.includes(LEGACY_MARKER)) {
    page = page.replace(LEGACY_MARKER, block);
  } else throw new Error("index.html has no section marker");

  // Menu link to the certificate gallery only when it exists.
  const certLi = '\n                                <li><a href="#certificates">Certificates</a></li>';
  if (available.length && !page.includes(certLi)) {
    page = page.replace('<li><a href="#hackathons">Hackathons</a></li>', '<li><a href="#hackathons">Hackathons</a></li>' + certLi);
  } else if (!available.length) {
    page = page.replace(certLi, "");
  }
  fs.writeFileSync(indexPath, page.replace(/\n/g, nl));
  return { certificates: available.length };
}
