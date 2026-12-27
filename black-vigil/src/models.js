// models.js — peças de cenário modeladas por código, low-poly como no PS1:
// muros quebrados, arcos, pilares, lápides, árvores mortas, forca, estacas, jaula, altar...
import * as THREE from 'three';
import { rockGeo, prep } from './geo.js';
import { rng, hash2 } from './textures.js';
import { Rig, copyPose, POSES } from './humanoid.js';
import { makeMat } from './ps1.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const Q = (rx, ry, rz) => new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
const ONE = V(1, 1, 1);

// sistema local (posição + giro em Y) para montar peças relativas
export class Frame {
  constructor(x, y, z, ry = 0) {
    this.x = x; this.y = y; this.z = z; this.ry = ry;
    this.c = Math.cos(ry); this.s = Math.sin(ry);
    this.m = new THREE.Matrix4().compose(V(x, y, z), Q(0, ry, 0), ONE);
  }
  pt(lx, lz) { return [this.x + lx * this.c + lz * this.s, this.z - lx * this.s + lz * this.c]; }
  mat(lx, ly, lz, rx = 0, ry = 0, rz = 0, s = ONE) {
    return new THREE.Matrix4().multiplyMatrices(this.m, new THREE.Matrix4().compose(V(lx, ly, lz), Q(rx, ry, rz), s));
  }
  box(W, key, lx, ly, lz, w, h, d, o = {}) {
    const g = new THREE.BoxGeometry(w, h, d, Math.max(1, Math.ceil(w / 2.5)), Math.max(1, Math.ceil(h / 2.5)), Math.max(1, Math.ceil(d / 2.5)));
    const [wx, wz] = this.pt(lx, lz);
    // fundo enterrado não é desenhado
    const buried = !o.rx && !o.rz && this.y + ly - h / 2 <= W.H(wx, wz) + 0.05;
    const skip = o.skip || (buried ? (f) => f.y < -0.9 : undefined);
    W.add(key, g, this.mat(lx, ly, lz, o.rx || 0, o.ry || 0, o.rz || 0), { uv: 'box', scale: o.scale ?? 0.5, offset: o.offset, color: o.color, skip });
    g.dispose();
    if (o.collide) W.obb(wx, wz, w / 2, d / 2, this.ry + (o.ry || 0), this.y + ly - h / 2, this.y + ly + h / 2);
    if (o.floor) W.floorBox(wx, wz, w / 2, d / 2, this.ry + (o.ry || 0), this.y + ly + h / 2);
  }
  geo(W, key, g, lx, ly, lz, rx = 0, ry = 0, rz = 0, o = {}) {
    W.add(key, g, this.mat(lx, ly, lz, rx, ry, rz, o.s ? V(o.s[0], o.s[1], o.s[2]) : ONE), { uv: o.uv || 'box', scale: o.scale ?? 0.5, uvScale: o.uvScale, color: o.color });
  }
}

// prisma de terra (monte de cova): 2 rampas + 2 pontas
function moundGeo(w, h, L) {
  const a = [-w / 2, 0, -L / 2], b = [w / 2, 0, -L / 2], c = [w / 2, 0, L / 2], d = [-w / 2, 0, L / 2];
  const e = [0, h, -L / 2], f = [0, h, L / 2];
  const tris = [a, d, f, a, f, e, b, e, f, b, f, c, a, e, b, d, c, f];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
  g.computeVertexNormals();
  return g;
}

function noise1(x, seed) {
  const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f);
  return hash2(i, 0, seed) * (1 - s) + hash2(i + 1, 0, seed) * s;
}

