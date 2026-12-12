/* Liquid Form carousel ("Made for what's inside", the section before the photo cards). One liquid shape, ray-marched
   in a WebGL shader, takes on a different look for each slide: quick silver for liquids, slow and soft for gels and
   creams, fine-grained and still for powders. The slides sit in a horizontal scroll strip, so dragging with the
   mouse, swiping, a trackpad's sideways scroll, the arrow keys or the dots move between them, and the shape morphs with the strip as it moves.
   Every 6 seconds it moves on by itself, unless someone is pointing at it, has focus in it, or has just moved it.

   Kept light: the shape is drawn at about half a million pixels at most and scaled up, at 30 frames a second, and
   only while the section is on screen. With reduced motion it is drawn once per slide and never moves on by itself.
   With data saver, or without WebGL, the slides still work over the plain ink background.

   The shader is ThreeUI's Liquid Form (Community release, npm @designcodeio/threeui 1.2.0), changed here to sit on the
   section's colour (u_bg), off centre (u_offset), tinted per slide (u_tint), with fewer ray steps. Its licence:

   MIT License

   Copyright (c) 2026 Meng To

   Permission is hereby granted, free of charge, to any person obtaining a copy
   of this software and associated documentation files (the "Software"), to deal
   in the Software without restriction, including without limitation the rights
   to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
   copies of the Software, and to permit persons to whom the Software is
   furnished to do so, subject to the following conditions:

   The above copyright notice and this permission notice shall be included in all
   copies or substantial portions of the Software.

   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
   IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
   FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
   AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
   LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
   OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
   SOFTWARE.

   The simplex noise inside the shader is Ashima Arts' and Stefan Gustavson's webgl-noise, also MIT. */
