// sfxdesign.js — o desenho de cada efeito sonoro. NÃO toca no jogo: serve só para "gravar" cada
// efeito uma vez (OfflineAudioContext) e virar amostra ADPCM na RAM de som do SPU (spu.js).
export const SFX = {};
let NOISE = null;

function noiseBuf(ctx) {
  if (NOISE && NOISE.sampleRate === ctx.sampleRate) return NOISE;
  const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  NOISE = b;
  return b;
}
function noise(ctx, t, dur) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf(ctx);
  s.loop = true;
  s.start(t, Math.random() * 1.5);
  s.stop(t + dur + 0.05);
  return s;
}
function env(ctx, t, a, peak, dec, end = 0.0001) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(Math.max(end, 0.0001), t + a + dec);
  return g;
}
function filt(ctx, type, f, q = 1) {
  const b = ctx.createBiquadFilter();
  b.type = type; b.frequency.value = f; b.Q.value = q;
  return b;
}
function osc(ctx, type, f, t, dur) {
  const o = ctx.createOscillator();
  o.type = type; o.frequency.setValueAtTime(f, t);
  o.start(t); o.stop(t + dur + 0.05);
  return o;
}
const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; };
const rnd = (a, b) => a + Math.random() * (b - a);

SFX.swing = (ctx, out, t, o = {}) => {
  const heavy = o.heavy;
  const d = heavy ? 0.42 : 0.26;
  const f = filt(ctx, 'bandpass', heavy ? 300 : 600, 1.3);
  f.frequency.setValueAtTime(heavy ? 250 : 500, t);
  f.frequency.exponentialRampToValueAtTime(heavy ? 1300 : 1900, t + d * 0.45);
  f.frequency.exponentialRampToValueAtTime(heavy ? 400 : 700, t + d);
  chain(noise(ctx, t, d), f, env(ctx, t, d * 0.35, heavy ? 0.55 : 0.4, d * 0.65), out);
};

SFX.hitFlesh = (ctx, out, t, o = {}) => {
  const k = o.big ? 1.4 : 1;
  const th = osc(ctx, 'sine', rnd(85, 110) / k, t, 0.2);
  th.frequency.exponentialRampToValueAtTime(40, t + 0.16);
  chain(th, env(ctx, t, 0.004, 0.8, 0.18), out);
  chain(noise(ctx, t, 0.25), filt(ctx, 'lowpass', 1100 / k, 0.8), env(ctx, t, 0.003, 0.55, 0.2 * k), out);
  chain(noise(ctx, t, 0.06), filt(ctx, 'bandpass', 2600, 2), env(ctx, t, 0.002, 0.25, 0.05), out);
  // estalo molhado
  const w = filt(ctx, 'bandpass', 700, 6);
  w.frequency.setValueAtTime(900, t + 0.03);
  w.frequency.exponentialRampToValueAtTime(300, t + 0.22);
  chain(noise(ctx, t + 0.03, 0.22), w, env(ctx, t + 0.03, 0.01, 0.5, 0.2), out);
};

SFX.gore = (ctx, out, t) => {
  SFX.hitFlesh(ctx, out, t, { big: true });
  const lfo = osc(ctx, 'sine', 17, t, 0.9);
  const lg = ctx.createGain(); lg.gain.value = 500;
  const f = filt(ctx, 'lowpass', 700, 4);
  chain(lfo, lg);
  lg.connect(f.frequency);
  chain(noise(ctx, t + 0.05, 0.9), f, env(ctx, t + 0.05, 0.05, 0.4, 0.8), out);
};

SFX.clang = (ctx, out, t) => {
  for (const [f, a, d] of [[523, 0.3, 0.6], [1131, 0.22, 0.45], [1787, 0.14, 0.35], [2633, 0.06, 0.25], [3311, 0.03, 0.18]]) {
    chain(osc(ctx, 'sine', f * rnd(0.97, 1.03), t, d), env(ctx, t, 0.003, a, d), out);
  }
  // estalo do golpe: 5 ms e sem o agudo extremo (com o limitador da gravação virava clique)
  chain(noise(ctx, t, 0.05), filt(ctx, 'bandpass', 3200, 1.2), env(ctx, t, 0.005, 0.28, 0.04), out);
  chain(noise(ctx, t, 0.15), filt(ctx, 'lowpass', 400), env(ctx, t, 0.003, 0.4, 0.12), out);
};