// muro de x0,z0 a x1,z1; aberturas em metros ao longo do muro: {a,b,lo,hi,arch}
export function wallRun(W, key, x0, z0, x1, z1, o = {}) {
  const h = o.h ?? 4, t = o.t ?? 0.8, y0 = o.y0 ?? -0.25, ground = o.ground ?? 0, br = o.broken ?? 0;
  const seed = o.seed ?? 1, R = rng(seed), sc = o.scale ?? 0.5;
  const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz);
  const ry = Math.atan2(-dz, dx);
  const F = new Frame(x0, y0, z0, ry);
  const n = Math.max(1, Math.ceil(L / (o.chunk ?? 1.0))), cw = L / n;
  const ops = o.openings || [];
  let run = null;
  const flush = () => {
    if (!run) return;
    const mid = (run.a + run.b) / 2;
    const [wx, wz] = F.pt(mid, 0);
    W.obb(wx, wz, (run.b - run.a) / 2, t / 2, ry, y0, run.top);
    run = null;
  };
  // primeiro as alturas de cada pedaço; depois as caixas, sem as faces que ficam escondidas
  const cols = [];
  for (let i = 0; i < n; i++) {
    const s = (i + 0.5) * cw;
    const dmg = br ? Math.pow(noise1(s * 0.35, seed), 1.6) : 0;
    let top = (h - y0 + ground) * (1 - br * dmg) + (br ? (R() - 0.5) * 0.4 : 0);
    top = Math.max(0.5, top);
    const op = ops.find((p) => s > p.a && s < p.b);
    let segs = [[0, top]];
    if (op) {
      let hi = op.hi - y0 + ground;
      if (op.arch) {
        const half = (op.b - op.a) / 2, m = (op.a + op.b) / 2;
        hi = hi - half + Math.sqrt(Math.max(0, half * half - (s - m) * (s - m)));
      }
      segs = [[0, op.lo - y0 + ground], [hi, top]];
    }
    cols.push({ s, top, op: !!op, segs });
  }
  for (let i = 0; i < n; i++) {
    const { s, top, segs, op } = cols[i];
    const prev = cols[i - 1], next = cols[i + 1];
    const keepL = !prev || prev.op || op || prev.top < top - 0.1;
    const keepR = !next || next.op || op || next.top < top - 0.1;
    let blocks = false, maxTop = 0;
    for (const [lo, hi] of segs) {
      if (hi - lo < 0.05) continue;
      const skip = (f) => (f.y < -0.9 && lo === 0) || (f.x < -0.9 && !keepL) || (f.x > 0.9 && !keepR);
      F.box(W, key, s, (lo + hi) / 2, 0, cw * 1.004, hi - lo, t, { scale: sc, offset: [s * sc, (y0 + (lo + hi) / 2) * sc], skip });
      if (y0 + lo < ground + 1.5 && y0 + hi > ground + 0.5) { blocks = true; maxTop = Math.max(maxTop, y0 + hi); }
    }
    if (blocks) {
      if (!run) run = { a: i * cw, b: (i + 1) * cw, top: maxTop };
      else { run.b = (i + 1) * cw; run.top = Math.max(run.top, maxTop); }
    } else flush();
  }
  flush();
}

// arco de alvenaria: dois pilares e aduelas em semicírculo
export function arch(W, key, cx, cz, ry, o = {}) {
  const span = o.span ?? 3.2, ph = o.pierH ?? 3, pw = o.pierW ?? 0.7, dep = o.depth ?? 0.8, y0 = o.y0 ?? -0.4;
  const F = new Frame(cx, y0, cz, ry);
  const r = span / 2, th = 0.55, N = o.n ?? 5;
  const skip = new Set(o.missing || []);
  for (const side of [-1, 1]) {
    if (skip.has(side < 0 ? 'L' : 'R')) continue;
    F.box(W, key, side * (r + pw / 2), ph / 2, 0, pw, ph, dep, { collide: true });
  }
  const base = ph + 0.24;
  for (let i = 0; i < N; i++) {
    if (skip.has(i)) continue;
    const a = Math.PI - (i + 0.5) * Math.PI / N;
    const rm = r + th / 2;
    const len = rm * Math.PI / N * 1.06;
    const g = new THREE.BoxGeometry(len, th, dep);
    F.geo(W, key, g, Math.cos(a) * rm, base + Math.sin(a) * rm, 0, 0, 0, a - Math.PI / 2);
  }
  if (o.top) F.box(W, key, 0, base + r + th + 0.3, 0, span + pw * 2, 0.6, dep);
}

export function pillar(W, key, x, z, o = {}) {
  const h = o.h ?? 4, r = o.r ?? 0.35, y = o.y ?? -0.3;
  const F = new Frame(x, y, z, o.ry ?? 0);
  const g = new THREE.CylinderGeometry(r, r * 1.05, h, 6, Math.ceil(h / 2.5));
  F.geo(W, key, g, 0, h / 2, 0, o.tilt || 0, 0, 0, { uv: 'keep', uvScale: [3, h * 0.5] });
  F.box(W, key, 0, 0.25, 0, r * 2.8, 0.5, r * 2.8);
  if (!o.broken) F.box(W, key, 0, h + 0.15, 0, r * 2.6, 0.3, r * 2.6);
  else {
    const R = rng(o.seed ?? 3);
    for (let i = 0; i < 3; i++) F.geo(W, key, rockGeo(r * 0.7, i + 9, -1, 0.8), (R() - 0.5) * r, h + 0.05, (R() - 0.5) * r, R(), R(), R());
  }
  W.circle(x, z, r + 0.1, y, y + h);
}

export function rubble(W, key, x, z, n, spread, seed, y = null) {
  const R = rng(seed);
  for (let i = 0; i < n; i++) {
    const px = x + (R() - 0.5) * spread * 2, pz = z + (R() - 0.5) * spread * 2;
    const gy = y ?? W.H(px, pz);
    const s = 0.18 + R() * R() * 0.6;
    if (R() < 0.6) {
      const w = s * (1 + R()), h = s * (0.6 + R() * 0.6), d = s * (0.8 + R());
      W.box(key, px, gy + h * 0.3, pz, w, h, d, { rx: (R() - 0.5) * 0.6, ry: R() * 6.28, rz: (R() - 0.5) * 0.6 });
      if (s > 0.45) W.circle(px, pz, Math.max(w, d) * 0.45, gy - 0.5, gy + h * 0.8);
    } else {
      W.add('rock', rockGeo(s, i + seed, -1, 0.7), new THREE.Matrix4().compose(V(px, gy + s * 0.2, pz), Q(R(), R() * 6, R()), ONE), { uv: 'box', scale: 0.6 });
    }
  }
}

