// textures.js — texturas procedurais do tamanho que o PS1 aguentava.
//
// Cada textura nasce em 64x64 (ou 128x128 nos atlas de personagem, como uma "texture page"),
// é pintada com ruído para parecer foto (pedra, terra, pele, carne) e depois passa pelo que
// o conversor de TIM fazia: corte mediano para 16 cores (CLUT de 4 bits) e cada cor reduzida
// a 5 bits por canal. Sem filtro, sem mipmap, transparência por cor-chave (alfa 0 ou 1).
import * as THREE from 'three';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

export function hash2(x, y, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul((s | 0) + 1, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function vnoise(x, y, px, py, s) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const ix0 = ((x0 % px) + px) % px, iy0 = ((y0 % py) + py) % py;
  const ix1 = (ix0 + 1) % px, iy1 = (iy0 + 1) % py;
  const a = hash2(ix0, iy0, s), b = hash2(ix1, iy0, s), c = hash2(ix0, iy1, s), d = hash2(ix1, iy1, s);
  return lerp(lerp(a, b, sx), lerp(c, d, sx), sy);
}

// fbm que repete (u,v em 0..1; frequências inteiras) para a textura emendar sem costura.
function fbm(u, v, fx, fy, s, pers = 0.5, oct = 4) {
  let amp = 1, sum = 0, norm = 0;
  for (let o = 0; o < oct; o++) {
    sum += amp * vnoise(u * fx, v * fy, fx, fy, s + o * 101);
    norm += amp;
    amp *= pers;
    fx *= 2;
    fy *= 2;
  }
  return sum / norm;
}

function voronoi(u, v, n, s) {
  const x = u * n, y = v * n;
  const cx = Math.floor(x), cy = Math.floor(y);
  let f1 = 9, f2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const gx = cx + i, gy = cy + j;
      const wx = ((gx % n) + n) % n, wy = ((gy % n) + n) % n;
      const px = gx + 0.12 + 0.76 * hash2(wx, wy, s);
      const py = gy + 0.12 + 0.76 * hash2(wx, wy, s + 7);
      const d = Math.hypot(px - x, py - y);
      if (d < f1) { f2 = f1; f1 = d; id = wx + wy * n; } else if (d < f2) f2 = d;
    }
  }
  return [f1, f2, id];
}

class Img {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Float32Array(w * h * 4); }
  set(x, y, c, a = 1) {
    x = ((x % this.w) + this.w) % this.w; y = ((y % this.h) + this.h) % this.h;
    const i = (y * this.w + x) * 4;
    this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; this.d[i + 3] = a;
  }
  get(x, y) {
    x = ((x % this.w) + this.w) % this.w; y = ((y % this.h) + this.h) % this.h;
    const i = (y * this.w + x) * 4;
    return [this.d[i], this.d[i + 1], this.d[i + 2], this.d[i + 3]];
  }
  blend(x, y, c, t) {
    const o = this.get(x, y);
    this.set(x, y, mix3(o, c, clamp01(t)), o[3]);
  }
  // pinta uma região (ox,oy,w,h) chamando fn(u,v,x,y) -> [r,g,b] ou [r,g,b,a]
  paint(ox, oy, w, h, fn) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const c = fn(x / w, y / h, x, y);
        this.set(ox + x, oy + y, c, c.length > 3 ? c[3] : 1);
      }
    }
  }
}

// ---------- CLUT: corte mediano + 5 bits por canal ----------
function quantize(img, ox, oy, w, h, n) {
  const d = img.d, W = img.w;
  const idx = [];
  for (let y = oy; y < oy + h; y++) for (let x = ox; x < ox + w; x++) {
    const i = (y * W + x) * 4;
    if (d[i + 3] >= 0.5) idx.push(i);
  }
  if (!idx.length) return;
  const boxes = [idx];
  while (boxes.length < n) {
    let best = 0, bi = -1, ax = 0;
    for (let k = 0; k < boxes.length; k++) {
      const b = boxes[k];
      if (b.length < 2) continue;
      const mn = [9, 9, 9], mx = [-9, -9, -9];
      for (const i of b) for (let c = 0; c < 3; c++) { const v = d[i + c]; if (v < mn[c]) mn[c] = v; if (v > mx[c]) mx[c] = v; }
      const r = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]];
      const a = r[0] >= r[1] && r[0] >= r[2] ? 0 : r[1] >= r[2] ? 1 : 2;
      const sc = r[a] * Math.sqrt(b.length);
      if (sc > best) { best = sc; bi = k; ax = a; }
    }
    if (bi < 0) break;
    const b = boxes[bi];
    b.sort((i, j) => d[i + ax] - d[j + ax]);
    const mid = b.length >> 1;
    boxes.splice(bi, 1, b.slice(0, mid), b.slice(mid));
  }
  const pal = boxes.map((b) => {
    const s = [0, 0, 0];
    for (const i of b) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; }
    return s.map((v) => Math.round(clamp01(v / b.length) * 31) / 31);
  });
  for (const i of idx) {
    let bd = 1e9, bc = pal[0];
    for (const p of pal) {
      const e = (d[i] - p[0]) ** 2 + (d[i + 1] - p[1]) ** 2 + (d[i + 2] - p[2]) ** 2;
      if (e < bd) { bd = e; bc = p; }
    }
    d[i] = bc[0]; d[i + 1] = bc[1]; d[i + 2] = bc[2];
  }
}

