// spu.js — o processador de som do PlayStation (SPU) imitado com as mesmas restrições:
//
//  - cada voz toca UMA amostra guardada na RAM de som (o chip tinha 24 vozes e 512 KB; aqui
//    são 48 vozes e 16 MB, a pedido, para o jogo ter som para tudo);
//  - as amostras ficam na RAM de som em ADPCM de 4 bits (blocos de 16 bytes com
//    28 amostras, 5 filtros de predição, flags de loop no próprio bloco);
//  - afinação por registrador (4.12: 0x1000 = 44,1 kHz, máximo 0x3FFF) com a interpolação
//    gaussiana de 4 pontos do chip (o som abafado típico);
//  - envelope ADSR de hardware (ataque linear/exponencial, decaimento, sustentação, soltura);
//  - volume esquerdo/direito por voz (o "pan" é só isso; nada de filtro por voz);
//  - um gerador de ruído só, com UMA frequência para todas as vozes que o usam;
//  - o reverb de hardware: comb + all-pass, rodando a 22,05 kHz numa área de trabalho
//    reservada dentro da própria RAM de som;
//  - saída de 16 bits, 44,1 kHz, estéreo.
// Nenhum oscilador, nenhum filtro em tempo real: tudo que toca é amostra.

// a RAM de som do PS1 era 512 KB; o André liberou o limite ("sons pra tudo"): 16 MB
export const RAM_SIZE = 0x1000000;
export const RAM_START = 0x1000;          // os primeiros 4 KB o hardware usa (captura)
export const REVERB_BYTES = 0xADE0;       // área de trabalho do preset "hall"
export const MUSIC_VOICES = 24;           // 0..23 trilha, 24..47 efeitos

const POS = [0, 60, 115, 98, 122];
const NEG = [0, 0, -52, -55, -60];

// ---------- codificador ADPCM (o que as ferramentas da Sony faziam no PC) ----------
// pcm: Float32 -1..1; loopStart: amostra do início do loop (múltiplo de 28) ou -1
export function encodeAdpcm(pcm, loopStart = -1) {
  const loop = loopStart >= 0;
  const blocks = Math.ceil(pcm.length / 28);
  const out = new Uint8Array((blocks + (loop ? 0 : 1)) * 16);
  let s1 = 0, s2 = 0;
  const x = new Int32Array(28);
  const tryNib = new Int8Array(28), bestNib = new Int8Array(28);   // sem alocar por bloco
  for (let b = 0; b < blocks; b++) {
    for (let i = 0; i < 28; i++) {
      const v = pcm[b * 28 + i] || 0;
      x[i] = Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
    }
    let best = null;
    for (let f = 0; f < 5; f++) {
      // passo: o menor que cabe o maior resíduo (estimado em malha aberta)
      let p1 = s1, p2 = s2, maxR = 0;
      for (let i = 0; i < 28; i++) {
        const pred = (p1 * POS[f] + p2 * NEG[f] + 32) >> 6;
        maxR = Math.max(maxR, Math.abs(x[i] - pred));
        p2 = p1; p1 = x[i];
      }
      for (const extra of [0, 1]) {
        let shift = 12;
        while (shift > 0 && 7 * (1 << (12 - shift)) < maxR) shift--;
        shift = Math.max(0, shift - extra);
        const step = 1 << (12 - shift);
        let q1 = s1, q2 = s2, err = 0;
        for (let i = 0; i < 28; i++) {
          const pred = (q1 * POS[f] + q2 * NEG[f] + 32) >> 6;
          let n = Math.round((x[i] - pred) / step);
          n = n < -8 ? -8 : n > 7 ? 7 : n;
          let dec = ((n << 12) >> shift) + pred;
          dec = dec < -32768 ? -32768 : dec > 32767 ? 32767 : dec;
          err += (x[i] - dec) * (x[i] - dec);
          tryNib[i] = n;
          q2 = q1; q1 = dec;
        }
        if (!best || err < best.err) { best = { err, f, shift, nib: bestNib, q1, q2 }; bestNib.set(tryNib); }
      }
    }
    const o = b * 16;
    out[o] = (best.f << 4) | best.shift;
    let flags = 0;
    if (loop && b * 28 === loopStart) flags |= 4;
    if (b === blocks - 1) flags |= loop ? 3 : 0;
    out[o + 1] = flags;
    for (let j = 0; j < 14; j++) out[o + 2 + j] = (best.nib[j * 2] & 15) | ((best.nib[j * 2 + 1] & 15) << 4);
    s1 = best.q1; s2 = best.q2;
  }
  if (!loop) {
    // bloco mudo final com "fim" e sem "repetir": a voz para (como nas ferramentas da época)
    const o = blocks * 16;
    out[o] = 0; out[o + 1] = 1;
  }
  return out;
}

