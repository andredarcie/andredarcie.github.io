// gore.js — sangue em sprites quadrados, poças no chão e pedaços de corpo voando.
import * as THREE from 'three';
import { makePointsMat, makeMat } from './ps1.js';

const BLOOD = [[0.42, 0.02, 0.02], [0.56, 0.04, 0.03], [0.3, 0.01, 0.01], [0.66, 0.07, 0.05], [0.22, 0.0, 0.0]];

class PointPool {
  constructor(scene, n, additive) {
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.grav = new Float32Array(n);
    this.drag = new Float32Array(n);
    this.flag = new Uint8Array(n); // 1 = vira mancha ao bater no chão
    this.next = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    this.points = new THREE.Points(g, makePointsMat(additive));
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  spawn(x, y, z, vx, vy, vz, c, size, life, grav = 9.8, drag = 0, flag = 0) {
    const i = this.next;
    this.next = (this.next + 1) % this.n;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 3] = c[0]; this.col[i * 3 + 1] = c[1]; this.col[i * 3 + 2] = c[2];
    this.size[i] = size; this.life[i] = life; this.grav[i] = grav; this.drag[i] = drag; this.flag[i] = flag;
  }
}

export class Gore {
  constructor(scene, world) {
    this.scene = scene;
    this.W = world;
    // poucos sprites, como o PS1 aguentava (cada um custa um polígono)
    this.p = new PointPool(scene, 700, false);
    this.a = new PointPool(scene, 260, true);
    this.gibs = [];
    this.emitters = [];
    this.decalBudget = 0;
    // poças dinâmicas: um anel de quads por textura de sangue
    this.decals = [];
    for (let k = 0; k < 3; k++) {
      const n = 90;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 18), 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 18).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 12), 2).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 18).fill(1), 3));
      const m = new THREE.Mesh(g, world.mat('blood' + (k + 1)));
      m.frustumCulled = false;
      m.layers.set(2);
      m.renderOrder = 5;
      scene.add(m);
      this.decals.push({ g, n, next: 0, mesh: m });
    }
  }

  blood(x, y, z, vx, vy, vz, size = 0.05, life = 2.5) {
    this.p.spawn(x, y, z, vx, vy, vz, BLOOD[(Math.random() * BLOOD.length) | 0], size, life, 9.8, 0.4, 1);
  }

  // jato de sangue: direção + abertura
  spray(p, dir, n, o = {}) {
    const sp = o.speed ?? 3.5, spread = o.spread ?? 0.6;
    for (let i = 0; i < n; i++) {
      const s = sp * (0.35 + Math.random() * 0.9);
      const vx = dir.x * s + (Math.random() - 0.5) * spread * sp;
      const vy = dir.y * s + (Math.random() - 0.3) * spread * sp;
      const vz = dir.z * s + (Math.random() - 0.5) * spread * sp;
      this.blood(p.x + (Math.random() - 0.5) * 0.1, p.y + (Math.random() - 0.5) * 0.1, p.z + (Math.random() - 0.5) * 0.1, vx, vy, vz, (o.size ?? 0.06) * (0.6 + Math.random() * 0.9), 2 + Math.random());
    }
  }

  dust(p, n, c = [0.38, 0.35, 0.3], sp = 1.2) {
    for (let i = 0; i < n; i++) {
      this.p.spawn(p.x + (Math.random() - 0.5) * 0.6, p.y + Math.random() * 0.3, p.z + (Math.random() - 0.5) * 0.6,
        (Math.random() - 0.5) * sp, Math.random() * sp * 1.2, (Math.random() - 0.5) * sp, c.map((v) => v * (0.7 + Math.random() * 0.5)), 0.05 + Math.random() * 0.06, 0.8 + Math.random() * 0.8, 3, 1.5, 0);
    }
  }

  sparks(p, n, dir) {
    for (let i = 0; i < n; i++) {
      const s = 2 + Math.random() * 4;
      this.a.spawn(p.x, p.y, p.z, dir.x * s + (Math.random() - 0.5) * 4, dir.y * s + Math.random() * 3, dir.z * s + (Math.random() - 0.5) * 4,
        [1, 0.75 + Math.random() * 0.2, 0.35], 0.025 + Math.random() * 0.02, 0.25 + Math.random() * 0.3, 12, 0);
    }
  }

  glow(x, y, z, c, size, life, vy = 0.3) {
    this.a.spawn(x, y, z, (Math.random() - 0.5) * 0.2, vy, (Math.random() - 0.5) * 0.2, c, size, life, -0.2, 0.5);
  }

  decal(x, z, size, y = null) {
    const k = (Math.random() * 3) | 0;
    const D = this.decals[k];
    const i = D.next;
    D.next = (D.next + 1) % D.n;
    const P = D.g.attributes.position.array, U = D.g.attributes.uv.array;
    const rot = Math.random() * 6.28, c = Math.cos(rot) * size / 2, s = Math.sin(rot) * size / 2;
    const base = y ?? this.W.groundAt(x, z, 50);
    const cs = [[-c + s, -s - c, 0, 0], [c + s, s - c, 1, 0], [c - s, s + c, 1, 1], [-c - s, -s + c, 0, 1]].map(([dx, dz, u, v]) => {
      const px = x + dx, pz = z + dz;
      let py = y === null ? this.W.groundAt(px, pz, base + 0.6) : base;
      if (Math.abs(py - base) > 0.4) py = base;
      return [px, py + 0.025, pz, u, v];
    });
    const order = [0, 2, 1, 0, 3, 2];
    order.forEach((o, j) => {
      const v = cs[o];
      P[(i * 6 + j) * 3] = v[0]; P[(i * 6 + j) * 3 + 1] = v[1]; P[(i * 6 + j) * 3 + 2] = v[2];
      U[(i * 6 + j) * 2] = v[3]; U[(i * 6 + j) * 2 + 1] = v[4];
    });
    D.g.attributes.position.needsUpdate = true;
    D.g.attributes.uv.needsUpdate = true;
  }

  // pedaço voando (cabeça, braço...): o objeto já está na cena com a pose do mundo
  gib(obj, vel, spin, bleed = 1.2) {
    this.gibs.push({ obj, v: vel.clone(), w: spin.clone(), t: 0, rest: false, bleed, bounced: 0 });
  }

  // jorro preso a um osso (pescoço decepado)
  emitter(obj, off, dir, dur, rate) {
    this.emitters.push({ obj, off: off.clone(), dir: dir.clone(), t: 0, dur, rate, acc: 0 });
  }

  clear() {
    for (const g of this.gibs) g.obj.parent?.remove(g.obj);
    this.gibs.length = 0;
    this.emitters.length = 0;
    for (const P of [this.p, this.a]) P.size.fill(0);
    for (const D of this.decals) { D.g.attributes.position.array.fill(0); D.g.attributes.position.needsUpdate = true; }
  }

  update(dt) {
    this.time = (this.time || 0) + dt;
    this.decalBudget = Math.min(6, this.decalBudget + dt * 14);
    for (const P of [this.p, this.a]) {
      const { pos, vel, life, size, grav, drag, flag } = P;
      for (let i = 0; i < P.n; i++) {
        if (size[i] <= 0) continue;
        life[i] -= dt;
        if (life[i] <= 0) { size[i] = 0; continue; }
        const k = 1 - Math.min(1, drag[i] * dt);
        vel[i * 3] *= k; vel[i * 3 + 2] *= k;
        vel[i * 3 + 1] -= grav[i] * dt;
        pos[i * 3] += vel[i * 3] * dt;
        pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
        pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        if (vel[i * 3 + 1] < 0 && grav[i] > 1) {
          const gy = this.W.H(pos[i * 3], pos[i * 3 + 2]);
          if (pos[i * 3 + 1] < gy || (flag[i] && pos[i * 3 + 1] < this.W.groundAt(pos[i * 3], pos[i * 3 + 2], pos[i * 3 + 1] + 0.2))) {
            const g = this.W.groundAt(pos[i * 3], pos[i * 3 + 2], pos[i * 3 + 1] + 0.3);
            if (pos[i * 3 + 1] <= g + 0.01) {
              if (flag[i] && this.decalBudget >= 1 && Math.random() < 0.18) {
                this.decalBudget -= 1;
                this.decal(pos[i * 3], pos[i * 3 + 2], 0.22 + Math.random() * 0.35);
              }
              size[i] = 0;
            }
          }
        }
      }
      P.geo.attributes.position.needsUpdate = true;
      P.geo.attributes.color.needsUpdate = true;
      P.geo.attributes.size.needsUpdate = true;
    }
    const tmp = new THREE.Vector3(), d = new THREE.Vector3();
    for (const e of this.emitters) {
      e.t += dt;
      if (e.t > e.dur || !e.obj.parent) continue;
      const fade = 1 - e.t / e.dur;
      e.acc += e.rate * dt * (0.4 + 0.6 * fade);
      e.obj.updateWorldMatrix(true, false);
      tmp.copy(e.off).applyMatrix4(e.obj.matrixWorld);
      d.copy(e.dir).transformDirection(e.obj.matrixWorld);
      const pulse = 0.6 + 0.4 * Math.sin(e.t * 14);
      while (e.acc >= 1) {
        e.acc -= 1;
        const s = (2.2 + Math.random() * 2.2) * pulse * (0.4 + 0.6 * fade);
        this.blood(tmp.x, tmp.y, tmp.z, d.x * s + (Math.random() - 0.5) * 0.8, d.y * s + (Math.random() - 0.5) * 0.5, d.z * s + (Math.random() - 0.5) * 0.8, 0.04 + Math.random() * 0.03);
      }
    }
    this.emitters = this.emitters.filter((e) => e.t <= e.dur);
    for (const g of this.gibs) {
      if (g.rest) continue;
      g.t += dt;
      g.v.y -= 16 * dt;
      const o = g.obj;
      o.position.addScaledVector(g.v, dt);
      o.rotation.x += g.w.x * dt; o.rotation.y += g.w.y * dt; o.rotation.z += g.w.z * dt;
      if (g.bleed > 0 && g.t < g.bleed && Math.random() < 0.7) this.blood(o.position.x, o.position.y, o.position.z, g.v.x * 0.2, g.v.y * 0.2, g.v.z * 0.2, 0.035, 1.5);
      const gy = this.W.groundAt(o.position.x, o.position.z, o.position.y + 0.3) + 0.07;
      if (o.position.y < gy) {
        o.position.y = gy;
        // pedaço batendo no chão: carne faz tapa molhado, osso quica seco (no máximo um a cada 60 ms)
        const imp = -g.v.y;
        if (this.sound && imp > 1.5 && g.bounced < 3 && this.time - (this.lastLand || -1) > 0.06) {
          this.lastLand = this.time;
          this.sound.play(g.bleed > 0 ? 'gibLand' : 'boneLand', o.position, { vol: Math.min(1, imp / 7) * (g.bounced ? 0.5 : 1), range: 20 });
        }
        if (g.bounced < 1) { this.decal(o.position.x, o.position.z, 0.5 + Math.random() * 0.4); }
        g.bounced++;
        g.v.y = -g.v.y * 0.28;
        g.v.x *= 0.55; g.v.z *= 0.55;
        g.w.multiplyScalar(0.5);
        if (g.v.lengthSq() < 0.3 || g.bounced > 4) g.rest = true;
      }
      if (o.position.y < -60) g.rest = true;
    }
  }
}
