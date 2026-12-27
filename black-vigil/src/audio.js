// audio.js — todo o som passa pelo SPU (spu.js), com o jeito do PlayStation de tocar som:
//  - cada efeito foi "gravado" uma vez (sfxdesign.js, sfxfull.js) e está na RAM de som em ADPCM;
//    no jogo ele só é tocado por uma voz: afinação, volume esquerdo/direito, ADSR, reverb liga/desliga;
//  - variação de som = várias tomadas gravadas + afinação diferente a cada vez;
//  - nada de filtro em tempo real: distância muda só o volume;
//  - a trilha é uma sequência de notas tocada pelas vozes 0..13 com o banco de instrumentos (music.js).
// O limite de RAM (512 KB) e de vozes (24) do chip foi liberado a pedido: tudo a 44,1 kHz, 48 vozes.
import { SFX } from './sfxdesign.js';
import './sfxfull.js';   // registra o resto dos desenhos em SFX
import { SpuDriver } from './spu.js';
import { instruments, SONGS, ADSR } from './music.js';

// [nome na RAM, duração (s), desenho em sfxdesign/sfxfull, opções do desenho, tomadas, loop]
// Tudo gravado a 44,1 kHz (o André liberou o limite de RAM do PS1). "tomadas" > 1 grava o mesmo
// desenho várias vezes (nome1, nome2...): cada gravação sai diferente e o jogo sorteia uma.
// loop: true = a amostra repete inteira; 'xf' = grava meio segundo a mais e fecha em fade cruzado.
const RATE = 44100;
const BAKE = [
  // espada e combate
  ['swing', 0.3, 'swing', {}, 3], ['swingHeavy', 0.45, 'swing', { heavy: true }, 2],
  ['hitFlesh', 0.35, 'hitFlesh', {}, 3], ['hitFleshBig', 0.45, 'hitFlesh', { big: true }, 2],
  ['gore', 1.0, 'gore', {}, 2], ['clang', 0.7, 'clang', {}, 2], ['swordStone', 0.5, 'swordStone', {}, 2],
  ['shieldUp', 0.25, 'shieldUp', {}, 2], ['shieldHit', 0.6, 'shieldHit', {}, 3], ['shieldHitHeavy', 0.75, 'shieldHit', { heavy: true }, 1],
  ['guardBreak', 0.9, 'guardBreak', {}, 1], ['hitArmor', 0.4, 'hitArmor', {}, 3],
  // o cavaleiro
  ['step_stone', 0.25, 'step', { surface: 'stone' }, 4], ['step_dirt', 0.25, 'step', { surface: 'dirt' }, 3],
  ['step_grass', 0.25, 'step', { surface: 'grass' }, 3],
  ['armor', 0.26, 'armor', {}, 4], ['armorLand', 0.42, 'armor', { heavy: true }, 2],
  ['pHurt', 0.5, 'pHurt', {}, 3], ['pEffort', 0.3, 'pEffort', {}, 3], ['pDeath', 1.6, 'pDeath', {}, 1], ['pFall', 2.1, 'pFall', {}, 1],
  ['pGasp', 1.6, 'pGasp', {}, 1], ['pant', 1.25, 'pant', {}, 2], ['heartbeat', 0.45, 'heartbeat', {}, 1],
  ['drink', 0.85, 'drink', {}, 1], ['cork', 0.4, 'cork', {}, 1], ['heal', 1.4, 'heal', {}, 1], ['flaskEmpty', 0.5, 'flaskEmpty', {}, 1],
  ['sit', 0.5, 'sit', {}, 1], ['respawn', 2.7, 'respawn', {}, 1],
  // corpos e gore
  ['thud', 0.5, 'thud', { size: 1 }, 1], ['bodyFall', 0.5, 'bodyFall', {}, 2], ['decap', 0.65, 'decap', {}, 2],
  ['spurt', 1.9, 'spurt', {}, 1], ['gibLand', 0.15, 'gibLand', {}, 3], ['boneLand', 0.2, 'boneLand', {}, 2],
  // mortos
  ['zIdle1', 1.5, 'zIdle1', {}, 1], ['zIdle2', 1.3, 'zIdle2', {}, 1],
  ['zAlert1', 1.05, 'zAlert1', {}, 1], ['zAlert2', 0.9, 'zAlert2', {}, 1], ['zAlert3', 1.05, 'zAlert3', {}, 1],
  ['zAttack1', 0.7, 'zAttack1', {}, 1], ['zAttack2', 0.6, 'zAttack2', {}, 1],
  ['zHurt1', 0.5, 'zHurt1', {}, 1], ['zHurt2', 0.45, 'zHurt2', {}, 1], ['zDeath', 1.7, 'zDeath', {}, 2],
  ['zStep1', 0.38, 'zStep1', {}, 1], ['zStep2', 0.38, 'zStep2', {}, 1], ['zFeed', 1.2, 'zFeed', {}, 2], ['claw', 0.32, 'claw', {}, 2],
  ['skWail', 2.2, 'skWail', {}, 2], ['skStep', 0.22, 'skStep', {}, 3], ['rattle', 0.55, 'rattle', {}, 2], ['bones', 0.75, 'bones', {}, 2],
  ['rise', 1.9, 'rise', {}, 1], ['growl', 1.5, 'growl', {}, 2], ['bossRoar', 2.6, 'bossRoar', {}, 1], ['gBreath', 1.4, 'gBreath', {}, 2],
  ['slam', 0.9, 'slam', {}, 1],
  // mundo e coisas
  ['bell', 3.0, 'bell', { cracked: true, f: 196 }, 1], ['crow', 0.65, 'crow', {}, 2], ['flap', 0.95, 'flap', {}, 2],
  ['pickup', 0.65, 'pickup', {}, 1], ['marrow', 1.4, 'marrow', {}, 1], ['keyGet', 0.65, 'keyGet', {}, 1], ['paper', 0.7, 'paper', {}, 1],
  ['locked', 0.6, 'locked', {}, 1], ['door', 2.4, 'door', {}, 1], ['whoosh', 1.0, 'whoosh', {}, 1], ['stir', 3.6, 'stir', {}, 1],
  ['creak', 1.3, 'creak', {}, 2], ['chains', 1.0, 'chains', {}, 2], ['drip', 0.15, 'drip', {}, 3],
  ['flies', 1.75, 'flies', {}, 1], ['thunder', 3.5, 'thunder', {}, 2], ['rats', 0.7, 'rats', {}, 2], ['howl', 2.6, 'howl', {}, 2],
  // interface
  ['uiStart', 3.2, 'uiStart', {}, 1], ['uiOpen', 0.4, 'uiOpen', {}, 1], ['uiClose', 0.35, 'uiClose', {}, 1],
  ['uiMsg', 0.7, 'uiMsg', {}, 1], ['areaReveal', 3.4, 'areaReveal', {}, 1],
  // camadas contínuas
  ['fireLoop', 1.0, 'fireLoop', {}, 1, true], ['windBed', 6, 'windBed', {}, 1, 'xf'], ['roomTone', 4, 'roomTone', {}, 1, 'xf'],
].flatMap(([name, dur, design, o, n, loop]) => (n > 1 ? Array.from({ length: n }, (_, i) => [name + (i + 1), dur, design, o, loop]) : [[name, dur, design, o, loop]]));