function toTexture(img, repeat = true) {
  const { w, h, d } = img;
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const o = ((h - 1 - y) * w + x) * 4; // linha 0 da imagem = topo da textura
      out[o] = Math.round(clamp01(d[i]) * 255);
      out[o + 1] = Math.round(clamp01(d[i + 1]) * 255);
      out[o + 2] = Math.round(clamp01(d[i + 2]) * 255);
      out[o + 3] = d[i + 3] >= 0.5 ? 255 : 0;
    }
  }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  t.userData.img = img;
  return t;
}

function finish(img, colors = 16, repeat = true) {
  quantize(img, 0, 0, img.w, img.h, colors);
  return toTexture(img, repeat);
}

// ---------- pintores de material ----------

function stoneWall(img, ox, oy, S, seed, base, moss = 0) {
  const R = rng(seed);
  const rows = 4, rh = S / rows;
  const defs = [];
  for (let r = 0; r < rows; r++) {
    const cuts = [0];
    let x = 0;
    for (;;) {
      const w = Math.round(S * (0.22 + R() * 0.26));
      if (x + w > S - S * 0.16) break;
      x += w;
      cuts.push(x);
    }
    cuts.push(S);
    defs.push({ cuts, shift: Math.floor(R() * S), tones: cuts.map(() => 0.78 + R() * 0.36), hue: cuts.map(() => (R() - 0.5) * 0.08) });
  }
  img.paint(ox, oy, S, S, (u, v, x, y) => {
    const r = Math.floor(y / rh), ly = y - r * rh, def = defs[r];
    const xs = (x + def.shift) % S;
    let k = 0;
    while (def.cuts[k + 1] <= xs) k++;
    const x0 = def.cuts[k], x1 = def.cuts[k + 1];
    const wob = (fbm(u, v, 8, 8, seed + 3) - 0.5) * 2.4;
    const ex = Math.min(xs - x0, x1 - 1 - xs), ey = Math.min(ly, rh - 1 - ly);
    const edge = Math.min(ex, ey) + wob;
    const n = fbm(u, v, 4, 4, seed, 0.55);
    const fine = fbm(u, v, 16, 16, seed + 9);
    const grain = hash2(x, y, seed) - 0.5;
    if (edge < 1.0) {
      const m = 0.36 + n * 0.22 + grain * 0.08;
      return [base[0] * m, base[1] * m, base[2] * m * 0.95];
    }
    let t = def.tones[k] * (0.8 + n * 0.32 + (fine - 0.5) * 0.3 + grain * 0.1);
    if (ly - wob < 2.4 && ly < rh / 2) t *= 1.14;
    if (rh - 1 - ly + wob < 2.4) t *= 0.74;
    if (x1 - 1 - xs + wob < 2.2) t *= 0.84;
    const streak = fbm(u, v, 12, 1, seed + 5);
    t *= 1 - smooth(0.52, 0.72, streak) * 0.3;
    const cr = Math.abs(fbm(u, v, 5, 5, seed + 11, 0.6) - 0.5);
    if (cr < 0.011) t *= 0.5;
    const h = def.hue[k];
    let c = [base[0] * t * (1 + h), base[1] * t, base[2] * t * (1 - h)];
    if (moss) {
      const m = smooth(0.48, 0.68, fbm(u, v, 4, 4, seed + 21) + (ly / rh) * 0.2) * moss;
      c = mix3(c, [0.17 * t * 1.3, 0.21 * t * 1.3, 0.1 * t * 1.3], m * 0.8);
    }
    return c;
  });
}

function cobble(img, ox, oy, S, seed, base) {
  const R = rng(seed);
  const tones = Array.from({ length: 64 }, () => 0.75 + R() * 0.4);
  img.paint(ox, oy, S, S, (u, v, x, y) => {
    const [f1, f2, id] = voronoi(u, v, 5, seed);
    const gap = f2 - f1;
    const n = fbm(u, v, 8, 8, seed + 1);
    const grain = hash2(x, y, seed) - 0.5;
    if (gap < 0.09 + (n - 0.5) * 0.06) {
      const m = 0.3 + n * 0.25 + grain * 0.06;
      const moss = smooth(0.55, 0.7, fbm(u, v, 3, 3, seed + 4));
      return mix3([0.2 * m * 1.5, 0.17 * m * 1.5, 0.13 * m * 1.5], [0.12, 0.15, 0.07], moss * 0.7);
    }
    let t = tones[id % 64] * (0.82 + smooth(0.09, 0.3, gap) * 0.22 + (n - 0.5) * 0.28 + grain * 0.1);
    const cr = Math.abs(fbm(u, v, 6, 6, seed + 9, 0.6) - 0.5);
    if (cr < 0.01) t *= 0.55;
    return mul3(base, t);
  });
}

