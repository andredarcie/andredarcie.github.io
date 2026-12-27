// enemies.js — os Desenterrados (cascas), as Sentinelas de Osso e o Carcereiro.
// Máquina de estados simples: dormente -> acorda -> persegue -> prepara -> golpeia -> recupera.
import * as THREE from 'three';
import { Rig, copyPose, walkPose, POSES } from './humanoid.js';
import { makeMat } from './ps1.js';
import { prep } from './geo.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = (t) => t * t * (3 - 2 * t);
const angWrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

const TYPES = {
  husk: { name: 'UNBURIED', kind: 'husk', hp: 72, walk: 1.0, run: 2.45, reach: 1.8, dmg: 17, aggro: 9.5, radius: 0.36, marrow: 45, turn: 3.2, attacks: ['overhead'] },
  skel: { name: 'BONE SENTINEL', kind: 'skel', hp: 52, walk: 1.3, run: 2.9, reach: 1.95, dmg: 14, aggro: 8, radius: 0.32, marrow: 35, turn: 4, attacks: ['slash', 'overhead'], weapon: 'sword' },
  gaoler: { name: 'THE GAOLER', kind: 'gaoler', hp: 560, walk: 0.9, run: 2.15, reach: 3.0, dmg: 33, aggro: 13, radius: 0.75, marrow: 1500, turn: 1.7, attacks: ['sweep', 'slam', 'sweep'], weapon: 'cleaver', boss: true },
};

// [preparo, golpe, recuperação] em segundos + pose no fim do preparo (W) e no fim do golpe (S)
const ATK = {
  overhead: { w: 0.62, s: 0.16, r: 0.7, arc: 0.55, W: { upperArmR: [-2.95, 0, -0.25], foreArmR: [-1.25, 0, 0], handR: [0.25, 0, 0], spine: [0.05, 0.3, 0], upperArmL: [0.25, 0, 0.45] }, S: { upperArmR: [-0.95, 0, 0.12], foreArmR: [-0.15, 0, 0], handR: [1.15, 0, 0], spine: [0.75, -0.25, 0], upperArmL: [0.1, 0, 0.3] } },
  claw: { w: 0.55, s: 0.15, r: 0.65, arc: 0.6, W: { upperArmL: [-2.5, 0, 0.5], upperArmR: [-2.5, 0, -0.5], foreArmL: [-0.8, 0, 0], foreArmR: [-0.8, 0, 0], spine: [-0.15, 0, 0], neck: [-0.4, 0, 0] }, S: { upperArmL: [-1.25, 0, 0.05], upperArmR: [-1.25, 0, -0.05], foreArmL: [-0.1, 0, 0], foreArmR: [-0.1, 0, 0], spine: [0.85, 0, 0], neck: [-0.6, 0, 0] } },
  slash: { w: 0.45, s: 0.14, r: 0.55, arc: 0.7, W: { upperArmR: [-2.3, 0.4, -0.95], foreArmR: [-1.0, 0, 0], handR: [0.3, 0, 0], spine: [0.1, -0.45, 0] }, S: { upperArmR: [-0.8, -0.3, 0.55], foreArmR: [-0.25, 0, 0], handR: [0.9, 0, 0], spine: [0.35, 0.5, 0] } },
  sweep: { w: 1.0, s: 0.24, r: 0.95, arc: 1.0, heavy: true, W: { upperArmR: [-0.35, 0, -1.45], foreArmR: [-0.5, 0, 0], handR: [0.6, 0, 0], spine: [0.15, -0.75, 0], upperArmL: [-0.5, 0, 0.5] }, S: { upperArmR: [-1.45, 0, 0.55], foreArmR: [-0.2, 0, 0], handR: [0.9, 0, 0], spine: [0.3, 0.85, 0], upperArmL: [0.2, 0, 0.6] } },
  slam: { w: 1.15, s: 0.2, r: 1.1, arc: 0.45, heavy: true, W: { upperArmR: [-3.05, 0, -0.2], upperArmL: [-3.05, 0, 0.2], foreArmR: [-0.5, 0, 0], foreArmL: [-0.5, 0, 0], spine: [-0.25, 0, 0], neck: [-0.2, 0, 0] }, S: { upperArmR: [-1.0, 0, 0.1], upperArmL: [-1.0, 0, -0.1], foreArmR: [0, 0, 0], foreArmL: [0, 0, 0], handR: [1.0, 0, 0], spine: [0.95, 0, 0], neck: [-0.5, 0, 0], thighL: [-0.6, 0, 0], thighR: [-0.6, 0, 0], shinL: [0.9, 0, 0], shinR: [0.9, 0, 0] } },
};

