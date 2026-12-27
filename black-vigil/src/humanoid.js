// humanoid.js — corpos em peças rígidas, como os personagens de PS1 (sem skinning):
// cada osso é um grupo e cada peça uma malha low-poly mapeada numa "texture page" 128x128.
// O mesmo corpo serve para inimigo (animado) e para cadáver de cenário (assado no lote).
import * as THREE from 'three';
import { prep } from './geo.js';

const IN = 0.5 / 128;
export const REG = {
  face: [IN, 0.5 + IN, 0.5 - IN, 1 - IN],
  torso: [0.5 + IN, 0.5 + IN, 1 - IN, 1 - IN],
  limb: [IN, IN, 0.5 - IN, 0.5 - IN],
  cloth: [0.5 + IN, IN, 1 - IN, 0.5 - IN],
  faceTop: [IN, 0.93, 0.5 - IN, 1 - IN],
};

function remap(g, reg) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, reg[0] + uv.getX(i) * (reg[2] - reg[0]), reg[1] + uv.getY(i) * (reg[3] - reg[1]));
  return g;
}

function remapGroups(g, regs) {
  const uv = g.attributes.uv, idx = g.index.array;
  const done = new Set();
  g.groups.forEach((gr, gi) => {
    const reg = regs[gi] || regs.default;
    for (let k = gr.start; k < gr.start + gr.count; k++) {
      const i = idx[k];
      if (done.has(i)) continue;
      done.add(i);
      uv.setXY(i, reg[0] + uv.getX(i) * (reg[2] - reg[0]), reg[1] + uv.getY(i) * (reg[3] - reg[1]));
    }
  });
  return g;
}

// LOW = corpo de cenário (~150 triângulos); senão, inimigo (~400), como os modelos da época
let LOW = false;

function limbGeo(len, r0, r1, reg, sides = 4) {
  const g = new THREE.CylinderGeometry(r0, r1, len, LOW ? 4 : sides, 1, LOW, Math.PI);
  g.translate(0, -len / 2, 0);
  return remap(g, reg);
}

function torsoGeo(h, wb, wt, d, reg, sides = 8, chest = 0.02) {
  const g = new THREE.CylinderGeometry(0.5, 0.5, h, LOW ? 6 : sides, LOW ? 1 : 2, false, Math.PI);
  g.translate(0, h / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), t = y / h;
    const w = wb + (wt - wb) * Math.min(1, t * 1.3);
    let x = p.getX(i) * w, z = p.getZ(i) * d;
    if (z > 0) z += chest * Math.sin(Math.PI * Math.min(1, t * 1.1));
    if (t > 0.92) { x *= 0.8; z *= 0.85; }
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return remap(g, reg);
}

function headGeo(w, h, d, faceReg, sideReg, round = 0.35) {
  const sg = LOW ? 1 : 2;
  const g = new THREE.BoxGeometry(w, h, d, sg, sg, sg);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = new THREE.Vector3(v.x / (w / 2), v.y / (h / 2), v.z / (d / 2));
    const e = n.clone().normalize();
    n.lerp(e, round);
    p.setXYZ(i, n.x * w / 2, n.y * h / 2 + h / 2, n.z * d / 2);
  }
  g.computeVertexNormals();
  return remapGroups(g, { 4: faceReg, default: sideReg });
}

function boxPart(w, h, d, reg, oy = 0, oz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(0, oy, oz);
  return remap(g, reg);
}

