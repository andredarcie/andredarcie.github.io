// music.js — os instrumentos (amostras curtas que vão para a RAM de som, como um banco "VAB")
// e a trilha em forma de sequência (como os arquivos SEQ): só notas, tocadas pelas vozes do SPU.
// 44,1 kHz desde que o limite de RAM foi liberado (antes 22 kHz)
const SR = 44100;
const L = 16800;           // 0,38 s: 100 ciclos de 262,5 Hz (dó 4) — o loop fecha certinho
const TAU = Math.PI * 2;

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// som periódico em L amostras: soma de "vozes" levemente desafinadas (coro) com espectro dado
function loopTone(cycles, amp, seed, maxF = 8000) {
  const R = rng(seed);
  const out = new Float32Array(L);
  for (const c of cycles) {
    const f0 = c * SR / L;
    for (let k = 1; k * f0 < maxF; k++) {
      const a = amp(k * f0, k);
      if (a < 0.002) continue;
      const ph = R() * TAU, w = TAU * k * c / L;
      for (let i = 0; i < L; i++) out[i] += a * Math.sin(w * i + ph);
    }
  }
  let m = 0;
  for (let i = 0; i < L; i++) m = Math.max(m, Math.abs(out[i]));
  for (let i = 0; i < L; i++) out[i] *= 0.8 / m;
  return out;
}

const norm = (out, peak) => { let m = 0; for (const v of out) m = Math.max(m, Math.abs(v)); for (let i = 0; i < out.length; i++) out[i] *= peak / (m || 1); return out; };
const formant = (f, peaks) => peaks.reduce((s, [F, B, g]) => s + g / (1 + ((f - F) / B) ** 2), 0);