class Enemy {
  constructor(game, sp) {
    this.g = game;
    this.sp = sp;
    this.def = TYPES[sp.type];
    this.mat = makeMat(game.T['atlas_' + (this.def.kind === 'skel' ? 'skel' : this.def.kind)]);
    this.pos = V(sp.x, 0, sp.z);
    this.home = V(sp.x, 0, sp.z);
    const sg = new THREE.PlaneGeometry(1, 1);
    sg.rotateX(-Math.PI / 2);
    this.shadow = new THREE.Mesh(prep(sg), game.world.mat('shadow'));
    // sombra redonda a 50% (modo 0.5B+0.5F), desenhada junto com o chão
    this.shadow.material = makeMat(game.T.shadow, { unlit: true, transparent: true, opacity: 0.5, ot: false, polygonOffset: true, depthWrite: false });
    this.shadow.layers.set(2);
    this.shadow.renderOrder = 6;
    game.scene.add(this.shadow);
    this.build();
    this.reset();
  }

  build() {
    if (this.rig) this.g.scene.remove(this.rig.root);
    for (const p of this.parts || []) p.parent?.remove(p);
    this.parts = [];
    const W = this.g.world;
    const weapon = this.sp.weapon !== undefined ? this.sp.weapon : this.def.weapon;
    this.rig = new Rig(this.def.kind, (k) => (k.startsWith('atlas') ? this.mat : W.mat(k)), { weapon });
    this.hasWeapon = !!weapon;
    this.g.scene.add(this.rig.root);
    this.dirty = false;
  }

  reset() {
    if (this.dirty) this.build();
    const sp = this.sp;
    this.pos.set(sp.x, 0, sp.z);
    this.pos.y = sp.y ?? this.g.world.groundAt(sp.x, sp.z, 5);
    this.yaw = sp.ry ?? 0;
    this.hp = this.def.hp;
    this.ghost = this.hp;
    this.mode = sp.mode || (sp.type === 'skel' ? 'buried' : 'wander');
    this.state = ['sit', 'feed', 'pray', 'buried'].includes(this.mode) ? 'dormant' : 'idle';
    this.t = 0;
    this.atk = null;
    this.cool = 1;
    this.flash = 0;
    this.stagger = 0;
    this.poise = 0;
    this.groanT = 2 + Math.random() * 4;
    this.rallyT = 0;
    this.rallied = false;
    this.wanderT = 0;
    this.goal = null;
    this.alive = true;
    this.engaged = false;
    this.phase = Math.random() * 6;
    this.deathT = 0;
    this.rig.root.visible = this.mode !== 'buried';
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.set(0, this.yaw, 0);
    this.shadow.position.set(this.pos.x, this.pos.y + 0.03, this.pos.z);
    this.rig.J.hips.position.y = this.rig.hipsBase;
    this.shadow.visible = this.rig.root.visible;
    this.pose(0, true);
  }

  get alert() { return this.alive && !['dormant', 'idle', 'return'].includes(this.state); }

  wake(fast = false) {
    if (!this.alive || this.state !== 'dormant') {
      if (this.alive && (this.state === 'idle' || this.state === 'return')) { this.state = 'chase'; this.say('alert'); }
      return;
    }
    this.state = 'rising';
    this.t = 0;
    this.riseDur = this.mode === 'buried' ? 1.7 : this.mode === 'sit' ? 1.3 : 0.9;
    if (fast) this.riseDur *= 0.6;
    if (this.mode === 'buried') {
      this.rig.root.visible = true;
      this.shadow.visible = true;
      this.g.sound.play('rise', this.pos);
      // o esqueleto sai da cova uivando
      this.g.sound.play('skWail', this.pos, { vol: 0.75, pitch: 1.1 + Math.random() * 0.25, delay: 0.35 });
      this.g.gore.dust(this.pos.clone().add(V(0, 0.1, 0)), 30, [0.25, 0.2, 0.15], 2);
    } else this.say('alert');
  }

  // grito que chama os outros: zumbis por perto (mesmo nível) acordam um a um, gritando também.
  // Quem foi chamado não chama mais ninguém (senão o mapa inteiro levantava de uma vez).
  rally() {
    if (this.def.kind !== 'husk' || this.rallied) return;
    for (const e of this.g.enemies.list) {
      if (e === this || !e.alive || e.def.kind !== 'husk' || e.alert || e.rallyT > 0) continue;
      if (e.pos.distanceTo(this.pos) > 15 || Math.abs(e.pos.y - this.pos.y) > 3) continue;
      e.rallied = true;
      e.rallyT = 0.5 + Math.random() * 1.3;
    }
  }

