import { coachwork } from './bodywork.js';
import * as THREE from 'three';
import { CITY_HALF, ROAD_CENTERS, clamp, distSq2D, pick, randRange } from './config.js';

const SHIRT_COLORS = [0xe63946, 0x2a9dff, 0x2ec46a, 0xffc824, 0xc84bff, 0xff7722, 0xf1f5f9, 0x1ee3cf];
const PANTS_COLORS = [0x1e3252, 0x282930, 0x5c4330, 0x334738];
const HAIR_COLORS = [0x1c1816, 0x4f311b, 0xd4a446, 0x8a3a1e, 0xdbe2ea];
const TRAFFIC_COLORS = [0x2563eb, 0xdc2626, 0x16a34a, 0xeab308, 0xea580c, 0x9333ea, 0xe2e8f0, 0x0891b2];

const MAX_PEDS = 48;
const MAX_TRAFFIC = 10;
const MAX_POLICE = 6;
const MAX_AIRSTRIKES = 6;

export class EntityManager {
  constructor(scene, city, textures) {
    this.scene = scene;
    this.city = city;
    this.textures = textures;

    this.peds = [];
    this.vehicles = [];
    this.props = [];
    this.geysers = [];
    this.airstrikes = [];
    this.pendingBlasts = [];

    this.airstrikeTimer = 4;
    this.nearestCopDist = 999;

    this._initSharedAssets();
    this._createPedestrians();
    this._createVehicles();
    this._createAirstrikePool();
    this.resetProps();
  }

