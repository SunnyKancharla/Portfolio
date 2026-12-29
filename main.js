// Page behaviour, plus small fish that swim across the whole screen, follow the cursor and scatter on clicks. No libraries.
(() => {
'use strict';
const $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)];
const root = document.documentElement, calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

/* ---------- Scroll prompt and sections ---------- */
const parts = $$('[data-shape]').map(el => ({el, anchor: el.querySelector('[data-anchor]'), say: el.querySelector('.say'), shape: el.dataset.shape, next: el.dataset.next, hex: el.dataset.color}));
const next = $('#next'), label = next.querySelector('span');
let here = -1, changed = () => {};
function place() {
  const vh = innerHeight; let now = 0;
  parts.forEach((p, i) => { if (p.el.getBoundingClientRect().top < vh * .55) now = i; });
  for (const p of parts) if (p.el.tagName === 'ARTICLE') {
    const r = p.anchor.getBoundingClientRect(), off = clamp((r.top + r.height / 2 - vh / 2) / vh, -1, 1);
    p.el.style.setProperty('--p', calm.matches ? 0 : off.toFixed(3));
  }
  if (now === here) return;
  here = now; const p = parts[here];
  root.style.setProperty('--now', p.hex); next.hidden = !p.next;
  if (p.next) { label.textContent = p.next; next.href = '#' + parts[here + 1].el.id; next.style.setProperty('--c', parts[here + 1].el.tagName === 'ARTICLE' ? parts[here + 1].hex : '#ffc400'); }
  changed();
}
addEventListener('scroll', place, {passive: true}); addEventListener('resize', place); place();

/* ---------- Viewer for screenshots and videos ---------- */
const view = $('#view'), stage = $('#stage');
let list = [], at = 0;
function show(i) {
  at = (i + list.length) % list.length;
  const a = list[at], video = 'video' in a.dataset;
  stage.querySelector('video')?.pause();
  const m = document.createElement(video ? 'video' : 'img');
  if (video) m.controls = m.playsInline = m.autoplay = true; else m.alt = a.dataset.cap;
  m.src = a.getAttribute('href'); stage.replaceChildren(m);
  $('#cap').textContent = list.length > 1 ? `${a.dataset.cap} (${at + 1} of ${list.length})` : a.dataset.cap;
}
function open(g, i) {
  list = $$(`[data-g="${g}"]`);
  $('#vt').textContent = list[0].closest('article').querySelector('h2').textContent;
  $('#prev').hidden = $('#after').hidden = list.length < 2;
  show(i); view.showModal(); view.append(aim, dot); // an open dialog covers everything else, so the cursor moves into it
}
document.addEventListener('click', e => {
  const a = e.target.closest('a[data-g]'), b = e.target.closest('[data-open]');
  if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); open(a.dataset.g, $$(`[data-g="${a.dataset.g}"]`).indexOf(a)); }
  else if (b) open(b.dataset.open, 0);
});
$('#prev').onclick = () => show(at - 1);
$('#after').onclick = () => show(at + 1);
$('#close').onclick = () => view.close();
view.addEventListener('close', () => { if (!view.open) { stage.replaceChildren(); document.body.append(aim, dot); } });
view.addEventListener('keydown', e => {
  if (e.target.tagName === 'VIDEO' || list.length < 2) return;
  if (e.key === 'ArrowLeft') show(at - 1); if (e.key === 'ArrowRight') show(at + 1);
});
$('#copy').onclick = async e => {
  const mail = $('.mail');
  try { await navigator.clipboard.writeText(mail.textContent); e.target.textContent = 'Email copied'; }
  catch { getSelection().selectAllChildren(mail); e.target.textContent = 'Email selected'; }
  setTimeout(() => e.target.textContent = 'Copy email', 2500);
};

