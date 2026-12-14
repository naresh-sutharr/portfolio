#!/usr/bin/env node
/**
 * Production build for the portfolio (static site, deployed by GitHub Pages
 * straight from the repository root, so the outputs below are committed).
 *
 *   npm install      (once)
 *   npm run build    (after editing any source CSS/JS/images below)
 *
 * Outputs
 *   assets/css/styles.min.css   fonts + icons + Bootstrap + AOS + main + custom,
 *                               with selectors unused by index.html/JS removed
 *   assets/js/bundle.min.js     every runtime script, in the original order
 *   assets/fonts/phosphor-*.woff2   icon fonts reduced to the icons in use
 *   assets/images/**.webp       resized WebP copies of the page images
 *   index.html (sections)       Experience / Achievements / Hackathons /
 *                               Certificates, rendered from data/*.json
 *
 * Icon subsetting needs Python with fontTools:  pip install fonttools brotli
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { PurgeCSS } from "purgecss";
import { transform as transformCss } from "lightningcss";
import { minify as minifyJs } from "terser";
import sharp from "sharp";
import { buildSections } from "./sections.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const r = (...p) => path.join(ROOT, ...p);
const read = (p) => fs.readFileSync(r(p), "utf8");
const kib = (n) => (n / 1024).toFixed(1) + " KiB";

/* ------------------------------------------------------------------ */
/* Inputs                                                              */
/* ------------------------------------------------------------------ */

// Runtime scripts, in load order. Not bundled because nothing on the page
// uses them: swiper-bundle.min.js (no sliders), magnific-popup.min.js (no
// popups), boostrap.bundle.min.js (no Bootstrap JS components),
// gsap/chroma.min.js (only used by an .animated-title that is not on the page),
// phosphor-icon.js (replaced by self-hosted, subset icon fonts).
const JS_FILES = [
  "assets/js/jquery-3.7.1.min.js",
  "assets/js/aos.js",
  "assets/js/jquery.marquee.min.js",
  "assets/js/purecounter.js",
  "assets/js/gsap/gsap.js",
  "assets/js/gsap/gsap-scroll-to-plugin.js",
  "assets/js/gsap/gsap-scroll-smoother.js",
  "assets/js/gsap/gsap-scroll-trigger.js",
  "assets/js/gsap/gsap-split-text.js",
  "assets/js/slider-active.js",
  "assets/js/custom-gsap.js",
  "assets/js/main.js",
  "assets/js/tw-cursor.js",
  "assets/js/site.js",
  "assets/js/certificates.js",
];

// Stylesheets, in cascade order. swiper-bundle.css and magnific-popup.css
// are dropped for the same reason as their scripts.
const CSS_FILES = [
  "assets/css/fonts.css",
  "build/.phosphor.css", // generated below
  "assets/css/bootstrap.min.css",
  "assets/css/aos.css",
  "assets/css/main.css",
  "assets/css/custom.css",
  "assets/css/sections.css",
];

// Files PurgeCSS scans for class names that are in use.
const CONTENT_FILES = ["index.html", ...JS_FILES.filter((f) => !f.includes("/gsap/"))];

// Classes added at runtime by scripts (some are built from strings that a
// scanner cannot see), kept even if they do not appear in the HTML.
const SAFELIST = {
  standard: [
    "fixed-header", "opened", "apply", "animated-text", "back-to-top-btn-show",
    "with-blur", "ball-view", "mask", "split-line", "expanded", "dropdown-opened",
    "dropdown-toggle-btn", "current", "mleave", "active", "show", "is-mobile",
    /^mask-\d$/, /^aos-/, /^js-marquee/, /^tw-offcanvas/,
  ],
  greedy: [/data-aos/, /data-kind/], // data-kind is set via dataset.kind in certificates.js
};