function dirt(img, ox, oy, S, seed, base, pebbles = 40) {
  const R = rng(seed);
  img.paint(ox, oy, S, S, (u, v, x, y) => {
    const n = fbm(u, v, 4, 4, seed, 0.6);
    const f = fbm(u, v, 16, 16, seed + 2);
    const wet = smooth(0.55, 0.75, fbm(u, v, 2, 2, seed + 5));
    const grain = hash2(x, y, seed) - 0.5;
    const t = 0.72 + n * 0.45 + (f - 0.5) * 0.3 + grain * 0.12;
    return mul3(mix3(base, mul3(base, 0.55), wet), t);
  });
  for (let i = 0; i < pebbles; i++) {
    const px = Math.floor(R() * S), py = Math.floor(R() * S), r = R() < 0.7 ? 1 : 2;
    const tone = (0.2 + R() * 0.16) * (base[0] > 0.4 ? 1.6 : 1);
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r + 0.5) continue;
      const lit = dy < 0 ? 1.15 : 0.85;
      img.set(ox + (px + dx + S) % S, oy + (py + dy + S) % S, [tone * lit, tone * 0.97 * lit, tone * 0.9 * lit]);
    }
    img.blend(ox + (px + S) % S, oy + (py + r + 1) % S, [0.06, 0.05, 0.04], 0.6);
  }
}

function deadGrass(img, ox, oy, S, seed) {
  dirt(img, ox, oy, S, seed, [0.26, 0.23, 0.17], 12);
  const R = rng(seed + 77);
  for (let i = 0; i < S * S * 0.16; i++) {
    const x = R() * S, y = R() * S, len = 3 + R() * 5, lean = (R() - 0.5) * 0.8;
    const tone = R();
    const c = tone < 0.4 ? [0.42, 0.4, 0.26] : tone < 0.75 ? [0.33, 0.33, 0.21] : [0.5, 0.45, 0.3];
    for (let k = 0; k < len; k++) {
      const t = k / len;
      img.set(ox + Math.floor(x + lean * k + S) % S, oy + Math.floor(y - k + S) % S, mul3(c, 0.55 + t * 0.6));
    }
  }
}

function rockFace(img, ox, oy, S, seed, base) {
  img.paint(ox, oy, S, S, (u, v, x, y) => {
    const warp = fbm(u, v, 4, 4, seed + 3) * 0.25;
    const band = (v * 5 + warp * 4) % 1;
    const layer = Math.floor(v * 5 + warp * 4);
    const lt = 0.8 + hash2(layer, 0, seed) * 0.35;
    const n = fbm(u, v, 8, 8, seed, 0.55);
    const grain = hash2(x, y, seed) - 0.5;
    let t = lt * (0.7 + n * 0.5 + grain * 0.12);
    if (band < 0.08) t *= 0.55;
    const cr = Math.abs(fbm(u, v, 4, 6, seed + 7, 0.6) - 0.5);
    if (cr < 0.014) t *= 0.45;
    let c = mul3(base, t);
    const lich = smooth(0.62, 0.72, fbm(u, v, 8, 8, seed + 13));
    c = mix3(c, [0.42, 0.44, 0.36], lich * 0.6);
    return c;
  });
}

function planks(img, ox, oy, S, seed, base) {
  const R = rng(seed);
  const n = 4, pw = S / n;
  const tones = Array.from({ length: n }, () => 0.75 + R() * 0.35);
  const knots = Array.from({ length: 3 }, () => [R() * S, R() * S, 1.5 + R() * 2]);
  img.paint(ox, oy, S, S, (u, v, x, y) => {
    const p = Math.floor(x / pw), lx = x - p * pw;
    const g = fbm(u, v, 2, 1, seed + p) * 6;
    const grain = Math.sin((lx + g * 3) * 1.7) * 0.5 + 0.5;
    const n2 = fbm(u, v, 4, 16, seed + 4);
    let t = tones[p] * (0.75 + grain * 0.18 + (n2 - 0.5) * 0.35 + (hash2(x, y, seed) - 0.5) * 0.08);
    if (lx < 1 || lx > pw - 1) t *= 0.35;
    for (const [kx, ky, kr] of knots) {
      const d = Math.hypot((x - kx) * 1.6, y - ky);
      if (d < kr) t *= 0.55 + 0.3 * Math.sin(d * 3);
    }
    if ((lx | 0) === Math.floor(pw / 2) && (y % 32 === 3 || y % 32 === 4)) t *= 0.3;
    const rot = smooth(0.6, 0.8, fbm(u, v, 3, 3, seed + 8));
    return mix3(mul3(base, t), [0.1, 0.09, 0.07], rot * 0.5);
  });
}

function bark(img, ox, oy, S, seed) {
  img.paint(ox, oy, S, S, (u, v, x, y) => {
    const n = fbm(u, v, 8, 2, seed, 0.55);
    const ridge = 1 - Math.abs(n * 2 - 1);
    const f = fbm(u, v, 16, 16, seed + 3);
    let t = 0.4 + ridge * 0.7 + (f - 0.5) * 0.25;
    if (ridge < 0.25) t *= 0.4;
    return mul3([0.24, 0.21, 0.18], t * (0.9 + (hash2(x, y, seed) - 0.5) * 0.2));
  });
}

function rustIron(img, ox, oy, S, seed) {
  img.paint(ox, oy, S, S, (u, v, x, y) => {
    const n = fbm(u, v, 4, 4, seed, 0.6);
    const r = smooth(0.42, 0.62, fbm(u, v, 6, 6, seed + 2, 0.6));
    const f = fbm(u, v, 16, 16, seed + 5);
    const grain = hash2(x, y, seed) - 0.5;
    let c = mul3([0.22, 0.22, 0.23], 0.75 + n * 0.5 + grain * 0.15);
    c = mix3(c, mul3([0.36, 0.18, 0.08], 0.7 + f * 0.6), r);
    if (hash2(x, y, seed + 9) > 0.985) c = mul3(c, 0.4);
    return c;
  });
}

