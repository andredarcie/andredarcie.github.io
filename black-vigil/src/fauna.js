// fauna.js — o que ainda vive aqui: corvos bicando os mortos, moscas, cinza caindo do céu.
import * as THREE from 'three';
import { prep } from './geo.js';
import { makePointsMat } from './ps1.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const BLACK = [0.13, 0.13, 0.15];

class Crow {
  constructor(game, spot) {
    this.g = game;
    this.spot = spot;
    const W = game.world;
    const grp = new THREE.Group();
    const add = (geo, key, x, y, z, parent = grp, color = BLACK) => {
      const m = new THREE.Mesh(prep(geo, color), W.mat(key));
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };
    add(new THREE.BoxGeometry(0.13, 0.12, 0.27), 'cloth', 0, 0.12, 0);
    this.head = new THREE.Group();
    this.head.position.set(0, 0.19, 0.12);
    grp.add(this.head);
    add(new THREE.BoxGeometry(0.09, 0.09, 0.1), 'cloth', 0, 0.02, 0.02, this.head);
    const beak = new THREE.ConeGeometry(0.022, 0.09, 4);
    beak.rotateX(Math.PI / 2);
    add(beak, 'iron', 0, 0.01, 0.11, this.head, [0.35, 0.33, 0.3]);
    add(new THREE.BoxGeometry(0.1, 0.02, 0.14), 'cloth', 0, 0.11, -0.19);
    this.wings = [];
    for (const s of [-1, 1]) {
      const w = new THREE.Group();
      w.position.set(s * 0.06, 0.16, 0.02);
      grp.add(w);
      add(new THREE.BoxGeometry(0.3, 0.015, 0.15), 'cloth', s * 0.15, 0, 0, w);
      this.wings.push([w, s]);
    }
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.012, 0.08, 0.012), 'iron', s * 0.03, 0.03, 0, grp, [0.3, 0.28, 0.25]);
    this.obj = grp;
    game.scene.add(grp);
    this.reset();
  }

  reset() {
    const s = this.spot;
    const y = s.y ?? this.g.world.groundAt(s.x, s.z, 20) + 0.25;
    this.obj.position.set(s.x, y, s.z);
    this.obj.rotation.set(0, Math.random() * 6.28, 0);
    this.obj.visible = true;
    this.fly = -1;
    this.vel = V(0, 0, 0);
    this.peck = Math.random() * 3;
    for (const [w] of this.wings) w.rotation.z = 0;
  }

  update(dt, t) {
    const P = this.g.player;
    if (!this.obj.visible) return;
    if (this.fly < 0) {
      this.peck -= dt;
      const k = this.peck < 0.35 && this.peck > 0 ? Math.sin((0.35 - this.peck) / 0.35 * Math.PI) : 0;
      this.head.rotation.x = 0.9 * k;
      if (this.peck < 0) this.peck = 0.6 + Math.random() * 2.2;
      for (const [w, s] of this.wings) w.rotation.z = s * -0.15;
      if (P.pos.distanceTo(this.obj.position) < 6.5 || P.vel.lengthSq() > 25 && P.pos.distanceTo(this.obj.position) < 11) {
        this.fly = 0;
        const away = this.obj.position.clone().sub(P.pos).setY(0).normalize();
        this.vel.set(away.x * 4 + (Math.random() - 0.5) * 2, 3.5 + Math.random() * 1.5, away.z * 4 + (Math.random() - 0.5) * 2);
        this.obj.rotation.y = Math.atan2(this.vel.x, this.vel.z);
        if (Math.random() < 0.7) this.g.sound.play('crow', this.obj.position, { range: 40 });
        this.g.sound.play('flap', this.obj.position, { range: 24, vol: 0.8 });
      }
    } else {
      this.fly += dt;
      this.vel.y += dt * 0.8;
      this.obj.position.addScaledVector(this.vel, dt);
      const f = Math.sin(t * 26 + this.spot.x);
      for (const [w, s] of this.wings) w.rotation.z = s * f * 0.9;
      this.obj.rotation.x = -0.3;
      if (this.fly > 7) this.obj.visible = false;
    }
  }
}