// Images: source -> WebP outputs. `width` is the largest size the layout
// shows (×2 for retina where the source allows it).
const IMAGES = [
  { src: "assets/images/shapes/banner-three-man.png", out: [{ width: 469 }], quality: 82 },
  { src: "assets/images/thumbs/about-three-thumb.jpg", out: [{ width: 970 }] },
  { src: "assets/images/thumbs/portfolio-three-thumb1.jpg", out: [{ width: 765 }, { width: 480, suffix: "-480" }] },
  { src: "assets/images/thumbs/portfolio-three-thumb2.jpg", out: [{ width: 765 }, { width: 480, suffix: "-480" }] },
  { src: "assets/images/thumbs/portfolio-three-thumb3.jpg", out: [{ width: 765 }, { width: 480, suffix: "-480" }] },
  { src: "assets/images/thumbs/service-three-thumb1.png", out: [{ width: 552 }] },
  { src: "assets/images/thumbs/service-three-thumb2.png", out: [{ width: 552 }] },
  { src: "assets/images/thumbs/service-three-thumb3.png", out: [{ width: 552 }] },
  { src: "assets/images/thumbs/service-three-thumb4.png", out: [{ width: 552 }] },
  { src: "assets/images/thumbs/footer-three-thumb.jpg", out: [{ width: 320 }] },
  { src: "assets/images/shapes/footer-three-bg-shape.png", out: [{ width: 1920 }], quality: 75 },
  { src: "assets/images/thumbs/team-img1.png", out: [{ width: 52 }] },
  { src: "assets/images/thumbs/team-img2.png", out: [{ width: 52 }] },
  { src: "assets/images/thumbs/team-img3.png", out: [{ width: 52 }] },
  { src: "assets/images/thumbs/team-img4.png", out: [{ width: 52 }] },
];

const PHOSPHOR = r("node_modules/@phosphor-icons/web/src");

/* ------------------------------------------------------------------ */
/* Icons: subset the Phosphor fonts to the glyphs the page uses        */
/* ------------------------------------------------------------------ */

