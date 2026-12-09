/* Ouvre-moi — animation 3D d'ouverture : poussière d'étoiles → cœur qui bat → galaxie → plongée. */
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js";
/* couleurs telles quelles (sinon le fond WebGL sort plus sombre que le reste de la page) */
THREE.ColorManagement.enabled = false;

const VERT = `
attribute vec3 aStart; attribute vec3 aHeart; attribute vec3 aGal; attribute vec4 aRnd; attribute vec3 aC1; attribute vec3 aC2;
uniform float uT, uM1, uM2, uBeat, uPR, uAlpha, uSpin, uScale;
varying vec3 vC; varying float vA;
float ease(float x){ return x < .5 ? 4.*x*x*x : 1. - pow(-2.*x + 2., 3.) / 2.; }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
void main(){
  float m1 = ease(clamp(uM1 * 1.4 - aRnd.z * .4, 0., 1.));
  float m2 = ease(clamp(uM2 * 1.4 - aRnd.z * .4, 0., 1.));
  vec3 s = aStart; s.xz = rot(uT * .06 + aRnd.y) * s.xz;
  s += .7 * vec3(sin(uT * .7 + aRnd.y * 6.), cos(uT * .5 + aRnd.y * 4.), sin(uT * .6 + aRnd.y * 5.));
  vec3 h = aHeart * (1. + uBeat * .13);
  h += .06 * vec3(sin(uT * 2. + aRnd.y * 9.), cos(uT * 1.7 + aRnd.y * 7.), sin(uT * 1.3 + aRnd.y * 3.));
  vec3 g = aGal; float r = length(g.xz); g.xz = rot(uSpin * (1.8 / (.5 + r * .18))) * g.xz;
  vec3 p = mix(mix(s, h, m1), g, m2);
  float ex = sin(m2 * 3.14159);
  p += normalize(aHeart + vec3(.001)) * ex * (2. + 4. * aRnd.x);
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  float sz = mix(.55, 1.7, aRnd.x * aRnd.x) * (1. + uBeat * .7 * m1 * (1. - m2));
  gl_PointSize = sz * uPR * uScale / max(.5, -mv.z);
  vC = mix(aC1, aC2, m1 * (1. - m2)) * (1. + uBeat * .9 * m1 * (1. - m2));
  vA = uAlpha * (.55 + .45 * sin(uT * 2.5 + aRnd.y * 30.));
}`;
const FRAG = `
varying vec3 vC; varying float vA;
void main(){
  vec2 c = gl_PointCoord - .5; float d = length(c);
  float a = smoothstep(.5, 0., d); a *= a;
  float core = smoothstep(.12, 0., d);
  gl_FragColor = vec4(vC * (a + core * .9) * vA * .9, 1.);
}`;

/* cœur 3D (surface de Taubin) : z vertical */
const F = (x, y, z) => { const a = x * x + 2.25 * y * y + z * z - 1; return a * a * a - x * x * z * z * z - .045 * y * y * z * z * z; };
function heartPoint(rand) {
  if (rand() < .88) {
    /* sur la surface : on part du centre et on cherche le bord */
    let u = rand() * 2 - 1, th = rand() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    const dx = s * Math.cos(th), dy = s * Math.sin(th) * .7, dz = u;
    let lo = 0, hi = 2;
    for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (F(dx * m, dy * m, dz * m + .1) <= 0) lo = m; else hi = m; }
    const k = lo * (1 - rand() * .035);
    return [dx * k, dy * k, dz * k + .1];
  }
  for (;;) { const x = rand() * 2.4 - 1.2, y = rand() * 1.6 - .8, z = rand() * 2.4 - 1.1; if (F(x, y, z) <= 0) return [x, y, z]; }
}
const gauss = rand => { let u = 0; for (let i = 0; i < 3; i++) u += rand(); return u / 3 * 2 - 1; };
const C = h => new THREE.Color(h);

