// level.js — o primeiro lugar: o Ossuário de São Veyl, num platô à beira de um abismo.
//
//   oeste: o Poço de Cal (onde o jogador acorda, no meio dos corpos)
//   centro: o pátio com a Fogueira da Vigília sob uma jaula com um queimado
//   norte: a capela em ruínas (altar com o esfolado)
//   leste: o parapeito quebrado e o abismo (castelo distante do outro lado)
//   sul, 5 m abaixo: as Covas Afundadas (esqueletos) e o Campo da Forca (o Carcereiro)
import * as THREE from 'three';
import { World } from './world.js';
import { hash2, rng } from './textures.js';
import { rockGeo, prep } from './geo.js';
import { Rig, copyPose } from './humanoid.js';
import * as M from './models.js';

const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

function vn(x, z, s) {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash2(xi, zi, s), b = hash2(xi + 1, zi, s), c = hash2(xi, zi + 1, s), d = hash2(xi + 1, zi + 1, s);
  return lerp(lerp(a, b, sx), lerp(c, d, sx), sz);
}
function fbmW(x, z, s) { return vn(x, z, s) * 0.55 + vn(x * 2.1, z * 2.1, s + 5) * 0.3 + vn(x * 4.3, z * 4.3, s + 9) * 0.15; }
function rectMask(x, z, x0, x1, z0, z1, fall) {
  const dx = Math.max(x0 - x, 0, x - x1), dz = Math.max(z0 - z, 0, z - z1);
  return 1 - sstep(0, fall, Math.hypot(dx, dz));
}
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}

export const PIT = { x: -28, z: -3 };
export const VIGIL = { x: 0, z: 0 };

export function cliffX(z) { return (z < 12.5 ? 17.6 : 18.6) + (vn(z * 0.2, 0.5, 7) - 0.5) * 2.4; }
export function abyss(x, z) { return x > cliffX(z); }

export function H(x, z) {
  let h = z < 12 ? 0 : z < 13.5 ? -5 * sstep(12, 13.5, z) : -5;
  const n = fbmW(x * 0.13, z * 0.13, 3);
  if (z >= 13.5) {
    let amp = 1.1;
    amp *= sstep(2.5, 6, Math.hypot(x, z - 21.5));
    amp *= sstep(4.5, 8, Math.hypot((x + 24) * 0.75, z - 31));
    amp *= sstep(4, 7.5, Math.hypot(x - 4, z - 48.5));
    h += (n - 0.5) * amp;
  } else {
    const flat = Math.max(rectMask(x, z, -16.5, 15, -14, 12, 3), rectMask(x, z, -7.5, 7.5, -34, -13, 2));
    h += (n - 0.5) * lerp(0.6, 0.1, flat);
  }
  const dp = Math.hypot(x - PIT.x, z - PIT.z);
  if (dp < 8.5) h -= 3.2 * sstep(8.5, 3, dp);
  const out = Math.max(-36 - x, -36.5 - z, z - 50.5, 0);
  if (out > 0) h += out * 0.8 + out * out * 0.1 + (n - 0.5) * out * 0.9;
  return h;
}

function terrainKey(x, z, slope) {
  if (Math.hypot(x - PIT.x, z - PIT.z) < 8.2) return 'T_lime';
  if (slope > 0.85) return 'T_rock';
  const n = fbmW(x * 0.21, z * 0.21, 11);
  const out = Math.max(-36 - x, -36.5 - z, z - 50.5, 0);
  if (out > 0.5) return slope > 0.5 ? 'T_rock' : 'T_grass';
  if (z < 12.2) {
    if (x > -16 && x < 14.6 && z > -13.6 && z < 11.8) return n < 0.33 ? 'T_dirt' : 'T_cobble';
    if (x > -7 && x < 7 && z < -13 && z > -33) return 'T_flag';
    return n > 0.52 ? 'T_grass' : 'T_dirt';
  }
  if (segDist(x, z, 0, 21, 4, 45) < 1.4 + n || segDist(x, z, 0, 21, -21, 28) < 1.4 + n) return 'T_mud';
  return n > 0.58 ? 'T_dirt' : 'T_grass';
}
const TSCALE = { T_cobble: 0.5, T_flag: 0.5, T_dirt: 0.33, T_mud: 0.33, T_grass: 0.4, T_lime: 0.33, T_rock: 0.25 };

function buildTerrain(W) {
  const S = 2.5;
  const nrm = (x, z) => {
    const e = 0.75;
    const v = new THREE.Vector3(H(x - e, z) - H(x + e, z), 2 * e, H(x, z - e) - H(x, z + e));
    return v.normalize();
  };
  for (let z = -62; z < 72; z += S) {
    for (let x = -60; x < 28; x += S) {
      const raw = [[x, z], [x + S, z], [x + S, z + S], [x, z + S]];
      if (raw.every(([px, pz]) => px >= cliffX(pz))) continue;
      const cs = raw.map(([px, pz]) => [Math.min(px, cliffX(pz)), pz]);
      const P = cs.map(([px, pz]) => ({ x: px, z: pz, y: H(px, pz), n: nrm(px, pz) }));
      const ys = P.map((p) => p.y);
      const slope = (Math.max(...ys) - Math.min(...ys)) / S;
      const key = terrainKey(x + S / 2, z + S / 2, slope);
      const b = W.batch(key);
      const sc = TSCALE[key];
      for (const i of [0, 2, 1, 0, 3, 2]) {
        const p = P[i];
        b.pos.push(p.x, p.y, p.z);
        b.nor.push(p.n.x, p.n.y, p.n.z);
        b.uv.push(p.x * sc, p.z * sc);
        const k = 0.78 + (fbmW(p.x * 0.4, p.z * 0.4, 21) - 0.5) * 0.45;
        b.col.push(k, k, k * 0.97);
      }
    }
  }
  // paredão do abismo
  const b = W.batch('rockCliff');
  const col = (zz) => {
    const cx = cliffX(zz), top = H(cx, zz);
    const pts = [];
    for (let k = 0; k <= 7; k++) pts.push([cx + k * 0.45 + (k ? (vn(zz * 0.35, k, 5) - 0.5) * 2.2 : 0), top - k * 7 - (k ? vn(zz * 0.2, k, 6) * 3 : 0), zz]);
    return pts;
  };
  for (let z = -42; z < 56; z += S) {
    const a = col(z), c = col(z + S);
    for (let k = 0; k < 7; k++) {
      for (const v of [a[k], c[k], c[k + 1], a[k], c[k + 1], a[k + 1]]) {
        b.pos.push(v[0], v[1], v[2]);
        b.nor.push(0.85, 0.2, 0.0);
        b.uv.push(v[2] * 0.25, v[1] * 0.25);
        const sh = 0.95 - k * 0.09;
        b.col.push(sh, sh, sh);
      }
    }
  }
}

