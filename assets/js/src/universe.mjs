/**
 * NARESH.EXE: the digital universe (desktop WebGL layer).
 *
 * One fixed, transparent WebGL canvas behind the page. A procedural chrome
 * "identity core" (noise-displaced icosphere with an iridescent fresnel
 * shader) is orbited by eight project satellites and a shell of stars.
 * Scroll position drives a choreographed transformation:
 *   hero        -> core sits behind the portrait, satellites in tight orbit
 *   work        -> core contracts, satellites open into a wide project ring
 *   founder/HI  -> core turns spiky and ember-hot, satellites rise into a crown
 *   journey     -> satellites unspool into a line, the timeline of sprints
 * Pointer moves the camera and the key light. Hovering a satellite shows its
 * project, clicking it scrolls to that case study.
 *
 * Lazy-loaded by fx.js (dynamic import) only on desktop-class devices with a
 * fine pointer, WebGL, and no reduced-motion preference.
 */
import {
  WebGLRenderer, Scene, PerspectiveCamera, IcosahedronGeometry, ShaderMaterial,
  Mesh, TorusGeometry, MeshBasicMaterial, OctahedronGeometry, BufferGeometry,
  Float32BufferAttribute, Points, PointsMaterial, AdditiveBlending, Color,
  Group, Vector2, Vector3, Raycaster, MathUtils, CanvasTexture,
} from "three";

const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 permute(vec4 x){return mod289(((x*34.)+1.)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1./6.,1./3.);const vec4 D=vec4(0.,.5,1.,2.);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
  float n_=.142857142857;vec3 ns=n_*D.wyz-D.xzx;vec4 j=p-49.*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.*x_);vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);vec4 s0=floor(b0)*2.+1.;vec4 s1=floor(b1)*2.+1.;vec4 sh=-step(h,vec4(0.));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);m=m*m;
  return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

const CORE_VERT = /* glsl */ `
uniform float uTime; uniform float uAmp; uniform float uFreq; uniform float uSpike;
varying vec3 vNormal; varying vec3 vView; varying float vN;
${NOISE}
void main(){
  vec3 p = position;
  float n = snoise(normalize(p) * uFreq + vec3(uTime * .18, uTime * .12, -uTime * .1));
  float s = pow(max(snoise(normalize(p) * 6.0 + uTime * .3), 0.), 3.) * uSpike;
  float d = n * uAmp + s;
  p += normal * d;
  vN = n;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const CORE_FRAG = /* glsl */ `