export function createWorld(canvas) {
  const small = Math.min(innerWidth, innerHeight) < 700;
  const N = small ? 9000 : 14000;
  const renderer = new THREE.WebGLRenderer({canvas, antialias: false, alpha: false, powerPreference: "high-performance"});
  renderer.setClearColor(0x25091a, 1);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const PR = Math.min(devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(PR);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(50, 1, .1, 300);
  const resize = () => { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  resize(); addEventListener("resize", resize);

  let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const S = small ? 3.9 : 4.6, A = {aStart: [], aHeart: [], aGal: [], aRnd: [], aC1: [], aC2: []};
  const dust = [C("#e2c07f"), C("#f6b8c4"), C("#ffffff"), C("#c97a8a")];
  const hearts = [C("#ff3d6e"), C("#ff6f91"), C("#ffd2dc"), C("#e2c07f"), C("#ff2450")];
  for (let i = 0; i < N; i++) {
    let u = rand() * 2 - 1, th = rand() * 6.2832, rr = 8 + Math.pow(rand(), .5) * 18, s = Math.sqrt(1 - u * u);
    A.aStart.push(s * Math.cos(th) * rr, u * rr * .7, s * Math.sin(th) * rr);
    const [hx, hy, hz] = heartPoint(rand); A.aHeart.push(hx * S, hz * S, hy * S);
    const arm = i % 3, r = .3 + Math.pow(rand(), .75) * 14, ang = arm * 2.0944 + r * .55 + gauss(rand) * .45 * (1 + r * .04);
    A.aGal.push(Math.cos(ang) * r, gauss(rand) * .5 * (1 - r / 16), Math.sin(ang) * r);
    A.aRnd.push(rand(), rand(), rand(), rand());
    const gc = r < 2.2 ? C("#fff3d6") : r < 6 ? C("#ffb0c4").lerp(C("#e2c07f"), rand() * .5) : C("#ff5a85").lerp(C("#7b2d8e"), Math.min(1, (r - 6) / 8));
    const c1 = dust[i % dust.length].clone().multiplyScalar(.75).lerp(gc, .55); A.aC1.push(c1.r, c1.g, c1.b);
    const c2 = hearts[i % hearts.length]; A.aC2.push(c2.r, c2.g, c2.b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(A.aHeart, 3));
  for (const [k, n] of [["aStart", 3], ["aHeart", 3], ["aGal", 3], ["aRnd", 4], ["aC1", 3], ["aC2", 3]]) geo.setAttribute(k, new THREE.Float32BufferAttribute(A[k], n));
  const U = {uT: {value: 0}, uM1: {value: 0}, uM2: {value: 0}, uBeat: {value: 0}, uPR: {value: PR}, uAlpha: {value: 0}, uSpin: {value: 0}, uScale: {value: small ? 95 : 90}};
  const mat = new THREE.ShaderMaterial({vertexShader: VERT, fragmentShader: FRAG, uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending});
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);
  const sg = new THREE.BufferGeometry(), sp = [];
  for (let i = 0; i < 1400; i++) { let u = rand() * 2 - 1, th = rand() * 6.2832, rr = 60 + rand() * 40, s = Math.sqrt(1 - u * u); sp.push(s * Math.cos(th) * rr, u * rr, s * Math.sin(th) * rr); }
  sg.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({color: 0xffe9ee, size: small ? .35 : .3, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending}));
  scene.add(stars);

  const ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const seg = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
  const lerp = (a, b, k) => a + (b - a) * k;
  /* état courant (lissé) */
  const st = {m1: 0, m2: 0, alpha: 0, star: 0, cx: 0, cy: 0, cz: 40, ly: 0, roll: 0, rot: 0};
  let mode = "dust", tt = 0, pt = 0, spin = 0, last = performance.now(), acc = 0, play = null;
  const beatAt = [4.0, 4.42, 5.3, 5.72];

  function ambient(dt) {
    const k = 1 - Math.exp(-dt * 1.6);
    const g = mode === "galaxy";
    const tgt = g ? {m1: 1, m2: 1, alpha: .5, star: .7, cx: 0, cy: 10, cz: 12, ly: 0, roll: .25}
                  : {m1: 0, m2: 0, alpha: .62, star: .8, cx: Math.sin(tt * .1) * 2, cy: Math.sin(tt * .07) * 1.5, cz: 34, ly: 0, roll: 0};
    for (const key in tgt) st[key] = lerp(st[key], tgt[key], k);
    spin += dt * (g ? .1 : 0);
    st.rot += dt * (g ? 0 : .03);
    U.uBeat.value = 0;
  }
  function timeline(dt) {
    pt += dt; const t = pt, o = play;
    const fire = (name, at, fn) => { if (!o.fired.has(name) && t >= at) { o.fired.add(name); fn && fn(); } };
    st.alpha = .62 + (1 - .62) * ease(seg(t, 0, 1.2));
    st.star = .8;
    st.m1 = seg(t, 1.6, 3.6); st.m2 = seg(t, 6.1, 8.0);
    let b = 0; for (const bt of beatAt) { const x = t - bt; if (x > 0 && x < .45) b = Math.max(b, Math.exp(-x * 9) * (1 - Math.exp(-x * 60))); }
    U.uBeat.value = b * (1 - seg(t, 6.1, 6.6));
    beatAt.forEach((bt, i) => fire("b" + i, bt, () => o.onBeat && o.onBeat(i)));
    fire("formed", 3.4, o.onFormed); fire("text", 4.6, o.onText); fire("burst", 6.1, o.onBurst); fire("dive", 8.1, o.onDive);
    st.rot += dt * (.35 + (t > 1.6 && t < 3.6 ? .2 : 0)) * (1 - seg(t, 6.1, 6.8));
    if (t > 6.1) spin += dt * (1.4 - Math.min(1, (t - 6.1) / 3) * .8);
    const zEnd = cam.aspect < .8 ? 27 : 19, k0 = 1 - Math.exp(-dt * 2.5);
    const zIn = zEnd + (34 - zEnd) * (1 - ease(seg(t, 0, 3.6)));
    const lift = ease(seg(t, 6.2, 8.1)), dive = ease(seg(t, 8.1, 9.2));
    st.cx = lerp(st.cx, Math.sin(t * .3) * .6 * (1 - lift), k0);
    st.cy = lerp(st.cy, 0, k0) * (1 - lift) + (11 * lift - 10.5 * dive) * lift;
    st.cz = (zIn * (1 - lift) + 9 * lift) * (1 - dive) + .6 * dive;
    st.ly = -(cam.aspect < .8 ? 2.4 : 1.1) * (1 - lift) * ease(seg(t, .5, 3));
    st.roll = lift * .25 + dive * .8;
    if (t >= 9.2 || (o.shouldSkip && o.shouldSkip())) { const r = o.resolve; play = null; mode = "galaxy"; if (o.shouldSkip && o.shouldSkip()) snapGalaxy(); r(); }
  }
  function snapGalaxy() { Object.assign(st, {m1: 1, m2: 1, alpha: .5, star: .7, cx: 0, cy: 10, cz: 12, ly: 0, roll: .25}); }
  let raf = 0, alive = true;
  const frame = now => {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const dtRaw = Math.min(.05, (now - last) / 1000); last = now;
    if (document.hidden) return;
    /* hors animation : 30 images/s suffisent */
    acc += dtRaw; if (!play && acc < 1 / 31) return;
    const dt = play ? dtRaw : acc; acc = 0;
    tt += dt;
    if (play) timeline(dt); else ambient(dt);
    U.uT.value = tt; U.uM1.value = st.m1; U.uM2.value = st.m2; U.uAlpha.value = st.alpha; U.uSpin.value = spin;
    stars.material.opacity = st.star; stars.rotation.y = tt * .02;
    pts.rotation.y = st.rot;
    cam.position.set(st.cx, st.cy, st.cz); cam.lookAt(0, st.ly, 0); cam.rotation.z += st.roll;
    renderer.render(scene, cam);
  };
  raf = requestAnimationFrame(frame);
  return {
    play(opt = {}) { return new Promise(resolve => { pt = 0; mode = "play"; play = Object.assign({fired: new Set(), resolve}, opt); }); },
    toGalaxy(instant) { play = null; mode = "galaxy"; if (instant) snapGalaxy(); },
    stop() { alive = false; cancelAnimationFrame(raf); }
  };
}
