// sfxfull.js — o resto dos efeitos (pedido do André: "sons pra tudo", sem o limite de RAM do PS1).
// Como em sfxdesign.js, nada aqui toca no jogo: cada desenho é gravado uma vez a 44,1 kHz e vira
// amostra do SPU. Regras de ouvido que valem para todos:
//  - ataque de 3 ms ou mais em qualquer coisa aguda (mais seco vira clique digital na revisão);
//  - várias tomadas do mesmo som (nome1, nome2...) em vez de um som só repetido;
//  - camadas: o corpo (grave), o material (médio) e o detalhe (agudo), cada uma com o seu tempo.
import { SFX, noise, env, filt, osc, chain, rnd, zvoice, gurgle, armorHit, mail, UH, OH, AH } from './sfxdesign.js';

// ruído que muda de cor no tempo (filtro passa-faixa varrendo)
function sweep(ctx, out, t, dur, f0, f1, q, a, att = 0.01) {
  const f = filt(ctx, 'bandpass', f0, q);
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  chain(noise(ctx, t, dur), f, env(ctx, t, att, a, Math.max(0.02, dur - att)), out);
}
// baque grave (seno caindo)
function boom(ctx, out, t, f0, f1, dur, a, att = 0.004) {
  const b = osc(ctx, 'sine', f0, t, dur);
  b.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.9);
  chain(b, env(ctx, t, att, a, dur), out);
}
// sino/tinido: parciais com decaimentos próprios
function ring(ctx, out, t, f, parts, a, att = 0.004) {
  for (const [m, g, d] of parts) chain(osc(ctx, 'sine', f * m, t, d + 0.05), env(ctx, t, att, a * g, d), out);
}
// voz humana (o cavaleiro): menos tremor e menos aspereza que os mortos
function human(ctx, out, t, o) {
  zvoice(ctx, out, t, { jitter: 0.035, rasp: 0.18, raspHz: 95, breath: 0.45, breathF: 1500, ...o });
}

// ---------- passos de bota (3 tomadas por chão; o calcanhar e depois a sola) ----------
SFX.step = (ctx, out, t, o = {}) => {
  const s = o.surface || 'stone', v = o.vol ?? 0.3;
  const toe = rnd(0.045, 0.075);
  if (s === 'stone') {
    // couro na pedra: estalo surdo + raspão de areia
    for (const [dt, k] of [[0, 1], [toe, 0.55]]) {
      chain(noise(ctx, t + dt, 0.06), filt(ctx, 'bandpass', rnd(1100, 1500), 1.4), env(ctx, t + dt, 0.003, v * 0.9 * k, 0.045), out);
      boom(ctx, out, t + dt, rnd(130, 170), 80, 0.06, v * 0.5 * k);
    }
    chain(noise(ctx, t + toe, 0.12), filt(ctx, 'bandpass', 3600, 0.9), env(ctx, t + toe, 0.02, v * 0.12, 0.09), out);
  } else if (s === 'dirt') {
    // terra batida: abafado, com pedrisco
    for (const [dt, k] of [[0, 1], [toe, 0.6]]) {
      chain(noise(ctx, t + dt, 0.09), filt(ctx, 'lowpass', rnd(600, 800), 0.8), env(ctx, t + dt, 0.004, v * 1.2 * k, 0.07), out);
      boom(ctx, out, t + dt, 110, 60, 0.07, v * 0.5 * k);
    }
    for (let i = 0; i < 6; i++) {
      const tt = t + rnd(0.01, 0.12);
      chain(noise(ctx, tt, 0.02), filt(ctx, 'bandpass', rnd(1800, 3200), 3), env(ctx, tt, 0.003, v * rnd(0.08, 0.18), 0.015), out);
    }
  } else {
    // capim seco: o pé entra amassando
    sweep(ctx, out, t, 0.18, 2400, 1200, 0.9, v * 0.55, 0.02);
    chain(noise(ctx, t, 0.08), filt(ctx, 'lowpass', 500, 0.8), env(ctx, t, 0.004, v * 0.9, 0.06), out);
    for (let i = 0; i < 8; i++) {
      const tt = t + rnd(0.02, 0.16);
      chain(noise(ctx, tt, 0.02), filt(ctx, 'bandpass', rnd(2500, 4500), 4), env(ctx, tt, 0.003, v * rnd(0.05, 0.12), 0.012), out);
    }
  }
};

