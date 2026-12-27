// hud.js — HUD no estilo dos jogos de PS1 de fantasia sombria (King's Field, Shadow Tower,
// Vagrant Story), com a disposição enxuta do Skyrim (bússola em cima, barras embaixo, prompt no
// centro). Tudo em 320x240 e 15 bits:
//  - janelas com fundo em Gouraud (degradê) com dither, a 50%, e moldura chanfrada com cravos;
//  - barras com preenchimento em degradê vertical dentro de moldura de ferro;
//  - ícones pintados (frasco, chama, osso, tecla) e fonte serifada de 3 tons (font.js);
//  - "fade" escurecendo a cor; transparência só de 50%.
import { drawText, textWidth, wrapText, capHeight, shade, FONT } from './font.js';

const TAU = Math.PI * 2;
const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const BAYER = [[-4, 0, -3, 1], [2, -2, 3, -1], [-3, 1, -4, 0], [3, -1, 2, -2]];
const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const q5 = (v) => Math.max(0, Math.min(248, Math.floor(v / 8) * 8));

const C = {
  light: '#a89070', dark: '#281810', black: '#000000', stud: '#d8b060', studD: '#785020',
  track: '#180c08', ghost: '#e0d0a8', blood: '#480000', blood2: '#700808',
};
const HP = ['#f88060', '#e04028', '#b02010', '#801008', '#500400'];
const ST = ['#b0e890', '#70b850', '#489030', '#306820', '#1c400c'];

// ---------- sprites pintados (feitos uma vez, como texturas) ----------
function sprite(w, h, fn) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = fn(x, y);
    if (!v) continue;
    const i = (y * w + x) * 4;
    img.data[i] = q5(v[0]); img.data[i + 1] = q5(v[1]); img.data[i + 2] = q5(v[2]); img.data[i + 3] = v[3] ?? 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

// janela: degradê vertical com dither a 50%, moldura chanfrada, cravos dourados nos cantos
const winCache = new Map();
function windowSprite(w, h, top = '#3c2c1c', bot = '#0c0806') {
  const key = w + 'x' + h + top + bot;
  if (winCache.has(key)) return winCache.get(key);
  const [tr, tg, tb] = hex(top), [br, bg, bb] = hex(bot);
  const L = hex(C.light), D = hex(C.dark), S = hex(C.stud), SD = hex(C.studD);
  const c = sprite(w, h, (x, y) => {
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) return [0, 0, 0];
    const corner = (x <= 2 || x >= w - 3) && (y <= 2 || y >= h - 3);
    if (corner) return (x === 1 || x === w - 2) && (y === 1 || y === h - 2) ? SD : S;
    if (y === 1 || x === 1) return L;
    if (y === h - 2 || x === w - 2) return D;
    const t = (y - 2) / Math.max(1, h - 5);
    const dz = BAYER[y & 3][x & 3];
    return [tr + (br - tr) * t + dz * 2, tg + (bg - tg) * t + dz * 2, tb + (bb - tb) * t + dz * 2, 128];
  });
  winCache.set(key, c);
  return c;
}