  // a voz de cada tipo: os Desenterrados têm sons próprios (sfxdesign: zIdle, zAlert...).
  // Uma lista toca tudo junto (o esqueleto chacoalha e uiva ao mesmo tempo).
  say(what, o = {}) {
    const VOICE = {
      husk: { alert: 'zAlert', chase: 'zAlert', attack: 'zAttack', hurt: 'zHurt', death: 'zDeath', idle: 'zIdle', feed: 'zFeed' },
      skel: { alert: ['rattle', 'skWail'], chase: 'skWail', attack: 'rattle', hurt: 'rattle', death: 'bones', idle: 'rattle', feed: 'rattle' },
      gaoler: { alert: 'bossRoar', chase: 'growl', attack: 'growl', hurt: 'growl', death: 'bossRoar', idle: 'gBreath', feed: 'growl' },
    };
    const v = VOICE[this.def.kind][what];
    for (const k of [].concat(v)) this.g.sound.play(k, this.pos, k === 'skWail' ? { ...o, pitch: 1.1 + Math.random() * 0.3, vol: (o.vol ?? 1) * 0.7 } : o);
    if (what === 'alert') this.rally();
  }

  // ---------- pose do corpo a cada quadro ----------
  pose(dt, snap = false) {
    const rig = this.rig, T = rig.target, J = rig.J;
    const kind = this.def.kind;
    let base = kind === 'husk' ? 'hunch' : kind === 'gaoler' ? 'hunch' : 'stand';
    let hipsY = rig.hipsBase;
    if (this.state === 'dormant') {
      if (this.mode === 'sit') { base = 'sitWall'; hipsY = rig.spec.th[1] + 0.06; }
      if (this.mode === 'pray') { base = 'kneelPray'; hipsY = rig.spec.th[0] + 0.05; }
      if (this.mode === 'feed') { base = 'feed'; hipsY = rig.spec.th[0] + 0.05; }
    }
    copyPose(rig, base);
    if (kind === 'gaoler') { T.spine[0] = 0.22; T.neck[0] = -0.15; }
    let bob = 0;
    const tt = this.g.time + this.phase;
    if (this.state === 'dormant') {
      if (this.mode === 'feed') {
        T.upperArmL[0] += Math.sin(tt * 5.2) * 0.35; T.upperArmR[0] += Math.sin(tt * 5.2 + 2) * 0.35;
        T.spine[0] += Math.sin(tt * 2.6) * 0.08; T.neck[0] += Math.sin(tt * 7) * 0.12;
      } else if (this.mode === 'pray') {
        T.spine[0] += Math.sin(tt * 0.9) * 0.08; T.neck[0] += Math.sin(tt * 0.9) * 0.1;
      } else if (this.mode === 'sit') T.neck[2] += Math.sin(tt * 0.4) * 0.05;
      else if (this.mode === 'buried') hipsY -= 3;
    } else if (this.state === 'rising') {
      const k = ease(Math.min(1, this.t / this.riseDur));
      if (this.mode === 'buried') {
        hipsY = rig.hipsBase - (1 - k) * 2.0;
        T.upperArmL[0] = -2.6 * (1 - k); T.upperArmR[0] = -2.8 * (1 - k);
      } else {
        const from = this.mode === 'sit' ? 'sitWall' : this.mode === 'pray' ? 'kneelPray' : 'feed';
        const fromHips = this.mode === 'sit' ? rig.spec.th[1] + 0.06 : rig.spec.th[0] + 0.05;
        const P = POSES[from];
        for (const j in T) { const p = P[j] || [0, 0, 0]; const t = T[j]; t[0] = p[0] + (t[0] - p[0]) * k; t[1] = p[1] + (t[1] - p[1]) * k; t[2] = p[2] + (t[2] - p[2]) * k; }
        hipsY = fromHips + (rig.hipsBase - fromHips) * k;
      }
    } else if (this.alive) {
      const spd = Math.hypot(this.vx || 0, this.vz || 0);
      if (spd > 0.1) {
        this.walkPh = (this.walkPh || 0) + dt * spd * (kind === 'gaoler' ? 2.4 : 3.6);
        bob = walkPose(rig, this.walkPh, Math.min(1.2, spd / 2), kind === 'husk' ? 0.4 : 0);
        const stepped = Math.floor(this.walkPh / Math.PI) !== Math.floor((this.walkPh - dt * spd * (kind === 'gaoler' ? 2.4 : 3.6)) / Math.PI);
        if (kind === 'gaoler' && stepped) {
          this.g.sound.play('thud', this.pos, { size: 1.2, vol: 0.6 });
          if (this.g.player.pos.distanceTo(this.pos) < 10) this.g.player.shake = Math.max(this.g.player.shake, 0.12);
        }
        // zumbi arrasta o pé
        if (kind === 'husk' && stepped) this.g.sound.play('zStep', this.pos, { vol: 0.4, range: 14 });
        // esqueleto: osso batendo no chão a cada passo
        if (kind === 'skel' && stepped) this.g.sound.play('skStep', this.pos, { vol: 0.55, range: 16 });
      } else {
        T.spine[0] += Math.sin(tt * 1.3) * 0.03;
        T.head[1] += Math.sin(tt * 0.7) * 0.15;
      }
      if (this.state === 'chase' && kind === 'husk') { T.upperArmL[0] -= 0.5; T.upperArmR[0] -= 0.35; T.neck[0] -= 0.15; }
      if (this.atk) {
        const A = ATK[this.atk.name];
        const t = this.atk.t;
        if (t < A.w) rig.setPose(A.W, ease(Math.min(1, t / A.w)));
        else if (t < A.w + A.s) { rig.setPose(A.W, 1); rig.setPose(A.S, ease((t - A.w) / A.s)); }
        else { rig.setPose(A.W, 1); rig.setPose(A.S, 1); rig.setPose(POSES[base], ease(Math.min(1, (t - A.w - A.s) / A.r))); }
      }
      if (this.stagger > 0) {
        const k = Math.sin(Math.min(1, this.stagger / 0.45) * Math.PI);
        T.spine[0] -= 0.55 * k; T.neck[0] -= 0.4 * k; T.upperArmL[2] += 0.7 * k; T.upperArmR[2] -= 0.7 * k;
      }
    }
    if (this.state === 'dying' || this.state === 'dead') this.deathPose(T);
    J.hips.position.y += (hipsY + bob - J.hips.position.y) * (snap ? 1 : Math.min(1, dt * 10));
    const striking = this.atk && this.atk.t >= ATK[this.atk.name].w && this.atk.t < ATK[this.atk.name].w + ATK[this.atk.name].s;
    rig.apply(snap ? -1 : dt, striking ? 28 : this.state === 'dying' ? 7 : 11);
  }