export function instruments() {
  const I = {};
  // coro "ah": pulso glotal (1/k) moldado por três formantes; três cantores desafinados
  I.choir = { pcm: loopTone([99, 100, 101], (f, k) => (1 / k) * (0.15 + formant(f, [[700, 130, 1], [1220, 140, 0.55], [2600, 220, 0.3]])), 11), loop: 0, base: 60 };
  // cordas graves: serrote com o agudo caindo, dois naipes
  I.strings = { pcm: loopTone([100, 101], (f, k) => (1 / k) * Math.exp(-f / 2600) * (1 + 0.6 * formant(f, [[450, 200, 1]])), 12), loop: 0, base: 60 };
  // metais: mais harmônicos e um brilho em 1,1 kHz
  I.brass = { pcm: loopTone([100], (f, k) => Math.pow(k, -0.6) * Math.exp(-f / 4200) * (0.4 + formant(f, [[1100, 380, 1]])), 13, 9000), loop: 0, base: 60 };

  // ---- a orquestra do Carcereiro ----
  // violinos: naipe brilhante (três estantes desafinadas) com o corpo de madeira em 480 Hz/1,1 kHz/2,9 kHz
  I.violin = { pcm: loopTone([99.6, 100, 100.45], (f, k) => (1 / k) * Math.exp(-f / 7000) * (0.35 + formant(f, [[480, 180, 1], [1150, 260, 0.6], [2900, 500, 0.45]])), 21, 12000), loop: 0, base: 60 };
  // coro masculino "oh": quatro vozes graves, formantes baixos
  I.choirM = { pcm: loopTone([99.4, 100, 100.6, 101.1], (f, k) => (1 / k) * (0.1 + formant(f, [[400, 110, 1], [780, 130, 0.65], [2450, 200, 0.18]])), 22, 6000), loop: 0, base: 60 };
  // tambor grande: pele grave que desafina para baixo + o tapa da baqueta
  {
    const n = Math.floor(SR * 1.6), out = new Float32Array(n), R = rng(23);
    let ph = 0, ph2 = 0, lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      ph += TAU * 56 * (1 + 0.6 * Math.exp(-t * 22)) / SR;
      ph2 += TAU * 97 * (1 + 0.3 * Math.exp(-t * 30)) / SR;
      lp += ((R() * 2 - 1) - lp) * 0.12;
      out[i] = Math.sin(ph) * Math.exp(-t / 0.55) + 0.35 * Math.sin(ph2) * Math.exp(-t / 0.18) + lp * 1.6 * Math.exp(-t / 0.035);
    }
    for (let i = 0; i < 90; i++) out[i] *= i / 90;
    I.taiko = { pcm: norm(out, 0.9), base: 36 };
  }
  // caixa de orquestra: pele em 190 Hz + esteira chiando (ruído no médio-agudo, sem o agudo extremo)
  {
    const n = Math.floor(SR * 0.45), out = new Float32Array(n), R = rng(24);
    let ph = 0, lp = 0, lp2 = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      ph += TAU * 190 / SR;
      const w = R() * 2 - 1;
      lp += (w - lp) * 0.45; lp2 += (lp - lp2) * 0.08;
      out[i] = 0.6 * Math.sin(ph) * Math.exp(-t / 0.05) + (lp - lp2) * 1.4 * Math.exp(-t / 0.13);
    }
    for (let i = 0; i < 130; i++) out[i] *= i / 130;
    I.snare = { pcm: norm(out, 0.9), base: 60 };
  }
  // prato: ruído brilhante (até ~9 kHz) com parciais metálicos, cauda longa
  {
    const n = Math.floor(SR * 2.6), out = new Float32Array(n), R = rng(25);
    const parts = Array.from({ length: 24 }, () => [2200 + R() * 6500, R() * TAU, 0.2 + R() * 0.8]);
    let lp = 0, lp2 = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR, e = Math.exp(-t / 0.9);
      const w = R() * 2 - 1;
      lp += (w - lp) * 0.7; lp2 += (lp - lp2) * 0.15;
      let m = 0;
      for (const [f, p, a] of parts) m += a * Math.sin(TAU * f * t + p);
      out[i] = ((lp - lp2) * 1.2 + m * 0.025) * e;
    }
    for (let i = 0; i < 220; i++) out[i] *= i / 220;
    I.crash = { pcm: norm(out, 0.85), base: 60 };
  }
  // gongo (tam-tam): parciais graves fora da série que crescem antes de morrer
  {
    const n = Math.floor(SR * 4.5), out = new Float32Array(n), R = rng(26);
    const parts = Array.from({ length: 28 }, (_, k) => [62 * (1 + k * 0.53 + R() * 0.4), R() * TAU, Math.pow(0.88, k) * (0.5 + R() * 0.5), 0.25 + R() * 0.9]);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      let v = 0;
      for (const [f, p, a, sw] of parts) v += a * Math.sin(TAU * f * t + p) * Math.min(1, t / sw) * Math.exp(-t / 1.6);
      out[i] = v;
    }
    I.tamtam = { pcm: norm(out, 0.85), base: 36 };
  }
  // harpa: corda puxada (Karplus-Strong) de 262,5 Hz, sem loop
  {
    const n = Math.floor(SR * 1.3), P = Math.round(SR / 262.5), out = new Float32Array(n), R = rng(14);
    const ring = new Float32Array(P);
    for (let i = 0; i < P; i++) ring[i] = R() * 2 - 1;
    let idx = 0;
    for (let i = 0; i < n; i++) {
      const a = ring[idx], b = ring[(idx + 1) % P];
      out[i] = a;
      ring[idx] = (a + b) * 0.4985;
      idx = (idx + 1) % P;
    }
    for (let i = 0; i < 40; i++) out[i] *= i / 40;
    I.harp = { pcm: out, base: 60 };
  }
  // sino: parciais inarmônicos com decaimentos diferentes
  {
    const n = Math.floor(SR * 2.2), out = new Float32Array(n), f = 262.5;
    const parts = [[0.5, 0.5, 2.2], [1, 0.7, 1.6], [1.183, 0.4, 1.1], [1.506, 0.35, 0.9], [2, 0.3, 0.8], [2.514, 0.18, 0.5], [2.662, 0.15, 0.45], [3.011, 0.12, 0.35], [4.166, 0.08, 0.25]];
    for (const [m, a, d] of parts) for (let i = 0; i < n; i++) out[i] += a * Math.exp(-i / SR / d) * Math.sin(TAU * f * m * i / SR + m);
    for (let i = 0; i < 60; i++) out[i] *= i / 60;
    let mx = 0; for (const v of out) mx = Math.max(mx, Math.abs(v));
    for (let i = 0; i < n; i++) out[i] *= 0.85 / mx;
    I.bell = { pcm: out, base: 60 };
  }
  // tímpano em fá 2: membrana (parciais fora da série) + baque de ruído; gravado a 11 kHz
  {
    const sr = SR, n = Math.floor(sr * 1.1), out = new Float32Array(n), R = rng(15), f = 87.3;
    for (const [m, a, d] of [[1, 1, 0.9], [1.5, 0.5, 0.5], [1.98, 0.3, 0.35], [2.44, 0.18, 0.25]]) {
      let ph = 0;
      for (let i = 0; i < n; i++) { const t = i / sr; ph += TAU * f * m * (1 + 0.06 * Math.exp(-t * 12)) / sr; out[i] += a * Math.exp(-t / d) * Math.sin(ph); }
    }
    for (let i = 0; i < sr * 0.08; i++) out[i] += (R() * 2 - 1) * 0.5 * Math.exp(-i / (sr * 0.0136));
    let mx = 0; for (const v of out) mx = Math.max(mx, Math.abs(v));
    for (let i = 0; i < n; i++) out[i] *= 0.9 / mx;
    I.timpani = { pcm: out, base: 41, rate: sr };
  }
  for (const k in I) I[k].rate ||= SR;
  return I;
}

