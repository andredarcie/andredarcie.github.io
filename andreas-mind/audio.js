// ============================================================
//  ÁUDIO PROCEDURAL (Web Audio API) — USP Match, impactos metálicos,
//  chiado de barril inflamado, explosão, passos e pulo estilo HL2.
// ============================================================

export function createHL2Audio() {
  let ctx = null, master = null;

  let unlocked = false;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.ratio.value = 5;
      master = ctx.createGain();
      master.gain.value = 0.72;
      master.connect(comp).connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    // Desbloqueio obrigatório no iOS Safari: toca 1 sample silencioso dentro do gesto do usuário
    if (!unlocked && ctx) {
      try {
        const silent = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = silent;
        src.connect(ctx.destination);
        src.start(0);
        unlocked = true;
      } catch {}
    }
    return ctx;
  }

  function noiseBuffer(dur, fn) {
    const c = ensure(); if (!c) return null;
    const len = Math.ceil(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = fn(i / c.sampleRate, Math.random() * 2 - 1);
    return buf;
  }

  function playBuf(buf, gainVal = 0.6, rate = 1, filterFreq = 0, filterType = 'lowpass') {
    const c = ensure(); if (!c || !buf) return;
    const src = c.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = c.createGain();
    g.gain.value = gainVal;
    if (filterFreq > 0) {
      const f = c.createBiquadFilter();
      f.type = filterType; f.frequency.value = filterFreq;
      src.connect(f).connect(g).connect(master);
    } else {
      src.connect(g).connect(master);
    }
    src.start();
  }

  // Som característico seco e metálico da 9mm USP Match do HL2
  function pistolShot() {
    const c = ensure(); if (!c) return;
    const buf = noiseBuffer(0.24, (t, w) => {
      const snap = w * Math.exp(-t * 52) * 1.1;
      const punch = Math.sin(2 * Math.PI * (190 * Math.exp(-t * 16) + 55) * t) * Math.exp(-t * 28) * 0.9;
      const tail = w * Math.exp(-t * 14) * 0.25;
      return Math.tanh((snap + punch + tail) * 1.4);
    });
    playBuf(buf, 0.78, 0.96 + Math.random() * 0.08, 4200, 'lowpass');
  }

  function dryFire() {
    const c = ensure(); if (!c) return;
    const buf = noiseBuffer(0.04, (t, w) => (w * 0.6 + Math.sin(2 * Math.PI * 2400 * t) * 0.5) * Math.exp(-t * 140));
    playBuf(buf, 0.35, 1.0, 3200, 'bandpass');
  }

  function reload() {
    const c = ensure(); if (!c) return;
    // 3 cliques temporizados durante 1.43s: ejeção do pente, encaixe, puxada do ferrolho
    const clicks = [
      [0.12, 1600, 0.22],
      [0.72, 1100, 0.28],
      [1.14, 2400, 0.30],
    ];
    for (const [delay, freq, vol] of clicks) {
      const buf = noiseBuffer(0.06, (t, w) => (w * 0.5 + Math.sin(2 * Math.PI * freq * t) * 0.5) * Math.exp(-t * 95));
      const src = c.createBufferSource();
      src.buffer = buf;
      const g = c.createGain(); g.gain.value = vol;
      src.connect(g).connect(master);
      src.start(c.currentTime + delay);
    }
  }

  // Impacto metálico oco nos barris
  function metalHit(pitch = 1) {
    const c = ensure(); if (!c) return;
    const f1 = (380 + Math.random() * 60) * pitch;
    const f2 = f1 * 2.13, f3 = f1 * 3.41;
    const buf = noiseBuffer(0.28, (t, w) => {
      const clang = (Math.sin(2*Math.PI*f1*t)*0.5 + Math.sin(2*Math.PI*f2*t)*0.32 + Math.sin(2*Math.PI*f3*t)*0.18) * Math.exp(-t * 14);
      const ping = w * Math.exp(-t * 90) * 0.6;
      return Math.tanh((clang + ping) * 1.2);
    });
    playBuf(buf, 0.52, 1.0);
  }

  // Impacto em concreto/parede
  function concreteHit() {
    const c = ensure(); if (!c) return;
    const buf = noiseBuffer(0.09, (t, w) => w * Math.exp(-t * 58));
    playBuf(buf, 0.30, 0.9 + Math.random() * 0.2, 2100, 'bandpass');
  }

  // Chiado de gás/fogo antes do barril vermelho explodir
  function barrelHiss() {
    const c = ensure(); if (!c) return;
    const buf = noiseBuffer(1.15, (t, w) => w * (1 - Math.exp(-t * 12)) * Math.exp(-t * 0.7));
    playBuf(buf, 0.26, 1.0, 2800, 'highpass');
  }

  // Explosão pesada de barril HL2
  function explosion() {
    const c = ensure(); if (!c) return;
    const buf = noiseBuffer(1.35, (t, w) => {
      const boom = Math.sin(2 * Math.PI * (95 * Math.exp(-t * 4.5) + 28) * t) * Math.exp(-t * 3.2) * 1.3;
      const blast = w * Math.exp(-t * 2.6) * 1.1;
      const crack = w * Math.exp(-t * 28) * 0.9;
      return Math.tanh((boom + blast + crack) * 1.5);
    });
    playBuf(buf, 0.95, 0.95 + Math.random() * 0.1, 1400, 'lowpass');
  }

  function footstep(side, speed) {
    const c = ensure(); if (!c) return;
    const buf = noiseBuffer(0.11, (t, w) => {
      const thud = Math.sin(2 * Math.PI * (115 + side * 8) * t) * Math.exp(-t * 42) * 0.4;
      const grit = w * Math.exp(-t * 65) * 0.55;
      return thud + grit;
    });
    const vol = Math.min(0.42, 0.14 + (speed / 320) * 0.24);
    playBuf(buf, vol, 0.95 + Math.random() * 0.12, 1600, 'lowpass');
  }

  function land(impactVel) {
    const c = ensure(); if (!c) return;
    const buf = noiseBuffer(0.15, (t, w) => (Math.sin(2 * Math.PI * 82 * t) * 0.7 + w * 0.5) * Math.exp(-t * 28));
    playBuf(buf, Math.min(0.6, 0.2 + impactVel / 700), 1.0, 900, 'lowpass');
  }

  return { ensure, pistolShot, dryFire, reload, metalHit, concreteHit, barrelHiss, explosion, footstep, land };
}