/* ---------- Cursor ---------- */
const aim = $('#aim'), dot = $('#dot');
let px = innerWidth * .7, py = innerHeight * .4, held = 0, seen = false, aimRaf = 0;
const box = {x: px, y: py, w: 46, h: 46};
function drawAim() {
  aimRaf = 0;
  const el = document.elementFromPoint(px, py), hit = el && el.closest('a,button');
  root.classList.toggle('away', !!el && el.tagName === 'VIDEO');
  let g = {x: px, y: py, w: held ? 26 : 46, h: held ? 26 : 46};
  if (hit) { const r = hit.getBoundingClientRect(), q = held ? 2 : 9; g = {x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width + q * 2, h: r.height + q * 2}; }
  let far = 0; for (const k in g) { const d = g[k] - box[k]; far = Math.max(far, Math.abs(d)); box[k] += d * (calm.matches ? 1 : hit ? .24 : .34); }
  aim.style.width = box.w + 'px'; aim.style.height = box.h + 'px'; aim.style.transform = `translate(${box.x - box.w / 2}px,${box.y - box.h / 2}px)`;
  if (far > .2) wakeAim();
}
const wakeAim = () => { aimRaf ||= requestAnimationFrame(drawAim); };
addEventListener('pointermove', e => {
  px = e.clientX; py = e.clientY; seen = true;
  if (e.pointerType !== 'mouse') return;
  if (!root.classList.contains('aim')) { box.x = px; box.y = py; root.classList.add('aim'); }
  dot.style.transform = `translate(${px}px,${py}px)`; wakeAim();
}, {passive: true});
root.addEventListener('pointerleave', () => root.classList.add('away'));
root.addEventListener('pointerenter', () => { root.classList.remove('away'); wakeAim(); });
addEventListener('scroll', wakeAim, {passive: true});

/* ---------- Fish ---------- */
const cv = $('#fish'), pauseBtn = $('#pause');
const gl = cv.getContext('webgl2', {antialias: false, alpha: false, powerPreference: 'high-performance'});
if (!gl) { pauseBtn.hidden = true; return; }
const N = innerWidth < 960 ? 756 : 1512, TAU = Math.PI * 2;
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const GAMES = parts.filter(p => p.el.tagName === 'ARTICLE').map(p => rgb(p.hex)), WHITE = [.93, .94, 1];
const A = new Float32Array(N), Q = new Float32Array(N), C = new Float32Array(N), big = new Float32Array(N), pull = new Float32Array(N);
const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), tint = new Float32Array(N * 3), lit = new Float32Array(N), phase = new Float32Array(N), face = new Float32Array(N * 2), wag = new Float32Array(N), thin = new Float32Array(N).fill(1);
for (let i = 0; i < N; i++) {
  A[i] = Math.random(); Q[i] = Math.random(); C[i] = Math.random(); pull[i] = 1.7 + Math.random() * 2.6;
  big[i] = .055 + Math.random() ** 2 * .055 + (i % 61 === 13 ? .05 : 0); // half a fish, in units of 100 px
  wag[i] = Math.random() * TAU; face[i * 2] = 1;
  const a = Math.random() * TAU, b = Math.random() * 14; // everything bursts out of one point at the start
  vel[i * 3] = Math.cos(a) * b; vel[i * 3 + 1] = Math.sin(a) * b; vel[i * 3 + 2] = (Math.random() - .5) * 12;
}

/* Where each fish wants to be. X and Y are half the screen, R the longer of the two, off a sideways shift
   that keeps the centre clear of the text on wide screens. One fish in five just wanders.
   Schools that cross the screen return how far along they are, from 0 to 1. */
