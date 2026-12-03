/* STOCKSHOCK visual core shared by the command centre: electric sound, spark particles,
   the GLSL background and the Earth (Natural Earth dot-matrix, day/night, clouds, halo, ring, satellites, arcs, Radar shards). */

/* ---------------------------------------------------------------- procedural electric sound */
export function electricSound() {
  const s = {
    ctx: null, out: null, nb: null, humG: null, woke: false,
    on() { try { return localStorage.getItem("ss_sound") !== "0"; } catch (e) { return true; } },
    ac() {
      if (!this.on() || !this.woke) return null;   // browsers only allow audio after a click or key press
      if (!this.ctx) {
        const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
        const c = (this.ctx = new C()), comp = c.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 6;
        this.out = c.createGain(); this.out.gain.value = 0.85; this.out.connect(comp).connect(c.destination);
        const n = c.sampleRate, b = c.createBuffer(1, n, n), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; this.nb = b;
        const o = c.createOscillator(), o2 = c.createOscillator(), lp = c.createBiquadFilter(); this.humG = c.createGain();
        o.type = "sawtooth"; o.frequency.value = 100; o2.type = "square"; o2.frequency.value = 50.3; lp.type = "lowpass"; lp.frequency.value = 520; this.humG.gain.value = 0;
        o.connect(lp); o2.connect(lp); lp.connect(this.humG).connect(this.out); o.start(); o2.start();
      }
      if (this.ctx.state === "suspended") this.ctx.resume();
      return this.ctx.state === "running" ? this.ctx : null;
    },
    burst(t, dur, f, q, gain) { const c = this.ctx, src = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain(); src.buffer = this.nb; src.playbackRate.value = 0.7 + Math.random() * 0.8; bp.type = "bandpass"; bp.frequency.value = f; bp.Q.value = q; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.0015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); src.connect(bp).connect(g).connect(this.out); src.start(t, Math.random() * 0.8, dur + 0.03); },
    crackle(k = 1) { const c = this.ac(); if (!c) return; const t = c.currentTime, n = 2 + ((Math.random() * 4 * k) | 0); for (let i = 0; i < n; i++) this.burst(t + Math.random() * 0.09, 0.006 + Math.random() * 0.03, 2200 + Math.random() * 6500, 3 + Math.random() * 9, 0.05 * k); },
    zap(k = 1) {
      const c = this.ac(); if (!c) return; const t = c.currentTime;
      for (let i = 0; i < 14; i++) this.burst(t + Math.random() * 0.2 * Math.random(), 0.01 + Math.random() * 0.05, 1500 + Math.random() * 7000, 2 + Math.random() * 6, 0.09 * k);
      const o = c.createOscillator(), bp = c.createBiquadFilter(), g = c.createGain(); o.type = "sawtooth"; o.frequency.setValueAtTime(2600, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.22); bp.type = "bandpass"; bp.frequency.value = 1100; bp.Q.value = 1.6; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05 * k, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26); o.connect(bp).connect(g).connect(this.out); o.start(t); o.stop(t + 0.3);
      const th = c.createOscillator(), tg = c.createGain(); th.type = "sine"; th.frequency.setValueAtTime(95, t); th.frequency.exponentialRampToValueAtTime(42, t + 0.25); tg.gain.setValueAtTime(0.0001, t); tg.gain.linearRampToValueAtTime(0.16 * k, t + 0.006); tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.3); th.connect(tg).connect(this.out); th.start(t); th.stop(t + 0.32);
    },
    humTo(v) { if (this.ctx && this.ctx.state === "running" && this.humG && this.on()) this.humG.gain.setTargetAtTime(Math.min(0.03, v * 0.03), this.ctx.currentTime, 0.08); },
  };
  ["pointerdown", "keydown", "touchstart"].forEach((t) => addEventListener(t, () => { s.woke = true; s.ac(); }, { passive: true }));
  return s;
}