// escada descendo ao longo do +Z local (degrau i desce 'rise' e avança 'run')
export function stairs(W, key, x, z, ry, o = {}) {
  const w = o.width ?? 4, n = o.steps ?? 10, rise = o.rise ?? 0.5, run = o.run ?? 0.9, yTop = o.y ?? 0;
  const F = new Frame(x, 0, z, ry);
  const bottom = yTop - n * rise - 0.6;
  for (let i = 0; i < n; i++) {
    const top = yTop - (i + 1) * rise;
    F.box(W, key, 0, (top + bottom) / 2, (i + 0.5) * run, w, top - bottom, run * 1.02, { offset: [i * 0.37, 0] });
  }
  const L = n * run;
  const [cx, cz] = F.pt(0, L / 2);
  W.ramp(cx, cz, w / 2, L / 2, ry, yTop, yTop - n * rise);
  return { length: L };
}

export function gravestone(W, x, z, ry, type, seed) {
  const R = rng(seed);
  const y = W.H(x, z);
  const tx = (R() - 0.5) * 0.3, tz = (R() - 0.5) * 0.25;
  const F = new Frame(x, y, z, ry);
  if (type === 0) {
    const w = 0.5 + R() * 0.2, h = 0.6 + R() * 0.35;
    F.box(W, 'marble', 0, h / 2 - 0.15, 0, w, h, 0.13, { rx: tz, rz: tx, scale: 0.8 });
    const g = new THREE.CylinderGeometry(w / 2, w / 2, 0.13, 3, 1, false, -Math.PI / 2, Math.PI);
    g.rotateX(Math.PI / 2);
    F.geo(W, 'marble', g, Math.sin(tx) * -h, h - 0.15 + 0.001, Math.sin(tz) * h, tz, 0, tx, { scale: 0.8 });
  } else if (type === 1) {
    const key = R() < 0.5 ? 'wood' : 'marble';
    const h = 1.0 + R() * 0.4;
    F.box(W, key, 0, h / 2 - 0.2, 0, 0.11, h, 0.09, { rx: tz, rz: tx, scale: 0.8 });
    F.box(W, key, Math.sin(tx) * -h * 0.6, h * 0.62, Math.sin(tz) * h * 0.6, 0.55, 0.1, 0.09, { rx: tz, rz: tx, scale: 0.8 });
  } else {
    const h = 1.3 + R() * 0.6;
    const g = new THREE.CylinderGeometry(0.1, 0.22, h, 4, 1);
    F.geo(W, 'marble', g, 0, h / 2 - 0.1, 0, tz, Math.PI / 4, tx, { scale: 0.8 });
    F.box(W, 'marble', 0, 0.05, 0, 0.55, 0.3, 0.55);
  }
  // monte de terra da cova
  const [mx, mz] = F.pt(0, 0.9);
  // monte da cova: um prisma de 6 triângulos
  W.add('mud', moundGeo(0.55, 0.22, 1.8), new THREE.Matrix4().compose(V(mx, y - 0.03, mz), Q(0, ry, 0), ONE), { uv: 'box', scale: 0.5 });
  W.circle(x, z, 0.32, y - 0.5, y + 1.2);
}

// árvore morta: galhos recursivos (cilindros de 5 lados)
export function deadTree(W, x, z, o = {}) {
  const R = rng(o.seed ?? 7);
  const y = o.y ?? W.H(x, z);
  const h = o.h ?? 7;
  const hooks = [];
  const up = V(0, 1, 0);
  const seg = (p, dir, len, r, depth) => {
    const g = new THREE.CylinderGeometry(r * 0.62, r, len, 4, 1, true);
    g.translate(0, len / 2, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(up, dir);
    W.add('bark', g, new THREE.Matrix4().compose(p, q, ONE), { uv: 'keep', uvScale: [1.5, Math.max(1, len * 0.8)] });
    const end = p.clone().addScaledVector(dir, len);
    if (depth <= 0 || r < 0.03) return;
    if (depth <= 2 && dir.y < 0.75 && end.y - y > 2.6) hooks.push({ p: end.clone(), dir: dir.clone(), r });
    const nb = depth > 2 ? 2 : 1 + (R() < 0.6 ? 1 : 0);
    for (let i = 0; i < nb + (depth === 3 ? 1 : 0); i++) {
      const ax = V(R() - 0.5, 0, R() - 0.5).normalize();
      const nd = dir.clone().applyAxisAngle(ax, 0.35 + R() * 0.6);
      nd.y = Math.max(-0.2, nd.y - 0.05 * (4 - depth));
      nd.normalize();
      seg(end, nd, len * (0.62 + R() * 0.2), r * 0.62, depth - 1);
    }
  };
  const lean = V((R() - 0.5) * 0.25 + (o.leanX || 0), 1, (R() - 0.5) * 0.25 + (o.leanZ || 0)).normalize();
  // raízes
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + R();
    const g = new THREE.CylinderGeometry(0.05, h * 0.05, 1.2, 4, 1);
    g.translate(0, 0.6, 0);
    const d = V(Math.cos(a), -0.35, Math.sin(a)).normalize();
    W.add('bark', g, new THREE.Matrix4().compose(V(x, y + 0.35, z), new THREE.Quaternion().setFromUnitVectors(up, d), ONE), { uv: 'keep', uvScale: [1, 1] });
  }
  seg(V(x, y - 0.3, z), lean, h * 0.42, h * 0.055, o.depth ?? 4);
  W.circle(x, z, h * 0.055 + 0.15, y - 1, y + h);
  return hooks;
}