// ADSR nos termos dos registradores do SPU (taxa maior = mais lento)
export const ADSR = {
  pad: { ar: 58, arExp: false, dr: 2, sl: 15, sr: 127, srInc: false, srExp: true, rr: 15, rrExp: true },
  slow: { ar: 52, arExp: false, dr: 2, sl: 15, sr: 127, srInc: false, srExp: true, rr: 14, rrExp: true },
  solo: { ar: 54, arExp: true, dr: 2, sl: 15, sr: 127, srInc: false, srExp: true, rr: 14, rrExp: true },
  pluck: { ar: 0, arExp: false, dr: 0, sl: 15, sr: 127, srInc: false, srExp: true, rr: 13, rrExp: true },
  ring: { ar: 0, arExp: false, dr: 0, sl: 15, sr: 127, srInc: false, srExp: true, rr: 16, rrExp: true },
  brass: { ar: 46, arExp: false, dr: 6, sl: 11, sr: 104, srInc: false, srExp: true, rr: 12, rrExp: true },
  sfx: { ar: 0, arExp: false, dr: 0, sl: 15, sr: 127, srInc: false, srExp: true, rr: 4, rrExp: true },
  // da orquestra do chefe: cordas curtas (spiccato), arco longo, coro, golpe de metal
  stacc: { ar: 28, arExp: false, dr: 0, sl: 15, sr: 127, srInc: false, srExp: true, rr: 9, rrExp: true },
  bow: { ar: 38, arExp: false, dr: 0, sl: 15, sr: 127, srInc: false, srExp: true, rr: 12, rrExp: true },
  chorus: { ar: 44, arExp: false, dr: 0, sl: 15, sr: 127, srInc: false, srExp: true, rr: 13, rrExp: true },
  stab: { ar: 30, arExp: false, dr: 10, sl: 10, sr: 110, srInc: false, srExp: true, rr: 11, rrExp: true },
  loop: { ar: 40, arExp: false, dr: 0, sl: 15, sr: 127, srInc: false, srExp: true, rr: 10, rrExp: true },
};

// ---------- a trilha (notas em batidas; 4 ticks por batida) ----------
const NOTE = (s) => {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(s);
  return 12 * (+m[3] + 1) + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
};

function song(tempo, beats, loop, tracks, notes) {
  const tpq = 4;
  const events = notes.map(([beat, n, len, vel, tr]) => [Math.round(beat * tpq), typeof n === 'string' ? NOTE(n) : n, Math.max(1, Math.round(len * tpq)), vel, tr]);
  events.sort((a, b) => a[0] - b[0]);
  return { tempo, tpq, length: beats * tpq, loop, tracks, events };
}

const chordTones = (names) => names.map(NOTE);

