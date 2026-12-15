# CUTAWAY: Phase 1 Audit

Audited on 2026-12-15 against the working tree of branch `redesign-2027` (base commit `2d0c099`, plus uncommitted 2027 redesign work). No redesign code has been written yet.

## 1. Framework and tooling

| Item | Finding |
|---|---|
| Framework | None. A single static `index.html` (about 1,550 lines) with vanilla JS. No UI framework. |
| Hosting | GitHub Pages from `main`, custom domain `nareshsuthar.me` (`CNAME`), `.nojekyll`. Served as static files only, so there is no server-side code. |
| Dev server | Any static server works (for example `python -m http.server 8000`, which explains the `127.0.0.1:8000` URL). |
| Build step | **Already exists**: `npm run build` runs `build/build.mjs`. |
| What the build does | Generates the content sections of `index.html` from `data/*.json` (`build/sections.mjs`). CSS: PurgeCSS, then lightningcss, into `styles.min.css`. JS: terser into `bundle.min.js`, and esbuild into the lazy `universe.min.js` (three.js). Images: sharp, to WebP variants. Fonts: Fontsource woff2 files. |
| Package manager | npm. Everything is in devDependencies, and the built outputs are committed. |
| Security | A meta CSP with `script-src 'self'`, so no inline scripts are allowed. Every new script must be an external file. |

**Decision: no Vite.** The existing build already bundles with esbuild, minifies and processes images. Adding Vite would duplicate it and change how the site deploys (outputs committed to `main`). CUTAWAY extends `build/build.mjs` instead, with an esbuild entry per lazy chunk (`lens`, `exploded`) and a prerender step that writes `/work/<slug>/index.html`.

## 2. Working functionality inventory (regression checklist)

- [ ] Nav anchors: `#about #projects #experience #achievements #hackathons #certificates #skills #contact` (the nav labels are About, Work, Groww-IT, HackIndia, Hackathons, Certificates, Skills, Contact).
- [ ] CV download: `Nareshresume.pdf` (62 KB), linked 4 times with `download`.
- [ ] Contact form: posts via AJAX to `https://formsubmit.co/ajax/ns680578@gmail.com`. Keep the endpoint, honeypot and success state.
- [ ] Contact links: `mailto:ns680578@gmail.com`, `tel:+918764361145`, `wa.me/918764361145`, LinkedIn, GitHub, Instagram, Google Maps (Rajasthan).
- [ ] Availability pill and the live IST clock (`[data-clock]`).
- [ ] naresh.exe: header button and Ctrl/Cmd+K open it; Esc closes it; focus returns to the opener.
- [ ] Project filters (`.ns-filter-btn`) and project live and repo links (see the dead links below).
- [ ] Certificate vault: empty state shown, because no certificate files exist yet.
- [ ] FAQ (6 Q&As), and JSON-LD (Person, Organization, WebSite, ProfilePage, CreativeWork ×n, Event, FAQPage). All of it parses.
- [ ] `404.html`, `robots.txt`, `sitemap.xml`, `llms.txt`, `og-image.jpg`, favicon and touch icon.
- [ ] Reduced motion: the background canvas and the 3D are off; cursor effects only run with a mouse.

## 3. Asset inventory

| Asset | Size | Verdict |
|---|---|---|
| `assets/images/thumbs/about-three-thumb.jpg` | 970×1280, standing, wood wall, dark overshirt | **Best hero portrait.** 3:4, crops cleanly to 4:5. The wood grain gives strong Sobel edges, so the shader must blur before detecting edges, or the lens will look noisy. |
| `assets/images/thumbs/footer-three-thumb.jpg` | 940×989, black suit and tie, dark doorway | Secondary portrait (Manifesto 1:1 crop). The suit matches the brief's idea of placing annotations "over the suit". |
| `assets/images/shapes/banner-three-man.png` | 469×532 RGBA cut-out | **Too small** for a 4:5 hero frame at 2× DPR. Retire it from the hero. |
| `assets/images/projects/{growwit,jobgold,tulsi,wedding}.png` | 285–682 KB PNG, real screenshots | Reuse them. The build already makes WebP at 1200w and 640w; add AVIF. |
| `assets/images/logo/groww-it.svg` | SVG | Reuse in the Groww-IT section. |
| `Nareshresume.pdf` | 62 KB | Keep the exact file. |
| Fonts | manrope 24 KB, space-grotesk 22 KB, plus unused instrument-sans and phudu | CUTAWAY needs **Instrument Serif, Geist and Geist Mono**. None are in the repo; self-host them from Fontsource. Instrument Serif is available there. Geist and Geist Mono are licensed OFL, so they are fine. |
| `assets/certificates/` | **Empty** (only `.gitkeep`) | The brief assumes certificates are in the repo. **They are not.** See CONTENT-TODO. |
| `assets/images/achievements/` | **Empty** | No HackIndia poster or certificate. |
| Legacy vendored libraries (`assets/js/gsap/`, jquery, swiper, aos, bootstrap CSS) | Not loaded by the current page | GSAP 3 core and ScrollTrigger are already vendored but unused. |

