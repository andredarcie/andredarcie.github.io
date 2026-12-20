import { CITY_HALF, ROAD_CENTERS, clamp } from './config.js';

const CHAOS_TITLES = [
  'TURNO NORMAL',
  'TRÂNSITO NERVOSO',
  'BLITZ POLICIAL',
  'CAOS URBANO',
  'ATAQUE AÉREO',
  'ZONA DE GUERRA',
  'APOCALIPSE TOTAL',
];

const gold = '#ffca14';
const cyan = '#61faff';
const white = '#fffdf3';

function label(ctx, value, x, y, size, color = white, align = 'left', italic = false, maxWidth = 500) {
  ctx.save();
  ctx.translate(x,y);
  if (italic) ctx.transform(1,0,-.15,1,0,0);
  ctx.font = italic ? size+'px Anton, Impact, sans-serif' : '700 '+size+'px Barlow, sans-serif';
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.shadowColor = '#000a';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 2;
  ctx.fillText(value,0,0,maxWidth);
  ctx.restore();
}

function plate(ctx, x, y, width, height, color, skew = 9) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x+skew,y);
  ctx.lineTo(x+width+skew,y);
  ctx.lineTo(x+width,y+height);
  ctx.lineTo(x,y+height);
  ctx.closePath();
  ctx.fill();
}