const ICON = {
  vial: (full) => sprite(11, 15, (x, y) => {
    const cx = 5;
    if (y <= 2) { if (x >= 3 && x <= 7) return y === 0 || x === 3 || x === 7 ? [0, 0, 0] : [150 - y * 20, 100 - y * 15, 60]; return null; }
    if (y <= 4) { if (x >= 4 && x <= 6) return x === 4 || x === 6 ? [0, 0, 0] : [150, 150, 140]; return null; }
    const ry = (y - 9.5) / 5.5, rx = (x - cx) / 5;
    const d = rx * rx + ry * ry;
    if (d > 1.05) return null;
    if (d > 0.72) return [0, 0, 0];
    if (x === 3 && y >= 7 && y <= 10) return [255, 250, 220];
    if (!full) return [60 + y * 2, 52 + y * 2, 46];
    const t = (y - 5) / 9;
    const sh = 1 - rx * 0.35;
    if (y < 7) return [90 * sh, 82 * sh, 70 * sh];
    return [(248 - t * 120) * sh, (176 - t * 120) * sh, (64 - t * 50) * sh];
  }),
  fire: sprite(7, 9, (x, y) => {
    const t = y / 8, half = (0.5 + t * 2.8) * (1 - Math.max(0, t - 0.8) * 2);
    const dx = Math.abs(x - 3 - (y < 3 ? (y - 3) * -0.25 : 0));
    if (dx > half + 0.6) return null;
    if (dx > half - 0.5) return [0, 0, 0];
    if (dx < half * 0.4 && y > 4) return [255, 240, 170];
    return t < 0.4 ? [240, 110, 30] : [255, 180, 60];
  }),
  bone: sprite(11, 6, (x, y) => {
    const knob = (x <= 2 || x >= 8) && (y <= 1 || y >= 4);
    const shaft = x >= 2 && x <= 8 && y >= 2 && y <= 3;
    if (!knob && !shaft) {
      const near = [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([a, b]) => {
        const xx = x + a, yy = y + b;
        return ((xx <= 2 || xx >= 8) && (yy <= 1 || yy >= 4) && xx >= 0 && xx <= 10 && yy >= 0 && yy <= 5) || (xx >= 2 && xx <= 8 && yy >= 2 && yy <= 3);
      });
      return near ? [0, 0, 0] : null;
    }
    return y <= 2 ? [240, 232, 200] : [176, 160, 128];
  }),
  diamond: (col) => sprite(7, 7, (x, y) => {
    const d = Math.abs(x - 3) + Math.abs(y - 3);
    if (d > 3) return null;
    if (d === 3) return [0, 0, 0];
    const [r, g, b] = hex(col);
    const k = y < 3 ? 1.15 : 0.75;
    return [r * k, g * k, b * k];
  }),
  // tecla de pedra chanfrada com a letra gravada (no lugar dos botões do controle)
  key: () => {
    const E = ['####', '#...', '###.', '#...', '####'];
    return sprite(13, 13, (x, y) => {
      if (x === 0 || y === 0 || x === 12 || y === 12) return [0, 0, 0];
      const lx = x - 4, ly = y - 3;
      if (lx >= 0 && lx < 4 && ly >= 0 && ly < 5 && E[ly][lx] === '#') return [24, 16, 8];
      if (lx >= 1 && lx < 5 && ly >= 1 && ly < 6 && E[ly - 1][lx - 1] === '#') return [232, 216, 184];
      if (y === 1 || x === 1) return [216, 200, 168];
      if (y === 11 || x === 11) return [64, 48, 32];
      if (y === 10 || x === 10) return [112, 92, 68];
      const t = y / 12;
      return [176 - t * 50, 156 - t * 46, 124 - t * 40];
    });
  },
};

export class Hud {
  constructor(canvas) {
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.msgs = [];
    this.big = null;
    this.area = null;
    this.splats = [];
    this.bars = { hpT: 0, stT: 0 };
    this.lastHp = 100;
    this.icons = { vialFull: ICON.vial(true), vialEmpty: ICON.vial(false), fire: ICON.fire, bone: ICON.bone, enemy: ICON.diamond('#d02818'), stain: ICON.diamond('#a8e0b0'), key: ICON.key() };
  }

  resize(w, h) {
    this.c.width = w;
    this.c.height = h;
    this.g.imageSmoothingEnabled = false;
    this.W = w;
    this.H = h;
  }

  message(text) {
    this.msgs.push({ text: String(text), t: 0 });
    if (this.msgs.length > 4) this.msgs.shift();
  }

  bigText(text, o = {}) {
    this.big = { text, sub: o.sub || '', style: o.style || FONT.big, t: 0, dur: o.dur ?? 3.2, band: !!o.band, read: !!o.read };
  }