// chama em billboard (quadros na textura), material próprio para o quadro variar
export function flame(W, x, y, z, w, h, list) {
  const g = new THREE.PlaneGeometry(w, h);
  g.translate(0, h / 2, 0);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.25);
  const m = new THREE.Mesh(prep(g), makeMat(W.T.fire, { additive: true, unlit: true }));
  m.position.set(x, y, z);
  m.userData.phase = Math.random() * 4;
  m.userData.h = h;
  m.frustumCulled = false;
  W.scene.add(m);
  list.push(m);
  return m;
}

export function candle(W, x, y, z, h, flames) {
  const g = new THREE.CylinderGeometry(0.035, 0.04, h, 4);
  W.add('bone', g, new THREE.Matrix4().compose(V(x, y + h / 2, z), Q(0, 0, 0), ONE), { uv: 'box', scale: 2, color: [1.1, 1.05, 0.85] });
  flame(W, x, y + h, z, 0.09, 0.2, flames);
}

// corpo posado e assado no lote
export function body(W, kind, pose, x, y, z, ry, o = {}) {
  const rig = new Rig(kind, (k) => W.mat(k), { missing: o.missing, tint: o.tint, weapon: o.weapon, lod: 'low' });
  copyPose(rig, pose);
  if (o.R) for (const k in rig.target) { const t = rig.target[k]; t[0] += (o.R() - 0.5) * 0.35; t[2] += (o.R() - 0.5) * 0.3; }
  rig.snap();
  rig.root.position.set(x, y, z);
  rig.root.rotation.set(o.rx ?? 0, ry, o.rz ?? 0, 'YXZ');
  if (o.hipsY !== undefined) rig.J.hips.position.y = o.hipsY;
  else if (pose === 'sitWall') rig.J.hips.position.y = rig.spec.th[1] + 0.06;
  W.bakeObject(rig.root);
  return rig;
}

// cadáver deitado (de costas, de bruços ou de lado) já no chão
export function lying(W, kind, x, z, ry, R, o = {}) {
  const t = o.pose || (R() < 0.45 ? 'deadBack' : R() < 0.7 ? 'deadFront' : 'deadCurl');
  const y = (o.y ?? W.groundAt(x, z)) + (o.lift ?? 0);
  if (t === 'deadBack') return body(W, kind, t, x, y + 0.11, z, ry, { ...o, rx: -Math.PI / 2 + 0.06, R, hipsY: 0.0 });
  if (t === 'deadFront') return body(W, kind, t, x, y + 0.1, z, ry, { ...o, rx: Math.PI / 2 - 0.05, R, hipsY: 0.0 });
  return body(W, kind, t, x, y + 0.15, z, ry, { ...o, rz: Math.PI / 2, R, hipsY: 0.1 });
}

// poça/borrifo de sangue que acompanha o chão
export function bloodPool(W, x, z, size, seed, y = null, onObject = false) {
  // sobre o chão vai na camada de fundo; sobre altar, forca etc. vira objeto ordenado
  const key = (onObject ? 'bloodF' : 'blood') + (1 + (seed % 3));
  const R = rng(seed);
  const rot = R() * 6.28, c = Math.cos(rot), s = Math.sin(rot);
  const n = 2, b = W.batch(key);
  const pt = (i, j) => {
    const lx = (i / n - 0.5) * size, lz = (j / n - 0.5) * size;
    const px = x + lx * c - lz * s, pz = z + lx * s + lz * c;
    const gy = (y ?? W.groundAt(px, pz, 50)) + 0.02;
    return [px, gy, pz, i / n, 1 - j / n];
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const a = pt(i, j), bb = pt(i + 1, j), cc = pt(i + 1, j + 1), d = pt(i, j + 1);
    for (const v of [a, cc, bb, a, d, cc]) {
      b.pos.push(v[0], v[1], v[2]); b.nor.push(0, 1, 0); b.uv.push(v[3], v[4]); b.col.push(1, 1, 1);
    }
  }
}