const o = [0, 0, 0], put = (x, y, z) => { o[0] = x; o[1] = y; o[2] = z; };
const shapes = {
  galaxy(i, t, X, Y, R, off) { // a whirlpool with four streams, one for each game
    const r = .1 + A[i] ** .75 * 1.2, a = (i % 4) / 4 * TAU + r * 3.3 - t * .26 + (Q[i] - .5) * .8, x = Math.cos(a) * r * R, z = Math.sin(a) * r * R, y = (C[i] - .5) * .5 * (1.5 - r) * R * .5;
    put(x + off, y * .8 + z * .6, z * .5);
  },
  orbits(i, t, X, Y, R, off) { // rings that swim in opposite directions
    const k = i % 9, r = (.2 + k * .14) * R, a = A[i] * TAU + t * 1.5 / (1 + k * .5) * (k & 1 ? 1 : -1), w = .25 + k * .06;
    put(Math.cos(a) * r + off, Math.sin(a) * r * Math.cos(w) + (Q[i] - .5) * .3, Math.sin(a) * r * Math.sin(w));
  },
  race(i, t, X, Y, R) { // everyone in a hurry
    const f = (A[i] + t * (.13 + Q[i] * .1)) % 1, x = (f * 2 - 1) * X * 1.35;
    put(x, (C[i] * 2 - 1) * Y + Math.sin(x * .55 + t * .5 + C[i] * 2) * Y * .2, (Q[i] - .65) * R * .8); return f;
  },
  rows(i, t, X, Y, R) { // neat rows, every other one the other way
    const k = i % 15, f = (A[i] + t * .06) % 1, x = (k & 1 ? 1 : -1) * (f * 2 - 1) * X * 1.35;
    put(x, (k / 14 * 2 - 1) * Y * 1.05 + Math.sin(x * 1.1 + t) * .1, (C[i] - .75) * R * .4); return f;
  },
  waves(i, t, X, Y, R) { // up and over the hills
    const k = i % 5, f = (A[i] + t * .07) % 1, x = (f * 2 - 1) * X * 1.35;
    put(x, ((k + .5) / 5 * 2 - 1) * Y + Math.sin(x * .8 + k * 1.1 - t * .4) * Y * .26 + (Q[i] - .5) * .7, (C[i] - .65) * R * .6); return f;
  },
  helix(i, t, X, Y, R, off) { // climbing
    const f = (A[i] + t * .045) % 1, a = f * 9 + (i & 1) * Math.PI + t * .35, r = R * .3 + (Q[i] - .5) * .7;
    put(Math.cos(a) * r + off * 1.7, (f * 2 - 1) * Y * 1.35 + (C[i] - .5) * .5, Math.sin(a) * r * .7); return f;
  },
  ball(i, t, X, Y, R, off) { // a tight school turning on itself
    const y = 1 - (i + .5) / N * 2, q = Math.sqrt(1 - y * y), a = i * 2.39996 + t * (.45 + .2 * Math.sin(y * 3)), r = Math.min(X * .95, Y * .9) * (.62 + Q[i] * .42) * (1 + Math.sin(t * 1.1 + y * 4) * .07);
    put(Math.cos(a) * q * r + off * 1.2, y * r + (off ? 0 : Y * .3), Math.sin(a) * q * r * .6);
  },
  drift(i, t, X, Y) { put((A[i] * 2 - 1) * X * 1.2 + Math.sin(t * .4 + Q[i] * TAU) * 2.1, (Q[i] * 2 - 1) * Y * 1.15 + Math.cos(t * .31 + C[i] * TAU) * 1.1, (C[i] - .7) * X * .8); }
};

