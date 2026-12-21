/* STOCKSHOCK · the ad's soundtrack. 100% procedural WebAudio (no audio files), scored to the cut grid at 112 BPM.
   Layers: a pumping sub drone (two detuned saws through a breathing low-pass, side-chained to the kick),
   a kick on every beat, off-beat hats, a noise riser that climbs to the end card, and per-cut hits:
   bolt = a real-sounding THUNDERCLAP (rendered once into buffers from a physical model: a supersonic N-wave crack,
   a tearing "rip" of dense micro-impulses, then a rolling low rumble built from overlapping randomised rolls,
   decorrelated per ear) + an electric ARC (mains-hum harmonics gated by random breakdowns, the zzzt of a real spark).
   If frontend/reel/thunder.ogg|mp3 exists (a real recording, e.g. from others/fetch_reel_photos.py), it is used for the
   end-card strike and the bolt cuts instead, aligned to its loudest transient.
   whip = stereo whoosh · punch = chest thump.
   End card: a half-beat of silence (the drop), then an impact with a long reverb tail, a lightning strike when the
   name is hit, and a bright FM-bell chord that swells while STOCKSHOCK writes itself.
   Browsers only allow sound after a click/key, so the ad starts muted and joins in sync the moment you tap.
   Shares the site's on/off setting (localStorage ss_sound). */