function buildIcons() {
  const sources = CONTENT_FILES.map(read).join("\n");
  const weights = [
    { cls: "ph", dir: "regular", font: "Phosphor.woff2", family: "Phosphor", out: "phosphor-regular.woff2" },
    { cls: "ph-bold", dir: "bold", font: "Phosphor-Bold.woff2", family: "Phosphor-Bold", out: "phosphor-bold.woff2" },
  ];
  let css = "/* Generated by build/build.mjs: Phosphor icons subset */\n";

  for (const w of weights) {
    // Icon names used together with this weight's base class, e.g. class="ph ph-github-logo".
    const re = new RegExp(`class=["'][^"']*\\b${w.cls.replace("-", "\\-")}\\s+(?:[\\w-]+\\s+)*?ph-([a-z0-9-]+)`, "g");
    const names = new Set();
    for (const m of sources.matchAll(re)) names.add(m[1]);
    // Icons inserted by scripts with the regular weight (e.g. main.js dropdown caret).
    if (w.cls === "ph") for (const m of sources.matchAll(/class=\\?['"]ph ph-([a-z0-9-]+)/g)) names.add(m[1]);
    names.delete("bold");
    if (!names.size) continue;

    const styleCss = fs.readFileSync(path.join(PHOSPHOR, w.dir, "style.css"), "utf8");
    const base = styleCss.match(new RegExp(`\\.${w.cls.replace("-", "\\-")} \\{[\\s\\S]*?\\n\\}`))[0];
    const codepoints = [];
    let rules = "";
    for (const name of [...names].sort()) {
      const m = styleCss.match(new RegExp(`\\.${w.cls.replace("-", "\\-")}\\.ph-${name}:before \\{\\s*content: "\\\\([0-9a-f]+)";`));
      if (!m) throw new Error(`Unknown Phosphor icon: ${w.cls} ph-${name}`);
      codepoints.push(m[1]);
      rules += `.${w.cls}.ph-${name}:before{content:"\\${m[1]}"}\n`;
    }

    const outFont = r("assets/fonts", w.out);
    execFileSync("python", [
      "-m", "fontTools.subset", path.join(PHOSPHOR, w.dir, w.font),
      `--unicodes=${codepoints.map((c) => "U+" + c).join(",")}`,
      "--flavor=woff2", "--layout-features=", "--no-hinting",
      `--output-file=${outFont}`,
    ], { stdio: "inherit" });

    css += `@font-face{font-family:"${w.family}";src:url("../fonts/${w.out}") format("woff2");font-weight:normal;font-style:normal;font-display:swap}\n`;
    css += base + "\n" + rules;
    console.log(`  icons ${w.cls}: ${names.size} glyphs -> ${w.out} (${kib(fs.statSync(outFont).size)})`);
  }
  fs.writeFileSync(r("build/.phosphor.css"), css);
}

/* ------------------------------------------------------------------ */
/* CSS                                                                 */
/* ------------------------------------------------------------------ */

async function buildCss() {
  const raw = CSS_FILES.map((f) => ({ raw: read(f), name: f }));
  const purged = await new PurgeCSS().purge({
    content: CONTENT_FILES.map((f) => r(f)),
    css: raw.map(({ raw }) => ({ raw })),
    safelist: SAFELIST,
    variables: false,
    keyframes: true,
    fontFace: false,
    // Keep classes containing ':' or '/' and attribute-style tokens intact.
    defaultExtractor: (content) => content.match(/[\w-/:%.]+(?<!:)/g) || [],
  });
  const joined = purged.map((p) => p.css).join("\n");
  const { code, warnings } = transformCss({
    filename: "styles.css",
    code: Buffer.from(joined),
    minify: true,
    errorRecovery: true, // the template has a few invalid media queries; keep going like browsers do
  });
  if (warnings.length) console.log(`  css: ${warnings.length} parser warning(s) in template CSS (recovered)`);
  fs.writeFileSync(r("assets/css/styles.min.css"), code);
  const before = raw.reduce((n, f) => n + Buffer.byteLength(f.raw), 0);
  console.log(`  css: ${kib(before)} -> ${kib(code.length)}`);
}

/* ------------------------------------------------------------------ */
/* JS                                                                  */
/* ------------------------------------------------------------------ */

async function buildJs() {
  // Each file is wrapped in its own statement boundary; they are classic
  // scripts that rely on globals (jQuery, gsap), so order is preserved.
  const parts = JS_FILES.map((f) => `/* ${f} */\n${read(f).replace(/\/\/# sourceMappingURL=.*$/gm, "")}\n;`);
  const result = await minifyJs(parts.join("\n"), {
    compress: { passes: 2 },
    mangle: true,
    format: { comments: /^!|@license|@preserve/ },
  });
  fs.writeFileSync(r("assets/js/bundle.min.js"), result.code);
  const before = parts.reduce((n, p) => n + Buffer.byteLength(p), 0);
  console.log(`  js:  ${kib(before)} -> ${kib(result.code.length)}`);
}

/* ------------------------------------------------------------------ */
/* Images                                                              */
/* ------------------------------------------------------------------ */

async function buildFavicons() {
  // logo.png (630x667) is too heavy for a favicon; make small square icons.
  const square = (size) =>
    sharp(r("logo.png")).resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png({ compressionLevel: 9 });
  await square(48).toFile(r("favicon-48.png"));
  await square(180).toFile(r("apple-touch-icon.png"));
  console.log("  favicons: favicon-48.png, apple-touch-icon.png");
}

async function buildImages() {
  for (const img of IMAGES) {
    const meta = await sharp(r(img.src)).metadata();
    for (const o of img.out) {
      const dest = r(img.src.replace(/\.(png|jpe?g)$/i, `${o.suffix || ""}.webp`));
      const width = Math.min(o.width, meta.width);
      await sharp(r(img.src))
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: img.quality || 78, effort: 6, alphaQuality: 90 })
        .toFile(dest);
      const { height } = await sharp(dest).metadata();
      console.log(`  img: ${path.relative(ROOT, dest)} ${width}x${height} ${kib(fs.statSync(dest).size)}`);
    }
  }
}

/* ------------------------------------------------------------------ */

const only = process.argv[2];
console.log("Building…");
// Sections first: the icon subset and CSS purge scan the rendered HTML.
if (!only || only === "sections" || only === "css") await buildSections(ROOT);
if (!only || only === "icons" || only === "css") buildIcons();
if (!only || only === "css") await buildCss();
if (!only || only === "js") await buildJs();
if (!only || only === "images") { await buildImages(); await buildFavicons(); }
console.log("Done.");