// passos dos esqueletos: osso oco batendo na terra + chocalho dos ossos soltos
SFX.skStep = (ctx, out, t) => {
  for (const [dt, f] of [[0, rnd(900, 1200)], [rnd(0.04, 0.07), rnd(1400, 1800)]]) {
    chain(noise(ctx, t + dt, 0.04), filt(ctx, 'bandpass', f, 6), env(ctx, t + dt, 0.003, 0.5, 0.035), out);
  }
  for (let i = 0; i < 5; i++) {
    const tt = t + rnd(0.02, 0.15);
    chain(noise(ctx, tt, 0.025), filt(ctx, 'bandpass', rnd(2000, 3200), 5), env(ctx, tt, 0.003, rnd(0.1, 0.22), 0.02), out);
  }
  chain(noise(ctx, t, 0.07), filt(ctx, 'lowpass', 400), env(ctx, t, 0.004, 0.25, 0.05), out);
};

// ---------- escudo ----------
// levantar o escudo: correia de couro, a madeira encostando no braço, a armadura mexendo
SFX.shieldUp = (ctx, out, t) => {
  const c = osc(ctx, 'sawtooth', rnd(90, 110), t, 0.16);
  chain(c, filt(ctx, 'bandpass', 700, 3), env(ctx, t, 0.03, 0.12, 0.12), out);
  chain(noise(ctx, t + 0.05, 0.08), filt(ctx, 'bandpass', 380, 1.5), env(ctx, t + 0.05, 0.005, 0.5, 0.06), out);
  boom(ctx, out, t + 0.05, 140, 90, 0.08, 0.3);
  mail(ctx, out, t + 0.02, 0.14, 10, 0.03);
};
// golpe no escudo: tábua grossa levando a pancada + o aro de ferro vibrando
SFX.shieldHit = (ctx, out, t, o = {}) => {
  const h = o.heavy ? 1.35 : 1;
  boom(ctx, out, t, 120 / h, 55, 0.22 * h, 0.9);
  chain(noise(ctx, t, 0.16 * h), filt(ctx, 'bandpass', rnd(260, 330) / h, 1.2), env(ctx, t, 0.004, 0.8, 0.13 * h), out);
  chain(noise(ctx, t, 0.05), filt(ctx, 'bandpass', 1400, 1.5), env(ctx, t, 0.004, 0.35, 0.04), out);
  ring(ctx, out, t + 0.004, rnd(560, 640) / Math.sqrt(h), [[1, 0.22, 0.5], [1.63, 0.12, 0.35], [2.41, 0.06, 0.22]], 0.6);
  // lascas e o metal da armadura tremendo atrás
  mail(ctx, out, t + 0.03, 0.18, 12, 0.03);
};
// guarda quebrada: o escudo cede, a madeira racha e o braço é jogado para trás
SFX.guardBreak = (ctx, out, t) => {
  SFX.shieldHit(ctx, out, t, { heavy: true });
  for (let i = 0; i < 14; i++) {
    const tt = t + 0.02 + i * rnd(0.008, 0.02);
    chain(noise(ctx, tt, 0.02), filt(ctx, 'bandpass', rnd(900, 2200), 2), env(ctx, tt, 0.003, rnd(0.2, 0.45), 0.015), out);
  }
  armorHit(ctx, out, t + 0.12, rnd(900, 1100), 0.25, 0.09);
  mail(ctx, out, t + 0.1, 0.3, 24, 0.05);
  human(ctx, out, t + 0.08, { f0: 150, f1: 110, dur: 0.4, formants: AH, vol: 0.35, att: 0.02 });
};