export function buildLevel(scene, T) {
  const W = new World(scene, T, H, abyss);
  const R = rng(1234);
  const flames = [];
  const swingers = [];
  const L = { W, flames, swingers, interact: [], items: [], spawns: [], zones: [], crows: [], ambient: [] };

  buildTerrain(W);

  // ---------- muro de arrimo e escada para o campo baixo ----------
  const cx12 = cliffX(12.75) + 0.6;
  // muro de arrimo: a cinta de cima (vista do platô) e a face sul (vista das covas), sem nada escondido
  for (const [xa, xb, sd] of [[-40, -2.3, 5], [2.3, cx12, 6]]) {
    M.wallRun(W, 'stoneMoss', xa, 12.75, xb, 12.75, { h: 0.7, t: 1.5, y0: -0.4, broken: 0.05, seed: sd, chunk: 1.6 });
    const len = xb - xa;
    const face = new THREE.PlaneGeometry(len, 5.6, Math.ceil(len / 1.6), 4);
    W.add('stoneMoss', face, new THREE.Matrix4().makeTranslation((xa + xb) / 2, -3.0, 13.5), { uv: 'box', scale: 0.5 });
    W.obb((xa + xb) / 2, 12.75, len / 2, 0.75, 0, -6, 0.7);
  }
  // limites invisíveis onde o terreno vira morro
  W.obb(-37.6, 6, 0.5, 48, 0, -20, 40);
  W.obb(-11, -38.4, 30, 0.5, 0, -20, 40);
  W.obb(-11, 51.4, 32, 0.5, 0, -20, 40);
  for (let x = -34; x < 16; x += 6.5) if (Math.abs(x) > 4) W.box('stoneMoss', x, -2.6, 13.9, 1.1, 5.4, 0.9, { scale: 0.5, collide: true });
  M.stairs(W, 'stone', 0, 12.0, 0, { width: 4, steps: 10, rise: 0.5, run: 0.9, y: 0 });
  // muretas da escada: um bloco só por lado, com o topo em rampa
  for (const sx of [-2.25, 2.25]) {
    const g = new THREE.BoxGeometry(0.5, 1, 9.2, 1, 1, 3);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = (p.getZ(i) + 4.6) / 9.2;
      p.setY(i, p.getY(i) > 0 ? 0.9 - 5 * t : -5.7);
    }
    g.computeVertexNormals();
    W.add('stone', g, new THREE.Matrix4().makeTranslation(sx, 0, 16.55), { uv: 'box', scale: 0.5, skip: (f) => f.y < -0.9 });
    W.obb(sx, 16.5, 0.25, 4.6, 0, -6, 1.2);
  }

  // ---------- a Fogueira da Vigília ----------
  {
    const y = H(0, 0);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const px = Math.cos(a) * 1.05, pz = Math.sin(a) * 1.05;
      W.add('rock', rockGeo(0.24 + R() * 0.08, 50 + i, -1, 0.55), new THREE.Matrix4().compose(new THREE.Vector3(px, y + 0.06, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(R(), R() * 6, R())), new THREE.Vector3(1, 1, 1)), { uv: 'box', scale: 0.8 });
    }
    // crânios entre as pedras
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      skullAt(W, Math.cos(a) * 1.3, y + 0.08, Math.sin(a) * 1.3, a + Math.PI, R);
    }
    const eg = new THREE.CircleGeometry(0.95, 10);
    eg.rotateX(-Math.PI / 2);
    W.add('ember', eg, new THREE.Matrix4().makeTranslation(0, y + 0.07, 0), { uv: 'box', scale: 0.9 });
    // lenha e ossos queimando
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + 0.2;
      const g = new THREE.CylinderGeometry(0.07, 0.09, 1.3, 5);
      W.add('wood', g, new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * 0.2, y + 0.22, Math.sin(a) * 0.2), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.25, -a, Math.PI / 2 - 0.35, 'YXZ')), new THREE.Vector3(1, 1, 1)), { uv: 'keep', uvScale: [1, 1.5], color: [0.28, 0.22, 0.2] });
    }
    M.flame(W, 0, y + 0.1, 0, 1.1, 1.8, flames);
    M.flame(W, 0.25, y + 0.1, 0.15, 0.7, 1.2, flames);
    M.flame(W, -0.2, y + 0.1, -0.2, 0.75, 1.3, flames);
    // tripé de lanças e a jaula pendurada com o queimado
    const apex = new THREE.Vector3(0, y + 4.1, 0);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094 + 0.5;
      const foot = new THREE.Vector3(Math.cos(a) * 1.9, y - 0.2, Math.sin(a) * 1.9);
      const d = apex.clone().sub(foot);
      const len = d.length() + 0.5;
      const g = new THREE.CylinderGeometry(0.035, 0.05, len, 5);
      g.translate(0, len / 2, 0);
      W.add('iron', g, new THREE.Matrix4().compose(foot, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)), { uv: 'keep', uvScale: [1, 4] });
      const tip = new THREE.ConeGeometry(0.06, 0.3, 4);
      tip.translate(0, len + 0.15, 0);
      W.add('steel', tip, new THREE.Matrix4().compose(foot, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)), { uv: 'box', scale: 2 });
      W.circle(foot.x, foot.z, 0.12, y - 1, y + 3);
    }
    W.box('iron', 0, y + 3.65, 0, 0.04, 0.9, 0.04, { scale: 2 });
    const holder = new THREE.Group();
    holder.position.set(0, y + 3.2, 0);
    scene.add(holder);
    const cg = M.cage(W, new THREE.Group(), 0.5, 1.35);
    const merged = new THREE.Group();
    holder.add(merged);
    const tmp = new THREE.Group();
    holder.add(tmp);
    tmp.add(cg);
    W.mergeInto(tmp, merged);
    holder.remove(tmp);
    swingers.push({ obj: merged, ph: 1.3, amp: 0.025 });
    L.fireLight = W.light(0, y + 1.1, 0, 1.45, 0.68, 0.22, 15, 0.25);
    L.interact.push({ id: 'vigil', x: 0, y: y + 0.5, z: 0, r: 2.6 });
    W.circle(0, 0, 0.95, y - 1, y + 1.2);
    M.bloodPool(W, 0.6, 1.9, 1.2, 9);
  }

  // ---------- claustro a oeste (arcos) e muro do fundo ----------
  for (let i = 0; i < 5; i++) {
    const z = -8 + i * 4;
    const broken = i === 2;
    M.arch(W, 'stone', -12, z, -Math.PI / 2, { span: 3.3, pierH: 3.1, depth: 0.85, missing: broken ? [1, 2, 3, 4] : i === 4 ? ['R', 4] : [], top: !broken && i !== 4 });
  }
  M.rubble(W, 'stone', -12, 0.5, 18, 1.6, 31);
  M.wallRun(W, 'stoneMoss', -16, -12.5, -16, 11.2, { h: 5.2, t: 0.9, broken: 0.45, seed: 8, openings: [{ a: 6.9, b: 10.1, lo: 0, hi: 3.4, arch: true }] });
  for (let z = -11; z < 11; z += 2.2) {
    if (R() < 0.3) continue;
    if (R() < 0.18) W.box('wood', -14, 2.2, z, 0.28, 0.28, 4.6, { rx: 0.15, ry: Math.PI / 2, rz: 0.85, scale: 0.7 });
    else W.box('wood', -14, 4.55, z, 4.4, 0.26, 0.26, { scale: 0.7 });
  }
  W.light(-14.8, 1.1, 8.5, 0.75, 0.45, 0.2, 6, 0.4);
  M.candle(W, -15.2, H(-15.2, 8.5), 8.5, 0.25, flames);
  M.candle(W, -15.1, H(-15.1, 8.9), 8.9, 0.16, flames);

  // muros baixos do norte do pátio e parapeito do abismo
  M.wallRun(W, 'stone', -16, -12.6, -6.6, -13.7, { h: 2.6, t: 0.7, broken: 0.7, seed: 9 });
  M.wallRun(W, 'stone', 6.6, -13.7, 10.4, -13.7, { h: 2.4, t: 0.7, broken: 0.6, seed: 10 });
  M.wallRun(W, 'stoneMoss', 14.8, -12.5, 14.8, 11.6, { h: 1.15, t: 0.6, broken: 0.65, seed: 11, chunk: 1.0 });
  for (let i = 0; i < 4; i++) {
    const z = -9 + i * 6.5, x = 16.2 + R() * 0.6;
    if (abyss(x, z)) continue;
    M.gravestone(W, x, z, Math.PI / 2 + (R() - 0.5) * 0.4, 1, 900 + i);
  }

  // pilares quebrados, estátuas, entulho do pátio
  M.pillar(W, 'marble', -5, 9.4, { h: 2.2, broken: true, seed: 1 });
  M.pillar(W, 'marble', 5.5, -10.2, { h: 3.4, broken: true, seed: 2 });
  M.pillar(W, 'marble', 9.6, 3.6, { h: 1.3, broken: true, seed: 3 });
  M.pillar(W, 'marble', -8.5, -3.8, { h: 4.4, seed: 4 });
  M.statue(W, -7, -9.2, 0.2);
  M.statue(W, 7.8, 7.6, 2.4, { lying: true });
  M.rubble(W, 'stone', 7.4, 8.6, 10, 1.4, 41);
  M.rubble(W, 'stone', 5.4, -9.0, 8, 1.2, 42);
  M.rubble(W, 'stone', 12.2, 9.2, 8, 1.6, 43);

  // ---------- torre do sino (NE) ----------
  {
    const tx = 12.5, tz = -16.2, s = 2.1;
    M.wallRun(W, 'stoneDark', tx - s, tz + s, tx + s, tz + s, { h: 9, t: 0.6, broken: 0.35, seed: 12, openings: [{ a: 1.5, b: 2.7, lo: 0, hi: 2.6, arch: true }, { a: 1.6, b: 2.6, lo: 5.5, hi: 7, arch: true }] });
    M.wallRun(W, 'stoneDark', tx + s, tz + s, tx + s, tz - s, { h: 11, t: 0.6, broken: 0.3, seed: 13, openings: [{ a: 1.6, b: 2.6, lo: 6, hi: 8, arch: true }] });
    M.wallRun(W, 'stoneDark', tx + s, tz - s, tx - s, tz - s, { h: 10, t: 0.6, broken: 0.4, seed: 14 });
    M.wallRun(W, 'stoneDark', tx - s, tz - s, tx - s, tz + s, { h: 8, t: 0.6, broken: 0.5, seed: 15, openings: [{ a: 1.6, b: 2.6, lo: 4.5, hi: 6, arch: true }] });
    W.box('wood', tx, 6.0, tz, 4.0, 0.2, 1.1, { rz: 0.18, scale: 0.7 });
    W.box('wood', tx - 0.5, 1.8, tz + 0.4, 0.25, 0.25, 4.3, { rx: 0.9, ry: 0.4, scale: 0.7 });
    M.rubble(W, 'stoneDark', tx, tz, 10, 1.2, 51);
    M.bell(W, 10.1, -10.6);
    M.rubble(W, 'stoneDark', 10.6, -11.6, 6, 1.0, 52);
    L.interact.push({ id: 'bell', x: 10.1, y: 0.6, z: -10.6, r: 1.9 });
    L.items.push({ id: 'shard', x: tx + 0.9, y: H(tx + 0.9, tz - 0.8) + 0.25, z: tz - 0.8, label: 'Marrow Shard', marrow: 400 });
    M.lying(W, 'corpse', tx + 0.9, tz - 0.6, 2.2, R, { pose: 'deadCurl' });
  }

  // ---------- capela ----------
  {
    const fy = 0.45;
    M.wallRun(W, 'stone', -6.6, -14, 6.6, -14, { h: 8.6, t: 1.0, broken: 0.3, seed: 20, chunk: 1.2, openings: [{ a: 4.8, b: 8.4, lo: 0, hi: 4.5, arch: true }, { a: 5.8, b: 7.4, lo: 5.6, hi: 7.6, arch: true }] });
    W.box('stone', -2.15, 2.4, -14.1, 0.7, 4.8, 1.25, { scale: 0.5 });
    W.box('stone', 2.15, 2.4, -14.1, 0.7, 4.8, 1.25, { scale: 0.5 });
    const win = (s) => ({ a: s - 0.75, b: s + 0.75, lo: 2.3, hi: 5.0, arch: true });
    M.wallRun(W, 'stone', -6.1, -14, -6.1, -32.5, { h: 7, t: 0.9, broken: 0.28, seed: 21, chunk: 1.2, openings: [win(4), win(9.2), win(14.4)] });
    M.wallRun(W, 'stone', 6.1, -32.5, 6.1, -14, { h: 7, t: 0.9, broken: 0.62, seed: 22, chunk: 1.2, openings: [win(4.1), win(9.3), win(14.5)] });
    M.wallRun(W, 'stoneDark', 6.6, -32.5, -6.6, -32.5, { h: 9.2, t: 1.0, broken: 0.15, seed: 23, chunk: 1.2, openings: [{ a: 5.95, b: 7.25, lo: 3.4, hi: 7.6, arch: true }] });
    for (const z of [-16.4, -21.2, -26.4, -31.4]) for (const sx of [-6.85, 6.85]) W.box('stone', sx, 2.6, z, 0.8, 5.8, 1.0, { scale: 0.5 });
    W.box('flag', 0, 0.2, -23.25, 12.2, 0.5, 18.5, { floor: true, scale: 0.5 });
    W.box('stone', 0, -0.025, -12.95, 3.8, 0.35, 0.7, { floor: true });
    W.box('stone', 0, 0.05, -13.6, 3.8, 0.5, 0.6, { floor: true });
    // vigas do telhado caído
    for (const z of [-16.6, -20.6, -24.6, -28.6]) if (z !== -20.6) W.box('wood', 0, 6.7, z, 12.8, 0.36, 0.36, { scale: 0.66 });
    W.box('wood', -1.2, 3.4, -20.8, 0.36, 0.36, 8.6, { rx: 0.82, ry: 0.35, scale: 0.66 });
    W.box('wood', 3.4, 1.0, -24.0, 0.3, 0.3, 4.2, { rx: 0.2, ry: 1.2, scale: 0.66 });
    for (const sx of [-1, 1]) W.box('wood', sx * 3.05, 8.15, -30.2, 7.0, 0.18, 4.8, { rz: -sx * 0.45, scale: 0.66 });
    M.rubble(W, 'stone', 7.8, -22.5, 16, 2.2, 61);
    M.rubble(W, 'stone', 3.5, -21, 7, 1.4, 62, fy);
    // bancos
    for (let r = 0; r < 6; r++) {
      for (const sx of [-2.6, 2.6]) {
        if (R() < 0.18) continue;
        const broken = R() < 0.35;
        M.pew(W, sx + (R() - 0.5) * 0.3, -17 - r * 1.65, Math.PI + (broken ? (R() - 0.5) * 0.7 : (R() - 0.5) * 0.06), R, broken);
      }
    }
    // altar e o esfolado
    W.box('marble', 0, fy + 0.5, -30.1, 2.4, 1.0, 1.1, { scale: 0.8, collide: true });
    W.box('marble', 0, fy + 1.06, -30.1, 2.65, 0.12, 1.3, { scale: 0.8 });
    W.box('marble', 0, fy + 0.08, -30.1, 3.4, 0.16, 2.0, { scale: 0.8, floor: true });
    M.lying(W, 'flayed', 0, -30.1, Math.PI / 2, R, { y: fy + 1.12, pose: 'deadBack' });
    for (let i = 0; i < 5; i++) {
      const g = new THREE.TorusGeometry(0.07, 0.035, 4, 6, Math.PI);
      W.add('flesh', g, new THREE.Matrix4().compose(new THREE.Vector3(-0.2 + i * 0.12, fy + 1.0 - i * 0.18, -29.42 + (i % 2) * 0.04), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.3 * i, Math.PI / 2 * (i % 2))), new THREE.Vector3(1, 1, 1)), { uv: 'box', scale: 3 });
    }
    for (let i = 0; i < 4; i++) W.add('flesh', rockGeo(0.12, 70 + i, -1, 0.5), new THREE.Matrix4().makeTranslation(-0.3 + i * 0.2, fy + 0.03, -28.9 + R() * 0.3), { uv: 'box', scale: 3 });
    M.bloodPool(W, 0, -29.0, 2.4, 71, fy);
    M.bloodPool(W, 0.4, -30.1, 1.6, 72, fy + 1.13, true);
    for (let i = 0; i < 6; i++) M.candle(W, -1.1 + i * 0.44, fy + 1.12, -30.55 + (i % 2) * 0.15, 0.1 + R() * 0.22, flames);
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + (i / 6) * Math.PI;
      M.candle(W, Math.cos(a) * 2.2, fy + 0.16, -29.9 - Math.sin(a) * 1.4, 0.15 + R() * 0.3, flames);
    }
    W.light(0, fy + 1.9, -30.0, 0.95, 0.58, 0.28, 9, 0.18);
    // correntes com ganchos e carne
    for (const [cx, cz, len] of [[-2.4, -18.4, 3.2], [2.2, -22.6, 2.4], [-1.4, -26.2, 2.8], [3.1, -27.4, 3.6]]) {
      W.box('iron', cx, 6.6 - len / 2, cz, 0.03, len, 0.03, { scale: 2 });
      W.add('flesh', rockGeo(0.16, 80 + len * 10, -1, 1.6), new THREE.Matrix4().makeTranslation(cx, 6.5 - len - 0.2, cz), { uv: 'box', scale: 2.5 });
    }
    M.body(W, 'corpse', 'sitWall', -5.3, fy, -25.8, Math.PI / 2, { R, missing: ['foreArmL'] });
    M.bloodPool(W, -4.8, -25.8, 1.3, 73, fy);
    L.items.push({ id: 'draught', x: -4.75, y: fy + 0.35, z: -25.6, label: 'Tallow Draught', draught: 1 });
    L.zones.push({ name: 'CHAPEL OF SAINT VEYL', test: (x, z) => x > -6 && x < 6 && z < -14.5 && z > -32.5 });
  }

  // ---------- pátio da capela (oeste): árvore com enforcado, covas velhas ----------
  {
    const hooks = M.deadTree(W, -11.4, -20.5, { h: 9.5, seed: 91, depth: 3 });
    const hk = hooks.find((h) => h.p.y > 4.5 && h.p.y < 7.5) || hooks[0];
    if (hk) hangFrom(W, hk.p, R, swingers, 'husk');
    for (let i = 0; i < 6; i++) M.gravestone(W, -14.5 + (i % 3) * 2.4 + R() * 0.5, -27 - Math.floor(i / 3) * 2.8, R() * 0.4 - 0.2, i % 3 === 1 ? 1 : 0, 300 + i);
    M.rubble(W, 'stoneMoss', -9.5, -15, 6, 1.5, 92);
  }

  // ---------- Poço de Cal (oeste), onde se acorda ----------
  {
    for (let i = 0; i < 9; i++) {
      const a = R() * 6.28, d = 0.6 + R() * 3.4;
      const x = PIT.x - 0.6 + Math.cos(a) * d, z = PIT.z + Math.sin(a) * d;
      const k = R();
      M.lying(W, k < 0.55 ? 'corpse' : k < 0.8 ? 'husk' : 'flayed', x, z, R() * 6.28, R, { lift: Math.max(0, 3.4 - d) * 0.1, tint: [1.25, 1.25, 1.2], missing: R() < 0.35 ? [['head', 'armL', 'armR', 'legL'][Math.floor(R() * 4)]] : [] });
    }
    for (let i = 0; i < 10; i++) {
      const a = R() * 6.28, d = 1 + R() * 4.5;
      skullAt(W, PIT.x + Math.cos(a) * d, null, PIT.z + Math.sin(a) * d, R() * 6, R, 'bone');
    }
    // guincho de madeira que despejava os corpos
    const hx = PIT.x + 5.4, hz = PIT.z - 4.6, hy = H(hx, hz);
    W.box('wood', hx, hy + 2.5, hz, 0.3, 5.4, 0.3, { scale: 0.66, collide: true });
    W.box('wood', hx - 2.0, hy + 5.0, hz + 1.6, 0.24, 0.24, 5.4, { ry: 0.9, scale: 0.66 });
    W.box('rope', hx - 3.9, hy + 3.6, hz + 3.0, 0.03, 2.8, 0.03, { scale: 2 });
    W.box('iron', hx - 3.9, hy + 2.1, hz + 3.0, 0.12, 0.2, 0.04, { scale: 2 });
    M.stake(W, PIT.x + 6.5, PIT.z + 5.2, R, true, 'corpse');
    M.stake(W, PIT.x - 6.2, PIT.z - 4.4, R, true, 'flayed');
    W.light(PIT.x + 6.0, H(PIT.x + 6, PIT.z - 3) + 1.9, PIT.z - 3.0, 0.7, 0.42, 0.2, 9, 0.5);
    const ty = H(PIT.x + 6, PIT.z - 3);
    W.box('wood', PIT.x + 6.0, ty + 0.8, PIT.z - 3.0, 0.08, 1.8, 0.08, { scale: 1 });
    M.flame(W, PIT.x + 6.0, ty + 1.7, PIT.z - 3.0, 0.3, 0.55, flames);
    L.zones.push({ name: 'THE LIME PIT', test: (x, z) => Math.hypot(x - PIT.x, z - PIT.z) < 9 });
  }

  // ---------- cadáveres do pátio ----------
  {
    const list = [[3.6, 4.4, 0.6, 'corpse', []], [-6, 3.6, 2.1, 'corpse', ['armR']], [8.4, -3.2, 4.1, 'husk', ['head']], [-3.2, -7.4, 1.2, 'corpse', []], [10.6, -8.6, 5.0, 'flayed', []], [-13.5, -6.5, 0.4, 'corpse', ['legL']]];
    for (const [x, z, ry, k, miss] of list) {
      M.lying(W, k, x, z, ry, R, { missing: miss });
      M.bloodPool(W, x + 0.2, z + 0.1, 1.5 + R() * 0.8, Math.floor(R() * 999));
    }
    M.body(W, 'corpse', 'sitWall', -15.25, H(-15.25, -1.0), -1.0, Math.PI / 2, { R });
    M.bloodPool(W, -14.8, -1.0, 1.2, 81);
    L.zones.push({ name: 'OSSUARY OF SAINT VEYL', test: (x, z) => x > -15.5 && x < 15 && z > -13.5 && z < 12 });
  }

  // ---------- Covas Afundadas (sul, embaixo) ----------
  const openGraves = [[2.6, 28.2], [10.2, 31.6], [-3.4, 35.4], [8.4, 39.6]];
  {
    let seed = 400;
    for (let z = 24.5; z < 44; z += 3.0) {
      for (let x = -6.2; x < 15.5; x += 2.6) {
        const px = x + (R() - 0.5) * 0.9, pz = z + (R() - 0.5) * 0.8;
        if (segDist(px, pz, 0, 21, 4, 45) < 1.6) continue;
        if (openGraves.some(([gx, gz]) => Math.hypot(gx - px, gz - pz) < 1.8)) continue;
        if (R() < 0.18) continue;
        const t = R();
        M.gravestone(W, px, pz, Math.PI + (R() - 0.5) * 0.35, t < 0.55 ? 0 : t < 0.85 ? 1 : 2, seed++);
      }
    }
    for (const [gx, gz] of openGraves) {
      const y = H(gx, gz);
      const hole = new THREE.PlaneGeometry(0.9, 1.9);
      hole.rotateX(-Math.PI / 2);
      W.add('hole', hole, new THREE.Matrix4().makeTranslation(gx, y + 0.03, gz), { uv: 'box', scale: 0.5, color: [0.12, 0.1, 0.09] });
      W.add('mud', rockGeo(0.6, gx * 10, -1, 0.35), new THREE.Matrix4().compose(new THREE.Vector3(gx + 0.95, y, gz), new THREE.Quaternion(), new THREE.Vector3(0.7, 1, 1.6)), { uv: 'box', scale: 0.5 });
      M.gravestone(W, gx, gz - 1.25, Math.PI, 0, Math.floor(gx * 7 + gz));
      L.spawns.push({ type: 'skel', x: gx, z: gz, ry: Math.PI });
    }
    M.fence(W, -8.6, 22, -8.6, 47.2, 61);
    M.fence(W, -8.6, 47.6, 0.9, 47.6, 62);
    M.fence(W, 7.4, 47.6, 16, 47.6, 63);
    const h1 = M.deadTree(W, 13.2, 26.2, { h: 5.5, seed: 93, depth: 3 });
    M.deadTree(W, -5.6, 43.2, { h: 6.2, seed: 94, depth: 3 });
    M.deadTree(W, 14.4, 42.2, { h: 4.6, seed: 95, depth: 3 });
    for (const hk of h1.slice(0, 2)) L.crows.push({ x: hk.p.x, y: hk.p.y + 0.04, z: hk.p.z, perch: true });
    // a cripta
    {
      const cx = 4, cz = 49, y = H(4, 47);
      W.box('stoneDark', cx, y + 1.9, cz, 6, 4.6, 5, { collide: true, scale: 0.5 });
      for (const sx of [-1, 1]) W.box('stoneDark', cx + sx * 1.65, y + 5.0, cz, 3.7, 0.3, 5.8, { rz: -sx * 0.5, scale: 0.5 });
      W.box('stoneDark', cx, y + 4.4, cz - 2.6, 6.2, 0.4, 0.4, { scale: 0.5 });
      M.pillar(W, 'stone', cx - 2.2, cz - 3.2, { h: 3.7, r: 0.26, y });
      M.pillar(W, 'stone', cx + 2.2, cz - 3.2, { h: 3.7, r: 0.26, y, broken: true });
      W.box('stone', cx, y + 3.95, cz - 3.2, 5.2, 0.5, 0.8, { scale: 0.5 });
      W.box('iron', cx, y + 1.3, cz - 2.55, 1.7, 2.6, 0.16, { scale: 0.6 });
      W.box('stone', cx, y + 0.1, cz - 3.3, 3.4, 0.3, 1.4, { floor: true });
      W.box('iron', cx + 1.15, y + 2.55, cz - 2.75, 0.18, 0.26, 0.18, { scale: 2 });
      M.flame(W, cx + 1.15, y + 2.45, cz - 2.75, 0.14, 0.24, flames);
      W.light(cx + 1.15, y + 2.6, cz - 3.1, 0.85, 0.55, 0.28, 7, 0.25);
      L.interact.push({ id: 'crypt', x: cx, y: y + 1, z: cz - 3.0, r: 2.0 });
      M.body(W, 'skel', 'sitWall', cx - 1.6, y + 0.25, cz - 2.75, 0, { R, tint: [0.9, 0.85, 0.8] });
    }
    // lápides com inscrição
    L.interact.push({ id: 'grave1', x: 1.9, y: H(1.9, 24.0) + 0.6, z: 24.0, r: 1.6, text: ['HERE LIES BROTHER OSWIN.', 'HE KEPT THE FIRE UNTIL HE COULD NOT.'] });
    M.gravestone(W, 1.9, 24.0, Math.PI + 0.1, 0, 777);
    L.interact.push({ id: 'grave2', x: 12.6, y: H(12.6, 37.2) + 0.6, z: 37.2, r: 1.6, text: ['NO NAME. NO PRAYER.', 'NO REST.'] });
    M.gravestone(W, 12.6, 37.2, Math.PI - 0.15, 2, 778);
    L.zones.push({ name: 'THE SUNKEN GRAVES', test: (x, z) => z > 21 && x > -8.5 });
  }

  // ---------- Campo da Forca (sudoeste, embaixo) ----------
  {
    M.gallows(W, -24, 31, 0, R, swingers);
    L.braz = M.brazier(W, -19.5, 25.2, flames);
    for (const [x, z, k] of [[-15.2, 21.6, 'corpse'], [-17.6, 37.4, 'flayed'], [-30.2, 24.2, 'corpse'], [-31.4, 33.2, 'husk'], [-13.6, 33.4, 'corpse'], [-27.6, 41.4, 'flayed']]) M.stake(W, x, z, R, true, k);
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const px = -6 + (-19 + 6) * t, pz = 22.4 + (27.2 - 22.4) * t;
      const side = i % 2 ? 1 : -1;
      M.headOnSpike(W, px + side * 0.6, pz - side * 1.7, R, R() < 0.6 ? 'corpse' : 'husk');
    }
    // pilha de corpos com corvos
    for (let i = 0; i < 7; i++) {
      const a = R() * 6.28, d = R() * 2.2;
      const x = -30.5 + Math.cos(a) * d, z = 39.2 + Math.sin(a) * d;
      M.lying(W, R() < 0.6 ? 'corpse' : 'flayed', x, z, R() * 6.28, R, { lift: (2.2 - d) * 0.22, missing: R() < 0.4 ? [['head', 'armL', 'armR', 'legL', 'legR'][Math.floor(R() * 5)]] : [] });
    }
    M.bloodPool(W, -30.5, 39.2, 4.2, 501);
    for (let i = 0; i < 4; i++) L.crows.push({ x: -30.5 + (R() - 0.5) * 2.5, y: null, z: 39.2 + (R() - 0.5) * 2.5, perch: false });
    M.cart(W, -15.6, 42.0, 0.4, R);
    // cepo de cortar cabeças e o cesto
    {
      const bx = -20.8, bz = 35.6, by = H(bx, bz);
      const g = new THREE.CylinderGeometry(0.42, 0.48, 0.75, 8);
      W.add('wood', g, new THREE.Matrix4().makeTranslation(bx, by + 0.37, bz), { uv: 'keep', uvScale: [2, 1], color: (p) => (p.y - by > 0.6 ? [1, 0.35, 0.3] : [1, 1, 1]) });
      W.circle(bx, bz, 0.5, by - 0.5, by + 0.8);
      W.box('steel', bx + 0.1, by + 0.95, bz, 0.3, 0.42, 0.025, { rz: 0.25, scale: 1.5 });
      W.box('wood', bx + 0.18, by + 1.35, bz, 0.06, 0.45, 0.06, { rz: 0.25, scale: 1 });
      const bg = new THREE.CylinderGeometry(0.4, 0.32, 0.5, 8, 1, true);
      W.add('wood', bg, new THREE.Matrix4().makeTranslation(bx + 1.2, by + 0.25, bz + 0.6), { uv: 'keep', uvScale: [3, 1] });
      for (let i = 0; i < 3; i++) skullAt(W, bx + 1.2 + (R() - 0.5) * 0.3, by + 0.42 + i * 0.05, bz + 0.6 + (R() - 0.5) * 0.3, R() * 6, R, 'corpse');
      M.bloodPool(W, bx, bz, 2.4, 502);
    }
    // crucificado na cruz em T
    {
      const x = -34.2, z = 29.5, y = H(x, z);
      W.box('wood', x, y + 1.9, z, 0.24, 4.4, 0.24, { scale: 0.66, collide: true });
      W.box('wood', x, y + 3.35, z, 0.22, 0.22, 2.6, { scale: 0.66 });
      M.body(W, 'flayed', 'crucified', x + 0.2, y + 1.9, z, Math.PI / 2, { R });
      M.bloodPool(W, x + 0.4, z, 1.6, 503);
    }
    L.spawns.push({ type: 'gaoler', x: -24, z: 36.4, ry: Math.PI });
    L.spawns.push({ type: 'husk', x: -18.2, z: 29.6, ry: 1.0, mode: 'wander', weapon: 'club' });
    L.spawns.push({ type: 'husk', x: -28.4, z: 23.4, ry: 2.4, mode: 'wander', weapon: 'brokenSword' });
    L.zones.push({ name: 'THE GALLOWS FIELD', test: (x, z) => z > 17 && x < -9 });
    L.items.push({ id: 'draught2', x: -15.2, y: H(-15.6, 42) + 1.05, z: 42.1, label: 'Tallow Draught', draught: 1 });
    L.items.push({ id: 'note', x: -30.0, y: H(-29.4, 37.1) + 0.3, z: 37.1, label: 'Bloodied Note', text: ['THE GAOLER KEEPS THE KEY TO THE UNDERCROFT.', 'HE KEEPS EVERYTHING.'] });
  }

  // ---------- inimigos do platô ----------
  L.spawns.push({ type: 'husk', x: -15.0, z: 4.0, ry: Math.PI / 2, mode: 'sit', weapon: 'brokenSword' });
  L.spawns.push({ type: 'husk', x: 3.3, z: 5.2, ry: Math.PI - 0.36, mode: 'feed', weapon: null });
  L.spawns.push({ type: 'husk', x: -10.0, z: -17.5, ry: 0.3, mode: 'wander', weapon: 'club' });
  L.spawns.push({ type: 'husk', x: 0, z: -28.6, ry: Math.PI, mode: 'pray', weapon: null, y: 0.45 });
  L.spawns.push({ type: 'husk', x: 11.4, z: -12.4, ry: -0.4, mode: 'sit', weapon: 'brokenSword' });

  M.distant(W);
  L.sky = M.skyDome(W);

  // sombra assada: escurece o pé das paredes, varia a sujeira
  const inChapel = (x, z) => x > -6 && x < 6 && z < -14.5 && z > -32.5;
  W.finalize((p) => {
    const base = inChapel(p.x, p.z) ? 0.45 : W.abyss(p.x, p.z) ? p.y - 2 : H(p.x, p.z);
    const dh = p.y - base;
    let k = 0.55 + 0.45 * sstep(-0.15, 1.8, dh);
    k *= 0.88 + 0.24 * hash2(Math.round(p.x * 7), Math.round(p.y * 7), Math.round(p.z * 7));
    if (inChapel(p.x, p.z)) k *= p.z < -27 ? 0.72 : 0.85;
    return k;
  });

  // ---------- animação do cenário ----------
  W.updaters.push((dt, t, cam) => {
    for (const f of flames) {
      f.rotation.y = Math.atan2(cam.position.x - f.position.x, cam.position.z - f.position.z);
      const fr = ((Math.floor(t * 9 + f.userData.phase * 4) % 4) + 4) % 4;
      f.material.uniforms.uUvOffset.value.x = fr * 0.25;
      f.scale.y = 1 + Math.sin(t * 17 + f.userData.phase * 3) * 0.07;
    }
    for (const s of swingers) {
      s.obj.rotation.x = Math.sin(t * 0.7 + s.ph) * s.amp;
      s.obj.rotation.z = Math.cos(t * 0.53 + s.ph * 1.7) * s.amp;
    }
    L.sky.position.copy(cam.position);
    W.mats.sky.uniforms.uUvOffset.value.x = t * 0.0025;
    const em = W.mats.ember.uniforms.uTint.value;
    const k = 0.85 + 0.15 * Math.sin(t * 5.3) * Math.sin(t * 3.1);
    em.setRGB(k, k * 0.95, k * 0.9);
  });

  // ---------- de onde sai o som do lugar (audio.js, AMB) ----------
  {
    const at = (kind, x, z, up) => L.ambient.push({ kind, x, y: H(x, z) + up, z });
    at('chains', 0, 0, 3.4);          // jaula pendurada em cima da fogueira
    at('creak', 0, 0, 3.6);
    at('creak', -24, 31, 3.2);        // forca
    at('chains', -24, 31, 2.4);
    at('creak', -11.4, -20.5, 5.5);   // enforcado da árvore
    // moscas: Poço de Cal, pilha da forca, cadáveres do pátio, altar da capela
    for (const [x, z] of [[PIT.x, PIT.z], [-30.5, 39.2], [3.6, 4.4], [-6, 3.6], [8.4, -3.2], [-3.2, -7.4], [10.6, -8.6], [-13.5, -6.5], [0, -30.1], [-24, 31]]) at('flies', x, z, 0.5);
    // cada chama acesa (braseiros, tochas, velas) crepita; a fogueira tem voz própria
    scene.updateMatrixWorld(true);
    const p = new THREE.Vector3();
    for (const f of flames) {
      f.getWorldPosition(p);
      if (Math.hypot(p.x, p.z) < 2.5) continue;
      L.ambient.push({ kind: 'fire', x: p.x, y: p.y, z: p.z, k: Math.min(1.2, Math.max(0.35, f.scale.x)) });
    }
  }
  return L;
}