(() => {
  const root = document.querySelector('.lf');
  if (!root) return;
  const track = root.querySelector('.lf-track');
  const slides = [...root.querySelectorAll('.lf-slide')];
  const dotsBox = root.querySelector('.lf-dots');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Each slide's look: speed of the clock, how far the surface swells, the size of its ripples, metal, and tint.
  const LOOKS = {
    liquid: { speed: 1, morph: 1, noise: 1, metal: 1, tint: [1, 1, 1] },
    gel: { speed: .45, morph: .7, noise: .55, metal: .9, tint: [1.12, .86, .9] },
    powder: { speed: .25, morph: .55, noise: 2.6, metal: .75, tint: [1.1, .95, .78] }
  };
  const looks = slides.map(s => LOOKS[s.dataset.look] || LOOKS.liquid);

  // Dots, named after each slide's heading.
  const dots = slides.map((slide, i) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.setAttribute('aria-label', slide.querySelector('h3').textContent);
    dot.addEventListener('click', () => { go(i); hold(); });
    dotsBox.append(dot);
    return dot;
  });
  let pos = 0, current = -1;
  const width = () => Math.max(1, track.clientWidth);
  const go = i => track.scrollTo({ left: i * width(), behavior: reduce.matches ? 'auto' : 'smooth' });
  const read = () => {
    pos = Math.min(slides.length - 1, Math.max(0, track.scrollLeft / width()));
    const i = Math.round(pos);
    if (i !== current) {
      current = i;
      dots.forEach((dot, k) => dot.setAttribute('aria-current', k === i ? 'true' : 'false'));
      slides.forEach((slide, k) => slide.classList.toggle('is-on', k === i));
    }
  };
  track.addEventListener('scroll', () => { read(); wake(); }, { passive: true });
  // Dragging with the mouse: the strip follows the pointer, then settles on the next chapter if dragged more than
  // an eighth of the way, or back on the one it started from. Touch screens swipe natively.
  let drag = null;
  track.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    drag = { x: e.clientX, left: track.scrollLeft, moved: false };
  });
  window.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 5) return;
    if (!drag.moved) { drag.moved = true; track.classList.add('is-dragging'); }
    track.scrollLeft = drag.left - dx;
  });
  const endDrag = e => {
    if (!drag) return;
    const { x, left, moved } = drag, dx = e.clientX - x, from = Math.round(left / width());
    drag = null;
    track.classList.remove('is-dragging');
    if (!moved) return;
    go(Math.abs(dx) > width() / 8 ? from - Math.sign(dx) : from); hold();
  };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
  read();

  // Moving on by itself.
  let visible = false, pointed = false, focused = false, heldUntil = 0;
  const hold = () => { heldUntil = performance.now() + 9000; };
  ['pointerdown', 'wheel', 'touchstart', 'keydown'].forEach(type => track.addEventListener(type, hold, { passive: true }));
  root.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') pointed = true; });
  root.addEventListener('pointerleave', () => { pointed = false; });
  root.addEventListener('focusin', () => { focused = true; });
  root.addEventListener('focusout', () => { focused = false; });
  setInterval(() => {
    if (!visible || pointed || focused || reduce.matches || document.hidden || performance.now() < heldUntil) return;
    go((current + 1) % slides.length);
  }, 6000);

  let wake = () => {};
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); }).observe(root);

  // The shape.
  const canvas = root.querySelector('.lf-canvas');
  if (!canvas || navigator.connection?.saveData) return;
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return;
  const VERTEX = 'attribute vec2 a_pos;\nvoid main(){ gl_Position = vec4(a_pos, 0.0, 1.0); }';
  const FRAGMENT = `
precision highp float;
uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_mouse;
uniform float u_morph;
uniform float u_noise_scale;
uniform float u_mouse_amount;
uniform float u_metal;
uniform float u_camera;
uniform vec3 u_bg;
uniform vec2 u_offset;
uniform vec3 u_tint;

#define MAX_STEPS 56
#define MAX_DIST 20.0
#define SURF_DIST 0.002

vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);
  const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));
  vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);
  vec3 l=1.0-g;
  vec3 i1=min(g.xyz,l.zxy);
  vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;
  vec3 x2=x0-i2+C.yyy;
  vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;
  vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);
  vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;
  vec4 y=y_*ns.x+ns.yyyy;
  vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);
  vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;
  vec4 s1=floor(b1)*2.0+1.0;
  vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
  vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);
  vec3 p1=vec3(a0.zw,h.y);
  vec3 p2=vec3(a1.xy,h.z);
  vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
  m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}

float map(vec3 p, float t) {
  float radius = 1.8;
  float morph = snoise(p * (0.8 * u_noise_scale) + t * 0.1) * 0.2;
  morph += snoise(p * (1.5 * u_noise_scale) - t * 0.05 + 10.0) * 0.08;
  morph += snoise(p * (3.0 * u_noise_scale) + t * 0.02) * 0.02;
  return length(p) - radius + morph * u_morph;
}

vec3 calcNormal(vec3 p, float t) {
  vec2 e = vec2(0.002, 0.0);
  return normalize(vec3(
    map(p+e.xyy, t) - map(p-e.xyy, t),
    map(p+e.yxy, t) - map(p-e.yxy, t),
    map(p+e.yyx, t) - map(p-e.yyx, t)
  ));
}

vec3 envLighting(vec3 rd, vec2 mouse) {
  vec3 col = vec3(0.03, 0.03, 0.03);
  vec3 keyDir = normalize(vec3(0.5 + mouse.x, 1.0 + mouse.y * 0.5, 1.2));
  float key = pow(max(dot(rd, keyDir), 0.0), 12.0);
  col += vec3(0.95, 0.93, 0.9) * key * 1.5;
  vec3 rimDir = normalize(vec3(-0.8, -0.2, -1.0));
  float rim = pow(max(dot(rd, rimDir), 0.0), 6.0);
  col += vec3(0.4, 0.42, 0.45) * rim * 0.8;
  vec3 fillDir = normalize(vec3(-1.0, 0.5, 0.5));
  float fill = pow(max(dot(rd, fillDir), 0.0), 3.0);
  col += vec3(0.2, 0.2, 0.2) * fill * 0.6;
  float panel = exp(-pow((rd.y - 0.2) * 4.0, 2.0)) * smoothstep(-0.5, 0.5, rd.z);
  col += vec3(0.15) * panel;
  return col;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - u_res * 0.5) / min(u_res.x, u_res.y) - u_offset;
  float t = u_time * 0.8;
  vec2 m = u_mouse * u_mouse_amount;
  vec3 ro = vec3(0.0, 0.0, u_camera);
  vec3 lookAt = vec3(m.x, m.y, 0.0);
  vec3 fwd = normalize(lookAt - ro);
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));
  vec3 up = cross(fwd, right);
  vec3 rd = normalize(fwd + uv.x * right + uv.y * up);
  vec3 bgCol = mix(vec3(0.02), vec3(0.05), length(uv) * 0.5);
  vec3 col = bgCol;
  float hit = 0.0;
  float d = 0.0;
  for(int i=0; i<MAX_STEPS; i++) {
    vec3 p = ro + rd * d;
    float ds = map(p, t);
    d += ds;
    if(d > MAX_DIST || abs(ds) < SURF_DIST) break;
  }
  if(d < MAX_DIST) {
    hit = 1.0;
    vec3 p = ro + rd * d;
    vec3 n = calcNormal(p, t);
    vec3 ref = reflect(rd, n);
    float fresnel = pow(1.0 - max(dot(n, -rd), 0.0), 4.0);
    fresnel = mix(0.4, 1.0, fresnel);
    vec3 env = envLighting(ref, u_mouse);
    col = env * fresnel * 1.8 * u_metal * u_tint;
    vec3 lightPos = normalize(vec3(0.5 + u_mouse.x, 1.0, 1.0));
    float spec = pow(max(dot(ref, lightPos), 0.0), 60.0);
    col += vec3(1.0) * spec * 2.0 * u_metal;
    float disp = map(p, t) - (length(p) - 1.8);
    col *= mix(0.7, 1.0, smoothstep(-0.1, 0.1, disp));
  }
  float bloom = exp(-length(uv) * 2.5);
  col += vec3(0.02, 0.02, 0.02) * bloom;
  col = col / (col + 0.5);
  col = pow(col, vec3(1.0/2.2));
  gl_FragColor = vec4(mix(u_bg, col, hit), 1.0);
}
`;
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
  };
  const vs = compile(gl.VERTEX_SHADER, VERTEX), fs = compile(gl.FRAGMENT_SHADER, FRAGMENT);
  if (!vs || !fs) return;
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(program, 'a_pos');
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  const u = name => gl.getUniformLocation(program, name);
  const U = { res: u('u_res'), time: u('u_time'), mouse: u('u_mouse'), morph: u('u_morph'), noise: u('u_noise_scale'),
    mouseAmount: u('u_mouse_amount'), metal: u('u_metal'), camera: u('u_camera'), bg: u('u_bg'), offset: u('u_offset'), tint: u('u_tint') };
  const bg = getComputedStyle(root).backgroundColor.match(/\d+/g).slice(0, 3).map(n => n / 255);
  gl.uniform3f(U.bg, bg[0], bg[1], bg[2]);
  gl.uniform1f(U.mouseAmount, .15);
  gl.uniform1f(U.camera, 6);

  const MAX_PIXELS = 500000, FRAME_MS = 1000 / 30;
  const wide = window.matchMedia('(min-width: 821px) and (orientation: landscape)'); // shape on the right; else above the copy
  const resize = () => {
    const box = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = Math.min(dpr, Math.sqrt(MAX_PIXELS / Math.max(1, box.width * box.height)));
    canvas.width = Math.max(1, Math.round(box.width * scale));
    canvas.height = Math.max(1, Math.round(box.height * scale));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.res, canvas.width, canvas.height);
  };

  // The look follows the strip's position, eased, so a swipe or a slide change morphs the shape rather than cutting.
  const mix = (a, b, t) => a + (b - a) * t;
  const target = () => {
    const i = Math.floor(pos), j = Math.min(looks.length - 1, i + 1), t = pos - i, a = looks[i], b = looks[j];
    return { speed: mix(a.speed, b.speed, t), morph: mix(a.morph, b.morph, t), noise: mix(a.noise, b.noise, t),
      metal: mix(a.metal, b.metal, t), tint: a.tint.map((v, k) => mix(v, b.tint[k], t)) };
  };
  let look = target(), clock = 0, last = 0, drawn = 0, frame = 0, mx = 0, my = 0, ax = 0, ay = 0;
  const draw = now => {
    frame = 0;
    const still = reduce.matches;
    if (!still && now - drawn < FRAME_MS - 2) { frame = requestAnimationFrame(draw); return; }
    const dt = Math.min(.1, (now - (last || now)) / 1000);
    last = now; drawn = now;
    const goal = target(), k = still ? 1 : 1 - Math.exp(-dt * 3);
    look = { speed: mix(look.speed, goal.speed, k), morph: mix(look.morph, goal.morph, k), noise: mix(look.noise, goal.noise, k),
      metal: mix(look.metal, goal.metal, k), tint: look.tint.map((v, n) => mix(v, goal.tint[n], k)) };
    clock += still ? 0 : dt * look.speed;
    ax += (mx - ax) * .08; ay += (my - ay) * .08;
    gl.uniform1f(U.time, still ? 3 : clock);
    gl.uniform2f(U.mouse, still ? 0 : ax, still ? 0 : ay);
    gl.uniform1f(U.morph, look.morph);
    gl.uniform1f(U.noise, look.noise);
    gl.uniform1f(U.metal, look.metal);
    gl.uniform3f(U.tint, look.tint[0], look.tint[1], look.tint[2]);
    gl.uniform2f(U.offset, wide.matches ? .42 : 0, wide.matches ? .02 : .2);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (visible && !document.hidden && (!still || Math.abs(goal.morph - look.morph) > .001)) frame = requestAnimationFrame(draw);
    else last = 0;
  };
  wake = () => { if (!frame && visible && !document.hidden) frame = requestAnimationFrame(draw); };
  new ResizeObserver(() => { resize(); last = 0; wake(); }).observe(canvas);
  document.addEventListener('visibilitychange', wake);
  reduce.addEventListener('change', wake);
  root.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const box = root.getBoundingClientRect();
    mx = (e.clientX - box.left) / box.width * 2 - 1;
    my = 1 - (e.clientY - box.top) / box.height * 2;
  }, { passive: true });
  root.classList.add('is-live');
  wake();
})();