export function stake(W, x, z, R, withBody = true, kind = 'corpse') {
  const y = W.groundAt(x, z);
  const h = 2.5;
  const g = new THREE.CylinderGeometry(0.0, 0.07, 0.4, 5);
  g.translate(0, h - 0.2, 0);
  W.add('wood', g, new THREE.Matrix4().compose(V(x, y, z), Q(0, R() * 6, 0), ONE), { uv: 'box', scale: 1, color: [1, 0.45, 0.4] });
  const g2 = new THREE.CylinderGeometry(0.07, 0.085, h - 0.4, 5, 2);
  g2.translate(0, (h - 0.4) / 2, 0);
  W.add('wood', g2, new THREE.Matrix4().compose(V(x, y - 0.1, z), Q(0, 0, 0), ONE), { uv: 'keep', uvScale: [1, 2], color: (p) => (p.y - y > 1.1 ? [1, 0.5, 0.45] : [1, 1, 1]) });
  W.circle(x, z, 0.3, y - 0.5, y + 2);
  if (withBody) {
    const rig = new Rig(kind, (k) => W.mat(k), { missing: R() < 0.3 ? ['armL'] : [], lod: 'low' });
    copyPose(rig, 'impaled');
    rig.snap();
    rig.root.position.set(x, y + 1.42 - rig.hipsBase, z);
    rig.root.rotation.y = R() * 6.28;
    W.bakeObject(rig.root);
  }
  bloodPool(W, x, z, 1.4, Math.floor(R() * 1000));
}

export function headOnSpike(W, x, z, R, kind = 'corpse') {
  const y = W.groundAt(x, z);
  const h = 1.5 + R() * 0.4;
  const g = new THREE.CylinderGeometry(0.02, 0.035, h, 4);
  g.translate(0, h / 2, 0);
  W.add('wood', g, new THREE.Matrix4().compose(V(x, y - 0.1, z), Q((R() - 0.5) * 0.15, 0, (R() - 0.5) * 0.15), ONE), { uv: 'keep', uvScale: [1, 2], color: (p) => (p.y - y > h - 0.5 ? [1, 0.45, 0.4] : [1, 1, 1]) });
  const rig = new Rig(kind, (k) => W.mat(k), { lod: 'low' });
  const head = rig.J.head;
  head.parent.remove(head);
  const grp = new THREE.Group();
  grp.add(head);
  head.position.set(0, 0, 0);
  head.rotation.set((R() - 0.5) * 0.6, R() * 6.28, (R() - 0.5) * 0.6);
  const capg = new THREE.CylinderGeometry(0.05, 0.05, 0.03, 6);
  const cap = new THREE.Mesh(prep(capg), W.mat('flesh'));
  cap.userData.key = 'flesh';
  cap.position.y = -0.01;
  grp.add(cap);
  grp.position.set(x, y + h - 0.12, z);
  W.bakeObject(grp);
  W.circle(x, z, 0.12, y - 0.5, y + h);
}