uniform vec3 uLight; uniform vec3 cA; uniform vec3 cB; uniform vec3 cC; uniform vec3 cIvory; uniform float uHeat;
varying vec3 vNormal; varying vec3 vView; varying float vN;
void main(){
  vec3 n = normalize(vNormal);
  float fres = pow(1.0 - max(dot(n, vView), 0.0), 2.2);
  float diff = max(dot(n, normalize(uLight)), 0.0);
  float spec = pow(max(dot(reflect(-normalize(uLight), n), vView), 0.0), 28.0);
  // chrome: banded environment reflection faked from the normal
  float band = .5 + .5 * sin(n.y * 9.0 + vN * 4.0);
  vec3 chrome = mix(vec3(.05,.05,.09), vec3(.78,.8,.88), band * .55 + diff * .35);
  vec3 irid = mix(cA, cB, .5 + .5 * n.x);
  irid = mix(irid, cC, smoothstep(.2, .9, fres + vN * .3) * (.55 + uHeat * .45));
  vec3 col = mix(chrome, irid, fres * .9 + .12);
  col += spec * cIvory * .9;
  col += fres * cC * uHeat * .6;
  gl_FragColor = vec4(col, 1.0);
}`;

function dotTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.25, "rgba(255,255,255,.6)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

export function start({ canvas, projects = [], onHover, sections = [] }) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 100);
  camera.position.set(0, 0, 9);

  const BLUE = new Color("#3d7bff"), VIOLET = new Color("#7b5cff"), EMBER = new Color("#ff6a1a"), IVORY = new Color("#f6efe3");

  /* Identity core */
  const coreU = {
    uTime: { value: 0 }, uAmp: { value: 0.18 }, uFreq: { value: 1.6 }, uSpike: { value: 0 },
    uLight: { value: new Vector3(2, 2, 3) }, uHeat: { value: 0.35 },
    cA: { value: BLUE }, cB: { value: VIOLET }, cC: { value: EMBER }, cIvory: { value: IVORY },
  };
  const core = new Mesh(
    new IcosahedronGeometry(1.35, 40),
    new ShaderMaterial({ uniforms: coreU, vertexShader: CORE_VERT, fragmentShader: CORE_FRAG }),
  );
  const world = new Group();
  world.add(core);

  /* Chrome rings */
  const rings = new Group();
  const ringMat = new MeshBasicMaterial({ color: 0xc9cdd8, transparent: true, opacity: 0.35 });
  [[2.05, 0.006, 1.1, 0.3], [2.5, 0.004, -0.6, 0.9], [2.95, 0.003, 0.3, -0.5]].forEach(([r, t, x, z]) => {
    const m = new Mesh(new TorusGeometry(r, t, 6, 160), ringMat);
    m.rotation.set(x, 0, z);
    rings.add(m);
  });
  world.add(rings);

  /* Project satellites */
  const satGroup = new Group();
  const sats = projects.map((p, i) => {
    const mat = new MeshBasicMaterial({ color: new Color(p.color || "#ff6a1a") });
    const m = new Mesh(new OctahedronGeometry(0.13, 0), mat);
    const halo = new Points(
      new BufferGeometry().setAttribute("position", new Float32BufferAttribute([0, 0, 0], 3)),
      new PointsMaterial({ size: 1.1, map: dotTexture(), color: new Color(p.color || "#ff6a1a"), transparent: true, opacity: 0.65, depthWrite: false, blending: AdditiveBlending }),
    );
    m.add(halo);
    m.userData = { i, project: p, pos: new Vector3() };
    satGroup.add(m);
    return m;
  });
  world.add(satGroup);
  scene.add(world);

  /* Star shell */
  const STAR_N = 1800;
  const pos = new Float32Array(STAR_N * 3), col = new Float32Array(STAR_N * 3);
  const palette = [IVORY, BLUE, VIOLET, EMBER, IVORY];
  for (let i = 0; i < STAR_N; i++) {
    const r = 6 + Math.random() * 16, th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    pos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th);
    pos[i * 3 + 2] = r * Math.cos(ph) - 6;
    const c = palette[i % palette.length];
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  const starGeo = new BufferGeometry();
  starGeo.setAttribute("position", new Float32BufferAttribute(pos, 3));
  starGeo.setAttribute("color", new Float32BufferAttribute(col, 3));
  const stars = new Points(starGeo, new PointsMaterial({ size: 0.07, map: dotTexture(), vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, blending: AdditiveBlending }));
  scene.add(stars);

  /* State choreography (one target per scroll stage) */
  const STATES = [
    { x: 0, y: 0.15, s: 1.0, amp: 0.18, spike: 0.0, heat: 0.35, orbit: 2.4, spread: 0, crown: 0, line: 0 },   // hero
    { x: -2.6, y: 0, s: 0.62, amp: 0.1, spike: 0.0, heat: 0.2, orbit: 3.6, spread: 1, crown: 0, line: 0 },   // about / work
    { x: 2.7, y: -0.2, s: 0.72, amp: 0.2, spike: 0.14, heat: 0.75, orbit: 2.2, spread: 0, crown: 1, line: 0 }, // founder / hackindia
    { x: 2.9, y: 0, s: 0.5, amp: 0.12, spike: 0.0, heat: 0.5, orbit: 2.6, spread: 0, crown: 0, line: 1 },    // journey
    { x: 0, y: -0.4, s: 0.7, amp: 0.14, spike: 0.0, heat: 0.45, orbit: 2.4, spread: 0, crown: 0, line: 0 },  // skills / contact
  ];
  const cur = { ...STATES[0] };
  let stage = 0;

  function stageFromScroll() {
    const mid = window.scrollY + window.innerHeight * 0.5;
    let idx = 0;
    sections.forEach((s, i) => {
      if (s.el && s.el.offsetTop <= mid) idx = s.stage;
    });
    return idx;
  }

  /* Input */
  const mouse = new Vector2(0, 0), mouseT = new Vector2(0, 0);
  const ray = new Raycaster();
  let hovered = null;
  function onMove(e) {
    mouseT.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  }
  function onClick(e) {
    if (!hovered || e.defaultPrevented) return;
    if (e.target.closest("a, button, input, textarea, select, label, [data-tilt], dialog")) return;
    const id = hovered.userData.project.id;
    const el = id && document.getElementById(id);
    if (el) el.closest("article")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("click", onClick);

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < 1200 ? 46 : 40;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener("resize", resize);

  let running = true, t0 = performance.now(), last = t0;
  const tmp = new Vector3();

  function frame(now) {
    if (!running) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const t = (now - t0) / 1000;

    stage = stageFromScroll();
    const target = STATES[Math.min(stage, STATES.length - 1)];
    const k = 1 - Math.pow(0.0025, dt); // frame-rate independent easing
    for (const key in target) cur[key] += (target[key] - cur[key]) * k;

    mouse.lerp(mouseT, 1 - Math.pow(0.02, dt));
    camera.position.x = mouse.x * 0.9;
    camera.position.y = mouse.y * 0.6;
    camera.lookAt(0, 0, 0);

    coreU.uTime.value = t;
    coreU.uAmp.value = cur.amp;
    coreU.uSpike.value = cur.spike;
    coreU.uHeat.value = cur.heat;
    coreU.uLight.value.set(mouse.x * 4 + 1, mouse.y * 4 + 1.5, 3);

    world.position.set(cur.x, cur.y, 0);
    core.scale.setScalar(cur.s);
    core.rotation.y = t * 0.12;
    core.rotation.x = Math.sin(t * 0.2) * 0.2;
    rings.rotation.y = t * 0.08;
    rings.rotation.x = Math.sin(t * 0.15) * 0.3;
    rings.scale.setScalar(cur.s * 1.05);
    stars.rotation.y = t * 0.01 + mouse.x * 0.05;
    stars.rotation.x = mouse.y * 0.03;

    const n = sats.length || 1;
    sats.forEach((m, i) => {
      const a = (i / n) * Math.PI * 2 + t * 0.25;
      // orbit (tilted ring)
      const ox = Math.cos(a) * cur.orbit, oy = Math.sin(a) * cur.orbit * 0.32, oz = Math.sin(a) * cur.orbit * 0.9;
      // crown: satellites lift above the core into a ring
      const cx = Math.cos(a) * 1.7 * cur.s + 0, cy = 1.9 * cur.s + Math.sin(t * 2 + i) * 0.08, cz = Math.sin(a) * 1.7 * cur.s;
      // line: satellites queue vertically like timeline nodes
      const lx = -1.9, ly = 2.6 - (i / (n - 1 || 1)) * 5.2, lz = 0;
      tmp.set(ox, oy, oz);
      tmp.lerp(new Vector3(cx, cy, cz), cur.crown);
      tmp.lerp(new Vector3(lx, ly, lz), cur.line);
      m.position.copy(tmp);
      m.rotation.x = t * 0.8 + i;
      m.rotation.y = t * 0.6;
      const sc = m === hovered ? 1.9 : 1;
      m.scale.lerp(tmp.set(sc, sc, sc), 0.15);
    });

    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects(sats, false)[0];
    const next = hit ? hit.object : null;
    if (next !== hovered) {
      hovered = next;
      onHover && onHover(hovered ? hovered.userData.project : null);
    }

    renderer.render(scene, camera);
  }

  renderer.setAnimationLoop(frame);

  function setRunning(on) {
    if (on === running) return;
    running = on;
    if (on) { last = performance.now(); renderer.setAnimationLoop(frame); }
    else renderer.setAnimationLoop(null);
  }
  document.addEventListener("visibilitychange", () => setRunning(!document.hidden));

  return {
    pause: () => setRunning(false),
    resume: () => setRunning(!document.hidden),
    dispose() {
      setRunning(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("click", onClick);
      window.removeEventListener("resize", resize);
      renderer.dispose();
    },
  };
}