// ----- medidas de cada tipo -----
const SPECS = {
  husk: {
    atlas: 'atlas_husk', hipY: 0.9, pelvis: [0.27, 0.15, 0.16], torso: [0.5, 0.25, 0.33, 0.17], neck: [0.08, 0.04],
    head: [0.19, 0.23, 0.21], sh: 0.185, ua: [0.29, 0.04, 0.032], fa: [0.26, 0.032, 0.026], hand: [0.06, 0.1, 0.035],
    hipW: 0.082, th: [0.43, 0.055, 0.04], sn: [0.43, 0.04, 0.03], foot: [0.075, 0.05, 0.19],
    torsoReg: 'torso', legReg: 'limb', armReg: 'limb', headSide: 'limb', loin: true,
  },
  corpse: {
    atlas: 'atlas_corpse', hipY: 0.92, pelvis: [0.3, 0.16, 0.19], torso: [0.5, 0.29, 0.38, 0.21], neck: [0.08, 0.05],
    head: [0.2, 0.24, 0.22], sh: 0.205, ua: [0.29, 0.05, 0.042], fa: [0.26, 0.042, 0.034], hand: [0.07, 0.1, 0.04],
    hipW: 0.09, th: [0.44, 0.07, 0.052], sn: [0.43, 0.052, 0.038], foot: [0.085, 0.06, 0.21],
    torsoReg: 'torso', legReg: 'cloth', armReg: 'limb', headSide: 'limb', loin: false,
  },
  flayed: {
    atlas: 'atlas_flayed', hipY: 0.92, pelvis: [0.29, 0.16, 0.18], torso: [0.5, 0.27, 0.36, 0.2], neck: [0.08, 0.045],
    head: [0.19, 0.23, 0.21], sh: 0.2, ua: [0.29, 0.047, 0.038], fa: [0.26, 0.04, 0.032], hand: [0.065, 0.1, 0.038],
    hipW: 0.088, th: [0.44, 0.066, 0.05], sn: [0.43, 0.05, 0.036], foot: [0.08, 0.055, 0.2],
    torsoReg: 'torso', legReg: 'limb', armReg: 'limb', headSide: 'limb', loin: true,
  },
  skel: {
    atlas: 'atlas_skel', hipY: 0.9, skeleton: true, pelvis: [0.22, 0.1, 0.12], torso: [0.5, 0.25, 0.3, 0.17], neck: [0.07, 0.022],
    head: [0.17, 0.2, 0.2], sh: 0.18, ua: [0.29, 0.022, 0.018], fa: [0.26, 0.018, 0.015], hand: [0.05, 0.09, 0.02],
    hipW: 0.08, th: [0.43, 0.026, 0.02], sn: [0.43, 0.02, 0.016], foot: [0.06, 0.035, 0.17],
    torsoReg: 'torso', legReg: 'limb', armReg: 'limb', headSide: 'limb', loin: true,
  },
  gaoler: {
    atlas: 'atlas_gaoler', hipY: 1.1, pelvis: [0.64, 0.3, 0.46], torso: [0.8, 0.82, 0.98, 0.6], neck: [0.1, 0.12],
    head: [0.36, 0.42, 0.38], sh: 0.53, ua: [0.42, 0.135, 0.11], fa: [0.38, 0.11, 0.09], hand: [0.15, 0.17, 0.09],
    hipW: 0.2, th: [0.5, 0.17, 0.13], sn: [0.52, 0.13, 0.095], foot: [0.17, 0.1, 0.34],
    torsoReg: 'torso', legReg: 'limb', armReg: 'limb', headSide: 'faceTop', loin: false, belly: true, apron: true,
  },
};

export const JOINTS = ['hips', 'spine', 'neck', 'head', 'upperArmL', 'upperArmR', 'foreArmL', 'foreArmR', 'handL', 'handR',
  'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'];