export class Fauna {
  constructor(game, crowSpots) {
    this.g = game;
    this.crows = crowSpots.map((s) => new Crow(game, s));
    // moscas: enxames sobre os mortos
    this.swarms = [[-30.5, 39.2, 0.6], [0, -29.4, 1.6], [-28.5, -3, -2.5], [3.6, 4.4, 0.2], [-24, 31.4, 2.4]];
    const nPer = 14, n = this.swarms.length * nPer;
    this.flyPos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3).fill(0.05);
    const size = new Float32Array(n).fill(0.018);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.flyPos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(size, 1));
    this.flyGeo = g;
    const pts = new THREE.Points(g, makePointsMat(false));
    pts.frustumCulled = false;
    game.scene.add(pts);
    this.nPer = nPer;
    this.seeds = Array.from({ length: n }, () => [Math.random() * 6, Math.random() * 6, 1 + Math.random() * 2]);
    // cinza caindo
    const na = 140;
    this.ash = new Float32Array(na * 3);
    for (let i = 0; i < na; i++) { this.ash[i * 3] = (Math.random() - 0.5) * 34; this.ash[i * 3 + 1] = Math.random() * 16 - 4; this.ash[i * 3 + 2] = (Math.random() - 0.5) * 34; }
    const ac = new Float32Array(na * 3);
    for (let i = 0; i < na; i++) { const k = 0.32 + Math.random() * 0.2; ac[i * 3] = k; ac[i * 3 + 1] = k * 0.98; ac[i * 3 + 2] = k * 0.95; }
    const as = new Float32Array(na).map(() => 0.02 + Math.random() * 0.025);
    const ag = new THREE.BufferGeometry();
    this.ashPos = new Float32Array(na * 3);
    ag.setAttribute('position', new THREE.BufferAttribute(this.ashPos, 3).setUsage(THREE.DynamicDrawUsage));
    ag.setAttribute('color', new THREE.BufferAttribute(ac, 3));
    ag.setAttribute('size', new THREE.BufferAttribute(as, 1));
    this.ashGeo = ag;
    const ap = new THREE.Points(ag, makePointsMat(false));
    ap.frustumCulled = false;
    game.scene.add(ap);
  }

  reset() { for (const c of this.crows) c.reset(); }

  update(dt, t, cam) {
    for (const c of this.crows) c.update(dt, t);
    let i = 0;
    for (const [sx, sz, sy] of this.swarms) {
      for (let k = 0; k < this.nPer; k++, i++) {
        const [a, b, sp] = this.seeds[i];
        this.flyPos[i * 3] = sx + Math.sin(t * sp * 2.1 + a) * 0.7 + Math.sin(t * 7 + b) * 0.08;
        this.flyPos[i * 3 + 1] = sy + 0.5 + Math.sin(t * sp * 1.7 + b) * 0.35;
        this.flyPos[i * 3 + 2] = sz + Math.cos(t * sp * 1.9 + a * 1.3) * 0.7;
      }
    }
    this.flyGeo.attributes.position.needsUpdate = true;
    const A = this.ash, P = this.ashPos, n = A.length / 3;
    const wind = Math.sin(t * 0.2) * 0.4 + 0.3;
    for (let j = 0; j < n; j++) {
      A[j * 3] += (wind + Math.sin(t + j) * 0.15) * dt;
      A[j * 3 + 1] -= (0.35 + (j % 5) * 0.05) * dt;
      A[j * 3 + 2] += Math.cos(t * 0.7 + j) * 0.12 * dt;
      // embrulha num cubo em volta da câmera
      const wrap = (v, c, h) => { let d = v - c; d = ((d + h) % (2 * h) + 2 * h) % (2 * h) - h; return c + d; };
      P[j * 3] = wrap(A[j * 3], cam.position.x, 17);
      P[j * 3 + 1] = wrap(A[j * 3 + 1], cam.position.y + 3, 8);
      P[j * 3 + 2] = wrap(A[j * 3 + 2], cam.position.z, 17);
    }
    this.ashGeo.attributes.position.needsUpdate = true;
  }
}
