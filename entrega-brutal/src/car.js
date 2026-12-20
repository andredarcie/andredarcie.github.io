import * as THREE from 'three';
import { CAR_CONFIG, clamp, randRange } from './config.js';

import { buildBody } from './bodywork.js';

export class PlayerCar {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;
    this.group = new THREE.Group();
    scene.add(this.group);

    this._buildMesh();
    this._buildGroundShadow();
    this._buildThrownBox();
    this.reset();
  }

  _buildGroundShadow() {
    const geo = new THREE.PlaneGeometry(3.4, 5.8);
    geo.rotateX(-Math.PI / 2);
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: this.textures.blobShadow,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.shadowMesh = new THREE.Mesh(geo, this.shadowMat);
    this.shadowMesh.position.y = 0.04;
    this.scene.add(this.shadowMesh);
  }

  _buildMesh() {
    buildBody(this);

    const glow = new THREE.SpriteMaterial({
      map:this.textures.glow,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,
    });
    glow.color.setRGB(.04,.92,2.9);
    const jet = side => {
      const plume = new THREE.Group();
      plume.position.set(side*.55,.36,-2.4);
      for (let i=0; i<8; i++) {
        const spark = new THREE.Sprite(glow);
        const r = 1.12-.117*i;
        spark.scale.set(r,r,1);
        spark.position.z = -.186*i;
        plume.add(spark);
      }
      return plume;
    };
    this.flameL = jet(1);
    this.flameR = jet(-1);
    this.flameL.visible = false;
    this.flameR.visible = false;
    this.bodyGroup.add(this.flameL, this.flameR);

    // 4 rodas detalhadas com aro metálico esportivo
    const wheelGeo = new THREE.CylinderGeometry(0.41, 0.41, 0.36, 32);
    wheelGeo.rotateZ(Math.PI / 2);
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x14151a, roughness: 0.85 });
    const rimGeo = new THREE.CylinderGeometry(0.293, 0.293, 0.38, 24);
    rimGeo.rotateZ(Math.PI / 2);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x252a36, roughness: 0.25, metalness: 0.85 });
    const hubGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.4, 6);
    hubGeo.rotateZ(Math.PI / 2);
    const hubMat = new THREE.MeshStandardMaterial({ color: 0xff2233, roughness: 0.35, metalness: 0.5 });

    this.wheelPivots = [];
    this.wheelMeshes = [];
    const spokeMat = new THREE.MeshStandardMaterial({color:0x939699, metalness:.67, roughness:.29});
    const spokeGeo = new THREE.BoxGeometry(.02,.039,.53);
    const wheelPos = [
      [1.08, 0.41, 1.35, true],
      [-1.08, 0.41, 1.35, true],
      [1.08, 0.41, -1.35, false],
      [-1.08, 0.41, -1.35, false],
    ];
    for (const [wx, wy, wz, isFront] of wheelPos) {
      const piv = new THREE.Group();
      piv.position.set(wx, wy, wz);
      const wMesh = new THREE.Group();
      wMesh.add(new THREE.Mesh(wheelGeo, tireMat), new THREE.Mesh(rimGeo, rimMat), new THREE.Mesh(hubGeo, hubMat));
      for (let i=0; i<5; i++) {
        const spoke = new THREE.Mesh(spokeGeo, spokeMat);
        spoke.rotation.x = i * Math.PI/5;
        spoke.position.x = Math.sign(wx)*.197;
        wMesh.add(spoke);
      }
      piv.add(wMesh);
      this.group.add(piv);
      this.wheelPivots.push({ piv, isFront });
      this.wheelMeshes.push(wMesh);
    }
  }

  _buildThrownBox() {
    const mat = new THREE.MeshStandardMaterial({ map: this.textures.crate, roughness: 0.7 });
    this.thrownMesh = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.72, 0.85), mat);
    this.thrownMesh.castShadow = true;
    this.thrownMesh.visible = false;
    this.scene.add(this.thrownMesh);

    const halo = new THREE.Mesh(
      new THREE.BoxGeometry(1.02, 0.88, 1.02),
      new THREE.MeshBasicMaterial({
        color: 0xffdd00,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.thrownMesh.add(halo);

    this.thrown = { active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, fromDeath: false };
  }

  reset(x = 0, z = 44, heading = Math.PI) {
    this.x = x; this.y = 0; this.z = z;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.heading = heading;
    this.speed = 0;
    this.steerVisual = 0;
    this.pitch = 0;
    this.roll = 0;
    this.grounded = true;
    this.airTime = 0;
    this.driftAmount = 0;
    this.isNitro = false;
    this.nitro = 100;
    this.hp = CAR_CONFIG.maxHp;
    this.dead = false;
    this.bloodLevel = 0;
    this.bloodyTiresTimer = 0;
    this.skidAccum = 0;
    this.smokeAccum = 0;
    this.throwCooldown = 0;
    this.invulnTimer = 0;
    this.wreckSpin = 0;

    this.paintMat.color.setHex(0xffb200);
    this.bloodMat.opacity = 0;
    this.hoodPivot.rotation.set(0, 0, 0);
    this.cargoVisual.visible = true;
    this.flameL.visible = false;
    this.flameR.visible = false;
    this.headBeams[0].visible = true;
    this.headBeams[1].visible = true;
    this.thrown.active = false;
    this.thrownMesh.visible = false;

    this._syncMesh();
  }

  getForward() {
    return { x: Math.sin(this.heading), z: Math.cos(this.heading) };
  }

  coatBlood(amount = 0.22) {
    this.bloodLevel = Math.min(1, this.bloodLevel + amount);
    this.bloodMat.opacity = this.bloodLevel * 0.9;
    this.bloodyTiresTimer = 3.2;
  }

  addNitro(amount) {
    this.nitro = clamp(this.nitro + amount, 0, 100);
  }

  heal(amount) {
    this.hp = clamp(this.hp + amount, 0, CAR_CONFIG.maxHp);
    if (this.hp > 60) {
      this.hoodPivot.rotation.x = 0;
      this.paintMat.color.setHex(0xffb200);
    }
  }

  damage(amount, effects, onDeath) {
    if (this.dead || this.invulnTimer > 0) return false;
    this.hp = Math.max(0, this.hp - amount);
    if (this.hp <= 0) {
      this.dead = true;
      this.paintMat.color.setHex(0x282428);
      this.hoodPivot.rotation.x = -0.75;
      this.headBeams[0].visible = false;
      this.headBeams[1].visible = false;
      this.vy = 11;
      this.grounded = false;
      this.wreckSpin = randRange(-7, 7);
      this.launchPackage(true, effects);
      if (onDeath) onDeath();
      return true;
    }
    return false;
  }

  launchPackage(fromDeath = false, effects = null) {
    if (!fromDeath && this.throwCooldown > 0) return false;
    const fwd = this.getForward();
    const curSpd = Math.hypot(this.vx, this.vz);
    const launchSpd = Math.max(curSpd + 24, 38);
    this.thrown.active = true;
    this.thrown.x = this.x + fwd.x * 1.4;
    this.thrown.y = this.y + 1.8;
    this.thrown.z = this.z + fwd.z * 1.4;
    this.thrown.vx = fwd.x * launchSpd;
    this.thrown.vy = fromDeath ? 13.5 : 10.5;
    this.thrown.vz = fwd.z * launchSpd;
    this.thrown.life = 2.6;
    this.thrown.fromDeath = fromDeath;
    this.thrownMesh.visible = true;
    this.throwCooldown = 0.85;
    if (effects) effects.spawnSparks(this.thrown.x, this.thrown.y, this.thrown.z, fwd.x, fwd.z, 8);
    return true;
  }

  update(dt, input, city, effects, audio, callbacks) {
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.throwCooldown > 0) this.throwCooldown -= dt;
    if (this.bloodyTiresTimer > 0) this.bloodyTiresTimer -= dt;

    this._updateThrownBox(dt, city, effects);

    if (this.dead) {
      this._updateWreck(dt, city, effects);
      this._syncMesh();
      return;
    }

    const fwdX = Math.sin(this.heading);
    const fwdZ = Math.cos(this.heading);
    const rightX = -Math.cos(this.heading);
    const rightZ = Math.sin(this.heading);

    let vFwd = this.vx * fwdX + this.vz * fwdZ;
    let vSide = this.vx * rightX + this.vz * rightZ;

    const throttle = (input.up ? 1 : 0) - (input.down ? 1 : 0);
    const steerIn = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const drifting = input.drift && Math.abs(vFwd) > 10 && this.grounded;
    const fireBonus = this.hp < 30 ? 1.15 : 1.0;

    const wantNitro = input.nitro && this.nitro > 2;
    this.isNitro = wantNitro;
    if (wantNitro) {
      this.nitro = Math.max(0, this.nitro - CAR_CONFIG.nitroDrain * dt);
    } else {
      const driftBonus = drifting ? 16 : 0;
      this.nitro = Math.min(100, this.nitro + (CAR_CONFIG.nitroPassiveRegen + driftBonus) * dt);
    }

    const maxSpd = (wantNitro ? CAR_CONFIG.nitroMaxSpeed : CAR_CONFIG.maxSpeed) * fireBonus;
    const accel = (wantNitro ? CAR_CONFIG.nitroAccel : CAR_CONFIG.accel) * fireBonus;

    if (this.grounded) {
      if (wantNitro) {
        vFwd += accel * dt;
      } else if (throttle > 0) {
        if (vFwd < 0) vFwd += CAR_CONFIG.brakeForce * dt;
        else vFwd += accel * dt;
      } else if (throttle < 0) {
        if (vFwd > 1) vFwd -= CAR_CONFIG.brakeForce * dt;
        else vFwd -= accel * 0.65 * dt;
      } else {
        const drag = CAR_CONFIG.coastDrag * dt;
        if (Math.abs(vFwd) <= drag) vFwd = 0;
        else vFwd -= Math.sign(vFwd) * drag;
      }
      vFwd = clamp(vFwd, -CAR_CONFIG.reverseMaxSpeed, maxSpd);
    }

    const speedFactor = clamp(Math.abs(vFwd) / 7, 0, 1);
    const highSpeedTame = 1 - clamp((Math.abs(vFwd) - 35) / 85, 0, 0.34);
    const turnRate = (drifting ? CAR_CONFIG.driftTurnSpeed : CAR_CONFIG.turnSpeed) * highSpeedTame;
    const dirSign = vFwd >= -0.5 ? 1 : -1;
    const airControl = this.grounded ? 1.0 : 0.32;
    this.heading += steerIn * turnRate * speedFactor * dirSign * airControl * dt;

    const nfX = Math.sin(this.heading);
    const nfZ = Math.cos(this.heading);
    const nrX = -Math.cos(this.heading);
    const nrZ = Math.sin(this.heading);

    if (this.grounded) {
      const lateralGrip = drifting ? CAR_CONFIG.driftGrip : CAR_CONFIG.grip;
      vSide *= Math.exp(-lateralGrip * dt);
      if (drifting && Math.abs(steerIn) > 0.1) {
        vSide += steerIn * dirSign * 6.5 * dt;
      }
    }

    this.vx = nfX * vFwd + nrX * vSide;
    this.vz = nfZ * vFwd + nrZ * vSide;
    this.speed = Math.hypot(this.vx, this.vz);
    this.driftAmount = this.grounded ? clamp(Math.abs(vSide) / 11, 0, 1) : 0;

    this.x += this.vx * dt;
    this.z += this.vz * dt;

    const col = city.resolveCircleCollision(this.x, this.z, 1.55);
    if (col.hit) {
      this.x = col.x;
      this.z = col.z;
      const vn = this.vx * col.nx + this.vz * col.nz;
      if (vn < 0) {
        const impact = -vn;
        this.vx -= col.nx * vn * 1.28;
        this.vz -= col.nz * vn * 1.28;
        this.vx *= 0.86;
        this.vz *= 0.86;

        if (impact > 9) {
          effects.spawnSparks(
            this.x - col.nx * 1.4, this.y + 0.7, this.z - col.nz * 1.4,
            col.nx, col.nz, Math.min(18, Math.floor(impact * 0.6))
          );
          if (audio) audio.playCrash(clamp(impact / 35, 0.25, 1.0));
          if (callbacks && callbacks.onWallHit) callbacks.onWallHit(impact);
          if (impact > 18) {
            this.damage(Math.min(16, (impact - 15) * 0.45), effects, callbacks && callbacks.onDeath);
          }
        }
      }
    }

    const ramp = city.sampleRamp(this.x, this.z);
    const groundY = ramp ? ramp.y : 0;

    if (this.grounded) {
      if (ramp) {
        this.y = ramp.y;
        const speedUpRamp = this.vx * ramp.dirX + this.vz * ramp.dirZ;
        if (ramp.nearTop && speedUpRamp > 14) {
          this.vy = clamp(speedUpRamp * ramp.slope * 1.45 + 4.5, 7, 19);
          this.grounded = false;
          this.airTime = 0;
          if (audio) audio.playJump();
          if (callbacks && callbacks.onJump) callbacks.onJump();
        }
      } else if (this.y > 0.15) {
        this.grounded = false;
        this.airTime = 0;
      } else {
        this.y = 0;
      }
    } else {
      this.airTime += dt;
      this.vy -= CAR_CONFIG.gravity * dt;
      this.y += this.vy * dt;
      if (this.y <= groundY) {
        this.y = groundY;
        if (this.vy < -10) {
          effects.spawnSparks(this.x, this.y + 0.15, this.z, 0, 0, 12);
          if (audio) audio.playCrash(0.45);
          if (callbacks && callbacks.onLand) callbacks.onLand(this.airTime);
        }
        this.vy = 0;
        this.grounded = true;
      }
    }

    this.steerVisual += (steerIn * 0.48 - this.steerVisual) * Math.min(1, dt * 14);
    const targetPitch = this.grounded
      ? (wantNitro ? -0.075 : (throttle > 0 ? -0.035 : (throttle < 0 ? 0.05 : 0)))
      : clamp(-this.vy * 0.025, -0.35, 0.35);
    const targetRoll = clamp(-vSide * 0.012 - steerIn * speedFactor * 0.05, -0.18, 0.18);
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 10);
    this.roll += (targetRoll - this.roll) * Math.min(1, dt * 10);

    const wheelSpin = vFwd * dt * 2.4;
    for (let i = 0; i < this.wheelMeshes.length; i++) {
      this.wheelMeshes[i].rotation.x += wheelSpin;
      if (this.wheelPivots[i].isFront) {
        this.wheelPivots[i].piv.rotation.y = this.steerVisual;
      }
    }

    const braking = throttle < 0;
    this.tailMat.color.setHex(braking ? 0xff6150 : 0xff152b);
    this.tailGlowMat.opacity = braking ? 0.96 : (wantNitro ? 0.68 : 0.5);

    this.flameL.visible = wantNitro;
    this.flameR.visible = wantNitro;
    if (wantNitro) {
      const fScale = randRange(0.85, 1.5);
      this.flameL.scale.set(1, 1, fScale);
      this.flameR.scale.set(1, 1, fScale);
      if (Math.random() < 0.9) {
        const side = Math.random() < 0.5 ? 0.55 : -0.55;
        effects.spawnParticle(
          this.x - nfX * 2.4 + nrX * side,
          this.y + 0.38,
          this.z - nfZ * 2.4 + nrZ * side,
          -nfX * randRange(6, 15) + randRange(-1.5, 1.5),
          randRange(0.4, 2.2),
          -nfZ * randRange(6, 15) + randRange(-1.5, 1.5),
          randRange(.18,.39),
          0.05,
          randRange(0.15, 0.3),
          Math.random() > .12 ? 0x22ddff : 0xff9922,
          -2,
          0.92
        );
      }
    }

    // Névoa fina na esteira dos pneus sobre o asfalto molhado.
    if (this.grounded && this.speed > 13 && Math.random() < Math.min(1,dt*55)) {
      for (const side of [-1,1]) {
        const spray = side*randRange(1,3);
        effects.spawnParticle(
          this.x - nfX*1.74 + nrX*side*1.04, this.y+.115,
          this.z - nfZ*1.74 + nrZ*side*1.04,
          this.vx*.54 + nrX*spray, randRange(.8,2.6), this.vz*.54 + nrZ*spray,
          .085,.62,randRange(.1,.185),0x99b7c5,8,.96
        );
      }
    }

    const leaveSkid = this.grounded && (this.driftAmount > 0.32 || this.bloodyTiresTimer > 0 || (braking && vFwd > 15));
    if (leaveSkid && this.speed > 5) {
      this.skidAccum += this.speed * dt;
      if (this.skidAccum > 1.05) {
        this.skidAccum = 0;
        const isBlood = this.bloodyTiresTimer > 0;
        const rearX = this.x - nfX * 1.35;
        const rearZ = this.z - nfZ * 1.35;
        effects.addSkidMark(rearX + nrX * 0.94, rearZ + nrZ * 0.94, this.heading, isBlood);
        effects.addSkidMark(rearX - nrX * 0.94, rearZ - nrZ * 0.94, this.heading, isBlood);

        if (this.driftAmount > 0.35) {
          effects.spawnParticle(
            rearX + randRange(-0.9, 0.9),
            this.y + 0.22,
            rearZ + randRange(-0.9, 0.9),
            randRange(-1.5, 1.5),
            randRange(1.0, 2.8),
            randRange(-1.5, 1.5),
            0.4, 1.25, 0.48,
            isBlood ? 0xaa1118 : 0xd4d8de,
            -1.5, 0.94
          );
        }
      }
    }

    if (this.hp < 60) {
      const dmgT = 1 - this.hp / 60;
      this.hoodPivot.rotation.x = -dmgT * 0.42;
      this.smokeAccum += dt;
      const rate = this.hp < 30 ? 0.035 : 0.09;
      if (this.smokeAccum >= rate) {
        this.smokeAccum = 0;
        const hx = this.x + nfX * 1.6;
        const hz = this.z + nfZ * 1.6;
        const onFire = this.hp < 30;
        effects.spawnParticle(
          hx + randRange(-0.4, 0.4),
          this.y + 1.05,
          hz + randRange(-0.4, 0.4),
          this.vx * 0.25 + randRange(-1.5, 1.5),
          randRange(2.5, 5.5),
          this.vz * 0.25 + randRange(-1.5, 1.5),
          onFire ? 0.58 : 0.45,
          onFire ? 1.05 : 1.45,
          onFire ? 0.38 : 0.72,
          onFire ? (Math.random() > 0.4 ? 0xff5500 : 0xffdd22) : 0x26242a,
          -3, 0.95
        );
      }
    }

    this._syncMesh();
  }

  _updateWreck(dt, city, effects) {
    this.vy -= CAR_CONFIG.gravity * dt;
    this.y += this.vy * dt;
    if (this.y < 0) {
      this.y = 0;
      this.vy = -this.vy * 0.32;
      this.vx *= 0.82;
      this.vz *= 0.82;
      this.wreckSpin *= 0.75;
    }
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.heading += this.wreckSpin * dt;
    const col = city.resolveCircleCollision(this.x, this.z, 1.55);
    if (col.hit) {
      this.x = col.x;
      this.z = col.z;
      this.vx *= -0.4;
      this.vz *= -0.4;
    }
    this.speed = Math.hypot(this.vx, this.vz);
    this.roll = Math.sin(performance.now() * 0.01) * 0.2;
    this.flameL.visible = false;
    this.flameR.visible = false;

    if (Math.random() < 0.8) {
      effects.spawnParticle(
        this.x + randRange(-1.0, 1.0),
        this.y + randRange(0.4, 1.3),
        this.z + randRange(-1.0, 1.0),
        randRange(-2, 2), randRange(3, 8), randRange(-2, 2),
        randRange(0.7, 1.4), 0.1, randRange(0.35, 0.7),
        Math.random() > 0.35 ? 0xff4400 : 0x222024,
        -3, 0.95
      );
    }
  }

  _updateThrownBox(dt, city, effects) {
    const t = this.thrown;
    if (!t.active) return;
    t.life -= dt;
    if (t.life <= 0) {
      t.active = false;
      this.thrownMesh.visible = false;
      return;
    }
    t.vy -= 26 * dt;
    t.x += t.vx * dt;
    t.y += t.vy * dt;
    t.z += t.vz * dt;
    if (t.y < 0.38) {
      t.y = 0.38;
      t.vy = -t.vy * 0.45;
      t.vx *= 0.76;
      t.vz *= 0.76;
    }
    const col = city.resolveCircleCollision(t.x, t.z, 0.55);
    if (col.hit) {
      t.x = col.x;
      t.z = col.z;
      const vn = t.vx * col.nx + t.vz * col.nz;
      if (vn < 0) {
        t.vx -= col.nx * vn * 1.5;
        t.vz -= col.nz * vn * 1.5;
      }
    }
    this.thrownMesh.position.set(t.x, t.y, t.z);
    this.thrownMesh.rotation.x += 9 * dt;
    this.thrownMesh.rotation.y += 7 * dt;

    if (Math.random() < 0.75) {
      effects.spawnParticle(
        t.x, t.y, t.z,
        randRange(-1, 1), randRange(0.5, 2), randRange(-1, 1),
        0.28, 0.04, 0.3,
        t.fromDeath ? 0xff5500 : 0xffdd22,
        2, 0.95
      );
    }
  }

  _syncMesh() {
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.y = this.heading;
    this.bodyGroup.rotation.x = this.pitch;
    this.bodyGroup.rotation.z = this.roll;

    // Sombra de contato acompanha o carro no chão e suaviza nos saltos
    const airFade = clamp(1 - this.y / 11, 0.2, 1);
    this.shadowMesh.position.set(this.x, 0.045, this.z);
    this.shadowMesh.rotation.y = this.heading;
    this.shadowMesh.scale.set(1 + this.y * 0.05, 1, 1 + this.y * 0.05);
    this.shadowMat.opacity = 0.74 * airFade;
  }
}
