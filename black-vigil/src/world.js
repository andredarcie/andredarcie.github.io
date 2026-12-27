// world.js — o mundo estático: lotes por textura, colisão (caixas orientadas e cilindros),
// pisos (caixas e rampas) por cima do terreno analítico, luzes e coisas de interagir.
import * as THREE from 'three';
import { Batch, prep } from './geo.js';
import { makeMat, shared, MAX_LIGHTS } from './ps1.js';

const MATOPTS = {
  fire: { additive: true, unlit: true },
  ember: { unlit: true },
  fence: { side: THREE.DoubleSide },
  // o chão entra na mesma ordenação dos objetos (esconde o que está atrás dele), mas empurrado
  // 2 m para trás na lista: quem está pisando nele (pés, corpos, pedras) fica sempre na frente.
  // É o "deslocamento" que os jogos da época davam ao chão na ordering table.
  rockCliff: { side: THREE.DoubleSide, depthBias: 2 },
  flag: { depthBias: 2 },
  rope: { side: THREE.DoubleSide },
  // poças, buracos de cova e sombras: logo acima do chão, escondidos pelo que estiver na frente
  blood1: { ot: false, polygonOffset: true, depthWrite: false },
  blood2: { ot: false, polygonOffset: true, depthWrite: false },
  blood3: { ot: false, polygonOffset: true, depthWrite: false },
  hole: { ot: false, polygonOffset: true },
  bloodF1: { depthBias: -0.08 },
  bloodF2: { depthBias: -0.08 },
  bloodF3: { depthBias: -0.08 },
  shadow: { unlit: true, ot: false, polygonOffset: true, depthWrite: false },
  sky: { unlit: true, fogMode: 1, side: THREE.BackSide, ot: false },
  mountain: { fog: 0.7, tint: [0.42, 0.43, 0.5] },
  far: { fog: 0.62, tint: [0.3, 0.3, 0.36] },
};
const TEXOF = { rockCliff: 'rock', mountain: 'rock', far: 'stoneDark', bloodF1: 'blood1', bloodF2: 'blood2', bloodF3: 'blood3', hole: 'mud' };

// camada de cada lote: 3 = horizonte; 2 = chão (desenhado antes, MAS gravando profundidade, então
// esconde o que está atrás/embaixo dele); 0 = objetos, ordenados junto com o chão
export function layerOf(key) {
  if (key === 'sky' || key === 'mountain' || key === 'far') return 3;
  if (key.startsWith('T_') || key === 'rockCliff' || key === 'flag' || /^blood\d$/.test(key) || key === 'shadow' || key === 'hole') return 2;
  return 0;
}

export class World {
  constructor(scene, T, H, abyss) {
    this.scene = scene;
    this.T = T;
    this.H = H;          // altura do terreno (x,z)
    this.abyss = abyss;  // (x,z) -> true onde não há chão
    this.mats = {};
    this.batches = {};
    this.colliders = [];
    this.floors = [];
    this.lights = [];
    this.interact = [];
    this.zones = [];
    this.updaters = [];
    this.meshes = [];
  }

  mat(key) {
    if (!this.mats[key]) this.mats[key] = makeMat(this.T[TEXOF[key] || (key.startsWith('T_') ? key.slice(2) : key)], { ...(key.startsWith('T_') ? { depthBias: 2 } : {}), ...(MATOPTS[key] || {}) });
    return this.mats[key];
  }

  add(key, geo, m, o) {
    (this.batches[key] ||= new Batch()).add(geo, m, o);
  }

  batch(key) { return (this.batches[key] ||= new Batch()); }

