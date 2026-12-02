// Synthesised sound: countdown beeps, a two-oscillator engine hum that follows speed,
// skid noise and a collision thud. No audio files, no network. Everything is guarded:
// audio only starts after a user gesture, and a headless browser simply stays silent.
export function createAudio() {
  let ctx = null;
  let master = null;
  let engine = null;
  let engineGain = null;
  let skidSrc = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 60;
      const engine2 = ctx.createOscillator();
      engine2.type = 'square';
      engine2.frequency.value = 30;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engine.connect(engineGain);
      engine2.connect(engineGain);
      engineGain.connect(master);
      engine.start();
      engine2.start();
      // Skid: looped filtered noise. The buffer is filled from a fixed seed, never
      // from unseeded randomness, so nothing in the game depends on it.
      const len = ctx.sampleRate * 0.5;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let a = 123456789;
      for (let i = 0; i < len; i += 1) {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        data[i] = (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
      }
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buf;
      skidSrc.loop = true;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = 900;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(filt);
      filt.connect(skidGain);
      skidGain.connect(master);
      skidSrc.start();
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function beep(freq, dur, when) {
    if (!ctx || muted) return;
    try {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.5, ctx.currentTime + when);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + dur);
      o.connect(g);
      g.connect(master);
      o.start(ctx.currentTime + when);
      o.stop(ctx.currentTime + when + dur + 0.05);
    } catch { /* silent */ }
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    setMuted(m) {
      muted = m;
      if (master) master.gain.value = m ? 0 : 0.5;
    },
    isMuted() { return muted; },
    countdown(final) {
      ensure();
      beep(final ? 880 : 440, final ? 0.5 : 0.18, 0);
    },
    engine(speed01, drifting) {
      if (!ctx || muted) return;
      try {
        engineGain.gain.value = 0.05 + speed01 * 0.08;
        engine.frequency.value = 55 + speed01 * 160;
        if (skidGain) skidGain.gain.value = drifting ? 0.12 : 0;
      } catch { /* silent */ }
    },
    thud() {
      if (!ctx || muted) return;
      try {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.setValueAtTime(120, ctx.currentTime);
        o.frequency.exponentialRampToValueAtTime(40, ctx.currentTime + 0.15);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.6, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
        o.connect(g); g.connect(master);
        o.start(); o.stop(ctx.currentTime + 0.2);
      } catch { /* silent */ }
    },
  };
}
