// geo.js — monta malhas estáticas "no estilo da época": tudo vira lote por textura
// (uma chamada de desenho por material), com cor de vértice assada (sombra de contato).
import * as THREE from 'three';

const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _nm = new THREE.Matrix3();

export class Batch {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; }

  // geo: BufferGeometry; m: Matrix4; o.uv: 'keep' (uv da geometria) | 'box' (projeção por eixo, em metros)
  add(geo, m, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    const mode = o.uv || 'box';
    const sc = o.scale ?? 0.5;
    const off = o.offset || [0, 0];
    const reg = o.region; // [u0,v0,u1,v1]
    const col = o.color || [1, 1, 1];
    const C = g.attributes.color;
    _nm.getNormalMatrix(m);
    const start = this.pos.length / 3;
    for (let i = 0; i < P.count; i += 3) {
      // normal da face no espaço local, para escolher o eixo da projeção
      let ax = 1;
      if (mode === 'box' || o.skip) {
        const a = new THREE.Vector3().fromBufferAttribute(P, i);
        const b = new THREE.Vector3().fromBufferAttribute(P, i + 1);
        const c = new THREE.Vector3().fromBufferAttribute(P, i + 2);
        const fn = b.sub(a).cross(c.sub(a)).normalize();
        // faces que nunca aparecem (fundo enterrado, lados colados) não entram: o PS1 não gastava polígono nelas
        if (o.skip && o.skip(fn)) continue;
        const x = Math.abs(fn.x), y = Math.abs(fn.y), z = Math.abs(fn.z);
        ax = x >= y && x >= z ? 0 : y >= z ? 1 : 2;
      }
      for (let k = 0; k < 3; k++) {
        const j = i + k;
        _v.fromBufferAttribute(P, j);
        let u, v;
        if (mode === 'box') {
          if (ax === 0) { u = _v.z; v = _v.y; } else if (ax === 1) { u = _v.x; v = _v.z; } else { u = _v.x; v = _v.y; }
          u = u * sc + off[0];
          v = v * sc + off[1];
        } else {
          u = U ? U.getX(j) : 0;
          v = U ? U.getY(j) : 0;
          if (o.uvScale) { u *= o.uvScale[0]; v *= o.uvScale[1]; }
          if (reg) { u = reg[0] + u * (reg[2] - reg[0]); v = reg[1] + v * (reg[3] - reg[1]); }
          u += off[0]; v += off[1];
        }
        _v.applyMatrix4(m);
        this.pos.push(_v.x, _v.y, _v.z);
        if (N) _n.fromBufferAttribute(N, j).applyMatrix3(_nm).normalize();
        else _n.set(0, 1, 0);
        this.nor.push(_n.x, _n.y, _n.z);
        this.uv.push(u, v);
        if (col === 'attr' && C) this.col.push(C.getX(j), C.getY(j), C.getZ(j));
        else {
          const c = typeof col === 'function' ? col(_v, _n) : col === 'attr' ? [1, 1, 1] : col;
          this.col.push(c[0], c[1], c[2]);
        }
      }
    }
    if (g !== geo) g.dispose();
    return start;
  }

  // escurece/clareia cada vértice (sombra assada)
  bake(fn) {
    const p = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i < this.pos.length; i += 3) {
      p.set(this.pos[i], this.pos[i + 1], this.pos[i + 2]);
      n.set(this.nor[i], this.nor[i + 1], this.nor[i + 2]);
      const k = fn(p, n);
      this.col[i] *= k; this.col[i + 1] *= k; this.col[i + 2] *= k;
    }
  }

  get empty() { return this.pos.length === 0; }
  get tris() { return this.pos.length / 9; }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    addTri(g);
    g.computeBoundingSphere();
    return g;
  }

  // divide o lote em blocos de 'cell' metros (o PS1 desenhava por área, e só o que estava perto)
  split(cell) {
    const out = new Map();
    for (let t = 0; t < this.pos.length / 9; t++) {
      const p = this.pos;
      const cx = (p[t * 9] + p[t * 9 + 3] + p[t * 9 + 6]) / 3, cz = (p[t * 9 + 2] + p[t * 9 + 5] + p[t * 9 + 8]) / 3;
      const key = Math.floor(cx / cell) + ',' + Math.floor(cz / cell);
      let b = out.get(key);
      if (!b) { b = new Batch(); out.set(key, b); }
      for (let k = 0; k < 9; k++) { b.pos.push(p[t * 9 + k]); b.nor.push(this.nor[t * 9 + k]); b.col.push(this.col[t * 9 + k]); }
      for (let k = 0; k < 6; k++) b.uv.push(this.uv[t * 6 + k]);
    }
    return [...out.values()];
  }
}

