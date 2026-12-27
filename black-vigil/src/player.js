// player.js — primeira pessoa como no Skyrim: espada na direita, escudo na esquerda,
// ataque (segurar = ataque forte), bloqueio, estamina, frasco de cura, cair e morrer.
import * as THREE from 'three';
import { prep } from './geo.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = (t) => t * t * (3 - 2 * t);
const lerpA = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// poses do braço da espada (posição e rotação no espaço da câmera)
const IDLE = { p: [0.33, -0.45, -0.5], r: [0, 0, 0] };
const SW = {
  A: { keys: [[0, IDLE], [0.13, { p: [0.47, -0.15, -0.42], r: [0.1, -0.6, -1.05] }], [0.28, { p: [-0.32, -0.38, -0.62], r: [-0.5, 0.5, 1.5] }], [0.6, IDLE]], hit: [0.14, 0.26], cost: 16, dmg: 24, reach: 2.35, arc: 0.95, len: 0.6 },
  B: { keys: [[0, IDLE], [0.12, { p: [-0.14, -0.1, -0.45], r: [0.1, 0.45, 1.2] }], [0.27, { p: [0.5, -0.42, -0.6], r: [-0.4, -0.5, -1.6] }], [0.6, IDLE]], hit: [0.13, 0.25], cost: 16, dmg: 24, reach: 2.35, arc: 0.95, len: 0.6 },
  P: { keys: [[0, { p: [0.22, -0.05, -0.34], r: [0.9, 0, 0.1] }], [0.12, { p: [0.18, 0.04, -0.27], r: [1.25, 0, 0.12] }], [0.27, { p: [0.04, -0.5, -0.7], r: [-1.55, 0, 0.05] }], [0.75, IDLE]], hit: [0.14, 0.28], cost: 32, dmg: 52, reach: 2.55, arc: 0.6, len: 0.75 },
};
const CHARGE = { p: [0.22, -0.05, -0.34], r: [0.9, 0, 0.1] };

function sample(keys, t) {
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, a] = keys[i], [t1, b] = keys[i + 1];
    if (t <= t1) {
      const k = ease(Math.max(0, Math.min(1, (t - t0) / (t1 - t0))));
      return { p: lerpA(a.p, b.p, k), r: lerpA(a.r, b.r, k) };
    }
  }
  return keys[keys.length - 1][1];
}

