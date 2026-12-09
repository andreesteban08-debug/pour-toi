/* Ouvre-moi — animation 3D d'ouverture : poussière d'étoiles → cœur qui bat → galaxie → plongée. */
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js";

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
  gl_FragColor = vec4(vC * (a + core * .9) * vA * 1.25, 1.);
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

export async function play(canvas, opt = {}) {
  const small = Math.min(innerWidth, innerHeight) < 700;
  const N = small ? 9000 : 14000;
  const renderer = new THREE.WebGLRenderer({canvas, antialias: false, alpha: false, powerPreference: "high-performance"});
  renderer.setClearColor(0x1c0613, 1);
  const PR = Math.min(devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(PR);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(50, 1, .1, 300);
  const resize = () => { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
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
    const dc = dust[i % dust.length].clone().multiplyScalar(.75);
    /* aC1 = couleur poussière puis galaxie : on mélange selon la phase dans le shader via m2 → on stocke la galaxie, la poussière est proche */
    const c1 = dc.lerp(gc, .55); A.aC1.push(c1.r, c1.g, c1.b);
    const c2 = hearts[i % hearts.length]; A.aC2.push(c2.r, c2.g, c2.b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(A.aHeart, 3));
  for (const [k, n] of [["aStart", 3], ["aHeart", 3], ["aGal", 3], ["aRnd", 4], ["aC1", 3], ["aC2", 3]]) geo.setAttribute(k, new THREE.Float32BufferAttribute(A[k], n));
  const U = {uT: {value: 0}, uM1: {value: 0}, uM2: {value: 0}, uBeat: {value: 0}, uPR: {value: PR}, uAlpha: {value: 0}, uSpin: {value: 0}, uScale: {value: small ? 95 : 90}};
  const mat = new THREE.ShaderMaterial({vertexShader: VERT, fragmentShader: FRAG, uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending});
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);

  /* étoiles lointaines */
  const sg = new THREE.BufferGeometry(), sp = [];
  for (let i = 0; i < 1400; i++) { let u = rand() * 2 - 1, th = rand() * 6.2832, rr = 60 + rand() * 40, s = Math.sqrt(1 - u * u); sp.push(s * Math.cos(th) * rr, u * rr, s * Math.sin(th) * rr); }
  sg.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({color: 0xffe9ee, size: small ? .35 : .3, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending}));
  scene.add(stars);

  const ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const seg = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
  const beatAt = [4.0, 4.42, 5.3, 5.72];
  let fired = new Set(), t0 = performance.now(), last = t0, raf = 0;
  const T_END = 9.2;
  const on = (name, at, fn) => { if (!fired.has(name) && tt >= at) { fired.add(name); fn && fn(); } };
  let tt = 0;
  return new Promise(resolve => {
    const done = () => { cancelAnimationFrame(raf); removeEventListener("resize", resize); setTimeout(() => { geo.dispose(); mat.dispose(); sg.dispose(); renderer.dispose(); }, 600); resolve(); };
    const frame = now => {
      const dt = Math.min(.05, (now - last) / 1000); last = now; tt += dt;
      if (opt.shouldSkip && opt.shouldSkip()) return done();
      U.uT.value = tt;
      U.uAlpha.value = ease(seg(tt, 0, 1.4)) * (1 - seg(tt, 8.6, 9.2));
      stars.material.opacity = .8 * ease(seg(tt, 0, 2)) * (1 - seg(tt, 8.4, 9));
      U.uM1.value = seg(tt, 1.6, 3.6);
      U.uM2.value = seg(tt, 6.1, 8.0);
      /* battements */
      let b = 0; for (const bt of beatAt) { const x = tt - bt; if (x > 0 && x < .45) b = Math.max(b, Math.exp(-x * 9) * (1 - Math.exp(-x * 60))); }
      U.uBeat.value = b * (1 - seg(tt, 6.1, 6.6));
      beatAt.forEach((bt, i) => on("b" + i, bt, () => opt.onBeat && opt.onBeat(i)));
      on("formed", 3.4, opt.onFormed);
      on("text", 4.6, opt.onText);
      on("burst", 6.1, opt.onBurst);
      on("dive", 8.1, opt.onDive);
      /* rotation et galaxie */
      const rotY = tt * .35 + ease(seg(tt, 1.6, 3.6)) * .4;
      pts.rotation.y = rotY * (1 - seg(tt, 6.1, 6.8)) + (1 - (1 - seg(tt, 6.1, 6.8))) * rotY;
      U.uSpin.value = Math.max(0, tt - 6.1) * (1.4 - Math.min(1, (tt - 6.1) / 3) * .8);
      stars.rotation.y = tt * .02;
      /* caméra */
      const zEnd = cam.aspect < .8 ? 27 : 19, zIn = zEnd + 16 - 16 * ease(seg(tt, 0, 3.6));
      const lift = ease(seg(tt, 6.2, 8.1));
      const dive = ease(seg(tt, 8.1, 9.2));
      const z = zIn * (1 - lift) + 9 * lift;
      cam.position.set(Math.sin(tt * .3) * .6 * (1 - lift), 11 * lift - 10.5 * dive, z * (1 - dive) + .6 * dive);
      cam.lookAt(0, -(cam.aspect < .8 ? 2.4 : 1.1) * (1 - lift), 0);
      cam.rotation.z += lift * .25 + dive * .8;
      renderer.render(scene, cam);
      if (tt >= T_END) return done();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  });
}