// efeitos mais altos que a trilha antiga deixava (o André não ouvia nada); cada voz continua
// limitada ao volume máximo do registrador (1.0), como no chip
const SFX_GAIN = 2.0;
// teto de volume por amostra: metal batendo é agudo demais no máximo (a revisão acusava clique)
const CAP = { clang: 0.6, locked: 0.6, swing: 0.85, bones: 0.8, armor: 0.7, armorLand: 0.8 };

// eventos do ambiente: intervalo (s) entre um e outro, volume, alcance; "emit" = sai do emissor
// mais próximo daquele tipo (marcados no level.js), "around" = perto do jogador, "far" = de longe
const AMB = {
  creak: { every: [3.5, 8], vol: 0.8, range: 18, emit: true },
  chains: { every: [5, 11], vol: 0.6, range: 14, emit: true },
  flies: { every: [1.4, 1.9], vol: 0.6, range: 8, emit: true },
  drip: { every: [0.7, 2.6], vol: 0.5, around: [1.5, 6], indoor: true },
  rats: { every: [12, 28], vol: 0.55, around: [3, 7] },
  howl: { every: [7, 16], vol: 0.55, far: true, outdoor: true },
  thunder: { every: [28, 65], vol: 0.85, far: true },
  bell: { every: [40, 90], vol: 0.4, far: true },
  scream: { every: [16, 38], vol: 0.32, far: true },
  wail: { every: [24, 50], vol: 0.3, far: true },
};
const rand = ([a, b]) => a + Math.random() * (b - a);