SFX.step = (ctx, out, t, o = {}) => {
  const s = o.surface || 'stone';
  const f = s === 'stone' ? 1600 : s === 'grass' ? 900 : 650;
  chain(noise(ctx, t, 0.09), filt(ctx, 'lowpass', f * rnd(0.8, 1.2), 0.7), env(ctx, t, 0.004, (o.vol ?? 0.18) * (s === 'stone' ? 1 : 1.2), 0.07), out);
  if (s === 'stone') chain(osc(ctx, 'sine', rnd(120, 160), t, 0.05), env(ctx, t, 0.002, 0.08, 0.04), out);
};

SFX.thud = (ctx, out, t, o = {}) => {
  const s = o.size ?? 1;
  const b = osc(ctx, 'sine', 70 / s, t, 0.4 * s);
  b.frequency.exponentialRampToValueAtTime(30, t + 0.35 * s);
  chain(b, env(ctx, t, 0.005, 0.8, 0.35 * s), out);
  chain(noise(ctx, t, 0.3 * s), filt(ctx, 'lowpass', 500, 0.7), env(ctx, t, 0.004, 0.5, 0.25 * s), out);
};

// voz morta: dente-de-serra com vibrato passando por dois formantes
function voice(ctx, out, t, f0, f1, dur, formants, vol, vib = 5) {
  const o = osc(ctx, 'sawtooth', f0, t, dur);
  o.frequency.linearRampToValueAtTime(f1, t + dur);
  const v = osc(ctx, 'sine', vib, t, dur);
  const vg = ctx.createGain(); vg.gain.value = f0 * 0.04;
  v.connect(vg); vg.connect(o.frequency);
  const g = env(ctx, t, dur * 0.25, vol, dur * 0.75);
  const sum = ctx.createGain(); sum.gain.value = 1;
  for (const [ff, q, a] of formants) {
    const f = filt(ctx, 'bandpass', ff, q);
    const ga = ctx.createGain(); ga.gain.value = a;
    chain(o, f, ga, sum);
  }
  chain(sum, g, out);
  chain(noise(ctx, t, dur), filt(ctx, 'bandpass', 1400, 1.5), env(ctx, t, dur * 0.3, vol * 0.25, dur * 0.7), out);
}

SFX.groan = (ctx, out, t) => voice(ctx, out, t, rnd(85, 115), rnd(70, 90), rnd(0.8, 1.3), [[480, 6, 1.2], [1050, 8, 0.6], [2400, 10, 0.2]], 0.55);
SFX.scream = (ctx, out, t) => voice(ctx, out, t, rnd(190, 230), 80, 0.9, [[750, 5, 1.3], [1250, 6, 0.8], [2600, 8, 0.3]], 0.6, 9);
SFX.growl = (ctx, out, t) => {
  voice(ctx, out, t, 52, 44, 1.5, [[320, 4, 1.6], [700, 5, 0.8], [1800, 6, 0.2]], 0.8, 3);
  voice(ctx, out, t, 78, 60, 1.4, [[420, 4, 0.8], [900, 5, 0.4]], 0.4, 4);
};
SFX.hurt = (ctx, out, t) => voice(ctx, out, t, rnd(130, 150), 95, 0.28, [[600, 4, 1.4], [1200, 5, 0.6]], 0.55, 2);

SFX.rattle = (ctx, out, t) => {
  for (let i = 0; i < 10; i++) {
    const tt = t + i * rnd(0.03, 0.06);
    chain(noise(ctx, tt, 0.03), filt(ctx, 'bandpass', rnd(2200, 3800), 5), env(ctx, tt, 0.003, rnd(0.2, 0.4), 0.025), out);
  }
};

SFX.bones = (ctx, out, t) => {
  SFX.rattle(ctx, out, t);
  // estalos de osso: ataque de 7 ms e faixa de 2,4 kHz (mais seco que isso vira clique digital)
  for (let i = 0; i < 4; i++) chain(noise(ctx, t + i * 0.08, 0.05), filt(ctx, 'bandpass', 2400, 1.3), env(ctx, t + i * 0.08, 0.007, 0.45, 0.05), out);
  SFX.thud(ctx, out, t + 0.25, { size: 0.6 });
};