// enforcado num galho
function hangFrom(W, p, R, swingers, kind) {
  const holder = new THREE.Group();
  holder.position.copy(p);
  W.scene.add(holder);
  const pivot = new THREE.Group();
  holder.add(pivot);
  const len = 1.0 + R() * 0.4;
  const rg = new THREE.BoxGeometry(0.035, len, 0.035);
  rg.translate(0, -len / 2, 0);
  const rope = new THREE.Mesh(prep(rg), W.mat('rope'));
  rope.userData.key = 'rope';
  pivot.add(rope);
  const rig = new Rig(kind, (k) => W.mat(k), { lod: 'low' });
  copyPose(rig, 'hanged');
  rig.snap();
  rig.root.updateMatrixWorld(true);
  const nk = new THREE.Vector3();
  rig.J.head.getWorldPosition(nk);
  rig.root.position.set(-nk.x, -len - nk.y - 0.05, -nk.z);
  pivot.add(rig.root);
  const merged = new THREE.Group();
  holder.add(merged);
  W.mergeInto(pivot, merged);
  holder.remove(pivot);
  swingers.push({ obj: merged, ph: R() * 6, amp: 0.06 });
}

// crânio solto (cabeça de esqueleto ou de cadáver)
function skullAt(W, x, y, z, ry, R, kind = 'skel') {
  const k = kind === 'bone' ? 'skel' : kind;
  const rig = new Rig(k, (kk) => W.mat(kk), { lod: 'low' });
  const head = rig.J.head;
  head.parent.remove(head);
  const gy = y ?? W.H(x, z);
  head.position.set(x, gy - 0.03, z);
  head.rotation.set((R() - 0.5) * 0.8, ry, (R() - 0.5) * 0.8);
  W.bakeObject(head);
}