/* ---------- Drawing ---------- */
const WAVES = 6, FLOATS = 12, data = new Float32Array(N * FLOATS), order = Array.from({length: N}, (_, i) => i);
let fish, sky, quadBuf, inst;
function program(v, f) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, '#version 300 es\nprecision highp float;' + s); gl.compileShader(h); gl.attachShader(p, h); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p) || 'shader');
  const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const a = gl.getActiveUniform(p, i).name; u[a.replace('[0]', '')] = gl.getUniformLocation(p, a); }
  return {p, u};
}
function setup() {
  // Each fish is a flat rectangle. The shape, stripes and tail beat are drawn in the shader.
  fish = program(`layout(location=0)in vec2 q;layout(location=1)in vec4 a;layout(location=2)in vec4 b;layout(location=3)in vec4 e;
uniform vec3 uV;out vec2 v;flat out vec4 c;flat out float fog;flat out float w;
void main(){v=q*vec2(1.6,.95);c=b;w=e.z;vec2 h=e.xy,s=vec2(-h.y,h.x)*(h.x<0.?-1.:1.);float k=uV.z-a.z;
fog=smoothstep(-uV.x*2.4,uV.x*.2,a.z);gl_Position=vec4((a.xy+(h*v.x*e.w+s*v.y)*a.w)*uV.z/uV.xy,0.,k);}`,
  `in vec2 v;flat in vec4 c;flat in float fog;flat in float w;uniform vec4 uT;uniform float uD;out vec4 f;
void main(){float x=v.x,l=clamp((1.-x)*.5,0.,1.2),y=v.y-sin(x*2.4+w)*.24*l*l;
float h=.31*pow(max(1.-x,0.),.55)*pow(max(x+.78,0.),.9),s=(-.5-x)/.72;
float body=max(abs(y)-h,max(x-1.,-.72-x));
float tail=max(max(abs(y)-(.05+max(s,0.)*.42),x+.5),(s-.55)*.75-abs(y)*.9);
float fin=max(max(-y,y-h-.17*(1.-pow((x-.02)/.36,2.))),abs(x-.02)-.36);
float d=min(body,min(tail,fin)),aa=fwidth(v.y)*1.1,cov=smoothstep(aa,-aa*.4,d);
vec3 k=mix(mix(c.rgb,vec3(1.),.62),c.rgb*.78,smoothstep(-h,h*.7,y));
k=mix(c.rgb*.62,k,smoothstep(aa,-aa,body));k*=1.-.35*smoothstep(.055,.02,abs(x-.3-abs(y)*.4))*step(body,0.);
float r=length(vec2(x-.62,y-.05));k=mix(k,vec3(1.),smoothstep(.15,.11,r));k=mix(k,vec3(.02,.02,.05),smoothstep(.095,.06,r));
k+=c.rgb*c.a*.45;vec3 halo=c.rgb*exp(-max(d,0.)*7.)*(.13+c.a*.4)*smoothstep(1.6,1.1,abs(x))*smoothstep(.95,.55,abs(v.y));
// Fade out behind text
vec2 z=max(uT.xy-gl_FragCoord.xy,gl_FragCoord.xy-uT.zw);float t=mix(.14,1.,smoothstep(-10.,70.,max(z.x,z.y)/uD));
f=vec4((k*cov+halo*(1.-cov))*fog*t,cov*fog*t);}`);
  // Background: near black, a breath of colour, and the ring of every click.
  sky = program('layout(location=0)in vec2 q;void main(){gl_Position=vec4(q,0.,1.);}',
  `uniform vec4 uS;uniform vec3 uC,uM;uniform vec4 uW[${WAVES}];uniform vec4 uT;uniform float uD;out vec4 f;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec2 p=(gl_FragCoord.xy/uS.xy*2.-1.)*uS.zw;vec3 c=vec3(.031,.031,.051);
c+=uC*.075*exp(-dot(p-uM.xy,p-uM.xy)*.06)+uC*.05*exp(-dot(p/uS.zw,p/uS.zw)*1.3);
vec2 d=max(uT.xy-gl_FragCoord.xy,gl_FragCoord.xy-uT.zw);float t=mix(.3,1.,smoothstep(-10.,70.,max(d.x,d.y)/uD));
for(int i=0;i<${WAVES};i++){float l=length(p-uW[i].xy)-uW[i].z;c+=uC*uW[i].w*t*(exp(-abs(l)*26.)*.6+exp(-abs(l)*2.6)*.16*step(l,0.));}
f=vec4(c+(h(gl_FragCoord.xy)-.5)/200.,1.);}`);
  quadBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  inst = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  for (const k of [1, 2, 3]) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, FLOATS * 4, (k - 1) * 16); gl.vertexAttribDivisor(k, 1); }
  gl.disable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
}