// ---------- o cavaleiro apanhando ----------
// a lâmina/garra acerta a armadura: chapa amassando, malha e a carne por baixo
SFX.hitArmor = (ctx, out, t) => {
  armorHit(ctx, out, t, rnd(480, 620), 0.32, 0.1);
  chain(noise(ctx, t, 0.06), filt(ctx, 'bandpass', rnd(1500, 2100), 2), env(ctx, t, 0.004, 0.45, 0.05), out);
  boom(ctx, out, t, 95, 45, 0.18, 0.7);
  chain(noise(ctx, t, 0.2), filt(ctx, 'lowpass', 900, 0.8), env(ctx, t, 0.004, 0.4, 0.16), out);
  mail(ctx, out, t + 0.02, 0.2, 14, 0.04);
};
// gemido de dor do cavaleiro (três tomadas, mesmo homem)
SFX.pHurt = (ctx, out, t) => {
  const f = rnd(118, 138);
  human(ctx, out, t, { f0: f * 1.15, f1: f * 0.8, dur: rnd(0.3, 0.42), formants: Math.random() < 0.5 ? AH : UH, vol: 0.42, att: 0.015 });
  chain(noise(ctx, t, 0.08), filt(ctx, 'bandpass', 1300, 1.5), env(ctx, t, 0.004, 0.12, 0.07), out);
};
// esforço: o ar saindo no golpe forte e no pulo ("hah")
SFX.pEffort = (ctx, out, t) => {
  sweep(ctx, out, t, 0.24, 1500, 900, 1.2, 0.35, 0.02);
  human(ctx, out, t, { f0: rnd(105, 120), f1: 95, dur: 0.22, formants: AH, vol: 0.18, att: 0.02, breath: 0.9 });
};
// morte do cavaleiro: gemido longo que perde o ar + a armadura indo ao chão
SFX.pDeath = (ctx, out, t) => {
  human(ctx, out, t, { f0: 150, f1: 70, curve: 1.4, dur: 1.4, formants: OH, vol: 0.45, att: 0.03, breath: 0.6, rasp: 0.3 });
  armorHit(ctx, out, t + 0.75, 820, 0.3, 0.12);
  armorHit(ctx, out, t + 0.86, 760, 0.2, 0.1);
  mail(ctx, out, t + 0.74, 0.4, 30, 0.05);
  boom(ctx, out, t + 0.75, 85, 40, 0.35, 0.8);
  chain(noise(ctx, t + 0.75, 0.3), filt(ctx, 'lowpass', 600), env(ctx, t + 0.75, 0.004, 0.5, 0.25), out);
};
// caindo no abismo: o grito que vai sumindo
SFX.pFall = (ctx, out, t) => {
  human(ctx, out, t, { f0: 240, f1: 170, curve: 0.8, dur: 1.9, formants: AH, vol: 0.5, att: 0.05, rasp: 0.35, raspHz: 70 });
  sweep(ctx, out, t, 2.0, 700, 300, 0.6, 0.25, 0.4);
};
// acordando no meio dos corpos: o ar entrando de uma vez
SFX.pGasp = (ctx, out, t) => {
  sweep(ctx, out, t, 0.55, 700, 1900, 2, 0.55, 0.06);
  human(ctx, out, t + 0.05, { f0: 160, f1: 220, curve: 0.6, dur: 0.45, formants: [[500, 4, 0.8], [1700, 5, 0.6], [2600, 7, 0.2]], vol: 0.12, att: 0.08, breath: 1.2 });
  sweep(ctx, out, t + 0.75, 0.8, 1400, 600, 1.5, 0.3, 0.1);
};
// sem fôlego (estamina zerada): puxar e soltar o ar
SFX.pant = (ctx, out, t) => {
  for (const [dt, a, b] of [[0, 900, 1600], [0.32, 1500, 800], [0.62, 900, 1600], [0.92, 1500, 800]]) sweep(ctx, out, t + dt, 0.26, a, b, 1.8, 0.3, 0.05);
};
// coração batendo (pouca vida): "tum-tum" grave
SFX.heartbeat = (ctx, out, t) => {
  boom(ctx, out, t, 62, 40, 0.16, 1, 0.012);
  boom(ctx, out, t + 0.17, 55, 36, 0.2, 0.75, 0.012);
  chain(noise(ctx, t, 0.1), filt(ctx, 'lowpass', 160), env(ctx, t, 0.01, 0.4, 0.08), out);
};

