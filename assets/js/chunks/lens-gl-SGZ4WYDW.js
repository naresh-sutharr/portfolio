var I=`attribute vec2 p; varying vec2 vUv;
void main(){ vUv = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }`,P=`precision mediump float;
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
}`;function L({dpr:T=1.5,onLost:S}){let i=document.createElement("canvas"),e=i.getContext("webgl",{alpha:!0,premultipliedAlpha:!0,antialias:!1,depth:!1,stencil:!1});if(!e)return null;let x=(o,r)=>{let u=e.createShader(o);if(e.shaderSource(u,r),e.compileShader(u),!e.getShaderParameter(u,e.COMPILE_STATUS))throw new Error(e.getShaderInfoLog(u));return u},c=e.createProgram();if(e.attachShader(c,x(e.VERTEX_SHADER,I)),e.attachShader(c,x(e.FRAGMENT_SHADER,P)),e.linkProgram(c),!e.getProgramParameter(c,e.LINK_STATUS))throw new Error("link");e.useProgram(c);let w=e.createBuffer();e.bindBuffer(e.ARRAY_BUFFER,w),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),e.STATIC_DRAW);let R=e.getAttribLocation(c,"p");e.enableVertexAttribArray(R),e.vertexAttribPointer(R,2,e.FLOAT,!1,0,0);let a=Object.fromEntries(["uTex","uScale","uOffset","uStep","uSize","uMouse","uR","uEdge","uBias","uInk"].map(o=>[o,e.getUniformLocation(c,o)]));e.uniform1i(a.uTex,0),e.clearColor(0,0,0,0);let p=!1;i.addEventListener("webglcontextlost",o=>{o.preventDefault(),p=!0,S?.()});async function y(o){let r=o.el.querySelector(".lens__product img");if(!r)return null;(!r.complete||!r.naturalWidth)&&await new Promise(t=>{r.addEventListener("load",t,{once:!0}),r.addEventListener("error",t,{once:!0})});try{await r.decode?.()}catch{}if(!r.naturalWidth)return null;let u=e.createTexture();e.bindTexture(e.TEXTURE_2D,u),e.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,!1),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR_MIPMAP_LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR);let _=t=>Math.min(2048,2**Math.round(Math.log2(t))),f=document.createElement("canvas");f.width=_(r.naturalWidth),f.height=_(r.naturalHeight),f.getContext("2d").drawImage(r,0,0,f.width,f.height),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,f),e.generateMipmap(e.TEXTURE_2D);let n=document.createElement("canvas");n.className="lens__gl",n.setAttribute("aria-hidden","true"),o.el.querySelector(".lens__system").after(n);let h=n.getContext("2d"),U=r.naturalWidth,b=r.naturalHeight,d=o.hero;return{draw(t){if(p)return;let l=Math.max(1,Math.round(t.w*T)),m=Math.max(1,Math.round(t.h*T));if((n.width!==l||n.height!==m)&&(n.width=l,n.height=m),t.r<1){h.clearRect(0,0,l,m);return}(i.width!==l||i.height!==m)&&(i.width=l,i.height=m),e.viewport(0,0,l,m);let s=t.w/t.h,E=U/b,g=E>s?s/E:1,v=E>s?1:E/s;e.bindTexture(e.TEXTURE_2D,u),e.uniform2f(a.uScale,g,v),e.uniform2f(a.uOffset,(1-g)/2,d?0:(1-v)/2);let A=d?1.6:1;e.uniform2f(a.uStep,A/t.w*g,A/t.h*v),e.uniform2f(a.uSize,t.w,t.h),e.uniform2f(a.uMouse,t.x,t.y),e.uniform1f(a.uR,t.r),e.uniform2f(a.uEdge,d?.14:.1,d?.5:.4),e.uniform1f(a.uBias,d?1.4:.2),e.uniform1f(a.uInk,d?.6:.9),e.clear(e.COLOR_BUFFER_BIT),e.drawArrays(e.TRIANGLE_STRIP,0,4),h.clearRect(0,0,l,m),h.drawImage(i,0,0)}}}return{attach:y}}export{L as createLensGL};