  // caixa (centro x,y,z; tamanho w,h,d) com rotação Y (+ inclinação opcional)
  box(key, x, y, z, w, h, d, o = {}) {
    const g = new THREE.BoxGeometry(w, h, d, Math.max(1, Math.ceil(w / 2.5)), Math.max(1, Math.ceil(h / 2.5)), Math.max(1, Math.ceil(d / 2.5)));
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')),
      new THREE.Vector3(1, 1, 1));
    const buried = !o.rx && !o.rz && y - h / 2 <= this.H(x, z) + 0.05;
    this.add(key, g, m, { uv: 'box', scale: o.scale ?? 0.5, offset: o.offset, color: o.color, skip: buried ? (f) => f.y < -0.9 : undefined });
    g.dispose();
    if (o.collide) this.obb(x, z, w / 2, d / 2, o.ry || 0, y - h / 2, y + h / 2);
    if (o.floor) this.floorBox(x, z, w / 2, d / 2, o.ry || 0, y + h / 2);
  }

  obb(x, z, hx, hz, ry, y0, y1) {
    this.colliders.push({ t: 0, x, z, hx, hz, c: Math.cos(ry), s: Math.sin(ry), y0, y1 });
  }
  circle(x, z, r, y0, y1) { this.colliders.push({ t: 1, x, z, r, y0, y1 }); }

  floorBox(x, z, hx, hz, ry, top) { this.floors.push({ x, z, hx, hz, c: Math.cos(ry), s: Math.sin(ry), yA: top, yB: top }); }
  // rampa: altura yA na borda local -hz, yB na borda +hz
  ramp(x, z, hx, hz, ry, yA, yB) { this.floors.push({ x, z, hx, hz, c: Math.cos(ry), s: Math.sin(ry), yA, yB }); }

  light(x, y, z, r, g, b, range, flicker = 0) {
    const L = { pos: new THREE.Vector3(x, y, z), base: new THREE.Color(r, g, b), color: new THREE.Color(r, g, b), range, flicker, on: true, seed: Math.random() * 100 };
    this.lights.push(L);
    return L;
  }

  // assa no lote todas as malhas de um objeto (cadáver posado, prop composto)
  bakeObject(obj) {
    obj.updateMatrixWorld(true);
    obj.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      this.add(o.userData.key, o.geometry, o.matrixWorld, { uv: 'keep', color: 'attr' });
    });
  }

  // junta as malhas de um objeto em poucas malhas (uma por material), filhas de 'parent'
  mergeInto(obj, parent) {
    parent.updateWorldMatrix(true, false);
    obj.updateWorldMatrix(true, true);
    const inv = new THREE.Matrix4().copy(parent.matrixWorld).invert();
    const bs = {};
    obj.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      (bs[o.userData.key] ||= new Batch()).add(o.geometry, m, { uv: 'keep', color: 'attr' });
    });
    for (const k in bs) {
      const mesh = new THREE.Mesh(bs[k].build(), this.mat(k));
      parent.add(mesh);
    }
  }

  finalize(ao) {
    this.triCount = 0;
    for (const k in this.batches) {
      const b = this.batches[k];
      if (b.empty) continue;
      if (ao && !k.startsWith('blood') && !k.startsWith('T_') && !['fire', 'ember', 'sky', 'shadow', 'rockCliff', 'mountain', 'far'].includes(k)) b.bake(ao);
      const layer = layerOf(k);
      this.triCount += b.tris;
      // por área de 16 m: só o que está no campo de visão e antes da névoa é desenhado
      const parts = layer === 3 ? [b] : b.split(16);
      for (const part of parts) {
        const mesh = new THREE.Mesh(part.build(), this.mat(k));
        mesh.matrixAutoUpdate = false;
        mesh.frustumCulled = layer !== 3;
        mesh.layers.set(layer);
        if (/^blood\d$/.test(k)) mesh.renderOrder = 5;
        this.scene.add(mesh);
        this.meshes.push(mesh);
      }
    }
    this.batches = {};
  }

  // ---------- física ----------
  groundAt(x, z, y = 1e9) {
    let best = this.abyss(x, z) ? -1000 : this.H(x, z);
    for (const f of this.floors) {
      const dx = x - f.x, dz = z - f.z;
      const lx = dx * f.c - dz * f.s, lz = dx * f.s + dz * f.c;
      if (Math.abs(lx) > f.hx || Math.abs(lz) > f.hz) continue;
      const t = (lz + f.hz) / (2 * f.hz);
      const h = f.yA + (f.yB - f.yA) * t;
      if (h <= y + 0.5 && h > best) best = h;
    }
    return best;
  }

  // empurra 'p' (Vector3, pés) para fora das paredes; r = raio, hgt = altura do corpo
  collide(p, r, hgt = 1.8) {
    let hit = false;
    for (let pass = 0; pass < 2; pass++) {
      for (const c of this.colliders) {
        if (p.y + hgt < c.y0 || p.y >= c.y1 - 0.45) continue;
        if (c.t === 1) {
          const dx = p.x - c.x, dz = p.z - c.z, rr = r + c.r;
          const d2 = dx * dx + dz * dz;
          if (d2 >= rr * rr) continue;
          const d = Math.sqrt(d2) || 0.0001;
          p.x = c.x + (dx / d) * rr;
          p.z = c.z + (dz / d) * rr;
          hit = true;
        } else {
          const dx = p.x - c.x, dz = p.z - c.z;
          if (Math.abs(dx) > c.hx + c.hz + r + 0.5 || Math.abs(dz) > c.hx + c.hz + r + 0.5) continue;
          const lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
          const qx = Math.max(-c.hx, Math.min(c.hx, lx)), qz = Math.max(-c.hz, Math.min(c.hz, lz));
          let px = lx - qx, pz = lz - qz;
          let d = Math.hypot(px, pz);
          let nlx, nlz;
          if (d === 0) {
            const ox = c.hx - Math.abs(lx), oz = c.hz - Math.abs(lz);
            if (ox < oz) { nlx = Math.sign(lx) * (c.hx + r); nlz = lz; } else { nlx = lx; nlz = Math.sign(lz) * (c.hz + r); }
          } else if (d < r) {
            nlx = qx + (px / d) * r; nlz = qz + (pz / d) * r;
          } else continue;
          p.x = c.x + nlx * c.c + nlz * c.s;
          p.z = c.z - nlx * c.s + nlz * c.c;
          hit = true;
        }
      }
    }
    return hit;
  }

  // linha de visão simples (amostra as paredes altas)
  blocked(ax, ay, az, bx, by, bz) {
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.6);
    const p = new THREE.Vector3();
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      p.set(ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t);
      for (const c of this.colliders) {
        if (p.y < c.y0 || p.y > c.y1) continue;
        if (c.t === 1) { if ((p.x - c.x) ** 2 + (p.z - c.z) ** 2 < c.r * c.r) return true; }
        else {
          const dx = p.x - c.x, dz = p.z - c.z;
          const lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
          if (Math.abs(lx) < c.hx && Math.abs(lz) < c.hz) return true;
        }
      }
    }
    return false;
  }

  // ---------- luzes (as 6 mais próximas vão para o shader) ----------
  updateLights(cam, t) {
    for (const L of this.lights) {
      let k = L.on ? 1 : 0;
      if (L.flicker && L.on) {
        const s = L.seed;
        k *= 1 - L.flicker * (0.5 + 0.5 * Math.sin(t * 13.1 + s) * Math.sin(t * 7.3 + s * 2) + 0.25 * Math.sin(t * 31 + s));
      }
      L.color.copy(L.base).multiplyScalar(k);
      L.d = L.pos.distanceTo(cam) - L.range * 0.5;
    }
    const list = this.lights.filter((L) => L.on).sort((a, b) => a.d - b.d);
    for (let i = 0; i < MAX_LIGHTS; i++) {
      const L = list[i];
      if (L) {
        shared.uLightPos.value[i].copy(L.pos);
        shared.uLightColor.value[i].copy(L.color);
        shared.uLightRange.value[i] = L.range;
      } else {
        shared.uLightPos.value[i].set(0, -999, 0);
        shared.uLightColor.value[i].setRGB(0, 0, 0);
        shared.uLightRange.value[i] = 1;
      }
    }
  }

  update(dt, t, cam) {
    for (const u of this.updaters) u(dt, t, cam);
    this.updateLights(cam.position, t);
  }
}

// malha avulsa com o material do mundo (para coisas que se mexem)
export function meshOf(world, key, geo) {
  return new THREE.Mesh(prep(geo), world.mat(key));
}