/* ---------------------------------------------------------------- spark particles + lightning on a fixed 2D canvas */
export function sparkLayer(c, REDUCED) {
  const g = c.getContext("2d"), DPR = Math.min(devicePixelRatio || 1, 2), P = [], bolts = [], heads = [];
  let W = 0, H = 0, last = performance.now(), dirty = false;
  const size = () => { W = innerWidth; H = innerHeight; c.width = W * DPR; c.height = H * DPR; g.setTransform(DPR, 0, 0, DPR, 0, 0); };
  size(); addEventListener("resize", size);
  const COL = ["255,210,31", "255,255,255", "46,230,240", "255,236,150"];
  const spark = (x, y, v, life) => { const a = Math.random() * Math.PI * 2; P.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - v * 0.3, life, max: life, c: COL[(Math.random() * COL.length) | 0] }); };
  const bolt = (x, y, len) => { const a = Math.random() * Math.PI * 2, n = 7, pts = [[x, y]]; for (let i = 1; i <= n; i++) { const t = i / n; pts.push([x + Math.cos(a) * len * t + (Math.random() - 0.5) * 22, y + Math.sin(a) * len * t + (Math.random() - 0.5) * 22]); } bolts.push({ pts, life: 0.16 + Math.random() * 0.1 }); };
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    for (let i = heads.length - 1; i >= 0; i--) {   // travelling sparks: a glowing head on a curve, then an arrival burst
      const h = heads[i]; h.t += dt / h.dur; const k = Math.min(1, h.t), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const x = (1 - e) ** 2 * h.a[0] + 2 * (1 - e) * e * h.m[0] + e * e * h.b[0], y = (1 - e) ** 2 * h.a[1] + 2 * (1 - e) * e * h.m[1] + e * e * h.b[1];
      h.trail.push([x, y]); if (h.trail.length > 14) h.trail.shift();
      for (let j = 0; j < 3; j++) spark(x, y, 80 + Math.random() * 200, 0.2 + Math.random() * 0.3);
      if (k >= 1) { heads.splice(i, 1); api.burst(h.b[0], h.b[1]); if (h.done) h.done(); } else h.pos = [x, y];
    }
    if (!P.length && !bolts.length && !heads.length) { if (dirty) { g.clearRect(0, 0, W, H); dirty = false; } return; }
    dirty = true; g.clearRect(0, 0, W, H); g.globalCompositeOperation = "lighter"; g.lineCap = "round";
    for (const h of heads) {
      if (!h.trail.length) continue;
      g.beginPath(); h.trail.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokeStyle = "rgba(255,210,31,.5)"; g.lineWidth = 3; g.stroke();
      const [x, y] = h.trail[h.trail.length - 1], gr = g.createRadialGradient(x, y, 0, x, y, 18); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.3, "rgba(255,210,31,.8)"); gr.addColorStop(1, "rgba(46,230,240,0)"); g.fillStyle = gr; g.beginPath(); g.arc(x, y, 18, 0, 6.283); g.fill();
    }
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i]; p.life -= dt; if (p.life <= 0) { P.splice(i, 1); continue; }
      p.vy += 900 * dt; p.vx *= 0.985; p.x += p.vx * dt; p.y += p.vy * dt;
      const a = p.life / p.max;
      g.strokeStyle = `rgba(${p.c},${(a * 0.35).toFixed(3)})`; g.lineWidth = 4; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.025, p.y - p.vy * 0.025); g.stroke();
      g.strokeStyle = `rgba(${p.c},${a.toFixed(3)})`; g.lineWidth = 1.3; g.stroke();
    }
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i]; b.life -= dt; if (b.life <= 0) { bolts.splice(i, 1); continue; }
      if (Math.random() < 0.3) continue;
      g.beginPath(); b.pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.strokeStyle = "rgba(46,230,240,.35)"; g.lineWidth = 5; g.stroke(); g.strokeStyle = "rgba(255,255,255,.95)"; g.lineWidth = 1.2; g.stroke();
    }
    g.globalCompositeOperation = "source-over";
  }
  if (!REDUCED) requestAnimationFrame(frame);
  const api = {
    burst(x, y, n = 46) { if (REDUCED) return; for (let i = 0; i < n; i++) spark(x, y, 160 + Math.random() * 520, 0.35 + Math.random() * 0.6); for (let i = 0; i < 5; i++) bolt(x, y, 60 + Math.random() * 110); },
    trickle(x, y, k = 1) { if (REDUCED) return; for (let i = 0; i < 3 * k; i++) spark(x, y, 100 + Math.random() * 240, 0.25 + Math.random() * 0.3); },
    travel(a, b, done, dur = 0.55) {   // a spark flies from a to b along an arc
      if (REDUCED) { if (done) done(); return; }
      const mx = (a[0] + b[0]) / 2, my = Math.min(a[1], b[1]) - Math.max(60, Math.abs(a[0] - b[0]) * 0.25);
      heads.push({ a, b, m: [mx, my], t: 0, dur, trail: [], done });
    },
  };
  return api;
}