export class Player {
  constructor(game) {
    this.g = game;
    const cam = new THREE.PerspectiveCamera(62, 4 / 3, 0.05, 420);
    cam.rotation.order = 'YXZ';
    this.cam = cam;
    this.pos = V(0, 0, 0);
    this.vel = V(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0;
    this.maxHp = 100; this.hp = 100; this.hpGhost = 100;
    this.maxSt = 100; this.st = 100; this.stDelay = 0;
    this.draughts = 3; this.maxDraughts = 3;
    this.marrow = 0;
    this.onGround = true;
    this.bob = 0; this.bobAmt = 0; this.stepPhase = 0;
    this.shake = 0; this.tilt = 0; this.land = 0;
    this.attack = null; this.charge = -1; this.queued = false; this.comboFlip = false;
    this.block = 0; this.blocking = false;
    this.drink = -1;
    this.stagger = 0;
    this.dead = false; this.deathT = 0;
    this.hitStop = 0;
    this.buildViewmodel();
  }

  buildViewmodel() {
    const W = this.g.world;
    const add = (parent, geo, key, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, color) => {
      const m = new THREE.Mesh(prep(geo, color), W.mat(key));
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.layers.set(1);
      m.frustumCulled = false;
      parent.add(m);
      return m;
    };
    // braço direito + espada
    const armR = new THREE.Group();
    this.cam.add(armR);
    this.armR = armR;
    const fore = new THREE.CylinderGeometry(0.048, 0.06, 0.55, 6);
    fore.translate(0, -0.275, 0);
    const foreDir = V(0.32, -0.42, 0.85).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), foreDir);
    const fm = add(armR, fore, 'iron');
    fm.quaternion.copy(q);
    const cuff = new THREE.CylinderGeometry(0.062, 0.062, 0.08, 6);
    cuff.translate(0, -0.08, 0);
    add(armR, cuff, 'leather').quaternion.copy(q);
    add(armR, new THREE.BoxGeometry(0.085, 0.09, 0.11), 'leather', 0.0, -0.01, 0.01);
    add(armR, new THREE.BoxGeometry(0.03, 0.05, 0.07), 'leather', -0.05, 0.0, -0.02, 0, 0, 0.3);
    const sword = new THREE.Group();
    sword.rotation.set(-0.95, 0, 0.18);
    armR.add(sword);
    this.sword = sword;
    add(sword, new THREE.CylinderGeometry(0.018, 0.02, 0.16, 6), 'leather', 0, 0.0, 0);
    add(sword, new THREE.SphereGeometry(0.03, 5, 4), 'iron', 0, -0.1, 0);
    add(sword, new THREE.BoxGeometry(0.24, 0.032, 0.045), 'iron', 0, 0.09, 0);
    const blade = new THREE.BoxGeometry(0.052, 0.74, 0.014, 1, 4, 1);
    blade.translate(0, 0.48, 0);
    const bp = blade.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const y = bp.getY(i);
      const k = 1 - Math.max(0, (y - 0.68) / 0.17) * 0.85;
      bp.setX(i, bp.getX(i) * k);
    }
    add(sword, blade, 'steel');
    add(sword, new THREE.BoxGeometry(0.012, 0.52, 0.017), 'iron', 0, 0.41, 0);
    // braço esquerdo + escudo
    const armL = new THREE.Group();
    this.cam.add(armL);
    this.armL = armL;
    const foreL = fore.clone();
    const ql = new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), V(-0.3, -0.45, 0.85).normalize());
    add(armL, foreL, 'iron').quaternion.copy(ql);
    const shield = new THREE.Group();
    armL.add(shield);
    this.shield = shield;
    const sh = new THREE.Shape();
    sh.moveTo(-0.26, 0.3); sh.lineTo(0.26, 0.3); sh.lineTo(0.26, -0.02); sh.quadraticCurveTo(0.22, -0.26, 0, -0.38); sh.quadraticCurveTo(-0.22, -0.26, -0.26, -0.02); sh.lineTo(-0.26, 0.3);
    const sg = new THREE.ExtrudeGeometry(sh, { depth: 0.035, bevelEnabled: false, curveSegments: 3 });
    const suv = sg.attributes.uv;
    for (let i = 0; i < suv.count; i++) suv.setXY(i, suv.getX(i) * 1.4 + 0.5, suv.getY(i) * 1.4 + 0.5);
    add(shield, sg, 'wood', 0, 0, 0, 0, 0, 0, [0.7, 0.62, 0.58]);
    for (const [x, y, w, h] of [[0, 0.305, 0.54, 0.035], [0.265, 0.14, 0.03, 0.34], [-0.265, 0.14, 0.03, 0.34]]) add(shield, new THREE.BoxGeometry(w, h, 0.05), 'iron', x, y, 0.02);
    add(shield, new THREE.SphereGeometry(0.07, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), 'iron', 0, 0.04, 0.035, Math.PI / 2);
    add(shield, new THREE.BoxGeometry(0.03, 0.5, 0.012), 'clothBlood', 0, 0.02, 0.037);
    add(shield, new THREE.BoxGeometry(0.4, 0.03, 0.012), 'clothBlood', 0, 0.12, 0.037);
    // frasco de sebo (aparece ao beber)
    const vial = new THREE.Group();
    armL.add(vial);
    vial.visible = false;
    this.vial = vial;
    add(vial, new THREE.CylinderGeometry(0.035, 0.045, 0.12, 6), 'iron', 0, 0.02, 0, 0, 0, 0, [1.5, 1.1, 0.5]);
    add(vial, new THREE.CylinderGeometry(0.015, 0.02, 0.05, 5), 'wood', 0, 0.1, 0);
    this.applyArms(IDLE, 0, 0);
  }

  applyArms(r, blockK, dt) {
    this.armR.position.set(r.p[0], r.p[1], r.p[2]);
    this.armR.rotation.set(r.r[0], r.r[1], r.r[2]);
    const idleL = { p: [-0.48, -0.6, -0.56], r: [0.35, 0.85, 0.22] };
    const blk = { p: [-0.2, -0.32, -0.64], r: [0.08, 0.32, 0.06] };
    const dr = this.drink >= 0 ? Math.sin(Math.min(1, this.drink / 1.3) * Math.PI) : 0;
    const drk = { p: [-0.06, -0.14, -0.3], r: [0.9, 0.2, -0.3] };
    let p = lerpA(idleL.p, blk.p, ease(blockK)), q = lerpA(idleL.r, blk.r, ease(blockK));
    if (dr > 0) { p = lerpA(p, drk.p, dr); q = lerpA(q, drk.r, dr); }
    this.armL.position.set(p[0], p[1], p[2]);
    this.armL.rotation.set(q[0], q[1], q[2]);
    this.shield.visible = this.drink < 0;
    this.vial.visible = this.drink >= 0;
    this.shield.position.set(0.02, 0.1, -0.06);
    this.shield.rotation.set(0, 0, 0);
    this.shield.scale.setScalar(0.78);
  }

  spawnAt(x, y, z, yaw) {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = 0;
    this.hp = this.maxHp; this.hpGhost = this.maxHp;
    this.st = this.maxSt;
    this.dead = false; this.deathT = 0;
    this.attack = null; this.charge = -1; this.drink = -1; this.stagger = 0;
    this.cam.rotation.z = 0;
  }

  get eye() { return V(this.pos.x, this.pos.y + 1.62, this.pos.z); }
  get forward() { return V(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }

  look(dx, dy) {
    if (this.dead) return;
    this.yaw -= dx * 0.0022;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy * 0.0022));
  }

  attackPress() {
    if (this.dead || this.drink >= 0 || this.stagger > 0) return;
    if (this.attack) { if (this.attack.t > this.attack.def.len - 0.32 && this.attack.type !== 'P') this.queued = true; return; }
    if (this.st <= 0) return;
    this.charge = 0;
    // o braço puxando a espada para trás: a armadura mexe
    this.g.sound.play('armor', null, { vol: 0.3, pitch: 0.92 });
  }

  attackRelease() {
    if (this.charge >= 0 && !this.attack) {
      this.charge = -1;
      this.startAttack(this.comboFlip ? 'B' : 'A');
    }
  }

  startAttack(type) {
    const def = SW[type];
    this.attack = { type, def, t: 0, hitDone: false };
    if (type !== 'P') this.comboFlip = !this.comboFlip;
    this.st -= def.cost;
    this.stDelay = 0.9;
    this.g.sound.play('swing', null, { heavy: type === 'P', vol: 0.8 });
    // o ar saindo no golpe: sempre no forte, às vezes nos rápidos
    if (type === 'P' || Math.random() < 0.3) this.g.sound.play('pEffort', null, { vol: type === 'P' ? 0.85 : 0.55 });
  }

  // golpe recebido: devolve true se bloqueou
  hurt(dmg, from, o = {}) {
    if (this.dead || this.g.mode !== 'play') return false;
    const toEnemy = V(from.x - this.pos.x, 0, from.z - this.pos.z).normalize();
    const facing = this.forward.dot(toEnemy);
    if (this.blocking && facing > 0.3) {
      const cost = dmg * (o.heavy ? 2.4 : 1.5);
      this.st -= cost;
      this.stDelay = 1.0;
      this.g.sound.play(o.heavy ? 'shieldHitHeavy' : 'shieldHit', null, { vol: 0.95 });
      const sp = this.eye.addScaledVector(this.forward, 0.6);
      this.g.gore.sparks(sp, 14, toEnemy.clone().multiplyScalar(-1));
      this.shake = Math.max(this.shake, o.heavy ? 0.5 : 0.25);
      this.vel.addScaledVector(toEnemy, o.heavy ? -4 : -2);
      if (this.st < 0) {
        this.stagger = 0.9;
        this.block = 0;
        this.blocking = false;
        this.g.sound.play('guardBreak', null, { vol: 1 });
        this.takeDamage(dmg * 0.5, toEnemy);
        this.g.hud.message('Your guard is broken');
      } else this.takeDamage(dmg * 0.08, toEnemy, true);
      return true;
    }
    this.takeDamage(dmg, toEnemy);
    this.vel.addScaledVector(toEnemy, o.heavy ? -6 : -3);
    if (o.heavy) this.stagger = 0.5;
    return false;
  }

  takeDamage(d, dir, soft = false) {
    this.hp -= d;
    if (!soft) {
      this.shake = Math.max(this.shake, 0.35 + d / 60);
      this.tilt = (Math.random() < 0.5 ? -1 : 1) * (0.06 + d / 300);
      this.g.redFlash = Math.min(1, 0.45 + d / 50);
      this.g.hud.splatter(d);
      // a pancada pega na armadura, a carne sente por baixo, e ele geme
      this.g.sound.play('hitArmor', null, { vol: Math.min(1, 0.7 + d / 80) });
      this.g.sound.play('hitFlesh', null, { vol: 0.35 });
      this.g.sound.play('pHurt', null, { vol: 0.85, delay: 0.03 });
      const e = this.eye;
      this.g.gore.spray(e.add(V(0, -0.4, 0)), V(-dir.x, 0.4, -dir.z), 16, { speed: 2.5 });
      this.attack = this.attack && this.attack.t > this.attack.def.hit[0] ? this.attack : null;
      this.charge = -1;
    }
    if (this.hp <= 0) this.die('blade');
  }

  die(cause) {
    if (this.dead) return;
    this.hp = 0;
    this.dead = true;
    this.deathT = 0;
    this.attack = null; this.drink = -1;
    this.g.onPlayerDeath(cause);
  }

  drinkPress() {
    if (this.dead || this.drink >= 0 || this.attack || this.draughts <= 0 || this.stagger > 0) {
      if (this.draughts <= 0 && !this.dead) { this.g.hud.message('No tallow left'); this.g.sound.play('flaskEmpty', null, { vol: 0.8 }); }
      return;
    }
    this.drink = 0;
    this.healed = false;
    this.draughts--;
    // rolha, goles e a cura subindo (ela toca no update, quando a vida começa a voltar)
    this.g.sound.play('cork', null, { vol: 0.8, delay: 0.12 });
    this.g.sound.play('drink', null, { delay: 0.35, vol: 0.7 });
    this.g.sound.play('armor', null, { vol: 0.3 });
  }

  update(dt, inp) {
    const W = this.g.world;
    if (this.hitStop > 0) { this.hitStop -= dt; dt *= 0.08; }
    const t = this.g.time;

    if (this.dead) {
      this.deathT += dt;
      const k = Math.min(1, this.deathT / 1.1);
      const gy = W.groundAt(this.pos.x, this.pos.z, this.pos.y + 1);
      if (gy > -500) this.pos.y = Math.max(gy, this.pos.y - dt * 2);
      else this.pos.y -= dt * 18;
      this.cam.position.set(this.pos.x, this.pos.y + 1.62 - ease(k) * 1.35, this.pos.z);
      this.cam.rotation.set(this.pitch * (1 - k) - k * 0.25, this.yaw, ease(k) * 1.1);
      this.armR.visible = this.armL.visible = false;
      return;
    }
    this.armR.visible = this.armL.visible = true;

    // ---- estamina, cura ----
    if (this.stDelay > 0) this.stDelay -= dt;
    else this.st = Math.min(this.maxSt, this.st + dt * (this.blocking ? 14 : 34));
    this.hpGhost += (this.hp - this.hpGhost) * Math.min(1, dt * 1.6);
    if (this.hpGhost < this.hp) this.hpGhost = this.hp;
    if (this.drink >= 0) {
      this.drink += dt;
      if (this.drink > 0.75 && !this.healed) { this.healed = true; this.g.sound.play('heal', null, { vol: 0.8 }); }
      if (this.drink > 0.75 && this.drink < 1.15) this.hp = Math.min(this.maxHp, this.hp + dt * 120);
      if (this.drink > 1.35) this.drink = -1;
    }
    if (this.stagger > 0) this.stagger -= dt;

    // ---- bloqueio ----
    const wantBlock = inp.block && !this.attack && this.drink < 0 && this.stagger <= 0 && this.charge < 0;
    this.block += ((wantBlock ? 1 : 0) - this.block) * Math.min(1, dt * 14);
    const wasBlocking = this.blocking;
    this.blocking = wantBlock && this.block > 0.6;
    if (this.blocking && !wasBlocking) this.g.sound.play('shieldUp', null, { vol: 0.75 });

    // ---- ataque ----
    if (this.charge >= 0) {
      this.charge += dt;
      if (this.charge > 0.3 && this.st > 0) { this.charge = -1; this.startAttack('P'); }
    }
    let armPose = IDLE;
    if (this.attack) {
      const a = this.attack;
      a.t += dt;
      armPose = sample(a.def.keys, a.t);
      if (!a.hitDone && a.t >= a.def.hit[0]) {
        a.hitDone = true;
        const n = this.g.enemies.meleeHit(this, a.def, a.type === 'P');
        if (n > 0) { this.hitStop = a.type === 'P' ? 0.09 : 0.055; this.shake = Math.max(this.shake, a.type === 'P' ? 0.3 : 0.15); }
        else {
          // não pegou ninguém: se tinha parede na frente, a lâmina bate na pedra
          const e = this.eye, f = this.forward, r = a.def.reach * 0.8;
          if (W.blocked(e.x, e.y - 0.3, e.z, e.x + f.x * r, e.y - 0.3, e.z + f.z * r)) {
            this.g.sound.play('swordStone', null, { vol: 0.9 });
            this.g.gore.sparks(e.clone().addScaledVector(f, r * 0.7).add(V(0, -0.3, 0)), 10, f.clone().multiplyScalar(-1));
            this.shake = Math.max(this.shake, 0.18);
          }
        }
      }
      if (a.t >= a.def.len) {
        this.attack = null;
        if (this.queued && this.st > 0) { this.queued = false; this.startAttack(this.comboFlip ? 'B' : 'A'); }
        this.queued = false;
      }
    } else if (this.charge >= 0) {
      const k = ease(Math.min(1, this.charge / 0.3));
      armPose = { p: lerpA(IDLE.p, CHARGE.p, k * 0.5), r: lerpA(IDLE.r, CHARGE.r, k * 0.5) };
    }

    // ---- movimento ----
    const f = this.forward, r = V(-f.z, 0, f.x);
    const wish = V(0, 0, 0);
    if (inp.f) wish.add(f);
    if (inp.b) wish.sub(f);
    if (inp.r) wish.add(r);
    if (inp.l) wish.sub(r);
    if (wish.lengthSq() > 0) wish.normalize();
    let speed = 3.3;
    const sprint = inp.sprint && inp.f && this.st > 0 && !this.blocking && this.drink < 0;
    if (sprint) { speed = 5.7; this.st -= dt * 20; this.stDelay = 0.5; }
    if (inp.b && !inp.f) speed *= 0.75;
    if (this.blocking) speed *= 0.5;
    if (this.drink >= 0) speed *= 0.45;
    if (this.attack) speed *= 0.4;
    if (this.stagger > 0) speed *= 0.2;
    const acc = this.onGround ? 11 : 2;
    this.vel.x += (wish.x * speed - this.vel.x) * Math.min(1, acc * dt);
    this.vel.z += (wish.z * speed - this.vel.z) * Math.min(1, acc * dt);
    if (inp.jump && this.onGround && this.st > 8 && !this.blocking && this.drink < 0) {
      this.vel.y = 6.0;
      this.onGround = false;
      this.g.sound.play('armor', null, { vol: 0.6, pitch: 1.05 });
      this.g.sound.play('pEffort', null, { vol: 0.45, pitch: 1.05 });
      this.st -= 12;
      this.stDelay = 0.6;
    }
    inp.jump = false;
    this.vel.y -= 21 * dt;
    const prevY = this.pos.y;
    this.pos.addScaledVector(this.vel, dt);
    W.collide(this.pos, 0.34, 1.75);
    this.g.enemies.pushPlayer(this.pos, 0.34);
    const gy = W.groundAt(this.pos.x, this.pos.z, Math.max(this.pos.y, prevY));
    if (this.pos.y <= gy + 0.001 || (this.onGround && this.vel.y <= 0 && this.pos.y - gy < 0.42)) {
      // a armadura toda batendo ao cair, mais forte quanto maior a queda
      if (!this.onGround && this.vel.y < -3) this.g.sound.play('armorLand', null, { vol: Math.min(1, 0.45 + -this.vel.y * 0.04), pitch: 0.95 + Math.random() * 0.1 });
      if (!this.onGround && this.vel.y < -9) {
        const v = -this.vel.y;
        this.land = Math.min(0.25, v * 0.012);
        this.g.sound.play('thud', null, { size: 0.5, vol: 0.5 });
        if (v > 13.5) { this.takeDamage((v - 13.5) * 9, V(0, 0, 0)); this.g.hud.message('You land badly'); }
      }
      this.pos.y = gy;
      this.vel.y = Math.max(0, this.vel.y);
      this.onGround = true;
    } else this.onGround = false;
    if (this.pos.y < -38) this.die('fall');

    // ---- câmera ----
    const hs = Math.hypot(this.vel.x, this.vel.z);
    const moving = this.onGround && hs > 0.6;
    this.bobAmt += ((moving ? Math.min(1, hs / 5.7) : 0) - this.bobAmt) * Math.min(1, dt * 8);
    const prevPh = this.stepPhase;
    this.stepPhase += dt * hs * 1.85;
    if (Math.floor(prevPh / Math.PI) !== Math.floor(this.stepPhase / Math.PI) && moving) {
      this.g.sound.play('step', null, { surface: this.g.surfaceAt(this.pos.x, this.pos.z), vol: sprint ? 0.24 : 0.17 });
      // armadura a cada passo; correndo bate mais forte e mais agudo
      this.g.sound.play('armor', null, { vol: sprint ? 0.85 : 0.55, pitch: (sprint ? 1.04 : 0.97) + Math.random() * 0.06 });
    }
    const bobY = Math.abs(Math.sin(this.stepPhase)) * 0.055 * this.bobAmt;
    const bobX = Math.cos(this.stepPhase) * 0.03 * this.bobAmt;
    this.land *= Math.max(0, 1 - dt * 7);
    this.shake *= Math.max(0, 1 - dt * 6);
    this.tilt *= Math.max(0, 1 - dt * 5);
    const sh = this.shake;
    const eyeY = this.pos.y + 1.62 - bobY - this.land - (this.stagger > 0 ? 0.08 : 0);
    this.cam.position.set(this.pos.x + r.x * bobX + (Math.random() - 0.5) * sh * 0.06, eyeY + (Math.random() - 0.5) * sh * 0.05, this.pos.z + r.z * bobX);
    this.cam.rotation.set(this.pitch + (Math.random() - 0.5) * sh * 0.02, this.yaw, this.tilt + bobX * 0.15);

    // braços balançam com o passo e com a respiração
    const breath = Math.sin(t * 1.6) * 0.006;
    const sway = { p: [armPose.p[0] + bobX * 0.4, armPose.p[1] + breath - bobY * 0.35, armPose.p[2]], r: armPose.r };
    this.applyArms(sway, this.block, dt);
  }

  // ponta da espada no mundo (para faíscas e sangue)
  bladePoint() {
    const p = V(0, 0.72, 0);
    this.sword.updateWorldMatrix(true, false);
    return p.applyMatrix4(this.sword.matrixWorld);
  }
}
