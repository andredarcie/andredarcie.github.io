// ============================================================
//  FOLEY PROCEDURAL DE PASSOS REALISTAS POR SUPERFÍCIE
//  Cada superfície modela sua própria física acústica:
//   - tile    : porcelanato duro e reflexivo (estalo curto + brilho cerâmico + sala)
//   - wood    : piso de madeira interno (ressonância oca quente + micro-rangido sutil)
//   - deck    : deck externo suspenso (tábua mais oca ao ar livre + leve poeira)
//   - rug     : tapete/carpete macio (grave abafado + roçar suave de fibras)
//   - grass   : grama (solo amortecido + farfalhar granular de folhas dobrando)
//   - stone   : calçada/pisante/concreto (impacto mineral seco + micro-grãos de areia)
//   - asphalt : asfalto da rua (seco, áspero e mais granuloso ao ar livre)
//   - stairs  : degraus de entrada (impacto firme + reflexões dos muros da escada)
// ============================================================

// Filtro State-Variable (2 polos) para esculpir bandas reais por camada sonora.
function makeSVF(rate){
  let lp = 0, bp = 0;
  return (x, freq, q) => {
    const f = Math.min(0.85, 2 * Math.sin(Math.PI * Math.min(freq, rate * 0.42) / rate));
    const damp = 1 / Math.max(0.5, q);
    const hp = x - lp - damp * bp;
    bp += f * hp;
    lp += f * bp;
    return { lp, bp, hp };
  };
}

// Ruído rosa suave (1/f) para texturas orgânicas mais naturais que ruído branco puro.
function makePink(){
  let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0;
  return () => {
    const w = Math.random()*2 - 1;
    b0 = 0.99886*b0 + w*0.0555179;
    b1 = 0.99332*b1 + w*0.0750759;
    b2 = 0.96900*b2 + w*0.1538520;
    b3 = 0.86650*b3 + w*0.3104856;
    b4 = 0.55000*b4 + w*0.5329522;
    b5 = -0.7616*b5 - w*0.0168980;
    const out = (b0+b1+b2+b3+b4+b5+b6 + w*0.5362) * 0.14;
    b6 = w*0.115926;
    return out;
  };
}

function addEarlyReflections(samples, rate, taps){
  const copy = Float32Array.from(samples);
  for(const [ms, gain] of taps){
    const d = Math.round(rate * ms * 0.001);
    let lp = 0;
    const a = 1 - Math.exp(-2 * Math.PI * 3400 / rate);
    for(let i = d; i < samples.length; i++){
      lp += (copy[i - d] - lp) * a;
      samples[i] += lp * gain;
    }
  }
}