SFX.chew = (ctx, out, t) => {
  for (let i = 0; i < 3; i++) {
    const tt = t + i * rnd(0.18, 0.28);
    const f = filt(ctx, 'bandpass', rnd(500, 900), 4);
    chain(noise(ctx, tt, 0.15), f, env(ctx, tt, 0.01, 0.35, 0.12), out);
  }
};

SFX.drink = (ctx, out, t) => {
  for (let i = 0; i < 3; i++) {
    const tt = t + i * 0.26;
    const o = osc(ctx, 'sine', 190, tt, 0.12);
    o.frequency.exponentialRampToValueAtTime(110, tt + 0.1);
    chain(o, env(ctx, tt, 0.01, 0.35, 0.1), out);
    chain(noise(ctx, tt, 0.1), filt(ctx, 'lowpass', 500), env(ctx, tt, 0.01, 0.15, 0.08), out);
  }
};

SFX.kindle = (ctx, out, t) => {
  const f = filt(ctx, 'lowpass', 200, 1);
  f.frequency.setValueAtTime(200, t);
  f.frequency.exponentialRampToValueAtTime(3500, t + 1.0);
  f.frequency.exponentialRampToValueAtTime(600, t + 2.2);
  chain(noise(ctx, t, 2.4), f, env(ctx, t, 0.9, 0.5, 1.4), out);
  for (const fr of [73.4, 110, 146.8, 220]) chain(osc(ctx, 'triangle', fr, t + 0.3, 4.2), env(ctx, t + 0.3, 1.4, 0.13, 2.8), out);
};

SFX.death = (ctx, out, t) => {
  const b = osc(ctx, 'sine', 55, t, 3);
  b.frequency.exponentialRampToValueAtTime(28, t + 2.5);
  chain(b, env(ctx, t, 0.01, 0.9, 2.8), out);
  for (const fr of [73.4, 77.8, 110, 116.5]) chain(osc(ctx, 'sawtooth', fr, t + 0.2, 5), filt(ctx, 'lowpass', 380, 0.8), env(ctx, t + 0.2, 1.2, 0.07, 3.8), out);
};

SFX.bell = (ctx, out, t, o = {}) => {
  const base = o.f ?? 196;
  const parts = [[0.5, 0.25, 5], [1, 0.3, 4], [1.183, 0.18, 3], [1.506, 0.14, 2.6], [2, 0.12, 2.2], [2.514, 0.07, 1.6], [2.662, 0.06, 1.4], [3.011, 0.05, 1.1]];
  for (const [m, a, d] of parts) chain(osc(ctx, 'sine', base * m * (o.cracked ? rnd(0.985, 1.015) : 1), t, d), env(ctx, t, 0.003, a * (o.vol ?? 1), d), out);
  chain(noise(ctx, t, 0.05), filt(ctx, 'bandpass', 1500, 2), env(ctx, t, 0.003, 0.3, 0.04), out);
};

SFX.crow = (ctx, out, t) => {
  for (let k = 0; k < 2; k++) {
    const tt = t + k * 0.32;
    const o = osc(ctx, 'sawtooth', rnd(560, 650), tt, 0.24);
    o.frequency.exponentialRampToValueAtTime(380, tt + 0.22);
    const am = osc(ctx, 'square', 45, tt, 0.24);
    const ag = ctx.createGain(); ag.gain.value = 0.5;
    const vca = ctx.createGain(); vca.gain.value = 0.5;
    am.connect(ag); ag.connect(vca.gain);
    chain(o, filt(ctx, 'bandpass', 1300, 3), vca, env(ctx, tt, 0.02, 0.4, 0.2), out);
  }
};

SFX.pickup = (ctx, out, t) => {
  for (const [f, d] of [[880, 0], [1320, 0.07], [1760, 0.14]]) chain(osc(ctx, 'triangle', f, t + d, 0.5), env(ctx, t + d, 0.005, 0.12, 0.45), out);
};

SFX.locked = (ctx, out, t) => {
  for (let i = 0; i < 3; i++) SFX.clang(ctx, out, t + i * 0.11);
};