function ossuary() {
  // ré menor, lento: coro em acordes longos, cordas no grave, sino a cada quatro compassos
  const tracks = [
    { inst: 'choir', adsr: 'pad', vol: 0.34, pan: 0, rev: true, vib: 0.08 },
    { inst: 'strings', adsr: 'slow', vol: 0.42, pan: -0.15, rev: true },
    { inst: 'bell', adsr: 'ring', vol: 0.4, pan: 0.25, rev: true },
    { inst: 'choir', adsr: 'solo', vol: 0.3, pan: 0.1, rev: true, vib: 0.22 },
  ];
  const chords = [['D3', 'F3', 'A3', 'D2'], ['C3', 'F3', 'A3', 'C2'], ['Bb2', 'D3', 'F3', 'Bb1'], ['G2', 'Bb2', 'D3', 'G1'],
    ['D3', 'F3', 'A3', 'D2'], ['Bb2', 'D3', 'F3', 'Bb1'], ['G2', 'Bb2', 'E3', 'G1'], ['A2', 'C#3', 'E3', 'A1']];
  const n = [];
  chords.forEach((c, i) => {
    const b = i * 8;
    for (let k = 0; k < 3; k++) n.push([b, c[k], 8.4, 0.9, 0]);
    n.push([b, c[3], 8.2, 1, 1]);
  });
  for (const b of [0, 16, 32, 48]) n.push([b, 'D3', 8, 1, 2]);
  n.push([33, 'A2', 6, 0.6, 2]);
  for (const [b, t, l] of [[16, 'A4', 2], [18, 'G4', 2], [20, 'F4', 4], [24, 'E4', 4], [28, 'D4', 4], [48, 'F4', 2], [50, 'E4', 2], [52, 'D4', 4], [56, 'C#4', 8]]) n.push([b, t, l, 1, 3]);
  return song(52, 64, true, tracks, n);
}

function vigil() {
  // junto da fogueira: harpa em arpejos de valsa, coro bem baixo
  const tracks = [
    { inst: 'harp', adsr: 'pluck', vol: 0.7, pan: 0.1, rev: true },
    { inst: 'choir', adsr: 'pad', vol: 0.28, pan: -0.1, rev: true, vib: 0.06 },
    { inst: 'strings', adsr: 'slow', vol: 0.38, pan: 0, rev: true },
  ];
  const prog = [['D3', 'F3', 'A3'], ['G2', 'Bb2', 'D3'], ['C3', 'E3', 'G3'], ['F2', 'A2', 'C3'], ['Bb2', 'D3', 'F3'], ['G2', 'Bb2', 'D3'], ['A2', 'C#3', 'E3'], ['A2', 'C#3', 'E3']];
  const n = [];
  prog.forEach((c, i) => {
    const b = i * 3, [r, t, f] = chordTones(c);
    const pat = [r + 12, f + 12, r + 24, t + 24, r + 24, f + 12];
    pat.forEach((p, k) => n.push([b + k * 0.5, p, 1.5, k === 0 ? 1 : 0.75, 0]));
    for (const p of [r + 12, t + 12, f + 12]) n.push([b, p, 3.2, 0.9, 1]);
    n.push([b, r, 3, 1, 2]);
  });
  return song(72, 24, true, tracks, n);
}