  _initSharedAssets() {
    this.geo = {
      head: new THREE.SphereGeometry(.18,10,8).scale(.94,1.17,1),
      hair: new THREE.SphereGeometry(.19,10,7).scale(.97,.63,1),
      torso: new THREE.CylinderGeometry(.26,.195,.69,9).scale(1,1,.72),
      limb: new THREE.CapsuleGeometry(.092,.44,3,7),
      pedShadow: new THREE.PlaneGeometry(0.95, 0.95),
      carShadow: new THREE.PlaneGeometry(3.1, 5.2),
      barrel: new THREE.CylinderGeometry(0.48, 0.48, 1.28, 12),
      pump: new THREE.BoxGeometry(0.98, 2.0, 0.68),
      hydrant: new THREE.CylinderGeometry(0.24, 0.28, 0.96, 10),
      lampPole: new THREE.CylinderGeometry(0.1, 0.15, 5.4, 7),
      lampHead: new THREE.BoxGeometry(0.82, 0.22, 0.36),
      crate: new THREE.BoxGeometry(1.18, 1.18, 1.18),
      stallBase: new THREE.BoxGeometry(2.7, 1.0, 1.45),
      stallRoof: new THREE.BoxGeometry(3.0, 0.24, 1.9),
      barricade: new THREE.BoxGeometry(3.2, 1.08, 0.46),
      carBody: coachwork([[-.36,.87,-2,2,.22],[-.21,1,-2.085,2.06,.21],
        [.21,1,-2.04,2.04,.21],[.34,.96,-1.94,1.96,.28],[.37,.9,-1.87,1.87,.25]]),
      carCab: coachwork([[.228,.81,-.91,.79,.15],[.32,.73,-.825,.74,.18]]),
      carGlass: coachwork([[-.27,.925,-1.42,1.43,.16],[.24,.795,-.896,.776,.18]]),
      carWheel: new THREE.CylinderGeometry(0.37, 0.37, 0.32, 16),
      carRim: new THREE.CylinderGeometry(0.2, 0.2, 0.34, 6),
      sirenLight: new THREE.BoxGeometry(0.48, 0.22, 0.32),
      ring: new THREE.RingGeometry(0.15, 1.0, 28),
      bomb: new THREE.ConeGeometry(0.58, 1.9, 8),
    };
    this.geo.pedShadow.rotateX(-Math.PI / 2);
    this.geo.carShadow.rotateX(-Math.PI / 2);
    this.geo.carWheel.rotateZ(Math.PI / 2);
    this.geo.carRim.rotateZ(Math.PI / 2);
    this.geo.ring.rotateX(-Math.PI / 2);
    this.geo.bomb.rotateX(Math.PI);

    this.mat = {
      skin: new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.7 }),
      shadow: new THREE.MeshBasicMaterial({
        map: this.textures.blobShadow,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      }),
      barrel: new THREE.MeshStandardMaterial({ map: this.textures.barrel, roughness: 0.36, metalness: 0.45 }),
      pump: new THREE.MeshStandardMaterial({ color: 0xff3b14, roughness: 0.35, metalness: 0.35 }),
      pumpScreen: new THREE.MeshBasicMaterial({ color: 0x22ff99 }),
      hydrant: new THREE.MeshStandardMaterial({ color: 0xe61919, roughness: 0.35, metalness: 0.4 }),
      metal: new THREE.MeshStandardMaterial({ color: 0x4b5260, roughness: 0.45, metalness: 0.65 }),
      lampGlow: new THREE.MeshBasicMaterial({ color: 0xfff6c2 }),
      lampHalo: new THREE.SpriteMaterial({
        map: this.textures.glow,
        color: 0xffe499,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      crate: new THREE.MeshStandardMaterial({ map: this.textures.crate, roughness: 0.8 }),
      barricade: new THREE.MeshStandardMaterial({ color: 0xff7700, roughness: 0.5 }),
      tire: new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.85 }),
      rim: new THREE.MeshStandardMaterial({ color: 0xd0d7e2, roughness: 0.3, metalness: 0.8 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x1e344a, roughness: 0.14, metalness: 0.78 }),
      headlight: new THREE.MeshBasicMaterial({ color: 0xffffcc }),
      taillight: new THREE.MeshBasicMaterial({ color: 0xe01b24 }),
      copWhite: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.28, metalness: 0.3 }),
      copBlack: new THREE.MeshStandardMaterial({ color: 0x14171f, roughness: 0.25, metalness: 0.45 }),
      sirenRed: new THREE.MeshBasicMaterial({ color: 0xff1e2d }),
      sirenBlue: new THREE.MeshBasicMaterial({ color: 0x1e88ff }),
      bomb: new THREE.MeshStandardMaterial({ color: 0x23252c, roughness: 0.4, metalness: 0.6 }),
      bombTip: new THREE.MeshBasicMaterial({ color: 0xff2200 }),
    };
  }

  _createPedestrians() {
    for (let i = 0; i < MAX_PEDS; i++) {
      const shirtHex = SHIRT_COLORS[i % SHIRT_COLORS.length];
      const pantsHex = PANTS_COLORS[i % PANTS_COLORS.length];
      const hairHex = HAIR_COLORS[i % HAIR_COLORS.length];
      const shirtMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.75 });
      const pantsMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.82 });
      const hairMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.85 });

      const root = new THREE.Group();
      const shadow = new THREE.Mesh(this.geo.pedShadow, this.mat.shadow);
      shadow.position.y = 0.04;

      const torso = new THREE.Mesh(this.geo.torso, shirtMat);
      torso.position.y = 0.94;
      torso.castShadow = true;

      const head = new THREE.Mesh(this.geo.head, this.mat.skin);
      head.position.y = 1.46;
      const hair = new THREE.Mesh(this.geo.hair, hairMat);
      hair.position.y = 1.591;

      const legL = new THREE.Mesh(this.geo.limb, pantsMat);
      legL.position.set(0.122, 0.31, 0);
      const legR = new THREE.Mesh(this.geo.limb, pantsMat);
      legR.position.set(-0.122, 0.31, 0);

      const armL = new THREE.Mesh(this.geo.limb, shirtMat);
      armL.position.set(0.29, 0.99, 0);
      const armR = new THREE.Mesh(this.geo.limb, shirtMat);
      armR.position.set(-0.29, 0.99, 0);

      root.add(shadow, torso, head, hair, legL, legR, armL, armR);
      this.scene.add(root);

      const pt = this.city.randomSidewalkPoint();
      this.peds.push({
        mesh: root, legL, legR, armL, armR, shadow,
        shirtColor: shirtHex,
        x: pt.x, y: 0, z: pt.z,
        vx: 0, vy: 0, vz: 0,
        heading: Math.random() * Math.PI * 2,
        walkSpeed: randRange(2.2, 3.8),
        phase: Math.random() * 6.28,
        state: 'walk',
        timer: randRange(2, 6),
        vrx: 0, vrz: 0,
      });
    }
  }

  _createVehicles() {
    const total = MAX_TRAFFIC + MAX_POLICE;
    for (let i = 0; i < total; i++) {
      const isPolice = i >= MAX_TRAFFIC;
      const g = new THREE.Group();
      const bodyMat = isPolice
        ? this.mat.copBlack
        : new THREE.MeshStandardMaterial({
            color: TRAFFIC_COLORS[i % TRAFFIC_COLORS.length],
            roughness: 0.28,
            metalness: 0.38,
          });
      const cabMat = isPolice ? this.mat.copWhite : bodyMat;

      const shadow = new THREE.Mesh(this.geo.carShadow, this.mat.shadow);
      shadow.position.y = 0.04;
      g.add(shadow);

      const body = new THREE.Mesh(this.geo.carBody, bodyMat);
      body.position.y = 0.62;
      body.castShadow = true;
      g.add(body);

      const cab = new THREE.Mesh(this.geo.carCab, cabMat);
      cab.position.set(0, 1.2, -0.14);
      cab.castShadow = true;
      g.add(cab);

      const glass = new THREE.Mesh(this.geo.carGlass, this.mat.glass);
      glass.position.set(0, 1.21, -0.14);
      g.add(glass);

      for (const side of [-1,1]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(.54,.15,.08),this.mat.headlight);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(.56,.145,.08),this.mat.taillight);
        hl.position.set(.645*side,.76,2.033);
        tl.position.set(.65*side,.72,-2.036);
        g.add(hl,tl);
      }

      const wCoords = [[0.98, 0.37, 1.25], [-0.98, 0.37, 1.25], [0.98, 0.37, -1.25], [-0.98, 0.37, -1.25]];
      for (const [wx, wy, wz] of wCoords) {
        const w = new THREE.Mesh(this.geo.carWheel, this.mat.tire);
        w.position.set(wx, wy, wz);
        const r = new THREE.Mesh(this.geo.carRim, this.mat.rim);
        r.position.set(wx, wy, wz);
        g.add(w, r);
      }

      let sirenL = null;
      let sirenR = null;
      let haloL = null;
      let haloR = null;
      if (isPolice) {
        // Quebra-mato frontal policial
        const pushBar = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.35, 0.24), this.mat.metal);
        pushBar.position.set(0, 0.56, 2.15);
        g.add(pushBar);

        sirenL = new THREE.Mesh(this.geo.sirenLight, this.mat.sirenRed.clone());
        sirenL.position.set(0.34, 1.6, -0.14);
        sirenR = new THREE.Mesh(this.geo.sirenLight, this.mat.sirenBlue.clone());
        sirenR.position.set(-0.34, 1.6, -0.14);

        // Halos aditivos luminosos de sirene (super visíveis de longe!)
        haloL = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.textures.glow,
          color: 0xff1e2d, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false,
        }));
        haloL.position.set(0.34, 1.65, -0.14);
        haloR = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.textures.glow,
          color: 0x1e88ff, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false,
        }));
        haloR.position.set(-0.34, 1.65, -0.14);
        haloL.scale.set(4,3,1);
        haloR.scale.set(4,3,1);
        g.add(sirenL, sirenR, haloL, haloR);
      }

      this.scene.add(g);

      const rp = this.city.randomRoadPoint();
      const v = {
        mesh: g, body, bodyMat, sirenL, sirenR, haloL, haloR,
        isPolice,
        active: !isPolice,
        x: rp.x, y: 0, z: rp.z,
        vx: 0, vy: 0, vz: 0,
        dirX: rp.dirX, dirZ: rp.dirZ,
        heading: Math.atan2(rp.dirX, rp.dirZ),
        cruiseSpeed: isPolice ? 34 : randRange(13, 21),
        hp: isPolice ? 65 : 45,
        burning: false,
        burnTimer: 0,
        dead: false,
        respawnTimer: 0,
        spinRate: 0,
        turnCooldown: 0,
        hitCooldown: 0,
      };
      g.visible = v.active;
      this.vehicles.push(v);
    }
  }

  _createAirstrikePool() {
    for (let i = 0; i < MAX_AIRSTRIKES; i++) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xff1828,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.geo.ring, ringMat);
      ring.position.y = 0.1;
      ring.visible = false;
      this.scene.add(ring);

      const bombGroup = new THREE.Group();
      const bBody = new THREE.Mesh(this.geo.bomb, this.mat.bomb);
      const bTip = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 8), this.mat.bombTip);
      bTip.position.y = -0.82;
      bombGroup.add(bBody, bTip);
      bombGroup.visible = false;
      this.scene.add(bombGroup);

      this.airstrikes.push({
        active: false, ring, bomb: bombGroup,
        x: 0, z: 0, timer: 0, maxTimer: 1.55, radius: 11.5,
      });
    }
  }

  resetProps() {
    for (const p of this.props) this.scene.remove(p.mesh);
    this.props.length = 0;
    this.geysers.length = 0;
    this.pendingBlasts.length = 0;

    for (const gp of this.city.gasPumps) this._addProp('gaspump', gp.x, gp.z);
    for (const sp of this.city.propSpawns) this._addProp(sp.type, sp.x, sp.z);
  }

  _addProp(type, x, z) {
    let mesh;
    let radius = 0.75;
    let colorA = 0xbb7733;
    let colorB = 0x774411;

    if (type === 'barrel') {
      mesh = new THREE.Mesh(this.geo.barrel, this.mat.barrel);
      mesh.position.set(x, 0.64, z);
      mesh.castShadow = true;
      radius = 0.65;
      colorA = 0xd91a1a; colorB = 0xffcc00;
    } else if (type === 'gaspump') {
      mesh = new THREE.Group();
      const base = new THREE.Mesh(this.geo.pump, this.mat.pump);
      base.position.y = 1.0;
      base.castShadow = true;
      const scr = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.72), this.mat.pumpScreen);
      scr.position.y = 1.48;
      mesh.add(base, scr);
      mesh.position.set(x, 0, z);
      radius = 0.9;
      colorA = 0xff3b14; colorB = 0xeeeeee;
    } else if (type === 'hydrant') {
      mesh = new THREE.Mesh(this.geo.hydrant, this.mat.hydrant);
      mesh.position.set(x, 0.48, z);
      mesh.castShadow = true;
      radius = 0.48;
      colorA = 0xe61919; colorB = 0x33ccff;
    } else if (type === 'lamp') {
      mesh = new THREE.Group();
      const pole = new THREE.Mesh(this.geo.lampPole, this.mat.metal);
      pole.position.y = 2.7;
      const head = new THREE.Mesh(this.geo.lampHead, this.mat.lampGlow);
      head.position.set(0.38, 5.35, 0);
      const halo = new THREE.Sprite(this.mat.lampHalo);
      halo.scale.set(3.7,3.2,1);
      halo.position.set(0.38, 5.15, 0);
      mesh.add(pole, head, halo);
      mesh.position.set(x, 0, z);
      radius = 0.45;
      colorA = 0x5d6470; colorB = 0xfff3b0;
    } else if (type === 'stall') {
      mesh = new THREE.Group();
      const base = new THREE.Mesh(this.geo.stallBase, this.mat.crate);
      base.position.y = 0.5;
      base.castShadow = true;
      const roofCol = pick([0xe63946, 0x00b4d8, 0xffaa00, 0x2ec46a]);
      const roof = new THREE.Mesh(this.geo.stallRoof, new THREE.MeshStandardMaterial({ color: roofCol, roughness: 0.6 }));
      roof.position.y = 2.18;
      roof.castShadow = true;
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.1, 0.14), this.mat.crate);
      p1.position.set(-1.2, 1.05, -0.6);
      const p2 = p1.clone(); p2.position.x = 1.2;
      const p3 = p1.clone(); p3.position.z = 0.6;
      const p4 = p2.clone(); p4.position.z = 0.6;
      mesh.add(base, roof, p1, p2, p3, p4);
      mesh.position.set(x, 0, z);
      radius = 1.45;
      colorA = 0xb97e3f; colorB = roofCol;
    } else if (type === 'barricade') {
      mesh = new THREE.Mesh(this.geo.barricade, this.mat.barricade);
      mesh.position.set(x, 0.54, z);
      mesh.castShadow = true;
      radius = 1.4;
      colorA = 0xff8800; colorB = 0xffffff;
    } else {
      mesh = new THREE.Mesh(this.geo.crate, this.mat.crate);
      mesh.position.set(x, 0.59, z);
      mesh.castShadow = true;
      radius = 0.8;
      colorA = 0xb97e3f; colorB = 0x7c4e20;
    }

    this.scene.add(mesh);
    this.props.push({ type, mesh, x, z, radius, colorA, colorB, alive: true, respawnTimer: 0 });
  }

  reset(playerX, playerZ) {
    this.resetProps();
    this.airstrikeTimer = 3.5;
    for (const a of this.airstrikes) {
      a.active = false;
      a.ring.visible = false;
      a.bomb.visible = false;
    }

    for (const p of this.peds) {
      const pt = this.city.randomSidewalkPoint();
      p.x = pt.x; p.y = 0; p.z = pt.z;
      p.vx = 0; p.vy = 0; p.vz = 0;
      p.state = 'walk';
      p.mesh.visible = true;
      p.shadow.visible = true;
      p.mesh.rotation.set(0, p.heading, 0);
      p.mesh.position.set(p.x, 0, p.z);
    }

    for (const v of this.vehicles) {
      v.active = !v.isPolice;
      v.dead = false;
      v.burning = false;
      v.hp = v.isPolice ? 65 : 45;
      v.hitCooldown = 0;
      v.mesh.visible = v.active;
      if (v.active) this._respawnVehicleFar(v, playerX, playerZ);
    }
  }

  spawnCrowdNear(x, z, count = 8) {
    let moved = 0;
    for (const p of this.peds) {
      if (moved >= count) break;
      if (p.state === 'walk' && distSq2D(p.x, p.z, x, z) > 1600) {
        const ang = Math.random() * Math.PI * 2;
        const r = randRange(3, 10);
        const nx = clamp(x + Math.cos(ang) * r, -CITY_HALF + 5, CITY_HALF - 5);
        const nz = clamp(z + Math.sin(ang) * r, -CITY_HALF + 5, CITY_HALF - 5);
        if (!this.city.isInsideBuilding(nx, nz, 1.2)) {
          p.x = nx; p.z = nz; p.y = 0;
          p.mesh.position.set(nx, 0, nz);
          moved++;
        }
      }
    }
  }

  spawnRoadblockNear(x, z) {
    if (this.props.length > 145) return;
    const rx = ROAD_CENTERS.reduce((best, c) => (Math.abs(c - x) < Math.abs(best - x) ? c : best), 0);
    const rz = clamp(z + (Math.random() < 0.5 ? 18 : -18), -CITY_HALF + 16, CITY_HALF - 16);
    if (this.city.isInsideBuilding(rx, rz, 3)) return;
    this._addProp('barricade', rx - 2.6, rz);
    this._addProp('barrel', rx, rz);
    this._addProp('barricade', rx + 2.6, rz);
  }

  queueExplosion(x, y, z, radius, scale, delay = 0, source = 'blast') {
    this.pendingBlasts.push({ x, y, z, radius, scale, delay, source });
  }

  triggerExplosion(x, y, z, radius, scale, car, effects, audio, callbacks, source = 'blast') {
    effects.spawnExplosion(x, y, z, radius, scale);
    if (audio) audio.playExplosion(scale);
    if (callbacks.onExplosion) callbacks.onExplosion(x, z, radius, scale, source);

    const r2 = radius * radius;
    let kills = 0;

    for (const p of this.peds) {
      if (p.state === 'dead') continue;
      const d2 = distSq2D(p.x, p.z, x, z);
      if (d2 < r2) {
        const d = Math.max(0.5, Math.sqrt(d2));
        const push = (1 - d / radius) * 24 + 8;
        const dx = (p.x - x) / d;
        const dz = (p.z - z) / d;
        p.state = 'dead';
        p.timer = randRange(3.5, 6);
        p.mesh.visible = false;
        effects.spawnGoreBurst(p.x, 0.9, p.z, dx * push, dz * push, p.shirtColor, 1.25);
        kills++;
      } else if (d2 < r2 * 4.5 && p.state === 'walk') {
        p.state = 'panic';
        p.timer = 5;
        p.heading = Math.atan2(p.x - x, p.z - z);
      }
    }
    if (kills > 0 && callbacks.onPedKill) {
      callbacks.onPedKill(kills, x, z, source);
    }

    for (const pr of this.props) {
      if (!pr.alive) continue;
      const d2 = distSq2D(pr.x, pr.z, x, z);
      if (d2 < r2 * 0.95) {
        this._destroyProp(pr, (pr.x - x) * 2, (pr.z - z) * 2, effects, audio, callbacks, true);
      }
    }

    for (const v of this.vehicles) {
      if (!v.active || v.dead) continue;
      const d2 = distSq2D(v.x, v.z, x, z);
      if (d2 < r2) {
        const d = Math.max(1, Math.sqrt(d2));
        const dx = (v.x - x) / d;
        const dz = (v.z - z) / d;
        v.vx += dx * 22;
        v.vz += dz * 22;
        v.vy = Math.max(v.vy, 9.5);
        v.spinRate = randRange(-10, 10);
        if (!v.burning) {
          v.burning = true;
          v.burnTimer = 0.28;
        }
      }
    }

    if (!car.dead) {
      const cd2 = distSq2D(car.x, car.z, x, z);
      if (cd2 < r2) {
        const d = Math.max(1.2, Math.sqrt(cd2));
        const falloff = 1 - d / radius;
        const dx = (car.x - x) / d;
        const dz = (car.z - z) / d;
        car.vx += dx * falloff * 18;
        car.vz += dz * falloff * 18;
        car.vy = Math.max(car.vy, falloff * 7);
        if (falloff > 0.35) car.grounded = false;
        const dmgScale = car.isNitro ? 0.35 : 1.0;
        const dmg = falloff * (source === 'airstrike' ? 32 : 20) * dmgScale;
        car.damage(dmg, effects, callbacks.onPlayerDeath);
      }
    }
  }

  _destroyProp(pr, impVx, impVz, effects, audio, callbacks, fromBlast = false) {
    pr.alive = false;
    pr.mesh.visible = false;
    pr.respawnTimer = 32;

    if (pr.type === 'barrel') {
      this.queueExplosion(pr.x, 0.7, pr.z, 13.5, 1.18, fromBlast ? randRange(0.08, 0.2) : 0, 'barrel');
      if (callbacks.onPropSmash) callbacks.onPropSmash(pr.type, pr.x, pr.z);
    } else if (pr.type === 'gaspump') {
      this.queueExplosion(pr.x, 1.2, pr.z, 19.0, 1.7, fromBlast ? randRange(0.14, 0.3) : 0, 'gaspump');
      if (callbacks.onPropSmash) callbacks.onPropSmash(pr.type, pr.x, pr.z);
    } else if (pr.type === 'hydrant') {
      effects.spawnPropSmash(pr.x, 0.5, pr.z, impVx, impVz, pr.colorA, pr.colorB, 8);
      this.geysers.push({ x: pr.x, z: pr.z, life: 7.5 });
      if (audio && !fromBlast) audio.playPropSmash();
      if (callbacks.onPropSmash) callbacks.onPropSmash(pr.type, pr.x, pr.z);
    } else {
      effects.spawnPropSmash(pr.x, 0.8, pr.z, impVx, impVz, pr.colorA, pr.colorB, 11);
      if (audio && !fromBlast) audio.playPropSmash();
      if (callbacks.onPropSmash) callbacks.onPropSmash(pr.type, pr.x, pr.z);
    }
  }

  _respawnVehicleFar(v, px, pz) {
    for (let t = 0; t < 16; t++) {
      const rp = this.city.randomRoadPoint();
      if (distSq2D(rp.x, rp.z, px, pz) > 2500) {
        v.x = rp.x; v.y = 0; v.z = rp.z;
        v.dirX = rp.dirX; v.dirZ = rp.dirZ;
        v.heading = Math.atan2(v.dirX, v.dirZ);
        v.vx = v.dirX * v.cruiseSpeed;
        v.vz = v.dirZ * v.cruiseSpeed;
        v.vy = 0;
        v.dead = false;
        v.burning = false;
        v.hp = v.isPolice ? 65 : 45;
        v.spinRate = 0;
        v.mesh.visible = true;
        v.mesh.rotation.set(0, v.heading, 0);
        v.mesh.position.set(v.x, 0, v.z);
        return;
      }
    }
  }

  update(dt, car, chaosLevel, effects, audio, callbacks) {
    for (let i = this.pendingBlasts.length - 1; i >= 0; i--) {
      const b = this.pendingBlasts[i];
      b.delay -= dt;
      if (b.delay <= 0) {
        this.pendingBlasts.splice(i, 1);
        this.triggerExplosion(b.x, b.y, b.z, b.radius, b.scale, car, effects, audio, callbacks, b.source);
      }
    }

    const desiredCops = chaosLevel <= 0 ? 0 : Math.min(MAX_POLICE, chaosLevel + 1);
    let activeCops = 0;
    for (const v of this.vehicles) {
      if (!v.isPolice) continue;
      if (v.active) activeCops++;
      else if (activeCops < desiredCops) {
        v.active = true;
        activeCops++;
        this._respawnVehicleFar(v, car.x, car.z);
      }
    }

    // Jato animado na fonte central da praça
    if (Math.random() < 0.45) {
      effects.spawnParticle(
        randRange(-0.3, 0.3), 2.1, randRange(-0.3, 0.3),
        randRange(-1.4, 1.4), randRange(5.5, 8.2), randRange(-1.4, 1.4),
        0.24, 0.08, 0.65,
        Math.random() > 0.3 ? 0x66e8ff : 0xffffff,
        18, 0.98
      );
    }

    this._updatePedestrians(dt, car, effects, audio, callbacks);
    this._updateVehicles(dt, car, effects, audio, callbacks);
    this._updateProps(dt, car, effects, audio, callbacks);
    this._updateAirstrikes(dt, car, chaosLevel, effects, audio, callbacks);
  }

  _updatePedestrians(dt, car, effects, audio, callbacks) {
    const carSpd = car.speed;
    for (let i = 0; i < this.peds.length; i++) {
      const p = this.peds[i];
      if (p.state === 'dead') {
        p.timer -= dt;
        if (p.timer <= 0) {
          const pt = this.city.randomSidewalkPoint();
          if (distSq2D(pt.x, pt.z, car.x, car.z) > 1600) {
            p.x = pt.x; p.y = 0; p.z = pt.z;
            p.state = 'walk';
            p.timer = randRange(2, 5);
            p.mesh.visible = true;
            p.shadow.visible = true;
            p.mesh.rotation.set(0, p.heading, 0);
          }
        }
        continue;
      }

      if (p.state === 'ragdoll') {
        p.vy -= 28 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.mesh.position.set(p.x, p.y, p.z);
        p.mesh.rotation.x += p.vrx * dt;
        p.mesh.rotation.z += p.vrz * dt;
        if (Math.random() < 0.5) {
          effects.spawnParticle(p.x, p.y + 0.5, p.z, 0, 1, 0, 0.22, 0.05, 0.35, 0xd40814, 20, 0.96, true);
        }
        if (p.y <= 0.1 || this.city.isInsideBuilding(p.x, p.z, 0.4)) {
          p.state = 'dead';
          p.timer = randRange(3, 6);
          p.mesh.visible = false;
          effects.spawnGoreBurst(p.x, 0.5, p.z, p.vx * 0.6, p.vz * 0.6, p.shirtColor, 1.0);
          if (audio) audio.playGoreSplat(1);
        }
        continue;
      }

      const d2 = distSq2D(p.x, p.z, car.x, car.z);
      if (d2 < 3.6 && car.y < 1.9 && carSpd > 3.5) {
        const hitHard = carSpd > 14 || car.isNitro;
        car.coatBlood(0.2);
        car.addNitro(10);
        if (hitHard) {
          p.state = 'dead';
          p.timer = randRange(3, 5.5);
          p.mesh.visible = false;
          effects.spawnGoreBurst(p.x, 0.85, p.z, car.vx, car.vz, p.shirtColor, car.isNitro ? 1.45 : 1.15);
          effects.addScreenBlood(car.isNitro ? 4 : 2);
          if (callbacks.onPedKill) callbacks.onPedKill(1, p.x, p.z, 'roadkill');
        } else {
          p.state = 'ragdoll';
          p.shadow.visible = false;
          p.vx = car.vx * 1.4 + randRange(-4, 4);
          p.vz = car.vz * 1.4 + randRange(-4, 4);
          p.vy = randRange(7, 13);
          p.vrx = randRange(-16, 16);
          p.vrz = randRange(-16, 16);
          effects.spawnGoreBurst(p.x, 0.8, p.z, car.vx * 0.5, car.vz * 0.5, p.shirtColor, 0.5);
          if (callbacks.onPedKill) callbacks.onPedKill(1, p.x, p.z, 'roadkill');
        }
        continue;
      }

      if (d2 < 240 && carSpd > 10) {
        p.state = 'panic';
        p.timer = 2.6;
        p.heading = Math.atan2(p.x - car.x, p.z - car.z) + randRange(-0.4, 0.4);
      }

      p.timer -= dt;
      if (p.timer <= 0) {
        p.state = 'walk';
        p.heading += randRange(-1.4, 1.4);
        p.timer = randRange(2.5, 5.5);
      }

      const spd = p.state === 'panic' ? p.walkSpeed * 2.45 : p.walkSpeed;
      const nx = p.x + Math.sin(p.heading) * spd * dt;
      const nz = p.z + Math.cos(p.heading) * spd * dt;
      if (this.city.isInsideBuilding(nx, nz, 0.7)) {
        p.heading += Math.PI * 0.75 + randRange(-0.4, 0.4);
      } else {
        p.x = nx;
        p.z = nz;
      }

      p.phase += dt * (p.state === 'panic' ? 18 : 8.5);
      const swing = Math.sin(p.phase) * (p.state === 'panic' ? 0.85 : 0.45);
      p.legL.rotation.x = swing;
      p.legR.rotation.x = -swing;
      if (p.state === 'panic') {
        p.armL.rotation.x = -2.6 + swing * 0.35;
        p.armR.rotation.x = -2.6 - swing * 0.35;
      } else {
        p.armL.rotation.x = -swing * 0.6;
        p.armR.rotation.x = swing * 0.6;
      }

      p.mesh.position.set(p.x, 0, p.z);
      p.mesh.rotation.set(0, p.heading, 0);
    }
  }

  _updateVehicles(dt, car, effects, audio, callbacks) {
    let minCopD2 = 999999;
    const now = performance.now();

    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (!v.active) continue;
      if (v.hitCooldown > 0) v.hitCooldown -= dt;

      if (v.dead) {
        v.respawnTimer -= dt;
        if (v.respawnTimer <= 0) this._respawnVehicleFar(v, car.x, car.z);
        continue;
      }

      if (v.isPolice && v.sirenL && v.sirenR) {
        const flash = Math.floor(now / 130) % 2 === 0;
        v.sirenL.material.color.setHex(flash ? 0xff1122 : 0x330008);
        v.sirenR.material.color.setHex(flash ? 0x001033 : 0x1188ff);
        if (v.haloL && v.haloR) {
          v.haloL.visible = flash;
          v.haloR.visible = !flash;
        }
        const cd2 = distSq2D(v.x, v.z, car.x, car.z);
        if (cd2 < minCopD2) minCopD2 = cd2;
      }

      if (v.burning) {
        v.burnTimer -= dt;
        v.vy -= 26 * dt;
        v.y += v.vy * dt;
        if (v.y < 0) { v.y = 0; v.vy = -v.vy * 0.3; v.vx *= 0.85; v.vz *= 0.85; }
        v.x += v.vx * dt;
        v.z += v.vz * dt;
        v.heading += v.spinRate * dt;
        const c = this.city.resolveCircleCollision(v.x, v.z, 1.5);
        if (c.hit) { v.x = c.x; v.z = c.z; v.vx *= -0.5; v.vz *= -0.5; }
        v.mesh.position.set(v.x, v.y, v.z);
        v.mesh.rotation.set(0, v.heading, v.y > 0.2 ? v.spinRate * 0.08 : 0);

        if (Math.random() < 0.78) {
          effects.spawnParticle(
            v.x + randRange(-0.8, 0.8), v.y + 1.1, v.z + randRange(-0.8, 0.8),
            randRange(-2, 2), randRange(3, 7), randRange(-2, 2),
            0.7, 0.1, 0.42, Math.random() > 0.3 ? 0xff5500 : 0x222024, -3, 0.95
          );
        }
        if (v.burnTimer <= 0) {
          v.dead = true;
          v.mesh.visible = false;
          v.respawnTimer = v.isPolice ? 6.5 : 8.0;
          this.queueExplosion(v.x, v.y + 0.8, v.z, v.isPolice ? 14.5 : 12.5, v.isPolice ? 1.35 : 1.15, 0, v.isPolice ? 'police' : 'traffic');
          if (callbacks.onVehicleKill) callbacks.onVehicleKill(v.isPolice, v.x, v.z);
        }
        continue;
      }

      if (v.isPolice && !car.dead) {
        const dx = (car.x + car.vx * 0.35) - v.x;
        const dz = (car.z + car.vz * 0.35) - v.z;
        const desiredH = Math.atan2(dx, dz);
        let diff = ((desiredH - v.heading + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        v.heading += clamp(diff, -3.4 * dt, 3.4 * dt);
        const fx = Math.sin(v.heading);
        const fz = Math.cos(v.heading);
        const targetSpd = v.cruiseSpeed + (distSq2D(v.x, v.z, car.x, car.z) > 1600 ? 12 : 0);
        v.vx += (fx * targetSpd - v.vx) * Math.min(1, dt * 3.8);
        v.vz += (fz * targetSpd - v.vz) * Math.min(1, dt * 3.8);
      } else {
        if (v.turnCooldown > 0) v.turnCooldown -= dt;
        if (v.turnCooldown <= 0) {
          for (const rx of ROAD_CENTERS) {
            if (Math.abs(v.x - rx) < 4.5) {
              for (const rz of ROAD_CENTERS) {
                if (Math.abs(v.z - rz) < 4.5 && Math.random() < 0.35) {
                  const tmp = v.dirX;
                  v.dirX = Math.random() < 0.5 ? -v.dirZ : v.dirZ;
                  v.dirZ = Math.random() < 0.5 ? tmp : -tmp;
                  if (v.dirX === 0 && v.dirZ === 0) v.dirZ = 1;
                  v.heading = Math.atan2(v.dirX, v.dirZ);
                  v.turnCooldown = 2.0;
                }
              }
            }
          }
        }
        v.vx += (v.dirX * v.cruiseSpeed - v.vx) * Math.min(1, dt * 4);
        v.vz += (v.dirZ * v.cruiseSpeed - v.vz) * Math.min(1, dt * 4);
      }

      if (v.y > 0 || v.vy !== 0) {
        v.vy -= 28 * dt;
        v.y += v.vy * dt;
        if (v.y < 0) { v.y = 0; v.vy = 0; }
      }
      v.x += v.vx * dt;
      v.z += v.vz * dt;

      const vc = this.city.resolveCircleCollision(v.x, v.z, 1.55);
      if (vc.hit) {
        v.x = vc.x;
        v.z = vc.z;
        if (v.isPolice) {
          v.heading = Math.atan2(vc.nx, vc.nz) + randRange(-0.5, 0.5);
          v.vx = vc.nx * 14;
          v.vz = vc.nz * 14;
        } else {
          v.dirX = -v.dirX;
          v.dirZ = -v.dirZ;
          v.heading = Math.atan2(v.dirX, v.dirZ);
          v.vx = v.dirX * v.cruiseSpeed;
          v.vz = v.dirZ * v.cruiseSpeed;
        }
      }

      if (!car.dead && v.hitCooldown <= 0 && Math.abs(car.y - v.y) < 1.8) {
        const dx = v.x - car.x;
        const dz = v.z - car.z;
        const d2 = dx * dx + dz * dz;
        const minDist = 2.95;
        if (d2 < minDist * minDist && d2 > 1e-5) {
          const dist = Math.sqrt(d2);
          const nx = dx / dist;
          const nz = dz / dist;
          const pen = minDist - dist;
          v.x += nx * pen * 0.7;
          v.z += nz * pen * 0.7;
          car.x -= nx * pen * 0.3;
          car.z -= nz * pen * 0.3;

          const relSpd = Math.hypot(car.vx - v.vx, car.vz - v.vz);
          const midX = (car.x + v.x) * 0.5;
          const midZ = (car.z + v.z) * 0.5;
          effects.spawnSparks(midX, 0.85, midZ, nx, nz, 16);
          if (audio) audio.playCrash(clamp(relSpd / 40, 0.35, 1.0));
          v.hitCooldown = 0.22;

          if (car.isNitro || car.speed > 34) {
            v.vx = car.vx * 1.15 + nx * 18;
            v.vz = car.vz * 1.15 + nz * 18;
            v.vy = randRange(7, 13);
            v.spinRate = randRange(-11, 11);
            v.burning = true;
            v.burnTimer = car.isNitro ? 0.22 : 0.65;
            car.addNitro(18);
            if (!car.isNitro) {
              car.vx *= 0.8;
              car.vz *= 0.8;
              car.damage(8, effects, callbacks.onPlayerDeath);
            }
            if (callbacks.onVehicleRam) callbacks.onVehicleRam(v.isPolice, midX, midZ);
          } else {
            v.vx += nx * 14;
            v.vz += nz * 14;
            car.vx -= nx * 9;
            car.vz -= nz * 9;
            v.hp -= 22 + relSpd * 0.8;
            if (v.hp <= 0) {
              v.burning = true;
              v.burnTimer = 0.7;
              v.vy = 6;
              v.spinRate = randRange(-8, 8);
            }
            car.damage(v.isPolice ? 12 : 7, effects, callbacks.onPlayerDeath);
            if (callbacks.onWallHit) callbacks.onWallHit(relSpd * 0.8);
          }
        }
      }

      v.mesh.position.set(v.x, v.y, v.z);
      v.mesh.rotation.set(0, v.heading, 0);
    }

    this.nearestCopDist = Math.sqrt(minCopD2);
  }

  _updateProps(dt, car, effects, audio, callbacks) {
    for (let i = 0; i < this.props.length; i++) {
      const pr = this.props[i];
      if (!pr.alive) {
        pr.respawnTimer -= dt;
        if (pr.respawnTimer <= 0 && distSq2D(pr.x, pr.z, car.x, car.z) > 6400) {
          pr.alive = true;
          pr.mesh.visible = true;
        }
        continue;
      }

      const rSum = pr.radius + 1.45;
      if (car.y < 2.2 && distSq2D(pr.x, pr.z, car.x, car.z) < rSum * rSum) {
        this._destroyProp(pr, car.vx, car.vz, effects, audio, callbacks, false);
        car.addNitro(pr.type === 'barrel' || pr.type === 'gaspump' ? 20 : 6);
        car.vx *= 0.96;
        car.vz *= 0.96;
      }
    }

    for (let i = this.geysers.length - 1; i >= 0; i--) {
      const g = this.geysers[i];
      g.life -= dt;
      if (g.life <= 0) {
        this.geysers.splice(i, 1);
        continue;
      }
      if (Math.random() < 0.88) {
        effects.spawnParticle(
          g.x + randRange(-0.2, 0.2), 0.3, g.z + randRange(-0.2, 0.2),
          randRange(-1.8, 1.8), randRange(13, 19), randRange(-1.8, 1.8),
          randRange(0.32, 0.62), 0.12, 0.85,
          Math.random() > 0.3 ? 0x55ddff : 0xffffff,
          24, 0.98
        );
      }
    }
  }

  _updateAirstrikes(dt, car, chaosLevel, effects, audio, callbacks) {
    if (chaosLevel >= 3 && !car.dead) {
      this.airstrikeTimer -= dt;
      if (this.airstrikeTimer <= 0) {
        const slot = this.airstrikes.find((a) => !a.active);
        if (slot) {
          const lead = randRange(1.0, 1.9);
          const tx = clamp(car.x + car.vx * lead + randRange(-14, 14), -CITY_HALF + 12, CITY_HALF - 12);
          const tz = clamp(car.z + car.vz * lead + randRange(-14, 14), -CITY_HALF + 12, CITY_HALF - 12);
          if (!this.city.isInsideBuilding(tx, tz, 2.5)) {
            slot.active = true;
            slot.x = tx;
            slot.z = tz;
            slot.maxTimer = chaosLevel >= 5 ? 1.35 : 1.65;
            slot.timer = slot.maxTimer;
            slot.ring.position.set(tx, 0.1, tz);
            slot.ring.visible = true;
            slot.bomb.position.set(tx, 70, tz);
            slot.bomb.visible = true;
            if (audio) audio.playAirstrikeWhistle();
          }
        }
        this.airstrikeTimer = chaosLevel >= 6 ? randRange(1.4, 2.4) : randRange(2.5, 4.2);
      }
    }

    for (const a of this.airstrikes) {
      if (!a.active) continue;
      a.timer -= dt;
      const t = 1 - clamp(a.timer / a.maxTimer, 0, 1);
      const pulse = 0.85 + Math.sin(t * 28) * 0.15;
      a.ring.scale.set(a.radius * pulse, a.radius * pulse, 1);
      a.ring.material.opacity = 0.38 + t * 0.62;
      a.bomb.position.set(a.x, (1 - t * t) * 70, a.z);

      if (a.timer <= 0) {
        a.active = false;
        a.ring.visible = false;
        a.bomb.visible = false;
        this.triggerExplosion(a.x, 0.8, a.z, a.radius + 3, 1.6, car, effects, audio, callbacks, 'airstrike');
      }
    }
  }
}