function steel(img, ox, oy, S, seed) {
  img.paint(ox, oy, S, S, (u, v, x, y) => {
    const brush = fbm(u, v, 1, 32, seed, 0.5);
    const n = fbm(u, v, 4, 4, seed + 1);
    let t = 0.75 + (brush - 0.5) * 0.4 + (n - 0.5) * 0.2;
    let c = mul3([0.56, 0.58, 0.6], t);
    const rust = smooth(0.66, 0.8, fbm(u, v, 6, 6, seed + 3));
    c = mix3(c, [0.35, 0.2, 0.12], rust * 0.8);
    const blood = smooth(0.7, 0.82, fbm(u, v, 3, 3, seed + 6));
    c = mix3(c, [0.3, 0.03, 0.02], blood * 0.85);
    if (hash2(x, y, seed + 2) > 0.98) c = mul3(c, 0.6);
    return c;
  });
}

function cloth(img, ox, oy, S, seed, base, blood = 0) {
  img.paint(ox, oy, S, S, (u, v, x, y) => {
    const weave = ((x + y) % 2 === 0) ? 1.04 : 0.95;
    const n = fbm(u, v, 4, 4, seed, 0.6);
    const thread = fbm(u, v, 32, 2, seed + 4);
    let t = weave * (0.7 + n * 0.45 + (thread - 0.5) * 0.15);
    const stain = smooth(0.55, 0.7, fbm(u, v, 3, 3, seed + 7));
    let c = mul3(base, t);
    c = mix3(c, mul3(base, 0.5), stain * 0.7);
    if (blood) {
      const b = smooth(0.6 - blood * 0.15, 0.72 - blood * 0.15, fbm(u, v, 3, 3, seed + 11) + (1 - v) * 0.12);
      c = mix3(c, [0.28 * t, 0.03, 0.02], b * 0.9);
    }
    const hole = fbm(u, v, 8, 8, seed + 13);
    if (hole > 0.74) c = mul3(c, 0.35);
    return c;
  });
}

function leather(img, ox, oy, S, seed, base = [0.3, 0.2, 0.13]) {
  img.paint(ox, oy, S, S, (u, v, x, y) => {
    const n = fbm(u, v, 4, 4, seed, 0.6);
    const crease = Math.abs(fbm(u, v, 6, 6, seed + 2, 0.6) - 0.5) < 0.02 ? 0.6 : 1;
    let t = (0.72 + n * 0.45 + (hash2(x, y, seed) - 0.5) * 0.08) * crease;
    if (y % 16 === 1 && x % 4 < 2) t *= 1.5;
    return mul3(base, t);
  });
}

function flesh(img, ox, oy, S, seed) {
  img.paint(ox, oy, S, S, (u, v, x, y) => {
    const n = fbm(u, v, 4, 4, seed, 0.6);
    const fiber = fbm(u, v, 2, 12, seed + 3);
    const fat = smooth(0.62, 0.7, fbm(u, v, 3, 6, seed + 5));
    const clot = smooth(0.6, 0.75, fbm(u, v, 5, 5, seed + 8));
    let c = mul3([0.5, 0.09, 0.07], 0.65 + n * 0.5 + (fiber - 0.5) * 0.4);
    c = mix3(c, [0.72, 0.5, 0.4], fat * 0.75);
    c = mix3(c, [0.16, 0.02, 0.02], clot * 0.8);
    if (hash2(x, y, seed + 1) > 0.975) c = [0.85, 0.45, 0.4];
    return c;
  });
}

function bone(img, ox, oy, S, seed, dark = 0) {
  img.paint(ox, oy, S, S, (u, v, x, y) => {
    const n = fbm(u, v, 4, 4, seed, 0.55);
    const dirtM = smooth(0.5, 0.75, fbm(u, v, 3, 3, seed + 2));
    let c = mul3([0.7, 0.66, 0.54], 0.82 + n * 0.3 + (hash2(x, y, seed) - 0.5) * 0.08);
    c = mix3(c, [0.32, 0.26, 0.18], dirtM * 0.7 + dark);
    const cr = Math.abs(fbm(u, v, 5, 5, seed + 4, 0.6) - 0.5);
    if (cr < 0.012) c = mul3(c, 0.55);
    if (hash2(x, y, seed + 3) > 0.97) c = mul3(c, 0.7);
    return c;
  });
}

function marble(img, ox, oy, S, seed, moss = 0.5) {
  img.paint(ox, oy, S, S, (u, v, x, y) => {
    const n = fbm(u, v, 4, 4, seed, 0.6);
    const streak = fbm(u, v, 10, 1, seed + 3);
    let c = mul3([0.5, 0.49, 0.46], 0.8 + n * 0.35 + (hash2(x, y, seed) - 0.5) * 0.06);
    c = mul3(c, 1 - smooth(0.5, 0.75, streak) * 0.35);
    const lich = smooth(0.6, 0.7, fbm(u, v, 6, 6, seed + 5));
    c = mix3(c, [0.4, 0.42, 0.28], lich * moss);
    const lich2 = smooth(0.68, 0.74, fbm(u, v, 8, 8, seed + 9));
    c = mix3(c, [0.62, 0.6, 0.52], lich2 * 0.5);
    return c;
  });
}