// ---------- o chip (roda dentro do AudioWorklet; também serve offline) ----------
// Escrito como função para virar texto e ser carregado como módulo do worklet.
export function spuCore() {
  const POS = [0, 60, 115, 98, 122];
  const NEG = [0, 0, -52, -55, -60];
  // 48 vozes (o chip tinha 24): pedido do André, jogo lotado de som sem cortar um pelo outro
  const VOICES = 48, MUSIC = 24;
  const RATE = typeof sampleRate !== 'undefined' ? sampleRate : 44100;

  // interpolação gaussiana de 4 pontos (núcleo em sino, como a tabela do SPU; aproximado)
  const W = [new Float32Array(256), new Float32Array(256), new Float32Array(256), new Float32Array(256)];
  for (let i = 0; i < 256; i++) {
    const f = i / 256, k = (d) => Math.exp(-(d * d) / (2 * 0.57 * 0.57));
    const w = [k(2 - f), k(1 - f), k(f), k(1 + f)];
    const s = w[0] + w[1] + w[2] + w[3];
    for (let j = 0; j < 4; j++) W[j][i] = (w[j] / s) * 0.997;
  }

  // preset de reverb "hall" (registradores em unidades de 8 bytes = 4 amostras de 16 bits)
  const HALL = {
    dAPF1: 0x1A5, dAPF2: 0x139, vIIR: 0x6000, vCOMB1: 0x5000, vCOMB2: 0x4C00, vCOMB3: -0x4800, vCOMB4: -0x4400,
    vWALL: -0x4000, vAPF1: 0x6000, vAPF2: 0x5C00, mLSAME: 0x15BA, mRSAME: 0x11BB, mLCOMB1: 0x14C2, mRCOMB1: 0x10BD,
    mLCOMB2: 0x11BC, mRCOMB2: 0x0DC1, dLSAME: 0x11C0, dRSAME: 0x0DC3, mLDIFF: 0x0DC0, mRDIFF: 0x09C1, mLCOMB3: 0x0BC4,
    mRCOMB3: 0x07C1, mLCOMB4: 0x0A00, mRCOMB4: 0x06CD, dLDIFF: 0x09C2, dRDIFF: 0x05C1, mLAPF1: 0x05C0, mRAPF1: 0x041A,
    mLAPF2: 0x0274, mRAPF2: 0x013A,
  };

  class Voice {
    constructor() {
      this.on = false; this.buf = new Int16Array(28); this.reset();
    }
    reset() {
      this.addr = 0; this.loopAddr = 0; this.flags = 0; this.pos = 0; this.counter = 0; this.pitch = 0x1000;
      this.s1 = 0; this.s2 = 0; this.h0 = 0; this.h1 = 0; this.h2 = 0; this.h3 = 0;
      this.env = 0; this.phase = 0; this.envCount = 0; this.vl = 0; this.vr = 0; this.rev = false; this.noise = false;
      this.song = null; this.id = null; this.age = 0; this.basePitch = 0x1000; this.vib = 0; this.baseL = 0; this.baseR = 0;
    }
  }

  class Spu {
    constructor() {
      this.ram = new Uint8Array(0x80000);
      this.v = Array.from({ length: VOICES }, () => new Voice());
      this.noiseLevel = 1; this.noiseTimer = 0; this.noiseShift = 8; this.noiseStep = 4;
      this.master = 0.9;
      this.lim = 1;   // limitador da saída (ganho atual)
      this.revL = 0.0; this.revR = 0.0;
      this.rbLen = 0xADE0 / 2;
      this.rb = new Float32Array(this.rbLen);
      this.rpos = 0; this.rhalf = 0; this.rinL = 0; this.rinR = 0; this.routL = 0; this.routR = 0;
      this.songs = new Map();
      this.ids = new Map();
      this.clock = 0;
      this.R = HALL;
    }

    decode(v) {
      const r = this.ram, a = v.addr;
      let sh = r[a] & 15; if (sh > 12) sh = 9;
      let f = (r[a] >> 4) & 7; if (f > 4) f = 4;
      v.flags = r[a + 1];
      if (v.flags & 4) v.loopAddr = a;
      let s1 = v.s1, s2 = v.s2;
      for (let i = 0; i < 28; i++) {
        const byte = r[a + 2 + (i >> 1)];
        let n = (i & 1) ? byte >> 4 : byte & 15;
        if (n & 8) n -= 16;
        let s = ((n << 12) >> sh) + ((s1 * POS[f] + s2 * NEG[f] + 32) >> 6);
        if (s > 32767) s = 32767; else if (s < -32768) s = -32768;
        v.buf[i] = s;
        s2 = s1; s1 = s;
      }
      v.s1 = s1; v.s2 = s2;
      v.pos = 0;
    }

    next(v) {
      v.h3 = v.h2; v.h2 = v.h1; v.h1 = v.h0;
      v.h0 = v.buf[v.pos++];
      if (v.pos >= 28) {
        if (v.flags & 1) {
          if (v.flags & 2) v.addr = v.loopAddr;
          else { v.on = false; return; }
        } else v.addr += 16;
        this.decode(v);
      }
    }

    keyOn(i, m) {
      const v = this.v[i];
      v.reset();
      v.on = true;
      v.addr = m.addr; v.loopAddr = m.addr;
      v.pitch = v.basePitch = Math.max(0, Math.min(0x3FFF, Math.round(m.pitch)));
      v.vl = v.baseL = m.vl; v.vr = v.baseR = m.vr;
      v.rev = !!m.rev; v.noise = !!m.noise;
      v.a = m.adsr; v.phase = 1; v.env = 0; v.envCount = 0;
      v.vib = m.vib || 0; v.vibPh = 0;
      v.age = this.clock;
      this.decode(v);
      return v;
    }

    keyOff(v) { if (v.on && v.phase !== 4) { v.phase = 4; v.envCount = 0; } }

    // ADSR do SPU: taxa -> passo e ciclos; exponencial = passo proporcional ao nível
    envelope(v) {
      const a = v.a;
      let rate, inc, exp;
      switch (v.phase) {
        case 1: rate = a.ar; inc = true; exp = a.arExp; break;
        case 2: rate = a.dr * 4; inc = false; exp = true; break;
        case 3: rate = a.sr; inc = a.srInc; exp = a.srExp; break;
        case 4: rate = a.rr * 4; inc = false; exp = a.rrExp; break;
        default: return;
      }
      const shift = rate >> 2;
      let cycles = 1 << Math.max(0, shift - 11);
      let step = (inc ? 7 - (rate & 3) : -8 + (rate & 3)) << Math.max(0, 11 - shift);
      if (exp && inc && v.env > 0x6000) cycles *= 4;
      if (exp && !inc) step = (step * v.env) >> 15;
      if (++v.envCount < cycles) return;
      v.envCount = 0;
      v.env += step;
      if (v.env > 0x7FFF) v.env = 0x7FFF;
      if (v.env < 0) v.env = 0;
      if (v.phase === 1 && v.env >= 0x7FFF) v.phase = 2;
      else if (v.phase === 2 && v.env <= (a.sl + 1) * 0x800) v.phase = 3;
      else if (v.phase === 4 && v.env <= 0) v.on = false;
    }

    reverb(Lin, Rin) {
      const B = this.rb, N = this.rbLen, p = this.rpos, R = this.R;
      const A = (o) => { let i = (p + o) % N; if (i < 0) i += N; return i; };
      const q = (x) => (x > 32767 ? 32767 : x < -32768 ? -32768 : x);
      const vI = R.vIIR / 32768, vW = R.vWALL / 32768;
      const same = (m, d, inp) => { const prev = B[A(m * 4 - 1)]; B[A(m * 4)] = q((inp + B[A(d * 4)] * vW - prev) * vI + prev); };
      same(R.mLSAME, R.dLSAME, Lin); same(R.mRSAME, R.dRSAME, Rin);
      same(R.mLDIFF, R.dRDIFF, Lin); same(R.mRDIFF, R.dLDIFF, Rin);
      const c = (m) => B[A(m * 4)];
      let Lo = (R.vCOMB1 * c(R.mLCOMB1) + R.vCOMB2 * c(R.mLCOMB2) + R.vCOMB3 * c(R.mLCOMB3) + R.vCOMB4 * c(R.mLCOMB4)) / 32768;
      let Ro = (R.vCOMB1 * c(R.mRCOMB1) + R.vCOMB2 * c(R.mRCOMB2) + R.vCOMB3 * c(R.mRCOMB3) + R.vCOMB4 * c(R.mRCOMB4)) / 32768;
      const apf = (x, m, d, k) => { const t = B[A(m * 4 - d * 4)]; x = x - k * t; B[A(m * 4)] = q(x); return x * k + t; };
      Lo = apf(Lo, R.mLAPF1, R.dAPF1, R.vAPF1 / 32768); Ro = apf(Ro, R.mRAPF1, R.dAPF1, R.vAPF1 / 32768);
      Lo = apf(Lo, R.mLAPF2, R.dAPF2, R.vAPF2 / 32768); Ro = apf(Ro, R.mRAPF2, R.dAPF2, R.vAPF2 / 32768);
      this.rpos = (p + 1) % N;
      return [Lo, Ro];
    }

    // ---------- sequenciador (o "SEQ" da biblioteca, rodando ao lado do chip) ----------
    song(slot, data, vol) {
      this.stopSong(slot);
      const spt = RATE * 60 / (data.tempo * data.tpq);
      this.songs.set(slot, { d: data, vol, t: 0, idx: 0, spt, offs: [], voices: new Set() });
    }

    stopSong(slot) {
      const s = this.songs.get(slot);
      if (!s) return;
      for (const v of s.voices) if (v.song === s) this.keyOff(v);
      this.songs.delete(slot);
    }

    songVol(slot, vol) {
      const s = this.songs.get(slot);
      if (!s) return;
      s.vol = vol;
      for (const v of s.voices) if (v.song === s && v.on) { v.vl = v.baseL * vol; v.vr = v.baseR * vol; }
    }

    musicVoice() {
      let best = -1, score = Infinity;
      for (let i = 0; i < MUSIC; i++) {
        const v = this.v[i];
        if (v.id && v.on) continue;   // nunca rouba vento/fogo/sala
        if (!v.on) return i;
        const sc = (v.phase === 4 ? 0 : 1e9) + v.env + v.age * 0.0001;
        if (sc < score) { score = sc; best = i; }
      }
      return best;
    }

    stepSongs(n) {
      for (const [slot, s] of this.songs) {
        s.t += n;
        const now = s.t / s.spt;
        const ev = s.d.events;
        while (s.idx < ev.length && ev[s.idx][0] <= now) {
          const [tick, note, len, vel, ti] = ev[s.idx++];
          const tr = s.d.tracks[ti];
          const i = this.musicVoice();
          if (i < 0) continue;
          const pitch = tr.p0 * Math.pow(2, (note - tr.base) / 12);
          const amp = vel * tr.vol;
          const pan = tr.pan || 0;
          const v = this.keyOn(i, { addr: tr.addr, pitch, vl: amp * Math.min(1, 1 - pan), vr: amp * Math.min(1, 1 + pan), rev: tr.rev, adsr: tr.adsr, vib: tr.vib });
          v.vl = v.baseL * s.vol; v.vr = v.baseR * s.vol;
          v.song = s;
          s.voices.add(v);
          s.offs.push([tick + len, v]);
        }
        s.offs = s.offs.filter(([t, v]) => {
          if (t <= now) { if (v.song === s) this.keyOff(v); return false; }
          return true;
        });
        for (const v of s.voices) {
          if (!v.on || v.song !== s) { s.voices.delete(v); continue; }
          if (v.vib) { v.vibPh += n / RATE * 5.2 * Math.PI * 2; v.pitch = Math.min(0x3FFF, Math.round(v.basePitch * Math.pow(2, v.vib * Math.sin(v.vibPh) / 12))); }
        }
        if (now >= s.d.length) {
          if (s.d.loop) { s.t -= s.d.length * s.spt; s.idx = 0; s.offs = s.offs.map(([t, v]) => [t - s.d.length, v]); }
          else if (!s.offs.length) this.songs.delete(slot);
        }
      }
    }

    // ---------- efeitos ----------
    sfx(m) {
      let best = -1, oldest = Infinity;
      // sem trilha tocando, as vozes da música ficam livres para os efeitos (alocação do jogo,
      // não do chip: o SPU só tem 24 vozes iguais)
      const first = this.songs.size || m.id ? MUSIC : 0;   // camadas contínuas sempre fora da faixa da música
      for (let i = first; i < VOICES; i++) {
        const v = this.v[i];
        if (!v.on) { best = i; break; }
        if (v.id) continue;   // camadas contínuas (vento, fogo, sala) nunca são roubadas
        if (v.age < oldest) { oldest = v.age; best = i; }
      }
      if (best < 0) return;
      const v = this.keyOn(best, m);
      v.id = m.id || null;
      if (m.id) this.ids.set(m.id, v);
    }

    msg(m) {
      switch (m.t) {
        case 'ram': this.ram = new Uint8Array(m.ram); break;
        case 'sfx': this.sfx(m); break;
        case 'vol': { const v = this.ids.get(m.id); if (v && v.on && v.id === m.id) { v.vl = m.vl; v.vr = m.vr; } break; }
        case 'off': { const v = this.ids.get(m.id); if (v && v.id === m.id) this.keyOff(v); break; }
        case 'noise': this.noiseShift = m.shift; this.noiseStep = 4 + m.step; break;
        case 'reverb': this.revL = m.vl; this.revR = m.vr; break;
        case 'master': this.master = m.vol; break;
        case 'song': this.song(m.slot, m.data, m.vol); break;
        case 'songvol': this.songVol(m.slot, m.vol); break;
        case 'songstop': this.stopSong(m.slot); break;
      }
    }

    render(L, R, n) {
      this.stepSongs(n);
      for (let s = 0; s < n; s++) {
        this.clock++;
        // gerador de ruído único (LFSR com paridade, relógio por shift/step)
        this.noiseTimer -= this.noiseStep;
        const nl = this.noiseLevel;
        const parity = ((nl >> 15) ^ (nl >> 12) ^ (nl >> 11) ^ (nl >> 10) ^ 1) & 1;
        if (this.noiseTimer < 0) {
          this.noiseLevel = ((nl << 1) | parity) & 0xFFFF;
          this.noiseTimer += 0x20000 >> this.noiseShift;
          if (this.noiseTimer < 0) this.noiseTimer += 0x20000 >> this.noiseShift;
        }
        const noise = this.noiseLevel > 32767 ? this.noiseLevel - 65536 : this.noiseLevel;
        let mL = 0, mR = 0, rL = 0, rR = 0;
        for (let i = 0; i < VOICES; i++) {
          const v = this.v[i];
          if (!v.on) continue;
          v.counter += v.pitch;
          while (v.counter >= 0x1000 && v.on) { v.counter -= 0x1000; this.next(v); }
          if (!v.on) continue;
          const k = (v.counter >> 4) & 255;
          const smp = v.noise ? noise : v.h0 * W[0][k] + v.h1 * W[1][k] + v.h2 * W[2][k] + v.h3 * W[3][k];
          this.envelope(v);
          const o = smp * v.env / 32768;
          mL += o * v.vl; mR += o * v.vr;
          if (v.rev) { rL += o * v.vl; rR += o * v.vr; }
        }
        // o reverb anda a 22,05 kHz (uma amostra a cada duas)
        this.rinL += rL; this.rinR += rR;
        if (++this.rhalf === 2) {
          this.rhalf = 0;
          const [a, b] = this.reverb(this.rinL * 0.5, this.rinR * 0.5);
          this.routL = a; this.routR = b; this.rinL = 0; this.rinR = 0;
        }
        let oL = (mL + this.routL * this.revL) * this.master, oR = (mR + this.routR * this.revR) * this.master;
        // limitador: com muitas vozes juntas o ganho cede na hora e volta em ~0,4 s (sem estourar)
        const pk = Math.max(Math.abs(oL), Math.abs(oR)) * this.lim;
        if (pk > 29500) this.lim *= 29500 / pk;
        else this.lim += (1 - this.lim) * 0.00006;
        oL *= this.lim; oR *= this.lim;
        oL = oL > 32767 ? 32767 : oL < -32768 ? -32768 : Math.round(oL);
        oR = oR > 32767 ? 32767 : oR < -32768 ? -32768 : Math.round(oR);
        L[s] = oL / 32768; R[s] = oR / 32768;
      }
    }
  }

  if (typeof registerProcessor !== 'undefined') {
    registerProcessor('ps1-spu', class extends AudioWorkletProcessor {
      constructor() {
        super();
        this.spu = new Spu();
        this.port.onmessage = (e) => this.spu.msg(e.data);
      }
      process(inputs, outputs) {
        const o = outputs[0];
        this.spu.render(o[0], o[1] || o[0], o[0].length);
        return true;
      }
    });
  }
  return Spu;
}