  deathPose(T) {
    const P = POSES[this.fallBack ? 'deadBack' : 'deadFront'];
    const k = Math.min(1, this.deathT / 0.6);
    for (const j in T) { const p = P[j] || [0, 0, 0]; const t = T[j]; t[0] += (p[0] - t[0]) * k; t[1] += (p[1] - t[1]) * k; t[2] += (p[2] - t[2]) * k; }
  }

  // ---------- IA ----------
  update(dt) {
    const P = this.g.player, W = this.g.world;
    this.t += dt;
    if (this.flash > 0) { this.flash -= dt; const f = Math.max(0, this.flash) * 8; this.mat.uniforms.uTint.value.setRGB(1 + f, 1 + f * 0.3, 1 + f * 0.3); }
    else this.mat.uniforms.uTint.value.setRGB(1, 1, 1);
    this.ghost += (this.hp - this.ghost) * Math.min(1, dt * 1.8);
    if (this.ghost < this.hp) this.ghost = this.hp;

    if (!this.alive) {
      this.deathT += dt;
      const k = ease(Math.min(1, this.deathT / (this.def.boss ? 1.3 : 0.75)));
      const root = this.rig.root;
      root.rotation.set((this.fallBack ? -1 : 1) * k * Math.PI / 2 * 0.97, this.yaw, 0, 'YXZ');
      const lie = this.def.boss ? 0.35 : 0.12;
      root.position.set(this.pos.x, this.pos.y + lie * k, this.pos.z);
      if (this.deathT > 0.75 && !this.thudDone) {
        this.thudDone = true;
        // o corpo indo ao chão (esqueleto já desmontou: só o baque)
        if (this.def.kind === 'skel') this.g.sound.play('thud', this.pos, { size: 0.9 });
        else this.g.sound.play('bodyFall', this.pos, { vol: 1, pitch: this.def.boss ? 0.62 : 1 });
        if (this.def.boss) this.g.sound.play('thud', this.pos, { size: 2 });
        const back = V(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(this.fallBack ? -0.9 : 0.9);
        if (this.def.kind !== 'skel') this.g.gore.decal(this.pos.x + back.x, this.pos.z + back.z, this.def.boss ? 3.2 : 1.8);
        this.g.gore.dust(this.pos.clone().add(back), 10);
      }
      this.state = this.deathT > 1.5 ? 'dead' : 'dying';
      if (this.state === 'dying') this.pose(dt);
      return;
    }

    const toP = V(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z);
    const dist = toP.length();
    const dy = P.pos.y - this.pos.y;
    const fwd = V(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const facing = dist > 0.01 ? fwd.dot(toP.clone().divideScalar(dist)) : 1;
    const playerOk = !P.dead && this.g.mode === 'play';
    let move = 0, targetYaw = null;

    if (this.stagger > 0) this.stagger -= dt;
    if (this.cool > 0) this.cool -= dt;
    // chamado pelo grito de outro
    if (this.rallyT > 0) { this.rallyT -= dt; if (this.rallyT <= 0 && playerOk) this.wake(); }

    switch (this.state) {
      case 'dormant': {
        const r = this.mode === 'buried' ? 5.2 : this.mode === 'feed' ? 4.2 : this.mode === 'pray' ? 4.8 : 4.0;
        const loud = P.vel.lengthSq() > 25 ? 1.6 : 1;
        if (playerOk && dist < r * loud && Math.abs(dy) < 2.5) this.wake();
        if (this.mode === 'feed' && Math.random() < dt * 0.45) this.say('feed', { range: 16, vol: 0.8 });
        // sentados e rezando gemem baixo de vez em quando (ouve-se antes de vê-los)
        else if (this.mode !== 'buried' && dist < 18) {
          this.groanT -= dt;
          if (this.groanT <= 0) { this.groanT = 5 + Math.random() * 7; this.say('idle', { vol: 0.55, range: 18 }); }
        }
        break;
      }
      case 'rising':
        if (this.mode === 'buried' && Math.random() < dt * 20) this.g.gore.dust(this.pos.clone(), 1, [0.25, 0.2, 0.15], 1.5);
        if (this.t >= this.riseDur) { this.state = 'chase'; this.t = 0; this.mode = 'wander'; }
        break;
      case 'idle':
      case 'return': {
        if (playerOk && Math.abs(dy) < 3 && ((dist < this.def.aggro && facing > -0.2) || dist < 4) && !W.blocked(this.pos.x, this.pos.y + 1.5, this.pos.z, P.pos.x, P.pos.y + 1.5, P.pos.z)) {
          this.state = 'chase';
          this.say('alert');
          break;
        }
        // vagando: gemido de tempos em tempos
        this.groanT -= dt;
        if (this.groanT <= 0 && dist < 22) { this.groanT = 6 + Math.random() * 6; this.say('idle', { vol: 0.6, range: 22 }); }
        if (this.state === 'return') {
          const h = V(this.home.x - this.pos.x, 0, this.home.z - this.pos.z);
          if (h.length() < 1) { this.state = 'idle'; break; }
          targetYaw = Math.atan2(h.x, h.z); move = this.def.walk;
          break;
        }
        this.wanderT -= dt;
        if (this.wanderT <= 0) {
          this.wanderT = 3 + Math.random() * 5;
          const a = Math.random() * 6.28, d = Math.random() * 4.5;
          this.goal = Math.random() < 0.35 ? null : V(this.home.x + Math.cos(a) * d, 0, this.home.z + Math.sin(a) * d);
        }
        if (this.goal) {
          const gv = V(this.goal.x - this.pos.x, 0, this.goal.z - this.pos.z);
          if (gv.length() < 0.5) this.goal = null;
          else { targetYaw = Math.atan2(gv.x, gv.z); move = this.def.walk * 0.7; }
        }
        break;
      }
      case 'chase': {
        if (!playerOk) { this.state = 'return'; break; }
        this.engaged = true;
        if (this.home.distanceTo(this.pos) > 28 || dist > 26) { this.state = 'return'; this.engaged = false; break; }
        targetYaw = Math.atan2(toP.x, toP.z);
        if (dist > this.def.reach * 0.85) move = this.def.run * (this.stagger > 0 ? 0.2 : 1);
        if (dist < this.def.reach + 0.3 && facing > 0.7 && this.cool <= 0 && this.stagger <= 0 && Math.abs(dy) < 1.6) {
          const list = this.hasWeapon ? this.def.attacks : ['claw'];
          this.atk = { name: list[Math.floor(Math.random() * list.length)], t: 0, hit: false };
          this.state = 'attack';
          if (this.def.kind === 'husk' || Math.random() < 0.6) this.say('attack', { vol: 0.85 });
        }
        // correndo atrás: grita de novo e de novo (zumbi), uiva às vezes (esqueleto)
        this.groanT -= dt;
        if (this.groanT <= 0) {
          const kind = this.def.kind;
          this.groanT = kind === 'husk' ? 1.8 + Math.random() * 2.6 : 2.5 + Math.random() * 3.5;
          const scream = kind === 'husk' ? Math.random() < 0.6 : kind === 'skel' ? Math.random() < 0.35 : false;
          if (scream) this.say('chase', { vol: 0.9, pitch: 0.9 + Math.random() * 0.22 });
          else this.say('idle', { vol: 0.75 });
        }
        break;
      }
      case 'attack': {
        const A = ATK[this.atk.name];
        this.atk.t += dt;
        const t = this.atk.t;
        if (t < A.w * 0.8) { targetYaw = Math.atan2(toP.x, toP.z); }
        if (t > A.w && t < A.w + A.s) move = (this.def.boss ? 1.2 : 1.6);
        if (!this.atk.hit && t >= A.w + A.s * 0.4) {
          this.atk.hit = true;
          // sem arma, o morto ataca com a garra
          if (!this.hasWeapon && this.def.kind === 'husk') this.g.sound.play('claw', this.pos, { vol: 0.9 });
          else this.g.sound.play('swing', this.pos, { heavy: !!A.heavy || this.def.boss, pitch: this.def.boss ? 0.75 : 1 });
          const inArc = facing > Math.cos(A.arc);
          if (playerOk && dist < this.def.reach + 0.45 && inArc && Math.abs(dy) < 1.7) {
            const blocked = P.hurt(this.def.dmg * (A.heavy ? 1.15 : 1), this.pos, { heavy: !!A.heavy });
            if (!blocked) {
              const hp = P.eye.add(V(0, -0.3, 0));
              this.g.gore.spray(hp, toP.clone().normalize().add(V(0, 0.5, 0)), 24, { speed: 3 });
            } else if (!this.def.boss) { this.stagger = 0.5; this.atk = null; this.state = 'chase'; this.cool = 1.1; break; }
          }
          if (this.atk.name === 'slam') {
            this.g.sound.play('slam', this.pos);
            const fp = this.pos.clone().addScaledVector(fwd, 2.2);
            this.g.gore.dust(fp, 40, [0.3, 0.27, 0.22], 3);
            if (dist < 6) P.shake = Math.max(P.shake, 0.6);
          }
        }
        if (t >= A.w + A.s + A.r) {
          this.atk = null;
          this.state = 'chase';
          this.cool = this.def.boss ? 0.7 + Math.random() * 0.8 : 0.5 + Math.random() * 0.9;
        }
        break;
      }
    }

    if (targetYaw !== null) {
      const d = angWrap(targetYaw - this.yaw);
      const turn = this.def.turn * (this.state === 'attack' ? 0.6 : 1) * dt;
      this.yaw += Math.max(-turn, Math.min(turn, d));
    }
    const f2 = V(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const vx = f2.x * move, vz = f2.z * move;
    const nx = this.pos.x + vx * dt, nz = this.pos.z + vz * dt;
    const ng = W.groundAt(nx, nz, this.pos.y + 0.5);
    if (ng > this.pos.y - 1.2 && ng < this.pos.y + 0.55) {
      this.pos.x = nx; this.pos.z = nz;
    }
    W.collide(this.pos, this.def.radius, 1.8);
    const g = W.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.5);
    if (g > -500) this.pos.y += (g - this.pos.y) * Math.min(1, dt * 12);
    this.vx = vx; this.vz = vz;
    if (this.state === 'dormant' || this.state === 'rising') { this.vx = 0; this.vz = 0; }

    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.set(0, this.yaw, 0);
    // o chão não esconde objetos (é só fundo): quem sai da cova é cortado na altura da terra
    const buried = this.mode === 'buried' && (this.state === 'dormant' || this.state === 'rising');
    this.mat.uniforms.uClipY.value = buried ? this.pos.y - 0.02 : -1e5;
    if (this.rig.weapon) this.rig.weapon.visible = !buried || this.t > this.riseDur * 0.75;
    this.shadow.position.set(this.pos.x, this.pos.y + 0.03, this.pos.z);
    const s = this.def.radius * 2.6;
    this.shadow.scale.set(s, 1, s);
    this.pose(dt);
  }

  // ---------- dano recebido ----------
  hit(dmg, from, power) {
    if (!this.alive) return;
    const P = this.g.player;
    const dir = V(this.pos.x - from.x, 0, this.pos.z - from.z).normalize();
    if (this.state === 'dormant' || this.state === 'rising') {
      if (this.state === 'dormant' && this.mode !== 'buried') dmg *= 1.5;
      this.wake(true);
    } else if (this.state === 'idle' || this.state === 'return') this.state = 'chase';
    this.hp -= dmg;
    this.flash = 0.12;
    const chest = this.pos.clone().add(V(0, this.def.boss ? 1.9 : 1.25, 0));
    const isBone = this.def.kind === 'skel';
    if (isBone) {
      this.g.gore.dust(chest, 14, [0.62, 0.58, 0.48], 2.5);
      this.g.sound.play('bones', this.pos, { vol: 0.8 });
    } else {
      const sd = dir.clone().add(V(0, 0.35, 0)).normalize();
      this.g.gore.spray(chest.addScaledVector(dir, -0.15), sd, power ? 36 : 22, { speed: power ? 5 : 3.8, spread: 0.7, size: 0.08 });
      this.g.sound.play('hitFlesh', this.pos, { big: power });
      if (Math.random() < 0.6) this.g.gore.decal(this.pos.x + dir.x * 0.9, this.pos.z + dir.z * 0.9, 0.7 + Math.random() * 0.5);
    }
    this.pos.addScaledVector(dir, this.def.boss ? 0.06 : power ? 0.45 : 0.22);
    if (this.hp <= 0) { this.die(dir, power); return; }
    this.poise += dmg;
    const striking = this.atk && this.atk.t > ATK[this.atk.name].w * 0.7;
    if (this.def.boss) {
      if (power && this.poise > 110 && !striking) { this.stagger = 0.7; this.poise = 0; this.atk = null; this.state = 'chase'; this.g.sound.play('growl', this.pos); }
    } else if (!striking || power) {
      this.stagger = power ? 0.65 : 0.42;
      this.atk = null;
      this.state = 'chase';
      this.cool = Math.max(this.cool, 0.35);
    }
    // zumbi sempre geme de dor; os outros às vezes
    if (this.def.kind === 'husk') this.say('hurt', { vol: power ? 0.95 : 0.8 });
    else if (Math.random() < 0.5) this.say('hurt', { vol: 0.5 });
  }

  die(dir, power) {
    this.alive = false;
    this.state = 'dying';
    this.deathT = 0;
    this.thudDone = false;
    this.atk = null;
    this.fallBack = true;
    this.dirty = true;
    this.shadow.visible = false;
    const fwd = V(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.fallBack = fwd.dot(dir) < 0.2;
    const G = this.g.gore, S = this.g.scene, rig = this.rig;
    const up = V(0, 1, 0);
    const kind = this.def.kind;
    this.g.giveMarrow(this.def.marrow);
    if (kind === 'skel') {
      this.g.sound.play('bones', this.pos);
      for (const part of ['head', 'armL', 'armR', 'legL']) {
        if (part !== 'head' && Math.random() < 0.4) continue;
        const o = rig.detach(part, S);
        if (o) G.gib(o, dir.clone().multiplyScalar(2 + Math.random() * 2).add(V((Math.random() - 0.5) * 2, 2.5 + Math.random() * 2, (Math.random() - 0.5) * 2)), V(Math.random() * 10, Math.random() * 10, Math.random() * 10), 0);
      }
      G.dust(this.pos.clone().add(V(0, 1, 0)), 30, [0.6, 0.56, 0.46], 2);
      return;
    }
    const decap = kind === 'gaoler' || power || Math.random() < 0.55;
    // zumbi: estertor com sangue na garganta; degolado, o grito corta no meio
    if (kind === 'husk') this.say(decap ? 'hurt' : 'death', { vol: 1 });
    else this.say('death');
    this.g.sound.play('gore', this.pos);
    if (decap) {
      const h = rig.detach('head', S);
      if (h) {
        G.gib(h, dir.clone().multiplyScalar(2.5 + Math.random() * 2).add(V((Math.random() - 0.5) * 1.5, 4 + Math.random() * 2, (Math.random() - 0.5) * 1.5)), V(8 + Math.random() * 8, Math.random() * 6, Math.random() * 6), 1.4);
        this.parts.push(h);
      }
      G.emitter(rig.J.neck, V(0, rig.spec.neck[0], 0), up, kind === 'gaoler' ? 3.5 : 2.0, kind === 'gaoler' ? 220 : 150);
      this.g.sound.play('decap', this.pos, { vol: 1 });
      this.g.sound.play('spurt', this.pos, { vol: 0.8, delay: 0.1, pitch: kind === 'gaoler' ? 0.8 : 1 });
    }
    if (!decap || Math.random() < 0.35) {
      const part = Math.random() < 0.5 ? 'armL' : 'armR';
      const a = rig.detach(part, S);
      if (a) {
        G.gib(a, dir.clone().multiplyScalar(2 + Math.random() * 2).add(V(0, 2.5, 0)), V(Math.random() * 9, Math.random() * 9, Math.random() * 9), 1.2);
        this.parts.push(a);
        const side = part === 'armL' ? 1 : -1;
        G.emitter(rig.J.spine, V(side * rig.spec.sh, rig.spec.torso[0] - 0.06, 0), V(side, 0.6, 0).normalize(), 1.3, 90);
        this.g.sound.play('decap', this.pos, { vol: 0.7, pitch: 1.2 });
      }
    }
    const chest = this.pos.clone().add(V(0, kind === 'gaoler' ? 2 : 1.3, 0));
    G.spray(chest, dir.clone().add(V(0, 0.6, 0)).normalize(), kind === 'gaoler' ? 110 : 64, { speed: 5, spread: 0.9, size: 0.085 });
    if (this.def.boss) this.g.onBossDeath(this);
  }
}

export class Enemies {
  constructor(game, spawns) {
    this.g = game;
    this.list = spawns.map((s) => new Enemy(game, s));
  }

  reset() { for (const e of this.list) e.reset(); }

  update(dt) {
    for (const e of this.list) e.update(dt);
    // separação entre eles
    const L = this.list;
    for (let i = 0; i < L.length; i++) {
      const a = L[i];
      if (!a.alive || a.state === 'dormant') continue;
      for (let j = i + 1; j < L.length; j++) {
        const b = L[j];
        if (!b.alive || b.state === 'dormant') continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz), m = a.def.radius + b.def.radius;
        if (d < m && d > 0.001) {
          const k = (m - d) / d * 0.5;
          a.pos.x -= dx * k; a.pos.z -= dz * k; b.pos.x += dx * k; b.pos.z += dz * k;
        }
      }
    }
  }

  pushPlayer(p, r) {
    for (const e of this.list) {
      if (!e.alive || (e.state === 'dormant' && e.mode === 'buried')) continue;
      const dx = p.x - e.pos.x, dz = p.z - e.pos.z, d = Math.hypot(dx, dz), m = r + e.def.radius;
      if (d < m && d > 0.001 && Math.abs(p.y - e.pos.y) < 1.6) { p.x = e.pos.x + dx / d * m; p.z = e.pos.z + dz / d * m; }
    }
  }

  // golpe do jogador: todos no arco e no alcance
  meleeHit(P, def, power) {
    const eye = P.eye, f = P.forward;
    let n = 0;
    for (const e of this.list) {
      if (!e.alive || (e.state === 'dormant' && e.mode === 'buried')) continue;
      const to = V(e.pos.x - P.pos.x, 0, e.pos.z - P.pos.z);
      const d = to.length() - e.def.radius;
      if (d > def.reach) continue;
      const cos = d > 0.05 ? f.dot(to.normalize()) : 1;
      if (cos < Math.cos(def.arc)) continue;
      const top = e.pos.y + (e.def.boss ? 2.6 : 1.8);
      if (eye.y < e.pos.y - 0.4 || eye.y - 1.7 > top) continue;
      e.hit(def.dmg * (0.9 + Math.random() * 0.2), P.pos, power);
      n++;
    }
    if (n === 0) {
      // espada bate na parede: faísca
      const tip = eye.clone().addScaledVector(f, 1.6);
      const W = this.g.world;
      if (W.blocked(eye.x, eye.y - 0.2, eye.z, tip.x, tip.y - 0.2, tip.z)) {
        this.g.sound.play('clang', null, { vol: 0.5 });
        this.g.gore.sparks(eye.clone().addScaledVector(f, 1.0), 10, f.clone().multiplyScalar(-1));
        P.attack && (P.attack.t = Math.max(P.attack.t, P.attack.def.hit[1]));
      }
    }
    return n;
  }

  target(P) {
    // inimigo mais à frente e perto (para a barra de vida)
    let best = null, bs = 0;
    for (const e of this.list) {
      if (!e.alive || !e.alert) continue;
      const to = V(e.pos.x - P.pos.x, 0, e.pos.z - P.pos.z);
      const d = to.length();
      if (d > (e.def.boss ? 22 : 12)) continue;
      const s = (e.def.boss ? 3 : 1) * (1 + P.forward.dot(to.normalize())) / (1 + d * 0.15);
      if (s > bs) { bs = s; best = e; }
    }
    return best;
  }
}