// ----- armas (lâmina ao longo de +Y; o cabo fica na origem) -----
export function weaponGeos(type) {
  const parts = []; // [geo, key]
  const B = (w, h, d, y, key, x = 0, z = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); parts.push([g, key]); };
  if (type === 'brokenSword') {
    B(0.03, 0.16, 0.03, 0.0, 'leather');
    B(0.17, 0.028, 0.04, 0.09, 'iron');
    B(0.048, 0.36, 0.012, 0.28, 'steel');
    B(0.03, 0.09, 0.012, 0.5, 'steel', 0.009);
  } else if (type === 'sword') {
    B(0.03, 0.17, 0.03, 0.0, 'leather');
    B(0.2, 0.03, 0.045, 0.1, 'iron');
    B(0.05, 0.62, 0.012, 0.42, 'steel');
    const tip = new THREE.CylinderGeometry(0, 0.035, 0.12, 4, 1);
    tip.rotateY(Math.PI / 4); tip.scale(1, 1, 0.25); tip.translate(0, 0.79, 0);
    parts.push([tip, 'steel']);
  } else if (type === 'club') {
    const g = new THREE.CylinderGeometry(0.05, 0.025, 0.7, 6, 2);
    g.translate(0, 0.3, 0);
    parts.push([g, 'wood']);
    for (let i = 0; i < 5; i++) B(0.012, 0.012, 0.1, 0.45 + i * 0.04, 'iron', Math.cos(i * 2.4) * 0.04, Math.sin(i * 2.4) * 0.04);
  } else if (type === 'cleaver') {
    const h = new THREE.CylinderGeometry(0.035, 0.04, 0.5, 6, 1);
    h.translate(0, 0.05, 0);
    parts.push([h, 'wood']);
    B(0.32, 0.62, 0.025, 0.6, 'steel', -0.1);
    B(0.05, 0.62, 0.035, 0.6, 'iron', 0.05);
  }
  return parts;
}

// ----- o corpo -----
export class Rig {
  // matFor(key) -> material; opts: { weapon, missing:[...], tint }
  constructor(kind, matFor, opts = {}) {
    const S = SPECS[kind];
    LOW = opts.lod === 'low';
    this.kind = kind;
    this.spec = S;
    this.root = new THREE.Group();
    this.J = {};
    this.meshes = [];
    this.caps = {};
    this.rot = {};
    this.target = {};
    this.hipsBase = S.hipY;
    const R = (k) => REG[k];
    const atl = S.atlas;
    const mk = (name, parent, x, y, z) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      parent.add(g);
      this.J[name] = g;
      this.rot[name] = [0, 0, 0];
      this.target[name] = [0, 0, 0];
      return g;
    };
    const mesh = (geo, parent, key = atl, x = 0, y = 0, z = 0) => {
      const g = prep(geo, opts.tint || [1, 1, 1]);
      const m = new THREE.Mesh(g, matFor(key));
      m.position.set(x, y, z);
      m.userData.key = key;
      parent.add(m);
      this.meshes.push(m);
      return m;
    };
    const cap = (name, parent, r, x, y, z) => {
      const g = new THREE.CylinderGeometry(r, r, 0.02, 6);
      const m = mesh(g, parent, 'flesh', x, y, z);
      m.visible = false;
      this.caps[name] = m;
    };