SFX.door = (ctx, out, t) => {
  const o = osc(ctx, 'sawtooth', 60, t, 2.2);
  o.frequency.linearRampToValueAtTime(45, t + 2);
  chain(o, filt(ctx, 'bandpass', 300, 8), env(ctx, t, 0.3, 0.35, 1.8), out);
  chain(noise(ctx, t, 2.2), filt(ctx, 'lowpass', 300), env(ctx, t, 0.4, 0.3, 1.8), out);
  SFX.thud(ctx, out, t + 2.0, { size: 1.6 });
};

SFX.slam = (ctx, out, t) => {
  SFX.thud(ctx, out, t, { size: 2 });
  chain(noise(ctx, t, 0.8), filt(ctx, 'lowpass', 900), env(ctx, t, 0.005, 0.5, 0.7), out);
};

SFX.rise = (ctx, out, t) => {
  chain(noise(ctx, t, 1.4), filt(ctx, 'lowpass', 500, 1), env(ctx, t, 0.4, 0.4, 1.0), out);
  SFX.rattle(ctx, out, t + 0.5);
};


// crepitar da fogueira em loop de 1 s (vira amostra com loop na RAM de som)
SFX.fireLoop = (ctx, out, t) => {
  const g = ctx.createGain();
  g.gain.value = 0.32;
  chain(noise(ctx, t, 1.1), filt(ctx, 'bandpass', 850, 0.45), g, out);
  for (let i = 0; i < 26; i++) {
    const tt = t + Math.random() * 0.98;
    chain(noise(ctx, tt, 0.03), filt(ctx, 'bandpass', rnd(1500, 4200), 1.2), env(ctx, tt, 0.003, rnd(0.15, 0.6), 0.02), out);
  }
};

// ---------- os Desenterrados (zumbis) ----------
// voz podre: dente-de-serra grave com tremor irregular, garganta áspera (AM rápida) e formantes
const ZLOUD = 1.8; // ganho geral das vozes de zumbi (medido contra o rosnado e os golpes)
function zvoice(ctx, out, t, o) {
  const dur = o.dur, att = o.att ?? dur * 0.2;
  const v = ctx.createOscillator();
  v.type = 'sawtooth';
  const N = 48, curve = new Float32Array(N);
  let j = 0;
  for (let i = 0; i < N; i++) {
    const k = i / (N - 1);
    j = j * 0.7 + (Math.random() - 0.5) * o.jitter;
    curve[i] = Math.max(25, (o.f0 + (o.f1 - o.f0) * Math.pow(k, o.curve ?? 1)) * (1 + j));
  }
  v.frequency.setValueCurveAtTime(curve, t, dur);
  v.start(t); v.stop(t + dur + 0.05);
  const am = ctx.createGain();
  am.gain.value = 1 - o.rasp * 0.5;
  const lfo = ctx.createOscillator();
  lfo.type = 'square'; lfo.frequency.value = o.raspHz;
  const lg = ctx.createGain(); lg.gain.value = o.rasp * 0.5;
  lfo.connect(lg); lg.connect(am.gain);
  lfo.start(t); lfo.stop(t + dur + 0.05);
  v.connect(am);
  const sum = ctx.createGain();
  for (const [ff, q, a] of o.formants) {
    const f = filt(ctx, 'bandpass', ff, q), ga = ctx.createGain();
    ga.gain.value = a;
    am.connect(f); f.connect(ga); ga.connect(sum);
  }
  chain(sum, env(ctx, t, att, o.vol * ZLOUD, Math.max(0.05, dur - att)), out);
  chain(noise(ctx, t, dur), filt(ctx, 'bandpass', o.breathF ?? 1600, 1.2), env(ctx, t, dur * 0.3, o.vol * ZLOUD * (o.breath ?? 0.3), dur * 0.7), out);
}

// borbulhar de sangue na garganta: ruído grave em rajadas
function gurgle(ctx, out, t, dur, vol, rate = 18) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  for (let k = 0; k < dur * rate; k++) {
    const tt = t + k / rate;
    g.gain.linearRampToValueAtTime(vol * ZLOUD * (0.35 + Math.random() * 0.65), tt + 0.012);
    g.gain.linearRampToValueAtTime(0, tt + 0.04);
  }
  chain(noise(ctx, t, dur), filt(ctx, 'lowpass', 520, 6), g, out);
}