// ---------- rostos (atlas de personagem) ----------
function ell(img, ox, oy, S, cx, cy, rx, ry, fn) {
  const x0 = Math.floor((cx - rx) * S) - 1, x1 = Math.ceil((cx + rx) * S) + 1;
  const y0 = Math.floor((cy - ry) * S) - 1, y1 = Math.ceil((cy + ry) * S) + 1;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dx = ((x + 0.5) / S - cx) / rx, dy = ((y + 0.5) / S - cy) / ry;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d <= 1 && x >= 0 && y >= 0 && x < S && y < S) fn(ox + x, oy + y, d, dx, dy);
  }
}

function skinBase(img, ox, oy, S, seed, base, opts = {}) {
  img.paint(ox, oy, S, S, (u, v, x, y) => {
    const n = fbm(u, v, 4, 4, seed, 0.6);
    const f = fbm(u, v, 12, 12, seed + 2);
    let c = mul3(base, 0.78 + n * 0.32 + (f - 0.5) * 0.18 + (hash2(x, y, seed) - 0.5) * 0.06);
    if (opts.bruise) {
      const b = smooth(0.6, 0.75, fbm(u, v, 3, 3, seed + 5));
      c = mix3(c, [0.25, 0.22, 0.3], b * opts.bruise);
    }
    if (opts.veins) {
      const vn = Math.abs(fbm(u, v, 3, 3, seed + 7, 0.6) - 0.5);
      if (vn < 0.012) c = mix3(c, [0.26, 0.3, 0.38], opts.veins);
    }
    if (opts.wrinkle) {
      const w = Math.abs(fbm(u, v, 2, 10, seed + 9) - 0.5);
      if (w < 0.03) c = mul3(c, 0.72);
    }
    if (opts.blood) {
      const b = smooth(0.62, 0.72, fbm(u, v, 3, 3, seed + 12) + v * 0.1);
      c = mix3(c, [0.3, 0.03, 0.02], b * opts.blood);
    }
    return c;
  });
}

function faceHusk(img, ox, oy, S, seed) {
  skinBase(img, ox, oy, S, seed, [0.4, 0.34, 0.27], { wrinkle: 1, veins: 0.4 });
  // têmporas e bochechas fundas
  for (const sx of [0.18, 0.82]) ell(img, ox, oy, S, sx, 0.62, 0.12, 0.16, (x, y, d) => img.blend(x, y, [0.12, 0.09, 0.07], (1 - d) * 0.55));
  // sobrancelha saliente: clara em cima, sombra embaixo
  for (const sx of [0.31, 0.69]) {
    ell(img, ox, oy, S, sx, 0.36, 0.16, 0.05, (x, y, d) => img.blend(x, y, [0.55, 0.48, 0.4], (1 - d) * 0.5));
    ell(img, ox, oy, S, sx, 0.46, 0.13, 0.1, (x, y, d) => img.blend(x, y, [0.02, 0.01, 0.01], d < 0.75 ? 1 : (1 - d) * 4));
  }
  // brilho baço no fundo da órbita
  img.set(ox + Math.floor(0.31 * S), oy + Math.floor(0.47 * S), [0.55, 0.45, 0.2]);
  img.set(ox + Math.floor(0.69 * S), oy + Math.floor(0.47 * S), [0.55, 0.45, 0.2]);
  // nariz roído
  ell(img, ox, oy, S, 0.5, 0.6, 0.05, 0.07, (x, y, d) => img.blend(x, y, [0.04, 0.02, 0.02], 1 - d * 0.6));
  // boca aberta com dentes
  ell(img, ox, oy, S, 0.5, 0.79, 0.17, 0.07, (x, y, d) => img.blend(x, y, [0.06, 0.01, 0.01], 1));
  for (let i = -3; i <= 3; i++) {
    const tx = ox + Math.floor((0.5 + i * 0.04) * S), ty = oy + Math.floor(0.745 * S);
    if (i % 2 === 0 || hash2(i, 3, seed) > 0.4) { img.set(tx, ty, [0.62, 0.55, 0.38]); img.set(tx, ty + 1, [0.5, 0.44, 0.3]); }
  }
  // sangue escorrendo do queixo
  const R = rng(seed);
  for (let k = 0; k < 4; k++) {
    let x = Math.floor((0.4 + R() * 0.2) * S), y = Math.floor(0.84 * S);
    const len = Math.floor(3 + R() * 7);
    for (let i = 0; i < len && y < S; i++, y++) img.set(ox + x, oy + y, [0.32, 0.03, 0.02]);
  }
  // fios de cabelo ralo
  for (let i = 0; i < 60; i++) {
    const x = Math.floor(R() * S), y = Math.floor(R() * S * 0.18);
    img.set(ox + x, oy + y, [0.12, 0.11, 0.1]);
  }
}