    const [tH, tWb, tWt, tD] = S.torso;
    mk('hips', this.root, 0, S.hipY, 0);
    if (S.skeleton) {
      mesh(boxPart(S.pelvis[0], S.pelvis[1], S.pelvis[2], R('torso')), this.J.hips);
    } else {
      mesh(boxPart(S.pelvis[0], S.pelvis[1], S.pelvis[2], R(S.legReg === 'cloth' ? 'cloth' : 'torso'), 0.0), this.J.hips);
    }
    if (S.loin) {
      const g = new THREE.CylinderGeometry(S.pelvis[0] * 0.62, S.pelvis[0] * 0.78, 0.3, LOW ? 5 : 7, 1, LOW, Math.PI);
      g.scale(1, 1, 0.75);
      g.translate(0, -0.12, 0);
      mesh(remap(g, R('cloth')), this.J.hips);
    }
    mk('spine', this.J.hips, 0, S.pelvis[1] * 0.4, 0);
    if (S.skeleton) {
      const sp = new THREE.CylinderGeometry(0.026, 0.03, tH, 5);
      sp.translate(0, tH / 2, -0.04);
      mesh(remap(sp, R('limb')), this.J.spine);
      for (let i = 0; i < 4; i++) {
        if (LOW && i % 2) continue;
        const r = 0.12 - Math.abs(i - 1.5) * 0.012;
        const t = new THREE.TorusGeometry(r, 0.016, 3, LOW ? 6 : 8);
        t.rotateX(Math.PI / 2);
        t.scale(1, 1, 0.72);
        t.translate(0, tH * 0.42 + i * 0.065, 0.01);
        mesh(remap(t, R('torso')), this.J.spine);
      }
      mesh(boxPart(0.04, 0.2, 0.02, R('torso'), tH * 0.55, 0.095), this.J.spine);
      mesh(boxPart(0.36, 0.03, 0.035, R('torso'), tH - 0.03, 0.01), this.J.spine);
    } else {
      mesh(torsoGeo(tH, tWb, tWt, tD, R(S.torsoReg), 6, S.belly ? 0.08 : 0.025), this.J.spine);
    }
    if (S.belly) {
      const b = new THREE.SphereGeometry(0.5, 8, 6, Math.PI);
      b.scale(1.05, 0.9, 0.85);
      mesh(remap(b, R('torso')), this.J.spine, atl, 0, 0.3, 0.16);
    }
    if (S.apron) {
      const a = new THREE.BoxGeometry(0.64, 0.95, 0.04, 1, 3, 1);
      const ap = a.attributes.position;
      for (let i = 0; i < ap.count; i++) if (ap.getY(i) > 0) ap.setX(i, ap.getX(i) * 0.7);
      a.translate(0, -0.3, 0);
      mesh(remap(a, R('cloth')), this.J.spine, atl, 0, -0.05, 0.5);
    }
    mk('neck', this.J.spine, 0, tH, S.skeleton ? -0.02 : 0.01);
    mesh(limbGeo(S.neck[0], S.neck[1], S.neck[1] * 1.15, R(S.skeleton ? 'limb' : S.armReg), 5).translate(0, S.neck[0], 0), this.J.neck);
    cap('neck', this.J.neck, S.neck[1] * 1.1, 0, S.neck[0] * 0.98, 0);
    mk('head', this.J.neck, 0, S.neck[0], 0);
    const [hw, hh, hd] = S.head;
    mesh(headGeo(hw, hh, hd, R('face'), R(S.headSide), S.skeleton ? 0.45 : 0.35), this.J.head, atl, 0, 0, 0.01);
    if (S.skeleton) mesh(boxPart(hw * 0.62, 0.045, hd * 0.55, R('limb')), this.J.head, atl, 0, 0.0, 0.05);

    for (const [side, sx] of [['L', 1], ['R', -1]]) {
      mk('upperArm' + side, this.J.spine, sx * S.sh, tH - 0.06 * (S.belly ? 2 : 1), 0);
      cap('arm' + side, this.J.spine, S.ua[1], sx * S.sh, tH - 0.06 * (S.belly ? 2 : 1), 0);
      mesh(limbGeo(S.ua[0], S.ua[1], S.ua[2], R(S.armReg)), this.J['upperArm' + side]);
      mk('foreArm' + side, this.J['upperArm' + side], 0, -S.ua[0], 0);
      mesh(limbGeo(S.fa[0], S.fa[1], S.fa[2], R(S.armReg)), this.J['foreArm' + side]);
      mk('hand' + side, this.J['foreArm' + side], 0, -S.fa[0], 0);
      if (!LOW) mesh(boxPart(S.hand[0], S.hand[1], S.hand[2], R(S.armReg), -S.hand[1] / 2, 0.01), this.J['hand' + side]);
      mk('thigh' + side, this.J.hips, sx * S.hipW, 0, 0);
      cap('leg' + side, this.J.hips, S.th[1], sx * S.hipW, -0.02, 0);
      mesh(limbGeo(S.th[0], S.th[1], S.th[2], R(S.legReg)), this.J['thigh' + side]);
      mk('shin' + side, this.J['thigh' + side], 0, -S.th[0], 0);
      mesh(limbGeo(S.sn[0], S.sn[1], S.sn[2], R(S.legReg)), this.J['shin' + side]);
      mk('foot' + side, this.J['shin' + side], 0, -S.sn[0], 0);
      mesh(boxPart(S.foot[0], S.foot[1], S.foot[2], R(S.skeleton ? 'limb' : S.legReg === 'cloth' ? 'cloth' : 'limb'), -S.foot[1] / 2, S.foot[2] * 0.3), this.J['foot' + side]);
    }