// forca com três enforcados que balançam
export function gallows(W, x, z, ry, R, swingers) {
  const y = W.groundAt(x, z);
  const F = new Frame(x, y, z, ry);
  const top = 1.7;
  F.box(W, 'wood', 0, top - 0.1, 0, 7, 0.2, 3, { scale: 0.66 });
  W.floorBox(x, z, 3.5, 1.5, ry, y + top);
  W.obb(x, z, 3.5, 1.5, ry, y - 1, y + top - 0.02);
  for (const sx of [-3.3, 3.3]) for (const sz of [-1.3, 1.3]) F.box(W, 'wood', sx, top / 2 - 0.3, sz, 0.25, top + 0.4, 0.25, { scale: 0.66 });
  F.box(W, 'wood', 0, top / 2, 1.3, 6.6, 0.15, 0.1, { rz: 0.32, scale: 0.66 });
  for (const sx of [-3, 3]) F.box(W, 'wood', sx, top + 2.2, 0.4, 0.3, 4.4, 0.3, { scale: 0.66, collide: true });
  F.box(W, 'wood', 0, top + 4.2, 0.4, 6.8, 0.32, 0.32, { scale: 0.66 });
  for (const sx of [-1, 1]) F.box(W, 'wood', sx * 2.45, top + 3.6, 0.4, 0.16, 1.4, 0.16, { rz: sx * 0.78, scale: 0.66 });
  // escada na frente (-z local)
  const n = 5;
  for (let i = 0; i < n; i++) {
    const h = top - (i + 1) * (top / (n + 0.4));
    F.box(W, 'wood', 0, h / 2 + 0.05, -1.5 - (i + 0.5) * 0.55, 1.6, h + 0.1, 0.55, { scale: 0.66 });
  }
  const [rx, rz] = F.pt(0, -1.5 - n * 0.55 / 2);
  W.ramp(rx, rz, 0.8, n * 0.55 / 2, ry, y + top, y + 0.05);
  // enforcados
  for (let i = 0; i < 3; i++) {
    const lx = -1.9 + i * 1.9;
    const [px, pz] = F.pt(lx, 0.4);
    const holder = new THREE.Group();
    holder.position.set(px, y + top + 4.05, pz);
    W.scene.add(holder);
    const pivot = new THREE.Group();
    holder.add(pivot);
    const ropeLen = 1.55 + R() * 0.3;
    const rg = new THREE.BoxGeometry(0.035, ropeLen, 0.035);
    rg.translate(0, -ropeLen / 2, 0);
    const rope = new THREE.Mesh(prep(rg), W.mat('rope'));
    rope.userData.key = 'rope';
    pivot.add(rope);
    const kind = i === 1 ? 'flayed' : R() < 0.5 ? 'corpse' : 'husk';
    const rig = new Rig(kind, (k) => W.mat(k), { missing: i === 2 ? ['legL'] : [], lod: 'low' });
    copyPose(rig, 'hanged');
    for (const k in rig.target) { const t = rig.target[k]; t[0] += (R() - 0.5) * 0.15; }
    rig.snap();
    rig.root.updateMatrixWorld(true);
    const nk = new THREE.Vector3();
    rig.J.head.getWorldPosition(nk);
    rig.root.position.set(-nk.x, -ropeLen - nk.y - 0.05, -nk.z);
    rig.root.rotation.y = 0;
    pivot.add(rig.root);
    const merged = new THREE.Group();
    holder.add(merged);
    W.mergeInto(pivot, merged);
    holder.remove(pivot);
    merged.rotation.y = R() * 6.28;
    swingers.push({ obj: merged, ph: R() * 6.28, amp: 0.05 + R() * 0.04 });
    bloodPool(W, px, pz, 0.9, 40 + i, y + top, true);
  }
}

// jaula de ferro pendurada (com o queimado dentro)
export function cage(W, parent, r = 0.45, h = 1.3) {
  const grp = new THREE.Group();
  const add = (g, key, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(prep(g), W.mat(key));
    m.userData.key = key;
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    grp.add(m);
    return m;
  };
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    add(new THREE.BoxGeometry(0.028, h, 0.028), 'iron', Math.cos(a) * r, -h / 2, Math.sin(a) * r);
  }
  for (const yy of [0, -h, -h * 0.5]) {
    const t = new THREE.TorusGeometry(r, 0.025, 3, 7);
    add(t, 'iron', 0, yy, 0, Math.PI / 2);
  }
  add(new THREE.CylinderGeometry(r, r, 0.04, 9), 'iron', 0, -h, 0);
  for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(0.02, 0.6, 0.02), 'iron', Math.cos(i * 2.1) * r * 0.5, 0.25, Math.sin(i * 2.1) * r * 0.5, Math.sin(i * 2.1) * 0.6, 0, -Math.cos(i * 2.1) * 0.6);
  const rig = new Rig('skel', (k) => W.mat(k), { tint: [0.3, 0.24, 0.2], lod: 'low' });
  copyPose(rig, 'deadCurl');
  rig.target.spine[0] = 0.5; rig.target.neck[0] = 0.6;
  rig.target.thighL[0] = -1.6; rig.target.thighR[0] = -1.4; rig.target.shinL[0] = 2.2; rig.target.shinR[0] = 2.1;
  rig.snap();
  rig.root.position.set(0, -h - 0.3, -0.05);
  rig.J.hips.position.y = 0.38;
  grp.add(rig.root);
  parent.add(grp);
  return grp;
}

export function brazier(W, x, z, flames) {
  const y = W.groundAt(x, z);
  const pts = [V(0.05, 0, 0), V(0.42, 0.05, 0), V(0.5, 0.3, 0), V(0.46, 0.32, 0)].map((p) => new THREE.Vector2(p.x, p.y));
  const g = new THREE.LatheGeometry(pts, 8);
  W.add('iron', g, new THREE.Matrix4().compose(V(x, y + 1.0, z), Q(0, 0, 0), ONE), { uv: 'box', scale: 1 });
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094;
    const lg = new THREE.BoxGeometry(0.05, 1.2, 0.05);
    W.add('iron', lg, new THREE.Matrix4().compose(V(x + Math.cos(a) * 0.3, y + 0.55, z + Math.sin(a) * 0.3), Q(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25), ONE), { uv: 'box', scale: 1 });
  }
  const eg = new THREE.CircleGeometry(0.42, 8);
  eg.rotateX(-Math.PI / 2);
  W.add('ember', eg, new THREE.Matrix4().compose(V(x, y + 1.25, z), Q(0, 0, 0), ONE), { uv: 'box', scale: 1.5 });
  flame(W, x, y + 1.2, z, 0.8, 1.2, flames);
  flame(W, x + 0.1, y + 1.2, z - 0.1, 0.5, 0.8, flames);
  W.circle(x, z, 0.5, y, y + 1.5);
  return W.light(x, y + 1.7, z, 1.0, 0.5, 0.18, 11, 0.35);
}

