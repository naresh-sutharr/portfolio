#!/usr/bin/env node
/**
 * CUTAWAY production build. Static site served by GitHub Pages from the
 * repository root, so every output below is committed.
 *
 *   npm install       (once)
 *   npm run build     (after editing data/*.json, src/** or images)
 *
 * Steps
 *   images  build/images.mjs  -> assets/img/*.{avif,webp} + blueprint fallbacks
 *   pages   build/render.mjs  -> index.html, work/<slug>/index.html, 404.html, sitemap.xml
 *   css     src/css/site.css  -> assets/css/site.css   (lightningcss, minified)
 *   js      src/js/main.js    -> assets/js/main.js + lazy chunks (esbuild, ESM, split)
 *   fonts   @fontsource       -> assets/fonts/*.woff2  (latin subsets)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bundle as bundleCss, browserslistToTargets } from "lightningcss";
import { build as esbuild } from "esbuild";
import sharp from "sharp";
import { buildImages } from "./images.mjs";
import { renderSite } from "./render.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const r = (...p) => path.join(ROOT, ...p);
const kib = (n) => (n / 1024).toFixed(1) + " KiB";

function fonts() {
  const map = [
    ["@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2", "instrument-serif-400.woff2"],
    ["@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2", "instrument-serif-400i.woff2"],
    ["@fontsource-variable/geist/files/geist-latin-wght-normal.woff2", "geist.woff2"],
    ["@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2", "geist-mono.woff2"],
  ];
  let total = 0;
  for (const [from, to] of map) { fs.copyFileSync(r("node_modules", from), r("assets/fonts", to)); total += fs.statSync(r("assets/fonts", to)).size; }
  console.log(`  fonts: instrument-serif ×2, geist, geist-mono (${kib(total)})`);
}

function css() {
  const { code } = bundleCss({
    filename: r("src/css/site.css"), minify: true,
    targets: browserslistToTargets(["chrome 105", "firefox 110", "safari 15.4", "edge 105"]),
  });
  // the source lives in src/css, the output in assets/css: font urls stay ../fonts/
  fs.writeFileSync(r("assets/css/site.css"), code);
  console.log(`  css: ${kib(code.length)}`);
}

async function js() {
  fs.rmSync(r("assets/js/chunks"), { recursive: true, force: true });
  const res = await esbuild({
    entryPoints: { main: r("src/js/main.js") },
    bundle: true, splitting: true, format: "esm", minify: true, target: "es2020",
    outdir: r("assets/js"), chunkNames: "chunks/[name]-[hash]", legalComments: "none",
    metafile: true, logLevel: "warning",
  });
  fs.copyFileSync(r("src/js/theme.js"), r("assets/js/theme.js"));
  for (const [f, o] of Object.entries(res.metafile.outputs)) console.log(`  js: ${path.relative(ROOT, f)} ${kib(o.bytes)}`);
}

async function favicons() {
  const square = (size) => sharp(r("logo.png")).resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png({ compressionLevel: 9 });
  if (!fs.existsSync(r("favicon-48.png"))) await square(48).toFile(r("favicon-48.png"));
  if (!fs.existsSync(r("apple-touch-icon.png"))) await square(180).toFile(r("apple-touch-icon.png"));
}

const only = process.argv[2];
const step = (n) => !only || only === n;
console.log("Building CUTAWAY…");
if (step("images")) { await buildImages(ROOT); await favicons(); }
if (step("pages")) await renderSite(ROOT);
if (step("css")) css();
if (step("js")) await js();
if (step("fonts")) fonts();
console.log("Done.");