// centro de cada polígono repetido nos vértices: é por ele que o "ordering table" ordena.
// Dois triângulos seguidos que dividem uma aresta e um plano são um quad, e o PS1 desenhava o
// quad como uma primitiva só (uma entrada na ordering table): os dois recebem o centro do quad.
export function addTri(g) {
  const p = g.attributes.position.array;
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  const eq = (i, j) => Math.abs(p[i * 3] - p[j * 3]) < 1e-5 && Math.abs(p[i * 3 + 1] - p[j * 3 + 1]) < 1e-5 && Math.abs(p[i * 3 + 2] - p[j * 3 + 2]) < 1e-5;
  // normal (sem normalizar) do triângulo que começa no vértice i
  const nx = (i) => {
    const ux = p[i * 3 + 3] - p[i * 3], uy = p[i * 3 + 4] - p[i * 3 + 1], uz = p[i * 3 + 5] - p[i * 3 + 2];
    const wx = p[i * 3 + 6] - p[i * 3], wy = p[i * 3 + 7] - p[i * 3 + 1], wz = p[i * 3 + 8] - p[i * 3 + 2];
    return [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
  };
  let i = 0;
  while (i + 2 < n) {
    let quad = false;
    if (i + 5 < n) {
      let sh = 0, extra = -1;
      for (let q = i + 3; q < i + 6; q++) {
        if (eq(q, i) || eq(q, i + 1) || eq(q, i + 2)) sh++;
        else extra = q;
      }
      if (sh === 2 && extra >= 0) {
        const n1 = nx(i), n2 = nx(i + 3);
        const d = n1[0] * n2[0] + n1[1] * n2[1] + n1[2] * n2[2];
        const l = Math.hypot(n1[0], n1[1], n1[2]) * Math.hypot(n2[0], n2[1], n2[2]);
        if (l > 0 && d / l > 0.98) {
          for (let k = 0; k < 3; k++) {
            const c = (p[i * 3 + k] + p[(i + 1) * 3 + k] + p[(i + 2) * 3 + k] + p[extra * 3 + k]) / 4;
            for (let v = 0; v < 6; v++) a[(i + v) * 3 + k] = c;
          }
          i += 6;
          quad = true;
        }
      }
    }
    if (quad) continue;
    for (let k = 0; k < 3; k++) {
      const c = (p[i * 3 + k] + p[(i + 1) * 3 + k] + p[(i + 2) * 3 + k]) / 3;
      for (let v = 0; v < 3; v++) a[(i + v) * 3 + k] = c;
    }
    i += 3;
  }
  g.setAttribute('aTri', new THREE.BufferAttribute(a, 3));
  return g;
}

// garante os atributos que o material PS1 espera (cor de vértice branca)
export function prep(geo, color = [1, 1, 1]) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = color[0]; c[i * 3 + 1] = color[1]; c[i * 3 + 2] = color[2]; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return addTri(g);
}

export function mat4(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
  return m;
}

// caixa subdividida (o PS1 subdividia para a textura afim não entortar tanto)
export function boxGeo(w, h, d, seg = 1.5) {
  return new THREE.BoxGeometry(w, h, d, Math.max(1, Math.ceil(w / seg)), Math.max(1, Math.ceil(h / seg)), Math.max(1, Math.ceil(d / seg)));
}

// pedra irregular: icosaedro amassado por ruído
export function rockGeo(r, seed, detail = 1, squash = 0.7) {
  // detail < 0: octaedro (8 triângulos), a pedra barata dos jogos da época
  const g = detail < 0 ? new THREE.OctahedronGeometry(r, 0) : new THREE.IcosahedronGeometry(r, detail);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 0.75 + 0.5 * h3(Math.round(v.x * 50), Math.round(v.y * 50), Math.round(v.z * 50) + seed);
    v.multiplyScalar(k);
    v.y *= squash;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function h3(x, y, z) {
  let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
