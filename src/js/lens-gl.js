/* WebGL system layer for the Cutaway lens. One shared context renders each
   surface on demand and copies the result into that surface's own 2D canvas,
   so DOM stacking (annotations, sliders) is untouched. Raw WebGL keeps this
   chunk tiny: one quad, one shader. */

const VERT = `attribute vec2 p; varying vec2 vUv;
void main(){ vUv = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }`;

const FRAG = `precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex; uniform vec2 uScale; uniform vec2 uOffset; uniform vec2 uStep;
uniform vec2 uSize; uniform vec2 uMouse; uniform float uR; uniform vec2 uEdge; uniform float uBias; uniform float uInk;
float lum(vec2 uv){ vec3 c = texture2D(uTex, uv, uBias).rgb; return dot(c, vec3(.299, .587, .114)); }
void main(){
  vec2 t = vUv * uScale + uOffset;
  vec2 dx = vec2(uStep.x, 0.), dy = vec2(0., uStep.y);
  float tl = lum(t - dx - dy), tc = lum(t - dy), tr = lum(t + dx - dy);
  float ml = lum(t - dx), mr = lum(t + dx);
  float bl = lum(t - dx + dy), bc = lum(t + dy), br = lum(t + dx + dy);
  float gx = -tl - 2. * ml - bl + tr + 2. * mr + br;
  float gy = -tl - 2. * tc - tr + bl + 2. * bc + br;
  float edge = smoothstep(uEdge.x, uEdge.y, length(vec2(gx, gy)));
  vec2 px = vUv * uSize;
  float grid = max(step(mod(px.x, 24.), 1.), step(mod(px.y, 24.), 1.)) * .14;
  vec2 m = mod(px + 4., 96.);
  float cross = ((abs(m.x - 4.) < .6 && m.y < 9.) || (abs(m.y - 4.) < .6 && m.x < 9.)) ? .7 : 0.;
  vec3 paper = vec3(.867, .890, 1.), ink = vec3(.165, .239, 1.);
  vec3 col = mix(paper, ink, clamp(edge * uInk + grid + cross, 0., 1.));
  float d = distance(px, uMouse * uSize);
  float a = 1. - smoothstep(uR - 2., uR, d);
  gl_FragColor = vec4(col * a, a);
}`;

export function createLensGL({ dpr = 1.5, onLost }) {
  const cv = document.createElement("canvas");
  const gl = cv.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error("link");
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = Object.fromEntries(["uTex", "uScale", "uOffset", "uStep", "uSize", "uMouse", "uR", "uEdge", "uBias", "uInk"].map((n) => [n, gl.getUniformLocation(prog, n)]));
  gl.uniform1i(U.uTex, 0);
  gl.clearColor(0, 0, 0, 0);
  let lost = false;
  cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; onLost?.(); });

  async function attach(s) {
    const img = s.el.querySelector(".lens__product img");
    if (!img) return null;
    if (!img.complete || !img.naturalWidth) await new Promise((r) => { img.addEventListener("load", r, { once: true }); img.addEventListener("error", r, { once: true }); });
    try { await img.decode?.(); } catch {}
    if (!img.naturalWidth) return null;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    // resample into a power-of-two canvas (max 2048px) so mipmaps exist: the
    // shader reads a slightly blurred level, which keeps edges clean
    const pot = (n) => Math.min(2048, 2 ** Math.round(Math.log2(n)));
    const c = document.createElement("canvas"); c.width = pot(img.naturalWidth); c.height = pot(img.naturalHeight);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    const out = document.createElement("canvas");
    out.className = "lens__gl"; out.setAttribute("aria-hidden", "true");
    s.el.querySelector(".lens__system").after(out);
    const ctx = out.getContext("2d");
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const photo = s.hero;
    return {
      draw(st) {
        if (lost) return;
        const w = Math.max(1, Math.round(st.w * dpr)), h = Math.max(1, Math.round(st.h * dpr));
        if (out.width !== w || out.height !== h) { out.width = w; out.height = h; }
        if (st.r < 1) { ctx.clearRect(0, 0, w, h); return; }
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        gl.viewport(0, 0, w, h);
        // object-fit: cover, centred
        const ea = st.w / st.h, ia = iw / ih;
        const sx = ia > ea ? ea / ia : 1, sy = ia > ea ? 1 : ia / ea;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform2f(U.uScale, sx, sy);
        gl.uniform2f(U.uOffset, (1 - sx) / 2, photo ? 0 : (1 - sy) / 2);
        const k = photo ? 1.6 : 1.0;
        gl.uniform2f(U.uStep, (k / st.w) * sx, (k / st.h) * sy);
        gl.uniform2f(U.uSize, st.w, st.h);
        gl.uniform2f(U.uMouse, st.x, st.y);
        gl.uniform1f(U.uR, st.r);
        gl.uniform2f(U.uEdge, photo ? 0.14 : 0.1, photo ? 0.5 : 0.4);
        gl.uniform1f(U.uBias, photo ? 1.4 : 0.2); // portrait: blurrier level, no wood-grain noise
        gl.uniform1f(U.uInk, photo ? 0.6 : 0.9);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(cv, 0, 0);
      },
    };
  }
  return { attach };
}