/* ---------------------------------------------------------------- GLSL background (render first, orthographic) */
export function bgLayer(THREE, U, C) {
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const u = { uTime: U.uTime, uRes: { value: new THREE.Vector2(1, 1) }, uMouse: { value: new THREE.Vector2() }, uScroll: { value: 0 }, uShock: { value: 0 }, uShockAt: { value: new THREE.Vector2() }, uPulse: { value: 0 },
    uA: { value: C.violet }, uB: { value: C.cyan }, uC: { value: C.pink }, uD: { value: C.volt } };
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: u,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform float uTime, uScroll, uShock, uPulse; uniform vec2 uRes, uMouse, uShockAt; uniform vec3 uA, uB, uC, uD; varying vec2 vUv;
      float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }
      float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ v += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; } return v; }
      void main(){
        vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
        float t = uTime * 0.035;
        vec2 q = vec2(fbm(p * 1.3 + vec2(t, -t)), fbm(p * 1.3 + vec2(-t, t) + 4.1));
        float n = fbm(p * 1.7 + q * 1.8 + vec2(uScroll * 0.8, -t * 1.5));
        vec3 col = vec3(0.027, 0.024, 0.059);
        col += uA * smoothstep(0.42, 0.95, n) * (0.18 + 0.10 * uPulse);
        col += uB * smoothstep(0.55, 1.0, fbm(p * 2.4 - q + t * 1.2)) * 0.11;
        col += uC * pow(smoothstep(0.58, 1.0, n), 3.0) * (0.08 + 0.10 * sin(uScroll * 6.2831));
        float w = abs(sin((p.y * 2.6 + fbm(p * 2.8 + t * 3.0) * 2.2) * 3.14159 + uTime * 0.25));
        col += uD * pow(1.0 - w, 60.0) * 0.10 * smoothstep(0.35, 0.9, n);
        float m = length(p - uMouse);
        col += uA * 0.08 * exp(-m * m * 5.0) + uB * 0.035 * exp(-m * 3.0) * (0.5 + 0.5 * sin(m * 38.0 - uTime * 3.0));
        float sr = (1.0 - uShock) * 1.6, sd = length(p - uShockAt);
        col += uD * uShock * exp(-pow((sd - sr) * 14.0, 2.0)) * 0.55;
        vec2 g = abs(fract(p * 7.0 + 0.5) - 0.5); float gl = 1.0 - smoothstep(0.0, 0.018, min(g.x, g.y));
        col += vec3(0.45, 0.4, 0.85) * gl * (0.02 + 0.06 * exp(-m * m * 6.0));
        col *= 1.0 - 0.7 * dot(vUv - 0.5, vUv - 0.5);
        col += (hash(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * 0.022;
        gl_FragColor = vec4(col, 1.0);
      }`,
  })));
  return { scene, cam, u };
}

/* ---------------------------------------------------------------- the Earth */
export function buildEarth(THREE, { U, C, DPR, LITE, landImg, top = [] }) {
  const RG = 2, SUN = new THREE.Vector3(-0.62, 0.38, 0.68).normalize();
  const ll = (lat, lon, r = RG) => { const phi = (90 - lat) * Math.PI / 180, th = (lon + 180) * Math.PI / 180; return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th)); };
  const pointsMat = (size, facing = true, night = false) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime, uEnergy: U.uEnergy, uSize: { value: size * DPR }, uSun: { value: SUN } },
    vertexShader: `attribute vec3 color; attribute float seed; uniform float uTime, uSize, uEnergy; uniform vec3 uSun; varying vec3 vC; varying float vA;
      void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vec4 mv = viewMatrix * wp; gl_Position = projectionMatrix * mv;
        vec3 n = normalize((modelMatrix * vec4(position, 0.0)).xyz);
        float face = ${facing ? "smoothstep(0.0, 0.3, dot(n, normalize(cameraPosition - wp.xyz)))" : "1.0"};
        float nightW = ${night ? "mix(0.35, 1.35, smoothstep(0.25, -0.35, dot(n, uSun)))" : "1.0"};
        vA = face * nightW * (0.55 + 0.45 * sin(uTime * 1.7 + seed * 40.0)) * (1.0 + 0.8 * uEnergy); vC = color;
        gl_PointSize = uSize * (0.75 + 0.5 * fract(seed * 13.7)) * (1.0 + 0.35 * uEnergy) * (6.0 / -mv.z); }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5); if (r > 0.5) discard; gl_FragColor = vec4(vC, smoothstep(0.5, 0.0, r) * vA); }`,
  });
  const cloud = (pos, col, seed, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("seed", new THREE.Float32BufferAttribute(seed, 1)); return new THREE.Points(g, mat); };
  const root = new THREE.Group(), globe = new THREE.Group(); root.add(globe);
  const tex = landImg ? new THREE.Texture(landImg) : null;
  if (tex) { tex.needsUpdate = true; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; }
  globe.add(new THREE.Mesh(new THREE.SphereGeometry(RG, LITE ? 96 : 160, LITE ? 64 : 112), new THREE.ShaderMaterial({
    uniforms: { uLand: { value: tex }, uHasLand: { value: tex ? 1 : 0 }, uSun: { value: SUN }, uTime: U.uTime, uEnergy: U.uEnergy, uCyan: { value: C.cyan }, uViolet: { value: C.violet }, uVolt: { value: C.volt }, uPink: { value: C.pink } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vO; varying vec3 vW;
      void main(){ vUv = uv; vO = normal; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      precision highp float;
      uniform sampler2D uLand; uniform float uHasLand, uTime, uEnergy; uniform vec3 uSun, uCyan, uViolet, uVolt, uPink;
      varying vec2 vUv; varying vec3 vN; varying vec3 vO; varying vec3 vW;
      float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float fbm(vec3 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ v += a * n3(p); p *= 2.07; a *= 0.5; } return v; }
      void main(){
        const float PI = 3.14159265;
        vec3 n = normalize(vN), V = normalize(cameraPosition - vW), S = normalize(uSun);
        float sd = dot(n, S), day = smoothstep(-0.2, 0.45, sd), ndv = max(dot(n, V), 0.0);
        vec4 L = uHasLand > 0.5 ? texture2D(uLand, vUv) : vec4(0.0);
        float rows = 112.0, r = floor(vUv.y * rows), latc = ((r + 0.5) / rows - 0.5) * PI;
        float cols = max(6.0, floor(rows * 2.0 * cos(latc))), cI = floor(vUv.x * cols);
        vec2 cell = vec2(fract(vUv.x * cols), fract(vUv.y * rows)) - 0.5;
        float landAt = uHasLand > 0.5 ? texture2D(uLand, vec2((cI + 0.5) / cols, (r + 0.5) / rows)).r : 0.0;
        float tw = 0.75 + 0.25 * sin(uTime * 2.0 + cI * 1.7 + r * 3.1);
        float dotm = (1.0 - smoothstep(0.2, 0.36, length(cell))) * step(0.5, landAt);
        vec3 col = mix(vec3(0.010, 0.014, 0.045), vec3(0.020, 0.060, 0.140), day);
        col += uCyan * L.g * (0.05 + 0.10 * day);
        col = mix(col, mix(vec3(0.035, 0.03, 0.09), vec3(0.09, 0.075, 0.20), day), L.r * 0.9);
        float lat = (vUv.y - 0.5) * PI;
        vec3 dc = mix(uCyan, uViolet, smoothstep(-0.9, 0.9, lat + 0.25 * sin(vUv.x * 18.0)));
        float scan = exp(-pow((vUv.y - fract(uTime * 0.035)) * 70.0, 2.0));
        col += dc * dotm * tw * (0.22 + 0.85 * day + 0.9 * scan + 0.7 * uEnergy);
        col += uVolt * dotm * (1.0 - day) * 0.10;
        float spec = pow(max(dot(reflect(-S, n), V), 0.0), 140.0) * (1.0 - L.r) * day;
        col += vec3(0.65, 0.92, 1.0) * spec * 0.45;
        float cl = smoothstep(0.55, 0.8, fbm(normalize(vO) * 3.0 + vec3(uTime * 0.010, 0.0, uTime * 0.006)));
        col = mix(col, vec3(0.78, 0.84, 1.0) * (0.10 + 0.55 * day), cl * 0.26);
        vec2 gq = vec2(vUv.x * 24.0, vUv.y * 12.0), gw = abs(fract(gq) - 0.5) / max(fwidth(gq), 1e-4);
        col += uCyan * (1.0 - min(min(gw.x, gw.y), 1.0)) * 0.045;
        col += mix(uPink, uVolt, 0.45) * exp(-sd * sd * 55.0) * 0.16;
        float rim = pow(1.0 - ndv, 3.2);
        col += mix(uViolet, uCyan, 0.5 + 0.5 * sd) * rim * (0.85 + 0.9 * uEnergy);
        gl_FragColor = vec4(col, 1.0);
      }`,
  })));
  root.add(new THREE.Mesh(new THREE.SphereGeometry(RG * 1.17, 96, 64), new THREE.ShaderMaterial({
    transparent: true, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uA: { value: C.violet }, uB: { value: C.cyan }, uEnergy: U.uEnergy, uSun: { value: SUN } },
    vertexShader: `varying vec3 vNv; varying vec3 vPv; varying vec3 vNw; void main(){ vNv = normalize(normalMatrix * normal); vNw = normalize(mat3(modelMatrix) * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vPv = mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uA, uB, uSun; uniform float uEnergy; varying vec3 vNv; varying vec3 vPv; varying vec3 vNw;
      void main(){ float d = dot(vNv, normalize(-vPv)); float i = pow(clamp(-d / 0.52, 0.0, 1.0), 2.6); float sunny = 0.55 + 0.75 * max(dot(vNw, normalize(uSun)), 0.0);
        vec3 c = mix(uA, uB, 0.55) * i * sunny * (1.0 + 0.8 * uEnergy); gl_FragColor = vec4(c, i * 0.9); }`,
  })));
  { const pos = [], col = [], seed = []; top.slice(0, LITE ? 300 : 700).forEach((t, i) => { const v = ll(t[3], t[4], RG * 1.003); pos.push(v.x, v.y, v.z); const c = i < 80 ? C.volt : C.volt.clone().lerp(C.pink, 0.3); col.push(c.r, c.g, c.b); seed.push(Math.random()); }); globe.add(cloud(pos, col, seed, pointsMat(10, true, true))); }
  const ring = new THREE.Group(); ring.rotation.set(1.18, 0, 0.32); root.add(ring);
  { const n = LITE ? 700 : 1600, pos = [], col = [], seed = []; for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, r = RG * (1.42 + Math.pow(Math.random(), 2) * 0.5); pos.push(Math.cos(a) * r, (Math.random() - 0.5) * 0.035, Math.sin(a) * r); const c = [C.volt, C.cyan, C.violet][i % 3]; col.push(c.r, c.g, c.b); seed.push(Math.random()); } ring.add(cloud(pos, col, seed, pointsMat(4.2, false))); }
  const sats = [[RG * 1.32, 0.9, 0.2, 0.55, C.cyan], [RG * 1.55, -0.6, 1.4, 0.36, C.volt], [RG * 1.24, 0.25, -1.0, 0.8, C.pink]].map(([r, ix, iz, sp, color]) => {
    const g = new THREE.Group(); g.rotation.set(ix, 0, iz); root.add(g);
    g.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 128 }, (_, i) => new THREE.Vector3(Math.cos(i / 128 * Math.PI * 2) * r, 0, Math.sin(i / 128 * Math.PI * 2) * r))), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false })));
    const dot = cloud([r, 0, 0], [color.r, color.g, color.b], [0.5], pointsMat(26, false)); g.add(dot);
    return { dot, r, sp, a: Math.random() * 6.28 };
  });
  // arcs: static hub routes, plus one live route the console sets for the current plan
  const arcMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uEnergy: U.uEnergy },
    vertexShader: `attribute float aT; attribute float aS; attribute vec3 color; varying float vT; varying float vS; varying vec3 vC; void main(){ vT = aT; vS = aS; vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uTime, uEnergy; varying float vT; varying float vS; varying vec3 vC; void main(){ float h = fract(uTime * (0.16 + 0.2 * uEnergy) + vS); float d = vT - h; float head = smoothstep(-0.28, 0.0, d) * (1.0 - smoothstep(0.0, 0.01, d)); gl_FragColor = vec4(vC, 0.07 + head * 0.9); }`,
  });
  const arcGeo = (list) => {
    const pos = [], aT = [], aS = [], col = [], N = 64;
    list.forEach(({ curve, s, c }) => { const pts = curve.getPoints(N); for (let i = 0; i < N; i++) [pts[i], pts[i + 1]].forEach((p, j) => { pos.push(p.x, p.y, p.z); aT.push((i + j) / N); aS.push(s); col.push(c.r, c.g, c.b); }); });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aT", new THREE.Float32BufferAttribute(aT, 1)); g.setAttribute("aS", new THREE.Float32BufferAttribute(aS, 1)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); return g;
  };
  const arcOf = (la1, lo1, la2, lo2, c, s = Math.random()) => { const a = ll(la1, lo1, RG * 1.003), b = ll(la2, lo2, RG * 1.003), mid = a.clone().add(b).multiplyScalar(0.5); if (mid.length() < 0.2) mid.set(0, 1, 0); mid.normalize().multiplyScalar(RG + 0.18 + a.distanceTo(b) * 0.34); return { curve: new THREE.QuadraticBezierCurve3(a, mid, b), s, c }; };
  const HUBS = [[28.56, 77.1], [19.09, 72.87], [13.2, 77.7]], cols = [C.volt, C.pink, C.cyan];
  const arcs = top.slice(0, 160).filter((_, i) => i % 6 === 0).slice(0, 24).map((d, k) => arcOf(...HUBS[k % 3], d[3], d[4], cols[k % 3]));
  globe.add(new THREE.LineSegments(arcGeo(arcs), arcMat));
  const heads = cloud(arcs.flatMap(() => [0, 0, 0]), arcs.flatMap((a) => [a.c.r, a.c.g, a.c.b]), arcs.map(() => 0.5), pointsMat(22, false)); globe.add(heads);
  const hubs = HUBS.map(([la, lo]) => { const p = ll(la, lo, RG * 1.006), m = new THREE.Mesh(new THREE.RingGeometry(0.035, 0.05, 32), new THREE.MeshBasicMaterial({ color: C.volt, transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.copy(p); m.lookAt(p.clone().multiplyScalar(2)); m.userData.o = Math.random(); globe.add(m); return m; });
  let live = null, liveHead = null, liveCurve = null;
  const liveMat = arcMat.clone(); liveMat.uniforms = { uTime: U.uTime, uEnergy: { value: 1 } };
  // beacon on the current city
  const beacon = new THREE.Group(); beacon.visible = false; globe.add(beacon);
  const bLine = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.9, 8), new THREE.MeshBasicMaterial({ color: C.volt, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending })); bLine.position.y = 0.45; beacon.add(bLine);
  const bRing = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.075, 48), new THREE.MeshBasicMaterial({ color: C.volt, transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })); bRing.rotation.x = -Math.PI / 2; beacon.add(bRing);
  // Radar shards
  let shards = null;
  const tmp = new THREE.Vector3(), hp = heads.geometry.attributes.position;
  return {
    root, globe, ll, aim: null, RG,
    setShards(rows, where) {
      if (shards) { globe.remove(shards.mesh); shards = null; }
      rows = rows.filter((r) => where[r.dest_id]); if (!rows.length) return;
      const g = new THREE.ConeGeometry(0.034, 1, 4, 1); g.translate(0, 0.5, 0);
      const mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }), rows.length), seen = {}, o = new THREE.Object3D();
      const KC = { flight: C.volt, hotel: C.cyan, activity: C.violet, transfer: C.pink };
      rows.forEach((r, i) => { const d = where[r.dest_id], k = (seen[r.dest_id] = (seen[r.dest_id] || 0) + 1) - 1, p = ll(d.lat + k * 0.9, d.lon + k * 1.1, RG * 1.005); o.position.copy(p); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.clone().normalize()); o.scale.set(1, 0.12 + (r.score / 100) * 0.55, 1); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, (KC[r.kind] || C.volt).clone()); });
      mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; globe.add(mesh); shards = { mesh, rows };
    },
    focus(lat, lon) {   // beacon + rotate the city toward the camera
      const p = ll(lat, lon); beacon.position.copy(p); beacon.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.clone().normalize()); beacon.visible = true;
      this.aim = { y: -Math.atan2(p.x, p.z), x: Math.max(-0.6, Math.min(0.6, lat * Math.PI / 180 * 0.6)) };
    },
    route(la1, lo1, la2, lo2) {
      if (live) { globe.remove(live); globe.remove(liveHead); }
      const a = arcOf(la1, lo1, la2, lo2, C.volt, 0); liveCurve = a.curve;
      live = new THREE.LineSegments(arcGeo([a]), liveMat); liveHead = cloud([0, 0, 0], [1, 1, 1], [0.5], pointsMat(40, false)); globe.add(live, liveHead);
    },
    clearRoute() { if (live) { globe.remove(live); globe.remove(liveHead); live = liveHead = liveCurve = null; } },
    update(t, dt, en) {
      arcs.forEach((a, i) => { a.curve.getPoint((t * (0.16 + 0.2 * en) + a.s) % 1, tmp); hp.setXYZ(i, tmp.x, tmp.y, tmp.z); }); hp.needsUpdate = true;
      if (liveCurve) { liveCurve.getPoint((t * 0.45) % 1, tmp); liveHead.geometry.attributes.position.setXYZ(0, tmp.x, tmp.y, tmp.z); liveHead.geometry.attributes.position.needsUpdate = true; }
      ring.rotation.y += dt * 0.05;
      sats.forEach((s) => { s.a += dt * s.sp; s.dot.position.set(Math.cos(s.a) * s.r - s.r, 0, Math.sin(s.a) * s.r); });
      hubs.forEach((m) => { const ph = (t * 0.8 + m.userData.o) % 1; m.scale.setScalar(1 + ph * 2.5); m.material.opacity = 1 - ph; });
      const bp = (t * 0.9) % 1; bRing.scale.setScalar(1 + bp * 2.2); bRing.material.opacity = 1 - bp;
    },
  };
}