// Gera uma variação única e realista de passo (calcanhar + rolamento do antepé) para cada superfície.
function buildStepBuffer(ctx, surface){
  const rate = ctx.sampleRate;
  const dur = (surface === 'grass' || surface === 'deck' || surface === 'wood') ? 0.38 : 0.34;
  const len = Math.ceil(rate * dur);
  const buffer = ctx.createBuffer(1, len, rate);
  const out = buffer.getChannelData(0);
  const pink = makePink();
  const rnd = (a, b) => a + Math.random() * (b - a);

  // Calcanhar (t=0) e apoio do antepé/sola (~62–96ms depois, menos impacto, mais atrito).
  const toeDelay = surface === 'grass' ? rnd(0.068, 0.095)
                 : surface === 'rug'   ? rnd(0.065, 0.092)
                 : rnd(0.058, 0.086);
  const phases = [
    { start: 0, gain: 1.0, isToe: false },
    { start: toeDelay, gain: surface === 'grass' ? 0.72 : 0.56, isToe: true }
  ];

  // Pequena chance de micro-rangido orgânico no piso de madeira.
  const hasCreak = (surface === 'wood' || surface === 'deck') && Math.random() < 0.22;
  const creakStart = rnd(0.035, 0.095), creakFreq = rnd(420, 740);

  for(const ph of phases){
    const offset = Math.floor(ph.start * rate);
    const f1 = makeSVF(rate), f2 = makeSVF(rate), f3 = makeSVF(rate);
    const pJitter = rnd(0.92, 1.09);

    // Pré-agenda micro-grãos (pedrinhas/areia em stone/asphalt ou lâminas dobrando em grass).
    const grains = [];
    if(surface === 'grass'){
      const count = ph.isToe ? 16 : 22;
      for(let g = 0; g < count; g++){
        grains.push({ t: rnd(0.004, 0.145), amp: rnd(0.35, 1.0), decay: rnd(140, 320), freq: rnd(2200, 6200) });
      }
    } else if(surface === 'stone' || surface === 'asphalt' || surface === 'stairs'){
      const count = surface === 'asphalt' ? (ph.isToe ? 11 : 15) : (ph.isToe ? 5 : 8);
      for(let g = 0; g < count; g++){
        grains.push({ t: rnd(0.002, 0.075), amp: rnd(0.3, 1.0), decay: rnd(380, 900), freq: rnd(3200, 7800) });
      }
    }

    // Frequências modais características por material.
    const m1 = (surface === 'tile' ? 195 : surface === 'wood' ? 108 : surface === 'deck' ? 84
              : surface === 'stairs' ? 148 : surface === 'stone' ? 155 : surface === 'asphalt' ? 132
              : surface === 'rug' ? 76 : 64) * pJitter;
    const m2 = m1 * (surface === 'tile' ? 2.85 : surface === 'wood' ? 2.18 : surface === 'deck' ? 2.08 : 1.72);
    const m3 = m1 * (surface === 'tile' ? 6.4  : surface === 'wood' ? 3.9  : 3.4);

    let gCursor = 0;
    grains.sort((a, b) => a.t - b.t);
    let activeGrain = 0, grainFreq = 3500;

    for(let i = offset; i < len; i++){
      const t = (i - offset) / rate;
      if(t > 0.26) break;
      const w = Math.random()*2 - 1;
      const pk = pink();
      const envIn = 1 - Math.exp(-t * (surface === 'rug' || surface === 'grass' ? 280 : 2400));

      while(gCursor < grains.length && t >= grains[gCursor].t){
        activeGrain += grains[gCursor].amp;
        grainFreq = grains[gCursor].freq;
        gCursor++;
      }
      activeGrain *= Math.exp(- (surface === 'grass' ? 190 : 520) / rate);

      let sig = 0;

      if(surface === 'tile'){
        // Porcelanato: estalo cerâmico curto e limpo + corpo rígido seco + micro-atrito de sola.
        const body = (Math.sin(2*Math.PI*m1*t)*0.22 + Math.sin(2*Math.PI*m2*t)*0.11 + Math.sin(2*Math.PI*m3*t)*0.06) * Math.exp(-t * 58);
        const click = f1(w, 2600 * pJitter, 1.6).bp * 1.45 * Math.exp(-t * 165);
        const snap  = f2(w, 4800 * pJitter, 1.2).hp * 0.55 * Math.exp(-t * 240);
        const sole  = f3(pk, 950, 0.9).bp * (ph.isToe ? 0.34 : 0.16) * Math.exp(-t * 38);
        sig = body + click + snap + sole;

      } else if(surface === 'wood'){
        // Madeira interna: corpo oco e quente em 2 modos + ataque amadeirado suave.
        const thud  = (Math.sin(2*Math.PI*m1*t)*0.42 + Math.sin(2*Math.PI*m2*t)*0.18 + Math.sin(2*Math.PI*m3*t)*0.05) * Math.exp(-t * 26);
        const knock = f1(pk, 720 * pJitter, 1.8).bp * 1.25 * Math.exp(-t * 85);
        const tap   = f2(w, 1850 * pJitter, 1.1).bp * 0.35 * Math.exp(-t * 170);
        const rub   = f3(pk, 600, 0.8).lp * (ph.isToe ? 0.28 : 0.14) * Math.exp(-t * 28);
        sig = thud + knock + tap + rub;

      } else if(surface === 'deck'){
        // Deck externo suspenso: tábua bem oca e ressonante + leve crocância externa.
        const hollow = (Math.sin(2*Math.PI*m1*t)*0.52 + Math.sin(2*Math.PI*m2*t)*0.24 + Math.sin(2*Math.PI*m3*t)*0.07) * Math.exp(-t * 19);
        const plank  = f1(pk, 540 * pJitter, 2.2).bp * 1.45 * Math.exp(-t * 68);
        const grit   = f2(w, 3400 * pJitter, 1.0).bp * 0.28 * Math.exp(-t * 115);
        sig = hollow + plank + grit;

      } else if(surface === 'rug'){
        // Tapete macio: impacto super abafado + roçar fibroso suave, sem nenhum clique agudo.
        const soft = (Math.sin(2*Math.PI*m1*t)*0.20 + f1(pk, 210, 0.9).lp * 0.95) * Math.exp(-t * 28);
        const fuzz = f2(pk, 680 * pJitter, 0.85).bp * (ph.isToe ? 0.42 : 0.28) * Math.exp(-t * 22);
        const air  = f3(w, 1600, 0.7).bp * 0.08 * Math.exp(-t * 32);
        sig = (soft + fuzz + air) * 0.78;

      } else if(surface === 'grass'){
        // Grama: solo fofo amortecido + farfalhar orgânico de lâminas dobrando sob o pé.
        const earth  = (Math.sin(2*Math.PI*m1*t)*0.14 + f1(pk, 170, 0.8).lp * 0.62) * Math.exp(-t * 30);
        const blades = f2(w, grainFreq, 1.35).bp * (0.35 + activeGrain * 1.25) * Math.exp(-t * 15);
        const swish  = f3(w, 3600 * pJitter, 0.8).hp * (ph.isToe ? 0.36 : 0.24) * Math.exp(-t * 18);
        sig = (earth + blades * 0.85 + swish * 0.42) * 0.92;

      } else if(surface === 'stone' || surface === 'asphalt'){
        // Pedra / calçada / asfalto: impacto mineral seco + micro-grãos arenosos.
        const isAsph = surface === 'asphalt';
        const impact = (Math.sin(2*Math.PI*m1*t)*0.24 + f1(pk, isAsph ? 420 : 560, 1.2).lp * 0.72) * Math.exp(-t * 52);
        const grit   = f2(w, grainFreq, 1.4).bp * (0.28 + activeGrain * (isAsph ? 1.55 : 1.05)) * Math.exp(-t * 48);
        const scrape = f3(w, isAsph ? 4600 : 3500, 0.9).hp * (isAsph ? 0.42 : 0.28) * Math.exp(-t * 90);
        sig = impact + grit + scrape;

      } else {
        // stairs: degrau mineral firme com peso extra e leve estalo seco.
        const step = (Math.sin(2*Math.PI*m1*t)*0.34 + Math.sin(2*Math.PI*m2*t)*0.12) * Math.exp(-t * 44);
        const edge = f1(w, 1900 * pJitter, 1.5).bp * 1.15 * Math.exp(-t * 120);
        const grit = f2(w, grainFreq, 1.3).bp * (0.22 + activeGrain * 0.85) * Math.exp(-t * 60);
        sig = step + edge + grit;
      }

      out[i] += ph.gain * envIn * sig;
    }
  }

  // Micro-rangido natural em ~22% dos passos sobre madeira.
  if(hasCreak){
    const cOff = Math.floor(creakStart * rate);
    const cDur = Math.floor(rnd(0.055, 0.11) * rate);
    let phase = 0;
    for(let i = 0; i < cDur && cOff + i < len; i++){
      const u = i / cDur;
      const env = Math.sin(u * Math.PI) * Math.exp(-u * 1.4);
      const f = creakFreq * (1 - 0.22 * u + 0.04 * Math.sin(u * 26));
      phase += 2 * Math.PI * f / rate;
      out[cOff + i] += (Math.sin(phase) * 0.6 + Math.sin(phase * 2.3) * 0.25) * env * 0.055;
    }
  }

  // Reflexões precoces sutis apenas em superfícies internas ou corredor da escada.
  if(surface === 'tile'){
    addEarlyReflections(out, rate, [[14, 0.16], [27, 0.11], [43, 0.07], [64, 0.04]]);
  } else if(surface === 'wood'){
    addEarlyReflections(out, rate, [[16, 0.11], [31, 0.07], [51, 0.04]]);
  } else if(surface === 'stairs'){
    addEarlyReflections(out, rate, [[11, 0.14], [23, 0.09], [39, 0.05]]);
  }

  // Normalização suave com teto seguro para manter consistência de volume entre superfícies.
  let peak = 0;
  for(let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(out[i]));
  const targetPeak = surface === 'rug' ? 0.52 : surface === 'grass' ? 0.68 : surface === 'tile' ? 0.82 : 0.78;
  if(peak > 0.001){
    const scale = targetPeak / peak;
    for(let i = 0; i < len; i++) out[i] = Math.tanh(out[i] * scale * 1.15);
  }
  return buffer;
}