const UH = [[450, 5, 1.2], [900, 6, 0.5], [2400, 8, 0.15]];
const OH = [[400, 5, 1.1], [800, 6, 0.6], [2300, 8, 0.12]];
const AH = [[800, 4, 1.2], [1300, 5, 0.8], [2800, 7, 0.3]];

SFX.zIdle1 = (ctx, out, t) => { zvoice(ctx, out, t, { f0: 95, f1: 78, dur: 1.35, jitter: 0.09, rasp: 0.6, raspHz: 38, formants: UH, vol: 0.55, att: 0.4 }); gurgle(ctx, out, t + 0.2, 1.0, 0.14); };
SFX.zIdle2 = (ctx, out, t) => zvoice(ctx, out, t, { f0: 125, f1: 68, dur: 1.2, jitter: 0.1, rasp: 0.7, raspHz: 52, formants: OH, vol: 0.5, att: 0.3, breath: 0.55 });
SFX.zAlert1 = (ctx, out, t) => {
  zvoice(ctx, out, t, { f0: 140, f1: 270, curve: 0.5, dur: 1.0, jitter: 0.12, rasp: 0.5, raspHz: 60, formants: AH, vol: 0.62, att: 0.08, breath: 0.4, breathF: 2200 });
  zvoice(ctx, out, t, { f0: 70, f1: 120, curve: 0.5, dur: 0.9, jitter: 0.1, rasp: 0.8, raspHz: 33, formants: UH, vol: 0.35, att: 0.1 });
};
// guincho agudo: a garganta rasga subindo e quebra no fim
const EE = [[500, 4, 0.8], [2100, 5, 1.1], [3000, 7, 0.45]];
SFX.zAlert2 = (ctx, out, t) => {
  zvoice(ctx, out, t, { f0: 230, f1: 410, curve: 0.35, dur: 0.85, jitter: 0.16, rasp: 0.45, raspHz: 75, formants: EE, vol: 0.5, att: 0.04, breath: 0.6, breathF: 2600 });
  zvoice(ctx, out, t + 0.05, { f0: 115, f1: 200, curve: 0.4, dur: 0.75, jitter: 0.14, rasp: 0.9, raspHz: 48, formants: AH, vol: 0.3, att: 0.05 });
};
// urro grave e longo, com a respiração entrando no fim
SFX.zAlert3 = (ctx, out, t) => {
  zvoice(ctx, out, t, { f0: 85, f1: 150, curve: 0.45, dur: 0.95, jitter: 0.12, rasp: 0.95, raspHz: 28, formants: [[600, 4, 1.3], [1000, 5, 0.8], [2400, 7, 0.2]], vol: 0.7, att: 0.06, breath: 0.35 });
  chain(noise(ctx, t + 0.8, 0.25), filt(ctx, 'bandpass', 900, 1.5), env(ctx, t + 0.8, 0.1, 0.35, 0.15), out);
};

// lamento dos ossos: um uivo oco que não é de garganta (dois senos desafinados + vento por dentro)
SFX.skWail = (ctx, out, t) => {
  const dur = 2.1;
  for (const [f0, det, a] of [[330, 1, 0.3], [330, 1.012, 0.25], [495, 0.996, 0.12]]) {
    const o = osc(ctx, 'triangle', f0 * det, t, dur);
    o.frequency.linearRampToValueAtTime(f0 * det * 1.35, t + 0.6);
    o.frequency.linearRampToValueAtTime(f0 * det * 0.8, t + dur);
    const vib = osc(ctx, 'sine', 5.5, t, dur), vg = ctx.createGain();
    vg.gain.value = 9; vib.connect(vg); vg.connect(o.frequency);
    chain(o, env(ctx, t, 0.35, a, dur - 0.35), out);
  }
  const f = filt(ctx, 'bandpass', 700, 6);
  f.frequency.linearRampToValueAtTime(1300, t + 0.6);
  f.frequency.linearRampToValueAtTime(500, t + dur);
  chain(noise(ctx, t, dur), f, env(ctx, t, 0.4, 0.5, dur - 0.4), out);
};

