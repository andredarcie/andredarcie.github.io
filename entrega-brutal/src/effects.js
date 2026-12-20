import * as THREE from 'three';
import { randRange } from './config.js';

const MAX_PARTICLES = 760;
const MAX_GIBS = 280;
const MAX_SPLATTERS = 340;
const MAX_SCORCHES = 90;
const MAX_SKIDS = 340;
const MAX_SHOCKWAVES = 14;
const MAX_FIREBALLS = 10;
const MAX_FLASH_LIGHTS = 4;

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export class EffectsManager {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;
    this.screenBlood = [];

    // Uma única chamada para os flocos de fumaça, respingos e faíscas.
    const pGeo = new THREE.PlaneGeometry(1.8,1.8);
    const pMat = new THREE.MeshBasicMaterial({
      map:textures.glow, transparent:true, depthWrite:false, opacity:.97,
    });
    pMat.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
        vec4 mvPosition = modelViewMatrix * instanceMatrix[3];
        mvPosition.xy += transformed.xy * length(instanceMatrix[0].xyz);
        gl_Position = projectionMatrix * mvPosition;
      `);
    };
    this.pMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.pMesh.frustumCulled = false;
    this.pMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particles = [];
    this.pCursor = 0;
    this._initInstancedPool(this.pMesh, MAX_PARTICLES, this.particles, () => ({
      active: false, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0,
      size: 0.2, endSize: 0, life: 0, maxLife: 1, gravity: 18, drag: 0.98,
      rx: 0, ry: 0, spin: 0, isBlood: false,
    }));
    scene.add(this.pMesh);

    // 2. Pool de Gibs 3D & Destroços (carne brilhante, ossos, madeira, sucata metálica)
    const gGeo = new THREE.BoxGeometry(1, 1, 1);
    const gMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.18 });
    this.gMesh = new THREE.InstancedMesh(gGeo, gMat, MAX_GIBS);
    this.gMesh.frustumCulled = false;
    this.gMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.gibs = [];
    this.gCursor = 0;
    this._initInstancedPool(this.gMesh, MAX_GIBS, this.gibs, () => ({
      active: false, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0,
      sx: 0.25, sy: 0.2, sz: 0.35, rx: 0, ry: 0, rz: 0,
      vrx: 0, vry: 0, vrz: 0, life: 0, maxLife: 6, isMeat: false, bounced: false,
    }));
    scene.add(this.gMesh);

    // 3. Pool de Poças de Sangue permanentes no asfalto (com brilho molhado!)
    const sGeo = new THREE.PlaneGeometry(1, 1);
    sGeo.rotateX(-Math.PI / 2);
    const sMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.splatter,
      transparent: true,
      alphaTest: 0.22,
      roughness: 0.16,
      metalness: 0.1,
      depthWrite: false,
    });
    this.splatMesh = new THREE.InstancedMesh(sGeo, sMat, MAX_SPLATTERS);
    this.splatMesh.frustumCulled = false;
    this.splatCursor = 0;
    this._initStaticInstanced(this.splatMesh, MAX_SPLATTERS);
    scene.add(this.splatMesh);

    // 4. Pool dedicado de Crateras Queimadas suaves (textura radial realista)
    const scGeo = new THREE.PlaneGeometry(1, 1);
    scGeo.rotateX(-Math.PI / 2);
    const scMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: textures.scorch,
      transparent: true,
      depthWrite: false,
    });
    this.scorchMesh = new THREE.InstancedMesh(scGeo, scMat, MAX_SCORCHES);
    this.scorchMesh.frustumCulled = false;
    this.scorchCursor = 0;
    this._initStaticInstanced(this.scorchMesh, MAX_SCORCHES);
    scene.add(this.scorchMesh);

    // 5. Pool de Marcas de Pneu (drift preto e RASTROS ENSANGUENTADOS!)
    const kGeo = new THREE.PlaneGeometry(0.42, 1.38);
    kGeo.rotateX(-Math.PI / 2);
    const kMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.skidMesh = new THREE.InstancedMesh(kGeo, kMat, MAX_SKIDS);
    this.skidMesh.frustumCulled = false;
    this.skidCursor = 0;
    this._initStaticInstanced(this.skidMesh, MAX_SKIDS);
    scene.add(this.skidMesh);

    // 6. Ondas de choque 3D aditivas de explosão
    this.shockwaves = [];
    const ringGeo = new THREE.RingGeometry(0.74, 1.0, 28);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffaa33,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.shockwaves.push({ mesh, active: false, life: 0, maxLife: 0.4, maxRadius: 12 });
    }

    // 7. Núcleos volumétricos incandescentes de bola de fogo (aditivos!)
    this.fireballs = [];
    for (let i = 0; i < MAX_FIREBALLS; i++) {
      const mat = new THREE.SpriteMaterial({
        map: textures.glow,
        color: 0xffdd77,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Sprite(mat);
      mesh.visible = false;
      scene.add(mesh);
      this.fireballs.push({ mesh, active: false, life: 0, maxLife: 0.32, maxRadius: 5.5 });
    }

    // 8. Luzes dinâmicas pooled para clarão de explosões
    this.flashLights = [];
    for (let i = 0; i < MAX_FLASH_LIGHTS; i++) {
      const light = new THREE.PointLight(0xff7722, 0, 44, 1.4);
      light.position.set(0, -100, 0);
      scene.add(light);
      this.flashLights.push({ light, life: 0, maxLife: 0.38, peak: 14 });
    }
    this.lightCursor = 0;
  }

  _initInstancedPool(mesh, count, arr, factory) {
    _dummy.position.set(0, -200, 0);
    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();
    _color.setHex(0xffffff);
    for (let i = 0; i < count; i++) {
      arr.push(factory());
      mesh.setMatrixAt(i, _dummy.matrix);
      mesh.setColorAt(i, _color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  }

  _initStaticInstanced(mesh, count) {
    _dummy.position.set(0, -200, 0);
    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();
    _color.setHex(0xffffff);
    for (let i = 0; i < count; i++) {
      mesh.setMatrixAt(i, _dummy.matrix);
      mesh.setColorAt(i, _color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  }

  reset() {
    this.screenBlood.length = 0;
    _dummy.position.set(0, -200, 0);
    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles[i].active = false;
      this.pMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.pMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < MAX_GIBS; i++) {
      this.gibs[i].active = false;
      this.gMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.gMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < MAX_SPLATTERS; i++) this.splatMesh.setMatrixAt(i, _dummy.matrix);
    this.splatMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < MAX_SCORCHES; i++) this.scorchMesh.setMatrixAt(i, _dummy.matrix);
    this.scorchMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < MAX_SKIDS; i++) this.skidMesh.setMatrixAt(i, _dummy.matrix);
    this.skidMesh.instanceMatrix.needsUpdate = true;

    for (const sw of this.shockwaves) { sw.active = false; sw.mesh.visible = false; }
    for (const fb of this.fireballs) { fb.active = false; fb.mesh.visible = false; }
    for (const fl of this.flashLights) { fl.life = 0; fl.light.intensity = 0; }
  }

  spawnParticle(x, y, z, vx, vy, vz, size, endSize, life, hexColor, gravity = 18, drag = 0.98, isBlood = false) {
    const idx = this.pCursor;
    this.pCursor = (this.pCursor + 1) % MAX_PARTICLES;
    const p = this.particles[idx];
    p.active = true;
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.size = size; p.endSize = endSize;
    p.life = life; p.maxLife = life;
    p.gravity = gravity; p.drag = drag;
    p.rx = Math.random() * 6.28;
    p.ry = Math.random() * 6.28;
    p.spin = randRange(-7, 7);
    p.isBlood = isBlood;
    _color.setHex(hexColor);
    if (!isBlood && Math.max(_color.r,_color.g,_color.b) > .65) _color.multiplyScalar(2.2);
    this.pMesh.setColorAt(idx, _color);
    this.pMesh.instanceColor.needsUpdate = true;
  }

  spawnGib(x, y, z, vx, vy, vz, sx, sy, sz, hexColor, isMeat = false, life = 7) {
    const idx = this.gCursor;
    this.gCursor = (this.gCursor + 1) % MAX_GIBS;
    const g = this.gibs[idx];
    g.active = true;
    g.x = x; g.y = y; g.z = z;
    g.vx = vx; g.vy = vy; g.vz = vz;
    g.sx = sx; g.sy = sy; g.sz = sz;
    g.rx = Math.random() * 6.28;
    g.ry = Math.random() * 6.28;
    g.rz = Math.random() * 6.28;
    g.vrx = randRange(-14, 14);
    g.vry = randRange(-14, 14);
    g.vrz = randRange(-14, 14);
    g.life = life;
    g.maxLife = life;
    g.isMeat = isMeat;
    g.bounced = false;
    _color.setHex(hexColor);
    this.gMesh.setColorAt(idx, _color);
    this.gMesh.instanceColor.needsUpdate = true;
  }

  addGroundSplatter(x, z, scale, hexColor = 0x99040c) {
    const idx = this.splatCursor;
    this.splatCursor = (this.splatCursor + 1) % MAX_SPLATTERS;
    const y = 0.036 + (idx % 20) * 0.0018;
    _dummy.position.set(x, y, z);
    _dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
    _dummy.scale.set(scale * randRange(0.85, 1.35), 1, scale * randRange(0.85, 1.35));
    _dummy.updateMatrix();
    this.splatMesh.setMatrixAt(idx, _dummy.matrix);
    _color.setHex(hexColor);
    this.splatMesh.setColorAt(idx, _color);
    this.splatMesh.instanceMatrix.needsUpdate = true;
    this.splatMesh.instanceColor.needsUpdate = true;
  }

  addBlastScorch(x, z, scale) {
    const idx = this.scorchCursor;
    this.scorchCursor = (this.scorchCursor + 1) % MAX_SCORCHES;
    const y = 0.032 + (idx % 12) * 0.0015;
    _dummy.position.set(x, y, z);
    _dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
    _dummy.scale.set(scale, 1, scale);
    _dummy.updateMatrix();
    this.scorchMesh.setMatrixAt(idx, _dummy.matrix);
    this.scorchMesh.instanceMatrix.needsUpdate = true;
  }

  addSkidMark(x, z, heading, bloody = false) {
    const idx = this.skidCursor;
    this.skidCursor = (this.skidCursor + 1) % MAX_SKIDS;
    const y = 0.028 + (idx % 10) * 0.0012;
    _dummy.position.set(x, y, z);
    _dummy.rotation.set(0, heading, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    this.skidMesh.setMatrixAt(idx, _dummy.matrix);
    _color.setHex(bloody ? 0xa3050f : 0x101014);
    this.skidMesh.setColorAt(idx, _color);
    this.skidMesh.instanceMatrix.needsUpdate = true;
    this.skidMesh.instanceColor.needsUpdate = true;
  }

  addScreenBlood(count = 3) {
    for (let i = 0; i < count; i++) {
      if (this.screenBlood.length > 26) this.screenBlood.shift();
      const edge = Math.random();
      let nx, ny;
      if (edge < 0.25) { nx = randRange(0.02, 0.2); ny = randRange(0.06, 0.9); }
      else if (edge < 0.5) { nx = randRange(0.8, 0.98); ny = randRange(0.06, 0.9); }
      else if (edge < 0.78) { nx = randRange(0.12, 0.88); ny = randRange(0.03, 0.2); }
      else { nx = randRange(0.12, 0.88); ny = randRange(0.78, 0.96); }
      this.screenBlood.push({
        nx, ny,
        r: randRange(13, 38),
        alpha: randRange(0.68, 0.94),
        drip: 0,
        dripSpeed: randRange(7, 22),
        seed: Math.random() * 100,
      });
    }
  }

  spawnGoreBurst(x, y, z, impactVx, impactVz, shirtColor = 0xcc2222, intensity = 1.0) {
    this.addGroundSplatter(x, z, randRange(2.5, 4.2) * intensity, 0x99040c);
    const spd = Math.hypot(impactVx, impactVz);
    if (spd > 4) {
      const dx = impactVx / spd;
      const dz = impactVz / spd;
      for (let s = 1; s <= 3; s++) {
        this.addGroundSplatter(
          x + dx * s * 1.85 + randRange(-0.6, 0.6),
          z + dz * s * 1.85 + randRange(-0.6, 0.6),
          randRange(1.3, 2.6),
          0x780208
        );
      }
    }

    const pCount = Math.floor(30 * intensity);
    const bloodPalette = [0xe00814, 0xb2030c, 0x7c0107, 0xff1e2c];
    for (let i = 0; i < pCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rSpd = randRange(2.5, 14) * intensity;
      this.spawnParticle(
        x + randRange(-0.4, 0.4),
        y + randRange(0.3, 1.3),
        z + randRange(-0.4, 0.4),
        impactVx * 0.45 + Math.cos(ang) * rSpd,
        randRange(4.8, 15) * intensity,
        impactVz * 0.45 + Math.sin(ang) * rSpd,
        randRange(0.24, 0.62),
        0.04,
        randRange(0.45, 0.95),
        bloodPalette[i % bloodPalette.length],
        24,
        0.97,
        true
      );
    }

    const gibCount = Math.floor(11 * intensity);
    for (let i = 0; i < gibCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rSpd = randRange(3, 16) * intensity;
      const isBone = i % 4 === 0;
      const isCloth = i % 5 === 1;
      const col = isBone ? 0xf2ebd9 : (isCloth ? shirtColor : (i % 2 === 0 ? 0x9e0810 : 0xc8121c));
      this.spawnGib(
        x + randRange(-0.3, 0.3),
        y + randRange(0.4, 1.4),
        z + randRange(-0.3, 0.3),
        impactVx * 0.55 + Math.cos(ang) * rSpd,
        randRange(5.5, 17) * intensity,
        impactVz * 0.55 + Math.sin(ang) * rSpd,
        isBone ? 0.14 : randRange(0.22, 0.45),
        isBone ? 0.14 : randRange(0.18, 0.38),
        isBone ? 0.48 : randRange(0.22, 0.48),
        col,
        !isCloth,
        randRange(5.5, 9.5)
      );
    }
  }

  spawnExplosion(x, y, z, radius = 12, scale = 1.0) {
    // Cratera queimada suave dedicada
    this.addBlastScorch(x, z, radius * 1.15);

    // Bola de fogo volumétrica incandescente central!
    for (let i = 0; i < this.fireballs.length; i++) {
      const fb = this.fireballs[i];
      if (!fb.active) {
        fb.active = true;
        fb.life = 0.34;
        fb.maxLife = 0.34;
        fb.maxRadius = 4.5 * scale;
        fb.mesh.position.set(x, y + 1.0, z);
        fb.mesh.scale.set(0.6, 0.6, 0.6);
        fb.mesh.material.color.setHex(0xffffff);
        fb.mesh.material.opacity = 0.95;
        fb.mesh.visible = true;
        break;
      }
    }

    // Onda de choque aditiva
    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      if (!sw.active) {
        sw.active = true;
        sw.life = 0.44;
        sw.maxLife = 0.44;
        sw.maxRadius = radius * 1.25;
        sw.mesh.position.set(x, Math.max(0.2, y + 0.15), z);
        sw.mesh.scale.set(0.5, 0.5, 0.5);
        sw.mesh.material.color.setHex(0xffaa33);
        sw.mesh.material.opacity = 0.95;
        sw.mesh.visible = true;
        break;
      }
    }

    // Clarão de luz dinâmica
    const fl = this.flashLights[this.lightCursor];
    this.lightCursor = (this.lightCursor + 1) % MAX_FLASH_LIGHTS;
    fl.light.position.set(x, y + 3.8, z);
    fl.peak = 16 * scale;
    fl.life = 0.42;
    fl.maxLife = 0.42;
    fl.light.intensity = fl.peak;

    // Esferas de fogo densas
    const fireCols = [0xffffff, 0xffee55, 0xff8c1a, 0xff3b00];
    const fireCount = Math.floor(38 * scale);
    for (let i = 0; i < fireCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = randRange(3, 19) * scale;
      this.spawnParticle(
        x + randRange(-0.9, 0.9),
        y + randRange(0.3, 1.6),
        z + randRange(-0.9, 0.9),
        Math.cos(ang) * spd,
        randRange(4, 19) * scale,
        Math.sin(ang) * spd,
        randRange(1.1, 2.6) * scale,
        0.15,
        randRange(0.35, 0.85),
        fireCols[i % fireCols.length],
        6,
        0.92
      );
    }

    // Pluma de fumaça preta subindo
    const smokeCount = Math.floor(22 * scale);
    for (let i = 0; i < smokeCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = randRange(1, 7.5) * scale;
      this.spawnParticle(
        x + randRange(-1.4, 1.4),
        y + randRange(0.8, 2.2),
        z + randRange(-1.4, 1.4),
        Math.cos(ang) * spd,
        randRange(4.5, 12.5) * scale,
        Math.sin(ang) * spd,
        randRange(1.2, 2.4) * scale,
        randRange(2.8, 4.6) * scale,
        randRange(0.9, 1.7),
        i % 2 === 0 ? 0x1d1b20 : 0x353138,
        -3.8,
        0.95
      );
    }

    // Sucata e brasas incandescentes
    const debrisCount = Math.floor(15 * scale);
    for (let i = 0; i < debrisCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = randRange(8, 28) * scale;
      this.spawnGib(
        x, y + 0.8, z,
        Math.cos(ang) * spd,
        randRange(8, 23) * scale,
        Math.sin(ang) * spd,
        randRange(0.25, 0.78),
        randRange(0.12, 0.45),
        randRange(0.25, 0.85),
        i % 3 === 0 ? 0xff7700 : (i % 2 === 0 ? 0x282a30 : 0x5d626e),
        false,
        randRange(3.5, 6.5)
      );
    }
  }

  spawnPropSmash(x, y, z, vx, vz, colorA, colorB, count = 10) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = randRange(3, 13);
      this.spawnGib(
        x + randRange(-0.4, 0.4),
        y + randRange(0.3, 1.2),
        z + randRange(-0.4, 0.4),
        vx * 0.4 + Math.cos(ang) * spd,
        randRange(4, 14),
        vz * 0.4 + Math.sin(ang) * spd,
        randRange(0.18, 0.55),
        randRange(0.12, 0.35),
        randRange(0.22, 0.72),
        i % 2 === 0 ? colorA : colorB,
        false,
        randRange(2.5, 5.0)
      );
    }
  }

  spawnSparks(x, y, z, nx, nz, count = 12) {
    for (let i = 0; i < count; i++) {
      this.spawnParticle(
        x, y, z,
        nx * randRange(4, 15) + randRange(-5, 5),
        randRange(2, 9.5),
        nz * randRange(4, 15) + randRange(-5, 5),
        randRange(0.14, 0.28),
        0.02,
        randRange(0.18, 0.42),
        i % 2 === 0 ? 0xfff088 : 0xff8800,
        22,
        0.96
      );
    }
  }

  spawnDeliveryCelebration(x, z) {
    const cols = [0x00ff88, 0xffdd00, 0x00e5ff, 0xff33aa, 0xffffff];
    for (let i = 0; i < 48; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = randRange(4, 17);
      this.spawnParticle(
        x + randRange(-1.5, 1.5),
        randRange(0.6, 2.4),
        z + randRange(-1.5, 1.5),
        Math.cos(ang) * spd,
        randRange(11, 24),
        Math.sin(ang) * spd,
        randRange(0.35, 0.62),
        0.08,
        randRange(0.85, 1.55),
        cols[i % cols.length],
        14,
        0.96
      );
    }
    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      if (!sw.active) {
        sw.active = true;
        sw.life = 0.52;
        sw.maxLife = 0.52;
        sw.maxRadius = 16;
        sw.mesh.position.set(x, 0.25, z);
        sw.mesh.material.color.setHex(0x22ff88);
        sw.mesh.material.opacity = 0.95;
        sw.mesh.visible = true;
        break;
      }
    }
  }

  update(dt) {
    // 1. Partículas orgânicas
    let pDirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      pDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummy.position.set(0, -200, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.pMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vy -= p.gravity * dt;
      const dPow = Math.pow(p.drag, dt * 60);
      p.vx *= dPow;
      p.vz *= dPow;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.08) {
        p.y = 0.08;
        if (p.isBlood && Math.random() < 0.14) {
          this.addGroundSplatter(p.x, p.z, randRange(0.5, 1.0), 0x8e040c);
        }
        p.vy = -p.vy * 0.25;
        p.vx *= 0.5;
        p.vz *= 0.5;
      }
      p.rx += p.spin * dt;
      p.ry += p.spin * 0.7 * dt;
      const t = 1 - p.life / p.maxLife;
      const sc = p.size + (p.endSize - p.size) * t;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.rx, p.ry, 0);
      _dummy.scale.set(sc, sc, sc);
      _dummy.updateMatrix();
      this.pMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (pDirty) this.pMesh.instanceMatrix.needsUpdate = true;

    // 2. Gibs & destroços 3D
    let gDirty = false;
    for (let i = 0; i < MAX_GIBS; i++) {
      const g = this.gibs[i];
      if (!g.active) continue;
      gDirty = true;
      g.life -= dt;
      if (g.life <= 0) {
        g.active = false;
        _dummy.position.set(0, -200, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.gMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      g.vy -= 28 * dt;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.z += g.vz * dt;
      const floorY = g.sy * 0.5;
      if (g.y < floorY) {
        g.y = floorY;
        if (!g.bounced && g.isMeat) {
          g.bounced = true;
          this.addGroundSplatter(g.x, g.z, randRange(0.75, 1.55), 0x880309);
        }
        g.vy = -g.vy * 0.36;
        g.vx *= 0.65;
        g.vz *= 0.65;
        g.vrx *= 0.6;
        g.vry *= 0.6;
        g.vrz *= 0.6;
      } else {
        g.rx += g.vrx * dt;
        g.ry += g.vry * dt;
        g.rz += g.vrz * dt;
      }
      const fade = g.life < 0.8 ? g.life / 0.8 : 1;
      _dummy.position.set(g.x, g.y, g.z);
      _dummy.rotation.set(g.rx, g.ry, g.rz);
      _dummy.scale.set(g.sx * fade, g.sy * fade, g.sz * fade);
      _dummy.updateMatrix();
      this.gMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (gDirty) this.gMesh.instanceMatrix.needsUpdate = true;

    // 3. Núcleos volumétricos de bola de fogo (branco -> amarelo -> laranja -> transparente)
    for (const fb of this.fireballs) {
      if (!fb.active) continue;
      fb.life -= dt;
      if (fb.life <= 0) {
        fb.active = false;
        fb.mesh.visible = false;
        continue;
      }
      const t = 1 - fb.life / fb.maxLife;
      const r = 0.8 + Math.pow(t, 0.55) * fb.maxRadius;
      fb.mesh.scale.set(4*r, 3.6*r, 1);
      fb.mesh.rotation.y += dt * 4;
      fb.mesh.material.opacity = (1 - t) * 0.92;
      if (t < 0.25) fb.mesh.material.color.setHex(0xffffff);
      else if (t < 0.55) fb.mesh.material.color.setHex(0xffdd44);
      else fb.mesh.material.color.setHex(0xff4400);
    }

    // 4. Ondas de choque
    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.life -= dt;
      if (sw.life <= 0) {
        sw.active = false;
        sw.mesh.visible = false;
        sw.mesh.material.color.setHex(0xffaa33);
        continue;
      }
      const t = 1 - sw.life / sw.maxLife;
      const r = 0.6 + t * sw.maxRadius;
      sw.mesh.scale.set(r, r, r);
      sw.mesh.material.opacity = (1 - t) * 0.92;
    }

    // 5. Luzes de explosão
    for (const fl of this.flashLights) {
      if (fl.life <= 0) continue;
      fl.life -= dt;
      fl.light.intensity = fl.life > 0 ? fl.peak * (fl.life / fl.maxLife) : 0;
    }

    // 6. Sangue escorrendo na tela
    for (let i = this.screenBlood.length - 1; i >= 0; i--) {
      const b = this.screenBlood[i];
      b.drip += b.dripSpeed * dt;
      b.alpha -= 0.14 * dt;
      if (b.alpha <= 0.01) this.screenBlood.splice(i, 1);
    }
  }
}