## 4. Bug hunt

**Deep-link and scroll-spy bug: reproduced and root-caused.** In headless Chrome, `/#hackathons` at 1440×900 settles at `scrollY` 5318, but `#hackathons` is still 4146 px below the viewport, and the nav highlights **Projects**. At 390×844 it settles at `scrollY` 5225 with the section 7892 px below.

- **Cause:** `.ns-section { content-visibility: auto; contain-intrinsic-size: auto 850px }` ([design-system.css:664](../assets/css/design-system.css)). The browser scrolls to the anchor using 850 px placeholders. The real sections above it are much taller, and they push the target down as they render.
- **Fix in CUTAWAY:**
  1. Remove `content-visibility` from sections that sit above anchors, or give them honest intrinsic sizes.
  2. Re-assert the hash target once fonts load and on `load`, unless the user has already scrolled.
  3. Drive scroll-spy from an IntersectionObserver.
  4. Write the hash (`history.replaceState`) only after an anchor scroll has finished.

Other findings:

- **Dead links:** `github.com/naresh-sutharr/ShreeTulsi` and `github.com/naresh-sutharr/NareshWeddingWebStudio` return 404 (private or renamed). `nscoder.site` failed DNS resolution during the earlier audit.
- **Console errors:** none (desktop 1440 or mobile 390) in the last QA run.
- **Images:** every `<img>` has width and height. CLS measured 0.
- **Third-party repos:** the LEVO, B-Cart and Traveloop repo links point to `github.com/aryanf192811-eng/*`. These are team or teammate repos, and the site must say so, not imply sole ownership.

**Baseline Lighthouse** (local, simulated throttling, every run shown; local numbers are relative, and the live site should be measured with PageSpeed Insights):

| Build | Mobile Perf | A11y | BP | SEO | Desktop Perf |
|---|---|---|---|---|---|
| Original site (pre-2026-12 work) | 57 | 82 | 96 | 100 | — |
| Current `redesign-2027` working tree | 72 / 84 / 95 (3 runs, high variance) | 100 | 100 | 100 | 84 / 99 |

**Current payload (gzip):** HTML 17.2 KB, CSS 16.4 KB, JS 13.3 KB, so about 47 KB of initial HTML, CSS and JS against a 90 KB budget. Fonts are about 47 KB. The lazy three.js chunk is 137.6 KB.

## 5. Content gaps (details in [CONTENT-TODO.md](CONTENT-TODO.md))

Candidate projects already on the site are PeoplePay360, LEVO, B-Cart, Traveloop, JobGold, Tulsi Interior, Wedding Studio and NSCoderX. Groww-IT is a founder venture. **No project's architecture (routes, models, layers) is documented in the repo.** The brief requires "real annotations taken from the actual code", so each exploded view needs the architecture from Naresh or from the repo source. Until then, a project gets a compact entry without an exploded view.

## 6. Dependency plan

| Package | Status | Justification |
|---|---|---|
| `three` | Already installed (0.187) | Lens and exploded-view renderer. It will be tree-shaken into two lazy chunks, the lens (Orthographic camera, ShaderMaterial and PlaneGeometry only) and the exploded view. The target is ≤180 KB gzip each, which the current full chunk already meets at 137.6 KB. |
| `gsap` (with ScrollTrigger and Flip) | **Add** as an npm devDependency (bundled), replacing the unused vendored copy | Pinned scrubs, the Flip nav dash, quickTo for magnetics and count-ups. That is about 45 KB gzip for core plus ScrollTrigger. Load it after first paint. |
| `lenis` | **Not adding (proposed)** | Native scrolling is better for INP, accessibility, find-in-page and anchor reliability, and the deep-link bug is fixed without it. Can be added later as an opt-in if Naresh wants the feel. |
| `@fontsource/instrument-serif`, `@fontsource-variable/geist`, `@fontsource-variable/geist-mono` | **Add** (dev, build-time copy only) | Self-hosted fonts required by the type system. |
| Vite or a UI framework | Not adding | See section 1. |

**Removed by CUTAWAY** (the brief's "explicitly avoid" list): the full-screen WebGL universe (particles, orbit rings, chrome core), the Canvas 2D particle field, outlined text, floating gems and glass chips over the portrait. naresh.exe stays, rebuilt as a command palette.