export function pew(W, x, z, ry, R, broken = false) {
  const y = W.groundAt(x, z, 2);
  const F = new Frame(x, y, z, ry);
  const tilt = broken ? (R() - 0.5) * 0.5 : 0;
  F.box(W, 'wood', 0, 0.45, 0, 2.3, 0.07, 0.42, { rz: tilt, scale: 0.7 });
  F.box(W, 'wood', 0, 0.78, -0.2, 2.3, 0.5, 0.06, { rz: tilt * 0.7, rx: broken ? 0.4 : 0.08, scale: 0.7 });
  W.obb(x, z, 1.2, 0.3, ry, y, y + 1.0);
}

export function statue(W, x, z, ry, o = {}) {
  const y = W.groundAt(x, z);
  const grp = new THREE.Group();
  const add = (g, key, px, py, pz, rx = 0, rry = 0, rz = 0) => {
    const m = new THREE.Mesh(prep(g), W.mat(key));
    m.userData.key = key;
    m.position.set(px, py, pz);
    m.rotation.set(rx, rry, rz);
    grp.add(m);
  };
  const robe = new THREE.CylinderGeometry(0.3, 0.55, 2.0, 8, 4);
  const p = robe.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const k = 1 + Math.sin(a * 5) * 0.06 * (1 - (p.getY(i) + 1) / 2);
    p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
  }
  robe.computeVertexNormals();
  add(robe, 'marble', 0, 1.0, 0);
  add(new THREE.BoxGeometry(0.75, 0.3, 0.38), 'marble', 0, 2.0, 0);
  for (const s of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.08, 0.1, 0.62, 6), 'marble', s * 0.28, 1.72, 0.18, -1.0, 0, s * 0.5);
  }
  add(new THREE.BoxGeometry(0.16, 0.22, 0.14), 'marble', 0, 1.55, 0.42, 0.3);
  add(rockGeo(0.11, 5, 0, 0.8), 'marble', 0, 2.2, 0);
  if (o.lying) {
    grp.position.set(x, y + 0.45, z);
    grp.rotation.set(Math.PI / 2 - 0.1, ry, 0.2, 'YXZ');
    add(new THREE.BoxGeometry(1.0, 0.4, 0.6), 'marble', 0, -0.2, 0.3);
  } else {
    const ped = new THREE.BoxGeometry(1.3, 1.2, 1.3);
    add(ped, 'marble', 0, -0.6, 0);
    add(new THREE.BoxGeometry(1.5, 0.2, 1.5), 'marble', 0, -0.05, 0);
    grp.position.set(x, y + 1.2, z);
    grp.rotation.y = ry;
    W.circle(x, z, 0.85, y - 0.5, y + 3.5);
  }
  W.bakeObject(grp);
}

export function cart(W, x, z, ry, R) {
  const y = W.groundAt(x, z);
  const F = new Frame(x, y, z, ry);
  F.box(W, 'wood', 0, 0.78, 0, 2.6, 0.12, 1.4, { rz: 0.16, scale: 0.7 });
  for (const sz of [-0.68, 0.68]) F.box(W, 'wood', 0, 1.0, sz, 2.6, 0.35, 0.06, { rz: 0.16, scale: 0.7 });
  F.box(W, 'wood', -1.3 + 0.05, 1.0, 0, 0.06, 0.35, 1.4, { rz: 0.16, scale: 0.7 });
  const wg = () => { const g = new THREE.CylinderGeometry(0.55, 0.55, 0.1, 10); g.rotateX(Math.PI / 2); return g; };
  F.geo(W, 'wood', wg(), 0.3, 0.55, 0.8, 0, 0, 0, { scale: 0.9 });
  F.geo(W, 'wood', wg(), 0.3, 0.3, -0.85, 0.2, 0, 1.3, { scale: 0.9 });
  F.box(W, 'wood', 2.3, 0.35, 0.35, 1.8, 0.08, 0.08, { rz: 0.3, scale: 0.7 });
  F.box(W, 'wood', 2.3, 0.35, -0.35, 1.8, 0.08, 0.08, { rz: 0.3, scale: 0.7 });
  W.obb(x, z, 1.4, 0.8, ry, y, y + 1.3);
  for (let i = 0; i < 3; i++) {
    const [bx, bz] = F.pt(-0.6 + i * 0.7, (R() - 0.5) * 0.4);
    lying(W, R() < 0.5 ? 'corpse' : 'flayed', bx, bz, ry + 1.57 + (R() - 0.5), R, { y: y + 0.85 + i * 0.06, pose: R() < 0.5 ? 'deadBack' : 'deadFront', missing: R() < 0.4 ? ['head'] : [] });
  }
}