    if (opts.weapon) {
      const w = new THREE.Group();
      // lâmina para a frente, com o fio para baixo (largura na vertical)
      w.rotation.set(Math.PI / 2, Math.PI / 2, 0);
      w.position.set(0, -S.hand[1] * 0.55, 0.02);
      for (const [g, key] of weaponGeos(opts.weapon)) mesh(g, w, key);
      this.J.handR.add(w);
      this.weapon = w;
      if (kind === 'gaoler') w.scale.setScalar(1.5);
    }
    for (const part of opts.missing || []) this.remove(part);
    LOW = false;
  }

  // tira uma parte do corpo (cadáver mutilado): mostra o toco de carne
  remove(part) {
    const map = { head: ['head', 'neck'], armL: ['upperArmL', 'armL'], armR: ['upperArmR', 'armR'], legL: ['thighL', 'legL'], legR: ['thighR', 'legR'], foreArmL: ['foreArmL', null], foreArmR: ['foreArmR', null] };
    const [j, c] = map[part];
    const g = this.J[j];
    if (!g || !g.parent) return null;
    g.parent.remove(g);
    if (c && this.caps[c]) this.caps[c].visible = true;
    // os ossos que saíram junto deixam de ser animados
    const gone = new Set();
    g.traverse((o) => gone.add(o));
    for (const k of Object.keys(this.J)) {
      if (gone.has(this.J[k])) { delete this.J[k]; delete this.target[k]; delete this.rot[k]; }
    }
    return g;
  }

  // arranca a parte guardando a posição no mundo (vira pedaço voando)
  detach(part, scene) {
    const map = { head: 'head', armL: 'upperArmL', armR: 'upperArmR', legL: 'thighL', legR: 'thighR' };
    const g = this.J[map[part]];
    if (!g || !g.parent) return null;
    g.updateWorldMatrix(true, false);
    const m = g.matrixWorld.clone();
    this.remove(part);
    scene.add(g);
    m.decompose(g.position, g.quaternion, g.scale);
    return g;
  }

  setPose(p, w = 1) {
    for (const k in p) {
      const t = this.target[k];
      if (!t) continue;
      const v = p[k];
      t[0] += (v[0] - t[0]) * w; t[1] += (v[1] - t[1]) * w; t[2] += (v[2] - t[2]) * w;
    }
  }

  // aproxima a rotação atual do alvo (k = rigidez)
  apply(dt, k = 12) {
    const a = dt < 0 ? 1 : Math.min(1, dt * k);
    for (const name in this.target) {
      const g = this.J[name];
      const r = this.rot[name], t = this.target[name];
      r[0] += (t[0] - r[0]) * a; r[1] += (t[1] - r[1]) * a; r[2] += (t[2] - r[2]) * a;
      g.rotation.set(r[0], r[1], r[2]);
    }
  }

  snap() { this.apply(-1); }
}