async function bake([, dur, design, o, loop]) {
  const XF = loop === 'xf' ? 0.5 : 0;
  const n = Math.ceil(dur * RATE), nx = Math.ceil(XF * RATE);
  const ctx = new OfflineAudioContext(1, n + nx, RATE);
  const g = ctx.createGain();
  g.connect(ctx.destination);
  SFX[design](ctx, g, 0, XF ? { ...o, dur: dur + XF } : o);
  const buf = await ctx.startRendering();
  const pcm = buf.getChannelData(0);
  if (!nx) return pcm;
  // loop sem emenda: o meio segundo extra entra por cima do começo em fade cruzado
  const out = pcm.slice(0, n);
  for (let i = 0; i < nx; i++) { const k = i / nx; out[i] = pcm[i] * Math.sqrt(k) + pcm[n + i] * Math.sqrt(1 - k); }
  return out;
}

// prepara a gravação como se fazia antes de ir para o CD: limitador suave nos picos isolados (a
// interpolação gaussiana do chip já come metade de um pico de uma amostra só) e normalização para
// usar os 4 bits do ADPCM inteiros. O volume original volta no registrador; com o limitador o
// corpo do som sobe até +8 dB e o pico fica onde estava.
function normalize(pcm) {
  let m = 0;
  for (let i = 0; i < pcm.length; i++) m = Math.max(m, Math.abs(pcm[i]));
  if (m < 1e-6) return 1;
  // percentil 99,5 do módulo por histograma (ordenar 100 mil amostras por som pesava no carregamento)
  const H = new Uint32Array(1024);
  for (let i = 0; i < pcm.length; i++) H[Math.min(1023, Math.floor(Math.abs(pcm[i]) / m * 1023))]++;
  let acc = 0, bin = 1023;
  const lim = pcm.length * 0.995;
  for (let i = 0; i < 1024; i++) { acc += H[i]; if (acc >= lim) { bin = i; break; } }
  const q = Math.max(1e-6, (bin + 1) / 1023 * m);
  const drive = Math.max(1, Math.min(2.5, m / q));
  const th = Math.tanh(drive);
  for (let i = 0; i < pcm.length; i++) pcm[i] = 0.92 * Math.tanh(drive * pcm[i] / m) / th;
  return m / 0.92;
}