function faceCorpse(img, ox, oy, S, seed) {
  skinBase(img, ox, oy, S, seed, [0.55, 0.53, 0.5], { bruise: 0.7, veins: 0.5 });
  for (const sx of [0.31, 0.69]) {
    ell(img, ox, oy, S, sx, 0.47, 0.12, 0.08, (x, y, d) => img.blend(x, y, [0.22, 0.18, 0.24], (1 - d) * 0.9));
    for (let i = -4; i <= 4; i++) img.set(ox + Math.floor((sx + i * 0.018) * S), oy + Math.floor(0.47 * S), [0.12, 0.08, 0.08]);
  }
  ell(img, ox, oy, S, 0.5, 0.6, 0.04, 0.06, (x, y, d) => img.blend(x, y, [0.3, 0.24, 0.24], (1 - d)));
  for (let i = -5; i <= 5; i++) img.set(ox + Math.floor((0.5 + i * 0.02) * S), oy + Math.floor(0.76 * S), [0.2, 0.08, 0.08]);
  // sangue do nariz e boca
  for (const [sx, sy] of [[0.48, 0.64], [0.53, 0.64], [0.45, 0.78], [0.56, 0.78]]) {
    let y = Math.floor(sy * S);
    const len = 4 + Math.floor(hash2(sx * 99, sy * 99, seed) * 10);
    for (let i = 0; i < len && y < S; i++, y++) img.set(ox + Math.floor(sx * S), oy + y, [0.35, 0.03, 0.02]);
  }
  const R = rng(seed + 1);
  for (let i = 0; i < 160; i++) {
    const x = Math.floor(R() * S), y = Math.floor(R() * S * 0.22);
    img.set(ox + x, oy + y, mul3([0.16, 0.12, 0.09], 0.8 + R() * 0.4));
  }
}

function faceSkull(img, ox, oy, S, seed) {
  bone(img, ox, oy, S, seed, 0.1);
  for (const sx of [0.3, 0.7]) ell(img, ox, oy, S, sx, 0.45, 0.15, 0.13, (x, y, d) => img.blend(x, y, [0.03, 0.02, 0.02], d < 0.8 ? 1 : (1 - d) * 5));
  ell(img, ox, oy, S, 0.5, 0.63, 0.06, 0.08, (x, y, d) => img.blend(x, y, [0.04, 0.03, 0.02], 1 - d * 0.5));
  for (let i = -4; i <= 4; i++) {
    const x = ox + Math.floor((0.5 + i * 0.045) * S);
    for (let y = Math.floor(0.78 * S); y < Math.floor(0.9 * S); y++) img.set(x, oy + y, (y % 4 === 0) ? [0.2, 0.17, 0.12] : [0.66, 0.62, 0.5]);
    img.set(x + 1, oy + Math.floor(0.84 * S), [0.15, 0.12, 0.08]);
  }
}

function faceSack(img, ox, oy, S, seed) {
  cloth(img, ox, oy, S, seed, [0.42, 0.34, 0.22], 0.7);
  for (const [sx, sy] of [[0.32, 0.42], [0.68, 0.44]]) {
    ell(img, ox, oy, S, sx, sy, 0.1, 0.07, (x, y, d) => img.blend(x, y, [0.01, 0.0, 0.0], d < 0.85 ? 1 : 0.5));
    img.set(ox + Math.floor(sx * S), oy + Math.floor(sy * S), [0.7, 0.2, 0.05]);
  }
  // boca costurada
  for (let i = -6; i <= 6; i++) {
    const x = ox + Math.floor((0.5 + i * 0.025) * S), y = oy + Math.floor(0.74 * S);
    img.set(x, y, [0.1, 0.07, 0.05]);
    if (i % 2 === 0) { img.set(x, y - 1, [0.1, 0.07, 0.05]); img.set(x, y + 1, [0.1, 0.07, 0.05]); }
  }
}

function faceFlayed(img, ox, oy, S, seed) {
  flesh(img, ox, oy, S, seed);
  for (const sx of [0.3, 0.7]) {
    ell(img, ox, oy, S, sx, 0.45, 0.11, 0.09, (x, y, d) => img.set(x, y, d < 0.7 ? [0.82, 0.78, 0.7] : [0.3, 0.05, 0.04]));
    img.set(ox + Math.floor(sx * S), oy + Math.floor(0.45 * S), [0.05, 0.04, 0.04]);
    img.set(ox + Math.floor(sx * S) + 1, oy + Math.floor(0.45 * S), [0.05, 0.04, 0.04]);
  }
  ell(img, ox, oy, S, 0.5, 0.62, 0.05, 0.07, (x, y) => img.set(x, y, [0.08, 0.02, 0.02]));
  for (let i = -5; i <= 5; i++) {
    const x = ox + Math.floor((0.5 + i * 0.038) * S);
    for (let y = Math.floor(0.74 * S); y < Math.floor(0.84 * S); y++) img.set(x, oy + y, y === Math.floor(0.79 * S) ? [0.2, 0.05, 0.04] : [0.75, 0.7, 0.55]);
  }
}

function torsoRibs(img, ox, oy, S, seed, base) {
  skinBase(img, ox, oy, S, seed, base, { wrinkle: 1 });
  for (let r = 0; r < 6; r++) {
    const y = Math.floor((0.2 + r * 0.075) * S);
    for (let x = 0; x < S; x++) {
      const k = Math.abs(x / S - 0.5);
      if (k < 0.06) continue;
      img.blend(ox + x, oy + y, [0.09, 0.07, 0.05], 0.55);
      img.blend(ox + x, oy + y - 1, [0.62, 0.55, 0.45], 0.35);
    }
  }
  ell(img, ox, oy, S, 0.5, 0.82, 0.03, 0.03, (x, y) => img.set(x, y, [0.1, 0.07, 0.05]));
}