// ----- poses -----
const Z = [0, 0, 0];
export const POSES = {
  stand: {
    spine: [0.1, 0, 0], neck: [-0.05, 0, 0], head: Z, upperArmL: [0.05, 0, 0.12], upperArmR: [0.05, 0, -0.12],
    foreArmL: [-0.25, 0, 0], foreArmR: [-0.3, 0, 0], handL: Z, handR: Z, thighL: [-0.05, 0, 0.02], thighR: [-0.05, 0, -0.02],
    shinL: [0.1, 0, 0], shinR: [0.1, 0, 0], footL: Z, footR: Z,
  },
  hunch: {
    spine: [0.42, 0.05, 0.04], neck: [-0.3, 0, 0], head: [-0.05, 0.1, 0.12], upperArmL: [0.15, 0, 0.1], upperArmR: [-0.1, 0, -0.1],
    foreArmL: [-0.35, 0, 0], foreArmR: [-0.5, 0, 0], handL: [0.2, 0, 0], handR: Z, thighL: [-0.25, 0, 0.04], thighR: [-0.15, 0, -0.04],
    shinL: [0.35, 0, 0], shinR: [0.3, 0, 0], footL: [-0.1, 0, 0], footR: [-0.1, 0, 0],
  },
  sitWall: {
    spine: [-0.22, 0, 0.06], neck: [0.75, 0, 0.2], head: [0.2, 0.3, 0.25], upperArmL: [-0.15, 0, 0.25], upperArmR: [-0.1, 0, -0.3],
    foreArmL: [-0.35, 0, 0], foreArmR: [-0.2, 0, 0], handL: Z, handR: Z, thighL: [-1.5, 0, 0.18], thighR: [-1.35, 0, -0.12],
    shinL: [0.15, 0, 0], shinR: [0.9, 0, 0], footL: [-0.4, 0, 0], footR: [-0.2, 0, 0],
  },
  kneelPray: {
    spine: [0.45, 0, 0], neck: [0.35, 0, 0], head: [0.15, 0, 0], upperArmL: [-0.55, 0, -0.32], upperArmR: [-0.55, 0, 0.32],
    foreArmL: [-1.55, 0, 0], foreArmR: [-1.55, 0, 0], handL: [-0.3, 0, 0], handR: [-0.3, 0, 0], thighL: [-0.05, 0, 0.05], thighR: [-0.05, 0, -0.05],
    shinL: [1.55, 0, 0], shinR: [1.55, 0, 0], footL: [0.6, 0, 0], footR: [0.6, 0, 0],
  },
  feed: {
    spine: [1.05, 0, 0], neck: [-0.15, 0, 0], head: [0.1, 0, 0], upperArmL: [-1.0, 0, 0.15], upperArmR: [-1.1, 0, -0.15],
    foreArmL: [-0.4, 0, 0], foreArmR: [-0.5, 0, 0], handL: Z, handR: Z, thighL: [-1.2, 0, 0.2], thighR: [-0.15, 0, -0.1],
    shinL: [2.0, 0, 0], shinR: [1.6, 0, 0], footL: [0.3, 0, 0], footR: [0.7, 0, 0],
  },
  deadBack: {
    spine: [-0.05, 0, 0.05], neck: [-0.2, 0, 0], head: [-0.1, 0.6, 0], upperArmL: [-0.3, 0, 1.2], upperArmR: [-0.2, 0, -0.9],
    foreArmL: [-0.4, 0, 0], foreArmR: [-0.7, 0, 0], handL: Z, handR: Z, thighL: [-0.05, 0, 0.18], thighR: [-0.2, 0, -0.1],
    shinL: [0.1, 0, 0], shinR: [0.35, 0, 0], footL: [0.8, 0, 0], footR: [0.7, 0, 0],
  },
  deadFront: {
    spine: [0.05, 0.1, 0], neck: [0.1, 0, 0], head: [0.0, -1.2, 0], upperArmL: [-2.8, 0, 0.3], upperArmR: [0.2, 0, -0.4],
    foreArmL: [-0.6, 0, 0], foreArmR: [-0.2, 0, 0], handL: Z, handR: Z, thighL: [0.0, 0, 0.12], thighR: [-0.5, 0, -0.1],
    shinL: [0.15, 0, 0], shinR: [0.9, 0, 0], footL: [0.9, 0, 0], footR: [0.4, 0, 0],
  },
  deadCurl: {
    spine: [0.7, 0, 0], neck: [0.5, 0, 0], head: [0.3, 0, 0], upperArmL: [-1.3, 0, -0.2], upperArmR: [-1.2, 0, 0.2],
    foreArmL: [-1.8, 0, 0], foreArmR: [-1.7, 0, 0], handL: Z, handR: Z, thighL: [-1.7, 0, 0.1], thighR: [-1.5, 0, -0.1],
    shinL: [2.1, 0, 0], shinR: [2.0, 0, 0], footL: Z, footR: Z,
  },
  hanged: {
    spine: [0.02, 0, 0.03], neck: [0.35, 0, 0.55], head: [0.25, 0.2, 0.3], upperArmL: [0.08, 0, 0.06], upperArmR: [0.06, 0, -0.04],
    foreArmL: [-0.1, 0, 0], foreArmR: [-0.15, 0, 0], handL: [0.2, 0, 0], handR: [0.2, 0, 0], thighL: [0.0, 0, 0.02], thighR: [-0.12, 0, -0.02],
    shinL: [0.08, 0, 0], shinR: [0.22, 0, 0], footL: [0.85, 0, 0], footR: [0.9, 0, 0],
  },
  impaled: {
    spine: [-0.7, 0, 0.1], neck: [-0.7, 0, 0], head: [-0.4, 0.3, 0.2], upperArmL: [-0.4, 0, 1.4], upperArmR: [-0.6, 0, -1.3],
    foreArmL: [-0.3, 0, 0], foreArmR: [-0.4, 0, 0], handL: [0.3, 0, 0], handR: [0.3, 0, 0], thighL: [0.35, 0, 0.1], thighR: [0.2, 0, -0.15],
    shinL: [0.3, 0, 0], shinR: [0.5, 0, 0], footL: [0.8, 0, 0], footR: [0.8, 0, 0],
  },
  crucified: {
    spine: [0.15, 0, 0], neck: [0.5, 0, 0.2], head: [0.2, 0, 0.1], upperArmL: [0, 0, 1.45], upperArmR: [0, 0, -1.45],
    foreArmL: [0, 0, 0.1], foreArmR: [0, 0, -0.1], handL: Z, handR: Z, thighL: [0, 0, 0.03], thighR: [0, 0, -0.03],
    shinL: [0.15, 0, 0], shinR: [0.2, 0, 0], footL: [0.9, 0, 0], footR: [0.9, 0, 0],
  },
};