(function () {
  const BPM = 112, BEAT = 60 / BPM;
  const A = {
    ctx: null, out: null, bus: null, verb: null, duck: null, nb: null, on: false, t0: 0, sched: 0, nextBeat: 0, beatN: 0, endAt: 1e9, drone: null, riser: null,
    BEAT,
    allowed() { try { return localStorage.getItem("ss_sound") !== "0"; } catch (e) { return true; } },
    ensure() {
      if (this.ctx) return this.ctx;
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
      const c = (this.ctx = new C());
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.2;
      this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(comp).connect(c.destination);
      this.bus = c.createGain(); this.bus.connect(this.out);
      this.duck = c.createGain(); this.duck.connect(this.bus);           // the drone runs through this so the kick can pump it
      const len = c.sampleRate * 2.6, ir = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
      const cv = c.createConvolver(); cv.buffer = ir; this.verb = c.createGain(); this.verb.gain.value = 0.32; this.verb.connect(cv).connect(this.out);
      const n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; this.nb = b;
      this.claps = [this.renderThunder(1.7, 0.55, 11), this.renderThunder(1.9, 0.6, 23), this.renderThunder(4.2, 1, 37)];
      this.arcs = [this.renderArc(0.42, 5), this.renderArc(0.7, 9)];
      this.loadReal();
      return c;
    },
    /* --------- thunder + arc, rendered once (physical model, seeded so every visit sounds the same) --------- */
    renderThunder(sec, roll, seed) {
      const c = this.ctx, sr = c.sampleRate, N = Math.round(sec * sr), buf = c.createBuffer(2, N, sr);
      let st = seed >>> 0; const rnd = () => ((st = (st * 1664525 + 1013904223) >>> 0) / 4294967296);
      const rolls = []; for (let k = 0; k < 6; k++) rolls.push({ t: 0.12 + Math.pow(rnd(), 1.6) * (sec * 0.75), w: 0.12 + rnd() * 0.45 * (0.4 + roll), a: (0.35 + rnd() * 0.65) * Math.pow(0.78, k) });
      for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch); let br = 0, lp1 = 0, lp2 = 0, mid = 0, hp2 = 0, hp = 0, prev = 0, imp = 0;
        const shift = ch ? 0.006 + rnd() * 0.01 : 0;               // ears hear the rolls at slightly different times
        for (let i = 0; i < N; i++) {
          const t = i / sr, w = rnd() * 2 - 1;
          // 1) the crack: an N-wave (pressure spike, then suction) in the first 6 ms
          let crack = 0; if (t < 0.006) crack = t < 0.002 ? 1 - t / 0.002 * 0.2 : t < 0.004 ? -0.85 : 0.4 * (1 - (t - 0.004) / 0.002);
          // 2) the rip: dense micro-impulses whose rate and brightness fall over ~0.4 s (the channel "tearing")
          const ripP = 0.05 * Math.exp(-t / 0.09); if (rnd() < ripP) imp = (0.6 + rnd() * 0.4) * (rnd() < 0.5 ? -1 : 1) * Math.exp(-t / 0.14);
          imp *= 0.93; hp = 0.55 * (hp + w - prev); prev = w;     // bright crackle bed under the impulses
          const rip = imp + hp * 0.45 * Math.exp(-t / 0.045);
          // 3) the rumble: brown noise, low-passed twice, shaped by overlapping rolls; the body darkens as it rolls away
          br = (br + 0.02 * w) / 1.02; lp1 += (br - lp1) * 0.08; lp2 += (lp1 - lp2) * 0.05;
          const mc = 0.05 * Math.exp(-t / 0.4) + 0.012; mid += (w - mid) * mc; hp2 += (mid - hp2) * mc;
          let env = 0; for (const r of rolls) { const x = (t - r.t - shift) / r.w; env += r.a * Math.exp(-x * x); }
          env *= Math.exp(-t / (0.9 + roll * 1.6)); const body = Math.min(1, t / 0.03);
          const rumble = (lp2 * 26 + hp2 * 2.2 * Math.exp(-t / 0.6)) * env * body;
          d[i] = crack * 1.1 + rip * 1.8 + rumble * (0.9 + roll * 0.5);   // a close strike: the crack and rip lead, the rumble follows
        }
        let pk = 0; for (let i = 0; i < N; i++) pk = Math.max(pk, Math.abs(d[i]));
        const g = 0.92 / (pk || 1); for (let i = 0; i < N; i++) { const v = d[i] * g; d[i] = Math.tanh(v * 1.15) / Math.tanh(1.15); }   // soft clip = the mic overloading, like a real close strike
        for (let i = N - Math.round(sr * 0.08); i < N; i++) d[i] *= (N - i) / (sr * 0.08);
      }
      return buf;
    },
    renderArc(sec, seed) {
      const c = this.ctx, sr = c.sampleRate, N = Math.round(sec * sr), buf = c.createBuffer(2, N, sr);
      let st = seed >>> 0; const rnd = () => ((st = (st * 1664525 + 1013904223) >>> 0) / 4294967296);
      for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch); let gate = 1, nextFlip = 0, ph = 0, f = 98 + rnd() * 6, h = 0, prev = 0;
        for (let i = 0; i < N; i++) {
          const t = i / sr, w = rnd() * 2 - 1;
          if (i >= nextFlip) { gate = rnd() < 0.72 ? 0.5 + rnd() * 0.5 : 0.05; nextFlip = i + Math.round(sr * (0.004 + rnd() * 0.022)); f = 96 + rnd() * 14; }
          ph += f / sr; const saw = 2 * (ph % 1) - 1, buzz = Math.tanh((saw + Math.sin(ph * 2 * Math.PI * 3) * 0.6) * 4);   // hard, rich mains-hum
          h = 0.7 * (h + w - prev); prev = w;
          const env = Math.min(1, t / 0.004) * Math.exp(-t / (sec * 0.45));
          d[i] = (buzz * 0.55 + h * 0.6) * gate * env;
        }
      }
      return buf;
    },
    async loadReal() {   // an optional real recording beats any model: frontend/reel/thunder.ogg or .mp3
      let list = ""; try { const r = await fetch("reel/index.json", { cache: "no-store" }); list = r.ok ? ((await r.json()).files || []).join(" ") : ""; } catch (e) {}
      for (const u of ["reel/thunder.ogg", "reel/thunder.mp3"].filter((u) => list.includes(u.slice(5)))) {   // only ask for files the downloader saved (no 404 noise)
        try { const r = await fetch(u, { cache: "force-cache" }); if (!r.ok) continue; const b = await this.ctx.decodeAudioData(await r.arrayBuffer());
          let pk = 0, at = 0; for (let ch = 0; ch < b.numberOfChannels; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > pk) { pk = v; at = i; } } }
          this.real = { buf: b, peak: Math.max(0, at / b.sampleRate - 0.04), gain: 0.9 / (pk || 1) }; return;
        } catch (e) { /* not there: keep the model */ }
      }
    },
    play(buf, t, gain, pan = 0, wet = 0.3, off = 0, dur) {
      const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : null;
      s.buffer = buf; g.gain.value = gain; let node = s.connect(g); if (p) { p.pan.value = pan; node = node.connect(p); }
      node.connect(this.bus); if (wet) { const w = c.createGain(); w.gain.value = wet; node.connect(w).connect(this.verb); }
      if (dur) { g.gain.setValueAtTime(gain, t + Math.max(0, dur - 0.25)); g.gain.linearRampToValueAtTime(0.0001, t + dur); s.start(t, off, dur); } else s.start(t, off);
    },
    thunder(t, k = 1, big = false) {
      if (this.real) { const R = this.real; this.play(R.buf, t, R.gain * 0.85 * k, 0, 0.12, R.peak, big ? undefined : 1.8); return; }
      this.play(this.claps[big ? 2 : (this.clapN = (this.clapN || 0) + 1) % 2], t, 0.95 * k, (Math.random() - 0.5) * 0.3, big ? 0.35 : 0.2);
    },
    arc(t, k = 1, long = false) { this.play(this.arcs[long ? 1 : 0], t, 0.22 * k, (Math.random() - 0.5) * 0.8, 0.25); },
    /* --------- instruments --------- */
    noise(t, dur, type, f0, f1, q, gain, pan = 0, wet = 0.15) {
      const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : null;
      s.buffer = this.nb; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + Math.min(0.02, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let node = s.connect(f).connect(g); if (p) { p.pan.setValueAtTime(pan, t); node = node.connect(p); }
      node.connect(this.bus); if (wet) { const w = c.createGain(); w.gain.value = wet; node.connect(w).connect(this.verb); }
      s.start(t, Math.random() * 1.2, dur + 0.05); return p;
    },
    kick(t, k = 1) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.16);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.85 * k, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      o.connect(g).connect(this.bus); o.start(t); o.stop(t + 0.45);
      // side-chain: the drone ducks under every kick, which is what makes the bed "pump"
      const d = this.duck.gain; d.cancelScheduledValues(t); d.setValueAtTime(0.25, t); d.linearRampToValueAtTime(1, t + BEAT * 0.8);
    },
    hat(t, k = 1) { this.noise(t, 0.05, "highpass", 7000, 0, 0.7, 0.12 * k, (Math.random() - 0.5) * 0.6, 0.05); },
    boom(t, k = 1) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(30, t + 1.1); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.9 * k, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3); o.connect(g).connect(this.bus); o.start(t); o.stop(t + 1.35); },
    crackle(t, k = 1) { for (let i = 0; i < 16; i++) this.noise(t + Math.random() * 0.22 * Math.random(), 0.01 + Math.random() * 0.05, "bandpass", 1400 + Math.random() * 7000, 0, 2 + Math.random() * 6, 0.22 * k, (Math.random() - 0.5) * 1.4, 0.2); },
    zap(t, k = 1) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = "sawtooth"; o.frequency.setValueAtTime(2600, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.38); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09 * k, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4); o.connect(g).connect(this.bus); const w = c.createGain(); w.gain.value = 0.4; g.connect(w).connect(this.verb); o.start(t); o.stop(t + 0.42); },
    whoosh(t) { const p = this.noise(t, 0.95, "bandpass", 250, 2600, 1.2, 0.32, -0.8, 0.2); if (p) p.pan.linearRampToValueAtTime(0.8, t + 0.95); },   // matches the ~1 s camera glide
    thump(t) { this.kick(t, 1.1); this.noise(t, 0.12, "lowpass", 900, 200, 0.8, 0.35, 0, 0.1); },
    bell(f, t, dur, gain) {
      const c = this.ctx, car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = c.createGain();
      car.frequency.value = f; mod.frequency.value = f * 3.01; mg.gain.setValueAtTime(f * 1.6, t); mg.gain.exponentialRampToValueAtTime(f * 0.08, t + dur * 0.7);
      mod.connect(mg).connect(car.frequency); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      car.connect(g); g.connect(this.bus); const w = c.createGain(); w.gain.value = 0.9; g.connect(w).connect(this.verb);
      car.start(t); mod.start(t); car.stop(t + dur + 0.1); mod.stop(t + dur + 0.1);
    },
    /* --------- the score --------- */
    startBed(t) {
      const c = this.ctx, lp = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
      lp.type = "lowpass"; lp.frequency.value = 260; lp.Q.value = 6; lfo.frequency.value = BPM / 60 / 4; lg.gain.value = 140; lfo.connect(lg).connect(lp.frequency);
      const oscs = [55, 55.4, 82.4].map((f, i) => { const o = c.createOscillator(); o.type = i === 2 ? "triangle" : "sawtooth"; o.frequency.value = f; o.connect(lp); o.start(t); return o; });
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.22, t + 1.2); lp.connect(g).connect(this.duck); lfo.start(t);
      this.drone = { oscs, lfo, g, lp };
    },
    startRiser(t, until) {
      if (until <= t + 0.5) return;
      const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.nb; s.loop = true; f.type = "bandpass"; f.Q.value = 3; f.frequency.setValueAtTime(350, t); f.frequency.exponentialRampToValueAtTime(7000, until);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, until); g.gain.setValueAtTime(0.0001, until + 0.01);
      s.connect(f).connect(g).connect(this.bus); s.start(t); s.stop(until + 0.05); this.riser = s;
    },
    tick() {   // look-ahead scheduler: kicks on every beat, hats on the off-beats, until the drop
      const c = this.ctx; if (!c || !this.on) return;
      while (this.nextBeat < c.currentTime + 0.12) {
        if (this.nextBeat < this.endAt - 0.02) { this.kick(this.nextBeat, this.beatN % 4 === 0 ? 1 : 0.8); this.hat(this.nextBeat + BEAT / 2, this.beatN % 2 ? 1 : 0.7); if (this.beatN % 4 === 3) this.hat(this.nextBeat + BEAT * 0.75, 0.5); }
        this.nextBeat += BEAT; this.beatN++;
      }
    },
    /* --------- API used by reel.js --------- */
    // elapsed = seconds since the ad began; endIn = seconds until the end card (for the riser)
    start(elapsed, endIn) {
      if (this.on || !this.allowed()) return false;
      const c = this.ensure(); if (!c) return false;
      if (c.state === "suspended") c.resume();
      if (c.state !== "running" && c.state !== "suspended") return false;
      this.on = true; const now = c.currentTime;
      this.out.gain.cancelScheduledValues(now); this.out.gain.setValueAtTime(0.0001, now); this.out.gain.linearRampToValueAtTime(0.9, now + 0.35);
      this.endAt = now + Math.max(0, endIn);
      const phase = elapsed % BEAT; this.nextBeat = now + (phase ? BEAT - phase : 0.02); this.beatN = Math.ceil(elapsed / BEAT);
      this.startBed(now); this.startRiser(now, this.endAt);
      clearInterval(this.sched); this.sched = setInterval(() => this.tick(), 25);
      return true;
    },
    cut(kind) {
      if (!this.on) return; const t = this.ctx.currentTime + 0.005;
      if (kind === "bolt") { this.arc(t, 0.9); this.thunder(t + 0.03, 0.95); this.boom(t + 0.03, 0.45); }
      else if (kind === "glide" || kind === "whip") this.whoosh(t);
      else if (kind === "dolly" || kind === "punch") { this.noise(t, 0.9, "lowpass", 300, 1800, 0.9, 0.22, 0, 0.35); this.kick(t, 0.6); }
      else this.noise(t, 0.2, "lowpass", 2000, 300, 1, 0.2, 0, 0.2);
    },
    endcard() {   // the drop, the impact, the strike, the chord
      if (!this.on) return; const c = this.ctx, t = c.currentTime, D = this.drone;
      if (D) { D.g.gain.cancelScheduledValues(t); D.g.gain.setTargetAtTime(0.0001, t, 0.05); D.oscs.forEach((o) => o.stop(t + 1)); D.lfo.stop(t + 1); this.drone = null; }
      const hit = t + BEAT / 2;
      this.boom(hit, 1.2); this.noise(hit, 1.6, "lowpass", 5000, 120, 0.7, 0.55, 0, 0.9); this.kick(hit, 1.2);
      [220, 277.18, 329.63, 440, 493.88, 659.25].forEach((f, i) => this.bell(f, hit + 0.25 + i * 0.09, 4.2, 0.05));
      this.arc(hit + 1.46, 1.2, true); this.thunder(hit + 1.5, 1.1, true); this.boom(hit + 1.5, 0.6);
      this.bell(880, hit + 2.1, 2.6, 0.035); this.bell(1318.5, hit + 2.35, 2.4, 0.03);
      clearInterval(this.sched);
    },
    tour(k, last) {   // the end card's walkthrough: a soft bell and a tick on each screen, a bright chord on the sealed booking
      if (!this.on) return; const t = this.ctx.currentTime + 0.01;
      if (last) { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.bell(f, t + i * 0.07, 3, 0.032)); this.kick(t, 0.5); return; }
      this.bell([523.25, 587.33, 659.25, 783.99, 880, 987.77][k % 6], t, 1.5, 0.028); this.hat(t, 0.6); this.hat(t + BEAT / 2, 0.35);
    },
    stop(fade = 1.6) {
      if (!this.ctx || !this.on) return; const t = this.ctx.currentTime;
      this.on = false; clearInterval(this.sched);
      this.out.gain.cancelScheduledValues(t); this.out.gain.setValueAtTime(this.out.gain.value, t); this.out.gain.linearRampToValueAtTime(0.0001, t + fade);
      const D = this.drone; if (D) { D.oscs.forEach((o) => o.stop(t + fade + 0.1)); D.lfo.stop(t + fade + 0.1); this.drone = null; }
      if (this.riser) { try { this.riser.stop(t + fade); } catch (e) {} this.riser = null; }
    },
  };
  document.addEventListener("visibilitychange", () => { if (A.ctx) (document.hidden ? A.ctx.suspend() : A.ctx.resume()); });
  window.SS_ADSOUND = A;
})();