// ---------- armadura do jogador (a cada passo) ----------
// três camadas: placas batendo umas nas outras (parciais fora da série, como chapa de aço),
// a cota de malha chacoalhando (estalinhos agudos em cacho) e o baque do metal no acolchoado.
// Ataques de 3 ms e agudos baixos: estalo seco demais vira clique na revisão.
function armorHit(ctx, out, t, f, a, dec) {
  for (const [m, g, k] of [[1, 1, 1], [1.47, 0.55, 0.8], [2.09, 0.28, 0.6], [2.76, 0.12, 0.45]]) {
    chain(osc(ctx, 'sine', f * m * rnd(0.985, 1.015), t, dec * k + 0.02), env(ctx, t, 0.005, a * g, dec * k), out);
  }
}
function mail(ctx, out, t, dur, n, a) {
  for (let i = 0; i < n; i++) {
    // mais estalos no começo do passo, rareando
    const tt = t + dur * Math.pow(Math.random(), 1.8);
    chain(osc(ctx, 'sine', rnd(3000, 5000), tt, 0.03), env(ctx, tt, 0.003, a * rnd(0.4, 1), rnd(0.008, 0.02)), out);
  }
  chain(noise(ctx, t, dur), filt(ctx, 'bandpass', 4200, 2.5), env(ctx, t, 0.01, a * 0.9, dur * 0.8), out);
}
SFX.armor = (ctx, out, t, o = {}) => {
  const heavy = !!o.heavy;
  const f = heavy ? rnd(780, 1000) : rnd(1000, 1350);
  const hits = heavy ? 4 : 2 + (Math.random() < 0.5 ? 1 : 0);
  let tt = t + 0.006;
  for (let i = 0; i < hits; i++) {
    armorHit(ctx, out, tt, f * rnd(0.92, 1.08), (heavy ? 0.26 : 0.2) * Math.pow(0.62, i), heavy ? 0.12 : rnd(0.05, 0.08));
    tt += rnd(0.022, 0.05) * (i + 1);
  }
  mail(ctx, out, t + 0.01, heavy ? 0.3 : 0.17, heavy ? 30 : 16, heavy ? 0.06 : 0.045);
  // metal contra o gibão
  chain(noise(ctx, t, 0.08), filt(ctx, 'bandpass', heavy ? 450 : 650, 1.4), env(ctx, t, 0.004, heavy ? 0.4 : 0.26, 0.06), out);
  const b = osc(ctx, 'sine', heavy ? 120 : 150, t, 0.1);
  b.frequency.exponentialRampToValueAtTime(heavy ? 60 : 85, t + 0.08);
  chain(b, env(ctx, t, 0.004, heavy ? 0.4 : 0.2, 0.08), out);
  // couro das correias rangendo um pouco depois
  const c = osc(ctx, 'sawtooth', rnd(95, 125), t + 0.04, 0.12);
  chain(c, filt(ctx, 'bandpass', 750, 3), env(ctx, t + 0.04, 0.03, heavy ? 0.08 : 0.05, 0.09), out);
};