// anda arrastado: soma oscilação sobre a pose base
export function walkPose(rig, phase, amt = 1, limp = 0) {
  const s = Math.sin(phase), c = Math.cos(phase);
  const T = rig.target;
  T.thighL[0] += (0.48 * s) * amt;
  T.thighR[0] += (-0.48 * s) * amt * (1 - limp * 0.5);
  T.shinL[0] += (0.55 * Math.max(0, Math.sin(phase - 1.3))) * amt;
  T.shinR[0] += (0.55 * Math.max(0, Math.sin(phase + Math.PI - 1.3))) * amt;
  T.upperArmL[0] += (-0.3 * s) * amt;
  T.upperArmR[0] += (0.3 * s) * amt;
  T.spine[1] += 0.08 * s * amt;
  T.spine[2] += 0.05 * c * amt * (1 + limp * 2);
  T.head[2] += -0.05 * c * amt;
  return Math.abs(c) * 0.035 * amt;
}

export function copyPose(rig, name) {
  const p = POSES[name];
  for (const k in rig.target) {
    const v = p[k] || Z;
    const t = rig.target[k];
    t[0] = v[0]; t[1] = v[1]; t[2] = v[2];
  }
}

export function blendPose(rig, name, w) { rig.setPose(POSES[name], w); }

// monta um cadáver de cenário já posado; devolve o grupo (para assar no lote)
export function corpseGroup(kind, matFor, pose, o = {}) {
  const rig = new Rig(kind, matFor, o);
  copyPose(rig, pose);
  if (o.jitter) {
    const R = o.jitter;
    for (const k in rig.target) { const t = rig.target[k]; t[0] += (R() - 0.5) * 0.3; t[2] += (R() - 0.5) * 0.3; }
  }
  rig.snap();
  return rig;
}