export class Sound {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.listener = { x: 0, y: 0, z: 0, yaw: 0 };
    this.t = 0;
    this.music = [];
    this.noiseT = 0;
    this.revSet = -1;
    this.amb = [];
    this.ambT = {};
  }

  // emissores do ambiente marcados no cenário: [{ kind: 'creak' | 'chains' | 'flies', x, y, z }]
  setAmbient(list) { this.amb = list || []; }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { this.ctx = new AC({ sampleRate: 44100, latencyHint: 'interactive' }); } catch { this.ctx = new AC(); }
    if (!this.ctx.audioWorklet) { console.warn('sem AudioWorklet: jogo sem som'); return; }
    this.boot().catch((e) => console.warn('SPU não iniciou', e));
  }

  // grava todos os efeitos e monta a RAM de som; não precisa de clique (OfflineAudioContext),
  // então começa já no carregamento e fica pronto enquanto a tela de título está aberta
  prepare() {
    if (this.prepared) return this.prepared;
    this.prepared = (async () => {
      const t0 = performance.now();
      const d = new SpuDriver();
      d.add('silence', new Float32Array(28), 44100, { loopStart: 0 });
      // banco de instrumentos (VAB): só os que as faixas usam; prefixo i_ para não colidir com os
      // efeitos de mesmo nome (o sino do instrumento não é o sino rachado da torre)
      const I = instruments();
      const used = new Set(Object.values(SONGS).flatMap((s) => s.tracks.map((tr) => tr.inst)));
      for (const k in I) if (used.has(k)) d.add('i_' + k, I[k].pcm, I[k].rate, { base: I[k].base, loopStart: I[k].loop });
      // efeitos gravados, em lotes (muitos OfflineAudioContext de uma vez travam alguns navegadores)
      for (let i = 0; i < BAKE.length; i += 12) {
        const part = BAKE.slice(i, i + 12);
        const pcms = await Promise.all(part.map(bake));
        part.forEach((b, j) => {
          const gain = normalize(pcms[j]);
          d.add(b[0], pcms[j], RATE, b[4] ? { loopStart: 0 } : {});
          d.samples[b[0]].gain = gain;
        });
        await new Promise((r) => setTimeout(r, 0));   // deixa a tela de título respirar
      }
      this.ramUsed = d.used;
      console.log(`[SPU] ${BAKE.length} efeitos, RAM de som ${(d.used / 1048576).toFixed(2)} MB, gravados em ${((performance.now() - t0) / 1000).toFixed(1)} s`);
      return d;
    })();
    return this.prepared;
  }

  async boot() {
    const d = await this.prepare();
    this.spu = d;
    await d.connect(this.ctx, this.ctx.destination);
    d.send({ t: 'master', vol: 1 });   // volume principal no máximo do registrador (0x3FFF)
    d.send({ t: 'reverb', vl: 0.35, vr: 0.35 });
    // camadas que nunca param: vento, a fogueira, o braseiro mais perto e o tom da capela
    const loop = (id, s) => d.send({ t: 'sfx', id, addr: d.samples[s].addr, pitch: d.pitchFor(s), vl: 0, vr: 0, rev: true, adsr: ADSR.loop });
    loop('wind', 'windBed');
    loop('fire', 'fireLoop');
    loop('fire2', 'fireLoop');
    loop('room', 'roomTone');
    this.roomV = 0;
    this.ready = true;
  }

  setListener(x, y, z, yaw) { Object.assign(this.listener, { x, y, z, yaw }); }

  // volume esquerdo/direito pela posição (o SPU não tem mais nada para "3D")
  place(pos, gain, range = 30) {
    if (!pos) return [gain, gain];
    const L = this.listener;
    const dx = pos.x - L.x, dy = (pos.y ?? L.y) - L.y, dz = pos.z - L.z;
    const d = Math.hypot(dx, dy, dz);
    if (d > range) return null;
    const g = gain / (1 + (d / 7) ** 2) * (1 - d / range);
    const rx = Math.cos(L.yaw), rz = -Math.sin(L.yaw);
    const pan = d > 0.01 ? Math.max(-1, Math.min(1, (dx * rx + dz * rz) / d)) * 0.8 : 0;
    return [g * Math.min(1, 1 - pan), g * Math.min(1, 1 + pan)];
  }

  resolve(song) {
    const d = this.spu;
    return {
      ...song,
      tracks: song.tracks.map((tr) => ({ addr: d.samples['i_' + tr.inst].addr, base: d.samples['i_' + tr.inst].base, p0: d.pitchFor('i_' + tr.inst), adsr: ADSR[tr.adsr], rev: tr.rev, vol: tr.vol, pan: tr.pan || 0, vib: tr.vib || 0 })),
    };
  }

  sting(name) {
    if (!this.ready) return;
    this.spu.send({ t: 'song', slot: 's', data: this.resolve(SONGS[name]), vol: 0.72 });
  }

  play(name, pos = null, o = {}) {
    if (!this.ready) return;
    if (name === 'victory') { this.sting(name); return; }
    // sem trilha: morrer é o sino rachado bem grave e o baque; acender a fogueira é a labareda
    if (name === 'death') {
      for (const m of this.music) m.target = 0;
      this.play('pDeath', null, { vol: 0.9 });
      this.play('bell', null, { f: 98, vol: 0.8, delay: 0.9 });
      return;
    }
    if (name === 'kindle') {
      this.play('whoosh', null, { vol: 0.9 });
      this.play('bell', null, { f: 294, vol: 0.3, delay: 0.25 });
      return;
    }
    let key = name, mul = (1 + (Math.random() - 0.5) * 0.06) * (o.pitch ?? 1);
    if (name === 'swing' && o.heavy) key = 'swingHeavy';
    if (name === 'hitFlesh' && o.big) key = 'hitFleshBig';
    if (name === 'step') key = 'step_' + (o.surface || 'stone');
    if (name === 'thud') mul = 1 / Math.max(0.5, Math.min(2, o.size ?? 1));
    if (name === 'bell') mul = (o.f || 196) / 196;
    if (name === 'pickup') mul = 1;
    // variações gravadas (zIdle1, zIdle2...): sorteia uma
    if (!this.spu.samples[key]) {
      const vs = [1, 2, 3, 4].map((i) => key + i).filter((k) => this.spu.samples[k]);
      if (vs.length) key = vs[Math.floor(Math.random() * vs.length)];
    }
    const s = this.spu.samples[key];
    if (!s) return;
    const gain = (o.vol ?? 1) * (s.gain || 1) * SFX_GAIN;
    let lr;
    if (o.dir !== undefined) {
      // de longe, numa direção (ângulo no mundo): só o pan, sem queda por distância
      const pan = Math.sin(o.dir - this.listener.yaw) * 0.8;
      lr = [gain * Math.min(1, 1 - pan), gain * Math.min(1, 1 + pan)];
    } else lr = this.place(pos, gain, o.range ?? 30);
    if (!lr) return;
    const cap = CAP[key] ?? CAP[key.replace(/\d+$/, '')] ?? 1;
    lr = [Math.min(cap, lr[0]), Math.min(cap, lr[1])];
    const send = () => this.spu.send({ t: 'sfx', addr: s.addr, pitch: this.spu.pitchFor(key, mul), vl: lr[0], vr: lr[1], rev: true, adsr: ADSR.sfx });
    if (o.delay) setTimeout(send, o.delay * 1000); else send();
  }

  // trilha: uma faixa por vez, com troca em fade (volume da sequência)
  setMusic(name, vol) {
    let cur = this.music.find((m) => m.name === name && m.target > 0);
    for (const m of this.music) if (m !== cur) m.target = 0;
    if (!name) return;
    if (!cur) {
      const slot = this.music.some((m) => m.slot === 'a') ? 'b' : 'a';
      if (this.music.some((m) => m.slot === slot)) return; // espera a anterior sumir
      cur = { name, slot, vol: 0, target: vol };
      this.music.push(cur);
      this.spu.send({ t: 'song', slot, data: this.resolve(SONGS[name]), vol: 0 });
    }
    cur.target = vol;
  }

  update(dt, s) {
    if (!this.ready) return;
    this.t += dt;
    const t = this.t, d = this.spu;
    // vento de fundo (amostra em loop) em rajadas lentas; dentro da capela, abafado
    const gust = (0.55 + 0.3 * Math.sin(t * 0.21) + 0.2 * Math.sin(t * 0.67 + 1)) * (s.indoor ? 0.35 : 1) * (s.dead ? 0.3 : 1);
    const wg = gust * (d.samples.windBed.gain || 1) * 1.1;
    d.send({ t: 'vol', id: 'wind', vl: Math.min(1, wg * (1 + 0.15 * Math.sin(t * 0.4))), vr: Math.min(1, wg * (1 - 0.15 * Math.sin(t * 0.4))) });
    // fogueira
    const fgain = (d.samples.fireLoop.gain || 1) * 4.2;
    const fg = Math.max(0, 1 - s.fireDist / 11) ** 2 * fgain;
    const lr = this.place({ x: 0, y: 0.5, z: 0 }, fg, 14) || [0, 0];
    d.send({ t: 'vol', id: 'fire', vl: Math.min(1, lr[0]), vr: Math.min(1, lr[1]) });
    // o braseiro/vela acesa mais perto (fora a fogueira) na segunda voz de fogo
    let nf = null, nd = 9;
    for (const e of this.amb) {
      if (e.kind !== 'fire') continue;
      const dd = Math.hypot(e.x - this.listener.x, e.y - this.listener.y, e.z - this.listener.z);
      if (dd < nd) { nd = dd; nf = e; }
    }
    const lr2 = nf ? this.place(nf, (1 - nd / 9) * fgain * 0.45 * (nf.k ?? 1), 9) || [0, 0] : [0, 0];
    d.send({ t: 'vol', id: 'fire2', vl: Math.min(1, lr2[0]), vr: Math.min(1, lr2[1]) });
    // tom de sala da capela
    this.roomV += ((s.indoor ? 1 : 0) - this.roomV) * Math.min(1, dt * 1.5);
    const rg = this.roomV * (d.samples.roomTone.gain || 1) * 1.6;
    d.send({ t: 'vol', id: 'room', vl: Math.min(1, rg), vr: Math.min(1, rg) });
    this.ambient(dt, s);
    this.body(dt, s);
    // reverb do chip: mais fundo dentro da capela
    const rv = s.indoor ? 0.6 : 0.32;
    if (rv !== this.revSet) { this.revSet = rv; d.send({ t: 'reverb', vl: rv, vr: rv }); }
    // trilha só na luta com o chefe
    if (s.boss && !s.dead && !s.title) this.setMusic('gaoler', 0.42);
    else this.setMusic(null);
    for (const m of this.music) {
      const step = dt / (m.target > m.vol ? 2.5 : 1.6);
      m.vol += Math.max(-step, Math.min(step, m.target - m.vol));
      d.send({ t: 'songvol', slot: m.slot, vol: m.vol });
      if (m.target === 0 && m.vol <= 0.001) { d.send({ t: 'songstop', slot: m.slot }); m.dead = true; }
    }
    this.music = this.music.filter((m) => !m.dead);
  }

  // o corpo do cavaleiro: coração com pouca vida, fôlego quando a estamina acaba
  body(dt, s) {
    if (s.dead || s.title || s.hp === undefined) { this.beatT = 0; return; }
    if (s.hp < 0.35) {
      this.beatT = (this.beatT || 0) - dt;
      if (this.beatT <= 0) {
        const k = 1 - s.hp / 0.35;
        this.beatT = 0.95 - 0.35 * k;
        this.play('heartbeat', null, { vol: 0.5 + 0.5 * k });
      }
    } else this.beatT = 0;
    if (s.st !== undefined) {
      if (s.st <= 0.5 && (this.lastSt ?? 1) > 0.5 && !(this.pantCool > 0)) { this.play('pant', null, { vol: 0.75 }); this.pantCool = 3; }
      this.lastSt = s.st;
      if (this.pantCool > 0) this.pantCool -= dt;
    }
  }

  // o lugar fazendo barulho: cada tipo de evento tem seu relógio
  ambient(dt, s) {
    if (s.dead) return;
    const L = this.listener;
    for (const kind in AMB) {
      const a = AMB[kind];
      if (this.ambT[kind] === undefined) this.ambT[kind] = rand(a.every) * 0.4;
      this.ambT[kind] -= dt;
      if (this.ambT[kind] > 0) continue;
      this.ambT[kind] = rand(a.every);
      if ((a.indoor && !s.indoor) || (a.outdoor && s.indoor)) continue;
      // no chefe a música manda; o ambiente de longe se cala
      if (s.boss && a.far) continue;
      const pitch = 0.88 + Math.random() * 0.24;
      if (a.emit) {
        let best = null, bd = a.range;
        for (const e of this.amb) {
          if (e.kind !== kind) continue;
          const dd = Math.hypot(e.x - L.x, e.y - L.y, e.z - L.z);
          if (dd < bd) { bd = dd; best = e; }
        }
        if (!best) { this.ambT[kind] = 1; continue; }
        this.play(kind, best, { vol: a.vol, range: a.range, pitch });
      } else if (a.around) {
        const ang = Math.random() * Math.PI * 2, r = rand(a.around);
        const pos = { x: L.x + Math.sin(ang) * r, y: L.y - (kind === 'drip' ? -1.5 : 1.3), z: L.z + Math.cos(ang) * r };
        this.play(kind, pos, { vol: a.vol, range: 14, pitch });
      } else {
        const dir = Math.random() * Math.PI * 2;
        const vol = a.vol * (s.indoor ? 0.55 : 1);
        if (kind === 'bell') {
          // o sino rachado da torre, tocado pelo vento; grave
          const tw = Math.atan2(10.1 - L.x, -10.6 - L.z);
          this.play('bell', null, { f: 131, vol, dir: tw });
        } else if (kind === 'scream') {
          // alguém (ou alguma coisa) grita longe, mais grave pela distância
          const k = ['zAlert1', 'zAlert2', 'zAlert3', 'zHurt1', 'zDeath'][Math.floor(Math.random() * 5)];
          this.play(k, null, { vol, dir, pitch: 0.72 + Math.random() * 0.16 });
        } else if (kind === 'wail') this.play('skWail', null, { vol, dir, pitch: 0.7 + Math.random() * 0.2 });
        else this.play(kind, null, { vol, dir, pitch });
      }
    }
  }
}
