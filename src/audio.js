// Everything you hear is synthesized with WebAudio — no audio files.

export function createAudio() {
  let ctx = null, master = null, surfGain = null, underGain = null;
  let noiseBuf = null;
  let enabled = true;
  let underwater = false;

  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC(); } catch { return; }
    master = ctx.createGain();
    master.gain.value = enabled ? 0.9 : 0;
    master.connect(ctx.destination);

    // 2 s of brown-ish noise, reused everywhere
    noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.2;
    }

    // ---- above-water bed: waves through a slow low-pass ----
    const surfSrc = ctx.createBufferSource();
    surfSrc.buffer = noiseBuf; surfSrc.loop = true;
    const surfLP = ctx.createBiquadFilter();
    surfLP.type = 'lowpass'; surfLP.frequency.value = 620; surfLP.Q.value = 0.4;
    surfGain = ctx.createGain(); surfGain.gain.value = 0.16;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.11;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 260;
    lfo.connect(lfoGain); lfoGain.connect(surfLP.frequency);
    surfSrc.connect(surfLP); surfLP.connect(surfGain); surfGain.connect(master);
    surfSrc.start(); lfo.start();

    // ---- underwater bed: muffled rumble + sub ----
    const underSrc = ctx.createBufferSource();
    underSrc.buffer = noiseBuf; underSrc.loop = true;
    const underLP = ctx.createBiquadFilter();
    underLP.type = 'lowpass'; underLP.frequency.value = 165; underLP.Q.value = 0.7;
    underGain = ctx.createGain(); underGain.gain.value = 0.0;
    const sub = ctx.createOscillator(); sub.type = 'sine'; sub.frequency.value = 43;
    const subGain = ctx.createGain(); subGain.gain.value = 0.35;
    underSrc.connect(underLP); underLP.connect(underGain); underGain.connect(master);
    sub.connect(subGain); subGain.connect(underGain);
    underSrc.start(); sub.start();
    applyUnderwater(0.01);
  }

  function applyUnderwater(tc) {
    if (!ctx) return;
    const t = ctx.currentTime;
    surfGain.gain.setTargetAtTime(underwater ? 0.0 : 0.16, t, tc);
    underGain.gain.setTargetAtTime(underwater ? 0.9 : 0.0, t, tc);
  }

  function resume() {
    init();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function setUnderwater(u) {
    if (underwater === u) return;
    underwater = u;
    applyUnderwater(0.25);
  }
  function setEnabled(on) {
    enabled = on;
    if (ctx) master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.05);
  }
  const isEnabled = () => enabled;
  const ready = () => !!ctx && ctx.state === 'running';

  // ---- primitives ----------------------------------------------------------
  function tone({ freq, to = null, type = 'sine', dur = 0.2, gain = 0.2, delay = 0, attack = 0.01 }) {
    if (!ctx || !enabled) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  function noise({ dur = 0.2, gain = 0.2, type = 'bandpass', freq = 900, q = 1, sweepTo = null, delay = 0, attack = 0.01 }) {
    if (!ctx || !enabled) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0, Math.random() * 1.5); src.stop(t0 + dur + 0.05);
  }

  // ---- game sounds ---------------------------------------------------------
  const api = {
    resume, setUnderwater, setEnabled, isEnabled, ready,
    click() { tone({ freq: 880, type: 'sine', dur: 0.05, gain: 0.08 }); },
    splash() {
      noise({ dur: 0.4, gain: 0.55, type: 'bandpass', freq: 1300, q: 0.7, sweepTo: 320 });
      noise({ dur: 0.18, gain: 0.35, type: 'lowpass', freq: 260, q: 0.5 });
    },
    dive() {
      noise({ dur: 0.5, gain: 0.4, type: 'lowpass', freq: 900, q: 0.8, sweepTo: 120 });
    },
    bubbles(delay = 0) {
      for (let i = 0; i < 4; i++) tone({ freq: 520 + Math.random() * 400, to: 900 + Math.random() * 500, type: 'sine', dur: 0.08, gain: 0.06, delay: delay + i * 0.07 });
    },
    pryClack(freq = 400) {
      noise({ dur: 0.035, gain: 0.4, type: 'bandpass', freq: 2600, q: 2.5 });
      tone({ freq, to: freq * 0.7, type: 'triangle', dur: 0.14, gain: 0.3 });
    },
    harvest() {
      tone({ freq: 659.3, type: 'sine', dur: 0.35, gain: 0.16 });
      tone({ freq: 880.0, type: 'sine', dur: 0.5, gain: 0.14, delay: 0.09 });
    },
    bank() {
      [523.3, 659.3, 784.0].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.45, gain: 0.17, delay: i * 0.09 }));
    },
    sumbi() {
      // the haenyeo surfacing whistle: 950 → 1550 → 1150 Hz with breathy noise
      noise({ dur: 1.0, gain: 0.2, type: 'bandpass', freq: 1500, q: 1.6, sweepTo: 2200 });
      tone({ freq: 950, to: 1550, type: 'sine', dur: 0.3, gain: 0.2 });
      tone({ freq: 1550, to: 1150, type: 'sine', dur: 0.6, gain: 0.17, delay: 0.28 });
    },
    blackout() {
      tone({ freq: 110, to: 38, type: 'sine', dur: 1.3, gain: 0.45 });
      noise({ dur: 1.2, gain: 0.3, type: 'lowpass', freq: 300, q: 0.5, sweepTo: 70 });
    },
    heartbeat(strength) {
      const s = Math.max(0.05, Math.min(1, strength));
      tone({ freq: 58, to: 42, type: 'sine', dur: 0.16, gain: 0.55 * s });
      tone({ freq: 52, to: 38, type: 'sine', dur: 0.18, gain: 0.4 * s, delay: 0.17 });
    },
    juvenilePenalty() {
      tone({ freq: 220, to: 130, type: 'sawtooth', dur: 0.35, gain: 0.16 });
    },
    tide() {
      tone({ freq: 392, type: 'sine', dur: 0.5, gain: 0.1 });
      tone({ freq: 523.3, type: 'sine', dur: 0.6, gain: 0.1, delay: 0.12 });
    },
  };
  return api;
}