  areaName(name) { this.area = { name, t: 0 }; }

  splatter(amount) {
    const n = Math.min(5, 1 + Math.floor(amount / 10));
    const W = this.W, H = this.H;
    for (let i = 0; i < n; i++) {
      const side = Math.floor(Math.random() * 4);
      const x = side === 0 ? Math.random() * W * 0.22 : side === 1 ? W - Math.random() * W * 0.22 : Math.random() * W;
      const y = side === 2 ? Math.random() * H * 0.18 : side === 3 ? H - Math.random() * H * 0.22 : Math.random() * H;
      const blobs = [];
      const r = 5 + Math.random() * 10;
      for (let k = 0; k < 7; k++) blobs.push([(Math.random() - 0.5) * r * 1.6, (Math.random() - 0.5) * r * 1.2, r * (0.3 + Math.random() * 0.6)]);
      const drips = [];
      for (let k = 0; k < 3; k++) drips.push([(Math.random() - 0.5) * r * 1.4, r * 0.3, 0, 6 + Math.random() * 24]);
      this.splats.push({ x, y, blobs, drips, t: 0, life: 3 + Math.random() * 1.5 });
    }
    if (this.splats.length > 12) this.splats.splice(0, this.splats.length - 12);
  }

  update(dt) {
    for (const m of this.msgs) m.t += dt;
    this.msgs = this.msgs.filter((m) => m.t < 4.5);
    if (this.big) { this.big.t += dt; if (this.big.t > this.big.dur) this.big = null; }
    if (this.area) { this.area.t += dt; if (this.area.t > 4.5) this.area = null; }
    for (const s of this.splats) {
      s.t += dt;
      for (const d of s.drips) d[2] = Math.min(d[3], d[2] + dt * 8);
    }
    this.splats = this.splats.filter((s) => s.t < s.life);
  }