export class HudRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.popups = [];
    this.banner = null;
    this.flash = { color: '#ffffff', alpha: 0 };
    this.comboPop = 0;
  }

  resize(w, h, touch) {
    this.touch = touch;
    const dpr = Math.min(window.devicePixelRatio || 1, touch ? 2 : 1.5, Math.sqrt(3200000/(w*h)));
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    const scale = touch ? 1 : Math.min(w/(w<h ? 644 : 785), h/575, Math.max(.79, Math.min(w/1250,h/700)));
    this.w = w/scale;
    this.h = h/scale;
    this.ctx.setTransform(dpr*scale,0,0,dpr*scale,0,0);
  }

  reset() {
    this.popups.length = 0;
    this.banner = null;
    this.flash.alpha = 0;
    this.comboPop = 0;
  }

  triggerFlash(color, alpha = 0.45) {
    this.flash.color = color;
    this.flash.alpha = Math.max(this.flash.alpha, alpha);
  }

  addPopup(text, color = '#ffdd22', sub = '') {
    if (this.popups.at(-1)?.text === text) this.popups.pop();
    if (this.popups.length >= 4) this.popups.shift();
    this.popups.push({ text, sub, color, life: 1.45, maxLife: 1.45 });
  }

  showBanner(text, color = '#ff3344', duration = 2.1) {
    this.banner = { text, color, life: duration, maxLife: duration };
  }

  bumpCombo() {
    this.comboPop = 1.0;
  }

  render(dt, state) {
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;
    ctx.clearRect(0, 0, w, h);

    if (state.mode === 'title' || state.mode === 'gameover') return;

    const kmh = state.car.speed * 3.6;

    // 1. Vinheta cinematográfica sutil + calor de Nitro / dano crítico
    this._drawVignette(ctx, w, h, state);

    // 2. Linhas de velocidade radiais (Burnout / arcade)
    if (kmh > 110 || state.car.isNitro) {
      this._drawSpeedLines(ctx, w, h, kmh, state.car.isNitro);
    }

    // 3. Respingos de sangue brilhantes escorrendo nas bordas da tela
    this._drawScreenBlood(ctx, w, h, state.effects.screenBlood);

    // 4. Clarão momentâneo de impacto / explosão / entrega
    if (this.flash.alpha > 0.005) {
      ctx.save();
      ctx.globalAlpha = this.flash.alpha;
      ctx.fillStyle = this.flash.color;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      this.flash.alpha = Math.max(0, this.flash.alpha - dt * 2.2);
    }

    if (this.touch) return this._drawTouch(ctx,dt,state,kmh);

    // 5. Cronômetro + Contrato da entrega atual
    this._drawTopCenter(ctx, w, state);

    // 6. Painel Superior Esquerdo (Score, Entregas, Vítimas, Caos)
    this._drawTopLeft(ctx, state);

    // 7. Radar Minimapa no canto superior direito
    const diameter = w<750 ? 135 : 157;
    this._drawMinimap(ctx,state,w-diameter-26,24,diameter);

    // Destino e comando de arremesso
    this._drawBottomLeft(ctx, h, state);

    // Velocidade, nitro e integridade do chassi
    this._drawSpeedometer(ctx, w, h, kmh, state.car);

    // 10. Combo Multiplier pulsante
    if (this.comboPop > 0) this.comboPop = Math.max(0, this.comboPop - dt * 4.5);
    if (state.combo > 1) {
      this._drawCombo(ctx, w, h, state.combo, state.comboTimer);
    }

    // 11. Feed de Popups limpo sem sobreposição
    this._drawPopups(ctx, dt, w, h);

    // 12. Banner central dramático
    if (this.banner) {
      this.banner.life -= dt;
      if (this.banner.life <= 0) this.banner = null;
      else this._drawBanner(ctx, w, h, this.banner);
    }

  }

  _drawTouch(ctx, dt, state, kmh) {
    const { x, y, width:w, height:h, padTop, gaugesAbove } = this.touch;
    const { car, delivery } = state;
    const landscape = w > h;
    const short = h < 380;
    const mapSize = Math.min(104, w*.184, h*.235);
    const center = w*(w>560 ? .5 : .46);
    ctx.save();
    ctx.translate(x,y);
    const shade = ctx.createLinearGradient(0,-y,0,this.h-y);
    shade.addColorStop(0,'#020c1aea');
    shade.addColorStop(.26,'#020a1200');
    shade.addColorStop(.67,'#020a1200');
    shade.addColorStop(1,'#020a12e0');
    ctx.fillStyle = shade;
    ctx.fillRect(-x,-y,this.w,this.h);

    // Mantém os números em pixels CSS para facilitar a leitura em telas menores.
    const timerHalf = Math.min(55, w*.114);
    plate(ctx,center-timerHalf-3,0,timerHalf*2,42,'#031120ed',7);
    plate(ctx,center-timerHalf-3,40,timerHalf*2,3,state.timeLeft < 10 ? '#ff4832' : gold,1);
    label(ctx,state.timeLeft.toFixed(1),center,33,29,state.timeLeft < 10 ? '#ff6541' : white,'center',true);
    plate(ctx,10,12,4,22,gold,4);
    label(ctx,String(Math.floor(state.score)).padStart(6,'0'),19,34,26,white,'left',true,center-timerHalf-31);
    label(ctx,'CAOS '+state.chaosLevel,11,50,13,gold);
    if (state.combo>1) label(ctx,'×'+state.combo,64,50,14,cyan,'left',true);
    ctx.save();
    ctx.translate(w-60-1.05*mapSize,9+.05*mapSize);
    ctx.scale(mapSize/135,mapSize/135);
    this._drawMinimap(ctx,state,0,0,135);
    ctx.restore();

    if (delivery) {
      const {landmark,cargo} = delivery;
      const dx = landmark.x-car.x, dz = landmark.z-car.z;
      const tone = cargo.volatile ? '#ff9354' : cyan;
      const max = Math.min(landscape ? w*.34 : w-79-mapSize,233);
      const top = short ? 53 : 58;
      plate(ctx,6,top,max,short ? 43 : 49,'#02101fd9',5);
      ctx.save();
      ctx.translate(30,top+(short?20:23));
      ctx.rotate(car.heading-Math.atan2(dx,dz));
      ctx.fillStyle = gold;
      ctx.beginPath();
      ctx.moveTo(0,-15); ctx.lineTo(12,11);
      ctx.lineTo(0,6); ctx.lineTo(-12,11);
      ctx.fill();
      ctx.restore();
      label(ctx,landmark.name,50,top+19,short ? 15 : 17,white,'left',true,max-91);
      label(ctx,Math.round(Math.hypot(dx,dz))+' M',max,top+19,14,gold,'right',false,40);
      const name = '#'+(state.deliveries+1)+'  '+cargo.name+(cargo.volatile ? ' • 2×' : '');
      label(ctx,name,48,top+(short ? 36 : 39),13,tone,'left',false,max-48);
    }

    const sy = gaugesAbove ? padTop-10 : h-12;
    const sx = w/2;
    plate(ctx,sx-99,sy-37,192,38,'#040e1be0',7);
    label(ctx,String(Math.round(kmh)).padStart(3,'0'),sx-90,sy-8,26,car.isNitro?cyan:white,'left',true);
    label(ctx,'KM/H',sx-43,sy-8,11,white);
    for (const [name,offset,amount,color] of [
      ['NITRO',-26,car.nitro,cyan],
      ['CHASSI',-11,car.hp,car.hp<30 ? '#ff4935' : gold],
    ]) {
      label(ctx,name,sx-11,sy+offset+5,11,color);
      plate(ctx,sx+28,sy+offset-2,58,7,'#526270',2);
      if (amount>0) plate(ctx,sx+28,sy+offset-2,.58*amount,7,color,2);
    }

    // No celular só o aviso mais recente ocupa espaço na corrida.
    for (const p of this.popups) p.life -= dt;
    while (this.popups.length && this.popups[0].life<=0) this.popups.shift();
    if (this.banner && (this.banner.life -= dt)<=0) this.banner=null;
    const popup = this.banner || this.popups.at(-1);
    if (popup) {
      const py = landscape ? 66 : 135;
      const max = landscape ? Math.max(100,w-2*Math.min(249,w*.34+15)) : w*.86;
      ctx.globalAlpha=clamp(popup.life/.25,0,1);
      label(ctx,popup.text,sx,py,landscape ? 16 : 19,popup.color,'center',true,max);
    }
    ctx.restore();
  }

  _drawVignette(ctx, w, h, state) {
    const cx = w / 2;
    const cy = h / 2;
    const r0 = Math.min(w, h) * 0.36;
    const r1 = Math.max(w, h) * 0.72;
    const g = ctx.createRadialGradient(cx, cy, r0, cx, cy, r1);
    const crit = state.car.hp < 35 && !state.car.dead;
    const nitro = state.car.isNitro;

    if (crit) {
      const pulse = 0.25 + Math.sin(performance.now() * 0.016) * 0.12;
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, `rgba(215, 10, 18, ${pulse.toFixed(3)})`);
    } else if (nitro) {
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0, 140, 220, 0.26)');
    } else {
      const base = 0.45 + state.chaosLevel * 0.03;
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, `rgba(8, 6, 12, ${base.toFixed(2)})`);
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const edge = ctx.createLinearGradient(0,0,0,h);
    edge.addColorStop(0,'#020c1a96');
    edge.addColorStop(.2,'#05112200');
    edge.addColorStop(.7,'#05112200');
    edge.addColorStop(1,'#010810c4');
    ctx.fillStyle = edge;
    ctx.fillRect(0,0,w,h);
  }

  _drawSpeedLines(ctx, w, h, kmh, isNitro) {
    const intensity = clamp((kmh - 110) / 125 + (isNitro ? 0.5 : 0), 0, 1);
    const count = Math.floor(18 + intensity * 26);
    const cx = w / 2;
    const cy = h / 2;
    const maxR = Math.hypot(cx, cy);
    const t = performance.now() * 0.024;

    ctx.save();
    ctx.strokeStyle = isNitro ? `rgba(70, 235, 255, ${(0.34 * intensity).toFixed(2)})`
                              : `rgba(255, 240, 195, ${(0.22 * intensity).toFixed(2)})`;
    ctx.lineWidth = isNitro ? 2.8 : 1.7;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.sin(t + i * 3.1) * 0.07;
      const r0 = maxR * (0.54 + ((i * 19 + t * 5) % 10) * 0.028);
      const r1 = maxR * 1.06;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
      ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawScreenBlood(ctx, w, h, drops) {
    if (!drops.length) return;
    ctx.save();
    for (let i = 0; i < drops.length; i++) {
      const b = drops[i];
      const x = b.nx * w;
      const y = b.ny * h + b.drip;
      ctx.globalAlpha = clamp(b.alpha, 0, 0.92);

      const r = b.r*.7;
      const tint = ctx.createRadialGradient(x,y,0,x,y,1.18*r);
      tint.addColorStop(0,'#610414ce');
      tint.addColorStop(.78,'#95000cba');
      tint.addColorStop(1,'#3d000975');
      ctx.fillStyle = tint;
      ctx.beginPath();
      for (let j=0;j<26;j++) {
        const angle=j*Math.PI/13;
        const size=r*(.8+Math.cos(j*32.7+b.seed)*.23+Math.sin(87.7*j)*.21);
        ctx.lineTo(x+Math.cos(angle)*size,y+Math.sin(angle)*size);
      }
      ctx.fill();
      for (let j=0;j<15;j++) {
        const angle=j*2.4+b.seed;
        const dist=r*(1.27+.1*j);
        ctx.beginPath();
        ctx.arc(x+Math.cos(angle)*dist,y+Math.sin(angle)*dist,r*.15/(1+j*.2),0,Math.PI*2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  _drawTopCenter(ctx, w, state) {
    const x = w/2;
    const seconds = Math.max(0,state.timeLeft);
    const danger = seconds < 10;
    const ink = danger ? '#ff4d36' : gold;
    ctx.save();
    ctx.translate(x,0);
    if (w<750) ctx.scale(.78,.78);
    ctx.fillStyle = '#06101de0';
    ctx.beginPath();
    ctx.moveTo(-102,0); ctx.lineTo(102,0);
    ctx.lineTo(71,68); ctx.lineTo(-71,68);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.fillRect(-71,65,142,3);
    for (const side of [-1,1]) {
      plate(ctx,side*82-3,0,5,59,ink,side*27);
      plate(ctx,side*92-2,0,3,50,ink,side*23);
    }
    ctx.strokeStyle = ink; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(-44,34,10,0,2*Math.PI);
    ctx.moveTo(-48,20); ctx.lineTo(-40,20);
    ctx.moveTo(-44,27); ctx.lineTo(-44,34); ctx.lineTo(-39,36); ctx.stroke();
    label(ctx,seconds.toFixed(1),10,49,40,danger ? ink : white,'center',true);
    ctx.restore();
  }

  _drawTopLeft(ctx, state) {
    plate(ctx,26,27,7,37,gold,6);
    plate(ctx,37,27,3,37,gold,6);
    label(ctx,String(Math.floor(state.score)).padStart(6,'0'),49,64,43,white,'left',true,133);
    label(ctx,'PTS',189,63,17,gold);
    const plural = (n,one,many) => n+' '+(n===1 ? one : many);
    const stats = [
      plural(state.deliveries,'ENTREGA','ENTREGAS'),
      plural(state.kills,'VÍTIMA','VÍTIMAS'),
      plural(state.explosions,'EXPLOSÃO','EXPLOSÕES'),
    ];
    label(ctx,stats.join('   /   '),27,88,15,white,'left',false,245);
    const chaos = state.chaosLevel;
    const ink = chaos > 2 ? '#ff6141' : gold;
    for(let i=0;i<6;i++) plate(ctx,27+i*13,100,10,12,i<chaos ? ink : '#cedde370',3);
    label(ctx,'CAOS '+chaos+'   '+CHAOS_TITLES[chaos],113,112,15,ink);
  }

  _drawMinimap(ctx, state, mx, my, size) {
    const scale = size / (CITY_HALF * 2);
    const toX = (wx) => mx + (wx + CITY_HALF) * scale;
    const toY = (wz) => my + (wz + CITY_HALF) * scale;

    ctx.save();
    ctx.fillStyle = '#041326d6';
    ctx.strokeStyle = '#e4ffff73';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mx+size/2,my+size/2,size*.55,0,Math.PI*2);
    ctx.fill();
    ctx.stroke();

    label(ctx,'N',mx+size/2,my+9,13,white,'center');
    ctx.clip();
    ctx.strokeStyle = '#8199ae7a';
    ctx.lineWidth = 6;
    for (const rc of ROAD_CENTERS) {
      ctx.beginPath(); ctx.moveTo(toX(rc), my + 12); ctx.lineTo(toX(rc), my + size - 5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(mx + 5, toY(rc)); ctx.lineTo(mx + size - 5, toY(rc)); ctx.stroke();
    }

    for (const a of state.entities.airstrikes) {
      if (!a.active) continue;
      ctx.fillStyle = 'rgba(255, 25, 35, 0.58)';
      ctx.beginPath();
      ctx.arc(toX(a.x), toY(a.z), a.radius * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    const copFlash = Math.floor(performance.now() / 140) % 2 === 0;
    for (const v of state.entities.vehicles) {
      if (!v.active || v.dead || !v.isPolice) continue;
      ctx.fillStyle = copFlash ? '#ff2233' : '#2299ff';
      ctx.beginPath();
      ctx.arc(toX(v.x), toY(v.z), 3.4, 0, Math.PI * 2);
      ctx.fill();
    }

    if (state.delivery) {
      const dx = toX(state.delivery.landmark.x);
      const dy = toY(state.delivery.landmark.z);
      const r = 5 + Math.sin(performance.now()*.006);
      ctx.strokeStyle = gold;
      ctx.lineWidth = 2;
      ctx.setLineDash([4,3]);
      ctx.beginPath();
      ctx.moveTo(toX(state.car.x),toY(state.car.z));
      ctx.lineTo(dx,dy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = state.delivery.cargo.volatile ? '#ff5500' : cyan;
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    const px = toX(state.car.x);
    const py = toY(state.car.z);
    ctx.translate(px, py);
    ctx.rotate(Math.atan2(Math.cos(state.car.heading), Math.sin(state.car.heading)));
    ctx.fillStyle = '#ffdd00';
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-6, -6);
    ctx.lineTo(-2.5, 0);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _drawBottomLeft(ctx, h, state) {
    if (!state.delivery) return;
    const { landmark, cargo } = state.delivery;
    const car = state.car;
    const dx = landmark.x-car.x, dz = landmark.z-car.z;
    const distance = Math.round(Math.hypot(dx,dz));
    const accent = cargo.volatile ? '#ff733a' : cyan;
    const ready = car.throwCooldown <= 0 && !car.dead;
    ctx.save();
    ctx.translate(26,h-29);
    label(ctx,'ENTREGA '+String(state.deliveries+1).padStart(2,'0')+'   /   '+cargo.name+(cargo.volatile?' • 2×':''),0,-84,16,accent,'left',false,298);
    ctx.save();
    ctx.translate(26,-45);
    ctx.rotate(car.heading-Math.atan2(dx,dz));
    ctx.fillStyle = gold;
    ctx.strokeStyle = '#131722';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0,-26); ctx.lineTo(20,17);
    ctx.lineTo(0,8); ctx.lineTo(-20,17);
    ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.restore();
    label(ctx,landmark.name,58,-45,28,white,'left',true,240);
    label(ctx,distance+' M',59,-22,19,gold);
    plate(ctx,0,-9,22,21,ready ? gold : '#8a929d',4);
    ctx.font = '700 17px Barlow';
    ctx.fillStyle = '#07121f';
    ctx.fillText('E',9,7);
    label(ctx,ready ? 'ARREMESSAR PACOTE' : 'RECARREGANDO',33,7,16,ready ? white : '#aabac7');
    ctx.restore();
  }

  _drawSpeedometer(ctx, w, h, kmh, car) {
    ctx.save();
    ctx.translate(w-30,h-27);
    label(ctx,String(Math.round(kmh)).padStart(3,'0'),-57,-50,71,car.isNitro?cyan:white,'right',true);
    label(ctx,'KM/H',0,-51,21,gold,'right');
    const hp = clamp(car.hp/100,0,1);
    const critical = hp < .3;
    label(ctx,'NITRO',-228,-23,16,cyan);
    label(ctx,critical ? 'FOGO' : 'CHASSI',-228,0,16,critical?'#ff6842':white);
    for (let i=0; i<16; i++) {
      const frac = i/16;
      plate(ctx,-176+i*11,-36,8,14,frac<car.nitro/100?cyan:'#8494a380',4);
      plate(ctx,-176+i*11,-10,8,9,frac<hp?(critical?'#ff4422':gold):'#8494a380',3);
    }
    ctx.restore();
  }

  _drawCombo(ctx, w, h, combo, comboTimer) {
    const scale = 1 + this.comboPop * 0.36;
    ctx.save();
    ctx.translate(w - 92, Math.max(245,h * .44));
    ctx.scale(scale, scale);
    ctx.rotate(-0.07);
    ctx.textAlign = 'center';
    ctx.font = '44px Anton';
    ctx.fillStyle = combo >= 8 ? '#ff2244' : (combo >= 4 ? '#ff8800' : '#ffdd00');
    ctx.strokeStyle = '#0c0d12';
    ctx.lineWidth = 5;
    const label = `x${combo}`;
    ctx.strokeText(label, 0, 0);
    ctx.fillText(label, 0, 0);

    ctx.font = '700 16px Barlow';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(combo >= 8 ? 'CARNIFICINA!' : (combo >= 4 ? 'MASSACRE!' : 'COMBO!'), 0, 18);

    const pct = clamp(comboTimer / 3.8, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(-38, 25, 76, 5);
    ctx.fillStyle = '#ffdd00';
    ctx.fillRect(-38, 25, 76 * pct, 5);
    ctx.restore();
  }

  _drawPopups(ctx, dt, w, h) {
    let y = 157;
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.popups.splice(i, 1);
        continue;
      }
      const alpha = clamp(p.life / 0.4, 0, 1);
      const slide = (1 - p.life / p.maxLife) * 26;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'left';
      ctx.font = '20px Anton';
      ctx.strokeStyle = '#090a0e';
      ctx.lineWidth = 4.5;
      ctx.strokeText(p.text, 28, y - slide, 270);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, 28, y - slide, 270);
      if (p.sub) {
        ctx.font = '700 15px Barlow';
        ctx.fillStyle = '#f8fafc';
        ctx.strokeText(p.sub, 28, y - slide + 17, 270);
        ctx.fillText(p.sub, 28, y - slide + 17, 270);
      }
      ctx.restore();
      y += p.sub ? 48 : 32;
    }
  }

  _drawBanner(ctx, w, h, b) {
    const t = 1 - b.life / b.maxLife;
    const alpha = b.life < 0.35 ? b.life / 0.35 : (t < 0.1 ? t / 0.1 : 1);
    const scale = t < 0.12 ? 1.15 - t * 1.25 : 1.0;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.translate(w / 2, 118);
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.font = '27px Anton';
    ctx.strokeStyle = '#08090d';
    ctx.lineWidth = 7;
    ctx.strokeText(b.text, 0, 0, w * .38);
    ctx.fillStyle = b.color;
    ctx.fillText(b.text, 0, 0, w * .38);
    ctx.restore();
  }
}