function footsteps(){
  let ctx, master, enabled = true;
  const bank = new Map();
  const lastIdx = new Map();

  function enableAudio(){
    const Audio = window.AudioContext || window.webkitAudioContext;
    if(!Audio) return;
    try{
      if(!ctx){
        ctx = new Audio();
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 12;
        comp.ratio.value = 4;
        comp.attack.value = 0.003;
        comp.release.value = 0.09;
        master = ctx.createGain();
        master.gain.value = 0.85;
        master.connect(comp).connect(ctx.destination);
      }
      if(ctx.state === 'suspended') ctx.resume().catch(()=>{});
    }catch{ ctx = null; }
  }

  function play(surface, side, speed){
    if(!enabled || ctx?.state !== 'running') return;
    const key = surface || 'stone';
    if(!bank.has(key)) bank.set(key, []);
    const variants = bank.get(key);
    // Gera até 8 variações orgânicas sob demanda para nunca soar repetitivo.
    if(variants.length < 8) variants.push(buildStepBuffer(ctx, key));

    let pick = Math.floor(Math.random() * variants.length);
    if(variants.length > 1 && pick === lastIdx.get(key)){
      pick = (pick + 1 + Math.floor(Math.random() * (variants.length - 1))) % variants.length;
    }
    lastIdx.set(key, pick);

    const src = ctx.createBufferSource();
    src.buffer = variants[pick];
    // Leve assimetria natural entre pé esquerdo e direito + velocidade.
    const runNorm = Math.min(1, Math.max(0, (speed - 1.35) / 1.7));
    src.playbackRate.value = (0.95 + Math.random() * 0.10) + side * 0.014 + runNorm * 0.06;

    // Filtro dinâmico: passos lentos são mais suaves/fechados; correndo abrem o brilho.
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = (key === 'rug' ? 1400 : key === 'grass' ? 5200 : 3400) + runNorm * 4200;
    tone.Q.value = 0.7;

    const gain = ctx.createGain();
    const baseVol = key === 'rug' ? 0.24 : key === 'grass' ? 0.34 : key === 'tile' ? 0.32 : 0.36;
    gain.gain.value = Math.min(0.88, baseVol + speed * 0.16) * (0.90 + Math.random() * 0.18);

    src.connect(tone).connect(gain);
    if(ctx.createStereoPanner){
      const pan = ctx.createStereoPanner();
      pan.pan.value = side * 0.14;
      gain.connect(pan).connect(master);
    } else {
      gain.connect(master);
    }
    src.start();
  }

  return {
    play,
    enableAudio,
    toggleSound(){
      enabled = !enabled;
      if(enabled) enableAudio();
      return enabled;
    }
  };
}