// ---------- o frasco de sebo ----------
SFX.cork = (ctx, out, t) => {
  const p = osc(ctx, 'sine', 520, t, 0.07);
  p.frequency.exponentialRampToValueAtTime(180, t + 0.05);
  chain(p, env(ctx, t, 0.003, 0.5, 0.05), out);
  chain(noise(ctx, t, 0.04), filt(ctx, 'bandpass', 1800, 2), env(ctx, t, 0.003, 0.3, 0.03), out);
  ring(ctx, out, t + 0.09, 2350, [[1, 0.5, 0.25], [2.32, 0.2, 0.15]], 0.18);
};
// a cura entrando: um calor que sobe (acorde de sinos lento, sem ataque)
SFX.heal = (ctx, out, t) => {
  for (const [f, a] of [[293.7, 0.2], [440, 0.16], [587.3, 0.12], [880, 0.06]]) {
    const o = osc(ctx, 'triangle', f, t, 1.3);
    o.frequency.linearRampToValueAtTime(f * 1.01, t + 1.2);
    chain(o, env(ctx, t, 0.35, a, 0.9), out);
  }
  sweep(ctx, out, t, 1.2, 500, 2500, 1.2, 0.12, 0.4);
};
// frasco vazio: o vidro chacoalhando sem nada dentro
SFX.flaskEmpty = (ctx, out, t) => {
  for (const dt of [0, 0.14, 0.23]) ring(ctx, out, t + dt, rnd(2100, 2500), [[1, 0.6, 0.18], [2.4, 0.25, 0.1]], 0.2);
  chain(noise(ctx, t, 0.3), filt(ctx, 'bandpass', 900, 1), env(ctx, t, 0.02, 0.08, 0.25), out);
};

// ---------- a espada ----------
// lâmina batendo na pedra (golpe que pega na parede): faísca de metal + a pedra
SFX.swordStone = (ctx, out, t) => {
  ring(ctx, out, t + 0.003, rnd(1700, 2100), [[1, 0.35, 0.3], [1.52, 0.18, 0.22], [2.31, 0.08, 0.12]], 0.5);
  chain(noise(ctx, t, 0.07), filt(ctx, 'bandpass', 900, 1.2), env(ctx, t, 0.004, 0.7, 0.06), out);
  boom(ctx, out, t, 160, 90, 0.08, 0.4);
  // areia caindo da parede
  chain(noise(ctx, t + 0.04, 0.35), filt(ctx, 'bandpass', 3400, 0.9), env(ctx, t + 0.04, 0.05, 0.08, 0.3), out);
};
// garra do morto (sem arma): braço cortando o ar, curto e sujo
SFX.claw = (ctx, out, t) => {
  sweep(ctx, out, t, 0.24, 400, 1300, 1.3, 0.45, 0.06);
  chain(noise(ctx, t + 0.05, 0.12), filt(ctx, 'bandpass', 700, 1), env(ctx, t + 0.05, 0.02, 0.15, 0.1), out);
};

