/**
 * Image pipeline: AVIF + WebP variants at fixed widths, plus the blueprint
 * rendering of each lens surface (the no-WebGL fallback). Writes
 * build/.images.json with intrinsic sizes so templates can reserve space.
 * Outputs are skipped when newer than their source (delete to force).
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

export const IMAGES = [
  // name, source, widths, optional crop aspect (w/h) from the top, lens = build blueprint
  // hero Product layer: Naresh.png (supplied by Naresh); System layer: the wood-wall photo
  // WebP only: AVIF quantises the faint grain of the white studio backdrop into visible blocks
  { name: "portrait-main", src: "Naresh.png", widths: [480, 720, 1108], aspect: 4 / 5, formats: ["webp"] },
  { name: "portrait", src: "assets/images/thumbs/about-three-thumb.jpg", widths: [480, 720, 970], aspect: 4 / 5 },
  { name: "portrait-suit", src: "assets/images/thumbs/footer-three-thumb.jpg", widths: [480, 720], aspect: 1 },
  { name: "trophy", src: "assets/images/shapes/banner-three-man.png", widths: [469] },
  ...["jjinteriors", "jobgold", "tulsi", "wedding", "growwit"].map((n) => ({
    name: n, src: `assets/images/projects/${n}.png`, widths: [640, 1200, 1440],
  })),
  // full-page captures (stitched from 1440x900 frames), used by the hover scroll preview; loaded on hover only
  ...["jjinteriors", "jobgold", "tulsi", "wedding", "growwit"].map((n) => ({ name: `${n}-full`, src: `assets/images/projects/${n}-full.jpg`, widths: [720], formats: ["webp"] })),
  // real tablet (820px) and phone (390px) captures of the live sites, 2x
  ...["jjinteriors", "jobgold", "tulsi", "wedding", "growwit"].flatMap((n) => [
    { name: `${n}-tablet`, src: `assets/images/projects/${n}-tablet.png`, widths: [410, 820] },
    { name: `${n}-phone`, src: `assets/images/projects/${n}-phone.png`, widths: [200, 390] },
  ]),
];

const OUT = "assets/img";

const BLUE = { r: 0x2a, g: 0x3d, b: 0xff };
const PAPER = { r: 0xdd, g: 0xe3, b: 0xff };

function fresh(dest, src) {
  return fs.existsSync(dest) && fs.statSync(dest).mtimeMs >= fs.statSync(src).mtimeMs;
}

async function base(root, img) {
  const s = sharp(path.join(root, img.src));
  const m = await s.metadata();
  if (!img.aspect) return { pipe: () => sharp(path.join(root, img.src)), width: m.width, height: m.height };
  const h = Math.min(m.height, Math.round(m.width / img.aspect));
  return {
    pipe: () => sharp(path.join(root, img.src)).extract({ left: 0, top: 0, width: m.width, height: h }),
    width: m.width, height: h,
  };
}

/* Edge map: blur, grey, Laplacian-style kernel, normalise. Then ink it in
   ultramarine on blueprint paper with a 24px measurement grid. */
async function blueprint(b, width, dest) {
  const height = Math.round((b.height / b.width) * width);
  const grey = await b.pipe().resize({ width }).blur(1.4).greyscale()
    .convolve({ width: 3, height: 3, kernel: [-1, -1, -1, -1, 8, -1, -1, -1, -1] })
    .normalise({ lower: 2, upper: 99 }).linear(2.3, -26).raw().toBuffer();
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const a = Math.min(255, grey[i]);
    rgba[i * 4] = BLUE.r; rgba[i * 4 + 1] = BLUE.g; rgba[i * 4 + 2] = BLUE.b; rgba[i * 4 + 3] = a;
  }
  let grid = "";
  for (let x = 24; x < width; x += 24) grid += `<line x1="${x}" y1="0" x2="${x}" y2="${height}"/>`;
  for (let y = 24; y < height; y += 24) grid += `<line x1="0" y1="${y}" x2="${width}" y2="${y}"/>`;
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><g stroke="rgb(42,61,255)" stroke-opacity=".14" stroke-width="1">${grid}</g></svg>`);
  await sharp({ create: { width, height, channels: 3, background: PAPER } })
    .composite([{ input: svg }, { input: rgba, raw: { width, height, channels: 4 } }])
    .webp({ quality: 78, effort: 6 }).toFile(dest);
}

export async function buildImages(root, log = console.log) {
  fs.mkdirSync(path.join(root, OUT), { recursive: true });
  const manifest = {};
  for (const img of IMAGES) {
    const src = path.join(root, img.src);
    const b = await base(root, img);
    const widths = img.widths.map((w) => Math.min(w, b.width));
    const formats = img.formats || ["avif", "webp"];
    const entry = { width: b.width, height: b.height, formats, variants: [] };
    for (const w of [...new Set(widths)]) {
      for (const fmt of formats) {
        const rel = `${OUT}/${img.name}-${w}.${fmt}`;
        const dest = path.join(root, rel);
        if (!fresh(dest, src)) {
          const p = b.pipe().resize({ width: w });
          await (fmt === "avif" ? p.avif({ quality: 52, effort: 6 }) : p.webp({ quality: 80, effort: 6, alphaQuality: 90 })).toFile(dest);
          log(`  img ${rel} ${(fs.statSync(dest).size / 1024).toFixed(1)} KiB`);
        }
      }
      entry.variants.push(w);
    }
    if (img.lens) {
      const w = Math.min(img.name === "portrait" ? 720 : 1200, b.width);
      const rel = `${OUT}/${img.name}-blueprint-${w}.webp`;
      const dest = path.join(root, rel);
      if (!fresh(dest, src)) { await blueprint(b, w, dest); log(`  img ${rel} (blueprint)`); }
      entry.blueprint = "/" + rel;
    }
    manifest[img.name] = entry;
  }
  fs.writeFileSync(path.join(root, "build/.images.json"), JSON.stringify(manifest, null, 2));
  return manifest;
}

export function loadImageManifest(root) {
  return JSON.parse(fs.readFileSync(path.join(root, "build/.images.json"), "utf8"));
}