export function createWalker(player,resolve,groundAt,surfaceAt){
  const sound=footsteps();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const pose={height:groundAt(player.x,player.z)+player.eye,bob:0,sway:0,roll:0};
  let vx=0,vz=0,phase=.54,side=1,steps=0,speed=0;
  const mix=(a,b,k)=>a+(b-a)*k;
  function stop(){
    vx=vz=speed=0;
    phase=.54;
    pose.bob=pose.roll=pose.sway=0;
  }
  function move(dt,forward,strafe,run){
    if(dt<=0)return;
    const sin=Math.sin(player.yaw),cos=Math.cos(player.yaw);
    const length=Math.hypot(forward,strafe);
    const stairs=surfaceAt(player.x,player.z)==='stairs';
    const pace=stairs ? .65:run?3.06:1.42;
    const scale=length<.075?0:pace/Math.max(1,length);
    const along=forward*scale*(forward<0 ? .72:1),across=strafe*scale*.84;
    const response=1-Math.exp(-dt*(scale?9:16));
    vx=mix(vx,sin*along+cos*across,response);
    vz=mix(vz,cos*along-sin*across,response);
    if(!scale && Math.hypot(vx,vz)<.025)vx=vz=0;
    const [x,z]=resolve(player.x,player.z,vx*dt,vz*dt);
    const dx=x-player.x,dz=z-player.z;
    if(Math.abs(dx)<Math.abs(vx*dt)-.00001)vx=0;
    if(Math.abs(dz)<Math.abs(vz*dt)-.00001)vz=0;
    player.x=x;player.z=z;
    const distance=Math.hypot(dx,dz);
    speed=distance/dt;
    const surface=surfaceAt(x,z);
    const running=Math.min(1,Math.max(0,(speed-1.5)/1.5));
    const stride=surface==='stairs' ? .26:Math.min(.742,.355+.273*speed)+running*.294;
    if(speed>.02 && player.lift===0){
      phase+=distance/stride;
      if(phase>=1){
        phase%=1;
        side=-side;
        steps++;
        sound.play(surface,side,speed);
      }
    }else if(speed<.02)phase=.54;
    const amount=reduced.matches||player.lift>0?0:Math.min(1,speed/1.22);
    const weight=side*Math.sin(phase*Math.PI)*amount;
    const smooth=1-Math.exp(-dt*24);
    pose.height=mix(pose.height,groundAt(x,z)+player.eye+player.lift,1-Math.exp(-dt*13));
    pose.bob=mix(pose.bob,-Math.cos(phase*Math.PI*2)*amount*(.018+running*.017),smooth);
    pose.sway=mix(pose.sway,weight*(.021+running*.009),smooth);
    pose.roll=mix(pose.roll,-weight*.0045,smooth);
  }
  return {pose,move,stop,enableAudio:sound.enableAudio,toggleSound:sound.toggleSound,
    status:()=>({speed,steps,surface:surfaceAt(player.x,player.z)})};
}