// ---------- corpos e gore ----------
// corpo caindo no chão: o peso + carne batendo + o que ele carrega
SFX.bodyFall = (ctx, out, t) => {
  boom(ctx, out, t, rnd(80, 95), 38, 0.32, 1);
  chain(noise(ctx, t, 0.22), filt(ctx, 'lowpass', 700, 0.8), env(ctx, t, 0.004, 0.7, 0.2), out);
  const w = filt(ctx, 'bandpass', 600, 3);
  w.frequency.setValueAtTime(800, t + 0.02);
  w.frequency.exponentialRampToValueAtTime(250, t + 0.18);
  chain(noise(ctx, t + 0.02, 0.2), w, env(ctx, t + 0.02, 0.006, 0.4, 0.17), out);
  // segunda batida: braço/cabeça caindo um pouco depois
  boom(ctx, out, t + rnd(0.12, 0.2), 120, 60, 0.12, 0.35);
};
// degola: corte que pega osso, o estalo da vértebra e o molhado
SFX.decap = (ctx, out, t) => {
  chain(noise(ctx, t, 0.05), filt(ctx, 'bandpass', 2200, 1.5), env(ctx, t, 0.004, 0.5, 0.04), out);
  chain(noise(ctx, t + 0.015, 0.03), filt(ctx, 'bandpass', 1500, 4), env(ctx, t + 0.015, 0.004, 0.6, 0.02), out);
  boom(ctx, out, t, 140, 60, 0.12, 0.6);
  const w = filt(ctx, 'bandpass', 900, 5);
  w.frequency.setValueAtTime(1100, t + 0.03);
  w.frequency.exponentialRampToValueAtTime(260, t + 0.3);
  chain(noise(ctx, t + 0.03, 0.32), w, env(ctx, t + 0.03, 0.01, 0.55, 0.28), out);
  gurgle(ctx, out, t + 0.1, 0.5, 0.18, 22);
};
// jato de sangue: chiado pulsando com o coração que ainda bate
SFX.spurt = (ctx, out, t) => {
  const g = ctx.createGain(), dur = 1.8;
  g.gain.setValueAtTime(0, t);
  for (let k = 0; k < 6; k++) {
    const tt = t + k * 0.3, a = 0.5 * Math.pow(0.78, k);
    g.gain.linearRampToValueAtTime(a, tt + 0.04);
    g.gain.linearRampToValueAtTime(a * 0.25, tt + 0.26);
  }
  g.gain.linearRampToValueAtTime(0, t + dur);
  chain(noise(ctx, t, dur), filt(ctx, 'bandpass', 1900, 0.9), g, out);
  chain(noise(ctx, t, dur), filt(ctx, 'lowpass', 500), env(ctx, t, 0.05, 0.12, dur - 0.05), out);
};
// pedaço de carne caindo: tapa molhado
SFX.gibLand = (ctx, out, t) => {
  boom(ctx, out, t, rnd(100, 130), 55, 0.1, 0.6);
  chain(noise(ctx, t, 0.09), filt(ctx, 'bandpass', rnd(500, 750), 1.5), env(ctx, t, 0.004, 0.6, 0.08), out);
  chain(noise(ctx, t + 0.01, 0.05), filt(ctx, 'bandpass', 1800, 3), env(ctx, t + 0.01, 0.004, 0.15, 0.04), out);
};
// osso caindo: batidas secas que quicam
SFX.boneLand = (ctx, out, t) => {
  let tt = t;
  for (let i = 0; i < 3; i++) {
    chain(noise(ctx, tt, 0.03), filt(ctx, 'bandpass', rnd(1200, 1900), 6), env(ctx, tt, 0.003, 0.5 * Math.pow(0.55, i), 0.03), out);
    tt += 0.09 * Math.pow(0.6, i);
  }
};