  rect(x, y, w, h, col) { this.g.fillStyle = col; this.g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  win(x, y, w, h, top, bot) { this.g.drawImage(windowSprite(Math.round(w), Math.round(h), top, bot), Math.round(x), Math.round(y)); }
  icon(c, x, y) { this.g.drawImage(c, Math.round(x), Math.round(y)); }

  // ---------- peças ----------
  compass(heading, markers) {
    const cx = Math.floor(this.W / 2), half = 70, y = 3, h = 14;
    this.win(cx - half - 4, y, half * 2 + 9, h);
    const span = Math.PI / 2;
    for (let i = 0; i < 16; i++) {
      const rel = wrap((i / 16) * TAU - heading);
      if (Math.abs(rel) > span * 0.95) continue;
      const x = cx + Math.round((rel / span) * half);
      if (i % 4 === 0) drawText(this.g, 'NESW'[i / 4], x + 1, y + 4, FONT.gold, 'center');
      else if (i % 2 === 0) { this.rect(x, y + 4, 1, 6, '#000000'); this.rect(x, y + 4, 1, 5, '#c8b088'); }
      else { this.rect(x, y + 6, 1, 3, '#000000'); this.rect(x, y + 6, 1, 2, '#887050'); }
    }
    for (const m of markers) {
      const rel = wrap(m.h - heading);
      if (Math.abs(rel) > span * 0.95) continue;
      const x = cx + Math.round((rel / span) * half);
      const ic = m.kind === 'fire' ? this.icons.fire : m.kind === 'enemy' ? this.icons.enemy : this.icons.stain;
      this.icon(ic, x - Math.floor(ic.width / 2), y + Math.floor((h - ic.height) / 2));
    }
    // seta dourada no centro, por baixo da moldura
    for (let i = 0; i < 3; i++) { this.rect(cx - 2 + i, y + h + i, 5 - i * 2, 1, '#000000'); this.rect(cx - 1 + i, y + h + i, 3 - i * 2, 1, '#e0b860'); }
  }

  // barra: moldura de ferro chanfrada, trilho escuro, preenchimento em degradê de 5 linhas
  bar(cx, y, w, frac, rows, k, ghost = frac) {
    k = Math.floor(Math.min(1, k) * 8) / 8;
    if (k <= 0) return;
    cx = Math.round(cx);
    const x0 = cx - Math.floor(w / 2), h = rows.length;
    this.rect(x0 - 3, y - 3, w + 6, h + 6, '#000000');
    this.rect(x0 - 2, y - 2, w + 4, 1, shade(C.light, k));
    this.rect(x0 - 2, y - 2, 1, h + 4, shade(C.light, k));
    this.rect(x0 - 2, y + h + 1, w + 4, 1, shade(C.dark, k));
    this.rect(x0 + w + 1, y - 2, 1, h + 4, shade(C.dark, k));
    this.rect(x0 - 1, y - 1, w + 2, h + 2, '#000000');
    this.rect(x0, y, w, h, shade(C.track, k));
    for (const sx of [x0 - 5, x0 + w + 2]) {
      this.rect(sx, y - 2, 3, h + 4, '#000000');
      this.rect(sx + 1, y - 1, 1, h + 2, shade(C.stud, k));
    }
    const gw = Math.round(w * Math.max(0, Math.min(1, ghost)));
    if (gw > 0) this.rect(cx - Math.floor(gw / 2), y, gw, h, shade(C.ghost, k * 0.55));
    const fw = Math.round(w * Math.max(0, Math.min(1, frac)));
    if (fw > 0) rows.forEach((col, i) => this.rect(cx - Math.floor(fw / 2), y + i, fw, 1, shade(col, k)));
  }

  drawSplats() {
    const g = this.g;
    for (const s of this.splats) {
      g.globalAlpha = s.life - s.t > 1.3 ? 1 : 0.5;
      for (const [bx, by, r] of s.blobs) {
        g.fillStyle = C.blood;
        circ(g, s.x + bx, s.y + by, r);
        g.fillStyle = C.blood2;
        circ(g, s.x + bx - r * 0.2, s.y + by - r * 0.2, r * 0.55);
      }
      g.fillStyle = C.blood;
      for (const [dx, dy, len] of s.drips) g.fillRect(Math.round(s.x + dx), Math.round(s.y + dy), 2, Math.round(len));
      g.globalAlpha = 1;
    }
  }

  // ---------- quadro completo ----------
  draw(s) {
    const g = this.g, W = this.W, H = this.H;
    g.clearRect(0, 0, W, H);
    if (s.mode === 'play' || s.mode === 'dead' || s.mode === 'paused') {
      this.drawSplats();
      if (s.mode !== 'dead') this.gameplay(s);
      if (this.area) {
        const a = Math.min(1, this.area.t / 0.8, (4.5 - this.area.t) / 1.0);
        const y = 64;
        const st = textWidth(this.area.name, FONT.area) <= W - 100 ? FONT.area : textWidth(this.area.name, FONT.areaS) <= W - 100 ? FONT.areaS : FONT.small;
        drawText(g, this.area.name, W / 2, y, st, 'center', a);
        const tw = textWidth(this.area.name, st), k = Math.floor(Math.max(0, a) * 8) / 8;
        if (k > 0) {
          const cy = y + Math.floor(capHeight(st) / 2);
          for (const [x0, x1] of [[W / 2 - tw / 2 - 34, W / 2 - tw / 2 - 8], [W / 2 + tw / 2 + 8, W / 2 + tw / 2 + 34]]) {
            this.rect(x0, cy - 1, x1 - x0, 3, '#000000');
            this.rect(x0 + 1, cy, x1 - x0 - 2, 1, shade('#c8a868', k));
          }
          const dia = (this.goldDia ||= {})[k] ||= ICON.diamond(shade('#e0c078', k));
          this.icon(dia, W / 2 - tw / 2 - 40, cy - 3);
          this.icon(dia, W / 2 + tw / 2 + 33, cy - 3);
        }
      }
    }
    if (this.big) this.drawBig();
    if (s.mode === 'title') this.title(s);
    if (s.mode === 'paused') this.pause();
    if (s.mode === 'intro') this.intro(s);
    if (s.mode === 'end') this.endCard(s);
  }

  gameplay(s) {
    const g = this.g, W = this.W, H = this.H, p = s.player;
    this.compass(s.heading, s.markers);
    if (s.target) {
      const bw = s.target.boss ? 150 : 90;
      drawText(g, s.target.name, W / 2, 23, s.target.boss ? FONT.gold : FONT.small, 'center');
      this.bar(W / 2, 35, bw, s.target.hp / s.target.max, HP, 1, s.target.ghost / s.target.max);
    }
    if (p.hp !== this.lastHp) this.bars.hpT = s.time;
    if (p.st < p.maxSt) this.bars.stT = s.time;
    this.lastHp = p.hp;
    const hpK = p.hp < p.maxHp || s.combat ? 1 : 1 - (s.time - this.bars.hpT) / 2.5;
    const stK = p.st < p.maxSt ? 1 : 1 - (s.time - this.bars.stT) / 1.5;
    this.bar(W / 2, H - 15, 100, p.hp / p.maxHp, HP, hpK, p.hpGhost / p.maxHp);
    this.bar(W - 48, H - 15, 66, Math.max(0, p.st) / p.maxSt, ST, stK);
    this.icon(p.draughts > 0 ? this.icons.vialFull : this.icons.vialEmpty, 8, H - 22);
    drawText(g, String(p.draughts), 22, H - 17, p.draughts > 0 ? FONT.small : FONT.dim);
    if (p.marrow > 0 || s.marrowFlash > 0) {
      const t = String(p.marrow), tw = textWidth(t, FONT.small);
      this.icon(this.icons.bone, W - 10 - tw - 14, H - 34);
      drawText(g, t, W - 8, H - 36, s.marrowFlash > 0 ? FONT.gold : FONT.small, 'right');
    }
    if (s.prompt) {
      const y = Math.floor(H / 2) + 14;
      drawText(g, s.prompt.name, W / 2, y, FONT.small, 'center');
      const vw = textWidth(s.prompt.verb, FONT.dim);
      const bw = vw + 26, bx = Math.floor(W / 2 - bw / 2);
      this.win(bx, y + 12, bw, 18);
      this.icon(this.icons.key, bx + 4, y + 15);
      drawText(g, s.prompt.verb, bx + 21, y + 17, FONT.gold);
    } else if (s.mode === 'play') {
      const cx = Math.floor(W / 2), cy = Math.floor(H / 2);
      this.rect(cx - 2, cy - 1, 5, 3, '#000000'); this.rect(cx - 1, cy - 2, 3, 5, '#000000');
      this.rect(cx - 1, cy, 3, 1, '#c8b890'); this.rect(cx, cy - 1, 1, 3, '#c8b890');
    }
    this.msgs.forEach((m, i) => {
      const a = Math.min(1, (4.5 - m.t) / 0.8);
      if (a < 0.4) return;
      const tw = textWidth(m.text, FONT.small);
      this.win(5, 50 + i * 18, tw + 14, 16);
      drawText(g, m.text, 12, 50 + i * 18 + 4, FONT.small, 'left', a);
    });
  }

  drawBig() {
    const g = this.g, W = this.W, H = this.H, b = this.big;
    const a = Math.min(1, b.t / 0.9, (b.dur - b.t) / 0.9);
    let st = b.style;
    const full = textWidth(b.text, st);
    if (full > W - 20 && !b.read) st = { ...st, size: Math.max(14, Math.floor(st.size * (W - 20) / full)) };
    const lines = wrapText(b.text, st, W - 24);
    const subs = b.sub ? wrapText(b.sub, FONT.dim, W - 30) : [];
    const lh = capHeight(st) + 8;
    const total = lines.length * lh + subs.length * 13;
    const y = Math.floor(H * 0.42 - total / 2);
    if (b.read && a > 0.3) {
      const wid = Math.min(W - 16, Math.max(...lines.map((l) => textWidth(l, st)), ...subs.map((l) => textWidth(l, FONT.dim))) + 24);
      this.win(Math.floor(W / 2 - wid / 2), y - 9, wid, total + 14);
    } else if (b.band && a > 0.3) {
      g.globalAlpha = 0.5;
      this.rect(0, y - 12, W, total + 20, '#000000');
      g.globalAlpha = 1;
      this.rect(0, y - 13, W, 1, '#000000');
    }
    lines.forEach((l, i) => drawText(g, l, W / 2, y + i * lh, st, 'center', a));
    subs.forEach((l, i) => drawText(g, l, W / 2, y + lines.length * lh + i * 13, FONT.dim, 'center', a));
  }

  controls(y, a = 1) {
    const lines = ['WASD Move  ·  Mouse Look  ·  Shift Run', 'Space Jump  ·  E Use  ·  R Drink Tallow',
      'Left Click Attack  ·  Hold for a Heavy Blow', 'Right Click Block  ·  Esc Pause'];
    const wid = Math.max(...lines.map((l) => textWidth(l, FONT.dim))) + 24;
    if (a > 0.4) this.win(Math.floor(this.W / 2 - wid / 2), y - 6, wid, lines.length * 12 + 9);
    lines.forEach((l, i) => drawText(this.g, l, this.W / 2, y + i * 12, FONT.dim, 'center', a));
  }

  title(s) {
    const W = this.W, H = this.H;
    const a = Math.min(1, s.time / 2);
    drawText(this.g, 'BLACK VIGIL', W / 2, 34, FONT.title, 'center', a);
    drawText(this.g, 'The Ossuary of Saint Veyl', W / 2, 78, FONT.red, 'center', a);
    if (Math.floor(s.time * 1.6) % 2 === 0 && s.time > 1.5) drawText(this.g, 'PRESS ANY KEY', W / 2, 124, FONT.gold, 'center');
    if (s.hasSave) drawText(this.g, 'Your vigil remembers you', W / 2, 140, FONT.dim, 'center', a);
    this.controls(170, a);
  }

  pause() {
    const W = this.W, H = this.H;
    this.win(W / 2 - 60, 48, 120, 40);
    drawText(this.g, 'PAUSED', W / 2, 56, FONT.area, 'center');
    drawText(this.g, 'Click to resume', W / 2, 74, FONT.dim, 'center');
    this.controls(Math.floor(H * 0.6));
  }

  intro(s) {
    const W = this.W, H = this.H;
    if (s.introLine) {
      const lines = wrapText(s.introLine.text, FONT.small, W - 50);
      lines.forEach((l, i) => drawText(this.g, l, W / 2, Math.floor(H * 0.44) + i * 14, FONT.small, 'center', s.introLine.a));
    }
    if (s.time > 1) drawText(this.g, 'Click to skip', W - 6, H - 14, FONT.dim, 'right', 0.6);
  }

  endCard(s) {
    const W = this.W, H = this.H;
    const a = Math.max(0, Math.min(1, (s.endT - 1.5) / 1.5));
    drawText(this.g, 'THE UNDERCROFT AWAITS', W / 2, 70, FONT.area, 'center', a);
    drawText(this.g, 'End of the first area', W / 2, 98, FONT.red, 'center', a);
    drawText(this.g, 'Thank you for playing', W / 2, 114, FONT.dim, 'center', a);
    if (s.endT > 4) drawText(this.g, 'Press E to return to the ossuary', W / 2, 170, FONT.dim, 'center');
  }
}

function circ(g, cx, cy, r) {
  r = Math.max(1, Math.round(r));
  for (let y = -r; y <= r; y++) {
    const w = Math.round(Math.sqrt(r * r - y * y));
    g.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2 + 1, 1);
  }
}