// ---------- lado do jogo: monta a RAM de som e conversa com o chip ----------
export class SpuDriver {
  constructor() {
    this.ram = new Uint8Array(RAM_SIZE);
    this.top = RAM_START;
    this.samples = {};
    this.node = null;
  }

  // grava uma amostra na RAM (em ADPCM). rate = taxa original; base = nota MIDI da afinação natural
  add(name, pcm, rate, o = {}) {
    let loopStart = -1;
    if (o.loopStart !== undefined) loopStart = Math.round(o.loopStart / 28) * 28;
    const data = encodeAdpcm(pcm, loopStart);
    if (this.top + data.length > RAM_SIZE - REVERB_BYTES) throw new Error('RAM de som cheia: ' + name);
    this.ram.set(data, this.top);
    this.samples[name] = { addr: this.top, rate, base: o.base ?? 60, bytes: data.length, loop: loopStart >= 0 };
    this.top += data.length;
  }

  get used() { return this.top + REVERB_BYTES; }

  pitchFor(name, mul = 1) {
    const s = this.samples[name];
    return Math.min(0x3FFF, 0x1000 * (s.rate / 44100) * mul);
  }

  static async workletURL() {
    const src = `(${spuCore.toString()})();`;
    return URL.createObjectURL(new Blob([src], { type: 'application/javascript' }));
  }

  async connect(ctx, dest) {
    await ctx.audioWorklet.addModule(await SpuDriver.workletURL());
    this.node = new AudioWorkletNode(ctx, 'ps1-spu', { numberOfInputs: 0, outputChannelCount: [2] });
    this.node.connect(dest);
    this.send({ t: 'ram', ram: this.ram.buffer.slice(0, this.top + 16) });
  }

  send(m) { if (this.node) this.node.port.postMessage(m); }
}