// ---------- o Carcereiro ----------
// urro de quando ele vê você (abre a luta)
SFX.bossRoar = (ctx, out, t) => {
  zvoice(ctx, out, t, { f0: 55, f1: 92, curve: 0.4, dur: 2.1, jitter: 0.08, rasp: 0.95, raspHz: 24, formants: [[500, 3, 1.4], [900, 4, 0.8], [2200, 6, 0.2]], vol: 0.55, att: 0.15, breath: 0.4 });
  zvoice(ctx, out, t + 0.05, { f0: 110, f1: 170, curve: 0.4, dur: 1.9, jitter: 0.1, rasp: 0.7, raspHz: 40, formants: AH, vol: 0.25, att: 0.2 });
  boom(ctx, out, t, 45, 30, 2.2, 0.7, 0.3);
};
// respiração pesada do gordo
SFX.gBreath = (ctx, out, t) => {
  sweep(ctx, out, t, 0.7, 350, 700, 1.4, 0.5, 0.2);
  zvoice(ctx, out, t + 0.75, { f0: 70, f1: 55, dur: 0.6, jitter: 0.1, rasp: 0.9, raspHz: 30, formants: UH, vol: 0.25, att: 0.1, breath: 0.8 });
};

// ---------- mundo ----------
// medula entrando no corpo (matar, pegar): um sopro que sobe com brilho
SFX.marrow = (ctx, out, t) => {
  sweep(ctx, out, t, 0.9, 300, 2400, 2.5, 0.35, 0.3);
  for (const [f, d] of [[523.3, 0.1], [784, 0.25], [1046.5, 0.4]]) {
    const o = osc(ctx, 'sine', f, t + d, 0.9);
    const v = osc(ctx, 'sine', 6, t + d, 0.9), vg = ctx.createGain();
    vg.gain.value = f * 0.01; v.connect(vg); vg.connect(o.frequency);
    chain(o, env(ctx, t + d, 0.12, 0.12, 0.7), out);
  }
};
// chave: o molho de ferro tilintando
SFX.keyGet = (ctx, out, t) => {
  for (let i = 0; i < 5; i++) ring(ctx, out, t + i * rnd(0.05, 0.09), rnd(2600, 3300), [[1, 0.5, 0.2], [1.8, 0.25, 0.12], [2.7, 0.1, 0.08]], 0.18);
  boom(ctx, out, t, 300, 200, 0.05, 0.15);
};
// pergaminho/papel velho sendo aberto
SFX.paper = (ctx, out, t) => {
  for (let i = 0; i < 16; i++) {
    const tt = t + rnd(0, 0.55);
    chain(noise(ctx, tt, 0.04), filt(ctx, 'bandpass', rnd(2500, 5000), 2), env(ctx, tt, 0.004, rnd(0.08, 0.2), rnd(0.02, 0.04)), out);
  }
  sweep(ctx, out, t, 0.6, 3500, 2000, 0.8, 0.12, 0.1);
};
// voltar à vida na fogueira: o ar e o fogo voltando de uma vez
SFX.respawn = (ctx, out, t) => {
  sweep(ctx, out, t, 1.3, 150, 1500, 1.5, 0.45, 1.0);
  boom(ctx, out, t + 1.1, 70, 40, 0.6, 0.6, 0.02);
  SFX.pGasp(ctx, out, t + 1.05);
};
// sentar na fogueira: a armadura arriando
SFX.sit = (ctx, out, t) => {
  armorHit(ctx, out, t, 950, 0.18, 0.08);
  armorHit(ctx, out, t + 0.18, 820, 0.22, 0.1);
  mail(ctx, out, t, 0.45, 30, 0.04);
  boom(ctx, out, t + 0.18, 100, 50, 0.2, 0.4);
};
// algo acorda lá embaixo (o sino): o chão rosna
SFX.stir = (ctx, out, t) => {
  const f = filt(ctx, 'lowpass', 140, 1);
  chain(noise(ctx, t, 3.4), f, env(ctx, t, 0.9, 0.9, 2.4), out);
  boom(ctx, out, t + 0.4, 38, 30, 2.6, 0.5, 0.6);
  zvoice(ctx, out, t + 1.2, { f0: 60, f1: 48, dur: 1.8, jitter: 0.1, rasp: 0.9, raspHz: 22, formants: UH, vol: 0.18, att: 0.5 });
};
// corvos levantando voo: asas batendo
SFX.flap = (ctx, out, t) => {
  for (let i = 0; i < 9; i++) {
    const tt = t + i * rnd(0.075, 0.095), a = 0.5 * Math.pow(0.85, i);
    sweep(ctx, out, tt, 0.07, 500, 1300, 1, a, 0.012);
  }
};