// ---------- ambiente (sem trilha fora do chefe: o lugar é que faz o som) ----------
// corda e madeira rangendo sob o peso de um enforcado
SFX.creak = (ctx, out, t) => {
  for (const [st, dur, f0, f1] of [[0, 0.55, 180, 120], [0.75, 0.45, 150, 210]]) {
    const tt = t + st, o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0, tt);
    o.frequency.linearRampToValueAtTime(f1, tt + dur);
    o.start(tt); o.stop(tt + dur + 0.05);
    // o "grão" do rangido: pulsos irregulares (fricção que prende e solta)
    const am = ctx.createGain(); am.gain.value = 0;
    for (let k = 0; k < dur * 38; k++) {
      const p = tt + k / 38 + Math.random() * 0.01;
      am.gain.setValueAtTime(0.6 + Math.random() * 0.4, p);
      am.gain.setValueAtTime(0.05, p + 0.008);
    }
    chain(o, am, filt(ctx, 'bandpass', 900, 3), env(ctx, tt, 0.08, 0.7, dur - 0.08), out);
  }
};
// correntes da jaula balançando
SFX.chains = (ctx, out, t) => {
  for (let i = 0; i < 7; i++) {
    const tt = t + i * rnd(0.07, 0.14) + (i > 3 ? 0.25 : 0);
    for (const m of [1, 2.76, 5.4]) chain(osc(ctx, 'sine', rnd(1900, 2600) * m * 0.6, tt, 0.25), env(ctx, tt, 0.004, 0.16 / m, rnd(0.08, 0.2)), out);
    chain(noise(ctx, tt, 0.03), filt(ctx, 'bandpass', 3400, 1.2), env(ctx, tt, 0.003, 0.2, 0.025), out);
  }
};
// gota caindo em poça (capela)
SFX.drip = (ctx, out, t) => {
  const o = osc(ctx, 'sine', 1400, t, 0.12);
  o.frequency.exponentialRampToValueAtTime(2600, t + 0.06);
  chain(o, env(ctx, t, 0.004, 0.5, 0.09), out);
  chain(noise(ctx, t, 0.02), filt(ctx, 'bandpass', 3500, 2), env(ctx, t, 0.003, 0.15, 0.015), out);
};
// moscas em cima dos corpos: zumbido que vai e volta
SFX.flies = (ctx, out, t) => {
  for (let k = 0; k < 3; k++) {
    const st = t + k * 0.3, dur = 1.1, o = osc(ctx, 'sawtooth', rnd(190, 240), st, dur);
    const w = osc(ctx, 'sine', rnd(2, 4), st, dur), wg = ctx.createGain();
    wg.gain.value = rnd(15, 30); w.connect(wg); wg.connect(o.frequency);
    const g = ctx.createGain(); g.gain.value = 0;
    g.gain.setValueAtTime(0, st);
    g.gain.linearRampToValueAtTime(0.25, st + 0.25);
    g.gain.linearRampToValueAtTime(0.1 + Math.random() * 0.15, st + 0.6);
    g.gain.linearRampToValueAtTime(0, st + dur);
    chain(o, filt(ctx, 'bandpass', 1200, 1.5), g, out);
  }
};
// trovão longe: estalo abafado e ronco que rola
SFX.thunder = (ctx, out, t) => {
  const f = filt(ctx, 'lowpass', 900, 0.7);
  f.frequency.setValueAtTime(900, t);
  f.frequency.exponentialRampToValueAtTime(160, t + 1.2);
  chain(noise(ctx, t, 3.4), f, env(ctx, t, 0.05, 0.9, 3.2), out);
  for (let k = 0; k < 5; k++) {
    const tt = t + 0.3 + k * rnd(0.3, 0.6);
    chain(noise(ctx, tt, 0.8), filt(ctx, 'lowpass', 220, 1), env(ctx, tt, 0.08, rnd(0.4, 0.7), 0.7), out);
  }
};
// ratos correndo nos escombros
SFX.rats = (ctx, out, t) => {
  for (let i = 0; i < 9; i++) {
    const tt = t + i * rnd(0.035, 0.07);
    chain(noise(ctx, tt, 0.03), filt(ctx, 'bandpass', rnd(2500, 4500), 3), env(ctx, tt, 0.002, rnd(0.2, 0.4), 0.02), out);
  }
  for (const st of [0.12, 0.45]) {
    const tt = t + st, o = osc(ctx, 'sine', rnd(3000, 3600), tt, 0.08);
    o.frequency.linearRampToValueAtTime(rnd(4000, 4600), tt + 0.06);
    chain(o, env(ctx, tt, 0.006, 0.18, 0.06), out);
  }
};
// uivo do vento entrando pelas ruínas (o ruído do chip não assovia; isso sim)
SFX.howl = (ctx, out, t) => {
  const dur = 2.5;
  for (const [f0, q, a] of [[420, 18, 1], [640, 22, 0.6]]) {
    const f = filt(ctx, 'bandpass', f0, q);
    f.frequency.setValueAtTime(f0, t);
    f.frequency.linearRampToValueAtTime(f0 * 1.25, t + 1.0);
    f.frequency.linearRampToValueAtTime(f0 * 0.85, t + dur);
    chain(noise(ctx, t, dur), f, env(ctx, t, 0.9, a * 1.4, dur - 0.9), out);
  }
};
// a fogueira pega: sopro e labareda
SFX.whoosh = (ctx, out, t) => {
  const f = filt(ctx, 'bandpass', 300, 0.8);
  f.frequency.exponentialRampToValueAtTime(1400, t + 0.35);
  f.frequency.exponentialRampToValueAtTime(500, t + 0.9);
  chain(noise(ctx, t, 1.0), f, env(ctx, t, 0.12, 0.8, 0.85), out);
  for (let i = 0; i < 10; i++) {
    const tt = t + 0.15 + Math.random() * 0.7;
    chain(noise(ctx, tt, 0.03), filt(ctx, 'bandpass', 2800, 1.1), env(ctx, tt, 0.003, rnd(0.15, 0.4), 0.02), out);
  }
};
SFX.zAttack1 = (ctx, out, t) => {
  zvoice(ctx, out, t, { f0: 100, f1: 145, curve: 0.6, dur: 0.65, jitter: 0.1, rasp: 0.8, raspHz: 45, formants: [[650, 4, 1.3], [1100, 5, 0.7], [2500, 7, 0.2]], vol: 0.75, att: 0.05 });
  chain(noise(ctx, t, 0.2), filt(ctx, 'bandpass', 1200, 1), env(ctx, t, 0.01, 0.3, 0.18), out);
};
SFX.zAttack2 = (ctx, out, t) => zvoice(ctx, out, t, { f0: 135, f1: 92, dur: 0.55, jitter: 0.12, rasp: 0.9, raspHz: 70, formants: [[550, 4, 1], [1800, 6, 0.6], [2600, 8, 0.2]], vol: 0.72, att: 0.03, breath: 0.5 });
SFX.zHurt1 = (ctx, out, t) => zvoice(ctx, out, t, { f0: 210, f1: 118, dur: 0.45, jitter: 0.1, rasp: 0.4, raspHz: 50, formants: AH, vol: 0.66, att: 0.02 });
SFX.zHurt2 = (ctx, out, t) => { zvoice(ctx, out, t, { f0: 145, f1: 88, dur: 0.4, jitter: 0.12, rasp: 0.7, raspHz: 40, formants: UH, vol: 0.62, att: 0.02 }); gurgle(ctx, out, t + 0.05, 0.35, 0.3, 24); };
SFX.zDeath = (ctx, out, t) => {
  zvoice(ctx, out, t, { f0: 130, f1: 48, curve: 1.6, dur: 1.55, jitter: 0.14, rasp: 0.8, raspHz: 30, formants: OH, vol: 0.62, att: 0.05, breath: 0.45 });
  gurgle(ctx, out, t + 0.3, 1.25, 0.4, 14);
};
// pé arrastado: raspão na terra + baque curto
function scuff(ctx, out, t, f) {
  chain(noise(ctx, t, 0.36), filt(ctx, 'bandpass', f, 1.1), env(ctx, t, 0.07, 0.4, 0.26), out);
  const b = osc(ctx, 'sine', 75, t, 0.12);
  b.frequency.exponentialRampToValueAtTime(45, t + 0.1);
  chain(b, env(ctx, t, 0.004, 0.35, 0.1), out);
}
SFX.zStep1 = (ctx, out, t) => scuff(ctx, out, t, 850);
SFX.zStep2 = (ctx, out, t) => scuff(ctx, out, t, 1250);
// comendo: carne rasgando, mastigação molhada, osso estalando
SFX.zFeed = (ctx, out, t) => {
  for (let i = 0; i < 4; i++) {
    const tt = t + i * 0.28 + Math.random() * 0.05;
    const f = filt(ctx, 'bandpass', 1100, 5);
    f.frequency.setValueAtTime(rnd(900, 1300), tt);
    f.frequency.exponentialRampToValueAtTime(rnd(300, 500), tt + 0.18);
    chain(noise(ctx, tt, 0.2), f, env(ctx, tt, 0.01, 0.85, 0.17), out);
  }
  chain(noise(ctx, t + 0.55, 0.04), filt(ctx, 'bandpass', 2600, 1.5), env(ctx, t + 0.55, 0.003, 0.75, 0.03), out);
  gurgle(ctx, out, t, 1.1, 0.2, 12);
};

// auxiliares para os outros módulos de desenho (sfxfull.js)
export { noise, env, filt, osc, chain, rnd, zvoice, gurgle, armorHit, mail, UH, OH, AH, EE };