/* ---------- Movement ---------- */
let clock = 0, paused = false, raf = 0, last = 0, mx = 0, my = 0, gx = 3, gy = 1, lastY = scrollY, quality = 1, slow = 12, count = 0, turned = 0, wash = [...WHITE], waves = [], fresh = true;
const unit = () => [cv.clientWidth / 200, cv.clientHeight / 200];
const world = (x, y) => { const [X, Y] = unit(); return [x / 100 - X, Y - y / 100]; };
const wave = (x, y, power) => { waves.push({x, y, t: 0, power}); if (waves.length > WAVES) waves.shift(); };
changed = () => { turned = clock; fresh = true; if (clock > .5) wave(0, 0, .55); };
// Hold to gather the fish, let go to send them flying. A quick click does both at once.
addEventListener('pointerdown', e => { px = e.clientX; py = e.clientY; seen = true; held = performance.now(); wakeAim(); });
addEventListener('pointerup', e => {
  if (!held) return; const [x, y] = world(e.clientX, e.clientY);
  wave(x, y, 1 + Math.min(.7, (performance.now() - held) / 1500)); held = 0; wakeAim();
});
addEventListener('pointercancel', () => held = 0); addEventListener('dragend', () => held = 0); addEventListener('blur', () => held = 0);

function frame(dt, snap) {
  const d = Math.min(devicePixelRatio || 1, 1.75) * quality, cw = Math.round(cv.clientWidth * d), ch = Math.round(cv.clientHeight * d);
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
  const [X, Y] = unit(), R = Math.max(X, Y), Z = R * 1.9, wide = innerWidth >= 960, off = wide ? X * .36 : 0;
  const part = parts[here], shape = shapes[part.shape], many = part.el.tagName !== 'ARTICLE' && part.shape !== 'helix', top = Z * .3;
  // The fish are curious about the cursor. Without one, they follow a slow wandering point.
  const [cx, cy] = seen ? world(px, py) : [Math.sin(clock * .5) * X * .8, Math.cos(clock * .37) * Y * .7], s = snap ? 1 : Math.min(1, dt * 14);
  gx += (cx - gx) * s; gy += (cy - gy) * s; mx += (gx / X - mx) * s * .3; my += (-gy / Y - my) * s * .3;
  const ya = mx * .16, pa = my * .1, a = Math.cos(ya), b = Math.sin(ya), c = Math.cos(pa), n = Math.sin(pa);
  const carry = (scrollY - lastY) / 100; lastY = scrollY;
  for (const w of waves) w.t += dt; waves = waves.filter(w => w.t < 1.9);
  const base = rgb(part.hex), ease = snap ? 1 : 1 - Math.exp(-dt * 3.5), hold = held ? Math.min(1, (performance.now() - held) / 350) : 0;
  for (let i = 0; i < 3; i++) wash[i] += (base[i] - wash[i]) * ease;
  for (let i = 0; i < N; i++) {
    const j = i * 3, free = i % 5 === 0, at = free ? shapes.drift : shape;
    const f = at(i, clock, X, Y, R, off) || 0, x = o[0] * a + o[2] * b, z1 = o[2] * a - o[0] * b, y = o[1] * c - z1 * n, z = Math.min(z1 * c + o[1] * n, top);
    // Seen from the front: where on the page plane is this fish?
    const k = (Z - pos[j + 2]) / Z, sx = pos[j] / k, sy = pos[j + 1] / k, dist = Math.hypot(sx - gx, sy - gy);
    if (snap || (!fresh && f < phase[i] - .5)) { // crossed the screen: start again on the other side
      pos[j] = x; pos[j + 1] = y; pos[j + 2] = z;
      if (snap) { at(i, clock + .05, X, Y, R, off); vel[j] = (o[0] - x) * 20; vel[j + 1] = (o[1] - y) * 20; vel[j + 2] = 0; }
    }
    else {
      const p = pull[i], pp = p * p, dm = 1.35 * p, near = 1 - dist / 3.4;
      let ax = (x - pos[j]) * pp - vel[j] * dm, ay = (y - pos[j + 1]) * pp - vel[j + 1] * dm, az = (z - pos[j + 2]) * pp - vel[j + 2] * dm;
      if (hold && dist < 9) { const g = hold * 34 / (1 + dist * .35); ax += ((gx - sx) * g - (sy - gy) * g * .8) / (dist + .35); ay += ((gy - sy) * g + (sx - gx) * g * .8) / (dist + .35); az += -pos[j + 2] * 8 * hold; lit[i] = Math.max(lit[i], hold * near * .7); }
      else if (near > 0 && seen) { const ux = (sx - gx) / (dist + .05), uy = (sy - gy) / (dist + .05), g = (1.25 - dist) * 13 * near, s = (i & 1 ? 15 : -15) * near; ax += ux * g - uy * s; ay += uy * g + ux * s; lit[i] = Math.max(lit[i], near * .5); } // swim circles around it
      for (const w of waves) {
        const q = Math.hypot(sx - w.x, sy - w.y) + .01, e = 1 - Math.abs(q - w.t * 13) / 1.1;
        if (e > 0) { const g = e * w.power * 210 * Math.exp(-w.t * 3.4); ax += (sx - w.x) / q * g; ay += (sy - w.y) / q * g; az += g * (A[i] - .3) * 1.3; lit[i] = Math.max(lit[i], e * Math.exp(-w.t * 1.1) * Math.min(1.2, w.power)); }
      }
      vel[j] += ax * dt; vel[j + 1] += ay * dt; vel[j + 2] += az * dt;
      pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt + carry * (.25 + .5 * A[i]); pos[j + 2] = clamp(pos[j + 2] + vel[j + 2] * dt, -R * 2, top);
    }
    phase[i] = f;
    // Point the way it swims, with a glance at the cursor. Faster fish beat their tails faster.
    const m = i * 2, sp = Math.hypot(vel[j], vel[j + 1]), go = Math.min(sp, 2.2) / (sp + .001), look = seen && !snap ? 1 / (1 + dist * .4) / (dist + .3) : 0, hx = vel[j] * go + (gx - sx) * look, hy = vel[j + 1] * go + (gy - sy) * look;
    const turn = snap ? 1 : 1 - Math.exp(-dt * 9), hl = Math.hypot(hx, hy) + .001; let fx = face[m] + (hx / hl - face[m]) * turn, fy = face[m + 1] + (hy / hl - face[m + 1]) * turn; const fl = Math.hypot(fx, fy);
    if (fl > .02) { face[m] = fx / fl; face[m + 1] = fy / fl; }
    wag[i] = (wag[i] + dt * (5 + Math.min(sp, 9) * 2.6)) % TAU; thin[i] += (Math.max(.6, 1 - Math.abs(vel[j + 2]) / (sp + 2) * .5) - thin[i]) * turn;
    lit[i] *= Math.exp(-dt * 2.6);
    // A new colour spreads outwards from the middle of the screen
    if (snap || (clock - turned) * 13 > Math.hypot(sx, sy)) { const h = i % 9 === 4 ? WHITE : many ? GAMES[i % GAMES.length] : base; for (let q = 0; q < 3; q++) tint[j + q] += (h[q] - tint[j + q]) * (snap ? 1 : 1 - Math.exp(-dt * 6)); }
  }
  fresh = false;
  order.sort((p, q) => pos[p * 3 + 2] - pos[q * 3 + 2]);
  for (let k = 0; k < N; k++) {
    const i = order[k], j = i * 3, e = k * FLOATS;
    data[e] = pos[j]; data[e + 1] = pos[j + 1]; data[e + 2] = pos[j + 2]; data[e + 3] = big[i] * (1 + lit[i] * .25) * (wide ? 1 : .9);
    data[e + 4] = tint[j]; data[e + 5] = tint[j + 1]; data[e + 6] = tint[j + 2]; data[e + 7] = lit[i];
    data[e + 8] = face[i * 2]; data[e + 9] = face[i * 2 + 1]; data[e + 10] = wag[i]; data[e + 11] = thin[i];
  }
  // The text block nearest the middle of the screen keeps the fish dim behind it
  let T = null, best = 1e9; for (const p of parts) { const r = p.say.getBoundingClientRect(), q = Math.max(r.top - innerHeight * .5, innerHeight * .5 - r.bottom); if (q < best) { best = q; T = r; } }
  const H = cv.clientHeight, text = [T.left * d, (H - T.bottom) * d, T.right * d, (H - T.top) * d];
  gl.viewport(0, 0, cw, ch); gl.disable(gl.BLEND);
  gl.useProgram(sky.p); gl.uniform4f(sky.u.uS, cw, ch, X, Y); gl.uniform3fv(sky.u.uC, wash); gl.uniform3f(sky.u.uM, gx, gy, 0); gl.uniform4fv(sky.u.uT, text); gl.uniform1f(sky.u.uD, d);
  const W = new Float32Array(WAVES * 4); waves.forEach((w, i) => W.set([w.x, w.y, w.t * 13, w.power * .5 * Math.exp(-w.t * 2.2)], i * 4)); gl.uniform4fv(sky.u.uW, W);
  gl.vertexAttribDivisor(1, 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.enable(gl.BLEND); gl.useProgram(fish.p); gl.uniform3f(fish.u.uV, X, Y, Z); gl.uniform4fv(fish.u.uT, text); gl.uniform1f(fish.u.uD, d);
  gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, N);
  part.el.style.setProperty('--mx', (snap ? 0 : mx).toFixed(3)); part.el.style.setProperty('--my', (snap ? 0 : my).toFixed(3));
}
function tick(now) {
  raf = requestAnimationFrame(tick);
  const ms = now - last; last = now; if (ms <= 0) return;
  // Drop resolution on slower devices so it stays smooth
  if (ms < 200 && ++count > 30) { slow += (ms - slow) * .06; if (slow > 23 && quality > .45) { quality *= .8; slow = 12; count = 0; } }
  const dt = Math.min(ms / 1000, .033); clock += dt; frame(dt, false);
}
const still = () => { clock = clock || 20; frame(0, true); };
function run() {
  cancelAnimationFrame(raf); raf = 0;
  if (paused || calm.matches) still();
  else if (!document.hidden && !view.open) { last = performance.now(); lastY = scrollY; raf = requestAnimationFrame(tick); }
}
addEventListener('scroll', () => { if (!raf && (paused || calm.matches)) requestAnimationFrame(still); }, {passive: true});
addEventListener('resize', () => { if (!raf) requestAnimationFrame(still); });
document.addEventListener('visibilitychange', run); calm.addEventListener('change', () => { pauseBtn.hidden = calm.matches; place(); run(); });
new MutationObserver(run).observe(view, {attributes: true, attributeFilter: ['open']});
pauseBtn.onclick = () => { paused = !paused; pauseBtn.setAttribute('aria-pressed', paused); pauseBtn.title = paused ? 'Resume the animation' : 'Pause the animation'; run(); };
pauseBtn.hidden = calm.matches;
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(raf); raf = 0; });
cv.addEventListener('webglcontextrestored', () => { setup(); run(); });
try { setup(); run(); } catch (e) { console.error(e); pauseBtn.hidden = true; }
})();