export function fence(W, x0, z0, x1, z1, seed) {
  const R = rng(seed);
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 2);
  const ry = Math.atan2(-(z1 - z0), x1 - x0);
  for (let i = 0; i < n; i++) {
    if (R() < 0.18) continue;
    const t = (i + 0.5) / n;
    const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
    const y = W.H(x, z);
    const fallen = R() < 0.15;
    const g = new THREE.PlaneGeometry(2, 1.4);
    const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * 2);
    const m = new THREE.Matrix4().compose(V(x, y + (fallen ? 0.08 : 0.62), z), Q(fallen ? -1.45 : (R() - 0.5) * 0.12, ry, (R() - 0.5) * 0.08), ONE);
    W.add('fence', g, m, { uv: 'keep' });
    if (!fallen) W.obb(x, z, 1, 0.06, ry, y - 0.5, y + 1.4);
  }
}

export function bell(W, x, z) {
  const y = W.groundAt(x, z);
  const pts = [[0.04, 1.25], [0.3, 1.22], [0.42, 1.05], [0.46, 0.7], [0.52, 0.35], [0.66, 0.08], [0.72, 0.0], [0.6, 0.02]].map(([a, b]) => new THREE.Vector2(a, b));
  const g = new THREE.LatheGeometry(pts, 10);
  W.add('iron', g, new THREE.Matrix4().compose(V(x, y + 0.62, z), Q(0.2, 0.7, 1.35), ONE), { uv: 'box', scale: 0.8, color: [1.25, 1.02, 0.72] });
  W.circle(x, z, 0.75, y - 0.5, y + 1.2);
}

// cordilheira distante e o castelo que se vê do outro lado do abismo
export function distant(W) {
  const R = rng(9001);
  const b = W.batch('mountain');
  const N = 40;
  let prev = null;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const r = 175 + R() * 30;
    const hgt = 20 + R() * 45 + (Math.cos(a) > 0.3 ? 15 : 0);
    const top = V(Math.cos(a) * r, hgt, Math.sin(a) * r);
    const bot = V(Math.cos(a) * r * 0.97, -80, Math.sin(a) * r * 0.97);
    if (prev) {
      for (const v of [prev.top, bot, prev.bot, prev.top, top, bot]) {
        b.pos.push(v.x, v.y, v.z);
        const n = V(-v.x, 0, -v.z).normalize();
        b.nor.push(n.x, 0.3, n.z);
        b.uv.push((Math.atan2(v.z, v.x) * r) / 40, v.y / 20);
        b.col.push(1, 1, 1);
      }
    }
    prev = { top, bot };
  }
  // castelo em ruínas sobre um rochedo, a leste
  const cx = 150, cz = -25;
  W.add('far', rockGeo(22, 77, 0, 1.9), new THREE.Matrix4().compose(V(cx, -40, cz), Q(0, 0.5, 0), V(1.25, 1.0, 1.15)), { uv: 'box', scale: 0.1 });
  const towers = [[0, 0, 4, 38], [-9, 6, 3, 28], [8, -7, 3, 32], [-4, -10, 2.5, 46], [12, 6, 2.5, 24]];
  for (const [tx, tz, tr, th] of towers) {
    const g = new THREE.CylinderGeometry(tr, tr * 1.1, th, 6);
    W.add('far', g, new THREE.Matrix4().compose(V(cx + tx, -2 + th / 2, cz + tz), Q(0, 0, 0), ONE), { uv: 'box', scale: 0.2 });
    const roof = new THREE.ConeGeometry(tr * 1.3, th * 0.35, 6);
    W.add('far', roof, new THREE.Matrix4().compose(V(cx + tx, -2 + th + th * 0.17, cz + tz), Q(0, 0, R() * 0.2), ONE), { uv: 'box', scale: 0.2 });
  }
  W.add('far', new THREE.BoxGeometry(24, 16, 14), new THREE.Matrix4().compose(V(cx, 6, cz), Q(0, 0.4, 0), ONE), { uv: 'box', scale: 0.15 });
}

export function skyDome(W) {
  const g = new THREE.SphereGeometry(300, 12, 8);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 3);
  const sun = V(0.75, 0.12, -0.3).normalize();
  const geo = prep(g);
  const c = geo.attributes.color;
  // céu mais escuro no alto, um clarão de sol escondido atrás das nuvens a leste
  for (let i = 0; i < c.count; i++) {
    const d = V(geo.attributes.position.getX(i), geo.attributes.position.getY(i), geo.attributes.position.getZ(i)).normalize();
    const glow = Math.pow(Math.max(0, d.dot(sun)), 6) * 1.1;
    const k = 0.74 + Math.max(0, 0.3 - d.y) * 0.8;
    c.setXYZ(i, k + glow * 0.9, k + glow * 0.72, k + glow * 0.55);
  }
  const m = new THREE.Mesh(geo, W.mat('sky'));
  m.frustumCulled = false;
  m.layers.set(3);
  m.renderOrder = -10;
  W.scene.add(m);
  return m;
}
