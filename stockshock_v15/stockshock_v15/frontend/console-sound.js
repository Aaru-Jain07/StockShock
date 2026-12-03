/* STOCKSHOCK command-centre sound: deliberately NOT the landing's electricity.
   The landing crackles; the desk is calm and tonal — glass FM bells, a soft wooden tick, marimba for bookings,
   all on an A-minor pentatonic so every combination stays consonant. Procedural WebAudio, no files.
   Starts only after a gesture; shares the landing's on/off setting (ss_sound); silent when the tab is hidden. */
(function () {
  const PENT = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5];
  const S = {
    ctx: null, out: null, verb: null, woke: false,
    on() { try { return localStorage.getItem("ss_sound") !== "0"; } catch (e) { return true; } },
    ac() {
      if (!this.on() || !this.woke || document.hidden) return null;
      if (!this.ctx) {
        const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
        const c = (this.ctx = new C());
        const comp = c.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 4;
        this.out = c.createGain(); this.out.gain.value = 0.55; this.out.connect(comp).connect(c.destination);
        // a small synthetic room: decaying noise impulse -> convolver, mixed low
        const len = c.sampleRate * 1.6, ir = c.createBuffer(2, len, c.sampleRate);
        for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
        const cv = c.createConvolver(); cv.buffer = ir; this.verb = c.createGain(); this.verb.gain.value = 0.22; this.verb.connect(cv).connect(this.out);
      }
      if (this.ctx.state === "suspended") this.ctx.resume();
      return this.ctx.state === "running" ? this.ctx : null;
    },
    // FM bell: carrier + modulator at a non-integer ratio gives a glassy partial set
    bell(f, t, dur = 1.2, gain = 0.08, ratio = 3.5, idx = 2.2) {
      const c = this.ctx, car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = c.createGain();
      car.frequency.value = f; mod.frequency.value = f * ratio; mg.gain.setValueAtTime(f * idx, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + dur * 0.6);
      mod.connect(mg).connect(car.frequency);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      car.connect(g); g.connect(this.out); g.connect(this.verb);
      car.start(t); mod.start(t); car.stop(t + dur + 0.05); mod.stop(t + dur + 0.05);
    },
    // marimba: sine fundamental + a fast-decaying 4th harmonic
    mallet(f, t, gain = 0.1) {
      const c = this.ctx;
      [[1, gain, 0.7], [4, gain * 0.35, 0.09], [9.9, gain * 0.08, 0.04]].forEach(([m, gg, d]) => {
        const o = c.createOscillator(), g = c.createGain(); o.type = "sine"; o.frequency.value = f * m;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gg, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g); g.connect(this.out); if (m === 1) g.connect(this.verb); o.start(t); o.stop(t + d + 0.05);
      });
    },
    tick(k = 1) { const c = this.ac(); if (!c) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = "triangle"; o.frequency.setValueAtTime(1500, t); o.frequency.exponentialRampToValueAtTime(700, t + 0.03); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.045 * k, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.07); },
    chime(k = 1) { const c = this.ac(); if (!c) return; const t = c.currentTime, i = 4 + ((Math.random() * 4) | 0); this.bell(PENT[i], t, 1.1, 0.06 * k); this.bell(PENT[i + 2], t + 0.07, 1.3, 0.045 * k); },
    module(n = 0) { const c = this.ac(); if (!c) return; const t = c.currentTime, i = n % 7; this.bell(PENT[i + 2], t, 1.4, 0.06); this.bell(PENT[i + 4], t + 0.09, 1.6, 0.04, 2.0, 1.4); },
    book() { const c = this.ac(); if (!c) return; const t = c.currentTime; [5, 7, 9].forEach((i, j) => this.mallet(PENT[i], t + j * 0.075, 0.09)); const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.25); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.08, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3); o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.32); },
    confirm() { const c = this.ac(); if (!c) return; const t = c.currentTime; [3, 5, 7, 10].forEach((i, j) => this.bell(PENT[i], t + j * 0.08, 1.2, 0.05)); },
    error() { const c = this.ac(); if (!c) return; const t = c.currentTime; this.mallet(PENT[3] / 2, t, 0.1); this.mallet(PENT[1] / 2, t + 0.12, 0.1); },
    assist() { const c = this.ac(); if (!c) return; const t = c.currentTime; [0, 1, 2].forEach((j) => this.bell(PENT[7 + j], t + j * 0.05, 0.35, 0.03, 1.5, 0.8)); },
  };
  ["pointerdown", "keydown", "touchstart"].forEach((ev) => addEventListener(ev, () => { S.woke = true; S.ac(); }, { passive: true }));
  addEventListener("ss:volt", (e) => { if (e.detail && e.detail.who === "volt") S.assist(); else S.tick(0.8); });
  window.SS_SND = S;
})();