function gaoler() {
  // o Carcereiro: orquestra gótica em 3/4 a 168, ré menor com a segunda menor (mi bemol) por cima.
  // Ostinato de cordas graves em colcheias sem parar, coro e metais em golpes, tambores pesados.
  // Forma (compassos de 3 tempos): entrada 4 | A 16 (melodia nos violinos) | B 8 (clímax, coro
  // em cima) | queda 4 (só o ostinato e o rufo crescendo) → repete.
  const T = {
    cello: 0, bass: 1, violin: 2, violinT: 3, choir: 4, choirM: 5, brass: 6, brassLo: 7,
    taiko: 8, timp: 9, snare: 10, crash: 11, tamtam: 12, bell: 13,
  };
  const tracks = [
    { inst: 'strings', adsr: 'stacc', vol: 0.5, pan: -0.25, rev: false },
    { inst: 'strings', adsr: 'slow', vol: 0.34, pan: 0, rev: true },
    { inst: 'violin', adsr: 'bow', vol: 0.3, pan: 0.25, rev: true, vib: 0.12 },
    { inst: 'violin', adsr: 'stacc', vol: 0.16, pan: 0.35, rev: true },
    { inst: 'choir', adsr: 'chorus', vol: 0.3, pan: 0.15, rev: true, vib: 0.1 },
    { inst: 'choirM', adsr: 'chorus', vol: 0.36, pan: -0.15, rev: true, vib: 0.06 },
    { inst: 'brass', adsr: 'stab', vol: 0.34, pan: 0.05, rev: true },
    { inst: 'brass', adsr: 'stab', vol: 0.3, pan: -0.05, rev: true },
    { inst: 'taiko', adsr: 'ring', vol: 0.95, pan: 0, rev: true },
    { inst: 'timpani', adsr: 'ring', vol: 0.62, pan: 0.1, rev: true },
    { inst: 'snare', adsr: 'ring', vol: 0.3, pan: 0.2, rev: true },
    { inst: 'crash', adsr: 'ring', vol: 0.26, pan: -0.2, rev: true },
    { inst: 'tamtam', adsr: 'ring', vol: 0.5, pan: 0, rev: true },
    { inst: 'bell', adsr: 'ring', vol: 0.3, pan: 0.3, rev: true },
  ];
  const n = [];
  const B = 3;                                     // tempos por compasso
  const add = (bar, beat, note, len, vel, tr) => n.push([bar * B + beat, note, len, vel, tr]);
  const DR = { taiko: 'C2', snare: 'C4', crash: 'C4', tamtam: 'C2' };   // percussão toca na altura natural
  // acordes: fundamental grave + tríade do coro/metais
  const CH = {
    Dm: ['D2', ['D3', 'F3', 'A3']], Eb: ['Eb2', ['Eb3', 'G3', 'Bb3']], C: ['C2', ['C3', 'E3', 'G3']],
    Bb: ['Bb1', ['Bb2', 'D3', 'F3']], A: ['A1', ['A2', 'C#3', 'E3']], Gm: ['G1', ['G2', 'Bb2', 'D3']],
  };
  // ostinato das cordas graves: seis colcheias por compasso, dois desenhos que se alternam
  const OST = [[0, 0, 12, 0, 1, 0], [0, 0, 12, 0, 7, 1]];
  const ost = (bar, chord, vel = 1) => {
    const r = NOTE(CH[chord][0]) + 12;
    OST[bar % 2].forEach((d, k) => add(bar, k * 0.5, r + d, 0.42, (k % 2 ? 0.72 : 1) * vel, T.cello));
  };
  const hit = (bar, chord, o = {}) => {
    const [root, tri] = CH[chord];
    add(bar, 0, root, B, 1, T.bass);
    add(bar, 0, DR.taiko, 1, o.big ? 1 : 0.85, T.taiko);
    add(bar, 0, NOTE(root) + 12, 1, 0.9, T.timp);
    if (o.brass) for (const t of tri) add(bar, 0, NOTE(t) + 12, 0.9, 1, T.brass);
    if (o.brass) add(bar, 0, NOTE(root) + 12, 0.9, 1, T.brassLo);
    if (o.crash) add(bar, 0, DR.crash, 2, 1, T.crash);
  };
  const choir = (bar, chord, len, vel = 0.9, up = 12) => {
    const tri = CH[chord][1];
    for (const t of tri) add(bar, 0, NOTE(t) + up, len, vel, T.choir);
    for (const t of tri.slice(0, 2)) add(bar, 0, NOTE(t), len, vel, T.choirM);
  };
  const mel = (bar0, notes, tr = T.violin, vel = 1) => {
    let b = 0;
    for (const [note, len] of notes) { if (note) add(bar0, b, note, len * 0.94, vel, tr); b += len; }
  };
  const tremolo = (bar, notes, beats = 3, vel = 0.55) => {
    for (let k = 0; k < beats * 4; k++) for (const t of notes) add(bar, k * 0.25, t, 0.22, vel * (k % 4 ? 0.75 : 1), T.violinT);
  };

  // ---- entrada (0–3): golpes da orquestra inteira, violinos agudos no trêmulo, gongo puxando ----
  ['Dm', 'Eb', 'Dm', 'A'].forEach((c, i) => {
    hit(i, c, { brass: true, crash: i === 0, big: true });
    choir(i, c, 2.6, 1);
    tremolo(i, ['D6', 'A5']);
    add(i, 2, DR.snare, 0.3, 0.6, T.snare); add(i, 2.5, DR.snare, 0.3, 0.8, T.snare);
  });
  add(2, 0, DR.tamtam, 6, 1, T.tamtam);

  // ---- A (4–19): ostinato, tambor no 1, caixa no 3, melodia nos violinos ----
  const progA = ['Dm', 'Dm', 'Eb', 'Eb', 'Dm', 'Dm', 'C', 'C', 'Bb', 'Bb', 'Eb', 'Eb', 'A', 'A', 'A', 'A'];
  progA.forEach((c, i) => {
    const bar = 4 + i;
    ost(bar, c);
    add(bar, 0, CH[c][0], B, 0.9, T.bass);
    add(bar, 0, DR.taiko, 1, i % 2 ? 0.7 : 0.95, T.taiko);
    add(bar, 1.5, DR.taiko, 1, 0.5, T.taiko);
    add(bar, 2, DR.snare, 0.3, 0.7, T.snare); add(bar, 2.5, DR.snare, 0.3, 0.5, T.snare);
    if (i % 2 === 0) { add(bar, 0, NOTE(CH[c][0]) + 12, 1, 0.8, T.timp); choir(bar, c, 5.6, 0.7); }
    // metais respondendo nos tempos fracos a cada quatro compassos
    if (i % 4 === 3) for (const t of CH[c][1]) { add(bar, 1, NOTE(t) + 12, 0.45, 0.9, T.brass); add(bar, 2, NOTE(t) + 12, 0.8, 1, T.brass); }
  });
  // melodia (original): frases de quatro compassos
  mel(4, [['A4', 2], ['Bb4', 1], ['A4', 1.5], ['G4', 0.5], ['F4', 1], ['G4', 2], ['Eb5', 1], ['D5', 3]]);
  mel(8, [['F5', 2], ['E5', 1], ['D5', 1.5], ['C5', 0.5], ['Bb4', 1], ['C5', 2], ['G4', 1], ['A4', 3]]);
  mel(12, [['D5', 1], ['F5', 1], ['Bb5', 1], ['A5', 2], ['G5', 1], ['Bb5', 1.5], ['A5', 0.5], ['G5', 1], ['Eb5', 3]]);
  mel(16, [['E5', 1], ['F5', 1], ['G5', 1], ['A5', 3], ['C#5', 2], ['E5', 1], ['A4', 3]]);
  // o sino rachado marca a virada para o clímax
  add(19, 0, 'A4', 3, 0.9, T.bell);

  // ---- B (20–27): clímax, um acorde por compasso, coro e metais na melodia, trêmulo em cima ----
  const progB = ['Dm', 'Bb', 'Gm', 'A', 'Dm', 'Bb', 'Eb', 'A'];
  progB.forEach((c, i) => {
    const bar = 20 + i;
    ost(bar, c, 1.1);
    hit(bar, c, { crash: i % 4 === 0, big: true });
    add(bar, 1, DR.taiko, 1, 0.65, T.taiko); add(bar, 2, DR.taiko, 1, 0.8, T.taiko);
    for (let k = 0; k < 4; k++) add(bar, 2 + k * 0.25, DR.snare, 0.2, 0.45 + k * 0.12, T.snare);
    tremolo(bar, CH[c][1].map((t) => NOTE(t) + 24), 3, 0.5);
  });
  const climax = [['D5', 1.5], ['E5', 0.5], ['F5', 1], ['F5', 2], ['D5', 1], ['G5', 1.5], ['F5', 0.5], ['D5', 1], ['E5', 2], ['C#5', 1],
    ['A5', 1.5], ['G5', 0.5], ['F5', 1], ['Bb5', 2], ['F5', 1], ['G5', 1], ['Bb5', 1], ['G5', 1], ['A5', 3]];
  mel(20, climax, T.choir, 1);
  mel(20, climax.map(([t, l]) => [NOTE(t) - 12, l]), T.choirM, 0.9);
  mel(20, climax.map(([t, l]) => [NOTE(t) - 12, l]), T.brass, 0.95);
  mel(20, climax, T.violin, 0.9);

  // ---- queda (28–31): só o ostinato no pedal de ré, rufo de tímpano crescendo, gongo subindo ----
  for (let i = 0; i < 4; i++) {
    const bar = 28 + i;
    ost(bar, 'Dm', 0.8 + i * 0.08);
    add(bar, 0, 'D2', B, 0.7, T.bass);
    choir(bar, i < 2 ? 'Dm' : 'Eb', 2.8, 0.45 + i * 0.12, 0);
  }
  for (let k = 0; k < 24; k++) add(30, k * 0.25, 'A2', 0.3, 0.35 + k * 0.026, T.timp);
  add(30, 0, DR.tamtam, 6, 0.9, T.tamtam);
  return song(168, 32 * B, true, tracks, n);
}

