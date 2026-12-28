'use strict';
/* เสียงสังเคราะห์ทั้งหมด: นก จิ้งหรีด รถบนถนนใหญ่ ฝีเท้า เครื่องมอเตอร์ไซค์ */
const Snd = {
  ctx: null, on: true, nextBird: 0, nextCricket: 0,
  start() {
    if (this.ctx) { this.ctx.resume && this.ctx.resume(); return; }
    try {
      const C = window.AudioContext || window.webkitAudioContext;
      const a = this.ctx = new C();
      this.master = a.createGain(); this.master.gain.value = this.on ? 0.6 : 0; this.master.connect(a.destination);
      const len = a.sampleRate * 2, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.03 * w) / 1.03; d[i] = last * 3.2; }
      this.noise = buf;
      const loop = (freq, type) => {
        const s = a.createBufferSource(); s.buffer = buf; s.loop = true;
        const f = a.createBiquadFilter(); f.type = type; f.frequency.value = freq;
        const g = a.createGain(); g.gain.value = 0;
        s.connect(f); f.connect(g); g.connect(this.master); s.start();
        return g;
      };
      this.traffic = loop(420, 'lowpass');
      this.wind = loop(900, 'bandpass');
      const o = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain();
      o.type = 'sawtooth'; o.frequency.value = 55; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0;
      o.connect(f); f.connect(g); g.connect(this.master); o.start();
      this.engine = { o, g, f };
    } catch (e) { this.ctx = null; }
  },
  toggle() { this.on = !this.on; if (this.ctx) this.master.gain.value = this.on ? 0.6 : 0; return this.on; },
  tone(freq, t, dur, vol, type, to) {
    const a = this.ctx; if (!a) return;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  },
  update(night, roadDist, riding, speed) {
    const a = this.ctx; if (!a) return;
    const t = a.currentTime;
    this.traffic.gain.value = 0.03 + 0.32 * clamp(1 - roadDist / 70, 0, 1);
    this.wind.gain.value = 0.012 + 0.008 * Math.sin(t * 0.3);
    if (night < 0.5 && t > this.nextBird) {
      this.nextBird = t + 0.8 + Math.random() * 4;
      const base = 2200 + Math.random() * 2200, n = 2 + (Math.random() * 4 | 0);
      for (let i = 0; i < n; i++) this.tone(base * (1 + Math.random() * 0.12), t + i * 0.11, 0.08, 0.035, 'sine', base * (0.75 + Math.random() * 0.6));
    }
    if (night > 0.5 && t > this.nextCricket) {
      this.nextCricket = t + 0.5 + Math.random() * 0.5;
      for (let i = 0; i < 5; i++) this.tone(4300, t + i * 0.045, 0.03, 0.022);
    }
    this.engine.g.gain.value = riding ? 0.05 + speed * 0.006 : 0;
    this.engine.o.frequency.value = 48 + speed * 9;
    this.engine.f.frequency.value = 300 + speed * 90;
  },
  step(hard) {
    const a = this.ctx; if (!a) return;
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime;
    s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = hard ? 1100 + Math.random() * 300 : 2600; f.Q.value = 0.8;
    g.gain.setValueAtTime(hard ? 0.22 : 0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + 0.1);
  },
  ding() { const a = this.ctx; if (!a) return; const t = a.currentTime; this.tone(880, t, 0.14, 0.12); this.tone(1320, t + 0.09, 0.22, 0.11); },
  coin() { const a = this.ctx; if (!a) return; const t = a.currentTime; this.tone(1568, t, 0.08, 0.07, 'square'); this.tone(2093, t + 0.07, 0.2, 0.06, 'square'); },
  meow() { const a = this.ctx; if (!a) return; const t = a.currentTime; this.tone(620, t, 0.18, 0.09, 'triangle', 900); this.tone(880, t + 0.16, 0.3, 0.08, 'triangle', 480); },
  no() { const a = this.ctx; if (!a) return; this.tone(220, a.currentTime, 0.2, 0.1, 'square', 160); }
};
