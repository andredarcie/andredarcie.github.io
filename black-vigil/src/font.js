// font.js — fonte como as do PS1: uma "texture page" de letras pintadas, não um bitmap de 1 bit.
//
// Os jogos de fantasia sombria da época (Vagrant Story, Castlevania SOTN, Shadow Tower) usavam
// fontes serifadas proporcionais, guardadas em textura de 4 bits: contorno escuro, um tom de
// meio-fio que faz o papel de antialiasing e o miolo com degradê vertical. Aqui cada texto é
// rasterizado de uma serifada romana (Cinzel), reduzido a esses 3 tons e pintado em 15 bits.

const FAMILY = "Cinzel, 'Trajan Pro', Georgia, 'Times New Roman', serif";

// estilos = "texture pages" diferentes: tamanho, peso, degradê (topo, base), contorno, sombra
export const FONT = {
  small: { size: 11, weight: 700, grad: ['#f0e8d0', '#b09878'], outline: '#100808', spacing: 0.6 },
  dim: { size: 11, weight: 700, grad: ['#b8a888', '#706048'], outline: '#100808', spacing: 0.6 },
  gold: { size: 11, weight: 700, grad: ['#f8e8a8', '#b07828'], outline: '#180800', spacing: 0.6 },
  red: { size: 11, weight: 700, grad: ['#e86048', '#781008'], outline: '#100000', spacing: 0.6 },
  compass: { size: 10, weight: 900, grad: ['#f8e8a8', '#a87028'], outline: '#100800', spacing: 0 },
  area: { size: 18, weight: 700, grad: ['#f8f0d8', '#988060'], outline: '#100808', spacing: 1.2, shadow: true },
  areaS: { size: 14, weight: 700, grad: ['#f8f0d8', '#988060'], outline: '#100808', spacing: 1, shadow: true },
  big: { size: 24, weight: 900, grad: ['#f8e8a8', '#a86820'], outline: '#100400', spacing: 1.5, shadow: true },
  death: { size: 28, weight: 900, grad: ['#f05038', '#600808'], outline: '#080000', spacing: 2, shadow: true },
  title: { size: 40, weight: 900, grad: ['#f0e8d0', '#806048'], outline: '#080404', spacing: 2, shadow: true },
  key: { size: 9, weight: 900, grad: ['#100808', '#100808'], outline: null, spacing: 0 },
};

export function fontsReady() {
  if (!document.fonts || !document.fonts.load) return Promise.resolve();
  const loads = [document.fonts.load("700 11px Cinzel"), document.fonts.load("900 24px Cinzel")];
  return Promise.race([Promise.all(loads), new Promise((r) => setTimeout(r, 4000))]).catch(() => {});
}

const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const q5 = (v) => Math.max(0, Math.min(248, Math.floor(v / 8) * 8));

// cor em 5 bits por canal (o que o framebuffer de 15 bits guarda), escurecida por k
export function shade(h, k = 1) {
  const [r, g, b] = hex(h);
  return '#' + [q5(r * k), q5(g * k), q5(b * k)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

const measureCtx = document.createElement('canvas').getContext('2d');
function setFont(ctx, st) {
  ctx.font = `${st.weight} ${st.size}px ${FAMILY}`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = (st.spacing || 0) + 'px';
}

const cache = new Map();
const PAD = 3;

function render(text, st, k) {
  const key = text + '|' + st.size + '|' + st.weight + '|' + st.grad + '|' + k;
  let out = cache.get(key);
  if (out) return out;
  setFont(measureCtx, st);
  const m = measureCtx.measureText(text);
  const cap = Math.round(st.size * 0.72);
  const base = PAD + Math.round(st.size * 0.95);
  const w = Math.max(1, Math.ceil(m.width) + PAD * 2 + 2);
  const h = Math.ceil(st.size * 1.35) + PAD * 2;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  setFont(g, st);
  g.fillStyle = '#fff';
  g.textBaseline = 'alphabetic';
  g.fillText(text, PAD, base);
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  // 0 = vazio, 1 = meio-fio, 2 = miolo
  const lv = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const a = d[i * 4 + 3] / 255;
    lv[i] = a >= 0.6 ? 2 : a >= 0.28 ? 1 : 0;
  }
  const top = base - cap, bot = base;
  const [tr, tg, tb] = hex(st.grad[0]), [br, bg, bb] = hex(st.grad[1]);
  const ol = st.outline ? hex(st.outline) : null;
  for (let y = 0; y < h; y++) {
    // degradê em faixas de 2 linhas, como o Gouraud quantizado
    const t = Math.max(0, Math.min(1, (Math.floor((y - top) / 2) * 2) / Math.max(1, bot - top)));
    const fr = (tr + (br - tr) * t) * k, fg = (tg + (bg - tg) * t) * k, fb = (tb + (bb - tb) * t) * k;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      let r = 0, gg = 0, b = 0, a = 0;
      if (lv[i] === 2) { r = fr; gg = fg; b = fb; a = 255; }
      else if (lv[i] === 1) { r = fr * 0.5; gg = fg * 0.5; b = fb * 0.5; a = 255; }
      else if (ol) {
        let near = false;
        for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < w && yy < h && lv[yy * w + xx]) { near = true; break; }
        }
        if (near) { [r, gg, b] = ol; a = 255; }
      }
      d[i * 4] = q5(r); d[i * 4 + 1] = q5(gg); d[i * 4 + 2] = q5(b); d[i * 4 + 3] = a;
    }
  }
  if (st.shadow) {
    // sombra dura de 1 pixel para baixo e para a direita, fora do contorno
    for (let y = h - 1; y >= 1; y--) for (let x = w - 1; x >= 1; x--) {
      const i = y * w + x, j = (y - 1) * w + (x - 1);
      if (d[i * 4 + 3] === 0 && d[j * 4 + 3] === 255) { d[i * 4] = 0; d[i * 4 + 1] = 0; d[i * 4 + 2] = 0; d[i * 4 + 3] = 254; }
    }
    for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] === 254) d[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  out = { c, w: Math.ceil(m.width), top: base - cap };
  if (cache.size > 500) cache.clear();
  cache.set(key, out);
  return out;
}

export function textWidth(s, st = FONT.small) {
  setFont(measureCtx, st);
  return Math.ceil(measureCtx.measureText(String(s)).width);
}

export function capHeight(st = FONT.small) { return Math.round(st.size * 0.72); }

// quebra em linhas que caibam em maxW pixels
export function wrapText(s, st, maxW) {
  const words = String(s).split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (textWidth(t, st) > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

// y = topo das maiúsculas. Sem transparência: o "fade" do PS1 era escurecer a cor do sprite.
export function drawText(ctx, s, x, y, st = FONT.small, align = 'left', alpha = 1) {
  const k = Math.floor(Math.min(1, alpha) * 8) / 8;
  if (k <= 0) return;
  const r = render(String(s), st, k);
  let dx = x;
  if (align === 'center') dx = x - Math.floor(r.w / 2);
  else if (align === 'right') dx = x - r.w;
  ctx.drawImage(r.c, Math.round(dx) - PAD, Math.round(y) - r.top);
}
