// Motor de áudio procedural 100% WebAudio (zero arquivos externos, carga instantânea)

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.started = false;
    this.noiseBuffer = null;

    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineFilter = null;
    this.engineGain = null;

    this.screechGain = null;
    this.nitroGain = null;
    this.sirenOsc = null;
    this.sirenGain = null;

    this.musicTimer = 0;
    this.musicStep = 0;
  }

  unlock() {
    if (this.started) {
      if (this.ctx && ['suspended','interrupted'].includes(this.ctx.state)) this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    this.ctx = new AC();
    this.started = true;

    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.42;
    this.master.connect(this.ctx.destination);

    // Buffer de ruído branco reutilizável para explosões, derrapagem, sangue e nitro
    const sr = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, sr * 2, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;

    this._setupContinuousLayers();
  }

  _setupContinuousLayers() {
    const ctx = this.ctx;

    // 1. Motor contínuo (sawtooth + sub triangle -> filtro passa-baixa)
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 260;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOsc1 = ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 55;

    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineOsc2.frequency.value = 110;

    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc1.start();
    this.engineOsc2.start();

    // 2. Chiado de pneu (drift)
    const screechSrc = ctx.createBufferSource();
    screechSrc.buffer = this.noiseBuffer;
    screechSrc.loop = true;
    const screechBP = ctx.createBiquadFilter();
    screechBP.type = 'bandpass';
    screechBP.frequency.value = 2150;
    screechBP.Q.value = 6.5;
    this.screechGain = ctx.createGain();
    this.screechGain.gain.value = 0;
    screechSrc.connect(screechBP);
    screechBP.connect(this.screechGain);
    this.screechGain.connect(this.master);
    screechSrc.start();

    // 3. Rugido de NITRO
    const nitroSrc = ctx.createBufferSource();
    nitroSrc.buffer = this.noiseBuffer;
    nitroSrc.loop = true;
    const nitroLP = ctx.createBiquadFilter();
    nitroLP.type = 'bandpass';
    nitroLP.frequency.value = 520;
    nitroLP.Q.value = 1.2;
    this.nitroGain = ctx.createGain();
    this.nitroGain.gain.value = 0;
    nitroSrc.connect(nitroLP);
    nitroLP.connect(this.nitroGain);
    this.nitroGain.connect(this.master);
    nitroSrc.start();

    // 4. Sirene policial distante
    this.sirenOsc = ctx.createOscillator();
    this.sirenOsc.type = 'triangle';
    this.sirenOsc.frequency.value = 660;
    this.sirenGain = ctx.createGain();
    this.sirenGain.gain.value = 0;
    this.sirenOsc.connect(this.sirenGain);
    this.sirenGain.connect(this.master);
    this.sirenOsc.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }

  updateContinuous(dt, playing, speed, isNitro, driftAmount, nearestCopDist, chaosLevel) {
    if (!this.started || !this.ctx) return;
    const now = this.ctx.currentTime;

    if (!playing) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.screechGain.gain.setTargetAtTime(0, now, 0.05);
      this.nitroGain.gain.setTargetAtTime(0, now, 0.05);
      this.sirenGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    // RPM do motor
    const rpmNorm = Math.min(1.3, speed / 54);
    const freq = 48 + rpmNorm * 135 + (isNitro ? 40 : 0);
    this.engineOsc1.frequency.setTargetAtTime(freq, now, 0.04);
    this.engineOsc2.frequency.setTargetAtTime(freq * 1.99, now, 0.04);
    this.engineFilter.frequency.setTargetAtTime(220 + rpmNorm * 820 + (isNitro ? 400 : 0), now, 0.04);
    this.engineGain.gain.setTargetAtTime(0.11 + rpmNorm * 0.09, now, 0.05);

    // Derrapagem
    this.screechGain.gain.setTargetAtTime(driftAmount > 0.3 ? (driftAmount - 0.25) * 0.16 : 0, now, 0.04);

    // Nitro
    this.nitroGain.gain.setTargetAtTime(isNitro ? 0.22 : 0, now, 0.04);

    // Sirene policial modulada pela proximidade
    if (nearestCopDist < 65) {
      const prox = Math.max(0, 1 - nearestCopDist / 65);
      const wail = 640 + Math.sin(now * 9.5) * 210;
      this.sirenOsc.frequency.setTargetAtTime(wail, now, 0.03);
      this.sirenGain.gain.setTargetAtTime(prox * prox * 0.075, now, 0.06);
    } else {
      this.sirenGain.gain.setTargetAtTime(0, now, 0.1);
    }

    // Linha de baixo synth frenética a 150 BPM
    this._updateMusicPulse(dt, chaosLevel);
  }

  _updateMusicPulse(dt, chaosLevel) {
    if (this.muted) return;
    const stepDur = chaosLevel >= 4 ? 0.095 : 0.105; // ~143-158 BPM em semicolcheias
    this.musicTimer += dt;
    if (this.musicTimer < stepDur) return;
    this.musicTimer -= stepDur;

    const pattern = [55, 55, 65.4, 55, 73.4, 55, 82.4, 73.4, 55, 55, 65.4, 82.4, 98, 82.4, 73.4, 65.4];
    const freq = pattern[this.musicStep % pattern.length] * (chaosLevel >= 5 ? 1.122 : 1.0);
    const isKick = this.musicStep % 4 === 0;
    this.musicStep++;

    const ctx = this.ctx;
    const t = ctx.currentTime;

    // Baixo sintético pulsante
    const osc = ctx.createOscillator();
    const flt = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(480 + chaosLevel * 70, t);
    flt.frequency.exponentialRampToValueAtTime(140, t + 0.09);
    g.gain.setValueAtTime(0.085, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
    osc.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.1);

    // Bumbo eletrônico no tempo forte
    if (isKick) {
      const k = ctx.createOscillator();
      const kg = ctx.createGain();
      k.type = 'sine';
      k.frequency.setValueAtTime(135, t);
      k.frequency.exponentialRampToValueAtTime(38, t + 0.1);
      kg.gain.setValueAtTime(0.16, t);
      kg.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      k.connect(kg);
      kg.connect(this.master);
      k.start(t);
      k.stop(t + 0.12);
    }
  }

  // Splat úmido + crunch de osso + sub-pancada (escala o tom no combo!)
  playGoreSplat(combo = 1) {
    if (!this.started || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    // Ruído úmido filtrado
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(900 + Math.min(combo, 10) * 80, t);
    bp.frequency.exponentialRampToValueAtTime(220, t + 0.18);
    bp.Q.value = 1.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.45, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.master);
    src.start(t, Math.random() * 0.5, 0.22);

    // Pancada seca no peito
    const thud = ctx.createOscillator();
    const tg = ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(170, t);
    thud.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    tg.gain.setValueAtTime(0.38, t);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    thud.connect(tg);
    tg.connect(this.master);
    thud.start(t);
    thud.stop(t + 0.14);
  }

  // Explosão massiva com sub-bass + rugido grave
  playExplosion(scale = 1.0) {
    if (!this.started || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const dur = Math.min(1.2, 0.55 + scale * 0.3);

    // Sub-grave descendo
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(115, t);
    sub.frequency.exponentialRampToValueAtTime(26, t + dur * 0.7);
    sg.gain.setValueAtTime(Math.min(0.8, 0.55 * scale), t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.75);
    sub.connect(sg);
    sg.connect(this.master);
    sub.start(t);
    sub.stop(t + dur * 0.8);

    // Estouro de ruído
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1600, t);
    lp.frequency.exponentialRampToValueAtTime(120, t + dur);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(Math.min(0.75, 0.48 * scale), t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.master);
    src.start(t, Math.random() * 0.4, dur + 0.05);
  }

  playCrash(intensity = 0.6) {
    if (!this.started || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(750, t);
    bp.frequency.exponentialRampToValueAtTime(180, t + 0.22);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.4 * intensity, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.master);
    src.start(t, Math.random() * 0.5, 0.25);
  }

  playPropSmash() {
    if (!this.started || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(1400, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.master);
    src.start(t, Math.random() * 0.6, 0.15);
  }

  playDelivery() {
    if (!this.started || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(f, t + idx * 0.055);
      g.gain.setValueAtTime(0.16, t + idx * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.055 + 0.22);
      o.connect(g);
      g.connect(this.master);
      o.start(t + idx * 0.055);
      o.stop(t + idx * 0.055 + 0.24);
    });
  }

  playThrow() {
    if (!this.started || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(280, t);
    o.frequency.exponentialRampToValueAtTime(760, t + 0.14);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.17);
  }

  playJump() {
    if (!this.started || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(520, t + 0.22);
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.25);
  }

  playAirstrikeWhistle() {
    if (!this.started || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(1300, t);
    o.frequency.exponentialRampToValueAtTime(340, t + 0.75);
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.78);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.8);
  }

  playRevive() {
    if (!this.started || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    [330, 440, 554, 659, 880].forEach((f, idx) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f, t + idx * 0.05);
      g.gain.setValueAtTime(0.18, t + idx * 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.05 + 0.3);
      o.connect(g);
      g.connect(this.master);
      o.start(t + idx * 0.05);
      o.stop(t + idx * 0.05 + 0.32);
    });
  }
}