function atlas(painters, colors = 16) {
  const img = new Img(128, 128);
  const slots = [[0, 0], [64, 0], [0, 64], [64, 64]];
  painters.forEach((p, i) => p(img, slots[i][0], slots[i][1], 64));
  for (const [x, y] of slots) quantize(img, x, y, 64, 64, colors);
  return toTexture(img, false);
}

// ---------- texturas especiais ----------
function bloodSplat(seed) {
  const S = 64, img = new Img(S, S);
  const R = rng(seed);
  const drops = Array.from({ length: 10 }, () => [0.5 + (R() - 0.5) * 0.9, 0.5 + (R() - 0.5) * 0.9, 0.02 + R() * 0.05]);
  img.paint(0, 0, S, S, (u, v) => {
    const d = Math.hypot(u - 0.5, v - 0.5);
    const n = fbm(u, v, 4, 4, seed, 0.6);
    let a = d < 0.24 + (n - 0.5) * 0.35 ? 1 : 0;
    for (const [dx, dy, r] of drops) if (Math.hypot(u - dx, v - dy) < r) a = 1;
    const t = 0.6 + n * 0.5;
    return [0.34 * t, 0.015, 0.012, a];
  });
  return finish(img, 8, false);
}

function fireSheet() {
  // 4 quadros de 32x64 lado a lado
  const img = new Img(128, 64);
  for (let f = 0; f < 4; f++) {
    img.paint(f * 32, 0, 32, 64, (u, v, x, y) => {
      const up = 1 - v; // 0 embaixo, 1 em cima
      const n = fbm(u, (v + f * 0.25) % 1, 3, 2, 31, 0.55);
      const n2 = fbm(u, (v + f * 0.25) % 1, 6, 4, 57, 0.5);
      const w = Math.pow(Math.max(0, 1 - up), 0.7) * 0.5 + 0.04;
      const sway = (n - 0.5) * 0.25 * up;
      const dx = Math.abs(u - 0.5 - sway) / w;
      let i = (1 - dx) * (0.75 + n2 * 0.7) - up * 0.45;
      i = clamp01(i);
      let c = [0, 0, 0];
      if (i > 0.62) c = [1, 0.93, 0.62];
      else if (i > 0.42) c = [1, 0.66, 0.2];
      else if (i > 0.26) c = [0.86, 0.3, 0.06];
      else if (i > 0.14) c = [0.42, 0.08, 0.02];
      return c;
    });
  }
  // como toda textura do PS1: CLUT de 16 cores, 5 bits por canal
  return finish(img, 16, false);
}

function emberBed() {
  const S = 64, img = new Img(S, S);
  img.paint(0, 0, S, S, (u, v, x, y) => {
    const n = fbm(u, v, 6, 6, 91, 0.6);
    const crack = Math.abs(fbm(u, v, 4, 4, 93, 0.6) - 0.5);
    let c = mul3([0.09, 0.08, 0.075], 0.6 + n * 0.8);
    if (crack < 0.04) c = mix3([1, 0.42, 0.08], [0.6, 0.12, 0.02], crack / 0.04);
    if (hash2(x, y, 95) > 0.97) c = [1, 0.75, 0.3];
    const center = 1 - Math.hypot(u - 0.5, v - 0.5) * 2;
    if (center > 0.55 && n > 0.5) c = mix3(c, [1, 0.5, 0.12], 0.6);
    return c;
  });
  return finish(img, 16);
}

function skyClouds() {
  const W = 128, H = 64, img = new Img(W, H);
  img.paint(0, 0, W, H, (u, v) => {
    const n = fbm(u, v, 4, 2, 201, 0.58);
    const s = fbm(u, v, 8, 2, 211, 0.5);
    const t = smooth(0.35, 0.8, n * 0.8 + s * 0.3);
    return mix3([0.17, 0.18, 0.21], [0.44, 0.45, 0.48], t);
  });
  return finish(img, 32);
}

function fence() {
  const S = 64, img = new Img(S, S);
  img.paint(0, 0, S, S, (u, v, x, y) => {
    const bar = x % 8;
    let a = 0;
    if (bar >= 3 && bar <= 4 && y > 6) a = 1;
    // ponta de lança
    if (y <= 6 && Math.abs((x % 8) - 3.5) < (y) * 0.4) a = 1;
    if (y >= 14 && y <= 16) a = 1;
    if (y >= 54 && y <= 56) a = 1;
    const n = fbm(u, v, 4, 4, 301);
    const r = smooth(0.45, 0.65, n);
    const c = mix3([0.16, 0.16, 0.17], [0.32, 0.16, 0.07], r);
    return [...mul3(c, 0.8 + (bar === 3 ? 0.3 : 0)), a];
  });
  return finish(img, 8);
}

function rope() {
  const S = 32, img = new Img(S, S);
  img.paint(0, 0, S, S, (u, v, x, y) => {
    const tw = ((x + y) % 6) < 3 ? 1.1 : 0.8;
    return mul3([0.42, 0.36, 0.25], tw * (0.8 + fbm(u, v, 4, 4, 401) * 0.4));
  });
  return finish(img, 8);
}

function flat(rgb) {
  const img = new Img(8, 8);
  img.paint(0, 0, 8, 8, () => rgb);
  return toTexture(img);
}

function single(fn, colors = 16, S = 64) {
  const img = new Img(S, S);
  fn(img, 0, 0, S);
  return finish(img, colors);
}