// ---------- interface ----------
// começar o jogo: pancada funda com sino
SFX.uiStart = (ctx, out, t) => {
  boom(ctx, out, t, 55, 35, 1.8, 0.9, 0.01);
  chain(noise(ctx, t, 1.2), filt(ctx, 'lowpass', 300), env(ctx, t, 0.01, 0.5, 1.1), out);
  ring(ctx, out, t + 0.02, 220, [[1, 0.4, 3], [2.01, 0.2, 2.2], [2.76, 0.12, 1.6], [5.4, 0.05, 0.8]], 0.5, 0.006);
};
// pausa / volta: batidinha de metal abafada
SFX.uiOpen = (ctx, out, t) => {
  boom(ctx, out, t, 180, 120, 0.12, 0.35);
  ring(ctx, out, t, 1180, [[1, 0.6, 0.35], [2.7, 0.2, 0.2]], 0.15, 0.005);
};
SFX.uiClose = (ctx, out, t) => {
  boom(ctx, out, t, 150, 100, 0.1, 0.3);
  ring(ctx, out, t, 880, [[1, 0.6, 0.3], [2.7, 0.2, 0.15]], 0.13, 0.005);
};
// mensagem na tela: tinido curto e baixo
SFX.uiMsg = (ctx, out, t) => ring(ctx, out, t, 990, [[1, 0.6, 0.6], [2.01, 0.25, 0.4], [3.1, 0.1, 0.25]], 0.12, 0.006);
// nome de lugar novo: o ar pesado se abrindo, com um sino grave longe
SFX.areaReveal = (ctx, out, t) => {
  boom(ctx, out, t, 48, 32, 2.6, 0.8, 0.05);
  sweep(ctx, out, t, 2.4, 200, 900, 1.2, 0.2, 0.6);
  ring(ctx, out, t + 0.08, 146.8, [[1, 0.35, 3.2], [2.01, 0.16, 2.4], [2.76, 0.1, 1.8], [4.1, 0.05, 1.1]], 0.45, 0.01);
};

// ---------- camadas contínuas (amostras com loop) ----------
// vento de fundo: rajadas lentas com assovio fraco (o loop fecha em fade cruzado no bake)
SFX.windBed = (ctx, out, t, o = {}) => {
  const dur = o.dur ?? 6;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.5, t);
  for (let k = 1; k <= 6; k++) g.gain.linearRampToValueAtTime(0.35 + Math.random() * 0.5, t + (dur * k) / 6);
  const lp = filt(ctx, 'lowpass', 700, 0.7);
  lp.frequency.setValueAtTime(500, t);
  for (let k = 1; k <= 4; k++) lp.frequency.linearRampToValueAtTime(rnd(380, 1100), t + (dur * k) / 4);
  chain(noise(ctx, t, dur), lp, g, out);
  const bp = filt(ctx, 'bandpass', 520, 14), bg = ctx.createGain();
  bg.gain.setValueAtTime(0, t);
  bg.gain.linearRampToValueAtTime(0.5, t + dur * 0.4);
  bg.gain.linearRampToValueAtTime(0.1, t + dur);
  chain(noise(ctx, t, dur), bp, bg, out);
};
// tom de sala da capela: pedra fechada, grave e parado
SFX.roomTone = (ctx, out, t, o = {}) => {
  const dur = o.dur ?? 4;
  chain(noise(ctx, t, dur), filt(ctx, 'lowpass', 180, 0.7), env(ctx, t, 0.01, 0.6, dur, 0.6), out);
  chain(osc(ctx, 'sine', 58, t, dur), env(ctx, t, 0.01, 0.08, dur, 0.08), out);
};