function sting(kind) {
  if (kind === 'death') {
    const tracks = [
      { inst: 'choir', adsr: 'slow', vol: 0.45, pan: 0, rev: true, vib: 0.05 },
      { inst: 'bell', adsr: 'ring', vol: 0.6, pan: 0, rev: true },
      { inst: 'timpani', adsr: 'ring', vol: 0.9, pan: 0, rev: true },
      { inst: 'strings', adsr: 'slow', vol: 0.5, pan: 0, rev: true },
    ];
    const n = [[0, 'D3', 5, 1, 0], [0, 'Eb3', 5, 0.8, 0], [0, 'A3', 5, 0.8, 0], [0, 'D2', 6, 1, 1], [0, 'D1', 6, 1, 3]];
    for (let k = 0; k < 6; k++) n.push([k * 0.25, 'D2', 0.3, 1 - k * 0.12, 2]);
    return song(40, 7, false, tracks, n);
  }
  if (kind === 'kindle') {
    const tracks = [
      { inst: 'choir', adsr: 'slow', vol: 0.42, pan: 0, rev: true, vib: 0.06 },
      { inst: 'harp', adsr: 'pluck', vol: 0.5, pan: 0.2, rev: true },
      { inst: 'bell', adsr: 'ring', vol: 0.45, pan: -0.2, rev: true },
    ];
    const n = [['D3', 0], ['F#3', 0.15], ['A3', 0.3], ['D4', 0.45]].map(([t, b]) => [b, t, 5, 0.9, 0]);
    ['D3', 'F#3', 'A3', 'D4', 'F#4', 'A4'].forEach((t, k) => n.push([k * 0.33, t, 3, 0.8, 1]));
    n.push([0, 'D4', 6, 1, 2]);
    return song(50, 7, false, tracks, n);
  }
  // vitória sobre o Carcereiro
  const tracks = [
    { inst: 'choir', adsr: 'slow', vol: 0.45, pan: 0, rev: true, vib: 0.06 },
    { inst: 'brass', adsr: 'brass', vol: 0.45, pan: 0.1, rev: true },
    { inst: 'bell', adsr: 'ring', vol: 0.5, pan: -0.1, rev: true },
  ];
  const n = [[0, 'D3', 6, 1, 0], [0, 'F#3', 6, 0.9, 0], [0, 'A3', 6, 0.9, 0], [0.5, 'D4', 2, 1, 1], [2.5, 'F#4', 1, 1, 1], [3.5, 'A4', 3, 1, 1], [0, 'D4', 6, 1, 2], [3.5, 'A3', 4, 0.7, 2]];
  return song(56, 8, false, tracks, n);
}

// a pedido do André, trilha só no chefe: o resto do lugar é vento, fogo e o que se arrasta nele.
// ossuary(), vigil() e os stings de morte e da fogueira ficam escritos, fora do jogo (e fora da
// RAM de som: o boot só carrega os instrumentos que as faixas abaixo usam).
export const SONGS = { gaoler: gaoler(), victory: sting('victory') };