export function makeTextures() {
  const T = {};
  T.stone = single((im, x, y, S) => stoneWall(im, x, y, S, 11, [0.44, 0.42, 0.38]));
  T.stoneMoss = single((im, x, y, S) => stoneWall(im, x, y, S, 12, [0.4, 0.4, 0.36], 1));
  T.stoneDark = single((im, x, y, S) => stoneWall(im, x, y, S, 13, [0.3, 0.29, 0.27], 0.6));
  T.cobble = single((im, x, y, S) => cobble(im, x, y, S, 21, [0.4, 0.38, 0.35]));
  T.flag = single((im, x, y, S) => cobble(im, x, y, S, 22, [0.36, 0.34, 0.32]));
  T.dirt = single((im, x, y, S) => dirt(im, x, y, S, 31, [0.29, 0.24, 0.18]));
  T.mud = single((im, x, y, S) => dirt(im, x, y, S, 32, [0.22, 0.17, 0.13], 20));
  T.lime = single((im, x, y, S) => dirt(im, x, y, S, 33, [0.5, 0.49, 0.44], 30));
  T.grass = single((im, x, y, S) => deadGrass(im, x, y, S, 41));
  T.rock = single((im, x, y, S) => rockFace(im, x, y, S, 51, [0.33, 0.32, 0.31]));
  T.wood = single((im, x, y, S) => planks(im, x, y, S, 61, [0.3, 0.22, 0.15]));
  T.bark = single((im, x, y, S) => bark(im, x, y, S, 71));
  T.iron = single((im, x, y, S) => rustIron(im, x, y, S, 81));
  T.steel = single((im, x, y, S) => steel(im, x, y, S, 82));
  T.cloth = single((im, x, y, S) => cloth(im, x, y, S, 91, [0.32, 0.27, 0.2]));
  T.clothBlood = single((im, x, y, S) => cloth(im, x, y, S, 92, [0.3, 0.26, 0.2], 1));
  T.leather = single((im, x, y, S) => leather(im, x, y, S, 101));
  T.flesh = single((im, x, y, S) => flesh(im, x, y, S, 111));
  T.bone = single((im, x, y, S) => bone(im, x, y, S, 121));
  T.marble = single((im, x, y, S) => marble(im, x, y, S, 131, 0.7));
  T.ember = emberBed();
  T.fire = fireSheet();
  T.sky = skyClouds();
  T.fence = fence();
  T.rope = rope();
  T.blood1 = bloodSplat(501);
  T.blood2 = bloodSplat(502);
  T.blood3 = bloodSplat(503);
  T.black = flat([0.02, 0.02, 0.02]);
  T.white = flat([1, 1, 1]);
  T.shadow = (() => {
    const img = new Img(32, 32);
    img.paint(0, 0, 32, 32, (u, v) => [0.02, 0.02, 0.02, Math.hypot(u - 0.5, v - 0.5) < 0.45 ? 1 : 0]);
    return toTexture(img, false);
  })();

  // atlas de personagem (rosto, tronco, membros, roupa) = uma "texture page" de 128x128
  T.atlas_husk = atlas([
    (im, x, y, S) => faceHusk(im, x, y, S, 601),
    (im, x, y, S) => torsoRibs(im, x, y, S, 602, [0.4, 0.34, 0.27]),
    (im, x, y, S) => skinBase(im, x, y, S, 603, [0.38, 0.32, 0.26], { wrinkle: 1, veins: 0.4, blood: 0.5 }),
    (im, x, y, S) => cloth(im, x, y, S, 604, [0.26, 0.22, 0.17], 0.8),
  ]);
  T.atlas_corpse = atlas([
    (im, x, y, S) => faceCorpse(im, x, y, S, 611),
    (im, x, y, S) => cloth(im, x, y, S, 612, [0.36, 0.33, 0.27], 1),
    (im, x, y, S) => skinBase(im, x, y, S, 613, [0.52, 0.5, 0.47], { bruise: 0.8, veins: 0.6, blood: 0.6 }),
    (im, x, y, S) => cloth(im, x, y, S, 614, [0.22, 0.2, 0.18], 0.5),
  ]);
  T.atlas_skel = atlas([
    (im, x, y, S) => faceSkull(im, x, y, S, 621),
    (im, x, y, S) => bone(im, x, y, S, 622, 0.05),
    (im, x, y, S) => bone(im, x, y, S, 623, 0.12),
    (im, x, y, S) => cloth(im, x, y, S, 624, [0.2, 0.19, 0.16], 0.3),
  ]);
  T.atlas_gaoler = atlas([
    (im, x, y, S) => faceSack(im, x, y, S, 631),
    (im, x, y, S) => skinBase(im, x, y, S, 632, [0.58, 0.48, 0.42], { veins: 0.7, blood: 1, bruise: 0.4 }),
    (im, x, y, S) => skinBase(im, x, y, S, 633, [0.55, 0.46, 0.4], { veins: 0.5, blood: 0.8 }),
    (im, x, y, S) => leather(im, x, y, S, 634, [0.24, 0.15, 0.1]),
  ]);
  T.atlas_flayed = atlas([
    (im, x, y, S) => faceFlayed(im, x, y, S, 641),
    (im, x, y, S) => flesh(im, x, y, S, 642),
    (im, x, y, S) => flesh(im, x, y, S, 643),
    (im, x, y, S) => cloth(im, x, y, S, 644, [0.25, 0.2, 0.15], 1),
  ]);
  return T;
}
